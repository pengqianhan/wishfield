// x6a 高潮：回燃。火从下面追上来，两人被热浪顶着往上冲，共用一个全屏镜头。
// 推摇杆左右躲砖沿；布布的伞挡火炭，铁铁的风扇吹开煤灰；横着的风门要两个人一起喊开。
import * as THREE from 'three';
import { G, Kit, V, PI, TAU, clamp, lerp, damp, rng, heatColumn, embers, puffs, clock } from './x6a-kit.js';
import { W } from './x6a-set.js';

export function createRide(K, sh, { Y0 }) {
  const { game, scene, bubu, tie, players, sfx, FX, say, tools, mat, set } = K, { M } = sh, LEN = 372, Y1 = Y0 + LEN, Z = -2.4;
  const R = { on: false, y: Y0, v: 0, t: 0, Y0, Y1, Z, burns: 0, bonks: 0, flaps: [] };
  const q = players.map((_, i) => ({ i, x: i ? 2 : -2, dy: 0, vx: 0, vy: 0, stun: 0, hop: 0, roll: 0, spin: 0 }));

  // ---------- 井壁循环使用 ----------
  const walls = [0, 1, 2, 3, 4].map((i) => { const g = sh.chunk(-900 - i * 16); g.visible = false; return g; });
  // ---------- 障碍：从两边伸出来的砖沿、中间的砖墩 ----------
  const obs = [], r = rng(515), add = (y, x0, x1, h = 1.3) => obs.push({ y: Y0 + y, x0, x1, h });
  // 一段一段来：先慢后快；风门前后留空
  let y = 34, side = 1; const FLAPS = [96, 200, 300], SOOT = [[62, 82], [222, 246]], COAL = [[118, 158], [256, 288]];
  while (y < LEN - 34) {
    const hard = y / LEN, busy = FLAPS.some((f) => Math.abs(f - y) < 13); if (busy) { y += 4; continue; }
    const soot = SOOT.some(([a, b]) => y > a - 3 && y < b + 3), coal = COAL.some(([a, b]) => y > a - 4 && y < b + 4), kind = r();
    if (kind < 0.62) { const w = lerp(7.2, 9.8, hard) * (soot || coal ? 0.8 : 1); side > 0 ? add(y, W - w, W + 0.5) : add(y, -W - 0.5, -W + w); side *= -1; y += lerp(12.5, 10.5, hard); }
    else if (kind < 0.82) { add(y, -2.6, 2.6, 1.5); y += lerp(13, 11, hard); }
    else { add(y, -W - 0.5, -W + 4.6); add(y, W - 4.6, W + 0.5); y += lerp(13, 11.5, hard); }
  }
  { // 全部砖合成两个实例网格：下面黑砖、上沿亮砖
    const list = [], top = [], d = new THREE.Object3D(); for (const o of obs) { const n = Math.round((o.x1 - o.x0) / 1.95), w = (o.x1 - o.x0) / n; for (let i = 0; i < n; i++) for (let z = 0; z < 3; z++) { list.push([o.x0 + (i + 0.5) * w, o.y + 0.36, 0.7 - z * 2.3, w / 1.95]); top.push([o.x0 + (i + 0.5) * w, o.y + o.h - 0.3, 0.8 - z * 2.3, w / 1.95]); } }
    const mk = (a, m, col) => { const im = new THREE.InstancedMesh(G.box(1.9, 0.68, 2.2, 0.07), m, a.length), c = new THREE.Color(); a.forEach(([x, yy, z, s], i) => { d.position.set(x, yy, z - 1.4); d.scale.set(s, 1, 1); d.updateMatrix(); im.setMatrixAt(i, d.matrix); const k = r(0.75, 1.1); im.setColorAt(i, c.setRGB(col[0] * k, col[1] * k, col[2] * k)); }); im.frustumCulled = false; im.castShadow = im.receiveShadow = true; im.visible = false; scene.add(im); return im; };
    R.brick = [mk(list, sh.M.soot, [0.5, 0.45, 0.44]), mk(top, sh.M.ash, [1.35, 1.25, 1.12])];
  }
  // 风门：横着拦住整条烟道，两人一起喊才开
  for (const f of FLAPS) { const g = [0, 1].map((i) => { const o = new THREE.Group(), k = new Kit(mat); k.add(G.box(W, 0.3, 7.6, 0.08), M.rust, [(i ? -1 : 1) * W / 2, 0, -2.6]).add(G.box(W - 0.4, 0.16, 0.5, 0.05), M.iron, [(i ? -1 : 1) * W / 2, -0.2, 0.6]).add(G.box(W - 0.4, 0.16, 0.5, 0.05), M.iron, [(i ? -1 : 1) * W / 2, -0.2, -3]); for (let j = 0; j < 6; j++) k.add(G.sph(0.14, 8, 6), M.brass, [(i ? -1 : 1) * (0.9 + j * 1.45), -0.24, 0.6]); k.build(o, { cast: false }); o.position.set(i ? W : -W, Y0 + f, 0); o.visible = false; scene.add(o); return o; }); R.flaps.push({ y: Y0 + f, g, open: 0, ok: false, said: [-9, -9], told: false, wait: 0 }); }
  // 吊着的煤灰团、落下来的火炭
  const soot = []; for (const [a, b] of SOOT) for (let yy = a; yy < b; yy += 5.6) { const gap = r(-5, 5); for (let x = -7.4; x <= 7.5; x += 2.45) if (Math.abs(x - gap) > 1.5) soot.push({ x: x + r(-0.4, 0.4), y: Y0 + yy + r(-0.9, 0.9), k: 1, vx: 0, vy: 0 }); }
  const sootM = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.15, 2), K.own('plaster', { color: 0x35302e, roughness: 1 }), soot.length); { const p = sootM.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const n = 1 + Math.sin(p.getX(i) * 5.1 + p.getY(i) * 3.7) * 0.09 + Math.sin(p.getZ(i) * 6.3) * 0.07; p.setXYZ(i, p.getX(i) * n, p.getY(i) * n * 0.9, p.getZ(i) * n); } sootM.geometry.computeVertexNormals(); } sootM.frustumCulled = false; sootM.visible = false; sootM.castShadow = true; scene.add(sootM);
  const coal = Array.from({ length: 12 }, () => ({ on: false, x: 0, y: 0, v: 0, r: 0 })), coalM = new THREE.InstancedMesh((() => { const g = new THREE.IcosahedronGeometry(0.42, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const n = 1 + Math.sin(p.getX(i) * 13 + p.getY(i) * 9) * 0.14 + Math.sin(p.getZ(i) * 15) * 0.1; p.setXYZ(i, p.getX(i) * n, p.getY(i) * n, p.getZ(i) * n); } g.computeVertexNormals(); return g; })(), new THREE.MeshStandardMaterial({ color: 0x3a1206, emissive: 0xff4a10, emissiveIntensity: 2.2, roughness: 0.9, flatShading: true }), 12); coalM.frustumCulled = false; coalM.visible = false; scene.add(coalM); let coalT = 0;
  const trail = puffs(90, { color: 0x6a4030, glow: 1.6 }); trail.visible = false; scene.add(trail);
  // 追上来的火：一整片火舌 + 火海
  const uF = { uT: clock(), uA: { value: 0 } }, wall = new THREE.Mesh(new THREE.PlaneGeometry(2 * W + 0.6, 15), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: uF, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vU; uniform float uT,uA; float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec2 p=vec2(vU.x*9.,vU.y*5.); float d=n(vec2(p.x,p.y-uT*4.))*.5+n(vec2(p.x*2.3,p.y*2.-uT*7.))*.32+n(vec2(p.x*5.,p.y*4.-uT*11.))*.18; float e=vU.y+ (d-.5)*.85; float a=smoothstep(.92,.35,e); vec3 c=mix(vec3(1.9,.30,.03),vec3(5.2,2.6,.75),smoothstep(.62,.12,e)); gl_FragColor=vec4(c*a*uA,1.); }` }));
  const fires = [wall, new THREE.Mesh(wall.geometry, wall.material)]; fires.forEach((m, i) => { m.renderOrder = 8 + i; m.visible = false; scene.add(m); });
  const sparks = embers(W, 34, 3.4, 420, { speed: 13, size: 0.13, sway: 0.9 }); sparks.visible = false; scene.add(sparks);
  const heat = heatColumn(W * 0.98, 40, [1, 0.4, 0.1], { seg: 32 }); heat.visible = false; heat.userData.u.uK.value = 6; scene.add(heat);
  const jet = game.fx.gust?.() ?? null; if (jet) jet.visible = false;

  // ---------- 开始、结束 ----------
  const riders = q.map((s) => (p) => { p.pos.set(s.x, R.y + s.dy, Z + (s.i ? 0.3 : 0)); p.yaw = PI + clamp(-s.vx * 0.09, -0.8, 0.8) + s.spin; p.vel.set(s.vx, s.vy + 4, 0); if (s.i && p.input.abilityDown) (p.aim ??= V()).set(s.x, R.y + s.dy + 6, Z); else if (s.i) p.aim = null; });
  const cam = { x: 0, y: 0 };
  function begin() {
    Object.assign(R, { on: true, y: Y0 - 2, v: 3, t: 0, burns: 0, bonks: 0, done: false }); q.forEach((s, i) => Object.assign(s, { x: clamp(players[i].pos.x, -5, 5), dy: 0, vx: 0, vy: 0, stun: 0, spin: 0, inv: 1.5 })); soot.forEach((s) => Object.assign(s, { k: 1, vx: 0, vy: 0 })); coal.forEach((c) => (c.on = false)); R.flaps.forEach((f) => Object.assign(f, { open: 0, ok: false, told: false, wait: 0, said: [-9, -9] }));
    game.checkpoints.forEach((c) => (c.killY = -999)); players.forEach((p, i) => { if (!p.alive) p.reset(game.spawnPoint(p.id)); p.stopTool(); p.gliding = null; p.rider = riders[i]; p.pose(i ? 'swim' : 'glide'); }); tools.muteFan = true; for (const m of [...fires, sparks, heat, trail, coalM, sootM, ...R.brick]) m.visible = true; R.flaps.forEach((f) => f.g.forEach((o) => (o.visible = true)));
    cam.x = 0; cam.y = R.y; K.storm?.volume?.(0.7); game.audio.intensity?.(1);
    game.shareView({ yaw: PI, update(c, dt) {
      const mx = (q[0].x + q[1].x) / 2, lead = clamp(R.t - 0.4, 0, 1); cam.x = damp(cam.x, mx * 0.42, 3, dt); cam.y = R.y; c.position.set(cam.x, cam.y + lerp(1, 0.4, lead), 11.8); c.up.set(Math.sin(cam.x * 0.02), 1, 0); c.lookAt(cam.x * 0.8, cam.y + lerp(1.5, 4, lead), -3); c.fov = damp(c.fov, 54 + clamp((R.v - 8) * 1.3, 0, 8), 3, dt || 1); c.userData.focus = 14; } });
  }
  function hide() { for (const m of [...fires, sparks, heat, trail, coalM, sootM, ...walls, ...R.brick]) m.visible = false; R.flaps.forEach((f) => f.g.forEach((o) => (o.visible = false))); if (jet) jet.visible = false; }
  function end() { if (!R.on) return; R.on = false; hide(); tools.muteFan = false; tools.forceOpen = undefined; players.forEach((p) => { p.rider = null; p.pose(null); p.aim = null; p.avatar.root.rotation.z = 0; p.vel.set(0, 0, 0); }); K.storm?.volume?.(0.16); game.checkpoints.forEach((c) => (c.killY = c.pos.y - 9)); }
  R.stop = () => { end(); if (game.shared) game.shareView(null); };
  R.skip = () => { R.y = Y1 - 6; };
  game.on('shout', (p) => { if (!R.on) return; const f = R.flaps.find((o) => !o.ok && o.y > R.y - 3 && o.y < R.y + 26); if (f) { f.said[p.id] = R.t; FX('shockwave', V(p.pos.x, p.pos.y + 1.4, Z), 3, p.id ? '#58c8bc' : '#ff9a4c'); if (Math.abs(f.said[0] - f.said[1]) < 2.2) openFlap(f); else say(p.kind, p.id ? '一起喊。单人无效。' : '你也喊啊！'); } });
  function openFlap(f, forced) { f.ok = true; sfx('gateClang', V(0, f.y, 0)); sfx('clang', V(0, f.y, 0), 1, 0.6); FX('sparks', V(0, f.y, 0), null, 40); game.shake(forced ? 0.5 : 0.35); K.buzz(150); if (!forced) { sfx('win', V(0, f.y, 0), 0.3, 1.2); R.sync = (R.sync ?? 0) + 1; } }

  function hurt(s, dmg, why) { const p = players[s.i]; if (s.inv > 0 || !p.alive) return; s.inv = 1.1; if (dmg && p.hp > 1) p.hurt(1); else { game.audio.sfx('hurt', { pos: p.pos, volume: 0.6 }); K.buzz(120, s.i); } game.shake(0.3); if (why === 'fire') { R.burns++; if (R.burns === 1) say(p.kind, s.i ? '漆面温度：不建议。' : '尾巴！我的尾巴！'); } }
  // ---------- 一帧 ----------
  function step(dt) {
    R.t += dt; const k = clamp((R.y - Y0) / LEN, 0, 1), block = R.flaps.find((f) => f.open < 0.5 && f.y - 1.6 > R.y - 6 && f.y - 6.2 < R.y); let want = R.t < 1 ? 4 : lerp(8.6, 11.6, k);
    if (block && !block.ok) { want = clamp((block.y - 6.3 - R.y) * 3, 0, 10); block.wait += dt; if (block.wait > 2.8) { openFlap(block, true); q.forEach((s) => hurt(s, 1, 'fire')); } } else if (block) want = Math.min(want, 5);
    R.v += (want - R.v) * Math.min(1, dt * (want < R.v ? 6 : 2.2)); R.y += R.v * dt; const fireDy = -6.6 + Math.sin(R.t * 1.7) * 0.4 + (block && !block.ok ? Math.min(2.2, block.wait) : 0);
    for (const f of R.flaps) { if (f.ok) f.open = Math.min(1, f.open + dt * 3.2); const a = f.open * f.open * 1.45; f.g[0].rotation.z = a; f.g[1].rotation.z = -a; if (!f.told && f.y - R.y < 24 && f.y > R.y) { f.told = true; game.objective('前面有风门：两个人一起按“喊”！'); if (f === R.flaps[0]) say('bubu', '前面关着！一起喊！'); } if (f.told && f.ok && !f.done) { f.done = true; game.objective(GOAL); } }

    for (const s of q) {
      const p = players[s.i], inp = p.input; s.inv -= dt; s.stun -= dt; s.hop -= dt; if (!p.alive) { const m = q[1 - s.i]; s.x = m.x; s.dy = Math.max(0, m.dy); s.vx = s.vy = 0; s.inv = 1.6; continue; }
      const free = s.stun <= 0 && !game.cut, ax = free ? inp.x * 9.4 : 0, use = free && inp.abilityDown; s.vx += (ax - s.vx) * Math.min(1, dt * (Math.abs(ax) > 0.1 ? 8 : 5)); let vy = (use ? 2.3 : -1.7) - (free ? inp.y : 0) * 2.6; if (s.stun > 0) vy = -4.2; if (s.dy > 5.4) vy = Math.min(vy, (5.4 - s.dy) * 4); if (s.dy < -3.4 && s.stun <= 0) vy = Math.max(vy, (-3.4 - s.dy) * 1.6); s.vy += (vy - s.vy) * Math.min(1, dt * 5);
      if (free && inp.jump && s.hop <= 0) { s.hop = 0.75; s.vy += 8.5; p.avatar.jump(true); sfx('doubleJump', p.pos); FX('steam', p.pos, 0.8); } if (free && inp.dash && s.hop <= 0.3) { s.hop = 0.75; s.vx = (Math.abs(inp.x) > 0.2 ? Math.sign(inp.x) : Math.sign(-s.x) || 1) * 19; sfx('dash', p.pos); FX('dash', p.pos, V(Math.sign(s.vx), 0, 0)); K.buzz(25, s.i); }
      s.x += s.vx * dt; s.dy += s.vy * dt; if (Math.abs(s.x) > W - 0.7) { s.x = Math.sign(s.x) * (W - 0.7); s.vx *= -0.3; }
      // 砖沿：从上面压下来就往近的一边滑出去
      const top = R.y + s.dy + 1.25, foot = R.y + s.dy; for (const o of obs) { if (o.y > top || o.y + o.h < foot) continue; const inL = s.x + 0.45 - o.x0, inR = o.x1 - (s.x - 0.45); if (inL <= 0 || inR <= 0) continue;
        if (Math.min(inL, inR) < 0.55 && s.y0 !== undefined) { s.x += inL < inR ? -inL : inR; s.vx *= 0.2; continue; }
        if (o.y > foot + 0.35) { s.dy = o.y - 1.26 - R.y; s.vy = -R.v * 0.6; const goL = o.x0 <= -W ? false : o.x1 >= W ? true : inL < inR; s.vx = damp(s.vx, (goL ? -1 : 1) * 10.5, 9, dt); if (!(s.pin > R.t - 0.3)) { R.bonks++; sfx('land', p.pos, 0.9, 0.7); sfx('clang', p.pos, s.i ? 0.7 : 0.25, 0.8); FX('dust', V(s.x, o.y, Z), 2); game.shake(0.22); K.buzz(90, s.i); p.avatar.land(1); } s.pin = R.t; }
        else { s.dy = o.y + o.h - R.y + 0.02; s.vy = Math.max(0, s.vy); } }
      s.y0 = foot;
      // 煤灰团
      for (const c of soot) { if (c.k < 0.6 || Math.abs(c.y - foot - 0.6) > 1.7 || Math.abs(c.x - s.x) > 1.6) continue; c.k = 0.55; c.vy = 5; s.stun = Math.max(s.stun, 0.5); s.vy = -5; sfx('land', p.pos, 0.6, 1.3); for (let i = 0; i < 3; i++) FX('smoke', V(c.x, c.y, Z + 1)); K.buzz(80, s.i); if (!R.sootTold) { R.sootTold = 1; say('bubu', '煤灰！铁铁，朝上吹！'); } }
      if (s.dy < fireDy + 1.3) { hurt(s, 1, 'fire'); s.vy = 10.5; s.stun = 0; s.dy = Math.max(s.dy, fireDy + 1.2); FX('sparks', p.pos, null, 16); }
      s.roll = damp(s.roll, clamp(-s.vx * 0.06, -0.55, 0.55) + (s.stun > 0 ? Math.sin(R.t * 30) * 0.3 : 0), 9, dt); p.avatar.root.rotation.z = s.roll;
    }
    // 两人别叠在一起
    { const [a, b] = q, dx = b.x - a.x, dy = b.dy - a.dy; if (Math.abs(dx) < 1.1 && Math.abs(dy) < 1.2) { const e = (1.1 - Math.abs(dx)) * (Math.sign(dx) || 1) * 4 * dt; a.x -= e; b.x += e; } }
    // 风扇朝上吹：清出一条路
    const T = q[1], tp = players[1], blow = tp.alive && T.stun <= 0 && tp.input.abilityDown; if (jet) { jet.visible = blow; if (blow) jet.set(V(T.x, R.y + T.dy + 1.2, Z + 0.4), V(T.vx * 0.02, 1, 0).normalize(), 10, 1); }
    if (blow) for (const c of soot) { const dy = c.y - R.y - T.dy; if (dy > -1 && dy < 11.5 && Math.abs(c.x - T.x) < 2.3 + dy * 0.12) { c.k -= dt * 3.4; c.vy += 26 * dt; c.vx += (Math.sign(c.x - T.x) || 1) * 16 * dt; if (Math.random() < dt * 6) FX('smoke', V(c.x, c.y, Z)); } }
    for (const c of soot) if (c.k < 1) { c.k -= dt * 0.5; c.x += c.vx * dt; c.y += c.vy * dt; }
    // 火炭：从上面掉下来，伞能弹开
    const inCoal = COAL.some(([a, b]) => R.y - Y0 > a - 8 && R.y - Y0 < b); if (inCoal && (coalT -= dt) < 0) { coalT = 0.62; const c = coal.find((o) => !o.on); if (c) { const aim = q[Math.random() < 0.5 ? 0 : 1]; Object.assign(c, { on: true, x: clamp(aim.x + (Math.random() - 0.5) * 5, -7.6, 7.6), y: R.y + 17, v: -3.5, vx: 0, r: Math.random() * 6 }); } if (!R.coalTold) { R.coalTold = 1; say('bubu', '掉火炭了！躲我伞底下！'); } }
    const B = q[0], umb = bubu.alive && B.stun <= 0 && bubu.input.abilityDown;
    for (const c of coal) { if (!c.on) continue; c.y += c.v * dt; c.x += c.vx * dt; c.r += dt * 5; if (c.y < R.y - 9) { c.on = false; continue; } if (Math.random() < dt * 20) FX('sparks', V(c.x, c.y, Z), V(0, 1, 0), 2);
      if (umb && !c.vx && c.y < R.y + B.dy + 2.6 && c.y > R.y + B.dy + 1 && Math.abs(c.x - B.x) < 1.8) { c.vx = (Math.sign(c.x - B.x) || 1) * 9; c.v = 6; sfx('umbrellaOpen', bubu.pos, 0.6, 1.5); FX('sparks', V(c.x, c.y, Z), null, 18); K.buzz(40, 0); R.blocks = (R.blocks ?? 0) + 1; continue; }
      if (!c.vx) for (const s of q) if (Math.abs(c.x - s.x) < 0.95 && Math.abs(c.y - R.y - s.dy - 0.7) < 1) { c.on = false; hurt(s, 1, 'coal'); s.vy = -5; FX('sparks', V(c.x, c.y, Z), null, 24); } }
    draw(dt, fireDy);
  }
  const d = new THREE.Object3D(), GOAL = '推摇杆躲开砖沿　布布撑伞挡火炭，铁铁朝上吹开煤灰';
  function draw(dt, fireDy) {
    const base = Math.floor((R.y - 14) / 16) * 16; walls.forEach((g, i) => { g.position.y = base + i * 16; g.visible = g.position.y + 16 <= Y1 + 1 && g.position.y >= 79; });
    fires[0].position.set(0, R.y + fireDy - 3.4, Z + 2.2); fires[1].position.set(0, R.y + fireDy - 2.2, Z - 2.6); uF.uA.value = damp(uF.uA.value, 1.5, 2, dt); sparks.position.set(0, R.y - 11, Z); heat.position.set(0, R.y + 4, Z); heat.visible = false; sparks.userData.u.uP.value = 1;
    soot.forEach((c, i) => { const k = clamp(c.k * 1.6, 0, 1); d.position.set(c.x, c.y, Z); d.rotation.set(i, i * 2 + R.t * (1 - k) * 4, 0); d.scale.setScalar(k); d.updateMatrix(); sootM.setMatrixAt(i, d.matrix); }); sootM.instanceMatrix.needsUpdate = true;
    coal.forEach((c, i) => { d.position.set(c.x, c.on ? c.y : -500, Z); d.rotation.set(c.r, c.r * 0.7, 0); d.scale.setScalar(1.35); d.updateMatrix(); coalM.setMatrixAt(i, d.matrix); }); coalM.instanceMatrix.needsUpdate = true; d.scale.setScalar(1);
    const rr = rng(23); for (let i = 0; i < 90; i++) { const k = (rr() + R.t * (0.35 + rr() * 0.3)) % 1, x = rr(-W, W); trail.set(i, x + Math.sin(R.t + i) * 0.5, R.y + fireDy - 3 + k * 7.5, Z + rr(-2, 2), 1 + k * 1.8, 0.42 * Math.sin(k * PI), i); } trail.done();
    const [LF, LF2] = K.lamps.slice(1, 3); LF.position.set(-4, R.y + fireDy + 1.5, 2.5); LF2.position.set(4.5, R.y + fireDy + 2, 2); LF.intensity = 250 * (1 + Math.sin(R.t * 21) * 0.12); LF2.intensity = 210 * (1 + Math.sin(R.t * 17 + 1) * 0.12);
    if (Math.random() < dt * 9) game.vibrate(Math.random() < 0.5 ? 0 : 1, 16); if (Math.random() < dt * 3) game.shake(0.12);
  }
  R.run = function* () {
    begin(); sfx('explosion', V(0, Y0, 0)); sfx('whoosh', V(0, Y0, 0)); game.shake(0.9); K.buzz(300); game.objective(GOAL); K.S.step = 'ride'; say('bubu', '啊啊啊啊——往上！往上！'); let tip = 0;
    while (R.y < Y1) { const dt = yield; if (game.cut) continue; step(dt); if (tip === 0 && R.y > Y1 - 95) { tip = 1; say('tietie', '看见天了。请收好你的伞。'); } }
    sfx('explosion', V(0, R.y, 0), 1, 1.2); game.shake(1); K.buzz(400); end(); if (!game.fastCut) { players.forEach((p) => p.lock(true)); } game.shareView(null);
  };
  R.update = (dt) => { if (!R.on) return; if (R.y > Y1 - 60) K.lamps[0].intensity = 0; void dt; };
  R.q = q; R.obs = obs; R.soot = soot; R.coal = coal; return R;
}
