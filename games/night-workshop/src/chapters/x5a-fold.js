// 折纸动物：低模动物沿相邻的边摊平成展开图，再按铰链一片片折回来。每只动物一次绘制，顶点在 CPU 上算。
import * as THREE from 'three';
import { rnd, shade, wash, scribble, line, oval, patch, rect, text } from './ch5-paper.js';

const { clamp } = THREE.MathUtils;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ease = (t) => t * t * (3 - 2 * t);

// 点名以 L 结尾的会自动镜像出 R；面里只有 L 的也会镜像。面：'点 点 点 部件'，散件的头两个点是铰链
export const DEFS = {
  frog: {
    seat: [0, 0.98, -0.28], c: [0, 0.55, 0], root: 'B1 SL B2', color: '#5fae3f', back: '#f4f1e4',
    p: { N: [0, 0.6, 1.28], SL: [0.68, 0.6, 0.5], HL: [0.8, 0.5, -0.95], T: [0, 1.04, -0.2], E: [0, 0.42, -1.2], B1: [0, 0.2, 0.75], B2: [0, 0.16, -0.7],
      e1L: [0.14, 0.82, 0.9], e2L: [0.54, 0.72, 0.5], e3L: [0.4, 1.24, 0.74], e4L: [0.2, 0.98, 0.34],
      a1L: [0.6, 0.55, 0.78], a2L: [0.7, 0.5, 0.3], f1L: [1.02, 0.03, 0.92], f2L: [0.96, 0.03, 0.36], tL: [1.42, 0.04, 0.86],
      h1L: [0.74, 0.55, -0.2], h2L: [0.8, 0.5, -0.95], k1L: [1.34, 0.78, -0.1], k2L: [1.22, 0.62, -0.92], g1L: [1.5, 0.03, -0.3], g2L: [1.16, 0.03, -0.8], oL: [1.72, 0.04, 0.42] },
    f: ['N SL T', 'SL HL T', 'HL E T', 'N B1 SL', 'B1 SL B2', 'SL HL B2', 'HL E B2', 'e1L e2L e3L', 'e2L e3L e4L', 'a1L a2L f2L armL', 'a1L f2L f1L armL', 'f1L f2L tL armL', 'h1L h2L k2L legL', 'h1L k2L k1L legL', 'k1L k2L g2L legL', 'k1L g2L g1L legL', 'g1L g2L oL legL'],
    pv: { armL: [0.66, 0.52, 0.5], legL: [0.78, 0.52, -0.6] }, eyes: [[0.36, 1.02, 0.79, 0.085]],
  },
  elephant: {
    seat: [0, 1.86, -0.25], c: [0, 1.3, 0], root: 'S1L U1 S2L', color: '#7f93b8', back: '#f1ece6',
    p: { A1L: [0.55, 1.76, 0.75], A2L: [0.55, 1.7, -1.1], T1: [0, 1.96, 0.6], T2: [0, 1.88, -1.0], S1L: [0.88, 1.1, 0.8], S2L: [0.86, 1.05, -1.2], U1: [0, 0.74, 0.7], U2: [0, 0.72, -1.05], R: [0, 1.3, -1.5],
      C1L: [0.5, 1.98, 0.95], C2L: [0.48, 1.18, 1.0], F: [0, 2.16, 1.25], M: [0, 1.6, 1.78], H: [0, 1.08, 1.2],
      G1L: [0.22, 1.6, 1.62], G2L: [0.17, 0.98, 1.95], G3L: [0.12, 0.46, 1.98], G4: [0, 0.3, 2.42],
      E1L: [1.4, 2.16, 0.6], E2L: [1.62, 1.32, 0.5], E3L: [1.05, 0.92, 0.72],
      w1L: [0.24, 1.26, 1.5], w2L: [0.38, 1.18, 1.36], w3L: [0.42, 0.98, 2.1],
      a1L: [0.86, 1.12, 0.78], a2L: [0.86, 1.1, 0.2], a3L: [0.82, 0.03, 0.74], a4L: [0.82, 0.03, 0.24], a5L: [0.34, 0.84, 0.62], a6L: [0.36, 0.03, 0.6],
      b1L: [0.86, 1.08, -0.52], b2L: [0.86, 1.06, -1.12], b3L: [0.82, 0.03, -0.56], b4L: [0.82, 0.03, -1.08], b5L: [0.34, 0.84, -0.66], b6L: [0.36, 0.03, -0.7],
      t1: [0, 1.58, -1.42], t2: [0.1, 1.38, -1.46], t3: [0.02, 0.86, -1.8] },
    f: ['T1 A1L T2', 'A1L A2L T2', 'A1L S1L A2L', 'S1L S2L A2L', 'S1L U1 S2L', 'U1 U2 S2L', 'T2 A2L R', 'A2L S2L R', 'S2L U2 R', 'T1 A1L U1', 'A1L S1L U1',
      'C1L C2L M head', 'F C1L M head', 'C2L H M head', 'F C1L H head', 'C1L C2L H head', 'G1L G1R G2L trunk', 'G1R G2R G2L trunk', 'G2L G2R G3L trunk', 'G2R G3R G3L trunk', 'G3L G3R G4 trunk',
      'C1L C2L E2L earL', 'C1L E1L E2L earL', 'C2L E3L E2L earL', 'w1L w2L w3L head', 'a1L a2L a4L lfL', 'a1L a4L a3L lfL', 'a5L a1L a3L lfL', 'a5L a3L a6L lfL', 'b1L b2L b4L lbL', 'b1L b4L b3L lbL', 'b5L b1L b3L lbL', 'b5L b3L b6L lbL', 't1 t2 t3 tail'],
    pv: { head: [0, 1.55, 0.8], trunk: [0, 1.5, 1.66], earL: [0.5, 1.7, 0.96], lfL: [0.7, 1.08, 0.5], lbL: [0.7, 1.06, -0.8], tail: [0, 1.5, -1.44] }, sub: { trunk: 'head', earL: 'head', earR: 'head' }, eyes: [[0.4, 1.72, 1.32, 0.07]],
  },
  crab: {
    seat: [0, 0.88, -0.1], c: [0, 0.52, 0], root: 'F0 PL B', color: '#d8452e', back: '#f6e9dc',
    p: { F0: [0, 0.5, 0.82], PL: [0.64, 0.55, 0.74], WL: [1.18, 0.55, 0.12], DL: [0.78, 0.5, -0.66], K: [0, 0.5, -0.82], T: [0, 0.95, -0.02], B: [0, 0.22, 0],
      i1L: [0.18, 0.6, 0.74], i2L: [0.34, 0.62, 0.7], i3L: [0.32, 1.16, 0.9],
      c1L: [0.66, 0.56, 0.72], c2L: [1.04, 0.56, 0.32], c3L: [1.58, 0.66, 1.0], c4L: [1.2, 0.66, 1.22], c5L: [1.98, 0.64, 1.36], c6L: [1.72, 0.7, 2.16], q5L: [0.98, 0.64, 1.6], q6L: [1.32, 0.68, 2.12],
      m1L: [1.12, 0.52, 0.2], m2L: [1.1, 0.5, 0.0], m3L: [1.74, 0.86, 0.36], m4L: [1.72, 0.8, 0.16], m5L: [2.16, 0.02, 0.44],
      n1L: [1.06, 0.5, -0.12], n2L: [0.98, 0.5, -0.32], n3L: [1.74, 0.84, -0.22], n4L: [1.68, 0.78, -0.42], n5L: [2.14, 0.02, -0.4],
      o1L: [0.92, 0.5, -0.42], o2L: [0.8, 0.5, -0.6], o3L: [1.5, 0.8, -0.78], o4L: [1.38, 0.74, -0.94], o5L: [1.8, 0.02, -1.16] },
    f: ['F0 PL T', 'PL WL T', 'WL DL T', 'DL K T', 'F0 PL B', 'PL WL B', 'WL DL B', 'DL K B', 'i1L i2L i3L', 'c1L c2L c3L clawL', 'c1L c3L c4L clawL', 'c3L c5L c6L clawL', 'c4L q5L q6L pinL', 'm1L m2L m4L m_L', 'm1L m4L m3L m_L', 'm3L m4L m5L m_L', 'n1L n2L n4L n_L', 'n1L n4L n3L n_L', 'n3L n4L n5L n_L', 'o1L o2L o4L o_L', 'o1L o4L o3L o_L', 'o3L o4L o5L o_L'],
    pv: { clawL: [0.88, 0.56, 0.52], pinL: [1.2, 0.66, 1.22], m_L: [1.1, 0.5, 0.1], n_L: [1.02, 0.5, -0.2], o_L: [0.86, 0.5, -0.5] }, sub: { pinL: 'clawL', pinR: 'clawR' }, eyes: [[0.31, 1.12, 0.94, 0.085]],
  },
  chick: {
    seat: [0, 0.96, -0.12], c: [0, 0.65, 0], root: 'N WL U', color: '#f0b52c', back: '#fbf3dc',
    p: { N: [0, 0.72, 0.8], E: [0, 0.86, -0.95], WL: [0.5, 0.62, 0.02], T: [0, 1.02, -0.06], U: [0, 0.2, 0],
      a1L: [0.17, 0.78, 0.58], h1: [0, 1.72, 1.0], h2: [0, 0.6, 0.86], j1L: [0.14, 1.5, 0.92], j2: [0, 1.36, 1.5], j3: [0, 1.28, 0.95],
      w1L: [0.32, 0.84, 0.44], w2L: [0.32, 0.86, -0.42], w3L: [1.4, 1.0, 0.3], w4L: [1.25, 0.96, -0.52], w5L: [2.1, 0.94, -0.36],
      t1L: [0.17, 0.82, -0.62], t2: [0, 1.5, -1.5], g1L: [0.12, 0.3, 0.1], g2L: [0.2, 0.3, -0.06], g3L: [0.2, 0.0, 0.26] },
    f: ['N WL T', 'WL E T', 'N WL U', 'WL E U', 'a1L a1R h1 head', 'a1L h2 h1 head', 'h1 j1L j2 head', 'j1L j3 j2 head', 'w1L w2L w4L wingL', 'w1L w4L w3L wingL', 'w3L w4L w5L wingL', 't1L t1R t2 tail', 'g1L g2L g3L'],
    pv: { head: [0, 0.75, 0.6], wingL: [0.32, 0.85, 0], tail: [0, 0.82, -0.6] }, eyes: [[0.13, 1.56, 1.12, 0.05]],
  },
};

