// 第四章的两样新能力：布布「泡泡」、铁铁「水枪」。都不认指定地点：碰到什么就按规则反应。
import * as THREE from 'three';
import { V, PI, TAU, clamp, damp, Bag, cyl, ring, rbox, lathe, ball } from './ch4-kit.js';

const _a = V(), _b = V(), _c = V(), _d = V(), _n = V();
const angleTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const get = (p) => (typeof p === 'function' ? p() : p);

export function bubbleMat() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uT: { value: 0 } },
    vertexShader: `uniform float uT; varying vec3 vN, vV, vP; void main(){ vec3 o = ( modelMatrix * vec4( 0., 0., 0., 1. ) ).xyz; float ph = o.x * 1.7 + o.z; vec3 q = position * ( 1. + .035 * sin( uT * 5. + position.y * 3. + ph ) + .025 * sin( uT * 7.3 + position.x * 4. + ph ) );
      vP = position; vN = normalize( mat3( modelMatrix ) * normal ); vec4 w = modelMatrix * vec4( q, 1. ); vV = normalize( cameraPosition - w.xyz ); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uT; varying vec3 vN, vV, vP; void main(){ vec3 N = normalize( vN ), Vv = normalize( vV ); float d = abs( dot( N, Vv ) ), f = pow( 1. - d, 2.1 );
      float sw = sin( vP.y * 5. + uT * .9 + sin( vP.x * 4. + uT ) * 1.4 ) * .16; vec3 film = .55 + .45 * cos( 6.2832 * ( vec3( .02, .35, .68 ) + f * 1.5 + sw + uT * .06 ) );
      vec3 R = reflect( -Vv, N ); float s1 = smoothstep( .965, .985, dot( R, normalize( vec3( -.5, .75, .45 ) ) ) ), s2 = smoothstep( .985, .996, dot( R, normalize( vec3( .55, .6, .5 ) ) ) ), s3 = smoothstep( .96, .99, dot( R, normalize( vec3( .3, -.8, .4 ) ) ) ) * .3;
      vec3 c = film * ( f * 1.15 + .07 ) + vec3( .8, .93, 1. ) * ( s1 * 1.5 + s2 * 1.6 + s3 ) + vec3( .55, .8, 1. ) * pow( f, 3. ) * .7; float a = clamp( f * .5 + .05 + s1 * .7 + s2 * .6, 0., .9 ); gl_FragColor = vec4( c, a ); }`,
  });
}

