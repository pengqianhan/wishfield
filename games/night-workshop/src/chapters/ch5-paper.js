// 第五章的纸艺工具：纸材质、画图集、蜡笔和水彩笔触、卡纸几何、翻页的大纸
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PI = Math.PI, TAU = PI * 2;
let seed = 11;
export const reseed = (s) => { seed = s; };
export const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _c = new THREE.Color(), _c2 = new THREE.Color();
export const shade = (c, k) => { _c.set(c); if (k >= 0) _c.lerp(_c2.set('#ffffff'), k); else _c.lerp(_c2.set('#1c1220'), -k); return '#' + _c.getHexString(); };
const alpha = (c, a) => { _c.set(c); return `rgba(${Math.round(_c.r ** (1 / 2.2) * 255)},${Math.round(_c.g ** (1 / 2.2) * 255)},${Math.round(_c.b ** (1 / 2.2) * 255)},${a})`; };
export const HAND = '"Kaiti SC","STKaiti","KaiTi","Songti SC",serif';
export const CORE = '#f6eedc', INK = '#3b2a26';

// ───────── 笔触（坐标是世界单位，y 朝上） ─────────
// 过控制点的闭合曲线；wob 让它歪一点，像小孩剪的
export function smooth(pts, n = 6, closed = true, wob = 0) {
  const out = [], L = pts.length, at = (i) => (closed ? pts[(i + L) % L] : pts[Math.max(0, Math.min(L - 1, i))]);
  for (let i = 0; i < (closed ? L : L - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3);
      out.push([f(0) + rnd(-wob, wob), f(1) + rnd(-wob, wob)]);
    }
  }
  if (!closed) out.push(pts[L - 1]);
  return out;
}
export const oval = (x, y, rx, ry = rx, n = 18, wob = 0.03) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, k = 1 + rnd(-wob, wob); return [x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]; });
export const rect = (x0, y0, x1, y1, w = 0) => [[x0 + rnd(-w, w), y0 + rnd(-w, w)], [x1 + rnd(-w, w), y0 + rnd(-w, w)], [x1 + rnd(-w, w), y1 + rnd(-w, w)], [x0 + rnd(-w, w), y1 + rnd(-w, w)]];
const bounds = (p) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of p) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return [a, b, c, d]; };
const trace = (g, p, closed = true) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (closed) g.closePath(); };

