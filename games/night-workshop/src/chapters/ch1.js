// 第一章《工作台》
// ── 尺寸表（1 单位 = 5 厘米；能力门槛：缺口 ≥12 或高差 ≥4.5，单人一定过不去）──
// A 桌  y0   z +12→-14   醒来、跑跳、二段跳（书阶 1.3 / 3.6）        CP0
//   缝 6.5（二段跳或冲刺）
// B 桌  y2   z -20.5→-33 提灯；布布按住飞针 → 线桥，铁铁先过          CP1
//   缝 13（线桥；钢直尺由对岸的铁铁拉倒，永久）
// C 桌  y2   z -46→-60   铁铁吸起托盘，把布布送上抽屉柜               CP2（钢尺倒下且布布过来才激活）
//   柜面高差 6；布布在上面拉开木塞，三本字典掉成台阶（永久）
// 柜顶  y8   z -60→-76   瓶盖弹射 → 罐头塔 y14.5 → 布布摆荡           CP3（台阶放下且铁铁上来才激活）
//   缝 14（摆荡；磁吸锅盖由对岸的布布放出，永久）
// D 桌  y6   z -90→-122  台灯电路：玻璃杯+电池、三个接线柱、两块压力板 CP4（铁铁也过来才激活）
//   缝 14（灯亮后卷尺弹出成桥）
// E 台  y6   z -136→-197.5 电缆盘追逐                                  CP5、CP6（中途）
//   末缝 5，电缆盘掉进去
// F 台  y6   z -202.5→-217 出口                                      CP7
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const PI = Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);

// 可重复的随机数，保证每次布景一样
let seed = 7;
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); };

// 按世界尺寸投影 UV（主法线方向），木纹默认顺着 Z / Y，turn 时顺着 X
function worldUV(g, s, turn) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  const ou = rnd(), ov = rnd();
  for (let i = 0; i < p.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
    let u, v;
    if (ny >= nx && ny >= nz) { u = p.getX(i); v = p.getZ(i); }
    else if (nx >= nz) { u = p.getY(i); v = p.getZ(i); }
    else { u = p.getX(i); v = p.getY(i); }
    if (turn) [u, v] = [v, u];
    uv[i * 2] = u * s + ou; uv[i * 2 + 1] = v * s + ov;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

const mtx = (pos = [0, 0, 0], rot = [0, 0, 0], scl = 1) => new THREE.Matrix4().compose(
  V(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
  Array.isArray(scl) ? V(...scl) : V(scl, scl, scl));

// 几何收集袋：同材质合并成一次绘制
class Bag {
  constructor(parent, mats, base = new THREE.Matrix4(), store = new Map()) { this.parent = parent; this.mats = mats; this.base = base; this.store = store; }
  at(pos, rot, scl) { return new Bag(this.parent, this.mats, this.base.clone().multiply(mtx(pos, rot, scl)), this.store); }
  add(mat, geo, pos, rot, scl, uv = 0.25, turn = false) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (scl !== undefined && scl !== 1) g.applyMatrix4(mtx(undefined, undefined, scl));
    if (uv) worldUV(g, uv, turn);
    g.applyMatrix4(this.base.clone().multiply(mtx(pos, rot)));
    const m = typeof mat === 'string' ? this.mats.get(mat) : mat;
    if (!this.store.has(m)) this.store.set(m, []);
    this.store.get(m).push(g);
    return this;
  }
  flush(shadow = true) {
    for (const [m, list] of this.store) {
      const mesh = new THREE.Mesh(mergeGeometries(list, false), m);
      mesh.castShadow = shadow && !m.transparent && !/^(brass|paper)$/.test(m.name); mesh.receiveShadow = true;
      this.parent.add(mesh);
      list.forEach((g) => g.dispose());
    }
    this.store.clear();
    return this.parent;
  }
}

// ── 几何积木 ──
const rbox = (w, h, d, r = 0.08, seg = 1) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
const cyl = (r, h, n = 24, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n);
const lathe = (pts, n = 28) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);
const tube = (pts, r, seg = 40, n = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), seg, r, n, false);
function plate(shape, depth, bevel = 0.02) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 20 });
  g.rotateX(-PI / 2); return g;
}
function nutGeo(r = 0.3, h = 0.24) {
  const s = new THREE.Shape(); for (let i = 0; i < 6; i++) { const a = i * PI / 3; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const o = new THREE.Path(); o.absarc(0, 0, r * 0.55, 0, PI * 2, true); s.holes.push(o);
  return plate(s, h);
}
function washerGeo(r = 0.35) {
  const s = new THREE.Shape(); s.absarc(0, 0, r, 0, PI * 2); const o = new THREE.Path(); o.absarc(0, 0, r * 0.45, 0, PI * 2, true); s.holes.push(o);
  return plate(s, 0.04, 0.01);
}
function screwGeo(len = 0.9) {
  const p = [[0, 0], [0.03, 0.02]]; const n = Math.round(len / 0.1);
  for (let i = 0; i < n; i++) { const y = 0.1 + i * 0.1; p.push([0.07, y], [0.1, y + 0.05]); }
  const t = 0.1 + n * 0.1; p.push([0.08, t], [0.2, t + 0.1], [0.2, t + 0.13], [0.05, t + 0.16], [0, t + 0.13]);
  return lathe(p, 8);
}
const tackGeo = () => lathe([[0.26, 0], [0.26, 0.04], [0.2, 0.08], [0.06, 0.1], [0.024, 0.12], [0.014, 0.3], [0, 0.44]], 10);

function pencil(b, len = 3.6, r = 0.09, col = 'paintYellow') {       // 平躺，沿 +X
  const g = b.at([0, r, 0], [0, 0, -PI / 2]);
  g.add(col, cyl(r, len, 6), [0, len / 2, 0]);
  g.add('woodLight', cyl(r, 0.42, 6, 0.03), [0, len + 0.21, 0]);
  g.add('steelDark', cyl(0.03, 0.1, 8, 0.005), [0, len + 0.46, 0]);
  g.add('brass', cyl(r * 1.06, 0.26, 14), [0, -0.13, 0]);
  g.add('rubber', cyl(r * 0.95, 0.2, 14), [0, -0.34, 0]);
}
function spool(b, r, h, felt) {                                       // 立着的线轴，底在原点
  b.add('woodLight', lathe([[0, 0], [r, 0], [r, h * 0.1], [r * 0.55, h * 0.2], [r * 0.5, h * 0.5], [r * 0.55, h * 0.8], [r, h * 0.9], [r, h], [r * 0.25, h], [r * 0.2, h * 0.9], [0, h * 0.9]], 26));
  const p = []; const n = 22; p.push([r * 0.5, h * 0.17]);
  for (let i = 0; i <= n; i++) { const y = h * (0.18 + 0.64 * i / n); p.push([r * 0.86, y], [r * 0.9, y + h * 0.014]); }
  p.push([r * 0.5, h * 0.84]);
  b.add(felt, lathe(p, 26));
}
const COVER = { paintRed: '#e0604e', paintTeal: '#5cb89c', paintYellow: '#f0bd62', leather: '#6f8fd8' };
function book(b, w, h, d, cover) {                                    // 平放，底面中心在原点，书脊朝 +Z
  const t = 0.1; cover = b.mats.get('fabric', { color: new THREE.Color(COVER[cover]).multiplyScalar(2) });   // 布纹照片偏暗，反照率翻倍
  b.add(cover, rbox(w, t, d, 0.05), [0, t / 2, 0]);
  b.add(cover, rbox(w, t, d, 0.05), [0, h - t / 2, 0]);
  b.add(cover, rbox(w, h, t * 1.6, 0.07), [0, h / 2, d / 2 - t * 0.6]);
  b.add('paper', rbox(w - 0.24, h - t * 1.6, d - 0.26, 0.03), [0, h / 2, -0.06]);
  for (const x of [-0.36, -0.28, 0.28, 0.36]) b.add('brass', rbox(0.06, h * 0.86, 0.03, 0.01), [x * w, h / 2, d / 2 + 0.03]);
  b.add('brass', rbox(w * 0.34, h * 0.34, 0.03, 0.01), [0, h / 2, d / 2 + 0.025]);
}
function cork(b, r = 0.5, h = 1.1) { b.add('cork', cyl(r * 0.88, h, 20, r), [0, h / 2, 0]); b.add('steel', tube([[0, h, 0], [0.02, h + 0.18, 0], [0.16, h + 0.3, 0], [0.24, h + 0.18, 0], [0.12, h + 0.06, 0]], 0.035, 16, 6)); }
function binderClip(b, s = 1) {
  const sh = new THREE.Shape(); sh.moveTo(-0.5, 0); sh.lineTo(0.5, 0); sh.lineTo(0.06, 0.75); sh.lineTo(-0.06, 0.75); sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: 1.3, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }); g.translate(0, 0, -0.65);
  const k = b.at([0, 0, 0], [0, 0, 0], s); k.add('steelDark', g);
  for (const m of [-1, 1]) k.add('steel', tube([[0.05 * m, 0.72, -0.4], [0.5 * m, 1.15, -0.25], [0.8 * m, 1.35, 0], [0.5 * m, 1.15, 0.25], [0.05 * m, 0.72, 0.4]], 0.035, 20, 6));
}
function safetyPin(b, s = 1) {
  b.at([0, 0.06, 0], [-PI / 2, 0, 0], s).add('brass', tube([[-1, 0.3, 0], [0, 0.34, 0], [1, 0.3, 0], [1.25, 0.15, 0], [1.12, 0, 0], [1, 0.14, 0], [1.1, 0.24, 0], [0.9, -0.05, 0], [0, -0.1, 0], [-1, 0.0, 0]], 0.03, 60, 6))
    .add('brass', rbox(0.34, 0.5, 0.14, 0.06), [-1.05, 0.15, 0]);
}

