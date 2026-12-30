//! “问 AI”和“帮我改”：把 core-kit 的功能和窗口接起来。
use crate::{serve::Site, shell::{app, changed, close_page, notes_of, now, open_page, play, App, Res, Running}};
use core_kit::{agents::{self, AgentEvent, AgentRun, FailKind}, ask::{question_lang, Ask}, library::InstalledGame, mods::{agent_prompt, ModInfo, ModStore, Status, TestResult}, state::Tracker, Lang};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    fs,
    path::{Path, PathBuf},
    sync::{atomic::{AtomicBool, Ordering::SeqCst}, mpsc::{channel, RecvTimeoutError, Sender}, Mutex},
    thread,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Emitter};

/// 正在做或刚做完的一次修改
struct Job {
    info: ModInfo,
    log: Vec<(&'static str, String)>, // text | tool
    permission: Option<Value>,
    fail: Option<FailKind>,
}
impl Job {
    fn busy(&self) -> bool {
        matches!(self.info.status, Status::Preparing | Status::Working | Status::Checking | Status::Testing)
    }
}

pub struct Jobs {
    data: PathBuf,
    mods: ModStore,
    ask: Ask,
    download: Mutex<Option<(u64, u64)>>,
    stop_download: AtomicBool,
    agents: Mutex<Value>,
    job: Mutex<Option<Job>>,
    run: Mutex<Option<AgentRun>>,
    test: Mutex<Option<Sender<Value>>>,
    cache: Mutex<HashMap<String, (Value, Value)>>, // 每个游戏的改版，改动后清掉
    pending: AtomicBool,
}

impl Jobs {
    pub fn new(data: &Path) -> Self {
        let mods = ModStore::new(data.into());
        mods.recover();
        Jobs {
            data: data.into(),
            mods,
            ask: Ask::new(data.into()),
            download: Default::default(),
            stop_download: Default::default(),
            agents: Mutex::new(json!([])),
            job: Default::default(),
            run: Default::default(),
            test: Default::default(),
            cache: Default::default(),
            pending: Default::default(),
        }
    }

    pub fn snapshot(&self, a: &App) -> Value {
        let mut ask = json!(self.ask.status());
        ask["progress"] = json!(0);
        if let Some((got, all)) = *self.download.lock().unwrap() {
            ask["state"] = json!("downloading");
            ask["progress"] = json!(got as f64 / all.max(1) as f64);
        }
        let job = self.job.lock().unwrap().as_ref().map(|j| {
            let game = a.lib.get(&j.info.game).ok();
            let title = |id: &str| game.as_ref().and_then(|g| g.manifest.tests.iter().find(|t| t.id == id)).map(|t| json!(t.title)).unwrap_or(json!(id));
            json!({
                "modId": j.info.id, "game": j.info.game, "agent": j.info.agent, "request": j.info.request, "status": j.info.status,
                "log": j.log.iter().map(|(k, t)| json!({"kind": k, "text": t})).collect::<Vec<_>>(),
                "permission": j.permission, "reason": j.info.reason, "failKind": j.fail, "summary": j.info.summary, "files": j.info.files,
                "tests": j.info.tests.iter().map(|t| json!({"id": t.id, "title": title(&t.id), "pass": t.ok, "message": t.message})).collect::<Vec<_>>(),
            })
        });
        json!({"agents": *self.agents.lock().unwrap(), "ask": ask, "job": job})
    }

    /// （正在用的改版，全部改版）
    pub fn mods_of(&self, g: &InstalledGame) -> (Value, Value) {
        let id = &g.manifest.id;
        if let Some(v) = self.cache.lock().unwrap().get(id) {
            return v.clone();
        }
        let active = self.mods.active(g).map_or(Value::Null, |m| json!({"id": m.id, "request": m.request}));
        let v = (active, json!(self.mods.list(id)));
        self.cache.lock().unwrap().insert(id.clone(), v.clone());
        v
    }

