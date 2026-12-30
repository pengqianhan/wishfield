// 骑动物：动物跟着玩家走，碰撞和跑跳还是原来的手感；能力键换成动物的本事，“冲”是跳下来
import * as THREE from 'three';
import { createOrigami } from './x5a-fold.js';
import { createGauge, wrapA, ease } from './x5-tools.js';

const PI = Math.PI, { clamp, lerp, damp } = THREE.MathUtils;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const G_UP = 26, G_DOWN = 38; // 和 player.js 一致，用来算落点
export const NAME = { frog: '青蛙', elephant: '大象', crab: '螃蟹', chick: '雏鸟' };

export function createZoo(game, D) {
  const { scene, world, fx, audio, players } = game, { sfx } = D;
  const _a = V(), _b = V(), _c = V(), _d = V(), DOWN = V(0, -1, 0);
  const seatG = players.map(() => { const g = new THREE.Group(); scene.add(g); return g; });
  const Z = { all: {}, pads: [], blow: [], onLeap: null, race: false, rain: () => 0, flaps: 3, snipAir: null };
  const mount = [null, null]; Z.mount = mount;
  Z.of = (p) => mount[p.id]?.type ?? null;
  Z.who = (type) => players.find((p) => p.alive && mount[p.id]?.type === type) ?? null;

  const gauge = players.map((p) => createGauge(scene, p.id ? '#6fe0d2' : '#ffc05a')), wetG = players.map(() => createGauge(scene, '#5fb4ff'));
  // 青蛙落点：地上的圈和一串小点
  const ringM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe27a').multiplyScalar(1.6), transparent: true, opacity: 0.9, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.8, 36).rotateX(-PI / 2), ringM); ring.visible = false; ring.renderOrder = 4; scene.add(ring);
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 8, 6), ringM, 14), _m = new THREE.Matrix4(); dots.frustumCulled = false; dots.visible = false; scene.add(dots);

  const TOOLS = {
    frog: { label: '蓄力', pose: 'sit', hideLine: true, onPress(p) { const a = mount[p.id]; if (a && p.grounded) { a.charge = 0.001; sfx('uiMove', p.pos, { pitch: 0.7 }); } },
      onHold(p, dt) { const a = mount[p.id]; if (!a) return; if (!a.charge && p.grounded) a.charge = 0.001; if (!a.charge) return; if (!p.grounded && !Z.race) { a.charge = 0; return; } a.charge = Math.min(1, a.charge + dt / 0.75); if (!Z.race) p.slow = 0; },
      onRelease(p) { const a = mount[p.id]; if (!a) return; if (a.charge && p.alive && !p.locked) leap(p, a, a.charge); a.charge = 0; } },
    elephant: { label: '喷气', pose: 'sit', hideLine: true, onPress(p) { const a = mount[p.id]; if (a) { a.blow = true; sfx('fanBlow', p.pos); } }, onHold(p) { if (mount[p.id]) p.slow = 0.3; }, onRelease(p) { const a = mount[p.id]; if (a) { a.blow = false; p.slow = SPEED.elephant; } } },
    crab: { label: '钳子', pose: 'sit', hideLine: true, onPress(p) { const a = mount[p.id]; if (!a) return; a.snap = 1; sfx('cut', p.pos, { pitch: 0.7 }); Z.snipAir?.(p); } },
    chick: { label: '扑腾', pose: 'sit', hideLine: true, onPress(p) { const a = mount[p.id]; if (a) flap(p, a); } },
  };
  const SPEED = { frog: 1, elephant: 0.72, crab: 1.12, chick: 0.95 }, SEATCAM = { frog: 1, elephant: 1, crab: 1, chick: 1 };

  function flap(p, a) {
    if (p.grounded) { p.input.jump = true; return; }
    if (a.flaps <= 0) { sfx('uiMove', p.pos, { pitch: 1.5 }); return; }
    a.flaps--; a.flapT = 0; p.vel.y = 7.0; sfx('umbrellaOpen', p.pos, { pitch: 1.6, volume: 0.6 }); fx.paper?.(_a.copy(p.pos).setY(p.pos.y + 0.6), 3);
  }
  const pow = (c) => { c = ease(clamp(c * 1.1, 0, 1)) * 0.75 + c * 0.25; return Z.race ? [lerp(12, 15.2, c), lerp(11, 12.5, c)] : [lerp(8.6, 15.6, c), lerp(3.6, 10, c)]; };
  // 预测落点；附近有落脚垫就对准它
  const pred = { pos: V(), t: 0, vh: 0, yaw: 0, ok: false, pts: Array.from({ length: 40 }, () => V()), n: 0 };
  function fly(from, vx, vy, vz) {
    let y = from.y, x = from.x, z = from.z, v = vy, n = 0; const dt = 1 / 30;
    for (let i = 0; i < 70; i++) {
      _a.set(x, y + 0.02, z); v -= (v > 0 ? G_UP : G_DOWN) * dt; x += vx * dt; y += v * dt; z += vz * dt; if (n < 40) pred.pts[n++].set(x, y, z);
      _b.set(x, y, z).sub(_a); const l = _b.length(), hit = v < 0 ? world.raycast(_a, _b.divideScalar(l), l + 0.02, (c) => c.data.wall) : null;
      if (hit) { pred.pos.copy(hit.point); pred.t = (i + 1) * dt; pred.n = n; return (pred.ok = true); }
      if (y < from.y - 14) break;
    }
    pred.pos.set(x, y, z); pred.n = Math.min(n, 24); return (pred.ok = false);
  }
  function aimLeap(p, c) {
    const [vy, vh] = pow(c); let yaw = p.yaw; fly(p.pos, Math.sin(yaw) * vh, vy, Math.cos(yaw) * vh); pred.vh = vh; pred.yaw = yaw; pred.vy = vy;
    let best = null, bd = 9; for (const q of Z.pads) { if (q.ok && !q.ok()) continue; const w = q.at(); const d = Math.hypot(w.x - pred.pos.x, w.z - pred.pos.z); if (d < q.r && d < bd && w.distanceTo(p.pos) > 1.6) { bd = d; best = w; } }
    if (best) { // 算到那个高度要多久，再反推水平速度
      const dh = best.y - p.pos.y, peak = vy * vy / (2 * G_UP); if (peak > dh + 0.25) { const t = vy / G_UP + Math.sqrt(2 * (peak - dh) / G_DOWN), dx = best.x - p.pos.x, dz = best.z - p.pos.z, v = Math.hypot(dx, dz) / t; if (v < 12.5) { pred.vh = v; pred.yaw = Math.atan2(dx, dz); fly(p.pos, dx / t, vy, dz / t); } }
    }
  }
  function leap(p, a, c) {
    aimLeap(p, c); const { vh, yaw, vy } = pred; p.yaw = yaw; p.launch([Math.sin(yaw) * vh, vy, Math.cos(yaw) * vh]); a.leapT = 0.01; a.leapV = vh; a.leapYaw = yaw; p.slow = Math.max(0.6, vh / 6.5); a.stretch = 1;
    sfx('frogHop', p.pos); fx.dust(p.pos, 1.5); game.vibrate(p.id, 40); Z.onLeap?.(p, c);
  }

  // ───── 一只动物 ─────
  Z.make = (type, note, at) => {
    const o = createOrigami(D, type, note), a = { type, o, pos: V(...at), yaw: PI, ready: false, owner: null, charge: 0, blow: false, snap: 0, flaps: 3, flapT: 9, leapT: 0, stretch: 0, wet: 0, soggy: 0, ph: 0, walk: 0, grow: 1, hop: 0, vis: true, gust: null, sleep: 0, npc: false, air: 0 };
    o.group.position.copy(a.pos); scene.add(o.group); Z.all[type] = a;
    for (const by of ['needle', 'magnet']) game.target({ by, kind: 'tap', pos: () => _d.copy(a.pos).setY(a.pos.y + 1), range: 3.2, label: `骑${NAME[type]}`, canUse: (p) => a.ready && !a.npc && a.vis && (!a.can || a.can()) && !mount[p.id] && !mount.includes(a) && !p.rider, onStart: (p) => Z.ride(p, a) });
    return a;
  };
  Z.ride = (p, a, quiet) => {
    if (mount[p.id]) Z.off(p, false); const i = mount.indexOf(a); if (i >= 0) Z.off(players[i], false);
    mount[p.id] = a; a.owner = p; a.flaps = Z.flaps; a.leapT = 0; a.charge = 0; seatG[p.id].add(p.avatar.root); p.pose('sit'); p.gliding = null; game.tool(p.id, TOOLS[a.type]); p.slow = SPEED[a.type];
    if (!quiet) { p.teleport(V(a.pos.x, a.pos.y + 0.05, a.pos.z)); p.yaw = a.yaw; p.snapCamera = false; sfx('foldPaper', p.pos); fx.paper?.(p.pos, 8); a.hop = 1; }
    Z.onRide?.(p, a);
  };
  Z.off = (p, hop = true) => {
    const a = mount[p.id]; if (!a) return; mount[p.id] = null; a.charge = 0; if (a.blow) a.blow = false; a.pos.copy(p.pos); a.air = 0;
    p.stopTool(); scene.add(p.avatar.root); seatG[p.id].position.set(0, 0, 0); p.pose(null); p.slow = 1; p.gliding = null; game.tool(p.id, p.id ? D.torchTool : D.scissors);
    if (hop && p.alive) { p.launch([Math.sin(p.yaw) * 4.5, 7.5, Math.cos(p.yaw) * 4.5]); p.pos.y += a.o.d.seat[1] * 0.6; }
  };
  Z.speed = SPEED;

  // ───── 每帧 ─────
  const drop = (a) => { const h = world.raycast(_a.set(a.pos.x, a.pos.y + 1.2, a.pos.z), DOWN, 30, (c) => c.data.wall); return h ? h.point.y : null; };
  let tipT = 0;
  Z.update = (dt, t) => {
    ring.visible = dots.visible = false;
    for (const p of players) {
      const a = mount[p.id]; if (!a) { gauge[p.id].set(p.pos, 0); wetG[p.id].set(p.pos, 0); continue; }
      if (!p.alive) { if (!a.dead) { a.dead = true; a.charge = 0; a.blow = false; } continue; }
      if (a.dead) { a.dead = false; a.grow = 0; a.wet = 0; a.soggy = 0; p.pose('sit'); a.flaps = Z.flaps; p.slow = SPEED[a.type]; } // 重生：动物重新折好再来
      const inp = p.input;
      if (inp.dash) { inp.dash = false; if (!Z.race && !p.locked && a.soggy <= 0) { Z.off(p); continue; } }
      if (a.soggy > 0) { inp.x = inp.y = 0; inp.jump = inp.ability = false; }
      if (p.grounded) { a.flaps = Z.flaps; a.air = 0; if (a.leapT > 0.12) { a.leapT = 0; p.slow = SPEED[a.type]; a.hop = 1; Z.onLand?.(p, a); } else if (a.type === 'chick') p.slow = SPEED.chick; else if (!p.toolOn && a.leapT === 0) p.slow = SPEED[a.type]; } else a.air += dt;
      if (a.leapT > 0) a.leapT += dt;
      if (a.leapT > 0.05 && a.leapT < 1.05 && !p.grounded) { const n = Math.sin(a.leapYaw), c = Math.cos(a.leapYaw); if (p.vel.x * n + p.vel.z * c < a.leapV * 0.45) { p.vel.x = n * a.leapV * 0.6; p.vel.z = c * a.leapV * 0.6; } } // 贴着墙起跳也能翻过去
      if (inp.jump && a.type !== 'frog' && a.air > 0.14) { inp.jump = false; if (a.type === 'chick') flap(p, a); } // 只有青蛙能二段跳；雏鸟在空中按跳也算扑腾
      if (inp.jump && a.leapT > 0) inp.jump = false;
      if (inp.jump) a.hop = 1;
      p.gliding = a.type === 'chick' && !p.grounded ? { fall: a.wet > 0.6 ? 4.2 : 2.5, speed: 6.6 } : null;
      if (a.type === 'frog' && a.charge > 0) {
        aimLeap(p, a.charge); ring.visible = pred.ok; ring.position.copy(pred.pos).setY(pred.pos.y + 0.06); ring.scale.setScalar(1 + Math.sin(t * 9) * 0.06); dots.visible = true;
        for (let i = 0; i < 14; i++) { const q = pred.pts[Math.min(pred.n - 1, Math.floor((i + 1) / 14 * pred.n))] ?? p.pos; _m.makeScale(1, 1, 1); _m.setPosition(q.x, q.y + 0.35, q.z); dots.setMatrixAt(i, _m); } dots.instanceMatrix.needsUpdate = true;
      }
      _c.set(p.pos.x, p.pos.y + a.o.d.seat[1] + 1.65, p.pos.z); gauge[p.id].set(_c, a.charge > 0.05 ? a.charge : 0); if (a.wet > 0.06) _c.y += a.charge > 0.05 ? 0.7 : 0; wetG[p.id].set(_c, a.wet > 0.06 ? a.wet : 0); if (a.wet > 0.7) wetG[p.id].color(Math.sin(t * 16) > 0 ? '#ff5a4a' : '#5fb4ff'); else wetG[p.id].color('#5fb4ff');
      a.pos.copy(p.pos); a.v = Math.hypot(p.vel.x, p.vel.z); a.vy = p.vel.y; a.g = p.grounded;
      const want = a.type === 'crab' ? p.yaw + PI / 2 : p.yaw; a.yaw += wrapA(want - a.yaw) * (1 - Math.exp(-dt * 14));
    }
    for (const k in Z.all) {
      const a = Z.all[k], o = a.o, on = mount.includes(a), R = o.rot; if (!a.ready && o.k < 1) continue;
      o.group.visible = a.vis; if (!a.vis) continue;
      if (!on && !a.npc) { // 没人骑：站着；主人走远了自己跟来
        a.v = 0; if (a.walkTo) { const dx = a.walkTo[0] - a.pos.x, dz = a.walkTo[1] - a.pos.z, l = Math.hypot(dx, dz), sp = 5.5; if (l > 0.2) { a.pos.x += dx / l * sp * dt; a.pos.z += dz / l * sp * dt; a.v = sp; a.yaw += wrapA(Math.atan2(dx, dz) + (k === 'crab' ? PI / 2 : 0) - a.yaw) * (1 - Math.exp(-dt * 9)); } else a.yaw += wrapA((a.faceTo ?? 0) - a.yaw) * (1 - Math.exp(-dt * 6)); } const y = drop(a); a.vy = 0; a.g = true; if (y !== null) { a.vyy = Math.min((a.vyy ?? 0) + 30 * dt, 20); a.pos.y = Math.max(y, a.pos.y - a.vyy * dt); if (a.pos.y <= y + 0.001) a.vyy = 0; }
        const w = a.owner; if (w?.alive && w.grounded && !mount[w.id] && !a.stay && !a.walkTo && (a.pos.distanceTo(w.pos) > 11 || y === null || y < a.pos.y - 6)) { fx.poof(a.pos); a.pos.set(w.pos.x + 1.6, w.pos.y + 0.05, w.pos.z + 1.2); const yy = drop(a); if (yy === null || yy < w.pos.y - 1) a.pos.copy(w.pos); a.grow = 0; sfx('foldPaper', a.pos); }
      }
      // 动作
      a.grow = Math.min(1, a.grow + dt / 0.55); if (a.grow < 1) o.k = Math.max(0.05, a.grow); else o.k = 1;
      a.walk = damp(a.walk, clamp((a.v ?? 0) / 6, 0, 1.6), 10, dt); a.ph += dt * (5 + (a.v ?? 0) * 1.55) * (a.walk > 0.05 ? 1 : 0.0); a.hop = Math.max(0, a.hop - dt * 3.2); a.snap = Math.max(0, a.snap - dt * 4.5); a.flapT += dt; a.stretch = damp(a.stretch, 0, 3.4, dt);
      let bob = 0, sq = 1 - Math.sin(a.hop * PI) * 0.2, pitch = 0; const s = Math.sin(a.ph), w = Math.min(1, a.walk), idle = Math.sin(t * 2 + a.ph);
      if (k === 'frog') { const h = Math.max(0, Math.sin(a.ph * 0.95)), air = a.g ? h * w : 1; bob = a.g ? h * 0.34 * w : 0; sq *= 1 - (a.charge || 0) * 0.42 + (a.g ? (h - 0.4) * 0.12 * w : a.stretch * 0.16) + idle * 0.012; for (const e of 'LR') { const q = e === 'L' ? 1 : -1; R['leg' + e].x = damp(R['leg' + e].x, air * 1.15, 16, dt); R['leg' + e].y = damp(R['leg' + e].y, -q * air * 0.35, 16, dt); R['arm' + e].x = damp(R['arm' + e].x, -air * 0.55, 16, dt); } pitch = a.g ? -h * 0.1 * w : clamp(-(a.vy ?? 0) * 0.035, -0.45, 0.4); }
      if (k === 'elephant') { bob = Math.abs(s) * 0.07 * w; R.lfL.x = s * 0.5 * w; R.lfR.x = -s * 0.5 * w; R.lbL.x = -s * 0.5 * w; R.lbR.x = s * 0.5 * w; const b = a.blow ? 1 : 0; a.bk = damp(a.bk ?? 0, b, 9, dt); R.trunk.x = lerp(Math.sin(t * 1.3) * 0.1 + 0.06, -1.25 + Math.sin(t * 31) * 0.04, a.bk); R.trunk.z = Math.sin(t * 0.9) * 0.16 * (1 - a.bk); R.head.x = Math.sin(a.ph * 0.5) * 0.05 * w - a.bk * 0.1; for (const [e, q] of [['L', 1], ['R', -1]]) R['ear' + e].y = q * (0.12 + Math.sin(t * 2.1) * 0.12 + a.bk * 0.35); R.tail.z = Math.sin(t * 2.7) * 0.35; pitch = 0; }
      if (k === 'crab') { bob = Math.abs(Math.sin(a.ph * 1.3)) * 0.06 * w; ['m_', 'n_', 'o_'].forEach((g, i) => { for (const [e, q] of [['L', 1], ['R', -1]]) { R[g + e].z = q * (Math.sin(a.ph * 1.3 + i * 2.1 + (q > 0 ? 0 : 1.6)) * 0.28 * w); R[g + e].y = Math.cos(a.ph * 1.3 + i * 2.1) * 0.22 * w; } }); for (const [e, q] of [['L', 1], ['R', -1]]) { R['claw' + e].x = -0.22 - Math.sin(t * 2 + q) * 0.05 - a.snap * 0.5; R['claw' + e].y = -q * a.snap * 0.35; R['pin' + e].y = q * (0.34 * (1 - a.snap) + Math.sin(t * 3 + q) * 0.05 - 0.1); } }
      if (k === 'chick') { bob = Math.abs(Math.sin(a.ph * 1.4)) * 0.16 * w; const f = a.g ? 0.15 + Math.sin(t * 2.4) * 0.05 : a.flapT < 0.42 ? Math.cos(a.flapT / 0.42 * PI * 2) * 1.0 : 0.18 + Math.sin(t * 9) * 0.1; for (const [e, q] of [['L', 1], ['R', -1]]) R['wing' + e].z = damp(R['wing' + e].z, q * (a.g ? -0.55 : f), 26, dt); R.head.x = Math.sin(a.ph * 1.4) * 0.16 * w + Math.max(0, Math.sin(t * 0.8) - 0.9) * 4; R.tail.x = Math.sin(t * 3) * 0.1; pitch = a.g ? 0 : clamp(-(a.vy ?? 0) * 0.03, -0.3, 0.3); }
      a.sagK = damp(a.sagK ?? 0, a.soggy > 0 ? 1 : a.wet * 0.28, a.soggy > 0 ? 5 : 6, dt); o.sag = a.sagK < 0.004 ? 0 : a.sagK; o.squash = sq; o.mat.color.setScalar(1 - Math.min(1, a.wet) * 0.42);
      o.group.position.set(a.pos.x, a.pos.y + 0.03 + bob, a.pos.z); o.group.rotation.set(0, a.yaw, 0); o.mesh.rotation.x = o.eyes.rotation.x = pitch; o.apply();
      // 座位
      const pi = mount.indexOf(a); if (pi >= 0 && players[pi].alive) { const st = o.d.seat, p = players[pi], y = st[1] * sq * (1 - o.sag * 0.9), c = Math.cos(a.yaw), n = Math.sin(a.yaw), zz = st[2] + Math.sin(pitch) * -0.3; seatG[pi].position.set(st[0] * c + zz * n, y + bob - 0.08, -st[0] * n + zz * c); }
      // 大象鼻子的风
      if (k === 'elephant') { if (a.blow && !a.gust) a.gust = fx.gust?.() ?? null; if (a.gust) { a.gust.visible = a.blow; if (a.blow) { const dx = Math.sin(a.yaw), dz = Math.cos(a.yaw); _a.set(a.pos.x + dx * 2.6, a.pos.y + 1.9, a.pos.z + dz * 2.6); _b.set(dx, -0.06, dz).normalize(); a.gust.set(_a, _b, 13, 1); if ((tipT -= dt) < 0) { tipT = 0.12; fx.paper?.(_c.copy(_a).addScaledVector(_b, 1), 2); } for (const q of Z.blow) { if (q.ok && !q.ok()) continue; const w = q.at(), ex = w.x - a.pos.x, ez = w.z - a.pos.z, d = Math.hypot(ex, ez); if (d < q.r && Math.abs(wrapA(Math.atan2(ex, ez) - a.yaw)) < (d < 3 ? 1.2 : 0.55)) q.fn(dt, _b, d); } } } }
      // 雨
      if (on) { const r = Z.rain(a); if (a.soggy > 0) a.soggy -= dt; else { a.wet = clamp(a.wet + (r > 0 ? dt * r : -dt / 0.9), 0, 1); if (r > 0 && Math.random() < dt * 3) fx.splash?.(_a.set(a.pos.x + (Math.random() - 0.5) * 1.6, a.pos.y + a.o.d.seat[1], a.pos.z + (Math.random() - 0.5) * 1.6), 0.05); if (a.wet >= 1) { a.soggy = 1.5; sfx('inkSplat', a.pos); game.vibrate(pi, 160); Z.onSoggy?.(players[pi], a); } } } else a.wet = Math.max(0, a.wet - dt);
    }
  };
  return Z;
}
