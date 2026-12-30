//! 最小的 ACP 客户端（协议版本 1）：标准输入输出上的 JSON-RPC，每行一条。
//! https://agentclientprotocol.com/protocol/v1/overview
//! 不声明 fs 和 terminal 能力，Agent 用自己的工具读写，受它自己的沙箱和权限管。
use super::{classify, fail, AgentEvent, End, Fail, FailKind, Io, PermOption, Protocol};
use serde_json::{json, Value};
use std::{collections::HashMap, path::Path};

const INIT: u64 = 1;
const NEW: u64 = 2;
const PROMPT: u64 = 3;

pub struct Acp {
    cwd: String,
    prompt: String,
    /// 会话建好后必须处在这个模式，否则不发提示词
    mode: Option<&'static str>,
    /// session/new 的 _meta
    meta: Value,
    session: Option<String>,
    /// 工具调用 id → 标题。后续更新可以不带标题
    titles: HashMap<String, String>,
    /// 还没回答的权限请求：原样的 JSON-RPC id 和可选项
    asks: HashMap<String, (Value, Vec<String>)>,
}

impl Acp {
    pub fn new(cwd: &Path, prompt: &str) -> Self {
        Acp { cwd: cwd.to_string_lossy().into(), prompt: prompt.into(), mode: None, meta: Value::Null, session: None, titles: HashMap::new(), asks: HashMap::new() }
    }
    pub fn require_mode(mut self, mode: &'static str) -> Self {
        self.mode = Some(mode);
        self
    }
    pub fn meta(mut self, meta: Value) -> Self {
        self.meta = meta;
        self
    }

    fn reply(&mut self, id: u64, r: &Value, io: &Io) -> Option<End> {
        match id {
            INIT => {
                if r["protocolVersion"] != 1 {
                    return Some(Err(fail(FailKind::Other, format!("协议版本对不上：{}", r["protocolVersion"]))));
                }
                let mut p = json!({"cwd": self.cwd, "mcpServers": []});
                if !self.meta.is_null() {
                    p["_meta"] = self.meta.clone();
                }
                request(io, NEW, "session/new", p);
            }
            NEW => {
                let Some(s) = r["sessionId"].as_str() else {
                    return Some(Err(fail(FailKind::Other, "Agent 没有建好会话")));
                };
                let mode = r["modes"]["currentModeId"].as_str();
                if self.mode.is_some() && self.mode != mode {
                    return Some(Err(fail(FailKind::Other, format!("Agent 没有进入受限模式（现在是 {}），为了安全没有继续", mode.unwrap_or("未知")))));
                }
                request(io, PROMPT, "session/prompt", json!({"sessionId": s, "prompt": [{"type": "text", "text": self.prompt}]}));
                self.session = Some(s.into());
            }
            PROMPT => {
                return Some(match r["stopReason"].as_str() {
                    Some("end_turn") => Ok(()),
                    Some("refusal") => Err(fail(FailKind::Other, "Agent 拒绝了这个要求")),
                    Some("max_tokens" | "max_turn_requests") => Err(fail(FailKind::Other, "Agent 做到一半就到了单次上限")),
                    other => Err(fail(FailKind::Other, format!("Agent 没有做完（{}）", other.unwrap_or("没说原因")))),
                });
            }
            _ => {}
        }
        None
    }

    fn update(&mut self, u: &Value, io: &Io) {
        match u["sessionUpdate"].as_str() {
            Some("agent_message_chunk") => {
                if let Some(t) = u["content"]["text"].as_str() {
                    io.emit(AgentEvent::Text(t.into()));
                }
            }
            Some(kind @ ("tool_call" | "tool_call_update")) => {
                let title = self.title(u);
                // 没有状态的更新只是补充内容，不用告诉玩家
                let status = u["status"].as_str().or((kind == "tool_call").then_some("pending"));
                if let Some(status) = status {
                    io.emit(AgentEvent::Tool { title, status: status.into() });
                }
            }
            _ => {}
        }
    }

    fn title(&mut self, call: &Value) -> String {
        let id = call["toolCallId"].as_str().unwrap_or_default();
        if let Some(t) = call["title"].as_str() {
            self.titles.insert(id.into(), t.into());
        }
        self.titles.get(id).cloned().unwrap_or_else(|| "工具".into())
    }