// 展开定义：镜像、统一朝外、建铰链树
const cache = {};
export function build(name) {
  if (cache[name]) return cache[name];
  const d = DEFS[name], P = {}, F = [], C = V(...d.c), mir = (n) => (/L$/.test(n) ? n.slice(0, -1) + 'R' : n);
  for (const k in d.p) { P[k] = V(...d.p[k]); if (/L$/.test(k)) P[mir(k)] = V(-d.p[k][0], d.p[k][1], d.p[k][2]); }
  const pv = {}; for (const k in d.pv) { pv[k] = V(...d.pv[k]); if (/L$/.test(k)) pv[mir(k)] = V(-d.pv[k][0], d.pv[k][1], d.pv[k][2]); }
  const push = (n, part) => {
    const [a, b, c] = n.map((q) => P[q]), nor = b.clone().sub(a).cross(c.clone().sub(a)).normalize(), mid = a.clone().add(b).add(c).divideScalar(3), flip = part && Math.abs(nor.y) > 0.5 ? nor.y < 0 : nor.dot(mid.clone().sub(C)) < 0;
    F.push({ n, v: flip ? [a, c, b] : [a, b, c], nor: flip ? nor.negate() : nor, mid, part: part ?? '', hinge: [a, b] });
  };
  for (const s of d.f) { const [a, b, c, part] = s.split(' '), n = [a, b, c]; push(n, part); if (n.some((q) => /L$/.test(q)) && !n.some((q) => /R$/.test(q))) push(n.map(mir), part && mir(part)); }
  const key = (a, b) => (a < b ? a + '|' + b : b + '|' + a), root = F.findIndex((f) => d.root.split(' ').every((q) => f.n.includes(q)));
  const seen = new Set([root]), order = [root]; F[root].depth = 0; F[root].parent = -1;
  const link = (i, p, h) => { const f = F[i], q = F[p]; f.parent = p; f.depth = q.depth + 1; f.o = h[0].clone(); f.q = new THREE.Quaternion().setFromUnitVectors(f.nor, q.nor); f.edge = h; seen.add(i); order.push(i); };
  for (let h = 0; order.length < F.length;) {
    if (h < order.length) { const p = order[h++], f = F[p]; for (let e = 0; e < 3; e++) { const k = key(f.n[e], f.n[(e + 1) % 3]); F.forEach((g, i) => { if (seen.has(i)) return; for (let u = 0; u < 3; u++) if (key(g.n[u], g.n[(u + 1) % 3]) === k) { link(i, p, [P[f.n[e]], P[f.n[(e + 1) % 3]]]); return; } }); } continue; }
    const i = F.findIndex((_, j) => !seen.has(j)), m = F[i].hinge[0].clone().add(F[i].hinge[1]).multiplyScalar(0.5); let bp = 0, bd = 1e9; // 散件挂到最近的一片上
    for (const j of order) { const q = F[j].mid.distanceTo(m) + (F[j].part && F[j].part !== F[i].part ? 0.6 : 0); if (q < bd) { bd = q; bp = j; } }
    link(i, bp, F[i].hinge);
  }
  const r = F[root], q0 = new THREE.Quaternion().setFromUnitVectors(r.nor, V(0, -1, 0)), t0 = r.mid.clone().applyQuaternion(q0).negate();
  const o = { d, F, order, root, q0, t0, pv, deep: Math.max(...F.map((f) => f.depth)) };
  mats(o, 0); // 摊平时的坐标：贴图、虚线都按它来
  for (const f of F) f.flat = f.v.map((p) => p.clone().applyMatrix4(f.M));
  const bb = new THREE.Box3(); for (const f of F) for (const p of f.flat) bb.expandByPoint(p); o.cx = (bb.min.x + bb.max.x) / 2; o.cz = (bb.min.z + bb.max.z) / 2; o.t0.x -= o.cx; o.t0.z -= o.cz;
  for (const f of F) for (const p of f.flat) { p.x -= o.cx; p.z -= o.cz; }
  o.size = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) + 0.9;
  // 剪的线和折的线
  const used = new Set(); o.folds = []; for (const f of F) if (f.edge) { const a = f.v.indexOf(f.edge[0]), b = f.v.indexOf(f.edge[1]); if (a >= 0 && b >= 0) { o.folds.push([f.flat[a], f.flat[b]]); used.add(f.edge); f.fe = [a, b]; } }
  o.cutsAt = []; F.forEach((f, i) => { for (let e = 0; e < 3; e++) { const a = e, b = (e + 1) % 3; if (f.fe && f.fe.includes(a) && f.fe.includes(b)) continue; const va = f.v[a], vb = f.v[b]; if (F.some((g) => g.parent === i && g.edge.includes(va) && g.edge.includes(vb))) continue; o.cutsAt.push([f.flat[a], f.flat[b]]); } });
  return (cache[name] = o);
}
const _q = new THREE.Quaternion(), _p = V(), _m = new THREE.Matrix4(), _1 = V(1, 1, 1), _id = new THREE.Quaternion(), _t = V(), _e = new THREE.Euler();
function mats(o, k) {
  const S = 0.42, all = k * (1 + o.deep * S);
  for (const i of o.order) {
    const f = o.F[i]; f.M ??= new THREE.Matrix4();
    if (i === o.root) { const e = ease(clamp(all, 0, 1)); f.M.compose(_p.copy(o.t0).multiplyScalar(1 - e).setY(o.t0.y * (1 - e) + 0.02), _q.copy(o.q0).slerp(_id, e), _1); continue; }
    const kf = ease(clamp(all - f.depth * S, 0, 1));
    _q.copy(f.q).slerp(_id, kf); _t.copy(f.o).applyQuaternion(_q).negate().add(f.o); _m.compose(_t, _q, _1);
    f.M.multiplyMatrices(o.F[f.parent].M, _m);
  }
}

