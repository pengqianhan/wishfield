// 棋盘的零件：棋子造型（车削 + 实例化）、棋盘格、地上的红格子。规则在 x2a.js。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { boxUV, rbox, cylG, lathe, torus, ball, tube, v3, PI, TAU } from './x2a-kit.js';

export const CELL = 3;
const flat = (g, m) => { let q = g.index ? g.toNonIndexed() : g; q = boxUV(q, 0.3); for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); q.clearGroups(); if (m) q.applyMatrix4(m); return q; };
const at = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => flat(g, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));

// ---------- 造型：每种棋子分 body（木头）、trim（黄铜圈）、felt（底垫和围巾）三种材质 ----------
const base = (r, h = 0.62) => [[0, 0], [r * 0.96, 0], [r, 0.08], [r, 0.26], [r * 0.93, 0.36], [r * 0.95, 0.42], [r * 0.86, 0.52], [r * 0.7, h]];
const HORSE = (() => { // 马头侧影：x 朝前
  const s = new THREE.Shape(); s.moveTo(-0.62, 0);
  s.bezierCurveTo(-0.95, 0.55, -0.98, 1.25, -0.6, 1.85); s.bezierCurveTo(-0.45, 2.1, -0.28, 2.22, -0.16, 2.3); s.lineTo(-0.1, 2.62); s.lineTo(0.12, 2.32);
  s.bezierCurveTo(0.42, 2.2, 0.6, 1.98, 0.78, 1.72); s.bezierCurveTo(0.98, 1.5, 1.12, 1.36, 1.08, 1.16); s.bezierCurveTo(1.05, 0.98, 0.86, 0.94, 0.7, 1.02); s.bezierCurveTo(0.5, 1.12, 0.36, 1.12, 0.22, 1.06);
  s.bezierCurveTo(0.34, 0.78, 0.6, 0.5, 0.62, 0); s.closePath(); return s;
})();
export const TYPES = {
  pawn: { rad: 0.92, h: 2.15, top: 2.15, seat: 2.1 }, rook: { rad: 1.06, h: 2.5, top: 2.5, seat: 2.36 }, knight: { rad: 1.04, h: 3.1, top: 2.9, seat: 2.98 },
  bishop: { rad: 1, h: 3.3, top: 3.1, seat: 3 }, queen: { rad: 1.1, h: 3.9, top: 3.7, seat: 3.6 }, king: { rad: 1.14, h: 4.3, top: 3.9, seat: 3.9 },
};
function shape(type) {
  const body = [], trim = [], felt = [];
  const ringAt = (r, y, t = 0.07) => trim.push(at(torus(r, t, 7, 32), 0, y, 0, PI / 2));
  if (type === 'pawn') { body.push(at(lathe([...base(0.92), [0.46, 0.8], [0.34, 1.1], [0.32, 1.3], [0.54, 1.4], [0.54, 1.48], [0.3, 1.52], [0, 1.52]], 28)), at(ball(0.44, 24, 16), 0, 1.82)); ringAt(0.55, 1.44, 0.05); }
  if (type === 'rook') {
    body.push(at(lathe([...base(1.06), [0.72, 0.9], [0.66, 1.4], [0.7, 1.7], [0.92, 1.86], [0.94, 2.0], [0.94, 2.16], [0.62, 2.16], [0.6, 2.08], [0, 2.08]], 32)));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; body.push(at(rbox(0.5, 0.36, 0.3, 0.05), Math.sin(a) * 0.79, 2.3, Math.cos(a) * 0.79, 0, a)); }
    ringAt(0.94, 1.9, 0.07); ringAt(0.74, 0.86, 0.06);
  }
  if (type === 'knight') {
    body.push(at(lathe([...base(1.04), [0.78, 0.72], [0.78, 0.82], [0, 0.82]], 32)));
    const g = new THREE.ExtrudeGeometry(HORSE, { depth: 0.5, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.14, bevelSegments: 3, curveSegments: 8 }); g.translate(0, 0, -0.25);
    body.push(at(g, 0, 0.74, 0, 0, -PI / 2)); // 脸朝 +Z
    for (let i = 0; i < 6; i++) { const k = i / 5; body.push(at(rbox(0.2, 0.34, 0.3, 0.05), 0, 1.3 + k * 1.62, -0.84 + k * k * 0.62, -0.7 + k * 0.9)); } // 鬃毛
    for (const s of [-1, 1]) trim.push(at(ball(0.1, 12, 8), s * 0.38, 2.5, 0.42));
    ringAt(0.8, 0.78, 0.07);
  }
  if (type === 'bishop') { body.push(at(lathe([...base(1), [0.5, 0.9], [0.36, 1.4], [0.34, 1.75], [0.6, 1.88], [0.6, 1.98], [0.36, 2.04], [0.52, 2.35], [0.5, 2.62], [0.3, 2.92], [0.08, 3.08], [0, 3.08]], 28)), at(ball(0.15, 14, 10), 0, 3.16)); felt.push(at(rbox(0.12, 0.62, 0.7, 0.04), 0.26, 2.64, 0.1, 0, 0, -0.5)); ringAt(0.6, 1.93, 0.06); }
  if (type === 'queen') {
    body.push(at(lathe([...base(1.1), [0.62, 0.9], [0.42, 1.5], [0.38, 2.1], [0.66, 2.26], [0.66, 2.38], [0.42, 2.46], [0.52, 2.8], [0.76, 3.26], [0.6, 3.3], [0.4, 3.12], [0, 3.1]], 32)));
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; trim.push(at(ball(0.13, 12, 8), Math.sin(a) * 0.72, 3.4, Math.cos(a) * 0.72)); }
    body.push(at(ball(0.3, 18, 12), 0, 3.36)); trim.push(at(ball(0.15, 14, 10), 0, 3.74)); ringAt(0.67, 2.32, 0.08);
  }
  if (type === 'king') {
    body.push(at(lathe([...base(1.14), [0.68, 0.95], [0.48, 1.6], [0.44, 2.3], [0.74, 2.46], [0.74, 2.6], [0.48, 2.68], [0.56, 3.05], [0.7, 3.4], [0.5, 3.52], [0, 3.62]], 32)));
    trim.push(at(rbox(0.2, 0.84, 0.18, 0.04), 0, 3.98), at(rbox(0.62, 0.2, 0.18, 0.04), 0, 4.06)); ringAt(0.75, 2.53, 0.09); ringAt(0.72, 3.4, 0.06);
  }
  const R = TYPES[type].rad; felt.push(at(cylG(R * 0.97, 0.05, 28), 0, 0.025));
  return { body: mergeGeometries(body), trim: mergeGeometries(trim), felt: mergeGeometries(felt) };
}
const cache = {};
const geoOf = (type) => (cache[type] ??= shape(type));

