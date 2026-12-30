# Wishfield · 愿野

一个很小的桌面游戏库：手机扫码当手柄，玩的时候可以问 AI，也可以让自己的 Code Agent 帮忙改游戏。

- **玩**：游戏是网页，按需安装，不打进客户端。手机打开二维码网页就是手柄，按键名字随游戏变。
- **问 AI**：在本机的小模型上回答，先查攻略和当前进度。玩家同意后才下载，不装也能查攻略。
- **帮我改**：接玩家电脑上已有的 Codex、Claude Code 或 Antigravity。改的是副本，平台检查范围并跑测试，玩家看过再启用，随时一键还原。

客户端用 Tauri 2，画面用系统自带的网页引擎，所以只有几 MB。

## 下载和安装

到 [Releases](https://github.com/pengqianhan/wishfield/releases) 下载客户端和游戏：

1. 客户端，选一个：
   - Mac（Apple 芯片，macOS 14 以上）：`Wishfield-…-macos-arm64.zip`，解压后把 Wishfield 拖进“应用程序”。
   - Windows（64 位）：`Wishfield-…-windows-x64-setup.exe`，双击安装。
2. `night-workshop.gamepack`：游戏《深夜工坊》。打开客户端，点“安装游戏”，选这个文件。

客户端还没有签名，第一次打开会被系统拦下。先确认文件是从这里下载的，再放行：

- Mac：到“系统设置 → 隐私与安全性”往下翻，点“仍要打开”，见 [Apple 的说明](https://support.apple.com/zh-cn/102445)。
- Windows：提示“Windows 已保护你的电脑”时，点“更多信息”，再点“仍要运行”，见[微软的说明](https://learn.microsoft.com/windows/apps/package-and-deploy/smartscreen-reputation)。开了“智能应用控制”的电脑可能会直接拦住。防火墙询问时要选允许，不然手机连不上。

## 开发

需要 Rust 和 Node（Node 只用来打包和跑测试）。

```bash
cargo test                                   # 逻辑测试
tools/pack.sh night-workshop  # 打游戏包到 dist/packs/
tools/app.sh  # 打 Mac 版到 dist/Wishfield.app
```

命令行参数：`--install 包.gamepack` 安装游戏，`--play id` 直接打开，`--test id` 跑这个游戏自带的测试，`--data 文件夹` 换数据目录。

真实客户端的测试在 `tests/e2e/`。**测试一律不出声、不抢焦点**：测试版编译时就写死了静音，窗口待在最底层；要用浏览器测时，另开独立实例并加 `--mute-audio`。声音只量电平，不从扬声器放出来。全屏测试要加 `FULLSCREEN=1`，别在有人用电脑时跑。

内部名字没有改：Rust 包名 `ai-game-platform`、应用标识 `dev.aigameplatform.app`。后者决定存档放在哪，改了玩家的存档会丢。

跑之前先编译带遥控口子的测试版：`cargo build --release -p ai-game-platform --features remote --target-dir target/remote`。

| 系统 | 情况 |
|---|---|
| macOS 14 以上，Apple 芯片 | 实测过，没有签名和公证 |
| Windows，64 位 | 在 GitHub 的 Windows 机器上自动测过安装、打开、游戏自带的测试和卸载（`tests/windows.ps1`）。那台机器没有显卡，还没在普通电脑上用真手机玩过。没有签名。玩的时候不会阻止电脑熄屏 |
| Linux | 只写好了构建配置（`.github/workflows/build.yml`），还没编译和实测 |

图标原稿在 `design/icon/`，改完跑 `tools/icons.sh`。

## 目录

`app/` 窗口和命令 · `crates/core/` 全部逻辑 · `ui/` 库界面 · `sdk/` 给游戏用的接口和手机页 · `games/` 游戏包源码 · `docs/` [接入新游戏](docs/ADD-A-GAME.md)、[接口约定](docs/CONTRACT.md)

## 许可

代码用 [MIT](LICENSE)。第三方代码和素材见 [NOTICE.md](NOTICE.md)。
