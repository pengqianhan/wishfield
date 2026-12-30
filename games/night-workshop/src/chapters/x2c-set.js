// 报时鸟剧场：布景、观众、布谷夫人、玻璃地板、落下来的灯笼、丝绒幕布。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Batch, rbox, cylG, lathe, torus, ball, tube, v3, rnd, damp, clamp, lerp, canvasTex, clockFace, gearGeo, GearWorks, PI, TAU } from './x2a-kit.js';

const { sin, cos, abs, max, min } = Math;
export const SY = 1.6, ROWS = [-25.2, -28.2, -31.2], FRONT = -20; // 舞台高度；三排格子
export const cellPos = ([c, r]) => v3((c - 2.5) * 3, SY, ROWS[r]);
export const COLORS = ['#ff9d3c', '#ff6f5a', '#ffd84f', '#46dcc8', '#5aa6ff', '#93e26c'], ICONS = ['月亮', '星星', '太阳', '爱心', '雨滴', '蘑菇'];
export const BELL_AT = v3(-6.4, 9, -33.4), GONG_AT = v3(6.4, 8.8, -33.4);

export const MADAM = `<svg viewBox="0 0 64 64"><defs><linearGradient id="nwcu" x1="0" x2="1"><stop offset="0" stop-color="#4f86a6"/><stop offset="1" stop-color="#1f3f5c"/></linearGradient></defs><path d="M12 64c1-14 8-20 20-20s19 6 20 20z" fill="url(#nwcu)"/><circle cx="32" cy="29" r="17" fill="url(#nwcu)"/><path d="M20 34c3 9 21 9 24 0 3 12-5 16-12 16s-15-4-12-16z" fill="#f1e4c8"/><path d="M27 31l5-3 5 3-5 7z" fill="#f0a63a"/><circle class="nw-eye" cx="24.5" cy="26" r="3" fill="#160f0c"/><circle class="nw-eye" cx="39.5" cy="26" r="3" fill="#160f0c"/><circle cx="39.5" cy="26" r="6" fill="none" stroke="#e3b558" stroke-width="1.8"/><path d="M14 17c6-10 30-10 36 0l-4 2c-8-5-20-5-28 0z" fill="#9c1c2c"/><path d="M44 12c2-9 9-11 14-9-3 2-5 7-9 12z" fill="#f3d9a4"/><g fill="#f8f2e6"><circle cx="20" cy="50" r="2.4"/><circle cx="26" cy="53" r="2.4"/><circle cx="32" cy="54" r="2.4"/><circle cx="38" cy="53" r="2.4"/><circle cx="44" cy="50" r="2.4"/></g></svg>`;

// 每个实例自己发光的材质（地砖、灯笼、光圈共用一套写法）
export function glowMat(base) {
  base.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aGlow; varying vec3 vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = vGlow;');
  };
  base.customProgramCacheKey = () => 'nw-x2c-glow'; return base;
}
export function instanced(geo, mat, n, parent) {
  const m = new THREE.InstancedMesh(geo, mat, n), g = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); geo.setAttribute('aGlow', g); g.setUsage(THREE.DynamicDrawUsage); m.glow = g; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); parent.add(m); return m;
}
const _v = new THREE.Vector3(), _o = new THREE.Object3D(), _c = new THREE.Color(), COL = COLORS.map((c) => new THREE.Color(c));

// ---------- 图案 ----------
export function icon(x, i, cx, cy, r, color) {
  x.save(); x.translate(cx, cy); x.scale(r, r); x.fillStyle = color; x.beginPath();
  if (i === 0) { x.arc(0, 0, 0.9, 0.7, TAU - 0.7); x.arc(0.52, 0, 0.66, TAU - 1.05, 1.05, true); }
  else if (i === 1) for (let k = 0; k < 10; k++) { const a = -PI / 2 + (k * PI) / 5, q = k % 2 ? 0.42 : 1; x[k ? 'lineTo' : 'moveTo'](cos(a) * q, sin(a) * q); }
  else if (i === 2) { x.arc(0, 0, 0.52, 0, TAU); x.fill(); for (let k = 0; k < 8; k++) { x.save(); x.rotate((k * TAU) / 8); x.beginPath(); x.moveTo(-0.15, -0.62); x.lineTo(0, -1); x.lineTo(0.15, -0.62); x.fill(); x.restore(); } x.beginPath(); }
  else if (i === 3) { x.moveTo(0, 0.88); x.bezierCurveTo(-1.5, -0.1, -0.8, -1.1, 0, -0.35); x.bezierCurveTo(0.8, -1.1, 1.5, -0.1, 0, 0.88); }
  else if (i === 4) { x.moveTo(0, -1); x.bezierCurveTo(0.35, -0.4, 0.72, 0, 0.72, 0.35); x.arc(0, 0.35, 0.72, 0, PI); x.bezierCurveTo(-0.72, 0, -0.35, -0.4, 0, -1); }
  else if (i === 5) { x.arc(0, -0.05, 0.9, PI, 0); x.closePath(); x.fill(); x.beginPath(); x.roundRect(-0.3, 0, 0.6, 0.85, 0.2); }
  else if (i === 6) { x.arc(0, -0.05, 0.6, PI, 0); x.lineTo(0.85, 0.6); x.lineTo(-0.85, 0.6); x.closePath(); x.fill(); x.beginPath(); x.arc(0, 0.75, 0.18, 0, TAU); }
  else { x.arc(0, 0, 0.85, 0, TAU); x.fill(); x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.arc(0, 0, 0.32, 0, TAU); }
  x.fill(); x.restore();
}

// ---------- 发光玻璃地板 6×3 ----------
export class Floor {
  constructor(game, parent) {
    const mat = glowMat(new THREE.MeshStandardMaterial({ color: '#20242e', roughness: 0.22, metalness: 0.1 }));
    this.m = instanced(rbox(2.84, 0.2, 2.84, 0.06), mat, 18, parent); this.m.receiveShadow = true; this.level = new Float32Array(18); this.want = new Float32Array(18); this.col = Array.from({ length: 18 }, () => new THREE.Color('#ffffff'));
    for (let i = 0; i < 18; i++) { const p = cellPos([i % 6, Math.floor(i / 6)]); _o.position.set(p.x, SY - 0.08, p.z); _o.rotation.set(0, 0, 0); _o.scale.setScalar(1); _o.updateMatrix(); this.m.setMatrixAt(i, _o.matrix); }
    // 中间一排的图案
    const tex = canvasTex(1536, 256, (x) => { for (let i = 0; i < 6; i++) icon(x, i, i * 256 + 128, 128, 84, '#fff'); });
    this.icons = new THREE.Mesh(new THREE.PlaneGeometry(18, 3).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 })); this.icons.position.set(0, SY + 0.035, ROWS[1]); parent.add(this.icons);
  }
  set([c, r], color, k) { const i = r * 6 + c; if (k >= this.want[i]) { this.want[i] = k; this.col[i].set(color); } }
  flash([c, r], color, k = 1.6) { const i = r * 6 + c; this.level[i] = k; this.col[i].set(color); }
  update(dt, idle = 0.1) {
    for (let i = 0; i < 18; i++) { const w = this.want[i]; this.level[i] = damp(this.level[i], w, w > this.level[i] ? 16 : 5, dt); const row = Math.floor(i / 6), base = row === 1 ? idle : idle * 0.45; _c.copy(this.col[i]).multiplyScalar(this.level[i]); const b = COL[i % 6]; this.m.glow.setXYZ(i, _c.r + b.r * base, _c.g + b.g * base, _c.b + b.b * base); this.want[i] = 0; }
    this.m.glow.needsUpdate = true;
  }
}