// 木头底子换颜色：照片贴图偏橙，用冷色拉回来
export const LOOK = {
  white: (m) => ({ body: m.get('woodLight', { color: new THREE.Color(1.8, 1.95, 2.15), dust: 0.02 }), trim: m.get('brass'), felt: m.get('felt', { color: '#4f7a4a' }) }),
  black: (m) => ({ body: m.get('wood', { color: new THREE.Color(0.5, 0.62, 0.92), dust: 0.02 }), trim: m.get('copper'), felt: m.get('felt', { color: '#a02a22' }) }),
};

// 一组棋子：同种同色共用一个 InstancedMesh。piece.obj 是它的位置朝向，改完由 sync() 写进去
export class PieceSet {
  constructor(game, parent) { Object.assign(this, { game, parent, list: [], pools: new Map() }); }
  add(type, side, opts = {}) {
    const p = { type, side, obj: new THREE.Object3D(), show: true, ...TYPES[type], ...opts }; this.list.push(p);
    const k = `${type}|${side}`; if (!this.pools.has(k)) this.pools.set(k, []); this.pools.get(k).push(p); return p;
  }
  build() {
    this.meshes = [];
    for (const [k, list] of this.pools) {
      const [type, side] = k.split('|'), g = geoOf(type), look = LOOK[side](this.game.mats);
      for (const part of ['body', 'trim', 'felt']) { const m = new THREE.InstancedMesh(g[part].clone(), look[part], list.length); m.castShadow = part === 'body'; m.receiveShadow = true; m.frustumCulled = false; this.parent.add(m); this.meshes.push([m, list]); }
    }
    this.sync();
  }
  sync() {
    for (const p of this.list) { if (p.show) p.obj.updateMatrix(); else p.obj.matrix.makeScale(0, 0, 0).setPosition(0, -500, 0); }
    for (const [m, list] of this.meshes) { list.forEach((p, i) => m.setMatrixAt(i, p.obj.matrix)); m.instanceMatrix.needsUpdate = true; }
  }
}

