// 第六章《风向标》：暴雨的屋顶。关卡从 z=806 朝 -Z 走，擂台圆心就是世界原点。
// ── 路线（y / z）──
// A  y0   816→794   天窗爬上来，试纸伞和风扇               CP0
//    缝 13（布布撑伞飘过去，放倒梯子接铁铁）
// A2 y0   781→759   铁铁把布布吹上 7 高的阁楼顶             CP1
// A3 y7   759→745   布布摇篮子接铁铁                        CP2
// B  y7   745→693   排水沟：阵风、烟囱、撑伞护送            CP3（中途）
// P3 y7   693→675   布布拉紧床单当弹床，铁铁上去吹转换气扇  CP4
// C  y13  675→643   天线电视：铁铁转天线，布布报路线        CP5
//    瓦片阵 643→627（只有一条路是牢的）
// P5 y13  627→602   信箱小游戏、起飞                        CP6
// 飞 602→40         两人一把伞（掉了从最近的热气流重来）
// 擂台 半径 13      司晨三阶段 → 上油 → 天亮                CP7
import * as THREE from 'three';
import { G, Kit, safeMats } from './ch3-boss.js';
import { createSet, rnd, V, PI, TAU, clamp, lerp, turnTo, pick, canvasTex, HAND } from './ch6-set.js';
import { createTools } from './ch6-tools.js';
import { createFlight } from './ch6-flight.js';
import { createBattle } from './ch6-boss.js';
import { createFinale } from './ch6-finale.js';

export const STORM = {
  background: '#0d1626', fog: ['#1a2740', 46, 260], hemi: ['#9ab4e2', '#4a4440', 1.35],
  sun: { color: '#b4c8f4', intensity: 3.6, dir: [-0.5, 0.95, 0.42] }, exposure: 1.3,
  bloom: { strength: 0.55, threshold: 1 }, dof: { focusRange: 9, strength: 0.6 }, vignette: 0.28, tint: '#f6f9ff', env: 0.75,
};

const ROOSTER = `<svg viewBox="0 0 64 64"><rect x="2" y="2" width="60" height="60" rx="30" fill="#2b3a4c"/>
<path d="M14 60c2-14 8-20 16-24l-4-12c-1-8 6-14 13-14s13 6 12 14l-5 12c5 6 7 14 7 24z" fill="#8a4a2c" stroke="#3a1c10" stroke-width="2"/>
<path d="M27 14c-3-6 1-9 4-6 1-6 6-6 7-1 3-4 8-2 6 3 3 0 4 4 1 6z" fill="#b3321f" stroke="#4a130b" stroke-width="1.6"/>
<path class="nw-mouth" d="M49 23l13 4-13 5z" fill="#d9a441" stroke="#5a3c10" stroke-width="1.4"/>
<path d="M46 32c4 2 4 9 0 10-4-1-5-7-3-10z" fill="#b3321f"/><circle cx="40" cy="22" r="5.4" fill="#ffe2a0" stroke="#3a1c10" stroke-width="1.6"/><circle class="nw-eye" cx="41.5" cy="22" r="2.6" fill="#1c0f08"/>
<path d="M33 15l12 4" stroke="#3a1c10" stroke-width="2.6"/><g fill="#d3b48a"><circle cx="24" cy="50" r="1.8"/><circle cx="34" cy="46" r="1.8"/><circle cx="44" cy="50" r="1.8"/><circle cx="33" cy="33" r="1.5"/></g><path d="M20 58c2-6 4-9 8-12M44 40c-3 3-5 9-5 18" stroke="#c77a4a" stroke-width="1.6" fill="none"/></svg>`;
const MENDER = `<svg viewBox="0 0 64 64"><rect x="2" y="2" width="60" height="60" rx="30" fill="#e2b577"/><path d="M12 62c2-16 9-22 20-22s18 6 20 22z" fill="#3c2a1c"/><circle cx="32" cy="26" r="12" fill="#3c2a1c"/><path d="M20 24c4-12 20-12 24 0z" fill="#2a1c12"/><circle class="nw-eye" cx="26" cy="27" r="3.4" fill="none" stroke="#e2b577" stroke-width="1.6"/><circle class="nw-eye" cx="38" cy="27" r="3.4" fill="none" stroke="#e2b577" stroke-width="1.6"/></svg>`;

export default {
  id: 'ch6', index: 6, title: '风向标', subtitle: '屋顶归他管', music: 'ch6',
  assets: ['small_oil_can_01', 'cardboard_box_01', 'Lantern_01', 'planter_pot_clay', 'garden_gnome', 'watering_can_metal_01', 'industrial_pipe_lamp', 'wicker_basket_01', 'adjustable_wrench', 'screwdriver', 'potted_plant_04'],
  build,
};

const START = { intro: 0, wall: 1, gutter: 2, escort: 3, sheet: 4, tv: 5, fly: 6, boss: 7 };

