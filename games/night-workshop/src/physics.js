// 轻量碰撞：任意旋转的方块、圆柱、球，对两个竖直胶囊（玩家）。移动碰撞体会带着站在上面的人走。
import * as THREE from 'three';

const V = () => new THREE.Vector3();
const _p = V(), _c = V(), _d = V(), _o = V(), _s = V(), _n = V();
const _box = new THREE.Box3();
const ONE = new THREE.Vector3(1, 1, 1);

const toVec = (a) => (a?.isVector3 ? a.clone() : new THREE.Vector3(...(a ?? [0, 0, 0])));
export const toQuat = (r) => (r?.isQuaternion ? r.clone()
  : r?.isEuler ? new THREE.Quaternion().setFromEuler(r)
    : new THREE.Quaternion().setFromEuler(new THREE.Euler(...(r ?? [0, 0, 0]))));

class Collider {
  constructor(shape, o) {
    this.shape = shape;
    this.pos = toVec(o.pos);
    this.quat = toQuat(o.rot);
    this.inv = this.quat.clone().invert();
    if (shape === 'box') this.half = toVec(o.size).multiplyScalar(0.5);
    else { this.radius = o.radius; this.halfH = (o.height ?? 0) / 2; }
    this.moving = !!o.moving;
    this.enabled = true;
    this.oneWay = !!o.oneWay;
    this.bounce = o.bounce ?? 0;
    this.data = o.data ?? {};
    this.aabb = new THREE.Box3();
    this.cur = new THREE.Matrix4().compose(this.pos, this.quat, ONE);
    this.delta = new THREE.Matrix4(); // 上一帧到这一帧的位移
    this.moved = false;
    this.velocity = V();
    this.updateBounds();
  }

  updateBounds() {
    const e = this.shape === 'box' ? this.half : _s.set(this.radius, this.shape === 'sphere' ? this.radius : this.halfH, this.radius);
    _box.min.copy(e).negate(); _box.max.copy(e);
    this.aabb.copy(_box).applyMatrix4(this.cur).expandByScalar(0.02);
  }

  setPose(pos, quat) {
    if (pos) pos.isVector3 ? this.pos.copy(pos) : this.pos.set(...pos);
    if (quat) { this.quat.copy(quat.isQuaternion ? quat : toQuat(quat)); this.inv.copy(this.quat).invert(); }
    this.dirty = true;
    this.moving = true;
  }

  // 离 p 最近的表面点；返回带符号距离，n 是指向外的法线
  closest(p, n) {
    _c.copy(p).sub(this.pos);
    if (this.shape === 'sphere') {
      const l = _c.length() || 1e-6;
      n.copy(_c).divideScalar(l);
      return l - this.radius;
    }
    _c.applyQuaternion(this.inv);
    if (this.shape === 'box') {
      const h = this.half;
      _d.set(THREE.MathUtils.clamp(_c.x, -h.x, h.x), THREE.MathUtils.clamp(_c.y, -h.y, h.y), THREE.MathUtils.clamp(_c.z, -h.z, h.z));
      n.copy(_c).sub(_d);
      let l = n.length();
      if (l > 1e-6) n.divideScalar(l);
      else {
        const dx = h.x - Math.abs(_c.x), dy = h.y - Math.abs(_c.y), dz = h.z - Math.abs(_c.z);
        if (dy <= dx && dy <= dz) { n.set(0, Math.sign(_c.y) || 1, 0); l = -dy; }
        else if (dx <= dz) { n.set(Math.sign(_c.x) || 1, 0, 0); l = -dx; }
        else { n.set(0, 0, Math.sign(_c.z) || 1); l = -dz; }
      }
      n.applyQuaternion(this.quat);
      return l;
    }
    // 圆柱
    const r = Math.hypot(_c.x, _c.z), R = this.radius, H = this.halfH;
    const ux = r > 1e-6 ? _c.x / r : 1, uz = r > 1e-6 ? _c.z / r : 0;
    let l;
    if (r <= R && Math.abs(_c.y) <= H) {
      const side = R - r, cap = H - Math.abs(_c.y);
      if (cap <= side) { n.set(0, Math.sign(_c.y) || 1, 0); l = -cap; } else { n.set(ux, 0, uz); l = -side; }
    } else {
      const cr = Math.min(r, R), cy = THREE.MathUtils.clamp(_c.y, -H, H);
      n.set(_c.x - ux * cr, _c.y - cy, _c.z - uz * cr);
      l = n.length(); n.divideScalar(l || 1);
    }
    n.applyQuaternion(this.quat);
    return l;
  }

