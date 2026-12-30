// 两个主角：布布（毛毡狐狸）、铁铁（发条铁皮机器人）。
// 模型全部程序生成：布布用有符号距离场抽网格，得到连贯的缝制轮廓；铁铁用放样 / 扫掠拼铁皮件。
// 每个角色只有几个 SkinnedMesh（同材质合并），动画是「姿势分层 + 双骨 IK + 弹簧骨」。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { sin, cos, abs, min, max, PI, sign, pow, exp, sqrt, hypot, floor, tanh } = Math;
const TAU = PI * 2;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const fract = (x) => x - floor(x);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const col = (hex) => new THREE.Color(hex);

// ───────────────────────── 噪声贴图（两人共用，可平铺）─────────────────────────
// R 纤维  G 分形云纹  B 绒毛点  A 划痕
let noiseTex = null;
function getNoise() {
  if (noiseTex) return noiseTex;
  const N = 512;
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const draw = (fn) => {
    const c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d', { willReadFrequently: true });
    fn(g); return g.getImageData(0, 0, N, N).data;
  };
  const wrapStroke = (g, x, y, r, path) => {
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
      if (x + ox < -r || x + ox > N + r || y + oy < -r || y + oy > N + r) continue;
      g.save(); g.translate(x + ox, y + oy); path(); g.stroke(); g.restore();
    }
  };
  const fiber = draw((g) => {
    g.fillStyle = '#6a6a6a'; g.fillRect(0, 0, N, N); g.lineCap = 'round';
    for (let i = 0; i < 5200; i++) {
      const a = rnd() * TAU, l = 10 + rnd() * 26, b = (rnd() - 0.5) * 22, v = floor(rnd() * 255);
      g.strokeStyle = `rgba(${v},${v},${v},${0.25 + rnd() * 0.45})`; g.lineWidth = 0.8 + rnd() * 1.5;
      wrapStroke(g, rnd() * N, rnd() * N, 40, () => {
        g.rotate(a); g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, b, l, b * 0.3);
      });
    }
  });
  const scratch = draw((g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
    for (let i = 0; i < 260; i++) {
      const a = rnd() * TAU, l = 6 + rnd() * rnd() * 90;
      g.strokeStyle = `rgba(255,255,255,${0.15 + rnd() * 0.75})`; g.lineWidth = 0.5 + rnd() * 1.1;
      wrapStroke(g, rnd() * N, rnd() * N, 100, () => { g.rotate(a); g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, (rnd() - 0.5) * 6); });
    }
  });
  // 可平铺的值噪声
  const lat = new Float32Array(64 * 64); for (let i = 0; i < lat.length; i++) lat[i] = rnd();
  const vn = (x, y, p, s) => {
    const xi = floor(x), yi = floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const h = (a, b) => lat[((((a % p) + p) % p) + s * 7) % 64 + (((((b % p) + p) % p) + s * 13) % 64) * 64];
    return lerp(lerp(h(xi, yi), h(xi + 1, yi), fx), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), fx), fy);
  };
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4, u = x / N, v = y / N;
    let f = 0, a = 0.5; for (let o = 0; o < 4; o++) { const p = 4 << o; f += a * vn(u * p, v * p, p, o); a *= 0.5; }
    const fine = vn(u * 64, v * 64, 64, 5) * 0.55 + vn(u * 128 + 9, v * 128, 128, 6) * 0.45;
    data[i] = fiber[i]; data[i + 1] = clamp((f / 0.9375 - 0.5) * 1.5 + 0.5) * 255;
    data[i + 2] = clamp((fine - 0.5) * 1.5 + 0.5) * 255; data[i + 3] = scratch[i];
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return (noiseTex = t);
}

// ───────────────────────── 材质 ─────────────────────────
const GLSL_COMMON = /* glsl */`
uniform sampler2D uNoise;
varying vec3 vBP; varying vec3 vBN; varying vec4 vSurf; varying float vShell;
vec3 chW(){ vec3 w = pow(abs(normalize(vBN)), vec3(4.0)); return w / (w.x + w.y + w.z); }
vec4 chTri(vec3 p, vec3 w){ return texture2D(uNoise, p.zy)*w.x + texture2D(uNoise, p.xz)*w.y + texture2D(uNoise, p.xy)*w.z; }
vec3 chBump(vec3 sp, vec3 n, vec2 dH, float fd){
  vec3 sx = normalize(dFdx(sp)) * length(dFdx(sp)), sy = dFdy(sp);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1) * fd;
  vec3 g = sign(det) * (dH.x * r1 + dH.y * r2);
  return normalize(abs(det) * n - g);
}`;
function patch(mat, attr, frag, key) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uNoise = { value: getNoise() };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aSurf;\n${attr ? 'attribute float aShell;' : ''}\nvarying vec3 vBP; varying vec3 vBN; varying vec4 vSurf; varying float vShell;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvBP = position; vBN = normal; vSurf = aSurf; vShell = ${attr ? 'aShell' : '0.0'};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL_COMMON);
    for (const [k, v] of Object.entries(frag)) s.fragmentShader = s.fragmentShader.replace(`#include <${k}>`, v.replace('@', `#include <${k}>`));
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

// 毛毡：aSurf = (浅色区距离, 深色区距离, 腮红, 环境遮蔽)；边界在像素里用纤维噪声打毛
function feltMaterial(shell) {
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.95, metalness: 0, sheen: 1, sheenRoughness: 0.42, sheenColor: col('#ffb27a').multiplyScalar(0.38), envMapIntensity: 0.9,
  });
  return patch(m, shell, {
    color_fragment: /* glsl */`
      vec3 tw = chW();
      vec4 n1 = chTri(vBP * 3.3, tw); vec4 n2 = chTri(vBP * 1.1 + 0.37, tw);
      ${shell ? `float dens = chTri(vBP * 4.6 + 0.13, tw).b * 0.72 + n1.r * 0.28;
      dens = 0.47 + (dens - 0.47) * (1.0 - 0.9 * smoothstep(0.004, 0.015, length(fwidth(vBP)))); // 远处毛尖不闪
      if (dens < 0.33 + vShell * 0.22) discard;` : ''}
      float edge = (n1.r - 0.45) * 0.030 + (n2.b - 0.5) * 0.02;
      float cream = smoothstep(-0.006, 0.006, vSurf.x + edge);
      float dark = smoothstep(-0.006, 0.006, vSurf.y + edge);
      vec3 cO = mix(vec3(0.74, 0.215, 0.040), vec3(0.50, 0.105, 0.018), n2.g);
      vec3 cC = mix(vec3(0.86, 0.72, 0.52), vec3(0.68, 0.50, 0.32), n2.g * 0.8);
      vec3 cD = mix(vec3(0.090, 0.036, 0.022), vec3(0.045, 0.018, 0.014), n2.g);
      vec3 fc = mix(cO, cC, cream); fc = mix(fc, cD, dark);
      fc = mix(fc, vec3(0.80, 0.22, 0.13), clamp(vSurf.z, 0.0, 1.0) * 0.5);
      fc *= 0.62 + 0.72 * n1.r + (n1.b - 0.5) * 0.25;
      float seam = 1.0 - smoothstep(0.0, 0.010, abs(vBP.x));
      fc *= 1.0 - 0.45 * seam * step(0.24, vBP.y);
      fc *= mix(vec3(0.42, 0.30, 0.28), vec3(1.0), vSurf.w);
      ${shell ? 'fc *= 0.82 + 0.42 * vShell;' : 'fc *= 0.86;'}
      diffuseColor.rgb = fc;`,
    normal_fragment_maps: /* glsl */`
      { vec3 q = vBP * 3.3; vec3 dx = dFdx(q), dy = dFdy(q);
        float h0 = n1.r; float hx = chTri(q + dx, tw).r - h0, hy = chTri(q + dy, tw).r - h0;
        normal = chBump(-vViewPosition, normal, vec2(hx, hy) * ${shell ? '0.0035' : '0.007'}, faceDirection); }`,
    lights_physical_fragment: `@
      material.sheenColor *= mix(vec3(0.75), vec3(1.0), cream) * vSurf.w * (1.0 - 0.6 * dark);`,
  }, 'nw-felt-' + (shell ? 's' : 'b'));
}

// 硬件通用材质：aSurf = (金属度, 粗糙度, 磨损, 清漆)，顶点色为底色。磨损 >0 表示漆面，会掉漆露铁
function hardMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.12 });
  return patch(m, false, {
    color_fragment: /* glsl */`
      @
      vec3 tw = chW();
      vec4 n1 = chTri(vBP * 2.3, tw); vec4 n2 = chTri(vBP * 0.9 + 0.21, tw);
      float chH = n1.g * 0.55 + n2.g * 0.30 + n1.b * 0.22;
      float isPaint = step(0.001, vSurf.z);
      float chE = chH + vSurf.z - 1.06;
      float chip = isPaint * smoothstep(0.0, 0.012, chE);
      float rim = isPaint * smoothstep(-0.035, 0.0, chE) * (1.0 - chip);
      float scr = n1.a * smoothstep(0.35, 0.75, n2.g);
      chip = max(chip, isPaint * smoothstep(0.55, 0.9, scr) * 0.7);
      float grime = smoothstep(0.42, 0.85, n2.g * 0.6 + n1.g * 0.4);
      vec3 bare = mix(vec3(0.50, 0.49, 0.47), vec3(0.26, 0.13, 0.07), smoothstep(0.5, 0.8, n1.g) * 0.75);
      diffuseColor.rgb *= mix(1.0, 0.80 + 0.35 * n2.g, isPaint);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.52, 0.45, 0.38), grime * mix(0.30, 0.55, vSurf.x));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.075, 0.04), rim * 0.7);
      diffuseColor.rgb = mix(diffuseColor.rgb, bare, chip);`,
    roughnessmap_fragment: `float roughnessFactor = mix(clamp(vSurf.y + (n1.g - 0.5) * 0.22 + grime * 0.14 - scr * 0.05, 0.05, 1.0), 0.42 + n1.g * 0.25, chip);`,
    metalnessmap_fragment: `float metalnessFactor = mix(vSurf.x, 0.9 - 0.5 * smoothstep(0.5, 0.8, n1.g), chip);`,
    normal_fragment_maps: /* glsl */`
      { vec3 q = vBP; vec3 dx = dFdx(q), dy = dFdy(q);
        vec4 ax = chTri((q + dx) * 2.3, tw), ay = chTri((q + dy) * 2.3, tw);
        float k0 = smoothstep(0.0, 0.02, chE);
        float kx = smoothstep(0.0, 0.02, ax.g*0.55 + n2.g*0.30 + ax.b*0.22 + vSurf.z - 1.06);
        float ky = smoothstep(0.0, 0.02, ay.g*0.55 + n2.g*0.30 + ay.b*0.22 + vSurf.z - 1.06);
        vec2 dH = -vec2(kx - k0, ky - k0) * 0.0035 * isPaint + vec2(ax.g - n1.g, ay.g - n1.g) * 0.004 - vec2(ax.a - n1.a, ay.a - n1.a) * 0.0002;
        normal = chBump(-vViewPosition, normal, dH, faceDirection); }`,
    lights_physical_fragment: `@
      material.clearcoat *= vSurf.w * (1.0 - chip) ; material.clearcoatRoughness = clamp(material.clearcoatRoughness + grime * 0.25, 0.03, 1.0);`,
  }, 'nw-hard');
}

// ───────────────────────── 几何工具 ─────────────────────────
const SURF = { // [金属, 粗糙, 磨损, 清漆]
  paint: [0, 0.40, 0.365, 1], brass: [1, 0.30, 0, 0], steel: [1, 0.30, 0, 0], polished: [1, 0.14, 0, 0], iron: [1, 0.52, 0, 0],
  rubber: [0, 0.85, 0, 0], button: [0, 0.22, 0, 1], wood: [0, 0.6, 0, 0.25], leather: [0, 0.55, 0, 0.2], thread: [0, 0.8, 0, 0], cloth: [0, 0.95, 0, 0],
};
const COL = { teal: col('#17807c'), tealD: col('#0e5a5c'), cream: col('#e6d6ae'), red: col('#b3261c'), brass: col('#c9974a'), steel: col('#c9ccd0'), iron: col('#6d6c6c'), rubber: col('#1d1b1a'), thread: col('#f1e4c4'), redThread: col('#c01f1a') };

function geoFrom(pos, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// 放样：rings = [y, rx, rz, 超椭圆指数, 中心x, 中心z]
function loft(rings, seg = 28) {
  const pos = [], idx = [], n = rings.length;
  for (const [y, rx, rz = rx, e = 2, cx = 0, cz = 0] of rings) for (let i = 0; i < seg; i++) {
    const a = (i / seg) * TAU, c = cos(a), s = sin(a);
    pos.push(cx + sign(c) * pow(abs(c), 2 / e) * rx, y, cz + sign(s) * pow(abs(s), 2 / e) * rz);
  }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) {
    const a = j * seg + i, b = j * seg + (i + 1) % seg; idx.push(a, a + seg, b, b, a + seg, b + seg);
  }
  const cap = (j, flip) => {
    const [y, rx, , , cx = 0, cz = 0] = rings[j]; if (rx < 1e-3) return;
    const c = pos.length / 3; pos.push(cx, y, cz);
    for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + (i + 1) % seg; flip ? idx.push(c, a, b) : idx.push(c, b, a); }
  };
  cap(0, true); cap(n - 1, false);
  return geoFrom(pos, idx);
}
const lathe = (pts, seg = 24) => loft(pts.map(([r, y]) => [y, r, r]), seg);
// 扫掠：沿折线放截面，up 固定副法线方向
function sweep(pts, rad, { up = V(0, 0, 1), e = 2, seg = 8, closed = false, cap = 0.5 } = {}) {
  const pos = [], idx = [], n = pts.length, T = V(), B = V(), N = V(); let rows = 0;
  const R = (t) => { const r = typeof rad === 'function' ? rad(t) : rad; return Array.isArray(r) ? r : [r, r]; };
  const ring = (p, t, r, off, k) => {
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * TAU, c = cos(a), s = sin(a), x = sign(c) * pow(abs(c), 2 / e) * r[0] * k, y = sign(s) * pow(abs(s), 2 / e) * r[1] * k;
      pos.push(p.x + N.x * x + B.x * y + T.x * off, p.y + N.y * x + B.y * y + T.y * off, p.z + N.z * x + B.z * y + T.z * off);
    } rows++;
  };
  for (let j = 0; j < n; j++) {
    const a = pts[closed ? (j + n - 1) % n : max(0, j - 1)], b = pts[closed ? (j + 1) % n : min(n - 1, j + 1)];
    T.subVectors(b, a).normalize(); B.copy(up).addScaledVector(T, -up.dot(T)); if (B.lengthSq() < 1e-6) B.set(T.y, T.z, T.x).cross(T); B.normalize(); N.crossVectors(T, B);
    const r = R(j / (n - 1)), m = min(r[0], r[1]) * cap;
    if (!closed && j === 0) { ring(pts[0], T, r, -m, 0.001); ring(pts[0], T, r, -m, 0.62); ring(pts[0], T, r, -m * 0.6, 0.9); }
    ring(pts[j], T, r, 0, 1);
    if (!closed && j === n - 1) { ring(pts[j], T, r, m * 0.6, 0.9); ring(pts[j], T, r, m, 0.62); ring(pts[j], T, r, m, 0.001); }
  }
  for (let j = 0; j < (closed ? rows : rows - 1); j++) for (let i = 0; i < seg; i++) {
    const j2 = (j + 1) % rows, a = j * seg + i, b = j * seg + (i + 1) % seg, c = j2 * seg + i, d = j2 * seg + (i + 1) % seg; idx.push(a, b, c, b, d, c);
  }
  return geoFrom(pos, idx);
}
const curve = (pts, n = 16, closed = false) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : V(...p))), closed); const a = c.getPoints(n); if (closed) a.pop(); return a; };
const sphere = (r, a = 16, b = 12, ...x) => new THREE.SphereGeometry(r, a, b, ...x);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
const place = (g, p = [0, 0, 0], r = [0, 0, 0], s = 1) => {
  _q.setFromEuler(new THREE.Euler(...r)); const sc = Array.isArray(s) ? V(...s) : V(s, s, s);
  g.applyMatrix4(_m.compose(V(...p), _q, sc)); return g;
};
const alignY = (g, p, n) => { _q.setFromUnitVectors(V(0, 1, 0), n.clone().normalize()); return g.applyMatrix4(_m.compose(p, _q, V(1, 1, 1))); };