function build(game) {
  const { players, world, audio, fx, stage, scene } = game, [bubu, tie] = players;
  game.speaker('rooster', { name: '司晨', svg: ROOSTER, voice: 'clock', pitch: 1.75 });
  game.speaker('mender', { name: '修理匠', svg: MENDER, voice: 'clock', pitch: 0.72 });

  // ---------- 上下文 ----------
  const set = createSet(game), mat = safeMats(game), M = set.M;
  const S = { step: 'intro', ladder: false, tuned: false, tune: 0, route: null, crossed: false, vent: 0, mini: false, flown: false, boss: false, takeoff: 0, log: [] };
  const K = { game, set, mat, M, S, players, bubu, tie };
  K.sfx = (n, pos, volume = 1, pitch = 1) => audio.sfx?.(n, { pos, volume, pitch });
  K.FX = (n, ...a) => { try { fx[n]?.(...a); } catch (e) { if (!K.bad) { K.bad = 1; console.warn('ch6 fx', n, e); } } };
  K.say = (who, text, s) => { game.say(who, text, s); };
  const sfx = K.sfx, FX = K.FX, say = K.say;
  const vc = V(); K.viewCenter = () => vc.addVectors(bubu.pos, tie.pos).multiplyScalar(0.5).setY(Math.max(bubu.pos.y, tie.pos.y) + 2.5);

  // 协程：yield 一次等一帧，拿到 dt
  let tasks = [];
  const stepGen = (g, dt) => { try { return g.next(dt).done; } catch (e) { console.error('ch6', S.step, e); return true; } };
  K.run = (g) => { tasks.push(g); g.next(0); return g; };
  K.wait = function* (t) { while (t > 0) t -= yield; };
  K.tween = (sec, fn, done) => K.run((function* () { for (let t = 0; t < sec;) { t += yield; fn(Math.min(1, t / sec)); } done?.(); })());
  K.until = function* (f) { while (!f()) yield; };
  K.cine = function* (shots) { // nocut 时只触发每个镜头的开始动作
    if (game.fastCut) { for (const s of shots) { s.onStart?.(); yield* K.wait(0.1); } return; }
    const job = K.job = { dead: false }; shots = shots.map((s) => ({ ...s, onStart: () => { if (job.dead) game.cut.skip = true; else s.onStart?.(); } })); // 跳转时整段作废
    let done = false, t = 0; const max = shots.reduce((a, s) => a + (s.time ?? 3) + 7, 15); K.cutting = true;
    game.cutscene(shots).then(() => (done = true), () => (done = true)); while (!done && t < max) t += yield; K.cutting = false;
  };
  K.both = (f) => players.every((p) => p.alive && f(p));

  // 目标和卡住提示：同一步 40 秒没进展就提醒，之后每 28 秒换一句
  let hintT = 0, hintI = 0, hints = [];
  K.step = (id, text, h = []) => { S.step = id; S.log.push(`${game.time.toFixed(1)} ${id}`); game.objective(text); hintT = 0; hintI = 0; hints = h; };

  set.mood(STORM);
  const tools = createTools(game, K); K.tools = tools;
  const rain = fx.rain?.({ center: V(0, 6, 800), size: [40, 18, 40], amount: 0.9, wind: [3, 0] }); K.rain = rain;

  game.setPath([[0, 0, 816], [0, 0, 794], [0, 0, 781], [1, 3, 768], [1, 7, 756], [0, 7, 745], [0, 7, 720], [0, 7, 693], [0, 7, 684], [0, 13, 672], [0, 13, 655], [1, 13, 640], [1, 13, 626], [0, 13, 606], [0, 13, 560], [0, 6, 100], [0, 0, 14], [0, 0, 0], [0, 0, -14]]);
  // 检查点只由“谜题解开”激活，不看距离，免得飘过去就跳关
  const CP = [
    { pos: [0, 0, 806], spawns: [[-1.4, 0.1, 806], [1.4, 0.1, 806]], killY: -7 },
    { pos: [0, 0, 777], spawns: [[-1.4, 0.1, 776], [1.4, 0.1, 776]], killY: -7 },
    { pos: [0, 7, 752], spawns: [[-1.4, 7.1, 752], [1.4, 7.1, 752]], killY: 3 },
    { pos: [0, 7, 717], spawns: [[-0.4, 7.0, 718], [-0.4, 7.0, 716.4]], killY: 1 },
    { pos: [0, 7, 688], spawns: [[-1.4, 7.1, 689], [1.4, 7.1, 689]], killY: 1 },
    { pos: [0, 13, 668], spawns: [[-1.4, 13.1, 668], [1.4, 13.1, 668]], killY: 9.5 },
    { pos: [0, 13, 620], spawns: [[-1.4, 13.1, 620], [1.4, 13.1, 620]], killY: 8 },
    { pos: [0, 0, 8], spawns: [[-1.6, 0.05, 8.4], [1.6, 0.05, 8.4]], killY: -7 },
  ];
  const cps = CP.map((c) => { const o = game.checkpoint(c); o.radius = 0; return o; }); K.cps = cps;
  K.reach = (i) => { if (game.checkpointIndex >= i) return; game.checkpointIndex = i; sfx('checkpoint', cps[i].pos); FX('burst', V(cps[i].pos.x, cps[i].pos.y + 1, cps[i].pos.z), '#ffd27a', 20); };

  // 灯：全章就这 5 盏，按段挪位置，只改亮度
  const L = (o) => stage.addLight(o), lamps = K.lamps = [
    L({ type: 'point', pos: [-5.4, 2.2, 803], color: '#ffb060', intensity: 90, distance: 22 }), // 暖光：跟着当前段的窗户走
    L({ type: 'point', pos: [4, 9, 752], color: '#ffc27a', intensity: 60, distance: 20 }),
    L({ type: 'spot', pos: [0, 24, 800], target: [0, 0, 790], color: '#cfe0ff', intensity: 900, distance: 60, angle: 0.8 }), // 跟着两人的补光
    L({ type: 'point', pos: [0, 6, 640], color: '#8fd0ff', intensity: 0, distance: 18 }), // 电视 / 司晨的眼睛
    L({ type: 'point', pos: [0, 40, 0], color: '#cfdcff', intensity: 0, distance: 160 }), // 闪电
  ];
  const WARM = [[-5.4, 2.6, 803, 100], [-3.2, 3.2, 762, 80], [5.4, 9.6, 750, 80], [-2.6, 11, 724, 80], [-3, 10.4, 678, 80], [-6, 16, 662, 80], [-6.3, 15.8, 617, 90], [-9.5, 3.4, 4, 120]];
  const WARM2 = [[4, 3.4, 811, 40], [5.4, 9.6, 750, 80], [-2.6, 11, 738, 80], [-2.6, 11, 706, 80], [6, 10, 690, 70], [6, 15, 668, 70], [6, 15.4, 610, 60], [9.5, 3.4, 4, 120]];

  // ==================== A：天窗 ====================
  const solid = (pos, size, o = {}) => world.addBox({ pos, size, ...o, data: { surface: o.s ?? 'metal', noCam: !!o.noCam, cover: !!o.cover } });
  const prop = (name, o) => { const r = game.prop(name, { fallback: FALL[name] && (() => FALL[name](K)), ...o }); r.mesh.userData.z = [o.pos[2] + 3, o.pos[2] - 3]; set.sections.push(r.mesh); if (o.shadow === false) r.mesh.traverse((m) => { m.castShadow = false; }); return r; };
  const parapet = (b, x, y, z0, z1) => { b.add('trim', G.box(0.7, 1.1, z0 - z1, 0.1), [x, y + 0.55, (z0 + z1) / 2]).add('lead', G.box(1, 0.16, z0 - z1 + 0.2, 0.06), [x, y + 1.16, (z0 + z1) / 2]); solid([x, y + 0.6, (z0 + z1) / 2], [0.8, 1.3, z0 - z1], { noCam: true }); };
  const windowOn = (b, pos, w, h, ry = 0) => { const k = b.at(pos, [0, ry, 0]); k.add('trim', G.box(w + 0.8, h + 0.8, 0.4, 0.1), [0, 0, 0]).add('glowWin', new THREE.PlaneGeometry(w, h), [0, 0, 0.22], undefined, 1, 0).add('trim', G.box(0.2, h, 0.2, 0.04), [0, 0, 0.26]).add('trim', G.box(w, 0.2, 0.2, 0.04), [0, h * 0.08, 0.26]).add('trim', G.box(w + 1.3, 0.3, 0.9, 0.08), [0, -h / 2 - 0.5, 0.3]); return k; };
  {
    const b = set.section(818, 775);
    set.deck(b, 0, -9, 9, 816, 794); set.deck(b, 0, -9, 9, 781, 759);
    set.slope(b, -9.2, 0.1, 805, 23, 14); set.slope(b, -9.2, 0.1, 770, 23, 14, { m: 'tileB' }); set.slope(b, 9.6, -1.4, 788, 58, 14, { up: false, th: 0.75 });
    solid([-10.2, 3, 805], [2, 8, 23]); solid([-10.2, 3, 770], [2, 8, 23]);
    // 天窗：木框里透出暖光，斜支着一扇打开的窗
    const k = b.at([-5.4, 0, 803]);
    for (const [x, z, w, d] of [[0, 2.4, 5.2, 0.5], [0, -2.4, 5.2, 0.5], [-2.5, 0, 0.5, 5.3], [2.5, 0, 0.5, 5.3], [0, 0, 0.22, 4.6]]) k.add('trim', G.box(w, 0.9, d, 0.08), [x, 0.45, z]);
    k.add('trim', G.box(4.6, 0.7, 0.2, 0.05), [0, 0.5, 0]).add('glowWin', new THREE.PlaneGeometry(4.6, 4.6), [0, 0.62, 0], [-PI / 2, 0, 0], 1, 0);
    k.at([-2.5, 0.9, 0], [0, 0, 1.15]).add('trim', G.box(0.35, 0.2, 5, 0.05), [0.1, 0, 0]).add('trim', G.box(0.35, 0.2, 5, 0.05), [4.7, 0, 0]).add('trim', G.box(4.8, 0.2, 0.35, 0.05), [2.4, 0, -2.35]).add('trim', G.box(4.8, 0.2, 0.35, 0.05), [2.4, 0, 2.35]).add('trim', G.box(4.6, 0.14, 0.18, 0.04), [2.4, 0, 0]).add('glass', G.box(4.5, 0.06, 4.6, 0.02), [2.4, 0, 0]);
    solid([-5.4, 0.5, 803], [5.4, 1, 5.4], { noCam: true });
    parapet(b, 8.7, 0, 816, 794); parapet(b, 8.7, 0, 781, 759); b.add('trim', G.box(18, 1.3, 0.7, 0.1), [0, 0.6, 815.6]); solid([0, 2, 815.8], [18, 6, 0.8], { noCam: true });
    set.chimney(b, 6.6, 0, 811, { w: 2.8, d: 2.8, h: 5 }); set.chimney(b, -7.0, 0, 763.5, { w: 2.6, d: 2.6, h: 5.4 });
    // 练习用的热气口
    b.add('iron', G.lathe([[0, 0], [1.3, 0], [1.3, 0.14], [1.1, 0.2], [0, 0.2]], 26), [5, 0, 799]); for (let i = -2; i < 3; i++) b.add('tin', G.box(2.0 - Math.abs(i) * 0.3, 0.06, 0.12, 0.02), [5, 0.23, 799 + i * 0.36]);
    set.chimney(b, 0.6, -11, 787.5, { w: 3.4, d: 2.8, h: 8, pots: 2, solid: false }); // 缝中间的热烟囱：撑伞经过会被托一把
    b.flush({ cast: ['trim', 'brick', 'lead', 'clay', 'tin'] });
  }
  tools.lift(5, 799, 0, 7.5, 1.7, () => true, { puff: true, v: 6 }); tools.lift(0.6, 787.5, -6, 3.2, 4.6, () => true, { puff: true, v: 5 });

  // 小风车：吹了会转；onSpin 只触发一次
  const _p = V();
  function pinwheel(x, y, z, { s = 1, yaw = 0, color = 'paintRed', onSpin, need = 0.9 } = {}) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw; g.scale.setScalar(s); g.userData.z = [z + 2, z - 2]; scene.add(g); set.sections.push(g);
    let k = new Kit(mat); k.add(G.cyl(0.05, 0.06, 2.2, 8), 'woodLight', [0, 1.1, -0.12]).add(G.sph(0.09, 10, 8), 'brass', [0, 2.2, 0.16]); k.build(g);
    const r = new THREE.Group(); r.position.set(0, 2.2, 0.06); g.add(r); k = new Kit(mat);
    for (let i = 0; i < 6; i++) { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(0.75, 0.05, 0.85, 0.5); sh.quadraticCurveTo(0.4, 0.42, 0, 0); const q = new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: false }); q.rotateX(0.25); q.rotateZ(i * TAU / 6); k.add(q, i % 2 ? color : 'paintYellow'); } k.build(r);
    const w = { g, r, v: 0.6, spun: false, hold: 0 };
    tools.thing({ pos: () => _p.set(x, y + 2.2 * s, z), r: 1.1 * s, blow: (dt, pw) => { w.v = Math.min(22, w.v + pw * 34 * dt); w.hold += dt; } });
    game.add({ update(dt) { w.v += (0.8 + tools.gust.power * 6 - w.v) * Math.min(1, dt * 0.7); r.rotation.z -= w.v * dt; if (!w.spun && w.hold > need) { w.spun = true; onSpin?.(w); } } });
    return w;
  }
  game.stats.totalButtons += 1; // 风车弹出来的那枚先登记
  pinwheel(-2.4, 0, 797.2, { onSpin: () => { const at = V(-2.4, 1.2, 796); sfx('launch', at, 0.6, 1.6); FX('burst', at, '#ffd27a', 14); game.stats.totalButtons--; game.collect({ pos: at.toArray() }); say('tietie', '三档风。手感良好，噪音达标。'); } });
  game.collect({ pos: [5, 6.2, 799] }); game.collect({ pos: [-7.0, 8.0, 763.5] }); game.collect({ pos: [7.2, 1, 778.6] });

  // 梯子：竖着绑在对面，布布解开就倒过来
  const ladder = new THREE.Group(); scene.add(ladder); ladder.position.set(-3.2, 0, 780.4); ladder.userData.z = [796, 780]; set.sections.push(ladder);
  { const k = new Kit(mat); for (const e of [-1, 1]) k.add(G.box(0.24, 14.4, 0.32, 0.06), 'woodLight', [e * 1.0, 7.2, 0]); for (let i = 0; i < 18; i++) k.add(G.cyl(0.12, 0.12, 2, 8), 'woodLight', [0, 0.5 + i * 0.8, 0], [0, 0, PI / 2]); k.build(ladder); }
  const ladderCol = solid([-3.2, 0.06, 787.4], [2.3, 0.24, 14.4], { s: 'wood', noCam: true }); ladderCol.enabled = false;
  function dropLadder(instant) {
    if (S.ladder) return; S.ladder = true; tLadder.enabled = false;
    const end = () => { ladder.rotation.x = PI / 2 - 0.004; ladderCol.enabled = true; for (const p of players) if (p.pos.y < 0.4 && p.pos.y > -1 && Math.abs(p.pos.x + 3.2) < 1.4 && p.pos.z < 795 && p.pos.z > 780) p.pos.y = 0.3; };
    if (instant) return end(); sfx('threadTight', ladder.position); sfx('swing', ladder.position, 0.8, 0.6);
    K.tween(1.0, (k) => { ladder.rotation.x = (PI / 2 - 0.004) * k * k * k; }, () => { end(); sfx('land', V(-3.2, 0, 794), 1, 0.7); sfx('clang', V(-3.2, 0, 794), 0.5, 0.7); FX('dust', V(-3.2, 0.1, 794), 2); FX('splash', V(-3.2, 0.1, 793.6), 0.6); game.shake(0.35, V(-3.2, 0, 790)); say('bubu', '梯子到。不谢。'); });
  }
  // 绳结桩：放在布布落点前方，镜头里看得见
  const knot = new THREE.Group(); scene.add(knot); knot.position.set(-3.2, 0, 771.8); knot.userData.z = [774, 770]; set.sections.push(knot); const knotRope = fx.thread?.();
  { const k = new Kit(mat); k.add(G.cyl(0.2, 0.24, 1.5, 14), 'wood', [0, 0.75, 0]).add(G.cyl(0.28, 0.28, 0.14, 14), 'brass', [0, 1.52, 0]); for (let i = 0; i < 4; i++) k.add(G.tor(0.25, 0.05, 8, 20), 'paintRed', [0, 1.0 + i * 0.09, 0], [PI / 2 + 0.08 * (i % 2), 0, 0]); k.build(knot); }
  const tLadder = game.target({ by: 'needle', kind: 'tap', pos: V(-3.2, 1.3, 771.8), range: 11, label: '解开绳子', canUse: (p) => p.grounded && p.pos.z < 782, onStart: () => dropLadder() });

  // A2 → A3：7 高的墙，铁铁把布布吹上去；布布摇篮子
  const basket = { y: 7.05, down: 0, z: 756.4 }, basketG = new THREE.Group(); scene.add(basketG); basketG.userData.z = [764, 758]; set.sections.push(basketG);
  const basketCol = solid([2.4, 6.9, 761.2], [2.9, 0.3, 2.9], { s: 'wood', moving: true, oneWay: true, noCam: true }), ropes = [0, 1].map(() => fx.thread?.());
  {
    const b = set.section(775, 745); set.deck(b, 7, -9, 9, 759, 745, { h: 20 }); windowOn(b, [-3.2, 3.2, 759.1], 3.6, 3.2); parapet(b, 8.7, 7, 759, 745);
    set.slope(b, -9.2, 7.1, 752, 14, 13); solid([-10, 10, 752], [2, 8, 14]);
    // 绞盘架子
    b.add('beam', G.box(0.4, 3.6, 0.4, 0.05), [4.6, 8.8, 758.2]).add('beam', G.box(0.4, 3.6, 0.4, 0.05), [0.2, 8.8, 758.2]).add('beam', G.box(5, 0.4, 0.4, 0.05), [2.4, 10.6, 758.2]).add('beam', G.box(0.4, 0.4, 3.4, 0.05), [2.4, 10.7, 760]).add('iron', G.cyl(0.4, 0.4, 0.2, 20), [2.4, 10.4, 761.2], [0, 0, PI / 2]);
    b.add('beam', G.box(0.36, 2, 0.36, 0.05), [4.4, 8, 751.6]).add('beam', G.box(0.36, 2, 0.36, 0.05), [5.4, 8, 751.6]).add('wood', G.cyl(0.36, 0.36, 0.8, 18), [4.9, 8.3, 751.6], [0, 0, PI / 2]).add('iron', G.cyl(0.06, 0.06, 0.7, 8), [5.8, 8.3, 751.6], [0, 0, PI / 2]).add('iron', G.box(0.08, 0.7, 0.12, 0.03), [6.1, 8.6, 751.6]).add('brass', G.cyl(0.09, 0.09, 0.4, 10), [6.25, 8.9, 751.6], [0, 0, PI / 2]); // 绞盘
    set.chimney(b, 6.8, 7, 748.4, { w: 2.4, d: 2.4, h: 3.6, pots: 1 }); b.flush({ cast: ['trim', 'brick', 'lead', 'clay', 'beam'] });
    const kk = new Kit(mat), cane = mat('cork', { color: 0xe0b880 });
    if (game.assets.has('wicker_basket_01')) { const m = game.assets.make('wicker_basket_01'); m.scale.set(0.42, 0.42, 0.54); m.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(m); m.position.y -= bb.min.y + 0.08; m.position.x -= (bb.min.x + bb.max.x) / 2; m.position.z -= (bb.min.z + bb.max.z) / 2; m.traverse((o) => { o.castShadow = false; }); basketG.add(m); }
    else { kk.add(G.cyl(1.4, 1.4, 0.14, 26), 'woodLight'); for (let r = 0; r < 4; r++) kk.add(G.tor(1.42 + r * 0.03, 0.1, 6, 30), cane, [0, 0.14 + r * 0.17, 0], [PI / 2, 0, 0]); }
    for (const e of [-1, 1]) kk.add(G.tube([[e * 1.4, 0.7, 0], [e * 0.9, 2.2, 0], [0, 2.9, 0]], 0.06, 14, 6), 'steelDark'); kk.build(basketG);
  }
  game.target({ by: 'needle', kind: 'hold', pos: V(4.9, 8.3, 751.6), range: 12, label: '放下篮子', canUse: (p) => p.pos.y > 6 && p.pos.z < 760.5 && p.grounded, onStart() { basket.down = 1; sfx('gear', V(4.9, 8, 751.6), 0.7); }, onEnd() { basket.down = 0; } });

  // ==================== B：排水沟、阵风 ====================
  const gs = { t: 0, mode: 'calm', n: 0, on: false, calm: 3.4 };
  {
    const b = set.section(745, 693);
    set.gutter(b, 0, 7.55, 745, 693, 1.75); solid([0, 6.4, 719], [3.1, 1.0, 52], { noCam: true }); // 走道顶面 y=6.9
    b.add('lead', G.box(2.7, 0.12, 52, 0.02), [0, 6.86, 719], undefined, 1, 0.12); for (let z = 742; z > 694; z -= 6) b.add('iron', G.box(0.4, 2.6, 0.4, 0.06), [1.0, 4.9, z], [0, 0, -0.5]);
    b.add('wall', new THREE.BoxGeometry(1, 20, 52), [-1.4, -3.6, 719], undefined, 1, 0.1).add('trim', G.box(1.3, 0.5, 52, 0.1), [-1.0, 6.2, 719]);
    set.slope(b, -1.7, 7.2, 719, 52, 16, { th: 0.95, solid: true });
    for (const z of [731, 717]) set.chimney(b, -2.9, 5.6, z, { w: 2.3, d: 3.6, h: 5.4, pots: 2 }); // 避风的烟囱
    for (const z of [738, 724, 706]) { const k = windowOn(b, [-4.4, 11.4, z], 2.2, 2, PI / 2); k.add('wall', G.box(2.8, 2.8, 4, 0.05), [0, 0, -2]).add('lead', G.box(3.6, 0.2, 4.6, 0.06), [0, 1.6, -1.8]); } // 老虎窗
    b.flush({ cast: ['trim', 'brick', 'clay'] });
  }
  for (const z of [724, 711, 700]) game.collect({ pos: [0.9, 7.9, z] });
  // 风向小旗：预兆先看它
  const flags = [742, 733.6, 719.6, 706, 696].map((z) => { const g = new THREE.Group(); g.position.set(-1.45, 7, z); g.userData.z = [z, z]; scene.add(g); set.sections.push(g); const k = new Kit(mat); k.add(G.cyl(0.05, 0.06, 3.2, 8), 'steelDark', [0, 1.6, 0]).add(G.sph(0.1, 8, 6), 'brass', [0, 3.2, 0]); k.build(g); const c = set.cloth(0.8, 1.7, M.clothRed, { segs: 6 }); c.rotation.set(0, PI / 2, 0); const h = new THREE.Group(); h.position.y = 3.1; h.add(c); g.add(h); return { g, h, c }; });

  // ==================== P3：床单弹床、换气扇 ====================
  const sheet = { tight: 0, want: 0, sink: 0 }, sheetPos = V(-3.2, 8.1, 679.2);
  const sheetCol = solid([sheetPos.x, 7.9, sheetPos.z], [4.6, 0.3, 4.4], { s: 'paper', noCam: true, oneWay: true });
  const sheetMesh = (() => { const g = new THREE.PlaneGeometry(4.7, 4.5, 18, 18); g.rotateX(-PI / 2); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide, map: canvasTex(512, 512, (c) => { c.fillStyle = '#f2ecdc'; c.fillRect(0, 0, 512, 512); c.fillStyle = 'rgba(70,120,170,.55)'; for (let i = 0; i < 8; i++) { c.fillRect(i * 64, 0, 26, 512); c.fillRect(0, i * 64, 512, 26); } c.fillStyle = 'rgba(200,80,60,.6)'; for (let i = 0; i < 8; i++) { c.fillRect(i * 64 + 40, 0, 6, 512); c.fillRect(0, i * 64 + 40, 512, 6); } }) })); m.position.copy(sheetPos); m.castShadow = m.receiveShadow = true; m.userData.z = [683, 675]; scene.add(m); set.sections.push(m); return m; })();
  const vent = { r: new THREE.Group(), v: 0 };
  {
    const b = set.section(693, 643); set.deck(b, 7, -9, 9, 693, 675, { h: 20 }); set.deck(b, 13, -9, 9, 675, 643, { h: 22 });
    parapet(b, 8.7, 7, 693, 675); parapet(b, 8.7, 13, 675, 643); solid([-10, 16, 659], [2, 8, 32]); solid([-10, 10, 684], [2, 8, 18]);
    set.slope(b, -9.2, 13.1, 659, 32, 13, { m: 'tileB' }); set.slope(b, -9.2, 7.1, 684, 18, 13);
    for (const [x, z] of [[-1, 681.4], [-5.5, 681.4], [-1, 677], [-5.5, 677]]) b.add('beam', G.box(0.28, 2.2, 0.28, 0.05), [x, 8, z]).add('brass', G.sph(0.18, 10, 8), [x, 9.15, z]);
    b.add('beam', G.box(0.34, 2.4, 0.34, 0.05), [-6.9, 8.2, 686]).add('iron', G.tor(0.36, 0.09, 8, 20), [-6.9, 9.1, 686.2]);
    windowOn(b, [-3, 10.6, 675.1], 2.8, 2);
    b.add('iron', G.box(3.6, 0.2, 3.6, 0.05), [4.4, 7.05, 678.6]); for (let i = -4; i < 5; i++) b.add('tin', G.box(3.2, 0.08, 0.14, 0.02), [4.4, 7.18, 678.6 + i * 0.36]);
    b.add('tin', G.box(3, 6.4, 1, 0.1), [4.4, 10, 675.4]).add('tin', G.cyl(1.1, 1.3, 1.2, 26), [4.4, 13.6, 673.4]).add('iron', G.tor(1.2, 0.1, 8, 26), [4.4, 14.2, 673.4], [PI / 2, 0, 0]); solid([4.4, 14, 673.4], [2.4, 2.2, 2.4], { noCam: true });
    for (const x of [-8.2, 8.2]) b.add('beam', G.box(0.3, 5, 0.3, 0.05), [x, 15.5, 664]).add('beam', G.box(1.2, 0.24, 0.24, 0.04), [x, 17.8, 664]); // 晾衣绳
    b.add('iron', G.cyl(0.035, 0.035, 16.6, 6), [0, 17.85, 664], [0, 0, PI / 2]); for (let i = 0; i < 12; i++) b.add('wood', G.box(0.1, 0.34, 0.16, 0.03), [-7.2 + i * 1.3, 17.85, 664]);
    b.flush({ cast: ['trim', 'brick', 'beam', 'tin'] });
    vent.r.position.set(4.4, 15.1, 673.4); vent.r.userData.z = [676, 670]; scene.add(vent.r); set.sections.push(vent.r); // 球形换气扇
    const kk = new Kit(mat); for (let i = 0; i < 16; i++) { const q = new THREE.SphereGeometry(1.15, 5, 12, 0, 0.3, 0.25, 2.5); q.rotateY(i * TAU / 16); kk.add(q, M.ventTin); } kk.add(G.cyl(0.4, 0.5, 0.2, 18), 'steelDark', [0, 1.08, 0]); kk.build(vent.r);
  }
  game.target({ by: 'needle', kind: 'hold', pos: V(-6.9, 9.0, 686), range: 11, label: '拉紧床单', canUse: (p) => p.pos.z < 693 && p.pos.z > 675 && p.pos.y < 11 && p.grounded && p.ground !== sheetCol, onStart() { sheet.want = 1; sfx('threadTight', sheetPos); }, onEnd() { sheet.want = 0; } });
  const sheetRope = fx.thread?.();
  tools.thing({ pos: () => _p.copy(vent.r.position), r: 1.5, get angle() { return S.step === 'vent' ? 3.2 : 0.95; }, get w() { return S.step === 'vent' ? 0.4 : 1; }, blow: (dt, pw) => { vent.v = Math.min(20, vent.v + pw * 26 * dt); if (vent.v > 8) S.vent = 9; } });
  tools.lift(4.4, 678.6, 7, 14.6, 2.2, () => S.vent > 0, { puff: true, v: 7 });
  // 三条床单：吹开才能过
  const hang = [-5.3, 0, 5.3].map((x, i) => {
    const c = set.cloth(5.2, 4.6, i === 1 ? M.clothRed : M.cloth, { segs: 14 }); c.position.set(x, 17.8, 664); c.userData.z = [664, 664]; scene.add(c); set.sections.push(c);
    const col = solid([x, 15.4, 664], [5.4, 4.8, 0.5], { s: 'paper', noCam: true }), h = { c, col, k: 0, t: 0, x };
    tools.thing({ pos: () => _p.set(x, 15, 664), r: 2.4, w: 1.2, on: () => h.t < 0.5, blow: (dt, pw) => { h.k += dt * 2.4 * pw; if (h.k > 0.9) { if (h.t <= 0) sfx('swing', V(x, 15, 664), 0.7, 0.7); h.t = 5; } } });
    return h;
  });
  game.collect({ pos: [7.2, 14, 672] }); game.collect({ pos: [-7.4, 8, 690.6] });

  // ==================== C：天线电视、瓦片阵 ====================
  const COLX = [-3.2, -0.2, 2.8, 5.8], ROWZ = [641, 637.8, 634.6, 631.4, 628.6], ANT = V(5.6, 13, 656.5), TVP = V(-5.6, 13, 646.6);
  S.goal = pick([2, 4, 8, 10]) * TAU / 12; S.ant = S.goal + PI * (0.7 + Math.random() * 0.6); S.antV = 0; S.antBlow = 0;
  S.route = [Math.floor(Math.random() * 4)]; while (S.route.length < 5) { const last = S.route.at(-1); S.route.push(pick([0, 1, 2, 3].filter((q) => q !== last && Math.abs(q - last) <= 2))); }
  const antG = new THREE.Group(); antG.position.set(ANT.x, ANT.y + 5.2, ANT.z); antG.userData.z = [660, 652]; scene.add(antG); set.sections.push(antG);
  { const k = new Kit(mat); k.add(G.cyl(0.07, 0.07, 6.4, 8), M.tin, [0, 0, 0], [PI / 2, 0, 0]); for (let i = 0; i < 8; i++) k.add(G.cyl(0.04, 0.04, 3.2 - i * 0.24, 6), M.tin, [0, 0, -2.8 + i * 0.78], [0, 0, PI / 2]); k.add(G.cone(0.26, 0.7, 4), 'paintRed', [0, 0, 3.5], [PI / 2, 0, 0]).add(G.box(0.06, 1.5, 1.3, 0.03), 'paintRed', [0, 0.1, -3.1]).add(G.sph(0.22, 12, 8), 'brass'); k.build(antG); }
  const tv = createTV(K, TVP, world);
  {
    const b = set.section(643, 606), b2 = set.section(662, 645); set.deck(b, 13, -9, 9, 627, 606, { h: 24 });
    b2.add('iron', G.cyl(0.14, 0.18, 5.4, 12), [ANT.x, 15.6, ANT.z]).add('iron', G.cyl(0.6, 0.8, 0.4, 18), [ANT.x, 13.2, ANT.z]); world.addCylinder({ pos: [ANT.x, 15, ANT.z], radius: 0.4, height: 4.4, data: { surface: 'metal', noCam: true } });
    set.chimney(b2, 0.4, 13, 652.5, { w: 3.4, d: 2.2, h: 4.4 }); // 隔开：天线那边看不见电视
    for (const x of [-5.2, 7.8]) b.add('beam', G.box(0.5, 0.5, 16, 0.08), [x, 12.0, 635]); for (const z of ROWZ) b.add('beam', G.box(13.4, 0.3, 0.3, 0.05), [1.3, 12.2, z]);
    parapet(b, 8.7, 13, 627, 606); solid([-10, 16, 616.5], [2, 8, 21]); set.slope(b, -9.2, 13.1, 616.5, 21, 13); set.chimney(b, 6.8, 13, 612, { w: 2.6, d: 2.6, h: 4.2 });
    // 起飞的跳板
    b.add('iron', G.box(3, 0.3, 5, 0.08), [0, 12.93, 604.6]).add('iron', G.box(0.2, 0.9, 5, 0.05), [-1.5, 13.5, 604.6]).add('iron', G.box(0.2, 0.9, 5, 0.05), [1.5, 13.5, 604.6]); solid([0, 12.86, 604.6], [3.2, 0.36, 5]);
    b2.flush({ cast: ['brick', 'iron', 'lead'] }); b.flush({ cast: ['trim', 'brick', 'beam', 'iron'] });
  }
  const tileGeo = set.tileRoof(2.7, 2.8, { cw: 1.35, rh: 1.4, amp: 0.16 }), tiles = [];
  ROWZ.forEach((z, r) => COLX.forEach((x, c) => { const m = new THREE.Mesh(tileGeo, M.tile); m.position.set(x, 12.86, z); m.receiveShadow = m.castShadow = true; m.userData.z = [z, z]; scene.add(m); set.sections.push(m); const col = solid([x, 12.75, z], [2.7, 0.5, 2.7], { noCam: true, moving: true }); tiles.push({ r, c, m, col, ok: S.route[r] === c, mode: 'idle', t: 0, wait: 0, v: 0, x, z }); }));
  tools.thing({ pos: () => _p.copy(antG.position).setY(ANT.y + 2.2), r: 3.4, w: 0.5, on: () => !S.tuned, angle: 3.2, blow: (dt, pw, dir) => { S.antV += clamp(turnTo(S.ant, Math.atan2(dir.x, dir.z)) * 5, -3, 3) * dt * 3 * pw; S.antBlow = 0.25; } }); // 风往哪吹，天线就朝哪

  // ---------- 对战小游戏、彩蛋、摆设 ----------
  const mini = K.mini = createMini(K);
  game.collect({ pos: [6.8, 19.8, 612] }); game.collect({ pos: [0, 14.2, 603.4] });
  const gnome = prop('garden_gnome', { pos: [6.4, 7, 755.6], rot: [0, 0.4, 0], scale: 0.22, collider: 'cylinder', shadow: false }); let gnomeT = 0; // 喊一声他会转圈
  game.on('shout', (p) => { if (p.pos.distanceTo(gnome.mesh.position) > 8) return; gnomeT = 1; S.gnome = (S.gnome ?? 0) + 1; if (S.gnome === 1) say(p.kind, p.id ? '他没有登记，但态度很好。' : '喂，胡子！……他在装死。'); if (S.gnome === 3) say('clock', '别喊了。他是陶的。'); });
  for (const [x, y, z, s] of [[-7, 7, 748, 0.45], [7, 0, 765.5, 0.4], [-7.8, 13, 671.6, 0.42], [-7.6, 7, 756, 0.36]]) prop('planter_pot_clay', { pos: [x, y, z], scale: s, collider: 'cylinder' });
  prop('potted_plant_04', { pos: [-7, 8.4, 748], scale: 0.55, collider: 'none', shadow: false }); prop('watering_can_metal_01', { pos: [7.0, 0, 769.4], rot: [0, 0.3, 0], scale: 0.4, shadow: false }); prop('watering_can_metal_01', { pos: [6.6, 13, 648.2], rot: [0, 2.2, 0], scale: 0.4 });
  for (const [x, y, z, r] of [[-8.6, 1.4, 797, PI / 2], [6.4, 10.0, 750, 0], [7.0, 15.4, 613.6, 0]]) prop('industrial_pipe_lamp', { pos: [x, y, z], rot: [0, r, 0], scale: 0.3, collider: 'none', shadow: false });

  // ==================== 飞行、Boss、结局 ====================
  const flight = K.flight = createFlight(K), finale = K.finale = createFinale(K), battle = K.battle = createBattle(K);
  flight.column(5, 0.1, 799, 1.5, 8); flight.column(0.6, -2, 787.5, 2.6, 7); const ventCol = flight.column(4.4, 7.1, 678.6, 1.9, 8);
  // 半张标签在风里翻飞
  const labelM = K.labelM = finale.halfTag(1); labelM.visible = false; scene.add(labelM);
  K.flyLabel = function* (a, b, sec) { labelM.visible = true; try { for (let t = 0; t < sec;) { t += yield; const k = t / sec; labelM.position.lerpVectors(a, b, k); labelM.position.x += Math.sin(t * 2.6) * 1.6; labelM.position.y += Math.sin(t * 3.7) * 0.9; labelM.rotation.set(t * 2.3, t * 3.1, t * 1.7); } } finally { labelM.visible = false; } };
  // 起飞：两个人同时按住
  const tFly = game.target({ by: 'needle', kind: 'hold', pos: V(0, 14.8, 602.6), range: 6, label: '一起按住：撑伞', enabled: false }), tGrab = game.target({ by: 'magnet', kind: 'hold', pos: V(0, 14.3, 602.6), range: 6, label: '一起按住：抓紧布布', enabled: false });

  // ==================== 流程 ====================
  function setGust(on, calm = 3.4) { gs.on = on; gs.calm = calm; if (!on) { tools.gust.power = tools.gust.warn = 0; gs.t = 0; gs.mode = 'calm'; } }
  tools.gust.zone = (p) => gs.on && p.pos.z > 694 && p.pos.z < 744.5 && p.pos.y > 4 && p.pos.y < 12;
  function updateGust(dt) {
    const g = tools.gust; if (!gs.on) return; gs.t += dt; g.dir.set(1, 0, 0);
    const lead = Math.min(...players.map((p) => p.pos.z)), calm = lead < 712 ? 1.9 : gs.calm;
    if (gs.mode === 'calm') { g.power = Math.max(0, g.power - dt * 3); g.warn = 0; if (gs.t > calm) { gs.mode = 'warn'; gs.t = 0; sfx('weatherSpin', V(0, 9, lead), 0.7); sfx('swing', V(0, 9, lead), 0.5, 0.5); } }
    else if (gs.mode === 'warn') { g.warn = Math.min(1, gs.t / 0.4); if (gs.t > 1.4) { gs.mode = 'blow'; gs.t = 0; gs.n++; sfx('dash', V(0, 9, lead), 1, 0.45); game.shake(0.2); if (gs.n === 1) say('tietie', '东风，八级。建议抓住点什么。'); } }
    else { g.warn = 1; g.power = Math.min(1, gs.t / 0.35); if (Math.random() < dt * 6) FX('paper', V(Math.random() * 2 - 1, 8 + Math.random() * 3, lead + Math.random() * 16 - 8), 2); if (gs.t > 2.4) { gs.mode = 'calm'; gs.t = 0; } }
  }

  let brain = null, next = null;
  function* flow(from) {
    const at = (n) => START[from] <= n;
    if (at(0)) {
      yield* intro();
      K.step('learn', '布布：跳起来按住“纸伞”  铁铁：按住“风扇”吹风车', [['clock', '跳起来，再按住“纸伞”。'], ['tietie', '布布，你飘过去。我负责等。']]);
      say('bubu', '插冰激凌的小纸伞！跳起来按住，能飘。'); say('tietie', '我是手持风扇。三档。');
      yield* K.until(() => S.ladder || (bubu.alive && bubu.grounded && bubu.pos.z < 781.5));
      if (!S.ladder) { K.step('ladder', '布布：解开梯子，接铁铁过来', [['tietie', '梯子就绑在你旁边。']]); say('tietie', '过去了？很好。那我呢？'); }
      yield* K.until(() => S.ladder && K.both((p) => p.pos.z < 781 && p.grounded)); K.reach(1);
    }
    if (at(1)) {
      dropLadder(true);
      K.step('wall', '布布跳起来撑伞，铁铁在下面用“风扇”把她吹上去', [['tietie', '站我前面，跳起来撑伞。我吹你。'], ['bubu', '你对着我吹，别对着墙吹！']]); say('tietie', '墙高六个你。跳起来撑伞，我吹。');
      yield* K.until(() => players.some((p) => p.alive && p.pos.y > 6.8 && p.pos.z < 759.4 && p.grounded));
      K.step('basket', '布布：按住放下篮子；铁铁站进去，布布再松手', [['bubu', '你站进篮子，我一松手你就上来。'], ['tietie', '先放下篮子，等我站稳再松手。']]); say('bubu', '上来了！我放篮子，你站进去。');
      yield* K.until(() => K.both((p) => p.pos.y > 6.8 && p.pos.z < 759.2 && p.grounded)); K.reach(2);
    }
    if (at(2)) {
      setGust(true); audio.intensity?.(0.45);
      K.step('gutter', '小旗一飘就要起风：躲到烟囱旁边', [['clock', '旗子一抖，就快躲。'], ['tietie', '布布撑伞朝着风，我站你背后。']]); say('bubu', '看旗子！旗子一抖就要起风。');
      yield* K.until(() => K.both((p) => p.pos.z < 719.5)); K.reach(3);
    }
    if (at(3)) {
      setGust(true); K.step('escort', '没有烟囱了：布布按住“纸伞”挡风，铁铁贴在她背风面走', [['bubu', '我按住“纸伞”走，你贴紧点。'], ['tietie', '离你一步以内，风就吹不到我。']]);
      say('bubu', '没地方躲了。你贴着我，我撑伞。'); say('tietie', '一步以内。我量过。');
      yield* K.until(() => K.both((p) => p.pos.z < 692.5 && p.grounded)); K.reach(4); setGust(false);
    }
    if (at(4)) {
      audio.intensity?.(0.3); setGust(false);
      K.step('sheet', '布布：按住拉紧床单；铁铁：跳上去弹到房顶', [['bubu', '我拉紧，你往上跳！'], ['tietie', '床单松着弹不起来。请拉紧。']]); say('bubu', '床单！我拉紧，你蹦。'); say('tietie', '这不是床单的规定用途。');
      yield* K.until(() => players.some((p) => p.alive && p.pos.y > 12.6 && p.pos.z < 675.4));
      K.step('vent', '铁铁：用“风扇”吹转换气扇；布布：在格栅上跳起来撑伞', [['tietie', '我吹那个铁球，你去格栅上撑伞。'], ['bubu', '你快吹！我跳起来撑着呢！']]); say('tietie', '这个铁球能转。你去下面格栅上。');
      for (let low = false; !K.both((p) => p.pos.y > 12.6 && p.pos.z < 675.4 && p.grounded);) { yield; const q = tie.alive && tie.grounded && tie.pos.y < 9 && bubu.alive && bubu.pos.y > 12.6; if (q !== low) { low = q; game.objective(q ? '布布先上去了：跳下来拉紧床单，把铁铁弹上来' : '铁铁：用“风扇”吹转换气扇；布布：在格栅上跳起来撑伞'); } } K.reach(5);
    }
    if (at(5)) {
      K.step('tune', '铁铁：用“风扇”转天线  布布：看电视，喊他往哪转', [['bubu', '你绕着天线走，风往哪吹它就朝哪。'], ['clock', '布布看电视，铁铁转天线。动嘴。']]);
      say('bubu', '电视！全是雪花。你转天线，我看着。'); say('tietie', '我看不见电视。请描述。');
      yield* K.until(() => S.tuned || S.crossed);
      if (!S.crossed) { K.step('route', '布布：照电视报路线  铁铁：只踩牢的瓦片', [['bubu', '左数第几片，听我的！'], ['tietie', '请报坐标。从左往右数。']]); say('bubu', '有了！是瓦片的路线，听我报！'); }
      yield* K.until(() => S.crossed); K.step('cross', '踩着剩下的瓦片过去');
      yield* K.until(() => K.both((p) => p.pos.z < 626.8 && p.pos.y > 12.6 && p.grounded)); K.reach(6);
    }
    if (at(6)) {
      K.step('takeoff', '走上跳板，一起按住“纸伞”和“风扇”起飞', [['bubu', '你抓紧我，我撑伞！'], ['tietie', '一把伞，两个人。超载了。']]); audio.intensity?.(0.5);
      K.run(K.flyLabel(V(-2, 15, 606), V(4, 24, 560), 5)); say('bubu', '看，标签！被风卷过去了！'); say('tietie', '一把伞两个人。我查过，没有禁止。');
      yield* K.until(() => S.takeoff > 0.35); tFly.enabled = tGrab.enabled = false;
      K.step('fly', '一起推摇杆转向；布布松开“纸伞”俯冲，铁铁按住“风扇”加速', [['bubu', '按住“纸伞”，飞进热气里就能升高！'], ['tietie', '两人往同一边推，转得最快。']]); yield* flight.run(); S.flown = true;
    }
    game.checkpointIndex = 7; S.boss = true; hints = []; battle.start(from === 'boss' ? S.bossAt ?? 1 : 1, from === 'boss' && !S.withIntro);
  }
  function* intro() {
    yield* K.cine([
      { from: [17, 20, 838], to: [10, 11, 824], look: [0, 6, 770], lookTo: [0, 3, 790], time: 4.6, onStart: () => set.flash(1, V(40, 70, 700), V(28, -10, 690)), say: ['clock', '屋顶。风大，雨大，脾气更大。'] },
      { from: [-1.8, 1.4, 800.6], to: [-0.6, 1.6, 801.6], look: [0.1, 0.9, 806], time: 3.4, onStart: () => players.forEach((p) => { p.yaw = PI; }), say: [['bubu', '标签呢？刚才还在！'], ['tietie', '在你头顶，七米，正在往上。']] },
      { from: [3, 2.4, 809], to: [2, 3, 807.4], look: [-1, 3.2, 796], lookTo: [4, 7, 780], time: 3, onStart: () => K.run(K.flyLabel(V(-4, 2, 798), V(8, 12, 764), 5)) },
      { from: [-9, 7, 24], to: [-6.5, 6, 18], look: [0, 6.6, 0], time: 3.8, onStart: () => { set.flash(1, V(24, 80, -50), V(14, -10, -60)); battle.show('watch'); }, say: ['rooster', '本屋顶规定：吹上来的，都归我。'] },
    ]);
  }

  // ---------- 每帧 ----------
  const sheetU = sheetMesh.geometry.attributes.position, sheetX = Float32Array.from(sheetU.array);
  function level(dt, t) {
    updateGust(dt); const k0 = Math.min(1, dt * 6), ck = game.checkpointIndex;
    flags.forEach(({ h, c }, i) => { const g = tools.gust, k = gs.on ? Math.max(g.warn * 0.7, g.power) : 0.15; c.userData.u.uK.value += (k * 0.9 + 0.1 - c.userData.u.uK.value) * k0; h.rotation.z = lerp(h.rotation.z, k * (1.25 + Math.sin(t * 13 + i) * 0.12), k0); });
    // 篮子
    basket.y += clamp((basket.down ? 0.12 : 7.02) - basket.y, -5.5 * dt, 3.4 * dt); basket.z += clamp((START_WALL(S.step) ? 756.4 : 761.2) - basket.z, -9 * dt, 9 * dt); basketG.position.set(2.4, basket.y, basket.z); basketCol.setPose([2.4, basket.y - 0.04, basket.z]); // 先收在屋顶里面，不挡布布往上飞的镜头
    if (ropes[0]) { ropes[0].visible = ropes[1].visible = basketG.visible && basket.z > 761; if (ropes[0].visible) { ropes[0].set(V(2.4, 10.3, 761.2), V(2.4, basket.y + 2.9, 761.2), 0); ropes[1].set(V(2.4, 10.7, 761), V(4.9, 8.6, 751.6), 0); } }
    if (knotRope) { knotRope.visible = knot.visible && !S.ladder; if (knotRope.visible) knotRope.set(V(-3.2, 1.2, 771.8), V(-3.2, 9.6, 780.3), 0.25); }
    // 弹床
    sheet.tight += (sheet.want - sheet.tight) * Math.min(1, dt * 9); sheetCol.bounce = sheet.tight > 0.6 ? 18.5 : 0;
    const on = players.some((p) => p.alive && Math.abs(p.pos.x - sheetPos.x) < 2.3 && Math.abs(p.pos.z - sheetPos.z) < 2.2 && p.pos.y > 7.6 && p.pos.y < 9); sheet.sink += ((on ? 0.45 : 0) - sheet.sink) * Math.min(1, dt * 14);
    if (sheetMesh.visible) { for (let i = 0; i < sheetU.count; i++) { const x = sheetX[i * 3], z = sheetX[i * 3 + 2], e = (1 - (x / 2.35) ** 2) * (1 - (z / 2.25) ** 2); sheetU.setY(i, 0.55 - e * (0.8 * (1 - sheet.tight) + sheet.sink) + Math.sin(t * 5 + x * 2 + z) * 0.05 * (1 - sheet.tight * 0.7)); } sheetU.needsUpdate = true; sheetMesh.geometry.computeVertexNormals(); }
    if (sheetRope) { sheetRope.visible = sheetMesh.visible; if (sheetMesh.visible) sheetRope.set(V(-6.9, 9.1, 686), V(-5.5, 8.9, 681.4), 0.5 * (1 - sheet.tight)); }
    // 换气扇、晾着的床单
    S.vent = Math.max(0, S.vent - dt); ventCol.visible = S.vent > 0; vent.v += ((S.vent > 0 ? 12 : 0.8) - vent.v) * Math.min(1, dt * 0.8); vent.r.rotation.y += vent.v * dt;
    if (!S.sheetsGone && ck >= 5 && players.every((p) => p.alive && p.pos.z < 661.5)) { S.sheetsGone = 0.001; sfx('swing', V(0, 15, 664), 1, 0.6); FX('paper', V(0, 15, 663), 8); }
    if (S.sheetsGone) S.sheetsGone += dt;
    for (const h of hang) { if (S.sheetsGone) { const q = Math.min(1.6, S.sheetsGone), o = q * q; h.col.enabled = false; h.c.userData.u.uK.value = 1.5; h.c.position.set(h.x + o * 14, 17.8 + o * 5, 664 - o * 3); h.c.rotation.set(1.2 * Math.min(1, q * 2), 0, o); h.c.scale.setScalar(q >= 1.6 ? 0 : 1); continue; } h.k = clamp(h.k - dt * 0.6, 0, 1); h.t -= dt; const o = h.t > 0 ? 1 : h.k * 0.5, u = h.c.userData.u; u.uK.value += (0.12 + o * 1.35 - u.uK.value) * k0; h.c.rotation.x = lerp(h.c.rotation.x, h.t > 0 ? 0.9 : 0, Math.min(1, dt * 5)); h.col.enabled = !(h.t > 0) && !players.some((p) => Math.abs(p.pos.z - 664) < 0.8 && Math.abs(p.pos.x - h.x) < 2.9 && p.pos.y > 12); }
    // 天线：松手后会慢慢停住；对准目标方向保持 0.9 秒就锁定
    S.antBlow -= dt; S.antV *= Math.exp(-dt * 3.2); S.ant += S.antV * dt; const miss = Math.abs(turnTo(S.ant, S.goal));
    if (!S.tuned) { S.tune = miss < 0.32 ? S.tune + dt : Math.max(0, S.tune - dt * 2); if (S.step === 'tune' && S.tune > 0.9) { S.tuned = true; S.antV = 0; sfx('timerRing', TVP, 0.6, 1.4); sfx('win', TVP, 0.4); FX('burst', V(TVP.x, 16, 648.2), '#ffe08a', 26); } } else S.ant += turnTo(S.ant, S.goal) * Math.min(1, dt * 4);
    S.sig = S.tuned ? 1 : clamp(1 - miss / 1.25, 0, 0.85); antG.rotation.set(Math.sin(t * 7) * 0.02, S.ant + Math.sin(t * 5.3) * 0.02, Math.sin(t * 9) * 0.015); tv.set(S.sig, t);
    // 瓦片：踩错立刻塌，3 秒后补回来；铁铁走通之后，坏瓦全掉、牢的留下
    for (const q of tiles) {
      if (q.mode === 'idle') { if (q.ok || !(S.crossed || players.some((p) => p.alive && p.ground === q.col))) continue; q.mode = 'fall'; q.t = q.v = 0; q.wait = S.crossed ? 0.2 + (4 - q.r) * 0.15 + Math.random() * 0.3 : 0.1; if (!S.crossed) { sfx('bossSnap', q.m.position, 0.5, 1.6); FX('dust', q.m.position, 1); if (!S.fell) { S.fell = 1; say('tietie', '这片不牢。已用身体验证。'); } } }
      if (q.mode !== 'fall') continue; q.t += dt; if (q.t < q.wait) { q.m.rotation.z = Math.sin(q.t * 70) * 0.05; continue; }
      q.col.enabled = false; if (q.m.position.y > -20) { q.v += 30 * dt; q.m.position.y -= q.v * dt; q.m.rotation.x += dt * 2.2; q.m.rotation.z += dt * 1.1; }
      if (S.crossed) { if (q.m.position.y <= -20) q.mode = 'gone'; } else if (q.t > 3.2 && !players.some((p) => p.alive && Math.abs(p.pos.x - q.x) < 1.8 && Math.abs(p.pos.z - q.z) < 1.8)) { q.mode = 'idle'; q.m.position.y = 12.86; q.m.rotation.set(0, 0, 0); q.col.enabled = true; }
    }
    if (!S.crossed && ck === 5 && players.some((p) => (p === tie || S.tuned) && p.alive && p.grounded && p.pos.z < 626.6 && p.pos.y > 12.6)) { S.crossed = S.tuned = true; sfx('bossBreak', V(1, 12, 635), 0.6); say('tietie', '坏的都掉了。剩下的可以走。'); }
    if (gnomeT > 0) { gnomeT -= dt * 1.4; gnome.mesh.rotation.y += dt * 9 * Math.max(0, gnomeT); }
    const ready = S.step === 'takeoff'; tFly.enabled = tGrab.enabled = ready && !mini.on; S.takeoff = ready && bubu.active === tFly && tie.active === tGrab ? S.takeoff + dt : 0;
  }

  function lights(dt, t) {
    const i = clamp(game.checkpointIndex, 0, 7), a = WARM[i], b = WARM2[i], f = 1 + Math.sin(t * 11) * 0.03, c = K.viewCenter();
    if (!K.ownLights) {
      lamps[0].position.set(a[0], a[1], a[2]); lamps[0].intensity = a[3] * f; lamps[1].position.set(b[0], b[1], b[2]); lamps[1].intensity = b[3] * f;
      lamps[2].position.set(c.x + 5, c.y + 17, c.z + 11); lamps[2].target.position.set(c.x, c.y - 3, c.z - 5); lamps[2].intensity = 900;
      if (!S.boss) { lamps[3].position.set(TVP.x, 15.6, 649.5); lamps[3].intensity = 26 + (S.sig ?? 0) * 20 + Math.sin(t * 31) * 5; }
    }
    lamps[4].position.set(c.x - 20, c.y + 42, c.z - 34); lamps[4].intensity = set.flashNow * 9000;
    if (rain) { rain.center.set(c.x, c.y + 3, c.z - 4); const g = tools.gust, s = g.power * 9 + g.warn * 2, x = 2.5 + g.dir.x * s, z = 1 + g.dir.z * s; if (Array.isArray(rain.wind)) { rain.wind[0] = x; rain.wind[1] = z; } else rain.wind?.set?.(x, z); }
  }

  const BOSS_HINT = { 1: [['clock', '铁铁把铁羽毛吹回去，三根破护罩。'], ['bubu', '热气口一开，我撑伞飞上去撞他！']], 2: [['tietie', '他冲过来时，布布撑伞顶住，我吹。'], ['clock', '两个人站近一点，一个顶，一个吹。']], 3: [['clock', '他盯着谁，另一个就绕到他背后。'], ['tietie', '插销在他尾巴根上。发亮的那个。']] };
  const START_WALL = (s) => s === 'intro' || s === 'learn' || s === 'ladder' || s === 'wall';
  let flashIn = 6;
  game.add({ update(dt, t) {
    if (dt <= 0) return;
    const list = tasks; tasks = []; const keep = list.filter((g) => !stepGen(g, dt)); tasks = keep.concat(tasks);
    if (next) { const n = next; next = null; enter(n); }
    if (brain && stepGen(brain, dt)) brain = null;
    set.update(dt, t); tools.update(dt, t); if (!S.boss) level(dt, t); flight.update(dt, t); battle.update(dt, t); finale.update(dt, t); mini.update(dt, t); lights(dt, t);
    if (!S.calmSky && (flashIn -= dt) < 0) { flashIn = 7 + Math.random() * 9; const c = K.viewCenter(), x = c.x + (Math.random() - 0.5) * 120; set.flash(0.55 + Math.random() * 0.45, V(x, 75, c.z - 95), V(x + (Math.random() - 0.5) * 24, -20, c.z - 100)); }
    const st = battle.st, prog = S.boss ? st.phase * 100 + st.hits * 10 + st.shield : 0; if (prog !== S.prog) { S.prog = prog; hintT = 0; } // 打出进展就重新计时
    const hs = S.boss ? (st.over || st.finished ? [] : BOSS_HINT[st.phase] ?? []) : hints;
    if (hs.length && !game.cut && !mini.on && (hintT += dt) > 40) { hintT = 12; const h = hs[hintI++ % hs.length]; say(h[0], h[1]); }
  } });
  K.storm = audio.loop?.('storm'); K.storm?.volume?.(0.5);

  // ---------- 跳转（测试用） ----------
  function enter({ name, boss, intro: wi }) {
    if (K.job) K.job.dead = true; if (game.cut) game.cut.skip = true;
    tasks.forEach((g) => g.return?.()); tasks = []; brain?.return?.(); brain = null; K.cutting = false;
    const i = START[name]; flight.stop(); battle.stop(); mini.stop(); if (finale.on) { finale.stop(); set.mood(STORM); } setGust(false); S.bossAt = boss; S.withIntro = wi; S.boss = name === 'boss'; if (i >= 6) S.tuned = S.crossed = true;
    game.checkpointIndex = i; players.forEach((p) => { p.rider = null; p.pose(null); p.lock(false); p.reset(game.spawnPoint(p.id)); p.snapCamera = true; });
    brain = flow(name);
  }
  const names = Object.keys(START), skip = (n, o = {}) => { next = { name: typeof n === 'number' ? names[n] : n, ...o }; };
  game.ch6 = { S, K, gs, tools, set, flight, battle, finale, names, goto: skip, get step() { return S.step; } };
  game.boss = battle.api((n) => skip('boss', { boss: n }));
  game.on('finish', () => { tools.stop(); K.storm?.stop?.(); rain?.stop?.(); });
  brain = flow('intro');
}

