// 蚁群：一张寻路网格 + 一百多只实例化的蚂蚁。规则只有两条：去最近的糖；绕开水。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, PI, TAU, clamp, lerp, damp, rnd, mtx } from './ch4-kit.js';

const angleTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export const WALK = 0, SLOT = 1, WASH = 2, GONE = 3;

// 一只蚂蚁，朝 +Z，长约 0.75。属性 leg：0 是身子，±1 是两组交替迈步的腿；root 是腿根
export function antGeometry(k = 1) {
  const parts = [], add = (g, pos, rot, scl, leg = 0, root = [0, 0]) => {
    g = g.index ? g.toNonIndexed() : g; for (const n of Object.keys(g.attributes)) if (!['position', 'normal'].includes(n)) g.deleteAttribute(n);
    g.applyMatrix4(mtx(pos, rot, scl)); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = leg; a[i * 3 + 1] = root[0]; a[i * 3 + 2] = root[1]; } g.setAttribute('leg', new THREE.BufferAttribute(a, 3)); parts.push(g); };
  add(new THREE.SphereGeometry(1, 9, 7), [0, 0.2, -0.24], [0.25, 0, 0], [0.125, 0.115, 0.2]);
  add(new THREE.SphereGeometry(1, 6, 5), [0, 0.185, -0.03], [0, 0, 0], [0.045, 0.05, 0.05]);
  add(new THREE.SphereGeometry(1, 8, 6), [0, 0.2, 0.07], [-0.1, 0, 0], [0.072, 0.075, 0.11]);
  add(new THREE.SphereGeometry(1, 9, 7), [0, 0.235, 0.25], [0.2, 0, 0], [0.108, 0.09, 0.1]);
  for (const e of [-1, 1]) {
    add(new THREE.ConeGeometry(0.022, 0.1, 4), [e * 0.045, 0.2, 0.36], [PI / 2, 0, e * 0.5]);
    const an = new THREE.CylinderGeometry(0.009, 0.012, 0.17, 3); add(an, [e * 0.075, 0.32, 0.33], [0.7, 0, -e * 0.55]); add(new THREE.CylinderGeometry(0.013, 0.007, 0.16, 3), [e * 0.14, 0.375, 0.45], [1.25, 0, -e * 0.3]);
    for (let i = 0; i < 3; i++) { // 三对腿：大腿往外往上，小腿落地
      const z = 0.13 - i * 0.085, a = [0.55, 0, -0.6][i], g = (e > 0) === (i % 2 === 0) ? 1 : -1, r = [e * 0.05, z], dx = Math.cos(a) * e, dz = Math.sin(a);
      const seg = (p, q, r0, r1) => { const A = V(...p), D = V(...q).sub(A), L = D.length(), c = new THREE.CylinderGeometry(r1, r0, L, 4, 1); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), D.normalize())); const m = V(...p).add(V(...q)).multiplyScalar(0.5); add(c, m.toArray(), undefined, 1, g, r); };
      const knee = [r[0] + dx * 0.15, 0.3, z + dz * 0.15], foot = [r[0] + dx * 0.32, 0.0, z + dz * 0.34]; seg([r[0], 0.19, z], knee, 0.02, 0.014); seg(knee, foot, 0.014, 0.007);
    }
  }
  const g = mergeGeometries(parts, false); if (k !== 1) g.scale(k, k, k); return g;
}
export function antMaterial(color = '#3a1a0c', walkAttr = true) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.0, envMapIntensity: 1.7 }), u = { uWalk: { value: new THREE.Vector2(0, 0) } };
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 leg; ${walkAttr ? 'attribute vec2 iWalk;' : 'uniform vec2 uWalk;'}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n{ vec2 W = ${walkAttr ? 'iWalk' : 'uWalk'}; float s0 = sign( leg.x ); if( leg.x != 0. ){ float ph = W.x + ( leg.x > 0. ? 0. : 3.1416 ), a = sin( ph ) * .5 * W.y, c = cos( a ), n = sin( a ); vec2 q = transformed.xz - leg.yz; transformed.xz = leg.yz + vec2( q.x * c + q.y * n * sign( leg.y ), q.y * c - q.x * n * sign( leg.y ) ); transformed.y += max( 0., cos( ph ) ) * .09 * W.y * clamp( length( q ) * 4., 0., 1. ); } else transformed.y += sin( W.x * 2. ) * .012 * W.y; }`); };
  m.customProgramCacheKey = () => 'x4ant' + walkAttr; m.userData.walk = u.uWalk; return m;
}

// nav：{ x0,x1,z0,z1, hAt(x,z), wet(x,z) }
export function createSwarm(X, { n = 110, extra = 0, x0, x1, z0, z1, hAt, wet }) {
  const { scene, sfx } = X, N = n + extra, CELL = 0.8, nx = Math.ceil((x1 - x0) / CELL), nz = Math.ceil((z1 - z0) / CELL), NC = nx * nz;
  const solid = new Uint8Array(NC), gates = [], foods = [], cellOf = (x, z) => { const i = Math.floor((x - x0) / CELL), j = Math.floor((z - z0) / CELL); return i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i; };
  const rect = (a, b, c, d, fn) => { for (let j = Math.max(0, Math.floor((c - z0) / CELL + 0.5)); j < nz && z0 + (j + 0.5) * CELL < d; j++) for (let i = Math.max(0, Math.floor((a - x0) / CELL + 0.5)); i < nx && x0 + (i + 0.5) * CELL < b; i++) fn(j * nx + i); };
  const sw = { n, foods, count: 0, captain: 0 };
  sw.wall = (a, b, c, d) => rect(a, b, Math.min(c, d), Math.max(c, d), (q) => { solid[q]++; });
  sw.disc = (x, z, r) => rect(x - r, x + r, z - r, z + r, (q) => { const i = q % nx, j = (q / nx) | 0; if (Math.hypot(x0 + (i + 0.5) * CELL - x, z0 + (j + 0.5) * CELL - z) < r) solid[q]++; });
  // 会开关的格子：闭着算墙
  sw.gate = (a, b, c, d, open = false) => { const cells = []; rect(a, b, Math.min(c, d), Math.max(c, d), (q) => cells.push(q)); const g = { open: true, set(v) { if (v === g.open) return; g.open = v; for (const q of cells) solid[q] += v ? -1 : 1; } }; g.set(open); gates.push(g); return g; };

  // ── 吃的 ──
  sw.food = (pos, o = {}) => { const f = { pos: V(...(pos.isVector3 ? pos.toArray() : pos)), r: 1.1, amount: 1, cap: 45, infinite: false, on: true, n: 0, here: 0, D: new Float32Array(NC), reach: false, ...o }; foods.push(f); return f; };
  sw.remove = (f) => { const i = foods.indexOf(f); if (i >= 0) foods.splice(i, 1); f.on = false; for (const a of ants) if (a.food === f) a.food = null; };
  const queue = new Int32Array(NC * 4);
  const blocked = new Uint8Array(NC);
  function flood(f) {
    f.D.fill(1e9); const s = cellOf(f.pos.x, f.pos.z); f.reach = false; if (s < 0 || !f.on || wet(f.pos.x, f.pos.z) > 0.35) return; f.reach = true;
    let h = 0, t = 0; const L = queue.length; f.D[s] = 0; queue[t++] = s;
    while (h !== t) { const c = queue[h]; h = (h + 1) % L; const i = c % nx, j = (c / nx) | 0, d0 = f.D[c];
      for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { if (!a && !b) continue; const p = i + a, q = j + b; if (p < 0 || q < 0 || p >= nx || q >= nz) continue; const m = q * nx + p; if (blocked[m]) continue; if (a && b && (blocked[j * nx + p] || blocked[q * nx + i])) continue; const nd = d0 + (a && b ? 1.414 : 1); if (nd < f.D[m] - 1e-3) { f.D[m] = nd; queue[t] = m; t = (t + 1) % L; } } }
  }
  function replan() {
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = j * nx + i; blocked[q] = solid[q] || wet(x0 + (i + 0.5) * CELL, z0 + (j + 0.5) * CELL) > 0.35 ? 1 : 0; }
    for (const f of foods) { flood(f); f.n = 0; f.here = 0; }
    // 先算已经在吃的，再给没着落的找最近的一堆
    const dist = (f, a) => { const c = cellOf(a.x, a.z); if (c < 0) return 1e9; let d = f.D[c]; if (d > 1e8) for (const o of [1, -1, nx, -nx]) { const m = c + o; if (m >= 0 && m < NC) d = Math.min(d, f.D[m] + 1); } return d; };
    const free = [];
    for (const a of ants) { if (a.st !== WALK) continue; const f = a.food; if (f && f.reach && a.fed > 0 && f.n < f.cap) { f.n++; f.here++; } else free.push(a); }
    for (const a of free) { let best = null, bd = 1e8; for (const f of foods) { if (!f.reach || f.n >= f.cap) continue; let d = dist(f, a); if (f === a.food) d -= 3; if (d < bd) { bd = d; best = f; } } a.food = best; if (best) best.n++; a.fed = 0; }
  }

  // ── 蚂蚁 ──
  const ants = sw.ants = Array.from({ length: N }, (_, i) => ({ i, x: 0, y: 0, z: 0, yaw: rnd(-PI, PI), pitch: 0, roll: 0, v: 0, ph: rnd(0, TAU), st: WALK, food: null, fed: 0, spd: rnd(3.3, 4.2), side: rnd(-1, 1), big: rnd(0.95, 1.22), t: 0, slot: null, vx: 0, vy: 0, vz: 0, carry: 0, salute: 0, ext: i >= n }));
  sw.scatter = (x, z, r, from = 0, to = n) => { for (let i = from; i < to; i++) { const a = ants[i]; for (let k = 0; k < 20; k++) { const t = rnd(0, TAU), q = Math.sqrt(rnd()) * r, px = x + Math.cos(t) * q, pz = z + Math.sin(t) * q, c = cellOf(px, pz); if (c >= 0 && !solid[c]) { a.x = px; a.z = pz; break; } } a.y = hAt(a.x, a.z); a.st = WALK; a.slot = null; a.food = null; a.fed = 0; } };
  const geo = antGeometry(), mat = antMaterial(), walk = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2); walk.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iWalk', walk);
  const mesh = new THREE.InstancedMesh(geo, mat, N); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = 'ants'; scene.add(mesh);
  const cmat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, emissive: '#fff4dc', emissiveIntensity: 0.25 }), crumbs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.13, 0.13, 0.13), cmat, N); crumbs.instanceMatrix.setUsage(THREE.DynamicDrawUsage); crumbs.castShadow = true; crumbs.frustumCulled = false; scene.add(crumbs);
  sw.mesh = mesh;

  // 分队干活：把 list 里的蚂蚁挂到 slot(i, t) 给出的位置上 { x,y,z,yaw,move }
  sw.near = (x, z, r, only) => ants.filter((a) => !a.ext && a.st === WALK && (!only || only(a)) && (a.x - x) ** 2 + (a.z - z) ** 2 < r * r);
  sw.job = (list, slot) => { list.forEach((a, i) => { a.st = SLOT; a.slot = slot; a.si = i; a.food = null; a.fed = 0; a.t = 0; }); return { list, free() { for (const a of list) if (a.slot === slot) { a.st = WALK; a.slot = null; a.y = hAt(a.x, a.z); } }, wash(dx, dz) { for (const a of list) if (a.slot === slot) sw.wash(a, dx, dz); } }; };
  sw.wash = (a, dx = 0, dz = 0, k = 1) => { a.st = WASH; a.slot = null; a.t = 0; a.food = null; a.fed = 0; a.vx = dx * 4 * k + rnd(-2.2, 2.2); a.vz = dz * 4 * k + rnd(-2.2, 2.2); a.vy = rnd(3, 6.5); };
  sw.salute = () => { for (const a of ants) if (a.st === WALK) a.salute = 1.1 + rnd(0, 0.25); };
  let planT = 0, marchT = 0; const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = V(), _s = V(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

  sw.update = (dt, t) => {
    if ((planT -= dt) <= 0) { planT = 0.22; replan(); }
    let moving = 0;
    for (const a of ants) {
      if (a.ext && a.st !== SLOT) continue; let want = 0; a.salute -= dt;
      if (a.st === WALK) {
        const f = a.food, dx0 = f ? f.pos.x - a.x : 0, dz0 = f ? f.pos.z - a.z : 0, d0 = f ? Math.hypot(dx0, dz0) : 99; let tx = 0, tz = 0;
        if (a.salute > 0) want = 0;
        else if (f && d0 < f.r + 1.0) { // 到了：围成一圈啃
          const ang = a.i * 2.39996 + Math.sin(t * 0.3 + a.i) * 0.2, rr = f.r * 0.55 + ((a.i * 7) % 11) / 11 * (f.r * 0.9 + 0.35); tx = f.pos.x + Math.cos(ang) * rr - a.x; tz = f.pos.z + Math.sin(ang) * rr - a.z; const d = Math.hypot(tx, tz); a.fed += dt; if (a.fed > 1.6) a.carry = 1;
          if (d > 0.16) { want = Math.min(2.4, d * 4); tx /= d; tz /= d; } else { tx = dx0; tz = dz0; want = 0; a.yaw += angleTo(a.yaw, Math.atan2(dx0, dz0)) * (1 - Math.exp(-dt * 7)); a.ph += dt * 5; }
        } else if (f) { // 顺着距离场走
          const c = cellOf(a.x, a.z), i = c % nx, j = (c / nx) | 0; let bd = c < 0 ? 1e9 : f.D[c]; let gx = 0, gz = 0;
          if (c >= 0) for (let b = -1; b < 2; b++) for (let q = -1; q < 2; q++) { const p = i + q, r = j + b; if (p < 0 || r < 0 || p >= nx || r >= nz) continue; const d = f.D[r * nx + p]; if (d < bd - 0.01) { const w = (bd - d); if (d < 1e8) { gx += q * w; gz += b * w; } } if (bd > 1e8 && d < 1e8) { gx = q; gz = b; bd = d; } }
          const l = Math.hypot(gx, gz); if (l > 1e-3) { tx = gx / l; tz = gz / l; } else { tx = dx0 / d0; tz = dz0 / d0; } // 队伍有点宽度，弯弯曲曲
          const w = Math.sin(t * 2.2 + a.i * 1.7) * 0.28 + a.side * 0.12, cs = Math.cos(w), sn = Math.sin(w); [tx, tz] = [tx * cs - tz * sn, tx * sn + tz * cs]; want = a.spd; a.fed = 0;
        } else if (sw.scare && blocked[cellOf(a.x, a.z)]) { tx = a.x - sw.scare.x; tz = a.z - sw.scare.z; const l = Math.hypot(tx, tz) || 1; tx = tx / l + a.side * 0.4; tz /= l; want = 4.2; // 脚下湿了：往外逃
        } else { const w = a.yaw + Math.sin(t * 1.3 + a.i * 2.1) * dt * 5 + (Math.sin(t * 0.37 + a.i) > 0.6 ? dt * 2 : 0); tx = Math.sin(w); tz = Math.cos(w); want = Math.sin(t * 0.8 + a.i * 1.3) > -0.2 ? 1.5 : 0; }
        if (want > 0.05) { const l = Math.hypot(tx, tz) || 1; a.yaw += angleTo(a.yaw, Math.atan2(tx / l, tz / l)) * (1 - Math.exp(-dt * 9)); }
        a.v = damp(a.v, want, 8, dt); let mx = Math.sin(a.yaw) * a.v * dt, mz = Math.cos(a.yaw) * a.v * dt;
        for (const b of ants) { if (b === a || b.st !== WALK || b.ext) continue; const ex = a.x - b.x, ez = a.z - b.z, d2 = ex * ex + ez * ez; if (d2 < 0.2 && d2 > 1e-6) { const d = Math.sqrt(d2), k = (0.447 - d) / d * dt * 3.2; mx += ex * k; mz += ez * k; } }
        for (const p of X.players) { const ex = a.x - p.pos.x, ez = a.z - p.pos.z, d2 = ex * ex + ez * ez; if (d2 < 0.72 && d2 > 1e-6 && Math.abs(p.pos.y - a.y) < 1) { const d = Math.sqrt(d2), k = (0.85 - d) / d * dt * 5; mx += ex * k; mz += ez * k; } } // 给人让路
        const here = cellOf(a.x, a.z), bad = (x, z) => { const c = cellOf(x, z); return c < 0 || solid[c] || (blocked[c] && !(here >= 0 && blocked[here])); };
        if (!bad(a.x + mx, a.z + mz)) { a.x += mx; a.z += mz; } else if (!bad(a.x + mx, a.z)) { a.x += mx; a.yaw += dt * 3 * a.side; } else if (!bad(a.x, a.z + mz)) { a.z += mz; a.yaw += dt * 3 * a.side; } else a.yaw += dt * 6 * (a.side > 0 ? 1 : -1);
        if (here >= 0 && solid[here]) for (let r = 1; r < 9; r++) { let ok = false; for (let k = 0; k < 12 && !ok; k++) { const px = a.x + Math.cos(k * TAU / 12) * r * 0.6, pz = a.z + Math.sin(k * TAU / 12) * r * 0.6, c = cellOf(px, pz); if (c >= 0 && !solid[c]) { a.x = lerp(a.x, px, 0.3); a.z = lerp(a.z, pz, 0.3); ok = true; } } if (ok) break; }
        const y = hAt(a.x, a.z), yf = hAt(a.x + Math.sin(a.yaw) * 0.35, a.z + Math.cos(a.yaw) * 0.35), yb = hAt(a.x - Math.sin(a.yaw) * 0.35, a.z - Math.cos(a.yaw) * 0.35); a.y = damp(a.y, y, 16, dt); a.pitch = damp(a.pitch, Math.abs(yf - yb) < 1.4 ? -Math.atan2(yf - yb, 0.7) : 0, 12, dt); a.roll = damp(a.roll, 0, 10, dt);
        if (a.salute > 0) a.pitch = damp(a.pitch, -0.95, 14, dt);
      } else if (a.st === SLOT) {
        const s = a.slot(a.si, t, a), k = 1 - Math.exp(-dt * (a.t < 0.8 ? 6 : 16)); a.t += dt; const ox = a.x, oz = a.z; a.x += (s.x - a.x) * k; a.y += (s.y - a.y) * k; a.z += (s.z - a.z) * k; a.yaw += angleTo(a.yaw, s.yaw ?? a.yaw) * k; a.pitch = damp(a.pitch, s.pitch ?? 0, 10, dt); a.roll = damp(a.roll, s.roll ?? 0, 10, dt); a.v = s.move ?? Math.min(4, Math.hypot(a.x - ox, a.z - oz) / Math.max(dt, 1e-3));
      } else if (a.st === WASH) {
        a.t += dt; a.vy -= 20 * dt; const nx1 = a.x + a.vx * dt, nz1 = a.z + a.vz * dt, c = cellOf(nx1, nz1); if (c >= 0 && !solid[c]) { a.x = nx1; a.z = nz1; } else { a.vx *= -0.4; a.vz *= -0.4; } a.y += a.vy * dt; a.pitch += dt * 9; a.roll += dt * 6; a.v = 5; const y = hAt(a.x, a.z); if (a.y < y) { a.y = y; a.vy = Math.abs(a.vy) * 0.3; a.vx *= 0.6; a.vz *= 0.6; } if (a.t > 1.1) { a.st = WALK; a.pitch = a.roll = 0; a.food = null; a.fed = 0; }
      }
      if (a.v > 1 && a.st === WALK) moving++;
    }
    if (moving > 25 && (marchT -= dt) <= 0) { marchT = 1.1; let c = ants.find((a) => a.st === WALK && a.v > 1); sfx('antMarch', V(c.x, c.y, c.z), { volume: 0.4 }); }
    sw.count = 0;
    for (const a of ants) {
      a.ph += a.v * dt * 7.5; walk.array[a.i * 2] = a.ph; walk.array[a.i * 2 + 1] = clamp(a.v / 2, a.salute > 0 ? 0.5 : 0, 1.15);
      if (a.st === GONE || a.i === sw.captain && sw.hideCaptain) { mesh.setMatrixAt(a.i, ZERO); crumbs.setMatrixAt(a.i, ZERO); continue; }
      sw.count++; _e.set(a.pitch, a.yaw, a.roll); _q.setFromEuler(_e); _p.set(a.x, a.y, a.z); _s.setScalar(a.big); _m.compose(_p, _q, _s); mesh.setMatrixAt(a.i, _m);
      if (a.carry && a.st !== WASH) { _p.set(0, 0.27, 0.4).applyMatrix4(_m); _s.setScalar(1); _m.compose(_p, _q, _s); crumbs.setMatrixAt(a.i, _m); } else crumbs.setMatrixAt(a.i, ZERO);
    }
    mesh.instanceMatrix.needsUpdate = walk.needsUpdate = crumbs.instanceMatrix.needsUpdate = true;
  };
  sw.replan = replan; sw.cellOf = cellOf; sw.solidAt = (x, z) => { const c = cellOf(x, z); return c < 0 || solid[c] > 0; };
  return sw;
}
