// 第二章《滴答爷爷的肚子》：书架攀爬 → 座钟内部（齿轮、摆锤、对时、钟锤电梯）
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const TAU = Math.PI * 2;
const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const Z = v3(0, 0, 1);
// 固定种子，保证每次布景一样
let seed = 7;
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };

// ---------------------------------------------------------------- 几何工具
// 按每个三角形的朝向投影 UV；木纹（v 方向）顺着最长的边
function boxUV(g, s = 0.25, ox = 0, oy = 0) {
  if (g.index) g = g.toNonIndexed();
  g.computeBoundingBox();
  const size = g.boundingBox.getSize(v3(0, 0, 0)).toArray(), long = size.indexOf(Math.max(...size));
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2), q = [0, 0, 0];
  for (let i = 0; i < p.count; i += 3) {
    const nx = Math.abs(n.getX(i) + n.getX(i + 1) + n.getX(i + 2)), ny = Math.abs(n.getY(i) + n.getY(i + 1) + n.getY(i + 2)), nz = Math.abs(n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2));
    const ax = nx >= ny && nx >= nz ? 0 : ny >= nz ? 1 : 2, r0 = ax === 0 ? 1 : 0, r1 = ax === 2 ? 1 : 2;
    const va = r0 === long ? r0 : r1, ua = va === r0 ? r1 : r0;
    for (let k = i; k < i + 3; k++) {
      q[0] = p.getX(k); q[1] = p.getY(k); q[2] = p.getZ(k);
      uv[k * 2] = q[ua] * s + ox; uv[k * 2 + 1] = q[va] * s + oy;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
const rbox = (w, h, d, r = 0.07) => new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w * 0.45, h * 0.45, d * 0.45));
const cylG = (r, h, seg = 24, r2 = r) => new THREE.CylinderGeometry(r2, r, h, seg);
const lathe = (pts, seg = 48) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg);
const torus = (r, t, a = 10, b = 40) => new THREE.TorusGeometry(r, t, a, b);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _one = v3(1, 1, 1), _col = new THREE.Color();
const quat = (rot) => (rot?.isQuaternion ? rot : _q.setFromEuler(_e.set(...(rot ?? [0, 0, 0]))));

// 木头分深浅：墙和柜体是中性深棕，能走的地面用浅木，一眼看得出路
const WOODS = { wood: ['wood', { color: new THREE.Color(0.85, 1.22, 1.3) }], floor: ['woodLight', { color: new THREE.Color(0.6, 0.53, 0.44) }] };
const matOf = (mats, m) => (typeof m !== 'string' ? m : WOODS[m] ? mats.get(...WOODS[m]) : mats.get(m));
// 同材质的静态几何合成一个网格
class Batch {
  constructor(mats) { this.mats = mats; this.map = new Map(); }
  add(mat, geo, pos = [0, 0, 0], rot = null, color = null, uvs = 0.25) {
    const g = boxUV(geo, uvs, rnd(), rnd());
    g.applyMatrix4(_m.compose(pos.isVector3 ? pos : v3(...pos), quat(rot), _one));
    const c = new Float32Array(g.attributes.position.count * 3);
    _col.set(color ?? 0xffffff);
    for (let i = 0; i < c.length; i += 3) { c[i] = _col.r; c[i + 1] = _col.g; c[i + 2] = _col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    g.clearGroups();
    if (!this.map.has(mat)) this.map.set(mat, []);
    this.map.get(mat).push(g);
    return this;
  }
  build(parent, cast = true) {
    for (const [mat, list] of this.map) {
      const mesh = new THREE.Mesh(mergeGeometries(list), matOf(this.mats, mat));
      mesh.castShadow = cast; mesh.receiveShadow = true;
      parent.add(mesh);
      list.forEach((g) => g.dispose());
    }
    this.map.clear();
  }
}

// 齿轮：模数 1，轴为 Z。真实齿形 + 倒角 + 轮辐
const gearCache = new Map();
function gearGeo(N, { t = 2, spokes = 5, solid = false } = {}) {
  const key = [N, t, spokes, solid].join();
  if (gearCache.has(key)) return gearCache.get(key).clone();
  const r = N / 2, ro = r + 0.92, ri = r - 1.18, p = TAU / N, pts = [];
  for (let i = 0; i < N; i++) {
    const a = i * p;
    for (const [R, f] of [[ri, -0.37], [ri + 0.35, -0.3], [r, -0.235], [ro - 0.12, -0.14], [ro, -0.11], [ro, 0.11], [ro - 0.12, 0.14], [r, 0.235], [ri + 0.35, 0.3], [ri, 0.37]]) pts.push(new THREE.Vector2(Math.cos(a + f * p) * R, Math.sin(a + f * p) * R));
  }
  const s = new THREE.Shape(pts), hub = Math.max(1, r * 0.3), rim = ri - Math.max(0.7, r * 0.12);
  if (!solid) {
    const w = Math.max(0.3, r * 0.075);
    for (let j = 0; j < spokes; j++) {
      const a0 = (j / spokes) * TAU, a1 = ((j + 1) / spokes) * TAU, o1 = Math.asin(w / hub), o2 = Math.asin((w * 0.8) / rim), h = new THREE.Path();
      h.absarc(0, 0, hub, a0 + o1, a1 - o1, false);
      h.absarc(0, 0, rim, a1 - o2, a0 + o2, true);
      h.closePath(); s.holes.push(h);
    }
  }
  const b = 0.09, parts = [new THREE.ExtrudeGeometry(s, { depth: t - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 10 }).translate(0, 0, -t / 2 + b)];
  const ring = (R0, R1, d) => {
    const q = new THREE.Shape(); q.absarc(0, 0, R1, 0, TAU, false); const h = new THREE.Path(); h.absarc(0, 0, R0, 0, TAU, true); q.holes.push(h);
    return new THREE.ExtrudeGeometry(q, { depth: d, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 1, curveSegments: 20 }).translate(0, 0, -d / 2);
  };
  parts.push(cylG(hub * 0.62, t * 1.45, 24).rotateX(Math.PI / 2), cylG(hub * 0.3, t * 1.9, 16).rotateX(Math.PI / 2));
  if (solid) parts.push(ring(rim - 0.05, rim + 0.18, t + 0.1), ring(hub * 1.1, hub * 1.1 + 0.18, t + 0.1));
  const bolts = solid ? 8 : spokes;
  for (let j = 0; j < bolts; j++) {
    const a = ((j + (solid ? 0.5 : 0)) / bolts) * TAU, R = solid ? (hub + rim) / 2 : hub * 0.82;
    parts.push(cylG(0.16 + r * 0.012, t + 0.22, 6).rotateX(Math.PI / 2).translate(Math.cos(a) * R, Math.sin(a) * R, 0));
  }
  const g = mergeGeometries(parts.map((x) => { const y = x.index ? x.toNonIndexed() : x; y.clearGroups(); y.deleteAttribute('uv'); return y; }));
  const out = boxUV(toCreasedNormals(g, 0.7), 0.25);
  out.computeBoundingSphere();
  gearCache.set(key, out);
  return out.clone();
}

// 齿轮组：给首轮角度，其余按齿数比和咬合相位推出来
class GearWorks {
  constructor(game) { this.game = game; this.trains = []; this.pool = new Map(); this.dummy = new THREE.Object3D(); }
  train({ m = 1, at, N, plane = 'xy', speed = 0.3, links = [], mat = 'brass', t = 1.6 }) {
    const q = new THREE.Quaternion();
    if (plane === 'yz') q.setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)); else if (plane === 'xz') q.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    const U = v3(1, 0, 0).applyQuaternion(q), W = v3(0, 1, 0).applyQuaternion(q);
    const T = { speed, theta: rnd(0, 6), gears: [] };
    const push = (N, pos, from, a, mt) => { const g = { N, pos, from, a, m, q, theta: 0 }; T.gears.push(g); this.slot(N, mt, t).push(g); };
    push(N, v3(...at), -1, 0, mat);
    for (const L of links) {
      const f = T.gears.at(-1), d = (m * (f.N + L.N)) / 2;
      push(L.N, f.pos.clone().addScaledVector(U, Math.cos(L.a) * d).addScaledVector(W, Math.sin(L.a) * d), T.gears.length - 1, L.a, L.mat ?? mat);
    }
    this.trains.push(T);
    return T;
  }
  slot(N, mat, t) {
    const k = `${N}|${mat}|${t}`;
    if (!this.pool.has(k)) this.pool.set(k, { N, mat, t, list: [] });
    return this.pool.get(k).list;
  }
  build() {
    for (const s of this.pool.values()) {
      s.mesh = new THREE.InstancedMesh(gearGeo(s.N, { t: s.t, spokes: s.N > 22 ? 6 : s.N > 13 ? 5 : 4 }), this.game.mats.get(s.mat), s.list.length);
      s.mesh.receiveShadow = true; s.mesh.castShadow = false;
      this.game.scene.add(s.mesh);
    }
    this.update(0);
    for (const s of this.pool.values()) s.mesh.computeBoundingSphere();
  }
  update(dt) {
    for (const T of this.trains) {
      T.theta += T.speed * dt;
      for (const g of T.gears) {
        if (g.from < 0) { g.theta = T.theta; continue; }
        const f = T.gears[g.from];
        g.theta = mesh2(f.theta, f.N, g.N, g.a);
      }
    }
    for (const s of this.pool.values()) {
      s.list.forEach((g, i) => {
        this.dummy.position.copy(g.pos); this.dummy.quaternion.copy(g.q).multiply(_q.setFromAxisAngle(Z, g.theta)); this.dummy.scale.setScalar(g.m);
        this.dummy.updateMatrix(); s.mesh.setMatrixAt(i, this.dummy.matrix);
      });
      s.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
// 主动轮角度 → 从动轮角度（从动轮在主动轮的 a 方向；齿对齿槽）
const mesh2 = (th, Na, Nb, a) => a + Math.PI - (TAU / Nb) * (0.5 - (a - th) / (TAU / Na));

// 体积光柱
function lightBeam(scene, a, b, r0, r1, color, power = 0.35) {
  a = v3(...a); b = v3(...b);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { c: { value: new THREE.Color(color) }, k: { value: power } },
    vertexShader: 'varying vec3 n; varying vec3 p; varying vec2 u; void main(){ u=uv; n=normalize(normalMatrix*normal); vec4 q=modelViewMatrix*vec4(position,1.); p=q.xyz; gl_Position=projectionMatrix*q; }',
    fragmentShader: 'uniform vec3 c; uniform float k; varying vec3 n; varying vec3 p; varying vec2 u; void main(){ float f=pow(abs(dot(normalize(n),normalize(-p))),2.2); float e=smoothstep(0.,.35,u.y)*mix(.35,1.,u.y)*smoothstep(1.,.9,u.y); float near=smoothstep(2.,8.,length(p)); gl_FragColor=vec4(c, f*e*k*near); }',
  });
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, a.distanceTo(b), 28, 1, true), m);
  mesh.position.copy(a).lerp(b, 0.5); mesh.quaternion.setFromUnitVectors(v3(0, 1, 0), a.clone().sub(b).normalize());
  mesh.renderOrder = 5; scene.add(mesh);
  return mesh;
}

// ---------- 钟面贴图：mirror 表示从背面看 ----------
const ROMAN = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
function canvasTex(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'); x.translate(size / 2, size / 2); draw(x, size / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function clockFace({ mirror = false, paper = '#e9dfc4', ink = '#1d1a16', symbols = false } = {}) {
  return canvasTex(1024, (x, R) => {
    const g = x.createRadialGradient(0, 0, R * 0.1, 0, 0, R); g.addColorStop(0, paper); g.addColorStop(0.8, paper); g.addColorStop(1, '#8f7f5c');
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, R, 0, TAU); x.fill();
    for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(80,60,30,${rnd(0.01, 0.05)})`; const a = rnd(0, TAU), r = R * Math.sqrt(rnd()); x.beginPath(); x.arc(Math.cos(a) * r, Math.sin(a) * r, rnd(1, 16), 0, TAU); x.fill(); }
    if (mirror) x.scale(-1, 1);
    x.strokeStyle = x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const [r, w] of [[0.95, 9], [0.87, 4], [0.5, 3]]) { x.lineWidth = w; x.beginPath(); x.arc(0, 0, R * r, 0, TAU); x.stroke(); }
    if (symbols) {
      for (let i = 0; i < 6; i++) {
        x.save(); x.rotate((i / 6) * TAU); x.translate(0, -R * 0.68); drawSymbol(x, i, R * 0.15, paper); x.restore();
        x.save(); x.rotate(((i + 0.5) / 6) * TAU); x.fillRect(-3, -R * 0.87, 6, R * 0.37); x.restore();
      }
      return;
    }
    for (let i = 0; i < 60; i++) { x.save(); x.rotate((i / 60) * TAU); x.fillRect(-3, -R * 0.95, i % 5 ? 4 : 9, R * 0.08); x.restore(); }
    x.font = `600 ${R * 0.2}px "Times New Roman", serif`;
    ROMAN.forEach((s, i) => { x.save(); x.rotate((i / 12) * TAU); x.translate(0, -R * 0.7); x.fillText(s, 0, 0); x.restore(); });
  });
}
// 月亮、星星、太阳、小鱼、铃铛、雨伞
function drawSymbol(x, i, r, paper) {
  x.save(); x.lineWidth = r * 0.16; x.lineCap = x.lineJoin = 'round'; x.beginPath();
  if (i === 0) { x.arc(0, 0, r, 0, TAU); x.fill(); x.fillStyle = paper; x.beginPath(); x.arc(r * 0.5, -r * 0.15, r * 0.82, 0, TAU); x.fill(); }
  if (i === 1) { for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, q = k % 2 ? r * 0.45 : r * 1.1; x.lineTo(Math.cos(a) * q, Math.sin(a) * q); } x.fill(); }
  if (i === 2) { x.arc(0, 0, r * 0.55, 0, TAU); x.fill(); for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; x.beginPath(); x.moveTo(Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78); x.lineTo(Math.cos(a) * r * 1.15, Math.sin(a) * r * 1.15); x.stroke(); } }
  if (i === 3) { x.ellipse(-r * 0.15, 0, r * 0.85, r * 0.48, 0, 0, TAU); x.fill(); x.beginPath(); x.moveTo(r * 0.5, 0); x.lineTo(r * 1.15, -r * 0.5); x.lineTo(r * 1.15, r * 0.5); x.fill(); x.fillStyle = paper; x.beginPath(); x.arc(-r * 0.6, -r * 0.1, r * 0.1, 0, TAU); x.fill(); }
  if (i === 4) { x.moveTo(-r * 0.85, r * 0.6); x.quadraticCurveTo(-r * 0.55, r * 0.3, -r * 0.55, -r * 0.3); x.quadraticCurveTo(-r * 0.4, -r, 0, -r); x.quadraticCurveTo(r * 0.4, -r, r * 0.55, -r * 0.3); x.quadraticCurveTo(r * 0.55, r * 0.3, r * 0.85, r * 0.6); x.fill(); x.beginPath(); x.arc(0, r * 0.85, r * 0.2, 0, TAU); x.fill(); }
  if (i === 5) { x.arc(0, 0, r, Math.PI, 0); x.fill(); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, r * 0.8); x.quadraticCurveTo(r * 0.1, r * 1.15, r * 0.4, r * 0.85); x.stroke(); }
  x.restore();
}
function printedPage() {
  return canvasTex(512, (x, R) => {
    x.fillStyle = '#e8dcc0'; x.fillRect(-R, -R, R * 2, R * 2);
    for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(140,100,50,${rnd(0.01, 0.06)})`; x.beginPath(); x.arc(rnd(-R, R), rnd(-R, R), rnd(8, 60), 0, TAU); x.fill(); }
    x.fillStyle = 'rgba(40,30,22,.75)';
    for (let r = 0; r < 26; r++) for (let k = -R + 40; k < R - 50;) { const w = rnd(10, 40); if (r % 9 !== 8) x.fillRect(k, -R + 40 + r * 17, Math.min(w, R - 40 - k), 5); k += w + 8; }
  });
}

