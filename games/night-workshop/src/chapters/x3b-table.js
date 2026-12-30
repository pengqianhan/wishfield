// 弹珠台的二维物理：x 向右，z 向玩家（重力朝 +z）。线段、圆、挡板，按路程分子步，不会穿透。
import { clamp, lerp, PI } from './x3a-set.js';

export const R = 0.82, G = 17, VMAX = 46, DT = 1 / 480;
const REST = 0.47, UP = -0.56, W_UP = 17, W_DOWN = 9; // 挡板角度（弧度，正为下垂）和角速度

export function createTable() {
  const segs = [], circles = [], flippers = [], balls = [];
  const T = { segs, circles, flippers, balls, G, onHit: null, aim: null, hits: [] };
  // 线段：r 是半厚；e 弹性；kick 弹射速度；one=[nx,nz] 只挡住逆着这个方向来的球
  T.seg = (a, b, o = {}) => { const s = { ax: a[0], az: a[1], bx: b[0], bz: b[1], r: 0.25, e: 0.45, on: true, ...o }; const dx = s.bx - s.ax, dz = s.bz - s.az; s.dx = dx; s.dz = dz; s.l2 = dx * dx + dz * dz || 1e-6; segs.push(s); return s; };
  T.wall = (pts, o) => pts.slice(1).map((p, i) => T.seg(pts[i], p, o));
  T.circle = (x, z, r, o = {}) => { const c = { x, z, r, e: 0.5, on: true, vx: 0, vz: 0, ...o }; circles.push(c); return c; };
  T.arc = (x, z, r, a0, a1, n, o) => T.wall(Array.from({ length: n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n); return [x + Math.cos(a) * r, z + Math.sin(a) * r]; }), o);
  T.flipper = (x, z, side, o = {}) => { const f = { x, z, side, L: 4.05, r0: 0.5, r1: 0.32, a: REST, w: 0, on: false, was: false, t: 9, ...o }; flippers.push(f); return f; }; // side -1 左边（指向 +x）
  T.ball = (o = {}) => { const b = { x: 0, z: 0, vx: 0, vz: 0, held: null, live: true, g: 1, ax: 0, az: 0, still: 0, n: balls.length, sp: 0, last: null, ...o }; balls.push(b); return b; };
  T.tip = (f, k = 1) => [f.x - f.side * Math.cos(f.a) * f.L * k, f.z + Math.sin(f.a) * f.L * k];

  function bounce(b, nx, nz, pen, e, vx = 0, vz = 0, kick = 0) { // 推出并反弹，返回撞击速度
    b.x += nx * pen; b.z += nz * pen; const rx = b.vx - vx, rz = b.vz - vz, vn = rx * nx + rz * nz; if (vn >= 0) return 0;
    const k = Math.abs(vn) < 1.2 ? 0 : e; let j = -(1 + k) * vn; if (kick && -vn > 1.5) j = Math.max(j, kick - vn); b.vx += nx * j; b.vz += nz * j;
    const tx = -nz, tz = nx, vt = rx * tx + rz * tz, f = vt * 0.012; b.vx -= tx * f; b.vz -= tz * f; return -vn;
  }
  function step(dt) {
    for (const f of flippers) { const to = f.on ? UP : REST, d = to - f.a, m = (f.on ? W_UP : W_DOWN) * dt; const mv = clamp(d, -m, m); f.a += mv; f.w = mv / dt; if (Math.abs(d) < 1e-4) f.w = 0; }
    for (const b of balls) {
      if (!b.live || b.held) continue;
      b.vz += (G * b.g + b.az) * dt; b.vx += b.ax * dt; const s = Math.hypot(b.vx, b.vz), dr = 1 - 0.1 * dt; b.vx *= dr; b.vz *= dr; if (s > VMAX) { b.vx *= VMAX / s; b.vz *= VMAX / s; }
      if (b.rope) { const p = b.rope, dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz) || 1e-3; if (d > p.len) { const nx = dx / d, nz = dz / d, vn = b.vx * nx + b.vz * nz; b.x = p.x + nx * p.len; b.z = p.z + nz * p.len; if (vn > 0) { b.vx -= vn * nx; b.vz -= vn * nz; } } }
      b.x += b.vx * dt; b.z += b.vz * dt;
      for (const q of segs) {
        if (!q.on) continue; const px = b.x - q.ax, pz = b.z - q.az, t = clamp((px * q.dx + pz * q.dz) / q.l2, 0, 1), cx = px - q.dx * t, cz = pz - q.dz * t, d2 = cx * cx + cz * cz, rr = R + q.r; if (d2 >= rr * rr) continue;
        if (q.one) { if (b.vx * q.one[0] + b.vz * q.one[1] > -0.01 || b.pass === q) { b.pass = q; b.passT = 0.12; continue; } }
        if (q.hits && !q.hits(b)) continue;
        const d = Math.sqrt(d2) || 1e-4, hit = bounce(b, cx / d, cz / d, rr - d, q.e, 0, 0, q.kick); if (hit > 0.8) T.hits.push({ o: q, b, v: hit, x: q.ax + q.dx * t, z: q.az + q.dz * t });
      }
      for (const c of circles) {
        if (!c.on) continue; const dx = b.x - c.x, dz = b.z - c.z, rr = R + c.r, d2 = dx * dx + dz * dz; if (d2 >= rr * rr) continue;
        const d = Math.sqrt(d2) || 1e-4; if (c.sensor) { T.hits.push({ o: c, b, v: Math.hypot(b.vx, b.vz), x: c.x, z: c.z }); continue; }
        const hit = bounce(b, dx / d, dz / d, rr - d, c.e, c.vx, c.vz, c.kick); if (hit > 0.8) T.hits.push({ o: c, b, v: hit, x: c.x + dx / d * c.r, z: c.z + dz / d * c.r });
      }
      for (const f of flippers) flip(b, f);
      if (b.passT > 0 && (b.passT -= dt) <= 0) b.pass = null;
    }
    for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) { const a = balls[i], b = balls[j]; if (!a.live || !b.live || a.held || b.held) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1e-4; if (d >= 2 * R) continue; const nx = dx / d, nz = dz / d, p = (2 * R - d) / 2; a.x -= nx * p; a.z -= nz * p; b.x += nx * p; b.z += nz * p; const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz; if (vn < 0) { const k = -vn * 0.92; a.vx -= nx * k; a.vz -= nz * k; b.vx += nx * k; b.vz += nz * k; if (-vn > 2) T.hits.push({ o: { type: 'ball' }, b: a, v: -vn, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }); } }
  }
  function flip(b, f) {
    const dirx = -f.side * Math.cos(f.a), dirz = Math.sin(f.a), px = b.x - f.x, pz = b.z - f.z, along = px * dirx + pz * dirz, t = clamp(along / f.L, 0, 1), rr = R + lerp(f.r0, f.r1, t), cx = px - dirx * f.L * t, cz = pz - dirz * f.L * t, d = Math.hypot(cx, cz) || 1e-4; if (d >= rr) return;
    let nx = cx / d, nz = cz / d; const above = nz < 0.15; // 球在挡板上方
    if (f.on && f.w < -1 && above && t > 0.04) { // 正在往上打：离转轴越远越快，越靠尖越打向对面
      const u = clamp((along + 0.25) / f.L, 0.08, 1); let ang = lerp(1.78, 1.11, u ** 0.95), sp = lerp(29, VMAX - 1, Math.min(1, u * 1.25) ** 0.7); ang -= clamp(b.vx * -f.side * 0.004, -0.06, 0.06);
      let vx = Math.cos(ang) * sp * -f.side, vz = -Math.sin(ang) * sp; if (T.aim) [vx, vz] = T.aim(b, vx, vz, sp, f);
      b.x += nx * (rr - d); b.z += nz * (rr - d); b.vx = vx; b.vz = vz; b.x += vx * 0.004; b.z += vz * 0.004; T.hits.push({ o: f, b, v: sp, x: b.x - nx * R, z: b.z - nz * R, flip: true }); return;
    }
    const r = f.L * t, sx = -dirz * -f.side * -f.w * r, sz = f.w * r * Math.cos(f.a); // 接触点速度（落下时轻轻托住）
    const hit = bounce(b, nx, nz, rr - d, 0.22, f.on ? 0 : sx * 0.3, f.on ? 0 : sz * 0.3); if (hit > 3) T.hits.push({ o: f, b, v: hit, x: b.x - nx * R, z: b.z - nz * R });
  }
  let acc = 0;
  T.update = (dt) => { T.hits.length = 0; acc = Math.min(acc + dt, 0.06); while (acc >= DT) { step(DT); acc -= DT; } for (const b of balls) { b.sp = Math.hypot(b.vx, b.vz); b.still = b.live && !b.held && b.sp < 0.7 ? b.still + dt : 0; } };
  // 打向 (x,z) 需要的方向：速度 sp 下考虑重力的弹道
  T.angleTo = (b, x, z, sp) => { const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz), t = d / sp, zz = dz - 0.5 * G * t * t, l = Math.hypot(dx, zz); return [dx / l, zz / l]; };
  return T;
}

