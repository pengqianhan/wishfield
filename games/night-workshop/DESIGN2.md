# 第二夜（第四到第六章）设计与约定

先读 [DESIGN.md](DESIGN.md)（世界尺度、接口、性能预算都有效），再读这里。第一夜（ch1–ch3）玩家反馈"难度和手感可以"，第二夜保持同样的难度曲线，但**每章换一套新能力**，不要重复第一夜的机关。

## 故事（全剧完结篇）
天亮后，修理匠发现八音盒自己好了，很高兴。他把铁铁修好，系上寄件标签，明早寄回家；布布的标签找不到，被放回"没人领"的纸箱。
铁铁发现自己的标签是撕破的，上面只写着"铁铁 和——"，后面断了。他说："标签不完整，不能寄。这是规定。"（其实是舍不得，嘴上不承认。）布布嘴硬："赶紧找到，赶紧走，我落个清静。"
当晚暴雨，另外半张标签被漏进来的雨水冲走了。两人一路追：

- **第四章《漏水的厨房》**：标签漂过水漫的厨房，最后被窗缝的风吹进客厅，夹进一本立体书。
- **第五章《立体书》**：两人掉进书里。书是一个叫**小满**的孩子自己画、自己剪的，主角是一只狐狸和一个铁皮人，两个人是最好的朋友。布布："长得像而已。"越往后翻越像他们自己。最后一页画着三个人：小满、狐狸、铁皮人，手拉手。原来他们本来就是一对，只是布布换过棉花、铁铁的发条停过，都不记得了。标签又被风卷上屋顶。
- **第六章《风向标》**：暴雨的屋顶，铁皮公鸡**司晨**收藏所有被风吹来的纸，管着风。打赢后发现他只是锈住了、转不动、心情差；两人给他上油，他把半张标签还回来：上面写着"布布 收"。合起来是"**铁铁 和 布布 收**，寄：小满"。布布用自己的线把标签缝起来。天亮，修理匠看见两个玩具靠在一起，标签缝得歪歪扭扭，把他们放进同一个盒子。最后一镜：盒子打开，光照进来，两人僵着装玩具，嘴角（布布的耳朵、铁铁的天线）动了一下。
  - 收尾对白参考：铁铁"你刚才哭了。" 布布"毛毡不会哭。是雨。" 铁铁"屋顶下的雨？" 布布"……闭嘴，上弦。"

台词：短、口语、有性格、有梗，不煽情过头；感情靠动作和停顿。布布急、嘴硬心软；铁铁慢半拍、讲规定、冷幽默。每句 ≤22 字。

## 新能力：`game.tool`
```js
game.tool(0, { label:'泡泡', model:Object3D, pose:'aim', hideLine:true, onPress(p){}, onHold(p,dt){}, onRelease(p){} })
game.tool(1, { label:'水枪', ... })     // build() 里就调用；def 传 null 恢复飞针/磁力
```
- 手机上能力键的名字会跟着变成 `label`（≤3 字）。**台词和提示里一律用这个名字**，写成"按住“水枪”"。没有叫"能力"的键。
- 按下能力键时：如果瞄准到了 `game.target`，照旧触发目标；否则用工具。第一人称工具为主，目标为辅。
- `by:'needle'` 仍表示布布的目标，`by:'magnet'` 仍表示铁铁的目标（只是代号，和工具名无关）。
- `model` 握在手里（原点=握把，+Z=枪口/前方，长约 0.5–0.9）；`p.avatar.socket('hand')` 仍可取到手的位置。
- `p.aim = Vector3|null`：工具朝哪瞄，手臂会跟着抬。工具要**自动瞄准**：优先选前方 ±35° 内最近的有意义的东西，没有就朝正前方。手机玩家没有精细瞄准。
- `p.toolOn` 是否正按着；`p.stopTool()` 强制松开。死亡、锁定、换场时会自动 onRelease。

