# 《深夜工坊》设计与模块约定

双人合作 3D 平台冒险，分屏，两部手机当手柄，电视横屏显示。原创角色和故事；不要使用任何现有游戏的角色、名字、关卡或台词。
目标：看起来写实、手感扎实、有成熟游戏的完成度。所有给玩家看的文字用简体中文，短句，有点幽默。

## 故事
深夜，老修理匠睡了。工作台上的八音盒停了，它是工坊里所有玩具的"心跳"，天亮前不重新上弦，玩具们就再也醒不过来。
两个互相看不顺眼的玩具被迫搭档：
- **布布**（玩家 1，`kind:'bubu'`，暖橙色）：手缝的毛毡小狐狸，纽扣眼睛，背一根缝衣针，腰上挂线轴。急性子、嘴快。能力：**飞针引线**。
- **铁铁**（玩家 2，`kind:'tietie'`，青绿色）：发条铁皮机器人，漆面斑驳，背后有发条钥匙，右臂是马蹄形磁铁。慢半拍、爱讲道理。能力：**磁力**。
- 旁白角色 `clock`：老座钟"滴答爷爷"，话少，毒舌。

章节：1 工作台（教学，大量工具）→ 2 书架与钟表内部（齿轮、摆锤、垂直攀爬）→ 3 Boss"捕鼠夹将军"（老捕鼠夹、弹簧、废零件拼成的机械怪，守着八音盒）→ 结局。

## 世界尺度与坐标
- 1 单位 = 5 厘米（现实毫米 × 0.02）。角色高 1.2，半径 0.35。扳手长约 5，台灯高约 17。
- Y 朝上。每章从原点附近出发，**整体朝 -Z 前进**（可以拐弯、爬高）。模型正面朝 +Z，朝向角 yaw = atan2(dir.x, dir.z)。
- 跑速 6.5；单跳高 1.9、远 4；二段跳总高 3.2、远 7；加空中冲刺约 9.5。
  设计时留余量：必经的坎高 ≤1.5（单跳）或 ≤2.7（二段跳），缺口 ≤3（单跳）、≤5.5（二段跳）、≤7.5（加冲刺）。平台宽 ≥2。

## 操作（手机）
左侧摇杆移动；按钮 0 跳（可二段跳）、1 冲刺、2 能力（点按或按住）、3 喊话。右半屏空白处滑动转镜头。
能力自动瞄准视野内最近的可用目标，不需要手动瞄准。

## 文件与负责人（只改自己的文件；要改约定先在回复里说明）
| 文件 | 内容 |
|---|---|
| `src/physics.js` `src/player.js` `src/camera.js` `src/game.js` `src/main.js` `index.html` | 核心（主负责人） |
| `src/characters.js` | 两个主角的模型和程序动画 |
| `src/stage.js` `src/materials.js` `src/assets.js` | 渲染管线、光照氛围、材质、模型加载 |
| `src/fx.js` | 粒子、线、磁力光束、冲击波等特效 |
| `src/audio.js` | 程序合成的音乐和音效 |
| `src/ui.js` `ui.css` | 标题、章节卡、HUD、对话、提示、结算 |
| `src/chapters/ch1.js` `ch2.js` `ch3.js` | 三个章节 |

技术：原生 ES 模块，无构建。`import * as THREE from 'three'`，附加模块 `three/addons/...`（three r187，WebGLRenderer）。不访问外网，不加依赖。
代码注释简短，用中文。目标机器：M1 Pro，1080p 分屏 60 帧。每章可见绘制调用 ≤350，三角形 ≤80 万；重复物体用 InstancedMesh 或合并几何。

---

## 接口

