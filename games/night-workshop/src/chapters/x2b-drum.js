// 会转的圆筒。筒内壁不用一圈盒子拼，而是给每个玩家配两块"私有切平面"（脚下、头边）：
// 每帧贴着筒壁摆到人所在的角度，它这一帧的位移直接写成"绕筒轴转了多少"，核心就会把人稳稳带着走。
// 筒内壁是凹的，切平面永远在筒外，两块不会互相挡，也没有拼缝。隔板、门板是真的会转的盒子。
import * as THREE from 'three';

const { damp, clamp } = THREE.MathUtils;
const ONE = new THREE.Vector3(1, 1, 1), Z = new THREE.Vector3(0, 0, 1);
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _a = new THREE.Matrix4(), _b = new THREE.Matrix4();
const FOOT = 0.35, HEAD = 0.85, SLAB = 1;
const GRIP = 0.55; // 偏离筒底这么多弧度以后开始打滑
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// 角度约定（从 +Z 往 -Z 看）：phi 从筒底算起，往右为正；theta 增大 = 逆时针 = 筒底往右走
export function createDrums(game) {
  const { world, players } = game;
  const drums = [];
  const slabs = players.map((p) => [0, 1].map((k) => world.addBox({ pos: [0, -900, 0], size: [3, SLAB, 1.5], data: { surface: 'metal', noCam: true, slab: p.id, head: k } })));
  const feel = players.map(() => ({ drum: null, phi: 0, slide: 0, idle: 0 }));

  function put(c, D, px, py, z, turn) {
    const dx = px - D.x, dy = py - D.y, l = Math.hypot(dx, dy);
    if (l < 1) { c.enabled = false; return; } // 在轴心附近，碰不到筒壁
    const phi = Math.atan2(dx, -dy), r = D.R + SLAB / 2;
    c.enabled = true;
    c.pos.set(D.x + (dx / l) * r, D.y + (dy / l) * r, clamp(z, D.z1 + 0.75, D.z0 - 0.75));
    c.quat.setFromAxisAngle(Z, phi); c.inv.copy(c.quat).invert();
    c.cur.compose(c.pos, c.quat, ONE); c.updateBounds();
    // 绕筒轴转 turn
    c.delta.makeTranslation(D.x, D.y, 0).multiply(_a.makeRotationZ(turn)).multiply(_b.makeTranslation(-D.x, -D.y, 0));
    c.moved = true;
    const w = turn / Math.max(game.dt || 1 / 60, 1e-3);
    c.velocity.set(-dy * w, dx * w, 0);
  }

  const api = {
    drums, feel, slabs,
    // z0 > z1；group 里的东西按筒内坐标摆：角度 a 处 = [sin a * r, -cos a * r, z]
    add({ x = 0, y, R, z0, z1, parent = game.scene }) {
      const group = new THREE.Group(); group.position.set(x, y, 0); parent.add(group);
      const D = { x, y, R, z0, z1, theta: 0, omega: 0, group, parts: [], on: true };
      // 跟着筒转的盒子：a 角度，r 离轴距离，size=[沿圆周, 径向, 沿轴]
      D.box = (a, r, z, size, data = {}) => {
        const c = world.addBox({ pos: [0, 0, 0], size, moving: true, data: { surface: 'metal', noCam: true, ...data } });
        const o = { c, a, r, z }; D.parts.push(o); pose(D, o); return c;
      };
      // 挡板：门洞以外都是墙。doors=[{ a, w 半宽(弧度), h }]，spin=false 不跟着转；hub 中间圆孔半径
      D.disc = (z, doors = [], { spin = true, t = 0.5, hub = 0, h = 2.8 } = {}) => {
        const cols = [], put = (a, r, size) => { if (spin) return cols.push(D.box(a, r, z, size)); cols.push(world.addBox({ pos: [x + Math.sin(a) * r, y - Math.cos(a) * r, z], size, rot: [0, 0, a], data: { surface: 'metal', noCam: true } })); };
        const arc = (r0, r1, a0, a1, max) => { const n = Math.max(1, Math.ceil((a1 - a0) / max)), d = (a1 - a0) / n; for (let i = 0; i < n; i++) put(a0 + d * (i + 0.5), (r0 + r1) / 2, [2 * r1 * Math.sin(d / 2) + 0.04, r1 - r0, t]); };
        const list = [...doors].sort((p, q) => p.a - q.a), TAU = Math.PI * 2;
        if (!list.length) arc(R - h, R + 0.3, 0, TAU, 0.45);
        list.forEach((d, i) => { const n = list[(i + 1) % list.length], a0 = d.a + d.w, a1 = n.a - n.w + (i === list.length - 1 ? TAU : 0); arc(R - h, R + 0.3, a0, a0 + 0.16, 1); arc(R - h, R + 0.3, a1 - 0.16, a1, 1); if (a1 - a0 > 0.34) arc(R - h, R + 0.3, a0 + 0.14, a1 - 0.14, 0.42); });
        if (hub) arc(hub, R - h + 0.1, 0, TAU, 0.8); else cols.push(world.addCylinder({ pos: [x, y, z], radius: R - h, height: t, rot: [Math.PI / 2, 0, 0], data: { surface: 'metal', noCam: true } }));
        return cols;
      };
      // 门上的闸板：open() 之后不再挡路
      D.shutter = (z, d, { spin = true, t = 0.36 } = {}) => { const size = [2 * R * Math.sin(d.w) + 0.2, d.h, t]; return spin ? D.box(d.a, R - d.h / 2, z, size) : world.addBox({ pos: [x + Math.sin(d.a) * (R - d.h / 2), y - Math.cos(d.a) * (R - d.h / 2), z], size, rot: [0, 0, d.a], data: { surface: 'metal', noCam: true } }); };
      D.at = (a, r, z, out = new THREE.Vector3()) => { const f = a + D.theta; return out.set(D.x + Math.sin(f) * r, D.y - Math.cos(f) * r, z); };
      drums.push(D);
      return D;
    },
    // 站在哪个筒里，偏离筒底多少
    phi: (D, p) => Math.atan2(p.pos.x - D.x, -(p.pos.y + FOOT - D.y)),
    inside: (D, p, pad = 0) => p.alive && p.pos.z < D.z0 + pad && p.pos.z > D.z1 - pad && Math.hypot(p.pos.x - D.x, p.pos.y + FOOT - D.y) < D.R + 0.3,
    update(dt) {
      for (const D of drums) {
        const turn = D.omega * dt; D.turn = turn; D.theta += turn;
        D.group.rotation.z = D.theta;
        if (D.on) for (const o of D.parts) pose(D, o);
      }
      players.forEach((p, i) => {
        const D = drums.find((d) => p.pos.z < d.z0 + 0.3 && p.pos.z > d.z1 - 0.3 && Math.hypot(p.pos.x - d.x, p.pos.y + FOOT - d.y) < d.R + 0.8), f = feel[i], [foot, head] = slabs[i];
        f.drum = D ?? null;
        if (!D || !p.alive || p.rider) { foot.enabled = head.enabled = false; f.slide = 0; if (f.sat) { f.sat = false; p.pose(null); } return; }
        const phi = (f.phi = api.phi(D, p)), side = Math.sign(phi) || 1, on = p.ground?.data.slab !== undefined, x = Math.abs(phi) - GRIP;
        if (on && p.ground !== foot) p.ground = foot; // 别踩着对方那块
        let turn = D.turn;
        if (on && x > 0) turn -= (side * (5 * x + 130 * x * x) * dt) / D.R; // 越陡越站不住
        // 站着不动被带到高处：过一会儿一屁股滑下来
        const still = Math.hypot(p.input.x, p.input.y) < 0.2;
        f.idle = on && still && Math.abs(phi) > 0.66 ? f.idle + dt : 0;
        if (f.idle > 0.22 && !f.slide) f.slide = 0.5;
        if (f.slide && (!on || !still || Math.abs(phi) < 0.16)) f.slide = 0;
        if (f.slide) { f.slide = Math.min(7.5, f.slide + 16 * dt * Math.max(0.3, Math.abs(Math.sin(phi)))); turn = (-side * f.slide * dt) / D.R; }
        if (!!f.slide !== !!f.sat) { f.sat = !!f.slide; p.pose(f.sat ? 'sit' : null); if (f.sat) game.audio.sfx('dash', { pos: p.pos, volume: 0.4, pitch: 0.7 }); }
        put(foot, D, p.pos.x, p.pos.y + FOOT, p.pos.z, turn);
        put(head, D, p.pos.x, p.pos.y + HEAD, p.pos.z, turn);
      });
    },
  };
  function pose(D, o) {
    const f = o.a + D.theta;
    o.c.setPose(_v.set(D.x + Math.sin(f) * o.r, D.y - Math.cos(f) * o.r, o.z), _q.setFromAxisAngle(Z, f));
  }
  return api;
}