// ---------- 台面 ----------
export const LANE = 12.65, FL = { x: 4.75, z: -1.5 }, FU = { x: 4.75, z: -48.6 }, RX = -7.6; // 发射道中线；下层、上层挡板转轴
export function layout(T) {
  const L = {}, W = 11.4;
  // 外框（逆时针）：左墙、发射道、顶拱
  L.outer = [T.wall([[-W, 4], [-W, -57]]), T.wall([[13.95, 4], [13.95, -35]]), T.arc(6.95, -35, 7, 0, -PI * 0.36, 9)].flat();
  L.laneWall = T.wall([[W, 4], [W, -33.4]]); // 发射道和主台之间
  L.laneGate = T.seg([W, -33.6], [13.95, -35.4], { one: [0, -1], r: 0.12 }); // 出去就回不来
  L.roofR = T.wall([[8.9, -41.7], [6.9, -44.2], [5.6, -46.9]]); L.roofL = T.wall([[-7.6, -41.4], [-6.7, -44.2], [-5.6, -46.9]]);
  L.midGate = T.seg([-5.4, -46.2], [5.4, -46.2], { one: [0, 1], r: 0.1 }); // 上层漏下来可以，下面打不上去
  // 左坡道
  L.ramp = T.wall([[RX, -27.5], [RX, -51.4]]); L.rampGate = T.seg([-W, -27.6], [RX, -27.6], { type: 'gate', e: 0.3 }); L.rampTop = T.seg([-W, -56.4], [RX, -51.8], { one: [0.6, -0.8], r: 0.12 });
  // 下层：出口道、弹弓、挡板导轨
  for (const s of [-1, 1]) { T.wall([[s * 8.9, -10.2], [s * 8.9, -5.5], [s * 5.15, -2.05]]); const sl = [[s * 6.4, -10.7], [s * 6.4, -7.1], [s * 4.5, -5.5]]; T.seg(sl[0], sl[1]); T.seg(sl[1], sl[2]); (L.sling ??= []).push(T.seg(sl[2], sl[0], { type: 'sling', kick: 17, e: 0.6, side: s })); }
  L.fl = [T.flipper(-FL.x, FL.z, -1), T.flipper(FL.x, FL.z, 1)];
  L.kick = [-1, 1].map((s) => T.seg([s * 11.3, -1.2], [s * 9.0, -1.2], { type: 'kickback', side: s, e: 0.1, r: 0.15 }));
  // 缓冲器和钩柱
  L.bump = [[-3.9, -30.8], [5.2, -31.6], [0.9, -40.6]].map(([x, z], i) => T.circle(x, z, 1.5, { type: 'bumper', kick: 17, e: 0.7, i }));
  L.post = [[0, -13.6], [-3.6, -24.5], [3.6, -24.5], [-6.9, -64], [6.9, -64]].map(([x, z], i) => T.circle(x, z, 0.42, { type: 'post', e: 0.55, i }));
  // 三盏灯靶
  L.lamp = [T.seg([-W + 0.35, -23.5], [-W + 0.35, -18.7], { type: 'lamp', i: 0, e: 0.4, r: 0.3 }), T.seg([W - 0.35, -23.5], [W - 0.35, -18.7], { type: 'lamp', i: 1, e: 0.4, r: 0.3 }), T.seg([-2, -34.4], [2, -34.4], { type: 'lamp', i: 2, e: 0.4, r: 0.35 })];
  T.wall([[-2, -34.7], [0, -36.3], [2, -34.7]]); // 灯靶背后的尖顶，球搁不住
  // 上层
  L.upper = [T.wall([[RX, -51.4], [-5.15, -49.1]]), T.wall([[W, -55], [5.15, -49.1]]), T.wall([[W, -46], [W, -76]])].flat(); T.wall([[W, -46], [8.9, -41.7]]);
  L.arch = T.arc(0, -76, W, 0, -PI, 18); T.wall([[-W, -57], [-W, -76]]);
  L.fu = [T.flipper(-FU.x, FU.z, -1), T.flipper(FU.x, FU.z, 1)];
  L.bumpU = [[-4.6, -72.6], [4.6, -72.6]].map(([x, z], i) => T.circle(x, z, 1.4, { type: 'bumper', kick: 17, e: 0.7, i: 3 + i }));
  L.medal = [-2, -1, 0, 1, 2].map((k, i) => { const a = -PI / 2 + k * 0.36, r = 8.6, x = Math.cos(a) * r, z = -73.6 + Math.sin(a) * r, tx = -Math.sin(a) * 1.25, tz = Math.cos(a) * 1.25; return T.seg([x - tx, z - tz], [x + tx, z + tz], { type: 'medal', i, e: 0.4, r: 0.28, x, z, a }); });
  return L;
}