function createTV(K, P, world) {
  const { S, set, mat, game } = K, g = new THREE.Group(); g.position.copy(P); g.rotation.y = 0.1; g.userData.z = [650, 643]; game.scene.add(g); set.sections.push(g);
  const k = new Kit(mat); k.add(game.mats.worldUV(G.box(4.8, 3.6, 2.6, 0.25)), 'wood', [0, 2.3, 0]).add(G.box(3.5, 2.8, 0.2, 0.2), 'rubber', [-0.45, 2.35, 1.28]).add(G.box(0.8, 2.8, 0.1, 0.05), 'steel', [1.85, 2.35, 1.3]); for (const y of [3.2, 2.5]) k.add(G.cyl(0.22, 0.24, 0.2, 18), 'brass', [1.85, y, 1.42], [PI / 2, 0, 0]); for (let i = 0; i < 6; i++) k.add(G.box(0.6, 0.05, 0.06, 0.01), 'steelDark', [1.85, 1.9 - i * 0.13, 1.37]);
  for (const x of [-1.9, 1.9]) for (const z of [-0.8, 0.8]) k.add(G.cyl(0.12, 0.08, 0.6, 10), 'woodLight', [x, 0.25, z]); k.build(g); world.addBox({ pos: [P.x, P.y + 2, P.z], size: [4.8, 4.2, 2.6], data: { surface: 'wood', noCam: true } });
  const u = { uMap: { value: canvasTex(384, 304, (c) => {
    c.fillStyle = '#12232c'; c.fillRect(0, 0, 384, 304); c.fillStyle = '#e9e2c8'; c.font = `bold 28px ${HAND}`; c.textAlign = 'center'; c.fillText('今晚瓦片路况', 192, 34);
    for (let r = 0; r < 5; r++) for (let q = 0; q < 4; q++) { const x = 66 + q * 64, y = 252 - r * 50, on = S.route[r] === q; c.fillStyle = on ? '#ffc648' : '#31505e'; c.fillRect(x, y - 38, 56, 42); }
    c.fillStyle = '#9fd0da'; c.font = 'bold 22px sans-serif'; c.fillText('对面', 350, 48); c.fillText('脚下', 32, 240); c.strokeStyle = '#5a2d08'; c.lineWidth = 6; c.beginPath(); S.route.forEach((q, r) => c[r ? 'lineTo' : 'moveTo'](94 + q * 64, 235 - r * 50)); c.stroke(); c.fillStyle = '#5a2d08'; S.route.forEach((q, r) => { c.beginPath(); c.arc(94 + q * 64, 235 - r * 50, 9, 0, 7); c.fill(); });
  }) }, uS: { value: 0 }, uT: { value: 0 } };
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.5, 12, 10), new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; vec3 p=position; p.z+=.14*(1.-dot(uv-.5,uv-.5)*3.); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }',
    fragmentShader: `varying vec2 vUv; uniform sampler2D uMap; uniform float uS,uT; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+uT*7.)*43758.5453); }
      void main(){ vec2 p=vUv; float bad=1.-uS; p.x+=bad*.12*sin(p.y*22.+uT*9.)*step(.35,h(vec2(floor(p.y*24.),floor(uT*12.)))); p.y=fract(p.y+bad*bad*uT*.7); vec3 c=texture2D(uMap,p).rgb; float n=h(floor(vUv*vec2(190.,150.))); c=mix(c,vec3(n*.75),smoothstep(.0,.9,bad)); c*=.86+.14*sin(vUv.y*620.); float v=1.-dot(vUv-.5,vUv-.5)*1.1; gl_FragColor=vec4(c*v*1.55*vec3(.92,1.,1.06),1.); }` }));
  scr.position.set(-0.45, 2.35, 1.4); g.add(scr);
  return { set(s, t) { u.uS.value = s; u.uT.value = t % 100; } };
}