// ---------- 落下来的灯笼 + 收缩的光圈 ----------
export class Falling {
  constructor(parent, n = 26) {
    const body = lathe([[0, -0.62], [0.2, -0.6], [0.46, -0.36], [0.56, 0], [0.46, 0.36], [0.2, 0.6], [0, 0.62]], 14), str = cylG(0.018, 16, 4).translate(0, 8.6, 0), cap = cylG(0.24, 0.12, 12).translate(0, 0.62, 0), cap2 = cylG(0.2, 0.12, 12).translate(0, -0.64, 0);
    const g = mergeGeometries([body, str, cap, cap2].map((q) => { const w = q.toNonIndexed(); for (const k of Object.keys(w.attributes)) if (!['position', 'normal'].includes(k)) w.deleteAttribute(k); return w; }));
    this.l = instanced(g, glowMat(new THREE.MeshStandardMaterial({ color: '#2a1a10', roughness: 0.6 })), n, parent);
    this.r = instanced(new THREE.TorusGeometry(1, 0.055, 6, 44), glowMat(new THREE.MeshStandardMaterial({ color: '#000', roughness: 1, transparent: true, depthWrite: false })), n, parent); this.n = n;
  }
  begin() { this.i = 0; }
  // k：0 刚出现，1 正好落到；up=true 表示目标是墙上的铃（光圈立着）
  put(pos, k, color, up = false, s = 1) {
    if (this.i >= this.n) return; const i = this.i++; _c.set(color);
    const h = max(0, 1 - k) * 11; _o.rotation.set(0, 0, sin(k * 9 + pos.x) * 0.06 * (1 - k)); _o.position.set(pos.x, pos.y + (up ? 0 : 0.75) + h, pos.z + (up ? 0.9 : 0)); _o.scale.setScalar(s * (0.8 + 0.35 * clamp(k, 0, 1))); _o.updateMatrix(); this.l.setMatrixAt(i, _o.matrix);
    const g = 0.9 + 0.9 * k * k; this.l.glow.setXYZ(i, _c.r * g, _c.g * g, _c.b * g);
    const q = lerp(3.1, 1.28, clamp(k, 0, 1)); _o.rotation.set(up ? 0 : PI / 2, 0, 0); _o.position.set(pos.x, pos.y + (up ? 0 : 0.07), pos.z + (up ? 0.7 : 0)); _o.scale.set(q, q, 1); _o.updateMatrix(); this.r.setMatrixAt(i, _o.matrix); const f = 0.3 + 1.9 * k * k * k; this.r.glow.setXYZ(i, _c.r * f, _c.g * f, _c.b * f);
  }
  end() { for (const m of [this.l, this.r]) { m.count = this.i; m.instanceMatrix.needsUpdate = m.glow.needsUpdate = true; } }
}

// ---------- 丝绒 ----------
export function velvet(w, h, folds, depth, { gather = 0, swag = 0 } = {}) {
  const nx = folds * 7, ny = 10, g = new THREE.PlaneGeometry(w, h, nx, ny), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w + 0.5, v = p.getY(i) / h + 0.5, a = u * folds * TAU; const k = lerp(1, 0.55, v); p.setZ(i, sin(a) * depth * k + sin(a * 0.37 + 1) * depth * 0.4); if (gather) p.setX(i, p.getX(i) * (1 - gather * sin(clamp((v - 0.25) / 0.5, 0, 1) * PI))); if (swag) p.setY(i, p.getY(i) - swag * sin(((u * folds) % 1) * PI) * (1 - v)); }
  g.computeVertexNormals(); return g;
}