    pub fn active_overlay(&self, g: &InstalledGame) -> Option<PathBuf> {
        self.mods.active(g).map(|m| self.mods.overlay(&g.manifest.id, &m.id))
    }

    pub fn test_reported(&self, r: Value) {
        if let Some(t) = &*self.test.lock().unwrap() {
            let _ = t.send(r);
        }
    }

    pub fn testing(&self) -> bool {
        self.job.lock().unwrap().as_ref().is_some_and(|j| j.info.status == Status::Testing)
    }

    /// 停掉正在做的修改。进程清完才返回
    pub fn cancel(&self) {
        let run = self.run.lock().unwrap().take();
        if let Some(r) = run {
            r.stop();
        }
        if let Some(j) = self.job.lock().unwrap().as_mut().filter(|j| j.busy()) {
            if let Ok(info) = self.mods.abort(&j.info.game, &j.info.id, Status::Cancelled, None) {
                j.info = info;
            }
            j.info.status = Status::Cancelled;
            j.permission = None;
        }
        self.test.lock().unwrap().take();
        self.cache.lock().unwrap().clear();
    }

    pub fn shutdown(&self) {
        self.stop_download.store(true, SeqCst);
        self.cancel();
        self.ask.stop();
    }

    fn with_job(&self, id: &str, f: impl FnOnce(&mut Job)) {
        if let Some(j) = self.job.lock().unwrap().as_mut().filter(|j| j.info.id == id) {
            f(j);
        }
    }
    fn set_info(&self, info: ModInfo) {
        self.cache.lock().unwrap().clear();
        self.with_job(&info.id.clone(), |j| j.info = info);
    }
    fn game_of(&self, a: &App, id: &str) -> Res<InstalledGame> {
        a.lib.list().into_iter().find(|g| self.mods.list(&g.manifest.id).iter().any(|m| m.id == id)).ok_or("没有这个改版".into())
    }
}

/// Agent 说话是一点点来的，攒一下再刷新界面
fn soon(h: &AppHandle) {
    let j = &app(h).jobs;
    if j.pending.swap(true, SeqCst) {
        return;
    }
    let h = h.clone();
    thread::spawn(move || {
        thread::sleep(Duration::from_millis(150));
        app(&h).jobs.pending.store(false, SeqCst);
        changed(&h);
    });
}

async fn blocking<T: Send + 'static>(f: impl FnOnce() -> Res<T> + Send + 'static) -> Res<T> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(|e| e.to_string())?
}

// ---------- 问 AI ----------
#[tauri::command]
pub async fn ask(h: AppHandle, question: String) -> Res<Value> {
    blocking(move || {
        let a = app(&h);
        let (id, state, lang) = {
            let v = a.view.lock().unwrap();
            let r = v.running.as_ref().ok_or("先打开一个游戏")?;
            (r.id.clone(), r.tracker.snapshot(now()), v.lang)
        };
        let g = a.lib.get(&id)?;
        // 用什么语言问，就查什么语言的攻略
        let lang = question_lang(&question).unwrap_or(lang);
        let mut guide = fs::read_to_string(g.dir.join(g.manifest.guide.get(lang))).map_err(|e| format!("攻略打不开：{e}"))?;
        if let Some(b) = notes_of(&g).filter(|_| lang == Lang::Zh) {
            guide += &b.markdown(); // 笔记是中文的
        }
        let r = a.jobs.ask.ask(&question, lang, &guide, &state, &|t| {
            let _ = h.emit_to("ui", "ask-token", json!({"text": t}));
        });
        changed(&h);
        Ok(json!(r))
    })
    .await
}
#[tauri::command]
pub async fn ask_install(h: AppHandle) -> Res<()> {
    blocking(move || {
        let j = &app(&h).jobs;
        j.stop_download.store(false, SeqCst);
        *j.download.lock().unwrap() = Some((0, 1));
        changed(&h);
        let last = Mutex::new(Instant::now());
        let r = j.ask.install(&|got, all| {
            *j.download.lock().unwrap() = Some((got, all));
            let mut l = last.lock().unwrap();
            if l.elapsed() > Duration::from_millis(400) {
                *l = Instant::now();
                changed(&h);
            }
        }, &j.stop_download);
        *j.download.lock().unwrap() = None;
        changed(&h);
        if j.stop_download.load(SeqCst) { Ok(()) } else { r }
    })
    .await
}
/// 正在下载就停下载，正在回答就停回答
#[tauri::command]
pub async fn ask_cancel(h: AppHandle) -> Res<()> {
    blocking(move || {
        let j = &app(&h).jobs;
        if j.download.lock().unwrap().is_some() {
            j.stop_download.store(true, SeqCst);
        } else {
            j.ask.stop();
        }
        changed(&h);
        Ok(())
    })
    .await
}
#[tauri::command]
pub async fn ask_uninstall(h: AppHandle) -> Res<()> {
    blocking(move || {
        app(&h).jobs.ask.uninstall()?;
        changed(&h);
        Ok(())
    })
    .await
}

