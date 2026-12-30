// 第六章的两件工具：布布的纸伞、铁铁的风扇，还有阵风。到处都能用，不只是在机关旁边。
import * as THREE from 'three';
import { Kit, G } from './ch3-boss.js';
import { V, TAU, PI, clamp, lerp, turnTo, canvasTex } from './ch6-set.js';

const _a = V(), _b = V(), _c = V(), _d = V();
const chest = (p, o) => o.set(p.pos.x, p.pos.y + 0.7, p.pos.z);

// 酒会小纸伞：原点在柄上，+Z 是伞尖；open 0..1
export function umbrellaModel(mat) {
  const g = new THREE.Group(), N = 16, ribs = 8;
  const paper = new THREE.MeshStandardMaterial({ roughness: 0.62, side: THREE.DoubleSide, map: canvasTex(512, 512, (c) => {
    c.fillStyle = '#e4573a'; c.fillRect(0, 0, 512, 512); c.translate(256, 256);
    for (let i = 0; i < 16; i++) { c.rotate(TAU / 16); c.fillStyle = i % 2 ? 'rgba(255,214,120,.95)' : 'rgba(210,60,44,.9)'; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 250, -TAU / 32, TAU / 32); c.fill(); }
    for (const [r, w, s] of [[238, 16, '#2f7f86'], [205, 5, '#fff2d0'], [120, 8, '#fff2d0'], [70, 20, '#2f7f86']]) { c.strokeStyle = s; c.lineWidth = w; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); }
    for (let i = 0; i < 8; i++) { c.rotate(TAU / 8); c.fillStyle = '#fff2d0'; for (let k = 0; k < 5; k++) { c.save(); c.translate(160, 0); c.rotate(k * TAU / 5); c.beginPath(); c.ellipse(14, 0, 13, 8, 0, 0, TAU); c.fill(); c.restore(); } c.fillStyle = '#f0a030'; c.beginPath(); c.arc(160, 0, 7, 0, TAU); c.fill(); }
  }) });
  const canopy = new THREE.BufferGeometry(), rings = 5, idx = [], uv = [];
  for (let r = 0; r <= rings; r++) for (let i = 0; i <= N * 2; i++) { const a = i / (N * 2) * TAU, k = r / rings; uv.push(0.5 + Math.cos(a) * k * 0.49, 0.5 + Math.sin(a) * k * 0.49); }
  const row = N * 2 + 1; for (let r = 0; r < rings; r++) for (let i = 0; i < N * 2; i++) { const a = r * row + i; idx.push(a, a + row, a + 1, a + 1, a + row, a + row + 1); }
  canopy.setAttribute('position', new THREE.BufferAttribute(new Float32Array(row * (rings + 1) * 3), 3)); canopy.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); canopy.setIndex(idx);
  const cm = new THREE.Mesh(canopy, paper); cm.castShadow = true; cm.frustumCulled = false; g.add(cm);
  const k = new Kit(mat); k.add(G.cyl(0.028, 0.028, 1.05, 8), 'woodLight', [0, 0, 0.42], [PI / 2, 0, 0]).add(G.cone(0.045, 0.16, 8), 'brass', [0, 0, 1.02], [PI / 2, 0, 0]).add(G.cyl(0.06, 0.06, 0.12, 10), 'woodLight', [0, 0, 0.42], [PI / 2, 0, 0]); k.build(g);
  const ribG = new THREE.CylinderGeometry(0.012, 0.012, 1, 4), ribM = new THREE.InstancedMesh(ribG, mat('woodLight'), ribs); ribM.frustumCulled = false; g.add(ribM); const d = new THREE.Object3D(), Y = V(0, 1, 0);
  let cur = -1;
  g.setOpen = (o) => {
    if (Math.abs(o - cur) < 0.002) return; cur = o; const R = lerp(0.12, 0.98, o), dep = lerp(0.62, 0.34, o), p = canopy.attributes.position;
    for (let r = 0, n = 0; r <= rings; r++) for (let i = 0; i <= N * 2; i++, n++) { const a = i / (N * 2) * TAU, q = r / rings, sc = 1 - 0.1 * o * q * (0.5 - 0.5 * Math.cos(a * ribs)); p.setXYZ(n, Math.cos(a) * R * Math.sin(q * 1.45) * sc, Math.sin(a) * R * Math.sin(q * 1.45) * sc, 0.98 - dep * (1 - Math.cos(q * 1.45)) / 0.88); }
    p.needsUpdate = true; canopy.computeVertexNormals();
    for (let i = 0; i < ribs; i++) { const a = (i + 0.5) / ribs * TAU, A = V(0, 0, 0.42), B = V(Math.cos(a) * R * 0.55, Math.sin(a) * R * 0.55, 0.98 - dep * 0.3); d.position.lerpVectors(A, B, 0.5); d.quaternion.setFromUnitVectors(Y, _a.subVectors(B, A).normalize()); d.scale.set(1, A.distanceTo(B), 1); d.updateMatrix(); ribM.setMatrixAt(i, d.matrix); } ribM.instanceMatrix.needsUpdate = true;
  };
  g.setOpen(0); return g;
}

