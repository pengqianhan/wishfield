// 第三章三个新关共用的布景工具：带染色的合并搭建、阁楼外壳、月光窗、军令条、地面圈、将军的影子。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G as G0 } from './ch3-boss.js';

// 布景里方块很多：自己做的倒角方块，一块只有 44 个三角形（6 面 + 12 条斜边 + 8 个角），法线跟着面走，边缘看着是圆的
const BOX = (() => { // 24 个顶点：角 c（三位符号）× 轴 a；返回按外侧朝向排好的三角形
  const at = (id, h, r) => { const c = (id / 3) | 0, a = id % 3; return [0, 1, 2].map((k) => (c >> k & 1 ? 1 : -1) * (h[k] - (k === a ? 0 : r))); }, H = [1, 1, 1], tris = [];
  const tri = (i, j, k) => { const [p, q, w] = [i, j, k].map((n) => at(n, H, 0.2)), u = q.map((v, n) => v - p[n]), t = w.map((v, n) => v - p[n]), nx = u[1] * t[2] - u[2] * t[1], ny = u[2] * t[0] - u[0] * t[2], nz = u[0] * t[1] - u[1] * t[0]; if (nx * (p[0] + q[0] + w[0]) + ny * (p[1] + q[1] + w[1]) + nz * (p[2] + q[2] + w[2]) > 0) tris.push(i, j, k); else tris.push(i, k, j); };
  const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, d = (a + 2) % 3, C = (sa, sb, sd) => (sa << a) | (sb << b) | (sd << d);
    for (const s of [0, 1]) quad(C(s, 0, 0) * 3 + a, C(s, 1, 0) * 3 + a, C(s, 1, 1) * 3 + a, C(s, 0, 1) * 3 + a);
    for (const sb of [0, 1]) for (const sd of [0, 1]) quad(C(0, sb, sd) * 3 + b, C(1, sb, sd) * 3 + b, C(1, sb, sd) * 3 + d, C(0, sb, sd) * 3 + d); }
  for (let c = 0; c < 8; c++) tri(c * 3, c * 3 + 1, c * 3 + 2);
  return { at, tris };
})();
const bevelBox = (x, y, z, r = 0.06) => {
  const h = [x / 2, y / 2, z / 2], q = Math.min(r, x / 2.1, y / 2.1, z / 2.1) * 0.8, n = BOX.tris.length, P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2);
  BOX.tris.forEach((id, i) => { const a = id % 3, p = BOX.at(id, h, q); P.set(p, i * 3); N[i * 3 + a] = Math.sign(p[a]); U[i * 2] = p[(a + 1) % 3] / h[(a + 1) % 3] / 2 + 0.5; U[i * 2 + 1] = p[(a + 2) % 3] / h[(a + 2) % 3] / 2 + 0.5; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); return g;
};
export const G = { ...G0, box: bevelBox };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const { clamp, lerp, smoothstep, damp } = THREE.MathUtils;
export const TAU = Math.PI * 2, PI = Math.PI;
export const ease = (t) => t * t * (3 - 2 * t);
export const turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
let seed = 7;
export const reseed = (n) => { seed = n; };
export const rnd = (a = 1, b) => { seed = (seed * 16807) % 2147483647; const k = (seed - 1) / 2147483646; return b === undefined ? k * a : a + k * (b - a); };
export const pick = (a) => a[Math.floor(rnd() * a.length)];

export const NIGHT = {
  background: 0x0a1226, fog: [0x0e1a34, 30, 110], hemi: [0x7f9ce0, 0x2c2838, 0.85],
  sun: { color: 0xa9c4ff, intensity: 3.3, dir: [-5, 9, -4] }, exposure: 1.08,
  bloom: { strength: 0.6, threshold: 1 }, dof: { focusRange: 9, strength: 0.62 }, vignette: 0.32, env: 0.42,
};

// 配色表：照片贴图偏橙，用偏冷的底色拉回来（和 ch3 同一套）
const TINT = {
  wallWood: ['woodLight', 0x8f97c4], beamWood: ['woodLight', 0x74749a], floorWood: ['woodLight', 0xa9a4bd], trapWood: ['woodLight', 0xf4eaeb], logSide: ['woodLight', 0xc7bdc2],
  walnut: ['woodLight', 0xb59c98], scrap: ['rust', 0x877e9f], canRust: ['rust', 0xcda4b2], tin: ['steel', 0xbdb5a4], olive: ['paintTeal', 0x767a4a], frameWood: ['plaster', 0xcdfcff],
  rug: ['fabric', 0xff8c66], cloth: ['fabric', 0x5a6fa8], feltBrown: ['felt', 0x7a5232], khaki: ['fabric', 0xb09a6a],
};