// 花纸：每种动物一张不同的千代纸图案
const PATTERN = {
  frog(g, b, c) { for (let y = b[1]; y < b[3]; y += 0.34) for (let x = b[0] + ((Math.round(y / 0.34) & 1) ? 0.34 : 0); x < b[2]; x += 0.68) for (const r of [0.33, 0.22, 0.11]) { g.beginPath(); g.arc(x, y, r, 0, Math.PI); g.strokeStyle = shade(c, r > 0.3 ? 0.62 : 0.42); g.lineWidth = 0.035; g.stroke(); } },
  elephant(g, b, c) { for (let y = b[1]; y < b[3]; y += 0.62) for (let x = b[0]; x < b[2]; x += 0.62) { const o = (Math.round(y / 0.62) & 1) * 0.31; g.fillStyle = shade(c, 0.55); for (let i = 0; i < 5; i++) { const a = i * 1.2566; g.beginPath(); g.arc(x + o + Math.cos(a) * 0.085, y + Math.sin(a) * 0.085, 0.06, 0, 7); g.fill(); } g.fillStyle = '#e9b24a'; g.beginPath(); g.arc(x + o, y, 0.045, 0, 7); g.fill(); } },
  crab(g, b, c) { g.strokeStyle = shade(c, 0.5); g.lineWidth = 0.03; const s = 0.62, h = s * 0.866; for (let r = 0, y = b[1]; y < b[3]; y += h, r++) for (let x = b[0] + (r & 1 ? s / 2 : 0); x < b[2]; x += s) { for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * s * 0.577, y + Math.sin(a) * s * 0.577); g.stroke(); } for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); g.stroke(); } } },
  chick(g, b, c) { for (let i = 0; i < 90; i++) { const x = rnd(b[0], b[2]), y = rnd(b[1], b[3]), k = ['#d8452e', '#fbf3dc', '#e88a2a'][i % 3]; for (let j = 0; j < 5; j++) { const a = j * 1.2566 + i; g.fillStyle = k; g.beginPath(); g.ellipse(x + Math.cos(a) * 0.08, y + Math.sin(a) * 0.08, 0.07, 0.045, a, 0, 7); g.fill(); } } },
};

