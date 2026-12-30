// 发条坦克：模型、履带、炮塔、驾驶、炮弹、碰撞。规则和关卡在 x3c.js。
import * as THREE from 'three';
import { G, V, clamp, damp, lerp, turnTo, rnd, PI, TAU } from './x3a-set.js';

export const TR = 1.75; // 坦克当成一个圆来碰撞

export function createTank(game, set) {
  const { scene, fx, audio } = game, K = { x: 0, z: 0, y: 0, yaw: PI, v: 0, vx: 0, vz: 0, turret: PI, want: PI, spring: 1, recoil: 0, heat: 0, tilt: 0, roll: 0, shield: 0, jam: false, boost: 1, push: V(), on: true };
  const root = new THREE.Group(), hull = new THREE.Group(), tur = new THREE.Group(), gun = new THREE.Group(); scene.add(root); root.add(hull); hull.add(tur); tur.position.set(0, 1.5, -0.45); tur.add(gun); gun.position.set(0, 0.42, 0.7);
  const red = '#b8452c', dark = '#7a2c1e';
  set.parts((q) => {
    q.add('paint', G.box(2.3, 0.72, 4.0, 0.14), [0, 0.86, 0], [0, 0, 0], 1, { tint: red }).add('paint', G.box(2.5, 0.34, 3.0, 0.1), [0, 1.32, -0.35], [0, 0, 0], 1, { tint: red }); // 车身
    { const s = new THREE.Shape(); s.moveTo(-0.0, 0); s.lineTo(1.0, 0); s.lineTo(0, 0.56); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 2.28, bevelEnabled: false }); g.rotateY(-PI / 2); g.translate(1.14, 0, 0); q.add('paint', g, [0, 0.94, 1.1], [0, 0, 0], 1, { tint: '#c9583a' }); } // 前斜板
    q.add('paint', G.box(2.34, 0.16, 0.5, 0.04), [0, 0.66, 1.98], [0, 0, 0], 1, { tint: '#e8d9b0' }).add('paint', G.box(0.3, 0.5, 0.06, 0.02), [0, 1.18, 1.72], [-0.98, 0, 0], 1, { tint: '#e8d9b0' });
    for (const s of [-1, 1]) { q.add('steelDark', G.box(0.7, 0.5, 3.5, 0.2), [s * 1.42, 0.6, 0]).add('paint', G.box(0.86, 0.1, 4.3, 0.04), [s * 1.46, 1.26, 0], [0, 0, 0], 1, { tint: dark }); for (let i = 0; i < 5; i++) q.add('brass', G.sph(0.06, 8, 6), [s * 1.16, 1.12, -1.6 + i * 0.7]); q.add('brass', G.cyl(0.2, 0.26, 0.34, 16), [s * 0.82, 1.18, 1.92], [PI / 2, 0, 0]); }
    q.add('steelDark', G.tor(0.44, 0.07, 8, 24), [-0.55, 1.5, 1.0], [PI / 2, 0, 0]).add('brass', G.cyl(0.5, 0.5, 0.5, 22), [0, 0.95, -2.1], [PI / 2, 0, 0]).add('steelDark', G.tor(0.5, 0.06, 8, 24), [0, 0.95, -2.36]);
    q.add('steelDark', G.cyl(0.09, 0.09, 1.2, 10), [0.9, 1.8, -1.6], [0.2, 0, 0]); for (const x of [-0.6, 0.6]) q.add('khaki', G.cyl(0.24, 0.24, 0.9, 14), [x, 1.62, -1.66], [0, 0, PI / 2]);
  }, { parent: hull });
  const lampM = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.8, 1.8) }); set.parts((q) => { for (const s of [-1, 1]) q.add(lampM, new THREE.CircleGeometry(0.2, 16), [s * 0.82, 1.18, 2.1], [0, 0, 0], 1, { uv: 0 }); }, { parent: hull, cast: false });
  set.parts((q) => { q.add('paint', G.lathe([[0, 0.72], [0.82, 0.72], [0.94, 0.62], [1.06, 0.1], [1.1, 0], [0, 0]], 30), [0, 0, 0], [0, 0, 0], 1, { tint: '#a83c26' }).add('steel', G.tor(1.0, 0.05, 6, 32), [0, 0.42, 0], [PI / 2, 0, 0]).add('steelDark', G.tor(0.5, 0.07, 8, 24), [0, 0.74, -0.18], [PI / 2, 0, 0]); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; q.add('brass', G.sph(0.06, 8, 6), [Math.cos(a) * 0.96, 0.62, Math.sin(a) * 0.96]); } const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * PI / 5 + PI / 2, r = i % 2 ? 0.13 : 0.32; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } for (const k of [-1, 1]) { const g = new THREE.ShapeGeometry(s); q.add('paint', g, [k * 1.09, 0.34, 0], [0, k * PI / 2, 0], 1, { uv: 0, tint: '#f1dfae' }); } }, { parent: tur });
  set.parts((q) => q.add('brass', G.cyl(0.19, 0.23, 2.0, 18), [0, 0, 0.95], [PI / 2, 0, 0]).add('steelDark', G.cyl(0.27, 0.27, 0.36, 18), [0, 0, 1.95], [PI / 2, 0, 0]).add('steelDark', G.cyl(0.36, 0.36, 0.5, 18), [0, 0, 0.1], [PI / 2, 0, 0]).add('paintRed', G.tor(0.23, 0.04, 6, 18), [0, 0, 1.4]), { parent: gun });
  const jamM = set.parts((q) => { q.add('steel', G.lathe([[0, 0.05], [1.1, 0.05], [1.3, 0.12], [1.34, 0], [0, 0]], 30), [0, 0, 0], [0, 0, 0], 1, { tint: 0.9 }).add('paintRed', G.cyl(0.4, 0.4, 0.1, 20), [0, 0.06, 0]); }, { parent: tur }); jamM.position.set(0.5, 0.5, 0.5); jamM.rotation.set(0.5, 0.3, -0.7); jamM.visible = false;
  const key = set.parts((q) => { q.add('brass', G.cyl(0.13, 0.13, 0.9, 12), [0, 0, -0.4], [PI / 2, 0, 0]); for (const s of [-1, 1]) q.add('brass', G.tor(0.42, 0.13, 10, 22), [s * 0.5, 0, -0.95]); q.add('brass', G.box(0.4, 0.28, 0.24, 0.05), [0, 0, -0.95]); }, { parent: hull }); key.position.set(0, 0.95, -2.2);
  // 履带片和轮子：实例化
  const N = 22, per = 2 * (3.3 + PI * 0.5), treads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.74, 0.12, 0.34), set.M('rubber'), N * 2); treads.castShadow = true; hull.add(treads); const wheels = new THREE.InstancedMesh(G.cyl(0.36, 0.36, 0.78, 16).rotateZ(PI / 2), set.M('brass'), 8); hull.add(wheels); let run = [0, 0]; const d = set.dummy;
  const treadAt = (s, o) => { s = ((s % per) + per) % per; const L = 3.3, r = 0.5; if (s < L) { o.position.set(0, 1.06, -L / 2 + s); o.rotation.set(0, 0, 0); } else if (s < L + PI * r) { const a = (s - L) / r; o.position.set(0, 0.56 + Math.cos(a) * r, L / 2 + Math.sin(a) * r); o.rotation.set(a, 0, 0); } else if (s < 2 * L + PI * r) { o.position.set(0, 0.06, L / 2 - (s - L - PI * r)); o.rotation.set(0, 0, 0); } else { const a = (s - 2 * L - PI * r) / r; o.position.set(0, 0.56 - Math.cos(a) * r, -L / 2 - Math.sin(a) * r); o.rotation.set(a, 0, 0); } };
  const drawTracks = () => { let n = 0; [-1, 1].forEach((s, k) => { for (let i = 0; i < N; i++) { treadAt(i * per / N + run[k], d); d.position.x = s * 1.46; d.scale.set(1, 1, 1); d.updateMatrix(); treads.setMatrixAt(n++, d.matrix); } for (let i = 0; i < 4; i++) { d.position.set(s * 1.46, 0.56, -1.5 + i); d.rotation.set(run[k] / 0.5, 0, 0); d.updateMatrix(); wheels.setMatrixAt(k * 4 + i, d.matrix); } }); treads.instanceMatrix.needsUpdate = wheels.instanceMatrix.needsUpdate = true; }; drawTracks(); treads.frustumCulled = wheels.frustumCulled = false;
  // 磁盾：绕着车头的废铁片
  const shield = new THREE.Group(); root.add(shield); const shM = new THREE.MeshStandardMaterial({ color: 0x8a5a44, emissive: 0x2ad0c0, emissiveIntensity: 0, metalness: 0.8, roughness: 0.4 }); set.parts((q) => { for (let i = 0; i < 7; i++) { const a = -1.2 + i * 0.4; q.add(shM, G.box(1.05, 1.5 + (i % 3) * 0.25, 0.14, 0.05), [Math.sin(a) * 3, 1.1 + (i % 2) * 0.18, Math.cos(a) * 3], [0, a, (i % 3 - 1) * 0.12], 1, { uv: 0 }); } }, { parent: shield }); shield.scale.setScalar(0.01); shield.visible = false;
  const pins = []; // 磁盾吸住的图钉

  // ---------- 障碍（二维）：方块可带旋转，圆柱用 r ----------
  const obs = K.obs = []; const col = game.world.addBox({ pos: [0, 0.8, 0], size: [3.6, 1.5, 4.4], moving: true, data: { surface: 'metal', noCam: true, noRay: true } }); K.col = col;
  K.box = (x, z, w, dd, h = 2, ry = 0, o = {}) => { const c = game.world.addBox({ pos: [x, h / 2, z], size: [w, h, dd], rot: [0, ry, 0], data: { surface: 'wood', noCam: true } }), q = { x, z, hx: w / 2, hz: dd / 2, c: Math.cos(ry), s: Math.sin(ry), on: true, col: c, h, ...o }; obs.push(q); q.off = () => { q.on = false; c.enabled = false; }; q.set = (v) => { q.on = v; c.enabled = v; }; return q; };
  // 圆推出方块：返回法线，没碰到返回 null
  K.pushOut = (p, r, skip) => { let hit = null; for (const o of obs) { if (!o.on || o === skip) continue; const dx = p.x - o.x, dz = p.z - o.z, lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c, cx = clamp(lx, -o.hx, o.hx), cz = clamp(lz, -o.hz, o.hz); let nx = lx - cx, nz = lz - cz, l = Math.hypot(nx, nz); if (l >= r) continue; let pen; if (l > 1e-5) { nx /= l; nz /= l; pen = r - l; } else { const px = o.hx - Math.abs(lx), pz = o.hz - Math.abs(lz); if (px < pz) { nx = Math.sign(lx) || 1; nz = 0; pen = px + r; } else { nx = 0; nz = Math.sign(lz) || 1; pen = pz + r; } } const wx = nx * o.c + nz * o.s, wz = -nx * o.s + nz * o.c; p.x += wx * pen; p.z += wz * pen; hit = { o, nx: wx, nz: wz }; } return hit; };
  K.hitBox = (x, z, r) => obs.find((o) => { if (!o.on) return false; const dx = x - o.x, dz = z - o.z, lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c; return Math.abs(lx) < o.hx + r && Math.abs(lz) < o.hz + r; });

  // ---------- 炮弹 ----------
  const mkPool = (geo, mat, n, cast) => { const im = new THREE.InstancedMesh(geo, mat, n); im.castShadow = cast; im.frustumCulled = false; scene.add(im); return { im, list: Array.from({ length: n }, () => ({ on: false, p: V(), v: V(), t: 0, r: rnd(0, 6) })) }; };
  const btn = (() => { const g = G.cyl(0.36, 0.36, 0.14, 18); g.rotateX(PI / 2); return g; })(), shells = mkPool(btn, new THREE.MeshStandardMaterial({ color: 0xe0a848, emissive: 0xff8a20, emissiveIntensity: 1.1, metalness: 0.8, roughness: 0.3 }), 26, true);
  const pin = (() => { const g = G.lathe([[0, 0.3], [0.2, 0.28], [0.22, 0.2], [0.09, 0.12], [0.08, 0], [0.16, -0.06], [0.03, -0.1], [0, -0.42]], 12); g.rotateX(-PI / 2); return g; })(), pellets = mkPool(pin, new THREE.MeshStandardMaterial({ color: 0xd03a28, emissive: 0xff2a10, emissiveIntensity: 1.3, roughness: 0.4 }), 46, false);
  K.shells = shells.list; K.pellets = pellets.list;
  K.muzzle = (o = V()) => gun.localToWorld(o.set(0, 0, 2.2)); const mz = V();
  K.shoot = (target) => { if (K.heat > 0) return false; const s = shells.list.find((q) => !q.on); if (!s) return false; root.updateMatrixWorld(true); K.heat = 0.4; K.recoil = 1; K.muzzle(mz); s.on = true; s.t = 0; s.p.copy(mz); s.back = false; const a = K.turret; let dx = Math.sin(a), dz = Math.cos(a); if (target) { const l = Math.hypot(target.x - mz.x, target.z - mz.z) || 1; dx = (target.x - mz.x) / l; dz = (target.z - mz.z) / l; } s.v.set(dx * 36, 0, dz * 36); s.ty = target ? clamp((target.y ?? 1) - mz.y, -1.4, 2.5) / Math.max(4, Math.hypot(target.x - mz.x, target.z - mz.z)) * 36 : -1.4; s.v.y = s.ty; audio.sfx('tankShot', { pos: mz }); fx.burst?.(mz, '#ffc060', 10); fx.smoke?.(mz); return true; };
  K.pelt = (from, x, z, sp = 12, y = 1) => { const s = pellets.list.find((q) => !q.on); if (!s) return; s.on = true; s.t = 0; s.p.copy(from); const l = Math.hypot(x - from.x, z - from.z) || 1; s.v.set((x - from.x) / l * sp, (y - from.y) / l * sp, (z - from.z) / l * sp); };
  K.throwBack = (to) => { const n = pins.length; pins.forEach((p, i) => { const s = shells.list.find((q) => !q.on); if (!s) return; s.on = true; s.t = -i * 0.05; s.back = true; s.p.set(K.x + rnd(-1.5, 1.5), 1.2, K.z + rnd(-1.5, 1.5)); const t = to[i % Math.max(1, to.length)], a = t ? Math.atan2(t.x - s.p.x, t.z - s.p.z) : K.yaw + rnd(-0.4, 0.4); s.v.set(Math.sin(a) * 30, 0, Math.cos(a) * 30); }); pins.length = 0; shield.children.filter((c) => c.userData.pin).forEach((c) => c.removeFromParent()); return n; };
  const pinGeo = pin; K.catchPin = (p) => { if (pins.length < 14) { pins.push(1); const m = new THREE.Mesh(pinGeo, pellets.im.material); m.userData.pin = true; shield.worldToLocal(m.position.copy(p)); m.scale.setScalar(1); m.rotation.y = Math.atan2(-m.position.x, -m.position.z); shield.add(m); } }; K.pins = pins;
  const drawPool = (P, dt, grow) => { let any = false; P.list.forEach((s, i) => { if (s.on && s.t >= 0) { any = true; d.position.copy(s.p); d.rotation.set(0, Math.atan2(s.v.x, s.v.z), grow ? s.t * 14 : 0, 'YXZ'); d.scale.setScalar(1.15); } else d.scale.setScalar(0); d.updateMatrix(); P.im.setMatrixAt(i, d.matrix); }); d.rotation.order = 'XYZ'; P.im.visible = any; P.im.instanceMatrix.needsUpdate = true; };

  // ---------- 开动 ----------
  K.drive = (ix, iz, dt, aboard = true) => { // 摇杆推哪边就往哪边开；推正后方是倒车
    const mag = aboard ? Math.min(1, Math.hypot(ix, iz)) : 0; let tv = 0, turn = 0; const slow = K.shield > 0.5 ? 0.62 : 1;
    if (mag > 0.25 && K.spring > 0) { const want = Math.atan2(ix, iz); let df = turnTo(K.yaw, want), dir = 1; if (Math.abs(df) > 2.2 || (K.rev && Math.abs(df) > 1.45)) { K.rev = true; dir = -1; df = turnTo(K.yaw + PI, want); } else K.rev = false; turn = clamp(df * 5, -2.6, 2.6); tv = dir * 6.6 * K.boost * slow * mag * Math.max(0, Math.cos(df)) ** 1.5; }
    K.v = damp(K.v, tv, tv ? 4.5 : 7, dt); K.yaw += turn * dt; K.turn = damp(K.turn ?? 0, turn, 8, dt); K.push.multiplyScalar(Math.max(0, 1 - dt * 5));
    const px = K.x, pz = K.z; K.x += Math.sin(K.yaw) * K.v * dt + K.push.x * dt; K.z += Math.cos(K.yaw) * K.v * dt + K.push.z * dt; let bump = null; for (let i = 0; i < 2; i++) { const h = K.pushOut(K, TR); if (h) bump = h; } K.vx = (K.x - px) / Math.max(dt, 1e-3); K.vz = (K.z - pz) / Math.max(dt, 1e-3);
    if (bump && Math.abs(K.v) > 3.4 && (K.vx * Math.sin(K.yaw) + K.vz * Math.cos(K.yaw)) * Math.sign(K.v) < 1.5) { K.v *= -0.25; audio.sfx('clang', { pos: V(K.x, 1, K.z), volume: 0.5 }); K.tilt = 0.12; }
    if (K.spring > 0 && Math.abs(K.v) > 0.8) K.spring = Math.max(0, K.spring - dt / 46 * (K.boost > 1 ? 0 : 1)); return bump;
  };
  K.aim = (want, dt) => { K.want = want; if (K.jam) { K.turret = K.yaw; return; } K.turret += clamp(turnTo(K.turret, want), -5.5 * dt, 5.5 * dt) + turnTo(K.turret, want) * (1 - Math.exp(-dt * 7)) * 0.5; };
  K.seat = (driver, o = V()) => (driver ? hull.localToWorld(o.set(-0.55, 1.02, 1.0)) : tur.localToWorld(o.set(0, 0.42, -0.2)));
  K.keyPos = (o = V()) => hull.localToWorld(o.set(0, 0.95, -3.1));
  K.draw = (dt, t) => {
    K.heat -= dt; K.recoil = damp(K.recoil, 0, 9, dt); K.tilt = damp(K.tilt, clamp(-(K.v - (K.pv ?? 0)) / Math.max(dt, 1e-3) * 0.004, -0.09, 0.09), 6, dt); K.pv = K.v; K.roll = damp(K.roll, -(K.turn ?? 0) * Math.abs(K.v) * 0.006, 5, dt);
    root.position.set(K.x, K.y, K.z); hull.rotation.set(K.tilt - K.recoil * 0.05 * Math.cos(turnTo(K.yaw, K.turret)), K.yaw, K.roll + Math.sin(t * 31) * 0.004 * Math.min(1, Math.abs(K.v)), 'YXZ'); tur.rotation.y = turnTo(K.yaw, K.turret); gun.position.z = 0.7 - K.recoil * 0.42; key.rotation.z -= dt * (K.spring > 0 ? 0.6 + Math.abs(K.v) * 0.7 : 0); jamM.visible = K.jam;
    const w = (K.turn ?? 0) * 1.4; run[0] += (K.v + w) * dt; run[1] += (K.v - w) * dt; if (Math.abs(K.v) + Math.abs(w) > 0.05) drawTracks();
    shield.visible = K.shield > 0.03; shield.scale.setScalar(Math.max(0.01, K.shield)); shield.rotation.y = K.yaw + Math.sin(t * 3) * 0.05; shM.emissiveIntensity = 0.16 + 0.12 * Math.sin(t * 12);
    root.updateMatrixWorld(true); col.setPose([K.x, K.y + 0.8, K.z], new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), K.yaw)); drawPool(shells, dt, true); drawPool(pellets, dt, false);
  };
  K.root = root; K.hull = hull; K.tur = tur; K.key = key; K.lampM = lampM; return K;
}

