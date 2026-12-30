// 第四章的急流段：河道形状、小船物理、障碍、漩涡、瀑布、共用镜头。河道只跟 z 有关：s = -153 - z。
import * as THREE from 'three';
import { V, PI, TAU, clamp, lerp, damp, smooth, rnd, Bag, rbox, cyl, lathe, ball, ring, tube, plate, G, fork, knife, spoon, lemonSlice, lemon, sponge } from './ch4-kit.js';
import { makeWater, waveAt } from './ch4-water.js';

export const Z0 = -153, LEN = 334;
const st = (e0, e1, x) => { x = clamp((x - e0) / (e1 - e0), 0, 1); return x * x * (3 - 2 * x); };
export const sOf = (z) => Z0 - z, zOf = (s) => Z0 - s;
export const cx = (s) => st(0, 34, s) * (1 - st(286, 322, s)) * (7.5 * Math.sin(s * 0.05) + 4 * Math.sin(s * 0.021 + 1));
export const hy = (s) => 8.35 - 0.006 * clamp(s, 0, 400) - 1.7 * st(92, 98, s) - 6 * st(204, 212, s);
export const hw = (s) => 7 + 3.6 * st(108, 122, s) * (1 - st(142, 156, s)) - 1.1 * st(214, 224, s) * (1 - st(272, 286, s));
export const rapid = (s) => clamp(0.1 + 0.75 * st(86, 93, s) * (1 - st(99, 108, s)) + 0.9 * st(196, 206, s) * (1 - st(222, 236, s)) + 0.5 * st(222, 236, s) * (1 - st(274, 290, s)), 0, 1);
const GLSL = `
float sst( float a, float b, float x ){ x = clamp( ( x - a ) / ( b - a ), 0., 1. ); return x * x * ( 3. - 2. * x ); }
float rs( float z ){ return ${Z0.toFixed(1)} - z; }
float rcx( float s ){ return sst( 0., 34., s ) * ( 1. - sst( 286., 322., s ) ) * ( 7.5 * sin( s * .05 ) + 4. * sin( s * .021 + 1. ) ); }
float rhw( float s ){ return 7. + 3.6 * sst( 108., 122., s ) * ( 1. - sst( 142., 156., s ) ) - 1.1 * sst( 214., 224., s ) * ( 1. - sst( 272., 286., s ) ); }
float rhy( float s ){ return 8.35 - .006 * s - 1.7 * sst( 92., 98., s ) - 6. * sst( 204., 212., s ); }
float rapid( float z ){ float s = rs( z ); return clamp( .1 + .75 * sst( 86., 93., s ) * ( 1. - sst( 99., 108., s ) ) + .9 * sst( 196., 206., s ) * ( 1. - sst( 222., 236., s ) ) + .5 * sst( 222., 236., s ) * ( 1. - sst( 274., 290., s ) ), 0., 1. ); }
float riverSlope( float z ){ float s = rs( z ); return ( rhy( s + .6 ) - rhy( s - .6 ) ) / 1.2; }
vec2 riverUv( vec2 p ){ return vec2( p.x - rcx( rs( p.y ) ), p.y * .55 ); }
float riverEdge( vec2 p ){ float s = rs( p.y ); return rhw( s ) + 1.0 - abs( p.x - rcx( s ) ); }
float riverDepth( vec2 p ){ float s = rs( p.y ), e = riverEdge( p ); return .35 + 1.9 * smoothstep( .2, 4., e ); }`;