// ---------- 棋盘：格子实例化，四周黄铜镶边 ----------
export class Board {
  // x0 左边缘，z0 近端（往 -Z 铺），y 台面高度；hole(c, r) 为真的格子不铺
  constructor(game, K, name, { cols, rows, z0, x0 = -(cols * CELL) / 2, y = 0, hole = () => false, rails = true, gate = null }) {
    Object.assign(this, { cols, rows, x0, z0, y, z1: z0 - rows * CELL });
    const w = cols * CELL, d = rows * CELL, zc = z0 - d / 2, xc = x0 + w / 2, B = K.reg(name), mats = game.mats, lists = [[], []];
    this.mid = v3(xc, y, zc);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (!hole(c, r)) lists[(c + r) % 2].push(this.at(c, r));
    const tile = flat(rbox(CELL - 0.07, 0.3, CELL - 0.07, 0.05, 1)), o = new THREE.Object3D(), tint = new THREE.Color();
    // 白格枫木，黑格乌木，都上过清漆，月光下有反光
    const mat = [mats.get('wood', { color: new THREE.Color(0.42, 0.52, 0.78), dust: 0.02 }), mats.get('woodLight', { color: new THREE.Color(1.45, 1.7, 2.05), dust: 0.03 })];
    lists.forEach((list, k) => {
      const m = new THREE.InstancedMesh(tile.clone(), mat[k], list.length);
      list.forEach((p, i) => { o.position.set(p.x, y - 0.15, p.z); o.rotation.y = ((i * 7) % 4) * (PI / 2); o.updateMatrix(); m.setMatrixAt(i, o.matrix); const j = 0.88 + ((i * 37) % 17) / 70; m.setColorAt(i, tint.setRGB(j, j, j)); });
      m.receiveShadow = true; m.computeBoundingSphere(); K.parent(name).add(m);
    });
    B.add('wood', rbox(w + 1.5, 1.1, d + 1.5, 0.12), [xc, y - 0.86, zc]);
    for (const s of [-1, 1]) {
      B.add('brass', rbox(0.1, 0.1, d + 0.1, 0.03), [xc + s * (w / 2 + 0.06), y - 0.03, zc]); B.add('brass', rbox(w + 0.2, 0.1, 0.1, 0.03), [xc, y - 0.03, zc + s * (d / 2 + 0.06)]);
      B.add('wood', rbox(0.66, 0.36, d + 1.4, 0.1), [xc + s * (w / 2 + 0.44), y - 0.16, zc]); B.add('wood', rbox(w + 0.2, 0.34, 0.62, 0.1), [xc, y - 0.17, zc + s * (d / 2 + 0.42)]);
    }
    K.hit([xc, y - 0.7, zc], [w + 1.5, 1.4, d + 1.5], { surface: 'wood' });
    if (rails) for (const s of [-1, 1]) { // 左右两边的黄铜护栏：挡住被撞飞的人
      const x = xc + s * (w / 2 + 0.44), n = Math.round(d / 1.5);
      for (let i = 0; i <= n; i++) { const z = z0 - (d * i) / n; if (gate && Math.abs(z - gate[0]) < gate[1]) continue; B.add('brass', cylG(0.07, 0.95, 8), [x, y + 0.45, z]); B.add('brass', ball(0.12, 8, 6), [x, y + 1.0, z]); }
      for (const [a, b] of gate ? [[z0, gate[0] + gate[1]], [gate[0] - gate[1], z0 - d]] : [[z0, z0 - d]]) { B.add('brass', rbox(0.09, 0.09, a - b, 0.03), [x, y + 0.82, (a + b) / 2]); K.hit([x, y + 0.6, (a + b) / 2], [0.3, 1.3, a - b], { surface: 'metal', noCam: true }); }
    }
  }
  at(c, r, out = v3()) { return out.set(this.x0 + (c + 0.5) * CELL, this.y, this.z0 - (r + 0.5) * CELL); }
  cell(p) { return [Math.floor((p.x - this.x0) / CELL), Math.floor((this.z0 - p.z) / CELL)]; }
  has(c, r) { return c >= 0 && r >= 0 && c < this.cols && r < this.rows; }
}