// ---------- 模型缺失时的替身 ----------
function part(mats, name, geo, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(boxUV(geo), mats.get(name)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; }
function pot(mats) {
  const g = new THREE.Group(); g.add(part(mats, 'copper', cylG(1.1, 2, 24, 1.5), 0, 1, 0), part(mats, 'rubber', cylG(1.35, 0.1), 0, 1.95, 0));
  const leaf = new THREE.SphereGeometry(0.5, 8, 6).scale(0.5, 1.8, 0.12), m = mats.get('felt', { color: '#3f6b35' });
  for (let i = 0; i < 16; i++) { const l = new THREE.Mesh(leaf, m), a = i * 2.4; l.position.set(Math.cos(a) * 0.6, 2.8 + (i % 4) * 0.55, Math.sin(a) * 0.6); l.rotation.set(Math.sin(a) * 0.7, a, -Math.cos(a) * 0.7); l.castShadow = true; g.add(l); }
  return g;
}
function oilLamp(mats) {
  const g = new THREE.Group();
  g.add(part(mats, 'brass', lathe([[0.1, 0], [2.1, 0], [2.1, 0.4], [1, 0.9], [0.8, 2], [1.9, 3.2], [2.1, 4.4], [1.2, 5.6], [0.9, 6]], 32)), part(mats, 'glass', lathe([[1, 6], [1.6, 8], [1.1, 11], [0.9, 15.6]], 28)));
  const f = part(mats, 'glowWarm', new THREE.SphereGeometry(0.4, 12, 10).scale(1, 2, 1), 0, 7.6, 0); f.castShadow = false; g.add(f);
  return g;
}
function alarmClock(mats) {
  const g = new THREE.Group(), ax = (r, h, s = 40) => cylG(r, h, s).rotateX(Math.PI / 2);
  g.add(part(mats, 'paintRed', ax(1.5, 1.3), 0, 1.75, 0), part(mats, 'brass', torus(1.5, 0.12), 0, 1.75, 0.62));
  for (const s of [-1, 1]) { const b = part(mats, 'brass', new THREE.SphereGeometry(0.62, 24, 12, 0, TAU, 0, Math.PI / 2), s * 0.85, 3.1, 0); b.rotation.z = -s * 0.45; const l = part(mats, 'steel', cylG(0.09, 0.9, 10), s * 1, 0.3, 0); l.rotation.z = s * 0.5; g.add(b, l); }
  const f = new THREE.Mesh(new THREE.CircleGeometry(1.36, 40), new THREE.MeshStandardMaterial({ map: clockFace(), roughness: 0.5 })); f.position.set(0, 1.75, 0.68); g.add(f);
  return g;
}
function pocketWatch(mats) {
  const g = new THREE.Group();
  g.add(part(mats, 'brass', cylG(0.62, 0.24, 36).rotateX(Math.PI / 2), 0, 0.62, 0), part(mats, 'brass', torus(0.6, 0.06), 0, 0.62, 0.12), part(mats, 'brass', torus(0.16, 0.05, 8, 18), 0, 1.42, 0));
  const f = new THREE.Mesh(new THREE.CircleGeometry(0.55, 36), new THREE.MeshStandardMaterial({ map: clockFace(), roughness: 0.4 })); f.position.set(0, 0.62, 0.13); g.add(f);
  return g;
}
// 拉杆：带底座，set(0..1) 控制角度
function lever(mats, scene, pos, s = 1) {
  const g = new THREE.Group(), arm = new THREE.Group();
  g.add(part(mats, 'steelDark', rbox(1.6 * s, 0.7 * s, 1.2 * s), 0, 0.35 * s, 0));
  arm.add(part(mats, 'steel', cylG(0.14 * s, 3.4 * s, 12), 0, 1.7 * s, 0), part(mats, 'paintRed', new THREE.SphereGeometry(0.38 * s, 18, 14), 0, 3.5 * s, 0));
  arm.position.y = 0.6 * s; g.add(arm); g.position.set(...pos); scene.add(g);
  arm.rotation.z = 0.6;
  return { g, arm, set(k, dt) { arm.rotation.z = damp(arm.rotation.z, 0.6 - 1.2 * k, 10, dt); } };
}

// ================================================================ 章节
export default {
  id: 'ch2', index: 2, title: '滴答爷爷的肚子', subtitle: '里面比外面大，别问为什么', music: 'ch2',
  assets: ['alarm_clock_01', 'vintage_oil_lamp', 'potted_plant_04', 'vintage_pocket_watch', 'Lantern_01', 'small_oil_can_01'],

  build(game) {
    seed = 7;
    const { scene, world, mats, stage, players } = game;
    const [B, T] = players;
    const S = { flags: {}, solve: {}, zone: 'shelf', cutting: false }; // 进度；调试和测试也看它
    game.ch2 = S;

    // ---------- 公共小工具 ----------
    const statics = new Map();
    const reg = (name) => { if (!statics.has(name)) statics.set(name, new Batch(mats)); return statics.get(name); };
    const hit = (pos, size, { rot, surface = 'wood', noCam, oneWay } = {}) => {
      const c = world.addBox({ pos, size, rot, oneWay, data: { surface } }); if (noCam) c.data.noCam = true; return c;
    };
    // 静态方块：外观并入分区网格 + 碰撞
    const solid = (region, mat, pos, size, o = {}) => {
      reg(region).add(mat, rbox(...size, o.bevel ?? 0.1), pos, o.rot, o.color);
      return hit(pos, size, { surface: /steel|brass|copper|rust/.test(mat) ? 'metal' : mat === 'paper' ? 'paper' : 'wood', ...o });
    };
    const rig = (build, cast = true) => { const g = new THREE.Group(), b = new Batch(mats); build(b); b.build(g, cast); scene.add(g); return g; };
    const triggers = [], hints = [];
    const once = (cond, fn) => triggers.push({ cond, fn });
    const hint = (cond, who, text, wait = 40) => hints.push({ cond, who, text, wait, t: 0 });
    const near = (p, x, y, z, r) => p.alive && (p.pos.x - x) ** 2 + (p.pos.y - y) ** 2 + (p.pos.z - z) ** 2 < r * r;
    const inBox = (p, x0, x1, y0, y1, z0, z1) => p.alive && p.pos.x >= x0 && p.pos.x <= x1 && p.pos.y >= y0 && p.pos.y <= y1 && p.pos.z >= z0 && p.pos.z <= z1;
    const every = (fn) => game.add({ update: fn });
    const say = (...a) => game.say(...a);

    // 链条：实例化椭圆环
    const linkGeo = torus(0.2, 0.06, 6, 12).scale(0.8, 1.35, 1);
    const chain = (a, b, mat = 'steelDark', s = 1) => {
      a = v3(...a); b = v3(...b);
      const n = Math.max(2, Math.round(a.distanceTo(b) / (0.42 * s))), mesh = new THREE.InstancedMesh(linkGeo, mats.get(mat), n), o = new THREE.Object3D();
      const q = new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), b.clone().sub(a).normalize());
      for (let i = 0; i < n; i++) { o.position.copy(a).lerp(b, (i + 0.5) / n); o.quaternion.copy(q).multiply(_q.setFromAxisAngle(v3(0, 1, 0), ((i % 2) * Math.PI) / 2)); o.scale.setScalar(s); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); }
      mesh.computeBoundingSphere(); scene.add(mesh);
      return mesh;
    };
    const ringHook = (b, pos, r = 0.55) => b.add('brass', torus(r, 0.12, 10, 24), pos).add('steelDark', cylG(0.1, 0.6, 10), [pos[0], pos[1] + r + 0.3, pos[2]]);

    // ---------- 氛围 ----------
    const MOOD = {
      shelf: { background: '#0a0f18', fog: ['#101a29', 30, 115], hemi: ['#5d779f', '#3a2616', 0.75], sun: { color: '#b4ccff', intensity: 3.6, dir: [0.85, 0.8, 0.35] }, exposure: 1.1, bloom: { strength: 0.35, threshold: 1 }, dof: { focusRange: 7, strength: 0.7 }, vignette: 0.35, env: 0.45 },
      clock: { background: '#0b0704', fog: ['#24160b', 24, 98], hemi: ['#a99574', '#1c150f', 0.62], sun: { color: '#cfdcff', intensity: 3.3, dir: [0.4, 1, 0.28] }, exposure: 1.12, bloom: { strength: 0.45, threshold: 1 }, dof: { focusRange: 9, strength: 0.6 }, vignette: 0.4, env: 0.55 },
      time: { background: '#070a10', fog: ['#141a26', 26, 95], hemi: ['#8fa6cf', '#1c140e', 0.75], sun: { color: '#c8dbff', intensity: 3.2, dir: [0.5, 1, 0.3] }, exposure: 1.12, bloom: { strength: 0.45, threshold: 1 }, dof: { focusRange: 11, strength: 0.45 }, vignette: 0.38, env: 0.5 },
      shaft: { background: '#0d0703', fog: ['#2c1a0b', 28, 100], hemi: ['#d29a5c', '#1a1009', 0.75], sun: { color: '#ffdca6', intensity: 3.3, dir: [0.25, 1, 0.35] }, exposure: 1.15, bloom: { strength: 0.55, threshold: 1 }, dof: { focusRange: 12, strength: 0.45 }, vignette: 0.42, env: 0.6 },
    };
    stage.setMood(MOOD.shelf);
    const zone = (name) => { if (S.zone !== name) { S.zone = name; stage.setMood(S.cutting ? { ...MOOD[name], dof: { ...MOOD[name].dof, strength: 0.18 } } : MOOD[name], 2.5); } };

    game.setPath([[0, 0, 6], [0, 0, -10], [0, 2, -24], [0, 2, -36], [0, 11, -44], [0, 11, -66], [0, 11, -80], [2, 11, -100], [2, 20, -112], [0, 20, -130], [0, 20, -160], [0, 20, -175], [0, 20, -200]]);

    // ---------- 检查点 ----------
    game.checkpoint({ pos: [0, 0, 4], radius: 4, spawns: [[-1.4, 0.1, 4], [1.4, 0.1, 4]], killY: -13 });
    game.checkpoint({ pos: [0, 2, -26], radius: 3.8, spawns: [[-1.6, 2.1, -26.4], [-0.1, 2.1, -26.4]], killY: -11 });
    game.checkpoint({ pos: [0, 11, -43], radius: 4.2, spawns: [[-0.6, 11.1, -42.5], [1.8, 11.1, -42.5]], killY: -8 });
    game.checkpoint({ pos: [0, 11, -69], radius: 3.4, spawns: [[-1.2, 11.1, -69], [1.2, 11.1, -69]], killY: 0 });
    game.checkpoint({ pos: [3, 11, -101.5], radius: 4.5, spawns: [[3, 11.1, -102], [6.4, 11.1, -102]], killY: 0 });
    game.checkpoint({ pos: [3, 20, -113.5], radius: 5, spawns: [[4, 20.1, -114], [6.4, 20.1, -114]], killY: 6 });
    game.checkpoint({ pos: [0, 20, -152], radius: 0, /* 由 S.saveRooms 激活：隔墙两侧都算，触发球会伸到门外 */ spawns: [[8, 20.1, -150], [-8, 20.1, -150]], killY: 6 });
    game.checkpoint({ pos: [0, 20, -165.5], radius: 3.8, spawns: [[-1.6, 20.1, -165.5], [1.6, 20.1, -165.5]], killY: 6 });

    // ---------- 铜纽扣 ----------
    for (const p of [[2.7, 1.0, -4.6], [0, 6.6, -17], [2.6, 3, -36], [6.1, 7.5, -45.5], [-2.4, 12, -50.8], [-3.6, 12, -87], [6.6, 12, -94.6], [2.2, 17.6, -107.8], [9.6, 21, -117], [-14.8, 21, -133], [14.8, 21, -133], [-14.5, 21, -148.5], [0, 33.5, -171], [0, 47.5, -176]]) game.collect({ pos: p, kind: 'button' });

    S.saveRooms = () => {
      if (game.checkpointIndex >= 6) return; game.checkpointIndex = 6;
      game.audio.sfx('checkpoint', { pos: v3(0, 20, -150) }); for (const p of players) if (p.alive) game.fx.burst(v3(p.pos.x, p.pos.y + 1, p.pos.z), '#ffd27a', 14);
    };
    const gears = new GearWorks(game);
    const ctx = { game, S, B, T, solid, hit, reg, rig, chain, ringHook, once, hint, every, say, near, inBox, gears };
    // 每段记下自己建的物体，走远了就整段不画。参数：两人里最靠前的 z、最靠后的 z
    const parts = [];
    const section = (fn, show) => {
      const n = scene.children.length; fn();
      for (const [name, b] of statics) b.build(scene, !name.endsWith('_far')); statics.clear();
      parts.push({ show, on: true, list: scene.children.slice(n).filter((o) => !o.isLight) });
    };
    section(() => shelf(ctx), (lo, hi) => hi > -84);
    section(() => { clockShell(ctx); }, (lo) => lo > -148);
    section(() => { gearHall(ctx); }, (lo, hi) => lo < -46 && hi > -146);
    section(() => pendulumHall(ctx), (lo, hi) => lo < -72 && hi > -152);
    section(() => timeRooms(ctx), (lo) => lo < -119);
    section(() => bellLift(ctx), (lo) => lo < -146);
    section(() => gears.build(), (lo) => lo < -46);

    // ---------- 调度：触发、提示、氛围 ----------
    every((dt) => {
      gears.update(dt);
      for (let i = triggers.length; i--;) if (triggers[i].cond()) triggers.splice(i, 1)[0].fn();
      if (!!game.cut !== S.cutting) { S.cutting = !!game.cut; stage.setMood({ dof: { ...MOOD[S.zone].dof, strength: S.cutting ? 0.18 : MOOD[S.zone].dof.strength } }, S.cutting ? 0 : 0.8); } // 全景镜头少虚化
      if (!game.cut) for (const h of hints) {
        if (!h.cond()) { h.t = 0; continue; }
        if ((h.t += dt) > h.wait) { h.t = 0; say(h.who, h.text, 4); }
      }
      const z = Math.min(B.pos.z, T.pos.z), hi = Math.max(B.pos.z, T.pos.z), cz = game.cut?.camera.position.z ?? z, lo2 = Math.min(z, cz), hi2 = Math.max(hi, cz);
      for (const q of parts) { const on = q.show(lo2, hi2); if (on !== q.on) { q.on = on; for (const o of q.list) { if (on) { o.visible = o.userData.vis ?? true; } else { o.userData.vis = o.visible; o.visible = false; } } } }
      zone(z < -163 ? 'shaft' : z < -146 ? 'time' : z < -73 ? 'clock' : 'shelf');
    });
  },
};

