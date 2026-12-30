//! 用假的 ACP agent 走完整流程。
use super::*;
use std::fs;

const FAKE: &str = r#"
import json, os, signal, subprocess, sys, time
mode, root = sys.argv[1], sys.argv[2]
def put(**m): print(json.dumps(dict(jsonrpc="2.0", **m)), flush=True)
def get(): return json.loads(sys.stdin.readline())
def update(**u): put(method="session/update", params=dict(sessionId="s1", update=u))
def log(name, text): open(os.path.join(root, name), "w").write(str(text))
# 一个另开进程组、一个另开会话，都不理 TERM，各带一个孙进程
CHILD = """
import os, signal, subprocess, sys, time
if sys.argv[1] == 'group': os.setpgid(0, 0)
else: os.setsid()
signal.signal(signal.SIGTERM, signal.SIG_IGN)
kid = subprocess.Popen(['sleep', '300'])
open(sys.argv[2], 'w').write(f'{os.getpid()} {kid.pid}')
time.sleep(300)
"""
def breed():
    for k in ("group", "session"):
        subprocess.Popen([sys.executable, "-c", CHILD, k, os.path.join(root, "pids-" + k)])
    while not all(os.path.exists(os.path.join(root, "pids-" + k)) and os.path.getsize(os.path.join(root, "pids-" + k)) for k in ("group", "session")): time.sleep(0.02)

if mode == "crash":
    sys.stderr.write("noise\n" * 5000 + "config is broken\n"); sys.exit(3)
m = get(); assert m["method"] == "initialize" and m["params"]["clientCapabilities"]["terminal"] is False
print("not json", flush=True)
put(id=m["id"], result=dict(protocolVersion=1))
m = get(); assert m["method"] == "session/new" and os.path.isabs(m["params"]["cwd"]) and m["params"]["mcpServers"] == []
if mode == "login":
    put(id=m["id"], error=dict(code=-32000, message="Nope")); time.sleep(60)
put(id=m["id"], result=dict(sessionId="s1", modes=dict(currentModeId="full" if mode == "mode" else "safe")))
m = get(); assert m["method"] == "session/prompt" and m["params"]["prompt"][0]["text"] == "hello"
log("prompted", "")
prompt = m["id"]
if mode == "hang": breed(); log("ready", ""); time.sleep(300)
if mode == "orphans": breed(); os._exit(5)
if mode == "hold":
    subprocess.Popen(["sleep", "300"]); put(id=prompt, result=dict(stopReason="end_turn")); os._exit(0)
put(id="fs-1", method="fs/read_text_file", params={})
assert get()["error"]["code"] == -32601
update(sessionUpdate="agent_thought_chunk", content=dict(type="text", text="secret"))
update(sessionUpdate="tool_call", toolCallId="t", title="Edit a.js", status="pending")
put(id="p-1", method="session/request_permission", params=dict(sessionId="s1", toolCall=dict(toolCallId="t", kind="edit", locations=[dict(path="/x/a.js")], rawInput=dict(command="rm -rf")),
    options=[dict(optionId="yes", name="Allow", kind="allow_once"), dict(optionId="no", name="Reject", kind="reject_once")]))
if mode == "ask-cancel":
    a, b = get(), get()
    log("cancelled", json.dumps([a, b])); put(id=prompt, result=dict(stopReason="cancelled")); time.sleep(60)
m = get(); assert m["id"] == "p-1"
update(sessionUpdate="tool_call_update", toolCallId="t", status="completed")
update(sessionUpdate="agent_message_chunk", content=dict(type="text", text=json.dumps(m["result"]["outcome"])))
put(id=prompt, result=dict(stopReason="end_turn"))
"#;

struct Fake {
    dir: tempfile::TempDir,
    run: AgentRun,
    events: Receiver<AgentEvent>,
}
fn fake(mode: &str, total: Duration) -> Fake {
    let dir = tempfile::tempdir().unwrap();
    let script = dir.path().join("fake.py");
    fs::write(&script, FAKE).unwrap();
    let (root, mode) = (dir.path().to_path_buf(), mode.to_string());
    let prepare = move || {
        let mut command = proc::command("python3");
        command.arg(script).arg(mode).arg(&root);
        Ok(Launch { command, protocol: Box::new(acp::Acp::new(&root, "hello").require_mode("safe")) })
    };
    let (tx, events) = mpsc::channel();
    let tx = Mutex::new(tx);
    let limits = Limits { total, grace: Duration::from_millis(300) };
    let run = spawn(prepare, limits, Box::new(move |e| drop(tx.lock().unwrap().send(e)))).unwrap();
    Fake { dir, run, events }
}
const LONG: Duration = Duration::from_secs(60);

