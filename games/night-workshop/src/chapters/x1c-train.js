// 玩具火车的外形：轨道曲线与铺轨、火车头、车厢、路牌、横梁、沿途布景零件。逻辑在 x1c.js。
import { THREE, V, PI, TAU, clamp, lerp, rnd, mtx, rbox, cyl, lathe, tube, ball, canvasTex, HAND, inst } from './x1a-kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// 一条线路：按弧长取位置和朝向；两头之外按切线直着延长
export function makeLeg(points) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => V(...p)), false, 'centripetal'), n = points.length * 60, P = curve.getPoints(n), L = [0]; for (let i = 1; i <= n; i++) L.push(L[i - 1] + P[i].distanceTo(P[i - 1])); const len = L[n];
  const at = (s, o = {}) => {
    o.p ??= V(); const q = clamp(s, 0, len); let a = 0, b = n; while (b - a > 1) { const m = (a + b) >> 1; L[m] <= q ? (a = m) : (b = m); }
    const k = (q - L[a]) / Math.max(1e-6, L[b] - L[a]); o.p.lerpVectors(P[a], P[b], k); const i0 = Math.max(0, a - 2), i1 = Math.min(n, b + 2), dx = P[i1].x - P[i0].x, dy = P[i1].y - P[i0].y, dz = P[i1].z - P[i0].z, h = Math.hypot(dx, dz);
    o.yaw = Math.atan2(dx, dz); o.pitch = Math.atan2(dy, h); if (s !== q) { const l = Math.hypot(h, dy), e = s - q; o.p.x += dx / l * e; o.p.y += dy / l * e; o.p.z += dz / l * e; } return o;
  };
  return { len, at };
}
// 岔道：从主线 js 处往 side（-1 左 1 右，按行进方向）分出去的一小段死路
export function branchLeg(main, js, side, turn = 1) {
  const o = main.at(js), f = V(Math.sin(o.yaw), 0, Math.cos(o.yaw)), r = V(-f.z, 0, f.x), pts = [];
  for (const [u, w] of [[-6, 0], [0, 0], [6, 0.9], [12, 3.6], [18, 7.6], [25, 12.6], [32, 17.6]]) pts.push([o.p.x + f.x * u + r.x * w * side * turn, o.p.y, o.p.z + f.z * u + r.z * w * side * turn]);
  return makeLeg(pts);
}