  raycast(from, dir, max) {
    _o.copy(from).sub(this.pos).applyQuaternion(this.inv);
    _d.copy(dir).applyQuaternion(this.inv);
    if (this.shape === 'sphere') {
      const b = _o.dot(_d), c = _o.lengthSq() - this.radius ** 2, q = b * b - c;
      if (q < 0) return -1;
      const t = -b - Math.sqrt(q);
      return t >= 0 && t <= max ? t : -1;
    }
    let t0 = 0, t1 = max;
    const slab = (o, d, h) => {
      if (Math.abs(d) < 1e-8) return Math.abs(o) <= h;
      let a = (-h - o) / d, b = (h - o) / d;
      if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, b);
      return t0 <= t1;
    };
    if (this.shape === 'box') {
      if (!slab(_o.x, _d.x, this.half.x) || !slab(_o.y, _d.y, this.half.y) || !slab(_o.z, _d.z, this.half.z)) return -1;
      return t0 > 0 ? t0 : -1;
    }
    if (!slab(_o.y, _d.y, this.halfH)) return -1;
    const a = _d.x ** 2 + _d.z ** 2, b = _o.x * _d.x + _o.z * _d.z, c = _o.x ** 2 + _o.z ** 2 - this.radius ** 2;
    if (a < 1e-8) return c <= 0 && t0 > 0 ? t0 : -1;
    const q = b * b - a * c;
    if (q < 0) return -1;
    const s = Math.sqrt(q);
    t0 = Math.max(t0, (-b - s) / a); t1 = Math.min(t1, (-b + s) / a);
    return t0 <= t1 && t0 > 0 ? t0 : -1;
  }
}

export function createWorld() {
  const cols = [];
  const add = (shape, o) => { const c = new Collider(shape, o); cols.push(c); return c; };

  return {
    cols,
    addBox: (o) => add('box', o),
    addCylinder: (o) => add('cylinder', o),
    addSphere: (o) => add('sphere', o),
    remove(c) { const i = cols.indexOf(c); if (i >= 0) cols.splice(i, 1); c.enabled = false; },
    clear() { cols.length = 0; },

    // 在关卡更新之后、玩家更新之前调用：算出移动体这一帧走了多少
    step(dt) {
      for (const c of cols) {
        if (!c.moving) continue;
        if (!c.dirty) {
          if (c.moved) { c.delta.identity(); c.velocity.set(0, 0, 0); c.moved = false; }
          continue;
        }
        c.dirty = false;
        c.delta.copy(c.cur).invert();
        _p.setFromMatrixPosition(c.cur);
        c.cur.compose(c.pos, c.quat, ONE);
        c.delta.premultiply(c.cur);
        c.velocity.copy(c.pos).sub(_p).divideScalar(Math.max(dt, 1e-3));
        if (c.velocity.lengthSq() > 2500) { c.velocity.set(0, 0, 0); c.delta.identity(); } // 瞬移，不带人
        c.moved = true;
        c.updateBounds();
      }
    },

    // skip：要忽略的碰撞体，或判断函数
    raycast(from, dir, max, skip) {
      let best = null, dist = max;
      for (const c of cols) {
        if (!c.enabled || c === skip || c.data.noRay || (skip?.call && skip(c))) continue;
        const t = c.raycast(from, dir, dist);
        if (t >= 0 && t < dist) { dist = t; best = c; }
      }
      if (!best) return null;
      const point = from.clone().addScaledVector(dir, dist), normal = V();
      best.closest(point, normal);
      return { col: best, dist, point, normal };
    },

    // 把玩家（脚底 pos，半径 r，身高 h）推出碰撞体。返回这一步的接触情况。
    resolve(pos, vel, r, h, out) {
      for (let iter = 0; iter < 4; iter++) {
        let hit = false;
        for (const c of cols) {
          if (!c.enabled || c.oneWay && (vel.y > 0.5 + c.velocity.y)) continue;
          const b = c.aabb;
          if (pos.x + r < b.min.x || pos.x - r > b.max.x || pos.z + r < b.min.z || pos.z - r > b.max.z || pos.y > b.max.y || pos.y + h < b.min.y) continue;
          for (let k = 0; k < 2; k++) {
            _p.set(pos.x, pos.y + (k ? h - r : r), pos.z);
            const pen = r - c.closest(_p, _n);
            if (pen <= 0.0005) continue;
            if (c.oneWay && (_n.y < 0.7 || k || pen > 0.45)) continue;
            hit = true;
            if (_n.y > 0.62) {
              // 地面：只往上推，站在斜面上不会自己滑下去
              pos.y += pen / _n.y;
              out.ground = c; out.groundN.copy(_n);
              if (vel.y < c.velocity.y) { out.impact = Math.max(out.impact, c.velocity.y - vel.y); vel.y = Math.min(c.velocity.y, 0); }
            } else {
              pos.addScaledVector(_n, pen);
              const into = (vel.x - c.velocity.x) * _n.x + (vel.y - c.velocity.y) * _n.y + (vel.z - c.velocity.z) * _n.z;
              if (into < 0) vel.addScaledVector(_n, -into);
              if (_n.y < -0.5) out.ceiling = c; else { out.wall = c; out.wallN.copy(_n); }
              if (pen > 0.3) out.squash = Math.max(out.squash, pen);
            }
          }
        }
        if (!hit) break;
        if (iter === 3) out.stuck = true;
      }
    },
  };
}