// 蜡笔线：两遍，抖一抖
export function line(g, p, color, w = 0.05, closed = false) {
  g.lineCap = g.lineJoin = 'round';
  for (let k = 0; k < 2; k++) {
    g.strokeStyle = alpha(color, k ? 0.5 : 0.85); g.lineWidth = w * (k ? 1.5 : 1);
    trace(g, p.map(([x, y]) => [x + rnd(-w, w) * 0.35, y + rnd(-w, w) * 0.35]), closed); g.stroke();
  }
}
// 水彩底：晕染的深浅和积在边上的颜色
export function wash(g, p, color, k = 1) {
  const [x0, y0, x1, y1] = bounds(p), S = Math.max(x1 - x0, y1 - y0);
  g.save(); trace(g, p); g.fillStyle = color; g.fill(); g.clip();
  for (let i = 0; i < 9; i++) {
    const x = rnd(x0, x1), y = rnd(y0, y1), r = S * rnd(0.12, 0.4), q = g.createRadialGradient(x, y, 0, x, y, r), c = i % 2 ? shade(color, -0.35) : shade(color, 0.45);
    q.addColorStop(0, alpha(c, 0.26 * k)); q.addColorStop(0.8, alpha(c, 0.14 * k)); q.addColorStop(1, alpha(c, 0)); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  trace(g, p); g.strokeStyle = alpha(shade(color, -0.4), 0.3 * k); g.lineWidth = S * 0.025; g.stroke();
  g.restore();
}
// 来回涂的蜡笔：整体错开一点，涂出边
export function scribble(g, p, color, { angle = 0.9, gap = 0.12, w = 0.1, a = 0.6, off = 0.04 } = {}) {
  const [x0, y0, x1, y1] = bounds(p), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, R = Math.hypot(x1 - x0, y1 - y0) / 2;
  g.save(); g.translate(rnd(-off, off), rnd(-off, off)); trace(g, p); g.clip(); g.translate(cx, cy); g.rotate(angle);
  g.lineCap = 'round';
  for (let y = -R; y < R; y += gap * rnd(0.7, 1.3)) {
    g.strokeStyle = alpha(shade(color, rnd(-0.12, 0.12)), a * rnd(0.6, 1)); g.lineWidth = w * rnd(0.7, 1.25);
    g.beginPath(); g.moveTo(-R, y + rnd(-gap, gap)); g.quadraticCurveTo(0, y + rnd(-gap, gap) * 1.6, R, y + rnd(-gap, gap)); g.stroke();
  }
  g.restore();
}
// 一块颜色：水彩底 + 蜡笔 + 描边
export function patch(g, p, color, { s = 1, outline = INK, lw = 0.045, a = 0.55, angle = rnd(0.5, 1.3) } = {}) {
  wash(g, p, color); scribble(g, p, shade(color, -0.1), { gap: 0.13 * s, w: 0.09 * s, a, off: 0.05 * s, angle });
  if (outline) line(g, p, outline, lw * s, true);
}
export function text(g, str, x, y, size, color = INK, rot = 0, align = 'center', font = HAND) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(size / 100, -size / 100); g.font = `bold 100px ${font}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = alpha(color, 0.92); g.fillText(str, 0, 0); g.restore();
}
// 虚线和小剪刀记号
export function dashes(g, x0, y0, x1, y1, w = 0.07) {
  const L = Math.hypot(x1 - x0, y1 - y0), n = Math.round(L / 0.42);
  for (let i = 0; i < n; i++) { const a = (i + 0.15) / n, b = (i + 0.72) / n; line(g, [[x0 + (x1 - x0) * a, y0 + (y1 - y0) * a], [x0 + (x1 - x0) * b, y0 + (y1 - y0) * b]], '#c8321e', w); }
}

// ───────── 三个主角的蜡笔画：脚在 (x,y)，高 s。like 越大越像本人 ─────────
export function drawFox(g, x, y, s, { like = 1, flip = false, item, hand = 0 } = {}) {
  g.save(); g.translate(x, y); g.scale(flip ? -s : s, s);
  const O = like < 0.4 ? '#e89a48' : '#e2742c', D = '#5a2f1c', W = '#fbf0da', o = { s: 0.3, lw: 0.05 };
  const tail = smooth([[0.1, 0.14], [0.36, 0.08], [0.6, 0.24], [0.64, 0.5], [0.5, 0.64], [0.4, 0.46], [0.24, 0.34]]);
  patch(g, tail, O, o); patch(g, smooth([[0.62, 0.42], [0.62, 0.54], [0.5, 0.64], [0.42, 0.5], [0.52, 0.46]]), W, o);
  if (like > 0.6) { line(g, [[-0.34, 0.2], [0.3, 0.72]], '#8b929a', 0.022); line(g, oval(0.31, 0.73, 0.03, 0.02), '#8b929a', 0.012, true); }
  for (const e of [-1, 1]) patch(g, oval(e * 0.1, 0.05, 0.075, 0.05), D, { s: 0.2, lw: 0.03 });
  patch(g, smooth([[-0.17, 0.1], [0, 0.06], [0.17, 0.1], [0.2, 0.3], [0.1, 0.5], [-0.1, 0.5], [-0.2, 0.3]]), O, o);
  patch(g, oval(0, 0.24, 0.1, 0.14), W, { s: 0.2, lw: 0.02 });
  if (like > 0.6) { line(g, [[-0.17, 0.4], [0.16, 0.2]], '#6b3a22', 0.03); patch(g, rect(0.1, 0.1, 0.2, 0.19), '#c8925a', { s: 0.15, lw: 0.04 }); }
  const lift = hand;
  line(g, [[-0.15, 0.42], [-0.3, 0.3 + lift]], O, 0.075); line(g, [[0.15, 0.42], [0.31, 0.3 + lift]], O, 0.075);
  for (const e of [-1, 1]) { patch(g, [[e * 0.27, 0.72], [e * 0.31, 1.0], [e * 0.07, 0.84]], O, o); patch(g, [[e * 0.285, 0.88], [e * 0.31, 1.0], [e * 0.2, 0.92]], D, { s: 0.15, lw: 0.02 }); }
  patch(g, smooth([[-0.31, 0.64], [-0.2, 0.51], [0, 0.45], [0.2, 0.51], [0.31, 0.64], [0.24, 0.81], [0, 0.86], [-0.24, 0.81]]), O, o);
  for (const e of [-1, 1]) patch(g, smooth([[e * 0.29, 0.63], [e * 0.18, 0.52], [0, 0.46], [e * 0.01, 0.6], [e * 0.14, 0.66]]), W, { s: 0.2, outline: null });
  patch(g, oval(0, 0.57, 0.042, 0.03), '#2c1610', { s: 0.1, lw: 0.02 });
  line(g, [[-0.08, 0.525], [-0.03, 0.505], [0, 0.53], [0.03, 0.505], [0.08, 0.525]], '#2c1610', 0.016);
  for (const e of [-1, 1]) {
    if (like < 0.5) patch(g, oval(e * 0.125, 0.7, 0.03), '#2c1610', { s: 0.1, lw: 0.02 });
    else { patch(g, oval(e * 0.13, 0.7, 0.052), '#4a2516', { s: 0.1, lw: 0.03 }); g.fillStyle = '#f3e3c4'; for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { g.beginPath(); g.arc(e * 0.13 + a * 0.016, 0.7 + b * 0.016, 0.0085, 0, TAU); g.fill(); } }
  }
  if (like > 0.8) for (let i = 0; i < 4; i++) line(g, [[-0.02, 0.73 + i * 0.03], [0.02, 0.735 + i * 0.03]], '#8a3c16', 0.012);
  if (item) prop(g, item, 0.36, 0.3 + lift);
  g.restore();
}
export function drawTin(g, x, y, s, { like = 1, flip = false, item, hand = 0 } = {}) {
  g.save(); g.translate(x, y); g.scale(flip ? -s : s, s);
  const T = like < 0.4 ? '#8fa3ad' : '#1f8c84', R = '#c23a2a', o = { s: 0.3, lw: 0.05 }, lift = hand;
  if (like > 0.5) { line(g, oval(0.33, 0.47, 0.06, 0.045), '#b98a3e', 0.03, true); line(g, oval(0.33, 0.37, 0.06, 0.045), '#b98a3e', 0.03, true); line(g, [[0.18, 0.42], [0.33, 0.42]], '#b98a3e', 0.03); }
  for (const e of [-1, 1]) { line(g, [[e * 0.1, 0.22], [e * 0.1, 0.08]], '#6d7378', 0.06); patch(g, [[e * 0.02, 0], [e * 0.2, 0], [e * 0.17, 0.09], [e * 0.05, 0.1]], R, { s: 0.2, lw: 0.04 }); }
  line(g, [[0.18, 0.46], [0.32, 0.3 + lift]], '#6d7378', 0.055); line(g, [[-0.18, 0.46], [-0.32, 0.3 + lift]], '#6d7378', 0.055);
  if (like > 0.4) { const h = 0.27 + lift; line(g, [[-0.4, h - 0.08], [-0.41, h + 0.03], [-0.33, h + 0.06], [-0.25, h + 0.02], [-0.26, h - 0.08]], R, 0.05); for (const q of [-0.4, -0.26]) line(g, [[q, h - 0.08], [q, h - 0.11]], '#d8dde0', 0.05); } else patch(g, oval(-0.33, 0.28 + lift, 0.05), '#6d7378', { s: 0.15, lw: 0.03 });
  patch(g, oval(0.33, 0.28 + lift, 0.05), R, { s: 0.15, lw: 0.03 });
  patch(g, rect(-0.2, 0.2, 0.2, 0.54, 0.012), T, o);
  patch(g, rect(-0.12, 0.26, 0.12, 0.46, 0.01), '#efe3c2', { s: 0.2, lw: 0.03 }); if (like > 0.5) text(g, '7', 0, 0.36, 0.17, '#a3231a');
  patch(g, rect(-0.25, 0.56, 0.25, 0.88, 0.015), T, o);
  line(g, [[0, 0.88], [0.015, 0.98]], '#6d7378', 0.03); patch(g, oval(0.015, 1.0, 0.035), R, { s: 0.1, lw: 0.03 });
  for (const e of [-1, 1]) { patch(g, oval(e * 0.11, 0.74, like < 0.4 ? 0.05 : 0.075), '#efa63a', { s: 0.15, lw: 0.05 }); patch(g, oval(e * 0.11, 0.74, 0.024), '#3a1a08', { s: 0.1, lw: 0.02 }); }
  line(g, [[-0.09, 0.625], [0.09, 0.625]], '#12302e', 0.022); for (const q of [-0.05, 0, 0.05]) line(g, [[q, 0.605], [q, 0.645]], '#12302e', 0.012);
  if (item) prop(g, item, 0.37, 0.32 + lift);
  g.restore();
}
export function drawKid(g, x, y, s, { hand = 0 } = {}) {
  g.save(); g.translate(x, y); g.scale(s, s);
  const Y = '#f0b92e', S = '#f4cfa8', o = { s: 0.25, lw: 0.045 };
  for (const e of [-1, 1]) { line(g, [[e * 0.07, 0.2], [e * 0.07, 0.08]], S, 0.055); patch(g, [[e * 0.01, 0], [e * 0.15, 0], [e * 0.13, 0.12], [e * 0.03, 0.12]], '#c8402e', { s: 0.2, lw: 0.04 }); }
  for (const e of [-1, 1]) { line(g, [[e * 0.12, 0.5], [e * 0.33, 0.3 + hand]], Y, 0.09); patch(g, oval(e * 0.35, 0.285 + hand, 0.035), S, { s: 0.1, lw: 0.03 }); }
  patch(g, [[-0.22, 0.18], [0.22, 0.18], [0.1, 0.56], [-0.1, 0.56]], Y, o); for (const q of [0.28, 0.37, 0.46]) patch(g, oval(0, q, 0.017), '#fbf0da', { s: 0.1, lw: 0.02 });
  patch(g, smooth([[-0.22, 0.72], [-0.2, 0.9], [0, 1.0], [0.2, 0.9], [0.22, 0.72], [0.14, 0.6], [-0.14, 0.6]]), '#2c211f', o);
  patch(g, oval(0, 0.71, 0.165, 0.155), S, o); patch(g, smooth([[-0.17, 0.78], [-0.1, 0.9], [0.1, 0.9], [0.17, 0.78], [0.04, 0.8], [-0.02, 0.83], [-0.08, 0.79]]), '#2c211f', { s: 0.15, lw: 0.02 });
  line(g, [[0, 0.99], [0.02, 1.07]], '#2c211f', 0.03); patch(g, oval(0.06, 1.08, 0.045, 0.025), '#6faa4c', { s: 0.1, lw: 0.025 });
  for (const e of [-1, 1]) { patch(g, oval(e * 0.06, 0.71, 0.017, 0.022), '#2c1610', { s: 0.1, lw: 0.015 }); patch(g, oval(e * 0.11, 0.665, 0.028, 0.018), '#ee9a86', { s: 0.1, outline: null }); }
  line(g, smooth([[-0.05, 0.645], [0, 0.62], [0.05, 0.645]], 5, false), '#a3231a', 0.02);
  g.restore();
}
function prop(g, item, x, y) {
  if (item === 'umbrella') { line(g, [[x, y - 0.02], [x, y + 0.34]], INK, 0.022); patch(g, smooth([[x - 0.24, y + 0.3], [x - 0.12, y + 0.46], [x + 0.12, y + 0.46], [x + 0.24, y + 0.3], [x + 0.08, y + 0.33], [x - 0.08, y + 0.33]]), '#c8402e', { s: 0.25, lw: 0.04 }); }
  if (item === 'flower') { line(g, [[x, y - 0.02], [x + 0.02, y + 0.26]], '#4d8a3a', 0.025); for (let i = 0; i < 5; i++) patch(g, oval(x + 0.02 + Math.cos(i * 1.257) * 0.065, y + 0.32 + Math.sin(i * 1.257) * 0.065, 0.045), '#e86f8e', { s: 0.12, lw: 0.03 }); patch(g, oval(x + 0.02, y + 0.32, 0.035), '#f0b92e', { s: 0.1, lw: 0.02 }); }
  if (item === 'fish') patch(g, smooth([[x - 0.12, y + 0.1], [x, y + 0.2], [x + 0.14, y + 0.12], [x + 0.24, y + 0.22], [x + 0.22, y + 0.02], [x + 0.14, y + 0.08], [x, y]]), '#4f8fd0', { s: 0.2, lw: 0.04 });
  if (item === 'balloon') { line(g, [[x, y], [x + 0.03, y + 0.3]], INK, 0.014); patch(g, oval(x + 0.04, y + 0.44, 0.12, 0.15), '#e0525e', { s: 0.25, lw: 0.04 }); }
  if (item === 'flag') { line(g, [[x, y - 0.05], [x, y + 0.45]], '#7a5230', 0.03); patch(g, [[x, y + 0.45], [x + 0.28, y + 0.36], [x, y + 0.24]], '#f0b92e', { s: 0.2, lw: 0.04 }); }
  if (item === 'hat') { patch(g, rect(-0.17, 0.83, 0.17, 0.87), '#2f4a86', { s: 0.15, lw: 0.04 }); patch(g, [[-0.11, 0.86], [0.11, 0.86], [0.09, 1.08], [-0.09, 1.08]], '#2f4a86', { s: 0.2, lw: 0.04 }); }
}

// ───────── 图集：全章的画都在一张大图上，所有纸件共用一个材质 ─────────
export class Atlas {
  constructor(size = 4096) {
    this.S = size; this.c = document.createElement('canvas'); this.c.width = this.c.height = size; this.g = this.c.getContext('2d');
    this.g.fillStyle = '#fff'; this.g.fillRect(0, 0, size, size); this.x = 40; this.y = 0; this.h = 40; // 左上角留一块白，给纯色纸用
    this.white = [16 / size, 1 - 16 / size];
  }
  // pts：剪出来的轮廓；paint(g, [x0,y0,x1,y1])：在轮廓范围里画
  art(pts, ppu, paint) {
    const b = bounds(pts), W = Math.ceil((b[2] - b[0]) * ppu) + 8, H = Math.ceil((b[3] - b[1]) * ppu) + 8, S = this.S, g = this.g;
    if (this.x + W > S) { this.x = 0; this.y += this.h; this.h = 0; }
    if (this.y + H > S) { console.warn('ch5 图集满了', W, H); this.x = 0; this.y = 0; }
    const x = this.x, y = this.y; this.x += W; this.h = Math.max(this.h, H);
    g.save(); g.beginPath(); g.rect(x, y, W, H); g.clip(); g.translate(x + 4 - b[0] * ppu, y + 4 + b[3] * ppu); g.scale(ppu, -ppu); paint(g, b); g.restore();
    return { pts, box: b, uv: (px, py) => [(x + 4 + (px - b[0]) * ppu) / S, 1 - (y + 4 + (b[3] - py) * ppu) / S] };
  }
  texture() { const t = new THREE.CanvasTexture(this.c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
}

// 纸的细节：R 纤维 G 水彩深浅 B 蜡笔漏白；另出一张法线
function detailMaps(N = 512) {
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true });
  const wrap = (f) => { for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) { g.save(); g.translate(dx, dy); f(); g.restore(); } };
  const read = () => g.getImageData(0, 0, N, N).data, out = new Uint8ClampedArray(N * N * 4), hgt = new Float32Array(N * N);
  // 纤维
  g.fillStyle = '#808080'; g.fillRect(0, 0, N, N); g.lineCap = 'round';
  for (let i = 0; i < 1500; i++) { const x = rnd(0, N), y = rnd(0, N), a = rnd(0, TAU), l = rnd(6, 34), b = rnd(-0.9, 0.9); wrapLine(x, y, a, l, b, `rgba(${rnd() < 0.5 ? '255,255,255' : '0,0,0'},${rnd(0.05, 0.17)})`, rnd(0.6, 2)); }
  function wrapLine(x, y, a, l, b, col, w) { const r = l + 4; for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) { const X = x + dx, Y = y + dy; if (X < -r || Y < -r || X > N + r || Y > N + r) continue; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + Math.cos(a) * l * 0.5 + b * 6, Y + Math.sin(a) * l * 0.5 - b * 6, X + Math.cos(a) * l, Y + Math.sin(a) * l); g.stroke(); } }
  let d = read(); for (let i = 0; i < N * N; i++) { const v = d[i * 4] + rnd(-16, 16); hgt[i] = v / 255; out[i * 4] = v; }
  // 水彩
  g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 46; i++) { const x = rnd(0, N), y = rnd(0, N), r = rnd(30, 120), up = rnd() < 0.5; wrap(() => { const q = g.createRadialGradient(x, y, 0, x, y, r); const col = up ? '255,255,255' : '0,0,0'; q.addColorStop(0, `rgba(${col},.16)`); q.addColorStop(0.86, `rgba(${col},.12)`); q.addColorStop(0.95, `rgba(0,0,0,.14)`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }); }
  d = read(); for (let i = 0; i < N * N; i++) out[i * 4 + 1] = d[i * 4];
  // 蜡笔：斜着的条纹，盖不住纸纹的凹处
  g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 210; i++) { const x = rnd(0, N), y = rnd(0, N), l = rnd(60, 190); wrapLine(x, y, -0.95 + rnd(-0.12, 0.12), l, rnd(-0.6, 0.6), `rgba(255,255,255,${rnd(0.1, 0.42)})`, rnd(1.5, 6)); }
  d = read(); for (let i = 0; i < N * N; i++) { out[i * 4 + 2] = d[i * 4] * (0.45 + 0.9 * (hgt[i] > 0.52 ? 0.25 : 1)); out[i * 4 + 3] = 255; }
  const det = new THREE.DataTexture(out, N, N), nor = new Uint8ClampedArray(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const h = (a, b) => hgt[((b + N) % N) * N + ((a + N) % N)], dx = (h(x + 1, y) - h(x - 1, y)) * 1.7, dy = (h(x, y + 1) - h(x, y - 1)) * 1.7, l = Math.hypot(dx, dy, 1), i = (y * N + x) * 4;
    nor[i] = (-dx / l * 0.5 + 0.5) * 255; nor[i + 1] = (-dy / l * 0.5 + 0.5) * 255; nor[i + 2] = (1 / l * 0.5 + 0.5) * 255; nor[i + 3] = 255;
  }
  const nt = new THREE.DataTexture(nor, N, N);
  for (const t of [det, nt]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.channel = 1; t.needsUpdate = true; }
  return { det, nor: nt };
}

export function createPaper(atlas) {
  const map = atlas.texture(), { det, nor } = detailMaps();
  const make = (o = {}) => {
    const m = new THREE.MeshStandardMaterial({ map, normalMap: nor, normalScale: new THREE.Vector2(0.75, 0.75), roughness: 0.92, metalness: 0, vertexColors: true, envMapIntensity: 0.7, ...o });
    m.name = 'ch5paper';
    m.onBeforeCompile = (s) => {
      s.uniforms.tDetail = { value: det };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aWax; varying float vWax;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWax = aWax;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tDetail; varying float vWax;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec4 dA = texture2D( tDetail, vNormalMapUv * 1.7 ), dB = texture2D( tDetail, vNormalMapUv * .13 + .37 );
          diffuseColor.rgb *= mix( .8, 1.14, dB.g ) * mix( .9, 1.08, dA.r );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .84, .77, .64 ), dA.b * vWax * .72 );`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0
            reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * RECIPROCAL_PI * .2 * max( dot( - normal, directionalLights[0].direction ), 0. );
          #endif`);
    };
    m.customProgramCacheKey = () => 'ch5paper';
    return m;
  };
  return { mat: make(), make, atlas, map, det, nor };
}