// ---------- 布谷夫人 ----------
export function createMadam(game, parent) {
  const { mats } = game, root = new THREE.Group(); parent.add(root);
  const wood = (c) => mats.get('paint', { color: new THREE.Color(c), dust: 0.02 }), blue = wood('#3f9fd0'), cream = wood('#ffe9c0'), red = mats.get('felt', { color: '#a3172a' }), gold = mats.get('brass'), ink = new THREE.MeshStandardMaterial({ color: '#0d0908', roughness: 0.15 }), beakM = new THREE.MeshStandardMaterial({ color: '#f09a2c', roughness: 0.45 }), pearl = new THREE.MeshStandardMaterial({ color: '#fbf4e8', roughness: 0.2 });
  const grp = (build, at, p = root) => { const g = new THREE.Group(), b = new Batch(mats); build(b); b.build(g); g.position.set(...at); p.add(g); return g; };
  // 剪刀架：把她从小屋里推出来
  const arm = grp((b) => { for (let i = 0; i < 5; i++) for (const s of [-1, 1]) b.add(gold, rbox(0.12, 0.09, 0.86, 0.03), [s * 0.05, 0, -0.32 - i * 0.62], [s * 0.72, 0, 0]); b.add(gold, cylG(0.16, 0.5, 14), [0, 0.15, 0.05]); }, [0, -0.1, 0]);
  const body = new THREE.Group(); root.add(body); body.position.y = 0.25;
  grp((b) => { b.add(blue, lathe([[0, 0], [0.5, 0.05], [0.86, 0.45], [0.9, 0.9], [0.66, 1.4], [0.42, 1.62]], 28)); b.add(cream, ball(0.74, 24, 16).scale(1, 1.05, 0.62), [0, 0.82, 0.36]); for (let i = -2; i <= 2; i++) b.add(i % 2 ? blue : cream, rbox(0.24, 0.09, 1.25, 0.04), [i * 0.2, 0.62, -1.15], [0.35, i * 0.17, 0]); for (let i = 0; i < 13; i++) { const a = (i / 12 - 0.5) * 2.7; b.add(pearl, ball(0.085, 10, 8), [sin(a) * 0.52, 1.42 - cos(a) * 0.24, cos(a) * 0.52]); } }, [0, 0, 0], body);
  const head = new THREE.Group(); head.position.set(0, 1.92, 0.05); body.add(head);
  grp((b) => { b.add(blue, ball(0.62, 28, 20)); b.add(cream, ball(0.48, 20, 14).scale(1, 0.8, 0.6), [0, -0.16, 0.3]); for (const s of [-1, 1]) { b.add(cream, ball(0.17, 14, 10).scale(1, 1.1, 0.5), [s * 0.27, 0.12, 0.5]); b.add(ink, ball(0.105, 14, 10).scale(1, 1.15, 0.6), [s * 0.27, 0.12, 0.57]); b.add(pearl, ball(0.03, 6, 5), [s * 0.27 + 0.04, 0.17, 0.635]); b.add(ink, rbox(0.3, 0.05, 0.05, 0.02), [s * 0.29, 0.31, 0.53], [0, 0, s * 0.22]); } b.add(gold, torus(0.2, 0.026, 6, 26), [0.27, 0.12, 0.6]); b.add(gold, tube([[0.47, 0.1, 0.56], [0.6, -0.25, 0.42], [0.5, -0.6, 0.4]], 0.014, 14, 4)); }, [0, 0, 0], head);
  const top = grp((b) => b.add(beakM, new THREE.ConeGeometry(0.17, 0.56, 14).rotateX(PI / 2).scale(1, 0.62, 1), [0, 0, 0.28]), [0, -0.03, 0.52], head), low = grp((b) => b.add(beakM, new THREE.ConeGeometry(0.14, 0.42, 14).rotateX(PI / 2).scale(1, 0.5, 1), [0, 0, 0.21]), [0, -0.12, 0.52], head);
  grp((b) => { b.add(red, lathe([[0, 0.42], [0.3, 0.4], [0.36, 0.1], [0.72, 0.04], [0.74, 0], [0.34, 0]], 28)); b.add(gold, torus(0.37, 0.04, 6, 28).rotateX(PI / 2), [0, 0.1, 0]); b.add(cream, tube([[0.3, 0.12, 0], [0.62, 0.62, -0.1], [0.5, 1.1, -0.4], [0.05, 1.15, -0.7]], 0.075, 20, 6)); }, [0, 0.46, -0.04], head).rotation.z = -0.14;
  const wings = [-1, 1].map((s) => { const w = grp((b) => { b.add(blue, ball(0.5, 18, 12).scale(0.26, 1, 0.72), [s * 0.08, -0.36, -0.08]); for (let i = 0; i < 3; i++) b.add(i % 2 ? cream : blue, rbox(0.07, 0.62, 0.2, 0.03), [s * 0.1, -0.66 - i * 0.05, -0.24 + i * 0.18], [0.2 - i * 0.12, 0, 0]); }, [s * 0.76, 1.22, 0], body); w.userData.s = s; return w; });
  const M = { root, body, head, arm, wings, out: 1, sing: 0, beat: 0, look: null, flap: 0,
    note() { M.sing = 1; },
    update(dt, t, hype) {
      M.sing = max(0, M.sing - dt * 3.4); const open = max(M.sing, game.cut || M.talk > 0 ? abs(sin(t * 13)) * 0.6 : 0); M.talk = max(0, (M.talk ?? 0) - dt); top.rotation.x = -open * 0.34; low.rotation.x = open * 0.55;
      const b = M.beat, bob = abs(sin(b * PI)); body.position.y = 0.25 + bob * (0.05 + hype * 0.14) + M.sing * 0.06; body.rotation.z = sin(b * PI) * (0.05 + hype * 0.08); head.rotation.x = -M.sing * 0.3 + bob * 0.05;
      const yaw = M.look ? clamp(Math.atan2(M.look.x - root.position.x, M.look.z - root.position.z), -0.9, 0.9) : 0; head.rotation.y = damp(head.rotation.y, yaw, 4, dt);
      M.flap = damp(M.flap, 0, 2.5, dt); wings.forEach((w) => { w.rotation.z = w.userData.s * (0.12 + M.sing * 0.5 + M.flap * (0.9 + sin(t * 22) * 0.6)); });
      M.pushed = damp(M.pushed ?? 0, M.out, 5, dt); root.position.z = lerp(-35.4, -32.4, M.pushed); root.scale.setScalar(lerp(0.7, 1.3, M.pushed)); arm.scale.z = max(0.05, M.pushed); root.visible = M.pushed > 0.04;
    } };
  return M;
}

