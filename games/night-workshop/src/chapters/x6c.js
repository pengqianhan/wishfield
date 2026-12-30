// x6c《雨水滑道》：去跳板的路塌了，从雨水槽滑过去。两条并排的槽，你拨的闸门开的是对方的路。
// ── 沿路弧长 s ──（各段起点见 x6c-track.js 的 MARK）
// 认识：左右倾、跳 → 闸门：拨片在你这边，闸门在他那边 → 风扇推、纸伞挡 → 大水池漩涡
// → 反转：坐同一片瓦，布布只管左、铁铁只管右 → 各回各槽全速 → 大跳台，飞到信箱旁
import * as THREE from 'three';
import { createKit, G, Kit, V, PI, TAU, clamp, lerp, damp, rng, waterSheet, puffs, canvasTex, HAND } from './x6a-kit.js';
import { buildPath, buildTrack, lane, prof, pos as laneAt, frame, newFrame, heading, yawAt, curve, slopeAt, bankAt, LEN, MARK, CHUNK } from './x6c-track.js';

const NIGHT = {
  background: '#0c1524', fog: ['#434d61', 50, 270], hemi: ['#8ea8da', '#5a4230', 1.15],
  sun: { color: '#a9bff0', intensity: 3.0, dir: [0.35, 0.9, 0.5] }, exposure: 1.3,
  bloom: { strength: 0.65, threshold: 1 }, dof: { focusRange: 16, strength: 0.42 }, vignette: 0.3, tint: '#fff8f0', env: 0.8,
};
const LIP = MARK.lip, R0 = rng(5);

// ==================== 关卡内容：每样东西放在哪 ====================
const L = { gaps: [], rocks: [], dams: [], links: [], falls: [], lids: [], boats: [] };
{
  const boats = (l, s, n, u0 = 0, u1 = u0, h = 0) => { for (let i = 0; i < n; i++) { const k = n > 1 ? i / (n - 1) : 0; L.boats.push({ l, s: s + i * 3.2, u: lerp(u0, u1, k), h: h ? Math.sin(k * PI) * h : 0 }); } };
  const rock = (l, s, u, r = 0.55) => L.rocks.push({ l, s, u, r }), dam = (l, s) => L.dams.push({ l, s }), gap = (l, a, b) => L.gaps.push({ lane: l, a, b }), fall = (l, s) => L.falls.push({ l, s });
  const link = (from, s, side, d = 42) => L.links.push({ from, s, u: side * 1.15, gs: s + d }); // from 这条槽里的拨片，开另一条槽的闸门
  const lid = (l, s, u = 0, v = 4) => L.lids.push({ l, s, u, v });
  const T = MARK.gates, C = MARK.tools, P = MARK.pool, E = MARK.tile, F = MARK.fast;
  // 认识
  for (const l of [0, 1]) { boats(l, 46, 6, 0, l ? 1 : -1); boats(l, 74, 6, l ? 1 : -1, l ? -1 : 1); rock(l, 118, l ? 0.8 : -0.8); boats(l, 112, 5, l ? -1 : 1); rock(l, 152, l ? -0.8 : 0.8); boats(l, 147, 4, l ? 1 : -1); dam(l, 200); boats(l, 194, 5, 0, 0, 2); }
  dam(0, 246); dam(1, 256); rock(0, 282, 0, 0.45); rock(1, 292, 0, 0.45); boats(0, 276, 5, 1.1); boats(1, 286, 5, -1.1);
  // 闸门
  link(0, T + 24, 1, 46); boats(0, T + 12, 5, 0, 1.1); link(1, T + 104, -1, 44); boats(1, T + 92, 5, 0, -1.1); dam(0, T + 126); link(0, T + 176, -1, 42); link(1, T + 176, 1, 42); boats(0, T + 164, 5, 0, -1.1); boats(1, T + 164, 5, 0, 1.1);
  dam(0, T + 256); dam(1, T + 256); link(1, T + 292, 1, 40); link(0, T + 316, 1, 40); rock(0, T + 298, 0.8); rock(1, T + 322, -0.8); link(0, T + 396, -1, 38); link(1, T + 396, -1, 38); rock(1, T + 384, 0.8); rock(0, T + 384, 0.85); boats(0, T + 450, 6, -1, 1); boats(1, T + 450, 6, 1, -1); link(1, T + 494, -1, 40); link(0, T + 506, -1, 40); dam(1, T + 548);
  // 风扇和伞
  fall(0, C + 46); fall(1, C + 46); fall(1, C + 78); fall(0, C + 84); gap(0, C + 128, C + 146); boats(0, C + 124, 7, 0, 0, 3); rock(1, C + 132, 0.8); fall(1, C + 152); gap(1, C + 194, C + 210); boats(1, C + 191, 6, 0, 0, 2.8); rock(0, C + 200, -0.8); link(0, C + 226, 1, 42); link(1, C + 226, -1, 42);
  fall(0, C + 296); fall(1, C + 296); gap(2, C + 330, C + 341); boats(0, C + 328, 5, 0, 0, 2.2); boats(1, C + 328, 5, 0, 0, 2.2); rock(0, C + 372, 0.8); rock(1, C + 372, -0.8); gap(0, C + 398, C + 417); fall(1, C + 404); boats(0, C + 395, 7, 0, 0, 3);
  // 水池：漩涡在正中，桶盖逆着水漂过来
  boats(0, P + 24, 7, -4.6, -3.4); boats(1, P + 24, 7, 4.6, 3.4); for (const [s, u] of [[70, -3.6], [92, 2.6], [112, 0], [176, -4.2], [196, 3.8], [214, -1], [232, 2]]) lid(2, P + s, u, 3.5); boats(0, P + 126, 9, -5.2); boats(1, P + 126, 9, 5.2); rock(2, P + 50, 0, 1.1); rock(2, P + 208, 5, 0.9); rock(2, P + 208, -5, 0.9);
  // 同一片瓦
  boats(2, E + 30, 7, 0, -1.2); boats(2, E + 58, 7, -1.2, 1.2); rock(2, E + 96, -1.1, 0.8); boats(2, E + 90, 5, 1.1); rock(2, E + 134, 1.1, 0.8); boats(2, E + 128, 5, -1.1); dam(2, E + 178); boats(2, E + 171, 6, 0, 0, 2.4); rock(2, E + 214, -1.1, 0.8); rock(2, E + 238, 1.1, 0.8); gap(2, E + 282, E + 294); boats(2, E + 280, 5, 0, 0, 2.6); lid(2, E + 344, 0, 4); boats(2, E + 340, 6, 1.4); dam(2, E + 392); rock(2, E + 428, 1.1, 0.8); rock(2, E + 448, -1.1, 0.8); boats(2, E + 422, 9, -1.2, 1.2); gap(2, E + 492, E + 503); boats(2, E + 490, 5, 0, 0, 2.6);
  // 全速
  boats(0, F + 26, 6, 0, 1); boats(1, F + 26, 6, 0, -1); link(0, F + 56, 1, 48); link(1, F + 56, -1, 48); dam(0, F + 128); dam(1, F + 128); fall(0, F + 162); fall(1, F + 162); gap(0, F + 196, F + 217); gap(1, F + 206, F + 222); boats(0, F + 193, 7, 0, 0, 3.2); boats(1, F + 203, 6, 0, 0, 3); link(1, F + 250, 1, 46); link(0, F + 262, -1, 46); rock(0, F + 328, 0.8); rock(1, F + 334, -0.8); boats(0, F + 322, 5, -1); boats(1, F + 328, 5, 1);
  gap(2, F + 366, F + 378); boats(0, F + 363, 6, 0, 0, 2.6); boats(1, F + 363, 6, 0, 0, 2.6); for (const l of [0, 1]) boats(l, MARK.ramp + 20, 34, 0);
}
const inGap = (l, s, pad = 0) => L.gaps.find((g) => (g.lane === l || g.lane === 2) && s > g.a - pad && s < g.b + pad);

