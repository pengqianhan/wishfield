// 捕鼠夹将军：模型 + 程序骨骼动画（弹簧姿态参数、四腿落地 IK）。战斗逻辑在 ch3.js。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp;

// ---------- 小零件搭建：同一根骨头、同一种材质合并成一个网格 ----------
export class Kit {
  constructor(mat) { this.mat = mat; this.map = new Map(); }
  add(geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scale = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.clearGroups();
    const s = Array.isArray(scale) ? V(...scale) : V(scale, scale, scale);
    g.applyMatrix4(new THREE.Matrix4().compose(V(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), s));
    if (!this.map.has(mat)) this.map.set(mat, []);
    this.map.get(mat).push(g);
    return this;
  }
  build(parent, { cast = true, receive = true } = {}) { // cast 可以是材质名列表：只让大件投影，省绘制
    const out = [];
    for (const [mat, list] of this.map) {
      const m = new THREE.Mesh(mergeGeometries(list, false), typeof mat === 'string' ? this.mat(mat) : mat);
      m.castShadow = Array.isArray(cast) ? cast.includes(mat) : cast; m.receiveShadow = receive;
      parent.add(m); out.push(m);
    }
    this.map.clear();
    return out;
  }
}
export const G = {
  box: (x, y, z, r = 0.06) => new RoundedBoxGeometry(x, y, z, 2, Math.min(r, x / 2.1, y / 2.1, z / 2.1)),
  cyl: (r1, r2, h, n = 20, open = false) => new THREE.CylinderGeometry(r1, r2, h, n, 1, open),
  sph: (r, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h),
  tor: (r, t, a = 10, b = 28, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, a, b, arc),
  cone: (r, h, n = 10) => new THREE.ConeGeometry(r, h, n),
  lathe(pts, n = 32) { // 轮廓走向决定正反面，自动摆正
    let a = 0; for (let i = 1; i < pts.length; i++) a += (pts[i][0] + pts[i - 1][0]) * (pts[i][1] - pts[i - 1][1]);
    return new THREE.LatheGeometry((a < 0 ? [...pts].reverse() : pts).map((p) => new THREE.Vector2(p[0], p[1])), n);
  },
  tube: (pts, r, seg = 40, n = 8, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), closed, 'catmullrom', 0.2), seg, r, n, closed),
  // 沿 +Z、长 len 的弹簧
  helix(radius, wire, turns, len = 1, seg = 22, sides = 7) {
    const c = new THREE.Curve();
    c.getPoint = (t, o = V()) => {
      const k = clamp((t * (turns + 1.6) - 0.8) / turns, 0, 1), a = t * (turns + 1.6) * Math.PI * 2;
      return o.set(Math.cos(a) * radius, Math.sin(a) * radius, k * len);
    };
    return new THREE.TubeGeometry(c, Math.round(turns * seg), wire, sides, false);
  },
  gear(r, h, teeth, hole = 0.25, lo = false) {
    const s = new THREE.Shape(), n = teeth * 4;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, rr = i % 4 < 2 ? r : r * 0.84;
      s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr);
    }
    const p = new THREE.Path(); p.absarc(0, 0, r * hole, 0, Math.PI * 2, true); s.holes.push(p);
    if (hole < 0.35 && !lo) for (let i = 0; i < 4; i++) { const q = new THREE.Path(), a = i * Math.PI / 2 + 0.4; q.absarc(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.15, 0, Math.PI * 2, true); s.holes.push(q); }
    const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: !lo, bevelSize: h * 0.12, bevelThickness: h * 0.12, bevelSegments: 1, curveSegments: lo ? 4 : 10 });
    g.translate(0, 0, -h / 2); return g;
  },
  // 开口扳手：沿 +Z，长 len，另一头是圆环
  wrench(len, w = 0.34, t = 0.2) {
    const s = new THREE.Shape(), R = w * 1.5, cy = len - R * 0.25;
    const a0 = Math.asin((w * 0.5) / R);
    s.absarc(0, 0, R, Math.PI / 2 + a0, Math.PI / 2 - a0 + Math.PI * 2, false);
    s.lineTo(w * 0.5, cy - R * Math.cos(a0));
    s.absarc(0, cy, R, -Math.PI / 2 + a0, Math.PI * 0.32, false);
    s.lineTo(R * 0.34, cy + R * 0.05); s.lineTo(-R * 0.34, cy + R * 0.05);
    s.absarc(0, cy, R, Math.PI * 0.68, Math.PI * 1.5 - a0, false);
    s.closePath();
    const h = new THREE.Path(); h.absarc(0, 0, R * 0.55, 0, Math.PI * 2, true); s.holes.push(h);
    const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelSize: 0.045, bevelThickness: 0.045, bevelSegments: 2, curveSegments: 14 });
    g.translate(0, 0, -t / 2); g.rotateX(Math.PI / 2); return g; // y→z
  },
};
// 取材质；材质模块缺项时给个能看的替代
const ALIAS = { // 本章专用配色：照片贴图偏橙，用偏冷的底色拉回来
  wallWood: ['woodLight', { color: 0xb0b1ce }], beamWood: ['woodLight', { color: 0x807e92 }], trapWood: ['woodLight', { color: 0xf4eaeb }], logSide: ['woodLight', { color: 0xc7bdc2 }],
  walnut: ['woodLight', { color: 0xb59c98 }], scrap: ['rust', { color: 0x877e9f }], canRust: ['rust', { color: 0xcda4b2 }], tin: ['steel', { color: 0xbdb5a4, roughness: 0.62 }], frameWood: ['plaster', { color: 0xcdfcff }],
};
export function safeMats(game) {
  const cache = {}, fb = { wood: 0x6b4a2e, woodLight: 0xb08a5a, steel: 0x9aa0a6, steelDark: 0x44484c, brass: 0xb8923f, copper: 0xa8623a, rust: 0x7a4326, paintRed: 0x8f2a20, paintTeal: 0x2c6a66, paintYellow: 0xc79a2e, rubber: 0x1c1c1e, emissiveRed: 0xff2a10, paper: 0xd8cbb0 };
  return (name, over) => {
    if (ALIAS[name]) [name, over] = ALIAS[name];
    const k = name + (over ? JSON.stringify(over) : '');
    if (cache[k]) return cache[k];
    let m; try { m = game.mats.get(name, over); } catch { /* 缺项 */ }
    if (!m) { m = new THREE.MeshStandardMaterial({ color: fb[name] ?? 0x888078, roughness: 0.6, metalness: /steel|brass|copper/.test(name) ? 0.9 : 0.05, ...over }); if (name === 'emissiveRed') { m.emissive.set(0xff2a10); m.emissiveIntensity = 2; } }
    return (cache[k] = m);
  };
}

