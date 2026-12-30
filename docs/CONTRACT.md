# 接口约定（实现以此为准）

外壳是 Tauri 2（`app/`），逻辑全部在 `crates/core`（crate 名 `core-kit`，不依赖 Tauri，能单独 `cargo test`）。
原则：小、少依赖、空闲时零轮询。注释用简体中文，只写必要的。代码标识符用英文。

## 目录
- `crates/core/src/`：`manifest.rs` 说明文件和校验；`library.rs` 安装/列出游戏；`hub.rs` 手柄服务；`state.rs` 游戏状态和异常判断；`mods.rs` 副本/检查/启用/还原；`agents/` 接 Code Agent；`ask.rs` 本地小模型问答
- `app/src/`：Tauri 外壳、命令、游戏 webview、自定义协议
- `ui/`：库界面。纯 HTML/CSS/JS，无框架无构建
- `sdk/`：`platform.js`（游戏用）、`pads.js`、`pad.html`（手机页）、`harness.js`（自动测试）
- `games/<id>/`：游戏包源码。`tools/`：打包脚本。数据目录 `<data>`：由外壳传入

## 说明文件 `game.json`
```json
{ "schema": 1, "id": "night-workshop", "version": "1.0.0",
  "title": {"zh": "深夜工坊", "en": "Night Workshop"}, "summary": {"zh": "", "en": ""},
  "entry": "index.html", "cover": "cover.jpg", "players": {"min": 2, "max": 2}, "languages": ["zh"],
  "pad": {"stick": true, "look": true, "buttons": [{"zh": "跳", "en": "Jump"}]},
  "guide": {"zh": "guide.zh.md", "en": "guide.en.md"},
  "mods": {"editable": ["src/**/*.js"], "context": ["DESIGN.md"]},
  "tests": [{"id": "boot", "title": {"zh": "", "en": ""}, "file": "tests/boot.js", "query": "kb&mute", "timeout": 60}],
  "credits": "assets/CREDITS.md" }
```
- id 匹配 `^[a-z0-9][a-z0-9-]{1,40}$`；所有路径必须是包内相对路径，不含 `..`、绝对路径、反斜杠、符号链接。
- `editable` 永远不能覆盖 `game.json`、`tests/**`、`sdk/**`；即使说明文件写了也要排除。
- 游戏包 `.gamepack` 是 zip，根目录就是 `game.json`。安装到 `<data>/games/<id>/`，这就是原版，平台之后只读它。

## 改版（mods）
- `<data>/mods/<gameId>/<modId>/`：`mod.json`、`files/`（只放改过的文件，叠在原版上）、`work/`（Agent 的工作区，结束就删）。
- `<data>/mods/<gameId>/active.json`：`{"mod": "<modId>"}`；删掉它就是一键还原。
- 工作区只放 `editable` 和 `context` 文件（叠加当前启用的改版），外加平台生成的 `AGENTS.md`（平台知识、玩家要求、游戏状态）。不放测试和 `game.json`。
- Agent 停下后：对比工作区。改动、新增在 `editable` 内的收下；其他任何改动、删除、符号链接 → `rejected`，附原因。没有改动 → `empty`。
- 收下的文件写进 `files/`，记录每个文件的 SHA-256 和原版 version。启用时、启动游戏时都核对，不符就不用改版，退回原版。
- 状态：`preparing → working → checking → testing → ready → enabled`，或 `rejected | failed | cancelled | empty`。只有 `ready`/`enabled`/曾启用过的能启用。测试由外壳跑，core 提供 `set_test_result`。

## Rust 接口（core）
```rust
// mods.rs
pub struct ModStore { /* data_dir */ }
impl ModStore {
  pub fn new(data: PathBuf) -> Self;
  pub fn prepare(&self, game: &InstalledGame, request: &str, agent: &str, lang: Lang, state: &serde_json::Value) -> Result<ModInfo>; // 建工作区
  pub fn collect(&self, game: &InstalledGame, mod_id: &str) -> Result<ModInfo>;   // 检查范围，收下改动，删工作区
  pub fn set_test_result(&self, game: &str, mod_id: &str, results: Vec<TestResult>) -> Result<ModInfo>; // 全过 → ready，否则 failed
  pub fn enable(&self, game: &InstalledGame, mod_id: &str) -> Result<ModInfo>;
  pub fn restore(&self, game: &str) -> Result<()>;
  pub fn active(&self, game: &InstalledGame) -> Option<ModInfo>;                  // 核对过哈希的
  pub fn list(&self, game: &str) -> Vec<ModInfo>;
  pub fn overlay(&self, game: &str, mod_id: &str) -> PathBuf;                     // files/ 目录
  pub fn diff(&self, game: &InstalledGame, mod_id: &str) -> Result<Vec<FileDiff>>; // {path, added, removed, unified}
}
// agents/mod.rs —— 每个 Agent 一个小适配器文件：codex.rs antigravity.rs claude.rs；acp.rs 是共用的 ACP 客户端
pub enum AgentEvent { Text(String), Tool{ title:String, status:String }, Permission{ id:String, title:String, detail:String, options:Vec<PermOption> }, Done, Failed{ kind:FailKind, message:String } }
pub enum FailKind { NotInstalled, NeedLogin, NeedAdapter, Quota, Timeout, Other }
pub fn detect() -> Vec<AgentStatus>;  // {id, name, installed, version, needs_adapter, vendor}，只在调用时查，不轮询
pub fn start(agent:&str, cwd:&Path, prompt:&str, data:&Path, on:Box<dyn Fn(AgentEvent)+Send+Sync>) -> Result<AgentRun>;
impl AgentRun { pub fn answer(&self, perm_id:&str, option_id:&str); pub fn stop(&self); /* 清掉整组进程；Drop 也会清 */ }
// ask.rs
pub fn status(&self) -> AskStatus; pub fn install(&self, on_progress) ; pub fn ask(&self, q, lang, guide, state, on_token) -> Answer; pub fn uninstall(&self);
```

## 安全
- 局域网监听只提供手机页和 `/pad`。其他一律 404。游戏连接是另一个只绑 127.0.0.1 的端口，要一次性令牌。
- 游戏 webview 没有任何 Tauri 权限；存储按游戏分开。
- Agent 的权限请求一律转给玩家；不默认全部允许。平台不碰任何登录凭证。
- 测试脚本和测试参数只从原版读取。