function build(game) {
  const Y0 = 236; buildPath(Y0);
  const K = createKit(game, 'x6c', { mood: NIGHT, storm: 0.35 }), { S, M, mat, bubu, tie, players, sfx, FX, say, set, tools, fx, audio, scene } = K;
  Object.assign(S, { boats: 0, opened: 0, bumps: 0, falls: 0, on: false, tile: false, fly: 0 }); set.town.visible = false; tools.muteFan = true; tools.calm = 0;
  game.setPath([[0, Y0 + 2, 12], [0, Y0 + 2, 6], [0, Y0, 0], [0, Y0, -20]]);
  const f0 = newFrame(), START = [0, MARK.gates, MARK.tools, MARK.pool, MARK.tile, MARK.fast]; START.forEach((s, i) => { frame(Math.max(s, 6), f0); K.checkpoint({ pos: f0.p.toArray(), spawns: !i ? [[-0.8, Y0 + 1.7, 8], [1.4, Y0 + 1.7, 8]] : [f0.p.clone().addScaledVector(f0.r, -2.6).add(V(0, 0.4, 0)).toArray(), f0.p.clone().addScaledVector(f0.r, 2.6).add(V(0, 0.4, 0)).toArray()], killY: -9999 }); });
  K.solid([0, Y0 + 0.6, 11.4], [16, 2, 13.6]); // 起点的屋顶
  const groups = buildTrack(K, L.gaps);

  // ==================== 小镇：沿路两边低处的房子 ====================
  { const list = [], d = new THREE.Object3D(), c = new THREE.Color(), r = rng(19); for (let s = -120; s < LEN + 260; s += 27) { const q = clamp(s, 0, LEN - 2); frame(q, f0); const h = heading(q), over = s - q; for (const e of [-1, 1]) for (let k = 0; k < 3; k++) { const x = e * (36 + k * 32 + r(-7, 7)); list.push([f0.p.x + Math.cos(h) * x - Math.sin(h) * over, f0.p.y - 66 - k * 2, f0.p.z - Math.sin(h) * x - Math.cos(h) * over, r(14, 24), r(24, 44), r(16, 26), h + r(-0.15, 0.15)]); } }
    const t = new THREE.InstancedMesh(set.town.geometry, set.town.material, list.length); t.frustumCulled = false; list.forEach(([x, y, z, w, hh, dd, ry], i) => { d.position.set(x, y, z); d.rotation.set(0, ry, 0); d.scale.set(w, hh, dd); d.updateMatrix(); t.setMatrixAt(i, d.matrix); const k = r(0.28, 0.6); t.setColorAt(i, c.setRGB(k * r(0.8, 1), k, k * r(1.1, 1.35))); }); scene.add(t); }

  // ==================== 槽里的东西 ====================
  const O = new THREE.Object3D(), fr = newFrame(), P = V(), BM = new THREE.Matrix4();
  // 把 O 摆到槽里：沿路坐标系，ry 绕上方向转
  const place = (l, s, u, h, { sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0 } = {}) => { const i = l === 1 ? 1 : 0; laneAt(i, s, u, h, P); frame(s, fr); BM.makeBasis(fr.r, fr.u, fr.t.clone().negate()); O.position.copy(P); O.quaternion.setFromRotationMatrix(BM).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz))); O.scale.set(sx, sy, sz); O.updateMatrix(); return O.matrix; };
  const merged = (fn) => { const g = new THREE.Group(), b = new set.Bag(g); fn(b); b.flush(); return g.children.map((m) => [m.geometry, m.material]); };
  const inst = (parts, n, o = {}) => parts.map(([geo, m]) => { const im = new THREE.InstancedMesh(geo, m, n); im.frustumCulled = false; im.castShadow = o.cast !== false; im.receiveShadow = true; scene.add(im); return im; });
  const put = (ims, i, m) => { for (const im of ims) { im.setMatrixAt(i, m); im.instanceMatrix.needsUpdate = true; } }, HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
  const plain = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });

  // 碎瓦：陶红的碎片和半块砖
  const rockI = inst(merged((b) => { const r = rng(8); for (let i = 0; i < 7; i++) b.add('clay', G.box(r(0.5, 0.9), r(0.12, 0.22), r(0.5, 0.9), 0.05), [r(-0.4, 0.4), 0.12 + i * 0.12, r(-0.4, 0.4)], [r(-0.7, 0.7), r(0, 3), r(-0.7, 0.7)], 1, 0.4); b.add(plain(0xf0b48c, { emissive: 0x5a2410, emissiveIntensity: 0.7 }), G.box(0.95, 0.42, 0.5, 0.06), [0, 0.8, 0.1], [0.3, 0.5, 0.25]); }), L.rocks.length);
  // 落叶堆
  const leafG = (() => { const s = new THREE.Shape(); s.moveTo(0, -0.22); s.quadraticCurveTo(0.2, -0.05, 0, 0.26); s.quadraticCurveTo(-0.2, -0.05, 0, -0.22); return new THREE.ShapeGeometry(s, 4); })();
  const damI = inst(merged((b) => { const r = rng(4), a = plain(0xe08a2c, { side: THREE.DoubleSide, emissive: 0x4a2004, emissiveIntensity: 0.8 }), c = plain(0xc8481e, { side: THREE.DoubleSide, emissive: 0x3a1004, emissiveIntensity: 0.7 }); for (let i = 0; i < 70; i++) { const x = r(-1.25, 1.25); b.add(i % 3 ? a : c, leafG, [x, 0.18 + r(0, 0.62) + 0.5 * (x / 1.4) ** 2, r(-0.4, 0.4)], [r(-1.2, 1.2), r(0, 6), r(0, 6)], r(1, 1.7), 0); } for (let i = 0; i < 4; i++) b.add('beam', G.cyl(0.05, 0.07, 2.6, 7), [0, 0.35 + i * 0.13, r(-0.25, 0.25)], [r(-0.2, 0.2), 0, PI / 2 + r(-0.15, 0.15)]); }), L.dams.length);
  // 桶盖
  const lidI = inst(merged((b) => { b.add('tin', G.lathe([[0, 0.34], [0.5, 0.3], [0.92, 0.12], [1.05, 0.1], [1.08, 0], [0.98, 0], [0.9, 0.04], [0, 0.2]], 30)).add('iron', G.tor(0.24, 0.05, 7, 16, PI), [0, 0.32, 0]).add(plain(0xff8a3a, { emissive: 0xff5a1c, emissiveIntensity: 0.9 }), G.tor(1.0, 0.045, 6, 34), [0, 0.13, 0], [PI / 2, 0, 0]); }), L.lids.length);
  // 纸船
  const boatG = (() => { const p = [[-0.5, 0.3, 0], [0.5, 0.3, 0], [0, 0, 0.16], [0, 0, -0.16], [0, 0.5, 0], [-0.26, 0.08, 0], [0.26, 0.08, 0]], t = [[0, 2, 4], [2, 1, 4], [0, 4, 3], [3, 4, 1], [0, 2, 5], [1, 6, 2], [0, 5, 3], [1, 3, 6]], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t.flatMap((q) => q.flatMap((i) => p[i])), 3)); g.computeVertexNormals(); return g; })();
  const boatI = new THREE.InstancedMesh(boatG, new THREE.MeshStandardMaterial({ color: 0xfff4dc, emissive: 0xffc870, emissiveIntensity: 0.75, side: THREE.DoubleSide, roughness: 0.7, flatShading: true }), L.boats.length); boatI.frustumCulled = false; scene.add(boatI);
  // 拨片：颜色是“要帮的那个人”的颜色；旁边一串小灯一直连到对方的闸门
  const COL = [new THREE.Color(1.0, 0.45, 0.12), new THREE.Color(0.12, 0.85, 0.72)], padM = COL.map((c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.9, roughness: 0.4 }));
  const arrowT = canvasTex(128, 128, (c) => { c.fillStyle = '#fff'; c.font = `bold 96px ${HAND}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('拨', 64, 70); });
  const levers = L.links.map((k) => { const g = new THREE.Group(), arm = new THREE.Group(), to = 1 - k.from; g.add(arm); const kt = new Kit(mat); kt.add(G.cyl(0.07, 0.07, 1.5, 8), 'steelDark', [0, 0.75, 0]).add(G.cyl(0.72, 0.72, 0.14, 30), padM[to], [0, 1.5, 0], [PI / 2, 0, 0]).add(G.tor(0.74, 0.08, 8, 30), 'brass', [0, 1.5, 0]); kt.build(arm, { cast: false }); const f = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), new THREE.MeshBasicMaterial({ map: arrowT, transparent: true, color: 0xffffff })); f.position.set(0, 1.5, 0.09); arm.add(f); place(k.from, k.s, k.u, 0); g.position.copy(O.position); g.quaternion.copy(O.quaternion); g.visible = false; scene.add(g); return { ...k, to, g, arm, on: false, t: 0, passed: false }; });
  const gates = levers.map((k) => { const g = new THREE.Group(), plate = new THREE.Group(); g.add(plate); let kt = new Kit(mat); for (const e of [-1, 1]) kt.add(G.box(0.24, 4.6, 0.34, 0.05), M.iron, [e * 1.78, 2.2, 0]); kt.add(G.box(3.9, 0.3, 0.4, 0.06), M.iron, [0, 4.45, 0]).add(G.tor(0.42, 0.07, 8, 24), 'brass', [0, 4.95, 0]).add(G.sph(0.16, 10, 8), padM[k.to], [-1.78, 4.7, 0]).add(G.sph(0.16, 10, 8), padM[k.to], [1.78, 4.7, 0]); kt.build(g, { cast: false }); kt = new Kit(mat); kt.add(G.box(3.2, 2.5, 0.16, 0.05), M.rust, [0, 1.35, 0]).add(G.box(3.24, 0.3, 0.2, 0.04), padM[k.to], [0, 2.3, 0]).add(G.box(3.24, 0.3, 0.2, 0.04), padM[k.to], [0, 1.1, 0]); for (const x of [-1.2, 0, 1.2]) kt.add(G.box(0.14, 2.4, 0.24, 0.03), M.iron, [x, 1.35, 0]); kt.build(plate); place(k.to, k.gs, 0, 0); g.position.copy(O.position); g.quaternion.copy(O.quaternion); g.visible = false; scene.add(g); return { l: k.to, s: k.gs, g, plate, open: 0, ok: false, hit: false, k }; });
  const DOTS = 12, dots = new THREE.InstancedMesh(G.sph(0.13, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), levers.length * DOTS); dots.frustumCulled = false; scene.add(dots); levers.forEach((k, i) => { for (let j = 0; j < DOTS; j++) { const q = (j + 0.5) / DOTS, s = lerp(k.s, k.gs, q), a = lane(k.from, s), b = lane(k.to, s); frame(s, fr); const x = lerp(a.c + (k.from ? -1 : 1) * (a.w + 0.16), b.c + (k.to ? -1 : 1) * (b.w + 0.16), q); O.position.copy(fr.p).addScaledVector(fr.r, x).addScaledVector(fr.u, a.d + a.dy + 0.34); O.quaternion.identity(); O.scale.setScalar(1); O.updateMatrix(); dots.setMatrixAt(i * DOTS + j, O.matrix); dots.setColorAt(i * DOTS + j, COL[k.to]); } });
  // 从头顶破管子里浇下来的水帘
  const falls = L.falls.map((f) => { const w = waterSheet(3.3, 6.6), g = new THREE.Group(); w.position.y = 6.5; g.add(w); const kt = new Kit(mat); kt.add(G.box(4, 0.34, 1.0, 0.1), M.tin, [0, 6.75, -0.1]).add(G.cyl(0.36, 0.36, 5, 14), M.tin, [f.l ? 3.4 : -3.4, 6.9, -0.1], [0, 0, PI / 2]).add(G.tor(0.4, 0.08, 6, 18), M.iron, [f.l ? 1.8 : -1.8, 6.9, -0.1], [0, PI / 2, 0]); kt.build(g, { cast: false }); place(f.l, f.s, 0, 0); g.position.copy(O.position); g.quaternion.copy(O.quaternion); g.visible = false; scene.add(g); return { ...f, g, w }; });
  // 断口前的警示旗、断口的破边
  const flagT = canvasTex(64, 64, (c) => { c.fillStyle = '#f2ead6'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#d63a1e'; for (let i = -2; i < 4; i++) { c.beginPath(); c.moveTo(i * 26, 64); c.lineTo(i * 26 + 13, 64); c.lineTo(i * 26 + 45, 0); c.lineTo(i * 26 + 32, 0); c.fill(); } }), flagM = new THREE.MeshStandardMaterial({ map: flagT, side: THREE.DoubleSide, roughness: 0.8, emissive: 0xffffff, emissiveMap: flagT, emissiveIntensity: 0.35 });
  const flagged = L.gaps.flatMap((g) => (g.lane === 2 && lane(0, g.a).both ? [[0, g]] : g.lane === 2 ? [[0, g], [1, g]] : [[g.lane, g]])), flagI = inst(merged((b) => b.add('iron', G.cyl(0.05, 0.06, 2.1, 8), [0, 1.05, 0]).add('brass', G.sph(0.09, 8, 6), [0, 2.13, 0]).add(flagM, new THREE.PlaneGeometry(0.8, 0.5), [0.4, 1.75, 0], undefined, 1, 0)), flagged.length * 2, { cast: false });
  flagged.forEach(([l, g], i) => { for (const e of [0, 1]) { const w = lane(l, g.a).w + 0.35; put(flagI, i * 2 + e, !lane(l, g.a).both && e !== l ? HIDE : place(l, g.a - 0.6, (e ? 1 : -1) * w, 0.2, { ry: e ? 0 : PI })); } });
  { const rim = inst(merged((b) => { for (let i = 0; i < 7; i++) { const u = (i - 3) / 3 * 1.4, t = new THREE.Shape([new THREE.Vector2(-0.26, 0), new THREE.Vector2(0.26, 0), new THREE.Vector2((i % 2 ? 0.2 : -0.12), -0.5 - (i % 3) * 0.22)]); b.add('ventTin', new THREE.ShapeGeometry(t), [u, 1.15 * Math.pow(Math.abs(u) / 1.5, 2.2), 0], [-PI / 2 + 0.5, 0, 0], 1, 0.2); } }), flagged.length * 2, { cast: false }); flagged.forEach(([l, g], i) => { const w = lane(l, g.a).w / 1.5; put(rim, i * 2, place(l, g.a, 0, 0, { sx: w })); put(rim, i * 2 + 1, place(l, g.b, 0, 0, { sx: w, ry: PI })); }); }
  // 漩涡：水池中间的下水口
  const WH = { s: MARK.pool + 144, u: 0, r: 5.2 }, whirl = (() => { const u = { uT: { value: 0 } }, m = new THREE.Mesh(new THREE.CircleGeometry(WH.r, 60), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec2 vP; uniform float uT; void main(){ float r=length(vP)/${WH.r.toFixed(1)}, a=atan(vP.y,vP.x); float s=sin(a*3.+log(r+.04)*9.+uT*7.)*.5+.5, f=sin(a*7.+log(r+.03)*15.+uT*11.)*.5+.5; float foam=smoothstep(.55,.95,s*.7+f*.35); vec3 c=mix(vec3(.05,.13,.19),vec3(.72,.87,.95),foam); c=mix(vec3(.004,.008,.014),c,smoothstep(.08,.24,r)); gl_FragColor=vec4(c,smoothstep(1.,.72,r)*(.55+.45*foam+.6*smoothstep(.35,.1,r))); }` })); place(2, WH.s, 0, 0.09); m.position.copy(O.position); m.quaternion.copy(O.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-PI / 2, 0, 0))); m.renderOrder = 2; m.userData.u = u; scene.add(m); return m; })();
  // 坐的瓦片：每人一片小的；反转段共用一片大的
  const sledM = M.tile, sled = [0, 1].map(() => { const m = new THREE.Mesh(set.tileRoof(1.15, 1.5, { cw: 1.15, rh: 1.5, amp: 0.2 }), sledM); m.castShadow = true; scene.add(m); return m; }), big = new THREE.Mesh(set.tileRoof(2.7, 2.4, { cw: 1.35, rh: 1.2, amp: 0.18 }), sledM); big.castShadow = true; big.visible = false; scene.add(big);

  // ==================== 起点、终点的屋顶 ====================
  const YS = Y0, endF = newFrame(); frame(LIP, endF); const END = V(endF.p.x, endF.p.y - 13, endF.p.z - 74), endG = K.group(() => camS > LIP - 330);
  { const b = K.group(() => camS < 120); set.deck(b, YS + 1.6, -8, 8, 18, 4.5, { h: 24, solid: false }); set.chimney(b, 6, YS + 1.6, 13, { w: 2.4, d: 2.4, h: 4.6, solid: false }); set.slope(b, -8.2, YS + 1.7, 11, 14, 12); for (let i = 0; i < 5; i++) b.add('beam', G.box(2.6, 0.24, 0.7, 0.05), [0.4 + Math.sin(i * 3) * 0.3, YS + 1.2 - i * i * 0.34, 3.6 - i * 0.7], [0.2 + i * 0.2, i * 0.3, (i % 2 ? 1 : -1) * 0.16 * i]); for (const x of [-1.5, 2.2]) b.add('beam', G.box(0.3, 3, 0.3, 0.05), [x, YS + 3, 4.6]).add('iron', G.cyl(0.05, 0.05, 2.4, 6), [x, YS + 3.2, 3.6], [0.9, 0, 0.2]); // 塌掉的木栈道
    const sg = b.at([-3.6, YS + 1.6, 6.2], [0, 0.35, 0]); sg.add('beam', G.box(0.24, 3, 0.24, 0.05), [0, 1.5, 0]).add('trim', G.box(2.9, 1.1, 0.16, 0.05), [0.3, 2.7, 0.1]); b.flush({ cast: ['beam', 'trim', 'brick', 'lead'] });
    const t = canvasTex(320, 110, (c) => { c.fillStyle = '#d9dcd2'; c.fillRect(0, 0, 320, 110); c.fillStyle = '#9c2f1c'; c.font = `bold 58px ${HAND}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('跳板 → 塌了', 160, 58); }), p = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.98), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 })); p.position.set(-3.6 + 0.3 * Math.cos(0.35) + 0.19 * Math.sin(0.35), YS + 4.3, 6.2 + 0.19 * Math.cos(0.35) - 0.3 * Math.sin(0.35)); p.rotation.y = 0.35; scene.add(p); K.show(p, () => camS < 120); }
  { const b = endG, E = END; set.deck(b, E.y, E.x - 9, E.x + 9, E.z + 13, E.z - 12, { h: 30, solid: false }); set.slope(b, E.x - 9.2, E.y + 0.1, E.z + 0.5, 25, 13); set.chimney(b, E.x + 6.8, E.y, E.z - 5, { w: 2.6, d: 2.6, h: 4.2, solid: false }); b.add('trim', G.box(0.7, 1.1, 25, 0.1), [E.x + 8.7, E.y + 0.55, E.z + 0.5]).add('lead', G.box(1, 0.16, 25.2, 0.06), [E.x + 8.7, E.y + 1.16, E.z + 0.5]);
    b.add('iron', G.box(3, 0.3, 5, 0.08), [E.x, E.y - 0.07, E.z - 14.4]).add('iron', G.box(0.2, 0.9, 5, 0.05), [E.x - 1.5, E.y + 0.5, E.z - 14.4]).add('iron', G.box(0.2, 0.9, 5, 0.05), [E.x + 1.5, E.y + 0.5, E.z - 14.4]); // 跳板
    const k = b.at([E.x - 6.8, E.y, E.z - 0.5], [0, 0.9, 0]); k.add('wood', G.cyl(0.14, 0.14, 2.2, 10), [0, 1.1, 0]).add(mat('paintRed'), G.box(1.4, 1.1, 2, 0.2), [0, 2.6, 0]).add(mat('paintRed'), G.cyl(0.7, 0.7, 2, 24), [0, 3.1, 0], [PI / 2, 0, 0]).add('iron', G.box(0.9, 0.12, 0.1, 0.02), [0, 2.9, 1.02]).add('brass', G.box(0.1, 0.8, 0.3, 0.03), [0.8, 3.3, 0.4]); // 信箱
    // 排水口：滑道尽头的大漏斗嘴
    const m = b.at([endF.p.x, endF.p.y - 3, endF.p.z]); for (const e of [-1, 1]) m.add('iron', G.tor(1.66, 0.12, 8, 22, PI), [e * 2.1, 1.1, 0.1], [0, 0, PI]).add('brass', G.sph(0.2, 10, 8), [e * 2.1 - 1.66, 1.2, 0.1]).add('brass', G.sph(0.2, 10, 8), [e * 2.1 + 1.66, 1.2, 0.1]); b.flush({ cast: ['trim', 'brick', 'iron', 'lead'] }); }
  const btn = (l, s, u, h) => { laneAt(l === 1 ? 1 : 0, s, u, h, P); return game.collect({ pos: P.toArray() }); };
  btn(0, 172, -1.2, 0.9); btn(1, MARK.gates + 236, 1.2, 0.9); btn(0, MARK.tools + 137, 0, 3.7); btn(2, MARK.pool + 144, -3.1, 0.7); btn(2, MARK.tile + 288, 0, 3.1); btn(1, MARK.fast + 214, 0, 3.6);
  // 没用的互动：水池边的洗澡鸭子，碰一下会叫
  const duck = new THREE.Group(); if (game.assets.has('rubber_duck_toy')) { const m = game.assets.make('rubber_duck_toy'); m.scale.multiplyScalar(0.42); duck.add(m); } else { const kt = new Kit(mat); kt.add(G.sph(1, 20, 14), 'paintYellow', [0, 0.8, 0], [0, 0, 0], [1, 0.8, 1.25]).add(G.sph(0.6, 18, 12), 'paintYellow', [0, 1.9, 0.6]).add(G.cone(0.22, 0.5, 12), 'paintRed', [0, 1.85, 1.3], [PI / 2, 0, 0]); kt.build(duck); } scene.add(duck); const DK = { s: MARK.pool + 88, u: -4.9, t: 0, n: 0 };

  // ==================== 滑行 ====================
  const q = [0, 1].map((i) => ({ i, s: 4, u: 0, du: 0, h: 0, vh: 0, v: 9, air: 0, coy: 0, buf: 0, jumps: 0, dash: 0, dcd: 0, stun: 0, out: 0, inv: 0, spin: 0, fuel: 0.5, fails: {}, blend: 1, from: V(), roll: 0, lv: 0, wet: 0, fanned: 0 })), tileQ = { l: 0, r: 0 };
  let camS = 0; const spray = puffs(120, { color: 0xbfd6e6 }); scene.add(spray); let sprayI = 0; const sprayL = Array.from({ length: 120 }, () => ({ t: 9, p: V(), v: V(), s: 1 }));
  const mist = (p, v, s) => { const o = sprayL[sprayI = (sprayI + 1) % 120]; o.t = 0; o.p.copy(p); o.v.copy(v); o.s = s; };
  const baseV = (s) => (s < 60 ? lerp(8, 14.5, clamp(s / 60, 0, 1)) : s < MARK.gates ? 15 : s < MARK.tools ? 16.5 : s < MARK.pool ? 17 : s < MARK.tile - 30 ? 13.5 : s < MARK.fast ? 18 : s < MARK.ramp ? 21.5 : 27);
  const covered = (o) => bubu.alive && q[0].out <= 0 && bubu.input.abilityDown && (o.i === 0 || Math.abs(q[0].s - q[1].s) < 8);
  const seat = (o) => (S.tile ? (o.i ? 0.62 : -0.62) : 0);
  const W1 = V(), W2 = V(), sf = newFrame();
  const riders = q.map((o) => (p) => {
    const ref = S.tile ? q[0] : o; laneAt(o.i, ref.s, ref.u + seat(o), ref.h + 0.12 + (S.tile ? 0.1 : 0), W1); if (o.blend < 1) { const k = o.blend * o.blend * (3 - 2 * o.blend); W1.lerpVectors(o.from, W1, k); W1.y += Math.sin(k * PI) * 1.6; } p.pos.copy(W1);
    frame(ref.s, sf); const ya = yawAt(ref.s); p.yaw = ya - clamp(ref.du * 0.05, -0.5, 0.5) + o.spin; p.vel.copy(sf.t).multiplyScalar(ref.v * 0.2); const rt = p.avatar.root; rt.rotation.order = 'YXZ'; rt.rotation.x = Math.atan(slopeAt(ref.s)) * (ref.h > 0.2 ? 0.2 : 1); rt.rotation.z = -o.roll;
  });
  function mount(s0) {
    S.on = true; S.tile = false; S.fly = 0; players.forEach((p, i) => { if (!p.alive) p.reset(game.spawnPoint(p.id)); p.stopTool(); p.gliding = null; p.rider = riders[i]; Object.assign(q[i], { s: s0 + (i ? 0 : 1), u: 0, du: 0, h: s0 > 5 ? 1.5 : 1.2, vh: 0, v: baseV(s0) * 0.7, stun: 0, out: 0, inv: 2, spin: 0, dash: 0, fails: {}, blend: 1 }); });
    for (const k of levers) { k.on = false; k.passed = false; k.t = 0; } for (const g of gates) { g.ok = g.s < s0; g.hit = false; g.open = g.ok ? 1 : 0; } L.rocks.forEach((o) => (o.hit = false)); L.dams.forEach((o) => (o.hit = false)); L.lids.forEach((o) => { o.p = o.s; o.hit = false; }); L.boats.forEach((b) => (b.got = false)); big.visible = false; redraw = true; camYaw = yawAt(s0); camS = s0; camH = 0;
    if (s0 >= MARK.tile) joinTile(true); game.shareView(view); audio.intensity?.(0.6);
  }
  let redraw = true, camYaw = PI, camH = 0, camU = 0;
  // 低机位追尾：贴着两人身后，速度越快视角越宽
  const view = { yaw: PI, update(c, dt) {
    if (S.fly) return flyCam(c, dt); const a = q[0].out > 0 ? q[1] : q[0], b = S.tile || q[1].out > 0 ? a : q[1], lead = Math.max(a.s, b.s), m = (a.s + b.s) / 2, v = (a.v + b.v) / 2; const ts = Math.max(lead - 6, m); camS = dt ? damp(camS, ts, 9, dt) + v * dt * 0.12 : ts; if (Math.abs(camS - ts) > 30) camS = ts;
    const wide = lane(0, camS).w > 3 ? 1 : 0, back = 7.3 - clamp((v - 14) * 0.08, 0, 0.8) + wide * 2 + Math.abs(a.s - b.s) * 0.16, up = 2.85 + wide * 1.5, side = S.tile ? q[0].u : (lane(0, a.s).c + a.u + lane(S.tile ? 0 : 1, b.s).c + b.u) / 2; camU = damp(camU, side, 4, dt); camH = damp(camH, Math.max(0, Math.max(a.h, b.h) - 1.5) * 0.45, 5, dt);
    frame(Math.max(camS - back, 0.2), fr); const dy = lane(0, camS).dy; c.position.copy(fr.p).addScaledVector(fr.r, camU * 0.45); c.position.y += up + dy + camH; if (camS - back < 0.2) c.position.z += back - camS; frame(camS + 9, fr); W2.copy(fr.p).addScaledVector(fr.r, camU * 0.3); W2.y += 0.5 + dy + camH * 0.6;
    const bank = bankAt(camS) * 0.55; c.up.set(Math.sin(heading(camS)) * 0 + fr.r.x * bank, 1, fr.r.z * bank); c.lookAt(W2); c.fov = damp(c.fov, 56 + clamp((v - 12) * 1.35, 0, 20), 3, dt || 1); view.yaw = yawAt(camS); if (game.shared) game.shared.yaw = view.yaw; c.userData.focus = 11;
  } };

  function hit(o, dmg, slow) { const p = players[o.i]; if (o.inv > 0) return false; o.inv = 1.3; o.stun = 0.35; o.v = Math.min(o.v, slow); S.bumps++; game.shake(0.4); K.buzz(140, o.i); if (S.tile) K.buzz(140, 1 - o.i); if (dmg && p.hp > 1 && !game.god) p.hurt(1); return true; }
  // 掉出去：搭档还在就回到他旁边；两人都掉了，从最近的弯道重来
  function drop(o, why) {
    if (o.out > 0) return; const p = players[o.i], m = q[1 - o.i]; S.falls++; laneAt(o.i, o.s, o.u, o.h, W1); FX('poof', W1); sfx('swing', W1, 1, 0.6); K.buzz(220, o.i); game.shake(0.35); const key = Math.round(o.s / 40); o.fails[key] = (o.fails[key] ?? 0) + 1;
    if (S.tile) { restart(o.fails[key] > 2 ? o.s + 26 : null); return; } o.out = 0.85; p.avatar.root.visible = false; if (S.falls === 1) say(o.i ? 'bubu' : 'tietie', o.i ? '铁铁？铁铁！……哦，在这儿。' : '布布掉线。正在重新连接。'); void why;
    if (m.out > 0) restart(o.fails[key] > 2 ? Math.max(o.s, m.s) + 28 : null);
  }
  const BENDS = []; for (let s = 6; s < LIP - 60; s += 62) { let t = s; while (inGap(0, t, 9) || inGap(1, t, 9)) t -= 4; BENDS.push(Math.max(t, 4)); }
  function restart(to) { const s = to ?? BENDS.filter((b) => b < Math.min(q[0].s, S.tile ? 1e9 : q[1].s) - 8).at(-1) ?? 6; for (const o of q) { Object.assign(o, { s: s + (o.i ? 0 : 1), u: 0, du: 0, h: 1.4, vh: 0, v: 12, out: 0, inv: 2, stun: 0, spin: 0 }); } camS = s; FX('poof', laneAt(0, s, 0, 0.6, W1)); sfx('respawn', W1); redraw = true; for (const g of gates) if (g.s > s && !g.ok) g.open = 0; for (const k of levers) if (k.s > s) { k.passed = false; if (k.on) { k.on = false; const g = gates[levers.indexOf(k)]; g.ok = false; g.open = 0; } } L.rocks.forEach((x) => { if (x.s > s) x.hit = false; }); L.dams.forEach((x) => { if (x.s > s) x.hit = false; }); L.lids.forEach((x) => { if (x.p > s - 5) { x.hit = false; x.p = x.s; } }); }
  function joinTile(instant) { if (S.tile) return; S.tile = true; const [a, b] = q; if (!instant) for (const o of q) { o.from.copy(players[o.i].pos); o.blend = 0; } a.s = instant ? a.s : (a.s + b.s) / 2; a.u = clamp((a.u + b.u) / 2, -1, 1); a.du = 0; a.h = Math.max(a.h, 0.2); a.out = b.out = 0; b.s = a.s; players[1].avatar.root.visible = players[0].avatar.root.visible = true; big.visible = true; if (!instant) { sfx('land', players[0].pos, 1, 0.8); K.buzz(80); } tileQ.l = tileQ.r = -9; }
  function splitTile() { S.tile = false; const a = q[0]; q.forEach((o) => { o.from.copy(players[o.i].pos); o.blend = 0; o.s = a.s; o.v = a.v; o.u = 0; o.du = 0; o.h = 1.2; o.vh = 5; o.inv = 1.2; }); big.visible = false; sfx('bossBreak', players[0].pos, 0.8); FX('dust', players[0].pos, 3); game.shake(0.6); K.buzz(200); say('tietie', '瓦片一分为二。公平。'); }

  function step(dt) {
    S.t = (S.t ?? 0) + dt; const [a, b] = q; if (!S.tile && Math.min(a.out > 0 ? 1e9 : a.s, b.out > 0 ? 1e9 : b.s) > MARK.tile - 34 && Math.max(a.s, b.s) < MARK.fast) joinTile(); if (S.tile && a.s > MARK.fast) splitTile();
    const bi = bubu.input, ti = tie.input; tie.aim = null;
    for (const o of q) {
      if (S.tile && o.i) { Object.assign(o, { s: a.s, u: a.u, v: a.v, h: a.h, du: a.du }); o.roll = a.roll; o.blend = Math.min(1, o.blend + dt * 2); continue; }
      const p = players[o.i], m = q[1 - o.i], inp = p.input; o.inv -= dt; o.stun -= dt; o.dcd -= dt; o.blend = Math.min(1, o.blend + dt * 2); o.wet = Math.max(0, o.wet - dt); o.spin *= Math.exp(-dt * 6);
      if (o.out > 0) { o.out -= dt; o.s = m.s; if (o.out <= 0) { let s = m.s - 0.5; const g = inGap(o.i, s, 3); if (g) s = g.b + 3; Object.assign(o, { s, u: 0, du: 0, h: 1.5, vh: 0, v: m.v, inv: 1.8, stun: 0 }); p.avatar.root.visible = true; laneAt(o.i, s, 0, 0.8, W1); FX('poof', W1); sfx('respawn', W1); } else { p.avatar.root.visible = false; continue; } }
      if (!p.alive) { o.v = damp(o.v, m.v, 3, dt); o.s += clamp(m.s - o.s, -6, 6) * dt * 2 + o.v * dt; o.h = 0.5; o.inv = 1.6; continue; }
      // 输入：同一片瓦时，布布只管左，铁铁只管右；跳要差不多同时按
      let x = inp.x, jump = inp.jump, hold = inp.jumpDown, dash = inp.dash, power = 1;
      if (S.tile) { x = Math.min(0, bi.x) + Math.max(0, ti.x); dash = bi.dash || ti.dash; hold = bi.jumpDown || ti.jumpDown; if (bi.jump) tileQ.l = S.t; if (ti.jump) tileQ.r = S.t; jump = bi.jump || ti.jump; const both = Math.abs(tileQ.l - tileQ.r) < 0.32; if (jump && both && a.h > 0 && !a.big) { a.big = true; a.vh = Math.max(a.vh, 0) + 5; S.sync = (S.sync ?? 0) + 1; sfx('doubleJump', bubu.pos); K.buzz(50); jump = false; } power = both ? 1.18 : 0.8; if (jump && !both && ((bi.x > 0.5 && ti.x < 0.3) || (ti.x < -0.5 && bi.x > -0.3))) void 0; }
      if (o.stun > 0 || game.cut) { x *= 0.3; jump = dash = false; }
      const l = lane(o.i, o.s), open = clamp((l.w - 2.4) / 2.4, 0, 1), air = o.h > 0.05, umb = bi.abilityDown && q[0].out <= 0, fan = ti.abilityDown && q[1].out <= 0;
      const cent = curve(o.s) * o.v * o.v * lerp(3.4, 0.7, open), A = lerp(78, 62, open) * (l.w > 1.8 && !open ? 1.25 : 1), k = air ? 0 : lerp(60, 2.2, open), c = air ? 3 : lerp(11, 5.4, open); o.du += (x * A * (air ? 0.42 : 1) - k * o.u - c * o.du + cent) * dt; o.u += o.du * dt; const lim = l.w * 0.96; if (Math.abs(o.u) > lim) { if (open && Math.abs(o.du) > 6) { sfx('land', p.pos, 0.4); K.buzz(30, o.i); } o.u = Math.sign(o.u) * lim; o.du *= -0.25; }
      // 速度：坡度给底速；风扇推搭档，纸伞拖慢自己；落后的会被水流带上来
      const mate = S.tile ? fan : o.i === 0 ? fan && Math.abs(a.s - b.s) < 14 : false, gave = o.i === 1 && fan && !S.tile; if (mate) { if (o.fanned <= 0) sfx('dash', p.pos, 0.5, 0.8); o.fanned = 0.3; } o.fanned -= dt;
      const drag = umb && (S.tile || o.i === 0) && !air, band = S.tile ? 0 : clamp((m.s - o.s) * 0.55, -4.5, 5) * (m.out > 0 ? 0 : 1); if (dash && o.dcd <= 0) { o.dash = 0.42; o.dcd = 1.1; o.du += x * 9; sfx('dash', p.pos); FX('dash', p.pos, sf.t); K.buzz(30, o.i); } o.dash -= dt;
      const want = o.stun > 0 ? 7 : baseV(o.s) + (mate ? 5.5 : 0) + (gave ? 1.5 : 0) - (drag ? 4.5 : 0) + band + (o.dash > 0 ? 9 : 0) + slopeAt(o.s) * 18 - 1.4; o.v += (want - o.v) * Math.min(1, dt * (o.dash > 0 ? 9 : want < o.v ? 2.2 : 1.9)); const s0 = o.s; o.s += o.v * dt;
      // 跳、断口、落地
      const gp = inGap(l.both ? 2 : o.i, o.s), solid = !gp; o.coy = !air && solid ? 0.12 : o.coy - dt; o.buf = jump ? 0.15 : o.buf - dt; if (!air && solid) { o.jumps = 0; o.fuel = 0.55; }
      if (o.buf > 0 && (o.coy > 0 || o.jumps < 2) && !(S.tile && o.jumps > 0 && o.coy <= 0)) { const second = o.coy <= 0; o.vh = (second ? 8.6 : 10.2) * power; o.h = Math.max(o.h, 0.06); o.jumps = second ? 2 : 1; o.buf = 0; o.coy = 0; a.big = power > 1; p.avatar.jump(second); if (S.tile) tie.avatar.jump(false); sfx(second ? 'doubleJump' : 'jump', p.pos); K.buzz(25, o.i); }
      if (o.h > 0.05 || !solid) {
        let g = o.vh > 0 ? (hold ? 25 : 40) : 33; o.vh -= g * dt; if (umb && o.vh < -2.6 && (o.i === 0 || S.tile)) o.vh = damp(o.vh, -2.6, 16, dt); if (fan && (o.i === 1 || S.tile) && o.fuel > 0 && o.vh < 3) { o.fuel -= dt; o.vh += 44 * dt; } o.h += o.vh * dt; o.air += dt;
        if (o.h <= 0) { if (solid && (o.h > -0.8 || s0 - (L.gaps.find((z) => z.b < o.s && z.b > o.s - 2)?.b ?? -99) > 2)) { const hard = clamp(-o.vh / 18, 0, 1); o.h = 0; o.vh = 0; if (o.air > 0.25) { p.avatar.land(hard); if (S.tile) tie.avatar.land(hard); sfx('splash', p.pos, 0.35 + hard * 0.5, 1.2); for (let i = 0; i < 6; i++) mist(p.pos, W1.set((Math.random() - 0.5) * 7, 2 + Math.random() * 3, 0).addScaledVector(sf.t, o.v * 0.6), 0.9); game.shake(0.08 + hard * 0.12); K.buzz(30 + hard * 60, o.i); } o.air = 0; } else if (solid && o.h > -3) { drop(o, 'edge'); continue; } if (o.h < -4.5) { drop(o, 'gap'); continue; } }
      } else { o.h = 0; o.vh = 0; o.air = 0; }
      things(o, p, l, s0, dt, umb); if (o.out > 0) continue;
      o.roll = damp(o.roll, clamp(o.du * 0.05, -0.55, 0.55) + Math.atan(l.d * 2.2 * Math.pow(Math.abs(o.u) / l.w, 1.2) / l.w) * -Math.sign(o.u) * (air ? 0.3 : 0.72) + bankAt(o.s) * -1, 10, dt);
      // 两边溅起的水花、摩擦声、手机的细震
      if (!air) { const n = o.v * dt * (1.1 + Math.abs(o.du) * 0.1); if (Math.random() < n) { const e = Math.random() < 0.5 ? -1 : 1; frame(o.s, sf); W1.copy(p.pos).addScaledVector(sf.r, e * 0.45).addScaledVector(sf.t, -0.5); W2.copy(sf.t).multiplyScalar(o.v * 0.72).addScaledVector(sf.r, e * (1.6 + Math.random() * 2) + o.du * 0.3); W2.y += 1.6 + Math.random() * 2.2; mist(W1, W2, 0.35 + Math.random() * 0.4); } if (Math.random() < dt * 5) game.vibrate(o.i, 12); if (o.i === 1 && Math.abs(o.u) > 1.05 && Math.random() < dt * 14) FX('sparks', p.pos, sf.t.clone().negate(), 3); }
    }
    if (S.tile) { const sgn = players[0].input; void sgn; }
    // 过关口：只看两人中靠后的那个
    const back = S.tile ? a.s : Math.min(a.out > 0 ? b.s : a.s, b.out > 0 ? a.s : b.s); START.forEach((s, i) => { if (i && back > s + 4) K.reach(i); });
    if (Math.max(a.s, b.s) > LIP - 1.5) S.fly = 0.001;
  }
  // 槽里的东西：碰、拨、捡
  function things(o, p, l, s0, dt, umb) {
    const mine = (x) => x === 2 || l.both || x === o.i, near = (s, d) => Math.abs(o.s - s) < d, half = S.tile ? 0.95 : 0.4;
    for (const r of L.rocks) { if (r.hit || !mine(r.l) || !near(r.s, 1.1) || Math.abs(o.u - r.u) > r.r + half || o.h > 1.0) continue; if (hit(o, 1, 8)) { r.hit = true; redraw = true; o.vh = 5; o.h = 0.1; o.du += Math.sign(o.u - r.u || 1) * 6; laneAt(o.i, r.s, r.u, 0.5, W1); FX('dust', W1, 3); FX('burst', W1, '#d08a60', 18); sfx('bossSnap', W1, 0.7, 1.2); } }
    for (const d of L.dams) { if (d.hit || !mine(d.l) || !(s0 < d.s + 0.6 && o.s > d.s - 0.9) || o.h > 0.72) continue; d.hit = true; redraw = true; laneAt(o.i, d.s, 0, 0.6, W1); FX('paper', W1, 26); FX('burst', W1, '#f0a040', 14); sfx('paperRip', W1, 0.8, 0.8); if (o.dash > 0) { sfx('win', W1, 0.25, 1.3); o.v += 2; } else { o.v = Math.min(o.v, 9); o.stun = 0.2; K.buzz(110, o.i); game.shake(0.22); if (!S.damTold) { S.damTold = 1; say(o.i ? 'tietie' : 'bubu', o.i ? '落叶。应该跳过去，或者冲过去。' : '呸呸呸！下次跳过去！'); } } }
    levers.forEach((k, i) => { if (k.passed || k.from !== o.i || l.both || o.s < k.s - 0.6 || s0 > k.s + 1.5) return; if (Math.abs(o.u - k.u) < 0.85 && o.h < 1.7) { k.passed = k.on = true; k.t = 0; S.opened++; const g = gates[i]; g.ok = true; sfx('lever', k.g.position); sfx('gateClang', k.g.position, 0.8); FX('burst', W1.copy(k.g.position).setY(k.g.position.y + 1.5), o.i ? '#ff9a4c' : '#58d8c8', 18); K.buzz(60, o.i); game.vibrate(1 - o.i, 40); if (S.opened === 1) say(o.i ? 'bubu' : 'tietie', o.i ? '门开了！你干的？' : '门开了。谢谢。记账上。'); } else if (o.s > k.s + 1.2) k.passed = true; });
    for (const g of gates) { if (g.ok || g.l !== o.i || l.both || !(s0 <= g.s - 0.6 && o.s > g.s - 0.9) || o.h > 2.6) continue; g.ok = true; g.hit = true; o.v = 5; o.stun = 0.45; o.vh = 3; o.h = 0.1; game.shake(0.45); K.buzz(180, o.i); laneAt(o.i, g.s, 0, 1, W1); sfx('gateClang', W1, 1, 0.8); sfx('clang', W1, 1, 0.7); FX('sparks', W1, null, 24); S.bumps++; if (!S.gateTold) { S.gateTold = 1; say(o.i ? 'tietie' : 'bubu', o.i ? '请拨一下和我同色的圆牌。' : '哎哟！你得帮我拨开关！'); } }
    for (const f of falls) { if (f.l !== o.i || l.both || !near(f.s, 1.1)) continue; if (covered(o)) { if (Math.random() < dt * 40) FX('splash', W1.copy(bubu.pos).setY(bubu.pos.y + 1.9), 0.35); if (!f.ok) { f.ok = true; S.shield = (S.shield ?? 0) + 1; sfx('splash', p.pos, 0.5, 1.4); } } else if (o.wet <= 0) { o.wet = 1.4; o.v = Math.min(o.v, 8.5); o.du += (Math.random() < 0.5 ? -1 : 1) * 7; sfx('splash', p.pos, 0.9, 0.8); for (let i = 0; i < 10; i++) mist(p.pos, W2.set((Math.random() - 0.5) * 8, 3 * Math.random() + 1, (Math.random() - 0.5) * 8), 1.1); K.buzz(130, o.i); if (!S.wetTold) { S.wetTold = 1; say(o.i ? 'tietie' : 'bubu', o.i ? '进水了。请下次撑伞。' : '湿透了！我得撑伞！'); } } }
    L.lids.forEach((d, i) => { if (d.hit || !mine(d.l) || Math.abs(o.s - d.p) > 1.3 || Math.abs(o.u - (d.x ?? d.u)) > 0.95 + half || o.h > 0.8) return; if (hit(o, 1, 8)) { d.hit = true; redraw = true; laneAt(o.i, d.p, d.x ?? 0, 0.5, W1); sfx('clang', W1, 1, 1.3); FX('sparks', W1, null, 20); o.du += Math.sign(o.u - (d.x ?? 0) || 1) * 8; } void i; });
    if (l.both && l.w > 3) { const ds = o.s - WH.s, d = Math.hypot(ds, o.u); if (d < WH.r + 1.5 && o.h < 0.6) { const k = (1 - d / (WH.r + 1.5)); o.du += (-Math.sign(o.u) * 17 * k + (ds < 0 ? 1 : -1) * 13 * k) * dt; if (Math.random() < dt * 5) game.vibrate(o.i, 26); if (d < 1.25) { S.whirl = (S.whirl ?? 0) + 1; sfx('bubblePop', p.pos, 1, 0.5); if (S.whirl === 1) say(o.i ? 'bubu' : 'tietie', o.i ? '他被冲下去了！……又吐出来了。' : '布布进入下水道。预计一秒后退回。'); drop(o, 'whirl'); } } if (Math.abs(o.s - DK.s) < 1.7 && Math.abs(o.u - DK.u) < 1.6 && DK.t <= 0) { DK.t = 1; DK.n++; sfx('jump', duck.position, 1, 2.1); sfx('talk_bubu', duck.position, 1, 1.8); FX('burst', duck.position, '#ffe06a', 14); if (DK.n === 1) say('bubu', '嘎？它冲我嘎！'); } }
    for (const bt of L.boats) if (!bt.got && mine(bt.l) && near(bt.s, 1.2) && Math.abs(o.u - bt.u) < 0.85 + half * 0.5 && Math.abs(o.h - bt.h) < 1.35) { bt.got = true; redraw = true; S.boats++; o.combo = S.t - (o.last ?? -9) < 0.7 ? Math.min(12, (o.combo ?? 0) + 1) : 0; o.last = S.t; laneAt(o.i, bt.s, bt.u, bt.h + 0.4, W1); sfx('collect', W1, 0.35, 0.9 + o.combo * 0.07); FX('burst', W1, '#ffe6a8', 6); game.vibrate(o.i, 14); }
    void dt; void umb;
  }

  // ==================== 大跳台：从排水口飞出去 ====================
  const A0 = V(), fly = { x: 0, sag: 0, held: 0 };
  const flyRide = [0, 1].map((i) => (p) => { p.pos.set(A0.x + fly.x + (i ? 0.75 : -0.75), A0.y + (i ? -0.5 : 0), A0.z + (i ? 0.2 : 0)); p.yaw = PI + clamp(-fly.vx * 0.06, -0.5, 0.5) + (fly.held < 0.4 ? Math.sin(S.fly * 9 + i) * 0.5 : 0); p.vel.set(0, -1, -4); p.avatar.root.rotation.x = 0.1 + (1 - fly.held) * 0.4; p.avatar.root.rotation.z = -fly.vx * 0.04; });
  function flyCam(c, dt) { const k = clamp(S.fly / 3.9, 0, 1); c.position.x = damp(c.position.x, A0.x + fly.x * 0.7 + lerp(0, 3.4, k), 5, dt); c.position.y = damp(c.position.y, A0.y + lerp(2.4, 3.6, k), 6, dt); c.position.z = damp(c.position.z, A0.z + 9.5, 9, dt); c.up.set(0, 1, 0); W2.set(A0.x + fly.x * 0.8, A0.y - 1.2, A0.z - 9); c.lookAt(W2); c.fov = damp(c.fov, 62, 2, dt || 1); c.userData.focus = 10; camS = LIP - 1; if (game.shared) game.shared.yaw = PI; }
  function* flight() {
    S.on = false; Object.assign(fly, { x: 0, vx: 0, held: 0 }); const from = V(endF.p.x, endF.p.y - 1.6, endF.p.z), to = V(END.x, END.y + 0.1, END.z + 3); A0.copy(from); players.forEach((p, i) => { p.avatar.root.visible = true; p.rider = flyRide[i]; }); sled.forEach((m) => (m.visible = false)); sfx('launch', from); sfx('whoosh', from); sfx('dash', from, 1, 0.6); game.shake(0.7); K.buzz(350); FX('splash', from, 1); game.slowmo(0.35, 0.9); K.S.step = 'jump'; game.objective('一起按住：布布“纸伞”，铁铁“风扇”！'); say('bubu', '飞——啦——！');
    const T = 3.9; for (S.fly = 0.01; S.fly < T;) { const dt = yield; S.fly += dt; const k = S.fly / T, both = (bubu.input.abilityDown ? 0.5 : 0) + (tie.input.abilityDown ? 0.5 : 0); fly.held = damp(fly.held, both, 4, dt); fly.vx = damp(fly.vx, (bubu.input.x + tie.input.x) * 3.4, 4, dt); fly.x = clamp(fly.x + fly.vx * dt, -6, 6) * (k > 0.8 ? 1 - (k - 0.8) * 0.2 : 1); A0.lerpVectors(from, to, k); A0.y += Math.sin(k * PI) * lerp(5, 9.5, fly.held) - (1 - fly.held) * Math.sin(k * PI * 2) * 1.2; if (both > 0.9 && !S.flyOk) { S.flyOk = 1; say('tietie', '伞负责飘，我负责推。标准流程。'); FX('burst', A0, '#ffd27a', 24); } if (Math.random() < dt * 8) game.vibrate(Math.random() < 0.5 ? 0 : 1, 20); tools.forceOpen = bubu.input.abilityDown ? 1 : undefined; }
    tools.forceOpen = undefined; const at = V(END.x + fly.x * 0.8, END.y, END.z + 3); FX('land', at, 1); FX('splash', at, 0.8); sfx('land', at); sfx('splash', at, 0.6); game.shake(0.5); K.buzz(220); game.shareView(null); players.forEach((p, i) => { p.rider = null; p.pose(null); p.avatar.root.rotation.set(0, 0, 0); p.teleport([at.x + (i ? 0.9 : -0.9), END.y + 0.05, at.z]); p.yaw = PI; }); game.objective(''); S.landed = true;
  }
  const floorEnd = K.solid([END.x, END.y - 2, END.z + 0.5], [18, 4, 25]); void floorEnd;

  // ==================== 灯：街灯轮流点亮最近的两盏 ====================
  const LA = [0, 1, 2].map(() => K.lamp({ type: 'point', pos: [0, 0, 0], color: '#ffb060', intensity: 0, distance: 30 })), LF = K.lamp({ type: 'point', pos: [0, 0, 0], color: '#d9e4ff', intensity: 60, distance: 20 }), LX = K.lamp({ type: 'point', pos: [0, 0, 0], color: '#cfdcff', intensity: 0, distance: 190 });
  const rain = fx.rain?.({ center: V(0, Y0, 0), size: [34, 18, 40], amount: 0.8, wind: [2, 6] }), water = audio.loop?.('water', {}), windL = audio.loop?.('wind', {}); K.onFinish = () => { rain?.stop?.(); water?.stop?.(); windL?.stop?.(); players.forEach((p) => { p.avatar.root.rotation.set(0, 0, 0); p.avatar.root.rotation.order = 'XYZ'; }); };

  // ==================== 流程 ====================
  const passed = (s) => () => S.fly || (S.tile ? q[0].s : Math.max(q[0].s, q[1].s)) > s;
  const NAMES = ['learn', 'gates', 'tools', 'pool', 'tile', 'fast'];
  function* flow(from) {
    if (from === 0) {
      yield* K.cine([
        { from: [1.6, YS + 5.2, 17.5], to: [0.8, YS + 4.5, 15], look: [-1.4, YS + 3, 4], lookTo: [-0.6, YS + 1.8, 0], time: 3.4, onStart: () => { camS = 0; players.forEach((p, i) => { p.rider = null; p.teleport([i ? 1.6 : -0.6, YS + 1.65, 8]); p.yaw = PI; }); set.flash(0.8, V(-50, YS + 60, -90), V(-30, YS - 40, -90)); }, say: ['tietie', '路塌了。绕行，三公里。'] },
        { from: [-1.6, YS + 2.7, 2.6], to: [-0.6, YS + 2.6, 3.4], look: [0.5, YS + 2.4, 8], lookTo: [0.5, YS + 2.5, 8], time: 3.2, onStart: () => { bubu.pose('celebrate'); players.forEach((p) => (p.yaw = PI)); }, say: [['bubu', '谁说要走？坐下，滑！']] },
      ]);
    }
    mount(Math.max(START[from], 4)); if (!from) { for (const p of players) sfx('splash', p.pos, 0.8); }
    const say2 = (at, who, text) => ({ at, who, text }), lines = [
      say2(24, 'bubu', '呜——呼！左右倾，别撞上！'), say2(176, 'tietie', '前方落叶堆。跳，或者冲。'), say2(MARK.gates + 2, 'bubu', '你那边有门！圆牌在我这边！'), say2(MARK.gates + 90, 'tietie', '轮到我了。我拨，开你的门。'), say2(MARK.tools + 6, 'tietie', '前方漏水。靠近布布，她撑伞。'), say2(MARK.tools + 100, 'bubu', '断了！铁铁，按“风扇”推我！'), say2(MARK.pool + 14, 'tietie', '中间是下水口。请勿靠近。'), say2(MARK.pool + 60, 'bubu', '桶盖怎么往回漂？！'), say2(MARK.tile - 26, 'bubu', '上来！两个人坐一片！'), say2(MARK.tile + 14, 'tietie', '你管左，我管右。别商量。'), say2(MARK.tile + 160, 'bubu', '一起跳！三，二，一！'), say2(MARK.fast + 60, 'tietie', '时速已超出瓦片设计标准。'), say2(MARK.ramp - 6, 'bubu', '前面没路了——好耶！')];
    K.run((function* () { for (const x of lines) { if (x.at < START[from] - 1) continue; yield* K.until(passed(x.at)); if (S.fly) return; say(x.who, x.text); } })());
    const TXT = ['推摇杆左右倾　“跳”过落叶，也可以“冲”过去', '往“拨”字圆牌上靠：你拨的圆牌，开的是对方的门', '布布：“纸伞”给两人挡水　铁铁：“风扇”推布布一把', '绕开中间的漩涡，躲开逆流的桶盖', '坐同一片瓦：布布管往左，铁铁管往右，跳要一起按', '各回各的槽，全速！拨牌、撑伞、吹风，都用上'];
    const HINT = [[['bubu', '往两边倾，碎瓦从旁边绕过去！']], [['tietie', '橙色的门归布布，青色的门归我。圆牌同色。']], [['bubu', '断口前跳两下，空中撑着伞！']], [['tietie', '贴着池边走，漩涡就吸不到。']], [['bubu', '我往左推，你往右推，别反了！']], [['tietie', '看颜色，拨圆牌。']]];
    for (let i = from; i < START.length; i++) { K.step(NAMES[i], TXT[i], HINT[i]); audio.intensity?.([0.5, 0.6, 0.7, 0.55, 0.8, 1][i]); yield* K.until(i + 1 < START.length ? passed(START[i + 1] - (i === 3 ? 30 : 0)) : () => S.fly); }
    yield* flight(); yield* K.wait(0.7); audio.intensity?.(0.3);
    yield* K.end([{ from: [END.x + 7, END.y + 3.4, END.z + 12], to: [END.x + 4.5, END.y + 2.6, END.z + 9.5], look: [END.x - 2, END.y + 1.2, END.z], lookTo: [END.x - 1.6, END.y + 1.1, END.z + 1], time: 4.2, onStart: () => { players.forEach((p, i) => { p.teleport([END.x + (i ? -0.4 : -2.2), END.y + 0.05, END.z + 2.4]); p.yaw = i ? -0.5 : 0.7; }); bubu.pose('celebrate'); }, say: [['bubu', `到啦！还捞了 ${S.boats} 只纸船！`], ['tietie', '跳板就在前面。不滑了。']] }]);
  }

  // ==================== 每帧 ====================
  function drawThings(t) {
    const on = (s, a = 24, b = 170) => s > camS - a && s < camS + b;
    if (redraw) { redraw = false; L.rocks.forEach((r, i) => { const w = r.r / 0.62; put(rockI, i, r.hit ? HIDE : place(r.l, r.s, r.u, 0, { ry: i, sx: w, sy: w, sz: w })); }); L.dams.forEach((d, i) => put(damI, i, d.hit ? HIDE : place(d.l, d.s, 0, 0, { sx: lane(d.l === 1 ? 1 : 0, d.s).w / 1.5 }))); }
    let n = 0; for (const b of L.boats) { if (b.got || !on(b.s, 12, 90)) continue; boatI.setMatrixAt(n++, place(b.l, b.s, b.u, b.h + 0.3 + Math.sin(t * 3 + b.s) * 0.08, { ry: PI / 2 + Math.sin(t * 2 + b.s) * 0.35, rz: Math.sin(t * 2.6 + b.s) * 0.12, sx: 1.15, sy: 1.15, sz: 1.15 })); } boatI.count = n; boatI.instanceMatrix.needsUpdate = true;
    L.lids.forEach((d, i) => { if (d.p === undefined) d.p = d.s; if (S.on && !d.hit && d.p - camS < 62 && d.p > camS - 20) d.p -= d.v * (game.dt ?? 0); d.x = d.u + Math.sin(t * 1.1 + d.s) * (lane(0, d.p).w > 3 ? 1.5 : 0.75); put(lidI, i, d.hit || !on(d.p) ? HIDE : place(d.l, d.p, d.x, 0.12, { ry: t * 1.4 + i, rx: Math.sin(t * 2.3 + i) * 0.14, rz: Math.cos(t * 1.9 + i) * 0.14 })); });
    levers.forEach((k, i) => { const v = on(k.s, 8, 120); k.g.visible = v; if (v) { k.t += k.on ? game.dt ?? 0 : 0; k.arm.rotation.x = k.on ? -Math.min(1.25, k.t * 9) : Math.sin(t * 5 + i) * 0.06; k.arm.scale.setScalar(k.on ? 1 : 1 + Math.sin(t * 7) * 0.05); } if (on(k.s, 60, 130)) { for (let j = 0; j < DOTS; j++) { const lit = k.on && k.t * 26 > j, b = lit ? 5 : 0.55 + 0.35 * Math.sin(t * 7 - j * 0.7); dots.setColorAt(i * DOTS + j, _c.copy(COL[k.to]).multiplyScalar(b)); } dots.instanceColor.needsUpdate = true; } if (k.on && !v) k.t += game.dt ?? 0; });
    for (const g of gates) { const v = on(g.s, 10, 140); g.g.visible = v; if (!v) continue; g.open = Math.min(1, g.open + (g.ok ? (game.dt ?? 0) * (g.hit ? 5 : 3.2) : 0)); g.plate.position.y = g.hit ? 0 : g.open * 2.9; g.plate.rotation.x = g.hit ? -g.open * 1.5 : 0; }
    for (const f of falls) { const v = on(f.s, 10, 130); f.g.visible = v; if (v) { const c = f.l === 0 ? covered(q[0]) && Math.abs(q[0].s - f.s) < 2.2 : covered(q[1]) && Math.abs(q[1].s - f.s) < 2.2; f.w.userData.u.uK.value = damp(f.w.userData.u.uK.value, c ? 0.35 : 1, 9, 1 / 60); } }
    whirl.visible = on(WH.s, 14, 170); whirl.userData.u.uT.value = t % 600; DK.t -= game.dt ?? 0; duck.visible = on(DK.s, 12, 150); if (duck.visible) { place(2, DK.s, DK.u + Math.sin(t * 0.6) * 0.5, -0.1 + Math.sin(t * 2) * 0.08); duck.position.copy(O.position); duck.rotation.set(Math.sin(t * 1.7) * 0.08, t * 0.4 + Math.max(0, DK.t) * 12, Math.sin(t * 2.1) * 0.08); duck.scale.setScalar(1 + Math.max(0, DK.t) * 0.25 * Math.sin(DK.t * 30)); }
  }
  const _c = new THREE.Color();
  K.level = (dt, t) => {
    if (S.on && !game.cut) { step(dt); if (S.fly && S.on) S.on = false; }
    for (const p of players) if (S.on || S.fly) { const i = p.id, o = q[i], use = p.input.abilityDown; const pose = S.fly ? (i ? (use ? null : 'swim') : use ? 'glide' : 'swim') : i === 0 && use ? 'glide' : i === 1 && use ? null : 'sit'; if (o.pose !== pose) { o.pose = pose; p.pose(pose); } if (i === 1 && use) (p.aim ??= V()).copy(S.tile || S.fly ? p.pos.clone().add(V(0, 0.6, 4)) : bubu.pos).setY(p.pos.y + 0.7); }
    if (S.on) { for (const o of q) { const m = sled[o.i], p = players[o.i]; m.visible = !S.tile && o.out <= 0 && p.alive; if (m.visible) { place(o.i, o.s, o.u, o.h + 0.06, { rz: -Math.atan(lane(o.i, o.s).d * 2.2 * Math.pow(Math.abs(o.u) / lane(o.i, o.s).w, 1.2) / lane(o.i, o.s).w) * -Math.sign(o.u) * (o.h > 0.1 ? 0.3 : 0.75), rx: clamp(o.vh * 0.03, -0.3, 0.3), ry: o.spin }); m.position.copy(p.pos); m.position.y -= 0.02; m.quaternion.copy(O.quaternion); } }
      if (S.tile) { const a = q[0], l = lane(0, a.s); place(2, a.s, a.u, a.h + 0.1, { rz: Math.atan(l.d * 2.2 * Math.pow(Math.abs(a.u) / l.w, 1.2) / l.w) * Math.sign(a.u) * 0.75, rx: clamp(a.vh * 0.03, -0.3, 0.3) }); big.position.copy(O.position); big.quaternion.copy(O.quaternion); big.visible = q[0].blend > 0.3 || q[0].blend >= 1; } }
    else { sled.forEach((m) => (m.visible = false)); if (S.fly) big.visible = false; }
    if (game.cut) camS = S.landed ? LIP - 1 : 0; drawThings(t); groups.sync(); for (const g of groups) g.g.visible = g.b > camS - 26 && g.a < camS + 175;
    // 水花
    let n = 0; for (const o of sprayL) { if (o.t > 0.6) { spray.set(n++, 0, -900, 0, 0, 0); continue; } o.t += dt; o.p.addScaledVector(o.v, dt); o.v.y -= 12 * dt; spray.set(n, o.p.x, o.p.y, o.p.z, o.s * (0.5 + o.t * 2.4), 0.5 * (1 - o.t / 0.6), n * 2.1); n++; } spray.done();
    // 风线朝后拉，声音跟着速度走
    const v = S.fly ? 24 : S.on ? (q[0].v + q[1].v) / 2 : 0, g = tools.gust; frame(clamp(camS, 0, LEN - 2), fr); g.dir.copy(fr.t).multiplyScalar(-1).setY(0.02).normalize(); g.warn = S.on || S.fly ? 0.5 + v / 26 * 1.1 : 0; tools.calm = 0.08; set.windU.uC.value.copy(K.viewCenter()).addScaledVector(fr.t, 8); water?.volume?.(S.on ? 0.35 + v / 60 : 0.15); windL?.volume?.(clamp(v / 26, 0, 1) * 0.8);
    const at = V().copy(fr.p); if (S.fly) at.copy(A0); if (rain) { rain.center.copy(at).addScaledVector(fr.t, 10); rain.center.y += 4; const w = v * 0.35; if (Array.isArray(rain.wind)) { rain.wind[0] = -fr.t.x * w; rain.wind[1] = -fr.t.z * w; } else rain.wind?.set?.(-fr.t.x * w, -fr.t.z * w); }
    // 最近的三盏街灯
    const near = groups.lamps.filter((l) => l.s > camS - 12).slice(0, 3); LA.forEach((l, i) => { const k = near.find((x) => groups.lamps.indexOf(x) % 3 === i); if (k && !S.landed) { l.position.copy(k.p).setY(k.p.y - 0.5); l.intensity = 320 * clamp((110 - (k.s - camS)) / 40, 0, 1) * (1 + Math.sin(t * 9 + i * 4) * 0.03); } else if (S.landed || S.fly) { if (i === 0) { l.position.set(END.x - 6, END.y + 4, END.z + 2); l.intensity = 120; } else l.intensity = 0; } });
    const c = K.viewCenter(); LF.position.set(c.x, c.y + 3.5, c.z).addScaledVector(fr.t, -4); LX.position.set(c.x - 20, c.y + 40, c.z).addScaledVector(fr.t, 34); LX.intensity = set.flashNow * 9000; if ((flashIn -= dt) < 0) { flashIn = 6 + Math.random() * 8; set.flash(0.6 + Math.random() * 0.4, V(c.x + (Math.random() - 0.5) * 90, c.y + 60, c.z).addScaledVector(fr.t, 130), V(c.x + (Math.random() - 0.5) * 90, c.y - 60, c.z).addScaledVector(fr.t, 140)); }
  };
  let flashIn = 5;

  function restore(i) { S.on = false; S.fly = 0; S.tile = false; S.landed = false; S.flyOk = 0; tools.forceOpen = undefined; players.forEach((p) => { p.rider = null; p.avatar.root.visible = true; p.avatar.root.rotation.set(0, 0, 0); }); q.forEach((o) => (o.pose = undefined)); void i; }
  game.x6c = { goto: K.goto, S, K, q, L, gates, levers, MARK, jumpTo: (s) => { mount(s); }, solve: { gates: () => gates.forEach((g) => (g.ok = true)), skip: (d) => q.forEach((o) => (o.s += d)) } };
  K.play(flow, restore);
}

export default {
  id: 'x6c', index: 6, title: '雨水滑道', subtitle: '你拨的开关，开的是我的门', music: 'slide',
  assets: ['rubber_duck_toy'],
  build,
};