export function createTools(game, K) {
  const { scene, world, fx, audio, mats, players } = game, [B, T] = players;
  const sfx = (n, pos, o = {}) => audio.sfx(n, { pos, ...o });
  const tools = { bubbles: [], fires: [], spikes: [], wets: [], waters: [], max: 3 };

  const splash = (p, k = 0.5) => { if (fx.splash) fx.splash(p, k); else fx.burst(p, '#bfe6ff', Math.round(4 + k * 14)); };
  tools.splash = splash;
  tools.steam = (p, k = 1) => { if (fx.steam) fx.steam(p, k); else fx.smoke?.(p); };
  tools.ripple = (x, y, z, k = 1) => { for (const w of tools.waters) if (w.on?.() !== false && x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1 && Math.abs(y - w.y(x, z)) < 2.2) { w.w.ripple(x, z, k); return true; } return false; };

  // ================= 泡泡 =================
  const bmat = bubbleMat(), bgeo = new THREE.SphereGeometry(1, 32, 22); tools.bmat = bmat;
  const pushOut = (pos, r, vel) => {
    for (const c of world.cols) {
      if (!c.enabled || c.data.noBubble) continue; const b = c.aabb;
      if (pos.x + r < b.min.x || pos.x - r > b.max.x || pos.y + r < b.min.y || pos.y - r > b.max.y || pos.z + r < b.min.z || pos.z - r > b.max.z) continue;
      if (c.oneWay && vel.y > 0) continue;
      const pen = r - c.closest(pos, _n); if (pen <= 0) continue;
      pos.addScaledVector(_n, pen); const into = vel.dot(_n); if (into < 0) vel.addScaledVector(_n, -into * 1.2);
    }
  };
  // 吹一个。to 给定时会飞向那个人
  function spawn(pos, dir, { r = 0.78, reach = 4.9, to = null, owner = null, life = 7, arena = null, rise = 0.42 } = {}) {
    const m = new THREE.Mesh(bgeo, bmat); m.renderOrder = 4; m.scale.setScalar(0.1); m.position.copy(pos); scene.add(m);
    const b = { m, pos: pos.clone(), vel: dir.clone().multiplyScalar(reach * 2.4), r, show: 0.1, age: 0, life, to, owner, arena, rise, rider: null, y0: 0, dead: false };
    tools.bubbles.push(b);
    if (owner) { const mine = tools.bubbles.filter((q) => q.owner === owner && !q.rider && !q.dead); if (mine.length > tools.max) pop(mine[0]); }
    return b;
  }
  function pop(b, by) {
    if (b.dead) return; b.dead = true; b.m.removeFromParent();
    if (fx.bubblePop) fx.bubblePop(b.pos, b.r); else fx.burst(b.pos, '#bfeaff', 12);
    sfx('bubblePop', b.pos, { pitch: 1.25 - b.r * 0.25 });
    const p = b.rider; b.rider = null;
    if (p && p.rider === b.fn) {
      p.rider = null; p.grounded = false;
      if (p.alive && by !== 'gone') { const k = by === 'jump' ? 0.65 : 1; p.vel.set(b.vel.x * k, by === 'jump' ? 8.5 : 2, b.vel.z * k); if (by === 'jump') p.avatar.jump(false); }
      p.freeT = 0.7;
    }
    b.onPop?.(by);
  }
  // 把铁铁包进去
  function capture(b, p) {
    b.rider = p; b.age = 0; b.life = 11; b.to = null; b.vel.multiplyScalar(0.25); b.r = 1.02; b.pos.y = Math.max(b.pos.y, p.pos.y + 0.75); b.y0 = b.pos.y; p.stopTool();
    b.fn = (q) => {
      if (b.dead) { q.rider = null; return; }
      const cy = game.cameraYaw(q.id), fx0 = Math.sin(cy), fz0 = Math.cos(cy), i = q.input;
      b.sx = -fz0 * i.x - fx0 * i.y; b.sz = fx0 * i.x - fz0 * i.y;
      if (Math.hypot(b.sx, b.sz) > 0.15) q.yaw += angleTo(q.yaw, Math.atan2(b.sx, b.sz)) * (1 - Math.exp(-game.dt * 7));
      q.pos.set(b.pos.x, b.pos.y - 0.62 + Math.sin(game.time * 3) * 0.04, b.pos.z); q.grounded = false;
      if (i.jump) { i.jump = false; pop(b, 'jump'); }
    };
    p.rider = b.fn; sfx('bubble', b.pos, { pitch: 0.7 }); game.vibrate(p.id, 40); tools.onCapture?.(p);
  }
  tools.spawn = spawn; tools.pop = pop; tools.capture = capture;
  const inFire = (pos, r) => tools.fires.some((f) => f.on() && f.inside(pos, r * 0.6));

  function stepBubbles(dt, t) {
    bmat.uniforms.uT.value = t;
    for (const p of players) p.freeT = (p.freeT ?? 0) - dt;
    for (const b of tools.bubbles) {
      if (b.dead) continue;
      b.age += dt; b.show = damp(b.show, b.r, 9, dt);
      if (b.arena) b.arena(b, dt, t);
      else if (b.rider) {
        const p = b.rider;
        if (!p.alive || p.rider !== b.fn) { if (p.rider === b.fn) p.rider = null; b.rider = null; pop(b, 'gone'); continue; }
        b.vel.x += (b.sx ?? 0) * 6.5 * dt; b.vel.z += (b.sz ?? 0) * 6.5 * dt;
        if (b.thrust > 0) { b.thrust -= dt; b.vel.x += Math.sin(p.yaw) * 17 * dt; b.vel.z += Math.cos(p.yaw) * 17 * dt; }
        const k = Math.exp(-dt * 2.6); b.vel.x *= k; b.vel.z *= k;
        b.vel.y = damp(b.vel.y, b.pos.y < b.y0 + 6.6 ? 1.7 : Math.sin(t * 2) * 0.2, 3, dt);
      } else if (b.to) { // 飞向搭档
        _a.set(b.to.pos.x, b.to.pos.y + 0.75, b.to.pos.z).sub(b.pos); const d = _a.length();
        if (!b.to.alive || b.to.rider || b.age > 2.6) b.to = null; else b.vel.lerp(_a.multiplyScalar(8.5 / Math.max(d, 0.1)), 1 - Math.exp(-dt * 9));
      } else { const k = Math.exp(-dt * 2.4); b.vel.x *= k; b.vel.z *= k; b.vel.y = damp(b.vel.y, b.age > 0.9 ? b.rise : 0, 2.4, dt); }
      // 有人正往下落，泡泡悄悄凑到脚下
      if (!b.arena && !b.rider && !b.to && b.age > 0.35) for (const p of players) if (p.alive && !p.grounded && !p.rider && !p.water && p.vel.y < 1.5) { const dx = p.pos.x + p.vel.x * 0.12 - b.pos.x, dz = p.pos.z + p.vel.z * 0.12 - b.pos.z, h = Math.hypot(dx, dz), up = p.pos.y - b.pos.y - b.r; if (h > 0.2 && h < 2.7 && up > -0.7 && up < 3.4) { const m = Math.min(h, 5.5 * dt) / h; b.pos.x += dx * m; b.pos.z += dz * m; } }
      b.pos.addScaledVector(b.vel, dt);
      if (!b.arena) pushOut(b.pos, b.rider ? 0.95 : b.r * 0.9, b.vel);
      const burnt = inFire(b.pos, b.r);
      if (b.age > b.life || burnt) { pop(b, 'life'); if (burnt) { tools.steam(b.pos, 0.3); tools.onBurn?.(b); } continue; }
      if (tools.spikes.some((s) => s.inside(b.pos, b.r))) { pop(b, 'spike'); continue; }
      if (b.rider && b.age > b.life - 1.6) b.show = b.r * (1 + Math.sin(t * 26) * 0.05); // 快破了，抖给你看
      contact(b);
      b.m.position.copy(b.pos); b.m.scale.setScalar(b.show);
    }
    if (tools.bubbles.some((b) => b.dead)) tools.bubbles = tools.bubbles.filter((b) => !b.dead);
  }
  function contact(b) {
    for (const p of players) {
      if (!p.alive || p.rider || p.locked || b.rider || b.dead) continue;
      const dx = p.pos.x - b.pos.x, dz = p.pos.z - b.pos.z, h = Math.hypot(dx, dz), rel = p.pos.y - (b.pos.y + b.r);
      if (b.arena) { if (h < b.r + 0.5 && p.pos.y < b.pos.y + b.r && p.pos.y + 1.3 > b.pos.y - b.r) b.touch?.(p); continue; }
      // 从上面踩：弹起来（两个人都行，判定放宽）
      if (h < b.r + 0.48 && rel > -0.95 && rel < 0.32 && p.vel.y < 0.4 && !p.grounded) {
        const up = p.input.jumpDown ? 15.2 : 14.2; p.launch([p.vel.x, up, p.vel.z]); sfx('bubble', b.pos, { pitch: 1.5 }); game.vibrate(p.id, 35); pop(b, 'bounce'); tools.onBounce?.(p); return;
      }
      const dy = clamp(b.pos.y, p.pos.y + 0.3, p.pos.y + 0.95) - b.pos.y, d = Math.hypot(h, dy);
      if (d > b.r + 0.32) continue;
      if (p === T && b.age > 0.12 && p.freeT <= 0 && !p.active) { capture(b, p); return; }
      if (b.owner !== p || b.age > 0.4) { const k = 0.85 / Math.max(h, 0.2); b.vel.x -= dx * k; b.vel.z -= dz * k; }
    }
  }

  // 铁丝圈
  const loop = new THREE.Group();
  { const b = new Bag(loop, mats); b.add('brass', cyl(0.03, 0.42, 8), [0, 0, 0.12], [PI / 2, 0, 0]); b.add('brass', ring(0.17, 0.026, 8, 24), [0, 0, 0.5]); b.add(mats.get('felt', { color: '#e0525e' }), cyl(0.045, 0.2, 10), [0, 0, -0.02], [PI / 2, 0, 0]); b.flush(); const f = new THREE.Mesh(new THREE.CircleGeometry(0.16, 20), new THREE.MeshStandardMaterial({ color: '#a9e4ff', transparent: true, opacity: 0.35, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 2 })); f.position.z = 0.5; loop.add(f); }
  let aimT = 0, airBlow = 0;
  const bubbleTool = { label: '泡泡', model: loop, pose: 'aim', hideLine: true,
    onPress(p) {
      if (p.grounded || p.water) airBlow = 0;
      if (!p.grounded && !p.water && airBlow >= 1) { sfx('bubblePop', p.pos, { pitch: 1.6, volume: 0.4 }); return; } // 一次腾空只能吹一个，免得一路飞过去
      if (!p.grounded) airBlow++;
      const dir = V(Math.sin(p.yaw), 0, Math.cos(p.yaw)), from = V();
      let to = null;
      if (T.alive && !T.rider && !T.locked) { // 搭档在前方就吹给他
        _a.set(T.pos.x - p.pos.x, T.pos.y - p.pos.y, T.pos.z - p.pos.z); const d = _a.length(), h = Math.hypot(_a.x, _a.z), yaw = Math.atan2(_a.x, _a.z), ang = Math.abs(angleTo(p.yaw, yaw)), cam = Math.abs(angleTo(game.cameraYaw(0), yaw));
        if (d < 15 && d > 0.8 && (h < 1.5 || tools.fetch?.() || ang < 0.85 || (cam < 0.3 && ang < 1.2))) { to = T; p.yaw = yaw; dir.set(Math.sin(yaw), 0, Math.cos(yaw)); }
      }
      from.set(p.pos.x, p.pos.y + 0.85, p.pos.z).addScaledVector(dir, 0.95);
      const b = spawn(from, dir, { owner: p, to });
      if (!to && Math.hypot(p.vel.x, p.vel.z) > 3) { b.vel.x += p.vel.x * 0.4; b.vel.z += p.vel.z * 0.4; }
      p.aim = from.clone().addScaledVector(dir, 4).setY(p.pos.y + 1.1); aimT = 0.45; sfx('bubble', p.pos); game.vibrate(0, 15); tools.onBlow?.(b);
    } };

  // ================= 水枪 =================
  // 能被喷的东西：{ pos, r, aim(权重，0 不自动瞄准), on(), hit(dt, dir, p), range }。自动瞄准和生效共用这张表
  tools.wet = (o) => { const e = { r: 0.8, aim: 1, range: 9.5, on: () => true, ...o }; tools.wets.push(e); return e; };
  const gun = new THREE.Group();
  { const b = new Bag(gun, mats); b.add('brass', cyl(0.075, 0.42, 14, 0.05), [0, 0, 0.3], [PI / 2, 0, 0]).add('brass', cyl(0.04, 0.16, 12, 0.055), [0, 0, 0.58], [PI / 2, 0, 0]).add(K.red, cyl(0.1, 0.16, 16), [0, 0, 0.1], [PI / 2, 0, 0]).add('steelDark', rbox(0.07, 0.2, 0.09, 0.03, 2), [0, -0.1, 0.04]); b.add(K.water, ball(0.15, 18, 12), [0, 0.17, 0.05]); b.add('brass', cyl(0.05, 0.07, 12), [0, 0.32, 0.05]); b.flush(); }
  let real = null;
  const from = V(), to = V(), dir = V(); let power = 0, snd = null, spl = 0, lock = null;
  function drawJet(on) { real ??= fx.jet?.() ?? null; if (!real) return; real.visible = on; if (on) real.set(from, to, power); }
  const chest = (p, out) => out.set(p.pos.x, p.pos.y + 0.8, p.pos.z);
  function pickTarget(p) {
    let best = null, bs = 1e9; const c = chest(p, _c), cam = game.cameraYaw(p.id);
    const test = (e, pos, w, range, maxAng) => {
      _a.copy(pos).sub(c); const d = _a.length(); if (d > range || d < 0.1) return;
      const h = Math.hypot(_a.x, _a.z), yaw = Math.atan2(_a.x, _a.z), ang = h < 0.8 ? 0 : h < (e.near ?? 0) ? 0.3 : Math.min(Math.abs(angleTo(p.yaw, yaw)), Math.abs(angleTo(cam, yaw)) + 0.22); if (ang > maxAng && !(e === lock && ang < 1)) return;
      let s = (d + 1.5) * (1 + ang * 1.6) / w; if (e === lock) s *= 0.62;
      if (world.raycast(c, _b.copy(_a).divideScalar(d), Math.max(0.1, d - (e.r ?? 0.8) - 0.25), (k) => k.data.noJet || k === e.col)) s += 14;
      if (s < bs) { bs = s; best = { e, pos: pos.clone() }; }
    };
    for (const e of tools.wets) if (e.aim > 0 && e.on()) test(e, get(e.pos), e.aim, e.range, 0.66);
    for (const b of tools.bubbles) if (!b.rider && !b.dead) test(b, b.pos, b.arena ? 1.3 : 0.7, 10, 0.5);
    if (!best && B.alive && !B.rider && !B.locked) test(B, _d.set(B.pos.x, B.pos.y + 0.55, B.pos.z), 0.42, 9, 0.4);
    return best;
  }
  const s1 = V(), s2 = V();
  const segDist = (q, a, b) => { s1.copy(b).sub(a); const l2 = s1.lengthSq() || 1, k = clamp(s2.copy(q).sub(a).dot(s1) / l2, 0, 1); return s2.copy(a).addScaledVector(s1, k).distanceTo(q); };
  const waterGun = { label: '水枪', model: gun, pose: 'aim', hideLine: true,
    onPress(p) { power = 0.15; lock = null; snd = audio.loop?.('jet', { pos: p.pos }) ?? null; sfx('splash', p.pos, { volume: 0.4, pitch: 1.5 }); },
    onHold(p, dt) {
      power = Math.min(1, power + dt * 4.5); snd?.volume?.(0.5 + power * 0.5);
      const s = p.avatar.socket('tool'); if (s) s.getWorldPosition(from); else chest(p, from);
      const bub = p.rider && tools.bubbles.find((b) => b.rider === p);
      if (bub) { // 泡泡里：水往后喷，人往前走
        bub.thrust = 0.09; dir.set(-Math.sin(p.yaw), -0.12, -Math.cos(p.yaw)); from.set(p.pos.x, p.pos.y + 0.6, p.pos.z).addScaledVector(dir, 0.5); to.copy(from).addScaledVector(dir, 3.6 * power); p.aim = null;
        drawJet(true); hits(p, dt); return;
      }
      if (p.rider) { drawJet(false); return; }
      const tg = pickTarget(p); lock = tg?.e ?? null;
      if (tg) to.copy(tg.pos);
      else { to.set(p.pos.x + Math.sin(p.yaw) * 8.6 * power, p.pos.y + 0.55, p.pos.z + Math.cos(p.yaw) * 8.6 * power); }
      dir.copy(to).sub(from); const d = dir.length(); dir.divideScalar(d || 1);
      const hit = world.raycast(from, dir, d + 0.05, (k) => k.data.noJet || (tg && k === tg.e.col)); let solid = false;
      if (hit && hit.dist < d - (tg?.e.r ?? 0) * 0.8 - 0.1) { to.copy(hit.point); solid = true; }
      else if (!tg) { const dn = world.raycast(to, _d.set(0, -1, 0), 2.5, (k) => k.data.noJet); if (dn) { to.y = dn.point.y + 0.05; solid = true; } }
      p.aim = (p.aim ?? V()).copy(to); drawJet(true); hits(p, dt);
      if ((spl -= dt) < 0) { spl = 0.11; if (!tools.ripple(to.x, to.y, to.z, 0.7) || solid || tg) splash(to, 0.22); if (Math.random() < 0.3) game.vibrate(1, 12); }
    },
    onRelease(p) { snd?.stop?.(); snd = null; p.aim = null; lock = null; drawJet(false); } };
  let fountain = 0; const push = V();
  function hits(p, dt) {
    for (const e of tools.wets) { if (!e.on()) continue; const q = get(e.pos); if (segDist(q, from, to) < e.r + 0.3) e.hit(dt, dir, p, q); }
    for (const b of tools.bubbles) {
      if (b.dead || b.rider === p || segDist(b.pos, from, to) > b.r + 0.35) continue;
      if (b.arena) { b.touch?.(p); continue; }
      b.to = null; b.age = Math.min(b.age, b.life - 1); b.vel.addScaledVector(push.set(dir.x, clamp(dir.y, -0.25, 0.35), dir.z), 24 * power * dt);
      const l = Math.hypot(b.vel.x, b.vel.z); if (l > 7.5) b.vel.multiplyScalar(7.5 / l); tools.onPush?.(b);
    }
    // 冲到布布：托起来一小段
    fountain -= dt;
    if (B.alive && (lock === B || !lock) && !B.rider && !B.locked && !B.active && !p.rider && segDist(_d.set(B.pos.x, B.pos.y + 0.6, B.pos.z), from, to) < 0.85) {
      if (B.grounded || B.water) { if (fountain <= 0) { fountain = 0.35; B.launch([dir.x * 2.4, 8.6, dir.z * 2.4]); splash(B.pos, 0.7); tools.onFountain?.(); } }
      else {
        const g = world.raycast(_d.set(B.pos.x, B.pos.y + 0.3, B.pos.z), _c.set(0, -1, 0), 8), hgt = g ? g.dist - 0.3 : 9;
        if (B.vel.y < 4.5) B.push.y += hgt < 3.1 ? 74 : hgt < 4 ? 40 : 0; B.push.x += dir.x * 9; B.push.z += dir.z * 9; if (Math.random() < 0.3) splash(_d.set(B.pos.x, B.pos.y, B.pos.z), 0.3);
      }
    }
  }
  tools.jetTo = to;
  tools.give = () => { game.tool(0, bubbleTool); game.tool(1, waterGun); };
  tools.clear = () => { for (const b of [...tools.bubbles]) pop(b, 'gone'); };
  tools.update = (dt, t) => {
    if (B.grounded || B.water) airBlow = 0; if ((aimT -= dt) < 0 && B.aim) B.aim = null;
    if (!T.toolOn && real?.visible) drawJet(false);
    stepBubbles(dt, t);
  };
  return tools;
}