// ---------------------------------------------------------------- 一、书架
const _t2b = v3(), _t1 = v3(), _t2 = v3(), _t3 = v3(), _t4 = v3(), _t5 = v3(), _t6 = v3(), _t7 = v3();

function shelf({ game, S, B, T, solid, hit, reg, rig, chain, ringHook, once, hint, every, say, near, inBox }) {
  const { scene, mats, fx, audio, stage, world } = game;
  const leather = mats.get('leather', { vertexColors: true, color: new THREE.Color(1.5, 2.6, 3), normalScale: 0.45 }), COLORS = ['#a8453a', '#4b7a62', '#46709c', '#a3743c', '#7a4a72', '#c29a50', '#6b6a68', '#c9683f', '#54889a'];
  // 立着的书，书脊朝 +X
  const book = (r, x, y, z, th, h, d, c, tilt = 0) => {
    const b = reg(r), rot = [tilt, 0, 0], s = Math.sin(tilt), k = Math.cos(tilt), off = (dx, dy, dz) => [x + dx, y + h / 2 + dy * k - dz * s, z + dy * s + dz * k];
    b.add(leather, rbox(d, h, th, 0.12), off(0, 0, 0), rot, c);
    b.add('paper', new THREE.BoxGeometry(d - 0.3, h - 0.02, th - 0.3), off(-0.18, 0.05, 0), rot);
    for (const f of [0.36, 0.28, -0.33]) b.add('brass', new THREE.BoxGeometry(0.05, 0.09, th * 0.94), off(d / 2, h * f, 0), rot);
  };
  // 平放的书，可以踩
  const flat = (r, x, y, z, w, h, d, c, ry = 0) => {
    const b = reg(r), rot = [0, ry, 0], turn = (a, c2) => v3(a, 0, c2).applyAxisAngle(v3(0, 1, 0), ry);
    for (const s of [-1, 1]) b.add(leather, rbox(w, 0.16, d, 0.06), [x, y + h / 2 + s * (h / 2 - 0.08), z], rot, c);
    b.add('paper', new THREE.BoxGeometry(w - 0.35, h - 0.3, d - 0.35), [x, y + h / 2, z], rot);
    const e = turn(0, d / 2 - 0.08); b.add(leather, rbox(w, h, 0.18, 0.08), [x + e.x, y + h / 2, z + e.z], rot, c);
    for (const f of [-0.3, 0.3]) { const q = turn(f * w, d / 2 + 0.02); b.add('brass', new THREE.BoxGeometry(0.12, h * 0.92, 0.04), [x + q.x, y + h / 2, z + q.z], rot); }
    hit([x, y + h / 2, z], [w, h, d], { rot, surface: 'paper' });
  };
  const row = (r, y, z0, z1, hMin, hMax, x = -6.4) => {
    for (let z = z0; z > z1 + 1.2;) {
      const th = rnd(0.8, 1.9), h = rnd(hMin, hMax), tilt = rnd() < 0.12 ? 0.13 : 0;
      if (rnd() < 0.08) { z -= rnd(0.8, 1.6); continue; }
      book(r, x + rnd(-0.25, 0.15), y, z - th / 2 - tilt * h * 0.5, th, h, rnd(4, 4.8), COLORS[Math.floor(rnd(0, COLORS.length))], tilt);
      z -= th + 0.05 + tilt * h;
    }
  };

  // 房间：远处的地板、墙和窗（虚化背景）
  const far = reg('room_far');
  far.add('wood', new THREE.BoxGeometry(90, 1, 130), [32, -30.5, -20], null, null, 0.1);
  far.add('plaster', new THREE.BoxGeometry(1, 110, 120), [-10.2, 20, -14], null, null, 0.035);
  far.add('plaster', new THREE.BoxGeometry(1, 110, 130), [70, 20, -14], null, null, 0.035);
  far.add('fabric', new THREE.BoxGeometry(34, 0.3, 46), [28, -29.8, -26], null, null, 0.1);
  for (const dz of [-16, 0, 16]) far.add('woodPainted', rbox(1.4, 46, 1.2), [69, 18, -30 + dz]);
  for (const dy of [-22, 0, 22]) far.add('woodPainted', rbox(1.4, 1.2, 33), [69, 18 + dy, -30]);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(32, 45), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.42, 0.62, 1.05), fog: false }));
  win.position.set(69.3, 18, -30); win.rotation.y = -Math.PI / 2; scene.add(win);
  lightBeam(scene, [66, 34, -34], [2, -4, -28], 9, 15, '#8fb4ff', 0.1);
  far.add('wood', rbox(22, 1.4, 34), [44, -10, -28]); for (const [x, z] of [[35, -13], [53, -13], [35, -43], [53, -43]]) far.add('wood', rbox(1.6, 20, 1.6), [x, -20, z]);

  // 两座书柜
  const caseAt = (z0, z1, walk, extra, top) => {
    const len = z0 - z1, zc = (z0 + z1) / 2;
    solid('shelfA', 'wood', [-9.3, -4, zc], [0.6, 56, len], { bevel: 0.05 });
    for (const z of [z0 - 0.4, z1 + 0.4]) solid('shelfA', 'wood', [-6.5, (top - 30) / 2, z], [5.6, top + 30, 0.8]);
    for (const [y, a, b] of extra) solid('shelfA', 'wood', [-6.4, y - 0.4, (a + b) / 2], [5.4, 0.8, a - b], { bevel: 0.14 });
    for (const [y, a, b] of walk) {
      solid('shelfA', 'wood', [-2.9, y - 0.4, (a + b) / 2], [12.8, 0.8, a - b], { bevel: 0.16 });
      reg('shelfA').add('woodLight', rbox(0.3, 1.1, a - b - 0.1, 0.12), [3.55, y - 0.62, (a + b) / 2]); // 前沿木线
    }
  };
  caseAt(9, -11, [[0, 9, -11]], [[-11, 9, -11], [11, 9, -11], [22, 9, -11]], 24);
  caseAt(-23, -52, [[2, -23, -48], [11, -38.5, -52]], [[-9, -23, -52], [11, -23, -38.5], [22, -23, -52]], 24);
  hit([-3, 5, 9.4], [14, 12, 0.6], { noCam: true });
  row('shelfA', 0, 8, -10, 6, 9); row('shelfB', 2, -24, -47, 5.5, 8.2); row('shelfB', 11, -39.5, -51, 6, 9.2);
  row('shelfA', 11, 8, -10, 6, 9); row('shelfA', -11, 8, -10, 6, 9); row('shelfB', -9, -24, -51, 6, 9); row('shelfB', 11, -24, -38, 6, 9);
  hit([-6.4, 4, -1], [5, 9, 18]); hit([-6.4, 6, -35.5], [5, 8, 23]); hit([-6.4, 15.5, -45.3], [5, 9, 12.6]);

  // ① 书本台阶
  flat('shelfA', 0.2, 0, -2.2, 6, 1.1, 3.6, '#a8453a', 0.06);
  flat('shelfA', -0.2, 0, -7.9, 6.6, 1.25, 5.8, '#4b7a62', -0.03); flat('shelfA', 0.1, 1.25, -8.3, 5.6, 1.15, 4.7, '#b98a48', 0.05);
  game.prop('potted_plant_04', { pos: [-2.9, 0, 1.4], rot: [0, 0.6, 0], scale: 0.72, collider: 'cylinder', fallback: () => pot(mats) }).cols.forEach((c) => { c.data.noCam = true; });
  game.prop('alarm_clock_01', { pos: [-2.9, 2, -28.2], rot: [0, 0.8, 0], scale: 0.6, collider: 'box', fallback: () => alarmClock(mats) });
  const oil = game.prop('vintage_oil_lamp', { pos: [-2.8, 11, -47], scale: 0.5, collider: 'cylinder', fallback: () => oilLamp(mats) });
  oil.mesh.traverse((o) => { if (o.isMesh && /flame/.test(o.material.name)) { o.material = o.material.clone(); o.material.userData = {}; o.material.emissive.set('#ff9a3c'); o.material.emissiveIntensity = 6; } });
  const lampL = stage.addLight({ type: 'point', pos: [-1.4, 16.4, -46.2], color: '#ffb061', intensity: 120, distance: 26 });
  every((dt, t) => { lampL.intensity = 116 + Math.sin(t * 9) * 5 + Math.sin(t * 23) * 4; });

  // ② 第一个缺口：各学各的
  rig((b) => { ringHook(b, [0, 10, -17]); b.add('brass', cylG(0.3, 0.3, 16), [0, 11.1, -17]); });
  chain([0, 11.2, -17], [0, 34, -17]);
  game.target({ by: 'needle', kind: 'swing', pos: v3(0, 10, -17), range: 13, label: '按住：荡过去' });
  rig((b) => { b.add('steel', rbox(2.5, 3.4, 0.16, 0.05), [2.25, 3.7, -25.4]); b.add('steel', rbox(2.5, 0.12, 1.4, 0.04), [2.25, 2.06, -26]); b.add('paintTeal', rbox(1.7, 0.5, 0.06, 0.03), [2.25, 4.7, -25.28]); });
  hit([2.25, 3.7, -25.4], [2.5, 3.4, 0.2], { surface: 'metal', noCam: true });
  game.target({ by: 'magnet', kind: 'zip', pos: v3(2.2, 3.9, -24.5), range: 16, label: '吸过去', canUse: (p) => p.pos.z > -22.5 });

  // ③ 翻书弹射：布布扯书签，站在书页上的人飞上去
  const BZ = -34.5;
  reg('shelfB').add(leather, rbox(7.6, 0.2, 9.8, 0.08), [-0.1, 2.1, BZ], null, '#8f3a33');
  for (const s of [1, -1]) {
    reg('shelfB').add('paper', rbox(7, 0.62, 4.5, 0.12), [-0.1, 2.5, BZ + s * 2.32]);
    hit([-0.1, 2.45, BZ + s * 2.32], [7, 0.76, 4.5], { surface: 'paper' });
  }
  const pageG = new THREE.PlaneGeometry(6.8, 4.4, 1, 12); pageG.rotateX(-Math.PI / 2); pageG.translate(0, 0, 2.2);
  { const a = pageG.attributes.position; for (let i = 0; i < a.count; i++) a.setY(i, Math.sin((a.getZ(i) / 4.4) * Math.PI) * 0.22); pageG.computeVertexNormals(); }
  const pageM = new THREE.MeshStandardMaterial({ map: printedPage(), roughness: 0.92, side: THREE.DoubleSide });
  const pages = [0, 1, 2, 3].map((i) => { const m = new THREE.Mesh(pageG, pageM); m.position.set(-0.1, 2.84 + i * 0.015, BZ); m.scale.y = 0.35; m.castShadow = m.receiveShadow = true; scene.add(m); return m; });
  const still = new THREE.Mesh(pageG, pageM); still.scale.set(1, 0.2, 1); still.rotation.y = Math.PI; still.position.set(-0.1, 2.83, BZ); still.receiveShadow = true; scene.add(still);
  const ribbon = rig((b) => { b.add(mats.get('felt', { color: '#b3261e' }), rbox(0.6, 0.05, 3.2, 0.02), [0, 0, 0], [0.5, 0, 0]); b.add('brass', torus(0.32, 0.08, 8, 20), [0, 1.05, -1.6]); });
  ribbon.position.set(-2.4, 3.6, -39.4);
  let flip = -1;
  const onPage = (p) => inBox(p, -3.9, 3.8, 2.2, 5, BZ - 0.2, BZ + 4.8);
  const fire = () => { if (flip < 0) { flip = 0; audio.sfx('lever', { pos: ribbon.position }); } };
  S.solve.page = fire;
  game.target({ by: 'needle', kind: 'tap', pos: v3(-2.4, 4.8, -41), range: 15.5, label: '扯书签', canUse: (p) => flip < 0 && !onPage(p), onStart: fire });
  every((dt, t) => {
    ribbon.rotation.z = Math.sin(t * 2.2) * 0.06;
    if (flip < 0) { // 微风翻动最上面几页
      const w = Math.max(0, Math.sin(t * 0.9)) ** 6 * 0.35; pages.forEach((m, i) => { m.rotation.x = -w * (i / 3) - i * 0.012; });
      return;
    }
    const was = flip; flip += dt;
    if (was < 0.4 && flip >= 0.4) {
      audio.sfx('step_paper', { pos: ribbon.position, volume: 1, pitch: 0.6 });
      for (const p of game.players) if (onPage(p) && !p.locked) { if (p === B) { p.launch([0, 7, 5]); say('bubu', '哎！自己扯自己不算数啊？', 2); continue; } p.launch([(0.6 - p.pos.x) * 0.5, 23.6, (-42.6 - p.pos.z) / 1.2 - 1.2]); fx.dust(p.pos, 2); S.flags.page = true; }
      game.shake(0.2, v3(0, 3, BZ));
    }
    pages.forEach((m, i) => { const k = smoothstep(flip, 0.36 + i * 0.05, 0.66 + i * 0.07) - smoothstep(flip, 1.5 + i * 0.1, 2.5 + i * 0.1); m.rotation.x = -k * Math.PI * 0.985; m.scale.y = 0.35 + Math.sin(k * Math.PI) * 3; });
    if (flip > 2.9) flip = -1;
  });

  // ④ 磁力托盘：铁铁在上面吸，布布坐电梯
  const tray = rig((b) => {
    b.add('steel', cylG(2.25, 0.16, 40), [0, -0.1, 0]); b.add('paintTeal', torus(2.2, 0.12, 8, 48).rotateX(Math.PI / 2), [0, 0.02, 0]);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; b.add('steelDark', cylG(0.045, 4.8, 6), [Math.cos(a) * 1.05, 2.2, Math.sin(a) * 1.05], new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), v3(-Math.cos(a) * 2.1, 4.4, -Math.sin(a) * 2.1).normalize())); }
    b.add('steelDark', torus(0.4, 0.12, 8, 20), [0, 4.6, 0]);
  });
  const trayCol = world.addCylinder({ pos: [6.1, 1.9, -45.5], radius: 2.25, height: 0.2, moving: true, data: { surface: 'metal' } });
  const trayChain = chain([0, 5, 0], [0, 34, 0]);
  let trayY = 2.02, trayHeld = 0, creak = 0;
  S.tray = () => trayY;
  game.target({ by: 'magnet', kind: 'hold', pos: () => _t2.set(6.1, trayY + 4.4, -45.5), range: 14, label: '按住：吸起托盘', canUse: (p) => p.pos.y > 9 && p.pos.z < -37 && p.pos.z > -54, onHold: () => { trayHeld = 0.15; } });
  every((dt, t) => {
    trayHeld -= dt; const up = trayHeld > 0;
    trayY = clamp(trayY + (up ? 2.6 : -1.1) * dt, 2.02, 11.02);
    if (up && trayY < 11 && (creak -= dt) < 0) { creak = 0.5; audio.sfx('gear', { pos: tray.position, volume: 0.4 }); }
    tray.position.set(6.1, trayY, -45.5); tray.rotation.y = Math.sin(t * 0.7) * 0.05; trayChain.position.copy(tray.position);
    trayCol.setPose(_t1.set(6.1, trayY - 0.1, -45.5));
  });

  // ⑤ 怀表和挂钩联动：铁铁挂住怀表，挂钩降下来；布布荡过去扳书立
  const watch = game.prop('vintage_pocket_watch', { pos: [3, 11.6, -59], scale: 1.7, collider: 'none', fallback: () => pocketWatch(mats) });
  const watchBase = watch.mesh.position.clone();
  const wChain = chain([3, 14.2, -59], [3, 34, -59], 'brass', 0.9), hChain = chain([-1, 0.8, 0], [-1, 15, 0], 'brass', 0.9);
  const hook = rig((b) => ringHook(b, [0, 0, 0], 0.6));
  rig((b) => { for (const x of [3, -1]) b.add('brass', torus(1.1, 0.28, 10, 30).rotateY(Math.PI / 2), [x, 34, -59]); b.add('wood', rbox(26, 1.2, 1.6), [-3, 35.6, -59]); });
  let hookY = 27, drop = 0;
  S.flags.bookend = false;
  const hookT = game.target({ by: 'needle', kind: 'swing', pos: () => _t3.set(-1, hookY, -59), range: 13.2, label: '按住：荡过去', canUse: () => hookY < 20.5 });
  const watchT = game.target({ by: 'magnet', kind: 'zip', pos: () => _t4.set(3, 13.6 - drop, -58.4), range: 14, label: '吸住怀表', canUse: (p) => p.pos.y > 9 && p.pos.z < -40 && (p.pos.z > -57 || (!S.flags.bookend && p.pos.z < -62 && p.pos.z > -72)) }); // 铁铁自己先跳过去了也能回来挂表
  every((dt, t) => {
    const down = S.flags.bookend || T.active === watchT || B.active === hookT;
    hookY = damp(hookY, down ? 19.6 : 27, 2.4, dt); drop = damp(drop, T.active === watchT ? 1 : 0, 4, dt);
    hook.position.set(-1, hookY, -59); hChain.position.set(0, hookY, -59);
    watch.mesh.position.set(watchBase.x, watchBase.y - drop, watchBase.z); watch.mesh.rotation.y = Math.sin(t * 0.8) * 0.25 * (1 - drop); wChain.position.y = -drop;
  });
  // 缺口前把镜头放平，让人看见头顶的挂钩
  game.cameraHint({ pos: [0, 2.4, -9.5], radius: 3.2, yaw: Math.PI, pitch: 0.06, dist: 8.4 });
  game.cameraHint({ pos: [0, 11, -50.5], radius: 4.2, yaw: Math.PI, pitch: 0, dist: 9 });
  // 书立翻板
  const be = rig((b) => { b.add('steel', rbox(3.2, 3.6, 0.18, 0.05), [0, 1.8, 0]); b.add('paintTeal', rbox(1.9, 0.5, 0.08, 0.03), [0, 2.8, 0.12]); });
  be.position.set(2.7, 11, -68.4);
  const DOWN = -Math.PI / 2 + 0.06; be.rotation.x = DOWN;
  const beLever = lever(mats, scene, [-3.6, 11, -70.4], 0.55);
  const flipBookend = () => { if (S.flags.bookend) return; S.flags.bookend = true; audio.sfx('clang', { pos: be.position }); say('bubu', '喂，铁疙瘩！靶子给你立好了！', 2.6); };
  S.solve.bookend = flipBookend;
  game.target({ by: 'needle', kind: 'tap', pos: v3(-3.6, 13, -70.4), range: 9, label: '扳起铁板', canUse: () => !S.flags.bookend, onStart: flipBookend });
  game.target({ by: 'magnet', kind: 'zip', pos: v3(2.7, 12.8, -67.4), range: 15, label: '吸过去', canUse: (p) => S.flags.bookend && p.pos.z > -65 && p.pos.y > 9 });
  every((dt) => { be.rotation.x = damp(be.rotation.x, S.flags.bookend ? 0 : DOWN, 9, dt); beLever.set(S.flags.bookend ? 1 : 0, dt); });

  fx.motes({ center: [2, 8, -28], size: [16, 22, 74], count: 260, color: '#bcd2ff' });

  // 开场
  game.cutscene([
    { from: [34, 26, 14], to: [26, 24, -2], look: [0, 12, -34], lookTo: [0, 16, -58], time: 4.2, say: ['clock', '嗯？谁大半夜爬我的书架？', 2.4] },
    { from: [20, 40, -40], to: [14, 41, -46], look: [0, 40, -72], lookTo: [0, 43, -72], time: 3.6, say: ['bubu', '发条钥匙就在他肚子里。我一个人去就行。', 2.6] },
    { from: [3.4, 2.4, -0.2], to: [2.6, 1.7, 0.6], look: [0, 0.8, 4], time: 3.2, say: ['tietie', '根据统计，你一个人的成功率是零。', 2.6] },
  ]);
  game.objective('爬上书架，找到座钟的入口');
  once(() => [B, T].some((p) => inBox(p, -4, 4, 2, 5, -11, -5)), () => say('tietie', '前面断了。你荡绳，我吸铁。各凭本事。', 3));
  once(() => near(B, 0, 2, -26, 5) && near(T, 0, 2, -26, 5), () => { say('bubu', '哇，好大一本书！铁铁，站上去试试。', 2.6); say('tietie', '我有不好的预感。', 2); game.objective('铁铁站上书页，布布扯书签'); });
  once(() => T.alive && T.pos.y > 10.5 && T.pos.z < -38 && T.pos.z > -53, () => { say('tietie', '我会飞了。我不喜欢。', 2.2); if (B.pos.y < 9) game.objective('铁铁吸住托盘，把布布拉上来'); });
  once(() => [B, T].every((p) => p.alive && p.pos.y > 10.5 && p.pos.z < -38), () => { if (S.zone !== 'shelf') return; game.objective('铁铁挂上怀表，布布趁机荡过去'); say('bubu', '算你有点用。', 1.8); });
  const low = (p) => inBox(p, -9, 9, 1, 9, -48, -23);
  hint(() => !S.flags.page && low(B) && low(T), 'clock', '一个站书上，一个扯书签。这也要我教？');
  hint(() => T.pos.y > 10 && T.pos.z > -54 && low(B), 'tietie', '站到右边的托盘上，我按住磁力拉你。');
  hint(() => !S.flags.bookend && [B, T].every((p) => p.pos.y > 10 && p.pos.z < -38 && p.pos.z > -72), 'clock', '怀表往下坠，钩子就往下掉。我的表，轻点拽。');
}