// 沿河道扫出一条带子：u0/u1/y 都是 s 的函数
function ribbon(s0, s1, step, cols, uf, yf, scale = 0.12) {
  const n = Math.ceil((s1 - s0) / step), pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n, c = cx(s); for (let j = 0; j <= cols; j++) { const u = uf(s, j / cols), x = c + u, y = yf(s, j / cols, u), z = zOf(s); pos.push(x, y, z); uv.push(x * scale, z * scale); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < cols; j++) { const a = i * (cols + 1) + j, b = a + cols + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export function createRiver(ctx) {
  const { game, K, tools, section, tomato, say, S, activate } = ctx;
  const { scene, world, fx, audio, mats, players, stage } = game, [B, T] = players;
  const sfx = (n, pos, o = {}) => audio.sfx(n, { pos, ...o });

  // ---------- 河道 ----------
  let water = null; const CH = [[-6, 100], [100, 200], [200, 300], [300, LEN + 1]];
  const bags = CH.map(([a, b]) => section(zOf(a), zOf(b))); bags[0].group.userData.from = -108;
  CH.forEach(([a, b], i) => {
    const P = bags[i].group, w = (s) => hw(s);
    const wg = ribbon(a, b, i === 2 || a < 100 ? 0.8 : 1.1, 18, (s, k) => (k * 2 - 1) * (w(s) + 1.15), (s) => hy(s));
    if (!water) { water = makeWater({ geo: wg, depth: 2, absorb: 0.5, amp: 0.22, flow: [0, 0.42], shallow: '#63b9bd', deep: '#15505f', caustic: 1.1, bump: 0.34, river: { glsl: GLSL, boat: true } }); P.add(water.mesh); }
    else { const m = new THREE.Mesh(wg, water.mat); m.receiveShadow = true; m.renderOrder = 1; P.add(m); }
    const add = (g, m) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; P.add(o); };
    add(ribbon(a, b, 2, 8, (s, k) => (k * 2 - 1) * (w(s) + 1.5), (s, k) => hy(s) - 2.1 + 1.6 * Math.pow(Math.abs(k * 2 - 1), 5)), K.wet);
    for (const e of [-1, 1]) { // 两岸：翻边 + 台面
      add(ribbon(a, b, 2, 4, (s, k) => e * (w(s) + 1.0 + [0, 0.12, 0.4, 0.75, 1][e > 0 ? Math.round(k * 4) : 4 - Math.round(k * 4)] * 0.7), (s, k) => hy(s) + [-0.6, 0.3, 0.52, 0.5, 0.42][e > 0 ? Math.round(k * 4) : 4 - Math.round(k * 4)]), K.chrome);
      add(ribbon(a, b, 2, 1, (s, k) => { const q = e > 0 ? k : 1 - k; return q < 0.5 ? e * (w(s) + 1.6) : (e < 0 ? -24 : 22) - cx(s); }, (s) => hy(s) + 0.42), e < 0 ? K.tileDark : K.tile);
    }
  });
  // 岸上的锅碗瓢盆（合并进各段）
  const bagOf = (s) => bags[CH.findIndex(([a, b]) => s >= a && s < b)] ?? bags[3];
  const bank = (s, e, off = 3.2) => [cx(s) + e * (hw(s) + off), hy(s) + 0.42, zOf(s)];
  { let k = 0;
    for (let s = 6; s < LEN - 6; s += 5.2) for (const e of [-1, 1]) {
      const b = bagOf(s).at(bank(s, e, 3 + rnd(0, 1.6)), [0, rnd(0, TAU), 0]); k = (k + 1 + Math.floor(rnd(0, 2.4))) % 9;
      if (k === 0) for (let i = 0; i < 5; i++) b.add(i % 2 ? K.china : K.blue, G.dish(1.9 - i * 0.05), [rnd(-0.06, 0.06), i * 0.24, 0]);
      else if (k === 1) b.add(rnd() < 0.5 ? K.enamel : K.green, G.cup(1.05, 2.2)).add(K.blue, ring(0.7, 0.13, 8, 20, 3.8), [1.1, 1.15, 0], [0, 0, -1.9]);
      else if (k === 2) sponge(b, K, 3.6, 1.2, 2.3);
      else if (k === 3) b.add(K.glass, G.glass(0.85, 2.8)).add(K.water, cyl(0.72, 1.4, 20), [0, 0.95, 0]);
      else if (k === 4) { b.add(K.china, G.bowl(1.8, 1.3)); b.add(K.china, G.bowl(1.75, 1.3), [0, 0.45, 0]); }
      else if (k === 5) lemon(b, K, 0.95);
      else if (k === 6) { b.add('copper', cyl(1.05, 1.9, 28), [0, 0.95, 0]); b.add('brass', ring(1.05, 0.06, 6, 28), [0, 1.9, 0], [PI / 2, 0, 0]); }
      else if (k === 7) spoon(b, K.chrome, 0.8);
      else b.add('woodLight', cyl(0.5, 2.6, 18), [0, 0.52, 0], [PI / 2, 0, 0]);
    }
  }

  // ---------- 障碍 ----------
  const obs = [];
  const put = (kind, s, u, r, build, o = {}) => { const g = new THREE.Group(); const b = new Bag(g, mats); build(b); b.flush(); scene.add(g); const q = { kind, s, u, s0: s, u0: u, r, g, dmg: 1, ...o }; g.position.set(cx(s) + u, hy(s), zOf(s)); obs.push(q); return q; };
  const upFork = (b) => { fork(b.at([0, 1.2, 0], [-PI / 2, 0, 0], 0.62), K.chrome); b.add(K.chrome, cyl(0.18, 2, 10), [0, -1.4, 0]); };
  for (const [s, u] of [[46, -3.6], [46, 3.4], [58, 0.2], [70, -4], [70, 2.6]]) put('fork', s, u, 0.62, upFork, { spin: 0 });
  for (const [s, u] of [[36, 2], [64, 4.6], [84, -2], [166, 3], [178, -3]]) put('lemon', s, u, 1.5, (b) => lemonSlice(b, K, 1.6, 0.3), { dmg: 0, float: 0.02, soft: true });
  for (const [s, u] of [[160, -4.2], [172, 0.6], [186, 3.8]]) put('cup', s, u, 1.25, (b) => { b.add(K.blue, G.cup(1.15, 2.4), [0, 1.9, 0], [PI, 0, 0]); b.add(K.enamel, ring(1.16, 0.06, 6, 28), [0, -0.45, 0], [PI / 2, 0, 0]); });
  for (const [s, u] of [[112, 5], [192, -4.4], [282, 3.5]]) put('sponge', s, u, 1.7, (b) => sponge(b, K, 3.4, 1.1, 2.2), { dmg: 0, float: -0.3, soft: true, boost: true });
  // 急流里横着滚的洋葱和苹果
  const veg = (n, c, r) => (b) => { if (game.assets.has(n)) { const m = game.assets.make(n); m.scale.setScalar(r); const bb = new THREE.Box3().setFromObject(m), q = bb.getCenter(V()); m.position.sub(q); b.parent.add(m); } else b.add(c, ball(0.95 * r, 22, 14)); };
  [[228, 0], [240, 2.2], [252, 4.1], [264, 1.1]].forEach(([s, p], i) => put('roll', s, 0, 1.15, i % 2 ? veg('food_apple_01', K.red, 1.2) : veg('yellow_onion', K.yellow, 1.45), { roll: p }));
  for (const [s, u] of [[234, -4.6], [246, 4.6], [258, -4.4], [270, 4.4]]) put('knife', s, u, 0.6, (b) => { knife(b.at([0, 1.5, 0], [-PI / 2, 0, 0], 0.62), K.chrome, K.red); b.add(K.chrome, rbox(0.4, 2, 0.12, 0.03), [0, -1, 0]); });
  // 浮标：软木塞 + 小旗
  const BUOY = [0, 78, 152, 222]; const buoys = [];
  BUOY.forEach((s, i) => { if (!i) return; for (const e of [-1, 1]) { const g = new THREE.Group(), b = new Bag(g, mats); b.add('cork', cyl(0.42, 0.9, 16, 0.5), [0, 0.1, 0]); b.add('steel', cyl(0.035, 2.2, 8), [0, 1.5, 0]); const f = new THREE.Shape(); f.moveTo(0, 0); f.lineTo(1.1, 0.32); f.lineTo(0, 0.68); f.closePath(); b.add(new THREE.MeshStandardMaterial({ color: '#e5432c', emissive: '#7a1206', roughness: 0.7, side: THREE.DoubleSide }), new THREE.ShapeGeometry(f), [0, 1.9, 0], [0, e > 0 ? PI : 0, 0]); b.flush(); g.position.set(cx(s) + e * (hw(s) - 0.4), hy(s), zOf(s)); scene.add(g); buoys.push({ g, s, i }); } });
  // 漩涡
  const VX = { s: 130, u: 2.6, r: 7.4 }; VX.x = cx(VX.s) + VX.u; VX.z = zOf(VX.s); water.vortex(0, VX.x, VX.z, VX.r, 1.7);
  // 瀑布水幕：贴着落差的白沫
  for (const [s, k] of [[96, 0.4], [209, 1]]) for (let i = 0; i < 1; i++) buoys.push({ fall: true, s, k, g: new THREE.Group() });

  // ---------- 船：搪瓷饭盒 ----------
  const boat = new THREE.Group(); scene.add(boat);
  { const b = new Bag(boat, mats), hull = (x, z, r) => { const s = new THREE.Shape(); s.moveTo(-x + r, -z); s.lineTo(x - r, -z); s.absarc(x - r, -z + r, r, -PI / 2, 0); s.lineTo(x, z - r); s.absarc(x - r, z - r, r, 0, PI / 2); s.lineTo(-x + r, z); s.absarc(-x + r, z - r, r, PI / 2, PI); s.lineTo(-x, -z + r); s.absarc(-x + r, -z + r, r, PI, PI * 1.5); return s; };
    const rim = hull(1.75, 2.5, 1.0), hole = new THREE.Path(hull(1.62, 2.37, 0.9).getPoints(8)); rim.holes.push(hole);
    b.add(K.enamel, plate(rim, 1.0, 0.02), [0, -0.35, 0]); b.add(K.enamel, plate(hull(1.68, 2.43, 0.95), 0.1, 0.03), [0, -0.4, 0]);
    const lip = hull(1.86, 2.61, 1.05); lip.holes.push(new THREE.Path(hull(1.66, 2.41, 0.9).getPoints(8))); b.add(K.blue, plate(lip, 0.05, 0.035), [0, 0.66, 0]);
    b.add('woodLight', rbox(3.3, 0.14, 0.7, 0.05), [0, 0.12, -0.35], [0, 0, 0], 1, 0.25, true); for (const e of [-1, 1]) b.add('steel', tube([[e * 0.7, 0.4, e * 0], [e * 0.7, 0.4, 0]].map((p, i) => [e * 1.82, 0.4, -0.4 + i * 0.8]), 0.06, 4, 6)).add('brass', cyl(0.09, 0.34, 10), [e * 1.76, 0.78, 0.1]);
    const badge = new THREE.Shape(); badge.absarc(0, 0, 0.42, 0, TAU); b.add(K.red, plate(badge, 0.02, 0.01), [0, 0.1, -2.46], [-PI / 2, 0, 0]); b.flush(); }
  const oar = () => { const g = new THREE.Group(), b = new Bag(g, mats); b.add('woodLight', cyl(0.045, 1.15, 10), [0, 0, 0.25], [PI / 2, 0, 0]).add('woodLight', rbox(0.26, 0.05, 0.5, 0.1, 2), [0, 0, 0.98]); b.flush(); return g; };
  const seat = { active: false, x: 0, z: zOf(0), y: hy(0), vx: 0, vz: 0, vy: 0, yaw: PI, om: 0, roll: 0, pitch: 0, last: 0, cap: 0, caps: 0, inv: 0, time: 0, kick: [0, 0], lastStroke: [-9, -9], sync: 0, air: 0, done: false, hits: 0 };
  const fence = world.addBox({ pos: [0, 10, zOf(9)], size: [40, 14, 1], data: { noCam: true, noRay: true, noBubble: false } });
  const surf = (x, z) => { const s = sOf(z); let y = hy(s) + waveAt(x, z, game.time, 0.22) * (1 + 2.4 * rapid(s)); const d = Math.hypot(x - VX.x, z - VX.z) / VX.r; return y - 1.7 * Math.exp(-d * d * 3.6); };
  const wphys = game.water({ pos: [0, 0, zOf(LEN / 2 - 1)], size: [44, 40, LEN + 8], level: 0, heightAt: (x, z) => surf(x, z) });
  tools.waters.push({ x0: -24, x1: 24, z0: zOf(LEN), z1: zOf(-3), y: (x, z) => hy(sOf(z)), w: water });

  const flowAt = (x, z, out) => {
    const s = sOf(z), dc = (cx(s + 0.5) - cx(s - 0.5)), l = Math.hypot(dc, 1), u = Math.abs(x - cx(s)) / hw(s), slope = Math.max(0, hy(s - 0.5) - hy(s + 0.5));
    const v = (3.6 + 4.6 * rapid(s) + slope * 5) * (1 - 0.35 * u * u); out.set(dc / l * v, 0, -1 / l * v);
    const qx = x - VX.x, qz = z - VX.z, d = Math.hypot(qx, qz) || 1, R = VX.r * 1.15;
    if (d < R) { const k = (1 - d / R) * (seat.caps > 3 ? 0.12 : seat.caps > 1 ? 0.5 : 1), sp = 11 * k, inn = 5.2 * k; out.x += (-qz / d) * -sp - qx / d * inn; out.z += (qx / d) * -sp - qz / d * inn; }
    return out;
  };
  const F = V(), pos = V(), tmp = V();
  const fwd = (o) => o.set(Math.sin(seat.yaw), 0, Math.cos(seat.yaw));
  function stroke(p) {
    if (!seat.active || seat.cap > 0) return; const i = p.id, t = game.time; if (t - seat.lastStroke[i] < 0.24) return; seat.lastStroke[i] = t;
    p.avatar.stroke?.(i ? 'R' : 'L'); fwd(tmp); let k = 2.0; const d = t - seat.lastStroke[1 - i];
    seat.om += i ? 0.62 : -0.62; seat.kick[i] = 1;
    if (d < 0.26) { k += 1.5; seat.om *= 0.35; seat.sync++; sfx('paddle', pos, { pitch: 1.25 }); game.vibrate(0, 45); game.vibrate(1, 45); ctx.onSync?.(seat.sync); } else sfx('paddle', pos, { pitch: 0.95 + Math.random() * 0.1 });
    seat.vx += tmp.x * k; seat.vz += tmp.z * k; game.vibrate(i, 25);
    const e = i ? -1 : 1, sx = Math.cos(seat.yaw) * e * 2.3, sz = -Math.sin(seat.yaw) * e * 2.3; tmp.set(seat.x + sx, seat.y + 0.1, seat.z + sz); tools.splash(tmp, 0.35); water.ripple(tmp.x, tmp.z, 0.9);
  }
  const tool = () => ({ label: '划桨', pose: 'paddle', model: oar(), hideLine: true, onPress: stroke });
  const ride = (p) => { const e = p.id ? -1 : 1; return (q, dt) => {
    const lx = e * 0.82, lz = -0.2, c = Math.cos(seat.yaw), s = Math.sin(seat.yaw), ro = Math.sin(seat.rollShow ?? 0);
    q.pos.set(seat.x + c * lx + s * lz, seat.y + 0.02 + ro * -lx * 0.9, seat.z - s * lx + c * lz); q.yaw = seat.yaw; q.vel.set(0, 0, 0);
    if (seat.cap > 0) q.pos.y -= Math.sin(Math.min(1, (1.7 - seat.cap) / 0.7) * PI / 2) * 0.9;
  }; };
  const riders = [ride(B), ride(T)];
  function sit() { players.forEach((p, i) => { if (!p.alive) return; if (p.rider !== riders[i]) { p.stopTool(); p.rider = riders[i]; p.gliding = null; } }); }
  function place(s, u = 0) { const dc = cx(s + 0.5) - cx(s - 0.5); Object.assign(seat, { x: cx(s) + u, z: zOf(s), y: hy(s), vx: 0, vz: -2, vy: 0, yaw: Math.atan2(dc, -1), om: 0, cap: 0, inv: 2, far: s, stuck: 0, ghost: 0 }); camYaw = seat.yaw; camY = seat.y; }
  let camYaw = PI, camY = 8; const camera = { yaw: PI, update(cam, dt) {
    const s = sOf(seat.z), dc = cx(s + 4) - cx(s - 1); const fy = Math.atan2(dc / 5, -1), dy = Math.atan2(Math.sin(seat.yaw - fy), Math.cos(seat.yaw - fy)), want = fy + clamp(dy, -0.8, 0.8) * 0.4;
    camYaw += Math.atan2(Math.sin(want - camYaw), Math.cos(want - camYaw)) * (1 - Math.exp(-dt * 2.6)); camY = damp(camY, seat.y, seat.vy < -4 ? 3.2 : 5, dt);
    const v = Math.hypot(seat.vx, seat.vz), dist = 8.4 + Math.min(2.4, v * 0.12); cam.position.set(seat.x - Math.sin(camYaw) * dist, camY + 5.1, seat.z - Math.cos(camYaw) * dist);
    const under = hy(sOf(cam.position.z)) + 2.2; if (cam.position.y < under) cam.position.y = under;
    cam.lookAt(tmp.set(seat.x + Math.sin(camYaw) * 5.5, camY + 0.5, seat.z + Math.cos(camYaw) * 5.5)); cam.fov = damp(cam.fov, 47 + Math.min(13, v * 0.95), 3, dt || 1); cam.rotation.z += clamp(seat.om, -1.5, 1.5) * 0.02; camera.yaw = game.shared ? (game.shared.yaw = camYaw) : camYaw; cam.userData.focus = dist + 2;
  } };
  function start(s = 0) {
    if (seat.active) return; seat.active = true; seat.done = false; place(s); seat.last = BUOY.reduce((a, q, i) => (s >= q - 1 ? i : a), 0); fence.enabled = false; tools.clear();
    game.tool(0, tool()); game.tool(1, tool()); sit(); players.forEach((p) => p.pose('paddle')); game.shareView(camera); audio.intensity?.(0.8); tomato.ride = true; loop ??= audio.loop?.('water', {}) ?? null; loop?.volume?.(0.7);
  }
  let loop = null;
  function stop() { seat.active = false; players.forEach((p, i) => { if (p.rider === riders[i]) p.rider = null; p.grounded = false; p.pose(null); }); game.shareView(null); tools.give(); tomato.ride = false; audio.intensity?.(0.2); loop?.stop?.(); loop = null; }
  function capsize(why) { if (seat.cap > 0 || seat.inv > 1.2) return; seat.cap = 1.7; seat.caps++; pos.set(seat.x, seat.y, seat.z); tools.splash(pos, 1); sfx('splash', pos, { pitch: 0.7 }); game.shake(0.7); game.vibrate(0, 260); game.vibrate(1, 260); ctx.onCapsize?.(why, seat.caps); }
  function hit(o, nx, nz, vn) {
    pos.set(seat.x - nx * 1.5, seat.y + 0.4, seat.z - nz * 1.5); seat.hits++;
    game.shake(clamp(vn / 14, 0.2, 0.6)); game.vibrate(0, 90); game.vibrate(1, 90); tools.splash(pos, 0.6); sfx(o?.soft ? 'splash' : 'clang', pos, { pitch: 0.8 + Math.random() * 0.3 });
    if (o?.dmg && vn > 3.2 && seat.inv <= 0) { seat.inv = 2.6; fx.sparks?.(pos, null, 10); if (Math.min(B.hp, T.hp) <= 1 && !game.god) return capsize('hit'); players.forEach((p) => p.hurt(1)); ctx.onHit?.(o); }
  }
  function step(dt, t) {
    flowAt(seat.x, seat.z, F); const c = Math.cos(seat.yaw), s0 = Math.sin(seat.yaw);
    let rx = seat.vx - F.x, rz = seat.vz - F.z; const along = rx * s0 + rz * c, side = rx * c - rz * s0;
    const a2 = along * Math.exp(-dt * 0.62), s2 = side * Math.exp(-dt * 1.7); seat.vx = F.x + s0 * a2 + c * s2; seat.vz = F.z + c * a2 - s0 * s2;
    // 推摇杆：两个人往一边倾，船跟着侧滑
    const lean = clamp(B.input.x, -1, 1) + clamp(T.input.x, -1, 1); seat.lean = damp(seat.lean ?? 0, lean, 6, dt);
    if (Math.abs(seat.lean) > 0.05) { const k = seat.lean * 3.4 * dt; seat.vx -= c * k; seat.vz += s0 * k; seat.om -= seat.lean * 0.4 * dt; }
    // 水流会绕开障碍，顺手把船带开一点
    { const s1 = sOf(seat.z); for (const o of obs) { const ds = o.s0 - s1; if (o.boost || ds < 0.5 || ds > 11 || t < (o.free ?? 0)) continue; const dx = seat.x - o.g.position.x, w = o.r + 2.1, a = Math.abs(dx); if (a < w) seat.vx += (dx < 0 ? -1 : 1) * 7 * (1 - ds / 11) * (1 - 0.6 * a / w) * dt; } }
    const v = Math.hypot(seat.vx, seat.vz), mx = 14; if (v > mx) { seat.vx *= mx / v; seat.vz *= mx / v; }
    const fy = Math.atan2(F.x, F.z); seat.om += Math.sin(fy - seat.yaw) * 0.75 * dt; seat.om *= Math.exp(-dt * 1.5); seat.om = clamp(seat.om, -2, 2); seat.yaw += seat.om * dt;
    seat.x += seat.vx * dt; seat.z += seat.vz * dt; if (seat.z > zOf(-1)) { seat.z = zOf(-1); seat.vz = Math.min(0, seat.vz); }
    const s = sOf(seat.z), u = seat.x - cx(s), lim = hw(s) - 1.25;
    { const q = Math.abs(u) / lim - 0.62; if (q > 0) seat.vx -= Math.sign(u) * q * 24 * dt; } // 靠岸时水流把船往中间推
    if (Math.abs(u) > lim) { const e = Math.sign(u); seat.x = cx(s) + e * lim; const vn = seat.vx * e; if (vn > 0) { seat.vx -= vn * 1.5 * e; seat.om += e * 0.5 * Math.min(1, vn / 4) * (seat.vz < 0 ? 1 : -1); if (vn > 2.8) hit(null, -e, 0, vn); } }
    // 卡住不走：障碍先不算数，水流往中间带
    if (s > (seat.far ?? -9) + 1.2) { seat.far = s; seat.stuck = 0; } else if ((seat.stuck += dt) > 3) { seat.ghost = 2.6; seat.stuck = 0; seat.far = s; }
    if ((seat.ghost -= dt) > 0) { seat.vx += (cx(s + 6) - seat.x) * 2.4 * dt; seat.vz -= 5 * dt; }
    for (const o of obs) {
      if (seat.ghost > 0 || t < (o.free ?? 0)) continue;
      const dx = seat.x - o.g.position.x, dz = seat.z - o.g.position.z, d = Math.hypot(dx, dz), R = o.r + 1.55; if (d > R || d < 1e-3) continue;
      const nx = dx / d, nz = dz / d, vn = -(seat.vx * nx + seat.vz * nz); seat.x = o.g.position.x + nx * R; seat.z = o.g.position.z + nz * R;
      if (vn > 0) { const e = o.boost ? 1.75 : 1.25; seat.vx += nx * vn * e; seat.vz += nz * vn * e; seat.om += (nx * c - nz * s0) * 0.5; if (o.soft) { o.free = t + 1.6; o.pu = (o.pu ?? 0) - Math.sign(nx || 1) * (3 + vn * 0.5); } if (vn > 1.2 && t - (o.tHit ?? -9) > 0.5) { o.tHit = t; o.wob = 1; hit(o, nx, nz, vn); } }
    }
    if (Math.hypot(seat.x - VX.x, seat.z - VX.z) < 1.5) capsize('whirl');
    // 高低和倾斜：瀑布上会飞出去一小段
    const f = 1.9, sb = surf(seat.x + s0 * f, seat.z + c * f), sa = surf(seat.x - s0 * f, seat.z - c * f), sl = surf(seat.x + c, seat.z - s0), sr = surf(seat.x - c, seat.z + s0), base = (sa + sb + sl + sr) / 4 + 0.18;
    if (seat.y > base + 0.12) { seat.vy -= 20 * dt; seat.y += seat.vy * dt; seat.air += dt; if (seat.y <= base) land(); } else { if (seat.vy < -1) land(); seat.y = damp(seat.y, base, 13, dt); seat.vy = 0; seat.air = 0; }
    seat.pitch = damp(seat.pitch, Math.atan2(sa - sb, f * 2) * (seat.air > 0.1 ? 0.6 : 1), 6, dt); seat.roll = damp(seat.roll, Math.atan2(sl - sr, 2) + seat.om * -0.14 + (seat.lean ?? 0) * 0.09 + (seat.kick[0] - seat.kick[1]) * -0.07, 7, dt);
    seat.kick[0] = damp(seat.kick[0], 0, 7, dt); seat.kick[1] = damp(seat.kick[1], 0, 7, dt);
    if (v > 5 && Math.random() < v * dt * 1.3) { const e = Math.random() < 0.5 ? -1 : 1; tmp.set(seat.x + s0 * 2.3 + c * e * 1.4, seat.y, seat.z + c * 2.3 - s0 * e * 1.4); tools.splash(tmp, 0.12 + v * 0.018); }
    for (let i = seat.last + 1; i < BUOY.length; i++) if (s > BUOY[i]) { seat.last = i; activate(6 + i - 1); players.forEach((p) => (p.hp = Math.min(3, p.hp + 1))); ctx.onBuoy?.(i); }
    ctx.onRiver?.(s, v, dt); if (s > LEN - 8 && !seat.done) { seat.done = true; ctx.onRiverEnd?.(); }
  }
  function land() { const k = clamp(-seat.vy / 13, 0, 1); seat.vy = 0; seat.air = 0; if (k < 0.18) return; game.shake(k * 0.9); game.vibrate(0, 80 + k * 260); game.vibrate(1, 80 + k * 260); sfx('splash', pos.set(seat.x, seat.y, seat.z), { pitch: 0.8 }); for (let i = 0; i < 7; i++) tools.splash(tmp.set(seat.x + Math.cos(i) * 2.2, seat.y, seat.z + Math.sin(i) * 2.6), k); water.ripple(seat.x, seat.z, 1.5); }
  let ripT = 0;
  function update(dt, t) {
    water.tick(t);
    const near = (z) => (seat.active || S.sluice) && Math.abs(z - (game.cut?.camera.position.z ?? (seat.active ? seat.z : players[0].pos.z))) < 95;
    for (const o of obs) {
      const vis = near(zOf(o.s0)); if (o.g.visible !== vis) o.g.visible = vis; if (!vis) continue;
      if (o.roll !== undefined) { const lim = hw(o.s0) - 1.4, w = Math.sin(t * 0.85 + o.roll); o.g.position.set(cx(o.s0) + w * lim, hy(o.s0) + 0.45 + Math.sin(t * 3 + o.roll) * 0.12, zOf(o.s0)); o.g.rotation.z = -w * lim * 0.85; }
      else if (o.float !== undefined) { o.pu = damp(o.pu ?? 0, 0, 1.5, dt); o.u = clamp(o.u + o.pu * dt, -hw(o.s0) + 1.6, hw(o.s0) - 1.6); o.u = damp(o.u, o.u0, 0.25, dt); const x = cx(o.s0) + o.u; o.g.position.set(x, surf(x, zOf(o.s0)) + o.float, zOf(o.s0)); o.g.rotation.set(Math.sin(t * 1.3 + o.s0) * 0.08, o.g.rotation.y + dt * 0.25, Math.cos(t * 1.7 + o.s0) * 0.08); }
      else { o.wob = damp(o.wob ?? 0, 0, 3, dt); o.g.rotation.z = Math.sin(t * 30) * o.wob * 0.12 + Math.sin(t * 1.5 + o.s0) * 0.03; }
    }
    for (const b of buoys) if (!b.fall) { b.g.visible = near(b.g.position.z); if (b.g.visible) { b.g.position.y = surf(b.g.position.x, b.g.position.z); b.g.rotation.set(Math.sin(t * 1.9 + b.s) * 0.14, 0, Math.cos(t * 1.6 + b.s) * 0.14); } }
    if (!seat.active) { if (!seat.done) { seat.y = surf(seat.x, seat.z) + 0.18; seat.pitch = Math.sin(t * 1.2) * 0.03; seat.roll = Math.cos(t * 1.5) * 0.04; } }
    else if (!game.cut || seat.done) {
      seat.inv -= dt; sit(); for (const p of players) if (!p.alive && seat.cap <= 0) capsize('dead');
      if (seat.cap > 0) { seat.cap -= dt; if (seat.cap <= 0) { place(BUOY[seat.last] + 1); players.forEach((p) => { p.hp = 3; }); sfx('respawn', pos.set(seat.x, seat.y, seat.z)); fx.poof?.(pos); game.shared && (game.shared.shake = 0); } }
      else if (!seat.done) step(dt, t); else { seat.vx *= Math.exp(-dt * 1.4); seat.vz *= Math.exp(-dt * 1.4); seat.x = damp(seat.x, 0, 1.2, dt); seat.z += seat.vz * dt; if (sOf(seat.z) > LEN - 3) { seat.z = zOf(LEN - 3); seat.vz = 0; } seat.y = damp(seat.y, surf(seat.x, seat.z) + 0.18, 8, dt); }
      if ((ripT -= dt) < 0) { ripT = 0.34; water.ripple(seat.x, seat.z, 0.6); }
      loop?.volume?.(0.4 + rapid(sOf(seat.z)) * 0.6);
    }
    seat.rollShow = seat.roll + (seat.cap > 0 ? smooth((1.7 - seat.cap) / 0.9) * PI * 0.92 : 0);
    boat.position.set(seat.x, seat.y, seat.z); boat.rotation.set(seat.pitch, seat.yaw, seat.rollShow, 'YXZ');
    water.u.uBoat.value.set(seat.x, seat.z, Math.cos(seat.yaw), Math.sin(seat.yaw)); water.u.uDry.value = seat.cap > 0 && seat.cap < 1.4 ? 0 : 1;
    water.circle(0, seat.x, seat.z, 2.0, 0.8); let ci = 1; const s1 = sOf(seat.z); for (const o of obs) if (ci < 15 && o.s0 > s1 - 8 && o.s0 < s1 + 62) water.circle(ci++, o.g.position.x, o.g.position.z, o.r, 0.9); while (ci < 16) water.circle(ci++, 0, 0, -1, 0);
    // 瀑布和漩涡的水雾
    if (Math.random() < dt * 9) for (const b of buoys) if (b.fall && near(zOf(b.s))) tools.splash(tmp.set(cx(b.s) + rnd(-1, 1) * hw(b.s), hy(b.s + 4) + 0.1, zOf(b.s + 3)), 0.35 * b.k + 0.15);
    if (near(VX.z) && Math.random() < dt * 2.4) sfx('waterDrop', tmp.set(VX.x, 6, VX.z), { volume: 0.4 });
  }
  return { own: [...obs.map((o) => o.g), ...buoys.map((b) => b.g)], seat, boat, start, stop, update, stroke, capsize, surf, water, flowAt, BUOY, VX, wphys, obs };
}
