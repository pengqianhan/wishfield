// 第一章三个新关卡（x1a / x1b / x1c）共用：工坊远景、桌子、小摆件、氛围。造型与 ch1.js 一致。
import * as THREE from 'three';
import { Bag, V, PI, TAU, clamp, lerp, damp, smooth, rnd, reseed, mtx, rbox, cyl, lathe, tube, ball, ring, plate, canvasTex, HAND } from './ch4-kit.js';

export { THREE, Bag, V, PI, TAU, clamp, lerp, damp, smooth, rnd, reseed, mtx, rbox, cyl, lathe, tube, ball, ring, plate, canvasTex, HAND };

// 点灯前（月光）与点灯后（暖光），和 ch1 同一套
export const NIGHT = {
  background: '#070a12', fog: ['#0b101c', 38, 190], hemi: ['#7d94c4', '#4a3422', 1.15],
  sun: { color: '#a9c1ee', intensity: 3.8, dir: [0.62, 0.62, 0.48] },
  exposure: 1.36, bloom: { strength: 0.5, threshold: 1.0 }, dof: { focusRange: 7, strength: 0.75 }, vignette: 0.26, tint: '#f8f8ff', env: 0.75,
};
export const LAMP = {
  background: '#120c08', fog: ['#1c120b', 40, 190], hemi: ['#a8988a', '#5a3a20', 1.25],
  sun: { color: '#ffc58c', intensity: 3.9, dir: [-0.5, 0.72, 0.48] },
  exposure: 1.3, bloom: { strength: 0.6, threshold: 1.0 }, dof: { focusRange: 7, strength: 0.75 }, vignette: 0.28, tint: '#fffaf2', env: 0.8,
};

export function inst(parent, geo, mat, items, shadow = true) {
  const m = new THREE.InstancedMesh(geo, mat, items.length);
  items.forEach((it, i) => m.setMatrixAt(i, it.isMatrix4 ? it : mtx(...it)));
  m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); parent.add(m); return m;
}

