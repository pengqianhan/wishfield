# 接入新游戏

游戏是一个网页文件夹，加一份 `game.json`。最小的完整例子在 `tests/fixtures/probe/`。

## 1. 放好文件

- 入口是一个 HTML 文件，引用的脚本、图片都放在包里，用相对路径。游戏运行时连不了外网，CDN 上的库要下载进来。
- 图片用 WebP，声音用 AAC 或 MP3。包越小，玩家装得越快。

## 2. 写 `game.json`

```json
{
  "schema": 1,
  "id": "my-game",
  "version": "1.0.0",
  "title": { "zh": "我的游戏", "en": "My Game" },
  "summary": { "zh": "一两句话说清怎么玩。", "en": "Say what you do in a sentence or two." },
  "entry": "index.html",
  "cover": "cover.jpg",
  "players": { "min": 1, "max": 2 },
  "languages": ["zh"],
  "pad": { "stick": true, "look": false, "buttons": [{ "zh": "跳", "en": "Jump" }] },
  "guide": { "zh": "guide.zh.md", "en": "guide.en.md" },
  "mods": { "editable": ["src/**/*.js"], "context": ["index.html", "guide.zh.md"] },
  "tests": [{ "id": "start", "title": { "zh": "能开始玩", "en": "Starts" }, "file": "tests/start.js", "query": "mute", "timeout": 60 }]
}
```

- `languages`：游戏里真正有的语言。界面和按键名总是中英双语。
- `pad`：最多 4 个按键。`look` 为真时，手机右半屏滑动看镜头。
- `mods.editable`：玩家的 Agent 能改哪些文件。`context` 只给它看。`game.json` 和测试永远改不了。
- 封面用 16:9，建议 2560×1440，从游戏画面截取，不带文字和按钮；主角放中间，两侧会裁掉一些。

## 3. 接手柄

```js
import { connectPads } from '/sdk/pads.js';
const pads = connectPads({ stick: true, buttons: ['跳', '冲'] });

function frame() {
  for (const p of pads.players) {
    p.x; p.y;            // 摇杆，-1 到 1，上和左是负
    p.isDown(0);         // 按着
    p.wasPressed(0);     // 刚按了一下，快速点按也不会漏
    p.takeLook();        // 上次之后滑动了多少
  }
}
pads.setLayout({ buttons: ['确定'] });             // 换所有人的按键
pads.setLayout({ buttons: ['飞针'] }, player.id);  // 只换一个人的
pads.vibrate(player.id, 80);
pads.message(player.id, '你是布布');
```

`pads.on(事件, 函数)` 有 `ready`、`join`、`leave`、`disconnect`、`reconnect`、`down`、`up`。
键盘仍可直接用浏览器事件；`Esc` 留给平台退出全屏。

## 4. 告诉平台玩到哪了

“问 AI”和“帮我改”靠它判断情况，每秒报一次就够，没变化不会发送。

```js
import { platform } from '/sdk/platform.js';
platform.report({
  section: '第三章第 1 节「嘘」',
  task: '压住地板钉',            // 屏幕上的任务提示原文
  expectedArea: '营房',          // 任务该在哪里做
  actualArea: '狂奔走廊',        // 玩家实际在哪里
});
```

两个地点连续 8 秒对不上，平台就认为流程出了问题，会建议“帮我改”。所以落在后面的玩家不要算对不上，只报走过头。
没有明确分段的地方，两项都留空。程序报错平台会自己收集。

`platform.lang` 是玩家选的语言。`platform.save(键, 值)` 和 `platform.load(键)` 存档，每个游戏各存各的，换成改版也不会丢。平台里不用玩家点击就能出声。

## 5. 写攻略

中英各一份 Markdown。平台按标题切块检索，所以每一块都要能单独读懂：带上章节名和角色名，引用屏幕上的提示原文，写清谁站在哪里、按哪个键，60 到 250 字最好。

### 课堂笔记（可选）

`game.json` 里写 `"notes": "notes.json"`，平台顶栏和手机上就会出现“笔记”。格式：

```json
{ "chapters": [{ "name": "第一关「切字铺」", "title": "分词", "source": "出处", "pages": [
  { "tag": "这一关", "parts": [{ "h": "小标题", "p": "正文" }, { "formula": "a = b" }, { "fig": "<svg …>" }, { "p": "出处", "url": "https://…" }, { "h": "答案", "p": "…", "hidden": true }] }] }] }
```

玩中文版时，“问 AI”会连笔记一起查，并写明出自哪一关。`pads.setLayout` 里带上 `note: 3`，手机就从第三章翻开。游戏开着时，同一个 Wi-Fi 里的人都能读到这份笔记，别放不想公开的内容。

## 6. 写测试

每个测试是一段函数体，能用 `t`：

```js
await t.until(() => window.__game?.ready, 30, '进入游戏');
t.check(__game.players.length === 2, '应该有两个玩家');
```

测试在真实客户端的游戏页面里跑，结果决定改版能不能启用，所以要挑“坏了就没法玩”的地方。最好先证明它能抓住错误：把一个旧 bug 放回去，看它是不是真的失败。
测试脚本只从原版读取。它和游戏在同一个页面里，能防住改坏，防不住故意骗测试的代码，所以玩家启用前仍会看到改动摘要。

## 7. 打包和检查

```bash
tools/pack.sh my-game
"dist/Wishfield.app/Contents/MacOS/wishfield" --install dist/packs/my-game.gamepack
"dist/Wishfield.app/Contents/MacOS/wishfield" --test my-game
```

安装时会检查 `game.json`，不对会说明原因。