// ==================== 对战小游戏：接纸片（30 秒） ====================
function createMini(K) {
  const { game, set, mat, players, S, say, sfx, FX, tools } = K, C = V(0, 13, 617), N = 16;
  const box = new THREE.Group(); box.position.set(-6.8, 13, 616.5); box.rotation.y = 0.9; box.userData.z = [620, 612]; game.scene.add(box); set.sections.push(box);
  const k = new Kit(mat); k.add(G.cyl(0.14, 0.14, 2.2, 10), 'woodLight', [0, 1.1, 0]).add(G.box(1.4, 1.1, 2, 0.2), 'paintRed', [0, 2.6, 0]).add(G.cyl(0.7, 0.7, 2, 24), 'paintRed', [0, 3.1, 0], [PI / 2, 0, 0]).add(G.box(0.9, 0.12, 0.1, 0.02), 'steelDark', [0, 2.9, 1.02]).add(G.box(0.1, 0.8, 0.3, 0.03), 'brass', [0.8, 3.3, 0.4]); k.build(box);
  game.world.addBox({ pos: [-6.8, 14.5, 616.5], size: [1.6, 3.4, 1.8], data: { surface: 'metal', noCam: true } });
  const geo = new THREE.PlaneGeometry(0.75, 0.55), im = [0xf4ecd8, 0xffd23c].map((c, i) => { const o = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: c, side: THREE.DoubleSide, roughness: 0.7, emissive: c, emissiveIntensity: i ? 0.7 : 0.18 }), N); o.count = 0; o.frustumCulled = false; game.scene.add(o); return o; });
  const papers = Array.from({ length: N }, () => ({ on: false, p: V(), v: V(), gold: false, ph: 0 })), d = new THREE.Object3D(), M = { on: false, t: 0, s: [0, 0], cd: 0 };
  const near = (p) => M.cd <= 0 && !M.on && !S.boss && p.pos.distanceTo(box.position) < 4.5 && p.grounded;
  for (const by of ['needle', 'magnet']) game.target({ by, kind: 'tap', pos: V(-6.6, 15.4, 616.8), range: 5, label: '接纸片比赛', canUse: near, onStart: start });
  for (const q of papers) tools.thing({ pos: () => q.p, r: 0.9, w: 1.6, on: () => q.on, blow: (dt, pw, dir) => { q.v.addScaledVector(dir, 26 * dt * pw); q.v.y += 9 * dt; } }); // 铁铁能把纸片吹走、吹过来
  let old = '';
  function start() { M.on = true; M.t = 30; M.s = [0, 0]; old = game.objectiveText; sfx('timerRing', C, 0.7); say('bubu', '接纸片！金的是彩票，算三张！'); papers.forEach((q) => (q.on = false)); }
  function stop() { if (!M.on) return; M.on = false; M.cd = 3; papers.forEach((q) => (q.on = false)); game.objective(old); }
  M.stop = stop;
  M.update = (dt, t) => {
    M.cd -= dt; im[0].count = im[1].count = 0; if (!M.on) return; M.t -= dt; game.objective(`接纸片  布布 ${M.s[0]} : ${M.s[1]} 铁铁   还剩 ${Math.max(0, Math.ceil(M.t))} 秒`);
    if (Math.random() < dt * 2.6) { const q = papers.find((o) => !o.on); if (q) { q.on = true; q.gold = Math.random() < 0.16; q.ph = Math.random() * 9; q.p.set(C.x + (Math.random() - 0.5) * 13, C.y + 6.5, C.z + (Math.random() - 0.5) * 13); q.v.set(0, -1.6, 0); } }
    for (const q of papers) {
      if (!q.on) continue; q.v.x += Math.sin(t * 1.7 + q.ph) * 6 * dt; q.v.z += Math.cos(t * 1.3 + q.ph) * 6 * dt; q.v.multiplyScalar(1 - 1.2 * dt); q.v.y += (-1.9 - q.v.y) * dt * 2; q.p.addScaledVector(q.v, dt); q.p.x = clamp(q.p.x, -7.5, 7.5); q.p.z = clamp(q.p.z, C.z - 8.5, C.z + 8);
      if (q.p.y < C.y + 0.05) { q.on = false; continue; }
      for (const p of players) if (p.alive && Math.hypot(p.pos.x - q.p.x, p.pos.z - q.p.z) < 0.85 && q.p.y > p.pos.y - 0.3 && q.p.y < p.pos.y + 1.7) { q.on = false; M.s[p.id] += q.gold ? 3 : 1; sfx(q.gold ? 'win' : 'paperUnfold', q.p, 0.7, 1 + p.id * 0.15); FX('burst', q.p, q.gold ? '#ffd23c' : '#ffffff', q.gold ? 20 : 8); game.vibrate(p.id, 30); break; }
      if (!q.on) continue; d.position.copy(q.p); d.rotation.set(Math.sin(t * 3 + q.ph) * 0.9, t * 1.6 + q.ph, Math.cos(t * 2.4 + q.ph) * 0.7); d.scale.setScalar(q.gold ? 1.25 : 1); d.updateMatrix(); const o = im[q.gold ? 1 : 0]; o.setMatrixAt(o.count++, d.matrix); o.instanceMatrix.needsUpdate = true;
    }
    if (M.t > 0) return; const [a, b] = M.s; stop(); sfx('win', C); game.ui.toast(`布布 ${a} : ${b} 铁铁`); S.mini = true; players.forEach((p) => p.pose((p.id ? b >= a : a >= b) ? 'celebrate' : 'wave')); K.run((function* () { yield* K.wait(1.8); players.forEach((p) => p.pose(null)); })());
    if (a === b) say('tietie', '平局。建议各退一步。'); else if (a > b) { say('bubu', '手快有，手慢无！'); say('tietie', '纸片有静电。偏袒毛毡。'); } else { say('tietie', '数量说明一切。'); say('bubu', '你拿风扇作弊！'); }
  };
  return M;
}