// ---------------------------------------------------------------- 座钟外壳与内壁
function clockShell({ game, solid, hit, reg, rig, gears, chain }) {
  const { scene, mats, fx, stage } = game;
  // 正面：木板留一个破洞
  const Z0 = -72;
  for (const [x, y, w, h] of [[-12.6, 15, 20.6, 90], [12.6, 15, 20.6, 90], [0, 38.6, 4.8, 44], [0, -10, 4.8, 41.2]]) solid('front_far', 'wood', [x, y, Z0], [w, h, 1.2], { bevel: 0.1 });
  for (const [x, y, w, h] of [[-3, 13.4, 0.9, 6.2], [3, 13.6, 0.9, 6.6], [0, 16.8, 7.4, 0.9]]) reg('front').add('woodLight', rbox(w, h, 0.7, 0.2), [x, y, Z0 + 0.8]); // 洞口木框
  for (let i = 0; i < 5; i++) reg('front').add('wood', rbox(0.35, rnd(0.7, 1.5), 0.9, 0.05), [-2 + i + rnd(-0.2, 0.2), 16.2 - rnd(0, 0.3), Z0], [0, 0, rnd(-0.35, 0.35)]);
  for (const x of [-21, 21]) reg('front').add('wood', cylG(1.8, 88, 20), [x, 15, Z0 + 1]);
  for (const y of [28, 58]) reg('front').add('woodLight', rbox(46, 1.6, 2.6, 0.3), [0, y, Z0 + 1]);
  solid('front', 'floor', [0, 10.4, -69], [11, 1.2, 6], { bevel: 0.2 }); // 门口台阶
  reg('front').add('woodLight', rbox(11.6, 0.5, 0.5, 0.15), [0, 10.5, -65.9]);
  game.prop('Lantern_01', { pos: [4.9, 11, -70.4], rot: [0, 0.4, 0], scale: 0.45, collider: 'cylinder' });
  const map = clockFace(), face = new THREE.Mesh(new THREE.CircleGeometry(10, 72), new THREE.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.45, roughness: 0.5 }));
  face.position.set(0, 43, Z0 + 0.75); scene.add(face);
  rig((b) => { b.add('brass', torus(10.2, 0.5, 14, 80), [0, 43, Z0 + 0.8]); b.add('steelDark', rbox(0.7, 6.4, 0.2), [1.7, 45.4, Z0 + 1.1], [0, 0, -0.62]); b.add('steelDark', rbox(0.45, 8.6, 0.2), [-2.3, 46.4, Z0 + 1.25], [0, 0, 0.6]); b.add('brass', cylG(0.7, 0.8, 24).rotateX(Math.PI / 2), [0, 43, Z0 + 1.1]); });

  // 内壁：竖木板 + 横梁
  const wall = (x, z0, z1, y0, y1) => {
    const s = Math.sign(x);
    for (let z = z0; z > z1; z -= 3.6) reg('wall_far').add('wood', rbox(0.7, y1 - y0, 3.56, 0.12), [x + s * rnd(0, 0.12), (y0 + y1) / 2, z - 1.8], null, null, 0.16);
    hit([x + s * 0.6, (y0 + y1) / 2, (z0 + z1) / 2], [1.6, y1 - y0, z0 - z1]);
    for (let y = y0 + 8; y < y1; y += 13) reg('wall_far').add('woodLight', rbox(0.9, 1, z0 - z1, 0.15), [x - s * 0.5, y, (z0 + z1) / 2]);
  };
  wall(-17.6, -72.6, -146, -16, 52); wall(17.6, -72.6, -146, -16, 52);
  reg('wall_far').add('wood', new THREE.BoxGeometry(36, 1, 76), [0, -16.5, -109], null, null, 0.12);

  // 墙上的齿轮组
  const R = 15.9;
  gears.train({ m: 0.9, at: [-R, 20, -84], N: 28, plane: 'yz', speed: 0.22, links: [{ N: 12, a: 0.6 }, { N: 18, a: -0.5, mat: 'copper' }, { N: 10, a: -1.6 }] });
  gears.train({ m: 0.9, at: [R, 17, -88], N: 18, plane: 'yz', speed: -0.3, links: [{ N: 28, a: 0.55 }, { N: 12, a: 0.1, mat: 'copper' }, { N: 18, a: 0.9 }] });
  gears.train({ m: 0.8, at: [-R, 34, -122], N: 28, plane: 'yz', speed: 0.18, links: [{ N: 10, a: -2.2 }, { N: 18, a: -1.2 }] });
  gears.train({ m: 0.8, at: [R, 31, -120], N: 28, plane: 'yz', speed: -0.18, links: [{ N: 12, a: 2.6, mat: 'copper' }, { N: 18, a: -2.4 }, { N: 10, a: -0.6 }] });
  gears.train({ m: 1.3, at: [-9, -7, -88], N: 28, plane: 'xz', speed: 0.1, links: [{ N: 18, a: 0.3, mat: 'copper' }, { N: 12, a: 1.6 }] });
  gears.train({ m: 1, at: [-9, 33, -99], N: 24, speed: 0.2, links: [{ N: 12, a: 0.2 }, { N: 18, a: -0.4, mat: 'copper' }] });
  // 垂下来的链条与铜砝码
  for (const [x, z, y] of [[-12, -80, 12], [13, -98, 16], [-13.6, -119, 24], [13.5, -112, 27]]) {
    chain([x, y, z], [x, 52, z], 'brass', 1.2);
    reg('hang').add('brass', cylG(0.9, 3.6, 24), [x, y - 1.8, z]).add('brass', cylG(0.05, 0.8, 24, 0.9), [x, y - 4, z]).add('steelDark', cylG(0.3, 0.6, 12), [x, y + 0.2, z]);
  }
  // 斜射进来的月光
  lightBeam(scene, [13, 46, -78], [-4, 2, -92], 2.2, 5, '#b9d0ff', 0.3); lightBeam(scene, [14, 50, -96], [2, 6, -110], 1.8, 4.4, '#b9d0ff', 0.26);
  lightBeam(scene, [12, 52, -124], [-5, 10, -138], 2.6, 6, '#b9d0ff', 0.26);
  fx.motes({ center: [0, 18, -108], size: [30, 34, 72], count: 420, color: '#ffcf86' });
  stage.addLight({ type: 'point', pos: [7, 18, -98], color: '#ffb469', intensity: 150, distance: 30 });
  stage.addLight({ type: 'point', pos: [0, 31, -131], color: '#ffbe7a', intensity: 170, distance: 36 });
}