const GA = 1.18; // 半轨距
// 铺轨：每 60 单位一段，方便远处不画。skip 是不铺轨的区间
export function layTrack(K, leg, s0, s1, { skip = [], deck = true, floor = 0, chunk = 60, pillars = true } = {}) {
  const groups = []; const no = (s) => skip.some(([a, b]) => s > a && s < b);
  for (let c = s0; c < s1; c += chunk) {
    const e = Math.min(s1, c + chunk), b = K.bag(), pos = [], nor = [], ties = [], legs = [], dk = []; const o = {}, q = {};
    const quad = (A, B, C, D, n) => { for (const v of [A, B, C, A, C, D]) { pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); } };
    for (let s = c; s < e - 0.01; s += 1) { const s2 = Math.min(e, s + 1); if (no(s + 0.5)) continue; leg.at(s, o); leg.at(s2, q);
      const fr = (t) => { const r = V(-Math.cos(t.yaw), 0, Math.sin(t.yaw)); return r; }, r0 = fr(o), r1 = fr(q), up = V(0, 1, 0);
      for (const g of [-GA, GA]) { const P = (t, r, x, y) => t.p.clone().addScaledVector(r, g + x).addScaledVector(up, y); const w = 0.09, h = 0.02;
        quad(P(o, r0, -w, h), P(o, r0, w, h), P(q, r1, w, h), P(q, r1, -w, h), up); quad(P(o, r0, w, h), P(o, r0, w, -0.22), P(q, r1, w, -0.22), P(q, r1, w, h), r0); quad(P(o, r0, -w, -0.22), P(o, r0, -w, h), P(q, r1, -w, h), P(q, r1, -w, -0.22), r0.clone().negate()); }
    }
    for (let s = c + 0.6; s < e; s += 1.25) { if (no(s)) continue; leg.at(s, o); ties.push([[o.p.x, o.p.y - 0.28, o.p.z], [-o.pitch, o.yaw, 0], 1]); }
    if (deck) for (let s = c + 2; s < e + 2; s += 4) { if (no(s) || no(s - 1.9) || no(s + 1.9)) continue; leg.at(s, o); dk.push([[o.p.x, o.p.y - 0.52, o.p.z], [-o.pitch, o.yaw, 0], 1]); }
    if (pillars) for (let s = c + 4; s < e; s += 10) { if (no(s)) continue; leg.at(s, o); const h = o.p.y - 0.7 - floor; if (h > 1) legs.push({ o: { p: o.p.clone(), yaw: o.yaw }, h }); }
    if (pos.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); b.add(K.M('steel'), g, undefined, undefined, 1, 0.3); }
    if (ties.length) inst(b.group, rbox(3.5, 0.2, 0.62, 0.05), K.M('wood', { color: '#c9a58a' }), ties, true); if (dk.length) inst(b.group, rbox(4.3, 0.26, 4.06, 0.05), K.M('woodLight'), dk, true);
    legs.forEach(({ o: t, h }, i) => { const k = b.at([t.p.x, floor, t.p.z], [0, t.yaw, 0]); // 桥墩：铅笔架和积木
      if (i % 3 === 1) { for (const x of [-1.5, 1.5]) k.add(['paintYellow', 'paintRed', 'paintTeal'][i % 3], cyl(0.26, h, 6), [x, h / 2, 0], [0, 0, x * 0.03]); k.add('wood', rbox(4, 0.36, 0.7, 0.06), [0, h - 0.2, 0]); } else { let y = 0; const n = Math.ceil(h / 3.2); for (let j = 0; j < n; j++) { const hh = h / n; k.add(j % 2 ? 'woodLight' : 'wood', rbox(3.6 - (j % 2) * 0.5, hh - 0.04, 1.6, 0.1), [0, y + hh / 2, 0], [0, (j % 2) * 0.1, 0]); y += hh; } } });
    b.flush(); const mid = leg.at((c + e) / 2).p.clone(); b.group.userData.c = mid; groups.push(b.group);
  }
  return groups;
}