/// 打开“问 AI”面板时先加载模型
pub fn warm(h: &AppHandle) {
    let h = h.clone();
    thread::spawn(move || {
        app(&h).jobs.ask.warm();
        changed(&h);
    });
}

// ---------- 帮我改 ----------
#[tauri::command]
pub async fn agents(h: AppHandle) -> Res<Value> {
    blocking(move || {
        let j = &app(&h).jobs;
        let list: Vec<_> = agents::detect().into_iter().map(|s| {
            let need = s.needs_adapter && !agents::adapter_ready(s.id, &j.data);
            let mut v = json!(s);
            v["needsAdapter"] = json!(need);
            v
        }).collect();
        *j.agents.lock().unwrap() = json!(list);
        changed(&h);
        Ok(json!(list))
    })
    .await
}
#[tauri::command]
pub async fn adapter_install(h: AppHandle, agent: String) -> Res<()> {
    let h2 = h.clone();
    blocking(move || agents::install_adapter(&agent, &app(&h2).jobs.data, &|_| {})).await?;
    agents(h).await.map(|_| ())
}

#[tauri::command]
pub async fn mod_start(h: AppHandle, agent: String, request: String) -> Res<()> {
    blocking(move || {
        let a = app(&h);
        let j = &a.jobs;
        let (game, state, lang) = {
            let v = a.view.lock().unwrap();
            let r = v.running.as_ref().ok_or("先打开一个游戏")?;
            (r.id.clone(), r.tracker.snapshot(now()), v.lang)
        };
        let g = a.lib.get(&game)?;
        let id = {
            let mut job = j.job.lock().unwrap();
            if job.as_ref().is_some_and(Job::busy) {
                return Err("上一个修改还没做完".into());
            }
            let info = j.mods.prepare(&g, &request, &agent, lang, &state)?;
            let id = info.id.clone();
            *job = Some(Job { info, log: vec![], permission: None, fail: None });
            id
        };
        j.cache.lock().unwrap().clear();
        changed(&h);
        let (h2, id2) = (h.clone(), id.clone());
        let run = agents::start(&agent, &j.mods.workdir(&game, &id)?, agent_prompt(lang), &j.data, Box::new(move |e| on_agent(&h2, &id2, e)));
        match run {
            Ok(r) => *j.run.lock().unwrap() = Some(r),
            Err(e) => {
                let info = j.mods.abort(&game, &id, Status::Failed, Some(e))?;
                j.set_info(info);
                changed(&h);
            }
        }
        Ok(())
    })
    .await
}

