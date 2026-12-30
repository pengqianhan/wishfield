//! 窗口里的东西：库界面（ui）和盖在上面的游戏画面（game / test）。
use crate::{jobs::Jobs, serve::Site};
use base64::Engine;
use core_kit::{hub::{self, Hub, HubEvent}, library::{InstalledGame, Library}, notes::Book, state::Tracker, Lang};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{collections::HashMap, path::PathBuf, sync::{atomic::{AtomicBool, Ordering::SeqCst}, Mutex, OnceLock}, time::{Duration, SystemTime, UNIX_EPOCH}};
use tauri::{webview::WebviewBuilder, AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, WebviewUrl};

const BAR: f64 = 48.0; // 顶栏高
pub const GROUND: tauri::utils::config::Color = tauri::utils::config::Color(26, 18, 32, 255); // 底色，和 ui/style.css 的 --ground 一致
const PANEL: f64 = 400.0; // 右侧面板宽

/// 测试版（remote）从不出声、不抢焦点、待在最底层，免得打扰正在用电脑的人。正式版用 `--mute` 也能静音
pub const QUIET: bool = cfg!(feature = "remote");
/// 声音照常算、照常能量电平，只是最后一步音量是 0
const MUTE: &str = r#"{
    const connect = AudioNode.prototype.connect, silent = new WeakMap();
    AudioNode.prototype.connect = function (to, ...rest) {
        if (!(to instanceof AudioDestinationNode)) return connect.call(this, to, ...rest);
        const c = to.context;
        if (!silent.has(c)) { const g = c.createGain(); g.gain.value = 0; connect.call(g, to); silent.set(c, g); }
        window.__CTX__ = c; (window.__IN__ ??= []).push(this); // 测试量电平用
        connect.call(this, silent.get(c), ...rest);
        return to;
    };
    const play = HTMLMediaElement.prototype.play, volume = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'muted');
    Object.defineProperty(HTMLMediaElement.prototype, 'muted', { get() { return volume.get.call(this); }, set() { volume.set.call(this, true); } });
    HTMLMediaElement.prototype.play = function () { this.muted = true; return play.call(this); };
    addEventListener('play', (e) => { e.target.muted = true; }, true);
    window.__MUTED__ = (ctx) => silent.get(ctx);
}"#;

pub type Res<T> = Result<T, String>;

pub struct Running {
    pub id: String,
    pub phase: &'static str, // loading | playing | testing
    pub tracker: Tracker,
}
#[derive(Default)]
pub struct View {
    pub running: Option<Running>,
    pub panel: Option<String>,
    pub immersive: bool, // 全屏时把顶栏也让给游戏
    pub notice: Option<String>,
    pub lang: Lang,
}
pub struct App {
    pub data: PathBuf,
    pub lib: Library,
    pub hub: OnceLock<Hub>,
    pub sites: Mutex<HashMap<String, Site>>, // webview 名 -> 它能看到的文件
    pub view: Mutex<View>,
    pub awake: Mutex<Option<std::process::Child>>,
    pub jobs: Jobs,
}
impl App {
    pub fn hub(&self) -> &Hub {
        self.hub.get().unwrap()
    }
    pub fn lang(&self) -> Lang {
        self.view.lock().unwrap().lang
    }
}
pub fn app(h: &AppHandle) -> &App {
    h.state::<App>().inner()
}
pub fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as u64)
}
fn b64(d: impl AsRef<[u8]>) -> String {
    base64::engine::general_purpose::STANDARD.encode(d)
}