// ── 模型没下载时的占位：和真模型同尺寸，底面中心在原点 ──
const STAND = {
  can_rusted(b) { const p = [[0, 0], [1.2, 0], [1.25, 0.05], [1.25, 0.12], [1.17, 0.18]]; for (let i = 0; i < 9; i++) p.push([1.17, 0.35 + i * 0.27], [1.21, 0.48 + i * 0.27]); p.push([1.17, 2.8], [1.25, 2.86], [1.25, 2.96], [1.2, 3], [1.14, 3], [1.12, 2.93], [0, 2.93]); b.add('rust', lathe(p, 40)); b.add('paintRed', cyl(1.225, 1.9, 40), [0, 1.5, 0]); b.add('paper', cyl(1.235, 0.9, 40), [0, 1.5, 0]); },
  metal_toolbox(b) { b.add('paintRed', rbox(8, 4.4, 5.4, 0.25, 3), [0, 2.2, 0]); b.add('paintRed', rbox(8.05, 1.5, 5.5, 0.5, 4), [0, 5.0, 0]); b.add('steelDark', rbox(8.08, 0.12, 5.52, 0.05), [0, 4.32, 0]); for (const x of [-2.4, 2.4]) { b.add('steel', rbox(0.7, 1.1, 0.2, 0.06), [x, 4.2, 2.78]); b.add('steelDark', rbox(0.3, 0.5, 0.5, 0.05), [x * 0.8, 5.9, 0]); } b.add('steel', tube([[-1.9, 5.8, 0], [-1.7, 6.7, 0], [0, 6.8, 0], [1.7, 6.7, 0], [1.9, 5.8, 0]], 0.17, 40, 10)); },
  wooden_crate_01(b) { for (let i = 0; i < 3; i++) for (const e of [-1, 1]) { b.add('woodLight', rbox(16.4, 2.05, 0.4, 0.08), [0, 1.2 + i * 2.3, e * 3.85], [0, 0, 0], 1, 0.22, true); b.add('woodLight', rbox(0.4, 2.05, 7.4, 0.08), [e * 7.95, 1.2 + i * 2.3, 0], [0, 0, 0], 1, 0.22); } for (const x of [-7.6, 7.6]) for (const z of [-3.6, 3.6]) b.add('woodLight', rbox(0.7, 7, 0.7, 0.08), [x, 3.5, z]); for (let i = 0; i < 5; i++) b.add('woodLight', rbox(3.1, 0.35, 7.6, 0.08), [-6.4 + i * 3.2, 6.8, 0]); },
  mantel_clock_01(b) { b.add('wood', rbox(9.6, 0.5, 4.8, 0.15, 3), [0, 0.25, 0]); const s = new THREE.Shape(); s.moveTo(-4.2, 0); s.bezierCurveTo(-4, 1.2, -2.2, 0.9, -1.7, 1.6); s.absarc(0, 1.05, 1.62, Math.PI * 0.82, Math.PI * 0.18, true); s.bezierCurveTo(2.2, 0.9, 4, 1.2, 4.2, 0); const g = new THREE.ExtrudeGeometry(s, { depth: 3.4, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 3, curveSegments: 24 }); g.translate(0, 0.5, -1.7); b.add('wood', g); b.add('brass', new THREE.TorusGeometry(1.12, 0.1, 10, 40), [0, 1.55, 1.8]); b.add('paper', cyl(1.08, 0.06, 40), [0, 1.55, 1.79], [PI / 2, 0, 0]); for (let i = 0; i < 12; i++) { const a = i * PI / 6; b.add('steelDark', rbox(0.06, i % 3 ? 0.14 : 0.26, 0.03, 0.01), [Math.sin(a) * 0.9, 1.55 + Math.cos(a) * 0.9, 1.84], [0, 0, -a]); } b.add('steelDark', rbox(0.08, 0.6, 0.04, 0.02), [0.15, 1.81, 1.86], [0, 0, -0.52]).add('steelDark', rbox(0.06, 0.85, 0.04, 0.02), [0, 1.97, 1.88]); },
  Lantern_01(b) { b.add('steelDark', lathe([[0, 0], [1.1, 0], [1.15, 0.3], [0.9, 0.9], [0.6, 1.1], [0, 1.1]], 28)); b.add('steelDark', lathe([[0.75, 3.4], [0.95, 3.5], [0.6, 4.1], [0.45, 4.6], [0.55, 4.7], [0, 4.9]], 28)); for (const e of [-1, 1]) b.add('steelDark', tube([[e * 0.9, 0.9, 0], [e * 1.12, 2.2, 0], [e * 0.95, 3.7, 0]], 0.08, 20, 8)); b.add('steel', tube([[-1.1, 3.3, 0], [-0.9, 5.2, 0], [0, 5.85, 0], [0.9, 5.2, 0], [1.1, 3.3, 0]], 0.05, 40, 8)); b.add('glowWarm', new THREE.SphereGeometry(0.3, 16, 12), [0, 1.9, 0], undefined, [1, 1.8, 1]); b.add('glass', lathe([[0.55, 1.1], [0.88, 1.7], [0.88, 2.5], [0.6, 3.4]], 28)); },
  measuring_tape_01(b) { b.add('paintYellow', rbox(0.8, 1.45, 2.9, 0.3, 4), [0, 0.74, -0.2]); b.add('rubber', rbox(0.84, 0.5, 2.6, 0.2, 3), [0, 0.3, -0.2]); for (const e of [-1, 1]) b.add('steelDark', cyl(0.5, 0.06, 28), [e * 0.41, 0.8, -0.2], [0, 0, PI / 2]); b.add('steelDark', rbox(0.6, 0.12, 0.3, 0.03), [0, 0.1, 1.4]); },
  screwdriver(b, h = 4.2, c = 'paintRed') { b.add(c, lathe([[0, 0], [0.16, 0], [0.25, 0.12], [0.2, 0.5], [0.25, 0.9], [0.24, 1.5], [0.14, 1.75], [0, 1.75]], 16)); b.add('steel', cyl(0.07, h - 1.9, 12), [0, 1.75 + (h - 1.9) / 2, 0]).add('steel', rbox(0.18, 0.2, 0.05, 0.02), [0, h - 0.1, 0]); },
  flathead_screwdriver(b) { STAND.screwdriver(b, 5.2, 'paintYellow'); },
  adjustable_wrench(b) { b.add('steel', rbox(0.62, 3.8, 0.28, 0.12, 3), [0, 1.9, 0]).add('steel', rbox(1.4, 0.8, 0.5, 0.14, 3), [0, 4.0, 0]).add('steel', rbox(0.42, 0.9, 0.46, 0.1, 3), [-0.48, 4.6, 0], [0, 0, -0.15]).add('steel', rbox(0.4, 0.6, 0.42, 0.1, 3), [0.45, 4.5, 0]).add('steelDark', cyl(0.16, 0.42, 14), [0.2, 3.95, 0], [0, 0, PI / 2]); },
  combination_wrench(b) { b.add('steel', rbox(0.5, 0.26, 5, 0.1, 3), [0, 0.2, 0]).add('steel', new THREE.TorusGeometry(0.4, 0.17, 10, 24), [0, 0.2, 2.8], [PI / 2, 0, 0]).add('steel', new THREE.TorusGeometry(0.42, 0.19, 10, 24, 4.4), [0, 0.2, -2.8], [PI / 2, 0, 2.6]); },
  pliers(b) { for (const e of [-1, 1]) b.add('paintRed', tube([[e * 0.4, 0.1, 0], [e * 0.5, 1, 0], [e * 0.15, 2.1, 0]], 0.13, 24, 10)).add('steel', rbox(0.3, 1.5, 0.3, 0.1, 3), [e * 0.16, 2.8, 0], [0, 0, e * 0.06]); b.add('steelDark', cyl(0.24, 0.4, 20), [0, 2.15, 0], [PI / 2, 0, 0]); },
  small_oil_can_01(b) { b.add('paintTeal', lathe([[0, 0], [1, 0], [1.05, 0.1], [1.0, 1.4], [0.5, 2.1], [0.2, 2.3], [0, 2.3]], 32), [-1.2, 0, 0]).add('brass', tube([[-1.2, 2.2, 0], [-0.9, 3.0, 0], [0.8, 3.8, 0], [2.5, 4.6, 0]], 0.09, 40, 10)).add('steel', tube([[-2.1, 0.9, 0], [-2.7, 1.8, 0], [-2.3, 2.7, 0], [-1.3, 2.4, 0]], 0.09, 24, 8)); },
  spray_paint_bottles(b) { [['paintYellow', -1.05, 0], ['paintTeal', 0, 0.2], ['paintRed', 1.05, 0]].forEach(([m, x, z]) => { b.add('steel', lathe([[0, 0], [0.46, 0], [0.5, 0.08], [0.46, 0.14]], 28), [x, 0, z]).add(m, cyl(0.46, 3.1, 28), [x, 1.68, z]).add('steel', lathe([[0.48, 3.2], [0.44, 3.4], [0.24, 3.65], [0, 3.65]], 28), [x, 0, z]).add(m, cyl(0.36, 0.95, 24, 0.33), [x, 4.1, z]); }); },
  russian_food_cans_01(b) { for (const x of [-0.7, 0.7]) b.add('steel', lathe([[0, 0], [0.62, 0], [0.66, 0.06], [0.62, 0.14], [0.62, 1.5], [0.66, 1.58], [0.62, 1.66], [0.56, 1.6], [0, 1.6]], 32), [x, 0, 0]).add(x < 0 ? 'paintTeal' : 'paintRed', cyl(0.635, 1.2, 32), [x, 0.82, 0]); },
  lightbulb_01(b) { b.add('brass', lathe([[0, 0], [0.12, 0], [0.28, 0.1], [0.32, 0.18], [0.28, 0.26], [0.32, 0.34], [0.28, 0.42], [0.32, 0.5], [0.28, 0.6]], 20)).add('glass', lathe([[0.28, 0.6], [0.34, 0.8], [0.58, 1.2], [0.6, 1.5], [0.42, 1.85], [0, 2]], 28)); },
  cross_pein_hammer(b) { b.add('woodLight', lathe([[0, 0], [0.22, 0], [0.26, 0.6], [0.16, 2], [0.2, 5], [0, 5.2]], 14)).add('steelDark', rbox(1.1, 0.5, 0.5, 0.08, 3), [-0.4, 5.3, 0]).add('steelDark', rbox(1, 0.4, 0.4, 0.12, 3), [0.5, 5.3, 0]); },
  wooden_hammer_01(b) { b.add('woodLight', lathe([[0, 0], [0.2, 0], [0.2, 4.4], [0, 4.4]], 14)).add('woodLight', cyl(0.62, 2.2, 24), [0, 4.9, 0], [0, 0, PI / 2]); },
  handsaw_wood(b) { const w = new THREE.Shape(); w.moveTo(-6, 0.5); w.lineTo(3, 0); w.lineTo(3, 2.6); w.lineTo(-6, 1.5); const g = new THREE.ExtrudeGeometry(w, { depth: 0.08, bevelEnabled: false }); g.rotateY(-PI / 2); b.add('steelDark', g).add('woodLight', rbox(0.7, 3, 2.6, 0.3, 3), [0, 1.5, 4.4]); },
  vintage_hand_drill(b) { b.add('steelDark', cyl(0.25, 5, 16), [0, 4, 0]).add('woodLight', lathe([[0, 0], [0.5, 0], [0.6, 0.6], [0.35, 1.6], [0, 1.6]], 20), [0, 8, 0]).add('paintRed', new THREE.TorusGeometry(1.0, 0.14, 8, 32), [0.1, 5, 0.4]).add('steel', cyl(0.1, 2.4, 10), [0, 1.2, 0]).add('woodLight', cyl(0.3, 1.2, 16), [1, 5, 1.2], [PI / 2, 0, 0]); },
  rubber_duck_toy(b) { const m = b.mats.get('plaster', { color: '#e0a92c' }); b.add(m, new THREE.SphereGeometry(1, 28, 20), [0, 1.7, -0.3], undefined, [2.1, 1.7, 2.7]).add(m, new THREE.SphereGeometry(1.5, 28, 20), [0, 4.2, 1]).add(b.mats.get('plaster', { color: '#c4511f' }), rbox(1.1, 0.4, 0.9, 0.18, 3), [0, 4, 2.6]).add('rubber', new THREE.SphereGeometry(0.2, 12, 8), [0.7, 4.6, 2.2]).add('rubber', new THREE.SphereGeometry(0.2, 12, 8), [-0.7, 4.6, 2.2]); },
  book_encyclopedia_set_01(b) { ['paintRed', 'leather', 'paintTeal', 'leather', 'paintRed', 'paintYellow', 'leather', 'paintTeal'].forEach((c, i) => book(b.at([-4.75 + i * 1.36, 2.35, 0], [0, 0, PI / 2]).at([0, -0.65, 0]), 4.6 - (i % 3) * 0.2, 1.3, 3.2, c)); },
  cardboard_box_01(b) { b.add('cardboard', rbox(7.6, 6.6, 10.2, 0.06), [0, 3.3, 0]).add('paper', rbox(7.64, 0.05, 1.1, 0.01), [0, 6.62, 0]); },
  wooden_bookshelf_worn(b) { for (const x of [-13.3, 13.3]) b.add('wood', rbox(0.9, 41, 11.4, 0.1), [x, 20.5, 0]); b.add('wood', rbox(26, 40, 0.5, 0.05), [0, 20.5, -5.4]); const c = ['paintRed', 'leather', 'paintTeal', 'paintYellow']; for (let i = 0; i < 5; i++) { b.add('wood', rbox(26.6, 0.8, 11.4, 0.08), [0, 1 + i * 9.8, 0], [0, 0, 0], 1, 0.22, true); if (i < 4) for (let x = -12; x < 11;) { const w = rnd(1, 2.2), h = rnd(5.6, 8); if (rnd() > 0.14) b.add(b.mats.get('fabric', { color: COVER[c[Math.floor(rnd(0, 4))]] }), rbox(w - 0.08, h, 7, 0.12), [x + w / 2, 1.4 + i * 9.8 + h / 2, 0.6], [0, 0, rnd(-0.03, 0.03)]); x += w; } } },
};
const standIn = (name, mats) => () => { const g = new THREE.Group(); const b = new Bag(g, mats); STAND[name](b); b.flush(); g.children.forEach((m) => { if (/brass|paper|steelDark|glow/.test(m.material.name)) m.castShadow = false; }); return g; };

// ── 画布贴图 ──
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const HAND = '"Kaiti SC","STKaiti","KaiTi","Songti SC",serif';
const noteTex = (text, col) => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = col; g.fillRect(0, 0, w, h);
  const k = g.createLinearGradient(0, 0, 0, h); k.addColorStop(0, 'rgba(90,60,20,.22)'); k.addColorStop(0.18, 'rgba(0,0,0,0)'); k.addColorStop(1, 'rgba(80,50,10,.14)');
  g.fillStyle = k; g.fillRect(0, 0, w, h);
  g.fillStyle = '#2a2a3a'; g.font = `72px ${HAND}`; g.textAlign = 'center';
  text.split('\n').forEach((s, i, a) => { g.save(); g.translate(w / 2, h / 2 + 24 + (i - (a.length - 1) / 2) * 98); g.rotate(-0.03 + i * 0.015); g.fillText(s, 0, 0); g.restore(); });
});
const ringTex = () => canvasTex(512, 512, (g) => {
  for (let i = 0; i < 90; i++) {
    g.strokeStyle = `rgba(48,24,10,${0.02 + rnd() * 0.06})`; g.lineWidth = 2 + rnd() * 12;
    const a = rnd() * 6.3; g.beginPath(); g.arc(256 + rnd() * 5, 256 + rnd() * 5, 206 + rnd() * 14, a, a + 1.5 + rnd() * 3.6); g.stroke();
  }
  g.fillStyle = 'rgba(70,36,14,.07)'; g.beginPath(); g.arc(256, 256, 206, 0, 7); g.fill();
  for (let i = 0; i < 14; i++) { g.fillStyle = 'rgba(48,24,10,.3)'; g.beginPath(); g.arc(rnd() * 512, rnd() * 512, 2 + rnd() * 6, 0, 7); g.fill(); }
});