// ---------- 观众 ----------
export class Crowd {
  constructor(game, parent) {
    const { mats } = game, seats = []; for (const z of [4.4, 0.6, -3.2, -7, -10.4, -13.1]) for (const s of [-1, 1]) for (let i = 0; i < 6; i++) seats.push([s * (3.7 + i * 1.75), 1.18, z + (i % 2) * 0.35]); for (const s of [-1, 1]) for (let i = 0; i < 8; i++) seats.push([s * 13.1, 7.1, 5 - i * 2.5]);
    const n = seats.length, body = lathe([[0, 0], [0.44, 0], [0.47, 0.1], [0.36, 0.55], [0.22, 0.92], [0, 0.98]], 14), head = [ball(0.36, 16, 12)], ink = [];
    for (const s of [-1, 1]) ink.push(ball(0.05, 6, 5).translate(s * 0.13, 0.04, -0.335));
    const paint = (gs, c) => gs.map((g) => { const w = g.toNonIndexed(), a = new Float32Array(w.attributes.position.count * 3); _c.set(c); for (let i = 0; i < a.length; i += 3) { a[i] = _c.r; a[i + 1] = _c.g; a[i + 2] = _c.b; } w.setAttribute('color', new THREE.BufferAttribute(a, 3)); return w; });
    const face = mergeGeometries([...paint(head, '#e2bd8c'), ...paint(ink, '#0c0806'), ...paint([ball(0.06, 6, 5).scale(1, 0.6, 0.5).translate(-0.22, -0.07, -0.27), ball(0.06, 6, 5).scale(1, 0.6, 0.5).translate(0.22, -0.07, -0.27)], '#d9674f')]);
    const hats = [new THREE.ConeGeometry(0.3, 0.5, 12).translate(0, 0.52, 0), mergeGeometries([cylG(0.4, 0.06, 14).translate(0, 0.28, 0), cylG(0.25, 0.4, 14).translate(0, 0.5, 0)]), mergeGeometries([-1, 1].map((s) => ball(0.16, 10, 8).translate(s * 0.25, 0.3, 0)))];
    const col = ['#b8392f', '#2f7f86', '#d9a03c', '#5b7f3c', '#7a4d8c', '#cf6a3a', '#3c5f9c', '#e4d7b8'];
    const mk = (g, m, k) => { const q = new THREE.InstancedMesh(g, m, k); q.frustumCulled = false; q.receiveShadow = true; parent.add(q); return q; };
    const paintM = new THREE.MeshStandardMaterial({ roughness: 0.42 }), faceM = new THREE.MeshStandardMaterial({ roughness: 0.6, vertexColors: true });
    this.body = mk(body, paintM, n); this.head = mk(face, faceM, n); this.hats = hats.map((g, k) => mk(g, paintM, Math.ceil((n - k) / 3)));
    this.stick = instanced(cylG(0.05, 0.8, 6).translate(0, 0.4, 0), glowMat(new THREE.MeshStandardMaterial({ color: '#111' })), n, parent);
    this.seats = seats.map((p, i) => { this.body.setColorAt(i, _c.set(col[(i * 5) % 8])); this.hats[i % 3].setColorAt(Math.floor(i / 3), _c.set(col[(i * 3 + 2) % 8])); return { p, ph: rnd(0, 1), yaw: 0, j: 0, s: rnd(0.92, 1.1), c: COL[i % 6] }; });
    const b = new Batch(mats); for (const [x, y, z] of seats) if (y < 3) { b.add('wood', cylG(0.62, 0.16, 16), [x, 1.1, z]).add('wood', cylG(0.62, 0.16, 16), [x, 0.1, z]).add(mats.get('fabric', { color: ['#a8482f', '#2f6f78', '#b98a34', '#6b4a80'][Math.floor(rnd(0, 4))] }), cylG(0.46, 0.86, 16), [x, 0.6, z]); } b.build(parent, false); this.hop = 0;
  }
  cheer(k = 1) { this.hop = max(this.hop, k); }
  update(dt, t, beat, hype, near) {
    this.hop = damp(this.hop, 0, 1.1, dt); const amp = hype * 0.34 + this.hop * 0.5;
    this.seats.forEach((s, i) => {
      const w = abs(sin((beat + (hype > 0.7 ? 0 : s.ph * 0.3)) * PI)), y = s.p[1] + w * amp * (0.6 + s.ph * 0.6); let want = -s.p[0] * 0.022;
      if (near) for (const q of near) { const dx = q.x - s.p[0], dz = q.z - s.p[2]; if (dx * dx + dz * dz < 20) want = Math.atan2(-dx, -dz); }
      s.yaw += clamp(Math.atan2(sin(want - s.yaw), cos(want - s.yaw)), -1, 1) * min(1, dt * 4);
      _o.position.set(s.p[0], y, s.p[2]); _o.rotation.set(0, clamp(s.yaw, -0.6, 0.6), sin(beat * PI + s.ph * 2) * (0.03 + amp * 0.3)); _o.scale.setScalar(s.s); _o.updateMatrix(); this.body.setMatrixAt(i, _o.matrix);
      _o.position.y += 1.2 * s.s; _o.rotation.y = s.yaw; _o.updateMatrix(); this.head.setMatrixAt(i, _o.matrix); this.hats[i % 3].setMatrixAt(Math.floor(i / 3), _o.matrix);
      const k = clamp((hype - 0.3 - s.ph * 0.4) * 4, 0, 1); _o.position.set(s.p[0] + 0.5, y + 0.9, s.p[2]); _o.rotation.set(0, 0, sin(beat * PI) * 0.6); _o.scale.setScalar(max(0.001, k)); _o.updateMatrix(); this.stick.setMatrixAt(i, _o.matrix); this.stick.glow.setXYZ(i, s.c.r * 2, s.c.g * 2, s.c.b * 2);
    });
    for (const m of [this.body, this.head, this.stick, ...this.hats]) m.instanceMatrix.needsUpdate = true; this.stick.glow.needsUpdate = true;
  }
}