const NOCAST = new Set(['wallWood', 'floorWood', 'frameWood', 'paper', 'steelDark', 'glass', 'khaki', 'rubber', 'plaster']);

export function createSet(game, { tint: over = {}, far: FAR = 44, barkSide = false } = {}) {
  const TINTS = { ...TINT, ...over };
  const scene = game.scene, { world, mats } = game;
  const cache = {};
  const M = (name, over) => {
    if (typeof name !== 'string') return name;
    const k = name + (over ? JSON.stringify(over) : ''); if (cache[k]) return cache[k];
    const t = TINTS[name], o = { ...(t ? { color: t[1] } : {}), ...over };
    return (cache[k] = mats.get(t ? t[0] : name, Object.keys(o).length ? o : undefined));
  };
  // 顶点色版本：同一种底材质（各种染色的木头、锈铁……）合成一次绘制
  const tinted = (base) => (cache['v:' + base] ??= mats.get(base, { color: 0xffffff, vertexColors: true }));
  const wuv = (g, s = 0.25) => mats.worldUV(g, s) ?? g;
  const _c = new THREE.Color(), _d = new THREE.Color();

  // 一段布景：add/box/cyl 攒零件，done() 合并。z0 > z1；两人都离得远时整段不画
  const sections = [];
  function sec(z0, z1, far = FAR) {
    const g = new THREE.Group(), map = new Map(); scene.add(g);
    if (z0 !== undefined) sections.push({ g, z0, z1, far });
    const b = {
      g, z0, z1,
      add(mat, geo, pos = [0, 0, 0], rot = [0, 0, 0], scale = 1, { uv = 0.25, tint } = {}) {
        if (uv) wuv(geo, uv);
        const q = geo.index ? geo.toNonIndexed() : geo; for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); q.clearGroups();
        const s = Array.isArray(scale) ? V(...scale) : V(scale, scale, scale);
        q.applyMatrix4(new THREE.Matrix4().compose(V(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), s));
        if (typeof mat === 'string') { // 没指定就给一点随机明暗
          if (tint === undefined) { const v = rnd(0.86, 1.06); _c.setRGB(v, v, v); } else if (typeof tint === 'number' && tint <= 4) _c.setRGB(tint, tint, tint); else _c.set(tint);
          if (TINTS[mat]) _c.multiply(_d.set(TINTS[mat][1]));
          const n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; } q.setAttribute('color', new THREE.BufferAttribute(a, 3));
        }
        const key = typeof mat === 'string' ? (TINTS[mat]?.[0] ?? mat) + (NOCAST.has(mat) ? '~' : '') : mat; if (!map.has(key)) map.set(key, []); map.get(key).push(q); return b;
      },
      col(size, pos, rot, o = {}) { return world.addBox({ pos, size, rot, data: { surface: 'wood', ...o } }); },
      box(mat, size, pos, rot, { solid = true, r = 0.08, uv, tint, ...data } = {}) {
        b.add(mat, r > 0 ? G.box(...size, r) : new THREE.BoxGeometry(...size), pos, rot, 1, { uv, tint });
        if (solid) return world.addBox({ pos, size, rot, data: { surface: surf(mat), ...data } });
      },
      cyl(mat, r, h, pos, { solid = true, seg = 28, r2 = r, uv, tint, rot, ...data } = {}) {
        b.add(mat, G.cyl(r2, r, h, seg), pos, rot, 1, { uv, tint });
        if (solid) return world.addCylinder({ pos, radius: Math.max(r, r2), height: h, rot, data: { surface: surf(mat), ...data } });
      },
      done(cast) { // 默认：大件投影，墙、地板、小金属件不投；true 全投，false 全不投
        const out = []; for (const [key, list] of map) {
          const name = typeof key === 'string' ? key.replace('~', '') : null, m = new THREE.Mesh(mergeGeometries(list, false), name ? tinted(name) : key);
          m.castShadow = name !== 'glass' && (typeof cast === 'boolean' ? cast : !!name && !key.endsWith('~')); m.receiveShadow = !!name; g.add(m); out.push(m);
        }
        map.clear(); return out;
      },
    };
    return b;
  }
  const surf = (m) => (/steel|brass|copper|rust|paint|tin|olive|scrap/i.test(m) ? 'metal' : /paper|cardboard|fabric|felt|leather|cork|rubber|rug|cloth|khaki/i.test(m) ? 'paper' : 'wood');

  // ---------- 动的小件：一次合并成一个 Group ----------
  const pw = V(), props = []; // 零件太远就不画（只藏网格，不碰关卡自己管的 visible）
  function parts(fn, { cast, parent = scene } = {}) { const b = sec(); fn(b); scene.remove(b.g); parent.add(b.g); b.done(cast); const m = b.g.children.slice(), q = { g: b.g, m, on: true, c: V(), r: 0 }; if (m.length) { const bx = new THREE.Box3(); for (const k of m) { k.geometry.computeBoundingBox(); bx.union(k.geometry.boundingBox); } bx.getCenter(q.c); q.r = bx.getSize(pw).length() / 2; } props.push(q); return b.g; }

  // ---------- 实例化散落物 ----------
  const dummy = new THREE.Object3D();
  function scatter(geo, mat, list, { cast = false } = {}) {
    const im = new THREE.InstancedMesh(geo, M(mat), list.length);
    list.forEach((o, i) => { dummy.position.set(...o.p); dummy.rotation.set(...(o.r ?? [0, 0, 0])); dummy.scale.setScalar(o.s ?? 1); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); const c = o.c ?? 0.6 + ((i * 37) % 10) * 0.045; im.setColorAt(i, _c.setRGB(c, c, c)); });
    im.castShadow = cast; im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); return im;
  }

  // ---------- 夜空 ----------
  const skyU = { uT: { value: 0 } };
  function sky(x, y, z, w = 200, h = 100, ry = 0) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ uniforms: skyU, depthWrite: false, fog: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 vUv; uniform float uT; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5); }
        void main(){ vec2 p=vUv*vec2(200.,100.); vec3 c=mix(vec3(.12,.20,.40),vec3(.012,.028,.085),smoothstep(.2,.85,vUv.y));
          vec2 g=floor(p*1.1); c+=step(.984,h(g))*(1.-smoothstep(.0,.45,length(fract(p*1.1)-.5)))*(.6+.4*sin(uT*2.+h(g+3.)*40.))*vec3(1.1,1.2,1.5)*smoothstep(.25,.5,vUv.y);
          float m=length(p-vec2(92.,66.)); c+=vec3(1.7,1.8,2.)*(1.-smoothstep(4.1,4.4,m))+vec3(.2,.27,.42)*exp(-m*.12); gl_FragColor=vec4(c,1.); }` }));
    m.position.set(x, y, z); m.rotation.y = ry; m.renderOrder = -2; scene.add(m); return m;
  }
  // 斜照下来的月光柱
  const shaftM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0.3 }, uC: { value: new THREE.Color(0.42, 0.6, 1.1) } }, vertexShader: 'varying vec2 vUv; varying float vD; void main(){ vUv=uv; vec4 p=modelViewMatrix*vec4(position,1.); vD=smoothstep(2.5,9.,-p.z); gl_Position=projectionMatrix*p; }', fragmentShader: 'varying vec2 vUv; varying float vD; uniform float uA; uniform vec3 uC; void main(){ float a=smoothstep(0.,.3,vUv.x)*(1.-smoothstep(.7,1.,vUv.x))*vUv.y*(1.-smoothstep(.85,1.,vUv.y)); gl_FragColor=vec4(uC*a*uA*vD,1.); }' });
  function shaft(x, y, z, w, l, rot) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), shaftM); m.position.set(x, y, z); m.rotation.set(...rot); m.userData.shaft = true; scene.add(m); sections.push({ g: m, z0: z + 6, z1: z - 6, far: 60 }); return m; }

  // ---------- 阁楼外壳：地板、两侧板墙、斜屋顶、房梁 ----------
  function shell(b, z0, z1, { hw = 15, floor = true, y = 0, wallH = 9, roof = true } = {}) {
    const L = z0 - z1, mid = (z0 + z1) / 2;
    if (floor) {
      const n = Math.round((hw * 2) / 2.5), w = (hw * 2) / n;
      for (let i = 0; i < n; i++) { // 一条条地板，接缝错开，高低差一点点
        const x = -hw + (i + 0.5) * w, cut = z1 + L * rnd(0.25, 0.75), v = rnd(0.72, 1.08), v2 = rnd(0.72, 1.08), d = rnd(0, 0.03);
        b.add('floorWood', new THREE.BoxGeometry(w - 0.09, 0.6, z0 - cut - 0.05), [x, y - 0.3 - d, (z0 + cut) / 2], [0, 0, 0], 1, { uv: 0.12, tint: v });
        b.add('floorWood', new THREE.BoxGeometry(w - 0.09, 0.6, cut - z1 - 0.05), [x, y - 0.3 - rnd(0, 0.03), (cut + z1) / 2], [0, 0, 0], 1, { uv: 0.12, tint: v2 });
        for (const z of [cut + 0.35, cut - 0.35]) for (const q of [-0.7, 0.7]) b.add('steelDark', G.cyl(0.1, 0.1, 0.05, 8), [x + q, y + 0.005, z], [0, 0, 0], 1, { uv: 0 });
      }
      b.add('beamWood', new THREE.BoxGeometry(hw * 2, 0.4, L), [0, y - 0.9, mid], [0, 0, 0], 1, { uv: 0.1, tint: 0.25 });
      world.addBox({ pos: [0, y - 1, mid], size: [hw * 2 + 2, 2, L + 0.02], data: { surface: 'wood' } });
    }
    for (const s of [-1, 1]) {
      const n = Math.max(2, Math.round(L / 6)); // 竖着的墙板
      for (let i = 0; i < n; i++) b.add('wallWood', new THREE.BoxGeometry(0.5, wallH, L / n - 0.1), [s * (hw + 0.25), y + wallH / 2 - 0.4, z0 - (i + 0.5) * L / n], [0, 0, 0], 1, { uv: 0.1, tint: rnd(0.55, 0.85) });
      b.add('beamWood', G.box(0.7, 0.5, L, 0.08), [s * (hw - 0.05), y + 0.25, mid], [0, 0, 0], 1, { uv: 0.12, tint: 0.7 });
      if (roof) {
        const a = 0.72, len = 17; b.add('wallWood', new THREE.BoxGeometry(len, 0.4, L), [s * (hw + 0.2 - Math.cos(a) * len / 2), y + wallH - 0.6 + Math.sin(a) * len / 2, mid], [0, 0, -s * a], 1, { uv: 0.1, tint: 0.5 });
        for (let z = z0 - 3; z > z1; z -= 8) b.add('beamWood', G.box(len, 0.9, 0.8, 0.1), [s * (hw - 0.35 - Math.cos(a) * len / 2), y + wallH - 0.9 + Math.sin(a) * len / 2, z], [0, 0, -s * a], 1, { uv: 0.12, tint: 0.85 }).add('beamWood', G.box(0.9, wallH, 0.8, 0.1), [s * (hw - 0.2), y + wallH / 2, z], [0, 0, 0], 1, { uv: 0.12, tint: 0.85 });
      }
      world.addBox({ pos: [s * (hw + 1), y + 7, mid], size: [2, 14, L], data: { surface: 'wood' } });
    }
  }
  // 山墙大窗（朝 +Z 看得到外面的月亮）
  function gable(b, z, { hw = 15, w = 12, y0 = 5, h = 11, H = 24 } = {}) {
    const side = hw - w / 2 + 0.5;
    for (const s of [-1, 1]) b.add('wallWood', new THREE.BoxGeometry(side, H, 0.6), [s * (w / 2 + side / 2), H / 2 - 0.5, z], [0, 0, 0], 1, { uv: 0.1, tint: 0.6 });
    b.add('wallWood', new THREE.BoxGeometry(w, y0, 0.6), [0, y0 / 2 - 0.3, z], [0, 0, 0], 1, { uv: 0.1, tint: 0.6 }).add('wallWood', new THREE.BoxGeometry(w, H - y0 - h, 0.6), [0, (H + y0 + h) / 2, z], [0, 0, 0], 1, { uv: 0.1, tint: 0.55 });
    for (const x of [-w / 2, 0, w / 2]) b.add('frameWood', G.box(x ? 0.8 : 0.4, h + 0.6, 0.9, 0.08), [x, y0 + h / 2, z]);
    for (const y of [y0, y0 + h / 2, y0 + h]) b.add('frameWood', G.box(w + 0.8, y === y0 + h / 2 ? 0.35 : 0.8, 0.9, 0.08), [0, y, z]);
    return sky(0, y0 + h / 2, z - 40, 130, 65);
  }

  // ---------- 现成小摆设（都用合并搭建） ----------
  const D = {
    crate(b, x, y, z, w, h, d, ry = 0, o = {}) { // 木箱：板条 + 角铁
      b.box(o.mat ?? 'walnut', [w - 0.12, h - 0.06, d - 0.12], [x, y + h / 2, z], [0, ry, 0], { uv: 0.2, ...o });
      const c = Math.cos(ry), s = Math.sin(ry), P = (lx, ly, lz) => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c];
      for (const i of [-1, 1]) for (const j of [-1, 1]) b.add('beamWood', G.box(0.22, h, 0.22, 0.04), P(i * (w / 2 - 0.08), h / 2, j * (d / 2 - 0.08)), [0, ry, 0]);
      for (const ly of [0.14, h - 0.12]) { for (const j of [-1, 1]) b.add('beamWood', G.box(w, 0.24, 0.16, 0.04), P(0, ly, j * (d / 2 - 0.02)), [0, ry, 0]).add('beamWood', G.box(0.16, 0.24, d, 0.04), P(j * (w / 2 - 0.02), ly, 0), [0, ry, 0]); }
      for (const i of [-1, 1]) for (const j of [-1, 1]) b.add('steelDark', G.sph(0.05, 6, 5), P(i * (w / 2 - 0.1), h - 0.12, j * (d / 2 + 0.07)), [0, 0, 0], 1, { uv: 0 });
    },
    spool(b, x, y, z, r, h, color = 'paintRed', o = {}) {
      b.add('woodLight', G.lathe([[0, h], [r, h], [r * 1.06, h * 0.94], [r * 1.06, h * 0.84], [r * 0.7, h * 0.76], [r * 0.7, h * 0.24], [r * 1.06, h * 0.16], [r * 1.06, h * 0.05], [r, 0], [0, 0]], 28), [x, y, z]);
      b.add(color, G.cyl(r * 0.86, r * 0.86, h * 0.52, 24, true), [x, y + h / 2, z], [0, 0, 0], 1, { uv: 1.2 });
      if (o.solid !== false) return world.addCylinder({ pos: [x, y + h / 2, z], radius: r * 1.04, height: h, data: { surface: 'wood', ...o } });
    },
    book(b, x, y, z, w, h, d, ry, color, o = {}) { // 平放：厚 h；竖放时自己换尺寸
      b.box(color, [w, h, d], [x, y + h / 2, z], [0, ry, 0], { r: 0.1, tint: rnd(0.55, 0.9), ...o });
      const c = Math.cos(ry), s = Math.sin(ry); b.add('paper', G.box(w - 0.1, h - 0.3, d - 0.18, 0.02), [x + 0.12 * c, y + h / 2, z - 0.12 * s], [0, ry, 0]);
    },
    pencil(b, a, c, r = 0.22, color = 'paintYellow', o = {}) { // 从 a 到 c 的铅笔，可当栏杆
      const A = V(...a), B = V(...c), d = B.clone().sub(A), L = d.length(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()), e = new THREE.Euler().setFromQuaternion(q), rot = [e.x, e.y, e.z], at = (k) => A.clone().addScaledVector(d, k).toArray();
      b.add(color, G.cyl(r, r, L * 0.86, 6), at(0.5), rot).add('trapWood', G.cyl(r * 0.25, r, L * 0.07, 6), at(0.965), rot).add('brass', G.cyl(r * 1.06, r * 1.06, L * 0.05, 12), at(0.045), rot).add('rug', G.cyl(r, r, L * 0.04, 12), at(0.0), rot);
      if (o.solid !== false) world.addCylinder({ pos: at(0.5), radius: r, height: L, rot, data: { surface: 'wood', ...o } });
    },
    jar(b, x, y, z, r, h, lid = 'brass') { b.add('glass', G.cyl(r, r, h, 24, true), [x, y + h / 2, z], [0, 0, 0], 1, { uv: 0 }).add(lid, G.cyl(r * 1.05, r * 1.05, h * 0.16, 24), [x, y + h * 1.04, z]); },
    can(b, x, y, z, r, h, mat = 'canRust', o = {}) {
      const pts = [[0, h], [r * 0.94, h], [r * 1.03, h], [r * 1.03, h - 0.08]]; for (let i = 0; i <= 8; i++) pts.push([r * (i % 2 ? 1 : 0.96), h - 0.15 - (i / 8) * (h - 0.3)]); pts.push([r * 1.03, 0.08], [r * 1.03, 0], [0, 0]);
      b.add(mat, G.lathe(pts, 30), [x, y, z]); if (o.solid !== false) return world.addCylinder({ pos: [x, y + h / 2, z], radius: r, height: h, data: { surface: 'metal', ...o } });
    },
    // 杂物堆：沿一侧墙边排一溜，挡住空墙
    clutter(b, side, z0, z1, { x = 12.4, solid = true, tall = 1 } = {}) {
      for (let z = z0; z > z1;) {
        const k = rnd(), X = side * (x + rnd(-0.5, 0.6)), t = rnd(0.8, 1.2) * tall;
        if (k < 0.3) { const w = rnd(2.6, 3.6), h = rnd(2, 3.4) * t; D.crate(b, X, 0, z - w / 2, 3, h, w, rnd(-0.12, 0.12), { solid }); if (rnd() < 0.5) D.can(b, X, h, z - w / 2, 0.7, 1.4, pick(['paintRed', 'paintTeal', 'canRust']), { solid: false }); z -= w + rnd(0.3, 0.9); } else if (k < 0.5) { let y = 0; for (let i = 0; i < 3 + rnd(3); i++) { const h = rnd(0.5, 0.95); D.book(b, X + rnd(-0.2, 0.2), y, z - 1.7, 3.2, h, 2.6, rnd(-0.2, 0.2), pick(['paintRed', 'paintTeal', 'leather', 'cloth']), { solid: false }); y += h; } if (solid) b.col([3.3, y, 2.8], [X, y / 2, z - 1.7]); z -= 3.4 + rnd(0.6); } else if (k < 0.64) { D.can(b, X, 0, z - 1.2, 1.1, rnd(2, 2.8) * t, pick(['canRust', 'paintTeal', 'paintRed']), { solid }); z -= 2.6 + rnd(0.5); } else if (k < 0.78) { D.spool(b, X, 0, z - 1.3, 1.1, 1.9 * t, pick(['paintRed', 'paintTeal', 'paintYellow']), { solid }); z -= 2.7 + rnd(0.5); } else if (k < 0.9) { const h = rnd(1.8, 2.8); D.jar(b, X, 0, z - 1.2, 1, h); b.add(pick(['brass', 'copper', 'steel']), G.cyl(0.92, 0.92, h * rnd(0.3, 0.8), 18), [X, h * 0.3, z - 1.2]); if (solid) b.col([2, h, 2], [X, h / 2, z - 1.2]); z -= 2.6; } else { for (let i = 0; i < 4; i++) D.pencil(b, [X + rnd(-0.7, 0.7), 0.1, z - 0.6 - i * 0.55], [side * (x + 2.3), rnd(4, 6.5), z - 0.8 - i * 0.5], 0.2, pick(['paintYellow', 'paintTeal', 'paintRed']), { solid: false }); if (solid) b.col([2.4, 3, 2.6], [X, 1.5, z - 1.4]); z -= 3; }
      }
    },
  };

  // ---------- 地面圈：声音圈、预警圈，全部一次绘制 ----------
  const RN = 26, ringGeo = new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2), aR = new THREE.InstancedBufferAttribute(new Float32Array(RN * 4), 4), aC = new THREE.InstancedBufferAttribute(new Float32Array(RN * 3), 3); ringGeo.setAttribute('aR', aR); ringGeo.setAttribute('aC', aC);
  const rings = new THREE.InstancedMesh(ringGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: skyU,
    vertexShader: 'attribute vec4 aR; attribute vec3 aC; varying vec2 vP; varying vec4 vR; varying vec3 vC; void main(){ vP=position.xz; vR=aR; vC=aC; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vP; varying vec4 vR; varying vec3 vC; uniform float uT; // vR: 半径, 样式, 透明, 进度
      void main(){ float r=length(vP); if(r>1.) discard; float d=r*vR.x, e=vR.x-d, a=0.; float ang=atan(vP.y,vP.x);
        if(vR.y<.5){ a=1.-smoothstep(.06,.22,abs(e-.14)); a+=.16*smoothstep(.2,1.,r)+.3*smoothstep(.75,1.,sin(d*3.2-uT*15.))*smoothstep(.15,.9,r); } // 声音：往外跑的波纹
        else if(vR.y<1.5){ a=(1.-smoothstep(.03,.09,abs(e-.09)))*step(0.,sin(ang*10.+uT*1.5)); } // 安静：细虚线
        else if(vR.y<2.5){ a=(1.-smoothstep(0.,.5,abs(e-.3)))*.9+.12*r; } // 扩散的一圈
        else { a=1.-smoothstep(.04,.12,abs(e-.1))+(1.-smoothstep(vR.w-.05,vR.w,r))*.4+.1; } // 预警：从中心填满
        gl_FragColor=vec4(vC,min(a,1.)*vR.z); }` }), RN);
  rings.frustumCulled = false; rings.renderOrder = 3; scene.add(rings);
  let rn = 0; const zero = new THREE.Matrix4().makeScale(0, 0, 0), rq = new THREE.Quaternion(), rs = V(), rp = V(), rm = new THREE.Matrix4();
  // 每帧重画：kind 0 声音圈 1 安静虚线 2 扩散 3 预警
  function ring(x, y, z, radius, kind, color, alpha = 1, k = 0) {
    if (rn >= RN || radius < 0.05 || alpha < 0.01) return; rs.set(radius, 1, radius); rings.setMatrixAt(rn, rm.compose(rp.set(x, y + 0.045, z), rq, rs)); aR.setXYZW(rn, radius, kind, alpha, k); aC.setXYZ(rn, color[0], color[1], color[2]); rn++;
  }

  // ---------- 军令条 / 台词牌：将军和喇叭的话 ----------
  const el = document.createElement('div'); el.dataset.x3 = '1'; document.querySelectorAll('[data-x3]').forEach((e) => e.remove());
  el.style.cssText = 'position:absolute;left:50%;top:21vh;transform:translate(-50%,-14px) rotate(-1deg);opacity:0;transition:opacity .16s,transform .22s;z-index:40;pointer-events:none;background:#e9dcbc;color:#3a1712;border:2px solid #7d2a1e;outline:1px solid #7d2a1e;outline-offset:-7px;padding:1.3vh 2.4vw 1.4vh;font-size:3.3vh;font-weight:800;letter-spacing:.05em;box-shadow:0 8px 24px rgba(0,0,0,.45);white-space:nowrap';
  (document.getElementById('ui') ?? document.body).append(el); let barkT = 0;
  function bark(text, s = 2.4, pitch = 0.6) { el.textContent = text; const side = barkSide && !game.cut; el.style.left = side ? '89.5vw' : '50%'; el.style.top = game.cut ? '76vh' : side ? '54vh' : '21vh'; el.style.whiteSpace = side ? 'normal' : 'nowrap'; el.style.width = side ? '15vw' : ''; el.style.boxSizing = 'border-box'; el.style.padding = side ? '1.6vh 1.2vw' : '1.3vh 2.4vw 1.4vh'; el.style.textAlign = 'center'; el.style.opacity = 1; el.style.transform = 'translate(-50%,0) rotate(-1deg)'; barkT = s; game.audio.sfx('talk_clock', { pitch }); }
  game.on('finish', () => el.remove());

  // 挂着的旧床单，背后点灯时当幕布；返回材质，改 color 就是开关灯
  function sheet(w, h, x, y, z) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'), r = g.createRadialGradient(256, 140, 20, 256, 140, 290); r.addColorStop(0, '#ffdf9c'); r.addColorStop(0.55, '#d98a44'); r.addColorStop(1, '#4a1f1c'); g.fillStyle = r; g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 26; i++) { g.fillStyle = i % 2 ? 'rgba(255,240,200,.07)' : 'rgba(60,20,10,.09)'; g.fillRect(i * 20 + rnd(-6, 6), 0, rnd(5, 14), 256); } g.fillStyle = 'rgba(90,40,24,.5)'; g.fillRect(60, 176, 54, 48); g.strokeStyle = 'rgba(60,24,14,.6)'; g.setLineDash([7, 5]); g.lineWidth = 2; g.strokeRect(60, 176, 54, 48);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t })); m.position.set(x, y, z); scene.add(m); return m;
  }
  // 将军的影子：一张剪影，投在墙上
  function shadowGeneral(w = 16) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 384; const g = c.getContext('2d'); g.fillStyle = '#000'; g.filter = 'blur(5px)';
    g.beginPath(); g.ellipse(250, 120, 92, 66, 0, PI, 0); g.fill(); g.fillRect(140, 116, 220, 14); g.beginPath(); g.moveTo(244, 60); g.lineTo(250, 8); g.lineTo(256, 60); g.fill(); // 头盔、钉尖
    g.beginPath(); g.moveTo(150, 130); g.lineTo(352, 130); g.lineTo(380, 172); g.lineTo(130, 172); g.fill(); for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(134 + i * 27, 170); g.lineTo(147 + i * 27, 206); g.lineTo(160 + i * 27, 170); g.fill(); } // 牙
    g.fillRect(150, 214, 200, 20); g.lineWidth = 15; g.lineCap = 'round'; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(205, 232 + i * 11); g.lineTo(295, 238 + i * 11); g.stroke(); } // 下颚、弹簧脖子
    g.beginPath(); g.ellipse(250, 312, 128, 66, 0, 0, TAU); g.fill(); for (const s of [-1, 1]) { g.beginPath(); g.ellipse(250 + s * 122, 276, 44, 30, s * 0.5, 0, TAU); g.fill(); g.lineWidth = 24; g.beginPath(); g.moveTo(250 + s * 120, 292); g.lineTo(250 + s * 196, 236); g.lineTo(250 + s * 214, 384); g.stroke(); }
    const t = new THREE.CanvasTexture(c); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.75), new THREE.MeshBasicMaterial({ map: t, color: 0x02040c, transparent: true, opacity: 0, depthWrite: false, fog: false })); m.renderOrder = 2; scene.add(m); return m;
  }

  const upd = game.add({ update(dt, t) {
    skyU.uT.value = t;
    const zs = game.cut ? [game.cut.camera.position.z] : game.shared ? [game.shared.camera.position.z, ...game.players.map((p) => p.pos.z)] : game.players.map((p) => p.pos.z);
    for (const q of props) { pw.copy(q.c).applyMatrix4(q.g.matrixWorld); const on = zs.some((z) => pw.z + q.r > z - FAR - 24 && pw.z - q.r < z + 34); if (on !== q.on) { q.on = on; for (const m of q.m) m.visible = on; } }
    for (const s of sections) { const on = zs.some((z) => z > s.z1 - 16 && z < s.z0 + s.far); if (s.g.visible !== on) s.g.visible = on; }
    if (barkT > 0 && (barkT -= dt) <= 0) { el.style.opacity = 0; el.style.transform = 'translate(-50%,-14px) rotate(-1deg)'; }
  } });
  return { M, tinted, wuv, sec, parts, scatter, sky, shaft, shell, gable, D, ring, bark, shadowGeneral, sheet, skyU, sections, upd, dummy,
    endRings() { for (let i = rn; i < rings.count; i++) rings.setMatrixAt(i, zero); rings.instanceMatrix.needsUpdate = aR.needsUpdate = aC.needsUpdate = true; rings.count = RN; rn = 0; } };
}

// 敌人、喇叭的头像
export const GUARD_SVG = '<svg viewBox="0 0 64 64"><rect x="10" y="38" width="44" height="12" rx="2" fill="#b98a55"/><path d="M12 38l4-8 4 8 4-8 4 8 4-8 4 8 4-8 4 8 4-8 4 8z" class="nw-mouth" fill="#c9cdd2"/><path d="M14 30a18 13 0 0 1 36 0z" fill="#93603a"/><g class="nw-eye"><circle cx="24" cy="25" r="5" fill="#ff4a26"/><circle cx="40" cy="25" r="5" fill="#ff4a26"/></g><path d="M8 18a24 13 0 0 1 48 0z" fill="#6d7146"/><path d="M30 6l2-5 2 5z" fill="#d8ac5a"/></svg>';
