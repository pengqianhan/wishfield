// 第五章加长 B《皮影戏》：夹在大海和城堡之间的一块旧幕布。规则：道具离灯越近影子越大，影子就是幕布上那个人的路
// CP0 尺子（桥、电梯）→ CP1 梳子楼梯、叉子接灯笼 → CP2 两盏灯两个影子 → CP3 换人：剪纸开路 → CP4 大灰狼追来 → CP5 灯前的大影子
import * as THREE from 'three';
import { createDesk, ease } from './x5-tools.js';
import { rect, smooth, oval, shade } from './ch5-paper.js';
import { createShadows, silhouette } from './x5b-shadow.js';
import { createTheatre, createWolf, createGloves, FY, LY, LZ, BLACK, MID, FAR, RED, GREEN, sh, hole, dot, box } from './x5b-set.js';
import { createFlow } from './x-kit.js';

const PI = Math.PI, { clamp, lerp, damp } = THREE.MathUtils;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ONX = [0, 21, 49, 71, 97, 104, 111, 118, 154, 178, 200], CART = 10; // 每盏灯的位置；最后一盏装在小车上
// 能走的地：[x0, x1, 顶面高度]
const LAND = [[-16, -5, 0], [5.5, 16, 0], [27, 35, 3.8], [35, 45, 0], [52.5, 60, 4.2], [60, 84, 0], [84, 93, 0], [108, 114, 0], [131, 139, 3.8], [139, 160, 0], [168, 176, 0], [192, 206, 0], [216.5, 227, 0], [237.5, 247, 1.4], [257, 267, 0], [277, 287.5, 1.8], [297.5, 322, 0]];
const X1 = 322;

