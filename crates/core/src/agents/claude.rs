//! Claude Code：直接运行玩家装好的 claude，非交互，输出 stream-json。
//! 没有 Bash 和联网工具，只能读写文件；没人回答的权限请求一律拒绝。
use super::{classify, fail, proc, AgentEvent, End, Fail, FailKind, Io, Launch, Protocol};
use serde_json::Value;
use std::{collections::HashMap, path::{Path, PathBuf}, time::Duration};

const TOOLS: &str = "Read,Edit,Write,Glob,Grep";

pub fn program() -> Option<PathBuf> {
    proc::find("claude")
}

pub fn prepare(_cwd: &Path, prompt: &str, _data: &Path) -> Result<Launch, Fail> {
    let program = program().ok_or_else(|| fail(FailKind::NotInstalled, "没有找到 claude 命令行程序"))?;
    let mut help = proc::command(&program);
    help.arg("--help");
    let help = proc::capture(help, Duration::from_secs(5)).unwrap_or_default();
    let mut command = proc::command(program);
    command.args(args(&help));
    Ok(Launch { command, protocol: Box::new(Claude { prompt: prompt.into(), tools: HashMap::new() }) })
}

fn args(help: &str) -> Vec<&'static str> {
    let mut a = vec!["-p", "--output-format", "stream-json", "--verbose", "--permission-mode", "acceptEdits", "--tools", TOOLS, "--strict-mcp-config", "--no-session-persistence"];
    // 较新的版本才有：restricted 把读写限制在工作文件夹里，也不运行玩家设置里的钩子
    for extra in [&["--restricted"][..], &["--permission-prompts", "none"]] {
        if help.contains(extra[0]) {
            a.extend(extra);
        }
    }
    a
}

struct Claude {
    prompt: String,
    /// 工具调用 id → 标题
    tools: HashMap<String, String>,
}

impl Protocol for Claude {
    fn begin(&mut self, io: &mut Io) {
        // --tools 会把后面的参数都当成工具名，所以提示词走标准输入；写完就关
        io.send(std::mem::take(&mut self.prompt));
        io.stdin = None;
    }

    fn line(&mut self, line: &str, io: &mut Io) -> Option<End> {
        let v: Value = serde_json::from_str(line).ok()?;
        let blocks = || v["message"]["content"].as_array().into_iter().flatten();
        match v["type"].as_str()? {
            // 带 error 的是报错，结果行里还会再说一次
            "assistant" if v["error"].is_null() => {
                for b in blocks() {
                    match b["type"].as_str() {
                        Some("text") => io.emit(AgentEvent::Text(format!("{}\n", b["text"].as_str().unwrap_or_default()))),
                        Some("tool_use") => {
                            let input = &b["input"];
                            let what = input["file_path"].as_str().or(input["pattern"].as_str()).unwrap_or_default();
                            let title = format!("{} {what}", b["name"].as_str().unwrap_or("工具")).trim().to_string();
                            self.tools.insert(b["id"].as_str().unwrap_or_default().into(), title.clone());
                            io.emit(AgentEvent::Tool { title, status: "in_progress".into() });
                        }
                        _ => {}
                    }
                }
            }
            "user" => {
                for b in blocks().filter(|b| b["type"] == "tool_result") {
                    if let Some(title) = self.tools.remove(b["tool_use_id"].as_str().unwrap_or_default()) {
                        let status = if b["is_error"] == true { "failed" } else { "completed" };
                        io.emit(AgentEvent::Tool { title, status: status.into() });
                    }
                }
            }
            "result" if v["subtype"] == "success" && v["is_error"] != true => return Some(Ok(())),
            "result" => return Some(Err(classify(v["result"].as_str().or(v["subtype"].as_str()).unwrap_or("Claude Code 出错了")))),
            _ => {}
        }
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::{Arc, Mutex};

    #[test]
    fn arguments() {
        let old = args("");
        assert!(!old.contains(&"--restricted") && old.windows(2).any(|w| w == ["--tools", TOOLS]) && old.windows(2).any(|w| w == ["--permission-mode", "acceptEdits"]));
        assert!(args("  --restricted  --permission-prompts <target>").ends_with(&["--restricted", "--permission-prompts", "none"]));
        assert!(!old.iter().any(|a| a.contains("dangerously") || *a == "--bare"));
    }

    #[test]
    fn stream() {
        let seen = Arc::new(Mutex::new(vec![]));
        let s = seen.clone();
        let mut io = Io { stdin: None, on: Box::new(move |e| s.lock().unwrap().push(e)) };
        let mut c = Claude { prompt: String::new(), tools: HashMap::new() };
        for l in [
            r#"{"type":"system","subtype":"init"}"#,
            r#"{"type":"assistant","message":{"content":[{"type":"text","text":"好"},{"type":"tool_use","id":"1","name":"Edit","input":{"file_path":"a.js"}}]}}"#,
            r#"{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"1"}]}}"#,
            r#"{"type":"user","message":{"content":"纯文字"}}"#,
        ] {
            assert!(c.line(l, &mut io).is_none());
        }
        let tool = |s: &str| AgentEvent::Tool { title: "Edit a.js".into(), status: s.into() };
        assert_eq!(*seen.lock().unwrap(), [AgentEvent::Text("好\n".into()), tool("in_progress"), tool("completed")]);
        assert!(matches!(c.line(r#"{"type":"result","subtype":"success","is_error":false}"#, &mut io), Some(Ok(()))));
        let mut kind = |text: &str| match c.line(&serde_json::json!({"type":"result","subtype":"success","is_error":true,"result":text}).to_string(), &mut io) {
            Some(Err(f)) => f.kind,
            _ => panic!(),
        };
        assert_eq!(kind("Not logged in · Please run /login"), FailKind::NeedLogin);
        assert_eq!(kind("You've hit your limit · resets 3pm"), FailKind::Quota);
        assert_eq!(kind("boom"), FailKind::Other);
    }
}
