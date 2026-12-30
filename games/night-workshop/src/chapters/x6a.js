// x6a《烟囱里》：竖直向上的一关。规则只有一条——热气从下往上走，关上风门它就换一条路。
// ── 高度 ──
// 0    炉膛     认识：吹炭变热、撑伞上浮；喊一声换路，铁盘载铁铁           CP0
// 14   岔道     展开：两人轮流给对方让路；飞过隔墙时在半空换路              CP1
// 30   湿木头   展开：吹开烟，拉开烟门，木头才烧得起来                       CP2
// 45   倒灌     反转：雨浇火盆，布布撑伞护火，铁铁往上爬去转风帽             CP3
// 61   煤灰     高潮：煤灰着了，两人被热浪顶上去，喷出烟囱口                 CP4
import * as THREE from 'three';
import { createKit, G, Kit, V, PI, TAU, clamp, lerp, damp, rng, puffs, crowShape, waterSheet, heatColumn } from './x6a-kit.js';
import { createShaft, W, BACK, FRONT } from './x6a-set.js';
import { createRide } from './x6a-ride.js';

const INSIDE = {
  background: '#090605', fog: ['#1b0f0a', 26, 92], hemi: ['#93a9d6', '#6a3a22', 0.8],
  sun: { color: '#c3d2f6', intensity: 3.1, dir: [0.34, 0.86, 0.62] }, exposure: 1.28,
  bloom: { strength: 0.75, threshold: 1 }, dof: { focusRange: 12, strength: 0.5 }, vignette: 0.34, tint: '#fff6ee', env: 0.42,
};
const OUTSIDE = {
  background: '#0d1626', fog: ['#1a2740', 46, 260], hemi: ['#9ab4e2', '#4a4440', 1.35],
  sun: { color: '#b4c8f4', intensity: 3.6, dir: [-0.5, 0.95, 0.42] }, exposure: 1.3,
  bloom: { strength: 0.6, threshold: 1 }, dof: { focusRange: 9, strength: 0.6 }, vignette: 0.28, tint: '#f6f9ff', env: 0.75,
};
const Y = [0, 14, 30, 45, 61], ZC = -2.6;