export default {
  id: 'x5b', index: 5, title: '皮影戏', subtitle: '离灯越近，影子越大', music: 'shadow',
  assets: ['vintage_flashlight'],
  build(game) {
    const { stage, scene, world, players, audio, fx } = game, [bubu, tietie] = players, flow = createFlow(game);
    stage.setMood({ background: '#0a0503', fog: ['#0a0503', 60, 200], hemi: ['#ffd9a8', '#2a160c', 0.55], sun: { color: '#ffca8a', intensity: 0.9, dir: [0.25, 0.75, 0.75] }, exposure: 1, bloom: { strength: 0.35, threshold: 1.15 }, dof: { focusRange: 26, strength: 0.35 }, vignette: 0.42, tint: '#fff2dc', env: 0.22 });
    game.setPath([[-20, 0, 0], [X1 / 2, 0, 0], [X1, 0, 0]]);
    const D = createDesk(game, { atlasSize: 2048, seed: 57 }), { sfx, say, hush, kit, atlas, solid } = D;
    const T = createTheatre(game, D, X1, ONX), W = createShadows(game, { LZ }), wolf = createWolf(scene);
    const L = ONX.map((x, i) => { const l = W.lamp(x, LY, i > 3 && i < 8 ? (i % 2 ? { core: '#1c3a42', soft: '#7d7040' } : { core: '#6a2c12', soft: '#a8622a' }) : {}); l.on = 0; return l; }), lampOn = (...ids) => { L.forEach((l, i) => { l.on = ids.includes(i) ? 1 : 0; T.want[i] = l.on ? (ids.length > 1 ? 0.72 : 1) : 0; }); S.lamps = ids; };
    // 两盏灯叠在一起时，一盏灯的影子被另一盏照亮：影子不是黑的，带颜色
    const S = { w: 0, lamps: [], lev: false, lan: 0, cutA: false, cutB: false, swap: false, chase: 0, end: 0, met: {} };
    const _a = V(), _b = V(), aimV = V();
    const cp = [[-12, 0], [37, 0], [86, 0], [142, 0], [195, 0], [300, 0]].map(([x, y]) => game.checkpoint({ pos: [x, y, 0], radius: 0, spawns: [[x, y + 0.05, 0], [x + 1, FY + 0.05, 6]], killY: -5.4 }));

    // ════════ 幕布上的世界 ════════
    const lands = LAND.map(([a, b, y]) => { const h = y + 8; const c = world.addBox({ pos: [(a + b) / 2, y - h / 2, 0], size: [b - a, h, 2.4], data: { surface: 'paper', land: [a, b, y], noCam: true } }); return c; });
    const wallAt = (x, y0, y1, w = 1) => world.addBox({ pos: [x, (y0 + y1) / 2, 0], size: [w, y1 - y0, 2.4], data: { surface: 'paper', noCam: true, wall: true } });
    wallAt(-16.6, 0, 20); wallAt(X1 + 0.4, 0, 20);
    {
      const A = T.A, acts = [[-24, 40], [40, 88], [84, 140], [138, 194], [190, 262], [255, X1 + 20]];
      A.range(-44, X1 + 30, 2.4, 4.2, 0.014, 0.4, [[20, '#c07a30'], [46, '#c26a42'], [76, '#bd6240'], [96, '#7f9c86'], [124, '#7a9684'], [146, '#bf9440'], [180, '#bb8a3a'], [198, '#b4482a'], [284, '#a83c26'], [304, '#94686a']]);
      A.range(-44, X1 + 30, 0.4, 3, 0.018, 3.4, [[20, '#9a5a22'], [46, '#944632'], [76, '#8c3e30'], [96, '#4c6e68'], [124, '#456460'], [146, '#8a6c2a'], [180, '#84602a'], [198, '#7e2418'], [284, '#701c14'], [304, '#5c3a4a']]);
      [[1, 0.93, 0.8], [1, 0.91, 0.78], [1, 0.85, 0.76], [1, 0.84, 0.78], [0.86, 0.97, 1.12], [0.86, 0.97, 1.12], [0.86, 0.97, 1.12], [0.86, 0.97, 1.12], [1, 0.97, 0.7], [1, 0.95, 0.68], [1, 0.7, 0.55]].forEach((c, i) => { T.tint[i].setRGB(...c); });
      acts.forEach(([a, b], n) => {
        const q = T.batch();
        LAND.forEach(([x0, x1, y]) => { if (acts.findIndex((e) => x0 < e[1] - 4) === n) T.land(q, x0, x1, y); });
        const pine = (x, y, s, c) => A.pine(q, x, y, s, c), pag = (x, y, s, c, m) => A.pagoda(q, x, y, s, c, m);
        if (n === 0) { A.moon(q, 9, 8, 1.5); pine(-14.2, 0, 1.25); pine(-9, 0, 0.8, GREEN); pag(-19, 0, 1.6); A.fence(q, 7, 11, 0); pine(13.6, 0, 1.0); pag(31, 3.8, 0.95); A.cloud(q, -6, 7.8, 1); A.cloud(q, 21, 8.4, 0.9); A.lantern(q, 28.2, 7.5, 0.8); }
        if (n === 1) { pine(43.2, 0, 1); pag(56.6, 4.2, 0.85); A.cloud(q, 48.5, 8.2, 1); A.cloud(q, 66, 8.6, 0.8); A.fence(q, 61, 65, 0); pine(80, 0, 0.8, GREEN); q.add(box(71.6, 0, 74.4, 2.4), BLACK); for (const x of [66, 73]) q.add(box(x - 1.2, 8.55, x + 1.2, 8.75), BLACK); }
        if (n === 2) { A.moon(q, 100.5, 7.6, 1.7); A.waves(q, 93, 108, -0.9); A.waves(q, 114, 131, -0.9); pine(85.6, 0, 1.1); pag(111, 0, 0.8, BLACK, 2); pag(135, 3.8, 0.9); A.cloud(q, 92, 8, 0.8); A.cloud(q, 122, 8.4, 1.1); }
        if (n === 3) { pine(141, 0, 1.15); pine(149, 0, 0.8, GREEN); A.fence(q, 143, 147, 0); pag(172, 0, 0.8, BLACK, 2); A.cloud(q, 160, 8.6, 1); A.cloud(q, 184, 8.2, 1); A.lantern(q, 174.8, 6, 0.8); }
        if (n === 4) { for (const [x, s] of [[193.5, 1.2], [197, 0.9], [202, 1.3], [219, 1.1], [225, 0.9], [259.5, 1.2]]) pine(x, 0, s); pine(241, 1.4, 1.2); pine(245, 1.4, 0.8, GREEN); A.cloud(q, 212, 8, 1); A.cloud(q, 232, 8.6, 0.8); }
        if (n === 5) { A.moon(q, 309, 7.2, 2.3); pine(265, 0, 0.9, GREEN); pine(280, 1.8, 1.2); pine(285.5, 1.8, 0.9); pine(300, 0, 1.3); pine(304, 0, 0.8, GREEN); q.add(box(X1 - 0.1, -1.5, X1 + 20, 10), BLACK); A.cloud(q, 290, 8.4, 1); }
        q.mesh();
      });
    }
    const wallLand = world.addBox({ pos: [73, 1.2, 0], size: [2.8, 2.4, 2.4], data: { surface: 'paper', land: [71.6, 74.4, 2.4], noCam: true } });

    // ════════ 道具 ════════
    const paperMat = D.paper.mat, solidShape = (s, color, d = 0.12) => { const k = kit(); k.shape(s, color, [0, 0, 0], undefined, { d, wax: 0.3, edge: shade(color, -0.35) }); return k.mesh(); };
    const flash = (P, k = 1) => { P.mat ??= null; fx.burst(P.pos, '#ffe0a0', 8 * k); };
    const mk = (o) => { const P = W.prop(o); o.lamps.forEach((i) => P.cast(L[i])); P.stand = o.stand; return P; };
    const rulerS = () => { const s = sh(box(-1.75, -0.17, 1.75, 0.17)); hole(s, dot(1.5, 0, 0.07, 10)); for (let i = 0; i < 12; i++) hole(s, box(-1.6 + i * 0.24, 0.05, -1.57 + i * 0.24, i % 4 ? 0.12 : 0.17 - 0.005)); return s; };
    const RUL = [[0, 0, 3.5, 0.34]];
    const duckS = () => { const s = sh(smooth([[-1.2, -0.45], [-0.6, -0.7], [0.4, -0.7], [0.95, -0.4], [1.0, 0], [0.6, 0.2], [0.75, 0.55], [1.15, 0.6], [1.12, 0.78], [0.8, 0.85], [0.55, 1.12], [0.15, 1.08], [-0.05, 0.75], [0.0, 0.3], [-0.5, 0.05], [-1.0, 0.25], [-1.35, 0.3]], 4)); hole(s, dot(0.48, 0.78, 0.07, 8)); return s; };
    const N = 5, combS = () => { const p = [[-1.35, -1.2], [1.35, -1.2]]; for (let i = N - 1; i >= 0; i--) { const x0 = -1.35 + i * 0.54, y = -0.72 + i * 0.44; p.push([x0 + 0.54, y], [x0 + 0.13, y]); if (i) p.push([x0 + 0.13, -0.72 + 0.02], [x0, -0.72 + 0.02]); else p.push([x0, y]); } return sh(p); };
    const combR = [[0, -0.96, 2.7, 0.48], ...Array.from({ length: N - 1 }, (_, j) => { const i = j + 1, y = -0.72 + i * 0.44; return [-1.35 + i * 0.54 + 0.27, (y - 0.75) / 2, 0.54, y + 0.75]; })];
    const forkS = () => { const p = [[-0.09, -1.9], [0.09, -1.9], [0.13, -0.3], [0.75, 0.05], [0.75, 1.05], [0.6, 1.05], [0.55, 0.3], [0.3, 0.3], [0.27, 1.05], [0.17, 1.05], [0.14, 0.3], [-0.14, 0.3], [-0.17, 1.05], [-0.27, 1.05], [-0.3, 0.3], [-0.55, 0.3], [-0.6, 1.05], [-0.75, 1.05], [-0.75, 0.05], [-0.13, -0.3]]; return sh(p); };
    const forkR = [[0, 0.17, 1.5, 0.3], [-0.68, 0.65, 0.14, 0.8], [0.68, 0.65, 0.14, 0.8], [0, -1.05, 0.22, 1.7]];
    const pencilS = () => { const s = sh([[-1.9, -0.16], [1.5, -0.16], [1.95, 0], [1.5, 0.16], [-1.9, 0.16]]); hole(s, box(-1.6, -0.02, 1.2, 0.02)); return s; };
    // 趴着的狐狸：剪下来的那块
    const foxP = [[-1.3, -0.3], [1.0, -0.3], [1.65, -0.3], [1.7, -0.2], [1.3, -0.1], [1.42, 0.0], [2.0, 0.08], [2.02, 0.17], [1.72, 0.36], [1.7, 0.78], [1.48, 0.5], [1.28, 0.8], [1.16, 0.36], [0.96, 0.24], [-1.0, 0.24], [-1.22, 0.36], [-1.4, 0.7], [-1.75, 0.92], [-2.12, 0.86], [-2.02, 0.7], [-2.06, 0.4], [-1.86, 0.02], [-1.56, -0.22]], foxS = () => { const s = sh(foxP); hole(s, dot(1.6, 0.2, 0.05, 8)); hole(s, [[-1.98, 0.8], [-1.72, 0.84], [-1.62, 0.62], [-1.8, 0.6]]); for (const x of [-0.7, -0.2, 0.3]) hole(s, dot(x, 0.02, 0.06, 8)); return s; };
    const foxR = [[-0.05, -0.03, 3, 0.54]];
    const SW = 2.5, SH = 3.3, sheet = (cut) => { const s = sh(box(-SW / 2, -SH / 2, SW / 2, SH / 2)); return cut ? s : s; };
    const winS = (cut) => { const s = sh(box(-1.3, -1.35, 1.3, 1.35)); if (cut) hole(s, box(-1.02, -1.0, 1.02, 0.78)); for (const x of [-1.16, 1.16]) for (const y of [-0.8, 0, 0.8]) hole(s, dot(x, y, 0.05, 8)); return s; }, winR = [[0, -1.18, 2.6, 0.36], [0, 1.06, 2.6, 0.56]];
    const P = {
      ruler: mk({ name: '尺子', mesh: solidShape(rulerS(), '#e2ab4a'), rects: RUL, lamps: [0, 1], stand: [1.5, 7.4], z: 7.4 }),
      duck: mk({ name: '小鸭子', mesh: solidShape(duckS(), '#f0c030', 0.3), rects: [[-0.15, -0.3, 2.1, 0.7], [0.45, 0.75, 0.7, 0.6]], lamps: [0, 1], stand: [10.5, 6.2], z: 6.2, step: PI / 2 }),
      comb: mk({ name: '梳子', mesh: solidShape(combS(), '#c0563a'), rects: combR, lamps: [2], stand: [42.5, 6.6], z: 6.6, spin: -PI / 2, step: PI / 2 }),
      fork: mk({ name: '叉子', mesh: solidShape(forkS(), '#c9ccd2'), rects: forkR, lamps: [3], stand: [70, 6.6], z: 6.6, spin: -PI / 2, step: PI / 2 }),
      pencil: mk({ name: '铅笔', mesh: solidShape(pencilS(), '#3f8f86'), rects: [[0, 0, 3.8, 0.32]], lamps: [4, 5, 6, 7], stand: [94, 6.6], z: 6.6 }),
      wall: mk({ name: '大白纸', mesh: solidShape(sheet(), '#f4e8cc', 0.04), rects: [[0, 0, SW, SH]], lamps: [8], stand: null, z: 7.1 }),
      fox: mk({ name: '剪下来的狐狸', mesh: solidShape(foxS(), '#e07a34', 0.05), rects: foxR, lamps: [8, 9], stand: [155, 7.4], z: 7.4 }),
      win: mk({ name: '纸窗', mesh: solidShape(winS(false), '#f4e8cc', 0.04), rects: [[0, 0, 2.6, 2.7]], lamps: [9], stand: [176.5, 6.6], z: 6.6, step: Math.PI }),
      strip: mk({ name: '长纸条', mesh: solidShape((() => { const s = sh(box(-1.85, -0.19, 1.85, 0.19)); for (let i = 0; i < 6; i++) hole(s, [[-1.45 + i * 0.58, 0.1], [-1.35 + i * 0.58, 0], [-1.45 + i * 0.58, -0.1], [-1.55 + i * 0.58, 0]]); return s; })(), '#d8452e', 0.05), rects: [[0, 0, 3.7, 0.38]], lamps: [CART], stand: [195, 6.6], z: 6.6, step: PI / 2 }),
    };
    P.wall.fixed = true; P.wall.pos.set(155.2, -0.45, 7.1); P.wall.want.copy(P.wall.pos); P.fox.locked = true; P.fox.g.visible = false; P.win.locked = true; P.win.off = 1.1;
    // 小架子：道具放在上面等人来拿
    { const k = kit(); for (const q of Object.values(P)) if (q.stand) { const [x, z] = q.stand; k.geo(new THREE.CylinderGeometry(0.5, 0.62, 0.16, 20), '#d8a440', [x, FY + 0.08, z]); k.geo(new THREE.CylinderGeometry(0.06, 0.08, 1.0, 10), '#8a5630', [x, FY + 0.6, z]); k.box(1.0, 0.1, 0.4, '#d8a440', [x, FY + 1.1, z]); } scene.add(k.mesh()); }
    const rest = (q) => (q.stand ? _a.set(q.stand[0], FY + 1.35, q.stand[1]) : _a.copy(q.pos));
    for (const q of Object.values(P)) if (q.stand) { q.pos.copy(rest(q)); q.want.copy(q.pos); }
    // 大白纸上的虚线
    const dashM = new THREE.MeshBasicMaterial({ color: '#d8452e', fog: false }), dashes2 = (pts, parent, z = 0.05) => { const g = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / 0.2)); for (let j = 0; j < n; j++) { if (len < 0.15 && i % 2) continue; const u = (j + 0.5) / n, q = new THREE.PlaneGeometry(len / n * 0.6, 0.045); q.rotateZ(Math.atan2(b[1] - a[1], b[0] - a[0])); q.translate(lerp(a[0], b[0], u), lerp(a[1], b[1], u), z); g.push(q); } } const m = new THREE.Group(); for (const q of g) m.add(new THREE.Mesh(q, dashM)); parent.add(m); return m; };
    const merge = (grp) => { const k = kit(); grp.children.forEach((m) => k.raw(m.geometry, () => ['#e0301c', null, 0])); const m = k.mesh({ cast: false }); const pa = grp.parent; grp.removeFromParent(); pa.add(m); return m; };
    const WY = -0.75, wallDash = merge(dashes2(foxP.map(([x, y]) => [x * 0.56, y * 0.8 + WY]), P.wall.g)), winDash = merge(dashes2([[-1.02, -1.0], [1.02, -1.0], [1.02, 0.78], [-1.02, 0.78]], P.win.g));

    // ════════ 拿、转、放 ════════
    const front = () => players[S.w ? 0 : 1], walker = () => players[S.w]; let held = null, lift = 0;
    const take = (q) => { if (held === q) return; if (held) put(held); held = q; q.held = front(); q.wantA = q.home0 ?? q.wantA; sfx('paperUnfold', q.pos, { pitch: 1.2 }); sfx('shadowPop', V(walker().pos.x, 2, 0), { volume: 0.7 }); S.met[q.name] = true; q.onTake?.(); };
    const put = (q) => { q.held = null; if (held === q) held = null; q.want.copy(rest(q)); };
    const turn = () => { if (!held) return; held.wantA += held.step; S.turned = (S.turned ?? 0) + 1; sfx(held === P.duck ? 'flipper' : 'paperUnfold', held.pos, { pitch: held === P.duck ? 0.7 : 1.3 }); if (held === P.duck) { S.quack = (S.quack ?? 0) + 1; if (S.quack === 3) say(walker().kind, '别按了，它一叫我就抖！', 1.8); } };
    for (const [id, by] of [[0, 'needle'], [1, 'magnet']]) for (const q of Object.values(P)) if (q.stand) game.target({ by, kind: 'tap', pos: () => q.pos, range: 2.6, label: '拿' + q.name, canUse: (p) => front() === p && !q.held && !q.locked && !game.cut && !S.big, onStart: () => take(q) });
    const holdTool = { label: '转', pose: 'none', hideLine: true, onPress: turn };
    // 影子铁铁的手电：影子怕光，照着荆棘就化掉
    const beam = new THREE.Mesh((() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.12, 0, 6.5, 1.5, 0, 6.5, -1.3, 0, 0, 0.12, 0, 6.5, -1.3, 0, 0, -0.08, 0], 3)); return g; })(), new THREE.MeshBasicMaterial({ color: '#ffe9b0', transparent: true, opacity: 0.55, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); beam.position.z = 0.2; beam.visible = false; scene.add(beam);
    const lightTool = { label: '手电', model: D.torchG, pose: 'aim', hideLine: true, onPress(p) { S.beam = true; sfx('flashOn', p.pos); }, onHold(p) { p.slow = 0.55; p.aim = aimV.set(p.pos.x + Math.sign(Math.sin(p.yaw) || 1) * 5, p.pos.y + 0.8, 0); }, onRelease(p) { S.beam = false; p.slow = 1; p.aim = null; sfx('flashOff', p.pos); } };
    // 荆棘
    const thorns = [[148.5, 0], [171, 0], [200.5, 0]].map(([x, y]) => { const q = T.batch(), s = smooth([[-1.1, 0], [-0.9, 1.4], [-0.55, 0.7], [-0.35, 2.4], [0, 1.0], [0.3, 2.9], [0.45, 1.1], [0.85, 1.9], [1.1, 0]], 2); q.add(s, BLACK, { z: 0.07 }); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.35 + (i % 3) * 0.3; q.add([[0, -0.07], [0.42, 0], [0, 0.07]], BLACK, { x: Math.cos(a) * r, y: 1.1 + Math.sin(a) * r * 1.6, rot: a, z: 0.072 }); } const m = q.mesh(); m.position.set(x, y, 0); const c = wallAt(x, y, y + 7, 1.6); return { x, y, m, c, k: 1, on: true }; });
    // 接灯笼
    const lans = [[66, 7.2, 5.6, 78.2], [73, 8.6, 7.0, 80.6]].map(([x, top, y, hx], i) => { const g = new THREE.Group(), b = T.batch(); T.A.lantern(b, 0, 0, 1.05); g.add(b.mesh()); const glow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), new THREE.MeshBasicMaterial({ color: '#ffcf6a', fog: false, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); glow.position.z = 0.06; g.add(glow); const rope = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 1), new THREE.MeshBasicMaterial({ color: BLACK, fog: false })); scene.add(rope, g); return { i, x, y, x0: x, y0: y, hx, hy: 2.3, st: 'hang', vy: 0, g, rope, glow, t: 0, a: 0 }; });
    { const b = T.batch(); for (const l of lans) { b.add(box(-0.05, -1.4, 0.05, 1.35), BLACK, { x: l.hx, y: l.hy + 0.35, z: 0.03 }); b.add(box(-0.6, 1.25, 0.6, 1.4), BLACK, { x: l.hx, y: l.hy + 0.35, z: 0.03 }); const r = sh(dot(0, 0, 0.78, 26)); hole(r, dot(0, 0, 0.66, 26)); b.add(r, '#ffe6a8', { x: l.hx, y: l.hy, z: 0.034 }); } b.mesh(); }
    const gate = (() => { const b = T.batch(), s = sh(box(-0.7, 0, 0.7, 7.4)); for (let y = 0.5; y < 7; y += 1.1) hole(s, box(-0.45, y, 0.45, y + 0.7)); b.add(s, RED, { z: 0.06 }); const m = b.mesh(); m.position.set(83, 0, 0); return { m, c: wallAt(83, 0, 7.4, 1.4), k: 0 }; })();
    for (const l of lans) D.cuttable({ pos: () => _a.set(l.x0, l.y0 - 1.0, 0), range: 3.2, tall: 6.2, once: false, mark: '剪灯笼', can: () => l.st === 'hang' && S.w === 0, fn: () => { l.st = 'fall'; l.vy = 0; l.glow.material.opacity = 0.7; if (!S.met.lan) { S.met.lan = true; say('bubu', '剪断了，接住！', 1.4); } } });
    const lanDone = (l, now) => { if (l.st === 'done') return; l.st = 'done'; l.x = l.hx; l.y = l.hy; S.lan++; if (!now) { sfx('noteBell', V(l.x, l.y, 0), { pitch: l.i ? 1.33 : 1 }); fx.burst(V(l.x, l.y, 0.4), '#ffcf6a', 20); } if (S.lan >= 2) openGate(now); else if (!now) game.objective('布布剪下一盏灯笼，铁铁用叉子接住'); };
    const stepLan = (l, dt, t) => {
      l.t += dt; if (l.st === 'hang') { l.a = Math.sin(t * 1.3 + l.i) * 0.08; l.x = l.x0 + l.a * 1.2; l.y = l.y0; l.glow.material.opacity = 0.18 + 0.1 * Math.sin(t * 3); }
      if (l.st === 'fall') { l.vy = Math.max(-5.2, l.vy - 13 * dt); l.y += l.vy * dt; l.a *= 0.95; for (const q of Object.values(P)) for (const c of q.casts) if (c.live) for (const col of c.cols) { _a.set(l.x, l.y - 0.45, 0).sub(col.pos).applyQuaternion(col.inv); if (Math.abs(_a.x) < col.half.x + 0.3 && Math.abs(_a.y) < col.half.y + 0.3) { const dx = l.x - c.x, dy = l.y + 0.25 - c.y, k = Math.cos(c.a), n = Math.sin(c.a); Object.assign(l, { st: 'held', c, lx: (dx * k + dy * n) / c.s, ly: (-dx * n + dy * k) / c.s }); sfx('spoonTing', V(l.x, l.y, 0)); fx.burst(V(l.x, l.y, 0.4), '#ffcf6a', 8); if (!S.met.cat) { S.met.cat = true; say('tietie', '接住了。送去那个圈里。', 1.8); } return; } } if (l.y < -4) { l.st = 'hang'; l.vy = 0; sfx('bubblePop', V(l.x, 0, 0)); } }
      if (l.st === 'held') { const c = l.c; if (!c.live) { l.st = 'fall'; l.vy = 0; } else { const k = Math.cos(c.a), n = Math.sin(c.a); l.x = c.x + (l.lx * k - l.ly * n) * c.s; l.y = c.y + (l.lx * n + l.ly * k) * c.s; if (Math.hypot(l.x - l.hx, l.y - l.hy) < 1.35) lanDone(l); if (l.y < -4) l.st = 'fall'; } }
      if (l.st === 'done') { l.a = Math.sin(t * 1.6 + l.i) * 0.06; l.glow.material.opacity = 0.75 + 0.1 * Math.sin(t * 5); }
      l.g.position.set(l.x, l.y, 0.09); l.g.rotation.z = l.a; l.rope.visible = l.st === 'hang'; if (l.rope.visible) { l.rope.position.set((l.x + l.x0) / 2, l.y + 1.5, 0.05); l.rope.scale.y = 3 + (l.i ? 0 : 0.2); l.rope.rotation.z = l.a; }
    };
    function openGate(now) { if (S.gate) return; S.gate = true; gate.c.enabled = false; if (now) { gate.m.position.y = 8; return; } sfx('curtain', V(83, 3, 0)); flow.tween(1.2, (k) => { gate.m.position.y = 8 * ease(k); }); game.objective(walker().name + '往右走，进门'); }

    // 影子拉杆：点亮第二盏灯
    const lever = (() => { const g = new THREE.Group(), b = T.batch(); b.add(box(-0.09, 0, 0.09, 1.5), BLACK); b.add(dot(0, 1.6, 0.22, 16), RED); g.add(b.mesh()); g.position.set(90.4, 0, 0.09); g.rotation.z = 0.6; scene.add(g); const b2 = T.batch(); b2.add([[-0.6, 0], [0.6, 0], [0.4, 0.35], [-0.4, 0.35]], BLACK, { x: 90.4, z: 0.1 }); b2.mesh(); return g; })();
    for (const by of ['needle', 'magnet']) game.target({ by, kind: 'tap', pos: [90.4, 1.2, 0], range: 2.6, label: '拉杆', canUse: (p) => p === walker() && !S.lev && !game.cut, onStart: () => pull() });
    function pull(now) { if (S.lev) return; S.lev = true; if (now) { lever.rotation.z = -0.6; return; } sfx('lever', lever.position); flow.tween(0.35, (k) => { lever.rotation.z = 0.6 - 1.2 * k; }); lampOn(4, 5); sfx('flashOn', V(104, 0, LZ)); game.objective('铁铁举着铅笔调远近，让两个影子接起来'); }

    // ════════ 剪纸 ════════
    const reshape = (q, s, rects) => { q.g.children[0].geometry.dispose(); const m = solidShape(s, '#f4e8cc', 0.04); q.g.children[0].geometry = m.geometry; for (const c of q.casts) { c.vis.forEach((v) => { v.geometry = m.geometry; }); c.cols.forEach((o) => { o.enabled = false; o.dead = true; }); c.live = false; c.cols = rects.map(([, , w, h]) => { const o = world.addBox({ pos: [0, -60, 0], size: [w, h, 2.4], data: { surface: 'paper', shadow: q, noCam: true } }); o.moving = false; o.enabled = false; return o; }); } q.rects = rects; };
    const snipAt = (q, text, can, fn) => ['needle', 'magnet'].map((by) => game.target({ by, kind: 'tap', pos: () => q.pos, range: 3.2, label: text, canUse: (p) => p === front() && can() && !game.cut, onStart: (p) => { D.snap(); fn(); } }));
    snipAt(P.wall, '剪下狐狸', () => S.swap && !S.cutA, () => cutA()); snipAt(P.win, '剪开窗户', () => S.swap && S.cutA && !S.cutB && L[9].on, () => cutB());
    function cutA(now) { if (S.cutA) return; S.cutA = true; wallDash.visible = false; const s = sh([[-SW / 2, SH / 2], [-SW / 2, 0], [-0.7, 0.06], [0.2, -0.02], [SW / 2, 0], [SW / 2, SH / 2]]), h = SH / 2; reshape(P.wall, s, [[0, h / 2, SW, h]]); P.fox.locked = false; P.fox.g.visible = true; if (!now) { sfx('cut', P.wall.pos); fx.paper?.(P.wall.pos, 24); P.fox.pos.copy(P.wall.pos).setY(P.wall.pos.y - 0.9); P.fox.want.copy(rest(P.fox)); hush(); say('tietie', '剪下来的……像你。', 1.8); say('bubu', '长得像而已！', 1.4); game.objective('铁铁从底下钻过去；布布拿起剪下的狐狸'); } }
    function cutB(now) { if (S.cutB) return; S.cutB = true; winDash.visible = false; reshape(P.win, winS(true), winR); P.win.locked = false; if (!now) { sfx('cut', P.win.pos); fx.paper?.(P.win.pos, 24); take(P.win); game.objective('铁铁跳进窗户里，布布举着慢慢走'); } else P.win.home0 = 0; }
    // 影子乌鸦：专门啄没遮住的人
    const crows = [0, 1, 2].map((i) => { const b = T.batch(); b.add(smooth([[-0.9, 0.1], [-0.3, 0.32], [0.35, 0.28], [0.95, 0.05], [0.4, -0.08], [-0.3, -0.1]], 4), BLACK); b.add([[-0.2, 0.2], [0.15, 0.2], [-0.35, 1.0]], BLACK); const m = b.mesh(); m.position.z = 0.1; m.visible = false; return { m, x: 0, y: 0, vx: 0, vy: 0, on: false, t: i * 1.1 }; });
    const stepCrow = (c, dt) => {
      const p = walker(), zone = S.swap && S.cutB && !S.chase && p.pos.x > 178.6 && p.pos.x < 191 && L[9].on; c.t -= dt;
      if (!c.on) { if (!zone || c.t > 0) return; c.on = true; c.m.visible = true; c.x = p.pos.x + 5; c.y = 9; const d = Math.hypot(-5, p.pos.y + 0.8 - 9); c.vx = -5 / d * 7; c.vy = (p.pos.y + 0.8 - 9) / d * 7; sfx('antChirp', V(c.x, 6, 0), { pitch: 0.5 }); return; }
      c.x += c.vx * dt; c.y += c.vy * dt; c.m.position.set(c.x, c.y, 0.1); c.m.scale.set(-1, 0.8 + 0.3 * Math.sin(game.time * 18), 1); c.m.rotation.z = c.vy < 0 ? 0.5 : -0.4;
      if (c.vy < 0) for (const k of P.win.casts) if (k.live && Math.abs(c.x - k.x) < 1.3 * k.s + 0.2 && Math.abs(c.y - k.y) < 1.35 * k.s + 0.2) { c.vy = 8; c.vx = -4; sfx('comicPow', V(c.x, c.y, 0), { volume: 0.4, pitch: 1.4 }); fx.burst(V(c.x, c.y, 0.4), '#ffcf7a', 8); }
      if (c.vy < 0 && Math.hypot(c.x - p.pos.x, c.y - p.pos.y - 0.6) < 0.8) { p.hurt(1, V(c.x, c.y, 0)); c.vy = 8; } if (c.y > 10 || c.y < -4) { c.on = false; c.m.visible = false; c.t = 1.8; }
    };

    // ════════ 换人 ════════
    let sil = null, body = null;
    const dress = () => { sil?.restore(); body?.tw.forEach(([m]) => m.removeFromParent()); const w = walker(), f = front(); w.pose(null); f.pose(null); game.tool(w.id, S.w ? lightTool : D.scissors); game.tool(f.id, holdTool); w.slow = f.slow = 1; sil = silhouette(game, w, { keep: (o) => S.w === 1 && o.material?.isMeshBasicMaterial }); body = L.map(() => null); body = W.bodyCast(f, L[0]); body.on = true; W.walker = w; };
    const _dress = (w) => { S.w = w; if (held) put(held); dress(); cp.forEach((c) => { const [a, b] = c.spawns, lo = a.z === 0 ? a : b, hi = lo === a ? b : a; c.spawns = w ? [hi, lo] : [lo, hi]; }); };
    function swapNow(now) { if (S.swap) return; S.swap = true; const a = bubu.pos.clone(), b = tietie.pos.clone(); flow.reach(3); _dress(1); if (now) return; tietie.teleport([clamp(a.x, 140, 144), 0.05, 0]); bubu.teleport([clamp(b.x, 138, 146), FY + 0.05, 6]); for (const p of players) { fx.poof(V(p.pos.x, p.pos.y + 0.7, p.pos.z)); } sfx('shadowPop', a); sfx('curtain', a); hush(); say('book', '换人。谁也不能老当影子。', 2.2); say('tietie', '……我黑得挺均匀。', 1.8); game.objective('铁铁按住“手电”照化荆棘，布布剪大白纸'); }

    // ════════ 大灰狼 ════════
    const cartG = new THREE.Group(); { const k = kit(); k.box(2.6, 0.2, 1.7, '#5a1a16', [0, 0.3, 0]); k.box(2.7, 0.08, 1.8, '#d8a440', [0, 0.42, 0]); for (const x of [-0.95, 0.95]) for (const z of [-0.7, 0.7]) k.geo(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 18), '#d8a440', [x, 0.2, z], [PI / 2, 0, 0]); cartG.add(k.mesh()); scene.add(cartG); cartG.position.set(ONX[CART], FY, LZ + 0.35); }
    const glove = createGloves(game, [ONX[CART] - 1.05, FY + 0.3, LZ - 0.9]); glove.scale.setScalar(0.42);
    const C = { x: 200, w: 180, st: 'far', t: 0, n: 0, hit: 0, v: 0 }; wolf.s = 1.05;
    const warnAt = [221, 242, 262, 282]; // 踩到这些地方，狼就要扑
    function startChase(now) { if (S.chase) return; S.chase = 1; flow.reach(4); lampOn(CART); C.x = walker().pos.x + 3; C.w = C.x - 26; wolf.vis = true; if (now) return; hush(); sfx('wolfHowl', V(188, 3, 0)); audio.intensity(1); game.shake(0.3); say('book', '后来，来了一只大灰狼。', 2); game.objective('铁铁往右跑，布布举长纸条给他铺路'); }
    const blocked = (x0, x1, y) => { for (const c of P.strip.casts) if (c.live) for (const o of c.cols) { const e = Math.abs(Math.cos(c.a)) * o.half.x + Math.abs(Math.sin(c.a)) * o.half.y, h = Math.abs(Math.sin(c.a)) * o.half.x + Math.abs(Math.cos(c.a)) * o.half.y; if (o.pos.x + e > x0 && o.pos.x - e < x1 && o.pos.y - h < y + 1 && o.pos.y + h > y + 1.6) return o; } return null; };
    const stepChase = (dt, t) => {
      const p = walker(); if (S.chase === 1) {
        const off = p.pos.x + 3.2 - C.x, lead = !p.alive ? 0 : off < -4.5 ? clamp((off + 3) * 2.2, -14, 0) : clamp(off * 2.2, 0, 7.5); C.v = damp(C.v, lead, 6, dt); C.x = Math.min(C.x + C.v * dt, 309); L[CART].pos.x = C.x;
        // 狼：平时吊在后面，快被甩掉就追紧，太近就放慢；到了固定地点扑一次
        const gap = p.pos.x - C.w, home = C.st === 'warn' ? 9.2 : 10.5; C.t += dt;
        if (C.st === 'far') { C.w = damp(C.w, p.pos.x - home, 0.9, dt); if (C.n < warnAt.length && p.alive && p.grounded && p.pos.x > warnAt[C.n] && gap < 13 && p.ground?.data.land) { C.st = 'warn'; C.t = 0; wolf.want = 1; sfx('wolfHowl', V(C.w, 3, 0), { pitch: 1.2 }); game.shake(0.15); game.objective('狼要扑了！布布按“转”竖起纸条，挡在中间'); } }
        else if (C.st === 'warn') { C.w = damp(C.w, p.pos.x - home, 2, dt); wolf.rear = damp(wolf.rear, 1, 4, dt); if (C.t > (C.n ? 3.6 : 4.4) && p.alive) { C.st = 'lunge'; C.t = 0; sfx('dash', V(C.w, 2, 0), { pitch: 0.6 }); } }
        else if (C.st === 'lunge') { wolf.rear = damp(wolf.rear, -0.6, 14, dt); const nx = C.w + 17 * dt, mouth = nx + 3.2, b = blocked(C.w + 1.5, p.pos.x, p.pos.y); C.w = nx; if (b && mouth > b.pos.x - 0.4) { C.st = 'stun'; C.t = 0; C.n++; wolf.shake = 0.5; wolf.want = 0; sfx('comicPow', b.pos); game.shake(0.35); fx.burst(V(b.pos.x, p.pos.y + 1.5, 0.4), '#ffcf7a', 26); game.vibrate(0, 80); if (C.n === 1) say('bubu', '挡住了！撞得好！', 1.4); game.objective('趁现在往右跑，纸条放平铺路'); } else if (mouth > p.pos.x - 0.3 || !p.alive) { if (p.alive) { p.hurt(1, V(C.w, p.pos.y, 0)); p.launch([7, 8, 0]); } C.st = 'stun'; C.t = 0; C.n++; wolf.want = 0; game.objective('往右跑，纸条放平铺路'); } }
        else if (C.st === 'stun') { wolf.rear = damp(wolf.rear, 0, 5, dt); C.w = damp(C.w, p.pos.x - 15, 1.6, dt); if (C.t > 2.4) C.st = 'far'; }
        if (!p.alive) C.w = Math.min(C.w, p.pos.x - 8);
        if (p.pos.x > 303 && p.grounded) lastStand();
      } else if (S.chase === 2) {
        C.x = damp(C.x, 309, 2, dt); L[CART].pos.x = C.x;
        if (!S.roar) { C.w = damp(C.w, 294.5, 0.7, dt); wolf.s = damp(wolf.s, 1.6, 0.8, dt); wolf.want = 0.5 + 0.5 * Math.sin(t * 2.4); wolf.rear = 0.3 + 0.2 * Math.sin(t * 1.2); }
        else { S.roarT += dt; const k = clamp((S.roarT - 0.5) / 1.6, 0, 1); wolf.s = lerp(1.6, 0.22, ease(k)); wolf.want = 1 - k; wolf.shake = 0.2; C.w = lerp(S.rw, 303, ease(k)); wolf.rear = -k * 1.2; if (k >= 1) wolf.vis = false; glove.rotation.x = damp(glove.rotation.x, -1.35, k > 0.3 ? 6 : 0, dt); }
      }
      wolf.x = C.w; wolf.y = p.alive && S.chase === 1 ? damp(wolf.y, clamp(p.pos.y, 0, 2) - 0.6, 3, dt) : damp(wolf.y, -0.6, 3, dt); wolf.update(dt, t, S.chase === 1 ? 4 : 0.6); cartG.position.x = C.x; if (S.chase < 2 || !S.roar) glove.position.x = C.x - 1.05;
    };
    function lastStand(now) { if (S.chase === 2) return; S.chase = 2; flow.reach(5); C.x = Math.max(C.x, 300); if (now) return; hush(); say('bubu', '……等着！', 1.2); audio.intensity(0.5); game.objective('布布：站到灯前的圆台上，再按“喊”'); if (held) put(held); }
    const spot = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.05, 8, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffcf6a').multiplyScalar(1.6), fog: false })); spot.rotation.x = PI / 2; spot.visible = false; scene.add(spot);
    game.on('shout', (p) => { sfx('shadowPop', p.pos, { volume: 0.4 }); if (S.chase === 2 && S.big && p === front() && !S.roar) { S.roar = true; S.roarT = 0; S.rw = C.w; hush(); sfx('wolfHowl', V(305, 3, 0), { pitch: 0.7 }); game.shake(0.7); fx.burst(V(309, 5, 0.5), '#ffcf7a', 40); flow.wait(3.1).then(finale); } });
    function finale() {
      if (S.end) return; S.end = 1; game.objective(''); audio.intensity(0.2); const x = C.x; sfx('applause', V(x, 2, 6));
      flow.end([
        { from: [x - 4.6, FY + 1.7, LZ - 4.6], to: [x - 3.3, FY + 1.1, LZ - 3.4], look: [x - 0.9, FY + 0.45, LZ - 0.9], time: 2.6, say: ['book', '大灰狼，是一双旧手套。', 2.2] },
        { from: [x - 4, 1.2, 19], to: [x - 4.6, 2.2, 23], look: [x - 2.4, 1.4, 0], lookTo: [x - 4.4, 2.2, 0], time: 3.1, onStart: () => { sfx('curtain', V(x, 4, 0)); }, say: [['tietie', '原来你这么大。', 1.4], ['bubu', '……是灯近。', 1.2]] },
      ], () => { players.forEach((p) => p.lock(true)); });
    }

    // ════════ 每帧 ════════
    const lamp1 = stage.addLight({ type: 'point', pos: [0, -0.2, LZ - 2.6], color: '#ffb868', intensity: 0, distance: 17 }), fill = stage.addLight({ type: 'point', pos: [0, 3, 15], color: '#ffd9a0', intensity: 60, distance: 24 });
    const cam = { x: -9, y: 3.4 };
    game.add({ update(dt, t) {
      const w = walker(), f = front(); if (!sil) return;
      // 幕布上的人只有左右；台前的人有前后，别走丢
      w.pos.z = 0; w.vel.z = 0; w.input.y = 0; const zmax = S.chase === 2 ? 10.55 : 9.4; f.pos.z = clamp(f.pos.z, 2.2, zmax); f.pos.x = clamp(f.pos.x, cam.x - 12.5, cam.x + 12.5);
      if (w.alive && w.grounded && w.ground?.data.land) { const [a, b, y] = w.ground.data.land; cp[game.checkpointIndex]?.spawns[w.id].set(clamp(w.pos.x, a + 1.2, b - 1.2), y + 0.05, 0); } cp[game.checkpointIndex]?.spawns[f.id].set(clamp(cam.x, -14, X1 - 8), FY + 0.05, 6);
      // 走到哪一幕，亮哪盏灯
      if (w.grounded && w.ground?.data.land && !S.chase) { const x = w.pos.x, want = x < 11 ? [0] : x < 33 ? [1] : x < 58 ? [2] : x < 85 ? [3] : x < 109.5 ? (S.lev ? [4, 5] : [4]) : x < 137 ? [6, 7] : x < 166 ? [8] : [9]; if (want.join() !== S.lamps.join()) { lampOn(...want); sfx('flashOn', V(ONX[want[0]], 0, LZ)); } }
      // 举着的道具跟着台前的人
      lift = f.grounded ? damp(lift, f.pos.y - FY, 12, dt) : lift; const air = Math.max(0, f.pos.y - FY - lift);
      if (held) { held.want.set(f.pos.x, FY + 1.55 + (held.off ?? 0) + lift + air * 0.28, Math.min(9.4, f.pos.z)); f.slow = Math.min(0.66, 1.22 / W.k(held.pos.z)) * (S.chase === 1 ? 1.35 : 1); f.aim = held.pos; f.pose('aim'); } else if (f.slow !== 1 && !S.big) { f.slow = 1; f.pose(null); f.aim = null; }
      for (const q of Object.values(P)) if (!q.held && !q.fixed) { q.want.y = rest(q).y + Math.sin(t * 2 + q.stand[0]) * 0.05; }
      P.strip.solid = Math.abs(Math.cos(P.strip.ang)) > 0.5; // 竖起来只挡狼，不顶人
      W.update(dt); body.lamp = L[S.lamps[0] ?? 0]; body.update();
      for (const l of lans) stepLan(l, dt, t); crows.forEach((c) => stepCrow(c, dt)); if (S.chase) stepChase(dt, t);
      // 手电照荆棘
      beam.visible = !!S.beam && w.toolOn; if (beam.visible) { const d = Math.sign(Math.sin(w.yaw)) || 1; beam.position.set(w.pos.x + d * 0.5, w.pos.y + 0.75, 0.2); beam.scale.x = d; for (const q of thorns) if (q.on && Math.sign(q.x - w.pos.x) === d && Math.abs(q.x - w.pos.x) < 7) { q.k -= dt / 1.1; if (Math.random() < dt * 14) fx.burst(V(q.x + (Math.random() - 0.5) * 2, q.y + Math.random() * 2.4, 0.4), '#ffcf7a', 3); if (q.k <= 0) { q.on = false; q.c.enabled = false; sfx('bubblePop', V(q.x, 1, 0), { pitch: 0.7 }); if (!S.met.th) { S.met.th = true; say('tietie', '影子怕光。我正好有光。', 2); } } } }
      for (const q of thorns) { q.m.visible = q.k > 0; q.m.scale.set(1, Math.max(0.01, q.k), 1); }
      // 灯前的大影子
      if (S.chase === 2) { spot.visible = !S.roar; spot.position.set(C.x, FY + 0.04, 10.3); const on = Math.hypot(f.pos.x - C.x, f.pos.z - 10.3) < 0.95; if (on && Math.hypot(f.vel.x, f.vel.z) < 1) f.yaw = -PI / 2 + 0.25; if (on && !S.big) { S.big = true; say('book', '灯前面，站了一只小狐狸。', 2); game.objective('布布：按“喊”！'); } else if (!on && S.big && !S.roar) { S.big = false; } }
      // 灯光、镜头
      const li = S.lamps[S.lamps.length - 1] ?? 0; lamp1.position.x = damp(lamp1.position.x, L[li].pos.x, 6, dt); lamp1.intensity = damp(lamp1.intensity, 34, 4, dt); fill.position.x = cam.x; T.U.uX.value[CART] = L[CART].pos.x; T.lg[CART].position.x = C.x; T.update(dt, t);
    } });
    let zoom = 25; game.shareView({ yaw: PI, update(c, dt) {
      const w = walker(), f = front(), tx = S.chase === 1 ? C.x - 1.4 : S.chase === 2 ? 307.5 : clamp(w.pos.x * 0.62 + f.pos.x * 0.38, w.pos.x - 8, w.pos.x + 8), ty = clamp(w.pos.y * 0.45, -0.4, 2.2); if (!dt || Math.abs(tx - cam.x) > 26) { cam.x = tx; cam.y = ty; } else { cam.x = damp(cam.x, tx, 3.2, dt); cam.y = damp(cam.y, ty, 2, dt); }
      zoom = damp(zoom, S.chase === 2 ? 24 : 25, 2, dt); c.fov = 37; c.position.set(cam.x, 3.6 + cam.y * 0.5, zoom); c.lookAt(cam.x, 0.9 + cam.y * 0.5, 0); c.updateProjectionMatrix(); c.userData.focus = zoom - 4;
    } });

    // ════════ 收集、流程 ════════
    for (const [x, y] of [[0.4, 3.4], [21.5, 5.6], [48.8, 4.4], [73, 4.4], [122, 3.4], [184, 4.4]]) game.collect({ pos: [x, y, 0.35] });
    const W0 = () => walker().pos.x, gr = () => walker().grounded && !!walker().ground?.data.land;
    flow.once(() => held === P.ruler, () => { game.objective('铁铁前后走：离灯越近，影子越大。给布布搭桥'); });
    flow.once(() => S.w === 0 && walker().ground?.data.shadow, () => say('bubu', '我踩到你的影子了！', 1.6));
    flow.once(() => W0() > 6 && gr(), () => { say('book', '离灯越近，影子越大。', 1.8); game.objective('布布站上影子，铁铁走近灯，把它抬高'); });
    flow.once(() => W0() > 16.5 && walker().pos.y > 1.6, () => say('bubu', '高了高了高了！', 1.4));
    flow.once(() => held === P.duck, () => say('bubu', '那只鸭子比房子还大！', 1.8));
    const enterB = (now) => { flow.reach(1); if (now) return; hush(); say('book', '狐狸要上楼，可是没有楼梯。', 2.2); game.objective('铁铁换“梳子”，按“转”把它转成楼梯'); };
    flow.once(() => W0() > 36.5 && gr(), () => enterB());
    flow.once(() => W0() > 61 && gr(), () => { game.objective('铁铁换“叉子”；布布剪灯笼，铁铁用影子接'); say('book', '夜市要两盏灯笼才开门。', 2); });
    const enterC = (now) => { flow.reach(2); if (now) return; hush(); game.objective('布布去拉影子拉杆，铁铁拿上铅笔'); };
    flow.once(() => W0() > 85 && gr() && S.gate, () => enterC());
    flow.once(() => W0() > 108.4 && gr(), () => { say('book', '小满画了两只影子。', 1.8); say('book', '她说，一只太孤单。', 1.8); game.objective('踩上往右跑的那个影子，铁铁慢慢走近灯'); });
    flow.once(() => W0() > 139.6 && gr() && tietie.pos.x > 128, () => swapNow());
    flow.once(() => S.swap && W0() > 159 && gr(), () => game.objective('布布举着狐狸搭桥，铁铁跳过去'));
    flow.once(() => S.swap && W0() > 168.2 && gr(), () => { if (S.cutB) return; game.objective('铁铁照化荆棘，布布去剪开纸窗'); });
    flow.once(() => S.swap && !S.chase && W0() > 178 && !gr() && walker().ground?.data.shadow === P.win, () => say('tietie', '有乌鸦。窗户别歪。', 1.6));
    flow.once(() => S.swap && W0() > 193 && gr(), () => startChase());
    const go = (f) => () => flow.ready && !S.end && f();
    flow.hint(go(() => W0() < 6 && !S.chase), 'book', '拿起尺子，前后走走，看影子怎么变。'); flow.hint(go(() => W0() > 6 && W0() < 26), 'book', '布布先站上影子，铁铁再往灯那边走。');
    flow.hint(go(() => W0() > 36 && W0() < 52), 'book', '梳子躺平、缺口朝上，就是楼梯。'); flow.hint(go(() => W0() > 60 && !S.gate), 'book', '叉子朝上当篮子，接住再送进圆圈。');
    flow.hint(go(() => S.gate && W0() < 108 && W0() > 84), 'book', '先拉亮第二盏灯，再让两个影子头接头。'); flow.hint(go(() => W0() > 108 && W0() < 131 && !S.swap), 'book', '往右跑的影子，会越升越高。');
    flow.hint(go(() => S.swap && !S.cutA), 'book', '布布走到大白纸跟前，沿虚线剪。'); flow.hint(go(() => S.cutA && W0() < 168), 'book', '剪下来的狐狸，影子能当石头踩。');
    flow.hint(go(() => S.cutA && !S.chase && W0() > 168), 'book', '铁铁坐进窗洞里，布布举着往右走。'); flow.hint(go(() => S.chase === 1), 'book', '纸条放平是桥，竖起来是墙。'); flow.hint(go(() => S.chase === 2 && !S.roar), 'book', '越靠近灯，影子越大。布布，喊！');

    // ════════ 开场、调试 ════════
    dress(); lampOn(0);
    { const p = players[0], ns = p.newScene; p.newScene = () => { p.newScene = ns; sil?.restore(); sil = null; ns(); }; } // 打完、退出、重来都会换场：先把剪影换回本来的样子
    flow.start([
      { from: [-6, 2.6, 21], to: [-9, 1.4, 13], look: [-6, 2.6, 0], lookTo: [-12, 1.2, 0], time: 3.4, onStart: () => sfx('curtain', V(-8, 4, 0)), say: ['book', '嘘。要开演了。', 1.8] },
      { from: [-10.6, 1.2, 6.4], to: [-11.2, 1.1, 5.2], look: [-12, 0.8, 0], time: 3.4, say: [['bubu', '我怎么黑了？！', 1.4], ['tietie', '你是影子了。别动，我看看。', 1.8]] },
    ], () => { if (game.checkpointIndex > 0 || held) return; game.objective('铁铁去拿架子上的“尺子”'); });
    const solve = { gate: () => { lans.forEach((l) => lanDone(l, true)); openGate(true); }, lever: () => pull(true), swap: () => swapNow(true), cutA: () => { cutA(true); }, cutB: () => cutB(true), thorns: () => thorns.forEach((q) => { q.on = false; q.k = 0; q.c.enabled = false; }), chase: () => startChase(true) };
    const goto = (i) => { hush(); flow.ready = true; if (i >= 2) solve.gate(); if (i >= 3) { solve.lever(); if (!S.swap) solve.swap(); } if (i >= 4) { solve.cutA(); solve.cutB(); solve.thorns(); } if (i >= 1) enterB(true); if (i >= 2) enterC(true); if (i >= 4) { game.checkpointIndex = 4; } cam.x = cp[i].pos.x; game.warp(i); if (i >= 4) { startChase(true); } if (i >= 5) lastStand(true); game.objective(['铁铁去拿架子上的“尺子”', '铁铁换“梳子”，按“转”把它转成楼梯', '布布去拉影子拉杆，铁铁拿上铅笔', '铁铁按住“手电”照化荆棘，布布剪大白纸', '铁铁往右跑，布布举长纸条给他铺路', '布布：站到灯前的圆台上，再按“喊”'][i]); };
    game.x5b = { goto, solve, S, W, P, L, C, D, lans, thorns, crows, wolf, cam, take, held: () => held, front, walker, flow, T, LAND };
  },
};
