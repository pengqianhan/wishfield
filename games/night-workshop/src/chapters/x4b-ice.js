// 冰箱里的规则：水落在冷东西上结冰；冰面打滑；泡泡进了冷风冻成冰球，能站、能滚、能砸
import * as THREE from 'three';
import { V, PI, TAU, clamp, lerp, damp, rnd, rbox, ball } from './x4a-kit.js';

const GLSL = `
float ih( vec2 p ){ return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 43758.5 ); }
float inz( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f ); return mix( mix( ih( i ), ih( i + vec2( 1, 0 ) ), f.x ), mix( ih( i + vec2( 0, 1 ) ), ih( i + 1. ), f.x ), f.y ); }
vec3 icell( vec2 p ){ vec2 n = floor( p ), f = fract( p ); float a = 9., b = 9., id = 0.; for( int j = -1; j < 2; j++ ) for( int i = -1; i < 2; i++ ){ vec2 g = vec2( i, j ), o = vec2( ih( n + g ), ih( n + g + 7.7 ) ); float d = length( g + o - f ); if( d < a ){ b = a; a = d; id = ih( n + g + 3.3 ); } else if( d < b ) b = d; } return vec3( a, b, id ); }`;
// 冰：蓝白、裂纹、霜花、内部发亮。mask 给定时按湿痕网格显现；warn 是快化时的闪烁
export function iceMaterial({ mask, rect, tint = '#cfeaf6', rough = 0.12, lift = 0.12, solid = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: tint, roughness: rough, metalness: 0, envMapIntensity: 1.9, transparent: !solid, depthWrite: solid, emissive: '#8fd0ea', emissiveIntensity: 0.1 });
  const u = { uT: { value: 0 }, uThin: { value: 0 }, uMask: { value: mask ?? null }, uRect: { value: rect ?? new THREE.Vector4() }, uK: { value: 1 } }; m.userData.u = u;
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); const M = !!mask;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vI; ${M ? 'uniform sampler2D uMask; uniform vec4 uRect;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec4 wp = vec4( transformed, 1. );
      #ifdef USE_INSTANCING
        wp = instanceMatrix * wp;
      #endif
      vI = ( modelMatrix * wp ).xyz; } ${M ? `transformed.y += smoothstep( .3, .75, texture2D( uMask, ( vI.xz - uRect.xy ) / uRect.zw ).r ) * ${lift.toFixed(3)};` : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vI; uniform float uT, uThin, uK; ${M ? 'uniform sampler2D uMask; uniform vec4 uRect;' : ''}\n${GLSL}`)
      .replace('#include <map_fragment>', `vec2 ip = ${M ? 'vI.xz' : 'vI.xz + vI.y * vec2( .73, .41 )'}; vec3 ca = icell( ip * .55 + inz( ip ) * .5 ), cb = icell( ip * 1.9 ); float crack = smoothstep( .055, .0, ca.y - ca.x ) * .9 + smoothstep( .05, .0, cb.y - cb.x ) * .35; float fr = inz( ip * 5. ) * .5 + inz( ip * 13. ) * .5;
        float thick = 1.; ${M ? 'float mk = texture2D( uMask, ( vI.xz - uRect.xy ) / uRect.zw ).r + ( fr - .5 ) * .22; float al = smoothstep( .34, .5, mk ), edge = al * smoothstep( .85, .45, mk ); thick = smoothstep( .4, .95, mk );' : 'float al = 1., edge = 0.;'}
        diffuseColor.rgb = mix( diffuseColor.rgb * vec3( .55, .8, .92 ), diffuseColor.rgb * 1.08, .35 + ca.z * .4 + fr * .25 ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .97, 1., 1. ), clamp( crack * .7 + edge * .9, 0., 1. ) ); diffuseColor.a = al * mix( .66, .95, thick ) * uK;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness + fr * .18 + crack * .3 + edge * .5;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= .5 + ca.z + crack * 2. + edge * 2.;'); };
  m.customProgramCacheKey = () => 'x4ice' + (mask ? 'M' + lift.toFixed(3) : '') + solid; return m;
}