// ---------- 开罐器：小头目 ----------
export function createOpener(game, set) {
  const { scene } = game, B = { x: 0, z: -240, yaw: 0, hp: 12, max: 12, on: false, st: 'off', t: 0, spin: 0, k: 0, stuck: 0 }, g = new THREE.Group(); scene.add(g); g.visible = false;
  const crankM = new THREE.MeshStandardMaterial({ color: 0xc8402a, emissive: 0xff5a20, emissiveIntensity: 0.2, roughness: 0.4 });
  set.parts((q) => {
    q.add('steel', G.box(2.2, 1.0, 3.4, 0.2), [0, 1.5, 0]).add('steelDark', G.box(2.5, 0.4, 2.6, 0.1), [0, 0.95, -0.2]).add('steel', G.box(0.5, 2.2, 1.6, 0.2), [-0.95, 2.0, 1.5]).add('steel', G.box(0.5, 1.6, 1.4, 0.2), [0.95, 1.7, 1.5]);
    for (const s of [-1, 1]) { q.add('steel', G.tube([[s * 0.7, 1.7, -1.4], [s * 1.0, 2.0, -3], [s * 1.5, 2.1, -4.6], [s * 1.9, 1.9, -6.2]], 0.26, 30, 10)).add('paintRed', G.tube([[s * 1.15, 2.08, -3.6], [s * 1.5, 2.1, -4.6], [s * 1.95, 1.88, -6.4]], 0.42, 24, 12)).add('brass', G.cyl(0.3, 0.3, 0.7, 6), [s * 0.8, 1.7, -1.2], [0, 0, PI / 2]).add('rubber', G.cyl(0.62, 0.62, 0.4, 22), [s * 1.35, 0.62, -1.2], [0, 0, PI / 2]).add('brass', G.cyl(0.3, 0.3, 0.46, 12), [s * 1.35, 0.62, -1.2], [0, 0, PI / 2]).add('brass', G.cyl(0.3, 0.26, 0.24, 16), [s * 0.95, 2.5, 2.3], [PI / 2, 0, 0]); }
    for (let i = 0; i < 5; i++) q.add('steel', G.cone(0.16, 0.6, 8), [-0.8 + i * 0.4, 0.9, 1.9], [PI / 2 + 0.3, 0, 0]);
  }, { parent: g });
  const eye = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.8, 0.3) }); set.parts((q) => { for (const s of [-1, 1]) q.add(eye, G.sph(0.22, 14, 10), [s * 0.95, 2.5, 2.42], [0, 0, 0], 1, { uv: 0 }); }, { parent: g, cast: false });
  const wheel = set.parts((q) => { const w = G.gear(1.75, 0.3, 22, 0.12); w.rotateY(PI / 2); q.add('steel', w, [0, 0, 0], [0, 0, 0], 1, { tint: 1.1 }).add('steelDark', G.cyl(0.5, 0.5, 0.7, 18), [0, 0, 0], [0, 0, PI / 2]).add('brass', G.cyl(0.24, 0.24, 1.7, 6), [0, 0, 0], [0, 0, PI / 2]); }, { parent: g }); wheel.position.set(0, 1.75, 2.5);
  const crank = set.parts((q) => { q.add('steelDark', G.cyl(0.24, 0.3, 0.9, 14), [0, 0.4, 0]); for (const s of [-1, 1]) q.add(crankM, G.box(1.5, 0.34, 0.6, 0.16), [s * 0.9, 1.0, 0], [0, 0, s * 0.24], 1, { uv: 0 }); q.add(crankM, G.sph(0.4, 16, 12), [0, 0.95, 0], [0, 0, 0], 1, { uv: 0 }); }, { parent: g }); crank.position.set(0, 2.0, -0.7);
  B.weak = (o = V()) => g.localToWorld(o.set(0, 2.9, -0.7)); B.head = (o = V()) => g.localToWorld(o.set(0, 1.6, 2.4)); B.g = g;
  B.draw = (dt, t) => { g.visible = B.on; if (!B.on) return; B.k = Math.max(0, B.k - dt * 4); B.spinV = damp(B.spinV ?? 2, B.st === 'charge' ? 26 : B.st === 'aim' ? 16 : B.stuck > 0 ? 1.2 : 4, 5, dt); wheel.rotation.x += B.spinV * dt; crank.rotation.y += dt * (B.stuck > 0 ? 0.8 : B.spinV * 0.4); const sh = B.stuck > 0 ? Math.sin(t * 38) * 0.05 : B.st === 'aim' ? Math.sin(t * 50) * 0.03 : 0; g.position.set(B.x + sh, B.y ?? 0, B.z); g.rotation.set(B.k * 0.08, B.yaw + sh, (B.roll ?? 0)); crankM.emissiveIntensity = B.stuck > 0 ? 2.6 + Math.sin(t * 12) * 1.4 : 0.25 + B.k * 3; g.updateMatrixWorld(true); };
  return B;
}