## 新动作和物理
```js
p.pose('aim'|'glide'|'paddle'|'swim'|…)     // 泡在水里自动 swim，滑翔自动 glide，按住工具自动用 tool.pose
p.avatar.stroke("L"|"R"?)                    // paddle 姿势下划一桨；桨用 setTool/tool.model，桨叶在 +Z 端，布布默认右侧、铁铁默认左侧
// 伞：滑翔时工具 +Z 朝上，伞面做在 +Z 端；落地要收伞面。喷口位置用 p.avatar.socket("tool")
p.gliding = { fall:2.2, speed:8 } | null     // 空中慢降滑翔
p.rider = (p, dt) => { p.pos.set(...); p.yaw = … } | null   // 坐在船、木马、泡泡里：每帧自己摆位置，不走物理；p.input 仍可读
p.push.add(vec)                              // 这一帧的外力加速度
game.water({ pos, size, level, flow:[x,0,z], heightAt?(x,z,t) }) → w   // 会浮起来、能游、贴着水面能跳上 ≤1.3 高的岸；w.level、w.flow、w.enabled 可随时改。只管物理，水面模型自己做
game.waterAt(pos) → w | null
game.wind({ pos, size, force:[x,y,z], enabled }) → w    // 盒形风区，force 是加速度。滑翔吃满，空中 55%，站着 30%。重力约 26–38；滑翔时 [0,16,0] 左右就能稳稳上升
game.shareView({ yaw, update(camera, dt) } | null)      // 两人共用一个全屏镜头（划船、横版、小游戏）；yaw 决定摇杆方向；HUD 照常
game.speaker(id, { name, svg, voice:'clock'|'bubu'|'tietie', pitch })   // 新角色的名牌和头像，之后 game.say(id, …)。svg 用 viewBox 0 0 64 64，嘴 class="nw-mouth"，眼睛 class="nw-eye"
```

## 新特效（`src/fx2.js`，挂在 game.fx 上；可能晚几分钟到位，调用时用 `fx.xxx?.()`）
```js
fx.splash(pos, strength 0..1)   fx.ripple(pos, radius)   fx.bubblePop(pos, radius)   fx.steam(pos, amount)
fx.paper(pos, n)                 // 碎纸片翻飞
fx.feathers(pos, n)              // 铁皮羽毛
fx.lightning(from, to)           // 一道闪电，自带闪光（不加灯）
fx.jet() → { set(from, to, power 0..1), visible, dispose() }        // 水柱：有弧度、有飞沫
fx.gust() → { set(from, dir, length, power), visible, dispose() }   // 一股可见的风：流线 + 叶子
fx.lightCone() → { set(from, dir, length, angle, power), visible, dispose() }   // 手电光柱（体积光，不照亮物体，要照亮自己加 spot）
fx.rain({ center:Vector3, size:[x,y,z], amount 0..1, wind:[x,z] }) → { center, amount, wind, stop() }   // 跟着 center 走的雨
```

## 新声音（audio.js，可能晚几分钟到位；不存在的名字只会警告一次）
- 音乐：`ch4` `ch5` `ch6` `roof`（屋顶决战） `finale`（大结局，双主题合在一起）
- 音效：`bubble bubblePop splash waterDrop paddle steamHiss fridge spoonTing cut pageTurn paperUnfold paperRip flashOn flashOff inkSplat thunder umbrellaOpen umbrellaClose fanBlow featherClang roosterCrow roosterHurt oilSquirt weatherSpin boxOpen timerRing`
- 循环：`jet rain storm fan fire water fridgeHum`

## 每章必须有
1. **开场过场**（2–4 镜，≤15 秒）和**收尾过场**。
2. **教学段**：安全的地方先各自试玩新能力，再一起用。
3. 至少 4 个**结构不同**的双人谜题，两人都必须动，互相依赖，逐步变难；其中至少一个是"一边操作一边喊"的沟通谜题或节奏配合。
4. 一段**奇观/速度段**（划船、纸龙追逐、滑翔），手机能震、镜头会晃。
5. 一个**可选的对战小游戏**（It takes 30 秒，两人互相比分，有输赢吐槽台词，靠近一个小机关按能力键开始，结束回到原地；不挡主线）。
6. 10–14 枚铜纽扣，1–2 个好玩的无用彩蛋互动。
7. 时长 5–7 分钟；约每 45–60 秒一个检查点；同一步卡 40 秒给提示。
8. 不能有软锁：任何一人在任何时刻掉落、死亡，或两人分处机关两侧，都要能继续。谜题解开的状态要保留。