// 有棱角的霜块
export const frostRock = (d = 2) => { const g = new THREE.IcosahedronGeometry(1, d), p = g.attributes.position, h = (x, y, z) => { const s = Math.sin(Math.round(x * 50) * 12.9 + Math.round(y * 50) * 78.2 + Math.round(z * 50) * 37.7) * 43758.5; return s - Math.floor(s); }; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.74 + h(x, y, z) * 0.42; p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); return g; };

// 一片能结冰的水面或地面
// o: { x0,x1,z0,z1, y, life(秒，0=不化), floor: 是地面而不是水 }
export function iceField(X, o) {
  const mask = X.mask({ x0: o.x0, x1: o.x1, z0: o.z0, z1: o.z1, cell: o.cell ?? 0.5 }), W = o.x1 - o.x0, L = o.z1 - o.z0, g = new THREE.PlaneGeometry(W, L, Math.round(W * 1.2), Math.round(L * 1.2)); g.rotateX(-PI / 2);
  const mat = iceMaterial({ mask: mask.tex, rect: mask.rect, lift: o.floor ? 0.03 : 0.16 }), mesh = new THREE.Mesh(g, mat); mesh.position.set((o.x0 + o.x1) / 2, o.y + (o.floor ? 0.015 : -0.02), (o.z0 + o.z1) / 2); mesh.receiveShadow = true; mesh.renderOrder = 2; (o.parent?.group ?? o.parent ?? X.scene).add(mesh);
  const f = { ...o, mask, mesh, mat, top: o.y + (o.floor ? 0.03 : 0.14), life: o.life ?? 0, on: true,
    has: (x, z) => x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1, ice: (x, z) => mask.at(x, z) > 0.42,
    paint(x, z, r = 1.45) { const was = mask.at(x, z) > 0.42; mask.paint(x, z, r); if (!was && X.game.time > (f.snd ?? 0)) { f.snd = X.game.time + 0.22; X.sfx('freeze', V(x, f.y, z), { volume: 0.5, pitch: rnd(0.9, 1.2) }); } },
    fill() { mask.a.fill(1); mask.dirty = true; mask.live = 1; },
    step(dt, t) { mat.userData.u.uT.value = t; if (f.life > 0) mask.decay(dt / f.life); mask.upload(); } };
  return f;
}