// 收集零件，合并成一个蒙皮几何
class Parts {
  constructor(boneIndex) { this.list = []; this.bi = boneIndex; }
  // bone：骨骼名或 (p)=>[[名,权重],...]；color：Color 或 (p,n)=>Color；wear：棱边额外掉漆
  add(g, bone, color, surf = SURF.steel, { uv = false, edge = 1 } = {}) {
    if (!g.index) { const n = g.attributes.position.count; g.setIndex([...Array(n).keys()]); }
    const P = g.attributes.position, Nn = g.attributes.normal, n = P.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), c = new Float32Array(n * 3), sf = new Float32Array(n * 4), p = V(), nn = V();
    const curv = new Float32Array(n), cnt = new Float32Array(n);
    if (surf[2] > 0) { // 按曲率给棱边加磨损
      const I = g.index.array;
      for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) {
        const a = I[t + k], b = I[t + (k + 1) % 3], dx = P.getX(b) - P.getX(a), dy = P.getY(b) - P.getY(a), dz = P.getZ(b) - P.getZ(a), L = dx * dx + dy * dy + dz * dz; if (L < 1e-9) continue;
        const v = ((Nn.getX(b) - Nn.getX(a)) * dx + (Nn.getY(b) - Nn.getY(a)) * dy + (Nn.getZ(b) - Nn.getZ(a)) * dz) / sqrt(L);
        curv[a] += v; curv[b] += v; cnt[a]++; cnt[b]++;
      }
    }
    for (let i = 0; i < n; i++) {
      p.fromBufferAttribute(P, i); nn.fromBufferAttribute(Nn, i);
      const w = typeof bone === 'function' ? bone(p) : [[bone, 1]];
      let sum = 0; for (const x of w) sum += x[1];
      for (let k = 0; k < min(4, w.length); k++) { si[i * 4 + k] = this.bi[w[k][0]]; sw[i * 4 + k] = w[k][1] / sum; if (this.bi[w[k][0]] === undefined) throw new Error('无此骨骼 ' + w[k][0]); }
      const cc = typeof color === 'function' ? color(p, nn) : color; c[i * 3] = cc.r; c[i * 3 + 1] = cc.g; c[i * 3 + 2] = cc.b;
      sf.set(surf, i * 4); if (surf[2] > 0) sf[i * 4 + 2] = max(0.02, surf[2] + clamp((curv[i] / max(1, cnt[i]) - 11) * 0.0055 * edge, -0.05, 0.20));
    }
    const o = new THREE.BufferGeometry(); o.setIndex(g.index);
    o.setAttribute('position', P); o.setAttribute('normal', Nn); if (uv) o.setAttribute('uv', g.attributes.uv);
    o.setAttribute('color', new THREE.BufferAttribute(c, 3)); o.setAttribute('aSurf', new THREE.BufferAttribute(sf, 4));
    o.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); o.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    this.list.push(o); return this;
  }
  build() { const g = mergeGeometries(this.list); this.list = []; return g; }
}

// ───────────────────────── 距离场抽网格（surface nets）─────────────────────────
function surfaceNets(f, lo, hi, h) {
  const nx = floor((hi[0] - lo[0]) / h) + 1, ny = floor((hi[1] - lo[1]) / h) + 1, nz = floor((hi[2] - lo[2]) / h) + 1;
  const val = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), at = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) val[at(i, j, k)] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  const pos = [], idx = [], C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let x = 0, y = 0, z = 0, n = 0;
    for (const [a, b] of E) {
      const A = C[a], B = C[b], va = val[at(i + A[0], j + A[1], k + A[2])], vb = val[at(i + B[0], j + B[1], k + B[2])];
      if (va < 0 === vb < 0) continue; const t = va / (va - vb);
      x += lerp(A[0], B[0], t); y += lerp(A[1], B[1], t); z += lerp(A[2], B[2], t); n++;
    }
    if (n) { id[at(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + x / n) * h, lo[1] + (j + y / n) * h, lo[2] + (k + z / n) * h); }
  }
  const quad = (a, b, c, d, fl) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; fl ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v = val[at(i, j, k)] < 0;
    if (v !== val[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !v);
    if (v !== val[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !v);
    if (v !== val[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !v);
  }
  return { pos, idx };
}
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const ell = (c, r) => (x, y, z) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k0 = sqrt(a * a + b * b + d * d), a2 = a / r[0], b2 = b / r[1], d2 = d / r[2]; return k0 < 1e-5 ? -min(...r) : k0 * (k0 - 1) / sqrt(a2 * a2 + b2 * b2 + d2 * d2); };
const cone = (a, b, r1, r2) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], L = bx * bx + by * by + bz * bz; return (x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp((px * bx + py * by + pz * bz) / L); return hypot(px - bx * t, py - by * t, pz - bz * t) - lerp(r1, r2, t); }; };

// ───────────────────────── 骨架 ─────────────────────────
class Rig {
  constructor(defs) { this.names = Object.keys(defs); this.defs = defs; this.index = {}; this.names.forEach((n, i) => (this.index[n] = i)); }
  make(root) {
    const b = {};
    for (const n of this.names) { const [p, par] = this.defs[n]; const o = (b[n] = new THREE.Bone()); o.name = n; const q = par ? this.defs[par][0] : [0, 0, 0]; o.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); (par ? b[par] : root).add(o); o.userData.bind = o.position.clone(); }
    root.updateMatrixWorld(true);
    return { b, skeleton: new THREE.Skeleton(this.names.map((n) => b[n])) };
  }
}

// ═════════════════════════ 布布 ═════════════════════════
const NEEDLE = { a: V(0.235, 0.30, -0.245), b: V(-0.315, 1.00, -0.285) }; // 针尖（左胯）→ 针眼（右肩）
const N_C = NEEDLE.a.clone().lerp(NEEDLE.b, 0.62), N_DIR = NEEDLE.a.clone().sub(NEEDLE.b).normalize(), N_LEN = NEEDLE.a.distanceTo(NEEDLE.b);
const TAIL = [[0, 0.355, -0.14], [0.045, 0.305, -0.25], [0.115, 0.305, -0.37], [0.185, 0.375, -0.465], [0.235, 0.49, -0.505], [0.245, 0.645, -0.48]];
const TAIL_R = [0.05, 0.082, 0.114, 0.126, 0.098, 0.014];
const BUBU_RIG = new Rig({
  body: [[0, 0, 0]], hips: [[0, 0.40, 0], 'body'], chest: [[0, 0.52, 0], 'hips'], head: [[0, 0.665, 0], 'chest'],
  earL: [[0.155, 0.99, 0], 'head'], earL2: [[0.205, 1.12, -0.005], 'earL'], earR: [[-0.155, 0.99, 0], 'head'], earR2: [[-0.205, 1.12, -0.005], 'earR'],
  eyeL: [[0.112, 0.845, 0.235], 'head'], eyeR: [[-0.112, 0.845, 0.235], 'head'], browL: [[0.115, 0.925, 0.215], 'head'], browR: [[-0.115, 0.925, 0.215], 'head'],
  uaL: [[0.135, 0.60, 0], 'chest'], faL: [[0.235, 0.475, 0], 'uaL'], haL: [[0.315, 0.375, 0.015], 'faL'],
  uaR: [[-0.135, 0.60, 0], 'chest'], faR: [[-0.235, 0.475, 0], 'uaR'], haR: [[-0.315, 0.375, 0.015], 'faR'],
  thL: [[0.095, 0.35, 0], 'hips'], shL: [[0.10, 0.205, 0.012], 'thL'], foL: [[0.105, 0.07, 0], 'shL'],
  thR: [[-0.095, 0.35, 0], 'hips'], shR: [[-0.10, 0.205, 0.012], 'thR'], foR: [[-0.105, 0.07, 0], 'shR'],
  t0: [TAIL[0], 'hips'], t1: [TAIL[1], 't0'], t2: [TAIL[2], 't1'], t3: [TAIL[3], 't2'], t4: [TAIL[4], 't3'],
  needle: [N_C.toArray(), 'body'],
  th0: [NEEDLE.b.toArray(), 'needle'], th1: [[-0.335, 0.90, -0.325], 'th0'], th2: [[-0.345, 0.79, -0.345], 'th1'], th3: [[-0.35, 0.68, -0.35], 'th2'],
});