// ---------- 小零件 ----------
export function nutGeo(r = 0.3, h = 0.24) {
  const s = new THREE.Shape(); for (let i = 0; i < 6; i++) { const a = i * PI / 3; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const o = new THREE.Path(); o.absarc(0, 0, r * 0.55, 0, TAU, true); s.holes.push(o); return plate(s, h);
}
export function washerGeo(r = 0.35) {
  const s = new THREE.Shape(); s.absarc(0, 0, r, 0, TAU); const o = new THREE.Path(); o.absarc(0, 0, r * 0.45, 0, TAU, true); s.holes.push(o); return plate(s, 0.04, 0.01);
}
export function screwGeo(len = 0.9) {
  const p = [[0, 0], [0.03, 0.02]], n = Math.round(len / 0.1);
  for (let i = 0; i < n; i++) { const y = 0.1 + i * 0.1; p.push([0.07, y], [0.1, y + 0.05]); }
  const t = 0.1 + n * 0.1; p.push([0.08, t], [0.2, t + 0.1], [0.2, t + 0.13], [0.05, t + 0.16], [0, t + 0.13]); return lathe(p, 8);
}
export const tackGeo = () => lathe([[0.26, 0], [0.26, 0.04], [0.2, 0.08], [0.06, 0.1], [0.024, 0.12], [0.014, 0.3], [0, 0.44]], 10);
export function pencil(b, len = 3.6, r = 0.09, col = 'paintYellow') { // 平躺，沿 +X
  const g = b.at([0, r, 0], [0, 0, -PI / 2]);
  g.add(col, cyl(r, len, 6), [0, len / 2, 0]).add('woodLight', cyl(r, 0.42, 6, 0.03), [0, len + 0.21, 0]).add('steelDark', cyl(0.03, 0.1, 8, 0.005), [0, len + 0.46, 0]);
  g.add('brass', cyl(r * 1.06, 0.26, 14), [0, -0.13, 0]).add('rubber', cyl(r * 0.95, 0.2, 14), [0, -0.34, 0]);
}
export function spool(b, r, h, felt) { // 立着的线轴，底在原点
  b.add('woodLight', lathe([[0, 0], [r, 0], [r, h * 0.1], [r * 0.55, h * 0.2], [r * 0.5, h * 0.5], [r * 0.55, h * 0.8], [r, h * 0.9], [r, h], [r * 0.25, h], [r * 0.2, h * 0.9], [0, h * 0.9]], 26));
  const p = [[r * 0.5, h * 0.17]], n = 14; for (let i = 0; i <= n; i++) { const y = h * (0.18 + 0.64 * i / n); p.push([r * 0.86, y], [r * 0.9, y + h * 0.022]); }
  p.push([r * 0.5, h * 0.84]); b.add(felt, lathe(p, 24));
}
const COVER = { paintRed: '#e0604e', paintTeal: '#5cb89c', paintYellow: '#f0bd62', leather: '#6f8fd8' };
export function book(b, w, h, d, cover) { // 平放，底面中心在原点，书脊朝 +Z
  const t = 0.1; cover = b.mats.get('fabric', { color: new THREE.Color(COVER[cover]).multiplyScalar(2) });
  b.add(cover, rbox(w, t, d, 0.05), [0, t / 2, 0]).add(cover, rbox(w, t, d, 0.05), [0, h - t / 2, 0]).add(cover, rbox(w, h, t * 1.6, 0.07), [0, h / 2, d / 2 - t * 0.6]);
  b.add('paper', rbox(w - 0.24, h - t * 1.6, d - 0.26, 0.03), [0, h / 2, -0.06]);
  for (const x of [-0.36, -0.28, 0.28, 0.36]) b.add('brass', rbox(0.06, h * 0.86, 0.03, 0.01), [x * w, h / 2, d / 2 + 0.03]);
  b.add('brass', rbox(w * 0.34, h * 0.34, 0.03, 0.01), [0, h / 2, d / 2 + 0.025]);
}
export function cork(b, r = 0.5, h = 1.1) { b.add('cork', cyl(r * 0.88, h, 20, r), [0, h / 2, 0]); b.add('steel', tube([[0, h, 0], [0.02, h + 0.18, 0], [0.16, h + 0.3, 0], [0.24, h + 0.18, 0], [0.12, h + 0.06, 0]], 0.035, 16, 6)); }

const noteTex = (text, col) => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = col; g.fillRect(0, 0, w, h);
  const k = g.createLinearGradient(0, 0, 0, h); k.addColorStop(0, 'rgba(90,60,20,.22)'); k.addColorStop(0.18, 'rgba(0,0,0,0)'); k.addColorStop(1, 'rgba(80,50,10,.14)'); g.fillStyle = k; g.fillRect(0, 0, w, h);
  g.fillStyle = '#2a2a3a'; g.textAlign = 'center'; const L = text.split('\n'), fs = L.length > 3 ? 72 : 88; g.font = `${fs}px ${HAND}`;
  L.forEach((s, i, a) => { g.save(); g.translate(w / 2, h / 2 + 24 + (i - (a.length - 1) / 2) * fs * 1.28); g.rotate(-0.03 + i * 0.015); g.fillText(s, 0, 0); g.restore(); });
});
export function note(b, pos, rot, text, col = '#f3d77a', s = 2.2) { // 微卷的便签；rot 是数字时平放，数组时贴在任意面上
  const g = new THREE.PlaneGeometry(s, s, 1, 10), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = Math.min(1, p.getY(i) / s + 0.5); p.setZ(i, 0.02 + Math.pow(1 - k, 2.4) * 0.3); }
  g.computeVertexNormals(); b.add(new THREE.MeshStandardMaterial({ map: noteTex(text, col), roughness: 0.9, side: THREE.DoubleSide }), g, pos, Array.isArray(rot) ? rot : [-PI / 2, 0, rot], 1, 0);
}
let ringM = null;
const ringMat = () => (ringM = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, map: canvasTex(512, 512, (g) => {
  for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(48,24,10,${0.02 + rnd() * 0.06})`; g.lineWidth = 2 + rnd() * 12; const a = rnd() * 6.3; g.beginPath(); g.arc(256 + rnd() * 5, 256 + rnd() * 5, 206 + rnd() * 14, a, a + 1.5 + rnd() * 3.6); g.stroke(); }
  g.fillStyle = 'rgba(70,36,14,.07)'; g.beginPath(); g.arc(256, 256, 206, 0, 7); g.fill();
}) }));

// 搭景工具：桌子、碰撞、散落零件。cols 会收集所有碰撞体
export function kit(game) {
  const { mats, world, scene } = game, ringMt = ringMat();
  const K = {
    M: (n, o) => mats.get(n, o),
    bag(parent = scene) { const g = new THREE.Group(); parent.add(g); const b = new Bag(g, mats); b.group = g; return b; },
    solid: (pos, size, o = {}) => world.addBox({ pos, size, ...o, data: { surface: o.s ?? 'wood', noCam: !!o.noCam, ...o.data } }),
    drum: (pos, radius, height, o = {}) => world.addCylinder({ pos, radius, height, ...o, data: { surface: o.s ?? 'wood', noCam: !!o.noCam, ...o.data } }),
    ring: (b, x, y, z, s = 2.2) => b.add(ringMt, new THREE.PlaneGeometry(s, s), [x, y + 0.012, z], [-PI / 2, 0, rnd(0, 6)], 1, 0),
    desk(b, y, z0, z1, x0 = -13, x1 = 13, mat = 'wood', legs = true) { // 木板拼成，碰撞是一整块
      const L = z0 - z1, W = x1 - x0, cz = (z0 + z1) / 2, cx = (x0 + x1) / 2, n = Math.max(1, Math.round(W / 4.4));
      for (let i = 0; i < n; i++) b.add(mat, rbox(W / n - 0.05, 1.1, L + rnd(-0.12, 0.05), 0.09, 3), [x0 + (i + 0.5) * W / n, y - 0.55, cz], [0, 0, 0], 1, 0.22);
      for (const z of [z0 - 0.9, z1 + 0.9]) b.add(mat, rbox(W - 1, 2.2, 0.8, 0.08), [cx, y - 2.1, z], [0, 0, 0], 1, 0.22, true);
      for (const x of [x0 + 0.9, x1 - 0.9]) b.add(mat, rbox(0.8, 2.2, L - 1.6, 0.08), [x, y - 2.1, cz], [0, 0, 0], 1, 0.22);
      if (legs) for (const x of [x0 + 1.4, x1 - 1.4]) for (const z of [z0 - 1.4, z1 + 1.4]) b.add(mat, rbox(1.7, y + 17, 1.7, 0.15), [x, (y - 19) / 2, z], [0, 0, 0], 1, 0.22);
      const nail = lathe([[0.13, 0], [0.13, 0.03], [0.09, 0.05], [0, 0.05]], 10);
      for (let i = 0; i < n; i++) for (const z of [z0 - 0.5, z1 + 0.5]) b.add('steelDark', nail, [x0 + (i + 0.5) * W / n + rnd(-0.6, 0.6), y - 0.03, z]);
      return K.solid([cx, y - 1.5, cz], [W, 3, L]);
    },
    litter(parent, y, x0, x1, z0, z1, n = 10, clear = 2.2) { // 螺母、垫圈、螺丝、木屑，中间让出走道
      const P = () => { let x = rnd(x0, x1); if (Math.abs(x) < clear) x += x < 0 ? -clear - 0.2 : clear + 0.2; return [x, rnd(z1, z0)]; };
      const nuts = [], wash = [], scr = [], dust = [];
      for (let i = 0; i < n; i++) {
        let [x, z] = P(); nuts.push([[x, y + 0.02, z], [0, rnd(0, 6), 0], rnd(0.45, 0.8)]); [x, z] = P(); wash.push([[x, y + 0.01, z], [0, 0, 0], rnd(0.45, 0.8)]);
        [x, z] = P(); scr.push([[x, y + 0.11, z], [PI / 2 - 0.08, 0, rnd(0, 6.2)], rnd(0.6, 0.9)]);
      }
      for (let i = 0; i < n * 9; i++) { const [x, z] = P(); dust.push([[x, y + 0.015, z], [rnd(-0.4, 0.4), rnd(0, 6), rnd(-0.3, 0.3)], [rnd(0.5, 2), 1, rnd(0.4, 1)]]); }
      inst(parent, nutGeo(), K.M('brass'), nuts, false); inst(parent, washerGeo(), K.M('steel'), wash, false); inst(parent, screwGeo(), K.M('steel'), scr, false);
      inst(parent, new THREE.TorusGeometry(0.07, 0.018, 3, 6, 4), K.M('woodLight'), dust, false);
    },
    // 工坊远景：左墙加挂板、地板、月光窗、右侧暗家具。z0 > z1
    workshop({ z0 = 60, z1 = -280, wallX = -18, floorY = -15, pegs = [-22, -76, -160], windows = [[26, 34, -262, 0, 1.15], [120, 34, -60, -PI / 2, 1.3]], furniture = true, wall = true } = {}) {
      const b = K.bag(), L = z0 - z1, cz = (z0 + z1) / 2;
      if (wall) { b.add('plaster', new THREE.PlaneGeometry(L, 130), [wallX, 40, cz], [0, PI / 2, 0], 1, 0.08); b.add('woodPainted', rbox(1.2, 5, L, 0.2), [wallX + 0.6, floorY + 2.5, cz]); }
      b.add('wood', new THREE.PlaneGeometry(220, L), [wallX + 109, floorY, cz], [-PI / 2, 0, 0], 1, 0.06);
      const peg = new THREE.MeshStandardMaterial({ roughness: 0.85, color: '#8a6f52', map: canvasTex(256, 256, (g) => {
        g.fillStyle = '#b08a5e'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(60,34,14,${rnd() * 0.1})`; g.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 20, 1); }
        for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) { g.fillStyle = '#1a0f07'; g.beginPath(); g.arc(32 + x * 64, 32 + y * 64, 7, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,225,180,.25)'; g.lineWidth = 2; g.beginPath(); g.arc(32 + x * 64, 33 + y * 64, 8, 0.3, 2.8); g.stroke(); }
      }) }); peg.map.wrapS = peg.map.wrapT = THREE.RepeatWrapping;
      const px = wallX + 0.4;
      for (const z of pegs) {
        b.add(peg, rbox(0.4, 22, 44, 0.1), [px, 21, z], [0, 0, 0], 1, 0.2);
        for (const e of [-1, 1]) { b.add('wood', rbox(0.7, 23, 0.9, 0.1), [px + 0.2, 21, z + e * 22.2]); b.add('wood', rbox(0.7, 0.9, 45, 0.1), [px + 0.2, 21 + e * 11.3, z]); }
        const t = (dz, y) => b.at([px + 0.6, y, z + dz], [0, PI / 2, 0]);
        for (let i = 0; i < 6; i++) { const k = t(18 - i * 2.6, 29 - i * 0.2), l = 7 - i * 0.7; k.add('steelDark', rbox(0.55 - i * 0.03, l, 0.2, 0.09), [0, -l / 2, 0]); for (const [y, r] of [[0, 0.75], [-l, 0.6]]) k.add('steelDark', new THREE.TorusGeometry(r - i * 0.05, 0.2, 5, 12, y ? 6.3 : 4.6), [0, y, 0], [0, 0, y ? 0 : 2.4]); }
        const h = t(-1, 30); h.add('woodLight', rbox(0.6, 9, 0.35, 0.15), [0, -5, 0]).add('steelDark', rbox(3.6, 1.2, 0.9, 0.2), [0, -0.4, 0]);
        const sw = new THREE.Shape(); sw.moveTo(0, 0); sw.lineTo(13, -1.2); sw.lineTo(13, -2.4); for (let i = 26; i > 0; i--) { sw.lineTo(i * 0.5 - 0.25, -4.0 + i * 0.03); sw.lineTo(i * 0.5 - 0.5, -3.7 + i * 0.03); } sw.closePath();
        const s2 = t(3, 18); s2.add('steel', new THREE.ExtrudeGeometry(sw, { depth: 0.08, bevelEnabled: false }), [-6, 1, 0]).add('woodLight', rbox(2.6, 4.4, 0.5, 0.35), [-7.0, -0.8, 0.05]);
        for (let i = 0; i < 5; i++) { const k = t(-11 - i * 1.7, 30); k.add(['paintRed', 'paintYellow', 'paintTeal', 'paintRed', 'woodLight'][i], cyl(0.35, 2.4, 12, 0.42), [0, -1.4, 0]).add('steel', cyl(0.1, 3.4 + i * 0.4, 10), [0, -4.2 - i * 0.2, 0]); }
        t(-15, 18).add('rubber', new THREE.TorusGeometry(2.1, 0.22, 6, 24), [0, 0, 0]).add('rubber', new THREE.TorusGeometry(1.9, 0.2, 6, 24), [0.15, -0.1, 0.25]).add('rubber', new THREE.TorusGeometry(2.25, 0.18, 6, 24), [-0.1, -0.2, 0.1]);
      }
      const sky = new THREE.MeshBasicMaterial({ fog: false, map: canvasTex(512, 640, (g, w, h) => {
        const k = g.createLinearGradient(0, 0, 0, h); k.addColorStop(0, '#0d1a38'); k.addColorStop(0.65, '#34588f'); k.addColorStop(1, '#5d83b5'); g.fillStyle = k; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(220,232,255,${rnd() * 0.8})`; g.fillRect(rnd() * w, rnd() * h * 0.6, 2, 2); }
        const m = g.createRadialGradient(340, 190, 10, 340, 190, 190); m.addColorStop(0, 'rgba(235,242,255,1)'); m.addColorStop(0.16, 'rgba(225,236,255,1)'); m.addColorStop(0.2, 'rgba(170,200,245,.45)'); m.addColorStop(1, 'rgba(120,160,220,0)'); g.fillStyle = m; g.fillRect(0, 0, w, h);
        g.fillStyle = '#0a1120'; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 16) g.lineTo(x, h - 70 - Math.sin(x * 0.02) * 26 - rnd() * 26); g.lineTo(w, h); g.fill();
      }) });
      const frame = new THREE.MeshBasicMaterial({ color: '#04060b', fog: false });
      for (const [x, y, z, ry, s] of windows) { const k = b.at([x, y, z], [0, ry, 0], s); k.add(sky, new THREE.PlaneGeometry(50, 62), [0, 0, 0], [0, 0, 0], 1, 0); for (const q of [-25, 0, 25]) k.add(frame, rbox(2.2, 64, 1.4, 0.2), [q, 0, 0.6]); for (const q of [-31, -8, 12, 31]) k.add(frame, rbox(52, 2, 1.4, 0.2), [0, q, 0.6]); }
      if (furniture) { const dark = new THREE.MeshStandardMaterial({ color: '#0c0d12', roughness: 1 }); for (const [x, z, w, h, d] of [[74, -30, 20, 34, 40], [78, -96, 16, 22, 50], [72, -170, 18, 40, 36]]) { b.add(dark, rbox(w, h, d, 1), [x, floorY + h / 2, z]); b.add(dark, rbox(w * 0.6, 8, d * 0.4, 1), [x, floorY + 4 + h, z + 6]); } }
      b.flush(false); return b.group;
    },
  };
  return K;
}