## 第一夜踩过的坑
- 目标在镜头背后会被跳过、也看不见标记：机关放在前进方向一侧。会移动的 hold 目标，`range` 按最远位置算。
- 检查点要由"谜题已解开"来激活，不能只看位置，否则一个人倒下就跳关；但也别让落后的人被困。
- 按住能力时人还能走，防止玩家抬自己、走自己造的桥。
- 镜头侧（玩家身后 7 单位内）不要有高过 1.5 又没碰撞的东西；`col.data.noCam` 可让镜头忽略某个碰撞。
- `stage.setMood` 的 `sun.intensity` ≥3 影子才扎实；电视偏暗，宁可亮一点：玩家脚下、下一个落点、机关三样要一眼看清。能走的面和背景要有明显的明度差。
- 灯的数量（包括 visible 切换）中途变化会触发重编译卡顿：灯一开始就建好，用 intensity 开关。
- 只在离得远时隐藏分段（见 ch1/ch2 的 sections 做法），绘制 ≤350、三角形 ≤80 万（分屏两视角加阴影的总数，两个主角已占约 30 万）。
- 脚本注入输入"能通过"不等于真人能过：最后要用真键盘事件实时跑关键谜题。
- 过场对焦默认对准 look 点；可用 `focus` 指定距离。

## 测试
- `http://localhost:4321/games/night-workshop/?ch=4&kb=1&mute=1&nocut=1`，`__game.warp(i)`、`__game.god`、`__game.auto=[(p,inp)=>({...}), …]`。
- 键盘：布布 WASD、空格、左 Shift、E、Q；铁铁 方向键、回车、右 Shift、`.`、`/`。
- 机器是共用的：同一时间最多开 1 个无头 Chrome，用完关掉；不要 `pkill`，只结束自己启动的进程。

## 新到的写实素材（已经下载好，`game.assets.has(name)` 为真；记得写进章节的 `assets` 列表才会加载）
尺寸为世界单位 [宽 x, 高 y, 深 z]：
brass_pan_01 [3.8,1.1,9.0] · brass_pot_01 [6.0,5.8,6.0] · brass_pot_02 [7.3,2.2,6.0] · jug_01 [5.5,4.2,3.4] · pot_enamel_01 [5.3,3.6,3.6] · lemon [1.4,1.9,1.4] · food_apple_01 [2.0,1.7,1.9] · food_lime_01 [1.2,1.5,1.2] · yellow_onion [1.4,1.7,1.4] · croissant [4.0,1.2,1.5] · carrot_cake [4.5,2.0,4.5] · wooden_bowl_01 [6.3,1.9,6.2] · wooden_bowl_02 [2.6,1.5,2.5] · wooden_spoon [1.7,0.5,5.6] · wooden_cutting_board [9.0,0.8,4.9] · tea_set_01 [18.4,3.3,9.7]（4 万面，最多用一次） · multi_cleaner_bottle [1.8,4.6,1.8] · electric_stove [10.1,17.2,13.0] · vintage_electric_kettle [6.4,6.1,5.0]
planter_pot_clay [5.3,4.4,5.3] · garden_gnome [5.2,12.0,4.2] · watering_can_metal_01 [3.8,3.9,9.0] · modular_metal_gutter [45.4,36.9,30.3]（一组零件摆在一起，用前先看结构） · industrial_pipe_lamp [3.7,7.3,5.2] · wicker_basket_01 [7.7,2.3,5.9] · vintage_flashlight [1.9,2.9,6.1] · stationery_supplies [6.0,3.3,1.7]
新材质：`mats.get('roofTile')`（陶瓦照片贴图）、`mats.get('tileWhite')`（长条白瓷砖照片贴图）。
`src/fx2.js` 已到位，所有新特效可以直接用。