// ---------------------------------------------------------------- 二、齿轮
function gearHall({ game, S, B, T, solid, reg, rig, once, hint, every, say, inBox }) {
  const { scene, mats, audio, world } = game;
  solid('gearA', 'floor', [0, 10.4, -75.4], [9, 1.2, 5.6], { bevel: 0.2 }); // 进门平台
  for (const x of [-3.6, 3.6]) reg('gearA').add('steelDark', rbox(0.5, 9, 0.5), [x, 5.4, -77]);
  solid('gearA', 'floor', [2.5, 10.4, -102], [19, 1.2, 6], { bevel: 0.2 }); // 中间平台
  for (const x of [-5, 2.5, 10]) reg('gearA').add('wood', rbox(1, 26, 1), [x, -3.1, -102]);
  solid('gearA', 'floor', [3.5, 19.4, -114.6], [15, 1.2, 9.2], { bevel: 0.2 }); // 上层平台
  for (const x of [-3, 10]) reg('gearA').add('wood', rbox(1, 35, 1), [x, 1.4, -115]);
  for (const x of [-1.5, 3.5, 8.5]) reg('gearA').add('brass', rbox(0.3, 0.16, 9.3, 0.05), [x, 19.95, -114.6]);

  game.prop('small_oil_can_01', { pos: [-4.4, 11, -102.4], rot: [0, 0.7, 0], scale: 0.6, collider: 'box' }); // 修理匠落下的油壶

  // 水平齿轮：两个互相咬合，站上去会被带走
  const M = 0.6, hN = [20, 12], hA = -1.05, d = (M * 32) / 2;
  const hPos = [v3(0, 10.4, -85.5), v3(Math.cos(hA) * d, 10.4, -85.5 + Math.sin(hA) * d)];
  const flatQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), UP = v3(0, 1, 0), qy = new THREE.Quaternion();
  const plates = hPos.map((pos, i) => {
    const mesh = new THREE.Mesh(gearGeo(hN[i], { t: 2, solid: true }), mats.get(i ? 'copper' : 'brass')), k = i ? 0.7 : 1; mesh.scale.setScalar(M); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh); mesh.position.copy(pos);
    const col = world.addCylinder({ pos, radius: (M * hN[i]) / 2 + 0.3, height: 1.24, moving: true, data: { surface: 'metal' } });
    reg('gearA').add('steel', cylG(0.5, 25, 18), [pos.x, -3, pos.z]).add('steel', cylG(0.55 * k, 1.7, 18), [pos.x, 11, pos.z]).add('brass', new THREE.SphereGeometry(0.42 * k, 16, 12), [pos.x, 11.9, pos.z]);
    world.addCylinder({ pos: [pos.x, 11.2, pos.z], radius: 0.6 * k, height: 1.2 });
    return { mesh, col, theta: 0, pos };
  });
  solid('gearA', 'steel', [-3.9, 11.45, -85.5], [4.6, 0.55, 0.4], { bevel: 0.06 }); solid('gearA', 'steelDark', [-7.4, 6, -85.5], [0.9, 13, 0.9]); // 固定刮刀：转到这儿要跳一下
  let hTheta = 0;
  every((dt) => {
    hTheta += 0.42 * dt; // 俯视平面里 u=x、v=-z，角度方向与水平朝向一致
    plates[0].theta = hTheta; plates[1].theta = mesh2(hTheta, hN[0], hN[1], -hA);
    for (const g of plates) { g.mesh.quaternion.copy(flatQ).multiply(_q.setFromAxisAngle(Z, g.theta)); g.col.setPose(g.pos, qy.setFromAxisAngle(UP, g.theta)); }
  });

  // 竖直大齿轮：齿当台阶。平时飞快往下转；铁铁按住擒纵叉它就倒转
  const VN = 18, C = v3(-6, 15, -107.75), pitch = TAU / VN;
  const big = new THREE.Mesh(gearGeo(VN, { t: 3.4, spokes: 6 }), mats.get('brass')); big.position.copy(C); big.castShadow = big.receiveShadow = true; scene.add(big);
  const body = world.addCylinder({ pos: C, radius: 7.7, height: 3.4, rot: [Math.PI / 2, 0, 0], data: { surface: 'metal', noCam: true } });
  // 台阶碰撞只公转、保持水平，站着不滑；单向，不会夹人
  const teeth = Array.from({ length: VN }, () => world.addBox({ pos: [0, -50, C.z], size: [2.5, 0.3, 3.5], moving: true, oneWay: true, data: { surface: 'metal', noCam: true, noRay: false, tooth: true } }));
  solid('gearA', 'wood', [-13.2, 13, -107.8], [7.6, 38, 5.4], { bevel: 0.25 }); // 木箱罩住另一侧
  for (const y of [0, 9, 18, 27]) reg('gearA').add('steelDark', rbox(7.9, 0.7, 5.7, 0.1), [-13.2, y, -107.8]);
  reg('gearA').add('steel', cylG(0.8, 7, 20).rotateX(Math.PI / 2), C);
  solid('gearA', 'wood', [-6, 3, -111.2], [3, 26, 1.4]);
  // 擒纵叉（磁力目标）
  const fork = rig((b) => { b.add('steel', rbox(0.6, 4.6, 0.6, 0.12), [0, 1.2, 0]); b.add('steel', rbox(3, 0.6, 0.6, 0.12), [-1.2, 3.4, 0], [0, 0, 0.2]); b.add('paintTeal', new THREE.SphereGeometry(0.55, 18, 14), [0, 3.9, 0]); b.add('steelDark', cylG(0.7, 0.9, 20).rotateX(Math.PI / 2)); });
  fork.position.set(10, 12, -103.4); solid('gearA', 'steelDark', [10, 11.4, -103.4], [1.8, 0.8, 1.8]);
  let omega = -1.25, held = 0, theta = 0, tickT = 0;
  S.v1 = () => ({ omega, held: held > 0 });
  const forkT = game.target({ by: 'magnet', kind: 'hold', pos: () => _t2b.set(10 - Math.sin(fork.rotation.z) * 3.9, 12 + Math.cos(fork.rotation.z) * 3.9, -103), range: 6, label: '按住：让齿轮倒转', canUse: (p) => !S.flags.v1 && p.pos.y < 14, onStart: () => audio.sfx('clang', { pos: fork.position }), onHold: () => { held = 0.12; } });
  const lev = lever(mats, scene, [8, 20, -117.2]);
  const lockV1 = () => { if (S.flags.v1) return; S.flags.v1 = true; audio.sfx('lever', { pos: lev.g.position }); say('bubu', '锁好了！上来吧，别磨蹭。', 2.2); say('tietie', '我这叫稳重。', 1.8); };
  S.solve.v1 = lockV1;
  game.target({ by: 'needle', kind: 'tap', pos: v3(8, 23.2, -117.2), range: 9, label: '拉下制动杆', canUse: (p) => !S.flags.v1 && p.pos.y > 18, onStart: lockV1 });
  // 旁边一个小齿轮跟着咬合（纯外观）
  const sm = new THREE.Mesh(gearGeo(10, { t: 2.6, spokes: 4 }), mats.get('copper')), sa = -1.35; sm.position.set(C.x + Math.cos(sa) * 14, C.y + Math.sin(sa) * 14, C.z); sm.receiveShadow = true; scene.add(sm);
  every((dt, t) => {
    forkT.enabled = !S.flags.v1; held -= dt; const good = S.flags.v1 || held > 0;
    omega = damp(omega, good ? 0.36 : -1.25, good ? 5 : 2.5, dt); theta += omega * dt;
    if ((tickT += Math.abs(omega) * dt) > pitch) { tickT = 0; audio.sfx('tick', { pos: C, volume: 0.5, pitch: good ? 0.8 : 1.3 }); }
    big.rotation.z = theta; sm.rotation.z = mesh2(theta, VN, 10, sa);
    fork.rotation.z = damp(fork.rotation.z, good ? 0.35 : Math.sin(t * 9) * 0.05, 10, dt); lev.set(S.flags.v1 ? 1 : 0, dt);
    teeth.forEach((c, i) => {
      let a = theta + i * pitch; a = Math.atan2(Math.sin(a), Math.cos(a));
      const e = a + pitch * 0.2; c.data.a = a; c.enabled = a > -1.25 && a < 1.02;
      c.setPose(_t1.set(C.x + Math.cos(e) * 8.9, C.y + Math.sin(e) * 8.9 - 0.13, C.z));
    });
    for (const p of [B, T]) if (p.alive && (p.ground === body || (p.ground?.data.tooth && p.ground.data.a > 0.95))) { p.launch([4.5, 5, 6]); audio.sfx('clang', { pos: p.pos }); } // 坐过头会被甩回下层
  });

  game.cameraHint({ pos: [2, 11, -103], radius: 5.5, yaw: Math.PI, pitch: 0.16, dist: 8.6 });
  game.cameraHint({ pos: [0, 11, -74.5], radius: 4.2, yaw: Math.PI, pitch: 0.14, dist: 5 });
  game.cameraHint({ pos: [2, 11, -86.5], radius: 8.4, yaw: 3.0, pitch: 0.42, dist: 8.5 });

  once(() => [B, T].some((p) => p.alive && p.pos.z < -73.5 && p.pos.z > -98), async () => {
    await game.cutscene([
      { from: [-10, 24, -76], to: [-7, 21, -80], look: [6, 14, -106], lookTo: [0, 14, -108], time: 4.2, say: ['bubu', '里面怎么比外面还大？', 2.2] },
      { from: [8, 13, -92], to: [6.5, 14, -94], look: [-5, 17, -108], time: 3.4, say: ['clock', '我骨架大。哎……别踩那儿，痒！嘿嘿嘿！', 2.8] },
    ]);
    game.objective('踩着齿轮往里走');
  });
  const mid = (p) => inBox(p, -7, 12.2, 10.5, 14, -105.2, -98.8);
  once(() => mid(B) && mid(T), () => { say('tietie', '这个齿轮转反了。我来按住它，你先上。', 3); say('bubu', '你要是松手，我跟你没完。', 2.2); game.objective('铁铁按住擒纵叉，布布踩着轮齿上去'); });
  once(() => S.flags.v1, () => game.objective('都到上层去'));
  hint(() => !S.flags.v1 && mid(B) && mid(T), 'clock', '铁皮的，按住右边那根叉。毛的，踩我的牙。');
  hint(() => !S.flags.v1 && B.pos.y > 18 && B.pos.z < -108 && B.pos.z > -121, 'tietie', '上面应该有根红头拉杆。拉它。', 25);
}