    fn permission(&mut self, id: &Value, p: &Value, io: &Io) {
        let list = p["options"].as_array().into_iter().flatten();
        let options: Vec<PermOption> = list
            .map(|o| {
                let s = |k: &str| o[k].as_str().unwrap_or_default().to_string();
                PermOption { id: s("optionId"), name: s("name"), kind: s("kind") }
            })
            .collect();
        let key = id.to_string();
        self.asks.insert(key.clone(), (id.clone(), options.iter().map(|o| o.id.clone()).collect()));
        let call = &p["toolCall"];
        io.emit(AgentEvent::Permission { id: key, title: self.title(call), detail: detail(call), options });
    }
}

/// 标题是 Agent 自己写的，不能全信，所以把命令和路径也完整列出来
fn detail(call: &Value) -> String {
    let mut out = vec![];
    if let Some(k) = call["kind"].as_str() {
        out.push(k.to_string());
    }
    out.extend(call["locations"].as_array().into_iter().flatten().filter_map(|l| l["path"].as_str()).map(String::from));
    for c in call["content"].as_array().into_iter().flatten() {
        out.extend(c["path"].as_str().or(c["content"]["text"].as_str()).map(String::from));
    }
    match &call["rawInput"] {
        Value::Null => {}
        v => out.push(serde_json::to_string_pretty(v).unwrap_or_default()),
    }
    out.join("\n")
}

fn send(io: &Io, mut v: Value) {
    v["jsonrpc"] = "2.0".into();
    io.send(format!("{v}\n"));
}
fn request(io: &Io, id: u64, method: &str, params: Value) {
    send(io, json!({"id": id, "method": method, "params": params}));
}

fn error(e: &Value) -> Fail {
    let mut text = e["message"].as_str().unwrap_or("未知错误").to_string();
    let data = &e["data"];
    if let Some(more) = data.as_str().or(data["details"].as_str()).or(data["message"].as_str()).filter(|m| !text.contains(m)) {
        text = format!("{text}：{more}");
    }
    let mut f = classify(text);
    // -32000 是协议规定的“需要登录”，但有的 Agent 也拿它报额度问题
    if e["code"] == -32000 && f.kind == FailKind::Other {
        f.kind = FailKind::NeedLogin;
    }
    f
}

impl Protocol for Acp {
    fn begin(&mut self, io: &mut Io) {
        let caps = json!({"fs": {"readTextFile": false, "writeTextFile": false}, "terminal": false});
        let info = json!({"name": "ai-game-platform", "title": "Wishfield", "version": env!("CARGO_PKG_VERSION")});
        request(io, INIT, "initialize", json!({"protocolVersion": 1, "clientCapabilities": caps, "clientInfo": info}));
    }

    fn line(&mut self, line: &str, io: &mut Io) -> Option<End> {
        // 有的程序会往标准输出打日志，不是 JSON 就跳过
        let v: Value = serde_json::from_str(line).ok()?;
        let id = &v["id"];
        match v["method"].as_str() {
            Some("session/update") if v["params"]["sessionId"].as_str() == self.session.as_deref() => self.update(&v["params"]["update"], io),
            Some("session/request_permission") if !id.is_null() => self.permission(id, &v["params"], io),
            // 不支持的请求也必须回，不然对方会一直等
            Some(m) if !id.is_null() => send(io, json!({"id": id, "error": {"code": -32601, "message": format!("Method not found: {m}")}})),
            Some(_) => {}
            None if v["error"].is_object() => return Some(Err(error(&v["error"]))),
            None => return self.reply(id.as_u64()?, &v["result"], io),
        }
        None
    }

    fn answer(&mut self, perm: &str, option: &str, io: &mut Io) {
        let Some((id, options)) = self.asks.remove(perm) else { return };
        let outcome = if options.iter().any(|o| o == option) { json!({"outcome": "selected", "optionId": option}) } else { json!({"outcome": "cancelled"}) };
        send(io, json!({"id": id, "result": {"outcome": outcome}}));
    }

    fn cancel(&mut self, io: &mut Io) -> bool {
        let Some(s) = &self.session else { return false };
        send(io, json!({"method": "session/cancel", "params": {"sessionId": s}}));
        for (id, _) in std::mem::take(&mut self.asks).into_values() {
            send(io, json!({"id": id, "result": {"outcome": {"outcome": "cancelled"}}}));
        }
        true
    }
}