### stage.js — `createStage(container)` → stage
```js
stage.scene                      // 当前章节场景（换章时清空）
stage.renderer
stage.setMood({                  // 可带 seconds 平滑过渡
  background, fog:[color, near, far], hemi:[sky, ground, intensity],
  sun:{ color, intensity, dir:[x,y,z] },   // 唯一投影光，从 dir 方向照来；阴影范围自动跟随玩家
  exposure, bloom:{strength, threshold}, dof:{ focusRange, strength }, vignette, tint, env: 0..1 // 环境反射强度
}, seconds = 0)
stage.addLight({ type:'point'|'spot', pos, color, intensity, distance, target, angle }) → light   // 不投影，每章 ≤6
stage.focus(vec3a, vec3b)        // 每帧调用：阴影范围中心
stage.render(views, dt)          // views: [camera] 全屏 或 [cameraL, cameraR] 左右分屏（中间细分割线）；相机宽高比由 stage 设置
stage.clear()                    // 换章：移除并释放场景内容
stage.quality                    // 'high'|'medium'|'low'，根据帧时间自动降级（先降像素比，再关景深）
```
两半画面共用一个 HDR 缓冲，后期（景深、泛光、调色、暗角、轻微颗粒）对整屏做一次。阴影贴图每帧只更新一次。微缩景深是画面关键：近处和远处虚化，角色附近清晰。

### materials.js — `createMaterials(renderer)` → mats
`mats.get(name, overrides?)` 返回共享的 MeshStandard/PhysicalMaterial。程序生成贴图（canvas：颜色、法线、粗糙度），要写实、有磨损、指纹、灰尘和木纹；如果 `assets/tex/<名>/` 有下载的照片贴图则优先用。`mats.worldUV(geometry, scale=0.25)` 按世界尺寸重算盒子 UV。
必须有：`wood`(深色旧木桌) `woodLight` `woodPainted` `steel`(拉丝钢) `steelDark` `brass` `copper` `rust` `paintRed` `paintTeal` `paintYellow` `rubber` `cork` `felt`(可换色) `leather` `paper` `cardboard` `fabric` `glass` `plaster` `glowWarm` `glowCool` `emissiveRed`。

### assets.js — `createAssets()` → assets
```js
await assets.load(names, onProgress)   // 从 assets/models/<name>/<name>_1k.gltf 加载；缺文件时静默记为缺失
assets.has(name)
assets.make(name) → Object3D           // 克隆，已放大到世界尺度（米 ×20），castShadow/receiveShadow 开
```

### physics.js — `world`
```js
world.addBox({ pos, size, rot, moving })            → col   // pos 是中心；rot 欧拉角数组或 Quaternion
world.addCylinder({ pos, radius, height, rot, moving }) → col   // 轴为局部 Y
world.addSphere({ pos, radius, moving })            → col
col.setPose(pos, quat?)     // 移动平台每帧调用；速度由物理模块算出，站在上面的玩家会被带着走
col.enabled = false         // 关掉碰撞
col.oneWay = true           // 只能从上方站立
col.bounce = 12             // 踩上去弹起的速度
col.data = {}               // 随便放
world.raycast(from, dir, maxDist) → { col, dist, point, normal } | null
```

### game — 传给章节、Boss 的总接口
```js
game.THREE, game.scene, game.world, game.stage, game.fx, game.audio, game.ui, game.assets, game.mats
game.players        // [布布, 铁铁]
game.time           // 秒
game.add({ update(dt, t) {} })               // 注册每帧更新，返回自身；entity.dead = true 移除
game.block({ pos, size, rot, mat, shape:'box'|'cylinder', moving, round, visible }) → { mesh, col }  // 方块或圆柱 + 碰撞；cylinder 的 size=[直径,高,直径]；mat 为名称或材质
game.prop(name, { pos, rot, scale, collider:'box'|'cylinder'|'none'|[{size,pos,rot}], fallback(){return Object3D} }) → { mesh, cols }
      // pos 是旋转后包围盒底面中心；collider 列表用模型局部坐标（已放大）；模型缺失时用 fallback()，没给就用同尺寸的占位物
game.move(col或block, pos, quat?)           // 同时移动 mesh 和碰撞
game.setPath([[x,y,z], ...])                // 推荐路线，镜头默认顺着它看；必须设置
game.cameraHint({ pos, radius, yaw?, pitch?, dist? })   // 进入范围时改镜头
game.checkpoint({ pos, radius=3, spawns:[[x,y,z],[x,y,z]], killY })   // 按顺序激活；killY 以下算掉落
game.hazard({ shape:'box'|'sphere', pos, size|radius, damage=1, knock=8, follow?:Object3D }) → { enabled }
game.pad({ pos, radius=1, onPress(player), onRelease(), hold:true }) → { pressed, count, mesh }  // 压力板，自带模型
game.target({                                // 能力目标
  by:'needle'|'magnet',  kind:'tap'|'hold'|'swing'|'zip',
  pos: Vector3 | () => Vector3, range=11, label:'提示文字', marker:true, enabled:true,
  canUse?(player), onStart?(player), onHold?(player, dt), onEnd?(player)
}) → target
      // swing：布布用线挂上去摆荡，松开甩出。zip：铁铁被吸过去并吸附，按跳跃离开。这两种由玩家模块处理位移。
      // tap/hold 的效果由回调决定（线桥、拉杆、吸起金属平台、磁力弹射……）
game.collect({ pos, kind:'button' })         // 收集品：铜纽扣
game.exit({ pos, radius=3 })                 // 两人都到达即过关
game.say(who:'bubu'|'tietie'|'clock', text, seconds?)   // 排队显示对话
game.objective(text)
game.cutscene([{ from, to, look, lookTo, time, say:[who,text] }]) → Promise   // 全屏镜头；期间玩家锁定
game.shake(amount 0..1, pos?)               // 镜头震动 + 手机震动（有 pos 时按距离衰减）
game.slowmo(scale, seconds)
game.finishChapter()
game.on('wipe', fn)                          // 两人同时倒下（Boss 用）
```

