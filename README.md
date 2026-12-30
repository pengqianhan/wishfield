# Wishfield · 愿野

一个很小的桌面游戏库：手机扫码当手柄，玩的时候可以问 AI，也可以让自己的 Code Agent 帮忙改游戏。

- **玩**：游戏是网页，按需安装，不打进客户端。手机打开二维码网页就是手柄，按键名字随游戏变。
- **问 AI**：在本机的小模型上回答，先查攻略和当前进度。玩家同意后才下载，不装也能查攻略。
- **帮我改**：接玩家电脑上已有的 Codex、Claude Code 或 Antigravity。改的是副本，平台检查范围并跑测试，玩家看过再启用，随时一键还原。

客户端用 Tauri 2，画面用系统自带的网页引擎，所以只有几 MB。

## 下载和安装

需要 Apple 芯片的 Mac，macOS 14 以上。到 [Releases](https://github.com/pengqianhan/wishfield/releases) 下载两个文件：

1. `Wishfield-…-macos-arm64.zip`：客户端。解压后把 Wishfield 拖进“应用程序”。
2. `night-workshop.gamepack`：游戏《深夜工坊》。打开客户端，点“安装游戏”，选这个文件。

客户端还没有 Apple 的签名和公证，第一次打开会被拦下。确认文件是从这里下载的，再到“系统设置 → 隐私与安全性”往下翻，点“仍要打开”，见 [Apple 的说明](https://support.apple.com/zh-cn/102445)。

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
| Windows、Linux | 只写好了构建配置（`.github/workflows/build.yml`），还没编译和实测。已知要补：Windows 上窗口被完全盖住时，自动测试可能会停 |

图标原稿在 `design/icon/`，改完跑 `tools/icons.sh`。

## 目录

`app/` 窗口和命令 · `crates/core/` 全部逻辑 · `ui/` 库界面 · `sdk/` 给游戏用的接口和手机页 · `games/` 游戏包源码 · `docs/` [接入新游戏](docs/ADD-A-GAME.md)、[接口约定](docs/CONTRACT.md)

## 许可

代码用 [MIT](LICENSE)。第三方代码和素材见 [NOTICE.md](NOTICE.md)。
