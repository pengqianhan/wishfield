//! 子进程的公共部分：找程序、环境变量、清理整棵进程树。
//!
//! `parse_ps` 和 `descendants` 的做法移植自 Alma 的 electron/acp-dispose.ts：
//! https://github.com/yetone/alma ，MIT License，Copyright (c) 2025-2026 yetone
use std::{
    collections::HashSet,
    ffi::OsString,
    io::Read,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::{mpsc, OnceLock},
    thread,
    time::{Duration, Instant},
};

/// 图形界面启动的程序拿到的 PATH 很短，这里补上登录 shell 的和常见的位置。只问一次
pub fn path() -> &'static OsString {
    static PATH: OnceLock<OsString> = OnceLock::new();
    PATH.get_or_init(|| {
        let mut dirs: Vec<PathBuf> = login_path().map(|p| std::env::split_paths(&p).collect()).unwrap_or_default();
        dirs.extend(std::env::var_os("PATH").iter().flat_map(std::env::split_paths));
        if let Some(h) = home() {
            dirs.extend([".local/bin", "bin", ".volta/bin", ".bun/bin", ".npm-global/bin", ".cargo/bin"].map(|d| h.join(d)));
        }
        if cfg!(windows) {
            dirs.extend(std::env::var_os("APPDATA").map(|d| Path::new(&d).join("npm")));
        } else {
            dirs.extend(["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"].map(PathBuf::from));
        }
        let mut seen = HashSet::new();
        dirs.retain(|d| d.is_absolute() && seen.insert(d.clone()));
        std::env::join_paths(dirs).unwrap_or_default()
    })
}

pub fn home() -> Option<PathBuf> {
    std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).map(PathBuf::from)
}

#[cfg(unix)]
fn login_path() -> Option<String> {
    const MARK: &str = "__AGP_PATH__";
    let shell = std::env::var_os("SHELL").unwrap_or_else(|| if cfg!(target_os = "macos") { "/bin/zsh" } else { "/bin/sh" }.into());
    let mut c = Command::new(shell);
    // 配置文件可能会打印别的东西，所以用标记包起来
    c.args(["-l", "-i", "-c", &format!("printf '{MARK}%s{MARK}' \"$PATH\"")]);
    detach(&mut c);
    capture(c, Duration::from_secs(3))?.split(MARK).nth(1).map(String::from)
}
#[cfg(not(unix))]
fn login_path() -> Option<String> {
    None
}

/// PATH 里所有叫这个名字的程序
pub fn find_all(name: &str) -> impl Iterator<Item = PathBuf> + '_ {
    let exts: &[&str] = if cfg!(windows) { &[".exe", ".cmd"] } else { &[""] };
    std::env::split_paths(path()).flat_map(move |d| exts.iter().map(move |e| d.join(format!("{name}{e}")))).filter(|p| runnable(p))
}
pub fn find(name: &str) -> Option<PathBuf> {
    find_all(name).next()
}

#[cfg(unix)]
pub fn runnable(p: &Path) -> bool {
    use std::os::unix::fs::PermissionsExt;
    p.metadata().is_ok_and(|m| m.is_file() && m.permissions().mode() & 0o111 != 0)
}
#[cfg(not(unix))]
pub fn runnable(p: &Path) -> bool {
    p.is_file()
}

/// 本平台如果是从 Claude Code 里启动的，会带着它的会话变量，不能传下去。
/// 玩家自己的登录和线路设置原样保留，平台不读它们的内容
fn inherits(key: &str) -> bool {
    let login = matches!(key, "CLAUDE_CONFIG_DIR" | "CLAUDE_CODE_OAUTH_TOKEN" | "CLAUDE_CODE_API_KEY_HELPER_TTL_MS")
        || key.starts_with("CLAUDE_CODE_USE_")
        || key.starts_with("CLAUDE_CODE_SKIP_") && key.ends_with("_AUTH");
    login || !(key == "CLAUDECODE" || key.starts_with("CLAUDE_") || key.starts_with("CODEX_COMPANION_") || key.starts_with("CODEX_SANDBOX"))
}

/// 自成一个会话的命令，环境已经清理好
pub fn command(program: impl AsRef<std::ffi::OsStr>) -> Command {
    let mut c = Command::new(program);
    for (k, _) in std::env::vars_os() {
        if k.to_str().is_some_and(|k| !inherits(k)) {
            c.env_remove(k);
        }
    }
    c.env("PATH", path());
    detach(&mut c);
    c
}

/// setsid 之后，后代就算自己另开进程组也还在同一个会话里，清理时找得到
#[cfg(unix)]
pub fn detach(c: &mut Command) {
    use std::os::unix::process::CommandExt;
    // SAFETY: setsid 可以在 fork 之后安全调用，闭包里没有别的操作
    unsafe {
        c.pre_exec(|| if libc::setsid() < 0 { Err(std::io::Error::last_os_error()) } else { Ok(()) });
    }
}
#[cfg(windows)]
pub fn detach(c: &mut Command) {
    use std::os::windows::process::CommandExt;
    c.creation_flags(0x0800_0000); // 不弹出黑窗口
}