pub fn snapshot(h: &AppHandle) -> Value {
    let a = app(h);
    let url = a.hub().join_url();
    let extra = a.jobs.snapshot(a);
    let v = a.view.lock().unwrap();
    let games: Vec<_> = a.lib.list().iter().map(|g| {
        let m = &g.manifest;
        let (active, mods) = a.jobs.mods_of(g);
        json!({"id":m.id,"version":m.version,"title":m.title.get(v.lang),"summary":m.summary.get(v.lang),"players":m.players,"languages":m.languages,"notes":m.notes.is_some(),"active":active,"mods":mods})
    }).collect();
    json!({
        "lang": v.lang, "games": games,
        "pads": {"url": url, "qr": hub::qr_svg(&url), "players": a.hub().players()},
        "running": v.running.as_ref().map(|r| json!({"id":r.id,"phase":r.phase,"state":r.tracker.snapshot(now())})),
        "panel": v.panel, "notice": v.notice, "full": v.immersive, "version": env!("CARGO_PKG_VERSION"),
        "agents": extra["agents"], "ask": extra["ask"], "job": extra["job"],
    })
}
pub fn changed(h: &AppHandle) {
    let _ = h.emit_to("ui", "state", snapshot(h));
}

/// 红黄绿按钮放到顶栏正中的高度。系统重排标题栏时会放回原处，所以窗口一有变化就再摆一次
#[cfg(target_os = "macos")]
pub fn lights(h: &AppHandle) {
    use objc2::{msg_send, runtime::AnyObject};
    use objc2_foundation::{NSPoint, NSRect};
    let h2 = h.clone();
    let _ = h.run_on_main_thread(move || {
        let Some(p) = h2.get_window("ui").and_then(|w| w.ns_window().ok()) else { return };
        if app(&h2).view.lock().unwrap().immersive {
            return; // 全屏时归系统管
        }
        unsafe {
            let win: &AnyObject = &*p.cast();
            for i in 0..3usize {
                let b: *mut AnyObject = msg_send![win, standardWindowButton: i];
                if b.is_null() {
                    return;
                }
                let bar: *mut AnyObject = msg_send![&*b, superview];
                if bar.is_null() {
                    return;
                }
                let (f, all): (NSRect, NSRect) = (msg_send![&*b, frame], msg_send![&*bar, frame]);
                let _: () = msg_send![&*b, setFrameOrigin: NSPoint::new(14.0 + 23.0 * i as f64, all.size.height - BAR / 2.0 - f.size.height / 2.0)];
            }
        }
    });
}

/// 按顶栏、面板和全屏状态摆放游戏画面
pub fn arrange(h: &AppHandle) {
    #[cfg(target_os = "macos")]
    lights(h);
    let Some(w) = h.get_window("ui") else { return };
    let (Ok(size), Ok(scale)) = (w.inner_size(), w.scale_factor()) else { return };
    let s: LogicalSize<f64> = size.to_logical(scale);
    let (bar, side) = {
        let v = app(h).view.lock().unwrap();
        (if v.immersive && v.panel.is_none() { 0.0 } else { BAR }, if v.panel.is_some() { PANEL } else { 0.0 })
    };
    for label in ["game", "test"] {
        if let Some(g) = h.get_webview(label) {
            let _ = g.set_position(LogicalPosition::new(0.0, bar));
            let _ = g.set_size(LogicalSize::new((s.width - side).max(200.0), (s.height - bar).max(200.0)));
        }
    }
}

pub fn notes_of(g: &InstalledGame) -> Option<Book> {
    Book::load(&g.dir.join(g.manifest.notes.as_ref()?)).ok()
}