impl Fake {
    fn next(&self) -> AgentEvent {
        self.events.recv_timeout(Duration::from_secs(20)).unwrap()
    }
    fn failed(&self) -> (FailKind, String) {
        match self.next() {
            AgentEvent::Failed { kind, message } => (kind, message),
            e => panic!("{e:?}"),
        }
    }
    fn wait_for(&self, name: &str) {
        let end = Instant::now() + Duration::from_secs(20);
        while !self.dir.path().join(name).exists() {
            assert!(Instant::now() < end, "等不到 {name}");
            thread::sleep(Duration::from_millis(20));
        }
    }
    /// 假 agent 生的四个后代都必须已经没了
    fn assert_family_dead(&self) {
        for f in ["pids-group", "pids-session"] {
            let pids = fs::read_to_string(self.dir.path().join(f)).unwrap();
            assert_eq!(pids.split(' ').count(), 2);
            for pid in pids.split(' ') {
                let out = Command::new("ps").args(["-o", "stat=", "-p", pid]).output().unwrap();
                let stat = String::from_utf8_lossy(&out.stdout).trim().to_string();
                assert!(stat.is_empty() || stat.starts_with('Z'), "{f} {pid} 还活着：{stat}");
            }
        }
    }
}

#[test]
fn full_flow_with_permission() {
    for (option, want) in [("yes", r#""optionId": "yes""#), ("", r#""outcome": "cancelled""#)] {
        let f = fake("normal", LONG);
        assert_eq!(f.next(), AgentEvent::Tool { title: "Edit a.js".into(), status: "pending".into() });
        let AgentEvent::Permission { id, title, detail, options } = f.next() else { panic!() };
        assert!(title == "Edit a.js" && detail.contains("/x/a.js") && detail.contains("rm -rf"));
        assert_eq!(options.iter().map(|o| o.kind.as_str()).collect::<Vec<_>>(), ["allow_once", "reject_once"]);
        f.run.answer("别的", "yes");
        f.run.answer(&id, option);
        assert_eq!(f.next(), AgentEvent::Tool { title: "Edit a.js".into(), status: "completed".into() });
        assert!(matches!(f.next(), AgentEvent::Text(t) if t.contains(want)));
        assert_eq!(f.next(), AgentEvent::Done);
        f.run.stop();
        assert!(f.events.try_recv().is_err());
    }
}

#[test]
fn stop_kills_every_descendant() {
    let f = fake("hang", LONG);
    f.wait_for("ready");
    f.run.stop();
    f.assert_family_dead();
    assert!(f.events.try_recv().is_err());
}

#[test]
fn drop_kills_every_descendant() {
    let f = fake("hang", LONG);
    f.wait_for("ready");
    let Fake { dir, run, events } = f;
    drop(run);
    let (tx, _) = mpsc::channel();
    Fake { dir, run: AgentRun { tx, driver: Mutex::new(None) }, events }.assert_family_dead();
}

#[test]
fn stop_answers_pending_permissions() {
    let f = fake("ask-cancel", LONG);
    f.next();
    f.next();
    f.run.stop();
    let got = fs::read_to_string(f.dir.path().join("cancelled")).unwrap();
    assert!(got.contains("session/cancel") && got.contains(r#""outcome": "cancelled""#) && got.contains("p-1"));
}

#[test]
fn failures() {
    let (kind, message) = fake("crash", LONG).failed();
    assert!(kind == FailKind::Other && message.contains("退出码 3") && message.ends_with("config is broken") && message.len() < 6000);
    assert_eq!(fake("login", LONG).failed().0, FailKind::NeedLogin);
    let f = fake("mode", LONG);
    assert!(f.failed().1.contains("受限模式") && !f.dir.path().join("prompted").exists());
}

#[test]
fn timeout_cleans_up() {
    let f = fake("hang", Duration::from_secs(8));
    assert_eq!(f.failed().0, FailKind::Timeout);
    f.assert_family_dead();
}

#[test]
fn exit_right_after_result_is_success() {
    assert_eq!(fake("hold", LONG).next(), AgentEvent::Done);
}

/// 主进程自己先没了，同一会话里的后代也要清掉。另开会话的这时已经认不出来，是已知限制
#[test]
fn crash_cleans_same_session() {
    let f = fake("orphans", LONG);
    assert!(f.failed().1.contains("退出码 5"));
    let read = |n| fs::read_to_string(f.dir.path().join(n)).unwrap();
    let alive = |p: &str| Command::new("kill").args(["-0", p]).stderr(Stdio::null()).status().unwrap().success();
    assert!(read("pids-group").split(' ').all(|p| !alive(p)));
    // 收拾测试自己留下的
    let _ = Command::new("kill").arg("-9").args(read("pids-session").split(' ')).stderr(Stdio::null()).status();
}