function earLocal(x, y, z, sx) { // 耳朵局部坐标 u 横、v 竖、w 厚（w>0 朝前）
  const px = x * sx - 0.155, py = y - 0.955, pz = z + 0.002, c = 0.945, s = 0.326; // 外倾约 19°
  return [px * c - py * s, px * s + py * c, pz + 0.05 * (py / 0.35)];
}
const EAR_H = 0.375;
const earW = (v) => 0.128 * pow(max(0, 1 - pow(clamp(v / EAR_H), 1.55)), 0.85) + 0.004;
function earSDF(x, y, z, sx) {
  const [u, v, w] = earLocal(x, y, z, sx), T = 0.026, W = max(earW(v) - T, 0);
  const wc = w - 2.6 * u * u + 0.020; // 两侧向前卷，形成耳窝
  return hypot(max(abs(u) - W, 0), max(abs(wc) - 0.004, 0), max(v - EAR_H + T, 0), max(-v - 0.05, 0)) * 0.9 - T;
}
function buildBubu() {
  const prims = []; const P = (bone, f, k = 0.05) => prims.push({ bone, f, k });
  P('hips', ell([0, 0.405, 0.012], [0.196, 0.168, 0.178])); P('chest', ell([0, 0.545, 0.0], [0.15, 0.13, 0.135]), 0.11);
  const torsoN = prims.length;
  const torso = (x, y, z) => smin(prims[0].f(x, y, z), prims[1].f(x, y, z), 0.11);
  P('head', ell([0, 0.835, 0.0], [0.268, 0.215, 0.232]), 0.05);
  P('head', cone([0, 0.775, 0.14], [0, 0.768, 0.292], 0.112, 0.044), 0.09);
  for (const s of [1, -1]) {
    const S = s > 0 ? 'L' : 'R', m = (p) => [p[0] * s, p[1], p[2]];
    P('head', cone(m([0.15, 0.775, 0.055]), m([0.315, 0.735, -0.01]), 0.115, 0.022), 0.07); // 腮毛
    P('ear' + S, (x, y, z) => (abs(x - s * 0.22) > 0.24 || y < 0.88 || abs(z) > 0.2 ? 0.2 : earSDF(x, y, z, s)), 0.045);
    P('ua' + S, cone(m([0.12, 0.605, 0]), m([0.235, 0.475, 0]), 0.060, 0.056), 0.035);
    P('fa' + S, cone(m([0.235, 0.475, 0]), m([0.315, 0.375, 0.015]), 0.056, 0.060), 0.03);
    P('ha' + S, ell(m([0.345, 0.335, 0.022]), [0.066, 0.070, 0.066]), 0.03);
    P('ha' + S, cone(m([0.32, 0.355, 0.06]), m([0.315, 0.345, 0.092]), 0.030, 0.024), 0.02);
    P('th' + S, cone(m([0.095, 0.35, 0]), m([0.10, 0.205, 0.012]), 0.096, 0.076), 0.045);
    P('sh' + S, cone(m([0.10, 0.205, 0.012]), m([0.105, 0.08, 0.0]), 0.074, 0.066), 0.03);
    const ft = cone(m([0.108, 0.062, -0.012]), m([0.115, 0.055, 0.098]), 0.068, 0.066);
    P('fo' + S, (x, y, z) => { const d = ft(x, y, z), g = 0.004 - y; return -smin(-d, -g, 0.02); }, 0.03);
  }
  for (let i = 0; i < 5; i++) P('t' + i, cone(TAIL[i], TAIL[i + 1], TAIL_R[i], TAIL_R[i + 1]), i ? 0.03 : 0.05);
  const f = (x, y, z) => { let d = 10; for (const p of prims) { const v = p.f(x, y, z); d = d > 9 ? v : smin(d, v, p.k); } return d; };
  const grad = (p, out, e = 0.004) => out.set(f(p.x + e, p.y, p.z) - f(p.x - e, p.y, p.z), f(p.x, p.y + e, p.z) - f(p.x, p.y - e, p.z), f(p.x, p.y, p.z + e) - f(p.x, p.y, p.z - e)).normalize();
  const project = (p, off = 0) => { const g = V(); for (let i = 0; i < 4; i++) { grad(p, g); p.addScaledVector(g, -(f(p.x, p.y, p.z) - off)); } return grad(p, V()); };
  const weights = (p) => {
    const m = {};
    for (const q of prims) { const d = q.f(p.x, p.y, p.z); if (m[q.bone] === undefined || d < m[q.bone]) m[q.bone] = d; }
    let a = Object.entries(m).map(([n, d]) => [n, d]); a.sort((x, y) => x[1] - y[1]); a = a.slice(0, 4); const d0 = a[0][1];
    let r = a.map(([n, d]) => [n, exp(-(d - d0) / 0.016)]).filter((x) => x[1] > 0.01);
    r = r.flatMap(([n, w]) => { if (n !== 'earL' && n !== 'earR') return [[n, w]]; const t = sstep(0.06, 0.26, earLocal(p.x, p.y, p.z, n === 'earL' ? 1 : -1)[1]); return [[n, w * (1 - t)], [n + '2', w * t]]; });
    return r.sort((x, y) => y[1] - x[1]).slice(0, 4).filter((x) => x[1] > 0.004);
  };
  const net = surfaceNets(f, [-0.46, -0.03, -0.75], [0.46, 1.36, 0.38], 0.0245);
  const n = net.pos.length / 3, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), surf = new Float32Array(n * 4), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), len = new Float32Array(n), flow = new Float32Array(n * 3);
  const p = V(), g = V(), tv = V();
  const tailT = (q) => { let bd = 9, bt = 0; for (let i = 0; i < 5; i++) { const a = TAIL[i], b = TAIL[i + 1], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, t = clamp(((q.x - a[0]) * d[0] + (q.y - a[1]) * d[1] + (q.z - a[2]) * d[2]) / L), dd = hypot(q.x - a[0] - d[0] * t, q.y - a[1] - d[1] * t, q.z - a[2] - d[2] * t); if (dd < bd) { bd = dd; bt = i + t; tv.set(...d).normalize(); } } return bt; };
  for (let i = 0; i < n; i++) {
    p.fromArray(net.pos, i * 3); project(p); grad(p, g); p.toArray(pos, i * 3); g.toArray(nor, i * 3);
    const w = weights(p); let s = 0; for (const x of w) s += x[1]; w.forEach((x, k) => { si[i * 4 + k] = BUBU_RIG.index[x[0]]; sw[i * 4 + k] = x[1] / s; });
    const top = w[0][0], ax = abs(p.x), side = p.x > 0 ? 1 : -1; let cream = -0.1, dark = -0.1, blush = 0; len[i] = 0.016;
    if (top === 'head') {
      const yb = 0.752 + 0.105 * sstep(0.015, 0.13, ax) - 0.10 * sstep(0.17, 0.32, ax);
      cream = min(yb - p.y, p.z + 0.03 + ax * 0.12); len[i] = 0.015 + 0.018 * sstep(0.19, 0.30, ax) * sstep(0.86, 0.76, p.y);
      len[i] *= 1 - 0.6 * sstep(0.16, 0.26, p.z) * sstep(0.12, 0.05, ax);
      blush = sstep(0.055, 0.0, hypot(ax - 0.185, p.y - 0.785, (p.z - 0.17) * 0.6)) * 0.8; flow.set([side * 0.6, -0.6, -0.5], i * 3);
    } else if (top.startsWith('ear')) {
      const [u, v, ww] = earLocal(p.x, p.y, p.z, side); const inner = min(earW(v) * 0.70 - abs(u), 0.26 - v, v - 0.03);
      cream = g.z > 0.15 && ww - 2.6 * u * u > -0.022 ? inner : -0.05; dark = min(v - 0.235 + 0.02 * cos(u * 60), 0.1); if (cream > 0 && dark < 0.01) dark = -0.02; len[i] = 0.013; flow.set([0, 0.8, 0], i * 3);
    } else if (top[0] === 't' && top[1] !== 'h') {
      const t = tailT(p); cream = (t - 3.62 + 0.16 * sin(Math.atan2(p.x - 0.2, p.z + 0.48) * 5)) * 0.11; len[i] = 0.016 + 0.022 * sstep(0.4, 2.2, t); flow.set([tv.x * 1.3, tv.y * 1.3, tv.z * 1.3], i * 3);
    } else if (top.startsWith('ha') || top.startsWith('fa')) { dark = (ax - 0.235) * 0.62 - (p.y - 0.475) * 0.78 - 0.095; len[i] = 0.011; flow.set([side * 0.5, -0.7, 0], i * 3);
    } else if (top.startsWith('fo') || top.startsWith('sh')) { dark = 0.135 - p.y; len[i] = 0.010; flow.set([0, -0.6, 0], i * 3);
    } else if (top === 'hips' || top === 'chest') { cream = p.z > 0 ? (1 - hypot(p.x / 0.128, (p.y - 0.47) / 0.165)) * 0.11 : -0.1; flow.set([0, -0.9, 0], i * 3); }
    { const strap = abs(p.x * 0.785 + (p.y - 0.50) * 0.62), belt = abs(p.y - 0.415 - 0.08 * p.x), trunk = top === 'hips' || top === 'chest';
      const near = min(trunk ? strap - 0.012 : 1, trunk && p.y > 0.3 ? belt - 0.010 : 1, hypot(p.x + 0.045, p.y - 0.44, p.z - 0.17) - 0.075, hypot(p.x + 0.095, p.y - 0.515, p.z + 0.11) - 0.055, top === 'head' ? hypot(ax - 0.112, p.y - 0.845, p.z - 0.21) - 0.055 : 1); len[i] *= lerp(0.2, 1, sstep(0, 0.03, near)); }
    let occ = 0; for (let k = 1; k <= 4; k++) { const t = 0.032 * k; occ += max(0, t - f(p.x + g.x * t, p.y + g.y * t, p.z + g.z * t)) / (t * 4); }
    surf.set([cream, dark, blush, clamp(1 - occ * 1.25, 0.12, 1)], i * 4);
  }
  const longOnly = [0.25, 0.78], mk = (shells) => { // 毛层：同一网格沿法线外推若干层，合成一个几何
    const L = shells.length, o = new THREE.BufferGeometry(), pp = new Float32Array(n * 3 * L), sh = new Float32Array(n * L), idx = [];
    const rep = (a, C) => { const r = new C(a.length * L); for (let k = 0; k < L; k++) r.set(a, k * a.length); return r; };
    shells.forEach((s, k) => {
      for (let i = 0; i < n; i++) { sh[k * n + i] = s; for (let c = 0; c < 3; c++) pp[(k * n + i) * 3 + c] = pos[i * 3 + c] + (nor[i * 3 + c] + flow[i * 3 + c] * s * 0.8) * len[i] * s; }
      for (let q = 0; q < net.idx.length; q += 3) { const [a, b2, c2] = [net.idx[q], net.idx[q + 1], net.idx[q + 2]]; if (longOnly.includes(s) && max(len[a], len[b2], len[c2]) < 0.021) continue; idx.push(a + k * n, b2 + k * n, c2 + k * n); }
    });
    o.setIndex(idx); o.setAttribute('position', new THREE.BufferAttribute(pp, 3)); o.setAttribute('normal', new THREE.BufferAttribute(rep(nor, Float32Array), 3)); o.setAttribute('aSurf', new THREE.BufferAttribute(rep(surf, Float32Array), 4));
    if (!(L === 1 && !shells[0])) o.setAttribute('aShell', new THREE.BufferAttribute(sh, 1));
    o.setAttribute('skinIndex', new THREE.BufferAttribute(rep(si, Uint16Array), 4)); o.setAttribute('skinWeight', new THREE.BufferAttribute(rep(sw, Float32Array), 4)); return o;
  };
  const felt = mk([0]), fur = mk([0.25, 0.5, 0.78, 1]);

  // ── 硬件与缝线 ──
  const H = new Parts(BUBU_RIG.index), up = V(0, 1, 0);
  const stitch = (a, b, c, r = 0.0062) => { // 一针：两端扎进布里、中间拱起
    const pts = [0, 0.25, 0.5, 0.75, 1].map((t) => { const q = a.clone().lerp(b, t); project(q, lerp(0.002, 0.017, sin(t * PI))); return q; });
    const nn = grad(pts[2], V()); H.add(sweep(pts, r, { up: nn, seg: 5, cap: 0.6 }), weights, c, SURF.thread);
  };
  const seamLine = (pts, step, len, c = COL.thread, tilt = 0) => { // 沿线走针；tilt 为斜缝
    const cv = new THREE.CatmullRomCurve3(pts.map((q) => { const v = V(...q); project(v, 0); return v; })), L = cv.getLength(), k = max(1, floor(L / step));
    for (let i = 0; i < k; i++) { const u = (i + 0.5) / k, a = cv.getPointAt(max(0, u - len / L / 2)), b = cv.getPointAt(min(1, u + len / L / 2)); if (tilt) { const m = a.clone().lerp(b, 0.5), t = b.clone().sub(a).normalize(), s = grad(m, V()).cross(t).multiplyScalar(tilt); a.copy(m).sub(s).addScaledVector(t, -len * 0.18); b.copy(m).add(s).addScaledVector(t, len * 0.18); } stitch(a, b, c); }
  };
  seamLine([[0, 1.05, 0.05], [0, 1.05, -0.08], [0, 0.95, -0.2], [0, 0.82, -0.23], [0, 0.70, -0.18]], 0.042, 0.026, COL.thread, 0.014); // 后脑中缝
  seamLine([[0, 0.60, -0.13], [0, 0.52, -0.15], [0, 0.44, -0.17]], 0.040, 0.026, COL.thread, 0.014);
  seamLine([[0, 1.05, 0.06], [0, 0.99, 0.18], [0, 0.92, 0.22]], 0.042, 0.026);
  for (const s of [1, -1]) {
    seamLine([[0.05 * s, 1.03, -0.03], [0.10 * s, 1.01, -0.055], [0.16 * s, 0.985, -0.06], [0.23 * s, 0.93, -0.05]], 0.034, 0.022); // 耳根
    seamLine([[0.13 * s, 0.68, -0.06], [0.195 * s, 0.61, -0.055], [0.20 * s, 0.55, -0.05], [0.16 * s, 0.50, -0.06]], 0.034, 0.022); // 肩
    seamLine([[0.05 * s, 0.30, -0.09], [0.10 * s, 0.285, -0.085], [0.165 * s, 0.30, -0.05], [0.18 * s, 0.32, 0.02]], 0.034, 0.022); // 腿根
  }
  // 布片：投影到表面的格子布
  const cloth = (c, ux, uy, w, h, cols, bone = weights) => {
    const N = 12, ps = [], id = [], cc = [], rot = V(...ux), ry = V(...uy);
    const at = (i, j, off) => { const a = i / N - 0.5, b = j / N - 0.5, r = 1 - 0.10 * (abs(a * b) * 4) ** 2, q = V(...c).addScaledVector(rot, a * w * r).addScaledVector(ry, b * h * r); project(q, off); return q; };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const o = ps.length / 3; for (const [di, dj] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const e = i + di === 0 || i + di === N || j + dj === 0 || j + dj === N; at(i + di, j + dj, e ? 0.004 : 0.013).toArray(ps, ps.length); }
      id.push(o, o + 1, o + 2, o, o + 2, o + 3); const k = (i % 4 < 2 ? 1 : 0) + (j % 4 < 2 ? 1 : 0); for (let q = 0; q < 4; q++) cc.push(cols[k]);
    }
    const ge = geoFrom(ps, id); const nn = ge.attributes.normal; for (let i = 0; i < nn.count; i++) { p.fromArray(ps, i * 3); grad(p, g).toArray(nn.array, i * 3); }
    let k = 0; H.add(ge, bone, () => cc[k++], SURF.cloth);
    const b = [at(0, 0, 0), at(N, 0, 0), at(N, N, 0), at(0, N, 0)];
    for (let e = 0; e < 4; e++) for (let i = 0; i < 5; i++) { const m = b[e].clone().lerp(b[(e + 1) % 4], (i + 0.5) / 5), ctr = V(...c), d = ctr.sub(m).normalize().multiplyScalar(0.014); project(m, 0.004); stitch(m.clone().sub(d), m.clone().add(d), COL.redThread, 0.0046); }
  };
  cloth([-0.045, 0.44, 0.2], [0.98, 0.17, 0], [-0.17, 0.98, 0], 0.125, 0.12, [col('#e9dcc0'), col('#7fa0a8'), col('#2f6470')]);
  cloth([-0.095, 0.515, -0.13], [-0.95, 0.12, -0.25], [0.12, 0.98, 0], 0.085, 0.085, [col('#d9b45a'), col('#c79a3f'), col('#a87a2a')]);

  // 肩带、腰带：在躯干外绕一圈
  const loop = (c, e1, e2, off, N = 44) => { const a = []; for (let i = 0; i < N; i++) { const t = (i / N) * TAU, d = V().addScaledVector(e1, cos(t)).addScaledVector(e2, sin(t)); let r = 0.4; for (let k = 0; k < 24; k++) r -= torso(c.x + d.x * r, c.y + d.y * r, c.z + d.z * r) * 0.8; a.push(c.clone().addScaledVector(d, r + off)); } return a; };
  const band = (pts, w, c, wt, open = 0) => { // 扁带子
    const ps = [], id = [], N = pts.length, ctr = pts.reduce((a, q) => a.add(q), V()).multiplyScalar(1 / N); const T = V(), O = V(), S = V();
    for (let i = 0; i < N; i++) { T.subVectors(pts[open ? min(i + 1, N - 1) : (i + 1) % N], pts[open ? max(i - 1, 0) : (i + N - 1) % N]).normalize(); O.subVectors(pts[i], ctr); O.addScaledVector(T, -O.dot(T)).normalize(); S.crossVectors(T, O); for (const [a, b] of [[-1, -0.6], [-0.92, 0.5], [0.92, 0.5], [1, -0.6]]) pts[i].clone().addScaledVector(S, a * w / 2).addScaledVector(O, b * 0.012).toArray(ps, ps.length); }
    for (let i = 0; i < N - open; i++) for (let k = 0; k < 3; k++) { const a = i * 4 + k, b = ((i + 1) % N) * 4 + k; id.push(a, a + 1, b, b, a + 1, b + 1); }
    H.add(geoFrom(ps, id), wt, c, SURF.leather);
  };
  const tw = (q) => { const t = sstep(0.42, 0.54, q.y); return [['hips', 1 - t + 1e-3], ['chest', t + 1e-3]]; };
  band(loop(V(0, 0.50, 0), V(0.62, -0.785, 0), V(0, 0, 1), 0.006, 56).filter((q) => q.y > 0.412 - 0.0 * q.x), 0.036, col('#5a2f1a'), tw, 1);
  band(loop(V(0, 0.415, 0), V(1, 0.08, 0).normalize(), V(0, 0, 1), 0.007), 0.032, col('#4a2816'), tw);
  // 带扣
  H.add(place(sweep(curve([[-0.022, -0.02, 0], [0.022, -0.02, 0], [0.022, 0.02, 0], [-0.022, 0.02, 0]], 20, true), [0.005, 0.005], { closed: true, seg: 6 }), [0.075, 0.408, 0.192], [-0.05, 0.35, 0]), 'hips', COL.brass, SURF.brass);
  // 线轴挂在左胯
  const sp = (g0) => place(g0, [0.222, 0.375, 0.055], [0.12, 0, 0.22]);
  const spool = [[0.001, -0.062], [0.05, -0.062], [0.055, -0.057], [0.055, -0.049], [0.030, -0.037]], spT = spool.map(([r, y]) => [r, -y]).reverse();
  H.add(sp(lathe(spool, 22)), 'hips', col('#b98a55'), SURF.wood); H.add(sp(lathe(spT, 22)), 'hips', col('#b98a55'), SURF.wood);
  const wind = []; for (let i = 0; i <= 26; i++) { const t = i / 26; wind.push([0.041 + 0.003 * sin(t * PI) + (i % 2) * 0.0028, lerp(-0.043, 0.043, t)]); }
  H.add(sp(lathe(wind, 20)), 'hips', COL.redThread, SURF.thread);
  // 线从线轴绕到背后的针
  H.add(sweep(curve([[0.255, 0.40, 0.03], [0.262, 0.45, -0.06], [0.20, 0.47, -0.17], [0.10, 0.49, -0.215], [0.02, 0.555, -0.225]], 22), 0.0052, { up, seg: 5 }), tw, COL.redThread, SURF.thread);

  // 针：长锥体 + 扁针眼
  const nq = new THREE.Quaternion().setFromUnitVectors(up, N_DIR.clone().negate()), nm = new THREE.Matrix4().compose(N_C, nq, V(1, 1, 1)), toNeedle = (g0) => g0.applyMatrix4(nm);
  const y0 = -N_LEN * 0.62, y1 = N_LEN * 0.38, prof = [[y0, 0.0008], [y0 + 0.05, 0.0075], [y0 + 0.14, 0.0135], [y0 + 0.3, 0.0155], [y1 - 0.15, 0.0155]].map(([y, r]) => [y, r, r]);
  H.add(toNeedle(loft([...prof, [y1 - 0.13, 0.016, 0.012]], 14)), 'needle', COL.steel, SURF.polished);
  const eye = []; for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU; eye.push(V(cos(a) * 0.0165 * (1 - 0.15 * sin(a)), y1 - 0.07 + sin(a) * 0.062, 0)); }
  H.add(toNeedle(sweep(eye, [0.0075, 0.0095], { closed: true, seg: 8 })), 'needle', COL.steel, SURF.polished);
  // 扎针的皮环 + 针眼里垂下的红线
  for (const t of [0.29, 0.46]) { const c = NEEDLE.a.clone().lerp(NEEDLE.b, t); const ring = curve([[0.024, 0, 0], [0, 0, 0.024], [-0.024, 0, 0], [0, 0, -0.024]], 18, true); H.add(sweep(ring, [0.005, 0.013], { closed: true, up, seg: 6 }).applyMatrix4(new THREE.Matrix4().compose(c, nq, V(1, 1, 1))), 'chest', col('#5a2f1a'), SURF.leather); H.add(sweep([c, c.clone().add(V(0, -0.012, 0.09))], 0.012, { up, seg: 6 }), 'chest', col('#5a2f1a'), SURF.leather); }
  const tq = ['th0', 'th1', 'th2', 'th3'].map((k) => V(...BUBU_RIG.defs[k][0])); const tEnd = V(-0.352, 0.58, -0.352);
  const thP = curve([tq[0].clone().add(V(0.012, -0.035, 0.03)), tq[0].clone().add(V(0.0, -0.045, -0.02)), tq[1], tq[2], tq[3], tEnd], 26);
  H.add(sweep(thP, 0.0058, { up: V(1, 0, 0), seg: 5 }), (q) => { const y = q.y; const s = [1.0, 0.90, 0.79, 0.68]; for (let i = 0; i < 3; i++) if (y > s[i + 1]) { const t = clamp((s[i] - y) / (s[i] - s[i + 1])); return [['th' + i, 1 - t + 1e-4], ['th' + (i + 1), t + 1e-4]]; } return [['th3', 1]]; }, COL.redThread, SURF.thread);

  // 纽扣眼：凹面、四孔、十字线
  for (const s of [1, -1]) {
    const S = s > 0 ? 'L' : 'R', c = V(0.112 * s, 0.845, 0.2); const nn = project(c, 0.0); nn.x *= 1.0; nn.z += 0.5; nn.normalize();
    const B = lathe([[0.050, -0.012], [0.055, -0.004], [0.056, 0.006], [0.052, 0.014], [0.046, 0.0165], [0.041, 0.014], [0.037, 0.0095], [0.02, 0.008], [0.0005, 0.008]].map(([r, y]) => [r * 1.12, y]), 30);
    const put = (g0) => alignY(g0, c.clone().addScaledVector(nn, 0.008), nn);
    H.add(put(B), 'eye' + S, col('#1a0f0c'), SURF.button);
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) H.add(put(place(lathe([[0.0085, 0], [0.0075, 0.0012], [0.0005, 0.0006]], 10), [a * 0.0125, 0.0082, b * 0.0125])), 'eye' + S, col('#000000'), SURF.rubber);
    for (const k of [1, -1]) H.add(put(sweep([V(-0.0125, 0.007, -0.0125 * k), V(-0.006, 0.0125, -0.006 * k), V(0, 0.0145 + k * 0.001, 0), V(0.006, 0.0125, 0.006 * k), V(0.0125, 0.007, 0.0125 * k)], 0.0034, { up, seg: 5 })), 'eye' + S, COL.thread, SURF.thread);
    H.add(put(place(sphere(0.0085, 10, 6), [s * -0.004 - 0.024, 0.0155, -0.026], [0, 0, 0], [1.25, 0.35, 1])), 'eye' + S, col('#ffffff').multiplyScalar(2.2), SURF.button);
    // 眉毛
    const br = [-1, -0.5, 0, 0.5, 1].map((t) => { const q = V((0.112 + t * 0.040) * s, 0.932 - t * t * 0.010 - t * 0.006, 0.19); project(q, 0.020); return q; });
    H.add(sweep(br, (t) => 0.005 + 0.0085 * sin(PI * clamp(t, 0.12, 0.88)), { up: V(0, 0, 1), seg: 7 }), 'brow' + S, col('#2c1610'), SURF.cloth);
    // 嘴线、胡须根
    const mo = [[0, 0.727, 0.32], [0.022 * s, 0.716, 0.31], [0.05 * s, 0.717, 0.28], [0.078 * s, 0.735, 0.25]].map((q) => { const v = V(...q); project(v, 0.010); return v; });
    H.add(sweep(curve(mo, 12), 0.0062, { up: V(0, 0, 1), seg: 5 }), 'head', col('#2c1610'), SURF.thread);
  }
  { const v = [[0, 0.768, 0.345], [0, 0.745, 0.333], [0, 0.727, 0.32]].map((q) => { const w = V(...q); project(w, 0.010); return w; }); H.add(sweep(v, 0.0062, { up: V(1, 0, 0), seg: 5 }), 'head', col('#2c1610'), SURF.thread); }
  { const nz = sphere(0.036, 20, 14), a = nz.attributes.position; for (let i = 0; i < a.count; i++) { const y = a.getY(i), k = 1 + y * 9; a.setXYZ(i, a.getX(i) * k * 1.12, y * 0.78, a.getZ(i) * 0.8); } nz.computeVertexNormals(); H.add(place(nz, [0, 0.79, 0.335], [-0.25, 0, 0]), 'head', col('#20110d'), [0, 0.36, 0, 0.8]); }
  return { felt, fur, hard: H.build(), box: 0 };
}