// ---------- 地上的标记：红=敌人要踩，金/青=自己的落点，白=目标星 ----------
// 每个标记 { x, y, z, kind, k 进度 0..1, a 透明度 }；一整盘一个绘制
export const MARK = { red: 0, gold: 1, teal: 2, star: 3, trap: 4 }; // trap 的 k：0 橙 1 青 2 双色；w：正被拉开
export class Marks {
  constructor(parent, max = 48) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(CELL - 0.12, CELL - 0.12).rotateX(-PI / 2);
    g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv;
    this.pos = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); this.dat = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    g.setAttribute('iPos', this.pos); g.setAttribute('iDat', this.dat); g.instanceCount = 0;
    this.max = max; this.n = 0; this.u = { uT: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: this.u,
      vertexShader: 'attribute vec3 iPos; attribute vec4 iDat; varying vec2 u; varying vec4 d; void main(){ u=uv*2.-1.; d=iDat; gl_Position=projectionMatrix*modelViewMatrix*vec4(position+iPos,1.); }',
      fragmentShader: `uniform float uT; varying vec2 u; varying vec4 d;
        float box(vec2 p,float r){ vec2 q=abs(p); return max(q.x,q.y)-r; }
        void main(){
          float kind=d.x, k=d.y, b=box(u,.93), w=.02; vec3 c; float a=0.;
          float edge=smoothstep(w,-w,b)*smoothstep(-.10-w,-.10+w,b);
          if(kind<.5){ // 红格：里面的方块长满就要落子；斜纹警戒
            c=vec3(1.9,.10,.05); float fill=smoothstep(w,-w,box(u,.93*k)), s=step(.5,fract((u.x+u.y)*1.6-uT*.35));
            a=.42+edge*.58+fill*(.36+.2*s); a*=mix(1.,.72+.28*sin(uT*18.),smoothstep(.72,.9,k)); }
          else if(kind<2.5){ // 自己的落点
            c=kind<1.5?vec3(2.4,1.25,.28):vec3(.25,1.75,1.55); float r=length(u); float ring=smoothstep(.06,.0,abs(r-mix(.86,.3,d.w))); float dot=smoothstep(.2,.14,r);
            a=mix(.05+edge*.18+dot*.25, .22+edge+ring+dot, k); }
          else if(kind<3.5){ // 目标星
            c=mix(vec3(.75,1.0,1.7),vec3(2.2,1.7,.6),k); float an=atan(u.x,-u.y), r=length(u), st=cos(floor(.5+an/1.2566)*1.2566-an)*r; float r2=mix(.62,.27,abs(fract(an/1.2566)-.5)*0.+abs(sin(an*2.5)));
            float star=smoothstep(.03,-.03,r-r2*(1.+.05*sin(uT*3.))); a=.10+edge*.6+star*(.65+.35*k); }
          else { // 陷阱格：斜纹 + 四角
            vec3 o=vec3(2.,.95,.25), m=vec3(.22,1.5,1.35); float s=step(.5,fract((u.x-u.y)*1.5)); c=k<.5?o:k<1.5?m:mix(o,m,step(0.,u.x)); a=edge*.8+s*(.14+.4*d.w); }
          gl_FragColor=vec4(c,clamp(a,0.,1.)*d.z);
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; parent.add(this.mesh);
  }
  begin(t) { this.n = 0; this.u.uT.value = t; }
  put(p, kind, k = 0, a = 1, w = 0) { if (this.n >= this.max || a <= 0.01) return; this.pos.setXYZ(this.n, p.x, p.y + 0.03, p.z); this.dat.setXYZW(this.n++, kind, k, a, w); }
  end() { this.mesh.geometry.instanceCount = this.n; this.pos.needsUpdate = this.dat.needsUpdate = true; }
}

// 节拍器：木头金字塔 + 摆杆。k = 这一拍走了多少
export function metronome(K, pos, s = 1, parent) {
  const g = K.rig((b) => { b.add('wood', new THREE.CylinderGeometry(0.42 * s, 1.15 * s, 3.4 * s, 4, 1).rotateY(PI / 4), [0, 1.8 * s, 0], null, null, 0.4); b.add('woodLight', rbox(2.1 * s, 0.3 * s, 2.1 * s, 0.08), [0, 0.15 * s, 0]); b.add('paper', rbox(0.6 * s, 2.3 * s, 0.05, 0.02), [0, 1.9 * s, 0.86 * s], [-0.21, 0, 0]); b.add('brass', ball(0.16 * s), [0, 3.62 * s, 0]); }, { parent });
  const arm = K.rig((b) => { b.add('steel', cylG(0.035 * s, 3 * s, 8), [0, 1.5 * s, 0]); b.add('brass', rbox(0.42 * s, 0.34 * s, 0.14 * s, 0.05), [0, 2.1 * s, 0]); }, { parent: g });
  arm.position.set(0, 0.5 * s, 1.12 * s); arm.rotation.x = -0.2; g.position.set(...pos);
  return { g, arm, set(n, k) { arm.rotation.z = Math.cos((n + k) * PI) * 0.55; } };
}