export function fanModel(mat) {
  const g = new THREE.Group(), teal = mat('paintTeal', { color: 0xbfeee2 }); let k = new Kit(mat);
  k.add(G.cyl(0.075, 0.09, 0.34, 14), teal, [0, -0.04, 0.02]).add(G.cyl(0.13, 0.1, 0.3, 18), teal, [0, 0.12, 0.2], [PI / 2, 0, 0]).add(G.sph(0.13, 16, 10), teal, [0, 0.12, 0.05]).add(G.box(0.05, 0.05, 0.04, 0.01), 'emissiveRed', [0, 0.04, -0.06]);
  for (const r of [0.1, 0.2, 0.3, 0.38]) k.add(G.tor(r, r > 0.35 ? 0.022 : 0.008, 5, 30), 'steel', [0, 0.12, 0.56]); k.add(G.tor(0.38, 0.022, 5, 30), 'steel', [0, 0.12, 0.4]);
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; k.add(G.cyl(0.007, 0.007, 0.38, 4), 'steel', [Math.cos(a) * 0.19, 0.12 + Math.sin(a) * 0.19, 0.57], [0, 0, a + PI / 2]).add(G.cyl(0.007, 0.007, 0.17, 4), 'steel', [Math.cos(a) * 0.38, 0.12 + Math.sin(a) * 0.38, 0.48], [PI / 2, 0, 0]); }
  k.build(g, { cast: [teal] });
  const rotor = new THREE.Group(); rotor.position.set(0, 0.12, 0.48); g.add(rotor); k = new Kit(mat); k.add(G.sph(0.07, 12, 8), 'brass');
  for (let i = 0; i < 3; i++) { const b = new THREE.SphereGeometry(0.16, 12, 8); b.scale(1, 0.62, 0.1); b.translate(0.18, 0, 0); b.rotateX(0.5); b.rotateZ(i * TAU / 3); k.add(b, mat('paintYellow')); } k.build(rotor, { cast: false });
  g.userData.rotor = rotor; return g;
}

