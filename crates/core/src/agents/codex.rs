//! Codex。它自己不讲 ACP，要经过转接程序 @agentclientprotocol/codex-acp（Apache-2.0）。
//! 转接程序按需装到 <data>/adapters/codex/，用玩家已有的 node 运行，并指向玩家已装的 codex。
use super::{acp::Acp, fail, proc, version, Fail, FailKind, Launch};
use crate::Result;
use serde_json::{json, Map, Value};
use std::{
    fs,
    io::{BufRead, BufReader, Read},
    path::{Path, PathBuf},
    process::Stdio,
    sync::mpsc,
    thread,
    time::{Duration, Instant},
};

const PACKAGE: &str = "@agentclientprotocol/codex-acp";
const VERSION: &str = "2.18.0";
/// 转接程序 package.json 里的 minimumCodexVersion
const MIN_CODEX: [u32; 3] = [0, 166, 0];

pub fn program() -> Option<PathBuf> {
    proc::find("codex")
}

fn folder(data: &Path) -> PathBuf {
    data.join("adapters/codex")
}
fn package(folder: &Path) -> PathBuf {
    folder.join("node_modules").join(PACKAGE)
}
fn installed(folder: &Path) -> bool {
    let json = fs::read_to_string(package(folder).join("package.json")).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok());
    json.is_some_and(|v| v["version"] == VERSION) && package(folder).join("dist/index.js").is_file()
}

/// 这个 Agent 现在能不能直接用（不需要转接程序的总是 true）
pub fn adapter_ready(agent: &str, data: &Path) -> bool {
    agent != "codex" || installed(&folder(data))
}