export function createIce(X) {
  const { game, world, scene, players, B, T, tools, sfx, fx } = X, I = { dish: null, fields: [], balls: [], winds: [], cold: true, onSmash: null, max: 3 }, _n = V(), _a = V(), _p = V(), _q = new THREE.Quaternion(), _ax = V(), ONE = V(1, 1, 1);
  I.field = (o) => { const f = iceField(X, o); I.fields.push(f); return f; };
  I.at = (x, z, y) => { for (const f of I.fields) if (f.on && f.has(x, z) && Math.abs(y - f.top) < 1.6) return f; return null; };

  // ── 站在水面的冰上：每个人脚下跟着一块看不见的薄板 ──
  const plates = players.map(() => { const c = X.hit([0, -99, 0], [1.1, 0.3, 1.1], { s: 'metal', noRay: true, noCam: true, noBubble: true }); c.enabled = false; return c; });
  const place = (c, x, y, z) => { c.pos.set(x, y, z); c.cur.compose(c.pos, c.quat, ONE); c.updateBounds(); };
  const slip = players.map(() => ({ x: 0, z: 0, on: false }));
  I.stepFeet = (dt) => players.forEach((p, i) => {
    const f = p.alive && !p.rider ? I.at(p.pos.x, p.pos.z, p.pos.y) : null, ice = f && f.ice(p.pos.x, p.pos.z), c = plates[i];
    if (ice && !f.floor && p.pos.y > f.top - 0.55) { c.enabled = true; place(c, p.pos.x, f.top - 0.15, p.pos.z); } else c.enabled = false;
    // 打滑：只吃进核心给的速度变化里的一小部分
    const s = slip[i], icy = ice && (p.grounded || p.ground === c), v = p.vel;
    if (icy && s.on && Math.hypot(v.x, v.z) < 9.5) { const dx = v.x - s.x, dz = v.z - s.z, d = Math.hypot(dx, dz), m = (I.grip ?? 13) * dt; if (d > m) { v.x = s.x + dx / d * m; v.z = s.z + dz / d * m; } if (Math.hypot(v.x, v.z) > 4 && Math.random() < dt * 5) fx.burst(_p.copy(p.pos).setY(p.pos.y + 0.1), '#e8f8ff', 3); }
    if (icy && !s.on && Math.hypot(v.x, v.z) > 3) sfx('iceSlide', p.pos, { volume: 0.3 });
    s.x = v.x; s.z = v.z; s.on = !!icy; p.icy = !!icy;
  });

  // ── 水枪瞄准水面：朝着的方向上，第一处还没冻住的水 ──
  let aimF = null; const aimP = V();
  I.aimWater = () => { // 每帧算一次
    aimF = null; if (!T.alive || T.rider) return; let back = null; const cam = game.cameraYaw(1), dy = Math.atan2(Math.sin(T.yaw - cam), Math.cos(T.yaw - cam)), yaw = Math.abs(dy) < 1.2 ? T.yaw : cam, sx = Math.sin(yaw), sz = Math.cos(yaw);
    for (let d = 1.6; d < 9.2; d += 0.45) { const x = T.pos.x + sx * d, z = T.pos.z + sz * d, f = I.at(x, z, T.pos.y); if (!f || !I.cold && !f.warmOk) continue; if (f.mask.at(x, z) > 0.8) { if (d < 6) back = [f, x, z]; continue; } aimF = f; aimP.set(x, f.top, z); return; } if (back) { aimF = back[0]; aimP.set(back[1], aimF.top, back[2]); }
  };
  tools.wet({ pos: () => aimP, r: 0.9, aim: 1.15, range: 10.5, on: () => !!aimF, hit: () => { if (aimF) aimF.paint(aimP.x, aimP.z, aimF.r ?? 1.6); } });

  // ── 冷风：泡泡进来就冻住 ──
  const streak = new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, 0.035, 1), new THREE.MeshBasicMaterial({ color: '#eafaff', transparent: true, opacity: 0.55, depthWrite: false }), 150); streak.frustumCulled = false; streak.renderOrder = 4; scene.add(streak); const fl = Array.from({ length: 150 }, () => ({ k: rnd(), a: rnd(), b: rnd(), s: rnd(0.5, 1.2) })), _m = new THREE.Matrix4(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  I.wind = (o) => { const w = { on: true, ...o }; w.dir = V(...o.dir).normalize(); w.g = game.wind({ pos: [(o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2, (o.z0 + o.z1) / 2], size: [o.x1 - o.x0, o.y1 - o.y0, o.z1 - o.z0], force: w.dir.clone().multiplyScalar(o.push ?? 7).toArray() }); I.winds.push(w); return w; };
  const inWind = (w, p) => p.x > w.x0 && p.x < w.x1 && p.y > w.y0 && p.y < w.y1 && p.z > w.z0 && p.z < w.z1;

  // ── 冰球 ──
  const bmat = iceMaterial({ solid: false, tint: '#c4e8f6', rough: 0.06 }); bmat.depthWrite = true; bmat.opacity = 1; const bgeo = new THREE.IcosahedronGeometry(1, 4), core = new THREE.IcosahedronGeometry(0.42, 1), coreM = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, emissive: '#d8f4ff', emissiveIntensity: 0.35, flatShading: true });
  I.ballMat = bmat; I.ballGeo = bgeo;
  I.ball = (pos, vel, r = 1.05) => {
    const m = new THREE.Mesh(bgeo, bmat); m.castShadow = m.receiveShadow = true; m.scale.setScalar(r * 0.7); m.position.copy(pos); const c = new THREE.Mesh(core, coreM); m.add(c); scene.add(m);
    const col = world.addSphere({ pos: [pos.x, pos.y, pos.z], radius: r, moving: true, data: { surface: 'metal', noCam: true, noJet: true, noBubble: true, ball: true } });
    const b = { pos: pos.clone(), vel: vel?.clone() ?? V(), r, m, col, age: 0, dead: false, hit: 0 }; b.wet = tools.wet({ pos: () => b.pos, r: r * 0.8, aim: 1.25, range: 10, col, on: () => !b.dead, hit: (dt, d) => { b.vel.x += d.x * 34 * dt; b.vel.z += d.z * 34 * dt; } });
    I.balls.push(b); if (I.balls.length > I.max) I.shatter(I.balls[0]); return b;
  };
  I.shatter = (b, quiet) => { if (b.dead) return; b.dead = true; b.m.removeFromParent(); world.remove(b.col); tools.wets.splice(tools.wets.indexOf(b.wet), 1); I.balls.splice(I.balls.indexOf(b), 1); if (!quiet) { chunks(b.pos, 12, b.r * 0.4); sfx('iceCrack', b.pos, { pitch: 1.2 }); } };
  // 碎冰：一池子小冰块
  const cm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#dcf4fc', roughness: 0.1, transparent: true, opacity: 0.85, envMapIntensity: 2, flatShading: true }), 90); cm.frustumCulled = false; cm.castShadow = true; scene.add(cm); const cs = Array.from({ length: 90 }, () => ({ t: 0, p: V(), v: V(), s: 0, a: 0 })); let ci = 0;
  const chunks = I.chunks = (pos, n = 14, s = 0.35, dir) => { for (let i = 0; i < n; i++) { const c = cs[ci++ % 90]; c.t = 1.5; c.s = s * rnd(0.4, 1.1); c.p.copy(pos).add(_a.set(rnd(-1, 1), rnd(-0.6, 0.9), rnd(-1, 1)).multiplyScalar(s * 2.4)); c.v.set(rnd(-5, 5) + (dir?.x ?? 0), rnd(3, 9), rnd(-5, 5) + (dir?.z ?? 0)); c.a = rnd(0, 6); c.y = pos.y - 3; } fx.burst(pos, '#dff6ff', Math.min(26, n * 2)); };
  I.stepChunks = (dt) => { let live = false; cs.forEach((c, i) => { if (c.t <= 0) { if (c.shown) { cm.setMatrixAt(i, ZERO); c.shown = false; live = true; } return; } live = true; c.shown = true; c.t -= dt; c.v.y -= 22 * dt; c.p.addScaledVector(c.v, dt); c.a += dt * 7; const s = c.s * Math.min(1, c.t * 2); cm.setMatrixAt(i, _m.compose(c.p, _q.setFromAxisAngle(_ax.set(0.5, 0.7, 0.4).normalize(), c.a), _a.set(s, s * 0.8, s))); }); if (live) cm.instanceMatrix.needsUpdate = true; };
  cs.forEach((c, i) => cm.setMatrixAt(i, ZERO));

  const stepBall = (b, dt) => { // 冷风自己也会推球一点，但不够砸墙
    b.age += dt; b.vel.y -= 26 * dt; if (I.cold) for (const w of I.winds) if (w.on && inWind(w, b.pos) && b.vel.dot(w.dir) < 3.4) b.vel.addScaledVector(w.dir, 5 * dt); const sp0 = b.vel.length(), n = Math.max(1, Math.ceil(sp0 * dt / 0.25)); let ground = null;
    for (let k = 0; k < n; k++) {
      b.pos.addScaledVector(b.vel, dt / n);
      for (const c of world.cols) { if (!c.enabled || c === b.col || c.data.noBall || plates.includes(c)) continue; const q = c.aabb; if (b.pos.x + b.r < q.min.x || b.pos.x - b.r > q.max.x || b.pos.y + b.r < q.min.y || b.pos.y - b.r > q.max.y || b.pos.z + b.r < q.min.z || b.pos.z - b.r > q.max.z) continue; const pen = b.r - c.closest(b.pos, _n); if (pen <= 0) continue; b.pos.addScaledVector(_n, pen); const into = b.vel.dot(_n); if (into < 0) { if (into < -3 && I.onSmash?.(b, c, -into)) return; b.vel.addScaledVector(_n, -into * (c.data.ball ? 1.5 : _n.y > 0.6 ? 1.12 : 1.4)); if (into < -5) sfx('iceCrack', b.pos, { volume: 0.3, pitch: 1.6 }); } if (_n.y > 0.6) ground = c; }
      const f = I.at(b.pos.x, b.pos.z, b.pos.y - b.r); if (f && !f.floor && b.pos.y - b.r < f.top) { if (f.ice(b.pos.x, b.pos.z)) { b.pos.y = f.top + b.r; if (b.vel.y < 0) b.vel.y *= -0.1; ground = f; } else if (b.pos.y - b.r < f.y - 0.5) { tools.splash(b.pos, 0.8); sfx('splash', b.pos); I.onSink?.(b); I.shatter(b, true); return; } }
    }
    for (const p of players) { if (!p.alive || p.rider || p.ground === b.col) continue; const dx = b.pos.x - p.pos.x, dz = b.pos.z - p.pos.z, h = Math.hypot(dx, dz), dy = b.pos.y - p.pos.y; if (h < b.r + 0.5 && dy > -0.3 && dy < 1.2 + b.r && h > 0.05) { const run = Math.max(0, (p.input.x || p.input.y ? 1 : 0)); const k = (6 + Math.hypot(p.vel.x, p.vel.z) * 2.2) * run * dt * 4; b.vel.x += dx / h * k; b.vel.z += dz / h * k; } }
    if (ground && I.dish?.(b.pos)) b.vel.x -= clamp(b.pos.x * 0.55, -3.4, 3.4) * dt;
    const drag = Math.exp(-dt * (ground ? (ground.mask ? 0.12 : 0.55) : 0.05)); b.vel.x *= drag; b.vel.z *= drag; const hs = Math.hypot(b.vel.x, b.vel.z); if (hs > 15) { b.vel.x *= 15 / hs; b.vel.z *= 15 / hs; }
    if (hs > 0.05) { _ax.set(b.vel.z / hs, 0, -b.vel.x / hs); b.m.quaternion.premultiply(_q.setFromAxisAngle(_ax, hs * dt / b.r)); }
    b.m.scale.setScalar(Math.min(b.r, b.r * (0.7 + b.age * 1.5)) * (I.cold ? 1 : clamp(b.melt = (b.melt ?? 1) - dt * 0.2, 0.2, 1))); b.m.position.copy(b.pos); b.col.setPose(b.pos);
    if (b.pos.y < (I.floorY ?? -30) || b.age > 45 || (b.melt ?? 1) < 0.25) I.shatter(b, b.pos.y < -20);
  };
  I.update = (dt, t) => {
    bmat.userData.u.uT.value = t; I.aimWater(); for (const f of I.fields) f.step(dt, t); I.stepFeet(dt); for (const b of I.balls.slice()) if (!b.dead) stepBall(b, dt); I.stepChunks(dt);
    for (const w of I.winds) { w.g.enabled = w.on && I.cold; if (!w.on || !I.cold) continue; for (const b of tools.bubbles) if (!b.dead && !b.arena && inWind(w, b.pos)) { b.cold = (b.cold ?? 0) + dt; if (b.rider) { if (b.cold > 0.5) { const p = b.rider; tools.pop(b, 'jump'); sfx('freeze', b.pos); chunks(b.pos, 8, 0.3); I.onRiderFrozen?.(p); } continue; } if (b.cold > 0.3) { const v = b.vel.clone(); v.addScaledVector(w.dir, 1.5); b.dead = true; b.m.removeFromParent(); sfx('freeze', b.pos); fx.burst(b.pos, '#e6f9ff', 18); const q = I.ball(b.pos, v, w.r ?? 1.05); I.onFreeze?.(q, w); } } }
    const vis = I.winds.filter((w) => w.on && I.cold && X.near((w.z0 + w.z1) / 2, 44)); fl.forEach((q, i) => { if (!vis.length) { streak.setMatrixAt(i, ZERO); return; } const w = vis[i % vis.length]; q.k = (q.k + dt * q.s * 1.5) % 1; const L = Math.abs(w.dir.x) * (w.x1 - w.x0) + Math.abs(w.dir.y) * (w.y1 - w.y0) + Math.abs(w.dir.z) * (w.z1 - w.z0); _p.set(lerp(w.x0, w.x1, Math.abs(w.dir.x) > 0.5 ? 0.5 : q.a), lerp(w.y0, w.y1, Math.abs(w.dir.y) > 0.5 ? 0.5 : q.b), lerp(w.z0, w.z1, Math.abs(w.dir.z) > 0.5 ? 0.5 : Math.abs(w.dir.x) > 0.5 ? q.a : q.b)).addScaledVector(w.dir, (q.k - 0.5) * L); _p.y += Math.sin(t * 3 + i) * 0.12; const e = Math.sin(q.k * PI); streak.setMatrixAt(i, _m.compose(_p, _q.setFromUnitVectors(_ax.set(0, 0, 1), w.dir), _a.set(e, e, 0.5 + q.s * 0.7))); }); streak.instanceMatrix.needsUpdate = true;
  };
  return I;
}
