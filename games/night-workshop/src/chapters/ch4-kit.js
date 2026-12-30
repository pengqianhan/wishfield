// 第四章的搭景工具：几何合并、厨房材质、餐具、番茄定时器"三分"
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const PI = Math.PI, TAU = PI * 2;
export const { clamp, lerp, damp } = THREE.MathUtils;
export const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

let seed = 11;
export const reseed = (n = 11) => { seed = n; };
export const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); };

export const mtx = (pos = [0, 0, 0], rot = [0, 0, 0], scl = 1) => new THREE.Matrix4().compose(
  V(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), Array.isArray(scl) ? V(...scl) : V(scl, scl, scl));

// 按世界尺寸投影 UV；纹路默认顺着 Z / Y，turn 时顺着 X
function worldUV(g, s, turn) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2), ou = rnd(), ov = rnd();
  for (let i = 0; i < p.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
    let u, v;
    if (ny >= nx && ny >= nz) { u = p.getX(i); v = p.getZ(i); } else if (nx >= nz) { u = p.getZ(i); v = p.getY(i); } else { u = p.getX(i); v = p.getY(i); }
    if (turn) [u, v] = [v, u];
    uv[i * 2] = u * s + ou; uv[i * 2 + 1] = v * s + ov;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// 几何收集袋：同材质合并成一次绘制
export class Bag {
  constructor(parent, mats, base = new THREE.Matrix4(), store = new Map()) { this.parent = parent; this.mats = mats; this.base = base; this.store = store; }
  at(pos, rot, scl) { return new Bag(this.parent, this.mats, this.base.clone().multiply(mtx(pos, rot, scl)), this.store); }
  add(mat, geo, pos, rot, scl, uv = 0.25, turn = false) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.clearGroups();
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
      mesh.castShadow = shadow && !m.transparent && !m.userData.noShadow; mesh.receiveShadow = true;
      this.parent.add(mesh); list.forEach((g) => g.dispose());
    }
    this.store.clear();
    return this.parent;
  }
}

export const rbox = (w, h, d, r = 0.08, seg = 1) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
export const cyl = (r, h, n = 24, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n);
export const lathe = (pts, n = 28) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);
export const tube = (pts, r, seg = 32, n = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), seg, r, n, false);
export const ball = (r, a = 20, b = 14) => new THREE.SphereGeometry(r, a, b);
export const ring = (r, t, a = 8, b = 32, arc) => new THREE.TorusGeometry(r, t, a, b, arc);
export function plate(shape, depth, bevel = 0.02) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 16 });
  g.rotateX(-PI / 2); return g;
}

export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export const HAND = '"Kaiti SC","STKaiti","KaiTi","Songti SC",serif';

// 高度画布 -> 法线贴图
function normalFrom(w, h, draw, k = 2) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); draw(x, w, h);
  const s = x.getImageData(0, 0, w, h).data, o = new Uint8Array(w * h * 4), at = (i, j) => s[(((j + h) % h) * w + ((i + w) % w)) * 4] / 255;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const dx = (at(i - 1, j) - at(i + 1, j)) * k, dy = (at(i, j + 1) - at(i, j - 1)) * k, l = Math.hypot(dx, dy, 1), q = (j * w + i) * 4;
    o[q] = (dx / l * 0.5 + 0.5) * 255; o[q + 1] = (-dy / l * 0.5 + 0.5) * 255; o[q + 2] = (1 / l * 0.5 + 0.5) * 255; o[q + 3] = 255;
  }
  const t = new THREE.DataTexture(o, w, h); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