/// 打开一个游戏页面。游玩用这个游戏自己的存储；测试用一次性的，不碰玩家的存档
pub fn open_page(h: &AppHandle, label: &str, game: &InstalledGame, site: Site, query: &str) -> Res<()> {
    let a = app(h);
    let m = &game.manifest;
    let test = site.test.is_some();
    let lang = a.lang();
    let buttons: Vec<_> = m.pad.buttons.iter().map(|b| b.get(lang)).collect();
    let notes = notes_of(game).map(|b| json!(b).to_string());
    let token = a.hub().open_game(json!({"stick": m.pad.stick, "look": m.pad.look, "buttons": buttons}), notes);
    let url = a.hub().join_url();
    let info = json!({
        "ws": format!("ws://127.0.0.1:{}/game?token={token}", a.hub().local_port()), "lang": lang, "id": m.id, "test": test,
        "joinUrl": url, "qrUrl": format!("data:image/svg+xml;base64,{}", b64(hub::qr_svg(&url))),
    });
    // Esc 交给平台；游戏自己要全屏时，改成平台的全屏
    let script = r#"if (location.protocol !== 'about:') {
        Object.defineProperty(window, '__PLATFORM__', { value: Object.freeze(INFO) });
        const tell = (action) => dispatchEvent(new CustomEvent('platform-shell', { detail: action })); // platform.js 转给平台
        addEventListener('keydown', (e) => { if (e.key === 'Escape') tell('menu'); });
        Element.prototype.requestFullscreen = function () { tell('fullscreen'); return Promise.resolve(); };
        if (TEST) addEventListener('load', () => document.head.append(Object.assign(document.createElement('script'), { type: 'module', src: '/__test.js' }))); // 这里用 import() 在 WebKit 里会一直挂着
    
    }"#.replace("INFO", &info.to_string()).replace("TEST", &test.to_string());
    // 自动测试的页面也不出声，玩家改游戏时不会突然冒出声音
    let script = if test || QUIET || std::env::args().any(|x| x == "--mute") { format!("{MUTE}\n{script}") } else { script };
    close_page(h, label);
    a.sites.lock().unwrap().insert(label.into(), site);
    let base = if cfg!(windows) { "http://game.localhost/" } else { "game://localhost/" };
    let start: tauri::Url = format!("{base}{}?{query}", m.entry).parse().map_err(|_| "网址不对")?;
    let mut b = WebviewBuilder::new(label, WebviewUrl::CustomProtocol(start))
        .initialization_script(&script)
        .on_navigation(|u| u.scheme() == "game" || u.host_str() == Some("game.localhost") || u.as_str() == "about:blank")
        .background_color(GROUND)
        .devtools(cfg!(debug_assertions));
    if test || QUIET {
        // 窗口被别的程序盖住时系统会放慢页面，测试就会超时
        b = b.background_throttling(tauri::utils::config::BackgroundThrottlingPolicy::Disabled);
    }
    if test {
        b = b.incognito(true);
    } else {
        let key = Sha256::digest(m.id.as_bytes());
        b = b.data_store_identifier(key[..16].try_into().unwrap()).data_directory(a.data.join("web").join(&m.id));
    }
    let w = h.get_window("ui").ok_or("窗口没了")?;
    let g = w.add_child(b, LogicalPosition::new(0.0, BAR), LogicalSize::new(800.0, 600.0)).map_err(|e| e.to_string())?;
    if test || QUIET {
        ignore_cover(&g);
    }
    arrange(h);
    if !QUIET {
        let _ = g.set_focus();
    }
    Ok(())
}
/// 窗口被完全盖住时，WebKit 会当页面看不见，游戏的画面循环就停了。自动测试要接着跑，
/// 不然玩家等的时候切去做别的，好的改动也会超时。这是 WebKit 的非公开接口，没有就算了
pub fn ignore_cover(w: &tauri::Webview) {
    #[cfg(target_os = "macos")]
    let _ = w.with_webview(|v| unsafe {
        use objc2::{msg_send, runtime::AnyObject, sel};
        let view: &AnyObject = &*v.inner().cast();
        let can: bool = msg_send![view, respondsToSelector: sel!(_setWindowOcclusionDetectionEnabled:)];
        if can {
            let _: () = msg_send![view, _setWindowOcclusionDetectionEnabled: false];
            // 藏一下再显示，让它马上重新判断
            let _: () = msg_send![view, setHidden: true];
            let _: () = msg_send![view, setHidden: false];
        }
    });
    #[cfg(not(target_os = "macos"))]
    let _ = w;
}

pub fn close_page(h: &AppHandle, label: &str) {
    if let Some(g) = h.get_webview(label) {
        let _ = g.close();
    }
    app(h).sites.lock().unwrap().remove(label);
}