// ---------------------------------------------------------------- 三、摆锤大厅
function pendulumHall({ game, S, B, T, solid, hit, reg, rig, once, hint, every, say, inBox, chain, ringHook }) {
  const { scene, mats, fx, audio, world } = game;
  const PZ = -136, L = 22, PY = 43.3, FULL = 8;
  for (const s of [-1, 1]) {
    solid('pend', 'floor', [s * 12.8, 19.4, -138.2], [7.6, 1.2, 14.4], { bevel: 0.2 });
    for (const z of [-133, -143]) reg('pend').add('wood', rbox(1, 34, 1), [s * 12, 1.8, z]);
    reg('pend').add('brass', rbox(0.35, 0.18, 14.4, 0.05), [s * 9.2, 19.96, -138.2]);
    for (let i = 0; i < 5; i++) reg('pend').add(i % 2 ? 'paintYellow' : 'rubber', new THREE.BoxGeometry(1.5, 0.03, 0.62), [s * 10.15, 20.02, PZ + 1.24 - i * 0.62]); // 警戒条：摆锤会扫到的地方
  }
  // 去左边的挂钩、去右边的铁板
  rig((b) => ringHook(b, [-7.6, 28, -125], 0.6)); chain([-7.6, 29.2, -125], [-7.6, 52, -125]);
  game.target({ by: 'needle', kind: 'swing', pos: v3(-7.6, 28, -125), range: 14, label: '按住：荡到左边', canUse: (p) => p.pos.y > 14 && p.pos.z > -130 && p.pos.z < -108 });
  rig((b) => { b.add('steel', rbox(3.4, 3, 0.25, 0.08), [12.6, 22, -134.2]); b.add('paintTeal', rbox(2.2, 0.4, 0.1, 0.04), [12.6, 22.9, -134.05]); for (const x of [11.3, 13.9]) b.add('steelDark', rbox(0.4, 3.4, 0.4), [x, 21.7, -134.5]); });
  hit([12.6, 21.8, -134.4], [3.4, 3.6, 0.5], { surface: 'metal' });
  game.target({ by: 'magnet', kind: 'zip', pos: v3(12.6, 22.2, -133.2), range: 18, label: '吸到右边', canUse: (p) => p.pos.y > 19 && p.pos.z > -121 && p.pos.z < -108 });

  // 摆锤本体
  const pen = new THREE.Group(); pen.position.set(0, PY, PZ); scene.add(pen);
  { const b = new Batch(mats);
    b.add('steel', cylG(0.22, L - 2, 14), [0, -(L - 2) / 2, 0]); b.add('brass', cylG(0.42, 1.2, 18), [0, -L + 2.9, 0]);
    b.add('brass', lathe([[0, -0.75], [1.2, -0.72], [2.2, -0.45], [2.55, -0.12], [2.6, 0], [2.55, 0.12], [2.2, 0.45], [1.2, 0.72], [0, 0.75]], 56).rotateX(Math.PI / 2), [0, -L, 0]);
    b.add('copper', torus(1.7, 0.09, 8, 56), [0, -L, 0.62]); b.add('steel', cylG(0.95, 0.5, 32).rotateX(Math.PI / 2), [0, -L, 0.9]); b.add('paintTeal', torus(0.8, 0.08, 8, 32), [0, -L, 1.16]);
    b.add('brass', torus(0.6, 0.13, 10, 26), [0, -L + 5.1, 0.1]); b.build(pen); }
  reg('pend').add('steelDark', rbox(8, 1.6, 3), [0, PY + 0.6, PZ]).add('wood', rbox(35, 2, 2), [0, PY + 2.2, PZ]);
  const bob = v3(0, PY - L, PZ), ring = v3(0, PY - L + 5.1, PZ), pumps = [], energy = { needle: 0, magnet: 0 };
  let phase = 0, A = 2.4;
  const W = TAU / 3.6;
  S.pend = () => ({ A, x: bob.x, phase, full: !!S.flags.pend });
  const setFull = () => {
    if (S.flags.pend) return; S.flags.pend = true; pumps.forEach((t) => { t.enabled = false; });
    audio.sfx('clang', { pos: bob, pitch: 0.5 }); game.shake(0.45, bob); fx.sparks(bob, null, 30); say('clock', '哎哟——嘿嘿！别在我肚子里荡秋千！', 2.8); game.objective('搭摆锤的便车，两人换边');
  };
  S.solve.pend = setFull;
  const hall = (p) => p.pos.y > 16 && p.pos.z < -128 && p.pos.z > -146;
  for (const [by, sgn] of [['needle', -1], ['magnet', 1]]) pumps.push(game.target({
    by, kind: 'hold', pos: () => bob, range: 26, /* 摆到对面最远处也要抓得住 */ label: '过来时按住拉，走远就松', canUse: (p) => !S.flags.pend && p.pos.x * sgn > 7 && hall(p),
    onHold: (p, dt) => {
      const v = Math.cos(phase) * sgn; // >0：正朝自己这边来
      if (v <= 0) { A = Math.max(2.4, A + v * dt * 0.35); return; }
      energy[by] = 4.2;
      const cap = energy.needle <= 0 || energy.magnet <= 0 ? 4.6 : FULL; // 一个人拉不满
      if (A < cap) A = Math.min(cap, A + dt * 0.95 * v);
    },
  }));
  const rideT = game.target({ by: 'magnet', kind: 'zip', pos: () => _t5.set(bob.x, bob.y + 0.5, PZ + 1.75), range: 11, label: '吸上摆锤', canUse: (p) => S.flags.pend && hall(p) && Math.abs(bob.x - p.pos.x) < 9 });
  const hangT = game.target({ by: 'needle', kind: 'swing', pos: () => ring, range: 12.5, label: '按住：钉上摆锤', canUse: (p) => S.flags.pend && hall(p) && Math.abs(ring.x - p.pos.x) < 9 });
  S.ride = { rideT, hangT };
  // 地上的影子预警
  const shade = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.5, depthWrite: false })); shade.rotation.x = -Math.PI / 2; scene.add(shade);
  const grace = [0, 0]; let dirWas = 1;
  every((dt) => {
    phase += W * dt; energy.needle -= dt; energy.magnet -= dt;
    if (S.flags.pend) A = damp(A, FULL, 1.5, dt); else { A = Math.max(2.4, A - dt * 0.06); if (A > 7.4) setFull(); }
    const x = Math.sin(phase) * A, ang = Math.asin(clamp(x / L, -1, 1));
    pen.rotation.z = ang; bob.set(x, PY - Math.cos(ang) * L, PZ); ring.set(Math.sin(ang) * (L - 5.1), PY - Math.cos(ang) * (L - 5.1), PZ);
    const sg = Math.sign(Math.cos(phase)); if (sg !== dirWas) { dirWas = sg; if ([B, T].some((p) => Math.abs(p.pos.z - PZ) < 30)) { audio.sfx('swing', { pos: bob, volume: 0.4 + A / 14, pitch: 0.6 }); audio.sfx('tick', { pos: bob, volume: 0.7, pitch: 0.7 }); } }
    shade.visible = Math.abs(x) > 5.2; shade.position.set(Math.sign(x) * Math.max(9.9, Math.abs(x) + 1.4), 20.05, PZ); shade.scale.setScalar(Math.max(0.1, 0.6 + (Math.abs(x) - 5) * 0.3)); shade.material.opacity = clamp((Math.abs(x) - 5) * 0.2, 0, 0.6);
    for (const p of [B, T]) {
      if (p.active === rideT || p.active === hangT) { grace[p.id] = 1.2; continue; }
      grace[p.id] -= dt;
      if (S.flags.gates || grace[p.id] > 0 || !p.alive || Math.abs(p.pos.z - PZ) > 1.15) continue;
      const dx = p.pos.x - bob.x, dy = p.pos.y + 0.6 - bob.y;
      if (dx * dx + dy * dy < 2.95 * 2.95 && p.hurt(1, [bob.x, p.pos.y, PZ])) { p.vel.x = Math.sign(p.pos.x) * 9; audio.sfx('clang', { pos: p.pos }); }
    }
  });

  // 换边后的机关：左边只有铁铁能动，右边只有布布能动
  const gate = [-1, 1].map((s) => {
    const g = rig((b) => { for (let i = -3; i <= 3; i++) b.add('steelDark', cylG(0.16, 7, 10), [i * 0.95, 0, 0]); for (const y of [-2.6, 0, 2.6]) b.add('steel', rbox(6.8, 0.35, 0.35, 0.06), [0, y, 0]); });
    g.position.set(s * 12.8, 23.5, -145.6); return { g, col: world.addBox({ pos: [s * 12.8, 23.5, -145.6], size: [7.2, 7, 0.5], moving: true, data: { surface: 'metal' } }), y: 23.5 };
  });
  const devL = rig((b) => { b.add('steelDark', rbox(1.6, 3.4, 1.4, 0.1), [0, 1.7, 0]); }), valve = rig((b) => { b.add('paintTeal', torus(0.75, 0.14, 10, 30)); b.add('steel', rbox(1.4, 0.18, 0.14, 0.04)); b.add('steel', rbox(0.18, 1.4, 0.14, 0.04)); b.add('steel', cylG(0.2, 0.7, 14).rotateX(Math.PI / 2), [0, 0, -0.3]); });
  devL.position.set(-14.8, 20, -142.6); valve.position.set(-14.8, 22.4, -141.5); hit([-14.8, 21.7, -142.6], [1.6, 3.4, 1.4], { surface: 'metal' });
  const devR = lever(mats, scene, [14.8, 20, -142.6], 0.8);
  S.flags.devL = S.flags.devR = false;
  const useL = () => { if (S.flags.devL) return; S.flags.devL = true; audio.sfx('door', { pos: gate[1].g.position }); say('tietie', '布布，你那边的门，开了。', 2); };
  const useR = () => { if (S.flags.devR) return; S.flags.devR = true; audio.sfx('door', { pos: gate[0].g.position }); say('bubu', '给你开门了，不用谢！', 2); };
  S.solve.devL = useL; S.solve.devR = useR;
  game.target({ by: 'magnet', kind: 'tap', pos: v3(-14.8, 22.6, -141.3), range: 6, label: '拧开对面的门', canUse: () => !S.flags.devL, onStart: useL });
  game.target({ by: 'needle', kind: 'tap', pos: v3(14.8, 23, -142.4), range: 6, label: '拉开对面的门', canUse: () => !S.flags.devR, onStart: useR });
  every((dt) => {
    gate.forEach((o, i) => { o.y = damp(o.y, (i ? S.flags.devL : S.flags.devR) ? 30.8 : 23.5, 2.2, dt); o.g.position.y = o.y; o.col.setPose(_t1.set(o.g.position.x, o.y, -145.6)); });
    devR.set(S.flags.devR ? 1 : 0, dt); valve.rotation.z = damp(valve.rotation.z, S.flags.devL ? 5 : 0, 3, dt);
    if (S.flags.devL && S.flags.devR && !S.flags.gates) { S.flags.gates = true; S.saveRooms(); } // 换好边就存档，掉下去直接在正确的屋里复活
  });
  // 隔墙
  solid('pend', 'wood', [0, 24, -145.8], [18.4, 34, 1], { bevel: 0.15 }); for (const s of [-1, 1]) { solid('pend', 'wood', [s * 13, 41, -145.8], [8.4, 26.5, 1], { bevel: 0.15 }); solid('pend', 'wood', [s * 13, 13, -145.8], [8.4, 12, 1], { bevel: 0.15 }); }
  solid('pend', 'wood', [0, 47.5, -145.8], [18.4, 13, 1], { bevel: 0.15 });
  for (const s of [-1, 1]) reg('pend').add('brass', rbox(0.6, 8, 0.6, 0.12), [s * 9.1, 24, -145.2]);
  for (const y of [32, 38]) reg('pend').add('woodLight', rbox(35, 0.9, 0.5, 0.12), [0, y, -145.1]);

  game.cameraHint({ pos: [3.5, 20, -112.4], radius: 3.6, yaw: Math.PI, pitch: 0.2, dist: 4.8 }); // 背后就是大齿轮，镜头贴近些
  game.cameraHint({ pos: [2.5, 20, -117], radius: 6, yaw: Math.PI, pitch: 0, dist: 9 });
  game.cameraHint({ pos: [-2.6, 20, -117.6], radius: 3.4, yaw: -2.75, pitch: -0.04, dist: 9 });
  for (const s of [-1, 1]) { // 前半段看摆锤，后半段看机关和门
    game.cameraHint({ pos: [s * 12.6, 20, -134], radius: 5.6, yaw: -s * 2.1, pitch: 0.14, dist: 7.8 });
    game.cameraHint({ pos: [s * 12.8, 20, -142.4], radius: 4.4, yaw: Math.PI, pitch: 0.2, dist: 7 });
  }
  const up = (p) => inBox(p, -4.5, 11.5, 19, 24, -119.6, -110);
  once(() => up(B) && up(T), () => { game.cutscene([{ from: [6, 30, -116], to: [3, 28, -118], look: [0, 24, -136], time: 3.4, say: ['clock', '那是我的摆锤。八十年没停过，今天有点懒。', 2.8] }]); game.objective('布布荡去左边，铁铁吸去右边'); });
  once(() => B.pos.x < -8 && T.pos.x > 8 && hall(B) && hall(T), () => { say('tietie', '它朝谁来，谁就拉。一人一下。', 2.6); say('bubu', '荡秋千嘛，我懂！', 1.8); game.objective('轮流拉摆锤，让它荡起来'); });
  once(() => S.flags.pend && hall(B) && ((B.pos.x > 9 && B.grounded) || (hall(T) && T.pos.x < -9 && T.grounded)), () => say('bubu', '再来一次！不是，我是说……正事要紧。', 2.6));
  once(() => S.flags.gates, () => { say('clock', '……配合得还行。我是说，还能更糟。', 2.6); game.objective('穿过栅栏门'); });
  hint(() => !S.flags.pend && hall(B) && hall(T), 'clock', '摆锤朝你来就拉，走了就放。你一下，他一下。', 30);
  hint(() => S.flags.pend && !S.flags.gates && hall(B) && hall(T), 'clock', '机关在对面。搭我的摆锤换边。');
  hint(() => !S.flags.pend && (up(B) || up(T)), 'tietie', '布布用左边的挂钩，我吸右边的铁板。');
}