// ───────── 卡纸几何：正面是画，切口露白芯，背面是另一种颜色 ─────────
const mtx = (pos = [0, 0, 0], rot = [0, 0, 0], s = 1) => new THREE.Matrix4().compose(pos.isVector3 ? pos : V(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), Array.isArray(s) ? V(...s) : V(s, s, s));
export class Kit {
  constructor(paper, base = new THREE.Matrix4(), list = []) { this.paper = paper; this.base = base; this.list = list; }
  at(pos, rot, s) { return new Kit(this.paper, this.base.clone().multiply(mtx(pos, rot, s)), this.list); }
  // paint(i, nx, ny, nz, x, y, z) → [颜色, uv | null, 蜡笔]
  raw(geo, paint, pos, rot, s) {
    const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal, n = P.count;
    const uv = new Float32Array(n * 2), uv1 = new Float32Array(n * 2), col = new Float32Array(n * 3), wax = new Float32Array(n), ou = rnd(), ov = rnd(), W = this.paper.atlas.white;
    const sc = s === undefined ? [1, 1, 1] : Array.isArray(s) ? s : [s, s, s];
    for (let i = 0; i < n; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i), [c, t, w = 0.25] = paint(i, nx, ny, nz, x, y, z);
      _c.set(c); col.set([_c.r, _c.g, _c.b], i * 3); uv.set(t ?? W, i * 2); wax[i] = w;
      const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), X = x * sc[0], Y = y * sc[1], Z = z * sc[2];
      uv1.set(ay >= ax && ay >= az ? [X, Z] : ax >= az ? [Z, Y] : [X, Y], i * 2); uv1[i * 2] = uv1[i * 2] * 0.42 + ou; uv1[i * 2 + 1] = uv1[i * 2 + 1] * 0.42 + ov;
    }
    const o = new THREE.BufferGeometry();
    o.setAttribute('position', P.clone()); o.setAttribute('normal', N.clone()); o.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); o.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2)); o.setAttribute('color', new THREE.BufferAttribute(col, 3)); o.setAttribute('aWax', new THREE.BufferAttribute(wax, 1));
    o.applyMatrix4(this.base.clone().multiply(mtx(pos, rot, s))); this.list.push(o); geo.dispose();
    return this;
  }
  // 一张剪出来的画，站着，正面 +Z，底边 y=0 由轮廓决定
  card(art, pos, rot, { d = 0.16, s = 1, back = '#c9a877', edge = CORE, tint = '#ffffff', wax = 0.3, both = false } = {}) {
    const sh = new THREE.Shape(art.pts.map(([x, y]) => new THREE.Vector2(x, y))), g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 1 }); g.translate(0, 0, -d / 2);
    return this.raw(g, (i, nx, ny, nz, x, y) => (nz > 0.9 || (both && nz < -0.9) ? [tint, art.uv(x, y), wax] : nz < -0.9 ? [back, null, 0.2] : [edge, null, 0]), pos, rot, s);
  }
  // 纯色剪纸
  shape(pts, color, pos, rot, { d = 0.12, s = 1, back = color, edge = CORE, wax = 0.4 } = {}) {
    const sh = pts instanceof THREE.Shape ? pts : new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 14 }); g.translate(0, 0, -d / 2);
    return this.raw(g, (i, nx, ny, nz) => (nz > 0.9 ? [color, null, wax] : nz < -0.9 ? [back, null, wax] : [edge, null, 0]), pos, rot, s);
  }
  box(w, h, d, color, pos, rot, { edge, wax = 0.35, art } = {}) {
    return this.raw(new THREE.BoxGeometry(w, h, d), (i, nx, ny, nz, x, y, z) => [ny > 0.5 || !edge ? color : edge, art && ny > 0.5 ? art.uv((x / w + 0.5) * (art.box[2] - art.box[0]) + art.box[0], (-z / d + 0.5) * (art.box[3] - art.box[1]) + art.box[1]) : null, ny > 0.5 || !edge ? wax : 0], pos, rot);
  }
  geo(g, color, pos, rot, s, wax = 0.3) { return this.raw(g, () => [color, null, wax], pos, rot, s); }
  // 折纸：三角形列表 [[a,b,c,颜色],...]，两面都有
  fold(tris, pos, rot, s, wax = 0.2) {
    const p = [], cols = []; for (const [a, b, c, col, col2] of tris) { p.push(...a, ...b, ...c, ...a, ...c, ...b); for (let k = 0; k < 6; k++) cols.push(k < 3 ? col : col2 ?? shade(col, -0.18)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals();
    return this.raw(g, (i) => [cols[i], null, wax], pos, rot, s);
  }
  mesh({ cast = true, mat } = {}) {
    const m = new THREE.Mesh(mergeGeometries(this.list, false), mat ?? this.paper.mat); this.list.forEach((g) => g.dispose()); this.list.length = 0;
    m.castShadow = cast; m.receiveShadow = true; return m;
  }
}

// ───────── 翻页的大纸：绕书脊（x=0）从右翻到左，边走边弯 ─────────
export function createSheet(paper, art, map, L = 22, D = 110) {
  const nx = 28, geo = new THREE.BufferGeometry(), n = (nx + 1) * 2, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), uv1 = new Float32Array(n * 2), col = new Float32Array(n * 3), wax = new Float32Array(n).fill(0.05), idx = [];
  for (let i = 0; i <= nx; i++) for (let j = 0; j < 2; j++) { const k = i * 2 + j; uv.set(art ? art.uv(art.box[0] + (art.box[2] - art.box[0]) * i / nx, j ? art.box[3] : art.box[1]) : paper.atlas.white, k * 2); uv1.set([i / nx * L * 0.42, j * D * 0.42], k * 2); _c.set('#efe4ca'); col.set([_c.r, _c.g, _c.b], k * 3); if (i < nx && !j) idx.push(k, k + 2, k + 1, k + 2, k + 3, k + 1); }
  for (const [k, a, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['uv1', uv1, 2], ['color', col, 3], ['aWax', wax, 1]]) geo.setAttribute(k, new THREE.BufferAttribute(a, s));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, paper.make({ map, side: THREE.DoubleSide, transparent: true, emissive: new THREE.Color('#5a4630'), emissiveIntensity: 0.5 })); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.visible = false;
  // k 0..1：右边平放 → 左边平放
  mesh.userData.set = (k) => {
    const th = k * PI, curl = Math.sin(k * PI) * 1.15, ds = L / nx; let x = 0, y = 0.12;
    for (let i = 0; i <= nx; i++) {
      const u = i / nx, a = THREE.MathUtils.clamp(th - curl * u * u + curl * 0.5 * Math.sin(u * PI), 0, PI + 0.25);
      if (i) { x += Math.cos(a) * ds; y = Math.max(0.05, y + Math.sin(a) * ds); }
      for (let j = 0; j < 2; j++) { const q = (i * 2 + j) * 3; pos[q] = x; pos[q + 1] = y + 0.03 * i / nx; pos[q + 2] = (0.5 - j) * D; nor[q] = -Math.sin(a); nor[q + 1] = Math.cos(a); nor[q + 2] = 0; }
    }
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true;
  };
  mesh.userData.set(0);
  return mesh;
}