// ═════════════════════════ 铁铁 ═════════════════════════
const EYE = [0.088, 0.955, 0.158];
const TT_RIG = new Rig({
  body: [[0, 0, 0]], hips: [[0, 0.36, 0], 'body'], chest: [[0, 0.46, 0], 'hips'], head: [[0, 0.79, 0], 'chest'],
  ant0: [[0.075, 1.105, -0.01], 'head'], ant1: [[0.075, 1.19, -0.01], 'ant0'],
  eyeL: [EYE, 'head'], eyeR: [[-EYE[0], EYE[1], EYE[2]], 'head'], lidLu: [EYE, 'head'], lidLd: [EYE, 'head'], lidRu: [[-EYE[0], EYE[1], EYE[2]], 'head'], lidRd: [[-EYE[0], EYE[1], EYE[2]], 'head'],
  uaL: [[0.292, 0.665, 0], 'chest'], faL: [[0.338, 0.525, 0], 'uaL'], haL: [[0.348, 0.392, 0], 'faL'], clA: [[0.318, 0.335, 0], 'haL'], clB: [[0.378, 0.335, 0], 'haL'],
  uaR: [[-0.292, 0.665, 0], 'chest'], faR: [[-0.338, 0.525, 0], 'uaR'], haR: [[-0.348, 0.392, 0], 'faR'],
  thL: [[0.118, 0.335, 0], 'hips'], shL: [[0.122, 0.205, 0.008], 'thL'], foL: [[0.125, 0.085, 0], 'shL'],
  thR: [[-0.118, 0.335, 0], 'hips'], shR: [[-0.122, 0.205, 0.008], 'thR'], foR: [[-0.125, 0.085, 0], 'shR'],
  key: [[0, 0.575, -0.19], 'chest'], gauge: [[0, 0.575, 0.2], 'chest'],
});
function buildTietie() {
  const H = new Parts(TT_RIG.index), T = COL.teal, up = V(0, 1, 0);
  const rivet = (p, n, bone, r = 0.0105, c = COL.brass) => H.add(alignY(lathe([[r * 1.25, -0.002], [r * 1.2, 0.002], [r * 0.85, r * 0.55], [r * 0.4, r * 0.8], [0.0003, r * 0.86]], 9), p, n), bone, c, SURF.brass);
  const se = (rx, rz, e, a, y) => { const c = cos(a), s = sin(a); return { p: V(sign(c) * pow(abs(c), 2 / e) * rx, y, sign(s) * pow(abs(s), 2 / e) * rz), n: V(sign(c) * pow(abs(c), 2 - 2 / e) / rx, 0, sign(s) * pow(abs(s), 2 - 2 / e) / rz).normalize() }; };
  // 躯干：一整张卷边铁皮，腰线奶油色印花 + 红线
  const E = 4.6, tb = [
    [0.335, 0.150, 0.105, 3], [0.338, 0.195, 0.140, E], [0.346, 0.214, 0.156, E], [0.362, 0.222, 0.162, E], [0.392, 0.226, 0.165, E], [0.395, 0.234, 0.172, E], [0.408, 0.236, 0.174, E], [0.411, 0.229, 0.168, E],
    [0.430, 0.231, 0.169, E], [0.4305, 0.231, 0.169, E], [0.438, 0.232, 0.170, E], [0.4385, 0.232, 0.170, E], [0.478, 0.236, 0.173, E], [0.4785, 0.236, 0.173, E], [0.486, 0.2365, 0.1735, E], [0.4865, 0.2365, 0.1735, E],
    [0.56, 0.242, 0.178, E], [0.64, 0.244, 0.179, E], [0.69, 0.240, 0.175, E], [0.694, 0.247, 0.182, E], [0.706, 0.248, 0.183, E], [0.710, 0.238, 0.173, E], [0.732, 0.226, 0.161, 4.2], [0.750, 0.200, 0.138, 3.8], [0.760, 0.165, 0.112, 3.2], [0.764, 0.11, 0.09, 2.5], [0.765, 0.0005, 0.0005]];
  H.add(loft(tb, 56), 'chest', (p) => (p.y > 0.4303 && p.y < 0.4382) || (p.y > 0.4783 && p.y < 0.4862) ? COL.red : p.y > 0.4382 && p.y < 0.4783 ? COL.cream : p.y < 0.41 ? COL.tealD : T, SURF.paint);
  for (let i = 0; i < 26; i++) { const { p, n } = se(0.242, 0.177, E, (i / 26) * TAU + 0.12, 0.673); if (abs(p.x) < 0.09 && p.z < 0) continue; rivet(p, n, 'chest', 0.0085); }
  // 髋部
  H.add(loft([[0.30, 0.10, 0.07, 3], [0.303, 0.125, 0.09, 3], [0.315, 0.135, 0.098, 3], [0.345, 0.135, 0.098, 3]], 32), 'hips', COL.iron, SURF.iron);
  // 前面：仪表座、压筋、两颗旋钮、散热缝
  const gz = 0.1775; const front = (g, p, r = 0) => place(g, p, [PI / 2, 0, r]);
  H.add(front(lathe([[0.099, -0.006], [0.099, 0.006], [0.094, 0.017], [0.086, 0.021], [0.079, 0.017], [0.0775, 0.006]], 40), [0, 0.575, gz]), 'chest', COL.brass, SURF.brass);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.5; rivet(V(cos(a) * 0.111, 0.575 + sin(a) * 0.098, 0.1785), V(0, 0, 1), 'chest', 0.007); }
  H.add(place(sweep([V(0, -0.012, 0), V(0, 0.02, 0), V(0, 0.058, 0)], (t) => [lerp(0.007, 0.0018, t), 0.003], { seg: 6 }), [0, 0.575, gz + 0.011]), 'gauge', COL.red, [0, 0.4, 0, 0.6]);
  H.add(front(lathe([[0.011, 0], [0.011, 0.006], [0.007, 0.010], [0.0005, 0.011]], 14), [0, 0.575, gz + 0.008]), 'chest', COL.brass, SURF.brass);
  for (const x of [-0.165, 0.165]) { H.add(front(lathe([[0.026, -0.004], [0.026, 0.006], [0.020, 0.010], [0.018, 0.024], [0.015, 0.028], [0.0005, 0.029]], 18), [x, 0.525, 0.172]), 'chest', COL.brass, SURF.brass); H.add(place(sweep([V(-0.013, 0, 0), V(0.013, 0, 0)], 0.0028, { seg: 5 }), [x, 0.525, 0.201], [0, 0, x * 4]), 'chest', COL.rubber, SURF.rubber); }
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) H.add(sweep([V(s * 0.145, 0.60 + i * 0.019, 0.177), V(s * 0.195, 0.60 + i * 0.019, 0.172)], [0.0045, 0.004], { seg: 6 }), 'chest', COL.tealD, SURF.paint);
  // 背面：检修板 + 铆钉 + 发条座
  const plate = []; for (let i = 0; i < 44; i++) { const a = (i / 44) * TAU, { p } = se(0.150, 0.096, 5, a, 0); plate.push(p); }
  { const ps = [], id = [], N = 44; for (const [k, z] of [[1, 0], [1, 0.007], [0.965, 0.011], [0.90, 0.011], [0.88, 0.008], [0.0001, 0.008]]) for (const q of plate) ps.push(q.x * k, 0.582 + q.z * k, -0.1735 - z); for (let j = 0; j < 5; j++) for (let i = 0; i < N; i++) { const a = j * N + i, b = j * N + (i + 1) % N; id.push(a, a + N, b, b, a + N, b + N); } H.add(geoFrom(ps, id), 'chest', col('#1a8f88'), SURF.paint); }
  for (const [x, y] of [[-0.128, 0.076], [0.128, 0.076], [-0.128, -0.076], [0.128, -0.076], [0, 0.080], [0, -0.080]]) rivet(V(x, 0.582 + y, -0.1845), V(0, 0, -1), 'chest', 0.009);
  const back = (g, z) => place(g, [0, 0.575, z], [-PI / 2, 0, 0]);
  H.add(back(lathe([[0.060, 0], [0.060, 0.010], [0.054, 0.016], [0.040, 0.018], [0.036, 0.030], [0.028, 0.034], [0.0005, 0.034]], 28), -0.18), 'chest', COL.brass, SURF.brass);
  H.add(back(lathe([[0.019, 0], [0.019, 0.075], [0.027, 0.080], [0.027, 0.125], [0.022, 0.131], [0.0005, 0.133]], 20), -0.2), 'key', COL.brass, SURF.brass);
  { const sh = new THREE.Shape(); for (let i = 0; i <= 60; i++) { const a = (i / 60) * TAU, x = 0.212 * cos(a), y = 0.182 * sin(a) * (0.22 + 0.92 * cos(a) ** 2); i ? sh.lineTo(x, y) : sh.moveTo(x, y); } for (const s of [1, -1]) { const h = new THREE.Path(); h.absellipse(s * 0.125, 0, 0.046, 0.048, 0, TAU, true); sh.holes.push(h); } const k = new THREE.ExtrudeGeometry(sh, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.008, bevelSegments: 3, curveSegments: 20 }); k.deleteAttribute('uv'); H.add(place(k, [0, 0.575, -0.311]), 'key', COL.brass, SURF.brass); }
  // 颈：黄铜波纹管
  { const r = []; for (let i = 0; i <= 14; i++) r.push([0.070 + (i % 2) * 0.012, 0.752 + i * 0.0042]); H.add(lathe(r, 24), 'head', COL.brass, SURF.brass); }
  // 头：罐头形，顶盖卷边
  const hE = 3.6, hd = [[0.800, 0.09, 0.08, 3], [0.802, 0.150, 0.124, hE], [0.808, 0.168, 0.140, hE], [0.822, 0.178, 0.149, hE], [0.90, 0.186, 0.156, hE], [1.0, 0.186, 0.156, hE], [1.032, 0.183, 0.153, hE], [1.035, 0.192, 0.162, hE], [1.046, 0.193, 0.163, hE], [1.050, 0.183, 0.153, hE], [1.072, 0.166, 0.138, 3.2], [1.092, 0.128, 0.106, 2.8], [1.104, 0.075, 0.062, 2.4], [1.107, 0.0005, 0.0005]];
  H.add(loft(hd, 48), 'head', (p) => (p.y > 1.049 ? COL.cream : T), SURF.paint);
  for (let i = 0; i < 18; i++) { const { p, n } = se(0.187, 0.157, hE, (i / 18) * TAU + 0.17, 1.016); if (p.z > 0.12 && abs(p.x) < 0.15) continue; rivet(p, n, 'head', 0.0075); }
  // 嘴：凹槽 + 黄铜格栅
  { const o = []; for (let i = 0; i < 28; i++) { const { p } = se(0.078, 0.027, 4, (i / 28) * TAU, 0); o.push(V(p.x, 0.858 + p.z, 0.1525)); } H.add(sweep(o, [0.007, 0.007], { closed: true, seg: 6 }), 'head', COL.brass, SURF.brass); const c = place(loft([[0, 0.075, 0.025, 4], [0.003, 0.074, 0.024, 4]], 28), [0, 0.858, 0.1515], [PI / 2, 0, 0]); H.add(c, 'head', col('#0a0808'), SURF.rubber); for (let i = -3; i <= 3; i++) H.add(sweep([V(i * 0.0205, 0.836, 0.1555), V(i * 0.0205, 0.880, 0.1555)], 0.0038, { seg: 6 }), 'head', COL.brass, SURF.brass); }
  for (const s of [1, -1]) {
    const S = s > 0 ? 'L' : 'R', m = (x, y, z) => V(x * s, y, z), side = (g, p) => place(g, [p[0] * s, p[1], p[2]], [0, 0, -s * PI / 2]);
    // 耳侧旋钮
    H.add(side(lathe([[0.058, -0.004], [0.058, 0.008], [0.050, 0.016], [0.036, 0.018], [0.034, 0.030], [0.026, 0.035], [0.0005, 0.036]], 24), [0.183, 0.935, 0]), 'head', COL.brass, SURF.brass);
    // 眼眶、眼皮
    H.add(front(lathe([[0.074, -0.014], [0.076, 0.004], [0.073, 0.013], [0.067, 0.016], [0.062, 0.010], [0.060, -0.01]], 30), [EYE[0] * s, EYE[1], 0.152]), 'head', COL.brass, SURF.brass);
    const lid = (dir) => place(sphere(0.0655, 22, 9, 0, TAU, 0, PI * 0.5), [EYE[0] * s, EYE[1], EYE[2]], [dir > 0 ? 0 : PI, 0, 0]);
    H.add(lid(1), 'lid' + S + 'u', T, SURF.paint); H.add(lid(-1), 'lid' + S + 'd', T, SURF.paint);
    // 肩：黄铜球 + 漆面肩罩
    H.add(place(sphere(0.054, 20, 14), [0.270 * s, 0.665, 0]), 'chest', COL.brass, SURF.brass);
    H.add(place(loft([[-0.03, 0.062], [-0.026, 0.069], [-0.016, 0.071], [0.012, 0.066], [0.036, 0.050], [0.052, 0.026], [0.057, 0.0005]].map(([y, r]) => [y, r, r]), 24), [0.300 * s, 0.672, 0], [0, 0, -s * 0.55]), 'ua' + S, T, SURF.paint);
    // 上臂、肘、前臂
    const seg = (a, b, prof, bone, c, sf, n = 20) => { const d = b.clone().sub(a), L = d.length(); H.add(alignY(loft(prof.map(([t, r]) => [t * L, r, r]), n), a, d), bone, c, sf); };
    const sh = m(0.300, 0.655, 0), el = m(0.338, 0.525, 0), wr = m(0.348, 0.392, 0);
    seg(sh, el, [[0, 0.030], [0.2, 0.036], [0.3, 0.037], [0.31, 0.041], [0.40, 0.041], [0.41, 0.037], [0.8, 0.034], [0.95, 0.030]], 'ua' + S, COL.steel, SURF.steel);
    H.add(place(sphere(0.041, 18, 12), el.toArray()), 'fa' + S, COL.brass, SURF.brass);
    for (const z of [1, -1]) H.add(place(lathe([[0.022, 0], [0.022, 0.006], [0.016, 0.011], [0.0005, 0.012]], 6), [el.x, el.y, z * 0.036], [z * PI / 2, 0, 0]), 'fa' + S, COL.steel, SURF.steel);
    seg(el, wr, [[0.12, 0.034], [0.16, 0.043], [0.24, 0.048], [0.60, 0.060], [0.82, 0.066], [0.85, 0.072], [0.95, 0.072], [0.98, 0.066], [1.0, 0.052]], 'fa' + S, T, SURF.paint, 26);
    H.add(place(lathe([[0.034, 0.012], [0.040, 0.004], [0.040, -0.022], [0.032, -0.03], [0.0005, -0.03]].reverse(), 20), wr.toArray()), 'ha' + S, COL.brass, SURF.brass);
    // 腿：髋球、连杆、膝、靴筒、靴子
    const hp = m(0.118, 0.325, 0), kn = m(0.122, 0.205, 0.008), an = m(0.125, 0.085, 0);
    H.add(place(sphere(0.052, 18, 12), hp.toArray()), 'th' + S, COL.brass, SURF.brass);
    seg(hp, kn, [[0, 0.036], [0.3, 0.036], [0.31, 0.042], [0.48, 0.042], [0.5, 0.034], [1, 0.033]], 'th' + S, COL.steel, SURF.steel);
    H.add(place(sphere(0.043, 18, 12), kn.toArray()), 'sh' + S, COL.brass, SURF.brass);
    H.add(place(loft([[0.082, 0.070], [0.10, 0.068], [0.118, 0.060], [0.150, 0.055], [0.172, 0.056], [0.176, 0.062], [0.188, 0.062], [0.192, 0.054], [0.186, 0.044]].map(([y, r]) => [y, r, r * 1.05]), 26), [an.x, 0, 0.002]), 'sh' + S, T, SURF.paint);
    const fx = an.x, foot = (y, w, l, e = 2.8, z = 0.036) => [y, w, l, e, fx, z];
    H.add(loft([foot(0.0, 0.076, 0.126), foot(0.003, 0.084, 0.136), foot(0.022, 0.085, 0.138), foot(0.025, 0.082, 0.134)], 36), 'fo' + S, COL.rubber, SURF.rubber);
    H.add(loft([foot(0.022, 0.078, 0.130), foot(0.030, 0.083, 0.135), foot(0.050, 0.083, 0.134), foot(0.072, 0.080, 0.122, 2.7, 0.030), foot(0.092, 0.073, 0.100, 2.5, 0.016), foot(0.106, 0.062, 0.076, 2.3, 0.004), foot(0.112, 0.045, 0.05, 2, 0)], 36), 'fo' + S, COL.red, [0, 0.40, 0.36, 1]);
    for (const z of [-0.02, 0.04]) for (const q of [1, -1]) rivet(V(fx + q * 0.0835, 0.042, z), V(q, 0.1, 0), 'fo' + S, 0.007);
  }
  // 头顶天线
  H.add(place(lathe([[0.030, 0], [0.030, 0.008], [0.018, 0.014], [0.014, 0.030], [0.0005, 0.032]], 18), [0.075, 1.084, -0.01], [0.0, 0, -0.18]), 'head', COL.brass, SURF.brass);
  { const h = []; for (let i = 0; i <= 90; i++) { const t = i / 90; h.push(V(0.075 + cos(t * TAU * 6) * 0.0105, 1.108 + t * 0.075, -0.01 + sin(t * TAU * 6) * 0.0105)); } H.add(sweep(h, 0.0034, { up, seg: 5 }), (p) => { const t = clamp((p.y - 1.105) / 0.085); return [['ant0', 1 - t + 1e-4], ['ant1', t + 1e-4]]; }, COL.steel, SURF.steel); }
  H.add(sweep([V(0.075, 1.18, -0.01), V(0.075, 1.255, -0.01)], 0.0055, { seg: 7 }), 'ant1', COL.steel, SURF.steel);
  H.add(place(sphere(0.027, 18, 12), [0.075, 1.272, -0.01]), 'ant1', COL.red, [0, 0.35, 0.22, 1]);
  // 右手：马蹄磁铁
  { const wx = -0.348, top = 0.36, R = 0.079, up2 = []; const L = 0.115;
    for (let i = 0; i <= 5; i++) up2.push(V(wx - R, top - R - L + (L * i) / 5 - 0.022, 0)); for (let i = 1; i < 18; i++) { const a = PI - (i / 18) * PI; up2.push(V(wx + cos(a) * R, top - R - 0.022 + sin(a) * R, 0)); } for (let i = 0; i <= 5; i++) up2.push(V(wx + R, top - R - 0.022 - (L * i) / 5, 0));
    H.add(sweep(up2, [0.0335, 0.0385], { e: 4.5, seg: 20, cap: 0.12 }), 'haR', COL.red, [0, 0.36, 0.33, 1]);
    for (const q of [1, -1]) { const x = wx + q * R, y = top - R - 0.022 - L; H.add(sweep([V(x, y - 0.003, 0), V(x, y - 0.052, 0)], [0.0325, 0.0375], { e: 4.5, seg: 20, cap: 0.14 }), 'haR', COL.steel, SURF.steel); }
    H.add(place(loft([[-0.03, 0.044, 0.046, 4], [-0.026, 0.049, 0.050, 4], [0.016, 0.049, 0.050, 4], [0.022, 0.042, 0.043, 4]], 24), [wx, 0.345, 0]), 'haR', COL.brass, SURF.brass); }
  // 左手：小夹钳
  { const wx = 0.348; H.add(place(lathe([[0.0005, -0.026], [0.034, -0.026], [0.042, -0.018], [0.042, 0.010], [0.034, 0.016], [0.0005, 0.016]], 20), [wx, 0.350, 0]), 'haL', COL.steel, SURF.steel);
    for (const q of [1, -1]) { const c = curve([[wx + q * 0.022, 0.342, 0], [wx + q * 0.052, 0.312, 0], [wx + q * 0.055, 0.275, 0], [wx + q * 0.030, 0.240, 0], [wx + q * 0.010, 0.222, 0]], 14); H.add(sweep(c, (t) => [lerp(0.0165, 0.0095, t), lerp(0.027, 0.019, t)], { e: 3.5, seg: 12 }), q < 0 ? 'clA' : 'clB', COL.steel, SURF.steel); rivet(V(wx + q * 0.030, 0.335, 0.027), V(0, 0, 1), q < 0 ? 'clA' : 'clB', 0.012); rivet(V(wx + q * 0.030, 0.335, -0.027), V(0, 0, -1), q < 0 ? 'clA' : 'clB', 0.012); } }
  const hard = H.build();
  // 灯泡、玻璃、贴花
  const G = new Parts(TT_RIG.index), warm = col('#ffd9a0'), amber = col('#ff8a2a');
  for (const s of [1, -1]) G.add(place(sphere(0.0555, 26, 18), [EYE[0] * s, EYE[1], EYE[2]]), s > 0 ? 'eyeL' : 'eyeR', (p, n) => col('#c2410a').lerp(amber, sstep(0.2, 0.75, n.z)).lerp(col('#ffb95e'), sstep(0.8, 1, n.z)).multiplyScalar(0.12 + 0.58 * sstep(0.0, 1, n.z)), SURF.steel);
  for (const s of [1, -1]) { const f = [[-0.026, -0.022], [-0.020, 0.016], [-0.010, -0.008], [0, 0.018], [0.010, -0.008], [0.020, 0.016], [0.026, -0.022]].map(([x, y]) => V(EYE[0] * s + x, EYE[1] + y, EYE[2] + sqrt(0.0572 ** 2 - x * x - y * y))); G.add(sweep(curve(f, 30), 0.0036, { seg: 5 }), s > 0 ? 'eyeL' : 'eyeR', col('#ffe9c0').multiplyScalar(2.6), SURF.steel); }
  const glow = G.build();
  for (const s of [1, -1]) G.add(place(sphere(0.0615, 26, 18), [EYE[0] * s, EYE[1], EYE[2]]), s > 0 ? 'eyeL' : 'eyeR', warm, SURF.steel);
  G.add(front(lathe([[0.079, 0], [0.066, 0.012], [0.04, 0.020], [0.0005, 0.023]], 30), [0, 0.575, gz + 0.013]), 'chest', warm, SURF.steel);
  const glass = G.build();
  const uvq = (g, u0, v0, u1, v1) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, lerp(u0, u1, a.getX(i)), lerp(v0, v1, a.getY(i))); return g; };
  G.add(place(uvq(new THREE.CircleGeometry(0.0785, 36), 0, 0.5, 0.5, 1), [0, 0.575, gz + 0.007]), 'chest', warm, SURF.steel, { uv: true });
  G.add(place(uvq(new THREE.PlaneGeometry(0.17, 0.085), 0.5, 0.75, 1, 1), [0, 0.925, -0.1572], [0, PI, 0]), 'head', warm, SURF.steel, { uv: true });
  G.add(place(uvq(new THREE.PlaneGeometry(0.13, 0.065), 0.5, 0.5, 1, 0.75), [0, 0.459, 0.1735], [-0.08, 0, 0]), 'chest', warm, SURF.steel, { uv: true });
  const decal = G.build();
  return { hard, glow, glass, decal };
}
let decalTex = null;
function getDecal() {
  if (decalTex) return decalTex;
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  g.translate(128, 128); g.fillStyle = '#efe3c2'; g.beginPath(); g.arc(0, 0, 127, 0, TAU); g.fill();
  const gr = g.createRadialGradient(0, 0, 60, 0, 0, 128); gr.addColorStop(0, 'rgba(120,80,30,0)'); gr.addColorStop(1, 'rgba(90,55,20,.55)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 127, 0, TAU); g.fill();
  const A = (t) => -PI / 2 + (t - 0.5) * 4.2;
  g.lineWidth = 14; g.strokeStyle = '#b3261c'; g.beginPath(); g.arc(0, 0, 92, A(0), A(0.25)); g.stroke(); g.strokeStyle = '#2f7a55'; g.beginPath(); g.arc(0, 0, 92, A(0.6), A(1)); g.stroke();
  g.strokeStyle = '#241a12'; for (let i = 0; i <= 20; i++) { const a = A(i / 20), l = i % 5 ? 14 : 26; g.lineWidth = i % 5 ? 3 : 6; g.beginPath(); g.moveTo(cos(a) * 110, sin(a) * 110); g.lineTo(cos(a) * (110 - l), sin(a) * (110 - l)); g.stroke(); }
  g.fillStyle = '#241a12'; g.textAlign = 'center'; g.font = '700 34px "PingFang SC",sans-serif'; g.fillText('发条', 0, 66);
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#efe0b4'; g.font = '900 104px "Arial Black",Impact,sans-serif'; g.textBaseline = 'middle'; g.fillText('No.7', 384, 68);
  g.fillStyle = '#a3231a'; g.font = '900 78px "PingFang SC",sans-serif'; g.fillText('铁 · 铁', 384, 194);
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 420; i++) { g.globalAlpha = Math.random(); g.beginPath(); g.arc(256 + Math.random() * 256, Math.random() * 256, Math.random() ** 3 * 7, 0, TAU); g.fill(); }
  decalTex = new THREE.CanvasTexture(c); decalTex.colorSpace = THREE.SRGBColorSpace; decalTex.anisotropy = 8; return decalTex;
}