// 一只动物：展开图模板、花纸、网格
export function createOrigami(D, name, note) {
  const o = build(name), { d, F } = o, { atlas, paper } = D, S = o.size / 2, c = d.color, sq = rect(-S, -S, S, S);
  const pat = atlas.art(sq, name === 'elephant' ? 40 : 52, (g, b) => { g.fillStyle = c; g.fillRect(b[0] - 1, b[1] - 1, S * 4, S * 4); wash(g, rect(...b), c, 0.5); PATTERN[name](g, b, c); });
  const drawTpl = (g, b) => {
    g.fillStyle = d.back; g.fillRect(b[0] - 1, b[1] - 1, S * 4, S * 4); wash(g, rect(...b), d.back, 0.35);
    g.fillStyle = shade(c, 0.52); for (const f of F) { g.beginPath(); f.flat.forEach((p, i) => (i ? g.lineTo(p.x, -p.z) : g.moveTo(p.x, -p.z))); g.closePath(); g.fill(); }
    g.setLineDash([0.12, 0.08]); g.strokeStyle = '#3f6ab8'; g.lineWidth = 0.045; for (const [a, q] of o.folds) { g.beginPath(); g.moveTo(a.x, -a.z); g.lineTo(q.x, -q.z); g.stroke(); } g.setLineDash([]);
  };
  const tpl = atlas.art(sq, 52, (g, b) => { drawTpl(g, b); line(g, rect(b[0] + 0.12, b[1] + 0.12, b[2] - 0.12, b[3] - 0.12), shade(c, -0.2), 0.05, true); if (note) text(g, note, 0, b[3] - 0.42, 0.42, '#7a5a4a'); });
  const holed = atlas.art(sq, 40, (g, b) => { drawTpl(g, b); g.globalCompositeOperation = 'destination-out'; for (const f of F) { g.beginPath(); f.flat.forEach((p, i) => (i ? g.lineTo(p.x, -p.z) : g.moveTo(p.x, -p.z))); g.closePath(); g.fill(); g.lineWidth = 0.03; g.stroke(); } g.globalCompositeOperation = 'source-over'; });
  const n = F.length * 6, geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), uv1 = new Float32Array(n * 2), col = new Float32Array(n * 3).fill(1), wax = new Float32Array(n).fill(0.12);
  const ORD = [0, 1, 2, 0, 2, 1], tintOf = F.map(() => rnd(0.9, 1.06));
  F.forEach((f, i) => ORD.forEach((v, j) => { const q = i * 6 + j, p = f.flat[v]; uv.set((j < 3 ? pat : tpl).uv(p.x, -p.z), q * 2); uv1.set([p.x * 0.42 + 0.3, p.z * 0.42], q * 2); col.fill(j < 3 ? tintOf[i] : 1, q * 3, q * 3 + 3); }));
  for (const [k, a, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['uv1', uv1, 2], ['color', col, 3], ['aWax', wax, 1]]) geo.setAttribute(k, new THREE.BufferAttribute(a, s));
  const mat = paper.make({ emissive: new THREE.Color(c), emissiveIntensity: 0 }), mesh = new THREE.Mesh(geo, mat); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  const group = new THREE.Group(); group.add(mesh);
  // 眼睛
  const eg = new THREE.Group(), white = new THREE.MeshStandardMaterial({ color: '#2a1a14', roughness: 0.35 }); eg.visible = false;
  for (const [x, y, z, r] of d.eyes) for (const e of [-1, 1]) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), white); m.position.set(x * e, y, z); eg.add(m); } group.add(eg);
  const R = {}, parts = {}; for (const k in o.pv) R[k] = V();
  const a = { name, d, o, mesh, group, mat, eyes: eg, k: 0, S, rot: R, tpl, holed, sag: 0, squash: 1 };
  const _a = V(), _b = V(), _c = V(), _n = V();
  a.apply = () => {
    const done = a.k >= 1; if (!done) mats(o, a.k);
    for (const k in R) { const r = R[k], M = (parts[k] ??= new THREE.Matrix4()), p = o.pv[k]; M.compose(_t.copy(p).applyQuaternion(_q.setFromEuler(_e.set(r.x, r.y, r.z))).negate().add(p), _q, _1); }
    if (d.sub) for (const k in d.sub) parts[k].premultiply(parts[d.sub[k]]);
    F.forEach((f, i) => {
      const M = done ? (f.part ? parts[f.part] : null) : f.M; _a.copy(f.v[0]); _b.copy(f.v[1]); _c.copy(f.v[2]); if (M) { _a.applyMatrix4(M); _b.applyMatrix4(M); _c.applyMatrix4(M); }
      if (a.sag || a.squash !== 1) for (const p of [_a, _b, _c]) { const s = a.sag; p.y = Math.max(0.02, p.y * a.squash * (1 - s * 0.9)); const w = 1 + s * 0.22 + (1 - a.squash) * 0.4; p.x *= w; p.z *= w; }
      _n.copy(_b).sub(_a).cross(_t.copy(_c).sub(_a)).normalize(); const T = [_a, _b, _c];
      for (let j = 0; j < 6; j++) { const q = (i * 6 + j) * 3, p = T[ORD[j]], s = j < 3 ? 1 : -1, lift = j < 3 ? 0.004 : -0.004; pos[q] = p.x + _n.x * lift; pos[q + 1] = p.y + _n.y * lift; pos[q + 2] = p.z + _n.z * lift; nor[q] = _n.x * s; nor[q + 1] = _n.y * s; nor[q + 2] = _n.z * s; }
    });
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true; eg.visible = a.k > 0.94; eg.position.y = -a.sag * 0.8; eg.scale.setScalar(clamp((a.k - 0.94) / 0.06, 0.01, 1) * (1 - a.sag * 0.5));
  };
  a.apply();
  return a;
}
// 布景用的大折纸：直接给 Kit.fold 的三角形
export const foldTris = (name, c = DEFS[name].color) => build(name).F.map((f) => [...f.v.map((p) => p.toArray()), shade(c, clamp(f.nor.y * 0.22 + f.nor.x * 0.12, -0.3, 0.3)), shade(c, -0.25)]);
export { oval, patch, scribble };