export default {
  id: 'ch1', index: 1, title: '工作台', subtitle: '八音盒停了，先把灯弄亮', music: 'ch1',
  assets: ['mantel_clock_01', 'metal_toolbox', 'wooden_crate_01', 'adjustable_wrench', 'combination_wrench', 'screwdriver', 'flathead_screwdriver',
    'measuring_tape_01', 'lightbulb_01', 'can_rusted', 'small_oil_can_01', 'Lantern_01', 'pliers',
    'cross_pein_hammer', 'handsaw_wood', 'spray_paint_bottles', 'russian_food_cans_01', 'vintage_hand_drill', 'rubber_duck_toy',
    'wooden_bookshelf_worn', 'cardboard_box_01', 'wooden_hammer_01'],

  build(game) {
    seed = 7;
    const { scene, world, stage, fx, audio, mats, players } = game;
    const [bubu, tietie] = players;
    const M = (n, o) => mats.get(n, o);

    // ── 氛围：开场偏暗，月光当主光；点灯后换成暖光 ──
    const NIGHT = {
      background: '#070a12', fog: ['#0b101c', 34, 175], hemi: ['#7d94c4', '#4a3422', 1.15],
      sun: { color: '#a9c1ee', intensity: 3.8, dir: [0.62, 0.62, -0.48] },
      exposure: 1.36, bloom: { strength: 0.5, threshold: 1.0 }, dof: { focusRange: 6, strength: 0.8 }, vignette: 0.26, tint: '#f8f8ff', env: 0.75,
    };
    const LAMP = {
      background: '#120c08', fog: ['#1c120b', 40, 190], hemi: ['#a8988a', '#5a3a20', 1.25],
      sun: { color: '#ffc58c', intensity: 3.9, dir: [-0.5, 0.72, 0.48] },
      exposure: 1.3, bloom: { strength: 0.6, threshold: 1.0 }, dof: { focusRange: 7, strength: 0.8 }, vignette: 0.28, tint: '#fffaf2', env: 0.8,
    };
    stage.setMood(NIGHT);

    game.setPath([[0, 0, 6], [0, 0, -6], [0, 3.6, -12], [0, 2, -22], [0, 2, -33], [0, 2, -46], [0, 2, -54], [0, 8, -62], [-2, 8, -72], [-2, 10, -83],
      [0, 6, -92], [0, 6, -106], [0, 6, -121], [0, 6, -137], [0, 6, -166], [0, 6, -196], [0, 6, -210]]);

    const cps = [
      { pos: [0, 0, 4], radius: 4, spawns: [[-1.4, 0, 4], [1.4, 0, 4]], killY: -5 },
      { pos: [0, 2, -24], radius: 6, spawns: [[-1.3, 2, -24], [1.3, 2, -24]], killY: -4 },
      { pos: [0, 2, -51], radius: 6, spawns: [[-1.3, 2, -51], [1.3, 2, -51]], killY: -4 },
      { pos: [1, 8, -64], radius: 6, spawns: [[0, 8, -64], [2.4, 8, -64.6]], killY: 1.5 },
      { pos: [0, 6, -97], radius: 9, spawns: [[-1.3, 6, -96], [1.3, 6, -96]], killY: 0 },
      { pos: [0, 6, -142], radius: 6, spawns: [[-1.3, 6, -142], [1.3, 6, -142]], killY: 0 },
      { pos: [0, 6, -169], radius: 4, spawns: [[-1.3, 6, -168.8], [1.3, 6, -168.8]], killY: 0 },
      { pos: [0, 6, -205.5], radius: 4, spawns: [[-1.3, 6, -205.5], [1.3, 6, -205.5]], killY: 0 },
    ];
    const cpObj = cps.map((c) => game.checkpoint(c));

    // 谜题状态（完成即锁存），也给调试用
    const S = { phase: 'intro', thread: false, ruler: false, stairs: false, launched: 0, lid: false, battery: 'cup', wires: [false, false, false], cup: 0, cover: 0, lit: false, tape: 0, gate: false, plank: false, roller: 'idle', rollerZ: 0, tray: 0 };
    const D = { S, cps };
    window.__ch1 = D;

    // ── 工具 ──
    const sections = [];
    const section = (z0, z1) => { const g = new THREE.Group(); g.userData.z = [z0, z1]; scene.add(g); sections.push(g); const b = new Bag(g, mats); b.group = g; return b; };
    const solid = (pos, size, o = {}) => world.addBox({ pos, size, ...o, data: { surface: o.s ?? 'wood', noCam: !!o.noCam } });
    const drum = (pos, radius, height, o = {}) => world.addCylinder({ pos, radius, height, ...o, data: { surface: o.s ?? 'wood', noCam: !!o.noCam } });
    const prop = (name, o) => {                                          // 道具也归进区段，远了就不画
      const r = game.prop(name, STAND[name] ? { fallback: standIn(name, mats), ...o } : o); r.mesh.userData.z = [o.pos[2] + 8, o.pos[2] - 8]; sections.push(r.mesh);
      if (/Lantern|mantel|toolbox|food_cans|bookshelf/.test(name)) r.mesh.traverse((m) => { m.castShadow = false; });   // 面数高、影子看不见的不投影
      return r;
    };
    const inst = (parent, geo, mat, items, shadow = true) => {
      const m = new THREE.InstancedMesh(geo, typeof mat === 'string' ? M(mat) : mat, items.length);
      items.forEach((it, i) => m.setMatrixAt(i, mtx(...it))); m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); parent.add(m); return m;
    };
    const tasks = [];                                                    // 简单补间
    const tween = (sec, fn, done) => tasks.push({ t: 0, sec, fn, done });
    const waits = [];                                                    // 条件触发，一次性
    const when = (test, fn) => waits.push({ test, fn });
    const both = (f) => players.every((p) => p.alive && f(p));
    const some = (f) => players.some((p) => p.alive && f(p));
    const near = (p, x, z, r) => Math.hypot(p.pos.x - x, p.pos.z - z) < r;
    const sfx = (n, pos, o = {}) => audio.sfx(n, { pos, ...o });
    let talking = 0;                                                     // 排队太长就不说了，免得话赶不上人
    const say = (who, text, sec) => { if (talking > 3) return; talking++; const done = () => { talking = Math.max(0, talking - 1); }; Promise.resolve(game.say(who, text, sec)).then(done, done); };
    // 检查点等谜题真的解开、两个人都到了才激活，免得一个人死掉就白嫖过关
    const gateCp = (i, test) => { const c = cpObj[i], r = c.radius; c.radius = 0; when(test, () => { c.radius = r; }); };
    gateCp(2, () => S.ruler && bubu.pos.z < -45.5 && tietie.pos.z < -45.5);
    gateCp(3, () => S.stairs && both((p) => p.pos.y > 7.8 && p.pos.z < -60));
    gateCp(4, () => S.lid && tietie.alive && tietie.grounded && tietie.pos.z < -89.5);
    gateCp(5, () => S.lit);

    // ── 远景：墙、挂板、窗、地板 ──
    {
      const far = new THREE.Group(); scene.add(far); const b = new Bag(far, mats);
      b.add('plaster', new THREE.PlaneGeometry(330, 90), [-18, 30, -110], [0, PI / 2, 0], 1, 0.08);
      b.add('wood', new THREE.PlaneGeometry(160, 330), [55, -15, -110], [-PI / 2, 0, 0], 1, 0.06);
      b.add('woodPainted', rbox(1.2, 5, 330, 0.2), [-17.4, -12.5, -110]);
      const peg = new THREE.MeshStandardMaterial({ roughness: 0.85, color: '#8a6f52', map: canvasTex(256, 256, (g) => {
        g.fillStyle = '#b08a5e'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(60,34,14,${rnd() * 0.1})`; g.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 20, 1); }
        for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) { g.fillStyle = '#1a0f07'; g.beginPath(); g.arc(32 + x * 64, 32 + y * 64, 7, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,225,180,.25)'; g.lineWidth = 2; g.beginPath(); g.arc(32 + x * 64, 33 + y * 64, 8, 0.3, 2.8); g.stroke(); }
      }) }); peg.map.wrapS = peg.map.wrapT = THREE.RepeatWrapping;
      for (const z of [-22, -76, -160]) {
        b.add(peg, rbox(0.4, 22, 44, 0.1), [-17.6, 21, z], [0, 0, 0], 1, 0.2);
        for (const e of [-1, 1]) { b.add('wood', rbox(0.7, 23, 0.9, 0.1), [-17.4, 21, z + e * 22.2]); b.add('wood', rbox(0.7, 0.9, 45, 0.1), [-17.4, 21 + e * 11.3, z]); }
        const t = (dz, y) => b.at([-17.0, y, z + dz], [0, PI / 2, 0]);
        for (let i = 0; i < 6; i++) {                                    // 一排从大到小的扳手
          const k = t(18 - i * 2.6, 29 - i * 0.2), L = 7 - i * 0.7;
          k.add('steelDark', rbox(0.55 - i * 0.03, L, 0.2, 0.09), [0, -L / 2, 0]);
          for (const [y, r] of [[0, 0.75], [-L, 0.6]]) k.add('steelDark', new THREE.TorusGeometry(r - i * 0.05, 0.2, 5, 12, y ? 6.3 : 4.6), [0, y, 0], [0, 0, y ? 0 : 2.4]);
        }
        const h = t(-1, 30); h.add('woodLight', rbox(0.6, 9, 0.35, 0.15), [0, -5, 0]); h.add('steelDark', rbox(3.6, 1.2, 0.9, 0.2), [0, -0.4, 0]);
        const h2 = t(-6, 29); h2.add('woodPainted', rbox(0.5, 7.5, 0.35, 0.15), [0, -4, 0]); h2.add('steelDark', rbox(2.6, 0.9, 0.7, 0.2), [0, -0.3, 0]);
        const sw = new THREE.Shape(); sw.moveTo(0, 0); sw.lineTo(13, -1.2); sw.lineTo(13, -2.4); for (let i = 26; i > 0; i--) { sw.lineTo(i * 0.5 - 0.25, -4.0 + i * 0.03); sw.lineTo(i * 0.5 - 0.5, -3.7 + i * 0.03); } sw.closePath();
        const s2 = t(3, 18); s2.add('steel', new THREE.ExtrudeGeometry(sw, { depth: 0.08, bevelEnabled: false }), [-6, 1, 0]); s2.add('woodLight', rbox(2.6, 4.4, 0.5, 0.35), [-7.0, -0.8, 0.05]);
        for (let i = 0; i < 5; i++) { const k = t(-11 - i * 1.7, 30); k.add(['paintRed', 'paintYellow', 'paintTeal', 'paintRed', 'woodLight'][i], cyl(0.35, 2.4, 12, 0.42), [0, -1.4, 0]); k.add('steel', cyl(0.1, 3.4 + i * 0.4, 10), [0, -4.2 - i * 0.2, 0]); }
        t(-15, 18).add('rubber', new THREE.TorusGeometry(2.1, 0.22, 6, 24), [0, 0, 0]).add('rubber', new THREE.TorusGeometry(1.9, 0.2, 6, 24), [0.15, -0.1, 0.25]).add('rubber', new THREE.TorusGeometry(2.25, 0.18, 6, 24), [-0.1, -0.2, 0.1]);
      }
      // 远处的月光窗：不受雾影响，从起点就能看见
      const sky = new THREE.MeshBasicMaterial({ fog: false, map: canvasTex(512, 640, (g, w, h) => {
        const k = g.createLinearGradient(0, 0, 0, h); k.addColorStop(0, '#0d1a38'); k.addColorStop(0.65, '#34588f'); k.addColorStop(1, '#5d83b5'); g.fillStyle = k; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(220,232,255,${rnd() * 0.8})`; g.fillRect(rnd() * w, rnd() * h * 0.6, 2, 2); }
        const m = g.createRadialGradient(340, 190, 10, 340, 190, 190); m.addColorStop(0, 'rgba(235,242,255,1)'); m.addColorStop(0.16, 'rgba(225,236,255,1)'); m.addColorStop(0.2, 'rgba(170,200,245,.45)'); m.addColorStop(1, 'rgba(120,160,220,0)'); g.fillStyle = m; g.fillRect(0, 0, w, h);
        g.fillStyle = '#0a1120'; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 16) g.lineTo(x, h - 70 - Math.sin(x * 0.02) * 26 - rnd() * 26); g.lineTo(w, h); g.fill();
      }) });
      const frame = new THREE.MeshBasicMaterial({ color: '#04060b', fog: false });
      const win = (x, y, z, ry, s) => { const k = b.at([x, y, z], [0, ry, 0], s); k.add(sky, new THREE.PlaneGeometry(50, 62), [0, 0, 0], [0, 0, 0], 1, 0); for (const q of [-25, 0, 25]) k.add(frame, rbox(2.2, 64, 1.4, 0.2), [q, 0, 0.6]); for (const q of [-31, -8, 12, 31]) k.add(frame, rbox(52, 2, 1.4, 0.2), [0, q, 0.6]); };
      win(26, 34, -262, 0, 1.15); win(120, 34, -60, -PI / 2, 1.3);
      // 右侧暗处的家具剪影
      const dark = new THREE.MeshStandardMaterial({ color: '#0c0d12', roughness: 1 });
      for (const [x, z, w, h, d] of [[74, -30, 20, 34, 40], [78, -96, 16, 22, 50], [72, -170, 18, 40, 36]]) { b.add(dark, rbox(w, h, d, 1), [x, -15 + h / 2, z]); b.add(dark, rbox(w * 0.6, 8, d * 0.4, 1), [x, -11 + h, z + 6]); }
      b.flush(false);
      solid([-18.6, 20, -110], [1, 80, 330]);
    }

    // ── 桌子：木板拼成，碰撞用一整块 ──
    function desk(b, y, z0, z1, x0 = -13, x1 = 13, mat = 'wood') {
      const L = z0 - z1, W = x1 - x0, cz = (z0 + z1) / 2, cx = (x0 + x1) / 2, n = Math.max(1, Math.round(W / 4.4));
      for (let i = 0; i < n; i++) b.add(mat, rbox(W / n - 0.05, 1.1, L + rnd(-0.12, 0.05), 0.09, 3), [x0 + (i + 0.5) * W / n, y - 0.55, cz], [0, 0, 0], 1, 0.22);
      for (const z of [z0 - 0.9, z1 + 0.9]) b.add(mat, rbox(W - 1, 2.2, 0.8, 0.08), [cx, y - 2.1, z], [0, 0, 0], 1, 0.22, true);
      for (const x of [x0 + 0.9, x1 - 0.9]) b.add(mat, rbox(0.8, 2.2, L - 1.6, 0.08), [x, y - 2.1, cz], [0, 0, 0], 1, 0.22);
      for (const x of [x0 + 1.4, x1 - 1.4]) for (const z of [z0 - 1.4, z1 + 1.4]) b.add(mat, rbox(1.7, y + 13, 1.7, 0.15), [x, (y - 17) / 2, z], [0, 0, 0], 1, 0.22);
      const nail = lathe([[0.13, 0], [0.13, 0.03], [0.09, 0.05], [0, 0.05]], 10);
      for (let i = 0; i < n; i++) for (const z of [z0 - 0.5, z1 + 0.5]) b.add('steelDark', nail, [x0 + (i + 0.5) * W / n + rnd(-0.6, 0.6), y - 0.03, z]);
      solid([cx, y - 1.5, cz], [W, 3, L]);
    }
    const nutG = nutGeo(), washG = washerGeo(), screwG = screwGeo(), tackG = tackGeo(), curlG = new THREE.TorusGeometry(0.07, 0.018, 3, 6, 4);
    // 散落的小零件：螺母、垫圈、螺丝、木屑
    function litter(b, y, x0, x1, z0, z1, n = 14) {
      const P = () => { let x = rnd(x0, x1); if (Math.abs(x) < 2.2) x += x < 0 ? -2.4 : 2.4; return [x, rnd(z1, z0)]; };   // 中间让出走道
      const nuts = [], wash = [], scr = [], dust = [];
      for (let i = 0; i < n; i++) {
        let [x, z] = P(); nuts.push([[x, y + 0.02, z], [0, rnd(0, 6), 0], rnd(0.45, 0.8)]);
        [x, z] = P(); wash.push([[x, y + 0.01, z], [0, 0, 0], rnd(0.45, 0.8)]);
        [x, z] = P(); scr.push([[x, y + 0.11, z], [PI / 2 - 0.08, 0, rnd(0, 6.2)], rnd(0.6, 0.9)]);
      }
      for (let i = 0; i < n * 11; i++) { const [x, z] = P(); dust.push([[x, y + 0.015, z], [rnd(-0.4, 0.4), rnd(0, 6), rnd(-0.3, 0.3)], [rnd(0.5, 2), 1, rnd(0.4, 1)]]); }
      inst(b.group, nutG, 'brass', nuts, false); inst(b.group, washG, 'steel', wash, false); inst(b.group, screwG, 'steel', scr);
      inst(b.group, curlG, 'woodLight', dust, false);
    }
    const noteMat = (t, c) => new THREE.MeshStandardMaterial({ map: noteTex(t, c), roughness: 0.9, side: THREE.DoubleSide });
    function note(b, pos, ry, text, col = '#f3d77a', s = 2.2) {          // 微卷的便签
      const g = new THREE.PlaneGeometry(s, s, 1, 10), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const k = Math.min(1, p.getY(i) / s + 0.5); p.setZ(i, 0.02 + Math.pow(1 - k, 2.4) * 0.3); }
      g.computeVertexNormals(); b.add(noteMat(text, col), g, pos, [-PI / 2, 0, ry], 1, 0);
    }
    const ringMat = new THREE.MeshStandardMaterial({ map: ringTex(), transparent: true, depthWrite: false, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 });
    const ring = (b, x, y, z, s = 2.2) => b.add(ringMat, new THREE.PlaneGeometry(s, s), [x, y + 0.012, z], [-PI / 2, 0, rnd(0, 6)], 1, 0);
    // 图钉堆：看得见的危险
    function tacks(b, x, y, z, w, d) {
      const it = []; const n = Math.round(w * d * 4.2);
      for (let i = 0; i < n; i++) it.push([[x + rnd(-w / 2, w / 2), y + (rnd() < 0.3 ? 0.1 : 0), z + rnd(-d / 2, d / 2)], rnd() < 0.72 ? [rnd(-0.12, 0.12), 0, rnd(-0.12, 0.12)] : [rnd(1.2, 1.9), rnd(0, 6), 0], rnd(1.05, 1.5)]);
      inst(b.group, tackG, 'brass', it);
      game.hazard({ shape: 'box', pos: [x, y + 0.2, z], size: [w - 0.4, 0.4, d - 0.4], damage: 1, knock: 8 });
    }
    // 胶水洼：减速
    const glueMat = new THREE.MeshPhysicalMaterial({ color: '#e9dcc0', roughness: 0.12, clearcoat: 1, transparent: true, opacity: 0.86 });
    const glues = [];
    function glue(b, x, y, z, r) {
      const sh = new THREE.Shape(); for (let i = 0; i <= 36; i++) { const a = i / 36 * PI * 2, q = r * (1 + 0.16 * Math.sin(a * 3 + x) + 0.08 * Math.sin(a * 5 + 1)); sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
      b.add(glueMat, plate(sh, 0.03, 0.07), [x, y - 0.03, z]); glues.push([x, y, z, r]);
    }

    // ═════ A 桌：醒来 ═════
    const A = section(14, -14);
    desk(A, 0, 12, -14);
    litter(A, 0, -11.5, 11.5, 10, -6.5, 12);
    prop('metal_toolbox', { pos: [-8.2, 0, 8.2], rot: [0, 0.32, 0], collider: 'box' });
    prop('mantel_clock_01', { pos: [-9.4, 0, -3.2], rot: [0, 1.05, 0], collider: 'box' });
    book(A.at([8.6, 0, 9.9], [0, 0.12, 0]), 5.6, 0.8, 3.4, 'leather'); solid([8.6, 0.4, 9.9], [5.6, 0.8, 3.4], { s: 'paper' });   // 在镜头这一侧，只放矮的
    prop('adjustable_wrench', { pos: [3.6, 0, -2.4], rot: [PI / 2, 0, 1.2], collider: 'box' });
    prop('screwdriver', { pos: [-3.4, 0, 0.6], rot: [PI / 2, 0, -0.75], collider: 'none' });
    prop('spray_paint_bottles', { pos: [10.4, 0, 2.2], rot: [0, -0.9, 0], collider: 'box' });
    prop('wooden_crate_01', { pos: [9.9, 0, -10.2], rot: [0, PI / 2, 0], scale: 0.62, collider: 'box' });
    for (const [x, z, a, c] of [[-5.6, 3, 0.5, 'paintYellow'], [6.2, 3.4, 2.5, 'paintRed'], [-1.2, 8.6, 0.1, 'paintTeal']]) pencil(A.at([x, 0, z], [0, a, 0]), 3.6, 0.09, c);
    note(A, [2.6, 0.01, 1.6], 0.2, '八音盒\n记得上弦！');
    ring(A, -4.2, 0, 4.6); ring(A, 8.4, 0, -4.2, 2);
    safetyPin(A.at([5.4, 0, -5], [0, 0.6, 0]), 0.8);
    spool(A.at([-11, 0, 3]), 0.75, 1.5, M('felt', { color: '#f0694a' })); drum([-11, 0.75, 3], 0.75, 1.5);
    // 书阶：1.3（单跳）→ 3.6（二段跳），两侧由罐头和木箱收口
    book(A.at([0, 0, -10.3]), 12, 1.3, 7.2, 'paintRed'); solid([0, 0.65, -10.3], [12, 1.3, 7.2], { s: 'paper' });
    book(A.at([0.4, 1.3, -11.6], [0, 0.02, 0]), 10.5, 1.2, 4.6, 'leather'); book(A.at([0, 2.5, -11.6], [0, -0.03, 0]), 10, 1.1, 4.5, 'paintTeal'); solid([0.1, 2.45, -11.65], [10.2, 2.3, 4.5], { s: 'paper' });
    prop('can_rusted', { pos: [-9.4, 0, -11.2], scale: 1.35, rot: [0, 1, 0], collider: 'cylinder' });
    // 够到座钟顶那枚纽扣的垫脚书
    book(A.at([-5.4, 0, -5], [0, 0.4, 0]), 2.6, 1.2, 2, 'paintYellow'); solid([-5.4, 0.6, -5], [2.6, 1.2, 2], { rot: [0, 0.4, 0], s: 'paper' });

    // ═════ B 桌：提灯与线桥 ═════
    const B = section(-20, -34);
    desk(B, 2, -20.5, -33, -12, 12);
    litter(B, 2, -11, 11, -21, -32, 9);
    prop('Lantern_01', { pos: [7.6, 2, -28.6], rot: [0, 0.5, 0], collider: 'cylinder' });
    const lantern = stage.addLight({ type: 'point', pos: [7.6, 4.6, -28.6], color: '#ffa04a', intensity: 150, distance: 34 });
    // 点灯前的暖色补光：跟着两人的进度走，照亮下一处落点和机关
    const fill = stage.addLight({ type: 'point', pos: [1, 8, -5], color: '#ffb468', intensity: 130, distance: 30 });
    const FILL = [[4, 1, 7.5, -4], [-12, 1, 8.5, -8], [-22, -2, 9, -28], [-33, 1, 9, -44], [-50, 1, 9, -52.5], [-60, 0, 14.5, -63], [-72, 0, 17, -72], [-84, 1, 15, -92], [-100, 2, 13.5, -103], [-120, 2, 13.5, -113]];
    game.add({ update(dt) {
      const z = (bubu.pos.z + tietie.pos.z) / 2; let i = 0; while (i < FILL.length - 2 && z < FILL[i + 1][0]) i++;
      const a = FILL[i], b = FILL[i + 1], k = clamp((a[0] - z) / (a[0] - b[0]), 0, 1), q = 1 - Math.exp(-dt * 2.5);
      fill.position.x += (lerp(a[1], b[1], k) - fill.position.x) * q; fill.position.y += (lerp(a[2], b[2], k) - fill.position.y) * q; fill.position.z += (lerp(a[3], b[3], k) - fill.position.z) * q;
      fill.intensity += ((S.lit ? 0 : 130) - fill.intensity) * q;
    } });
    prop('pliers', { pos: [-4.6, 2, -23.2], rot: [PI / 2, 0, 0.7], collider: 'none' });
    spool(B.at([-9, 2, -23.4]), 1.1, 1.5, M('felt', { color: '#6fb8c9' })); drum([-9, 2.75, -23.4], 1.1, 1.5); spool(B.at([-7, 2.75, -22.7], [PI / 2, 0, 0.6]), 0.75, 1.4, M('felt', { color: '#e0525e' }));
    tacks(B, -8.2, 2, -29.2, 4.6, 4);
    binderClip(B.at([4.2, 2, -22.4], [0, 0.7, 0]), 1.1); drum([4.2, 2.75, -22.4], 0.7, 1.5, { s: 'metal' }); pencil(B.at([1.4, 2, -27], [0, -0.4, 0]), 3.4, 0.09, 'paintRed');
    note(B, [-2.6, 2.01, -26.4], -0.2, '小心缝\n看到底\n会头晕', '#e9b7a2');
    spool(B.at([4.4, 2, -31.6]), 0.7, 1.3, M('felt', { color: '#ffcb66' })); drum([4.4, 2.65, -31.6], 0.7, 1.3);

    // ═════ C 桌：钢尺、托盘 ═════
    const C = section(-45, -60);
    desk(C, 2, -46, -60, -13, 13);
    litter(C, 2, -12, 12, -47, -58, 10);
    cork(C.at([-2.1, 2, -47]), 0.42, 0.95); drum([-2.1, 2.47, -47], 0.4, 0.95);
    prop('vintage_hand_drill', { pos: [11, 2, -52.4], rot: [PI / 2, 0, 0.25], scale: 0.8, collider: 'box' });
    prop('flathead_screwdriver', { pos: [-9.4, 2, -53.4], rot: [PI / 2, 0, 1.1], collider: 'none' });
    prop('russian_food_cans_01', { pos: [-10.6, 2, -57.4], rot: [0, 0.5, 0], collider: 'box' });
    ring(C, 1.8, 2, -53.2); note(C, [-7, 2.01, -49.4], 0.35, '托盘\n别乱放！', '#a9cfa4');
    { // 咖啡杯
      const c = C.at([10.6, 2, -57.6]);
      c.add('plaster', lathe([[0, 0], [0.8, 0], [0.95, 0.1], [1.05, 0.9], [1.05, 2.1], [0.98, 2.14], [0.93, 2.1], [0.93, 0.3], [0, 0.25]], 32));
      c.add('plaster', new THREE.TorusGeometry(0.55, 0.13, 10, 24, 3.6), [1.1, 1.1, 0], [0, 0, -1.8]);
      c.add(new THREE.MeshPhysicalMaterial({ color: '#1c0d06', roughness: 0.06, clearcoat: 1 }), cyl(0.94, 0.02, 28), [0, 1.65, 0]); drum([10.6, 3.05, -57.6], 1.05, 2.1);
    }

    // ═════ 抽屉柜 ═════
    const K = section(-50, -76);                                         // 地标，提前显示
    {
      const y0 = 2;
      K.add('woodPainted', rbox(26, 6.6, 15.8, 0.16), [0, 4.55, -68.1], [0, 0, 0], 1, 0.2);
      K.add('wood', rbox(26.6, 0.5, 16, 0.14, 3), [0, 7.75, -68], [0, 0, 0], 1, 0.22, true);
      solid([0, 3.5, -68], [26.4, 9, 16]);
      for (const x of [-11.6, 11.6]) for (const z of [-62, -74]) K.add('wood', rbox(1.8, 16.6, 1.8, 0.15), [x, -6.7, z]);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) {           // 小抽屉、黄铜拉手和标签
        const x = -10.8 + i * 4.32, y = y0 + 1.5 + j * 2.7;
        K.add('wood', rbox(4.05, 2.45, 0.3, 0.12), [x, y, -60.12], [0, 0, 0], 1, 0.25, true);
        K.add('brass', lathe([[0, 0], [0.1, 0], [0.1, 0.14], [0.26, 0.24], [0.26, 0.36], [0.12, 0.42], [0, 0.43]], 14), [x, y - 0.4, -59.98], [PI / 2, 0, 0]);
        K.add('brass', rbox(1.5, 0.7, 0.06, 0.03), [x, y + 0.5, -59.96]); K.add('paper', rbox(1.3, 0.5, 0.04, 0.01), [x, y + 0.5, -59.93]);
      }
      litter(K, 8, -12, 12, -61, -75, 8);
    }
    prop('can_rusted', { pos: [-5, 8, -73], scale: 2.17, rot: [0, 2.2, 0], collider: 'cylinder' });   // 罐头塔，顶 14.5
    prop('cross_pein_hammer', { pos: [8.4, 8, -69.6], rot: [PI / 2, 0, 0.8], collider: 'box' });
    prop('lightbulb_01', { pos: [11.2, 8, -64.4], rot: [1.45, 0.4, 0], collider: 'box' });
    note(K, [1.8, 8.01, -68.4], 0.1, '瓶盖上\n不要站人', '#f3d77a');
    pencil(K.at([4.6, 8, -72.6], [0, 0.3, 0])); safetyPin(K.at([0.6, 8, -72.8], [0, 1, 0]));
    ring(K, 7, 8, -64);

    // ═════ D 桌：台灯电路 ═════
    const E0 = section(-90, -124);
    desk(E0, 6, -90, -122, -14, 14);
    litter(E0, 6, -13, 13, -91, -121, 16);
    { // 大台灯：灯头要对准发光点，所以自己做
      const m = M('paintTeal'), q = [V(-10.6, 7, -109.6), V(-12.2, 14.6, -109.2), V(-4.4, 20.2, -107.6)];
      E0.add(m, lathe([[0, 0], [2.5, 0], [2.6, 0.12], [2.5, 0.5], [1.2, 0.85], [0.5, 1.0], [0, 1.0]], 48), [-10.6, 6, -109.6]); drum([-10.6, 6.4, -109.6], 2.5, 0.8, { s: 'metal' });
      const rod = (a, b2, r, mat, off = 0) => { const d = b2.clone().sub(a), l = d.length(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); const c = a.clone().add(b2).multiplyScalar(0.5); E0.add(mat, cyl(r, l, 14), [c.x, c.y, c.z + off], [e.x, e.y, e.z]); };
      for (const o of [-0.32, 0.32]) { rod(q[0], q[1], 0.13, 'steel', o); rod(q[1], q[2], 0.13, 'steel', o); }
      for (const [i, a] of [[0, 0.12], [1, 0.1]]) { const p = [], d = q[i + 1].clone().sub(q[i]); for (let k = 0; k <= 90; k++) { const c = q[i].clone().addScaledVector(d, a + k / 90 * 0.4); p.push([c.x + Math.cos(k * 1.1) * 0.2, c.y, c.z + Math.sin(k * 1.1) * 0.2]); } E0.add('steelDark', tube(p, 0.04, 300, 5)); }
      for (const p of q) E0.add('brass', cyl(0.42, 1.1, 24), p.toArray(), [PI / 2, 0, 0]);
      const h = E0.at([-3.8, 19.2, -107.5], [0, 0, 0.32]);
      h.add(m, lathe([[2.75, -1.7], [2.8, -1.62], [1.5, 0.5], [0.9, 1.1], [0.75, 1.9], [0.5, 2.1], [0, 2.15]], 48)); h.add('paper', lathe([[0, 0.9], [0.8, 0.9], [1.42, 0.42], [2.72, -1.68]], 48));
      E0.add('rubber', tube([[-12.4, 6.2, -110.8], [-13.4, 6.1, -112], [-14.6, 5.4, -112.4], [-14.9, 0, -112], [-14.9, -14, -112]], 0.11, 50, 8));
    }
    prop('combination_wrench', { pos: [10.4, 6, -106.4], rot: [0, 0.5, 0], collider: 'box' });
    prop('handsaw_wood', { pos: [12, 6, -114], rot: [0, 0.04, PI / 2], collider: 'box' });
    prop('rubber_duck_toy', { pos: [11.6, 6, -101.6], rot: [0, -1.4, 0], scale: 0.55, collider: 'box' });
    prop('wooden_hammer_01', { pos: [-12, 6, -119], rot: [PI / 2, 0, 0.1], collider: 'none' });
    glue(E0, 3.4, 6, -103.6, 1.9); glue(E0, -11, 6, -115.6, 1.3);
    note(E0, [-2.2, 6.01, -99.2], 0.12, '电池→灯\n保险丝呢？', '#a9cfa4', 2.6);
    ring(E0, 5.4, 6, -94.6); pencil(E0.at([-4.6, 6, -92.6], [0, -0.5, 0]), 3.6, 0.09, 'paintTeal');
    { // 电烙铁：架在弹簧架上，尖端滚烫
      const c = E0.at([-10.6, 6, -98.6], [0, 0.5, 0]);
      c.add('steelDark', rbox(2, 0.3, 1.6, 0.1), [0, 0.15, 0]);
      const it = []; for (let i = 0; i <= 90; i++) { const a = i * 0.42; it.push([Math.cos(a) * 0.42, 0.9 + Math.sin(a) * 0.42, -0.9 + i * 0.02]); }
      c.add('steel', tube(it, 0.045, 260, 6));
      const g = c.at([0, 0.95, 0], [PI / 2 - 0.05, 0, 0]);               // 局部 +Y → +Z，尖端朝 -Z
      g.add('steel', cyl(0.13, 2.6, 16), [0, -0.9, 0]); g.add('paintTeal', lathe([[0, 0], [0.3, 0.02], [0.36, 0.3], [0.28, 0.8], [0.32, 1.4], [0.3, 2.6], [0.12, 2.8], [0, 2.8]], 20), [0, 0.7, 0]);
      const hot = new THREE.MeshStandardMaterial({ color: '#401008', emissive: '#ff4a12', emissiveIntensity: 3.2, roughness: 0.5 });
      g.add(hot, cyl(0.02, 0.6, 14, 0.13), [0, -2.5, 0]);
      E0.add('rubber', tube([[-9.0, 7.1, -95.4], [-8.4, 6.1, -94.2], [-10.4, 6.09, -92.4], [-13, 6.09, -92], [-14.6, 5, -92.4], [-14.8, 0, -93], [-14.8, -14, -93]], 0.1, 60, 8));
      const tip = V(0, 0, -2.5).applyAxisAngle(V(0, 1, 0), 0.5).add(V(-10.6, 6.85, -98.6)); D.tip = tip;
      game.hazard({ shape: 'sphere', pos: [tip.x, tip.y - 0.15, tip.z], radius: 0.7, damage: 1, knock: 9 });
      stage.addLight({ type: 'point', pos: [tip.x, tip.y + 0.6, tip.z], color: '#ff5a20', intensity: 14, distance: 9 });
      let sm = 0; game.add({ update(dt) { sm -= dt; if (sm < 0 && some((p) => near(p, tip.x, tip.z, 22))) { sm = 0.55; fx.smoke(tip); } } });
    }

    // ═════ E 追逐道、F 出口 ═════
    const E1 = section(-136, -166), E2 = section(-166, -197), F = section(-202, -230);
    desk(E1, 6, -136, -149.5, -9, 9); desk(E1, 6, -149.5, -163, -4.8, 4.8, 'woodLight');
    desk(E2, 6, -166, -180, -4.8, 4.8, 'woodLight'); desk(E2, 6, -192, -197.5, -4.8, 4.8, 'woodLight');
    desk(F, 6, -202.5, -217, -11, 11);
    litter(E1, 6, -8, 8, -137, -147, 7); litter(F, 6, -10, 10, -204, -215, 8);
    // 圆木棒跨栏
    E1.add('woodLight', cyl(0.42, 9.4, 20), [0, 6.42, -153.4], [0, 0, PI / 2]); solid([0, 6.42, -153.4], [9.4, 0.84, 0.74]);
    tacks(E1, -2.4, 6, -159, 4.4, 1.8);
    book(E2.at([0, 6, -172.4]), 9.2, 1.3, 2.4, 'leather'); solid([0, 6.65, -172.4], [9.2, 1.3, 2.4], { s: 'paper' });
    tacks(E2, 2.5, 6, -194.4, 4.2, 1.6);
    prop('cardboard_box_01', { pos: [-6, 6, -144.4], rot: [0, 0.2, 0], scale: 0.5, collider: 'box' });
    prop('small_oil_can_01', { pos: [6.2, 6, -146], rot: [0, 2.2, 0], collider: 'box' });
    prop('wooden_bookshelf_worn', { pos: [0, -15, -228], scale: 1.25, collider: 'none' });
    { // 出口：两本立着的厚书夹成门洞
      for (const e of [-1, 1]) { book(F.at([e * 3.9, 9.6, -212.4], [0, 0, -e * PI / 2]), 7.2, 1.5, 5, e < 0 ? 'paintRed' : 'paintTeal'); solid([e * 4.65, 9.6, -212.4], [1.5, 7.2, 5], { s: 'paper', noCam: true }); }
      book(F.at([0, 13.2, -212.4], [0, 0.05, 0]), 11.4, 1.2, 5.2, 'leather'); solid([0, 13.8, -212.4], [11.4, 1.2, 5.2], { s: 'paper', noCam: true });
      stage.addLight({ type: 'point', pos: [0, 10, -214], color: '#ffc27a', intensity: 80, distance: 30 });
    }
    game.exit({ pos: [0, 6, -211.5], radius: 3.4 });

    // ── 空气：浮尘 ──
    for (const [z, y, c] of [[0, 5, '#bfd0ff'], [-28, 6, '#ffc890'], [-54, 7, '#bfd0ff'], [-70, 13, '#bfd0ff'], [-106, 13, '#ffd9a8'], [-155, 10, '#ffd9a8'], [-208, 10, '#ffd0a0']]) fx.motes({ center: V(0, y, z), size: V(26, 11, 28), count: 90, color: c });

    // ═════ 机关 ═════
    // 立着的尺子倒向 +Z 变成桥；倒下时没有碰撞，落稳再打开
    function fallBridge({ x, y, z, len, width, mat, tick }) {
      const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g); const b = new Bag(g, mats);
      b.add(mat, rbox(width, len, 0.16, 0.05), [0, len / 2, -0.08], [0, 0, 0], 1, 0.25);
      for (let i = 1; i < len / 0.2; i++) { const L = i % 10 === 0 ? 0.62 : i % 5 === 0 ? 0.44 : 0.26; for (const f of [0.005, -0.165]) b.add(tick, new THREE.BoxGeometry(L, 0.028, 0.012), [-width / 2 + L / 2 + 0.03, i * 0.2, f], undefined, 1, 0); }
      b.flush(); g.rotation.x = -0.1;
      // 立着时背面朝 -Z；绕 X 转 90° 后原来的背面（-Z 面）朝上
      const flat = solid([x, y - 0.02, z + len / 2], [width, 0.24, len], { s: 'metal' }); flat.enabled = false;
      const up = solid([x, y + len / 2, z - 0.45], [width, len, 1], { s: 'metal' });   // 立着时也挡人、挡镜头
      return { group: g, flat, down: false, drop() {
        if (this.down) return; this.down = true; up.enabled = false; sfx('lever', g.position);
        tween(0.75, (k) => { const q = k < 0.8 ? Math.pow(k / 0.8, 2.6) : 1 - Math.sin((k - 0.8) / 0.2 * PI) * 0.025; g.rotation.x = lerp(-0.1, PI / 2, q); }, () => {
          flat.enabled = true; const e = V(x, y, z + len);
          sfx('clang', e); fx.dust(e, 2); game.shake(0.35, e);
          players.forEach((p) => { if (p.alive && Math.abs(p.pos.x - x) < width / 2 + 0.3 && p.pos.z > z && p.pos.z < z + len && p.pos.y > y - 1.2 && p.pos.y < y + 0.1) p.teleport([p.pos.x, y + 0.12, p.pos.z]); });
        });
      } };
    }

    // ① 线桥：布布按住软木塞
    const span = { z0: -32.4, z1: -46.7, y: 2.02 };
    const threadBridge = new THREE.Group(); scene.add(threadBridge);
    {
      const b = new Bag(threadBridge, mats), L = span.z0 - span.z1, m = M('felt', { color: '#ff8f45' }), sag = (k) => -Math.sin(k * PI) * 0.12;
      const line = (x) => { const p = []; for (let i = 0; i <= 14; i++) p.push([x, sag(i / 14), -L * i / 14]); return p; };
      for (const x of [-1.05, -0.35, 0.35, 1.05]) b.add(m, tube(line(x), 0.055, 40, 6));
      for (let i = 0; i < 26; i++) { const k = (i + 0.5) / 26, s = i % 2 ? 1 : -1; b.add(m, tube([[-1.08, sag(k) + 0.02, -L * k - 0.2 * s], [0, sag(k) + 0.07, -L * k], [1.08, sag(k) + 0.02, -L * k + 0.2 * s]], 0.045, 8, 5)); }
      b.flush(); threadBridge.position.set(0, span.y, span.z0); threadBridge.visible = false;
    }
    const threadCol = solid([0, span.y - 0.12, (span.z0 + span.z1) / 2], [2.5, 0.2, span.z0 - span.z1], { s: 'paper' }); threadCol.enabled = false;
    let threadK = 0, scold = 0;
    const tThread = game.target({
      by: 'needle', kind: 'hold', pos: V(-2.1, 2.95, -47), range: 19, label: '按住：拉线桥',
      canUse: (p) => p.pos.z > -33.4 && p.pos.z < -20 && !S.ruler,
      onStart() { S.thread = true; sfx('threadTight', V(0, 3, -40)); }, onEnd() { S.thread = false; },
    });
    // 对岸的钢尺：铁铁一拉就倒
    const ruler = fallBridge({ x: 6, y: 2, z: -46.4, len: 14.4, width: 2.2, mat: 'steel', tick: 'steelDark' });
    C.add('woodPainted', rbox(3, 0.7, 0.6, 0.12), [6, 2.35, -47.1]);
    // 长尾夹在前方拽着钢尺：目标要在铁铁面前，不能在身后
    const clip = new THREE.Group(); scene.add(clip); clip.position.set(4.6, 2, -53);
    { const b = new Bag(clip, mats); binderClip(b, 1.35); b.flush(); } const clipCol = drum([4.6, 2.9, -53], 0.8, 1.8, { s: 'metal' });
    const clipLine = fx.thread(), CLIP = V(4.6, 3.1, -52.6), RTOP = V(5.6, 9.4, -47.2); clipLine.set(CLIP, RTOP, 0.15);
    const tRuler = game.target({
      by: 'magnet', kind: 'tap', pos: V(4.6, 3, -53), range: 13, label: '扯开夹子', canUse: (p) => p.pos.z < -45,
      onStart() {
        S.ruler = true; tRuler.enabled = false; clipCol.enabled = false; clipLine.visible = false;
        tween(0.6, (k) => { clip.position.set(4.6 + k * 2.6, 2 + Math.sin(k * PI) * 1.8, -53 - k * 0.8); clip.rotation.set(k * 6.28, k * 2, 0); });
        ruler.drop(); say('tietie', '桥。钢的。不用谢。', 2.6);
      },
    });

    // ② 托盘升降：铁铁按住，布布站上去
    const tray = { x: -5, z: -58.2, y: 2, group: new THREE.Group() };
    {
      scene.add(tray.group); const b = new Bag(tray.group, mats);
      b.add('steel', rbox(3.2, 0.12, 3.0, 0.05), [0, 0.1, 0]);
      for (const e of [-1, 1]) { b.add('steel', rbox(3.3, 0.2, 0.1, 0.04), [0, 0.16, e * 1.5]); b.add('steel', rbox(0.1, 0.2, 3.0, 0.04), [e * 1.6, 0.16, 0]); }
      b.add('paintRed', rbox(0.9, 0.05, 0.5, 0.02), [0, 0.17, 0.9]); b.flush();
    }
    const trayCol = solid([tray.x, 2.09, tray.z], [3.2, 0.2, 3.0], { moving: true, oneWay: true, s: 'metal', noCam: true }); // 单向：降下来不会压住底下的人
    const TRAY_TOP = 7.9;
    const tTray = game.target({
      by: 'magnet', kind: 'hold', pos: () => V(tray.x, tray.y + 0.3, tray.z), range: 13, label: '按住：吸起托盘',
      canUse: (p) => S.ruler && p.ground !== trayCol && p.pos.y < 7 && p.pos.z < -44 && p.pos.z > -60.5,
      onStart() { S.tray = 1; }, onEnd() { S.tray = 0; },
    });
    const overTray = (p) => p.alive && Math.abs(p.pos.x - tray.x) < 1.95 && Math.abs(p.pos.z - tray.z) < 1.85;
    // 字典台阶
    const dicts = [
      { from: [6, 8, -62.4], to: [6, 2, -58.1], size: [4, 2, 3.4], c: 'paintRed' },
      { from: [6, 10, -62.4], to: [6, 4, -58.1], size: [4, 2, 3.4], c: 'paintTeal' },
      { from: [6, 12, -62.4], to: [6, 2, -54.7], size: [4, 2, 3.4], c: 'leather' },
    ].map((d) => { d.g = new THREE.Group(); scene.add(d.g); d.g.position.set(...d.from); const b = new Bag(d.g, mats); book(b, ...d.size, d.c); b.flush(); d.col = solid([d.from[0], d.from[1] + 1, d.from[2]], d.size, { moving: true, s: 'paper' }); return d; });
    const wedge = new THREE.Group(); scene.add(wedge); wedge.position.set(3, 8, -65.6);
    { const b = new Bag(wedge, mats); cork(b, 0.55, 1.2); b.flush(); } const wedgeCol = drum([3, 8.6, -65.6], 0.5, 1.2);
    const tWedge = game.target({
      by: 'needle', kind: 'tap', pos: V(3, 9, -65.6), range: 12, label: '拉开木塞', canUse: (p) => p.pos.y > 7,
      onStart() {
        S.stairs = true; tWedge.enabled = false; wedgeCol.enabled = false;
        tween(0.5, (k) => { wedge.position.set(3 + k * 5.4, 8 + Math.sin(k * PI) * 1.4, -65.6 - k * 1.6); wedge.rotation.z = -k * 7.85; if (k === 1) wedge.position.y = 8.45; });
        dicts.forEach((d, i) => { d.col.enabled = false; const T = 0.6 + i * 0.3; tween(T, (k) => {
          const t = clamp((k * T - i * 0.3) / 0.6, 0, 1);
          d.g.position.set(d.to[0], t < 0.35 ? d.from[1] : lerp(d.from[1], d.to[1], Math.pow((t - 0.35) / 0.65, 2)), lerp(d.from[2], d.to[2], Math.min(1, t / 0.45)));
          d.g.rotation.x = Math.sin(t * PI) * 0.35;
        }, () => {
          d.col.setPose(V(d.to[0], d.to[1] + 1, d.to[2])); d.col.enabled = true; const e = V(...d.to); sfx('step_paper', e, { volume: 1.4, pitch: 0.6 }); fx.land(e, 1); fx.dust(e, 2); game.shake(0.3, e);
          players.forEach((p) => { if (p.alive && Math.abs(p.pos.x - d.to[0]) < 2.35 && Math.abs(p.pos.z - d.to[2]) < 2.05 && p.pos.y > d.to[1] - 1 && p.pos.y < d.to[1] + 2) p.teleport([d.to[0], d.to[1] + 2.05, d.to[2]]); });
        }); });
        say('bubu', '楼梯到货！字典总算派上用场了。', 2.8);
      },
    });

    // ③ 瓶盖弹射
    const cap = { x: -5, z: -66.6, y: 8 };
    const capG = new THREE.Group(); scene.add(capG); capG.position.set(cap.x, cap.y, cap.z);
    {
      const b = new Bag(capG, mats); const s = new THREE.Shape(); for (let i = 0; i < 72; i++) { const a = i / 72 * PI * 2, r = i % 2 ? 1.12 : 1.2; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
      b.add('paintRed', plate(s, 0.2, 0.04)); b.add('paintYellow', cyl(0.8, 0.03, 32), [0, 0.25, 0]); b.add('paintRed', cyl(0.52, 0.035, 32), [0, 0.255, 0]); b.flush();
    }
    drum([cap.x, cap.y + 0.13, cap.z], 1.15, 0.26, { s: 'metal' });
    const CANTOP = V(-5, 14.5, -73);
    const onCap = (p) => p.alive && near(p, cap.x, cap.z, 1.35) && p.pos.y < cap.y + 1.2 && p.pos.y > cap.y - 0.2;
    let guide = 0;                                                       // 弹射途中把落点往罐头顶上引，动摇杆也不会偏太多
    const tCap = game.target({
      by: 'magnet', kind: 'tap', pos: () => V(cap.x, cap.y + 0.4, cap.z), range: 12, label: '弹射！', canUse: (p) => onCap(bubu) && p.pos.y > 7,
      onStart() {
        bubu.launch([0, Math.sqrt(2 * 26 * 8.4), 0]); guide = 1.12; S.launched++;
        fx.shockwave(capG.position, 3, '#7fe0d8'); game.shake(0.35, capG.position);
        tween(0.5, (k) => { capG.position.y = cap.y + Math.sin(k * PI) * 1.1; capG.rotation.x = k * PI * 2; }, () => { capG.rotation.x = 0; capG.position.y = cap.y; sfx('clang', capG.position, { volume: 0.5, pitch: 1.5 }); });
        if (S.launched === 1) say('bubu', '啊啊啊——下次先数三二一！', 2.4);
      },
    });
    // ④ 摆荡：天花板垂下来的铁链吊钩
    const HOOK = V(-4.4, 20.6, -82.6);
    { const g = new THREE.Group(); g.userData.z = [-76, -90]; scene.add(g); sections.push(g);
      const links = []; for (let i = 0; i < 46; i++) links.push([[HOOK.x, HOOK.y + 0.9 + i * 0.62, HOOK.z], [0, i % 2 ? PI / 2 : 0, 0], [0.8, 1.25, 1]]);
      inst(g, new THREE.TorusGeometry(0.3, 0.08, 6, 14), 'steelDark', links);
      const b = new Bag(g, mats); b.add('brass', new THREE.TorusGeometry(0.5, 0.12, 10, 28), [HOOK.x, HOOK.y + 0.1, HOOK.z]); b.flush(); }
    const tSwing = game.target({ by: 'needle', kind: 'swing', pos: HOOK, range: 14, label: '按住：荡过去', canUse: (p) => p.pos.y > 11.5, onStart() { guide = 0; } });
    // ⑤ 磁吸锅盖：布布在对岸拉开线结放出来
    const LID0 = V(9.6, 15, -91.5), LID1 = V(4.2, 10.4, -86.6), LTOP = V(5.4, 24, -87.5);
    const lid = new THREE.Group(); scene.add(lid); lid.position.copy(LID0);
    { const b = new Bag(lid, mats); b.at([0, 0, 0], [PI / 2, 0, 0]).add('steel', lathe([[1.2, 0.04], [1.4, -0.06], [1.46, -0.03], [1.4, 0], [1.25, 0.12], [0.5, 0.3], [0, 0.34]], 36)).add('steel', lathe([[0, 0.2], [1.2, 0.04]], 36)).add('rubber', lathe([[0, 0], [0.16, 0], [0.12, 0.16], [0.3, 0.3], [0.26, 0.42], [0, 0.46]], 18), [0, 0.32, 0]); b.flush(); }
    const lidLine = fx.thread(); lidLine.set(LTOP, LID0, 0);
    cork(E0.at([9.4, 6, -92.4]), 0.55, 1.2); drum([9.4, 6.6, -92.4], 0.5, 1.2);
    const tieLine = fx.thread(); tieLine.set(V(9.4, 7.2, -92.4), LID0, 0.1);
    const tZip = game.target({ by: 'magnet', kind: 'zip', pos: () => lid.position, range: 15, label: '吸过去', enabled: false, canUse: (p) => p.pos.z > -88 });
    const tKnot = game.target({
      by: 'needle', kind: 'tap', pos: V(9.4, 7.1, -92.4), range: 12, label: '松开线结', canUse: (p) => p.pos.z < -88,
      onStart() {
        S.lid = true; tKnot.enabled = false; tieLine.visible = false; sfx('threadTight', LID0);
        tween(2.4, (k) => { const q = 1 - Math.exp(-5 * k) * Math.cos(k * 11); lid.position.lerpVectors(LID0, LID1, q); lidLine.set(LTOP, lid.position, 0); }, () => { lid.position.copy(LID1); lidLine.set(LTOP, LID1, 0); tZip.enabled = true; });
        say('bubu', '铁铁！锅盖给你，吸住它！', 2.6); game.objective('铁铁：吸住锅盖，再跳到对面');
      },
    });

    // 两个人都过去后把锅盖收上去，别挡镜头
    when(() => game.checkpointIndex >= 4, () => { tZip.enabled = false; const a = lid.position.clone(); tween(1.6, (k) => { lid.position.set(a.x, a.y + ease(k) * 16, a.z); lidLine.set(V(LTOP.x, 40, LTOP.z), lid.position, 0); }); });

    // ═════ 台灯电路 ═════
    const Y = 6;
    // 玻璃杯扣着电池
    const cup = { x: 8.4, z: -97.6, y: Y }, cupG = new THREE.Group(); scene.add(cupG); cupG.position.set(cup.x, Y, cup.z);
    { const b = new Bag(cupG, mats); b.add('glass', lathe([[1.42, 0], [1.46, 0.05], [1.3, 2.7], [1.2, 2.85], [0, 2.85]], 40)); b.add('glass', lathe([[0, 2.7], [1.15, 2.68], [1.36, 0.05], [1.42, 0]], 40)); b.add('cork', cyl(0.42, 0.7, 20, 0.5), [0, 3.2, 0]); b.flush(); }
    const cupCol = drum([cup.x, Y + 1.8, cup.z], 1.45, 3.6, { s: 'metal' });
    const tCup = game.target({
      by: 'needle', kind: 'hold', pos: () => V(cup.x, cup.y + 3.3, cup.z), range: 12, label: '按住：拎起杯子', canUse: () => S.lid && S.battery === 'cup',
      onStart() { S.cup = 1; sfx('threadTight', cupG.position); }, onEnd() { S.cup = 0; },
    });
    // 一号电池
    const bat = V(cup.x, Y, cup.z), batG = new THREE.Group(); scene.add(batG);
    {
      const b = new Bag(batG, mats), r = 0.42;
      const label = new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.35, map: canvasTex(512, 256, (g) => {
        g.fillStyle = '#1c1c20'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#c4762e'; g.fillRect(0, 0, 512, 84); g.fillStyle = '#ecdcb8'; g.font = 'bold 74px "Songti SC",serif';
        for (const x of [24, 280]) g.fillText('大力牌', x, 178); g.font = 'bold 60px serif'; g.fillStyle = '#1c1c20'; g.fillText('＋', 60, 64); g.fillText('＋', 316, 64); g.font = '26px serif'; g.fillStyle = '#ecdcb8'; g.fillText('一号电池 1.5V', 40, 226); g.fillText('一号电池 1.5V', 296, 226);
      }) });
      b.add(label, new THREE.CylinderGeometry(r, r, 1.36, 32, 1, true), [0, 0.72, 0], undefined, 1, 0);
      b.add('steel', lathe([[0, 0], [r - 0.03, 0], [r + 0.01, 0.03], [r + 0.01, 0.06], [r - 0.02, 0.08]], 32)); b.add('steel', lathe([[r - 0.02, 1.36], [r + 0.01, 1.4], [r - 0.04, 1.44], [0.16, 1.44], [0.15, 1.54], [0, 1.55]], 32)); b.flush();
    }
    const SOCK = V(7.4, Y, -110.4);
    { // 电池座
      const b = E0.at([SOCK.x, Y, SOCK.z]);
      b.add('woodPainted', rbox(2.6, 0.4, 2.2, 0.12), [0, 0.2, 0]); b.add('brass', cyl(0.5, 0.06, 24), [0, 0.42, 0]);
      for (const e of [-1, 1]) b.add('brass', tube([[e * 1.0, 0.4, 0], [e * 0.95, 1.0, 0], [e * 0.62, 1.3, 0], [e * 0.72, 1.6, 0]], 0.07, 20, 8));
      solid([SOCK.x, Y + 0.2, SOCK.z], [2.6, 0.4, 2.2]);
    }
    let batHeld = 0, batV = 0;
    const tBat = game.target({
      by: 'magnet', kind: 'hold', pos: () => V(bat.x, bat.y + 0.8, bat.z), range: 9, label: '按住：吸住电池',
      canUse: () => S.battery !== 'in' && (S.battery !== 'cup' || cup.y > Y + 1.7),
      onStart() { batHeld = 1; }, onEnd() { batHeld = 0; },
    });
    // 三个接线柱；第三个被量杯扣着
    const POSTS = [V(-3.2, Y, -103.4), V(1.2, Y, -107.4), V(-2.4, Y, -114.4)], PH = [1.3, 2.9, 1.3];
    const wireMat = new THREE.MeshStandardMaterial({ color: '#c46a34', metalness: 0.9, roughness: 0.35, emissive: '#ff7a20', emissiveIntensity: 0 });
    POSTS.forEach((p, i) => {
      const b = E0.at([p.x, Y, p.z]);
      if (i === 1) { spool(b, 0.95, 1.7, M('felt', { color: '#e0525e' })); drum([p.x, Y + 0.85, p.z], 0.95, 1.7); }
      const y = i === 1 ? 1.7 : 0; b.add('steelDark', cyl(0.5, 0.22, 24), [0, y + 0.11, 0]); b.add('brass', cyl(0.15, 1, 16), [0, y + 0.6, 0]); b.add('brass', lathe([[0, 0], [0.34, 0], [0.38, 0.08], [0.34, 0.2], [0.14, 0.24], [0, 0.24]], 20), [0, y + 0.72, 0]);
      if (i !== 1) drum([p.x, Y + 0.5, p.z], 0.45, 1, { s: 'metal' });
    });
    const top = (i) => V(POSTS[i].x, Y + PH[i] - 0.35, POSTS[i].z);
    const LAMPIN = V(-8.3, Y + 0.5, -109.4), ENDS = [[SOCK.clone().setY(Y + 0.6), top(1)], [top(1), top(0)], [top(0), LAMPIN], [top(2), LAMPIN]];
    function drawWire(a, b2) { const m = a.clone().lerp(b2, 0.5); m.y = Math.max(Y + 0.1, Math.min(a.y, b2.y) - 0.7); const w = new THREE.Mesh(tube([a.toArray(), m.toArray(), b2.toArray()], 0.06, 30, 8), wireMat); w.castShadow = true; scene.add(w); }
    const cover = { y: Y }, coverG = new THREE.Group(); scene.add(coverG); coverG.position.set(POSTS[2].x, Y, POSTS[2].z);
    { const b = new Bag(coverG, mats); b.add('steel', lathe([[1.08, 0], [1.14, 0.04], [1.0, 1.7], [0.9, 1.78], [0, 1.8]], 36)); b.add('steel', lathe([[0, 1.72], [0.92, 1.66], [1.04, 0.04], [1.08, 0]], 36)); b.add('steel', tube([[1.0, 1.3, 0], [1.7, 1.35, 0], [1.75, 0.6, 0], [1.08, 0.45, 0]], 0.09, 24, 8)); b.flush(); }
    const coverCol = drum([POSTS[2].x, Y + 0.9, POSTS[2].z], 1.12, 1.8, { s: 'metal' });
    const tCover = game.target({
      by: 'magnet', kind: 'hold', pos: () => V(POSTS[2].x, cover.y + 1.2, POSTS[2].z), range: 11, label: '按住：掀开量杯', canUse: () => !S.wires[2],
      onStart() { S.cover = 1; }, onEnd() { S.cover = 0; },
    });
    const wireDone = () => S.wires.every(Boolean);
    const tPosts = POSTS.map((p, i) => game.target({
      by: 'needle', kind: 'tap', pos: V(p.x, Y + PH[i] - 0.2, p.z), range: 10, label: '穿保险丝', canUse: () => S.lid && !S.wires[i] && (i !== 2 || cover.y > Y + 1.5),
      onStart() {
        S.wires[i] = true; tPosts[i].enabled = false; sfx('threadTight', p); fx.sparks(top(i), undefined, 16);
        if (i === 0) drawWire(...ENDS[2]); if (i === 1) drawWire(...ENDS[0]); if (i === 2) {                                                    // 量杯挪到一边，别再碍事
          drawWire(...ENDS[3]); tCover.enabled = false; coverCol.enabled = false; const a = coverG.position.clone(), e = V(-7.4, Y, -114.4);
          tween(0.8, (k) => { coverG.position.lerpVectors(a, e, ease(k)); coverG.position.y = lerp(a.y, Y, k * k); }, () => { if (!players.some((p) => near(p, e.x, e.z, 1.6))) { coverCol.setPose(V(e.x, Y + 0.9, e.z)); coverCol.enabled = true; } });
        }
        if (S.wires[0] && S.wires[1] && i < 2) drawWire(...ENDS[1]);
        if (wireDone()) say('bubu', '穿针引线，专业的！', 2.2);
      },
    }));
    const pads = [game.pad({ pos: [-7, Y, -119], radius: 1.2, hold: true }), game.pad({ pos: [8.4, Y, -119], radius: 1.2, hold: true })];
    // 指示灯：缺什么一眼看懂（左电池，右保险丝）
    const leds = [0, 1].map((i) => { const m = new THREE.MeshStandardMaterial({ color: '#220806', emissive: '#ff2a10', emissiveIntensity: 1.6, roughness: 0.3 }); const s = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 14), m); s.position.set(-1.6 + i * 1.2, Y + 0.72, -120.6); scene.add(s); return m; });
    E0.add('woodPainted', rbox(3, 0.5, 1.2, 0.12), [-1, Y + 0.25, -120.6]).add('brass', cyl(0.3, 0.06, 20), [-1.6, Y + 0.52, -120.6]).add('brass', cyl(0.3, 0.06, 20), [-0.4, Y + 0.52, -120.6]); solid([-1, Y + 0.25, -120.6], [3, 0.5, 1.2]);
    for (const [a, b2] of [[[-5.6, 6.1, -119.4], [-2.4, 6.15, -120.4]], [[7, 6.1, -119.6], [0.4, 6.15, -120.8]]]) E0.add('rubber', tube([a, [lerp(a[0], b2[0], 0.4), 6.08, a[2] - 0.9], b2], 0.09, 30, 8));
    // 灯头发光体与聚光
    const bulbMat = new THREE.MeshStandardMaterial({ color: '#fff0d8', emissive: '#ffc27a', emissiveIntensity: 0, roughness: 0.4 });
    const LAMPHEAD = V(-3.6, Y + 12.4, -107.5);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.75, 24, 18), bulbMat); bulb.position.copy(LAMPHEAD); scene.add(bulb);
    const lampSpot = stage.addLight({ type: 'spot', pos: LAMPHEAD.toArray(), color: '#ffb566', intensity: 0, distance: 60, target: [1, Y, -107], angle: 0.95 });
    const lampGlow = stage.addLight({ type: 'point', pos: [LAMPHEAD.x, LAMPHEAD.y - 2, LAMPHEAD.z], color: '#ffa855', intensity: 0, distance: 46 });
    Object.assign(D, { bulb, lampSpot, lampGlow });

    // 卷尺：灯亮后弹出成桥
    const TX = 3.6;
    prop('measuring_tape_01', { pos: [TX, Y, -114.6], rot: [0, PI, 0], scale: 2, collider: 'box' });
    const tapeG = new THREE.Group(); scene.add(tapeG); tapeG.position.set(TX, Y + 0.05, -117.6);   // 从盒口贴着桌面伸出去，桌沿留出上桥的地方
    { const b = new Bag(tapeG, mats); b.add('paintYellow', rbox(2.4, 0.08, 19, 0.03), [0, -0.02, -9.5]);
      for (let i = 1; i < 94; i++) { const L = i % 10 === 0 ? 1.1 : i % 5 === 0 ? 0.7 : 0.4; b.add('steelDark', new THREE.BoxGeometry(L, 0.012, 0.035), [-1.16 + L / 2, 0.025, -i * 0.2], undefined, 1, 0); }
      b.add('steel', rbox(2.5, 0.5, 0.08, 0.03), [0, 0.12, -19]); b.flush(); }
    tapeG.scale.z = 0.02; const tapeCol = solid([TX, Y - 0.08, -129.1], [2.4, 0.2, 15], { s: 'metal' }); tapeCol.enabled = false;

    let padBuzz = 0;
    const lampFull = () => { bulbMat.emissiveIntensity = 9; lampSpot.intensity = 520; lampGlow.intensity = 260; wireMat.emissiveIntensity = 2.6; leds.forEach((m) => m.emissive.set('#40ff70')); };
    async function lightUp() {
      S.lit = true; game.objective(''); game.ui.clearSay?.(); talking = 0;
      sfx('lever', V(0, Y, -119)); players.forEach((p) => p.pose('celebrate'));
      wireMat.emissiveIntensity = 2.6; leds.forEach((m) => m.emissive.set('#40ff70'));
      tween(0.9, (k) => { const f = k < 0.7 ? (Math.sin(k * 70) > 0.2 ? 0.5 : 0) : 1; bulbMat.emissiveIntensity = f * 9; lampSpot.intensity = f * 520; lampGlow.intensity = f * 260; }, () => {
        lampFull(); stage.setMood(LAMP, 2.4); audio.intensity(0.75); sfx('win', LAMPHEAD); fx.shockwave(LAMPHEAD, 9, '#ffc27a'); game.shake(0.3);
      });
      await game.cutscene([
        { from: [9, 11, -122], to: [7, 12, -121], look: [-4, 13, -110], lookTo: [-4.6, 18, -109.5], time: 2.6, say: ['bubu', '亮、亮、亮……亮了！', 1.8] },
        { from: [26, 24, -132], to: [20, 30, -78], look: [0, 6, -106], lookTo: [0, 6, -100], time: 5, say: ['clock', '哦。原来这屋里这么脏。', 2.4] },
        { from: [15, 11, -119], to: [17, 12.5, -127], look: [TX, 6.5, -121], lookTo: [TX, 6, -130], time: 2.6, onStart: () => tween(0.7, () => {}, popTape), say: ['tietie', '卷尺震松了。正好，当桥。', 2.2] },
      ]);
      players.forEach((p) => p.pose(null)); popTape();
    }
    function popTape(quiet) {
      if (S.tape) return; S.tape = 1; if (!quiet) sfx('launch', V(TX, Y, -123));
      tween(0.45, (k) => { tapeG.scale.z = Math.max(0.02, ease(k)); }, () => { tapeCol.enabled = true; if (quiet) return; const e = V(TX, Y, -136.4); sfx('clang', e); fx.sparks(e, undefined, 24); game.shake(0.4, e); });
      if (!quiet) game.objective('踩着卷尺过去');
    }

    // ═════ 追逐：电缆盘 ═════
    const R = 2.7, roller = new THREE.Group(); scene.add(roller);
    { // 躺着滚，轴沿 X
      const all = new Bag(roller, mats), b = all.at([0, 0, 0], [0, 0, PI / 2]);
      for (const e of [-1, 1]) { b.add('woodLight', lathe([[0.4, -0.25], [R - 0.05, -0.25], [R, -0.2], [R, 0.2], [R - 0.05, 0.25], [0.4, 0.25], [0.4, -0.25]], 40), [0, e * 3.7, 0]); for (let i = 0; i < 8; i++) { const a = i * PI / 4; b.add('steelDark', cyl(0.14, 0.12, 10), [Math.cos(a) * 2, e * 4.0, Math.sin(a) * 2]); } b.add('steelDark', new THREE.TorusGeometry(R - 0.02, 0.06, 6, 40), [0, e * 3.7, 0], [PI / 2, 0, 0]); }
      const p = [[0.5, -3.5]]; for (let i = 0; i <= 24; i++) { const y = -3.4 + i * 0.28; p.push([2.0, y], [2.16, y + 0.14]); } p.push([0.5, 3.5]); b.add(M('felt', { color: '#e65238' }), lathe(p, 32));
      all.flush();
    }
    // 起始位置：架在门架上，等着掉下来
    for (const e of [-1, 1]) { E1.add('wood', rbox(1.4, 4.9, 4.6, 0.12), [e * 6.6, 8.3, -137.4]); solid([e * 6.6, 8.3, -137.4], [1.4, 4.9, 4.6]); }
    E1.add('wood', rbox(14.8, 0.6, 5, 0.12), [0, 11.0, -137.4], undefined, 1, 0.25, true);
    const PERCH = V(0, 11.3 + R, -137.4);
    roller.position.copy(PERCH);
    const ch = { state: 'idle', t: 0, z: 0, v: 0, y: 0, vy: 0, moved: false }; D.ch = ch;
    // 铁铁的铁板门
    const gate = new THREE.Group(); scene.add(gate); gate.position.set(0, Y, -177);
    { const b = new Bag(gate, mats); b.add('steel', rbox(9.4, 4.6, 0.16, 0.06), [0, 2.3, 0], undefined, 1, 0.2); for (const x of [-4.5, 4.5]) b.add('steelDark', rbox(0.4, 4.7, 0.3, 0.08), [x, 2.3, 0.05]); for (const y of [0.7, 2.3, 3.9]) b.add('steelDark', rbox(9, 0.16, 0.1, 0.04), [0, y, 0.12]); b.add('paintRed', cyl(0.7, 0.12, 28), [0, 2.4, 0.2], [PI / 2, 0, 0]); b.flush(); }
    const gateCol = solid([0, Y + 3.5, -177], [9.6, 7, 0.5], { s: 'metal' });
    const tGate = game.target({
      by: 'magnet', kind: 'tap', pos: V(0, Y + 2.4, -176.8), range: 17, label: '扳倒铁板', canUse: (p) => p.pos.z < -160 && p.pos.z > -177,
      onStart() { S.gate = true; tGate.enabled = false; gateCol.enabled = false; tween(0.4, (k) => { gate.rotation.x = -PI / 2 * k * k; gate.position.y = Y - 0.12 * k; }, () => { game.shake(0.3, gate.position); sfx('clang', gate.position, { pitch: 0.7 }); fx.dust(gate.position, 2); }); },
    });
    // 布布的木尺桥
    const plank = fallBridge({ x: 0, y: Y, z: -192.3, len: 12.8, width: 3.6, mat: 'woodLight', tick: 'steelDark' });
    { const b = new Bag(plank.group, mats); b.at([0, 8.4, 0.05], [PI / 2, 0, 0]).add('cork', cyl(0.5, 0.6, 20, 0.55), [0, 0.2, 0]); b.flush(); }
    const tPlank = game.target({
      by: 'needle', kind: 'tap', pos: V(0, Y + 8.4, -192), range: 26, label: '拉倒木尺', canUse: (p) => p.pos.z < -168 && p.pos.z > -183,
      onStart() { S.plank = true; tPlank.enabled = false; plank.drop(); },
    });
    const seg = () => (game.checkpointIndex >= 6 ? 1 : 0);
    let rumble = null;
    const chase = game.add({ update(dt) {
      if (ch.state === 'done') return;
      const alive = players.filter((p) => p.alive), back = alive.length ? Math.max(...alive.map((p) => p.pos.z)) : -999, front = alive.length ? Math.min(...alive.map((p) => p.pos.z)) : 999;
      if (ch.state === 'idle') {
        const line = seg() ? -170.4 : -148.6;
        if (alive.length === 2 && S.lit && back < line && back > -196) {
          ch.state = 'warn'; ch.t = seg() ? 0.8 : 1.1; ch.seg = seg(); S.roller = 'warn'; audio.intensity(1); game.objective('快跑！别回头！');
          if (!ch.told) { // 第一次：正面镜头看着它松脱，人先锁住，公平
            ch.told = true; ch.state = 'cine'; game.ui.clearSay?.(); talking = 0;
            game.cutscene([{ from: [6.5, 8.6, -160], to: [5, 8, -157], look: [0, 10.5, -140], lookTo: [0, 11.6, -139], time: 2.6, say: ['clock', '你们身后那个电缆盘，没拴牢。', 1.6] }])
              .then(() => { if (ch.state === 'cine') { ch.state = 'warn'; ch.t = 0.7; say('tietie', '……跑！', 0.8); } });
          }
          sfx('door', roller.position); game.shake(0.45, V(0, Y, back));
        }
      } else if (ch.state === 'cine') {
        roller.position.x = Math.sin(game.time * 34) * 0.07; roller.rotation.x -= dt * 0.25;
        if ((ch.creak = (ch.creak ?? 0) - dt) < 0) { ch.creak = 0.7; sfx('door', roller.position, { pitch: 0.8 }); fx.dust(V(rnd(-4, 4), 11, -137.4), 2); game.shake(0.15); }
      } else if (ch.state === 'warn') {
        ch.t -= dt;
        if (!ch.seg) { roller.position.x = Math.sin(ch.t * 40) * 0.08; roller.rotation.x -= dt * 0.9; roller.position.z = lerp(-140.4, PERCH.z, clamp(ch.t / 1.1, 0, 1)); }
        if (ch.t <= 0) { ch.state = 'roll'; S.roller = 'roll'; ch.t = 0; ch.z = ch.seg ? -156 : -140.4; ch.y = ch.seg ? Y + R : PERCH.y; ch.vy = 0; ch.v = 5; roller.position.x = 0; rumble ??= audio.loop('motor', { pos: roller.position }); }
      } else if (ch.state === 'roll') {
        const gap = ch.z - R - back;                                     // 与最后一个人的距离
        const blocked = (!S.gate && front > -177.5) || (!S.plank && front > -181);
        const want = blocked && back < -170 && gap < 5 ? 1.6 : gap > 7 ? 10.5 : gap > 4.5 ? 7 : gap > 3 ? 6.1 : gap > 1.8 ? 5 : 4;   // 紧咬着，但越近越慢：慌得起来，也逃得掉
        ch.v += (want - ch.v) * Math.min(1, dt * 3); ch.z -= ch.v * dt;
        const over = ch.z < -198.8;                                      // 滚进最后的缝
        const floor = over ? -60 : Y + R + (Math.abs(ch.z + 153.4) < 1 ? 0.5 : 0) + (Math.abs(ch.z + 172.4) < 1.9 ? 1.2 : 0);
        ch.vy -= 30 * dt; ch.y += ch.vy * dt;
        if (ch.y < floor) { if (ch.vy < -6) { game.shake(0.5, V(0, Y, ch.z)); fx.dust(V(0, Y, ch.z), 3); sfx('bossStomp', V(0, Y, ch.z), { volume: 0.7 }); } ch.y = Math.max(ch.y + (floor - ch.y) * 0.5, floor - 0.3); ch.vy = Math.max(0, -ch.vy * 0.22); }
        roller.position.set(0, ch.y, ch.z); roller.rotation.x -= ch.v * dt / R;
        S.rollerZ = ch.z; ch.t += dt; if (ch.t > 0.28) { ch.t = 0; fx.dust(V(rnd(-3.6, 3.6), Y + 0.1, ch.z + 1.4), 1); game.shake(clamp(0.2 - gap * 0.012, 0, 0.2), V(0, Y, ch.z)); }
        if (!over && !game.god) for (const p of alive) if (p.pos.z > ch.z - R * 0.86 && p.pos.z < ch.z + R && p.pos.y < ch.y + R * 0.8 && p.pos.y > Y - 2) p.die();
        if (over && ch.y < -14) {
          ch.state = 'done'; S.roller = 'done'; rumble?.stop(); rumble = null; roller.visible = false; sfx('explosion', V(0, -10, -200), { volume: 0.7 }); game.shake(0.5); audio.intensity(0.3);
          say('bubu', '我就说嘛，小菜一碟。', 2.2); say('tietie', '你刚才叫得比汽笛还响。', 2.4); game.objective('一起走进书架');
        } else if (!over && alive.length < 2 && game.checkpointIndex < 7) { ch.state = 'reset'; ch.t = 1.0; ch.moved = false; S.roller = 'reset'; rumble?.stop(); rumble = null; }
      } else if (ch.state === 'reset') {
        ch.t -= dt;
        if (ch.t <= 0 && !ch.moved) {                                    // 两个人一起从最近的检查点重来
          ch.moved = true; const c = cps[game.checkpointIndex]; players.forEach((p, i) => { if (p.alive) p.teleport(c.spawns[i]); });
          if (seg()) roller.position.set(0, Y + R, -156); else roller.position.copy(PERCH);
        }
        if (ch.moved && alive.length === 2) { ch.state = 'idle'; S.roller = 'idle'; audio.intensity(0.75); game.objective(''); }
      }
      rumble?.volume?.(clamp(1 - (ch.z - back) / 26, 0.15, 1));
    } });
    D.chase = chase;

    // ═════ 每帧机关 ═════
    let lastDraw = -1;
    const tmp = V(0, 0, 0), tmp2 = V(0, 0, 0);
    game.add({ update(dt, t) {
      for (let i = tasks.length - 1; i >= 0; i--) { const k = tasks[i]; k.t += dt; const q = Math.min(1, k.t / k.sec); k.fn(q); if (q >= 1) { tasks.splice(i, 1); k.done?.(); } }
      for (let i = waits.length - 1; i >= 0; i--) if (waits[i].test()) { const w = waits.splice(i, 1)[0]; w.fn(); }
      // 直接跳到追逐检查点（调试）时补上灯和桥
      if (!S.lit && game.checkpointIndex >= 5) { S.lit = true; lampFull(); stage.setMood(LAMP); popTape(true); }
      // 区段裁剪：离两个人都远的就不画
      if (Math.abs(t - lastDraw) > 0.2) { lastDraw = t; for (const g of sections) { const [a, b] = g.userData.z; g.visible = !!game.cut || players.some((p) => p.pos.z > b - 44 && p.pos.z < a + 34); } }
      lantern.intensity = 150 * (1 + Math.sin(t * 9) * 0.05 + Math.sin(t * 23) * 0.04);
      // 线桥：布布自己踩上去就塌
      const cheat = S.thread && bubu.pos.z < -33.3; scold -= dt;
      if (cheat && scold < 0) { scold = 8; say('tietie', '自己拉的桥，自己走不了。物理。', 2.6); }
      threadK = clamp(threadK + (S.thread && !cheat ? dt / 0.35 : -dt / 0.18), 0, 1); threadBridge.visible = threadK > 0.01; threadBridge.scale.set(1, 1, Math.max(0.01, ease(threadK))); threadCol.enabled = threadK > 0.9;
      // 弹射引导
      if (guide > 0) { guide -= dt; if (bubu.grounded && guide < 0.9 || !bubu.alive || bubu.active) guide = 0; else { const k = Math.max(guide, 0.1); bubu.vel.x = (CANTOP.x - bubu.pos.x) / k; bubu.vel.z = (CANTOP.z - bubu.pos.z) / k; const s = Math.hypot(bubu.vel.x, bubu.vel.z); if (s > 9) { bubu.vel.x *= 9 / s; bubu.vel.z *= 9 / s; } } }
      // 托盘：铁铁不能自己抬自己
      const selfLift = overTray(tietie) && tietie.pos.y > tray.y - 0.1 && tietie.pos.y < tray.y + 4;
      const up = S.tray && !selfLift; tray.y += clamp((up ? TRAY_TOP : 2) - tray.y, -3.2 * dt, 3.4 * dt);
      const wob = up && tray.y > 2.2 ? Math.sin(t * 5) * 0.03 : 0; tray.group.position.set(tray.x, tray.y + wob, tray.z); tray.group.rotation.z = wob * 0.6; trayCol.setPose(tmp.set(tray.x, tray.y + 0.1, tray.z));
      // 玻璃杯：下面有人时悬着，不会扣住人
      const inCup = players.some((p) => p.alive && near(p, cup.x, cup.z, 1.95) && p.pos.y < cup.y + 0.4) || (batHeld && S.battery === 'cup');
      const cy = S.cup ? Y + 3.4 : inCup && cup.y > Y + 0.4 ? cup.y : Y; cup.y += clamp(cy - cup.y, -4 * dt, 4.5 * dt); cupG.position.y = cup.y; cupG.rotation.z = Math.sin(t * 3) * 0.04 * (cup.y - Y) / 3; cupCol.enabled = cup.y < Y + 0.4;
      // 量杯
      if (!S.wires[2]) {
        const inCov = cover.y > Y + 0.4 && players.some((p) => p.alive && near(p, POSTS[2].x, POSTS[2].z, 1.65) && p.pos.y < cover.y + 0.4);
        cover.y += clamp((S.cover ? Y + 2.9 : inCov ? cover.y : Y) - cover.y, -4 * dt, 4.5 * dt); coverG.position.y = cover.y; coverCol.enabled = cover.y < Y + 0.4;
      }
      // 电池：吸住跟着铁铁走，松手落地；掉下桌就送回来
      if (S.battery !== 'in') {
        if (batHeld && tietie.alive) {
          tmp2.set(tietie.pos.x + Math.sin(tietie.yaw) * 1.25, tietie.pos.y + 0.35, tietie.pos.z + Math.cos(tietie.yaw) * 1.25);
          bat.lerp(tmp2, Math.min(1, dt * 7)); batV = 0;
          if (S.battery === 'cup' && Math.hypot(bat.x - cup.x, bat.z - cup.z) > 1.9) { S.battery = 'out'; say('tietie', '到手。沉甸甸的。', 1.8); game.objective('铁铁：把电池搬到木座上'); }
        } else {
          batHeld = 0; const on = Math.abs(bat.x) < 13.8 && bat.z < -90.2 && bat.z > -121.8;
          batV -= 22 * dt; bat.y += batV * dt; if (on && bat.y < Y) { if (batV < -5) sfx('clang', bat, { volume: 0.6 }); bat.y = Y; batV = 0; }
          if (bat.y < -8) { bat.set(cup.x - 2.8, Y + 3, cup.z); batV = 0; fx.poof(bat); }
          if (S.battery === 'cup') { bat.x = lerp(bat.x, cup.x, Math.min(1, dt * 6)); bat.z = lerp(bat.z, cup.z, Math.min(1, dt * 6)); }
        }
        if (S.battery === 'out' && Math.hypot(bat.x - SOCK.x, bat.z - SOCK.z) < 2.1 && bat.y < Y + 3) {
          S.battery = 'in'; tBat.enabled = false; batHeld = 0; bat.set(SOCK.x, Y + 0.44, SOCK.z); sfx('lever', bat); fx.sparks(V(bat.x, Y + 1.8, bat.z), undefined, 24); game.shake(0.2, bat); say('tietie', '电池，就位。', 2);
        }
        batG.rotation.z = batHeld ? Math.sin(t * 6) * 0.12 : 0;
      }
      batG.position.copy(bat);
      if (!S.lit) { leds[0].emissive.set(S.battery === 'in' ? '#40ff70' : '#ff2a10'); leds[1].emissive.set(wireDone() ? '#40ff70' : '#ff2a10'); }
      // 开灯
      padBuzz -= dt;
      if (!S.lit && pads[0].pressed && pads[1].pressed) { if (S.battery === 'in' && wireDone()) lightUp(); else if (padBuzz < 0) { padBuzz = 6; fx.sparks(V(-1, Y + 0.8, -120.6), undefined, 12); say('clock', S.battery === 'in' ? '保险丝没接全。光踩有什么用。' : '没电池。你们指望它靠毅力发光？', 2.6); } }
      // 防软锁：铁铁已经过去、布布却在柜顶重生，就没人能弹射布布了，直接接过来
      for (const p of players) {
        p.lost = game.checkpointIndex >= 4 && p.alive && !p.locked && p.pos.z > -80 ? (p.lost ?? 0) + dt : 0;
        if (p.lost > 1.2) { p.lost = 0; fx.poof(p.pos); p.teleport(cps[game.checkpointIndex].spawns[p.id]); fx.poof(p.pos); sfx('respawn', p.pos); say('clock', '落下一个。行，我给你拎过来。', 2.4); }
      }
      // 胶水减速
      for (const p of players) p.slow = p.grounded && glues.some(([x, y, z, r]) => near(p, x, z, r) && Math.abs(p.pos.y - y) < 0.3) ? 0.35 : 1;
    } });

    // ═════ 收集品 12 枚 ═════
    for (const pos of [[-9.4, 3.9, -3.2], [11.4, 0.7, 7.4], [-8.2, 3.2, -29.2], [10.6, 2.7, -31.6], [6, 2.9, -39.4], [-11.8, 2.7, -47.4],
      [11.8, 8.7, -74.6], [-5, 15.3, -73], [-4.4, 11.4, -82.6], [-12.6, 6.7, -96.2], [-12.6, 6.7, -112.4], [3.4, 7.2, -159]]) {
      const n = scene.children.length; game.collect({ pos, kind: 'button' });
      for (const m of scene.children.slice(n)) { m.userData.z = [pos[2] + 2, pos[2] - 2]; sections.push(m); }   // 远处的不画
    }

    // ═════ 镜头 ═════
    game.cameraHint({ pos: [0, 2, -31], radius: 6, pitch: 0.34, dist: 9.5 });
    game.cameraHint({ pos: [0, 2, -54], radius: 7, pitch: 0.24, dist: 10 });
    game.cameraHint({ pos: [-4, 9, -69], radius: 7, pitch: 0.24, dist: 9.5 });
    game.cameraHint({ pos: [-5, 14.5, -74], radius: 5, pitch: 0.4, dist: 9.5 });
    game.cameraHint({ pos: [0, 6, -106], radius: 15, pitch: 0.42, dist: 9 });
    for (const z of [-152, -160, -168, -176, -184, -192, -199]) game.cameraHint({ pos: [0, 7, z], radius: 6.5, pitch: 1.0, dist: 15 });

    // ═════ 开场 ═════
    players.forEach((p) => p.pose('sit'));
    game.cutscene([
      { from: [26, 26, 30], to: [14, 15, 22], look: [-2, 4, -30], lookTo: [0, 2, -16], time: 4.6, say: ['clock', '深更半夜，八音盒停了。', 3] },
      { from: [-2.5, 3.2, 1.5], to: [-4, 2.9, 0.6], look: [-9.4, 1.8, -3.2], lookTo: [-9.4, 1.8, -3.2], time: 4.2, say: ['clock', '天亮前没人上弦，你们就都别醒了。', 3.4] },
      { from: [2.4, 1.6, -0.6], to: [0.6, 1.5, 0.6], look: [0, 0.9, 4], lookTo: [0, 0.8, 4], time: 3.6, say: ['bubu', '上弦？我最快！你别跟着我。', 2.8] },
      { from: [-1.6, 1.8, 7.4], to: [0, 2.7, 9], look: [0.4, 0.9, 2], lookTo: [0, 1.4, -8], time: 3.8, say: ['tietie', '你没有手指。我也没有。所以要两个人。', 3.2] },
    ]).then(() => {
      players.forEach((p) => p.pose(null)); S.phase = 'play';
      if (game.checkpointIndex > 0) return;
      game.objective('穿过工作台，找到八音盒'); say('clock', '摇杆走，按“跳”。空中还能再跳一次。', 3.4);
    });

    // ═════ 对话触发 ═════
    const act = (test, fn) => when(() => S.phase === 'play' && test(), fn);
    act(() => some((p) => p.pos.z < -8.6 && p.pos.z > -14), () => say('bubu', '前面有缝！跳起来再按“冲”，飞过去！', 2.8));
    act(() => some((p) => p.pos.z < -20.5 && p.pos.z > -33 && p.grounded), () => { say('tietie', '前面这条缝，十三格。我跳不过去。我算过。', 3); say('bubu', '看见对面软木塞没？我按住“飞针”，给你拉座桥。', 3.4); game.objective('布布：站到桌边，按住“飞针”拉线桥'); });
    act(() => S.thread && tietie.pos.z < -34 && tietie.pos.z > -46, () => say('bubu', '快走！我手酸！', 2));
    act(() => !S.ruler && tietie.alive && tietie.grounded && tietie.pos.z < -46, () => { say('tietie', '到了。夹子拽着把钢尺，我扯开它。', 2.6); game.objective('铁铁：用磁力扯开长尾夹'); });
    act(() => S.ruler && bubu.pos.z < -46 && bubu.pos.y < 7, () => { say('bubu', '抽屉柜好高……你抬我？', 2.2); say('tietie', '站到托盘上。别乱蹦。', 2.2); game.objective('布布站上托盘，铁铁按住磁力'); });
    act(() => !S.stairs && bubu.pos.y > 7.8 && bubu.grounded && bubu.pos.z < -60 && bubu.pos.z > -76, () => { say('bubu', '上面风景不错！哦对，你还在下面。', 2.8); game.objective('布布：拉开木塞，给铁铁弄个台阶'); });
    act(() => S.stairs && tietie.pos.y > 7.8 && tietie.pos.z < -60, () => { say('tietie', '那个瓶盖是铁的。你站上去。', 2.4); say('bubu', '……你为什么在笑？', 2); game.objective('布布站上瓶盖，铁铁点一下磁力'); });
    act(() => bubu.pos.y > 14 && bubu.grounded && bubu.pos.z < -70, () => { say('bubu', '有个吊钩！按住“飞针”荡过去，松手就飞！', 3); game.objective('布布：按住“飞针”，荡到对面'); });
    act(() => bubu.pos.z < -89.5 && bubu.grounded && !S.lid, () => { say('tietie', '那我呢。', 1.6); game.objective('布布：松开右边的线结'); });
    act(() => both((p) => p.pos.z < -89.5 && p.pos.z > -122) && !S.lit, () => {
      say('clock', '台灯灭了三年。电池在杯子里，保险丝……没有。', 3.4); say('bubu', '缝衣线行不行？', 1.8); say('tietie', '理论上不行。试试。', 2.2);
      game.objective('装电池、穿三个接线柱，再一起踩踏板');
    });
    act(() => S.lit && both((p) => p.pos.z < -137.5 && p.pos.z > -148), () => { say('bubu', '头顶那个大家伙是什么？', 2); say('tietie', '电缆盘。大约四公斤。架得很随便。', 2.6); game.objective('继续往前走'); });

    // ── 卡关提示：同一步 40 秒没进展就提醒一句 ──
    const hints = [
      [() => some((p) => p.pos.z < -20 && p.pos.z > -33.5) && !S.ruler, () => 0, '小狐狸站到桌边，按住“飞针”别松。铁皮的，走。'],
      [() => S.ruler && !S.stairs && both((p) => p.pos.z < -46), () => (bubu.pos.y > 7 ? 1 : 0), '布布站托盘，铁铁站旁边按住“磁力”。到顶就跳上柜子。', '柜顶有个软木塞卡着字典。拉它。'],
      [() => S.stairs && !S.lid && some((p) => p.pos.z < -60), () => (bubu.pos.z < -88 ? 2 : bubu.pos.y > 13 ? 1 : 0), '布布站瓶盖，铁铁点一下。别问为什么。', '抬头看吊钩。按住荡过去，过了最低点再松。', '右边的线结，点一下。锅盖就下来了。'],
      [() => S.lid && tietie.pos.z > -89, () => 0, '铁皮的，看锅盖。按“磁力”，吸过去，再跳。'],
      [() => !S.lit && both((p) => p.pos.z < -89), () => (S.battery === 'cup' ? 0 : S.battery === 'out' ? 1 : !S.wires[2] ? 2 : !wireDone() ? 3 : 4),
        '布布拎住杯子，铁铁把电池吸出来。', '电池吸住别松，搬到右前方的木座上。', '铁铁掀开量杯，布布趁机穿线。', '还差接线柱。会反光的铜疙瘩，点一下。', '踏板有两块。你们也正好有两个。'],
    ].map(([on, step, ...l]) => ({ on, step, l, t: 0, last: -1 }));
    let hintTick = 0;
    game.add({ update(dt) {
      hintTick += dt; if (hintTick < 0.5) return; const d = hintTick; hintTick = 0; if (S.phase !== 'play') return;
      for (const h of hints) { if (!h.on()) { h.t = 0; continue; } const s = h.step(); if (s !== h.last) { h.last = s; h.t = 0; } h.t += d; if (h.t > 40) { h.t = 0; say('clock', h.l[s], 3.6); } }
    } });

    [A, B, C, K, E0, E1, E2, F].forEach((b) => b.flush());
    Object.assign(D, { ruler, plank, tray, trayCol, cup, bat, cover, pads, dicts, lid, HOOK, LID1, SOCK, POSTS, TX, roller, sections, lightUp, popTape, NIGHT, LAMP,
      targets: { tThread, tRuler, tTray, tWedge, tCap, tSwing, tZip, tKnot, tCup, tBat, tCover, tPosts, tGate, tPlank } });
  },
};