// ───────────────────────── 弹簧 ─────────────────────────
class Spring { // ζ=1 为临界阻尼
  constructor(x = 0, w = 14, z = 1) { this.x = x; this.v = 0; this.w = w; this.z = z; this.t = x; }
  step(t, dt, w = this.w) { const n = Math.ceil(dt * 120) || 1, h = dt / n; for (let i = 0; i < n; i++) { this.v += (w * w * (t - this.x) - 2 * this.z * w * this.v) * h; this.x += this.v * h; } return this.x; }
}
// 世界空间弹簧骨链（尾巴、耳朵、天线、线头）
class Chain {
  constructor(bones, tip, { k = 160, drag = 6, grav = 0, maxA = 1, wind = 1.5, inert = 0.5 }) {
    Object.assign(this, { bones, k, drag, grav, maxA, wind, inert });
    this.rest = bones.map((b, i) => (i < bones.length - 1 ? bones[i + 1].userData.bind.clone() : tip.clone())); this.len = this.rest.map((v) => v.length()); this.dir = this.rest.map((v) => v.clone().normalize());
    this.p = bones.map(() => V()); this.o = bones.map(() => V()); this.anim = bones.map(() => new THREE.Quaternion()); this.init = false;
  }
  update(dt, delta, vel, accel) {
    const pq = new THREE.Quaternion(), par = this.bones[0].parent, pos = V(), rd = V(), nx = V(), q = Chain.q, d = V();
    par.getWorldQuaternion(pq); this.bones[0].getWorldPosition(pos);
    const n = max(1, Math.ceil(dt * 90)), h = dt / n;
    for (let i = 0; i < this.bones.length; i++) {
      const b = this.bones[i], wq = q[0].copy(pq).multiply(this.anim[i]); rd.copy(this.dir[i]).applyQuaternion(wq); const L = this.len[i];
      if (!this.init) { this.p[i].copy(pos).addScaledVector(rd, L); this.o[i].copy(this.p[i]); } else { this.p[i].add(delta); this.o[i].add(delta); }
      const p = this.p[i], o = this.o[i], damp = exp(-this.drag * h);
      for (let s = 0; s < n; s++) {
        nx.copy(p).sub(o).multiplyScalar(damp).add(p); d.copy(pos).addScaledVector(rd, L).sub(p); nx.addScaledVector(d, this.k * h * h); nx.addScaledVector(vel, -this.wind * h * h).addScaledVector(accel, -this.inert * h * h); nx.y -= this.grav * h * h;
        d.copy(nx).sub(pos); if (d.lengthSq() < 1e-10) d.copy(rd); d.normalize(); const a = d.angleTo(rd); if (a > this.maxA) { d.lerp(rd, 1 - this.maxA / a).normalize(); }
        o.copy(p); p.copy(pos).addScaledVector(d, L);
      }
      d.copy(p).sub(pos).normalize(); const w2 = q[1].setFromUnitVectors(rd, d).multiply(wq); b.quaternion.copy(q[2].copy(pq).invert().multiply(w2)); pq.copy(w2); pos.copy(p);
    }
    this.init = true;
  }
}
Chain.q = [0, 1, 2].map(() => new THREE.Quaternion());

// 双骨 IK（父骨骼空间求解）
class Limb {
  constructor(a, b, c, pole, isArm = false) {
    this.a = a; this.b = b; this.c = c; this.pole = pole; this.isArm = isArm; this.pv = V(); this.o1 = b.userData.bind.clone(); this.o2 = c.userData.bind.clone(); this.L1 = this.o1.length(); this.L2 = this.o2.length();
    const d0 = this.o1.clone().add(this.o2).normalize(), n0 = d0.clone().cross(this.poleAt(d0)).normalize(); this.i1 = this.basis(this.o1, n0, new THREE.Quaternion()).invert(); this.i2 = this.basis(this.o2, n0, new THREE.Quaternion()).invert(); this.q2 = new THREE.Quaternion();
  }
  // 肘的朝向随手臂方向变化，避开与手臂平行时的翻转
  poleAt(d) { const p = this.pv.copy(this.pole); const f = max(0, d.z), k = max(0, -d.z); if (this.isArm) { p.y += -1.4 * f + k * (0.3 - 1.6 * d.y); p.z += f + k; } else p.y += 1.4 * f - 1.2 * k; return p; }
  // nrm：肢体弯曲平面的法线
  basis(d, nrm, out) { const X = Limb.v[0].copy(d).normalize(), Z = Limb.v[1].copy(nrm).addScaledVector(X, -nrm.dot(X)).normalize(); return out.setFromRotationMatrix(Limb.m.makeBasis(X, Limb.v[2].crossVectors(Z, X), Z)); }
  solve(T, endQ, maxS = 1.22) {
    const S = this.a.position, d = Limb.v[3].subVectors(T, S), D0 = max(d.length(), 0.02), st = clamp(D0 / ((this.L1 + this.L2) * 0.992), 1, maxS), L1 = this.L1 * st, L2 = this.L2 * st, D = min(D0, (L1 + L2) * 0.998);
    d.normalize(); const pv = this.poleAt(d), pp = Limb.v[4].copy(pv).addScaledVector(d, -pv.dot(d)); if (pp.lengthSq() < 1e-6) pp.set(0, 0, 1); pp.normalize();
    const ca = clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1), sa = sqrt(1 - ca * ca), e = Limb.v[5].copy(d).multiplyScalar(ca * L1).addScaledVector(pp, sa * L1), f = Limb.v[6].copy(d).multiplyScalar(D).sub(e);
    const nr = Limb.v[7].crossVectors(d, pp), q1 = this.basis(e, nr, Limb.q[0]).multiply(this.i1); this.a.quaternion.copy(q1); this.basis(f, nr, this.q2).multiply(this.i2);
    this.b.quaternion.copy(Limb.q[1].copy(q1).invert()).multiply(this.q2); this.b.position.copy(this.o1).multiplyScalar(st); this.c.position.copy(this.o2).multiplyScalar(st);
    if (endQ) this.c.quaternion.copy(Limb.q[1].copy(this.q2).invert()).multiply(endQ); else this.c.quaternion.identity();
  }
}
Limb.v = Array.from({ length: 8 }, () => V()); Limb.q = [new THREE.Quaternion(), new THREE.Quaternion()]; Limb.m = new THREE.Matrix4();

// ───────────────────────── 姿势 ─────────────────────────
// h* 髋位移/旋转，c* 胸，H* 头，f* 脚（相对绑定位；p 俯仰），a* 手（相对肩，胸空间，x 向外为正），b* 整体（绕身体中心）
const KEYS = 'hx hy hz hrx hry hrz crx cry crz Hrx Hry Hrz fLx fLy fLz fLp fRx fRy fRz fRp aLx aLy aLz aRx aRy aRz wL wR ear earS tailP tailY tailW lid lidD brow browY clamp needle breath eye bx by bz brx bry brz tX tY tZ'.split(' ');
const REST = {
  bubu: { aLx: 0.145, aLy: -0.215, aLz: 0.05, aRx: 0.145, aRy: -0.215, aRz: 0.05, eye: 1, brow: 0, tX: -0.06, tY: -0.3, tZ: 1 },
  tietie: { aLx: 0.085, aLy: -0.255, aLz: 0.05, aRx: 0.115, aRy: -0.235, aRz: 0.085, eye: 1, clamp: 0.25, tX: -0.04, tY: -0.25, tZ: 1 },
};
const mkPose = (r) => { const o = {}; for (const k of KEYS) o[k] = r?.[k] ?? 0; return o; };
const cp = (a, b) => { for (const k of KEYS) a[k] = b[k]; return a; };
const mix = (a, b, w) => { for (const k of KEYS) a[k] += (b[k] - a[k]) * w; return a; };