pub fn play(h: &AppHandle, id: &str) -> Res<()> {
    let a = app(h);
    if a.jobs.testing() && a.view.lock().unwrap().running.as_ref().is_some_and(|r| r.id != id) {
        return Err("正在测试改版，等它跑完".into());
    }
    let game = a.lib.get(id)?;
    let site = Site { dir: game.dir.clone(), overlay: a.jobs.active_overlay(&game), test: None, port: a.hub().local_port() };
    {
        let mut v = a.view.lock().unwrap();
        if v.running.as_ref().is_none_or(|r| r.id != id) {
            v.panel = None; // 重新打开同一个游戏时，面板留着
        }
        v.running = Some(Running { id: id.into(), phase: "loading", tracker: Tracker::new() });
        v.notice = None;
    }
    close_page(h, "test");
    open_page(h, "game", &game, site, "")?;
    keep_awake(a, true);
    watch(h);
    changed(h);
    Ok(())
}

/// 游戏卡住时往往不再上报，所以玩的时候隔 10 秒看一眼有没有该提醒的。不玩就停
fn watch(h: &AppHandle) {
    static ON: AtomicBool = AtomicBool::new(false);
    if ON.swap(true, SeqCst) {
        return;
    }
    let h = h.clone();
    std::thread::spawn(move || {
        while app(&h).view.lock().unwrap().running.is_some() {
            std::thread::sleep(Duration::from_secs(10));
            changed(&h);
        }
        ON.store(false, SeqCst);
    });
}

pub fn stop_game(h: &AppHandle) {
    let a = app(h);
    if a.jobs.testing() {
        a.jobs.cancel();
    }
    close_page(h, "game");
    close_page(h, "test");
    a.hub().close_game();
    {
        let mut v = a.view.lock().unwrap();
        v.running = None;
        v.panel = None;
    }
    keep_awake(a, false);
    if let Some(u) = h.get_webview("ui").filter(|_| !QUIET) {
        let _ = u.set_focus();
    }
    changed(h);
}

/// 用手机玩时没人碰键鼠，别让电脑熄屏
pub fn keep_awake(a: &App, on: bool) {
    let mut c = a.awake.lock().unwrap();
    if let Some(mut old) = c.take() {
        let _ = old.kill();
        let _ = old.wait();
    }
    if on && cfg!(target_os = "macos") {
        *c = std::process::Command::new("/usr/bin/caffeinate").args(["-d", "-i", "-w", &std::process::id().to_string()]).spawn().ok();
    }
}

pub fn set_immersive(h: &AppHandle, on: bool) {
    app(h).view.lock().unwrap().immersive = on;
    if let Some(w) = h.get_window("ui") {
        let _ = w.set_fullscreen(on);
    }
    arrange(h);
    changed(h);
}

/// 手柄服务来的消息（在它的线程里）
pub fn on_hub(h: &AppHandle, e: HubEvent) {
    let a = app(h);
    match e {
        HubEvent::Players => changed(h),
        HubEvent::Nav(key) => {
            let _ = h.emit_to("ui", "nav", json!({"key": key}));
        }
        HubEvent::GameConnected => {
            if let Some(r) = a.view.lock().unwrap().running.as_mut().filter(|r| r.phase == "loading") {
                r.phase = "playing";
            }
            changed(h);
        }
        HubEvent::State(s) => {
            if let Some(r) = a.view.lock().unwrap().running.as_mut().filter(|r| r.phase == "playing") {
                r.tracker.update(&s, now());
            }
            changed(h);
        }
        HubEvent::Test(r) => a.jobs.test_reported(r),
        HubEvent::GameGone => {}
        HubEvent::Shell(action) => {
            let h2 = h.clone();
            let _ = h.run_on_main_thread(move || {
                let on = app(&h2).view.lock().unwrap().immersive;
                match action.as_str() {
                    "menu" if on => set_immersive(&h2, false),
                    "fullscreen" if !on => set_immersive(&h2, true),
                    _ => {}
                }
            });
        }
    }
}