// 筒里的钢球：在截面里按二维算。fins=[{a,h,z0,z1}] 会把球兜起来，转到高处再滚下来
export class Marble {
  constructor(D, z, r, a = 0) { Object.assign(this, { D, z, r, x: D.x + Math.sin(a) * (D.R - r), y: D.y - Math.cos(a) * (D.R - r), vx: 0, vy: 0, held: 0, roll: 0, skip: null, skipT: 0, gone: false }); }
  get phi() { return Math.atan2(this.x - this.D.x, -(this.y - this.D.y)); }
  get far() { return Math.hypot(this.x - this.D.x, this.y - this.D.y); } // 离轴多远
  update(dt, fins = []) {
    if (this.gone) return; const D = this.D, L = D.R - this.r;
    this.held -= dt;
    if (this.held > 0 && this.far > L - 0.4) { const f = this.phi + (D.turn ?? 0); this.x = D.x + Math.sin(f) * L; this.y = D.y - Math.cos(f) * L; this.vx = this.vy = 0; return; }
    this.vy -= 24 * dt; const n = Math.max(1, Math.ceil((Math.hypot(this.vx, this.vy) * dt) / 0.2)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.x += this.vx * h; this.y += this.vy * h;
      const dx = this.x - D.x, dy = this.y - D.y, l = Math.hypot(dx, dy);
      if (l > L) {
        const ux = dx / l, uy = dy / l, vn = this.vx * ux + this.vy * uy, tx = -uy, ty = ux; let vt = this.vx * tx + this.vy * ty;
        vt += (D.omega * D.R - vt) * (1 - Math.exp(-h * 0.9)); const out = vn > 3 ? -vn * 0.28 : 0; // 滚动摩擦带一点，砸到壁上弹一下
        this.vx = tx * vt + ux * out; this.vy = ty * vt + uy * out; this.x = D.x + ux * L; this.y = D.y + uy * L; if (vn > 6) this.hit = Math.min(1, vn / 14);
        this.roll += (vt * h) / this.r;
      }
    }
    this.skipT -= dt;
    if (this.far > L - 0.5) for (const f of fins) {
      if (this.z < f.z1 - this.r || this.z > f.z0 + this.r || (f === this.skip && this.skipT > 0)) continue;
      const fa = wrap(f.a + D.theta), d = wrap(this.phi - fa), w = (this.r + 0.2) / L; if (Math.abs(d) >= w) continue;
      if (Math.abs(fa) > 1.45) { this.skip = f; this.skipT = 0.9; continue; } // 兜到高处，翻过去滚下来
      const a = fa + (Math.sign(d) || 1) * w; this.x = D.x + Math.sin(a) * L; this.y = D.y - Math.cos(a) * L; this.vx = -(this.y - D.y) * D.omega; this.vy = (this.x - D.x) * D.omega;
    }
  }
}

// 脚踏轮：人站偏了，体重就把轮子往下压。松手会被带回最低点，自然停住
export function treadTorque(R, phi, on) { return on ? (-12 / R) * Math.sin(clamp(phi, -1.2, 1.2)) : 0; }
export { damp };