// ───────── 火车 ─────────  原点在轨面，车身沿 +Z 朝前；站人的顶板在 y=ROOF
export const ROOF = 3.04, CAR = 2.75; // 顶板高、半长
export function makeTrain(K, scene) {
  const M = K.M, mk = () => { const g = new THREE.Group(); scene.add(g); return g; }, loco = mk(), wagon = mk(), W = [];
  const wheels = (car, z, r) => { const g = new THREE.Group(); g.position.set(0, r, z); car.add(g); const b = K.bag(g); for (const e of [-1, 1]) { b.add('paintRed', cyl(r, 0.2, 28), [e * GA, 0, 0], [0, 0, PI / 2]).add('steel', cyl(r + 0.1, 0.07, 28), [e * (GA - 0.13), 0, 0], [0, 0, PI / 2]).add('brass', cyl(0.14, 0.28, 14), [e * GA, 0, 0], [0, 0, PI / 2]); for (let i = 0; i < 4; i++) b.add('steelDark', cyl(r * 0.2, 0.22, 10), [e * GA, Math.cos(i * PI / 2) * r * 0.6, Math.sin(i * PI / 2) * r * 0.6], [0, 0, PI / 2]); } b.add('steelDark', cyl(0.09, GA * 2, 8), [0, 0, 0], [0, 0, PI / 2]); b.flush(); W.push({ g, r }); };
  { const b = K.bag(loco), R = M('paintRed'), T = M('paintTeal');
    b.add(R, rbox(2.1, 0.42, 5.3, 0.1), [0, 1.0, 0]).add('steelDark', rbox(1.7, 0.4, 4.8, 0.08), [0, 0.7, 0]).add('brass', rbox(2.16, 0.07, 5.34, 0.02), [0, 1.2, 0]);
    b.add(T, cyl(0.86, 3.1, 36), [0, 2.02, 0.75], [PI / 2, 0, 0]); for (const z of [-0.6, 0.5, 1.6]) b.add('brass', new THREE.TorusGeometry(0.87, 0.05, 8, 36), [0, 2.02, z]); b.add('steelDark', lathe([[0, 0.5], [0.5, 0.48], [0.8, 0.3], [0.9, 0], [0, 0]], 36), [0, 2.02, 2.3], [PI / 2, 0, 0]);
    b.add('brass', lathe([[0, 0], [0.42, 0], [0.46, 0.1], [0.46, 0.42], [0.38, 0.44], [0.36, 0.2], [0, 0.16]], 26), [0, 2.35, 2.55], [PI / 2, 0, 0]);
    b.add('steelDark', lathe([[0.3, 0], [0.26, 0.5], [0.3, 0.9], [0.5, 1.25], [0.52, 1.35], [0.42, 1.36], [0.2, 0.9], [0, 0.9]], 26), [0, 2.7, 2.0]).add('brass', new THREE.TorusGeometry(0.51, 0.05, 8, 28), [0, 4.0, 2.0], [PI / 2, 0, 0]);
    b.add(T, rbox(2.2, 1.6, 1.8, 0.1), [0, 1.98, -1.7]).add('steelDark', rbox(1.0, 0.8, 0.1, 0.05), [0, 2.1, -2.62]); for (const e of [-1, 1]) b.add(M('glowWarm'), rbox(0.06, 0.72, 0.95, 0.03), [e * 1.1, 2.24, -1.7], [0, 0, 0], 1, 0).add('brass', rbox(0.08, 0.08, 1.1, 0.02), [e * 1.12, 1.84, -1.7]).add('brass', rbox(0.08, 0.08, 1.1, 0.02), [e * 1.12, 2.62, -1.7]);
    b.add('woodLight', rbox(2.7, 0.16, 4.0, 0.05), [0, ROOF - 0.08, -0.72], [0, 0, 0], 1, 0.3).add(R, rbox(2.84, 0.1, 4.14, 0.04), [0, ROOF - 0.2, -0.72]); for (const e of [-1, 1]) { b.add('brass', cyl(0.035, 3.9, 8), [e * 1.32, ROOF + 0.24, -0.72], [PI / 2, 0, 0]); for (const z of [-2.6, -1.4, -0.1, 1.1]) b.add('brass', cyl(0.035, 0.26, 8), [e * 1.32, ROOF + 0.12, z]); }
    const s = new THREE.Shape(); s.moveTo(-1.15, 0); s.lineTo(1.15, 0); s.lineTo(0.8, 0.75); s.lineTo(-0.8, 0.75); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false }); b.add(R, g, [0, 0.15, 2.8], [-0.5, 0, 0]); for (let i = 0; i < 6; i++) b.add('brass', cyl(0.05, 0.8, 8), [-0.85 + i * 0.34, 0.5, 2.98], [-0.5, 0, 0]);
    b.add('steelDark', cyl(0.12, 0.7, 10), [0, 0.95, -2.8], [PI / 2, 0, 0]); b.flush(); }
  const lampM = new THREE.MeshStandardMaterial({ color: '#fff2d0', emissive: '#ffcf80', emissiveIntensity: 9 }), lamp = new THREE.Mesh(ball(0.32, 18, 12), lampM); lamp.position.set(0, 2.35, 2.82); lamp.scale.z = 0.5; loco.add(lamp);
  for (const z of [1.55, 0.1, -1.6]) wheels(loco, z, 0.58);
  const rods = new THREE.Group(); loco.add(rods); { const b = K.bag(rods); for (const e of [-1, 1]) b.add('steel', rbox(0.1, 0.16, 3.4, 0.04), [e * (GA + 0.18), 0, 0]); b.flush(); }
  const key = new THREE.Group(); key.position.set(-1.0, 2.1, 0.4); loco.add(key); { const b = K.bag(key); b.add('brass', cyl(0.1, 0.7, 12), [-0.3, 0, 0], [0, 0, PI / 2]); for (const e of [-1, 1]) b.add('brass', new THREE.TorusGeometry(0.34, 0.09, 8, 22), [-0.7, e * 0.4, 0], [0, PI / 2, 0]); b.flush(); }
  { const b = K.bag(wagon), Y = M('paintYellow');
    b.add('steelDark', rbox(1.9, 0.36, 5.1, 0.08), [0, 0.86, 0]).add(Y, rbox(2.3, 1.72, 4.9, 0.08), [0, 1.92, 0]); for (let i = 0; i < 9; i++) for (const e of [-1, 1]) b.add('steelDark', rbox(0.03, 1.66, 0.04, 0.01), [e * 1.16, 1.92, -2.2 + i * 0.55]);
    for (const e of [-1, 1]) { b.add('paintRed', rbox(0.08, 1.4, 1.5, 0.04), [e * 1.18, 1.86, 0]).add('brass', cyl(0.07, 0.3, 10), [e * 1.26, 1.86, 0.5]); for (const y of [1.12, 2.72]) b.add('paintRed', rbox(0.08, 0.14, 4.96, 0.03), [e * 1.17, y, 0]); }
    const plateM = new THREE.MeshStandardMaterial({ roughness: 0.6, map: canvasTex(512, 160, (g, w, h) => { g.fillStyle = '#f2e6c6'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8c2219'; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16); g.fillStyle = '#2a2320'; g.font = `700 74px ${HAND}`; g.textAlign = 'center'; g.fillText('工坊铁路 07', w / 2, 106); }) }); b.add(plateM, new THREE.PlaneGeometry(2.0, 0.62), [0, 2.0, -2.47], [0, PI, 0], 1, 0).add(plateM, new THREE.PlaneGeometry(2.0, 0.62), [0, 2.0, 2.47], [0, 0, 0], 1, 0);
    b.add('woodLight', rbox(2.7, 0.16, 5.4, 0.05), [0, ROOF - 0.08, 0], [0, 0, 0], 1, 0.3).add('paintRed', rbox(2.84, 0.1, 5.5, 0.04), [0, ROOF - 0.2, 0]); for (const e of [-1, 1]) b.add('brass', cyl(0.12, 0.6, 10), [0, 0.95, e * 2.85], [PI / 2, 0, 0]); for (const e of [-0.8, 0.8]) b.add(M('emissiveRed'), ball(0.13, 12, 8), [e, 1.2, -2.6], [0, 0, 0], 1, 0); b.flush(); }
  wheels(wagon, 1.6, 0.52); wheels(wagon, -1.6, 0.52);
  let a = 0; return { cars: [loco, wagon], loco, wagon, lampM, roll(ds) { a += ds / 0.55; W.forEach((w) => { w.g.rotation.x += ds / w.r; }); rods.position.set(0, 0.58 + Math.cos(a) * 0.26, -0.02 + Math.sin(a) * 0.26); key.rotation.x += ds * 0.35; } };
}

// ───────── 路边的东西（局部坐标：原点在轨面，+Z 是行进方向，-X 在行进方向的右手边）─────────
const stripe = (a, b2) => { const t = canvasTex(128, 32, (g) => { g.fillStyle = a; g.fillRect(0, 0, 128, 32); g.fillStyle = b2; for (let i = -1; i < 4; i++) { g.beginPath(); g.moveTo(i * 42, 32); g.lineTo(i * 42 + 20, 32); g.lineTo(i * 42 + 40, 0); g.lineTo(i * 42 + 20, 0); g.fill(); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.22 }); };
let SM = null; export const stripes = () => (SM = { low: stripe('#f0b52a', '#1c1814'), high: stripe('#e9e2d2', '#c22f1c') });
const textBoard = (w, h, draw) => new THREE.MeshStandardMaterial({ roughness: 0.75, emissive: '#ffffff', emissiveIntensity: 0.16, map: canvasTex(w, h, draw) });
export const pic = (txt, bg, fg, w = 256, h = 160, fs = 92) => { const m = textBoard(w, h, (g) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; const L = txt.split('\n'); g.font = `700 ${fs}px ${HAND}`; L.forEach((s, i) => g.fillText(s, w / 2, h / 2 + 6 + (i - (L.length - 1) / 2) * fs * 1.12)); }); m.emissiveMap = m.map; return m; };

// 横梁：low 要跳，high 要趴；left / right 是吊着的东西，靠另一边躲
export function beam(K, b, kind, SMt) {
  const post = (x, h) => b.add('steelDark', cyl(0.14, h + 9, 10), [x, h / 2 - 4.5, 0]);
  if (kind === 'low') { post(-2.4, ROOF + 0.9); post(2.4, ROOF + 0.9); b.add(SMt.low, rbox(5.2, 0.5, 0.34, 0.08), [0, ROOF + 0.36, 0], [0, 0, 0], 1, 0.6); b.add('brass', cyl(0.24, 0.42, 16), [-2.4, ROOF + 0.36, 0], [PI / 2, 0, 0]).add('brass', cyl(0.24, 0.42, 16), [2.4, ROOF + 0.36, 0], [PI / 2, 0, 0]); }
  else if (kind === 'high') { post(-2.6, ROOF + 2.6); post(2.6, ROOF + 2.6); b.add(SMt.high, rbox(5.6, 1.15, 0.36, 0.08), [0, ROOF + 1.72, 0], [0, 0, 0], 1, 0.45); b.add('steelDark', rbox(5.6, 0.12, 0.5, 0.04), [0, ROOF + 1.1, 0]).add('steelDark', rbox(5.6, 0.12, 0.5, 0.04), [0, ROOF + 2.34, 0]); }
  else { const e = kind === 'left' ? 1 : -1; post(e * 3.2, ROOF + 4.4); b.add('steelDark', rbox(4.6, 0.22, 0.22, 0.05), [e * 1.2, ROOF + 4.3, 0]); b.add('steel', cyl(0.04, 1.4, 6), [e * 0.85, ROOF + 3.6, 0]); // 吊着一只旧靴子
    const L = K.M('leather'); b.add(L, rbox(1.3, 1.9, 1.2, 0.3, 3), [e * 0.85, ROOF + 2.0, 0]).add(L, rbox(1.3, 0.9, 2.2, 0.35, 3), [e * 0.85, ROOF + 0.85, -0.5]).add('rubber', rbox(1.36, 0.2, 2.3, 0.06), [e * 0.85, ROOF + 0.4, -0.5]).add('brass', rbox(1.36, 0.14, 0.2, 0.04), [e * 0.85, ROOF + 2.3, -0.62]); }
}
const COVER = { paintRed: '#e0604e', paintTeal: '#5cb89c', paintYellow: '#f0bd62', leather: '#6f8fd8' }, bx = (w, h, d) => new THREE.BoxGeometry(w, h, d);
function book(b, w, h, d, cover) { // 省面版：同 x1a-kit 的书，只有封面留圆角
  const t = 0.1, c = b.mats.get('fabric', { color: new THREE.Color(COVER[cover]).multiplyScalar(2) }); b.add(c, bx(w, t, d), [0, t / 2, 0]).add(c, bx(w, t, d), [0, h - t / 2, 0]).add(c, rbox(w, h, t * 1.6, 0.07), [0, h / 2, d / 2 - t * 0.6]); b.add('paper', bx(w - 0.24, h - t * 1.6, d - 0.26), [0, h / 2, -0.06]);
  for (const x of [-0.36, -0.28, 0.28, 0.36]) b.add('brass', bx(0.06, h * 0.86, 0.03), [x * w, h / 2, d / 2 + 0.03]); b.add('brass', bx(w * 0.34, h * 0.34, 0.03), [0, h / 2, d / 2 + 0.025]);
}
export function bookTower(b, h, w = 6, d = 4.6) { const C = ['paintRed', 'leather', 'paintTeal', 'paintYellow']; let y = 0, i = Math.floor(rnd(0, 4)); while (y < h - 0.5) { const t = Math.min(rnd(1.2, 2.4), h - y); book(b.at([rnd(-0.4, 0.4), y, rnd(-0.3, 0.3)], [0, rnd(-0.16, 0.16), 0]), w * rnd(0.86, 1.05), t, d * rnd(0.9, 1.05), C[i++ % 4]); y += t; } }
