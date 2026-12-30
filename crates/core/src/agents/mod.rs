//! 接 Code Agent：启动玩家电脑上已有的命令行程序，把过程变成事件。
//! 平台不读、不存、不转发任何登录凭证，登录由各个 Agent 自己管。
mod acp;
mod antigravity;
mod claude;
mod codex;
mod proc;
#[cfg(all(test, unix))]
mod tests;

pub use codex::{adapter_ready, install_adapter};

use crate::Result;
use serde::Serialize;
use std::{
    collections::VecDeque,
    io::{BufRead, BufReader, Read, Write},
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::{mpsc::{self, Receiver, RecvTimeoutError, Sender}, Arc, Mutex},
    thread::{self, JoinHandle},
    time::{Duration, Instant},
};

/// Done 和 Failed 是最后一个事件，只来一次，来的时候进程已经全部清掉。
/// 调用 stop() 之后不再有任何事件
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(tag = "type", content = "data", rename_all = "camelCase")]
pub enum AgentEvent {
    /// Agent 说的话，按顺序拼起来就是全文。最后一个 Tool 之后的部分可以当作说明
    Text(String),
    Tool { title: String, status: String },
    Permission { id: String, title: String, detail: String, options: Vec<PermOption> },
    Done,
    Failed { kind: FailKind, message: String },
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PermOption {
    pub id: String,
    pub name: String,
    /// allow_once、allow_always、reject_once、reject_always
    pub kind: String,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum FailKind {
    NotInstalled,
    NeedLogin,
    NeedAdapter,
    Quota,
    Timeout,
    Other,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentStatus {
    pub id: &'static str,
    pub name: &'static str,
    pub vendor: &'static str,
    pub installed: bool,
    pub version: Option<String>,
    /// 这种 Agent 需要转接程序。装没装用 adapter_ready 查
    pub needs_adapter: bool,
}

/// 查电脑上有哪些 Agent。会启动几个小命令，别在界面线程里调用
pub fn detect() -> Vec<AgentStatus> {
    type Find = fn() -> Option<PathBuf>;
    let all: [(&str, &str, &str, bool, Find); 3] = [
        ("codex", "Codex", "OpenAI", true, codex::program),
        ("antigravity", "Antigravity", "Google", false, antigravity::program),
        ("claude", "Claude Code", "Anthropic", false, claude::program),
    ];
    thread::scope(|s| {
        let jobs = all.map(|(id, name, vendor, needs_adapter, program)| {
            s.spawn(move || {
                let program = program();
                let version = program.as_ref().and_then(|p| version(p));
                AgentStatus { id, name, vendor, installed: program.is_some(), version, needs_adapter }
            })
        });
        jobs.into_iter().filter_map(|j| j.join().ok()).collect()
    })
}

/// 输出里第一个像 1.2.3 的词
fn version(program: &Path) -> Option<String> {
    let mut c = proc::command(program);
    c.arg("--version");
    let out = proc::capture(c, Duration::from_secs(3))?;
    out.split_whitespace().find(|w| w.contains('.') && w.starts_with(|c: char| c.is_ascii_digit())).map(String::from)
}

#[derive(Debug)]
struct Fail {
    kind: FailKind,
    message: String,
}
type End = std::result::Result<(), Fail>;

fn fail(kind: FailKind, message: impl Into<String>) -> Fail {
    Fail { kind, message: message.into() }
}

/// 从 Agent 的报错文字判断原因。各家没有统一的错误码，只能看字
fn classify(message: impl Into<String>) -> Fail {
    let message = message.into();
    let m = message.to_lowercase();
    let has = |words: &[&str]| words.iter().any(|w| m.contains(w));
    let kind = if has(&["usage limit", "quota", "rate limit", "rate_limit", "hit your limit", "limit reached", "credit balance", "resource_exhausted", "too many requests"]) {
        FailKind::Quota
    } else if has(&["logged in", "/login", "log in", "sign in", "signed in", "authenticat", "unauthorized", "invalid api key", "oauth token"]) {
        FailKind::NeedLogin
    } else {
        FailKind::Other
    };
    Fail { kind, message }
}

/// 一次运行需要的东西，由各个适配器准备
struct Launch {
    command: Command,
    protocol: Box<dyn Protocol>,
}

/// 和子进程怎么说话。返回 Some 表示这次运行结束了
trait Protocol: Send {
    fn begin(&mut self, io: &mut Io);
    fn line(&mut self, line: &str, io: &mut Io) -> Option<End>;
    fn answer(&mut self, _perm: &str, _option: &str, _io: &mut Io) {}
    /// 礼貌地请它停下。返回 true 表示值得等一小会儿
    fn cancel(&mut self, _io: &mut Io) -> bool {
        false
    }
}

struct Io {
    /// 另有线程负责写，子进程不读输入时也不会卡住这边
    stdin: Option<Sender<String>>,
    on: Box<dyn Fn(AgentEvent) + Send + Sync>,
}
impl Io {
    fn send(&self, line: String) {
        if let Some(s) = &self.stdin {
            let _ = s.send(line);
        }
    }
    fn emit(&self, e: AgentEvent) {
        (self.on)(e)
    }
}

enum Msg {
    Line(String),
    Eof,
    Exited(Option<i32>),
    Answer(String, String),
    Stop,
}

#[derive(Clone, Copy)]
struct Limits {
    total: Duration,
    /// TERM 之后等多久再 KILL
    grace: Duration,
}
const LIMITS: Limits = Limits { total: Duration::from_secs(15 * 60), grace: Duration::from_secs(2) };

pub struct AgentRun {
    tx: Sender<Msg>,
    driver: Mutex<Option<JoinHandle<()>>>,
}
impl AgentRun {
    /// 回答权限请求。option_id 不在选项里（比如空字符串）就当作没有同意
    pub fn answer(&self, perm_id: &str, option_id: &str) {
        let _ = self.tx.send(Msg::Answer(perm_id.into(), option_id.into()));
    }
    /// 停止并清掉所有进程，清完才返回（一般一秒内，最多几秒）。可以重复调用。
    /// 调用时不要拿着事件回调也要用的锁
    pub fn stop(&self) {
        let _ = self.tx.send(Msg::Stop);
        let driver = self.driver.lock().ok().and_then(|mut d| d.take());
        if let Some(d) = driver.filter(|d| d.thread().id() != thread::current().id()) {
            let _ = d.join();
        }
    }
}
impl Drop for AgentRun {
    fn drop(&mut self) {
        self.stop();
    }
}

/// 启动一个 Agent。没安装、没登录之类的问题都从 Failed 事件给出，这里只检查参数。
/// 回调在后台线程里执行，要尽快返回
pub fn start(agent: &str, cwd: &Path, prompt: &str, data: &Path, on: Box<dyn Fn(AgentEvent) + Send + Sync>) -> Result<AgentRun> {
    type Prepare = fn(&Path, &str, &Path) -> std::result::Result<Launch, Fail>;
    let prepare: Prepare = match agent {
        "codex" => codex::prepare,
        "antigravity" => antigravity::prepare,
        "claude" => claude::prepare,
        _ => return Err(format!("不认识的 Agent：{agent}")),
    };
    // Windows 上 canonicalize 会得到 \\?\ 开头的路径，很多程序不认
    let cwd = if cfg!(windows) { std::path::absolute(cwd) } else { cwd.canonicalize() }.map_err(|e| format!("工作文件夹打不开：{e}"))?;
    if !cwd.is_dir() {
        return Err("工作文件夹打不开".into());
    }
    let (prompt, data) = (prompt.to_string(), data.to_path_buf());
    spawn(move || prepare(&cwd, &prompt, &data).map(|mut l| { l.command.current_dir(&cwd); l }), LIMITS, on)
}

fn spawn(prepare: impl FnOnce() -> std::result::Result<Launch, Fail> + Send + 'static, limits: Limits, on: Box<dyn Fn(AgentEvent) + Send + Sync>) -> Result<AgentRun> {
    let (tx, rx) = mpsc::channel();
    let back = tx.clone();
    let driver = thread::Builder::new().name("agent".into()).spawn(move || {
        let mut io = Io { stdin: None, on };
        let end = match prepare() {
            Ok(l) => drive(l, limits, &rx, back, &mut io),
            Err(f) => Some(Err(f)),
        };
        // 准备期间或刚结束时玩家按了停止，也不再报结果
        let stopped = rx.try_iter().any(|m| matches!(m, Msg::Stop));
        match end {
            Some(_) if stopped => {}
            Some(Ok(())) => io.emit(AgentEvent::Done),
            Some(Err(f)) => io.emit(AgentEvent::Failed { kind: f.kind, message: f.message }),
            None => {}
        }
    });
    Ok(AgentRun { tx, driver: Mutex::new(Some(driver.map_err(|e| e.to_string())?)) })
}

/// 推进一次运行，结束时进程已清干净。返回 None 表示是被停止的
fn drive(launch: Launch, limits: Limits, rx: &Receiver<Msg>, tx: Sender<Msg>, io: &mut Io) -> Option<End> {
    let Launch { mut command, mut protocol } = launch;
    let deadline = Instant::now() + limits.total;
    let mut child = match command.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn() {
        Ok(c) => c,
        Err(e) => return Some(Err(fail(FailKind::Other, format!("启动失败：{e}")))),
    };
    let pid = child.id();
    let (mut stdin, stdout, mut stderr) = (child.stdin.take()?, child.stdout.take()?, child.stderr.take()?);
    let (in_tx, in_rx) = mpsc::channel::<String>();
    io.stdin = Some(in_tx);
    thread::spawn(move || in_rx.iter().all(|s| stdin.write_all(s.as_bytes()).and_then(|_| stdin.flush()).is_ok()));
    let tail = Arc::new(Mutex::new(VecDeque::new()));
    let keep = tail.clone();
    thread::spawn(move || {
        let mut buf = [0; 4096];
        while let Ok(n @ 1..) = stderr.read(&mut buf) {
            let Ok(mut t) = keep.lock() else { break };
            t.extend(&buf[..n]);
            let extra = t.len().saturating_sub(4096);
            t.drain(..extra);
        }
    });
    let lines = tx.clone();
    thread::spawn(move || {
        let (mut r, mut buf) = (BufReader::new(stdout), vec![]);
        while r.read_until(b'\n', &mut buf).is_ok_and(|n| n > 0) {
            let line = String::from_utf8_lossy(&buf).trim().to_string();
            if !line.is_empty() && lines.send(Msg::Line(line)).is_err() {
                return;
            }
            buf.clear();
        }
        let _ = lines.send(Msg::Eof);
    });
    thread::spawn(move || {
        let _ = tx.send(Msg::Exited(child.wait().ok().and_then(|s| s.code())));
    });

    protocol.begin(io);
    let (mut eof, mut exited, mut until) = (false, None, deadline);
    let mut stopping = false;
    let end = loop {
        match rx.recv_timeout(until.saturating_duration_since(Instant::now())) {
            Ok(Msg::Line(l)) => {
                let end = protocol.line(&l, io);
                if end.is_some() {
                    break if stopping { None } else { end };
                }
            }
            Ok(Msg::Answer(p, o)) if !stopping => protocol.answer(&p, &o, io),
            Ok(Msg::Answer(..)) => {}
            Ok(Msg::Stop) if stopping => {}
            Ok(Msg::Stop) => {
                stopping = true;
                io.on = Box::new(|_| {});
                if !protocol.cancel(io) {
                    break None;
                }
                until = Instant::now() + Duration::from_millis(500);
            }
            Ok(Msg::Eof) => eof = true,
            Ok(Msg::Exited(code)) => {
                exited = Some(code);
                // 退出前写的内容可能还没读完；后代可能一直占着管道，所以只等一小会儿
                until = until.min(Instant::now() + Duration::from_millis(500));
            }
            Err(RecvTimeoutError::Timeout) if stopping => break None,
            Err(RecvTimeoutError::Timeout) if exited.is_none() => {
                break Some(Err(fail(FailKind::Timeout, format!("超过 {} 分钟还没做完，已经停止", limits.total.as_secs().div_ceil(60)))));
            }
            Err(_) => eof = true,
        }
        if let (true, Some(code)) = (eof, exited) {
            if stopping {
                break None;
            }
            // 等一下 stderr 线程，报错往往就在最后几个字节
            thread::sleep(Duration::from_millis(50));
            let said = tail.lock().map(|t| String::from_utf8_lossy(&t.iter().copied().collect::<Vec<_>>()).trim().to_string()).unwrap_or_default();
            let code = code.map_or("被系统终止".into(), |c| format!("退出码 {c}"));
            let f = classify(said);
            break Some(Err(fail(f.kind, format!("Agent 意外退出（{code}）{}{}", if f.message.is_empty() { "" } else { "：" }, f.message))));
        }
    };
    io.stdin = None;
    proc::kill_tree(pid, limits.grace);
    end
}