/// 从 npm 下载转接程序。只能在玩家同意之后调用，会阻塞到装完
pub fn install_adapter(agent: &str, data: &Path, progress: &dyn Fn(&str)) -> Result<()> {
    if adapter_ready(agent, data) {
        return Ok(());
    }
    let npm = proc::find("npm").ok_or("没有找到 npm，请先安装 Node.js")?;
    let (to, tmp) = (folder(data), data.join(format!("adapters/.codex-{}", std::process::id())));
    let _ = fs::remove_dir_all(&tmp);
    fs::create_dir_all(&tmp).and_then(|_| fs::write(tmp.join("package.json"), r#"{"private":true}"#)).map_err(|e| format!("写不了文件：{e}"))?;
    progress("正在下载转接程序…");
    let done = npm_install(&npm, &tmp, progress).and_then(|_| {
        if !installed(&tmp) {
            return Err("装完以后没有找到转接程序".into());
        }
        let _ = fs::remove_dir_all(&to);
        fs::rename(&tmp, &to).map_err(|e| format!("安装失败：{e}"))
    });
    let _ = fs::remove_dir_all(&tmp);
    done
}

fn npm_install(npm: &Path, dir: &Path, progress: &dyn Fn(&str)) -> Result<()> {
    let mut c = proc::command(npm);
    // omit=optional：不再下载一份 codex 本体（上百 MB），用玩家自己的
    c.args(["install", "--omit=optional", "--ignore-scripts", "--no-audit", "--no-fund", "--no-update-notifier", "--save-exact"]);
    let mut child = c.arg(format!("{PACKAGE}@{VERSION}")).current_dir(dir).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::piped()).spawn().map_err(|e| format!("npm 启动失败：{e}"))?;
    let (tx, rx) = mpsc::channel();
    let err = child.stderr.take().ok_or("npm 启动失败")?;
    thread::spawn(move || BufReader::new(err.take(1 << 20)).lines().map_while(|l| l.ok()).all(|l| tx.send(l).is_ok()));
    let (end, mut last) = (Instant::now() + Duration::from_secs(300), vec![]);
    loop {
        match rx.recv_timeout(end.saturating_duration_since(Instant::now())) {
            Ok(l) => {
                progress(&l);
                last.push(l);
            }
            Err(mpsc::RecvTimeoutError::Disconnected) => break,
            Err(_) => {
                proc::kill_tree(child.id(), Duration::from_secs(1));
                let _ = child.wait();
                return Err("下载超时，请检查网络后再试".into());
            }
        }
    }
    match child.wait() {
        Ok(s) if s.success() => Ok(()),
        _ => Err(format!("npm 安装失败：{}", last[last.len().saturating_sub(5)..].join("\n"))),
    }
}

pub fn prepare(cwd: &Path, prompt: &str, data: &Path) -> std::result::Result<Launch, Fail> {
    let codex = program().ok_or_else(|| fail(FailKind::NotInstalled, "没有找到 codex 命令行程序"))?;
    let node = proc::find("node").ok_or_else(|| fail(FailKind::NotInstalled, "没有找到 Node.js，转接程序要用它"))?;
    if !adapter_ready("codex", data) {
        return Err(fail(FailKind::NeedAdapter, "第一次用 Codex 要先下载一个转接程序"));
    }
    if version(&codex).is_none_or(|v| !new_enough(&v)) {
        return Err(fail(FailKind::Other, "codex 版本太旧，请先更新到 0.166.0 以上"));
    }
    let mut command = proc::command(node);
    command.arg(package(&folder(data)).join("dist/index.js"));
    for k in ["DEFAULT_AUTH_REQUEST", "MODEL_PROVIDER", "CODEX_ACP_EXTERNAL_SANDBOX", "APP_SERVER_LOGS"] {
        command.env_remove(k);
    }
    command.env("CODEX_PATH", &codex).env("INITIAL_AGENT_MODE", "workspace-write").env("CODEX_CONFIG", config(&mcp_servers(&codex)?).to_string());
    // ephemeral：不写进玩家的 Codex 历史
    let acp = Acp::new(cwd, prompt).require_mode("workspace-write").meta(json!({"codex": {"ephemeral": true}}));
    Ok(Launch { command, protocol: Box::new(acp) })
}

fn new_enough(v: &str) -> bool {
    let n: Vec<u32> = v.split(['.', '-']).take(3).filter_map(|x| x.parse().ok()).collect();
    n.as_slice() >= &MIN_CODEX[..]
}

/// 玩家平时的 codex 可能设成了完全放开，这里只对这次运行收紧，不改玩家的配置文件
fn config(mcp: &[String]) -> Value {
    let off: Map<_, _> = mcp.iter().map(|n| (n.clone(), json!({"enabled": false}))).collect();
    json!({
        "approval_policy": "on-request",
        "approvals_reviewer": "user",
        "sandbox_mode": "workspace-write",
        "sandbox_workspace_write": {"network_access": false, "writable_roots": []},
        "web_search": "disabled",
        "notify": [],
        "features": {"plugins": false, "apps": false, "hooks": false},
        "mcp_servers": off,
    })
}

/// 玩家自己接的 MCP 工具不受沙箱管，要一个个关掉。只取名字
fn mcp_servers(codex: &Path) -> std::result::Result<Vec<String>, Fail> {
    let mut c = proc::command(codex);
    c.args(["mcp", "list", "--json", "--disable", "plugins", "--disable", "apps"]);
    let out = proc::capture(c, Duration::from_secs(5)).unwrap_or_default();
    let list: Vec<Value> = serde_json::from_str(&out).map_err(|_| fail(FailKind::Other, "读不出 codex 的设置，请先在终端里运行一次 codex 看看"))?;
    Ok(list.iter().filter_map(|s| s["name"].as_str()).map(String::from).collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn version_and_config() {
        assert!(new_enough("0.166.0") && new_enough("0.180.0") && new_enough("1.0.0-beta") && !new_enough("0.165.9") && !new_enough("x"));
        let c = config(&["blender".into()]);
        assert!(c["sandbox_workspace_write"]["network_access"] == false && c["mcp_servers"]["blender"]["enabled"] == false);
    }
    #[test]
    fn missing_adapter_is_reported() {
        let d = tempfile::tempdir().unwrap();
        assert!(!adapter_ready("codex", d.path()) && adapter_ready("claude", d.path()));
    }
}