// ==================== 缺模型时的占位 ====================
const FALL = {
  garden_gnome(K) { const g = new THREE.Group(), k = new Kit(K.mat), s = 4.3; k.add(G.lathe([[0, 0], [0.7, 0], [0.75, 0.3], [0.6, 1.2], [0.4, 1.5], [0, 1.6]], 20), 'paintTeal').add(G.sph(0.42, 16, 12), 'woodLight', [0, 1.8, 0.05]).add(G.cone(0.5, 1.4, 16), 'paintRed', [0, 2.6, 0]).add(G.sph(0.4, 14, 10), 'paper', [0, 1.5, 0.25], [0, 0, 0], [1, 1.2, 0.7]).add(G.sph(0.1, 8, 6), 'paintRed', [0, 1.85, 0.48]); k.build(g); g.scale.setScalar(s); return g; },
  planter_pot_clay(K) { const g = new THREE.Group(), k = new Kit(K.mat); k.add(G.lathe([[0, 0], [1.9, 0], [2.4, 3.6], [2.65, 3.6], [2.65, 4.4], [2.4, 4.4], [2.2, 3.8], [0, 3.7]], 28), K.M.clay); k.build(g); return g; },
  watering_can_metal_01(K) { const g = new THREE.Group(), k = new Kit(K.mat); k.add(G.cyl(1.8, 1.9, 3.4, 26), 'steel', [0, 1.7, -1.5]).add(G.tube([[0, 1, 0.2], [0, 2.4, 2], [0, 3.8, 4]], 0.26, 16, 8), 'steel'); k.build(g); return g; },
  industrial_pipe_lamp(K) { const g = new THREE.Group(), k = new Kit(K.mat); k.add(G.tube([[0, 3, -2.4], [0, 6.6, -2], [0, 7, 0.4], [0, 5, 1.4]], 0.24, 24, 8), 'steelDark').add(G.sph(0.9, 16, 12), 'glowWarm', [0, 4, 1.4]); k.build(g); return g; },
};