/// 在 Agent 的后台线程里，要尽快返回
fn on_agent(h: &AppHandle, id: &str, e: AgentEvent) {
    let j = &app(h).jobs;
    match e {
        AgentEvent::Text(t) => j.with_job(id, |j| match j.log.last_mut() {
            Some(("text", s)) => s.push_str(&t),
            _ => j.log.push(("text", t)),
        }),
        // 问完权限后常会紧跟一条进度，所以这里不能清掉 permission
        AgentEvent::Tool { title, .. } => j.with_job(id, |j| {
            if j.log.last().is_none_or(|(k, t)| *k != "tool" || *t != title) {
                j.log.push(("tool", title));
            }
        }),
        AgentEvent::Permission { id: p, title, detail, options } => j.with_job(id, |j| j.permission = Some(json!({"id": p, "title": title, "detail": detail, "options": options}))),
        AgentEvent::Done => {
            let (h, id) = (h.clone(), id.to_string());
            thread::spawn(move || finish(&h, &id));
            return;
        }
        AgentEvent::Failed { kind, message } => {
            j.with_job(id, |x| {
                x.fail = Some(kind);
                x.permission = None;
                if let Ok(info) = j.mods.abort(&x.info.game, &x.info.id, Status::Failed, Some(message)) {
                    x.info = info;
                }
            });
            j.cache.lock().unwrap().clear();
        }
    }
    soon(h);
}

/// Agent 做完了：检查范围，跑原版带的测试
fn finish(h: &AppHandle, id: &str) {
    let a = app(h);
    let j = &a.jobs;
    let mut said = (String::new(), String::new());
    j.with_job(id, |x| {
        x.permission = None;
        x.info.status = Status::Checking;
        said = (x.info.game.clone(), x.log.iter().rev().find(|(k, _)| *k == "text").map(|(_, t)| t.clone()).unwrap_or_default());
    });
    changed(h);
    let (game, summary) = said;
    let r = (|| {
        let g = a.lib.get(&game)?;
        j.mods.collect(&g, id)?;
        let info = j.mods.set_summary(&game, id, &summary)?;
        let test = info.status == Status::Testing;
        j.set_info(info);
        if test {
            let results = run_tests(h, &g, Some(j.mods.overlay(&game, id)), &|| j.testing())?;
            j.set_info(j.mods.set_test_result(&game, id, results)?);
            play(h, &game)?;
            a.view.lock().unwrap().panel = Some("fix".into());
            crate::shell::arrange(h);
        }
        Ok::<_, String>(())
    })();
    if let Err(e) = r {
        // 玩家取消时状态已经改好了，abort 会报错，不用管
        if let Ok(info) = j.mods.abort(&game, id, Status::Failed, Some(e)) {
            j.set_info(info);
        }
    }
    j.run.lock().unwrap().take();
    changed(h);
}

/// 逐个跑测试。测试脚本永远取自原版，页面用一次性存储。live 变成 false 就停
fn run_tests(h: &AppHandle, g: &InstalledGame, overlay: Option<PathBuf>, live: &dyn Fn() -> bool) -> Res<Vec<TestResult>> {
    let a = app(h);
    let j = &a.jobs;
    let gid = &g.manifest.id;
    // 正在玩别的游戏就等他玩完
    while a.view.lock().unwrap().running.as_ref().is_some_and(|r| r.id != *gid) {
        if !live() {
            return Err("取消了".into());
        }
        thread::sleep(Duration::from_millis(500));
    }
    close_page(h, "game");
    a.view.lock().unwrap().running = Some(Running { id: gid.clone(), phase: "testing", tracker: Tracker::new() });
    changed(h);
    let mut out = vec![];
    for t in &g.manifest.tests {
        let (tx, rx) = channel();
        *j.test.lock().unwrap() = Some(tx);
        if !live() {
            break;
        }
        let body = fs::read_to_string(g.dir.join(&t.file)).map_err(|e| format!("测试打不开：{e}"))?;
        let script = format!("import {{ run }} from '/sdk/harness.js';\nrun({}, async (t) => {{\n{body}\n}});", json!(t.id));
        let site = Site { dir: g.dir.clone(), overlay: overlay.clone(), test: Some(script), port: a.hub().local_port() };
        open_page(h, "test", g, site, &t.query)?;
        let end = Instant::now() + Duration::from_secs(t.timeout as u64);
        let r = loop {
            match rx.recv_timeout(end.saturating_duration_since(Instant::now())) {
                Ok(v) if v["id"] == t.id.as_str() => break TestResult { id: t.id.clone(), ok: v["pass"] == true, message: v["message"].as_str().unwrap_or("").into() },
                Ok(_) => continue,
                Err(RecvTimeoutError::Timeout) => break TestResult { id: t.id.clone(), ok: false, message: format!("{} 秒内没有跑完", t.timeout) },
                Err(_) => return Err("取消了".into()),
            }
        };
        close_page(h, "test");
        let ok = r.ok;
        out.push(r);
        if !ok {
            break;
        }
    }
    j.test.lock().unwrap().take();
    Ok(out)
}