const cache = {};
export function createAvatar(kind, { mats } = {}) { // mats 目前不需要：材质自带
  const bubu = kind === 'bubu', rig = bubu ? BUBU_RIG : TT_RIG;
  const C = (cache[kind] ??= { geo: bubu ? buildBubu() : buildTietie(), mat: bubu ? { felt: feltMaterial(false), fur: feltMaterial(true), hard: hardMaterial() } : { hard: hardMaterial(), glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.14, roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, depthWrite: false }), decal: new THREE.MeshStandardMaterial({ map: getDecal(), transparent: true, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }) } });
  const root = new THREE.Group(); root.name = kind;
  const { b, skeleton } = rig.make(root);
  const skin = (g, m, sh = true) => { const s = new THREE.SkinnedMesh(g, m); s.boundingSphere = new THREE.Sphere(V(0, 0.62, 0), 1.6); s.boundingBox = new THREE.Box3(V(-1.4, -0.8, -1.4), V(1.4, 2, 1.4)); s.castShadow = sh; s.receiveShadow = true; root.add(s); s.bind(skeleton, new THREE.Matrix4()); return s; };
  let glowMat = null;
  if (bubu) { skin(C.geo.felt, C.mat.felt); skin(C.geo.fur, C.mat.fur, false); skin(C.geo.hard, C.mat.hard); }
  else { skin(C.geo.hard, C.mat.hard); glowMat = new THREE.MeshBasicMaterial({ vertexColors: true }); skin(C.geo.glow, glowMat, false).receiveShadow = false; skin(C.geo.decal, C.mat.decal, false); skin(C.geo.glass, C.mat.glass, false).renderOrder = 2; }

  // 插槽
  const sock = (bone, p) => { const o = new THREE.Object3D(); o.position.copy(p); bone.add(o); return o; };
  const handDirR = b.haR.userData.bind.clone().normalize(), handDirL = b.haL.userData.bind.clone().normalize();
  if (!bubu) { handDirR.set(0, -1, 0); handDirL.set(0, -1, 0); }
  const GRIP = 0.055, sockets = {
    hand: bubu ? sock(b.haR, handDirR.clone().multiplyScalar(GRIP + N_LEN * 0.62)) : sock(b.haR, V(0, -0.275, 0)),
    back: sock(b.chest, bubu ? V(0, 0.08, -0.25) : V(0, 0.115, -0.32)), head: sock(b.head, V(0, bubu ? 0.40 : 0.33, 0)),
  };
  // 工具挂点：+Z 沿手伸出的方向，+Y 是手向前平举时的上方。铁铁的在磁铁两极之间
  const mount = sock(b.haR, bubu ? handDirR.clone().multiplyScalar(GRIP) : V(0, -0.285, 0)), mountInv = new THREE.Quaternion();
  { const X = V(0, 0, 1).cross(handDirR).normalize(); mount.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, handDirR.clone().cross(X), handDirR)); mountInv.copy(mount.quaternion).invert(); }
  const handPos = sockets.hand.position.clone(); let tool = null;
  sockets.tool = sock(b.haR, handPos); sockets.tool.quaternion.copy(mount.quaternion); // 同一个对象，换工具时只挪位置

  const armL = new Limb(b.uaL, b.faL, b.haL, V(bubu ? 0.55 : 0.4, -0.25, -1).normalize(), true), armR = new Limb(b.uaR, b.faR, b.haR, V(bubu ? -0.55 : -0.4, -0.25, -1).normalize(), true);
  const legL = new Limb(b.thL, b.shL, b.foL, V(0.16, 0, 1).normalize()), legR = new Limb(b.thR, b.shR, b.foR, V(-0.16, 0, 1).normalize());
  const ankL = V(...rig.defs.foL[0]), ankR = V(...rig.defs.foR[0]), hipB = V(...rig.defs.hips[0]);
  const chains = bubu ? {
    tail: new Chain([b.t0, b.t1, b.t2, b.t3, b.t4], V(...TAIL[5]).sub(V(...TAIL[4])), { k: 330, drag: 15, grav: 3, maxA: 0.34, wind: 2.6, inert: 0.4 }),
    earL: new Chain([b.earL2], V(0.05, 0.16, -0.01), { k: 420, drag: 12, grav: 3, maxA: 0.7, wind: 7, inert: 0.8 }), earR: new Chain([b.earR2], V(-0.05, 0.16, -0.01), { k: 420, drag: 12, grav: 3, maxA: 0.7, wind: 7, inert: 0.8 }),
    thr: new Chain([b.th0, b.th1, b.th2, b.th3], V(0, -0.10, 0), { k: 24, drag: 9, grav: 22, maxA: 1.3, wind: 4, inert: 0.35 }),
  } : { ant: new Chain([b.ant0, b.ant1], V(0, 0.09, 0), { k: 950, drag: 8, grav: 0, maxA: 0.5, wind: 5, inert: 1.4 }) };

  // 四肢角速度上限：极端切换时也不会一帧翻面
  const limbs = [armL, armR, legL, legR].flatMap((l) => [l.a, l.b, l.c]).map((o) => ({ o, q: null }));
  const tame = (e, step) => { if (!e.q) e.q = e.o.quaternion.clone(); else { e.q.rotateTowards(e.o.quaternion, step); e.o.quaternion.copy(e.q); } };
  const needleQ = { o: b.needle, q: null };
  const S = { // 状态
    t: Math.random() * 10, ph: 0, sp: new Spring(0, bubu ? 14 : 11), air: new Spring(0, 20), vy: new Spring(0, 18), lean: new Spring(0, bubu ? 9 : 7, bubu ? 0.55 : 0.7), roll: new Spring(0, bubu ? 9 : 7, bubu ? 0.55 : 0.75), sq: new Spring(0, bubu ? 21 : 30, bubu ? 0.34 : 0.42), crouch: new Spring(0, bubu ? 15 : 13, 0.8), dash: new Spring(0, 20), hurt: new Spring(0, 24), hurtT: 0,
    flip: 1, flipDir: 1, prevSpeed: 0, needle: new Spring(0, 24, 0.9), aimX: new Spring(0, 16), aimY: new Spring(0, 16), aimZ: new Spring(1, 16), aimW: new Spring(0, 18), lookX: new Spring(0, bubu ? 9 : 22, bubu ? 0.8 : 0.5), lookY: new Spring(0, bubu ? 9 : 22, bubu ? 0.8 : 0.5), tilt: new Spring(0, bubu ? 8 : 24, bubu ? 0.8 : 0.42),
    gauge: new Spring(0, 14, 0.25), base: null, toolW: new Spring(0, 14), aimD: new Spring(6, 16), swim: new Spring(0, 6), swPh: 0, stT: 9, stZ: new Spring(0, 34), stY: new Spring(0, 34), side: new Spring(bubu ? -1 : 1, 12), sideT: bubu ? -1 : 1, keyA: 0, keyV: new Spring(1, 6), key2: new Spring(0, 9, 0.6), blink: 9, nextBlink: 1.5, emo: new Spring(0, 10), airT: 0, nextFid: 2.2, fid: null, fidT: 0, look: [0, 0, 0], nextLook: 1, rv: [0, 1, 2].map(() => new Spring(0, 22)), prev: V(), hasPrev: false, earKick: 0, wob: 0,
  };
  const ACT = ['glide', 'paddle', 'swim', 'cast', 'hold', 'swing', 'zip', 'celebrate', 'wave', 'wind', 'sit', 'aim', 'dead'], W = {}, AT = {}; for (const a of ACT) { W[a] = new Spring(0, a === 'dead' ? 9 : a === 'sit' ? 10 : a === 'cast' ? 34 : a === 'aim' ? 24 : a === 'glide' ? 13 : a === 'paddle' ? 11 : a === 'swim' ? 10 : bubu ? 17 : 19); AT[a] = 0; }
  const pose = mkPose(REST[kind]), tmp = mkPose(), restP = mkPose(REST[kind]);
  const v1 = V(), v2 = V(), v3 = V(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), e1 = new THREE.Euler(), aimL = V(0, 0, 1), aimC = V(), delta = V(), vel = V(), accel = V(), mInv = new THREE.Matrix4(), I = new THREE.Quaternion(), windV = V(), tD = V(), tP = V(), tq1 = new THREE.Quaternion(), tq2 = new THREE.Quaternion(), tm = new THREE.Matrix4(), tm2 = new THREE.Matrix4(), tq3 = new THREE.Quaternion(), tX = V(), tY = V(), tZ = V(0, 0, 1);
  const mech = (x, k = 2.4) => tanh(k * x) / tanh(k), wave = bubu ? (x) => x : (x) => mech(x); // 铁铁的摆动更顿

  // —— 地面步态 ——
  function locomote(p, sp, t) {
    const run = clamp(sp), w = sstep(0.02, 0.22, sp), r2 = sstep(0.35, 1, sp), v = sp * 6.5, L = lerp(bubu ? 0.30 : 0.26, bubu ? 0.60 : 0.56, run), duty = lerp(bubu ? 0.62 : 0.66, bubu ? 0.30 : 0.34, run);
    S.stepF = (v * duty) / L; const ph = S.ph;
    const foot = (o) => {
      const u = fract(ph + o); let z, y, pt;
      if (u < duty) { const k = u / duty; z = L * (0.5 - k); pt = lerp(-0.38 * (1 - sstep(0, 0.28, k)), 1, 0) + 0.85 * run * sstep(0.62, 1, k); y = 0.055 * run * sstep(0.62, 1, k); }
      else { const k = (u - duty) / (1 - duty), e = k * k * (3 - 2 * k); z = L * (-0.5 + lerp(k, e, 0.75)); pt = lerp(0.85 * run, -0.38, sstep(0.25, 0.95, k)) + 0.5 * r2 * sin(PI * min(1, k * 1.6)) * (k < 0.625 ? 1 : 0); y = 0.055 * run * (1 - k) + lerp(0.05, bubu ? 0.17 : 0.13, run) * pow(sin(PI * k), 0.9); }
      return [z, y, pt];
    };
    const l = foot(0), r = foot(0.5), c1 = cos(TAU * ph), s1 = sin(TAU * (ph - duty / 2)), bob = cos(2 * TAU * (ph - duty / 2));
    p.fLz += l[0] * w; p.fLy += l[1] * w; p.fLp += l[2] * w; p.fRz += r[0] * w; p.fRy += r[1] * w; p.fRp += r[2] * w;
    p.fLx -= 0.035 * run * (bubu ? 1 : 0.2); p.fRx += 0.035 * run * (bubu ? 1 : 0.2);
    p.hy += w * (-0.018 - 0.030 * run - lerp(0.012, bubu ? 0.034 : 0.026, run) * bob); p.hx += w * s1 * lerp(0.022, bubu ? 0.008 : 0.024, run) * -1 * -1;
    const cs = wave(c1), ss = wave(s1);
    p.hry -= w * lerp(0.16, 0.30, run) * cs; p.cry += w * lerp(0.28, bubu ? 0.55 : 0.5, run) * cs; p.hrz -= w * ss * (bubu ? 0.07 : 0.13); p.crz += w * ss * (bubu ? 0.05 : 0.05);
    p.hrx += w * (0.05 + (bubu ? 0.20 : 0.15) * run); p.crx += w * 0.06 * run * (1 + bob); p.Hrx -= w * ((bubu ? 0.20 : 0.15) * run + 0.05 * bob * run); p.Hry -= w * 0.22 * cs; p.Hrz += w * ss * (bubu ? 0.03 : 0.07);
    const A = lerp(0.075, bubu ? 0.20 : 0.15, run);
    p.aLz -= w * cs * A; p.aRz += w * cs * A; p.aLy += w * run * (0.085 + 0.055 * -cs); p.aRy += w * run * (0.085 + 0.055 * cs) * (bubu ? 1 : 0.6); p.aLx += w * run * (bubu ? 0.0 : 0.03) - w * 0.05 * max(0, -cs) * run; p.aRx += w * run * (bubu ? 0 : 0.04) - w * 0.05 * max(0, cs) * run * (bubu ? 1 : 0);
    p.ear -= w * run * 0.35 + w * 0.10 * bob * run; p.tailW += w * 0.14 * s1; p.tailP += w * 0.15 * run; p.lid += 0.12 * run * w; p.brow += (bubu ? 0.22 : 0.15) * run * w;
  }
  function idle(p, t, w) {
    if (w < 0.001) return; const br = sin(t * (bubu ? 2.1 : 1.6));
    p.hy += w * (bubu ? 0.007 * br - 0.012 : -0.006 + 0.004 * mech(br, 3)); p.breath += w * br; p.crx += w * 0.025 * br; p.aLy += w * 0.008 * br; p.aRy += w * 0.008 * br;
    p.hx += w * 0.016 * sin(t * 0.7); p.hrz += w * 0.03 * sin(t * 0.7); p.crz -= w * 0.03 * sin(t * 0.7); p.tailW += w * (0.30 * sin(t * 2.3)); p.tailP += w * 0.06 * br;
    p.fLx += w * 0.016; p.fRx -= w * 0.016; p.fLz += w * 0.012; p.fRz -= w * 0.018;
    if (S.fid) S.fid.f(p, S.fidT, w * sstep(0, 0.25, S.fidT) * sstep(0, 0.35, S.fid.d - S.fidT));
  }
  const FID = bubu ? [
    { d: 0.9, f: (p, t, w) => { const k = pow(max(0, sin(t * 21)), 2); p.earS += w * 0.7 * k; p.Hrz += w * 0.10; } }, // 抖耳朵
    { d: 2.3, f: (p, t, w) => { p.aRx += w * (0.02 - p.aRx); p.aRy += w * (0.20 + 0.02 * sin(t * 13) - p.aRy); p.aRz += w * (-0.17 - p.aRz); p.Hry -= w * 0.55; p.Hrx -= w * 0.05; p.cry -= w * 0.28; p.crx -= w * 0.05; } }, // 摸针
    { d: 1.9, f: (p, t, w) => { p.hy += w * (abs(sin(t * 8)) * 0.03 - 0.02); p.tailW += w * 0.9 * sin(t * 15); p.Hrz += w * 0.12 * sin(t * 8); p.lidD += w * 0.4; } }, // 摇尾巴
    { d: 2.6, f: (p, t, w) => { const u = abs(sin(t * 5.5)); p.fRp -= w * 0.45 * u; p.aLx += w * (0.12 - p.aLx); p.aLy += w * (-0.17 - p.aLy); p.aLz += w * (-0.02 - p.aLz); p.aRx += w * (0.12 - p.aRx); p.aRy += w * (-0.17 - p.aRy); p.aRz += w * (-0.02 - p.aRz); p.brow += w * 0.5; p.Hrz -= w * 0.10; } }, // 叉腰跺脚
  ] : [
    { d: 2.2, f: (p, t, w) => { p.Hrz += w * 0.34 * mech(sin(min(t * 2.4, PI)), 5); p.lid += w * 0.25; } }, // 歪头
    { d: 2.6, f: (p, t, w) => { const k = floor(t * 4) / 4 + sstep(0, 0.35, fract(t * 4)) / 4; S.keyKick = w * 26 * (fract(t * 4) < 0.35 ? 1 : 0); p.hy += w * (k / 2.6) * 0.045; p.cry += w * 0.22 * (fract(t * 2) < 0.5 ? 1 : -1); p.aLx += w * (0.10 - p.aLx); p.aLz += w * (-0.20 - p.aLz); p.aLy += w * (-0.10 - p.aLy); p.lidD += w * 0.5; p.lid += w * 0.25; } }, // 拧自己
    { d: 2.0, f: (p, t, w) => { const k = pow(abs(sin(t * 7)), 6); p.aLx += w * (-0.20 - p.aLx); p.aLy += w * (-0.10 - p.aLy); p.aLz += w * (0.235 - 0.03 * k - p.aLz); p.Hrx += w * 0.42; p.clamp += w * (0.05 - p.clamp); } }, // 敲仪表
    { d: 2.2, f: (p, t, w) => { p.aRy += w * (-0.08 - p.aRy); p.aRz += w * (0.20 - p.aRz); p.aRx += w * (0.06 - p.aRx); p.Hry -= w * 0.5; p.Hrx += w * 0.25; p.lid += w * 0.3; } }, // 看磁铁
  ];
  function airborne(p, vy, t) { // vy：上蹬 → 顶点收腿 → 下落张开
    const up = sstep(1.5, 8, vy), dn = sstep(-1, -9, vy), mid = 1 - max(up, dn), k = sin(t * 17) * dn;
    const m = (a, bb, c) => a * up + bb * mid + c * dn;
    p.fLx = m(-0.03, -0.01, 0.045); p.fRx = -p.fLx; p.fLy = m(0.06, 0.185, 0.07 + 0.03 * k); p.fRy = m(0.02, 0.13, 0.09 - 0.03 * k); p.fLz = m(-0.13, 0.13, 0.10); p.fRz = m(-0.03, -0.09, -0.05); p.fLp = m(1.0, 0.15, -0.25); p.fRp = m(0.75, 0.8, 0.1);
    p.hrx = m(0.05, 0.20, -0.04); p.hry = 0; p.hrz = 0; p.crx = m(-0.10, 0.18, -0.04); p.cry = m(-0.12, 0, 0); p.crz = 0; p.Hrx = m(-0.20, -0.22, 0.24); p.Hry = 0; p.hy = m(0.03, 0, 0.02);
    p.aLx = m(0.13, 0.22, 0.225); p.aLy = m(0.14, -0.05, 0.13 + 0.035 * k); p.aLz = m(0.12, 0.07, -0.02); p.aRx = m(0.17, 0.22, 0.225); p.aRy = m(-0.14, -0.05, 0.13 - 0.035 * k); p.aRz = m(-0.13, 0.07, -0.02);
    if (!bubu) { p.aRy -= 0.05; p.aLx *= 0.85; p.aRx *= 0.85; }
    p.ear = m(-0.5, 0, 0.35); p.tailP = m(-0.45, 0.1, 0.6); p.tailW = 0.1 * k; p.lid = m(0, 0, -0.15); p.brow = m(0.1, -0.1, -0.45); p.browY = dn * 0.012; p.clamp = 0.8 * dn + 0.2;
  }
  const arm = (p, s, x, y, z) => { p['a' + s + 'x'] = x; p['a' + s + 'y'] = y; p['a' + s + 'z'] = z; };
  const still0 = (p) => { p.hx = p.hy = p.hz = p.hrx = p.hry = p.hrz = p.crx = p.cry = p.crz = p.Hrx = p.Hry = p.Hrz = p.bx = p.by = p.bz = p.brx = p.bry = p.brz = p.wR = p.needle = p.browY = p.lidD = p.earS = p.tailY = 0; };
  const actions = {
    cast(p, t) { // 抡一下再甩出
      const wu = sstep(0, 0.10, t) * (1 - sstep(0.10, 0.20, t)), th = sstep(0.10, 0.21, t), rec = th * (1 - sstep(0.2, 0.55, t));
      p.wR = th; p.cry += -0.65 * wu + 0.50 * rec + 0.22 * th; p.hry += -0.2 * wu + 0.15 * rec; p.crx += -0.12 * wu + 0.20 * rec; p.needle = 1; p.brow = 0.5; p.lid = 0.2;
      if (bubu) { if (th < 1) arm(p, 'R', lerp(p.aRx, 0.12, wu), lerp(p.aRy, 0.20, wu), lerp(p.aRz, -0.20, wu)); arm(p, 'L', 0.20, 0.02 - 0.06 * rec, -0.10 * th); p.ear -= 0.4 * th; }
      else { p.hrx -= 0.10 * th; arm(p, 'L', 0.16, -0.06, -0.10 * th + 0.05); p.fLz += 0.07 * th; p.fRz -= 0.07 * th; p.hy -= 0.03 * th; p.clamp = 0.9; }
    },
    hold(p, t) { const n = sin(t * 41) * 0.006 + sin(t * 29) * 0.005; p.wR = 1; p.needle = 1; p.cry += 0.26; p.brow = 0.55; p.lid = 0.28; p.hrx -= bubu ? 0.06 : 0.12; p.crx += n; p.hx += n * 0.6; p.hy -= 0.025; if (bubu) arm(p, 'L', 0.17, 0.05, 0.12); else { arm(p, 'L', -0.06, -0.10, 0.215); p.fLz += 0.06; p.fRz -= 0.07; p.clamp = 0.15; } },
    swing(p, t) { p.wR = 1; p.needle = 1; const s = sin(t * 2.6) * 0.05; p.fLx = -0.02; p.fRx = 0.02; p.fLy = 0.03; p.fRy = 0.07; p.fLz = -0.05 + s; p.fRz = -0.13 + s; p.fLp = 0.7; p.fRp = 1.0; p.hrx = 0.10; p.crx = -0.12; p.cry = 0.12; p.hry = 0; p.Hrx = -0.1; arm(p, 'L', 0.04, 0.26, 0.06); p.ear = -0.4; p.tailP = 0.1; p.brow = 0.3; p.hy = 0; },
    zip(p, t) { p.wR = 1; p.hrx = 0; p.crx = -0.05; p.cry = 0.18; p.hry = 0.1; arm(p, 'L', 0.13, -0.18, -0.15); p.fLy = 0.03; p.fRy = 0.09; p.fLz = -0.08 + 0.02 * sin(t * 23); p.fRz = -0.03 - 0.02 * sin(t * 23); p.fLp = 0.9; p.fRp = 1.0; p.lid = -0.2; p.Hrx = -0.1; p.clamp = 1; p.needle = 1; },
    celebrate(p, t) {
      const f = bubu ? 2.6 : 1.9, u = fract(t * f), h = bubu ? 4 * u * (1 - u) : pow(sin(u * PI), 0.7), s = sin(t * f * PI), a = bubu ? h : mech(h, 3);
      p.by = 0.17 * h * (bubu ? 1 : 0.55); p.fLy = 0.05 * h; p.fRy = 0.05 * h; p.fLx = 0.04; p.fRx = -0.04; p.fLp = p.fRp = 0.6 * h; p.hy = -0.05 * (1 - h); p.hrz = 0.10 * wave(s); p.Hrz = -0.2 * wave(s); p.bry = bubu ? 0.35 * s : 0.5 * mech(s, 4); p.Hrx = -0.15;
      const ox = bubu ? 0.235 : 0.14, oy = bubu ? 0.12 : 0.17; arm(p, 'L', ox + 0.03 * s, oy + 0.09 * a, 0.05); arm(p, 'R', ox - 0.03 * s, oy + 0.09 * a, 0.05); p.ear = 0.2 - 0.5 * h; p.tailW = 0.7 * sin(t * 13); p.tailP = -0.3; p.lidD = bubu ? 0.75 : 0.45; p.brow = -0.35; p.browY = 0.012; p.clamp = 0.5 + 0.5 * sin(t * 14); p.tX = -0.25; p.tY = 1; p.tZ = 0.25;
    },
    wave(p, t) { const o = wave(sin(t * 11)), s = bubu && !tool ? 'R' : 'L'; arm(p, s, (bubu ? 0.235 : 0.17) + 0.05 * o, (bubu ? 0.17 : 0.21) - 0.03 * o, 0.06); p.Hrz = (bubu ? 0.16 : -0.16); p.crz = bubu ? 0.08 : -0.08; p.lidD = bubu ? 0.6 : 0.4; p.brow = -0.3; p.browY = 0.012; p.tailW = 0.5 * sin(t * 9); p.clamp = 0.5 + 0.5 * mech(sin(t * 11), 4); p.hy -= 0.01; },
    wind(p, t) { const a = bubu ? t * 6.5 : (floor(t * 1.4) + sstep(0, 0.7, fract(t * 1.4))) * TAU * 0.75, x = cos(a) * 0.085, y = sin(a) * 0.085; arm(p, 'L', -0.075 + x, -0.06 + y, 0.215); arm(p, 'R', -0.075 - x, -0.06 - y, 0.215); p.crx = 0.16 - 0.10 * sin(a); p.hrx = 0.05; p.crz = 0.10 * cos(a); p.hy = -0.035 - 0.022 * sin(a); p.Hrx = 0.10; p.fLx = 0.045; p.fRx = -0.045; p.fLz = 0.04; p.fRz = -0.05; p.lid = 0.45; p.lidD = 0.3; p.brow = 0.6; p.tailW = 0.2 * sin(a); p.tX = -0.7; p.tY = 0.6; p.tZ = 0.3; },
    sit(p, t) { const br = sin(t * 1.9), k = sin(t * 3.1); p.hy = bubu ? -0.225 : -0.205; p.hz = -0.06; p.hrx = -0.10; p.crx = 0.06 + 0.02 * br; p.fLx = 0.045; p.fRx = -0.045; p.fLy = p.fRy = 0.02; p.fLz = 0.24; p.fRz = 0.25; p.fLp = -0.95 + 0.14 * k; p.fRp = -0.95 - 0.14 * k; p.Hrx = 0.02 - 0.03 * br; p.Hrz = 0.05 * sin(t * 1.1); arm(p, 'L', 0.12, bubu ? -0.17 : -0.19, 0.10); arm(p, 'R', 0.12, bubu ? -0.17 : -0.15, 0.10); p.tailP = 0.65; p.tailW = 0.25 * sin(t * 1.7); p.hry = p.cry = p.hrz = p.crz = 0; p.tY = 0.15; },
    aim(p, t) { // 只动上半身，腿照常走
      const st = 1 - sstep(0.05, 0.4, S.sp.x), n = sin(t * 37) * 0.004; p.wR = 1; p.crx += n; p.Hrx -= 0.02; p.lid = 0.22; p.brow = 0.45; p.clamp = 0.15;
      if (bubu) { p.cry += 0.22; p.crx += 0.05; p.aLx += st * (0.19 - p.aLx); p.aLy += st * (-0.10 - p.aLy); p.aLz += st * (-0.09 - p.aLz); p.ear -= 0.25; p.tailP += 0.25; } // 侧身、另一只手往后甩开保持平衡
      else { p.cry += 0.16; p.crx -= 0.04; arm(p, 'L', -0.07, -0.11, 0.205); p.lid = 0.32; } // 夹钳托着磁铁臂，端得一本正经
    },
    glide(p, t) { // 吊在伞下：手是支点，身体像钟摆
      still0(p); const v = clamp(S.sp.x), sw = sin(t * (bubu ? 2.3 : 1.5)), k = t * (bubu ? 7.5 : 3.1);
      p.brx = -0.10 + 0.04 * sin(t * 1.9); p.brz = (bubu ? 0.10 : 0.07) * wave(sw); p.by = 0.02; p.hrx = -0.10 + 0.22 * v; p.hrz = -0.10 * sw; p.crx = -0.10; p.crz = 0.04 * sw; p.Hrx = 0.06; p.Hrz = bubu ? 0.10 - 0.06 * sw : -0.05 * sw;
      p.tX = 0.28; p.tY = 1; p.tZ = -0.06; p.earS = 0;
      if (bubu) { // 高兴得两脚乱蹬
        const a = sin(k), c = cos(k); arm(p, 'L', 0.20, 0.35 + 0.01 * sw, 0.05); arm(p, 'R', 0.20, 0.35 - 0.01 * sw, 0.11);
        p.fLx = 0.02; p.fRx = -0.02; p.fLy = 0.045 + 0.035 * c; p.fRy = 0.045 - 0.035 * c; p.fLz = -0.05 - 0.10 * v + 0.10 * a; p.fRz = -0.05 - 0.10 * v - 0.10 * a; p.fLp = 0.75 - 0.35 * a; p.fRp = 0.75 + 0.35 * a;
        p.ear = -0.25 + 0.12 * sin(t * 19); p.tailP = 0.85 + 0.18 * sin(t * 6.1); p.tailW = 0.35 * sin(t * 4.3); p.tailY = 0; p.lid = -0.1; p.lidD = 0.5; p.brow = -0.3; p.browY = 0.012;
      } else { // 紧张：双腿并拢绷直，微微发抖
        const q = sin(t * 31) * 0.006, a = mech(sin(k), 2); arm(p, 'L', 0.03, 0.275, 0.02); arm(p, 'R', 0.05, 0.275, 0.02);
        p.fLx = -0.03 + q; p.fRx = 0.03 + q; p.fLy = 0.025; p.fRy = 0.04; p.fLz = 0.05 - 0.13 * v + 0.05 * a; p.fRz = 0.02 - 0.13 * v + 0.05 * a; p.fLp = 0.55; p.fRp = 0.7; p.hx = q;
        p.lid = -0.15; p.lidD = 0; p.brow = -0.55; p.clamp = 0; p.Hrx = 0.16;
      }
    },
    paddle(p, t) { // 坐着划：o 为桨叶在哪侧（+1 左 −1 右），z 前后、y 起落
      actions.sit(p, t); const o = S.side.x, z = S.stZ.x, y = S.stY.x, br = sin(t * 1.9); p.wR = 0; p.needle = 0;
      p.hrx = -0.06 + 0.10 * z; p.crx = 0.10 + 0.20 * z; p.cry = -o * 0.30 * z; p.crz = o * 0.05 * y; p.Hrx = -0.06 - 0.22 * z; p.Hry = o * 0.24 * z; p.Hrz = 0; p.fLp = p.fRp = -0.95 + 0.12 * z;
      const lo = (o + 1) / 2, put = (s, k) => { // k=1 是下面那只手，k=0 是桨头上那只
        const low = !bubu && s === 'R' ? [0.06, -0.09, 0.14] : [bubu ? 0.115 : 0.05, -0.12, 0.16], top = bubu ? [-0.09, 0.02, 0.21] : s === 'R' ? [-0.09, 0.10, 0.215] : [-0.17, -0.01, 0.18];
        arm(p, s, lerp(top[0], low[0], k), lerp(top[1], low[1], k) + 0.055 * y + 0.006 * br, lerp(top[2], low[2], k) + lerp(0.05, 0.13, k) * z);
      }; put('L', lo); put('R', 1 - lo);
      p.tX = o * 0.75; p.tY = -0.62 + 0.18 * y; p.tZ = 0.12 + 0.55 * z; if (abs(o) < 0.4) p.tY = 0.2;
      p.brow = 0.35 * abs(z); p.lid = 0.15; p.ear = -0.15 - 0.2 * z; p.clamp = 0.1;
    },
    swim(p, t) { // 水面在脚底上方约 0.78；m：0 踩水 1 前进
      still0(p); const m = S.swim.x, ph = S.swPh * TAU, T = lerp(bubu ? 0.12 : 0.05, bubu ? 0.72 : 0.68, m), sT = sin(T), cT = cos(T), rs = sin(ph);
      const wp = (s, x, f, u) => arm(p, s, x, f * sT + u * cT, f * cT - u * sT); // 以水平前方 f、竖直 u 给手的位置
      p.brx = T; p.by = bubu ? lerp(0.105, 0.17, m) : lerp(0.05, 0.13, m); p.Hrx = -T * 0.92 - 0.06 * m;
      if (bubu) { // 狗刨：两爪在下巴前倒腾，尾巴当舵
        const c = cos(ph), sc = sin(ph * 0.5), kL = sin(ph * 1.5), kR = -kL;
        wp('L', lerp(0.17 + 0.05 * sc, 0.0, m), lerp(0.10, 0.17 + 0.10 * c, m), lerp(-0.09 + 0.02 * c, -0.05 - 0.075 * rs, m)); wp('R', lerp(0.17 + 0.05 * sc, 0.0, m), lerp(0.10, 0.17 - 0.10 * c, m), lerp(-0.09 + 0.02 * c, -0.05 + 0.075 * rs, m));
        p.brz = lerp(0.03, 0.07, m) * rs; p.crz = 0.05 * m * rs; p.cry = -0.12 * m * c; p.Hrz = -0.06 * m * rs; p.hy = 0.01 * sin(ph * 2);
        p.fLx = 0.02; p.fRx = -0.02; p.fLy = 0.06 + 0.03 * cos(ph * 1.5); p.fRy = 0.06 - 0.03 * cos(ph * 1.5); p.fLz = 0.02 - 0.05 * m + 0.11 * kL; p.fRz = 0.02 - 0.05 * m + 0.11 * kR; p.fLp = 0.7 + 0.3 * m - 0.4 * kL; p.fRp = 0.7 + 0.3 * m - 0.4 * kR;
        p.ear = -0.30 * m; p.tailP = lerp(0.35, -0.15, m); p.tailW = lerp(0.35, 0.65, m) * sin(ph * 0.75); p.lid = 0.05; p.brow = lerp(-0.1, 0.4, m);
      } else { // 铁皮不太浮：大轮子似的抡胳膊，磁铁那边总往下沉
        const w1 = mech(rs, 2.2), c1 = mech(cos(ph), 1.6), f1 = mech(sin(ph * 2), 3), k = mech(sin(ph * 1.5 + 0.6), 3);
        wp('L', lerp(0.13, 0.05, m), lerp(0.10, 0.10 + 0.17 * c1, m), lerp(0.02 + 0.10 * f1, 0.03 - 0.17 * w1, m)); wp('R', lerp(0.13, 0.07, m), lerp(0.10, 0.10 - 0.17 * c1, m), lerp(0.02 - 0.10 * f1, 0.03 + 0.17 * w1, m));
        p.brz = 0.07 + lerp(0.06 * f1, 0.17 * w1, m); p.bry = 0.10 * m * c1; p.by += 0.018 * f1; p.cry = -0.22 * m * c1; p.Hrz = -0.07 - lerp(0.05 * f1, 0.14 * w1, m); p.Hrx -= 0.05 * abs(f1);
        p.fLx = 0.03; p.fRx = -0.03; p.fLy = 0.05 + 0.04 * k; p.fRy = 0.05 - 0.04 * k; p.fLz = 0.02 + 0.10 * k; p.fRz = 0.02 - 0.10 * k; p.fLp = 0.5 - 0.3 * k; p.fRp = 0.5 + 0.3 * k;
        p.lid = -0.12; p.brow = -0.45; p.clamp = 0.5 + 0.5 * f1;
      }
      if (tool) { wp('R', 0.10, 0.16, (bubu ? 0.10 : 0.20) + 0.01 * rs); p.wR = 1; } p.tX = -0.05; p.tY = sT + 0.22 * cT; p.tZ = cT - 0.22 * sT; // 工具举在水面上
    },
    dead(p, t) { const bn = bubu ? 0 : 0.16 * exp(-t * 5) * abs(sin(t * 15)) * sstep(0.2, 0.3, t); p.brx = -PI / 2 + bn; p.by = bubu ? 0.17 : 0.195; p.bz = 0.42; p.hy = p.hrx = p.crx = 0; p.fLx = 0.06; p.fRx = -0.05; p.fLy = 0.02; p.fRy = 0.06; p.fLz = 0; p.fRz = 0.06; p.fLp = 0.5; p.fRp = 0.4; p.Hry = 0.35; p.Hrz = 0.15; p.Hrx = -0.1; arm(p, 'L', 0.23, 0.02, bubu ? -0.09 : -0.05); arm(p, 'R', bubu ? 0.23 : 0.17, -0.09, bubu ? -0.09 : 0.0); p.ear = -0.3; p.tailP = 0.8; p.lid = 1; p.lidD = 0.35; p.brow = -0.5; p.clamp = 0.9; p.cry = p.hry = p.hrz = p.crz = 0; p.tX = -1; p.tY = -0.25; p.tZ = 0.03; },
  };

  // 让 +Z 指向 d、+Y 尽量朝上的旋转；接近竖直时改用最短弧，避免打转
  const toolQ = (d, out) => {
    out.setFromUnitVectors(tZ, d); const h = d.x * d.x + d.z * d.z; if (h < 0.03) return out;
    tX.set(d.z, 0, -d.x).normalize(); tY.crossVectors(d, tX); return out.slerp(tq3.setFromRotationMatrix(tm2.makeBasis(tX, tY, d)), sstep(0.03, 0.25, h));
  };
  function update(dt, s) {
    dt = min(max(dt, 1e-4), 0.05); const t = (S.t += dt), act = s.action || 'none';
    root.updateWorldMatrix(true, false); v1.setFromMatrixPosition(root.matrixWorld); delta.subVectors(v1, S.prev); if (!S.hasPrev || delta.lengthSq() > 4) { delta.set(0, 0, 0); for (const c of Object.values(chains)) c.init = false; S.hasPrev = true; } S.prev.copy(v1);
    for (let i = 0; i < 3; i++) { const sv = S.rv[i]; sv.step(clamp(delta.getComponent(i) / dt, -16, 16), dt); vel.setComponent(i, sv.x); accel.setComponent(i, clamp(sv.v, -70, 70)); }
    // 平滑输入
    const sp = S.sp.step(s.speed || 0, dt), acc = clamp(((s.speed || 0) - sp) * 1.0, -1, 1);
    const airT = s.grounded ? 0 : 1; S.airT = airT ? S.airT + dt : 0; const air = clamp(S.air.step(airT && (S.airT > 0.07 || abs(s.vy) > 3) ? 1 : 0, dt)), vy = S.vy.step(s.vy || 0, dt), dash = S.dash.step(s.dash ? 1 : 0, dt);
    const moving = act === 'none' || act === 'cast' || act === 'hold' || act === 'wave' || act === 'aim';
    // 在水里 / 船上 / 伞下招手、甩手、瞄准：下半身保持原来的动作，只叠加手
    if (act !== 'wave' && act !== 'cast' && act !== 'hold' && act !== 'aim') S.base = act === 'swim' || act === 'glide' || act === 'paddle' ? act : null;
    else if (S.base && (S.base === 'paddle' ? sp > 0.15 : s.grounded || abs(s.vy) > (S.base === 'swim' ? 4.5 : 10))) S.base = null;
    const tw = clamp(S.toolW.step(tool ? 1 : 0, dt)), sm = clamp(S.swim.step(S.base === 'swim' ? sstep(0.06, 0.32, s.speed || 0) : 0, dt)); S.swPh = fract((S.swPh + dt * (bubu ? lerp(1.0, 1.9, sm) : lerp(1.3, 1.05, sm))) / 4) * 4;
    { const u = (S.stT += dt) / 0.45, on = u < 1; S.side.step(S.sideT, dt); // 划桨：前伸 → 下压 → 后拉 → 回位
      S.stZ.step(on ? (u < 0.42 ? 1 : u < 0.80 ? -0.9 : 0) : 0, dt); S.stY.step(on ? (u < 0.24 ? 0.8 : u < 0.70 ? -1 : 0.6) : 0, dt); }
    S.lean.step(moving && s.grounded ? acc * 0.55 : 0, dt); S.roll.step(clamp(-(s.yawRate || 0) * 0.055 * (0.35 + sp), -0.38, 0.38), dt);
    S.sq.step(0, dt); S.crouch.step(0, dt); if (s.hurt && S.hurtT <= 0) { S.sq.v -= 3; } S.hurtT = s.hurt ? 1 : 0; const hurt = S.hurt.step(s.hurt ? 1 : 0, dt);
    // 小动作
    const still = act === 'none' && s.grounded && sp < 0.05 && !s.hurt;
    if (S.fid) { S.fidT += dt; if (S.fidT > S.fid.d || !still) { if (!still) S.fidFade = 1; S.fid = null; S.nextFid = 2.5 + Math.random() * 4; } } else if (still) { S.nextFid -= dt; if (S.nextFid <= 0) { S.fid = FID[floor(Math.random() * FID.length)]; if (tool && S.fid === FID[1] && bubu) S.fid = FID[2]; S.fidT = 0; } } else S.nextFid = max(S.nextFid, 1.2);
    S.nextLook -= dt; if (S.nextLook <= 0) { S.nextLook = 0.8 + Math.random() * (bubu ? 1.6 : 2.6); const q = still ? 1 : 0.15; S.look = [(Math.random() - 0.5) * 1.0 * q, (Math.random() - 0.5) * 0.35 * q, (Math.random() - 0.5) * (bubu ? 0.2 : 0.3) * q]; }

    // 基础层
    cp(pose, restP); locomote(pose, sp, t); S.ph = fract(S.ph + (S.stepF || 0) * dt); idle(pose, t, 1 - sstep(0.02, 0.2, sp));
    pose.hrx += S.lean.x * 0.9; pose.Hrx -= S.lean.x * 0.5; pose.hrz += S.roll.x; pose.crz += S.roll.x * 0.4; pose.Hrz -= S.roll.x * 0.7; pose.Hry += clamp((s.yawRate || 0) * 0.06, -0.4, 0.4) * sstep(0, 0.4, sp); pose.tailY -= clamp((s.yawRate || 0) * 0.05, -0.4, 0.4);
    if (air > 0.001) { cp(tmp, pose); airborne(tmp, vy, t); mix(pose, tmp, air); }
    if (dash > 0.001) { cp(tmp, pose); const D = 1; tmp.hrx = 0.62 * D; tmp.crx = 0.05; tmp.Hrx = -0.5; tmp.hy = -0.02; arm(tmp, 'L', 0.16, -0.05, -0.23); arm(tmp, 'R', 0.16, -0.05, -0.23); tmp.fLz = -0.24; tmp.fRz = -0.17; tmp.fLy = 0.10; tmp.fRy = 0.16; tmp.fLp = 1.3; tmp.fRp = 1.3; tmp.ear = -0.9; tmp.tailP = 0.4; tmp.brow = 0.6; tmp.lid = 0.35; tmp.cry = tmp.hry = 0; mix(pose, tmp, dash); }
    if (tw > 0.002) { // 拎着工具：小臂抬起，枪口朝前略低，跑动时少晃
      const k = tw * 0.85, x = bubu ? 0.135 : 0.115; pose.aRx += (x - pose.aRx) * k; pose.aRy += ((bubu ? -0.15 : -0.165) - pose.aRy) * k; pose.aRz += ((bubu ? 0.125 : 0.13) - pose.aRz) * k;
    }
    // 动作层
    for (const a of ACT) { const on = act === a || S.base === a; if (on && !W[a].on) AT[a] = 0; W[a].on = on; AT[a] += dt; const w = clamp(W[a].step(on ? 1 : 0, dt), 0, 1); if (w > 0.002) { cp(tmp, pose); actions[a](tmp, AT[a]); if (hurt > 0.01 && a !== 'dead') tmp.lid = max(tmp.lid, hurt); mix(pose, tmp, w); } }
    if (hurt > 0.002) { const n = hurt * (1 - clamp(W.dead.x)); pose.hrx -= 0.28 * n; pose.crx -= 0.15 * n; pose.Hrz += 0.22 * n * sin(t * 47); pose.hx += 0.022 * n * sin(t * 61); pose.crz += 0.10 * n * sin(t * 53); pose.aLx += 0.06 * n; pose.aRx += 0.06 * n; pose.aLy += 0.16 * n; pose.aRy += 0.16 * n; pose.lid = lerp(pose.lid, 1.1, n); pose.lidD = lerp(pose.lidD, 0.8, n); pose.brow = lerp(pose.brow, -0.6, n); pose.ear -= 0.7 * n; }
    pose.hy += S.crouch.x; pose.aLy -= S.crouch.x * 0.6; pose.aRy -= S.crouch.x * 0.6; pose.crx -= S.crouch.x * 1.6; pose.Hrx += S.crouch.x * 0.8;

    // 整体：挤压拉伸 + 翻滚 + 朝目标倾斜
    const sq = clamp(S.sq.x, -0.42, 0.42), sy = 1 + sq, sx = 1 / sqrt(max(0.5, sy)), dz = 1 + dash * (bubu ? 0.22 : 0.10); b.body.scale.set(sx * (1 - dash * 0.08), sy * (1 - dash * (bubu ? 0.10 : 0.05)), sx * dz);
    let fa = 0; if (S.flip < 1) { S.flip = min(1, S.flip + dt * (act === 'glide' ? 1.8 : 1) / (bubu ? 0.46 : 0.52)); const u = S.flip; fa = TAU * (bubu ? u * u * (3 - 2 * u) * 0.75 + (1 - (1 - u) ** 2) * 0.25 : sstep(0.02, 0.98, u)); const tk = sin(PI * u); pose.fLy += 0.09 * tk; pose.fRy += 0.11 * tk; pose.hrx += 0.30 * tk; pose.crx += 0.35 * tk; pose.Hrx += 0.4 * tk; pose.aLx -= 0.09 * tk; pose.aRx -= 0.09 * tk; pose.aLz += 0.10 * tk; pose.aRz += 0.10 * tk; }
    const cy = bubu ? 0.55 : 0.52, hang = clamp(W.swing.x) + clamp(W.zip.x);
    // 目标方向（先换到根空间）
    const wantAim = act === 'cast' || act === 'hold' || act === 'swing' || act === 'zip' || act === 'aim' || (act === 'swim' && tool && s.aim); if (s.aim) v1.copy(s.aim); else v1.set(0, 0.9, 6).applyMatrix4(root.matrixWorld);
    v1.applyMatrix4(mInv.copy(root.matrixWorld).invert()); v1.y -= 0.65; S.aimD.step(clamp(v1.length(), 1.6, 30), dt); v1.normalize(); if (!wantAim && !s.aim) v1.set(0, 0.1, 1);
    if (S.aimW.x < 0.03) { S.aimX.x = v1.x; S.aimY.x = v1.y; S.aimZ.x = v1.z; } aimL.set(S.aimX.step(v1.x, dt), S.aimY.step(v1.y, dt), S.aimZ.step(v1.z, dt)); if (aimL.lengthSq() < 1e-4) aimL.set(0, 0, 1); aimL.normalize(); const aw = clamp(S.aimW.step(wantAim ? 1 : 0, dt));
    e1.set(pose.brx + fa, pose.bry, pose.brz); q1.setFromEuler(e1);
    if (hang > 0.002) { v2.set(-0.12, 1, 0).normalize(); q2.setFromUnitVectors(v2, aimL); q3.copy(I).slerp(q2, min(1, hang) * (bubu ? 0.86 : 0.80)); q1.premultiply(q3); }
    b.body.quaternion.copy(q1); v2.set(0, -cy, 0).applyQuaternion(q1); b.body.position.set(v2.x + pose.bx, v2.y + cy * 1 + pose.by - (pose.brx < 0 ? cy * clamp(-pose.brx / (PI / 2)) : 0), v2.z + pose.bz);

    // 躯干
    b.hips.position.set(hipB.x + pose.hx, hipB.y + pose.hy, hipB.z + pose.hz); b.hips.quaternion.setFromEuler(e1.set(pose.hrx, pose.hry, pose.hrz));
    const ay = clamp(W.aim.x) * clamp(Math.atan2(aimL.x, max(0.15, aimL.z)), -1.1, 1.1) * 0.35; pose.cry += ay; pose.Hry -= ay * 0.8; // 上身朝目标拧一点
    b.chest.quaternion.setFromEuler(e1.set(pose.crx, pose.cry, pose.crz)); const br = pose.breath * (bubu ? 0.014 : 0.003); b.chest.scale.set(1 + br, 1 + br * 0.4, 1 + br * 1.4);
    const free = still ? 1 : 0.35, lw = 1 - clamp(W.dead.x); if (wantAim || (s.aim && still)) { v3.copy(aimL).applyQuaternion(q2.copy(q1).invert()); S.lookX.step(clamp(Math.atan2(v3.x, max(0.05, v3.z)), -0.9, 0.9) * 0.75, dt); S.lookY.step(clamp(-Math.asin(clamp(v3.y, -1, 1)), -0.7, 0.5) * 0.7, dt); } else { S.lookX.step(S.look[0] * free, dt); S.lookY.step(S.look[1] * free, dt); } S.tilt.step(S.look[2] * free, dt);
    b.head.quaternion.setFromEuler(e1.set(pose.Hrx + S.lookY.x * lw, pose.Hry + S.lookX.x * lw, pose.Hrz + S.tilt.x * lw, 'YXZ')); e1.order = 'XYZ';

    // 腿：脚目标在 body 空间，换到髋空间
    q2.copy(b.hips.quaternion).invert();
    for (const [L, ank, x, y, z, pt, sd] of [[legL, ankL, pose.fLx, pose.fLy, pose.fLz, pose.fLp, 1], [legR, ankR, pose.fRx, pose.fRy, pose.fRz, pose.fRp, -1]]) {
      v1.set(ank.x + x, ank.y + y + 0.05 * max(0, sin(pt)) * (s.grounded ? 1 : 0), ank.z + z).sub(b.hips.position).applyQuaternion(q2); { const top = L.a.position.y - max(0, 0.10 - 0.6 * hypot(v1.x - L.a.position.x, v1.z - L.a.position.z)); if (v1.y > top) v1.y = top + 0.03 * tanh((v1.y - top) / 0.08); } q3.setFromEuler(e1.set(pt, sd * 0.10, 0)).premultiply(q2); L.solve(v1, q3, 1.28);
    }
    // 手臂：瞄准时伸向目标
    b.body.updateWorldMatrix(false, false); b.hips.updateWorldMatrix(false, false); b.chest.updateWorldMatrix(false, false);
    const chQ = q2.copy(q1).multiply(b.hips.quaternion).multiply(b.chest.quaternion); aimC.copy(aimL).applyQuaternion(q3.copy(chQ).invert());
    const wr = clamp(pose.wR) * aw, reach = (armR.L1 + armR.L2) * 0.97; v1.set(-pose.aRx, pose.aRy, pose.aRz); v2.copy(aimC).multiplyScalar(reach); { const u = max(0, aimC.y); v2.x -= bubu ? 0.11 + 0.12 * u : 0.12; v2.z += 0.04 * u; v2.y -= 0.03 * u; } /* 手往外让，背后也看得见 */ v1.lerp(v2, wr * (1 - 0.85 * clamp(W.swim.x) * (act === 'swim' ? 1 : 0))).add(b.uaR.position); const maxS = 1.12 + (bubu ? 0.30 : 0.10) * clamp(W.glide.x); armR.solve(v1, null, maxS); /* 吊着时胳膊抻长一点 */
    v2.set(pose.aLx, pose.aLy, pose.aLz).add(b.uaL.position); armL.solve(v2, null, maxS);
    if (tw > 0.001) { // 有工具：手腕按「朝向 + 上方」摆，不绕枪管歪
      const cur = Limb.q[0].copy(armR.q2); tq2.copy(chQ).invert();
      tD.set(pose.tX, pose.tY, pose.tZ).normalize();
      const pw = clamp(W.paddle.x) * sstep(0.3, 0.8, abs(S.side.x)); if (pw > 0.001) { tP.copy(handDirL).applyQuaternion(armL.q2).multiplyScalar(bubu ? 0.055 : 0.13).add(v2).sub(v1).multiplyScalar(sign(S.side.x)).normalize().applyQuaternion(chQ).applyQuaternion(tq1.copy(q1).invert()); tD.lerp(tP, pw).normalize(); } // 桨杆穿过两只手
      cur.slerp(toolQ(tD, tq1).premultiply(q1).premultiply(tq2).multiply(mountInv), tw);
      if (wr > 0.001) { // 枪口对准目标点本身，而不是和视线平行
        tP.copy(aimL).multiplyScalar(S.aimD.x); tP.y += 0.65; tP.applyMatrix4(root.matrixWorld).applyMatrix4(tm.copy(b.chest.matrixWorld).invert()).sub(v1).normalize().applyQuaternion(chQ);
        cur.slerp(toolQ(tP, tq1).premultiply(tq2).multiply(mountInv), wr);
      }
      b.haR.quaternion.copy(armR.q2).invert().multiply(cur);
    } else if (wr > 0.001) { q3.setFromUnitVectors(handDirR, aimC); v3.set(0, 0, 0); const cur = Limb.q[0].copy(armR.q2); cur.slerp(q3, wr); b.haR.quaternion.copy(armR.q2).invert().multiply(cur); }
    limbs.forEach((e, i) => tame(e, (i < 6 ? 34 : 64) * dt));

    // 表情
    S.blink += dt; S.nextBlink -= dt; if (S.nextBlink <= 0) { S.blink = 0; S.nextBlink = Math.random() < 0.2 ? 0.28 : 2 + Math.random() * 3.5; } const bl = S.blink < 0.16 ? sin((S.blink / 0.16) * PI) : 0, lid = clamp(max(pose.lid, bl), -0.2, 1.1), lidD = clamp(pose.lidD);
    if (bubu) {
      const ey = max(0.12, 1 - 0.86 * clamp(lid * 0.95) - 0.25 * lidD); for (const [E, B, sd] of [[b.eyeL, b.browL, 1], [b.eyeR, b.browR, -1]]) { E.scale.set(1 + (1 - ey) * 0.10, ey, 1); B.rotation.z = sd * pose.brow * 0.75; B.position.copy(B.userData.bind); B.position.y += pose.browY - 0.016 * max(0, pose.brow) - 0.008 * clamp(lid); B.position.z += 0.008 * clamp(lid) + 0.014 * max(0, pose.brow); }
      const fl = pose.earS; b.earL.rotation.set(pose.ear * 0.55, 0, -0.10 * pose.ear - fl * 0.5); b.earR.rotation.set(pose.ear * 0.55, 0, 0.10 * pose.ear - fl * 0.0 + fl * 0.15);
      const A = chains.tail.anim; for (let i = 0; i < 5; i++) A[i].setFromEuler(e1.set((pose.tailP + (i ? 0 : 0.1)) * 0.36, (pose.tailW * (0.45 + i * 0.18) * 0.7 + pose.tailY * 0.4) - (i ? 0 : pose.hry * 0.75), 0));
      root.updateWorldMatrix(false, true); const gl = clamp(W.glide.x); windV.copy(vel); if (gl > 0.001) { windV.x *= 1 - 0.65 * gl; windV.z *= 1 - 0.65 * gl; windV.y -= gl * (6 + 1.6 * sin(t * 9.3) + sin(t * 23)); }
      chains.tail.update(dt, delta, windV, accel); chains.earL.update(dt, delta, windV, accel); chains.earR.update(dt, delta, windV, accel);
      // 针：背上 ↔ 手里
      const nw = S.needle.step(tool ? 0 : clamp(pose.needle), dt), k = clamp(nw); mInv.copy(b.body.matrixWorld).invert();
      v1.set(...N_C.toArray()).sub(V(...rig.defs.chest[0])); b.chest.localToWorld(v1).applyMatrix4(mInv); q1.copy(b.hips.quaternion).multiply(b.chest.quaternion); // 背上（body 空间）
      v2.copy(handDirR).multiplyScalar(GRIP); b.haR.localToWorld(v2).applyMatrix4(mInv); q2.copy(q1).multiply(b.uaR.quaternion).multiply(b.faR.quaternion).multiply(b.haR.quaternion).multiply(q3.setFromUnitVectors(N_DIR, handDirR));
      b.needle.position.copy(v1).lerp(v2, k); b.needle.position.y += 0.16 * sin(PI * k); b.needle.position.z -= 0.10 * sin(PI * k); b.needle.quaternion.copy(q1).slerp(q2, k); tame(needleQ, 40 * dt); b.needle.updateWorldMatrix(false, true); chains.thr.update(dt, delta, windV, accel);
    } else {
      const up = lerp(-0.95, 0.72, lid), lo = lerp(0.95, -0.62, max(lidD, lid * 0.7)), an = pose.brow * 0.42; b.lidLu.rotation.set(up, 0, an); b.lidRu.rotation.set(up, 0, -an); b.lidLd.rotation.set(lo, 0, 0); b.lidRd.rotation.set(lo, 0, 0);
      const c = clamp(pose.clamp, 0, 1.1) * 0.55 - 0.12; b.clA.rotation.z = -c; b.clB.rotation.z = c;
      const dead = clamp(W.dead.x), windy = act === 'wind' || act === 'celebrate' ? 1 : act === 'swim' || act === 'glide' ? 0.6 : 0; S.keyV.step((1.1 + sp * 9 + dash * 14 + windy * 5) * (1 - dead) + (S.fid ? S.keyKick || 0 : 0), dt); S.keyKick = 0; S.keyA -= S.keyV.x * dt; b.key.rotation.z = S.keyA; b.key.position.copy(b.key.userData.bind);
      const g = S.gauge.step((0.22 + 0.62 * clamp(sp) + 0.2 * dash + 0.1 * windy + 0.03 * sin(t * 9)) * (1 - dead) + hurt * 0.4 * sin(t * 40), dt); b.gauge.rotation.z = -(clamp(g, -0.02, 1.05) - 0.5) * 4.2;
      const flick = hurt > 0.05 ? 0.55 + 0.45 * sin(t * 70) : 1, on = lerp(1, 0.04 + 0.12 * (sin(t * 31) > 0.86 ? 1 : 0), sstep(0.3, 1, dead)); glowMat.color.setScalar((2.1 + 0.12 * sin(t * 13) + aw * 0.7) * flick * on);
      root.updateWorldMatrix(false, true); chains.ant.update(dt, delta, vel, accel);
    }
  }
  return {
    root, kind, update,
    land(k = 0.5) { k = clamp(k); S.sq.v -= (bubu ? 5.2 : 4.6) * (0.25 + k * 0.9); S.crouch.v -= (bubu ? 2.6 : 2.9) * (0.2 + k); S.flip = 1; if (!bubu) S.gauge.v += 6 * k; },
    jump(dbl = false) { S.sq.v += bubu ? 5.0 : 4.6; S.crouch.v += 1.0; if (dbl) { S.flip = 0; S.sq.v -= 1.5; } },
    stroke(side) { S.stT = 0; if (side) S.sideT = side === 'R' || side < 0 ? -1 : 1; if (!bubu) S.gauge.v += 3; }, // 划一桨；side 可选：'L'/'R'（桨叶在哪侧，会记住）
    // 工具挂到右手：原点 = 握把，+Z = 朝前。只挂不释放
    setTool(o) {
      if (o === tool) return; if (tool && tool.parent === mount) mount.remove(tool); tool = o || null;
      if (tool) {
        S.toolW.x = 1; S.toolW.v = 0; tool.removeFromParent(); tool.updateWorldMatrix(false, true); const z = new THREE.Box3().setFromObject(tool).max.z, L = Number.isFinite(z) ? clamp(z, 0.2, 1.4) : 0.8;
        const dip = min(0.42, (bubu ? 0.20 : 0.24) / (L + (bubu ? 0.055 : 0.285))); restP.tY = -dip / sqrt(1 - dip * dip); mount.add(tool); // 越长抬得越平，枪口不碰地
        sockets.tool.position.copy(handDirR).multiplyScalar((bubu ? GRIP : 0.285) + 0.6); if (bubu) sockets.hand.position.copy(mount.position);
      } else { sockets.tool.position.copy(handPos); sockets.hand.position.copy(handPos); }
    },
    socket(n) { return sockets[n] || sockets.head; },
  };
}