// 本章材质。每次进章节新建一份，离开时 stage.clear() 会释放
export function kitchenMats(mats) {
  const N = 512, C = N / 4;
  const wrap = (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const tileTex = (cols, grout) => {
    reseed(31);
    const shade = Array.from({ length: 16 }, () => rnd(-1, 1)), pick = Array.from({ length: 16 }, () => rnd() < 0.13 ? 1 : 0);
    const map = wrap(canvasTex(N, N, (g) => {
      g.fillStyle = grout; g.fillRect(0, 0, N, N);
      for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(20,16,10,${rnd(0, 0.18)})`; g.fillRect(rnd(0, N), rnd(0, N), 2, 2); }
      for (let i = 0; i < 16; i++) {
        const x = (i % 4) * C, y = (i >> 2) * C, c = new THREE.Color(cols[pick[i]]); c.offsetHSL(shade[i] * 0.008, 0, shade[i] * 0.03);
        const k = g.createLinearGradient(x, y, x + C, y + C); k.addColorStop(0, '#' + c.clone().offsetHSL(0, 0, 0.025).getHexString()); k.addColorStop(1, '#' + c.clone().offsetHSL(0, 0, -0.03).getHexString());
        g.fillStyle = k; g.beginPath(); g.roundRect(x + 4, y + 4, C - 8, C - 8, 7); g.fill();
        g.strokeStyle = 'rgba(60,40,20,.22)'; g.lineWidth = 2; g.stroke();
      }
      for (let i = 0; i < 7; i++) { g.strokeStyle = 'rgba(70,56,40,.35)'; g.lineWidth = 1; let x = rnd(0, N), y = rnd(0, N); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) g.lineTo(x += rnd(-14, 14), y += rnd(4, 16)); g.stroke(); }
    }));
    const rough = wrap(canvasTex(N, N, (g) => { g.fillStyle = 'rgb(0,235,0)'; g.fillRect(0, 0, N, N); for (let i = 0; i < 16; i++) { g.fillStyle = `rgb(0,${28 + Math.floor(rnd(0, 26))},0)`; g.beginPath(); g.roundRect((i % 4) * C + 5, (i >> 2) * C + 5, C - 10, C - 10, 7); g.fill(); } }, false));
    const normalMap = normalFrom(N, N, (g) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
      for (let i = 0; i < 16; i++) for (let k = 0; k < 6; k++) { g.fillStyle = `rgb(${90 + k * 28},0,0)`; g.beginPath(); g.roundRect((i % 4) * C + 3 + k * 1.3, (i >> 2) * C + 3 + k * 1.3, C - 6 - k * 2.6, C - 6 - k * 2.6, 7); g.fill(); }
    }, 1.6);
    return { map, roughnessMap: rough, normalMap };
  };
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const K = {
    tile: std({ ...tileTex(['#cfd8cf', '#5e93a0'], '#8d877a'), roughness: 1, metalness: 0, envMapIntensity: 1.3 }),
    tileDark: std({ ...tileTex(['#4f7f87', '#d9c79a'], '#3a3f3e'), roughness: 1, metalness: 0, envMapIntensity: 1.3 }),
    enamel: std({ color: '#d8d4c6', roughness: 0.16, metalness: 0, envMapIntensity: 1.35, side: THREE.DoubleSide }),
    basin: std({ color: '#ffffff', roughness: 0.34, metalness: 0, envMapIntensity: 1.0, map: wrap(canvasTex(512, 512, (g) => { // 用旧的搪瓷：水渍、磕掉的瓷
      reseed(77); g.fillStyle = '#b4bdb8'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 70; i++) { const x = rnd(0, 512), y = rnd(0, 512), r = rnd(20, 110), k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, `rgba(${rnd() < 0.5 ? '120,104,72' : '205,214,210'},${rnd(0.05, 0.2)})`); k.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = k; g.fillRect(0, 0, 512, 512); }
      for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(110,92,60,${rnd(0.03, 0.09)})`; g.lineWidth = rnd(1, 3); g.beginPath(); g.arc(rnd(0, 512), rnd(0, 512), rnd(8, 40), 0, rnd(2, 6.3)); g.stroke(); } for (let i = 0; i < 9; i++) { g.fillStyle = '#2c2a2a'; g.beginPath(); g.ellipse(rnd(0, 512), rnd(0, 512), rnd(2, 7), rnd(2, 5), rnd(0, 3), 0, 7); g.fill(); } })) }),
    hob: std({ color: '#5a6066', roughness: 0.5, metalness: 0.55, envMapIntensity: 1.25 }),
    china: std({ color: '#d3d8d8', roughness: 0.14, metalness: 0, envMapIntensity: 1.4, side: THREE.DoubleSide }),
    blue: std({ color: '#1f4f86', roughness: 0.18, metalness: 0, envMapIntensity: 1.3, side: THREE.DoubleSide }),
    green: std({ color: '#2f7d5e', roughness: 0.2, metalness: 0, envMapIntensity: 1.2, side: THREE.DoubleSide }),
    red: std({ color: '#c2311f', roughness: 0.22, metalness: 0, envMapIntensity: 1.2 }),
    yellow: std({ color: '#e2a92a', roughness: 0.26, metalness: 0, envMapIntensity: 1.1 }),
    black: std({ color: '#15171a', roughness: 0.24, metalness: 0.1, envMapIntensity: 1.3 }),
    iron: std({ color: '#26282b', roughness: 0.55, metalness: 0.65, envMapIntensity: 1.1 }),
    chrome: std({ color: '#dfe4e8', roughness: 0.13, metalness: 1, envMapIntensity: 1.5 }),
    wet: mats.get('steel', { color: '#c6d0d6', roughness: 0.62, envMapIntensity: 1.5, dust: 0 }),
    lemon: std({ color: '#f1c52c', roughness: 0.42 }),
    pith: std({ color: '#fff3c0', roughness: 0.55 }),
    pulp: std({ color: '#ffd84a', roughness: 0.22, emissive: '#5a3a00', emissiveIntensity: 0.35 }),
    spongeY: std({ color: '#f0c038', roughness: 0.95, normalMap: normalFrom(256, 256, (g) => { reseed(5); g.fillStyle = '#c00'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(0,0,0,${rnd(0.4, 1)})`; g.beginPath(); g.arc(rnd(0, 256), rnd(0, 256), rnd(2, 9), 0, 7); g.fill(); } }, 3) }),
    spongeG: std({ color: '#3f8f4c', roughness: 1 }),
    soap: new THREE.MeshPhysicalMaterial({ color: '#7fd06a', roughness: 0.12, transparent: true, opacity: 0.82, envMapIntensity: 1.4, clearcoat: 1 }),
    glass: mats.get('glass', { opacity: 0.16, color: '#cfe8ee', envMapIntensity: 2.2 }),
    tint: new THREE.MeshPhysicalMaterial({ color: '#8fd3e0', roughness: 0.05, transparent: true, opacity: 0.35, depthWrite: false, envMapIntensity: 1.6 }),
    water: new THREE.MeshStandardMaterial({ color: '#4aa3bd', roughness: 0.05, transparent: true, opacity: 0.72, envMapIntensity: 1.6 }),
  };
  K.spongeY.normalMap.repeat.set(1.2, 1.2);
  K.glass.depthWrite = false;
  return K;
}

// ---------- 餐具（底面中心在原点） ----------
export const G = {
  dish: (r = 2, h = 0.32) => lathe([[0, 0], [r * 0.55, 0], [r * 0.58, 0.05], [r * 0.6, 0.08], [r * 0.96, h], [r, h + 0.03], [r * 0.97, h + 0.07], [r * 0.62, 0.17], [r * 0.5, 0.12], [0, 0.12]], 40),
  bowl: (r = 1.6, h = 1.3) => lathe([[0, 0], [r * 0.42, 0], [r * 0.45, 0.1], [r * 0.7, h * 0.3], [r * 0.92, h * 0.68], [r, h], [r * 0.96, h + 0.04], [r * 0.86, h * 0.7], [r * 0.62, h * 0.34], [r * 0.3, 0.2], [0, 0.17]], 40),
  cup: (r = 0.95, h = 2) => lathe([[0, 0], [r * 0.78, 0], [r * 0.85, 0.08], [r * 0.95, h * 0.3], [r, h], [r * 0.94, h + 0.04], [r * 0.88, h], [r * 0.84, h * 0.3], [r * 0.7, 0.16], [0, 0.14]], 32),
  glass: (r = 0.8, h = 2.6) => lathe([[0, 0], [r * 0.84, 0], [r * 0.86, 0.06], [r, h], [r * 0.95, h + 0.03], [r * 0.9, h], [r * 0.78, 0.22], [0, 0.2]], 24),
};
const outline = (pts) => { const s = new THREE.Shape(); s.moveTo(...pts[0]); s.splineThru(pts.slice(1).map((p) => new THREE.Vector2(...p))); return s; };
// 餐具平躺，沿 +Z 伸展，头在 +Z；长约 9
export function fork(b, m, s = 1) {
  const k = b.at([0, 0.12 * s, 0], [0, 0, 0], s);
  k.add(m, rbox(0.42, 0.13, 4.6, 0.06, 2), [0, 0, -2.3]).add(m, rbox(0.72, 0.13, 1.4, 0.06, 2), [0, 0, -4.6]).add(m, cyl(0.17, 1.2, 12), [0, 0, 0.4], [PI / 2, 0, 0]);
  k.add(m, rbox(1.5, 0.12, 1.3, 0.3, 2), [0, 0.03, 1.5]);
  for (let i = 0; i < 4; i++) k.add(m, cyl(0.105, 2.2, 8, 0.05), [-0.6 + i * 0.4, 0.09, 3.1], [PI / 2 - 0.07, 0, 0]);
}
export function spoon(b, m, s = 1) {
  const k = b.at([0, 0.12 * s, 0], [0, 0, 0], s);
  k.add(m, rbox(0.42, 0.13, 4.8, 0.06, 2), [0, 0, -2.3]).add(m, rbox(0.72, 0.13, 1.4, 0.06, 2), [0, 0, -4.7]).add(m, cyl(0.16, 1.2, 12), [0, 0, 0.5], [PI / 2, 0, 0]);
  const g = new THREE.SphereGeometry(1, 24, 10, 0, TAU, PI * 0.52, PI * 0.48); k.add(m, g, [0, 0.35, 2.3], [0, 0, 0], [0.98, 0.42, 1.45]);
  k.add(m, ring(1, 0.05, 6, 32), [0, 0.35, 2.3], [PI / 2, 0, 0], [0.98, 1, 1.45]);
}
export function knife(b, m, h, s = 1) {
  const k = b.at([0, 0.16 * s, 0], [0, 0, 0], s);
  k.add(h, rbox(0.55, 0.3, 3.6, 0.13, 2), [0, 0, -2.4]);
  const w = outline([[-0.3, -0.5], [-0.32, 2.8], [0, 4.3], [0.34, 3.4], [0.36, 0], [0.3, -0.5]]); const g = new THREE.ExtrudeGeometry(w, { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }); g.rotateX(PI / 2); k.add(m, g, [0, 0.03, 0]);
}
export function lemonSlice(b, K, r = 1.6, h = 0.34) {
  b.add(K.lemon, cyl(r, h, 40), [0, h / 2, 0]); b.add(K.pith, cyl(r * 0.94, 0.02, 40), [0, h + 0.012, 0]);
  for (let i = 0; i < 9; i++) { const s = new THREE.Shape(), a = 0.29; s.moveTo(0.1 * r, 0); s.lineTo(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86); s.absarc(0, 0, r * 0.88, a, -a, true); s.closePath(); b.add(K.pulp, plate(s, 0.02, 0.02), [0, h + 0.02, 0], [0, i * TAU / 9, 0]); }
}
export function lemon(b, K, r = 1.5) { b.add(K.lemon, lathe([[0, -1.25 * r], [0.16 * r, -1.2 * r], [0.24 * r, -1.0 * r], [0.7 * r, -0.72 * r], [r * 0.98, 0], [0.7 * r, 0.72 * r], [0.24 * r, 1.02 * r], [0.1 * r, 1.14 * r], [0, 1.14 * r]], 28), [0, r * 0.98, 0], [0, 0, PI / 2]); }
export function sponge(b, K, w = 4, h = 1.3, d = 2.6) { b.add(K.spongeY, rbox(w, h * 0.78, d, 0.16, 3), [0, h * 0.39, 0]); b.add(K.spongeG, rbox(w, h * 0.24, d, 0.08, 2), [0, h * 0.88, 0]); }
export function soapBottle(b, K, s = 1) {
  const k = b.at([0, 0, 0], [0, 0, 0], s);
  k.add(K.soap, lathe([[0, 0], [1.25, 0], [1.4, 0.2], [1.35, 2.2], [1.05, 3.1], [1.3, 4.2], [1.15, 5.2], [0.6, 5.8], [0.45, 6.1], [0, 6.1]], 36));
  k.add(K.enamel, lathe([[0, 6.0], [0.55, 6.0], [0.55, 6.7], [0.3, 6.9], [0.18, 7.5], [0, 7.5]], 24));
  const m = new THREE.MeshStandardMaterial({ roughness: 0.4, map: canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#f4f1e2'; g.fillRect(0, 0, w, h); g.fillStyle = '#c33a22'; g.fillRect(0, 0, w, 40); g.fillRect(0, h - 26, w, 26);
    g.fillStyle = '#1d5a3c'; g.font = `700 92px ${HAND}`; g.textAlign = 'center'; for (const x of [128, 384]) { g.fillText('白 雪', x, 140); }
    g.font = `30px ${HAND}`; for (const x of [128, 384]) g.fillText('洗洁精 · 泡多不伤毛', x, 196);
  }) });
  k.add(m, new THREE.CylinderGeometry(1.37, 1.415, 1.7, 36, 1, true), [0, 1.35, 0], [0, 0, 0], 1, 0);
}
export function matchbox(b, K, mats) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, map: canvasTex(256, 160, (g, w, h) => { g.fillStyle = '#d9a63a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8c2219'; g.lineWidth = 8; g.strokeRect(10, 10, w - 20, h - 20); g.fillStyle = '#8c2219'; g.font = `700 54px ${HAND}`; g.textAlign = 'center'; g.fillText('安全火柴', w / 2, 98); }) });
  b.add('cardboard', rbox(3, 0.75, 1.9, 0.05), [0, 0.38, 0]); b.add(m, new THREE.PlaneGeometry(2.9, 1.8), [0, 0.765, 0], [-PI / 2, 0, 0], 1, 0);
}
// 锅：带双耳
export function pot(b, m, rim, r = 2.6, h = 2) {
  b.add(m, lathe([[0, 0], [r * 0.92, 0], [r * 0.99, 0.12], [r, 0.3], [r, h], [r * 1.05, h + 0.06], [r * 0.98, h + 0.1], [r * 0.95, h], [r * 0.95, 0.35], [r * 0.85, 0.16], [0, 0.16]], 44)); b.add(rim, ring(r * 1.02, 0.07, 8, 44), [0, h + 0.05, 0], [PI / 2, 0, 0]);
  for (const e of [-1, 1]) b.add(rim, tube([[e * r, h * 0.74, -0.7], [e * (r + 0.6), h * 0.8, -0.55], [e * (r + 0.7), h * 0.8, 0.55], [e * r, h * 0.74, 0.7]], 0.13, 20, 8));
}

// ---------- 番茄定时器"三分" ----------
export const TOMATO_SVG = `<svg viewBox="0 0 64 64"><defs><radialGradient id="nwtm" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#ff7a55"/><stop offset=".45" stop-color="#d8351f"/><stop offset="1" stop-color="#7a140c"/></radialGradient></defs>
<ellipse cx="32" cy="58" rx="19" ry="3.4" fill="#000" opacity=".25"/><path d="M8 36C8 22 18 15 32 15s24 7 24 21c0 13-10 21-24 21S8 49 8 36Z" fill="url(#nwtm)"/>
<path d="M9 40h46" stroke="#4d0d07" stroke-width="1.6"/><path d="M12 41.500h40" stroke="#ffd9b0" stroke-width="3" stroke-dasharray="1 3.200" opacity=".85"/>
<path d="M32 16c-5-1-10 1-13 6 5-1 8-1 10 1 0 3 1 5 3 7 2-2 3-4 3-7 2-2 5-2 10-1-3-5-8-7-13-6Z" fill="#3f7d34"/><path d="M31 17c0-5 1-8 5-10" stroke="#2f5f27" stroke-width="3.400" fill="none" stroke-linecap="round"/>
<g class="nw-eye"><circle cx="23" cy="32" r="4.600" fill="#fff6e6"/><circle cx="41" cy="32" r="4.600" fill="#fff6e6"/><circle cx="24" cy="32.600" r="2.200" fill="#1b0f0a"/><circle cx="40" cy="32.600" r="2.200" fill="#1b0f0a"/></g><path d="M17 27l9 2M47 27l-9 2" stroke="#4d0d07" stroke-width="2.200" stroke-linecap="round"/>
<g class="nw-mouth"><path d="M26 47c3-3 9-3 12 0-1 4-3 5-6 5s-5-1-6-5Z" fill="#3a0a06"/></g></svg>`;
export function makeTomato(mats, K) {
  const g = new THREE.Group(), body = new THREE.Group(), top = new THREE.Group(); g.add(body); body.add(top);
  const eye = new THREE.MeshStandardMaterial({ color: '#fff3df', roughness: 0.2 }), pupil = new THREE.MeshStandardMaterial({ color: '#160c08', roughness: 0.1 });
  const lo = new Bag(body, mats);
  lo.add(K.red, lathe([[0, 0.04], [0.55, 0.0], [0.84, 0.22], [0.98, 0.62], [0.98, 0.74], [0, 0.74]], 36)); lo.add('steelDark', cyl(0.6, 0.08, 28), [0, 0.03, 0]);
  const face = new THREE.MeshStandardMaterial({ color: '#f5ead2', roughness: 0.4, map: canvasTex(1024, 48, (x, w, h) => { x.fillStyle = '#fff4dc'; x.fillRect(0, 0, w, h); x.fillStyle = '#3a1a10'; for (let i = 0; i < 60; i++) x.fillRect(i * w / 60, i % 5 ? h * 0.5 : h * 0.2, i % 5 ? 3 : 5, h); x.font = '700 26px serif'; for (let i = 0; i < 12; i++) x.fillText(String(i * 5), i * w / 12 + 8, 24); }) });
  lo.add(face, new THREE.CylinderGeometry(0.99, 0.99, 0.13, 40, 1, true), [0, 0.8, 0], [0, 0, 0], 1, 0); lo.flush();
  const hi = new Bag(top, mats);
  hi.add(K.red, lathe([[0.98, 0.86], [0.98, 1.0], [0.88, 1.38], [0.62, 1.62], [0.22, 1.66], [0, 1.56]], 36));
  for (let i = 0; i < 6; i++) { const s = new THREE.Shape(); s.moveTo(0, -0.12); s.quadraticCurveTo(0.42, -0.2, 0.72, 0); s.quadraticCurveTo(0.42, 0.2, 0, 0.12); hi.add(K.green, plate(s, 0.03, 0.02), [0, 1.62, 0], [0, i * TAU / 6, -0.16]); }
  hi.add(K.green, tube([[0, 1.6, 0], [0.02, 1.85, 0], [0.16, 2.05, 0.02]], 0.08, 12, 8));
  for (const e of [-1, 1]) { hi.add(eye, ball(0.2, 18, 12), [e * 0.32, 1.12, 0.82]); hi.add(pupil, ball(0.1, 14, 10), [e * 0.3, 1.12, 0.97]); hi.add('steelDark', rbox(0.34, 0.07, 0.08, 0.03), [e * 0.33, 1.38, 0.86], [0, 0, e * 0.28]); }
  hi.flush();
  const mouth = new THREE.Mesh(ball(0.15, 16, 10), new THREE.MeshStandardMaterial({ color: '#2a0705', roughness: 0.4 })); mouth.position.set(0, 0.55, 0.9); mouth.scale.set(1.3, 0.4, 0.4); body.add(mouth);
  const legs = []; for (const e of [-1, 1]) { const l = new THREE.Mesh(rbox(0.3, 0.16, 0.46, 0.08, 2), mats.get('steelDark')); l.position.set(e * 0.4, -0.02, 0.12); l.castShadow = true; g.add(l); legs.push(l); }
  body.position.y = 0.06;
  let t = 0, talk = 0, buzz = 0, hop = 0;
  return { group: g, talk(s) { talk = s; }, ring(s = 0.9) { buzz = s; }, hop() { hop = 0.5; }, update(dt) {
    t += dt; talk -= dt; buzz -= dt; hop -= dt;
    top.rotation.y = buzz > 0 ? Math.sin(t * 50) * 0.12 : ((t * 0.16) % 0.9) - 0.45;
    body.rotation.z = buzz > 0 ? Math.sin(t * 62) * 0.09 : Math.sin(t * 5) * 0.03; body.position.y = 0.06 + (hop > 0 ? Math.sin((0.5 - hop) / 0.5 * PI) * 0.5 : Math.abs(Math.sin(t * 5)) * 0.05) + (buzz > 0 ? Math.random() * 0.06 : 0);
    mouth.scale.y = talk > 0 ? 0.35 + Math.abs(Math.sin(t * 17)) * 0.8 : 0.3;
    legs.forEach((l, i) => { l.position.y = Math.max(0, Math.sin(t * 5 + i * PI)) * 0.08; });
  } };
}

// ---------- 半张标签：泛黄硬纸片 + 一截红绳 ----------
export function makeLabel(mats) {
  const g = new THREE.Group();
  const tex = canvasTex(384, 256, (x, w, h) => {
    x.fillStyle = '#f0d9a0'; x.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(150,96,30,${Math.random() * 0.09})`; x.beginPath(); x.arc(Math.random() * w, Math.random() * h, 4 + Math.random() * 34, 0, 7); x.fill(); }
    x.strokeStyle = '#9c3a22'; x.lineWidth = 5; x.strokeRect(16, 16, w, h - 32); x.fillStyle = '#2b2018'; x.font = `700 84px ${HAND}`; x.fillText('布', 60, 130); x.fillStyle = 'rgba(43,32,24,.45)'; x.fillText('？', 160, 130); x.fillStyle = 'rgba(43,32,24,.5)'; x.fillRect(60, 170, 200, 5); x.fillRect(60, 200, 150, 5);
  });
  const s = new THREE.Shape(); s.moveTo(-0.95, -0.55); s.lineTo(0.62, -0.62); s.lineTo(0.7, -0.4); s.lineTo(0.55, -0.2); s.lineTo(0.72, 0.05); s.lineTo(0.6, 0.3); s.lineTo(0.7, 0.6); s.lineTo(-0.95, 0.6); s.lineTo(-1.2, 0.3); s.lineTo(-1.2, -0.28); s.closePath();
  const o = new THREE.Path(); o.absarc(-0.92, 0.02, 0.1, 0, TAU, true); s.holes.push(o);
  const geo = plate(s, 0.05, 0.012), p = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + 1.2) / 2, 0.5 - p.getZ(i) / 1.3);
  const card = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75, emissive: '#ffcf7a', emissiveMap: tex, emissiveIntensity: 0.55, side: THREE.DoubleSide })); card.castShadow = true; g.add(card);
  const red = new THREE.MeshStandardMaterial({ color: '#e0301e', roughness: 0.7, emissive: '#c01808', emissiveIntensity: 0.6 });
  const str = new THREE.Mesh(tube([[-0.92, 0.06, 0], [-1.2, 0.14, 0.12], [-1.6, 0.06, -0.1], [-2.0, 0.1, 0.15], [-2.4, 0.04, -0.05], [-2.7, 0.06, 0.12]], 0.05, 40, 6), red); g.add(str);
  g.scale.setScalar(1.05);
  return { group: g, card, str };
}