// ---------- 剧场 ----------
export function theatre(game, K) {
  const { scene, mats, stage, fx } = game, G = {}, hall = 'H', st = 'S', far = K.reg('H_far'), b = K.reg(hall), s = K.reg(st), sf = K.reg('S_far');
  const red = mats.get('felt', { color: '#a8182a' }), redD = mats.get('felt', { color: '#5e0f1b' }), vel = mats.get('felt', { color: '#8c0d1e', side: THREE.DoubleSide }), gold = mats.get('brass'), bulb = new THREE.MeshStandardMaterial({ color: '#3a1d05', emissive: '#ffb75e', emissiveIntensity: 2.6 }), flat = (c) => mats.get('cardboard', { color: new THREE.Color(c) });
  for (const m of [red, redD, vel]) { m.sheen = 0.35; m.sheenColor?.set('#ff2a3c'); }
  // 观众厅
  K.solid(hall, 'floor', [0, -0.5, 1.5], [30, 1, 31], { bevel: 0.1 }); K.solid(hall, 'wood', [0, -5.5, -17], [30, 1, 6.4]); // 乐池底
  b.add(red, rbox(4.6, 0.06, 30.6, 0.02), [0, 0.02, 1.5]); for (const q of [-1, 1]) b.add(gold, rbox(0.1, 0.07, 30.6, 0.02), [q * 2.36, 0.025, 1.5]);
  for (const q of [-1, 1]) {
    K.hit([q * 14.6, 6, -14], [1, 26, 48], { noCam: true }); K.hit([q * 7.9, 0.75, -4.4], [10.6, 1.5, 19], { noCam: true }); // 座位区是一整块矮台
    far.add('wood', new THREE.BoxGeometry(0.6, 26, 57), [q * 15, 7, -10]); for (let z = 6; z > -20; z -= 5) { far.add(redD, rbox(0.12, 8.6, 3.6, 0.04), [q * 14.66, 4.6, z - 2.5]); far.add(gold, rbox(0.3, 13, 0.5, 0.08), [q * 14.6, 6.4, z]); far.add(bulb, ball(0.2, 8, 6), [q * 14.1, 4.4, z]); far.add(gold, lathe([[0.06, 0], [0.24, 0.24], [0.28, 0.4]], 10), [q * 14.1, 3.95, z]); }
    far.add('wood', rbox(2.8, 0.5, 26, 0.1), [q * 13.4, 6.8, -5]); far.add(gold, cylG(0.1, 26, 8).rotateX(PI / 2), [q * 12.1, 8, -5]); for (let i = 0; i < 27; i++) far.add(gold, lathe([[0.05, 0], [0.12, 0.25], [0.05, 0.5], [0.1, 0.95]], 8), [q * 12.1, 7.05, 7.5 - i]); far.add(red, velvet(26, 1.4, 9, 0.1, { swag: 0.5 }).rotateY(-q * PI / 2), [q * 12, 6.7, -5]);
  }
  K.hit([0, 6, 9.4], [30, 14, 0.8], { noCam: true }); far.add('wood', new THREE.BoxGeometry(30, 26, 0.6), [0, 7, 17.4]);
  far.add('wood', new THREE.BoxGeometry(31, 0.8, 58), [0, 21, -10]);
  // 舞台
  K.solid(st, 'wood', [0, SY - 1.5, -28.6], [26, 2.8, 17.2], { bevel: 0.08 }); K.hit([0, SY - 0.05, -28.6], [26, 0.1, 17.2]); s.add('floor', rbox(26, 0.1, 17.2, 0.03), [0, SY - 0.13, -28.6]);
  s.add(gold, rbox(18.5, 0.12, 9.5, 0.03), [0, SY - 0.06, ROWS[1]]); // 玻璃地砖的铜底框
  s.add('wood', rbox(26.4, 1.9, 0.4, 0.08), [0, 0.6, FRONT + 0.1]); s.add(gold, rbox(26.4, 0.16, 0.5, 0.05), [0, SY - 0.1, FRONT + 0.12]); for (let i = 0; i < 9; i++) s.add(gold, torus(0.55, 0.07, 6, 22), [-11.2 + i * 2.8, 0.55, FRONT + 0.32]);
  for (let i = 0; i < 13; i++) { const x = -10.8 + i * 1.8; sf.add(gold, lathe([[0, 0], [0.32, 0], [0.42, 0.34], [0.36, 0.4], [0.2, 0.1]], 12), [x, SY, FRONT - 0.5], [0.5, 0, 0]); }
  G.foot = new THREE.InstancedMesh(ball(0.15, 8, 6), bulb.clone(), 13); for (let i = 0; i < 13; i++) { _o.position.set(-10.8 + i * 1.8, SY + 0.26, FRONT - 0.62); _o.rotation.set(0, 0, 0); _o.scale.setScalar(1); _o.updateMatrix(); G.foot.setMatrixAt(i, _o.matrix); } K.parent(st).add(G.foot);
  for (const q of [-1, 1]) K.hit([q * 12.6, 6, -28], [1, 14, 18], { noCam: true });
  // 台口：柱子、横梁、钟面、一圈灯泡
  const AZ = -22.3; for (const q of [-1, 1]) { s.add('wood', rbox(1.8, 13.4, 1.5, 0.12), [q * 11.6, SY + 5.9, AZ]); for (const k of [-0.5, 0, 0.5]) s.add(gold, cylG(0.13, 11.6, 8), [q * 11.6 + k, SY + 6.1, AZ + 0.76]); for (const y of [0.4, 12]) s.add(gold, rbox(2.2, 0.8, 1.9, 0.1), [q * 11.6, SY + y, AZ]); }
  s.add('wood', rbox(25, 2.8, 1.5, 0.12), [0, SY + 13.4, AZ]); sf.add('wood', new THREE.BoxGeometry(31, 9, 0.6), [0, SY + 17.4, AZ - 0.3]); for (const y of [12.1, 14.7]) s.add(gold, rbox(25, 0.22, 1.8, 0.06), [0, SY + y, AZ]);
  const face = new THREE.Mesh(new THREE.CircleGeometry(1.5, 44), new THREE.MeshStandardMaterial({ map: clockFace({}), emissive: '#ffdca0', emissiveMap: null, emissiveIntensity: 0.16, roughness: 0.5 })); face.position.set(0, SY + 13.4, AZ + 0.96); K.parent(st).add(face); s.add(gold, torus(1.62, 0.2, 10, 44), [0, SY + 13.4, AZ + 0.9]); for (const [a, l] of [[0.0, 0.72], [0.02, 1.12]]) s.add('steelDark', rbox(0.12, l, 0.05, 0.02), [sin(a) * l * 0.5, SY + 13.4 + l * 0.5, AZ + 1], [0, 0, -a]);
  const pts = []; for (let i = 0; i < 10; i++) pts.push([-10.55, SY + 1.2 + i * 1.12]); for (let i = 0; i < 12; i++) pts.push([-9.9 + i * 1.8, SY + 11.85]); for (let i = 9; i >= 0; i--) pts.push([10.55, SY + 1.2 + i * 1.12]);
  G.bulbs = instanced(ball(0.17, 10, 8), glowMat(new THREE.MeshStandardMaterial({ color: '#2a1a0a', roughness: 0.4 })), pts.length, K.parent(st)); pts.forEach((p, i) => { _o.position.set(p[0], p[1], AZ + 0.86); _o.updateMatrix(); G.bulbs.setMatrixAt(i, _o.matrix); }); G.lit = 0;
  G.setBulbs = (k, t, dim) => { const n = pts.length; for (let i = 0; i < n; i++) { const on = i < k * n ? 1 : 0, f = (0.12 + on * (1.9 + 0.5 * sin(t * 6 + i * 0.7))) * dim; G.bulbs.glow.setXYZ(i, f, f * 0.62, f * 0.22); } G.bulbs.glow.needsUpdate = true; };
  // 幕：横檐、两边收起的大幕、侧幕
  const drape = (geo, pos, m = vel) => { const q = new THREE.Mesh(geo, m); q.position.set(...pos); q.castShadow = q.receiveShadow = true; K.parent(st).add(q); return q; };
  drape(velvet(22.4, 2.6, 8, 0.24, { swag: 0.9 }), [0, SY + 11.4, AZ - 0.5]); s.add(gold, cylG(0.12, 22.6, 8).rotateZ(PI / 2), [0, SY + 12.6, AZ - 0.4]);
  G.halves = [-1, 1].map((q) => drape(velvet(11, 11.8, 9, 0.3).translate(-q * 5.5, 0, 0), [q * 11, SY + 5.9, AZ - 0.9])); G.open = 0;
  for (const q of [-1, 1]) for (let i = 0; i < 2; i++) drape(velvet(2.6, 11.5, 4, 0.22).rotateY(q * -0.5), [q * (11 - i * 0.2), SY + 5.75, -26.8 - i * 3.8], redD);
  // 砸下来的那块幕
  G.drop = drape(velvet(22, 11.4, 14, 0.34), [0, SY + 17, AZ - 1.1]); G.dropCol = K.hit([0, SY + 4, AZ - 1.1], [24, 8, 0.4], { surface: 'paper', noCam: true }); G.dropCol.enabled = false; G.up = 1;
  G.ropes = [-1, 1].map((q) => { const g = K.rig((r) => { r.add(mats.get('fabric', { color: '#d8b06a' }), cylG(0.09, 14, 8), [0, 7, 0]); if (q < 0) { r.add(gold, torus(0.42, 0.1, 8, 26), [0, -0.3, 0.1]); r.add(mats.get('felt', { color: '#e08a3c' }), ball(0.2, 12, 8), [0, 0.2, 0]); } else { r.add('steel', rbox(0.95, 0.95, 0.26, 0.08), [0, -0.3, 0.05]); r.add('paintTeal', torus(0.28, 0.07, 8, 22), [0, -0.3, 0.22]); } }, { parent: K.parent(st) }); g.position.set(q * 8.4, SY + 3.6, AZ + 1.1); return g; });
  // 背景：夜空布、纸山、云、星星、会升起来的月亮钟
  const skyGeo = (() => { const q = new THREE.Shape([[-13, -1], [-2.15, -1], [-2.15, 4.9], [2.15, 4.9], [2.15, -1], [13, -1], [13, 16], [-13, 16]].map((p) => new THREE.Vector2(...p))), g = new THREE.ShapeGeometry(q), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, (p.getX(i) + 13) / 26, (p.getY(i) + 1) / 17); return g; })();
  const sky = new THREE.Mesh(skyGeo, new THREE.MeshStandardMaterial({ map: canvasTex(1024, 640, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0d1433'); g.addColorStop(0.55, '#2a3a78'); g.addColorStop(1, '#8a5a86'); x.fillStyle = g; x.fillRect(0, 0, w, h); for (let i = 0; i < 240; i++) { x.fillStyle = `rgba(255,240,205,${rnd(0.2, 0.9)})`; x.beginPath(); x.arc(rnd(0, w), rnd(0, h * 0.7), rnd(0.6, 2.2), 0, TAU); x.fill(); } for (let i = 0; i < 90; i++) { x.fillStyle = 'rgba(255,255,255,.018)'; x.fillRect(0, rnd(0, h), w, rnd(1, 4)); } }), roughness: 0.95 })); sky.position.set(0, SY, -36.3); sky.receiveShadow = true; K.parent(st).add(sky); G.sky = sky;
  const hill = (seed, h, c, z) => { for (const e of [-1, 1]) { const a = e < 0 ? -13 : 2.25, w = 10.75, q = new THREE.Shape([new THREE.Vector2(a, 0)]); for (let i = 0; i <= 24; i++) { const x = a + (i / 24) * w; q.lineTo(x, h * (0.55 + 0.3 * sin(x * 0.42 + seed) + 0.15 * sin(x * 1.1 + seed * 3)) + abs(x) * 0.12); } q.lineTo(a + w, 0); sf.add(new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }), new THREE.ExtrudeGeometry(q, { depth: 0.14, bevelEnabled: false }), [0, SY, z]); } };
  hill(0.5, 3.4, '#4a5f9c', -35.6); hill(2.2, 2.4, '#38507a', -35.1);
  const cloudGeo = (() => { const q = new THREE.Shape(); q.moveTo(-1.8, 0); q.bezierCurveTo(-2.6, 0.1, -2.4, 1, -1.6, 0.9); q.bezierCurveTo(-1.4, 1.8, -0.2, 1.7, 0, 1.2); q.bezierCurveTo(0.6, 1.8, 1.6, 1.4, 1.5, 0.8); q.bezierCurveTo(2.4, 0.9, 2.5, 0, 1.8, 0); return new THREE.ExtrudeGeometry(q, { depth: 0.12, bevelEnabled: false, curveSegments: 10 }); })();
  G.clouds = [[-7.6, 7.4, -34.6, 1], [7.4, 8.2, -34.9, 1.15], [-3.4, 10, -35.2, 0.8], [4, 10.6, -35.4, 0.75]].map(([x, y, z, k], i) => { const g = K.rig((r) => { r.add(mats.get('paint', { color: '#f4ecdc' }), cloudGeo.clone().scale(k, k, 1)); for (const q of [-1, 1]) r.add('fabric', cylG(0.02, 9, 4), [q * k, 4.5 + k, 0]); }, { parent: K.parent(st) }); g.position.set(x, SY + y - 1, z); g.userData = { x, y: SY + y - 1, i }; return g; });
  const moon = new THREE.Group(); { const m = new THREE.Mesh(new THREE.CircleGeometry(2.7, 60), new THREE.MeshStandardMaterial({ map: clockFace({ paper: '#fff0c8' }), emissive: '#ffcf80', emissiveIntensity: 0.5, roughness: 0.6 })); moon.add(m); const w = new Batch(mats); w.add(gold, torus(2.75, 0.16, 8, 56)); w.add('fabric', cylG(0.03, 12, 5), [0, 8.7, 0]); w.build(moon); G.moonMat = m.material; } K.parent(st).add(moon); G.moon = moon; moon.position.set(0, 2, -35.9); moon.scale.setScalar(1.45);
  const starGeo = (() => { const q = new THREE.Shape(); for (let k = 0; k < 10; k++) { const a = PI / 2 + (k * PI) / 5, r = k % 2 ? 0.2 : 0.46; q[k ? 'lineTo' : 'moveTo'](cos(a) * r, sin(a) * r); } const g = mergeGeometries([new THREE.ExtrudeGeometry(q, { depth: 0.08, bevelEnabled: false }).toNonIndexed(), cylG(0.012, 12, 4).translate(0, 6.4, 0.04).toNonIndexed()]); return g; })();
  G.stars = instanced(starGeo, glowMat(new THREE.MeshStandardMaterial({ color: '#5a4520', roughness: 0.4 })), 26, K.parent(st)); G.starAt = Array.from({ length: 26 }, (_, i) => ({ x: -10.4 + i * 0.83, y: SY + rnd(5, 10), z: rnd(-34.3, -32), ph: rnd(0, TAU) }));
  // 钟匠小屋（布谷夫人住的）＋ 舞台后面的电梯口
  const hz = -34.7; s.add('wood', rbox(3.8, 3, 1.4, 0.1), [0, SY + 6.1, hz]); for (const q of [-1, 1]) { s.add(mats.get('paint', { color: '#c9502f' }), rbox(3, 0.24, 2, 0.05), [q * 1.15, SY + 8.35, hz + 0.1], [0, 0, -q * 0.66]); s.add(mats.get('paint', { color: '#4f9a68' }), rbox(0.95, 1.9, 0.12, 0.04), [q * 1.42, SY + 6, hz + 0.9], [0, q * 1.0, 0]); s.add(gold, cylG(0.05, 0.05, 6), [q * 1.2, SY + 6, hz + 1.1]); s.add('steelDark', cylG(0.17, 0.9, 10), [q * 1.2, SY + 3.4, hz + 0.4]); s.add(gold, cylG(0.03, 1.2, 5), [q * 1.2, SY + 4.2, hz + 0.4]); } s.add('steelDark', rbox(1.9, 2.1, 0.1, 0.03), [0, SY + 6, hz + 0.68]); for (let i = 0; i < 5; i++) s.add('paintRed', ball(0.09, 6, 5), [-1.3 + i * 0.65, SY + 4.85, hz + 0.75]);
  for (const q of [-1, 1]) K.hit([q * 7.7, 6, -35.6], [11, 16, 1.4], { noCam: true });
  G.doorCol = K.hit([0, SY + 2.5, -34.9], [4.4, 5, 0.5], { noCam: true }); G.door = [-1, 1].map((q) => { const g = K.rig((r) => { r.add(mats.get('paint', { color: '#8f2f3c' }), rbox(2, 4.5, 0.2, 0.05), [0, 2.25, 0]); r.add(gold, rbox(1.6, 0.1, 0.06, 0.02), [0, 0.7, 0.13]).add(gold, rbox(1.6, 0.1, 0.06, 0.02), [0, 3.9, 0.13]).add(gold, ball(0.13, 10, 8), [-q * 0.75, 2.2, 0.2]); }, { parent: K.parent(st) }); g.position.set(q * 1.01, SY, -34.9); return g; });
  for (const q of [-1, 1]) s.add(gold, rbox(0.3, 4.9, 0.5, 0.06), [q * 2.2, SY + 2.4, -34.8]); s.add(gold, rbox(4.7, 0.34, 0.5, 0.06), [0, SY + 4.75, -34.8]);
  s.add('steelDark', rbox(4.4, 5, 0.2, 0.04), [0, SY + 2.5, -39.6]); for (const q of [-1, 1]) s.add('steelDark', rbox(0.2, 5, 4.6, 0.04), [q * 2.2, SY + 2.5, -37.4]); K.solid(st, 'floor', [0, SY - 0.3, -38.2], [4.4, 0.6, 3.6]); sf.add(gold, cylG(1, 4, 24), [0, SY + 6.8, -38.4]).add(bulb, torus(0.9, 0.08, 6, 26).rotateX(PI / 2), [0, SY + 4.6, -38.4]); K.chain([-1.6, SY, -38.6], [-1.6, SY + 9, -38.6], { mat: 'brass', parent: K.parent(st) }); K.chain([1.6, SY, -38.6], [1.6, SY + 9, -38.6], { mat: 'brass', parent: K.parent(st) }); K.hit([0, SY + 2, -39.6], [5, 5, 0.6], { noCam: true }); for (const q of [-1, 1]) K.hit([q * 2.3, SY + 2, -37.6], [0.4, 5, 4.4], { noCam: true });
  // 铃和锣
  const bell = K.rig((r) => { r.add(gold, lathe([[0, 1.05], [0.3, 1], [0.44, 0.55], [0.62, 0.12], [0.86, -0.1], [0.8, -0.14], [0.55, 0.1]], 30)); r.add('steelDark', ball(0.17, 10, 8), [0, -0.12, 0]); r.add(mats.get('felt', { color: '#e08a3c' }), torus(0.2, 0.06, 6, 18), [0, 1.2, 0]); }, { parent: K.parent(st) }), gong = K.rig((r) => { r.add(gold, lathe([[0, 0.02], [0.3, 0.12], [0.36, 0.02], [1, 0], [1.12, -0.12], [1.06, -0.16]], 40).rotateX(PI / 2)); r.add('paintTeal', torus(1.32, 0.1, 8, 40)); }, { parent: K.parent(st) }); bell.position.copy(BELL_AT); gong.position.copy(GONG_AT); G.bell = bell; G.gong = gong; for (const p of [BELL_AT, GONG_AT]) s.add('steelDark', cylG(0.05, 6, 6), [p.x, p.y + 4.2, p.z]); G.ring = [0, 0];
  // 中间隔板 + 两张乐谱卷轴
  G.wall = K.rig((r) => { r.add(mats.get('fabric', { color: '#e6d3a8' }), rbox(0.12, 6, 9.4, 0.03), [0, 3, 0]); for (const y of [0.15, 3, 5.9]) r.add('woodLight', rbox(0.3, 0.24, 9.6, 0.05), [0, y, 0]); for (const z of [-4.7, 0, 4.7]) r.add('woodLight', rbox(0.3, 6, 0.24, 0.05), [0, 3, z]); }, { parent: K.parent(st) }); G.wallCol = K.hit([0, SY + 3.5, -28], [0.4, 7, 13], { noCam: true }); G.wallCol.enabled = false; G.wallK = 0;
  G.rolls = [-1, 1].map((q) => { const tex = canvasTex(640, 440, () => {}), g = K.rig((r) => { for (const y of [-2.05, 2.05]) r.add(gold, cylG(0.17, 6.3, 12).rotateZ(PI / 2), [0, y, 0.05]); for (const x of [-2.4, 2.4]) r.add('fabric', cylG(0.03, 10, 5), [x, 7, 0]); }, { parent: K.parent(st) }); const m = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 4), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.42 })); m.position.z = 0.02; g.add(m); g.position.set(q * 5, SY + 16, -33.7); return { g, tex }; });
  // 追光灯锥
  G.cones = [-1, 1, -1, 1].map((q, i) => {
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color() }, k: { value: 0 } },
      vertexShader: 'varying vec3 n; varying vec3 p; varying float h; void main(){ h=clamp(-position.z,0.,1.); vec3 m=normal; m.xy/=max(length(modelMatrix[0].xyz),.001); n=normalMatrix*normal; vec4 q=modelViewMatrix*vec4(position,1.); p=q.xyz; gl_Position=projectionMatrix*q; }',
      fragmentShader: 'uniform vec3 c; uniform float k; varying vec3 n; varying vec3 p; varying float h; void main(){ vec3 g=normalize(cross(dFdx(p),dFdy(p))); float f=pow(abs(dot(g,normalize(-p))),1.6); gl_FragColor=vec4(c*k*f*mix(1.25,.35,h)*smoothstep(0.,.06,h)*smoothstep(1.,.86,h),1.); }' });
    const m = new THREE.Mesh(new THREE.ConeGeometry(1.7, 1, 40, 1, true).translate(0, -0.5, 0).rotateX(PI / 2), mat); m.position.set(q * (i < 2 ? 9 : 4.5), SY + 12.4, -21); m.renderOrder = 6; m.frustumCulled = false; K.parent(st).add(m); return m;
  });
  G.aim = (i, to, color, k) => { const m = G.cones[i]; m.visible = k > 0.004; m.lookAt(_v.copy(m.position).multiplyScalar(2).sub(to)); m.scale.set(1, 1, m.position.distanceTo(to)); m.material.uniforms.c.value.set(color); m.material.uniforms.k.value = k; };
  // 乐池：五面定音鼓
  G.drums = [-8, -4, 0, 4, 8].map((x, i) => { const g = K.rig((r) => { r.add('copper', lathe([[0.3, -2.6], [1, -2.2], [1.5, -1.2], [1.62, -0.2], [1.62, 0]], 30)); r.add(gold, torus(1.62, 0.1, 8, 40).rotateX(PI / 2)); r.add('paper', cylG(1.58, 0.06, 32), [0, 0, 0]); for (let k = 0; k < 6; k++) r.add(gold, cylG(0.06, 1.1, 6), [cos(k * TAU / 6) * 1.66, -0.5, sin(k * TAU / 6) * 1.66]); r.add('steelDark', cylG(0.16, 2.6, 10), [0, -3.8, 0]); }, { parent: K.parent(hall) }); g.position.set(x, 0.2, -17); const col = game.world.addCylinder({ pos: [x, -0.4, -17], radius: 1.6, height: 1.2, bounce: 13, data: { surface: 'paper' } }); return { g, col, x, i, y: 0 }; });
  // 天花板上的齿轮：提醒大家还在钟肚子里
  const gw = new GearWorks(game, K.parent(hall)); gw.train({ m: 0.5, at: [-6, 18, -4], N: 28, plane: 'xz', speed: 0.2, links: [{ N: 18, a: 0.4, mat: 'copper' }, { N: 12, a: -0.4 }] }); gw.build(); G.gears = gw;
  fx.motes({ center: [0, 6, -14], size: [26, 14, 40], count: 160, color: '#ffcf86' });
  // 每帧
  G.pull = [0, 0]; G.gold = 0;
  G.update = (dt, t, S) => {
    gw.update(dt); G.openNow = damp(G.openNow ?? 0, G.open, 2.2, dt); for (const h of G.halves) h.scale.x = lerp(1, 0.17, G.openNow);
    G.upNow = damp(G.upNow ?? 1, G.up, G.up < (G.upNow ?? 1) ? 6 : 5, dt); G.drop.position.y = SY + 5.7 + G.upNow * 11.6; G.drop.rotation.z = sin(t * 1.3) * 0.006; G.drop.visible = G.upNow < 0.99; G.dropCol.enabled = G.up < 0.5;
    G.ropes.forEach((r, i) => { G.pull[i] = damp(G.pull[i], 0, 4, dt); r.position.y = SY + 3.6 - G.pull[i] * 1.1 + (1 - S.ropeK) * 9; r.visible = S.ropeK > 0.02; });
    G.moonNow = damp(G.moonNow ?? 0, S.show, 0.9, dt); G.high = damp(G.high ?? 0, S.exit ? 1 : 0, 1.4, dt); moon.position.y = lerp(SY + 0.2, SY + 6.6, G.moonNow) + G.high * (SY + 9.4 - lerp(SY + 0.2, SY + 6.6, G.moonNow)); G.moonMat.emissiveIntensity = 0.3 + G.moonNow * 0.7; moon.children[0].rotation.z = -t * 0.02;
    for (const c of G.clouds) { const u = c.userData; c.position.x = u.x + sin(t * 0.25 + u.i * 2) * (0.7 + S.show * 1.2); c.position.y = u.y + sin(t * 0.5 + u.i) * 0.12; }
    G.starAt.forEach((q, i) => { const k = clamp(S.show * 1.5 - (i % 5) * 0.12, 0, 1); q.k = damp(q.k ?? 0, k, 1.6, dt); _o.position.set(q.x, q.y + (1 - q.k) * 9 + sin(t + q.ph) * 0.1, q.z); _o.rotation.set(0, sin(t * 0.8 + q.ph) * 0.7, 0); _o.scale.setScalar(1); _o.updateMatrix(); G.stars.setMatrixAt(i, _o.matrix); const f = q.k * (0.8 + 0.5 * sin(t * 3 + q.ph)); G.stars.glow.setXYZ(i, f, f * 0.72, f * 0.3); }); G.stars.instanceMatrix.needsUpdate = G.stars.glow.needsUpdate = true;
    G.ring = G.ring.map((k) => damp(k, 0, 1.8, dt)); bell.rotation.z = sin(t * 13) * 0.4 * G.ring[0]; gong.rotation.x = sin(t * 11) * 0.3 * G.ring[1];
    G.wallNow = damp(G.wallNow ?? 0, G.wallK, 3.4, dt); G.wall.position.set(0, SY + (1 - G.wallNow) * 14, -29.4); G.wall.visible = G.wallNow > 0.02; G.rolls.forEach((r) => { r.g.position.y = SY + 3.7 + (1 - G.wallNow) * 12; r.g.visible = G.wallNow > 0.02; });
    G.doorNow = damp(G.doorNow ?? 0, S.exit ? 1 : 0, 2.2, dt); G.door.forEach((d, i) => { d.position.x = (i ? 1 : -1) * (1.01 + G.doorNow * 1.9); }); G.doorCol.enabled = !S.exit;
    for (const d of G.drums) { d.y = damp(d.y, 0, 9, dt); d.g.position.y = 0.2 - d.y * 0.25; }
  };
  return G;
}
// 乐谱卷轴：大图案是这一小节，小图案是下一小节。v：0–5 踩板，'b' 'g' 能力，null 空
export function drawRoll(roll, now, next, who) {
  const c = roll.tex.image, x = c.getContext('2d'), w = c.width, h = c.height, id = (v) => (v === 'b' ? 6 : v === 'g' ? 7 : v), name = (v) => (v === 'b' ? '敲铃！' : v === 'g' ? '敲锣！' : ICONS[v]), col = (v) => (v === 'b' ? '#d8702a' : v === 'g' ? '#1f8f88' : ['#c8691a', '#c2402e', '#b98a10', '#12897a', '#2b67b8', '#4b8f2c'][v]);
  x.fillStyle = '#f3e6c6'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(120,80,30,.12)'; for (let i = 0; i < 5; i++) x.fillRect(0, 70 + i * 74, w, 3); x.fillStyle = who ? '#12897a' : '#c8691a'; x.fillRect(0, 0, w, 54); x.fillStyle = '#fff'; x.font = '600 34px "PingFang SC", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(who ? '铁铁的谱，快喊给铁铁！' : '布布的谱，快喊给布布！', w / 2, 28);
  if (now != null) { icon(x, id(now), 225, 210, 108, col(now)); x.fillStyle = col(now); x.font = '700 64px "PingFang SC", sans-serif'; x.fillText(name(now), 225, 385); }
  if (next != null) { x.globalAlpha = 0.75; x.fillStyle = '#7a6238'; x.font = '600 32px "PingFang SC", sans-serif'; x.fillText('下一个', 505, 110); icon(x, id(next), 505, 205, 58, col(next)); x.fillStyle = col(next); x.font = '600 38px "PingFang SC", sans-serif'; x.fillText(name(next), 505, 310); x.globalAlpha = 1; }
  roll.tex.needsUpdate = true;
}