/// 运行一个很快就结束的命令，拿到标准输出。超时就连后代一起清掉，已有的输出照样返回
/// 传进来的命令要先 detach 过（command() 已经做了），这样超时才能清干净
pub fn capture(mut c: Command, timeout: Duration) -> Option<String> {
    let mut child = c.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().ok()?;
    let mut out = child.stdout.take()?;
    let (tx, rx) = mpsc::channel();
    thread::spawn(move || {
        let mut buf = [0; 4096];
        while let Ok(n @ 1..) = out.read(&mut buf) {
            if tx.send(buf[..n].to_vec()).is_err() {
                break;
            }
        }
    });
    let (end, mut all) = (Instant::now() + timeout, vec![]);
    loop {
        match rx.recv_timeout(end.saturating_duration_since(Instant::now())) {
            Ok(b) if all.len() < 1 << 20 => all.extend(b),
            Err(mpsc::RecvTimeoutError::Disconnected) if child.try_wait().is_ok_and(|s| s.is_some()) => break,
            // 超时、输出太多，或者关了输出却还没退出
            _ => {
                kill_tree(child.id(), Duration::ZERO);
                break;
            }
        }
    }
    let _ = child.wait();
    Some(String::from_utf8_lossy(&all).into_owned())
}

#[cfg(unix)]
struct Row {
    pid: i32,
    ppid: i32,
    pgid: i32,
}

#[cfg(unix)]
fn parse_ps(text: &str) -> Vec<Row> {
    let row = |l: &str| {
        let mut f = l.split_whitespace();
        let (pid, ppid, pgid) = (f.next()?.parse().ok()?, f.next()?.parse().ok()?, f.next()?.parse().ok()?);
        // 僵尸进程已经死了，只等父进程收尸
        (!f.next()?.starts_with('Z')).then_some(Row { pid, ppid, pgid })
    };
    text.lines().filter_map(row).collect()
}

/// known 自己、它们的后代，以及 root 那个会话和进程组里的所有进程
#[cfg(unix)]
fn descendants(root: i32, known: &HashSet<i32>, table: &[Row]) -> HashSet<i32> {
    // SAFETY: getsid 只查询，不碰内存
    let ours = |r: &&Row| known.contains(&r.pid) || r.pgid == root || unsafe { libc::getsid(r.pid) } == root;
    let mut out: HashSet<i32> = table.iter().filter(ours).map(|r| r.pid).collect();
    loop {
        let more: Vec<i32> = table.iter().filter(|r| !out.contains(&r.pid) && out.contains(&r.ppid)).map(|r| r.pid).collect();
        if more.is_empty() {
            return out;
        }
        out.extend(more);
    }
}

/// 清掉整棵进程树：先礼（TERM，最多等 grace）后兵（KILL）。返回时应该已经都没了
#[cfg(unix)]
pub fn kill_tree(root: u32, grace: Duration) {
    let root = root as i32;
    let own = std::process::id() as i32;
    let list = || {
        let out = Command::new("/bin/ps").args(["-A", "-o", "pid=,ppid=,pgid=,stat="]).stdin(Stdio::null()).stderr(Stdio::null()).output();
        parse_ps(&out.map(|o| String::from_utf8_lossy(&o.stdout).into_owned()).unwrap_or_default())
    };
    let send = |all: &HashSet<i32>, sig| {
        // SAFETY: 只发信号；pid 都来自刚取到的进程表，已排除自己和 1 号
        all.iter().filter(|p| **p > 1 && **p != own).for_each(|p| unsafe {
            libc::kill(*p, sig);
        });
    };
    // 必须在发信号之前取：父进程一死，后代就改挂到 1 号下面，认不出来了
    let mut all = descendants(root, &HashSet::new(), &list());
    if !grace.is_zero() {
        send(&all, libc::SIGTERM);
    }
    let end = Instant::now() + grace;
    while !all.is_empty() && Instant::now() < end {
        thread::sleep(Duration::from_millis(50));
        all = descendants(root, &all, &list());
    }
    for _ in 0..20 {
        if all.is_empty() {
            return;
        }
        send(&all, libc::SIGKILL);
        thread::sleep(Duration::from_millis(50));
        all = descendants(root, &all, &list());
    }
}

/// 未在 Windows 上实测
#[cfg(windows)]
pub fn kill_tree(root: u32, _grace: Duration) {
    let mut c = Command::new("taskkill");
    detach(&mut c);
    let _ = c.args(["/PID", &root.to_string(), "/T", "/F"]).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).status();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn environment_rules() {
        for k in ["CLAUDECODE", "CLAUDE_CODE_SIMPLE", "CLAUDE_CODE_ENTRYPOINT", "CLAUDE_CODE_SESSION_ID", "CLAUDE_PID", "CODEX_COMPANION_SESSION_ID"] {
            assert!(!inherits(k), "{k}");
        }
        for k in ["ANTHROPIC_API_KEY", "ANTHROPIC_BASE_URL", "CLAUDE_CONFIG_DIR", "CLAUDE_CODE_OAUTH_TOKEN", "CLAUDE_CODE_USE_BEDROCK", "CLAUDE_CODE_SKIP_VERTEX_AUTH", "HOME", "OPENAI_API_KEY", "CODEX_HOME"] {
            assert!(inherits(k), "{k}");
        }
    }

    #[cfg(unix)]
    #[test]
    fn capture_times_out_and_keeps_output() {
        let sh = |s: &str| {
            let mut c = Command::new("/bin/sh");
            c.args(["-c", s]);
            detach(&mut c);
            c
        };
        assert_eq!(capture(sh("printf hi"), Duration::from_secs(5)).unwrap(), "hi");
        let t = Instant::now();
        assert_eq!(capture(sh("printf hi; sleep 30"), Duration::from_millis(500)).unwrap(), "hi");
        assert!(t.elapsed() < Duration::from_secs(5));
    }
}