// ---------------------------------------------------------------- 四、对时
function timeRooms({ game, S, B, T, solid, hit, reg, rig, once, hint, every, say }) {
  const { scene, mats, fx, audio, stage, world } = game;
  solid('time', 'floor', [0, 19.4, -157], [34, 1.2, 22], { bevel: 0.2 });
  for (const s of [-1, 1]) { hit([s * 17, 32, -157], [1.4, 30, 23]); for (let z = -146.2; z > -168; z -= 3.6) reg('time_far').add('wood', rbox(0.7, 30, 3.56, 0.12), [s * 16.8, 32, z - 1.8], null, null, 0.16); }
  for (let x = -15; x <= 15; x += 3.75) reg('time_far').add('wood', rbox(3.7, 30, 0.9, 0.12), [x, 48.4, -162.7], null, null, 0.16);
  hit([0, 48.4, -162.7], [34, 30, 0.9]);
  solid('time', 'wood', [0, 25, -154], [0.8, 11, 15.6], { bevel: 0.15 }); reg('time').add('brass', rbox(1.1, 0.4, 15.7, 0.1), [0, 30.6, -154]);
  // 会沉下去的后墙，带两只表盘
  const wallG = new THREE.Group(), DY = -1.1; scene.add(wallG);
  { const b = new Batch(mats); for (let x = -15; x <= 15; x += 3.75) b.add('wood', rbox(3.7, 13.6, 0.9, 0.12), [x, 0, 0]); b.add('brass', rbox(33.6, 0.5, 1.2, 0.1), [0, 6.6, 0]);
    for (const s of [-1, 1]) { b.add('brass', torus(3.7, 0.32, 12, 64), [s * 8.3, DY, 0.6]); b.add('steelDark', cylG(3.7, 0.3, 56).rotateX(Math.PI / 2), [s * 8.3, DY, 0.42]); } b.build(wallG); }
  const wallCol = world.addBox({ pos: [0, 26.7, -162], size: [33.6, 13.6, 1], moving: true });
  const dial = (parent, x, y, z, r, tex, ry = 0, glow = 0) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 64), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, ...(glow ? { emissive: '#cfe0ff', emissiveMap: tex, emissiveIntensity: glow } : {}) })); m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = !glow; parent.add(m); };
  dial(wallG, -8.3, DY, 0.6, 3.5, clockFace()); dial(wallG, 8.3, DY, 0.6, 3.5, clockFace({ symbols: true }));
  const hand = (parent, x, y, z, len, w, mat, ry = 0) => { const h = new THREE.Group(), a = new THREE.Group(); a.add(part(mats, mat, rbox(w, len, 0.12, 0.05), 0, len * 0.42, 0), part(mats, mat, new THREE.ConeGeometry(w * 0.95, w * 2, 4).scale(1, 1, 0.4), 0, len * 0.92 + w, 0), part(mats, 'brass', cylG(w * 0.9, 0.2, 18).rotateX(Math.PI / 2))); h.add(a); h.position.set(x, y, z); h.rotation.y = ry; parent.add(h); return a; };
  const D = { hour: hand(wallG, -8.3, DY, 0.8, 1.7, 0.5, 'steelDark'), min: hand(wallG, -8.3, DY, 0.95, 2.9, 0.26, 'paintRed'), sym: hand(wallG, 8.3, DY, 0.85, 1.7, 0.4, 'paintRed') };
  // 右屋：月光照透的大钟面（从背面看，数字是反的），给铁铁的提示
  const hx = 16.3, hz = -154.5, hy = 24.9;
  dial(scene, hx - 0.02, hy, hz, 4, clockFace({ mirror: true, paper: '#dfe6ee' }), -Math.PI / 2, 0.85);
  const ringR = rig((b) => b.add('brass', torus(4.2, 0.36, 12, 64))); ringR.position.set(hx, hy, hz); ringR.rotation.y = -Math.PI / 2;
  const H = { hour: hand(scene, hx - 0.25, hy, hz, 2.0, 0.55, 'steelDark', -Math.PI / 2), min: hand(scene, hx - 0.4, hy, hz, 3.5, 0.28, 'paintRed', -Math.PI / 2) };
  lightBeam(scene, [16, 27, hz], [2, 20.4, hz + 1], 3.8, 4.6, '#b9d2ff', 0.3);
  stage.addLight({ type: 'point', pos: [11, 25, -153], color: '#a9c6ff', intensity: 130, distance: 24 });
  // 左屋：小符号盘，给布布的提示
  dial(scene, -16.28, 24.4, hz, 3, clockFace({ symbols: true, paper: '#e6cf9a' }), Math.PI / 2, 0.4);
  const ringL = rig((b) => b.add('copper', torus(3.15, 0.3, 12, 56))); ringL.position.set(-16.3, 24.4, hz); ringL.rotation.y = Math.PI / 2;
  H.sym = hand(scene, -16.05, 24.4, hz, 1.4, 0.34, 'paintRed', Math.PI / 2);
  stage.addLight({ type: 'point', pos: [-11, 26, -153], color: '#ffc27a', intensity: 120, distance: 22 });

  // 曲柄
  const crank = (x, z, mat) => {
    const g = new THREE.Group(), w = new THREE.Group(); g.add(part(mats, 'steelDark', cylG(0.4, 1.9, 16, 0.25), 0, 0.95, 0));
    w.add(part(mats, mat, torus(0.8, 0.13, 10, 32)), part(mats, 'steel', rbox(1.5, 0.16, 0.12, 0.04)), part(mats, 'steel', rbox(0.16, 1.5, 0.12, 0.04))); w.position.set(0, 2, 0.3); g.add(w); g.position.set(x, 20, z); scene.add(g);
    hit([x, 21.2, z], [0.8, 2.4, 0.6], { surface: 'metal' }); return w;
  };
  const C = { hour: crank(-12.6, -158.4, 'steelDark'), min: crank(-4.4, -158.4, 'paintRed'), sym: crank(8.3, -158.4, 'paintYellow') };
  const cur = { hour: 0, min: 0, sym: 0 }, show = { hour: 0, min: 0, sym: 0 }, N = { hour: 12, min: 12, sym: 6 };
  const ROUNDS = [{ hour: 4, min: 0, sym: 3 }, { hour: 8, min: 5, sym: 5 }];
  let cool = 0, ok = 0, sink = 0, round = 0;
  const turn = (k) => { if (S.flags.time || cool > 0) return; cur[k]++; const at = v3(k === 'sym' ? 8 : -8, 24, -160); audio.sfx('tick', { pos: at, pitch: k === 'min' ? 1.2 : 0.9 }); audio.sfx('gear', { pos: at, volume: 0.4 }); };
  S.time = { get round() { return round; }, cur, goal: () => ROUNDS[round] };
  const usable = (p, s) => !S.flags.time && cool <= 0 && p.pos.x * s > 0 && p.pos.z < -146 && p.pos.z > -163;
  game.target({ by: 'magnet', kind: 'tap', pos: v3(-12.6, 22.1, -157.9), range: 5.5, label: '拨黑色短针', canUse: (p) => usable(p, -1), onStart: () => turn('hour') });
  game.target({ by: 'magnet', kind: 'tap', pos: v3(-4.4, 22.1, -157.9), range: 5.5, label: '拨红色长针', canUse: (p) => usable(p, -1), onStart: () => turn('min') });
  game.target({ by: 'needle', kind: 'tap', pos: v3(8.3, 22.1, -157.9), range: 6.5, label: '转图案盘', canUse: (p) => usable(p, 1), onStart: () => turn('sym') });
  S.solve.time = () => { S.flags.time = true; };
  const match = () => Object.keys(N).every((k) => cur[k] % N[k] === ROUNDS[round][k]);
  every((dt, t) => {
    if (inRoom(B) || inRoom(T)) S.saveRooms();
    cool -= dt; const g = ROUNDS[round];
    for (const k of Object.keys(N)) { show[k] = damp(show[k], cur[k] / N[k], 14, dt); D[k].rotation.z = -show[k] * TAU; C[k].rotation.z = -show[k] * TAU * 2; }
    // 大钟面是从背面看的，所以指针也反着转
    const wob = cool > 0 ? Math.sin(t * 60) * 0.03 : 0;
    H.hour.rotation.z = damp(H.hour.rotation.z, (g.hour / 12) * TAU, 4, dt) + wob; H.min.rotation.z = damp(H.min.rotation.z, (g.min / 12) * TAU, 4, dt); H.sym.rotation.z = damp(H.sym.rotation.z, -(g.sym / 6) * TAU, 4, dt);
    ok = !S.flags.time && match() ? ok + dt : 0;
    if (ok > 0.7) {
      ok = 0; cool = 1.4; audio.sfx('musicbox', { pos: v3(0, 24, -158) }); audio.sfx('clang', { pos: v3(0, 24, -158), pitch: 0.6 }); game.shake(0.3); fx.dust(v3(-8, 28, -160), 2); fx.dust(v3(8, 28, -160), 2);
      if (round === 0) { round = 1; say('clock', '对。咳，再对一次，这回两根针都动。', 3); game.objective('再对一次：短针、长针、图案'); } else S.flags.time = true;
    }
    if (S.flags.time) sink = Math.min(1, sink + dt / 3.2);
    const y = 26.7 - smoothstep(sink, 0, 1) * 13.7; wallG.position.set(0, y, -162); wallCol.setPose(_t1.set(0, y, -162));
  });
  once(() => S.flags.time, () => { audio.sfx('door', { pos: v3(0, 24, -162) }); game.shake(0.5); say('bubu', '我说几点，你就拨几点。可以啊。', 2.4); say('tietie', '你说得清楚。这是夸奖。', 2.2); game.objective('站上大钟锤'); });
  const inRoom = (p) => p.alive && p.pos.z < -147 && p.pos.z > -163;
  once(() => inRoom(B) && inRoom(T), () => { say('tietie', '我这边有个钟，但不知道该拨几点。', 2.6); say('bubu', '我这边墙上有答案！我的图案呢？', 2.6); game.objective('互相报答案：对方墙上的，就是你要拨的'); });
  hint(() => !S.flags.time && inRoom(B) && inRoom(T), 'clock', '你的答案在他墙上，他的答案在你墙上。开口问！', 35);
  hint(() => !S.flags.time && ((inRoom(B) && B.pos.x < 0) || (inRoom(T) && T.pos.x > 0)), 'clock', '走错屋了。毛的去右边，铁皮的去左边，搭摆锤换。', 12);
  hint(() => !S.flags.time && round === 1 && inRoom(B), 'clock', '布布看的是钟的背面。认数字，别认左右。', 50);
  game.cameraHint({ pos: [8, 20, -154.5], radius: 7.8, yaw: 2.46, pitch: 0.02, dist: 9 });
  game.cameraHint({ pos: [-8, 20, -154.5], radius: 7.8, yaw: -2.46, pitch: 0.02, dist: 9 });
}