### player
```js
p.id 0|1, p.kind, p.name, p.pos(脚底), p.vel, p.yaw, p.grounded, p.ground(col), p.alive, p.hp(0..3), p.active(当前能力目标)
p.hurt(damage, fromPos?)   p.launch([vx,vy,vz])   p.teleport([x,y,z])   p.lock(bool)   p.pose(name|null)  // 'celebrate'|'wave'|'wind'|'sit'
```

### characters.js — `createAvatar(kind, { mats })` → avatar
```js
avatar.root                 // 脚底在原点，正面 +Z，高 1.2
avatar.update(dt, s)        // s: { speed(0..1.3), grounded, vy, yawRate, action, aim:Vector3|null(世界坐标), dash:bool, hurt:bool }
                            // action: 'none'|'cast'|'hold'|'swing'|'zip'|'celebrate'|'wave'|'wind'|'sit'|'dead'
avatar.land(strength 0..1)  avatar.jump(isDouble)          // 触发挤压拉伸
avatar.socket(name)         // 'hand'（针尖或磁铁口）、'back'、'head' → Object3D
```

### fx.js — `createFx(scene, camera无关)` → fx
```js
fx.update(dt)   fx.setScene(scene)
fx.dust(pos, amount=1)  fx.land(pos, strength)  fx.dash(pos, dir)  fx.sparks(pos, dir?, n=20)  fx.burst(pos, color, n=24)
fx.shockwave(pos, radius, color)  fx.poof(pos)  fx.collect(pos)  fx.confetti(pos)  fx.smoke(pos)
fx.thread() → { set(a, b, slack=0), visible, dispose() }          // 缝衣线：有弧垂的细绳，打光
fx.magnetBeam() → { set(from, to, strength), visible, dispose() } // 磁力：弯曲的弧线和流动光点
fx.trail(object3d, { color, width, life }) → { stop() }
fx.motes({ center, size, count, color })                          // 空气里的浮尘，被光照亮
```
粒子用池化的 InstancedMesh 或 Points，总上限 3000；深度测试开、写入关；要和 HDR 泛光配合（发光颜色可大于 1）。

### audio.js — `createAudio()` → audio
```js
audio.unlock()   audio.setListener([posA, posB])   audio.update(dt)
audio.music(name)            // 'title'|'ch1'|'ch2'|'boss'|'ending'|null，交叉淡入淡出
audio.intensity(0..1)        // 自适应层次：打斗、紧张时加鼓和弦乐
audio.sfx(name, { pos?, volume=1, pitch=1 })
audio.loop(name, { pos? }) → { volume(v), pitch(p), stop() }      // 'magnet'|'clockwork'|'gear'|'wind'|'motor'
```
sfx：`jump doubleJump land step_wood step_metal step_paper dash hurt die respawn collect checkpoint needle threadTight swing magnetOn magnetOff clang lever door gear padDown padUp launch shout_bubu shout_tietie uiMove uiSelect talk_bubu talk_tietie talk_clock bossRoar bossStomp bossSnap bossHurt bossBreak explosion win tick musicbox`