/// `--test 游戏id`：在真实客户端里跑一遍原版的测试，给做游戏的人用。返回是否全过
pub fn check(h: &AppHandle, id: &str) -> Res<bool> {
    thread::sleep(Duration::from_secs(1)); // 等窗口先显示出来
    let g = app(h).lib.get(id)?;
    let start = Instant::now();
    let r = run_tests(h, &g, None, &|| true)?;
    for t in &r {
        println!("{} {} {}", if t.ok { "通过" } else { "没过" }, t.id, t.message);
    }
    println!("用时 {} 秒", start.elapsed().as_secs());
    Ok(r.len() == g.manifest.tests.len() && r.iter().all(|t| t.ok))
}

#[tauri::command]
pub fn mod_answer(h: AppHandle, permission: String, option: String) {
    let j = &app(&h).jobs;
    if let Some(r) = &*j.run.lock().unwrap() {
        r.answer(&permission, &option);
    }
    if let Some(x) = j.job.lock().unwrap().as_mut() {
        x.permission = None;
    }
    changed(&h);
}
#[tauri::command]
pub async fn mod_cancel(h: AppHandle) -> Res<()> {
    blocking(move || {
        let testing = app(&h).jobs.testing();
        app(&h).jobs.cancel();
        close_page(&h, "test");
        if testing {
            let id = app(&h).view.lock().unwrap().running.as_ref().map(|r| r.id.clone());
            if let Some(id) = id {
                play(&h, &id)?;
            }
        }
        changed(&h);
        Ok(())
    })
    .await
}

/// 换了版本：正在玩就重新打开
fn reload(h: &AppHandle, game: &str) -> Res<()> {
    app(h).jobs.cache.lock().unwrap().clear();
    let on = app(h).view.lock().unwrap().running.as_ref().is_some_and(|r| r.id == game);
    if on { play(h, game) } else { changed(h); Ok(()) }
}
#[tauri::command]
pub async fn mod_enable(h: AppHandle, id: String) -> Res<()> {
    blocking(move || {
        let a = app(&h);
        let g = a.jobs.game_of(a, &id)?;
        let info = a.jobs.mods.enable(&g, &id)?;
        a.jobs.set_info(info);
        reload(&h, &g.manifest.id)
    })
    .await
}
#[tauri::command]
pub async fn mod_restore(h: AppHandle, game: String) -> Res<()> {
    blocking(move || {
        app(&h).jobs.mods.restore(&game)?;
        reload(&h, &game)
    })
    .await
}
#[tauri::command]
pub async fn mod_diff(h: AppHandle, id: String) -> Res<Value> {
    blocking(move || {
        let a = app(&h);
        let g = a.jobs.game_of(a, &id)?;
        Ok(json!(a.jobs.mods.diff(&g, &id)?))
    })
    .await
}