// ---------------------------------------------------------------- 五、钟锤电梯
function bellLift({ game, S, B, T, solid, hit, reg, rig, chain, once, hint, every, say, gears }) {
  const { scene, mats, fx, audio, stage, world } = game;
  const CX = 0, CZ = -174, Y0 = 20, TOP = 62, RAD = 5;
  // 井壁
  for (const s of [-1, 1]) { hit([s * 10.6, 42, -174], [1.4, 60, 24], { noCam: true }); for (let z = -163.2; z > -185; z -= 3.7) reg('shaft_far').add('wood', rbox(0.7, 50, 3.64, 0.12), [s * 10.4, 36.4, z - 1.8], null, null, 0.16); }
  hit([0, 42, -185.4], [22, 60, 1.4], { noCam: true }); for (let x = -9.2; x <= 9.3; x += 3.7) reg('shaft_far').add('wood', rbox(3.64, 50, 0.7, 0.12), [x, 36.4, -185.2], null, null, 0.16);
  for (let y = 33; y < 60; y += 9.5) { for (const s of [-1, 1]) reg('shaft').add('steelDark', rbox(0.7, 0.8, 21, 0.1), [s * 9.8, y, -174]); reg('shaft').add('steelDark', rbox(19, 0.8, 0.7, 0.1), [0, y, -184.6]); }
  for (const s of [-1, 1]) for (const z of [-168.4, -179.6]) reg('shaft').add('brass', cylG(0.28, 50, 14), [s * 6.6, 36.5, z]); // 导轨
  reg('shaft').add('wood', new THREE.BoxGeometry(22, 1, 18), [0, 6, -177]);
  gears.train({ m: 0.8, at: [-6, 30, -183.6], N: 18, speed: 0.5, links: [{ N: 12, a: 0.5 }, { N: 18, a: 0.9, mat: 'copper' }, { N: 24, a: 2.4 }, { N: 12, a: 0.9, mat: 'copper' }], t: 1.2 });
  gears.train({ m: 0.7, at: [9.1, 30, -173.6], N: 24, plane: 'yz', speed: -0.4, links: [{ N: 12, a: 1.2 }, { N: 18, a: 1.7, mat: 'copper' }], t: 1.2 });
  gears.train({ m: 0.7, at: [-9.1, 40, -174.6], N: 24, plane: 'yz', speed: 0.4, links: [{ N: 18, a: 1.4, mat: 'copper' }], t: 1.2 });

  // 钟锤平台
  const lift = rig((b) => {
    b.add('brass', lathe([[0, -6.4], [3, -6], [4.7, -4.9], [5, -4.4], [5, -0.4], [4.95, -0.12], [4.6, 0], [0, 0]], 56));
    for (const y of [-1.2, -3.6]) b.add('copper', torus(4.98, 0.14, 8, 64).rotateX(Math.PI / 2), [0, y, 0]);
    b.add('steelDark', torus(3.6, 0.05, 6, 56).rotateX(Math.PI / 2), [0, 0.02, 0]); b.add('steelDark', cylG(0.7, 0.5, 24), [0, 0.2, -4]); b.add('steelDark', torus(0.6, 0.16, 10, 24), [0, 0.9, -4]);
  });
  const liftCol = world.addCylinder({ pos: [CX, Y0 - 3, CZ], radius: RAD, height: 6, moving: true, data: { surface: 'metal', noCam: true } });
  const mainChain = chain([0, 1.4, 0], [0, 50, 0], 'steelDark', 1.6), cw = rig((b) => { b.add('steel', cylG(1.3, 6, 28)); for (const y of [2.6, -2.6]) b.add('brass', cylG(1.4, 0.4, 28), [0, y, 0]); });
  const cwChain = chain([0, 3, 0], [0, 50, 0], 'steelDark', 1.2);
  let y = Y0, speed = 0, state = 'wait', boardT = 0, ended = false, creak = 0, strike = 0;
  const stops = [{ y: 30.5, key: 'o1' }, { y: 41.5, key: 'o2' }, { y: 52, key: 'o3' }], at = (k) => state === k;
  S.lift = { get y() { return y; }, get state() { return state; } };
  const onLift = (p) => p.alive && Math.hypot(p.pos.x - CX, p.pos.z - CZ) < 5.2 && p.pos.y > y - 1 && p.pos.y < y + 4;
  const back = (p) => { p.teleport([p.id ? 1.6 : -1.6, y + 0.4, CZ + 0.5]); fx.poof(p.pos); };

  // 障碍一、三：对开挡板（只是外观；平台会先停在下面，不会压人）
  const shutter = (h, spring) => {
    const plates = [-1, 1].map((s) => {
      const g = rig((b) => { b.add('steel', rbox(9, 0.5, 13, 0.1), [s * 4.52, 0, 0]); for (let i = 0; i < 5; i++) b.add('paintYellow', rbox(0.7, 0.06, 1.6, 0.02), [s * 0.6, -0.27, -5 + i * 2.5], [0, 0.6, 0]); for (let i = 0; i < 4; i++) b.add('steelDark', cylG(0.22, 0.62, 6), [s * 8, 0, -5 + i * 3.3]); b.add('paintTeal', torus(0.55, 0.14, 10, 22).rotateY(Math.PI / 2), [s * 2.2, -0.7, -3]); });
      g.position.set(0, h, CZ); return g;
    });
    return { h, k: 0, held: 0, spring, set(k) { this.k = k; plates.forEach((g, i) => { g.position.x = (i ? 1 : -1) * k * 6.2; }); } };
  };
  const o1 = shutter(35.5), o3 = shutter(57, true);
  const pin = rig((b) => { b.add('paintRed', rbox(2.4, 0.4, 0.4, 0.08)); b.add('brass', torus(0.4, 0.1, 8, 20), [0, -0.6, 0]); }); pin.position.set(0, 35, CZ - 2.6); // 挂在镜头前方，不然瞄不到
  S.flags.pin = false;
  const pullPin = () => { if (S.flags.pin) return; S.flags.pin = true; audio.sfx('clang', { pos: pin.position }); fx.sparks(pin.position, null, 16); pin.visible = false; say('bubu', '插销拔了！铁铁，拉！', 1.8); };
  game.target({ by: 'needle', kind: 'tap', pos: v3(0, 34.3, CZ - 2.6), range: 12, label: '拔掉插销', canUse: () => at('o1') && !S.flags.pin, onStart: pullPin });
  const o1T = game.target({ by: 'magnet', kind: 'hold', pos: () => _t6.set(2.2 + o1.k * 5, 34.7, CZ - 3), range: 12, label: '按住：拉开挡板', canUse: () => at('o1') && S.flags.pin, onHold: () => { o1.held = 0.15; } });

  // 障碍二：缠住的链条。铁铁绷紧，布布才戳得断
  const knots = []; let taut = 0, swap = 0, sideM = 1;
  const tangle = (h, list, needs) => list.forEach(([x0, z0, x1, z1, at01]) => {
    const a = [x0, h + rnd(-0.6, 0.6), CZ + z0], b = [x1, h + rnd(-0.6, 0.6), CZ + z1];
    const k = { pos: v3(...a).lerp(v3(...b), at01), m: chain(a, b, 'rust', 1.15), h, cut: false, fall: 0 }; knots.push(k);
    game.target({ by: 'needle', kind: 'tap', pos: k.pos, range: 12, label: '戳断链条', canUse: () => !k.cut && needs(), onStart: () => { k.cut = true; audio.sfx('clang', { pos: k.pos, pitch: 1.3 }); fx.sparks(k.pos, null, 26); game.shake(0.3); if (h > 50 && left(h) > 0) swap = 0.55; } });
  });
  tangle(45.8, [[-9, -5, 9, -2, 0.66], [-9, -1.5, 9, -4.5, 0.3], [-3, -8, 2, 4, 0.36]], () => at('o2') && taut > 0);
  tangle(55.6, [[-9, -2, 9, -4.5, 0.62], [-9, -4.5, 9, -2, 0.32]], () => at('o3') && o3.k > 0.75);
  const left = (h) => knots.filter((k) => Math.abs(k.h - h) < 1 && !k.cut).length;
  const winch = rig((b) => { b.add('steel', cylG(0.9, 1, 28).rotateZ(Math.PI / 2)); b.add('paintTeal', torus(1.1, 0.16, 10, 30).rotateY(Math.PI / 2), [-0.5, 0, 0]); for (const r of [0, Math.PI / 2]) b.add('steel', rbox(0.16, 2.1, 0.2, 0.04), [-0.5, 0, 0], [r, 0, 0]); }); winch.position.set(8.6, 45, CZ - 3.4);
  const winchT = game.target({ by: 'magnet', kind: 'hold', pos: v3(8, 45, CZ - 3.4), range: 15, label: '按住：绷紧链条', canUse: () => at('o2') && left(45.8) > 0, onHold: (p, dt) => { taut = 0.15; winch.rotation.x += dt * 3; } });
  const o3T = game.target({ by: 'magnet', kind: 'hold', pos: () => _t7.set(sideM * (2.2 + o3.k * 5), 56.2, CZ - 3), range: 13, label: '按住：撑开挡板', canUse: () => at('o3') && left(55.6) > 0, onHold: () => { o3.held = 0.15; } });
  S.solve.o1 = () => { S.flags.pin = true; o1.set(1); }; S.solve.o2 = () => knots.forEach((k) => { if (k.h < 50) k.cut = true; }); S.solve.o3 = () => knots.forEach((k) => { k.cut = true; });

  // 掉落的零件：先有影子，再落下
  const drops = Array.from({ length: 6 }, (_, i) => {
    const m = rig((b) => { if (i % 2) b.add('steel', gearGeo(10, { t: 2, spokes: 4 }).scale(0.13, 0.13, 0.2).rotateX(Math.PI / 2)); else b.add('steelDark', cylG(0.6, 0.5, 6)).add('steel', cylG(0.3, 0.7, 12)); });
    const mark = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.7, 0.25), transparent: true, depthWrite: false })), fill = new THREE.Mesh(new THREE.CircleGeometry(1, 36), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.5, depthWrite: false }));
    for (const q of [mark, fill]) { q.rotation.x = -Math.PI / 2; q.visible = false; scene.add(q); } m.visible = false;
    return { m, mark, fill, t: -1, x: 0, z: 0, hit: false };
  });
  let dropT = 2, who = 0;
  const spawnDrop = () => {
    const q = drops.find((o) => o.t < 0); if (!q) return;
    const p = [B, T][who++ % 2], a = rnd(0, TAU), r = rnd(0, 1.3); q.t = 0; q.hit = false;
    q.x = clamp(p.pos.x + Math.cos(a) * r, -3.6, 3.6); q.z = clamp(p.pos.z + Math.sin(a) * r, CZ - 3, CZ + 3.6); audio.sfx('tick', { pos: p.pos, pitch: 1.5 });
  };

  // 大钟与钟楼
  const bell = new THREE.Group(); bell.position.set(0, 84, CZ - 2); scene.add(bell);
  bell.add(part(mats, 'brass', lathe([[7.4, -9], [7.6, -8.6], [6.4, -6], [5.2, -2], [4.6, 1], [3.4, 2.6], [0.8, 3.2], [0, 3.2]], 64)), part(mats, 'copper', torus(6.6, 0.2, 8, 64).rotateX(Math.PI / 2), 0, -6.4, 0), part(mats, 'steelDark', new THREE.SphereGeometry(1.4, 24, 18), 0, -9.4, 0), part(mats, 'steelDark', cylG(0.25, 9, 12), 0, -5, 0), part(mats, 'steelDark', torus(1, 0.3, 10, 24), 0, 4.2, 0));
  bell.children[0].material = mats.get('brass', { side: THREE.DoubleSide });
  const hammer = rig((b) => { b.add('wood', rbox(0.8, 14, 0.8, 0.1), [0, 7, 0]); b.add('steel', cylG(1.6, 3.6, 28).rotateZ(Math.PI / 2), [0, 14, 0]); }); hammer.position.set(15, 62, CZ - 2); hammer.rotation.z = -0.5;
  reg('belfry').add('wood', rbox(40, 1.6, 2), [0, 89, CZ - 2]); for (const [x, z] of [[-18, -160], [18, -160], [-18, -190], [18, -190]]) reg('belfry').add('wood', rbox(1.8, 34, 1.8), [x, 77, z]);
  { const s = new THREE.Shape(); s.moveTo(-19, -16); s.lineTo(19, -16); s.lineTo(19, 16); s.lineTo(-19, 16); s.closePath(); const h = new THREE.Path(); h.absarc(0, 0, 5.7, 0, TAU, true); s.holes.push(h); // 钟楼地板，中间留井口
    reg('belfry').add('floor', new THREE.ExtrudeGeometry(s, { depth: 0.8, bevelEnabled: false, curveSegments: 32 }).rotateX(-Math.PI / 2), [0, 61.1, CZ]).add('brass', torus(5.75, 0.22, 8, 64).rotateX(Math.PI / 2), [0, 61.95, CZ]); }
  for (const z of [-160, -190]) reg('belfry').add('woodLight', rbox(36, 1, 0.5), [0, 66, z]); for (const x of [-18, 18]) reg('belfry').add('woodLight', rbox(0.5, 1, 30), [x, 66, -175]);
  const moon = new THREE.Mesh(new THREE.CircleGeometry(9, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.7, 2.1), fog: false })); moon.position.set(14, 98, -250); scene.add(moon);
  { const a = []; for (let i = 0; i < 260; i++) a.push(rnd(-190, 190), rnd(66, 190), rnd(-290, -255)); // 钟楼外的星空
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#cfe0ff', size: 0.9, transparent: true, opacity: 0.85, fog: false, depthWrite: false }))); }
  lightBeam(scene, [8, 100, -186], [-2, 58, -172], 4, 9, '#cfe0ff', 0.3);
  const lamp = stage.addLight({ type: 'point', pos: [4, 26, -171], color: '#ffb566', intensity: 170, distance: 30 });
  fx.motes({ center: [0, 42, -174], size: [18, 50, 20], count: 260, color: '#ffd18a' });

  const start = () => { if (state !== 'wait') return; state = 'up'; audio.intensity?.(0.6); audio.sfx('lever', {}); game.shake(0.4); say('clock', '等等，那是我的钟锤！它一动，我就要打嗝——', 2.8); game.objective('站稳！一起升到钟楼'); };
  S.solve.lift = start;
  const arrive = (k) => {
    audio.sfx('clang', { pos: v3(0, y + 3, CZ), pitch: 0.7 }); game.shake(0.35);
    if (k === 'o1') { say('tietie', '挡板。有插销，归你；有铁皮，归我。', 2.6); game.objective('布布拔插销，铁铁拉开挡板'); }
    if (k === 'o2') { say('bubu', '链条缠住了！你绷紧，我来戳！', 2.4); game.objective('铁铁绷紧链条，布布戳断'); }
    if (k === 'o3') { say('tietie', '最后一关。我撑开，你动手，快！', 2.4); game.objective('铁铁撑开挡板，布布戳断链条'); audio.intensity?.(1); }
  };
  const finish = async () => {
    if (ended) return; ended = true; state = 'top'; game.ui.clearSay?.(); // 没说完的话让位给结尾
    audio.intensity?.(1); drops.forEach((q) => { q.t = -1; q.m.visible = q.mark.visible = q.fill.visible = false; });
    for (const p of [B, T]) if (!onLift(p) && p.alive) back(p);
    stage.setMood({ background: '#0c1628', fog: ['#17233a', 60, 260], sun: { color: '#cddcff', intensity: 3.4, dir: [0.4, 1, 0.5] } }, 1.2);
    B.yaw = 0.25; T.yaw = -0.25; B.pose('celebrate'); T.pose('celebrate');
    await game.cutscene([
      { from: [-13, 66, -160], to: [-11, 68, -161], look: [0, 64, -174], lookTo: [2, 76, -175], time: 2.6, say: ['bubu', '到顶了！铁铁，捂耳朵！', 1.8] },
      { from: [-24, 78, -148], to: [-30, 84, -140], look: [0, 76, -176], time: 4.4, onStart: () => { strike = 0.001; }, say: ['clock', '当——！嘿嘿……痛快。好久没响这么亮了。', 3] },
      { from: [4.6, 64.4, -168.4], to: [3.6, 63.8, -169.2], look: [0, 62.9, -174], time: 3.2, say: ['tietie', '刚才你喊的是“我们到了”。我听见了。', 2.6] },
      { from: [-3, 64.2, -168.6], to: [-2.6, 63.7, -169.4], look: [0, 62.8, -174], time: 3, say: ['bubu', '钟太响，你听错了。……走啦，搭档。', 2.6] },
    ]);
    B.pose(null); T.pose(null); S.finished = true; game.finishChapter();
  };
  every((dt, t) => {
    if (state === 'wait') { boardT = onLift(B) && onLift(T) ? boardT + dt : 0; if (boardT > 0.8) start(); }
    const next = stops.find((s) => !s.done);
    if (state === 'up') {
      const target = next ? next.y : TOP;
      speed = damp(speed, Math.min(next ? 2.2 : 3.6, Math.max(0.35, (target - y) * 1.6)), 2.5, dt); y = Math.min(target, y + speed * dt);
      if (y >= target - 0.02) { speed = 0; if (next) { state = next.key; arrive(next.key); } else finish(); }
    } else if ((state === 'o1' && o1.k >= 1) || (state === 'o2' && left(45.8) === 0) || (state === 'o3' && left(55.6) === 0)) {
      if (state === 'o3') { o3.gone = true; game.slowmo(0.4, 0.5); say('clock', '哈哈哈哈别挠了要响了要响了——', 2.4); }
      audio.intensity?.(state === 'o3' ? 1 : 0.8); audio.sfx('door', { pos: v3(0, y + 4, CZ) }); next.done = true; state = 'up'; game.objective('站稳！一起升到钟楼');
    }
    // 挡板
    for (const o of [o1, o3]) {
      o.held -= dt;
      if (o.gone) o.set(damp(o.k, 1.15, 5, dt));
      else if (o.k < 1 || o.spring) o.set(clamp(o.k + (o.held > 0 ? dt / 1.7 : -dt / (o.spring ? 1.2 : 4)), 0, 1));
    }
    taut -= dt; if (swap > 0 && (swap -= dt) <= 0) sideM = -sideM; o1T.enabled = at('o1'); winchT.enabled = at('o2'); o3T.enabled = at('o3') && swap <= 0;
    for (const k of knots) {
      if (!k.cut) { if (k.h < 50) k.m.position.y = taut > 0 ? 0.12 + Math.sin(t * 50) * 0.02 : Math.sin(t * 1.5 + k.pos.x) * 0.1 - 0.15; continue; }
      if (!k.m.visible) continue;
      k.fall += dt; k.m.position.y -= k.fall * 26 * dt; k.m.position.x += dt * 3; if (k.fall > 1.6) k.m.visible = false;
    }
    lift.position.set(CX, y, CZ); liftCol.setPose(_t1.set(CX, y - 3, CZ)); mainChain.position.set(0, y - 0.1, CZ - 4); cw.position.set(-8, 82 - y, -181.6); cwChain.position.copy(cw.position); lamp.position.set(4, y + 6.5, -170);
    if (state === 'up' && (creak -= dt) < 0) { creak = 0.55; audio.sfx('gear', { pos: lift.position, volume: 0.5 }); }
    // 掉下去或在别处复活的人送回平台
    if (state !== 'wait' && !ended) for (const p of [B, T]) if (p.alive && (p.pos.y < y - 4.5 || Math.hypot(p.pos.x - CX, p.pos.z - CZ) > 8.6)) back(p);
    // 落物
    if (!ended && state !== 'wait' && y > 31 && (dropT -= dt) < 0) { dropT = state === 'o3' ? 1.35 : y > 42 ? 1.7 : 2.1; spawnDrop(); }
    for (const q of drops) {
      if (q.t < 0) continue;
      q.t += dt; const vis = q.t < 1.25;
      q.mark.visible = q.fill.visible = vis; q.mark.position.set(q.x, y + 0.06, q.z); q.fill.position.set(q.x, y + 0.05, q.z); q.fill.scale.setScalar(Math.max(0.05, q.t / 1.25));
      q.m.visible = q.t > 0.75;
      if (vis) q.m.position.set(q.x, y + 0.35 + (1 - clamp((q.t - 0.75) / 0.5, 0, 1) ** 2) * 14, q.z);
      else {
        if (!q.hit) { q.hit = true; q.m.position.set(q.x, y + 0.35, q.z); audio.sfx('clang', { pos: q.m.position }); fx.land(v3(q.x, y, q.z), 0.9); game.shake(0.18, q.m.position); for (const p of [B, T]) if (p.alive && Math.hypot(p.pos.x - q.x, p.pos.z - q.z) < 1.2 && p.pos.y < y + 1.6) p.hurt(1, q.m.position); }
        const f = q.t - 1.25; q.m.position.set(q.x + Math.sign(q.x || 1) * f * 9, y + 0.4 + f * 7 - f * f * 16, q.z);
      }
      q.m.rotation.x += dt * 5; q.m.rotation.z += dt * 3;
      if (q.t > 2.6) { q.t = -1; q.m.visible = false; }
    }
    // 敲钟
    if (strike > 0) {
      const was = strike; strike += dt; hammer.rotation.z = strike < 0.35 ? lerp(-0.5, 0.42, (strike / 0.35) ** 2) : damp(hammer.rotation.z, -0.3, 2, dt);
      if (was < 0.35 && strike >= 0.35) {
        audio.sfx('explosion', { volume: 0.5, pitch: 0.7 }); audio.sfx('musicbox', { pitch: 0.4 }); audio.sfx('clang', { pitch: 0.3 }); game.shake(1);
        fx.shockwave(v3(0, 77, CZ - 2), 34, '#ffd79a'); fx.shockwave(v3(0, 63, CZ), 20, '#ffe9c4'); for (let i = 0; i < 12; i++) fx.dust(v3(rnd(-14, 14), 86, CZ + rnd(-12, 12)), 3);
      }
      if (strike > 0.35) bell.rotation.z = Math.sin((strike - 0.35) * 5) * 0.16 * Math.exp(-(strike - 0.35) * 0.5);
    }
  });
  hint(() => at('o1'), 'clock', '毛的拔插销，铁的拉挡板。快点，卡着呢！', 25);
  hint(() => at('o2'), 'clock', '右边的绞盘！铁皮的按住别松！', 25);
  hint(() => at('o3'), 'clock', '断一根就换边拉！撑住！', 25);
  hint(() => state === 'wait' && (B.pos.z < -163 || T.pos.z < -163), 'clock', '两个人都站上去，它才动。', 30);
  game.cameraHint({ pos: [0, 20, -173], radius: 9, yaw: Math.PI, pitch: 0.42, dist: 9.5 });
  for (let h = 30; h <= 62; h += 6) game.cameraHint({ pos: [0, h, -173], radius: 9, yaw: Math.PI, pitch: 0.34, dist: 10 });
}