// K：章节上下文。返回 { update, gust, blow, shield… }
export function createTools(game, K) {
  const { fx, audio, players } = game, [bubu, tie] = players, mat = K.mat;
  const um = umbrellaModel(mat), fan = fanModel(mat);
  const T = { things: [], shield: false, shieldDir: V(0, 0, -1), open: 0, fanned: 0, lifted: 0, fanT: 0, fanDir: V(0, 0, -1), fanOn: false, threat: null, um, fan, blocks: 0, airFuel: 0.55, muteFan: false };
  const gust = fx.gust?.() ?? null; if (gust) gust.visible = false; let loop = null, spin = 0, wantOpen = 0, sheltT = 0;
  const sfx = K.sfx;

  // ---------- 纸伞 ----------
  const wasOpen = (on) => { if (on !== T.wide) { T.wide = on; if (on) sfx('umbrellaOpen', bubu.pos, 0.9); else sfx('umbrellaClose', bubu.pos, 0.6); } };
  T.defs = []; game.tool(0, T.defs[0] = {
    label: '纸伞', model: um, pose: 'aim', hideLine: true,
    onHold(p) {
      if (p.rider) { wantOpen = 1; wasOpen(true); return; }
      if (p.grounded) { // 盾
        p.gliding = null; T.shield = true; wantOpen = 1; wasOpen(true); p.slow = 0.62;
        const th = T.threatFn?.(p) ?? T.threat; // 来风、来袭的方向：自动对准
        if (th && th.lengthSq() > 0.01) { T.shieldDir.copy(th).setY(0).normalize().negate(); p.yaw += turnTo(p.yaw, Math.atan2(T.shieldDir.x, T.shieldDir.z)) * 0.5; } else T.shieldDir.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
        (p.aim ??= V()).copy(p.pos).addScaledVector(T.shieldDir, 3); p.aim.y = p.pos.y + 0.85;
      } else { // 滑翔：上升时先不撑开，免得白白跳得更高；有风托着就马上撑
        T.shield = false; p.slow = 1; p.aim = null; const lifted = game.time - Math.max(T.fanned, T.lifted) < 0.25;
        if (p.gliding || p.vel.y < 1.2 || lifted) { if (!p.gliding) p.gliding = { fall: 2.2, speed: 8 }; wantOpen = 1; wasOpen(true); }
      }
    },
    onRelease(p) { p.gliding = null; T.shield = false; p.aim = null; p.slow = 1; wantOpen = 0; wasOpen(false); },
  });

  // 挡不挡得住：move 是来袭的方向（单位向量）
  T.blocked = (p, move, r = 2.8) => {
    if (!T.shield || !bubu.alive || !bubu.toolOn) return false;
    if (T.shieldDir.x * move.x + T.shieldDir.z * move.z > -0.3) return false;
    if (p === bubu) return true;
    _a.subVectors(p.pos, bubu.pos); if (Math.abs(_a.y) > 1.6) return false; const along = _a.x * move.x + _a.z * move.z, side = Math.abs(_a.x * move.z - _a.z * move.x);
    return along > -0.5 && along < r && side < 1.5;
  };

  // ---------- 风扇 ----------
  const RANGE = 11;
  const _aim = V(); // pos() 常返回共用向量，必须存副本
  function fanTarget(p) {
    let best = null, bs = 1e9; chest(p, _a); const cy = game.cameraYaw(1);
    const consider = (pos, w, need) => { _b.subVectors(pos, _a); const d = _b.length(); if (d > RANGE + 1.5) return; const y = Math.atan2(_b.x, _b.z), off = Math.min(Math.abs(turnTo(p.yaw, y)), Math.abs(turnTo(cy, y)) + 0.2); if (Math.hypot(_b.x, _b.z) > 1.6 && off > need) return; const s = (d + off * 5) * w; if (s < bs) { bs = s; best = _aim.copy(pos); } };
    if (bubu.alive && !bubu.grounded && !bubu.rider && bubu.toolOn && bubu.pos.y > p.pos.y - 3) consider(chest(bubu, _c), 0.25, 2.2);
    for (const t of T.things) if (t.on ? t.on() : true) consider(t.pos(), t.w ?? 1, t.angle ?? 0.95);
    return best;
  }
  game.tool(1, T.defs[1] = {
    label: '风扇', model: fan, pose: 'aim', hideLine: true,
    onPress(p) { loop = audio.loop?.('fan', { pos: p.pos }); sfx('fanBlow', p.pos, 0.7); T.fanOn = true; },
    onHold(p, dt) {
      T.fanT = game.time; T.power = Math.min(1, (T.power ?? 0) + dt * 5);
      if (p.rider) return;
      chest(p, _a); const at = fanTarget(p); let dir;
      if (at) { dir = _d.subVectors(at, _a).normalize(); if (Math.hypot(p.input.x, p.input.y) < 0.3 && Math.hypot(dir.x, dir.z) > 0.25) p.yaw += turnTo(p.yaw, Math.atan2(dir.x, dir.z)) * Math.min(1, dt * 10); }
      else dir = _d.set(Math.sin(p.yaw), 0.04, Math.cos(p.yaw)).normalize();
      if (!p.grounded && !at && p.vel.y > -6 && T.airFuel > 0) { // 对着地面吹，自己被托一下
        T.airFuel -= dt; p.vel.y += (p.vel.y > 0 ? 9 : 20) * dt; dir.set(0, -1, 0); if (Math.random() < 0.4) K.FX('dust', V(p.pos.x, p.pos.y - 0.2, p.pos.z), 0.3);
      }
      T.fanDir.copy(dir); (p.aim ??= V()).copy(_a).addScaledVector(dir, 5);
      blow(_a, dir, dt, p);
    },
    onRelease(p) { p.aim = null; loop?.stop?.(); loop = null; T.fanOn = false; T.power = 0; },
  });

  // 从 from 沿 dir 吹：布布、机关、羽毛都吃这一下
  function blow(from, dir, dt, p) {
    if (bubu.alive && !bubu.grounded && !bubu.rider) {
      chest(bubu, _c).sub(from); const d = _c.length(); _c.divideScalar(d || 1);
      if (d < 12.5 && (_c.dot(dir) > 0.7 || d < 1.6)) {
        const k = clamp((13 - d) / 4, 0, 1);
        if (bubu.toolOn) { T.fanned = game.time; bubu.push.x += _c.x * 24 * k; bubu.push.z += _c.z * 24 * k; if (bubu.vel.y < 5.2) bubu.push.y += (15 + 26 * Math.max(0.35, _c.y)) * k * clamp((bubu.pos.y - p.pos.y - 9.5) / -1.5, 0, 1); } // 最高托到头顶 9 左右
      }
    }
    for (const t of T.things) {
      if (t.on && !t.on()) continue; _c.copy(t.pos()).sub(from); const d = _c.length(); if (d > RANGE + (t.r ?? 0.6)) continue; _c.divideScalar(d || 1);
      const miss = Math.sqrt(Math.max(0, 1 - _c.dot(dir) ** 2)) * d; if (_c.dot(dir) < 0 && d > 1.5) continue; if (miss < (t.r ?? 0.6) + 0.5 + d * 0.16) t.blow(dt, clamp(1.25 - d / 14, 0.35, 1), dir, p);
    }
  }
  T.thing = (o) => { T.things.push(o); return o; };

  // ---------- 阵风：先有预兆再吹。风要自己推人，game.wind 推不动站着的人 ----------
  T.gust = { dir: V(1, 0, 0), power: 0, warn: 0, zone: null, speed: 7.4, air: 9 };
  T.calm = 0.12;
  const sheltered = (p, dir) => { // 上风口几米内有烟囱
    chest(p, _a); const hit = game.world.raycast(_a, _b.copy(dir).negate().setY(0).normalize(), 4.6, (c) => !c.data.cover); return !!hit;
  };
  function applyGust(dt) {
    const g = T.gust; let any = 0; T.threat = null;
    for (const p of players) {
      if (!p.alive || p.locked || p.rider || !g.zone?.(p)) continue; any = 1;
      if (g.warn > 0 || g.power > 0) { if (p === bubu) T.threat = g.dir; }
      if (g.power <= 0.02) continue;
      p.safe = false;
      if (sheltered(p, g.dir)) { p.safe = true; continue; }
      if (T.blocked(p, g.dir)) { p.safe = true; sheltT += dt; if (Math.random() < 0.5) K.FX('dash', V(bubu.pos.x + T.shieldDir.x, bubu.pos.y + 0.8, bubu.pos.z + T.shieldDir.z), g.dir); if (Math.random() < 0.1) game.vibrate(p.id, 20); continue; }
      let v = p.grounded ? g.speed : g.air; if (p === tie && T.fanOn && T.fanDir.dot(g.dir) < -0.4) v *= 0.45; // 用风扇顶着
      if (p.gliding) v *= 1.3; p.pos.addScaledVector(g.dir, v * g.power * dt); if (Math.random() < 0.12) game.vibrate(p.id, 30);
    }
    return any;
  }

  T.update = (dt, t) => {
    if (bubu.grounded || !bubu.toolOn) { if (bubu.gliding) bubu.gliding = null; }
    if (!bubu.alive) { wantOpen = 0; T.shield = false; bubu.slow = 1; }
    if (tie.grounded) T.airFuel = 0.55;
    T.open += (wantOpen - T.open) * Math.min(1, dt * (wantOpen ? 16 : 9)); um.setOpen(T.forceOpen ?? T.open);
    spin += ((tie.toolOn || T.forceFan ? 34 : 1.2) - spin) * Math.min(1, dt * 5); fan.userData.rotor.rotation.z += spin * dt;
    if (gust) { gust.visible = !!tie.toolOn && !T.muteFan; if (gust.visible) gust.set(fan.localToWorld(_a.set(0, 0.12, 0.6)), T.fanDir, RANGE * 0.86, 0.35 + 0.65 * (T.power ?? 0)); }
    // 上升气流里自己限速，别越飞越快
    for (const u of T.lifts) { const on = u.on(); u.k += ((on ? 1 : 0) - u.k) * Math.min(1, dt * 3); if (u.k > 0.3 && u.puff && Math.random() < dt * 9) K.FX('steam', V(u.x + (Math.random() - 0.5) * u.r, u.y0, u.z + (Math.random() - 0.5) * u.r), 0.8); if (!on) continue;
      if (bubu.alive && !bubu.rider && bubu.toolOn && Math.hypot(bubu.pos.x - u.x, bubu.pos.z - u.z) < u.r && bubu.pos.y > u.y0 - 0.5 && bubu.pos.y < u.y1) { T.lifted = t; if (!bubu.grounded) { const want = u.v ?? 6.5; bubu.push.y += bubu.vel.y < want ? 34 : 12; } } }
    applyGust(dt);
    const g = T.gust, w = K.set.windU, p = Math.max(T.calm, g.power, g.warn * 0.4); w.uP.value += (p - w.uP.value) * Math.min(1, dt * 5); w.uDir.value.copy(g.dir); w.uC.value.copy(K.viewCenter());
  };
  T.lifts = [];
  T.lift = (x, z, y0, y1, r, on, o = {}) => { const u = { x, z, y0, y1, r, on, k: 0, ...o }; T.lifts.push(u); return u; };
  T.stop = () => { loop?.stop?.(); loop = null; if (gust) gust.visible = false; };
  return T;
}