### ui.js — `createUI(root)` → ui
```js
ui.title({ joinUrl, qrUrl })   ui.setPlayers([{ name, color, connected, ready }, ...])   // 标题页：二维码、谁加入了、按"跳"准备
ui.hideTitle()
ui.chapterCard({ index, title, subtitle }) → Promise       // 全屏章节卡，约 3 秒
ui.fade(to 0|1, seconds) → Promise
ui.hud({ split:bool, players:[{ hp, name, color, prompt, dead, respawn }], buttons, objective })  // 每帧可调用，内部比较后才改 DOM
ui.reticle(i, { x, y, visible, label, active, color })     // 能力目标标记，x/y 为整屏 0..1
ui.say(who, text, seconds) → Promise     // 底部字幕，带角色头像（内联 SVG）和逐字出现
ui.bossBar({ name, hp:0..1, phase } | null)
ui.toast(text)   ui.pause(bool)   ui.loading(0..1 | null)
ui.results({ time, buttons, deaths:[a,b], comments:[a,b] }) → Promise
```
电视 3 米外要看得清：正文不小于屏高 2.6%。风格：旧工坊、黄铜铭牌、手写标签纸，克制，不要霓虹和渐变玻璃卡片。

### 章节模块
```js
export default {
  id: 'ch1', index: 1, title: '工作台', subtitle: '……', music: 'ch1',
  assets: ['adjustable_wrench', ...],       // 用到的模型名
  build(game) { ... }                        // 同步搭好场景；第一件事调用 game.stage.setMood、game.setPath、game.checkpoint
}
```

## 可用的写实模型（CC0，可能尚未下载；始终要有像样的占位）
尺寸为世界单位 [宽 x, 高 y, 深 z]，未旋转时的姿态：
desk_lamp_arm_01 [12.3,17.6,8.2] · adjustable_wrench [1.4,5.1,0.6] · combination_wrench [1.1,0.4,6.7] · screwdriver [0.5,4.2,0.5] · flathead_screwdriver [0.6,5.2,0.6] · pliers [1.1,3.6,0.4] · measuring_tape_01 [0.8,1.5,3.4] · alarm_clock_01 [4.6,3.5,3.4] · vintage_oil_lamp [4.4,16,4.4] · lightbulb_01 [1.2,2,1.2] · book_encyclopedia_set_01 [11,4.7,3.3] · can_rusted [2.5,3,2.5] · small_oil_can_01 [5.3,4.7,2.1] · cross_pein_hammer [2,6,0.5] · wooden_hammer_01 [2.2,5.6,0.5] · handsaw_wood [0.8,3.3,12.7] · rubber_duck_toy [4.3,5.7,6] · vintage_hand_drill [2.5,9.7,2.8] · mantel_clock_01 [9.7,3.2,5] · vintage_pocket_watch [1.2,1.6,0.3] · metal_toolbox [8,6.9,5.8] · wooden_crate_01 [16.5,7,8.2] · cardboard_box_01 [7.7,6.8,10.3] · spray_paint_bottles [3.2,4.6,1.3] · russian_food_cans_01 [2.8,1.7,0.9] · boombox [14.5,9.4,3.7] · vintage_video_camera [1.4,2.9,2.7] · Lantern_01 [2.4,5.9,1.9] · drill_press_01 [7.3,18,12] · potted_plant_04 [3.4,5.4,3.7] · wooden_bookshelf_worn [27.5,41,11.6] · hanging_industrial_lamp [11,27,11] · vintage_grandfather_clock_01 [20,44,16]

## 调试
- 开发服务器：`http://localhost:4321/games/night-workshop/`，参数 `?ch=1`（直接进某章）、`&kb=1`（键盘代替手机）、`&mute=1`。
- 键盘：布布 WASD + 空格跳、左 Shift 冲、E 能力、Q 喊；铁铁 方向键 + 回车跳、右 Shift 冲、`.` 能力、`/` 喊。
- 控制台：`__game`；`__game.warp(检查点序号)`；`__game.god = true`。
