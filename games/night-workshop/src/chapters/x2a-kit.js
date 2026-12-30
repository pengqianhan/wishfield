// 第二章三个新关卡（x2a、x2b、x2c）共用的搭景工具：几何、合并、齿轮组、链条、光柱、钟面。大部分抄自 ch2.js，画面才接得上。
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const PI = Math.PI, TAU = PI * 2;
export const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;
export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const ease = (t) => t * t * (3 - 2 * t);
const Z = v3(0, 0, 1);
// 固定种子，保证每次布景一样
let seed = 7;
export const reseed = (n = 7) => { seed = n; };
export const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };

// ---------------------------------------------------------------- 几何工具
// 按每个三角形的朝向投影 UV；木纹（v 方向）顺着最长的边
export function boxUV(g, s = 0.25, ox = 0, oy = 0) {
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
export const rbox = (w, h, d, r = 0.07, seg = 1) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w * 0.45, h * 0.45, d * 0.45));
export const cylG = (r, h, seg = 24, r2 = r) => new THREE.CylinderGeometry(r2, r, h, seg);
export const lathe = (pts, seg = 48) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg);
export const torus = (r, t, a = 10, b = 40, arc = TAU) => new THREE.TorusGeometry(r, t, a, b, arc);
export const ball = (r, a = 20, b = 14) => new THREE.SphereGeometry(r, a, b);
export const tube = (pts, r, seg = 32, n = 8, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => v3(...p)), closed), seg, r, n, closed);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _one = v3(1, 1, 1), _col = new THREE.Color();
const quat = (rot) => (rot?.isQuaternion ? rot : _q.setFromEuler(_e.set(...(rot ?? [0, 0, 0]))));

// 木头分深浅：墙和柜体是中性深棕，能走的地面用浅木，一眼看得出路
export const WOODS = { wood: ['wood', { color: new THREE.Color(0.85, 1.22, 1.3) }], floor: ['woodLight', { color: new THREE.Color(0.6, 0.53, 0.44) }] };
export const matOf = (mats, m) => (typeof m !== 'string' ? m : WOODS[m] ? mats.get(...WOODS[m]) : mats.get(m));
// 同材质的静态几何合成一个网格
export class Batch {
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
export function gearGeo(N, { t = 2, spokes = 5, solid = false } = {}) {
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
export class GearWorks {
  constructor(game, parent) { this.game = game; this.parent = parent ?? game.scene; this.trains = []; this.pool = new Map(); this.dummy = new THREE.Object3D(); }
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
      this.parent.add(s.mesh);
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
export const mesh2 = (th, Na, Nb, a) => a + Math.PI - (TAU / Nb) * (0.5 - (a - th) / (TAU / Na));

// 体积光柱
export function lightBeam(scene, a, b, r0, r1, color, power = 0.35) {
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

// ---------- 贴图 ----------
export const ROMAN = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export function clockFace({ paper = '#e9dfc4', ink = '#1d1a16' } = {}) {
  return canvasTex(1024, 1024, (x, w) => {
    const R = w / 2; x.translate(R, R);
    const g = x.createRadialGradient(0, 0, R * 0.1, 0, 0, R); g.addColorStop(0, paper); g.addColorStop(0.8, paper); g.addColorStop(1, '#8f7f5c');
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, R, 0, TAU); x.fill();
    for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(80,60,30,${rnd(0.01, 0.05)})`; const a = rnd(0, TAU), r = R * Math.sqrt(rnd()); x.beginPath(); x.arc(Math.cos(a) * r, Math.sin(a) * r, rnd(1, 16), 0, TAU); x.fill(); }
    x.strokeStyle = x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const [r, l] of [[0.95, 9], [0.87, 4], [0.5, 3]]) { x.lineWidth = l; x.beginPath(); x.arc(0, 0, R * r, 0, TAU); x.stroke(); }
    for (let i = 0; i < 60; i++) { x.save(); x.rotate((i / 60) * TAU); x.fillRect(-3, -R * 0.95, i % 5 ? 4 : 9, R * 0.08); x.restore(); }
    x.font = `600 ${R * 0.2}px "Times New Roman", serif`;
    ROMAN.forEach((s, i) => { x.save(); x.rotate((i / 12) * TAU); x.translate(0, -R * 0.7); x.fillText(s, 0, 0); x.restore(); });
  });
}

// ---------- 每关一份的搭景助手 ----------
// flow 是 createFlow(game) 的返回值；分段名在 K.area(name, z0, z1, far) 里登记，之后 K.reg(name) 就把静态东西并进那一段
export function createBuilder(game, flow) {
  const { scene, world, mats } = game;
  const areas = new Map(), bags = new Map();
  const K = {
    area(name, z0, z1, far) { areas.set(name, flow.section(z0, z1, far)); return areas.get(name); },
    parent: (name) => areas.get(name) ?? scene,
    // 名字后面加 _far：不投影的背景
    reg(name) { if (!bags.has(name)) bags.set(name, new Batch(mats)); return bags.get(name); },
    flush() { for (const [name, b] of bags) b.build(areas.get(name.replace('_far', '')) ?? scene, !name.endsWith('_far')); bags.clear(); },
    hit(pos, size, { rot, surface = 'wood', noCam, oneWay, moving, bounce } = {}) {
      const c = world.addBox({ pos, size, rot, oneWay, moving, bounce, data: { surface } }); if (noCam) c.data.noCam = true; return c;
    },
    solid(name, mat, pos, size, o = {}) {
      K.reg(name).add(mat, rbox(...size, o.bevel ?? 0.1), pos, o.rot, o.color);
      return K.hit(pos, size, { surface: typeof mat === 'string' && /steel|brass|copper|rust|paint/.test(mat) ? 'metal' : mat === 'paper' || mat === 'fabric' ? 'paper' : 'wood', ...o });
    },
    // 会动的组合件：同材质合并，返回 Group
    rig(build, { cast = true, parent = scene } = {}) { const g = new THREE.Group(), b = new Batch(mats); build(b); b.build(g, cast); parent.add(g); return g; },
    chain(a, b, { mat = 'steelDark', s = 1, parent = scene } = {}) {
      a = v3(...a); b = v3(...b);
      const n = Math.max(2, Math.round(a.distanceTo(b) / (0.42 * s))), mesh = new THREE.InstancedMesh(torus(0.2, 0.06, 5, 10).scale(0.8, 1.35, 1), mats.get(mat), n), o = new THREE.Object3D();
      const q = new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), b.clone().sub(a).normalize());
      for (let i = 0; i < n; i++) { o.position.copy(a).lerp(b, (i + 0.5) / n); o.quaternion.copy(q).multiply(_q.setFromAxisAngle(v3(0, 1, 0), ((i % 2) * PI) / 2)); o.scale.setScalar(s); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); }
      mesh.computeBoundingSphere(); parent.add(mesh); return mesh;
    },
    // 复活不会清掉"坐在什么上面"，这里统一收拾
    dismountDead() { for (const p of game.players) if (!p.alive && p.rider) { p.rider = null; p.pose(null); } },
    inBox: (p, x0, x1, z0, z1, y0 = -99, y1 = 99) => p.alive && p.pos.x >= x0 && p.pos.x <= x1 && p.pos.z <= z0 && p.pos.z >= z1 && p.pos.y >= y0 && p.pos.y <= y1, // z0 > z1
  };
  return K;
}