function build(game) {
  const K = createKit(game, 'x6a', { mood: INSIDE, storm: 0.16 }), { S, mat, bubu, tie, players, sfx, FX, say, set, tools, fx, audio, world, scene } = K;
  const sh = createShaft(K), { M, nearY } = sh;
  Object.assign(S, { d0: 'mid', d1: 'R', d2: 'L', open2: false, h0: 0.3, logs: 0, draft: 0, dry: 0, cowl: 0, rain: { on: false, side: 1, t: 0, warn: false, done: false }, fl: 1, fr: 1, soot: 0, cough: 0, wrong: 0 });
  set.town.visible = true; tools.calm = 0;

  game.setPath([[0, 0, 1], [0, 0, -1], [0, 14, -2], [0, 30, -3], [0, 45, -4], [0, 61, -5]]);
  [[-2.6, 2.6, 0], [-4, 6, 14], [-7, -2.6, 30], [-1.6, 1.6, 45], [-2.4, 2.4, 61]].forEach(([a, b, y]) => K.checkpoint({ pos: [0, y, -1], spawns: [[a, y + 0.1, 0.2], [b, y + 0.1, 0.2]], killY: y - 9 }));
  // 每人一台自己的镜头提示：跟着人，角度和远近按情况变
  const cams = players.map(() => game.cameraHint({ pos: [0, 0, 0], radius: 3, yaw: PI, pitch: 0.06, dist: 11 }));

  // ==================== 井壁 ====================
  for (let y = -16; y < 80; y += 16) K.show(sh.chunk(y), nearY(y, y + 16, 14, 14));
  for (const s of [-1, 1]) world.addBox({ pos: [s * (W + 1), 40, 0], size: [2, 130, 30], data: { surface: 'wood', noCam: true, noRay: true } });
  world.addBox({ pos: [0, 40, BACK - 1], size: [22, 130, 2], data: { surface: 'wood', noCam: true, noRay: true } }); world.addBox({ pos: [0, 40, FRONT + 1.35], size: [22, 130, 2], data: { noCam: true, noRay: true } });

  const HT = { 1: [], 2: [], 3: [], 4: [] }; // 每层的翻板
  const shut = (k, instant) => HT[k].forEach((h) => h.close(instant));
  const button = (p) => game.collect({ pos: p });

  // ==================== 第 0 层：炉膛 ====================
  const f0 = sh.fire(0, 0, ZC - 0.4, { r: 2.3, n: 62, h: 3 });
  {
    const b = K.group(nearY(-1, 14)); const r = rng(9);
    for (let i = 0; i < 10; i++) for (let j = 0; j < 5; j++) b.add(j % 2 ? M.ash : M.soot, G.box(1.74, 0.6, 1.72, 0.07), [-W + 0.9 + i * 1.8, -0.31 + r(-0.03, 0.03), BACK + 0.9 + j * 1.8], undefined, 1, 0.2);
    K.solid([0, -0.5, -2], [20, 1, 12], { s: 'wood' });
    // 炉床：一圈耐火砖围着炭
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; b.add(M.ash, G.box(1.05, 0.62, 0.55, 0.08), [Math.cos(a) * 2.65, 0.28, ZC - 0.4 + Math.sin(a) * 2.2], [0, -a + PI / 2, 0], 1, 0.3); }
    sh.ledge(b, 3.6, W, 8); // 右边的砖沿：风箱
    for (let i = 0; i < 9; i++) b.add(M.iron, G.cyl(0.07, 0.07, 1.5, 8), [-3.2, 1.2 + i * 1.5, BACK + 0.35], [0, 0, PI / 2]); // 扫烟囱的铁梯，断了几级
    b.flush({ cast: true });
  }
  const hot = world.addCylinder({ pos: [0, 0.3, ZC - 0.4], radius: 2.1, height: 0.7, bounce: 8.6, data: { surface: 'wood', noCam: true, noRay: true } }); // 炭上站不住，烫得蹦起来
  const lid = sh.lid(2.75, 3.4, ZC); const lidA = () => { lid.want = S.d0 === 'mid' ? -1.42 : -0.12; };
  const p0 = sh.plate({ x: -7, y0: 0.4, y1: 13.84, rider: true, heat: () => (S.d0 !== 'L' ? 0 : S.h0 > 0.7 ? S.h0 : 0.3) });
  const flip0 = () => { S.d0 = S.d0 === 'mid' ? 'L' : 'mid'; lidA(); clang(V(0, 3.5, ZC)); K.nudge(); };
  const clang = (p) => { sfx('gateClang', p); sfx('lever', p, 0.8, 0.75); sfx('clang', p, 0.5, 0.7); FX('sparks', p, null, 10); FX('dust', p, 1.2); game.shake(0.14, p); };
  sh.horn(6.9, 0, -5.9, flip0, { tube: [[6.9, 0.4, -6.3], [6.9, 3.4, -6.7], [3.1, 3.5, -6.8], [3.0, 3.5, -4]] }); sh.horn(4.7, 8, -5.8, flip0, { tube: [[4.7, 8.3, -6.4], [4.7, 6.4, -6.7], [3.4, 3.6, -6.75], [3.0, 3.5, -4]] }); sh.horn(-4, 14, -5.9, flip0, { tube: [[-4, 14.2, -6.5], [-4, 11, -6.7], [-3.2, 4, -6.75], [-2.8, 3.5, -4]] });
  // 风箱：踩上去就自己弹，一弹一口气
  const bel = { k: 0, g: new THREE.Group(), pos: V(7.3, 8, ZC) }; bel.g.position.copy(bel.pos); scene.add(bel.g); K.show(bel.g, nearY(8, 9));
  bel.folds = new THREE.Group(); bel.g.add(bel.folds); { const k = new Kit(mat); k.add(G.box(2.7, 0.16, 2.7, 0.07), M.wood, [0, 0.1, 0]); for (let i = 0; i < 5; i++) { const o = 0.06 * (i % 2); k.add(G.box(2.44 - o * 5, 0.16, 2.44 - o * 5, 0.07), mat('leather'), [0, 0.26 + i * 0.16, 0]); } k.build(bel.folds); }
  bel.top = new THREE.Group(); bel.g.add(bel.top); { const k = new Kit(mat); k.add(G.box(2.7, 0.18, 2.7, 0.07), mat('woodLight')).add(G.box(2.2, 0.03, 0.3, 0.01), 'paintRed', [0, 0.1, 0]).add(G.box(0.3, 0.03, 2.2, 0.01), 'paintRed', [0, 0.1, 0]); for (const s of [-1, 1]) for (const q of [-1, 1]) k.add(G.sph(0.09, 8, 6), 'brass', [s * 1.15, 0.1, q * 1.15]); k.build(bel.top); }
  const belCol = world.addBox({ pos: [7.3, 8.62, ZC], size: [2.7, 1.2, 2.7], bounce: 9.4, data: { surface: 'paper', noCam: true, noRay: true } });
  const beltube = new Kit(mat); beltube.add(G.tube([[7.3, 8, -4.1], [7.6, 6.8, -6.4], [7.6, 1.4, -6.7], [2.8, 0.7, -6.5], [1.6, 0.5, -4.6]], 0.2, 60, 9), M.copper); beltube.build(scene).forEach((m) => K.show(m, nearY(0, 8)));
  const g1 = (() => { const b = K.group(nearY(13, 14)); sh.grate(b, -5.2, -2.7, Y[1]); sh.grate(b, 2.7, W, Y[1]); b.flush(); HT[1].push(sh.hatch(-W, -5.2, Y[1]), sh.hatch(-2.7, 2.7, Y[1])); })(); void g1;

  // ==================== 第 1 层：岔道 ====================
  {
    const b = K.group(nearY(14, 30)); sh.ledge(b, -4.4, -0.5, 20); sh.ledge(b, 0.5, 4.8, 20);
    // 隔墙：正面是一根砖柱，中段有铁栏窗，两边看得见、过不去
    const brick = (y, d = BACK, e = FRONT - 0.2) => { for (let z = d, i = 0; z < e; z += 1.3, i++) b.add(i % 2 ? M.soot : M.soot, G.box(1.0, 0.66, 1.24, 0.07), [0, y, Math.min(z + 0.62, e - 0.62)], undefined, 1, 0.2); };
    for (let y = 17.9; y < 24.9; y += 0.72) if (y < 20.7 || y > 22.9) brick(y); b.add(M.ash, G.box(1.3, 0.34, FRONT - BACK, 0.08), [0, 25.05, (FRONT + BACK) / 2], undefined, 1, 0.2).add(M.ash, G.box(1.3, 0.4, FRONT - BACK, 0.08), [0, 17.4, (FRONT + BACK) / 2], undefined, 1, 0.2);
    for (let i = 0; i < 9; i++) b.add(M.rail, G.cyl(0.08, 0.08, 2.5, 8), [0, 21.8, BACK + 0.7 + i * 0.95]);
    K.solid([0, 21.2, (FRONT + BACK) / 2], [1, 8, FRONT - BACK], { s: 'wood' });
    // 滚烫的铁皮罩：站不住，会把人蹦起来
    b.add(M.copper, new THREE.CylinderGeometry(2.0, 2.0, 5.6, 24, 1, false, -PI / 2, PI), [2.65, 22.2, -3.4], [-PI / 2, 0, 0], [1, 1, 0.75], 0.2); for (const z of [-5.8, -3.4, -1]) b.add(M.brass, G.tor(2.02, 0.07, 6, 20, PI), [2.65, 22.2, z], [0, 0, 0], [1, 0.76, 1]);
    b.flush();
  }
  world.addBox({ pos: [2.65, 22.85, -3], size: [4.1, 1.5, 7.6], bounce: 8.2, data: { surface: 'metal', noCam: true, noRay: true, hood: true } });
  const fl1 = sh.flap(0, 15.7, -5.9, { w: 3, h: 1.4 }), fl2 = sh.flap(0, 26.4, -5.9, { w: 3, h: 1.4 }); const flips = () => { fl1.set(S.d1 === 'L' ? 1 : -1); fl2.set(S.d2 === 'L' ? 1 : -1); };
  const flip1 = () => { S.d1 = S.d1 === 'L' ? 'R' : 'L'; flips(); clang(V(0, 15.7, -5.6)); K.nudge(); }, flip2 = () => { S.d2 = S.d2 === 'L' ? 'R' : 'L'; flips(); clang(V(0, 26.4, -5.6)); K.nudge(); S.n2 = (S.n2 ?? 0) + 1; };
  const p1 = sh.plate({ x: 6.9, y0: 14.36, y1: () => (S.d2 === 'R' && !S.rescue ? 29.84 : 19.86), rest: 19.8, up: 3.9, down: 3.6, heat: () => (S.rescue ? p1.has(tie) : p1y() < 19.84 ? S.d1 === 'R' || (S.step === 'lift2' && tie.pos.y > 19.6 && bubu.pos.y > 29) : S.d2 === 'R') ? 1 : 0 }); function p1y() { return p1?.y ?? 19.8; }
  sh.horn(-1.6, 14, -5.9, flip1, { tube: [[-1.6, 14.2, -6.5], [-1.5, 15.2, -6.7], [-0.7, 15.7, -6.6]] }); sh.horn(-1.7, 20, -5.9, flip1, { tube: [[-1.7, 20.1, -6.5], [-1.9, 18, -6.7], [-1.2, 16, -6.6]] });
  sh.horn(1.5, 20, -5.9, flip2, { tube: [[1.5, 20.2, -6.5], [1.0, 22, -6.75], [1.0, 25, -6.75], [0.7, 26.2, -6.6]] }); sh.horn(-4.4, 30, -5.9, flip2, { tube: [[-4.4, 30.1, -6.5], [-4.2, 28, -6.75], [-1.4, 27, -6.75], [-0.8, 26.7, -6.6]] });
  // 接错的喇叭：通到滴答爷爷那儿
  sh.horn(-7.9, 14, -5.9, (p) => { S.wrong++; K.after(0.5, () => { sfx('shout_' + p.kind, V(-7.9, 15, -6), 0.45, 0.62); }); K.after(0.95, () => { sfx('shout_' + p.kind, V(-7.9, 15, -6), 0.22, 0.5); }); if (S.wrong === 1) K.after(1.2, () => say('clock', '这根通我这儿。小声点。')); if (S.wrong === 3) K.after(1.2, () => { sfx('timerRing', V(-7.9, 15, -6), 0.5, 0.7); }); }, { sign: false, tube: [[-7.9, 14.3, -6.5], [-8.3, 18, -6.8], [-8.3, 29, -6.8]] });
  { const b = K.group(nearY(29, 30)); sh.grate(b, -W, 0.4, Y[2]); b.flush(); HT[2].push(sh.hatch(0.4, 5, Y[2]), sh.hatch(5, W, Y[2])); }

  // ==================== 第 2 层：湿木头 ====================
  const LX = -1.9, logs = sh.fire(LX, 30.6, -3, { r: 1.9, n: 26, h: 2.7 });
  {
    const b = K.group(nearY(30, 45)); const r = rng(21), bark = mat('wood', { color: 0x8a7a6c }), cut = mat('woodLight', { color: 0xd8b890 });
    for (const [x, y, z, a] of [[LX - 1, 30.45, -3, 0.1], [LX, 30.45, -3.1, -0.06], [LX + 1, 30.45, -2.9, 0.05], [LX - 0.5, 31.2, -3, 1.52], [LX + 0.5, 31.25, -2.6, 1.62]]) { const l = r(3.4, 4), k = b.at([x, y, z], [0, a, 0]); k.add(bark, G.cyl(0.44, 0.47, l, 14), [0, 0, 0], [PI / 2, 0, 0]).add(cut, new THREE.CircleGeometry(0.4, 14), [0, 0, l / 2 + 0.005], undefined, 1, 0.4); }
    K.solid([LX, 30.75, -3], [3.6, 1.5, 3.8], { s: 'wood', noRay: true });
    sh.ledge(b, 6.9, W, 35); sh.ledge(b, 6.9, W, 38.8); sh.ledge(b, 6.9, W, 42.6); sh.ledge(b, -W, -5.4, 34, { z1: -3.4 });
    b.add('wood', G.box(2.6, 1.9, 2.6, 0.08), [-6.3, 30.96, -2]).add(M.iron, G.box(2.7, 0.2, 2.7, 0.04), [-6.3, 31.3, -2]).add(M.iron, G.box(2.7, 0.2, 2.7, 0.04), [-6.3, 30.5, -2]).add('woodLight', G.box(2.7, 0.14, 2.7, 0.04), [-6.3, 31.86, -2]); K.solid([-6.3, 31, -2], [2.7, 1.95, 2.7], { s: 'wood' }); // 柴箱
    b.flush();
  }
  const door = sh.flap(5.4, 44.1, -6.4, { w: 2.6, h: 0.9 }); door.want = 0; const chain = fx.thread?.(); K.onFinish = () => { ride.stop(); fireLoop?.stop?.(); rain?.stop?.(); };
  const tChain = game.target({ by: 'needle', kind: 'hold', pos: V(8.1, 43.9, -4.6), range: 5.5, label: '拉开烟门', enabled: false, canUse: (p) => p.pos.y > 42.2 && p.pos.y < 44.9, onStart() { S.pull = 1; sfx('threadTight', V(8, 44, -5)); sfx('gear', V(8, 44, -5), 0.7); }, onEnd() { S.pull = 0; } });
  { const k = new Kit(mat), g = new THREE.Group(); g.position.set(8.1, 43.9, -4.6); scene.add(g); k.add(G.tor(0.3, 0.07, 8, 20), M.brass).add(G.box(0.7, 0.14, 0.14, 0.04), 'paintRed', [0, -0.38, 0]); k.build(g); K.show(g, nearY(43, 44)); S.ring = g; }
  const p2 = sh.plate({ x: LX, z: -3, y0: 32.2, y1: 44.84, rider: true, up: 4, down: 2.4, heat: () => S.logs });
  const SMOKE = [[4.5, 34.0], [4.3, 37.5], [4.7, 41.0]].map(([x, y]) => ({ x, y, d: 1, k: 1, off: V() })), smoke = puffs(150, { color: 0x6f6660, glow: 0.45 }); scene.add(smoke);
  { const b = K.group(nearY(44, 45)); sh.grate(b, -W, -3.95, Y[3]); sh.grate(b, 0.15, W, Y[3]); b.flush(); HT[3].push(sh.hatch(-3.95, 0.15, Y[3])); }

  // ==================== 第 3 层：倒灌 ====================
  const BX = 5.6, bowls = [-1, 1].map((s) => { const f = sh.fire(s * BX, 45, ZC - 0.4, { r: 1.5, n: 26, h: 2.3, bowl: true }); world.addCylinder({ pos: [s * BX, 45.4, ZC - 0.4], radius: 1.35, height: 0.8, bounce: 7.5, data: { surface: 'metal', noCam: true, noRay: true } }); return f; });
  {
    const b = K.group(nearY(45, 61)); sh.ledge(b, -3.4, 3.4, 52.4, { z1: -0.4 }); sh.ledge(b, -3, 3.4, 57.8, { z1: -0.4 });
    for (const s of [-1, 1]) { b.add(M.rust, G.lathe([[0.42, 0], [0.5, 0.1], [0.5, 1.3], [0.4, 1.3], [0.36, 0.1]], 18), [s * 8.9, 49.6, ZC - 0.4], [0, 0, s * 1.25], 1, 0.3).add(M.ash, G.box(0.5, 1.7, 1.7, 0.1), [s * 9.02, 49.7, ZC - 0.4]); } // 灌雨的陶管
    b.flush();
  }
  const jets = [-1, 1].map(() => { const j = fx.jet?.() ?? null; if (j) j.visible = false; return j; });
  const p3 = sh.plate({ x: -BX, y0: 47.1, y1: () => (S.cowl >= 1 ? 60.84 : 52.4), rider: true, heat: () => S.fl }), p4 = sh.plate({ x: BX, y0: 52.42, y1: () => (S.cowl >= 1 ? 60.84 : 57.86), rider: true, heat: () => S.fr });
  const cowl = { v: 0.2, g: new THREE.Group() }; cowl.g.position.set(0.2, 59.55, -6.1); scene.add(cowl.g); K.show(cowl.g, nearY(59, 60));
  { const k = new Kit(mat); k.add(G.tor(1.25, 0.1, 8, 36), M.brass).add(G.cyl(0.26, 0.26, 0.4, 16), M.brass, [0, 0, 0], [PI / 2, 0, 0]); for (let i = 0; i < 8; i++) { const q = G.box(0.52, 0.98, 0.05, 0.02); q.rotateY(0.55); q.translate(0, 0.72, 0); q.rotateZ(i / 8 * TAU); k.add(q, i % 2 ? M.rust : 'paintRed'); } k.build(cowl.g); }
  { const b = K.group(nearY(60, 61)); sh.grate(b, -W, -7.6, Y[4]); sh.grate(b, -3.6, 3.6, Y[4]); sh.grate(b, 7.6, W, Y[4]); b.flush(); HT[4].push(sh.hatch(-7.6, -3.6, Y[4]), sh.hatch(3.6, 7.6, Y[4])); }

  // ==================== 第 4 层：煤灰堆 ====================
  const heap = new THREE.Mesh((() => { const g = new THREE.SphereGeometry(3.1, 40, 18, 0, TAU, 0, PI / 2), p = g.attributes.position, r = rng(3); for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), n = Math.sin(x * 2.3 + z) * 0.16 + Math.sin(z * 3.1 - x * 1.3) * 0.14 + r(-0.04, 0.04); p.setXYZ(i, x * (1 + n * 0.3), p.getY(i) * 0.72 + n * 0.6, z * 0.9); } g.computeVertexNormals(); return g; })(), K.own('plaster', { color: 0x2a2523, roughness: 1 })); heap.position.set(0, 61, -4); heap.castShadow = heap.receiveShadow = true; scene.add(heap); K.show(heap, nearY(61, 63));
  const heapCol = K.solid([0, 61.7, -4.4], [4.6, 1.4, 3.6], { s: 'paper' });
  const ride = createRide(K, sh, { Y0: 64 });

  // ==================== 能力和这一关的互动 ====================
  // 热炭、湿木头、烟、风帽、煤灰都能吹。烟囱里风扇托不动布布太高，要靠热气
  const _p = V(), zone = () => game.checkpointIndex;
  tools.thing({ pos: () => _p.set(0, 1.0, ZC - 0.4), r: 2, w: 0.06, get angle() { return 3.2; }, on: () => zone() === 0, blow: (dt, pw) => { S.h0 = Math.min(1, S.h0 + dt * 1.15 * pw); S.blown = game.time; if (Math.random() < dt * 14) FX('sparks', V((Math.random() - 0.5) * 3, 1, ZC), null, 3); } });
  for (const q of SMOKE) tools.thing({ pos: () => _p.set(q.x + q.off.x, q.y + q.off.y, ZC), r: 2.2, get w() { return bubu.pos.y > q.y + 0.8 ? 3 : 0.25 + Math.max(0, SMOKE.indexOf(q)) * 0.12; }, angle: 3.2, on: () => zone() === 2 && q.d > 0.12 && S.draft < 0.5, blow: (dt, pw, dir) => { q.d = Math.max(0, q.d - dt * 1.7 * pw); q.off.addScaledVector(dir, dt * 3.4); q.rest = 5.5; } });
  tools.thing({ pos: () => _p.set(LX, 31.2, -3), r: 1.7, get w() { return S.draft > 0.5 ? 0.08 : 1.4; }, get angle() { return 3.2; }, on: () => zone() === 2, blow: (dt, pw) => { if (S.draft > 0.5) S.dry = Math.min(1, S.dry + dt * 0.62 * pw);  if (Math.random() < dt * 8) FX('sparks', V(LX, 31.6, -2.6), null, 2); } });
  tools.thing({ pos: () => _p.copy(cowl.g.position), r: 1.7, w: 0.2, angle: 3.2, on: () => zone() === 3 && S.cowl < 1, blow: (dt, pw) => { cowl.v = Math.min(16, cowl.v + dt * 9 * pw); S.cowl = Math.min(1, S.cowl + dt * 0.34 * pw); if (Math.random() < dt * 5) { sfx('weatherSpin', cowl.g.position, 0.5, 0.7 + S.cowl * 0.6); FX('sparks', cowl.g.position, null, 4); } } });
  tools.thing({ pos: () => _p.set(0, 62, -3.6), r: 2.6, w: 0.2, angle: 3.2, on: () => zone() === 4 && S.soot < 1, blow: (dt, pw) => { S.soot = Math.min(1, S.soot + dt * 0.4 * pw); if (Math.random() < dt * 16) FX('smoke', V((Math.random() - 0.5) * 4, 62 + Math.random(), -3.4)); } });
  { // 风扇对着布布：只推得动一点，不能代替热气
    const hold = tools.defs[1].onHold, keep = V(); tools.defs[1].onHold = (p, dt) => { keep.copy(bubu.push); hold(p, dt); const near = clamp(1 - (bubu.pos.y - p.pos.y - 1.5) / 2, 0, 1); bubu.push.x = keep.x + (bubu.push.x - keep.x) * 0.4; bubu.push.z = keep.z; bubu.push.y = keep.y + (bubu.push.y - keep.y) * near; if (near <= 0) tools.fanned = -9; };
  }
  const lift = (x, r, y0, y1, dt, v = 6.4) => { // 方形的上升气流：不看前后，偏了会轻轻往中间带
    if (!bubu.alive || bubu.rider || Math.abs(bubu.pos.x - x) > r || bubu.pos.y < y0 - 0.5 || bubu.pos.y > y1 || !bubu.toolOn || S.cough > 0) return; tools.lifted = game.time; if (bubu.grounded) return;
    bubu.push.y += bubu.vel.y < v ? 34 : 12; if (Math.abs(bubu.input.x) < 0.25) bubu.push.x += clamp((x - bubu.pos.x) * 9 - bubu.vel.x * 3, -14, 14); S.lift = game.time;
  };
  const flues = [
    [sh.flue(0, 0.8, 15.6, 2.5, { z: ZC - 0.2, power: () => (S.d0 === 'mid' && zone() === 0 ? 0.35 + S.h0 * 0.75 : 0), top: () => top0() }), () => S.d0 === 'mid' && zone() === 0, () => top0()],
    [sh.flue(-7, 0.4, 14, 1.7, { power: () => (S.d0 === 'L' && zone() === 0 ? 0.2 + S.h0 : 0), top: () => 1.5 + 13 * S.h0 }), () => S.d0 === 'L' && zone() === 0, () => 1 + 13 * S.h0],
    [sh.flue(-6.6, 14.2, 22, 2.2, { power: () => (zone() === 1 && S.d1 === 'L' ? 1 : 0) }), () => zone() === 1 && S.d1 === 'L', () => 21.8],
    [sh.flue(-6.6, 20, 29, 2.3, { power: () => (zone() === 1 && S.d2 === 'L' && S.open2 ? 1 : 0) }), () => zone() === 1 && S.d2 === 'L' && S.open2, () => 27.7],
    [sh.flue(6.9, 14.2, 20, 1.8, { power: () => (zone() === 1 && S.d1 === 'R' ? 0.9 : 0) }), () => false, () => 0],
    [sh.flue(6.9, 20, 30.5, 1.8, { power: () => (zone() === 1 && S.d2 === 'R' ? 0.9 : 0) }), () => false, () => 0],
    [sh.flue(2.65, 23.6, 32, 2.1, { power: () => (zone() === 1 && S.d2 === 'R' ? 1 : 0) }), () => zone() === 1 && S.d2 === 'R', () => 31.6],
    [sh.flue(4.5, 30.2, 45, 2.4, { power: () => (zone() === 2 ? 0.7 : 0) }), () => zone() === 2, () => 44],
    [sh.flue(LX, 31.6, 45.8, 1.9, { z: -3, power: () => (zone() === 2 ? S.logs : 0) }), () => zone() === 2 && S.logs > 0.55, () => 47],
    [sh.flue(-BX, 45.8, 62, 1.8, { power: () => (zone() === 3 ? S.fl * 0.95 : 0) }), () => zone() === 3 && S.fl > 0.4, () => (S.cowl >= 1 ? 62.6 : 49)],
    [sh.flue(BX, 45.8, 62, 1.8, { power: () => (zone() === 3 ? S.fr * 0.95 : 0) }), () => zone() === 3 && S.fr > 0.4, () => (S.cowl >= 1 ? 62.6 : 49)],
  ];
  const top0 = () => 0.8 + 15.8 * S.h0;
  const slots = [
    sh.slot([[-2.4, 0.5, -6.7], [-7, 0.5, -6.7], [-7, 3.5, -6.7]], () => (S.d0 === 'L' && zone() === 0 ? 0.4 + S.h0 * 0.7 : 0)), sh.slot([[0, 14.4, -6.7], [-6.6, 14.4, -6.7], [-6.6, 17, -6.7]], () => (zone() === 1 && S.d1 === 'L' ? 1 : 0)), sh.slot([[0, 14.4, -6.7], [6.9, 14.4, -6.7], [6.9, 17, -6.7]], () => (zone() === 1 && S.d1 === 'R' ? 1 : 0)),
    sh.slot([[0.6, 26.4, -6.7], [-6.6, 26.4, -6.7], [-6.6, 24, -6.7]], () => (zone() === 1 && S.d2 === 'L' && S.open2 ? 1 : 0)), sh.slot([[0.6, 26.4, -6.7], [6.9, 26.4, -6.7], [6.9, 24, -6.7]], () => (zone() === 1 && S.d2 === 'R' ? 1 : 0)),
  ];

  // 铜纽扣
  button([0, 12.2, ZC]); button([-7, 10.4, ZC]); button([-8, 27.4, ZC]); button([-7.2, 36.4, -5]); button([-4.3, 40, -2.9]); button([-8.2, 58.2, ZC]); button([3.5, 205, ride.Z]);

  // ==================== 外景：开场和收尾用 ====================
  const EX = V(0, 40, -150), out = K.group((e) => e.z < -60);
  {
    set.deck(out, EX.y, -16, 16, EX.z + 12, EX.z - 14, { h: 30, solid: false }); set.chimney(out, EX.x, EX.y, EX.z, { w: 5.2, d: 5.2, h: 9, pots: 0, solid: false }); out.add('clay', G.lathe([[1.9, 0], [1.6, 0.5], [1.55, 1.9], [1.95, 2.1], [1.95, 2.5], [1.5, 2.5], [1.45, 0.4]], 32), [EX.x, EX.y + 9.3, EX.z], undefined, 1, 0.3);
    set.slope(out, -5, EX.y + 0.1, EX.z - 2, 26, 15); set.slope(out, 5.4, EX.y + 9, EX.z - 26, 20, 15, { up: false, m: 'tileB' }); set.chimney(out, 9.5, EX.y, EX.z - 8, { w: 2.6, d: 2.6, h: 5, solid: false }); set.chimney(out, -11, EX.y + 6, EX.z - 12, { w: 2.4, d: 2.4, h: 4.6, solid: false });
    out.add('lead', G.box(1, 1.2, 26, 0.1), [15.4, EX.y + 0.6, EX.z - 1]).add('glowWin', new THREE.PlaneGeometry(2.4, 2.4), [6.2, EX.y + 3, EX.z - 13.9]); out.flush({ cast: ['brick', 'clay', 'lead'] });
  }
  const crow = crowShape(new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.6, metalness: 0.4 })); crow.position.set(EX.x, EX.y + 11.7, EX.z); crow.scale.setScalar(0.95); scene.add(crow); K.show(crow, (e) => e.z < -60);
  const exGlow = K.lamp({ type: 'point', pos: [EX.x, EX.y + 13, EX.z], color: '#ff7a2c', intensity: 0, distance: 40 });
  const rain = fx.rain?.({ center: V(0, 48, -146), size: [34, 18, 34], amount: 0, wind: [3, 0] });
  const jetF = heatColumn(1.5, 9, [2.2, 0.8, 0.2]); jetF.position.set(EX.x, EX.y + 15.6, EX.z); jetF.visible = false; scene.add(jetF);
  const outside = (on) => { set.mood(on ? OUTSIDE : INSIDE, 0); if (rain) rain.amount = on ? 0.9 : 0; tools.calm = on ? 0.12 : 0; S.out = on; };

  // ==================== 灯 ====================
  const LF = K.lamp({ type: 'point', pos: [0, 2.4, 0], color: '#ff8c46', intensity: 120, distance: 24 }), LF2 = K.lamp({ type: 'point', pos: [0, 2, 0], color: '#ff9850', intensity: 0, distance: 20 }), LP = players.map(() => K.lamp({ type: 'point', pos: [0, 3, 5], color: '#ffe2c0', intensity: 40, distance: 17 })), LT = K.lamp({ type: 'point', pos: [0, 12, 1], color: '#86a8ff', intensity: 130, distance: 26 });
  const fireLoop = audio.loop?.('fire', { pos: V(0, 1, -2) });

  // ==================== 流程 ====================
  // 等到 cond 成立；期间 tell() 按场上情况换任务提示，谁掉下来了也说得清该干什么
  function* guide(cond, tell) { let cur = ''; while (!cond()) { const s = tell(); if (s && s !== cur) { cur = s; game.objective(s); } yield; } }
  const up = (p, y) => p.alive && p.grounded && p.pos.y > y - 0.3;
  function* flow(from) {
    const at = (n) => from <= n;
    if (at(0)) {
      yield* K.cine([
        { from: [11, EX.y + 5, EX.z + 21], to: [7.5, EX.y + 7.5, EX.z + 17], look: [0, EX.y + 9, EX.z], lookTo: [0, EX.y + 11.4, EX.z], time: 3.4, onStart: () => { outside(true); set.flash(1, V(-26, EX.y + 60, EX.z - 60), V(-14, EX.y - 10, EX.z - 60)); K.after(0.7, () => sfx('roosterCrow', V(0, EX.y + 12, EX.z), 0.9)); }, say: ['rooster', '楼梯？本屋顶没有楼梯。'] },
        { from: [3.5, 8.5, 7.5], to: [2.2, 2.6, 8.5], look: [0, 12, -4], lookTo: [0, 1.6, -2], time: 3.8, onStart: () => { outside(false); set.flash(0.6); }, say: [['tietie', '楼梯没有。热气有。往上。']] },
      ]);
      outside(false);
      K.step('coal', '铁铁：对着炭按住“风扇”　布布：跳上炭按住“纸伞”', [['bubu', '你吹炭！炭越红，我飘得越高！'], ['tietie', '我对着炭按住“风扇”，你跳进热气里撑伞。']]);
      say('bubu', '炭还是热的！我一撑伞就能飘。');
      yield* K.until(() => up(bubu, 8) || up(tie, 14));
      K.step('horn0', '布布：对喇叭按“喊”，再踩风箱　铁铁：站上左边铁盘', [['bubu', '你站到铁盘上，我喊一声热气就过去！'], ['clock', '喇叭通着风门。喊一声，热气就换路。']]);
      say('bubu', '这儿有个喇叭……喂！'); K.after(2.6, () => say('tietie', '风门翻了。请给我也来一份热气。'));
      yield* guide(() => up(tie, 14) || up(bubu, 14), () => (S.d0 === 'mid' ? '布布：对喇叭按“喊”，热气改道　铁铁：跳上左边铁盘' : !p0.has(tie) ? '铁铁：跳上左边的铁盘，对着炭吹　布布：踩风箱' : '布布：在风箱上蹦，把铁铁送上去'));
      K.step('up0', '铁铁：对喇叭按“喊”　布布：踩风箱，跳进中间的热气', [['tietie', '我喊一声，热气就回到中间。'], ['bubu', '风箱多踩几下，火才够高。']]);
      yield* guide(() => K.both((p) => up(p, 14)), () => (tie.pos.y < 12 && !p0.has(tie) ? (S.d0 === 'mid' ? '铁铁：对着右边墙角的喇叭按“喊”，再站上铁盘' : '铁铁：站上铁盘，对着炭火按住“风扇”') : bubu.pos.y < 7 ? '布布：撑伞飘回右边的风箱' : S.d0 !== 'mid' ? '铁铁：对着喇叭按“喊”，热气还给中间　布布：踩风箱' : S.h0 < 0.8 ? '布布：在风箱上多蹦几下，火要够高' : '布布：跳进中间的热气，按住“纸伞”')); shut(1); yield* K.wait(0.5); K.reach(1);
    }
    if (at(1)) {
      audio.intensity?.(0.25);
      K.step('fork', '铁铁：对喇叭按“喊”，热气让给左边　布布：左边撑伞', [['bubu', '热气在右边！你喊一声，让给我！'], ['tietie', '中间那个喇叭管下面的风门。']]); say('bubu', '两条路，一股热气。得轮着来。');
      yield* guide(() => up(bubu, 20) || up(tie, 30), () => (S.d1 === 'R' ? '铁铁：对着中间的喇叭按“喊”，把热气让到左边' : '布布：到左边跳起来，按住“纸伞”'));
      S.open2 = true; K.step('fork2', '铁铁：站上右边的铁盘　布布：按“喊”把热气还给他', [['tietie', '我站上铁盘了。请喊。'], ['bubu', '你先站稳，我再喊！']]); K.nudge();
      yield* guide(() => up(tie, 20) || up(bubu, 30), () => (bubu.pos.y < 19 && S.d1 === 'R' ? '铁铁：再喊一声，把热气让给布布' : S.d1 === 'R' ? '布布：按“喊”，先把铁盘放下来' : p1.has(tie) ? '布布：对着喇叭按“喊”，送铁铁上来' : '铁铁：站到右边的铁盘上'));
      K.step('cross', '布布：从左边飘过隔墙　铁铁：她一过墙就按“喊”', [['bubu', '我在左边，热气给左边；我过了墙，就给右边！'], ['tietie', '喇叭在我旁边。她过墙，我就喊。']]); say('tietie', '你一过墙，我就喊。');
      yield* guide(() => up(bubu, 30) || up(tie, 30), () => (S.rescue ? '铁铁：站上右边的铁盘，它会送你上来' : S.d2 === 'R' && bubu.pos.x < -0.8 ? '铁铁：再喊一声，把热气还给左边' : '布布：从左边飘过隔墙　铁铁：她一过墙就按“喊”'));
      K.step('lift2', '布布：喊一声让铁盘下去，铁铁站上去，再喊一声', [['bubu', '铁盘下去了，你站上去，我再喊！'], ['tietie', '铁盘在上面。请喊一声放它下来。']]);
      yield* guide(() => K.both((p) => up(p, 30)), () => (S.rescue ? '铁铁：站上右边的铁盘，它会送你上来' : bubu.pos.y < 29 ? '铁铁：喊一声给布布换热气，她从左边飘上来' : S.d2 === 'R' ? (p1.has(tie) ? '抓稳，上来了！' : '布布：按“喊”，先把铁盘放下去') : p1.has(tie) ? '布布：再按“喊”，送铁铁上来' : '铁铁：站到右边的铁盘上')); shut(2); yield* K.wait(0.5); K.reach(2);
    }
    if (at(2)) {
      K.step('smoke', '铁铁：用“风扇”吹散浓烟　布布：趁烟散了撑伞往上飘', [['tietie', '我吹哪团，你就从哪团过。'], ['bubu', '烟里撑不住伞，先吹干净！']]); say('bubu', '咳！湿木头在冒烟，什么都看不见！');
      yield* K.until(() => up(bubu, 42.6) || up(tie, 45)); tChain.enabled = true;
      K.step('draft', '布布：按住拉开烟门　铁铁：站上铁盘，往下吹湿木头', [['bubu', '烟门我拉着，你快点火！'], ['tietie', '我站在铁盘上往下吹，木头着了我就上去。']]); say('tietie', '烟排出去，木头才烧得着。');
      yield* guide(() => up(tie, 45) || up(bubu, 45), () => (bubu.pos.y < 42 ? '铁铁：用“风扇”吹散浓烟　布布：再撑伞飘上来' : !S.pull ? '布布：站在高处，按住拉开烟门' : S.dry >= 1 && p2.has(tie) ? '布布：拉住，别松手！' : p2.has(tie) ? '铁铁：站在铁盘上，对着木头按住“风扇”' : '铁铁：踩着木头，跳上中间的铁盘')); S.latch = 1; sfx('gateClang', V(6, 44, -5)); say('bubu', '门卡住了，正好！我来啦！'); K.step('up2', '布布：松手，撑伞飘进木头的热气里', [['tietie', '跳过来，撑着伞。热气正旺。']]);
      yield* guide(() => K.both((p) => up(p, 45)), () => (tie.pos.y < 43 ? '铁铁：站上铁盘，再上来一次' : '布布：撑伞飘进木头的热气里，上来')); shut(3); tChain.enabled = false; yield* K.wait(0.5); K.reach(3);
    }
    if (at(3)) {
      tChain.enabled = false; audio.intensity?.(0.5); S.rain.on = true; S.rain.t = -1.5; S.rain.side = 1; sfx('thunder', V(0, 60, 0), 0.8);
      K.step('rain', '布布：雨浇哪个火盆就去哪撑伞　铁铁：坐铁盘往上', [['bubu', '雨换边了我就跟过去，你看准再跳！'], ['tietie', '火一灭，铁盘就掉。请护住我这边。']]); say('bubu', '雨灌进来了！火要灭了！'); say('tietie', '伞是防雨的。终于用对一次。');
      yield* K.until(() => up(tie, 57.8) || S.cowl >= 1 || up(bubu, 57.8)); K.step('cowl', '铁铁：用“风扇”吹转墙上的风帽　布布：继续护火', [['tietie', '风帽锈住了。对着它按住“风扇”。']]);
      yield* K.until(() => S.cowl >= 1); S.rain.on = false; S.rain.done = true; sfx('gateClang', cowl.g.position); sfx('win', cowl.g.position, 0.4); game.shake(0.3); FX('burst', cowl.g.position, '#ffd27a', 26);
      K.step('up3', '雨停了！布布撑伞，铁铁坐铁盘，一起上去', [['bubu', '火旺了！跳进热气里撑伞！'], ['tietie', '铁盘会一直升到顶上。']]);
      yield* K.until(() => K.both((p) => up(p, 61))); shut(4); yield* K.wait(0.5); K.reach(4);
    }
    S.rain.on = false; S.rain.done = true; audio.intensity?.(0.3); tChain.enabled = false;
    K.step('soot', '铁铁：用“风扇”吹开挡路的煤灰　布布：站到他旁边', [['tietie', '一大堆煤灰。对着它按住“风扇”。']]); say('bubu', '好大一堆煤灰。你吹吹？'); say('tietie', '很细，很干，很黑。可以吹。');
    yield* K.until(() => S.soot >= 1); say('tietie', '更正：很细、很干的煤灰，会炸。'); game.objective(''); for (let i = 0; i < 3; i++) { game.shake(0.2 + i * 0.15); sfx('ember', V(0, 61, -3)); sfx('land', V(0, 60, -3), 0.8, 0.5); FX('sparks', V(0, 61.5, -3), null, 26); K.buzz(120); yield* K.wait(0.5); }
    yield* ride.run();
    yield* K.end([
      { from: [9, EX.y + 7, EX.z + 21], to: [10.5, EX.y + 9, EX.z + 25], look: [0, EX.y + 11, EX.z], lookTo: [0, EX.y + 14, EX.z], time: 2.6, onStart: () => { outside(true); erupt(); }, say: ['bubu', '呀——呼——！'] },
      { from: [4.4, EX.y + 1.6, EX.z + 14.4], to: [3.4, EX.y + 1.5, EX.z + 13], look: [0, EX.y + 0.9, EX.z + 8], time: 3.2, onStart: () => { landed(); }, say: [['tietie', '到了。头发呢？'], ['bubu', '你哪有头发。']] },
    ]);
  }
  // 收尾：两人从烟囱口喷出来，落在屋脊上
  function erupt() {
    game.checkpoints.forEach((c) => (c.killY = -999)); crow.visible = false; crow.position.y = -400; exGlow.intensity = 900; sfx('explosion', V(0, EX.y + 12, EX.z)); sfx('launch', V(0, EX.y + 12, EX.z)); FX('sparks', V(0, EX.y + 12, EX.z), V(0, 1, 0), 60); FX('burst', V(0, EX.y + 13, EX.z), '#ff9a3c', 60);
    K.run((function* () { for (let t = 0; ; ) { t += yield; exGlow.intensity = 900 * Math.max(0.12, 1 - t * 0.5); jetF.visible = t < 2.6; jetF.userData.u.uP.value = 2.6 * clamp(2.4 - t, 0, 1); if (t < 2.4 && Math.random() < 0.7) { FX('steam', V((Math.random() - 0.5) * 2, EX.y + 12 + t * 2, EX.z), 1.4); FX('sparks', V(0, EX.y + 12, EX.z), V(0, 1, 0), 8); } players.forEach((p, i) => { const s = i ? 1 : -1; if (S.landed) return; p.rider = () => { p.pos.set(s * (0.7 + Math.min(t, 2.5) * 1.3), EX.y + (t < 1.5 ? 11 + t * 9.6 - t * t * 4.4 : 15.5 - (t - 1.5) * 1.3 - Math.min(1, t - 1.5) * 1.1), EX.z + t * 1.6); p.yaw = t * 7 * s; }; p.pose(i ? 'zip' : 'glide'); }); tools.forceOpen = S.landed ? undefined : 1; } })());
  }
  function landed() { S.landed = true; tools.forceOpen = undefined; players.forEach((p, i) => { const x = i ? 1.3 : -1.1; p.rider = () => { p.pos.set(x, EX.y + 0.05, EX.z + 8); p.yaw = i ? -0.5 : 0.6; }; p.pose(i ? null : 'celebrate'); FX('land', V(x, EX.y, EX.z + 8), 1); }); sfx('land', V(0, EX.y, EX.z + 8)); game.shake(0.4); }

  // ==================== 每帧 ====================
  const lastVy = [0, 0]; let coughT = 0;
  K.level = (dt, t) => {
    const z = zone();
    // 炭火：不吹就慢慢暗下去
    S.h0 = Math.max(S.step === 'coal' ? 0.3 : 0.66, S.h0 - dt * (S.blown > t - 0.15 ? 0 : S.step === 'up0' ? 0.045 : 0.13)); f0.set(z === 0 ? S.h0 : 0.25); lid.update(dt); fl1.update(dt); fl2.update(dt); door.want = S.draft * 1.2; door.update(dt);
    // 踩风箱
    players.forEach((p, i) => { if (p.alive && p.vel.y > belCol.bounce - 1.2 && lastVy[i] < 0.5 && Math.abs(p.pos.x - 7.3) < 1.8 && Math.abs(p.pos.y - 9.3) < 0.7) { bel.k = 1; S.h0 = Math.min(1, S.h0 + 0.3); S.pumps = (S.pumps ?? 0) + 1; sfx('fanBlow', bel.pos, 0.9, 0.7); sfx('ember', V(0, 1, ZC), 0.8); FX('sparks', V(0, 1, ZC), null, 16); K.buzz(40, p.id); K.nudge(); }
      if (p.alive && p.vel.y > 7 && lastVy[i] < 0 && Math.abs(p.pos.x) < 2.6 && p.pos.y < 1.4 && z === 0) { FX('sparks', p.pos, null, 10); if (!S.ouch) { S.ouch = 1; say(p.kind, i ? '底盘过热。请勿久站。' : '烫烫烫！屁股要着了！'); } }
      if (p.alive && i === 0 && p.vel.y > 6.5 && lastVy[i] < 0 && Math.abs(p.pos.x - 2.65) < 2.2 && Math.abs(p.pos.y - 23.6) < 0.8) { S.hood = (S.hood ?? 0) + 1; FX('steam', p.pos, 0.6); sfx('steamHiss', p.pos, 0.5); if (S.hood === 1) say('bubu', '烫烫烫！喊！快喊！'); }
      lastVy[i] = p.vel.y; });
    bel.k = Math.max(0, bel.k - dt * 3.4); const bq = Math.sin(Math.min(1, bel.k) * PI) * 0.6; bel.folds.scale.y = 1 - bq * 0.7; bel.top.position.y = 1.12 - bq * 0.72;
    S.rescue = z === 1 && tie.alive && (tie.pos.y < 19.6 || (S.rescue && p1.has(tie) && p1.y < 19.8)) && (S.step === 'cross' || S.step === 'lift2'); // 布布已经在上面、铁铁掉到底：铁盘自己下来接他
    // 托盘和热气
    for (const [i, p] of [p0, p1, p2, p3, p4].entries()) if (Math.abs([0, 1, 2, 3, 3][i] - z) < 1.5) p.update(dt, t);
    for (const [f, on, top] of flues) { f.update(dt); if (on()) lift(f.x, f.r + 0.15, f.y0, top(), dt); }
    for (const s of slots) s.update(dt, t); sh.update(dt);
    // 浓烟：被吹散几秒后又聚回来；在烟里咳嗽，撑不住伞
    S.draft = damp(S.draft, S.pull || S.latch ? 1 : 0, 3.2, dt); S.ring.position.y = 43.9 - S.draft * 0.7; if (chain) { chain.visible = z === 2; if (chain.visible) chain.set(V(8.1, 44.2 - S.draft * 0.7, -4.6), V(7.6, 45.2, -6.2), 0); }
    S.logs = z === 2 ? damp(S.logs, S.dry >= 1 && S.draft > 0.4 ? 1 : 0.14 + S.dry * 0.2, S.dry >= 1 && S.draft > 0.4 ? 1.8 : 0.7, dt) : 0.2; if (S.dry >= 1 && !S.lit) { S.lit = 1; sfx('ember', logs, 1); sfx('steamHiss', V(LX, 31, -3)); FX('sparks', V(LX, 31.6, -3), null, 40); say('tietie', '着了。请继续拉住门。'); } logs.set(z === 2 ? S.logs : z > 2 ? 0.2 : 0.12);
    let inSmoke = false; for (const q of SMOKE) { q.rest = (q.rest ?? 0) - dt; if (S.draft > 0.5) q.d = Math.max(0, q.d - dt * 1.4); else if (q.rest <= 0) { q.d = Math.min(1, q.d + dt * 0.4); q.off.multiplyScalar(Math.exp(-dt * 2)); } if (z === 2 && q.d > 0.45 && Math.hypot(bubu.pos.x - q.x - q.off.x, (bubu.pos.y + 0.7 - q.y - q.off.y) * 1.1) < 2.1 && !bubu.grounded) inSmoke = true; }
    if (inSmoke && bubu.alive && S.cough <= 0) { coughT += dt; if (coughT > 0.16) { S.cough = 0.9; coughT = 0; sfx('hurt', bubu.pos, 0.35, 1.5); FX('smoke', V(bubu.pos.x, bubu.pos.y + 1, bubu.pos.z)); K.buzz(60, 0); S.coughs = (S.coughs ?? 0) + 1; if (S.coughs === 1) say('bubu', '咳咳！撑不住伞了！'); } } else if (!inSmoke) coughT = 0;
    if (S.cough > 0) { S.cough -= dt; bubu.stopTool(); bubu.gliding = null; }
    smoke.visible = z === 2; if (smoke.visible) drawSmoke(t);
    rainLevel(dt, t, z);
    cowl.v = Math.max(S.cowl >= 1 ? 8 : 0.15, cowl.v - dt * 3); cowl.g.rotation.z -= cowl.v * dt; if (z === 3 && S.cowl < 1 && S.cowl > 0) S.cowl = Math.max(0, S.cowl - dt * 0.03);
    heap.scale.set(1 + S.soot * 0.5, 1 - S.soot * 0.88, 1 + S.soot * 0.4); heapCol.enabled = z === 4 && S.soot < 0.6; heap.visible = heap.visible && z >= 3 && !ride.on;
    ride.update(dt, t); if (!ride.on) camera(dt);
    // 灯跟着当前这一层的火走
    const q = [[0, 2.6, 0.6, 60 + S.h0 * 230], [S.d1 === 'L' ? -5 : 5, 17, 0, 150], [LX, 33.2, 0.6, 40 + S.logs * 230], [-BX, 47.4, 0.6, S.fl * 170], [0, 60, 1, 120 + S.soot * 160]][clamp(z, 0, 4)], fk = 1 + Math.sin(t * 13) * 0.06 + Math.sin(t * 29) * 0.04;
    if (!ride.on) { LF.position.lerp(_p.set(q[0], q[1], q[2]), Math.min(1, dt * 6)); LF.intensity = damp(LF.intensity, q[3] * fk, 8, dt); const q2 = z === 0 ? [-7, 2.5, 0.5, S.d0 === 'L' ? 40 + 160 * S.h0 : 0] : z === 1 ? [S.d2 === 'L' ? -5 : 5, 24, 0, 120] : z === 2 ? [4.5, 32, 1, 70] : z === 3 ? [BX, 47.4, 0.6, S.fr * 170] : [0, 66, 0, 30]; LF2.position.set(q2[0], q2[1], q2[2]); LF2.intensity = damp(LF2.intensity, q2[3] * fk, 8, dt); }
    LP.forEach((l, i) => { const p = players[i]; l.position.set(p.pos.x * 0.8, p.pos.y + 3.2, p.pos.z + 4.6); if (z === 1) l.position.z = Math.max(l.position.z, 3.6); l.intensity = S.out ? 24 : ride.on ? 70 : 40; });
    LT.position.set(z % 2 ? -3 : 3, (Y[z + 1] ?? 74) - 1.6, 1.5); LT.intensity = S.out ? 0 : 130 + set.flashNow * 900; if (ride.on) { LT.position.set(0, ride.y + 11, 4); LT.intensity = 330; } if (fireLoop) fireLoop.volume?.(z === 0 ? S.h0 * 0.5 : z === 2 ? S.logs * 0.5 : ride.on ? 1 : 0.25);
    if (rain && S.out) rain.center.set(0, EX.y + 8, EX.z + 6);
    if (!S.out && !ride.on && Math.random() < dt / 13) { set.flash(0.45); }
  };
  function drawSmoke(t) {
    let n = 0; const r = rng(17); const live = 1 - S.draft * 0.9;
    for (const q of SMOKE) for (let i = 0; i < 30; i++) { const a = r(0, TAU), d = Math.sqrt(r()) * 2.0, s = r(1.0, 1.9), ph = r(0, 9); smoke.set(n++, q.x + q.off.x * (0.6 + 0.6 * r()) + Math.cos(a) * d + Math.sin(t * 0.7 + ph) * 0.3, q.y + q.off.y * 0.8 + Math.sin(a) * d * 0.85 + Math.sin(t * 0.9 + ph) * 0.25, ZC + r(-1.6, 1.4), s * (0.6 + 0.5 * q.d), q.d * 0.62 * live, ph); }
    for (; n < 150; n++) { const k = (r() + t * 0.05 * (0.6 + r())) % 1, x = r(-1, 1), s = r(0.7, 1.5); smoke.set(n, lerp(LX, 4.5 + x * 2, Math.min(1, k * 2.4)) + Math.sin(t + s * 9) * 0.4 + x, 32 + k * 12, ZC - 1.6 + r(-1.5, 0.5), s * (0.8 + k), 0.34 * Math.sin(k * PI) * live * (S.dry >= 1 && S.draft > 0.4 ? 0.2 : 1), s * 7); }
    smoke.done();
  }
  // 倒灌的雨：换边前先滴水、打雷
  const jFrom = V(), jTo = V();
  function rainLevel(dt, t, z) {
    const R = S.rain; if (z === 3 && R.on) { R.t += dt; if (R.t > 5 && !R.warn) { R.warn = true; sfx('waterDrop', V(-R.side * 8.6, 50, ZC)); sfx('thunder', V(0, 60, 0), 0.35); set.flash(0.5); if (!R.told) { R.told = 1; say('bubu', '那边开始滴水了，要换边！'); } } if (R.warn && Math.random() < dt * 9) { FX('splash', V(-R.side * 6.2, 46, ZC), 0.2); } if (R.t > 6.4) { R.t = 0; R.warn = false; R.side *= -1; R.n = (R.n ?? 0) + 1; } }
    bowls.forEach((f, i) => { const s = i ? 1 : -1, pour = z === 3 && R.on && R.t > -0.6 && R.side === s; const cover = bubu.alive && bubu.toolOn && bubu.pos.y < 47.4 && Math.abs(bubu.pos.x - s * BX) < 2.9 && Math.abs(bubu.pos.z - ZC) < 3.4; const key = i ? 'fr' : 'fl';
      S[key] = z < 3 ? 0.5 : clamp(S[key] + dt * (pour && !cover ? -0.42 : S.cowl >= 1 ? 1 : 0.55), 0.08, 1); f.set(S[key]);
      if (pour && !cover && Math.random() < dt * 10) { FX('steam', V(s * BX, 46.2, ZC), 0.8); if (Math.random() < 0.3) sfx('steamHiss', V(s * BX, 46, ZC), 0.35); }
      const j = jets[i]; if (j) { j.visible = pour; if (pour) { jFrom.set(s * 8.5, 49.9, ZC - 0.4); if (cover) jTo.set(bubu.pos.x + s * 0.3, bubu.pos.y + 1.95, bubu.pos.z); else jTo.set(s * BX, 46, ZC - 0.4); j.set(jFrom, jTo, 0.9); if (cover && Math.random() < dt * 22) FX('splash', V(bubu.pos.x + (Math.random() - 0.5), bubu.pos.y + 1.9, bubu.pos.z), 0.25); if (cover && Math.random() < dt * 4) K.buzz(18, 0); } }
      if (pour && cover && !S.covered) { S.covered = 1; } });
    if (z === 3 && !ride.on) { const c = bubu.toolOn && bubu.grounded; if (c !== S.over) { S.over = c; bubu.pose(c ? 'glide' : null); } } else if (S.over) { S.over = false; bubu.pose(null); }
  }
  // 镜头：站着时平视，往上飘时退远、抬头看落点
  function camera(dt) {
    players.forEach((p, i) => { const c = cams[i], rise = p.alive && (tools.lifted > game.time - 0.3 && i === 0 && !p.grounded || (p.ground?.velocity?.y ?? 0) > 0.8); c.k = damp(c.k ?? 0, rise ? 1 : 0, rise ? 2.4 : 1.4, dt); c.pos.copy(p.pos); c.pitch = lerp(0.05, -0.13, c.k); c.dist = lerp(11.4, 12.6, c.k); if (rise) p.snapCamera = p.snapCamera; });
  }

  // ==================== 跳转 ====================
  function restore(i) {
    ride.stop(); outside(false); Object.assign(S, { d0: 'mid', d1: 'R', d2: 'L', open2: false, h0: 0.3, draft: 0, pull: 0, latch: 0, dry: 0, lit: i > 2 ? 1 : 0, cowl: i > 3 ? 1 : 0, soot: 0, cough: 0, fl: 1, fr: 1, landed: false }); S.rain.on = false; S.rain.done = i > 3; S.rain.side = 1; S.rain.warn = false; tChain.enabled = false; lidA(); flips(); lid.a = lid.want; fl1.snap(); fl2.snap();
    for (const k of [1, 2, 3, 4]) for (const h of HT[k]) { if (k <= i) h.close(true); else h.open(); } for (const p of [p0, p1, p2, p3, p4]) p.reset(); SMOKE.forEach((q) => { q.d = 1; q.off.set(0, 0, 0); q.rest = 0; });
  }
  lidA(); flips(); lid.a = lid.want; fl1.snap(); fl2.snap(); for (const k of [1, 2, 3, 4]) HT[k].forEach((h) => h.open());
  S.smoke = SMOKE; game.x6a = { goto: K.goto, S, K, ride, sh, plates: [p0, p1, p2, p3, p4], solve: {
    coal: () => { S.h0 = 1; }, up: (p, k) => p.teleport([p.id ? 2.4 : -2, Y[k] + 0.1, 0]), smoke: () => { S.dry = 1; S.pull = 1; }, cowl: () => { S.cowl = 1; }, soot: () => { S.soot = 1; }, ride: () => ride.skip(),
  } };
  K.play(flow, restore);
}

export default {
  id: 'x6a', index: 6, title: '烟囱里', subtitle: '热气往上走，我们也往上走', music: 'x6',
  assets: [],
  build,
};