const REST = { rearY: 3.1, rearZ: -2.0, chestY: 4.5, chestZ: 0.9, chestPitch: -0.12, headX: 0, headY: 6.0, headZ: 2.0, headPitch: 0.12, headYaw: 0, headRoll: 0, jaw: 0.18, plate: 0, roll: 0, brow: 0.2 };

export function createBoss(game) {
  const mat = safeMats(game), scene = game.scene;
  const rig = new THREE.Group(); rig.name = 'trap-general'; scene.add(rig);
  const root = new THREE.Group(); rig.add(root);
  const mk = (p = root) => { const g = new THREE.Group(); p.add(g); return g; };
  const wuv = (g, s = 0.25) => { try { return game.mats.worldUV(g, s) ?? g; } catch { return g; } };

  // 自己的可变材质（暴怒时弹簧烧红、眼睛亮度）
  const own = [];
  const springMat = mat('steel').clone(); springMat.emissive.set(0xff2200); springMat.emissiveIntensity = 0; springMat.emissiveMap = null; own.push(springMat);
  const eyeMat = new THREE.MeshPhysicalMaterial({ color: 0x5a0d08, emissive: 0xff1c08, emissiveIntensity: 1.5, roughness: 0.08, clearcoat: 1 }); own.push(eyeMat);
  const heartMat = new THREE.MeshStandardMaterial({ color: 0x3a1208, emissive: 0xff6a1a, emissiveIntensity: 1.2, roughness: 0.4 }); own.push(heartMat);
  const olive = mat('paintTeal', { color: 0x767a4a });

  const nodes = { rear: mk(), chest: mk(), head: mk(), spine: mk(), neck: mk() };
  const { rear, chest, head, spine, neck } = nodes;

  // ---------- 头：捕鼠夹 ----------
  const lower = mk(head), upper = mk(head), face = mk(head); // 下板、上夹杆、脸
  let k = new Kit(mat);
  k.add(wuv(G.box(3.5, 0.44, 4.6, 0.08)), 'trapWood', [0, -0.45, 1.6]);
  k.add(wuv(G.box(3.62, 0.16, 0.4, 0.04)), 'rust', [0, -0.3, 3.3]).add(wuv(G.box(3.62, 0.5, 0.18, 0.04)), 'rust', [0, -0.45, -0.66]);
  k.add(G.cyl(0.13, 0.13, 3.9, 14), 'steelDark', [0, -0.05, 0], [0, 0, Math.PI / 2]);
  for (const s of [-1, 1]) { // 扭簧 + 压线钉
    const h = G.helix(0.32, 0.075, 5, 1.0, 16); h.rotateY(Math.PI / 2);
    k.add(h, 'steel', [s > 0 ? 0.45 : -1.45, -0.03, 0]);
    k.add(G.tube([[s * 1.62, -0.2, 0.2], [s * 1.62, -0.12, 1], [s * 1.6, -0.18, 1.8]], 0.05, 12, 6), 'steel');
    k.add(G.tor(0.2, 0.05, 6, 14, Math.PI), 'steel', [s * 1.62, -0.22, 1.4]);
  }
  k.add(G.box(1.3, 0.07, 1.5, 0.03), 'rust', [0, -0.12, 1.75], [0.12, 0, 0]); // 诱饵踏板 = 舌头
  k.add(G.tube([[0, -0.16, 1], [0.05, 0, 0.5], [0, 0.02, 0]], 0.05, 12, 6), 'steel');
  k.add(G.cyl(0.42, 0.5, 0.42, 3), mat('paintYellow', { color: 0xe0a63a }), [0.1, 0.13, 1.95], [0, 0.5, 0]); // 奶酪
  // 下排牙：钉子
  for (let i = 0; i < 7; i++) k.add(G.cone(0.13, 0.62, 8), 'steel', [-1.5 + i * 0.5, 0, 3.72 + Math.sin(i * 2) * 0.05], [0.12, 0, Math.sin(i * 7) * 0.12]);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.add(G.cone(0.11, 0.48, 8), 'rust', [s * 1.6, -0.04, 1.0 + i * 0.65], [0, 0, s * 0.1]);
  for (let i = 0; i < 3; i++) k.add(G.box(2.0 - i * 0.05, 0.03, 0.14, 0.01), 'paintRed', [0, -0.68, 1.4 + i * 0.35]); // 军衔条
  k.build(lower, { cast: ['trapWood', 'steel'] });

  k = new Kit(mat);
  const bail = [[-1.55, 0, 0], [-1.6, 0.12, 1.5], [-1.58, 0.1, 3.2], [-1.35, 0.08, 3.62], [0, 0.1, 3.72], [1.35, 0.08, 3.62], [1.58, 0.1, 3.2], [1.6, 0.12, 1.5], [1.55, 0, 0]];
  k.add(G.tube(bail, 0.16, 90, 9), 'steelDark');
  k.add(G.tube([[-1.58, 0.12, 2.0], [0, 0.42, 2.05], [1.58, 0.12, 2.0]], 0.1, 24, 7), 'steel');
  for (let i = 0; i < 6; i++) k.add(G.cone(0.14, 0.72, 8), 'steel', [-1.25 + i * 0.5, -0.24, 3.66], [Math.PI, 0, Math.sin(i * 5) * 0.14]);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.add(G.cone(0.12, 0.55, 8), 'steel', [s * 1.58, -0.12, 1.55 + i * 0.6], [Math.PI, 0, 0]);
  k.build(upper, { cast: ['steelDark'] }); k = new Kit(mat);
  // 颅骨：半圆弯铁皮（开口朝下）
  const skull = new THREE.CylinderGeometry(1.5, 1.62, 2.1, 28, 1, false, Math.PI / 2, Math.PI);
  skull.rotateX(Math.PI / 2); skull.scale(1, 0.62, 1);
  k.add(wuv(skull, 0.3), 'canRust', [0, 0.12, 0.85]);
  k.add(G.tor(1.56, 0.07, 6, 28, Math.PI), 'steelDark', [0, 0.12, 1.88], [0, 0, 0], [1, 0.62, 1]);
  for (let i = 0; i < 5; i++) { const a = 0.35 + i * 0.61; k.add(G.sph(0.08, 8, 6), 'brass', [Math.cos(a) * 1.58, 0.12 + Math.sin(a) * 0.99, 1.7]); }
  // 眼座
  for (const s of [-1, 1]) {
    k.add(G.cyl(0.5, 0.42, 0.42, 20), 'brass', [s * 0.78, 0.92, 1.75], [Math.PI / 2 - 0.12, 0, 0]);
    k.add(G.tor(0.48, 0.07, 8, 22), 'steelDark', [s * 0.78, 0.94, 1.97], [-0.12, 0, 0]);
  }
  // 胡子：钢丝刷
  const straw = mat('paintYellow', { color: 0xb08d52 });
  for (const s of [-1, 1]) for (let i = 0; i < 18; i++) {
    const a = s * (0.8 + (i % 9) * 0.12), l = 1.0 + ((i * 37) % 10) * 0.04;
    const g = G.cone(0.05, l, 5); g.translate(0, l / 2, 0);
    k.add(g, straw, [s * 0.1, 0.36 + (i > 8 ? 0.09 : 0), 2.16 + (i % 3) * 0.05], [0.42, 0, -a - s * 0.55]);
  }
  k.add(G.box(0.62, 0.24, 0.26, 0.06), 'wood', [0, 0.42, 2.15]).add(G.sph(0.24, 14, 10), 'paintRed', [0, 0.72, 2.12]);
  // 头盔：罐头底 + 图钉尖
  k.add(G.lathe([[0, 1.02], [0.5, 1.0], [1.0, 0.82], [1.3, 0.42], [1.38, 0], [1.42, -0.06], [1.86, -0.2], [1.88, -0.27], [1.4, -0.16], [1.3, -0.05]], 36), olive, [0, 1.0, 0.55], [0.1, 0, 0]);
  k.add(G.tor(1.4, 0.06, 6, 36), 'brass', [0, 1.02, 0.55], [Math.PI / 2 + 0.1, 0, 0]);
  k.add(G.lathe([[0, 0.95], [0.05, 0.6], [0.09, 0.22], [0.34, 0.16], [0.42, 0.05], [0.4, 0]], 18), 'brass', [0, 1.98, 0.64], [0.1, 0, 0]);
  k.add(G.gear(0.36, 0.09, 9, 0.2), 'brass', [0, 1.55, 1.78], [-0.4, 0, 0]);
  k.build(face, { cast: ['canRust', olive] });
  const eyes = mk(face);
  k = new Kit(mat);
  for (const s of [-1, 1]) k.add(G.lathe([[0, 0.55], [0.22, 0.5], [0.4, 0.3], [0.42, 0.08], [0.3, -0.15]], 18), eyeMat, [s * 0.78, 0.94, 1.95], [Math.PI / 2 - 0.12, 0, 0]);
  k.build(eyes, { cast: false });
  const brows = [-1, 1].map((s) => { const b = mk(face); b.position.set(s * 0.8, 1.36, 2.18); new Kit(mat).add(G.box(1.1, 0.2, 0.36, 0.05), 'steelDark').add(G.cyl(0.08, 0.08, 0.4, 8), 'steelDark', [s * 0.35, 0.02, 0], [Math.PI / 2, 0, 0]).build(b, { cast: false }); return b; });

  // ---------- 胸：罐头盔甲 + 发条心脏 ----------
  const canPts = [[1.2, 0], [1.42, 0.04], [1.46, 0.14]];
  for (let i = 0; i < 9; i++) canPts.push([1.4 + (i % 2) * 0.07, 0.3 + i * 0.2]);
  canPts.push([1.46, 2.12], [1.42, 2.22], [1.22, 2.2], [1.2, 2.0], [1.2, 1.2], [0, 1.15]);
  k = new Kit(mat);
  k.add(G.lathe(canPts, 40), 'canRust', [0, 0, -1.1], [Math.PI / 2, 0, 0]);
  k.add(G.tor(1.44, 0.09, 8, 40), 'steelDark', [0, 0, 1.08]).add(G.tor(1.46, 0.07, 8, 40), 'steelDark', [0, 0, -0.95]);
  for (const s of [-1, 1]) { // 肩章：啤酒瓶盖
    const cap = G.lathe([[0, 0.3], [0.7, 0.3], [0.82, 0.2], [0.94, -0.12], [0.86, -0.12], [0.74, 0.16], [0, 0.2]], 42), p = cap.attributes.position;
    for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)), a = Math.atan2(p.getZ(i), p.getX(i)); if (r > 0.75) { const f = 1 + Math.cos(a * 21) * 0.045; p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); } }
    cap.computeVertexNormals();
    k.add(cap, 'paintRed', [s * 1.55, 0.72, 0.15], [0, 0, -s * 0.75]);
    for (let i = 0; i < 6; i++) k.add(G.cyl(0.035, 0.05, 0.55, 6), 'brass', [s * (1.95 + (i % 2) * 0.03), 0.22, -0.4 + i * 0.22]); // 流苏
    k.add(G.cyl(0.32, 0.32, 0.6, 18), 'steelDark', [s * 1.55, -0.1, 0.2], [0, 0, Math.PI / 2]);
  }
  k.add(G.cyl(0.62, 0.7, 0.35, 22), 'steelDark', [0, 1.35, 0.2], [0.35, 0, 0]);
  k.build(chest, { cast: ['canRust', 'paintRed'] });
  const heart = mk(chest); heart.position.set(0, 0, 0.72);
  k = new Kit(mat);
  k.add(G.sph(0.52, 22, 16), heartMat).add(G.tor(0.62, 0.07, 8, 24), 'brass').add(G.tor(0.58, 0.05, 8, 24), 'brass', [0, 0, 0], [0, Math.PI / 2, 0]);
  k.add(G.gear(0.95, 0.12, 16, 0.55), 'brass', [0, 0, -0.18]).add(G.gear(0.42, 0.12, 9, 0.2), 'brass', [0.78, 0.62, 0.02]);
  k.build(heart, { cast: false });
  const tin = 'tin'; // 罐头盖：发乌的马口铁
  const plate = mk(chest); plate.position.set(0, 1.3, 1.16); // 上缘铰链
  k = new Kit(mat);
  k.add(wuv(G.lathe([[0, 0.05], [0.4, 0.06], [0.45, 0.11], [0.85, 0.11], [0.9, 0.05], [1.2, 0.05], [1.3, 0.13], [1.36, 0.1], [1.34, 0], [0, -0.03]], 40), 0.3), tin, [0, -1.3, 0], [Math.PI / 2, 0, 0]);
  k.add(G.cyl(0.1, 0.1, 1.0, 10), 'brass', [0, 0, 0], [0, 0, Math.PI / 2]);
  for (let i = 0; i < 3; i++) { // 勋章：纽扣、齿轮、硬币
    const x = -0.62 + i * 0.44, y = -0.95 - (i % 2) * 0.08;
    k.add(G.box(0.24, 0.36, 0.04, 0.01), 'paintRed', [x, y + 0.26, 0.16]);
    k.add(i === 1 ? G.gear(0.2, 0.06, 8, 0.2) : G.cyl(0.18, 0.18, 0.06, 16), 'brass', [x, y - 0.05, 0.18], i === 1 ? [0, 0, 0] : [Math.PI / 2, 0, 0]);
  }
  k.build(plate, { cast: [tin] });

  // ---------- 臀：旧木块 + 发条盒 + 钥匙 ----------
  k = new Kit(mat);
  k.add(wuv(G.box(2.3, 1.5, 1.5, 0.14)), 'trapWood', [0, 0, 0.1]);
  k.add(G.cyl(0.95, 0.95, 0.7, 30), 'brass', [0, 0.1, -0.9], [Math.PI / 2, 0, 0]).add(G.tor(0.95, 0.08, 8, 32), 'steelDark', [0, 0.1, -1.24]);
  k.add(wuv(G.box(2.44, 0.34, 1.62, 0.05)), 'rust', [0, -0.35, 0.1]);
  for (const s of [-1, 1]) k.add(G.cyl(0.36, 0.36, 0.5, 18), 'steelDark', [s * 1.32, -0.15, 0], [0, 0, Math.PI / 2]).add(G.cyl(0.2, 0.2, 0.62, 6), 'brass', [s * 1.34, -0.15, 0], [0, 0, Math.PI / 2]);
  k.add(G.gear(0.55, 0.1, 12), 'brass', [0.95, 0.75, -0.7]).add(G.gear(0.38, 0.1, 9), 'steelDark', [-0.9, 0.85, -0.72]);
  k.add(G.tube([[0, 0.7, -0.6], [0.3, 1.5, -1.1], [-0.2, 1.9, -1.6], [0.25, 2.3, -1.7]], 0.06, 24, 6), 'steelDark'); // 旗杆
  k.build(rear, { cast: ['trapWood', 'brass'] });
  const flag = mk(rear); flag.position.set(0.25, 2.3, -1.7);
  {
    const f = new THREE.PlaneGeometry(1.5, 0.95, 10, 4); f.translate(-0.75, -0.3, 0); f.rotateY(-Math.PI / 2 + 0.5);
    const m = new THREE.Mesh(f, mat('paintRed').clone()); m.material.side = THREE.DoubleSide; own.push(m.material); flag.add(m);
  }
  const key = mk(rear); key.position.set(0, 0.1, -1.3);
  k = new Kit(mat);
  k.add(G.cyl(0.14, 0.14, 0.9, 14), 'brass', [0, 0, -0.4], [Math.PI / 2, 0, 0]);
  for (const s of [-1, 1]) k.add(G.tor(0.42, 0.13, 10, 24), 'brass', [s * 0.52, 0, -0.95]);
  k.add(G.box(0.4, 0.28, 0.24, 0.05), 'brass', [0, 0, -0.92]);
  k.build(key);

  // ---------- 弹簧脊柱、脖子（按两端距离拉伸） ----------
  k = new Kit(mat); k.add(G.helix(0.98, 0.15, 6), springMat).add(G.helix(0.6, 0.09, 9), 'steelDark'); k.build(spine, { cast: [springMat] });
  k = new Kit(mat); k.add(G.helix(0.52, 0.12, 6), springMat).add((() => { const g = G.cyl(0.24, 0.24, 1, 12); g.rotateX(Math.PI / 2); g.translate(0, 0, 0.5); return g; })(), 'rubber'); k.build(neck, { cast: ['rubber'] });

  // ---------- 四条腿 ----------
  const legs = [];
  const LEG = [
    { side: -1, front: true, home: V(-2.35, 0, 2.0), hip: V(-1.85, -0.1, 0.2), a: 2.7, b: 2.9, pole: V(-1, 0.35, -0.15) },
    { side: 1, front: true, home: V(2.35, 0, 2.0), hip: V(1.85, -0.1, 0.2), a: 2.7, b: 2.9, pole: V(1, 0.35, -0.15) },
    { side: -1, front: false, home: V(-2.3, 0, -2.5), hip: V(-1.55, -0.15, 0), a: 2.2, b: 2.3, pole: V(-0.75, 0.3, -0.8) },
    { side: 1, front: false, home: V(2.3, 0, -2.5), hip: V(1.55, -0.15, 0), a: 2.2, b: 2.3, pole: V(0.75, 0.3, -0.8) },
  ];
  LEG.forEach((d, i) => {
    const up = mk(rig), lo = mk(rig), foot = mk(rig);
    let q = new Kit(mat);
    // 大腿：扳手 + 减震弹簧
    q.add(G.wrench(d.a, d.front ? 0.36 : 0.3, 0.2), d.front ? 'steel' : 'rust');
    q.add(G.cyl(0.3, 0.3, 0.62, 16), d.front ? 'steel' : 'rust');
    q.add(G.helix(0.3, 0.06, 7, d.a * 0.62, 14), springMat, [0, 0, d.a * 0.18]);
    q.build(up, { cast: [d.front ? 'steel' : 'rust'] });
    q = new Kit(mat);
    // 小腿：钳子（两根弯柄）
    for (const s of [-1, 1]) q.add(G.tube([[s * 0.12, 0, 0], [s * 0.36, 0, d.b * 0.3], [s * 0.26, 0, d.b * 0.68], [s * 0.08, 0, d.b - 0.15]], 0.13, 20, 8), d.front ? 'paintRed' : 'steelDark');
    q.add(G.cyl(0.36, 0.36, 0.5, 18), 'steelDark').add(G.cyl(0.2, 0.2, 0.66, 6), 'steelDark');
    q.add(G.helix(0.16, 0.05, 6, d.b * 0.4, 12), 'steelDark', [0, 0, d.b * 0.3]);
    q.build(lo, { cast: [d.front ? 'paintRed' : 'steelDark'] });
    q = new Kit(mat);
    q.add(G.lathe([[0, 0.62], [0.3, 0.6], [0.36, 0.42], [0.62, 0.3], [0.74, 0.12], [0.74, 0.02], [0, 0]], 24), 'rubber');
    q.add(G.tor(0.6, 0.07, 6, 24), 'brass', [0, 0.3, 0], [Math.PI / 2, 0, 0]).add(G.cyl(0.3, 0.3, 0.22, 6), 'brass', [0, 0.62, 0]);
    q.build(foot, { cast: ['rubber'] });
    legs.push({ ...d, i, group: i === 0 || i === 3 ? 0 : 1, up, lo, foot, pos: d.home.clone(), from: V(), to: V(), t: -1, dur: 0.3, over: null });
  });

  // ---------- 钢丝鞭 ----------
  const whip = mk(rig); whip.visible = false;
  const whipLen = 9.6;
  k = new Kit(mat);
  k.add(G.tube([[0, 1.6, 0], [0.1, 0.62, 1.6], [0.3, 0.42, 4], [-0.1, 0.42, 7], [-0.7, 0.45, whipLen]], 0.13, 60, 8), springMat);
  for (let i = 0; i < 5; i++) k.add(G.tor(0.26, 0.09, 6, 14), 'rust', [0.24 - i * 0.12, 0.42, 3 + i * 1.3]);
  k.add(G.cyl(0.55, 0.55, 0.5, 6), 'rust', [-0.7, 0.45, whipLen]);
  k.build(whip);

  const eyeLight = game.stage.addLight?.({ type: 'point', pos: [0, 7, 3], color: 0xff3010, intensity: 0, distance: 14 });

  // ---------- 状态 ----------
  const P = { ...REST }, T = { ...REST }, VEL = Object.fromEntries(Object.keys(REST).map((n) => [n, 0]));
  const boss = {
    rig, root, nodes, upper, lower, heart, plate, key, legs, whip, whipLen, eyeMat, heartMat, springMat,
    pos: V(0, 0, -5), vel: V(), yaw: 0, P, T, stiff: 90, damp: 0.72,
    eye: 1.5, rage: 0, sway: 1, onStep: null, onBit: null, alive: true, keySpeed: 1.2, splay: 0, shakeAmt: 0, time: 0, arenaR: 13,
    pose(p = {}, stiff = 90, damp = 0.72) { Object.assign(T, REST, p); boss.stiff = stiff; boss.damp = damp; },
    kick(p) { for (const n in p) VEL[n] += p[n]; }, // 瞬时冲量：受击、落地
    worldOf(node, x = 0, y = 0, z = 0, o = V()) { node.updateWorldMatrix(true, false); return o.set(x, y, z).applyMatrix4(node.matrixWorld); },
    snapFeet() { for (const l of legs) { l.pos.copy(home(l)); l.pos.y = 0; l.t = -1; l.over = null; } },
    legLift(i, local) { legs[i].over = local ? V(...local) : null; },
    update, shatter, reset, tidy,
    dispose() { own.forEach((m) => m.dispose()); },
  };
  const Y = V(0, 1, 0), t1 = V(), t2 = V(), hipW = V(), n = V(), perp = V(), knee = V(), side = V(), yax = V(), mtx = new THREE.Matrix4();
  function home(l, o = V()) {
    const w = 1 + boss.splay * 0.75;
    o.set(l.home.x * w, 0, l.home.z * (1 + boss.splay * 0.35)).applyAxisAngle(Y, boss.yaw);
    o.x += boss.pos.x; o.z += boss.pos.z; return o;
  }
  function orient(node, at, dir, pole) {
    side.crossVectors(pole, dir).normalize(); if (side.lengthSq() < 0.5) side.set(1, 0, 0);
    yax.crossVectors(dir, side);
    mtx.makeBasis(side, yax, dir); node.quaternion.setFromRotationMatrix(mtx); node.position.copy(at);
  }
  const Z = V(0, 0, 1);
  function stretch(node, a, b) { node.position.copy(a); t2.subVectors(b, a); const d = t2.length() || 1; node.quaternion.setFromUnitVectors(Z, t2.divideScalar(d)); node.scale.set(1, 1, d); }

  const bits = []; // 散架后的刚体碎块
  const A = V(), B = V();
  function update(dt) {
    boss.time += dt; const t = boss.time;
    if (!boss.alive) return debris(dt);
    // 姿态弹簧
    const steps = dt > 0.012 ? 2 : 1, h = Math.min(dt, 0.05) / steps;
    for (let s = 0; s < steps; s++) for (const q in P) {
      const kk = q === 'jaw' ? boss.stiff * 2.2 : boss.stiff, c = 2 * boss.damp * Math.sqrt(kk);
      VEL[q] += ((T[q] - P[q]) * kk - VEL[q] * c) * h; P[q] += VEL[q] * h;
    }
    const br = Math.sin(t * 2.1) * boss.sway, sp = Math.hypot(boss.vel.x, boss.vel.z);
    const jit = () => (boss.shakeAmt ? (Math.random() - 0.5) * boss.shakeAmt : 0);
    root.position.set(boss.pos.x + jit(), boss.pos.y, boss.pos.z + jit()); root.rotation.set(0, boss.yaw, P.roll);
    const bob = Math.min(1, sp / 5) * Math.sin(t * (6 + sp)) * 0.12;
    rear.position.set(0, Math.max(0.8, P.rearY + br * 0.05 - bob), P.rearZ); rear.rotation.set(0.12 + bob * 0.3, 0, br * 0.02);
    chest.position.set(0, Math.max(1.1, P.chestY + br * 0.09 + bob), P.chestZ); chest.rotation.set(P.chestPitch + br * 0.015, P.headYaw * 0.25, bob * 0.2);
    head.position.set(P.headX, P.headY + br * 0.13 + bob * 1.4, P.headZ); head.rotation.set(P.headPitch + br * 0.02, P.headYaw, P.headRoll + Math.sin(t * 1.3) * 0.03 * boss.sway, 'YXZ');
    const j = Math.max(-0.02, P.jaw);
    upper.rotation.x = -j * 0.98; lower.rotation.x = j * 0.44; face.rotation.x = -j * 0.2;
    plate.rotation.x = -clamp(P.plate, 0, 1.15) * 2.0;
    brows.forEach((b, i) => { b.rotation.z = (i ? 1 : -1) * (0.12 + P.brow); b.position.y = 1.36 - P.brow * 0.22; });
    key.rotation.z += boss.keySpeed * dt; flag.rotation.y = Math.sin(t * 3 + sp) * 0.18;
    const beat = Math.pow(Math.max(0, Math.sin(t * (4 + boss.rage * 4))), 6); heart.scale.setScalar(1 + beat * 0.12);
    heartMat.emissiveIntensity = 1.0 + beat * 2.2 + clamp(P.plate, 0, 1) * 1.6;
    eyeMat.emissiveIntensity += (boss.eye * 0.62 * (1 + boss.rage * 0.5) - eyeMat.emissiveIntensity) * Math.min(1, dt * 10);
    springMat.emissiveIntensity = boss.rage * (0.3 + 0.2 * Math.sin(t * 7));
    // 弹簧两端（root 局部坐标）
    stretch(spine, A.copy(rear.position).add(t1.set(0, 0.1, 0.8)), B.copy(chest.position).add(t1.set(0, -0.05, -0.85)));
    stretch(neck, A.set(0, 1.35, 0.3).applyEuler(chest.rotation).add(chest.position), B.set(0, -0.2, 0.1).applyEuler(head.rotation).add(head.position));
    root.updateMatrixWorld(true);
    // 脚步
    const moving = sp > 0.3, inAir = boss.pos.y > 0.25;
    const busy = [legs.some((l) => l.group === 0 && l.t >= 0), legs.some((l) => l.group === 1 && l.t >= 0)];
    for (const l of legs) {
      const hm = home(l, A);
      if (inAir || l.over) {
        if (l.over) B.copy(l.over).applyAxisAngle(Y, boss.yaw).add(boss.pos);
        else B.set(hm.x + (boss.pos.x - hm.x) * 0.25, boss.pos.y + (l.front ? 0.5 : 0.1), hm.z + (boss.pos.z - hm.z) * 0.25);
        l.pos.lerp(B, 1 - Math.exp(-dt * 16)); l.t = -1;
      } else if (l.t >= 0) {
        l.t += dt / l.dur; const p = Math.min(1, l.t), e = p * p * (3 - 2 * p);
        l.to.lerp(t1.copy(hm).addScaledVector(boss.vel, 0.12), Math.min(1, dt * 8)); l.to.y = 0;
        l.pos.lerpVectors(l.from, l.to, e); l.pos.y = Math.sin(p * Math.PI) * (0.55 + Math.min(0.6, sp * 0.09)) + l.from.y * (1 - e);
        if (p >= 1) { l.t = -1; l.pos.y = 0; boss.onStep?.(l.pos, sp); }
      } else {
        const d = Math.hypot(l.pos.x - hm.x, l.pos.z - hm.z);
        if (d > 5) { l.pos.copy(hm); l.pos.y = 0; }
        else if (l.pos.y > 0.02 || (!busy[1 - l.group] && d > (moving ? 0.85 : 0.4))) { l.from.copy(l.pos); l.to.copy(hm); l.t = 0; l.dur = clamp(0.34 - sp * 0.026, 0.13, 0.34); busy[l.group] = true; }
      }
      // 两段骨 IK
      (l.front ? chest : rear).localToWorld(hipW.copy(l.hip));
      const ank = B.copy(l.pos); ank.y += 0.55;
      n.subVectors(ank, hipW); const dist = clamp(n.length(), Math.abs(l.a - l.b) + 0.3, l.a + l.b - 0.02); n.normalize();
      const ca = clamp((l.a * l.a + dist * dist - l.b * l.b) / (2 * l.a * dist), -1, 1), sa = Math.sqrt(1 - ca * ca);
      const pole = t1.copy(l.pole).applyAxisAngle(Y, boss.yaw);
      perp.copy(pole).addScaledVector(n, -pole.dot(n)).normalize();
      knee.copy(hipW).addScaledVector(n, l.a * ca).addScaledVector(perp, l.a * sa);
      orient(l.up, hipW, t2.subVectors(knee, hipW).normalize(), perp);
      orient(l.lo, knee, t2.subVectors(ank, knee).normalize(), perp);
      l.foot.position.set(ank.x, ank.y - 0.55, ank.z); l.foot.rotation.set(l.pos.y * 0.5, boss.yaw, 0, 'YXZ');
    }
    if (eyeLight) { eyeLight.position.copy(boss.worldOf(head, 0, 1.2, 3.4, A)); eyeLight.intensity = boss.eye * (5 + boss.rage * 6); }
  }

  // 散架：骨头变刚体乱飞，头合死留在原地
  function shatter(dir = V(0, 0, 1)) {
    boss.alive = false; bits.length = 0; root.updateMatrixWorld(true);
    neck.visible = false; whip.visible = false;
    for (const nd of [rear, chest, spine, head, ...legs.flatMap((l) => [l.up, l.lo, l.foot])]) {
      rig.attach(nd);
      const isHead = nd === head, r = isHead ? 0.8 : nd === chest || nd === rear ? 1.2 : nd === spine ? 1 : 0.35;
      const a = Math.random() * 6.28, f = isHead ? 0 : 4 + Math.random() * 7;
      bits.push({ nd, r, v: V(Math.cos(a) * f + dir.x * 2, isHead ? 7 : 7 + Math.random() * 8, Math.sin(a) * f + dir.z * 2), w: isHead ? V() : V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(12), isHead, live: true });
    }
    upper.rotation.x = 0.03; lower.rotation.x = 0; face.rotation.x = 0;
    if (eyeLight) eyeLight.intensity = 0;
  }
  const dq = new THREE.Quaternion();
  function debris(dt) {
    for (const b of bits) {
      if (b.isHead) { const e = Math.max(0, 1 - dt * 3); b.nd.rotation.x *= e; b.nd.rotation.z *= e; }
      if (!b.live) continue;
      b.v.y -= 26 * dt; b.nd.position.addScaledVector(b.v, dt);
      const w = b.w.length(); if (w > 0.01) { dq.setFromAxisAngle(t1.copy(b.w).divideScalar(w), w * dt); b.nd.quaternion.premultiply(dq); }
      const rr = Math.hypot(b.nd.position.x, b.nd.position.z);
      if (b.nd.position.y < b.r && rr < boss.arenaR && b.v.y < 0) {
        b.nd.position.y = b.r; b.v.y *= -0.38; b.v.x *= 0.6; b.v.z *= 0.6; b.w.multiplyScalar(0.55); boss.onBit?.(b.nd.position, b);
        if (Math.abs(b.v.y) < 0.8) b.live = false;
      }
      if (b.nd.position.y < -14) { b.live = false; b.nd.visible = false; }
    }
    eyeMat.emissiveIntensity += (boss.eye - eyeMat.emissiveIntensity) * Math.min(1, dt * 4);
  }
  // 结局：头挪到一边，零件沿着八音盒两侧和背后排开，镜头这一侧留空
  function tidy(x, z, yaw) {
    const parts = bits.filter((b) => !b.isHead), step = 3.5 / Math.max(1, parts.length - 1);
    for (const b of bits) if (b.isHead) { b.nd.position.set(x, 0.72, z); b.nd.rotation.set(0, yaw, 0); b.live = false; }
    parts.forEach((b, i) => {
      const a = Math.PI - 0.18 + i * step, r = Math.min(8.6, boss.arenaR - 0.8);
      b.nd.position.set(Math.cos(a) * r, b.r, Math.sin(a) * r); b.v.set(0, 0, 0); b.live = false; b.nd.visible = true;
    });
  }
  function reset(x, z, yaw) {
    if (!boss.alive) {
      for (const nd of [rear, chest, spine, neck, head]) { root.add(nd); nd.visible = true; nd.scale.set(1, 1, 1); nd.rotation.set(0, 0, 0); }
      for (const l of legs) l.up.visible = l.lo.visible = l.foot.visible = true;
      boss.alive = true;
    }
    boss.pos.set(x, 0, z); boss.vel.set(0, 0, 0); boss.yaw = yaw; boss.splay = 0; boss.shakeAmt = 0; boss.sway = 1; boss.eye = 1.5; boss.keySpeed = 1.2;
    whip.visible = false; boss.pose(); Object.assign(P, REST); for (const q in VEL) VEL[q] = 0;
    boss.snapFeet();
  }
  return boss;
}
