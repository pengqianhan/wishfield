// 第五章加长 A《折纸动物园》：夹在森林和大海之间的一叠折纸。规则：骑上折纸动物，能力就变成它的本事
// CP0 折青蛙和大象 → 开园门 → CP1 池塘 → CP2 折螃蟹和雏鸟、线谷 → CP3 下雨 → CP4 赛跑
import * as THREE from 'three';
import { rnd, shade, smooth, oval, rect, line, wash, scribble, patch, text, drawFox, drawTin, INK } from './ch5-paper.js';
import { createDesk, fillAll, ease, spring, mixC, blot } from './x5-tools.js';
import { createZoo } from './x5a-zoo.js';
import { foldTris, DEFS } from './x5a-fold.js';
import { createRace } from './x5a-race.js';
import { createFlow } from './x-kit.js';

const PI = Math.PI, { clamp, lerp, damp, smoothstep } = THREE.MathUtils;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const YA = -3.6, ZR = -152; // 池塘这边的地面高度；跑道起点

export default {
  id: 'x5a', index: 5, title: '折纸动物园', subtitle: '骑上去，它的本事就是你的', music: 'x5',
  assets: ['vintage_flashlight', 'stationery_supplies'],
  build(game) {
    const { scene, world, stage, fx, audio, players } = game, [bubu, tietie] = players, flow = createFlow(game);
    const MOOD = {
      day: { background: '#1a120c', fog: ['#33271a', 60, 200], hemi: ['#d6dcea', '#8a6a42', 1.1], sun: { color: '#ffe6c4', intensity: 3.7, dir: [0.5, 0.68, 0.46] }, exposure: 0.94, bloom: { strength: 0.45, threshold: 1.1 }, dof: { focusRange: 14, strength: 0.6 }, vignette: 0.28, tint: '#fffaf0', env: 0.45 },
      rain: { background: '#10161c', fog: ['#28343c', 34, 130], hemi: ['#a8bccf', '#54606a', 1.05], sun: { color: '#cfdcf0', intensity: 2.3, dir: [0.4, 0.8, 0.4] }, exposure: 0.95, bloom: { strength: 0.5, threshold: 1.05 }, dof: { focusRange: 13, strength: 0.65 }, vignette: 0.36, tint: '#eef6ff', env: 0.55 },
    };
    stage.setMood(MOOD.day);
    game.setPath([[0, 0, 12], [0, 0, -100], [0, 0, -250], [0, 0, -500]]);
    const cps = [
      { p: [0, YA, 4], s: [[-1.6, YA + 0.05, 4], [1.6, YA + 0.05, 4]], k: YA - 3 },
      { p: [0, YA, -22], s: [[-1.8, YA + 0.05, -22], [1.8, YA + 0.05, -22]], k: YA - 1.6 },
      { p: [0, 0, -45], s: [[-1.6, 0.05, -45], [1.6, 0.05, -45]], k: -5 },
      { p: [0, 0, -104.5], s: [[-1.6, 0.05, -104.5], [1.6, 0.05, -104.5]], k: -5 },
      { p: [0, 0, ZR + 2.6], s: [[-0.6, 0.05, ZR + 2.6], [2.6, 0.05, ZR + 2.6]], k: -9 },
    ].map((c) => game.checkpoint({ pos: c.p, radius: 0, spawns: c.s, killY: c.k }));

    const D = createDesk(game, { atlasSize: 4096, seed: 31 }), { atlas, kit, paper, sfx, say, hush, solid, drum } = D, zoo = createZoo(game, D);
    D.room({ y: YA, coverL: 620, tableL: 900 }); D.torch.power = 150; // 照的是眼前的白纸，不用那么亮
    const S = { latch: false, gate: false, bridge: false, cut: [0, 0, 0], drop: [0, 0, 0], buds: 0, folded: {}, met: false };
    const _a = V(), _b = V(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = V(1, 1, 1);
    const both = flow.both, some = flow.some;
    const secs = { a: flow.section(12, -41, 60), b: flow.section(-41, -101, 60), c: flow.section(-101, ZR, 60) }, stat = { a: kit(), b: kit(), c: kit() };
    const act = (o) => ['needle', 'magnet'].map((by, i) => game.target({ by, kind: 'tap', pos: o.pos, range: o.range ?? 3, label: o.label, marker: o.marker ?? true, canUse: (p) => !game.cut && (!o.can || o.can(p)), onStart: (p) => o.fn(p) }));

    // ════════ 画 ════════
    const giant = (k, type, pos, ry, s, c) => k.fold(foldTris(type, c), pos, [0, ry, 0], s, 0.25);
    const SQ = ['#d8452e', '#3f8f86', '#e8b03a', '#5fae3f', '#c77aa0', '#5f86c8', '#f1e3c4'];
    const sqArt = SQ.map((c, n) => atlas.art(rect(-1, -1, 1, 1, 0.02), 46, (g, b) => { fillAll(g, b, c); wash(g, rect(...b), c, 0.8); g.strokeStyle = shade(c, 0.5); g.fillStyle = shade(c, 0.5); g.lineWidth = 0.04; for (let y = -1; y < 1; y += 0.4) for (let x = -1; x < 1; x += 0.4) { g.beginPath(); if (n % 3 === 0) g.arc(x + 0.2, y + 0.2, 0.09, 0, 7), g.fill(); else if (n % 3 === 1) g.rect(x + 0.08, y + 0.08, 0.24, 0.24), g.stroke(); else g.moveTo(x, y), g.lineTo(x + 0.4, y + 0.4), g.moveTo(x + 0.4, y), g.lineTo(x, y + 0.4), g.stroke(); } line(g, [[-1, -1], [1, 1]], shade(c, -0.3), 0.02); line(g, [[-1, 1], [1, -1]], shade(c, -0.3), 0.02); }));
    const paths = (x, z) => 1 - smoothstep(Math.abs(x + Math.sin(z * 0.13) * 1.6), 2.8, 5);
    const kraft = (x, z) => mixC(mixC('#c99f68', '#b98c56', blot(x, z) * 0.5 + 0.5), '#e9cf9c', paths(x, z)), kraftB = (x, z) => mixC(mixC('#c49a78', '#ab7f62', blot(x, z) * 0.5 + 0.5), '#ecd2a4', paths(x, z)), kraftC = (x, z) => mixC(mixC('#93a48e', '#7b9088', blot(x, z) * 0.5 + 0.5), '#cfd0b4', paths(x, z));
    const tuft = atlas.art([[-0.3, -0.05], [-0.4, 0.55], [-0.14, 0.12], [0, 0.8], [0.12, 0.12], [0.4, 0.6], [0.3, -0.05]], 60, (g, b) => { fillAll(g, b, '#7c9c44'); wash(g, rect(...b), '#7c9c44'); });
    const CLEAR = [[0.5, -9], [-46, -56]];
    const strew = (k, n, za, zb, y) => { for (let i = 0; i < n; i++) { const e = i % 2 ? 1 : -1, z = rnd(za, zb), x = e * rnd(CLEAR.some(([a, b]) => z < a && z > b) ? 9 : 4.4, 12); if (i % 5 < 2) k.card(sqArt[i % 7], [x, y + 0.012 + (i % 6) * 0.004, z], [-PI / 2, 0, rnd(-3, 3)], { d: 0.012, s: rnd(0.3, 0.75), wax: 0.15 }); else k.card(tuft, [x, y, z], [rnd(-0.15, 0.1), rnd(-0.5, 0.5), 0], { d: 0.04, s: rnd(0.8, 1.5) }); } };
    const flagsOn = (k, x0, x1, y, z, sag = 0.9) => { const n = Math.round(Math.abs(x1 - x0) / 0.95); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, x = lerp(x0, x1, u), yy = y - Math.sin(u * PI) * sag; k.shape([[-0.36, 0], [0.36, 0], [0, -0.72]], SQ[i % 6], [x, yy, z], [rnd(-0.2, 0.2), rnd(-0.3, 0.3), -Math.cos(u * PI) * sag * 0.12 * Math.sign(x1 - x0)], { d: 0.03 }); } };

    // ════════ 展开图：手电照出虚线，剪刀沿线剪，照着折痕自己折起来 ════════
    const sheets = {}, holedM = paper.make({ alphaTest: 0.5, side: THREE.DoubleSide }), slitM = new THREE.MeshBasicMaterial({ color: '#3a2418', transparent: true, opacity: 0.8 });
    const sheet = ({ type, note, at, wander }) => {
      const a = zoo.make(type, note, at), o = a.o, SZ = o.S, g = new THREE.Group(); g.position.set(...at); scene.add(g); o.k = 0; o.group.visible = false; o.apply(); a.yaw = 0;
      const k = kit(); k.card(o.tpl, [0, 0.025, 0], [-PI / 2, 0, 0], { d: 0.03, wax: 0.1 }); const base = k.mesh(); g.add(base);
      const pg = new THREE.PlaneGeometry(SZ * 2, SZ * 2); pg.rotateX(-PI / 2); const k2 = kit(); k2.raw(pg, (i, nx, ny, nz, x, y, z) => ['#ffffff', o.holed.uv(x, -z), 0.1]); const waste = k2.mesh({ mat: holedM }); waste.visible = false; waste.position.y = 0.05; g.add(waste);
      // 四处剪口，每条边归最近的剪口
      const pts = [0, 1, 2, 3].map((i) => { const dx = Math.cos(i * PI / 2 + 0.5), dz = Math.sin(i * PI / 2 + 0.5); let best = null, bd = -9; for (const [p, q] of o.o.cutsAt) { const x = (p.x + q.x) / 2, z = (p.z + q.z) / 2, s = x * dx + z * dz; if (s > bd) { bd = s; best = V(x, 0, z); } } return best; });
      const kd = pts.map(() => kit()), dl = 0.2;
      for (const [p, q] of o.o.cutsAt) { const mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2; let bi = 0, bd = 99; pts.forEach((c, i) => { const d = Math.hypot(c.x - mx, c.z - mz); if (d < bd) { bd = d; bi = i; } }); const len = Math.hypot(q.x - p.x, q.z - p.z), n = Math.max(1, Math.round(len / (dl * 1.6))); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; kd[bi].box(len / n * 0.62, 0.015, 0.085, '#e0301c', [lerp(p.x, q.x, u), 0.06, lerp(p.z, q.z, u)], [0, -Math.atan2(q.z - p.z, q.x - p.x), 0], { wax: 0 }); } }
      const inkM = D.inkMat({ emissive: new THREE.Color('#ff3a1c') }), dash = kd.map((q) => { const m = q.mesh({ cast: false, mat: inkM }); m.visible = false; g.add(m); return m; });
      const s = { type, a, g, base, waste, dash, inkM, pts, left: 4, state: 'flat', lit: 0, t: 0, ph: 0, home: V(...at), wander }; sheets[type] = s;
      s.at = () => g.position; D.interests.push({ at: () => _a.copy(g.position).setY(g.position.y + 0.1).clone(), r: SZ * 0.8, ok: () => s.state !== 'done' && !zoo.mount[1] });
      s.cuts = pts.map((c, i) => D.cuttable({ pos: () => _b.set(g.position.x + c.x, g.position.y + 0.25, g.position.z + c.z), range: 3.4, mark: '剪虚线', can: () => s.state === 'flat' && s.lit > 0.35 && !zoo.mount[0], fn: () => { dash[i].material = slitM; s.left--; if (!s.left) { s.state = 'fold'; s.t = 0; base.visible = false; waste.visible = true; dash.forEach((m) => { m.visible = false; }); o.group.visible = true; o.group.position.copy(g.position); a.pos.copy(g.position); sfx('foldPaper', g.position); fx.paper?.(g.position, 26); s.onCut?.(); } } }));
      s.finish = (now) => { if (s.state === 'done') return; s.state = 'done'; o.k = 1; o.group.visible = true; o.group.rotation.x = 0; base.visible = waste.visible = false; dash.forEach((m) => { m.visible = false; }); s.cuts.forEach((c) => { c.on = false; c.t.enabled = false; }); a.pos.copy(g.position); a.ready = true; a.grow = 1; a.hop = 1; a.stay = true; S.folded[type] = true; if (!now) { sfx('frogHop', a.pos, { pitch: type === 'elephant' ? 0.6 : 1.2 }); fx.confetti(_a.copy(a.pos).setY(a.pos.y + 1.5)); game.shake(0.12, a.pos); } s.onDone?.(now); };
      return s;
    };
    const stepSheet = (s, dt, t) => {
      if (s.state === 'done') return; const L = D.lit(_a.copy(s.g.position).setY(s.g.position.y + 0.1), s.a.o.S * 0.7); s.lit = damp(s.lit, L ? 1 : 0, L ? 9 : 3.4, dt);
      if (s.wander && s.state === 'flat' && s.left === 4 && s.lit < 0.3) { s.ph += dt * 0.75; const h = s.home; s.g.position.set(h.x + Math.sin(s.ph) * 3.2, h.y + Math.abs(Math.sin(s.ph * 4)) * 0.2, h.z + Math.sin(s.ph * 2) * 2.6); s.g.rotation.y = Math.sin(s.ph * 1.6) * 0.5; if (rnd() < dt * 2) sfx('step_paper', s.g.position, { pitch: 1.6 }); } else if (s.wander) { s.g.rotation.y = damp(s.g.rotation.y, 0, 10, dt); s.g.position.y = damp(s.g.position.y, s.home.y, 12, dt); }
      s.inkM.opacity = Math.min(1, s.lit * 1.1); s.inkM.emissiveIntensity = 0.5 + 0.35 * Math.sin(t * 6); if (s.state === 'flat') s.dash.forEach((m) => { m.visible = m.material === slitM || s.lit > 0.02; });
      if (s.state === 'fold') {
        const o = s.a.o; s.t += dt; const w = Math.min(1, s.t / 0.95); s.waste.position.set(w * w * 3.5, 0.05 + w * 2.6, -w * w * 1.5); s.waste.rotation.set(w * 1.6, w * 1.2, w * 2.2); s.waste.scale.setScalar(1 - w * w * 0.95); if (w >= 1) s.waste.visible = false;
        const was = Math.floor(o.k * 7); if (s.t > 0.35 && L) o.k = Math.min(1, o.k + dt / 3.0); if (Math.floor(o.k * 7) !== was) { sfx('foldPaper', s.g.position, { pitch: 0.85 + o.k * 0.5 }); fx.burst(_a.copy(s.g.position).setY(s.g.position.y + 0.8), '#ffe7b0', 6); }
        o.mat.emissiveIntensity = L ? 0.12 + 0.1 * Math.sin(t * 9) : 0; o.group.position.copy(s.g.position); o.group.rotation.set(0, 0, 0); o.group.position.y += 0.03; o.apply(); if (o.k >= 1) { o.mat.emissiveIntensity = 0; s.finish(); }
      }
    };

    // ════════ 甲区：园门 ════════
    {
      const k = stat.a; D.slab(k, -21, 21, 9, -26, kraft, { y: YA }); for (const e of [-1, 1]) solid([e * 13, YA + 6, -8.5], [1, 20, 35], { noCam: true, data: { wall: true } }); solid([0, YA + 6, 8], [44, 20, 1], { noCam: true, data: { wall: true } });
      strew(k, 60, 8, -25.4, YA); giant(k, 'frog', [-17.4, YA + 0.6, -9], 0.7, 4.4); giant(k, 'elephant', [17.6, YA + 0.6, -20], -0.8, 3.6, '#c98a6a'); giant(k, 'chick', [17.2, YA + 0.6, -2], -0.9, 3.6); giant(k, 'crab', [-17.6, YA + 0.6, -22.5], 0.6, 3.4, '#5f86c8');
      for (const [x, z, c] of [[-17.4, -9, '#8a6a9c'], [17.6, -20, '#5a8f86'], [17.2, -2, '#a8563e'], [-17.6, -22.5, '#d8a23c']]) k.geo(new THREE.CylinderGeometry(3.5, 3.8, 0.7, 28), c, [x, YA + 0.3, z]);
      // 围栏：一排折出来的尖板，中间留门
      for (let i = 0, x = -12.4; x < 12.5; x += 0.98, i++) if (Math.abs(x) > 2.3) k.shape([[-0.42, 0], [0.42, 0], [0.42, 3.5], [0, 4.1], [-0.42, 3.5]], SQ[i % 6], [x, YA, -12.5], [0, rnd(-0.03, 0.03), 0], { d: 0.12, wax: 0.35 });
      for (const y of [1.1, 2.8]) for (const e of [-1, 1]) k.box(10.2, 0.26, 0.12, '#f4e6c8', [e * 7.4, YA + y, -12.36]); for (const e of [-1, 1]) solid([e * 7.4, YA + 1.8, -12.5], [10.3, 3.6, 0.4]);
      const arch = atlas.art([[-3.6, 0], [-2.35, 0], [-2.35, 4.7], [2.35, 4.7], [2.35, 0], [3.6, 0], [3.6, 6.2], [2.4, 7.4], [0, 7.9], [-2.4, 7.4], [-3.6, 6.2]], 60, (g, b) => { fillAll(g, b, '#3f8f86'); wash(g, rect(...b), '#3f8f86'); for (const e of [-1, 1]) for (let y = 0.3; y < 4.6; y += 0.75) patch(g, [[e * 3 - 0.42, y], [e * 3 + 0.42, y], [e * 3, y + 0.6]], SQ[Math.round(y * 2) % 6], { s: 0.4 }); patch(g, rect(-3.1, 4.95, 3.1, 6.5, 0.05), '#f6e8c8', { s: 0.7 }); text(g, '折纸动物园', 0, 5.72, 1.0, '#a3402e', 0.02); });
      k.card(arch, [0, YA, -12.5], undefined, { d: 0.4, both: true }); for (const e of [-1, 1]) solid([e * 2.95, YA + 2.6, -12.5], [1.3, 5.2, 0.5]); solid([0, YA + 6.2, -12.5], [7.2, 3, 0.4]);
      flagsOn(k, -12.4, -3.6, YA + 6.4, -12.2); flagsOn(k, 3.6, 12.4, YA + 6.4, -12.2); for (const e of [-1, 1]) k.box(0.18, 6.6, 0.18, '#b98a55', [e * 12.4, YA + 3.3, -12.2]);
      const s1 = D.signArt(3.6, 2.4, (g) => { drawFox(g, -0.95, 0.25, 1.6, { like: 0.7 }); drawTin(g, 0.85, 0.25, 1.6, { like: 0.7 }); text(g, '请勿喂食', 0, 2.05, 0.42, '#a3402e'); }); k.card(s1, [-9, YA + 0.9, -8.6], [0, 0.3, 0.03]); for (const x of [-1, 1]) k.box(0.14, 1.2, 0.1, '#b98a55', [-9 + x, YA + 0.5, -8.7 - x * 0.3]);
    }
    const sFrog = sheet({ type: 'frog', note: '狐狸说：随便折', at: [-4.8, YA, -4.2] }), sEle = sheet({ type: 'elephant', note: '铁皮人说：先折鼻子', at: [4.8, YA, -4.6] });
    // 纸团：堵着门，大象推得动
    const ballG = new THREE.Group(); { const ge = new THREE.IcosahedronGeometry(1.95, 2), P = ge.attributes.position, h = new Map(); for (let i = 0; i < P.count; i++) { const key = [P.getX(i), P.getY(i), P.getZ(i)].map((v) => v.toFixed(2)).join(); if (!h.has(key)) h.set(key, rnd(0.86, 1.05)); const m = h.get(key); P.setXYZ(i, P.getX(i) * m, P.getY(i) * m, P.getZ(i) * m); } ge.computeVertexNormals(); const k = kit(); k.raw(ge, (i, nx, ny, nz) => [mixC('#f0e6d0', '#d9c8a4', (nx + nz + 1) * 0.5), null, 0.1]); ballG.add(k.mesh()); scene.add(ballG); }
    const ball = { p: V(0, YA + 1.85, -12.5), v: 0, vy: 0, col: world.addSphere({ pos: [0, YA + 1.85, -12.5], radius: 1.85, moving: true, data: { surface: 'paper', wall: true, noCam: true } }), done: false };
    const barG = new THREE.Group(); { const k = kit(); for (const x of [-1.6, -0.8, 0, 0.8, 1.6]) k.box(0.2, 4.6, 0.2, '#c8402e', [x, 2.3, 0]); k.box(4.4, 0.26, 0.22, '#c8402e', [0, 1.4, 0]); k.box(4.4, 0.26, 0.22, '#c8402e', [0, 3.4, 0]); barG.add(k.mesh()); barG.position.set(0, YA, -14.9); scene.add(barG); }
    const barCol = solid([0, YA + 2.3, -14.9], [4.6, 4.6, 0.3], { noCam: true });
    // 门闩：只有青蛙跳得进去踩
    const latch = game.pad({ pos: [-6, YA, -17.2], radius: 1.35, hold: false, onPress: () => openLatch() }); latch.mesh.children.forEach((m) => m.scale.set(1.15, 1.6, 1.15));
    zoo.pads.push({ at: () => latch.mesh.position, r: 4, ok: () => !S.latch });
    function openLatch(now) { if (S.latch) return; S.latch = true; barCol.enabled = false; latch.pressed = true; if (now) { barG.position.y = YA - 5; return; } sfx('door', barG.position); game.shake(0.2, barG.position); flow.tween(1.0, (k) => { barG.position.y = YA - 5 * ease(k); }); if (!S.gate) { say('bubu', '门闩开了！大象，推！', 1.8); game.objective('骑大象的人：把门口的纸团顶进池塘'); } }
    function gateDone(now) { if (S.gate) return; S.gate = true; ball.done = true; ball.col.enabled = false; ballG.visible = false; S.latch || openLatch(true); flow.reach(1); if (!now) { hush(); say('book', '……好的。动物园开门了。', 2.2); game.objective('大象按住“喷气”吹荷叶，青蛙站上去'); } }

    // ════════ 池塘 ════════
    const raft = { z: -28.7, v: 0, wind: 0 }, RX = 0, raftG = new THREE.Group(); scene.add(raftG);
    {
      const riv = [0, 1, 2].map((i) => D.stripArt(46, 1.1, (x) => 0.75 + 0.25 * Math.sin(x * 1.1 + i * 2), ['#4f97c4', '#3b7fb4', '#6fb2d6'][i], { low: 2.4, ppu: 20 })), waves = [];
      for (let z = -26.9, i = 0; z > -41; z -= 1.75, i++) { const k = kit(); k.card(riv[i % 3], [0, 0, 0], undefined, { d: 0.12, back: '#2f6a9a' }); const m = k.mesh({ cast: false }); m.position.set(0, YA - 1.75, z); secs.a.add(m); waves.push({ m, i }); }
      flow.once(() => false, () => {}); game.add({ update(dt, t) { if (secs.a.visible) for (const w of waves) { w.m.position.x = Math.sin(t * 0.7 + w.i * 1.3) * 1.2; w.m.position.y = YA - 1.75 + Math.sin(t * 1.1 + w.i) * 0.12; } } });
      const pad = atlas.art([[0, 0], ...Array.from({ length: 27 }, (_, i) => { const a = 0.22 + i / 26 * (PI * 2 - 0.44); return [Math.cos(a) * 2.2, Math.sin(a) * 2.2]; })], 60, (g, b) => { fillAll(g, b, '#5f9f4a'); wash(g, rect(...b), '#5f9f4a', 1.2); for (let i = 0; i < 9; i++) { const a = 0.3 + i / 9 * PI * 2; line(g, [[0, 0], [Math.cos(a) * 2.1, Math.sin(a) * 2.1]], '#2f6a34', 0.05); } });
      const k = kit(); k.card(pad, [0, 0, 0], [-PI / 2, 0, 0.6], { d: 0.14 }); k.geo(new THREE.ConeGeometry(0.4, 0.7, 7), '#e88aa8', [1.4, 0.4, 1.0]); raftG.add(k.mesh()); const lil = kit(); for (const [x, z, s] of [[-7.5, -30, 0.7], [8, -33, 0.85], [-9.5, -36, 0.9], [6.5, -38.5, 0.6], [-6, -39, 0.5]]) lil.card(pad, [x, YA - 0.55, z], [-PI / 2, 0, x], { d: 0.08, s }); secs.a.add(lil.mesh());
    }
    const raftCol = drum([RX, YA - 0.3, raft.z], 2.1, 0.3, { moving: true });
    zoo.blow.push({ at: () => _a.set(RX, YA - 0.2, raft.z), r: 15, ok: () => S.gate && !S.bridge, fn: (dt, d) => { if (d.z < -0.3) raft.wind = 1; } });
    // 风琴桥
    const brG = new THREE.Group(), BL = Math.hypot(15.4, -YA), BA = Math.atan2(-YA, 15.4); { const n = 16, k = kit(); for (let i = 0; i < n; i++) k.fold([[[-1.8, i % 2 ? 0.16 : -0.06, i / n], [1.8, i % 2 ? 0.16 : -0.06, i / n], [1.8, i % 2 ? -0.06 : 0.16, (i + 1) / n], i % 2 ? '#e8b03a' : '#f4e6c8'], [[-1.8, i % 2 ? 0.16 : -0.06, i / n], [1.8, i % 2 ? -0.06 : 0.16, (i + 1) / n], [-1.8, i % 2 ? -0.06 : 0.16, (i + 1) / n], i % 2 ? '#e8b03a' : '#f4e6c8']]); brG.add(k.mesh()); brG.position.set(6.6, -0.1, -41.1); brG.rotation.x = -PI / 2 + 0.2; brG.scale.set(1, 1, 1.2); scene.add(brG); }
    const brCol = world.addBox({ pos: [6.6, YA / 2 - 0.16, -33.4], size: [3.6, 0.3, BL + 0.4], rot: [BA, 0, 0], data: { surface: 'paper', noCam: true } }); brCol.enabled = false;
    const brPad = game.pad({ pos: [6.6, 0, -44.4], radius: 1.2, hold: false, onPress: () => openBridge() });
    zoo.pads.push({ at: () => _b.set(clamp(Z_fr().x, -4, 4), 0, -43.2), r: 3.4, ok: () => !S.bridge && raft.z < -30 });
    function Z_fr() { return zoo.who('frog')?.pos ?? _b.set(0, 0, 0); }
    function openBridge(now) { if (S.bridge) return; S.bridge = true; brPad.pressed = true; const set = (k) => { brG.scale.z = lerp(1.2, BL, ease(clamp(k * 1.25, 0, 1))); brG.rotation.x = lerp(-PI / 2 + 0.2, BA, spring(k * 1.2)); }; if (now) { set(2); brCol.enabled = true; return; } sfx('paperUnfold', brG.position); flow.tween(1.3, set).then?.(() => {}); brOn = 1.25; say('tietie', '风琴桥。承重……我赌一把。', 2.2); game.objective('大象过桥，到对岸会合'); }
    let brOn = 0;

    // ════════ 乙区：螃蟹、雏鸟、线谷 ════════
    const LAN = -5.4, ST = [[-73, -76.4], [-87, -90.4]], GAP = [[-62, -73], [-76.4, -87], [-90.4, -101]], PZ = [-68.2, -82, -95.4], PX = 4.4;
    {
      const k = stat.b; D.slab(k, -21, 21, -41, -62, kraftB, { H: 9.2 }); for (const e of [-1, 1]) solid([e * 13, 6, -75], [1, 30, 70], { noCam: true, data: { wall: true } }); strew(k, 40, -43, -61, 0);
      for (const [a, b] of ST) { D.slab(k, LAN - 2.6, LAN + 2.6, a, b, () => '#e6c792', { H: 9.2 }); for (let i = 0; i < 4; i++) k.box(5.24, 0.5, 3.42, SQ[i % 6], [LAN, -1.2 - i * 2, (a + b) / 2], undefined, { wax: 0.4 }); }
      giant(k, 'crab', [-17.5, 0.5, -50], 0.7, 4, '#c77aa0'); giant(k, 'elephant', [17.6, 0.5, -53], -0.7, 3.4, '#5fae3f'); giant(k, 'frog', [17, -2, -84], -0.9, 4.6, '#e8b03a'); giant(k, 'chick', [-17.5, -1, -92], 0.8, 4.4, '#d8452e');
      for (const [x, z, c] of [[-17.5, -50, '#d8a23c'], [17.6, -53, '#8a6a9c']]) k.geo(new THREE.CylinderGeometry(3.5, 3.8, 0.7, 28), c, [x, 0.3, z]);
      // 谷底一层层的彩纸
      for (let z = -63.5, i = 0; z > -101; z -= 3.6, i++) k.card(D.stripArt(46, 1.6, (x) => 0.6 + 0.4 * Math.abs(Math.sin(x * 0.5 + i)), ['#8a5a6e', '#6e5a8a', '#4f6e8a'][i % 3], { ppu: 9, low: 2, step: 0.7 }), [0, -8.2, z], undefined, { d: 0.12 });
      for (const [x, z, h] of [[10.4, -58.5, 1.5], [10.4, -56.4, 3.0]]) { for (let j = 0; j < h / 1.5; j++) k.box(2.4, 1.46, 2.1, SQ[(j + h | 0) % 6], [x, 0.75 + j * 1.5, z], [0, rnd(-0.05, 0.05), 0], { wax: 0.5 }); solid([x, h / 2, z], [2.4, h, 2.1]); }
    }
    const sCrab = sheet({ type: 'crab', note: '一起折的：螃蟹', at: [-4.8, 0, -51.5] }), sChick = sheet({ type: 'chick', note: '第八只，终于会飞', at: [4.6, 0, -50.5], wander: true });
    const race = createRace(game, D, zoo, flow, ZR), yarnM = race.yarnM;
    // 粗绣线
    const rope = (pts) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), false, 'catmullrom', 0.05), len = c.getLength(), g = new THREE.TubeGeometry(c, Math.ceil(len * 1.2), 0.15, 8), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i), u.getX(i) * len / 9); const m = new THREE.Mesh(g, yarnM); m.castShadow = true; secs.b.add(m); return m; };
    const CW = [[-3.0, -60.3], [-3.6, -74.6], [-3.6, -88.6]], perches = PZ.map((z, i) => {
      const g = new THREE.Group(), k = kit(); k.box(3.5, 0.26, 3.5, SQ[i], [0, 0, 0], undefined, { edge: '#f4e6c8', wax: 0.5 }); k.box(3.7, 0.12, 0.2, '#f4e6c8', [0, 0.1, 1.75]); k.box(3.7, 0.12, 0.2, '#f4e6c8', [0, 0.1, -1.75]); for (const x of [-1.6, 1.6]) for (const q of [-1.6, 1.6]) k.box(0.07, 3.2, 0.07, '#d8407a', [x * 0.55, 1.6, q * 0.55], [-Math.sign(q) * 0.52, 0, Math.sign(x) * 0.52], { wax: 0 }); g.add(k.mesh()); scene.add(g);
      const up = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 8).translate(0, 0.5, 0), yarnM); scene.add(up);
      const post = [CW[i][0], CW[i][1]]; stat.b.geo(new THREE.CylinderGeometry(0.32, 0.42, 1.3, 12), '#8a5a36', [post[0], 0.65, post[1]]); stat.b.geo(new THREE.CylinderGeometry(0.5, 0.5, 0.18, 14), '#e8b03a', [post[0], 1.35, post[1]]); stat.b.geo(new THREE.CylinderGeometry(0.7, 0.7, 0.3, 16), '#e8b03a', [PX, 14, z], [PI / 2, 0, 0]); stat.b.geo(new THREE.CylinderGeometry(0.7, 0.7, 0.3, 16), '#e8b03a', [post[0], 14, post[1]], [PI / 2, 0, 0]);
      const r1 = rope([[post[0], 1.0, post[1]], [post[0], 14, post[1]]]), r2 = rope([[post[0], 14.6, post[1]], [PX, 14.6, z]]);
      const col = solid([PX, 10.4, z], [3.5, 0.3, 3.5], { moving: true, noCam: true }); return { g, up, z, i, y: 10.4, v: 0, sw: 0, r1, r2, col, post, k: 0, tuck: 0 };
    });
    act({ pos: () => { const i = S.cut.indexOf(0); return i < 0 ? _b.set(0, -60, 0) : _b.set(perches[i].post[0], 1.1, perches[i].post[1]); }, range: 3.4, label: '夹断粗线', can: (p) => zoo.of(p) === 'crab' && S.cut.indexOf(0) >= 0, fn: (p) => { zoo.mount[p.id].snap = 1; cutPerch(S.cut.indexOf(0)); } });
    D.cuttable({ pos: () => { const i = S.cut.indexOf(0); return i < 0 ? _b.set(0, -60, 0) : _b.set(perches[i].post[0], 1.1, perches[i].post[1]); }, range: 2.6, once: false, can: () => S.folded.crab && S.cut.indexOf(0) >= 0 && !zoo.mount[0], fn: () => { if (!S.told1) { S.told1 = true; say('bubu', '太粗了！剪刀剪不动！', 1.8); say('tietie', '螃蟹的钳子大。', 1.6); } } });
    function cutPerch(i, now) { if (i < 0 || S.cut[i]) return; S.cut[i] = 1; const q = perches[i]; q.r1.visible = false; if (now) { q.y = 1.2; q.k = 1; return; } const w = V(q.post[0], 1.2, q.post[1]); sfx('threadTight', w, { pitch: 0.7 }); fx.burst(w, '#ff7ab0', 18); game.shake(0.2, w); if (i === 0) game.objective('雏鸟飞上吊板，把桥压下来'); }
    // 桥：吊板一沉就倒下来
    const bridges = GAP.map(([a, b], i) => { const len = a - b, g = new THREE.Group(), k = kit(), c = ['#e8b03a', '#5f86c8', '#5fae3f'][i], art = atlas.art(rect(-1.9, 0, 1.9, len + 0.5), 34, (gg, bb) => { fillAll(gg, bb, c); wash(gg, rect(...bb), c, 0.8); for (let y = 0.6; y < len; y += 1.1) line(gg, [[-1.7, y], [1.7, y + rnd(-0.06, 0.06)]], shade(c, -0.4), 0.07); }); k.card(art, [0, 0, 0], undefined, { d: 0.22, both: true }); g.add(k.mesh()); g.position.set(LAN, 0, a + 0.15); scene.add(g); const col = solid([LAN, -0.12, (a + b) / 2], [3.8, 0.3, len + 0.6]); col.enabled = false; const stand = solid([LAN, 5, a + 0.15], [3.8, 10, 0.3], { noCam: true }); return { g, col, stand, a: 0, w: 0, len, z: b }; });
    function dropBridge(i, now) { if (S.drop[i]) return; S.drop[i] = 1; const b = bridges[i]; b.stand.enabled = false; b.w = 0.4; b.col.enabled = !!now; if (now) { b.a = PI / 2; b.w = 0; } else { sfx('paperRip', b.g.position); if (i === 0) { game.objective('一个剪线放吊板，一个飞上去压桥'); } } }

    // ════════ 丙区：下雨 ════════
    const BUD = [[3.6, -117.5], [-3.8, -130], [2.4, -141.5]], TOP = 3.75, PUD = [[-3.2, -111.6, 2.6], [5.2, -123.4, 2.8], [-1.6, -124.2, 2.3], [4.6, -135.6, 2.7], [-4.8, -137.2, 2.4]];
    const leafArt = atlas.art(smooth([[-0.3, 0], [0.3, 0], [1.75, 1.7], [1.5, 3.4], [0, 4.5], [-1.5, 3.4], [-1.75, 1.7]], 4), 44, (g, b) => { fillAll(g, b, '#7fb04a'); wash(g, rect(...b), '#7fb04a', 1.2); line(g, [[0, 0], [0, 4.4]], '#3f6f2c', 0.09); for (let y = 0.7; y < 3.9; y += 0.55) for (const e of [-1, 1]) line(g, [[0, y], [e * 1.4, y + 0.5]], '#4f8234', 0.045); });
    const petals = (() => { const k = kit(); k.card(leafArt, [0, 0, 0], [PI / 2, 0, 0], { d: 0.07, both: true, back: '#a8c86a' }); const im = new THREE.InstancedMesh(k.mesh().geometry, paper.mat, 8 * 4); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; secs.c.add(im); return im; })();
    const buds = [[0, -104.5, 1], ...BUD.map(([x, z]) => [x, z, 0])].map(([x, z, open], i) => { stat.c.geo(new THREE.CylinderGeometry(0.2, 0.34, TOP, 12), '#6a8f3e', [x, TOP / 2, z - (i ? 0 : 1.2)]); const col = drum([x, TOP - 0.1, z - (i ? 0 : 1.2)], 1.15, 0.24, { oneWay: true, noCam: true }), band = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.17, 10, 26).rotateX(PI / 2), yarnM); band.position.set(x, TOP + 1.7, z); band.visible = !open; band.castShadow = true; secs.c.add(band); return { x, z: z - (i ? 0 : 1.2), i, band, cut: !!open, open: !!open, k: open ? 1 : 0, col }; });
    {
      const k = stat.c; D.slab(k, -21, 21, -101, ZR + 4, kraftC, { H: 9.2 }); for (const e of [-1, 1]) solid([e * 13, 6, -127], [1, 30, 56], { noCam: true, data: { wall: true } }); strew(k, 46, -103, -149, 0);
      const pud = atlas.art(smooth([[-1, -0.2], [-0.6, -0.8], [0.3, -0.72], [1, -0.35], [0.85, 0.5], [0.1, 0.8], [-0.75, 0.62]], 5), 70, (g, b) => { fillAll(g, b, '#5b8fb4'); wash(g, rect(...b), '#5b8fb4', 1.4); for (let i = 0; i < 5; i++) line(g, oval(rnd(-0.4, 0.4), rnd(-0.3, 0.3), 0.14 + i * 0.04, 0.09 + i * 0.03, 14, 0), '#cfe4f0', 0.02, true); });
      for (const [x, z, r] of PUD) k.card(pud, [x, 0.03, z], [-PI / 2, 0, 0], { d: 0.03, s: r }); k.card(pud, [-9.8, 0.03, -124], [-PI / 2, 0, 0.4], { d: 0.03, s: 2 });
      giant(k, 'elephant', [-17.4, 0.5, -112], 0.8, 3.6, '#5a7a9a'); giant(k, 'frog', [17.6, 0.5, -122], -0.8, 4.4, '#4f8a7a'); giant(k, 'crab', [-17.6, 0.5, -136], 0.7, 4, '#8a6a9c');
    }
    act({ pos: () => { const b = buds[S.buds + 1]; return b ? _b.set(b.x, 1.2, b.z) : _b.set(0, -60, 0); }, range: 3.2, label: '夹断绑线', can: (p) => zoo.of(p) === 'crab' && buds[S.buds + 1] && !buds[S.buds + 1].cut, fn: (p) => { zoo.mount[p.id].snap = 1; cutBud(S.buds + 1); } });
    function cutBud(i, now) { const b = buds[i]; if (!b || b.cut) return; b.cut = true; b.band.visible = false; if (!now) { const w = V(b.x, TOP + 1, b.z); sfx('threadTight', w); fx.burst(w, '#ff7ab0', 16); } }
    function openBud(i, now) { const b = buds[i]; if (!b || b.open) return; cutBud(i, now); b.open = true; S.buds = Math.max(S.buds, i); if (now) b.k = 1; else { const w = V(b.x, TOP, b.z); sfx('umbrellaOpen', w); game.shake(0.15, w); fx.splash?.(w, 0.8); game.objective(i < 3 ? '先躲叶子下晾干，再冲下一片' : '到大叶子下面会合'); } }
    const dry = (p) => p.z > -108.2 || p.z < ZR + 4.4 || buds.some((b) => b.open && Math.hypot(p.x - b.x, p.z - b.z) < 4.3 && p.y < TOP - 0.2);
    let raining = 0; zoo.rain = (a) => (!raining || a.pos.z > -108.2 || a.pos.z < ZR + 4 || dry(a.pos) ? 0 : (1 / 6.8) * (a.pos.y < 0.4 && PUD.some(([x, z, r]) => Math.hypot((a.pos.x - x) / r, (a.pos.z - z) / (r * 0.8)) < 1) ? 2.6 : 1));
    zoo.onSoggy = (p) => { p.slow = 0; if (!S.sog) { S.sog = true; hush(); say(p.id ? 'tietie' : 'bubu', p.id ? '它塌了。我也有点锈。' : '哇，它化了！化了！', 1.8); } };
    let soggyT = [0, 0];
    const rain = fx.rain?.({ center: V(0, 6, -127), size: [34, 18, 40], amount: 0, wind: [1.5, 0.6] }) ?? { center: V(), amount: 0 };

    // ════════ 铜纽扣、东南西北 ════════
    for (const b of [[9.6, YA + 5.2, -12.5], [0, YA + 3.4, -32.6], [10.4, 5.0, -56.4], [0.6, 3.6, -75.2], [-9.8, 1.1, -124]]) game.collect({ pos: b, kind: 'button' });
    const fort = new THREE.Group(), FT = V(-9.6, 0, -46.2), flaps = []; { fort.position.set(FT.x, 0.95, FT.z); scene.add(fort); stat.b.geo(new THREE.CylinderGeometry(0.75, 0.95, 0.9, 18), '#8a6a9c', [FT.x, 0.45, FT.z]); for (let i = 0; i < 4; i++) { const g = new THREE.Group(), k = kit(), c = ['#d8452e', '#5f86c8', '#e8b03a', '#5fae3f'][i]; k.fold([[[0, 0, 0], [0.62, 0.05, 0.62], [0, 0.95, 0.75], c, '#fbf3dc'], [[0, 0, 0], [0, 0.95, 0.75], [-0.62, 0.05, 0.62], shade(c, -0.12), '#f1e6c8'], [[0.62, 0.05, 0.62], [0.05, 0.08, 1.0], [0, 0.95, 0.75], shade(c, 0.12), '#fbf3dc'], [[-0.62, 0.05, 0.62], [0, 0.95, 0.75], [-0.05, 0.08, 1.0], c, '#fbf3dc']]); g.add(k.mesh()); g.rotation.y = i * PI / 2; const o = new THREE.Group(); o.add(g); fort.add(o); flaps.push(g); } solid([FT.x, 0.45, FT.z], [1.6, 0.9, 1.6]); }
    const FORT = ['东：今天会淋雨。', '南：有人偷偷担心你。', '西：别数了，是第九次。', '北：你忘了一件事。', '东：左边那位又在嘴硬。', '南：下一页有水。']; let fi = 0, ft = 9;
    act({ pos: V(FT.x, 1.6, FT.z), range: 2.8, label: '玩东南西北', can: (p) => ft > 2.2 && !zoo.of(p), fn: () => { ft = 0; sfx('foldPaper', FT, { pitch: 1.3 }); hush(); say('book', FORT[fi++ % FORT.length], 2.2); } });

    for (const s in stat) secs[s].add(stat[s].mesh());
    // 只在附近时画的东西
    const near = [[ballG, -14], [raftG, -32], [brG, -34], [barG, -15], [fort, -46], ...bridges.map((b) => [b.g, b.z]), ...perches.flatMap((q) => [[q.g, q.z], [q.up, q.z]])];

    // ════════ 每帧 ════════
    game.add({ update(dt, t) {
      for (const k in sheets) stepSheet(sheets[k], dt, t);
      zoo.update(dt, t); race.update(dt, t);
      const lead = Math.min(...players.map((p) => p.pos.z)), tail = Math.max(...players.map((p) => p.pos.z));
      for (const [g, z] of near) g.visible = z > lead - 75 && z < tail + 30 && !(g === ballG && ball.done);
      race.root.visible = lead < -95; D.far.position.z = Math.min(0, lead + 40);
      // 纸团
      if (!ball.done) {
        const e = zoo.who('elephant'); let push = 0; if (e && S.latch) { const dx = ball.p.x - e.pos.x, dz = ball.p.z - e.pos.z, d = Math.hypot(dx, dz); if (d < 3.4 && dz < -0.8 && (Math.hypot(e.vel.x, e.vel.z) > 0.4 || Math.abs(e.input.y) > 0.3) && Math.cos(e.yaw) < -0.4) push = 1; if (push && !S.pushing) { S.pushing = true; sfx('bossStomp', ball.p, { volume: 0.5 }); } }
        ball.v = damp(ball.v, push * 3.6, push ? 3 : 1.6, dt); if (ball.p.z > -26.6) ball.p.z -= ball.v * dt; else { ball.vy -= 22 * dt; ball.p.y += ball.vy * dt; ball.p.z -= 2.4 * dt; ball.col.enabled = false; if (ball.p.y < YA - 1 && !S.gate) { sfx('splash', ball.p); fx.splash?.(_a.copy(ball.p).setY(YA - 0.8), 1); game.shake(0.4, ball.p); gateDone(); } }
        ballG.position.copy(ball.p); ballG.rotation.x -= ball.v * dt / 1.85; ball.col.setPose(ball.p);
        if (!S.latch || !S.tease) for (const p of players) if (!S.tease && p.alive && zoo.of(p) !== 'elephant' && p.pos.distanceTo(ball.p) < 2.6 && S.folded.elephant) { S.tease = true; say(p.id ? 'tietie' : 'bubu', p.id ? '纸团很重。需要体重。' : '推不动！谁揉的啊！', 1.8); }
        if (S.latch && ball.p.z < -22 && some((p) => p.pos.z < -25) && !zoo.who('elephant')) {} // 谁都能再骑回大象，不会卡住
      }
      // 荷叶：风吹着往前漂，风停就漂回来
      { const w = raft.wind; raft.wind = 0; raft.v = damp(raft.v, w ? -3.3 : raft.z < -28.8 ? 1.25 : 0, w ? 2.4 : 1.3, dt); raft.z = clamp(raft.z + raft.v * dt, -36.4, -28.7); raftG.position.set(RX, YA - 0.2 + Math.sin(t * 1.4) * 0.05, raft.z); raftG.rotation.set(Math.sin(t * 1.1) * 0.02 - raft.v * 0.012, 0, Math.sin(t * 0.9) * 0.02); raftCol.setPose(_a.set(RX, raftG.position.y - 0.08, raft.z)); }
      if (brOn > 0 && (brOn -= dt) <= 0) { brCol.enabled = true; sfx('land', V(6.6, YA, -26)); fx.dust(V(6.6, YA, -26), 2); }
      // 吊板和桥
      for (const q of perches) {
        if (S.cut[q.i] && q.k < 1) { q.k = Math.min(1, q.k + dt / 1.1); q.y = 1.2 + 9.2 * (1 - spring(q.k * 1.35)); if (q.k >= 1) { q.y = 1.2; game.shake(0.12, q.g.position); } }
        const on = players.find((p) => p.alive && p.ground === q.col); q.tuck = damp(q.tuck, on ? 1 : 0, 6, dt); const sx = S.cut[q.i] ? Math.sin(t * 0.95 + q.i * 2) * [0.3, 1.3, 2.2][q.i] : 0, y = q.y - q.tuck * 0.35;
        q.g.position.set(PX + sx, y, q.z); q.g.rotation.z = sx * 0.03; q.col.setPose(_a.set(PX + sx, y - 0.02, q.z)); q.up.position.set(PX + sx, y + 3.0, q.z); _b.set(PX, 14, q.z).sub(q.up.position); const l = _b.length(); q.up.scale.set(1, l, 1); q.up.quaternion.setFromUnitVectors(_a.set(0, 1, 0), _b.divideScalar(l));
        q.up.visible = q.g.visible && q.z < tail - 1; if (on && S.cut[q.i] && !S.drop[q.i]) dropBridge(q.i);
      }
      bridges.forEach((b, i) => { if (!S.drop[i] || b.a >= PI / 2 && !b.w) return; b.w += 4.4 * Math.sin(Math.max(b.a, 0.1)) * dt; b.a += b.w * dt; if (b.a >= PI / 2) { b.a = PI / 2; const e = _a.set(LAN, 0, b.z + 0.4); if (b.w > 1) { sfx('land', e); fx.dust(e, 3); fx.paper?.(e, 12); game.shake(0.35, e); } b.w *= -0.22; if (Math.abs(b.w) < 0.14) b.w = 0; b.col.enabled = true; } }); bridges.forEach((b) => { b.g.rotation.x = -b.a; b.g.position.y = 0.03 * b.a; });
      // 叶子
      if (secs.c.visible) { for (const b of buds) { b.k = damp(b.k, b.open ? 1 : b.cut ? 0.3 : 0, b.open ? 5 : 7, dt); b.s = damp(b.s ?? 1, b.open && tail < b.z - 3.6 ? 0 : 1, 7, dt); const th = lerp(1.42, -0.2, b.k) + Math.sin(t * 2 + b.i) * 0.015; for (let j = 0; j < 8; j++) { _q.setFromEuler(_e.set(-th, j * PI / 4 + 0.2, 0, 'YXZ')); _e.order = 'XYZ'; petals.setMatrixAt(b.i * 8 + j, _m.compose(_a.set(b.x, TOP + (j % 2) * 0.05, b.z), _q, _s.setScalar(1.06 * Math.max(0.001, b.s)))); } if (b.i && !b.open && b.cut && players.some((p) => p.alive && p.ground === b.col)) openBud(b.i); } petals.instanceMatrix.needsUpdate = true; }
      raining = damp(raining, S.rainOn && !S.rainOff ? 1 : 0, 1.4, dt); if (raining < 0.02) raining = 0; rain.amount = raining; rain.center.set(0, 6, clamp((lead + tail) / 2 - 6, -145, -106));
      players.forEach((p, i) => { const a = zoo.mount[i]; if (a?.soggy > 0) { soggyT[i] = 1; if (a.soggy < 0.12) { a.soggy = 0; a.wet = 0; a.grow = 0; const b = buds.filter((q) => q.open).pop(); fx.poof(p.pos); p.teleport([b.x + (i ? 1.4 : -1.4), 0.05, b.z + 1.2]); p.slow = zoo.speed[a.type]; sfx('foldPaper', p.pos); } } });
      ft += dt; flaps.forEach((g, i) => { const o = ft < 1.5 ? Math.abs(Math.sin(ft * 6)) * (i % 2 === (ft * 1.9 | 0) % 2 ? 0.75 : 0.1) : 0; g.rotation.x = damp(g.rotation.x, -o, 18, dt); });
    } });

    // ════════ 流程 ════════
    const all = (...n) => n.every((q) => S.folded[q]);
    sFrog.onCut = () => { if (!S.first) { S.first = true; hush(); say('bubu', '它、它自己动了！', 1.6); game.objective('铁铁别松“手电”，照着它折完'); } };
    const foldedOne = (now) => { if (now) return; if (all('frog', 'elephant')) { S.phase = 1; hush(); say('book', '骑上去。它会的，你就会。', 2.4); game.objective('走近按能力键骑上去，按“冲”跳下来'); } else { game.objective('还有一张：铁铁照，布布剪'); } };
    sFrog.onDone = sEle.onDone = foldedOne; sFrog.a.can = sEle.a.can = () => all('frog', 'elephant') && game.checkpointIndex < 2;
    const foldedTwo = (now) => { if (now) return; if (all('crab', 'chick')) { hush(); say('tietie', '螃蟹剪粗线，雏鸟飞一小段。', 2.4); game.objective('骑上螃蟹和雏鸟，去线谷'); } else game.objective(S.folded.crab ? '铁铁照住乱跑的那张，布布剪' : '还有一张：铁铁照，布布剪'); };
    sCrab.onDone = sChick.onDone = foldedTwo; sCrab.a.can = sChick.a.can = () => all('crab', 'chick');
    const ride1 = () => zoo.who('frog') && zoo.who('elephant'), ride2 = () => zoo.who('crab') && zoo.who('chick');
    flow.once(() => all('frog', 'elephant') && ride1() && !S.latch, () => { game.objective('青蛙按住“蓄力”跳过围栏，踩门闩'); say('bubu', '按住蓄力，松手起跳！懂！', 2); });
    flow.once(() => S.gate && some((p) => p.pos.z < -24) && !S.bridge, () => { say('tietie', '大象不会游泳。它是纸。', 2); });
    flow.once(() => S.gate && raft.z < -33 && !S.bridge && zoo.who('frog'), () => game.objective('青蛙：漂到最远时“蓄力”跳上高台'));
    flow.once(() => S.gate && both((p) => p.pos.z < -42 && p.pos.y > -0.6 && p.grounded), () => { openBridge(true); enterB(); });
    function enterB(now) { flow.reach(2); const rest = [['frog', -9.6, -52], ['elephant', 9.4, -48.5]]; for (const [n, x, z] of rest) { const a = zoo.all[n], p = players.find((q) => zoo.mount[q.id] === a); if (p) zoo.off(p, !now); a.walkTo = [x, z]; a.faceTo = x > 0 ? -1.2 : 1.2; if (now) a.pos.set(x, 0.05, z); } if (now) return; hush(); say('bubu', '写着“一起折的”。跟谁一起？', 2.4); game.objective('铁铁按住“手电”照，布布用“剪刀”剪'); }
    flow.once(() => all('crab', 'chick') && ride2(), () => { for (const n of ['frog', 'elephant']) { const a = zoo.all[n]; if (a.vis && !zoo.mount.includes(a)) { fx.poof(a.pos); a.vis = false; } } if (!S.cut[0]) { game.objective('螃蟹：用“钳子”剪断粗线'); } });
    flow.once(() => all('crab', 'chick') && both((p) => p.pos.z < -102 && p.pos.y > -0.6 && p.grounded), () => enterC());
    function enterC(now) { flow.reach(3); S.rainOn = true; stage.setMood(MOOD.rain, now ? 0 : 2.5); if (now) return; hush(); say('book', '然后，下雨了。', 1.8); say('tietie', '纸怕水。湿透就塌。跑。', 2.2); game.objective('冲到花苞：螃蟹剪绑线，雏鸟踩开叶子'); sfx('thunder', V(0, 10, -125)); audio.intensity(0.6); }
    flow.once(() => S.buds >= 2, () => say('bubu', '这雨谁画的！', 1.4)); flow.once(() => S.buds >= 2 && some((p) => p.pos.z < -132), () => say('book', '不是画的。他那天哭了。', 2.4));
    flow.once(() => S.buds >= 3 && both((p) => p.pos.z < -139), () => enterD());
    function placeRace() { for (const [n, x] of [['frog', -3.2], ['elephant', 9.8]]) { const a = zoo.all[n]; a.vis = true; a.ready = true; a.can = null; a.walkTo = null; a.o.k = 1; a.o.group.visible = true; a.stay = true; a.pos.set(x, 0.05, ZR + (n === 'frog' ? 2.6 : 3)); a.yaw = PI; a.owner = null; } zoo.all.frog.swap = true; }
    function enterD(now) { flow.reach(4); S.rainOff = true; stage.setMood(MOOD.day, now ? 0 : 3); audio.intensity(0.3); placeRace(); if (now) return; hush(); say('book', '雨停了。最后一项：赛跑。', 2.2); say('tietie', '大象不服。它也报名了。', 2); game.objective('雏鸟上的人换骑青蛙，两人站到起点'); }
    flow.once(() => game.checkpointIndex >= 4 && race.ready(), () => { zoo.all.chick.stay = true; hush(); race.begin(); game.objective('准备——'); });
    flow.once(() => race.state === 'run' && race.t > 9, () => say('book', '大象居然领先了！', 1.8));
    race.onDone = () => finale();
    function finale() {
      S.done = true; audio.intensity(0.2); hush(); const z = race.end; for (const x of [-5, 0, 5]) fx.confetti(V(x, 4, z - 3)); sfx('win', V(0, 2, z)); game.objective('');
      players.forEach((p) => p.lock(true));
      flow.end([{ from: [7, 2.2, z - 13], to: [4.5, 2.6, z - 12], look: [0, 1.4, z - 2], time: 2.8, say: race.rank === 1 ? ['bubu', '赢了！才没有舍不得它们。', 2.2] : ['bubu', '大象赢了？！我不服！', 2] }, { from: [-5, 1.7, z - 9], to: [-7, 4.6, z - 12], look: [0, 1.3, z - 0.5], lookTo: [0, 2.6, z + 2], time: 2.8, onStart: () => { sfx('pageTurn', V(0, 4, z)); fx.paper?.(V(0, 3, z - 10), 40); }, say: ['book', '折痕我替你们留着。翻页。', 2.2] }]);
    }
    // 换骑：站在另一只能换的动物旁边，按能力键直接换
    for (const by of ['needle', 'magnet']) game.target({ by, kind: 'tap', pos: () => { const p = players[by === 'needle' ? 0 : 1], a = swapFor(p); return a ? _b.copy(a.pos).setY(a.pos.y + 1).clone() : V(0, -60, 0); }, range: 3, label: '换骑这只', canUse: (p) => !!swapFor(p), onStart: (p) => { const a = swapFor(p); if (a) zoo.ride(p, a); } });
    function swapFor(p) { const m = zoo.mount[p.id]; if (!m || !p.grounded || race.state !== 'wait') return null; for (const n in zoo.all) { const a = zoo.all[n]; if (a.ready && a.vis && !a.npc && a !== m && !zoo.mount.includes(a) && a.pos.distanceTo(p.pos) < 3) { if ((n === 'crab' || n === 'chick') && !S.cut[0]) return a; if (n === 'frog' && game.checkpointIndex >= 4 && m.type !== 'crab') return a; } } return null; }

    // 线谷里掉下去：从最近放下的吊板（雏鸟）或小岛（螃蟹）继续，不用从谷口重走
    game.add({ update() {
      if (game.checkpointIndex !== 2) return; const n = S.drop.lastIndexOf(1); if (n < 0) return; const c = game.checkpoints[2];
      for (const p of players) { const t = zoo.of(p); if (t === 'chick') c.spawns[p.id].set(PX, perches[n].y + 0.25, perches[n].z); else if (t === 'crab') { const [a, b] = ST[Math.min(n, 1)]; c.spawns[p.id].set(LAN, 0.05, (a + b) / 2); } }
    } });

    // 同一步卡 40 秒
    const at = (f) => () => !race.done && f();
    flow.hint(at(() => flow.ready && !all('frog', 'elephant')), 'book', '铁铁按住“手电”照纸，布布走近剪虚线。');
    flow.hint(at(() => all('frog', 'elephant') && !S.latch), 'book', '青蛙蓄满力再松手，能跳过围栏。');
    flow.hint(at(() => S.latch && !S.gate), 'book', '骑上大象，对着纸团一直往前走。');
    flow.hint(at(() => S.gate && !S.bridge), 'book', '大象在岸边喷气，青蛙在荷叶上等漂远。');
    flow.hint(at(() => game.checkpointIndex === 2 && !all('crab', 'chick')), 'book', '乱跑的那张纸，照住它就不动了。');
    flow.hint(at(() => all('crab', 'chick') && !S.drop[2]), 'book', '螃蟹剪线，雏鸟踩吊板，轮着来。');
    flow.hint(at(() => game.checkpointIndex === 3), 'book', '花苞先剪绑线，再飞到顶上踩开。');
    flow.hint(at(() => game.checkpointIndex === 4 && race.state === 'wait'), 'book', '要一只青蛙、一只螃蟹，都站到起点。');

    // 镜头
    const hint = (x, y, z, o) => game.cameraHint({ pos: [x, y, z], ...o });
    hint(0, YA, -3, { radius: 9, pitch: 0.52, dist: 9.5 }); hint(0, YA, -21, { radius: 9, pitch: 0.46, dist: 8.2 }); hint(0, YA, -33, { radius: 8, pitch: 0.36, dist: 10 }); hint(0, 0, -50, { radius: 10, pitch: 0.5, dist: 9.8 });
    for (const z of [-64, -76, -88, -99]) hint(0, 1, z, { radius: 10, pitch: 0.42, dist: 11 }); hint(0, 0, ZR + 2, { radius: 6, pitch: 0.42, dist: 7.4 }); for (const z of [-110, -122, -134, -142]) hint(0, 0, z, { radius: 9, pitch: 0.4, dist: 10 }); hint(0, 0, ZR - 150, { radius: 170, pitch: 0.34, dist: 9.2 });

    // ════════ 开场 ════════
    game.tool(0, D.scissors); game.tool(1, D.torchTool);
    flow.start([
      { from: [0, YA + 13, 20], to: [0, YA + 7, 13], look: [0, YA + 1, -14], lookTo: [0, YA + 2, -12], time: 3.6, say: ['book', '咦。这一页不是我的。', 2.2] },
      { from: [-1.2, YA + 2.3, -6.4], to: [0.6, YA + 2.0, -5.2], look: [0, YA + 0.5, 3], time: 3.2, say: ['tietie', '折纸。有人夹进来的。', 2] },
    ], () => { if (game.checkpointIndex > 0 || S.folded.frog) return; game.objective('铁铁按住“手电”照纸，布布剪虚线'); say('bubu', '上面有虚线！照着我就能剪！', 2.2); });

    // ════════ 调试：跳到某一步，前面的补成解开的样子 ════════
    const fin = (n) => sheets[n].finish(true), solve = {
      fold1: () => { fin('frog'); fin('elephant'); }, latch: () => openLatch(true), gate: () => { ball.p.set(0, -50, -30); gateDone(true); }, bridge: () => openBridge(true),
      fold2: () => { fin('crab'); fin('chick'); }, gorge: () => { for (const i of [0, 1, 2]) { cutPerch(i, true); dropBridge(i, true); } }, buds: () => { for (const i of [1, 2, 3]) openBud(i, true); } };
    const goto = (i) => {
      hush(); flow.ready = true; players.forEach((p) => zoo.off(p, false));
      if (i >= 1) { solve.fold1(); solve.gate(); } if (i >= 2) { solve.bridge(); enterB(true); } if (i >= 3) { solve.fold2(); solve.gorge(); for (const n of ['frog', 'elephant']) zoo.all[n].vis = false; enterC(true); } if (i >= 4) { solve.buds(); enterD(true); }
      game.warp(i); const on = { 1: ['frog', 'elephant'], 3: ['chick', 'crab'], 4: ['chick', 'crab'] }[i]; if (on) on.forEach((n, k) => { zoo.all[n].pos.copy(players[k].pos); zoo.ride(players[k], zoo.all[n], true); });
      game.objective(['铁铁按住“手电”照纸，布布剪虚线', '大象按住“喷气”吹荷叶，青蛙站上去', '铁铁按住“手电”照，布布用“剪刀”剪', '冲到花苞：螃蟹剪绑线，雏鸟踩开叶子', '雏鸟上的人换骑青蛙，两人站到起点'][i]);
    };
    game.x5a = { goto, solve, S, zoo, bridgesDown: (i) => bridges[i].col.enabled, race, D, sheets, raft, buds, perches, cps, flow, dry, fly: DEFS };
  },
};

