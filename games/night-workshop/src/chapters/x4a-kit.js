// 第四章三个新关卡（x4a x4b x4c）共用的底子：搭景、三分、标签、水里捞人、湿痕网格、灯光、调试骨架
import * as THREE from 'three';
import { V, PI, TAU, clamp, lerp, damp, smooth, rnd, reseed, mtx, Bag, rbox, cyl, lathe, canvasTex, HAND, kitchenMats, TOMATO_SVG, makeTomato, makeLabel } from './ch4-kit.js';
import { makeWater } from './ch4-water.js';
import { createTools } from './ch4-tools.js';
import { createFlow } from './x-kit.js';
export * from './ch4-kit.js';
export { makeWater, grid, waveAt } from './ch4-water.js';

// 贴到镜头跟前的大件（杯子、管子、纸盒）用网点淡掉，两个分屏各算各的
export function nearFade(m, a = 2.4, b = 6) {
  if (m.userData.nf) return m; m.userData.nf = true; const old = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m), ok = key ? key() : '';
  m.onBeforeCompile = (s, r) => { old?.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n{ float nd = length( vViewPosition ); if( nd < ${b.toFixed(1)} && fract( 52.9829 * fract( dot( gl_FragCoord.xy, vec2( .06711, .00584 ) ) ) ) > smoothstep( ${a.toFixed(1)}, ${b.toFixed(1)}, nd ) ) discard; }`); };
  m.customProgramCacheKey = () => ok + 'nf' + a + b; return m;
}

export function createKit(game, S, { seed = 21, bubbles = 3 } = {}) {
  reseed(seed);
  const { scene, world, stage, fx, audio, mats, players } = game, [B, T] = players;
  players.forEach((p) => p.avatar.root.scale.setScalar(1));
  const K = kitchenMats(mats), M = (n, o) => mats.get(n, o), F = createFlow(game), tools = createTools(game, K); tools.max = bubbles;
  const sfx = (n, pos, o = {}) => audio.sfx(n, { pos, ...o });
  const X = { game, scene, world, stage, fx, audio, mats, players, B, T, K, M, F, tools, sfx, S };

  // ── 搭景 ──
  const bags = [];
  X.section = (z0, z1, far = 74) => { const g = F.section(z0, z1, far), b = new Bag(g, mats); b.group = g; bags.push(b); return b; };
  X.shell = (parent) => { const b = new Bag(parent.group ?? parent, mats); b.noShadow = true; bags.push(b); return b; }; // 外壳：不投影，免得把主光挡死
  X.flush = () => { for (const b of bags) b.flush(!b.noShadow); };
  const data = (o) => ({ surface: o.s ?? 'metal', noCam: !!o.noCam, noJet: !!o.noJet, noBubble: !!o.noBubble, noRay: !!o.noRay, ...o.data });
  X.hit = (pos, size, o = {}) => world.addBox({ pos, size, rot: o.rot, moving: o.moving, oneWay: o.oneWay, bounce: o.bounce, data: data(o) });
  X.drum = (pos, radius, height, o = {}) => world.addCylinder({ pos, radius, height, rot: o.rot, moving: o.moving, oneWay: o.oneWay, bounce: o.bounce, data: data(o) });
  X.slab = (b, m, pos, size, o = {}) => { b.add(m, rbox(...size, o.r ?? 0.12, o.r > 0.2 ? 3 : 1), pos, o.rot, 1, o.uv ?? 0.12, o.turn); return X.hit(pos, size, o); };
  X.rig = (build, parent = scene, shadow = true) => { const g = new THREE.Group(), b = new Bag(g, mats); build(b, g); b.flush(shadow); (parent.group ?? parent).add(g); return g; };
  X.inst = (parent, geo, mat, items, shadow = true) => { const m = new THREE.InstancedMesh(geo, mat, items.length); items.forEach((it, i) => m.setMatrixAt(i, mtx(...it))); m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); (parent.group ?? parent).add(m); return m; };
  X.mesh = (geo, mat, pos, parent = scene, shadow = true) => { const m = new THREE.Mesh(geo, typeof mat === 'string' ? M(mat) : mat); if (pos) m.position.set(...pos); m.castShadow = shadow; m.receiveShadow = true; (parent.group ?? parent).add(m); return m; };
  X.model = (name, pos, ry = 0, s = 1, parent = scene, fb) => { const r = game.prop(name, { pos, rot: [0, ry, 0], scale: s, collider: 'none', fallback: fb && (() => { const g = new THREE.Group(), q = new Bag(g, mats); fb(q); return q.flush(); }) }); (parent.group ?? parent).add(r.mesh); return r; };
  // 牌子：手写字
  X.board = (text, w, h, { bg = '#efe4c8', fg = '#7a2418', px = 128, size = 0.62, edge = fg, font = HAND, rough = 0.6, lines } = {}) => {
    const W = Math.round(w * px), H = Math.round(h * px), rows = lines ?? [text];
    const map = canvasTex(W, H, (g) => { g.fillStyle = bg; g.fillRect(0, 0, W, H); if (edge) { g.strokeStyle = edge; g.lineWidth = H * 0.045; g.strokeRect(H * 0.06, H * 0.06, W - H * 0.12, H - H * 0.12); } g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; rows.forEach((t, i) => { let fs = H * size / rows.length; g.font = `700 ${fs}px ${font}`; const m = g.measureText(t).width; if (m > W * 0.88) { fs *= W * 0.88 / m; g.font = `700 ${fs}px ${font}`; } g.fillText(t, W / 2, H * (i + 0.5) / rows.length + H * 0.02); }); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, roughness: rough, side: THREE.DoubleSide })); m.receiveShadow = true; return m;
  };
  // 浮在机关上方的计数：小纸牌，永远朝镜头
  X.counter = (h = 0.9) => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 112; const g = c.getContext('2d'), map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false })); sp.scale.set(h * 256 / 112, h, 1); sp.renderOrder = 6; scene.add(sp); sp.visible = false; let last = '';
    return { sprite: sp, set(text, k = 0, ok = false) { const key = text + ok + Math.round(k * 20); if (key === last) return; last = key; g.clearRect(0, 0, 256, 112); g.fillStyle = 'rgba(28,18,10,.86)'; g.beginPath(); g.roundRect(4, 4, 248, 104, 18); g.fill(); g.fillStyle = ok ? '#7fd06a' : '#e2a92a'; g.beginPath(); g.roundRect(14, 84, 228 * clamp(k, 0.02, 1), 12, 6); g.fill(); g.fillStyle = '#fff3d8'; g.font = `700 54px ${HAND}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 46); map.needsUpdate = true; } };
  };
  // 一道斜光：加法混合的薄片
  X.shaft = (parent, pos, rot, w, len, color = '#ffdca0', k = 0.32) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, len), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color) }, k: { value: k }, uT: { value: 0 } },
      vertexShader: 'varying vec2 u; varying float vD; void main(){ u = uv; vec4 p = modelViewMatrix * vec4( position, 1. ); vD = -p.z; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform vec3 c; uniform float k, uT; varying vec2 u; varying float vD; void main(){ float e = smoothstep( 0., .35, u.x ) * smoothstep( 1., .65, u.x ), f = smoothstep( 0., .25, u.y ) * ( .35 + .65 * u.y ); e *= .8 + .2 * sin( u.x * 31. + uT * .3 ) * sin( u.x * 17. - uT * .2 ); gl_FragColor = vec4( c * k * e * f * smoothstep( 1.5, 9., vD ), 1. ); }' }));
    m.position.set(...pos); m.rotation.set(...rot); m.renderOrder = 5; (parent.group ?? parent).add(m); shafts.push(m); return m;
  };
  const shafts = [];

  // ── 能浮能涟漪的水面 ──
  X.pools = [];
  X.pool = (o, x0, x1, z0, z1, y, parent = scene) => { const w = makeWater({ rect: [x0, x1, z0, z1], ...o }); const e = { w, x0, x1, z0, z1, y: typeof y === 'function' ? y : () => y }; tools.waters.push(e); X.pools.push(e); (parent.group ?? parent).add(w.mesh); return e; };

  // ── 说话 ──
  game.speaker('tomato', { name: '三分', svg: TOMATO_SVG, voice: 'clock', pitch: 1.75 });
  const tom = X.tom = makeTomato(mats, K); scene.add(tom.group); let spots = [], tomI = -2;
  X.tomSpots = (list) => { spots = list; };
  X.say = (who, text, sec) => { if (who === 'tomato') tom.talk(sec ?? 2.4); return game.say(who, text, sec); };
  X.tomFree = false; // 为真时由关卡自己摆放
  X.tomLines = ['我不防水！', '你再喷我提前响！', '……有点舒服。别停。', '好了好了，时间到！'];
  { let cd = 0, n = 0; const p = V(); tools.wet({ pos: () => p.copy(tom.group.position).setY(tom.group.position.y + 0.9), r: 0.95, aim: 0.25, range: 6, on: () => !X.tomFree, hit: () => { if (game.time < cd) return; tom.hop(); cd = game.time + 4; if (n % 4 === 1) { tom.ring(1.1); sfx('timerRing', tom.group.position); } X.say('tomato', X.tomLines[n++ % X.tomLines.length], 1.8); } }); }

  // ── 标签 ──
  const label = makeLabel(mats); scene.add(label.group);
  const lab = X.lab = { g: label.group, pos: V(0, 1.2, 0), want: V(0, 1.2, 0), rate: 1.8, free: true, spin: 0, sway: 1 };

  // ── 湿痕 / 冰面：一张贴着地面的网格，0..1，给画面当贴图，也给玩法查询 ──
  X.mask = ({ x0, x1, z0, z1, cell = 0.4 }) => {
    const nx = Math.ceil((x1 - x0) / cell), nz = Math.ceil((z1 - z0) / cell), a = new Float32Array(nx * nz), px = new Uint8Array(nx * nz);
    const tex = new THREE.DataTexture(px, nx, nz, THREE.RedFormat); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
    const m = { nx, nz, cell, a, tex, x0, z0, rect: new THREE.Vector4(x0, z0, nx * cell, nz * cell), dirty: false, live: 0,
      paint(x, z, r, k = 1) { const i0 = Math.max(0, Math.floor((x - r - x0) / cell)), i1 = Math.min(nx - 1, Math.ceil((x + r - x0) / cell)), j0 = Math.max(0, Math.floor((z - r - z0) / cell)), j1 = Math.min(nz - 1, Math.ceil((z + r - z0) / cell));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(x0 + (i + 0.5) * cell - x, z0 + (j + 0.5) * cell - z); if (d < r) { const v = k * clamp((r - d) / (cell * 1.4), 0, 1), q = j * nx + i; if (v > a[q]) a[q] = v; } } m.dirty = true; m.live = 1; },
      at(x, z) { const i = Math.floor((x - x0) / cell), j = Math.floor((z - z0) / cell); return i < 0 || j < 0 || i >= nx || j >= nz ? 0 : a[j * nx + i]; },
      decay(q) { if (!m.live) return; let on = 0; for (let i = 0; i < a.length; i++) if (a[i] > 0) { a[i] = Math.max(0, a[i] - q); if (a[i] > 0) on = 1; } m.live = on; m.dirty = true; },
      upload() { if (!m.dirty) return; m.dirty = false; for (let i = 0; i < a.length; i++) px[i] = a[i] * 255; tex.needsUpdate = true; },
      clear() { a.fill(0); m.dirty = true; m.live = 0; } };
    return m;
  };

  // ── 捞人：泡在水里太久，冒个大泡泡托回 to ──
  const wetT = [0, 0];
  X.rescue = (p, to) => {
    const from = p.pos.clone(), get = typeof to === 'function' ? to : () => to; let k = 0, dst = get(); // to 可以是函数：落点会动（托盘）时每帧重算
    const b = tools.spawn(from.clone().setY(from.y + 0.6), V(), { r: 1.05, life: 20, arena: (q) => q.vel.set(0, 0, 0) });
    p.stopTool(); sfx('bubble', from, { pitch: 0.6 }); game.vibrate(p.id, 60); tools.splash(from, 0.6);
    p.rider = (q, dt) => {
      dst = get(); k = Math.min(1, k + dt / 1.5); const up = Math.sin(Math.min(1, k * 1.6) * PI / 2), go = clamp((k - 0.35) / 0.65, 0, 1), e = go * go * (3 - 2 * go);
      q.pos.set(lerp(from.x, dst.x, e), lerp(from.y, Math.max(from.y, dst.y) + 1.6, up) - (k > 0.62 ? (k - 0.62) / 0.38 * 1.6 : 0), lerp(from.z, dst.z, e)); q.vel.set(0, 0, 0); b.pos.copy(q.pos).y += 0.62;
      if (k >= 1) { q.rider = null; q.vel.set(0, 2, 0); if (!b.dead) tools.pop(b, 'gone'); }
    };
  };
  X.watchWet = (dt, limit, to) => players.forEach((p, i) => {
    if (!p.alive || p.rider || p.locked || game.cut) wetT[i] = 0; else wetT[i] = p.water ? wetT[i] + dt : p.grounded ? 0 : wetT[i];
    if (wetT[i] > limit(p)) { wetT[i] = 0; X.rescue(p, to(p)); }
  });

  // 站稳的落脚点：往脚下那块的里头挪一点，免得捞回来又滑下去
  X.solid = (p) => { const b = p.ground?.aabb, v = p.pos.clone(); if (!b) return v; const mid = (x, a, c) => (c - a < 2.4 ? (a + c) / 2 : clamp(x, a + 1.2, c - 1.2)); v.x = mid(v.x, b.min.x, b.max.x); v.z = mid(v.z, b.min.z, b.max.z); return v; };

  // ── 水枪落点：这一帧水打在哪儿；正在推泡泡时返回 null ──
  X.jetAt = () => { if (!T.toolOn || T.rider || !T.alive) return null; const q = tools.jetTo; for (const b of tools.bubbles) if (!b.dead && b.pos.distanceTo(q) < 0.5) return null; return q; };

  // ── 检查点 ──
  X.cp = (pos, spawns, killY) => game.checkpoint({ pos, radius: 0, spawns, killY });
  X.at = (i) => game.checkpointIndex === i;
  X.near = (z, r = 40) => !!(players.some((p) => Math.abs(p.pos.z - z) < r) || (game.cut && Math.abs(game.cut.camera.position.z - z) < r));
  X.inBox = (p, x0, x1, z0, z1, y0 = -1e9, y1 = 1e9) => p.pos.x > x0 && p.pos.x < x1 && p.pos.z > z0 && p.pos.z < z1 && p.pos.y > y0 && p.pos.y < y1;
  X.goto = (setup, objs) => (i) => { tools.clear(); S.warped = true; players.forEach((p) => { p.stopTool(); p.rider = null; p.slow = 1; }); game.shareView(null); setup(i); game.checkpointIndex = i; players.forEach((p) => p.reset(game.spawnPoint(p.id))); if (objs) F.wait(0.35).then(() => game.objective(objs[i])); };

  // 每帧：工具、水面、三分、标签、斜光
  X.update = (dt, t) => {
    tools.update(dt, t); for (const e of X.pools) e.w.tick(t); for (const s of shafts) s.material.uniforms.uT.value = t;
    if (!X.tomFree && spots.length) { const i = clamp(game.checkpointIndex, 0, spots.length - 1); if (i !== tomI) { if (tomI >= 0) fx.poof?.(tom.group.position); tomI = i; const s = spots[i]; tom.group.position.set(s[0], s[1], s[2]); tom.group.rotation.set(0, s[3] ?? 0, 0); tom.group.scale.setScalar(1); } }
    tom.update(dt);
    if (lab.free) lab.pos.lerp(lab.want, 1 - Math.exp(-dt * lab.rate));
    lab.g.position.copy(lab.pos); if (lab.sway) lab.g.rotation.set(0.75 + Math.sin(t * 1.9) * 0.22 * lab.sway, lab.spin ? lab.g.rotation.y + lab.spin * dt : 0.35 + Math.sin(t * 0.8) * 0.4 * lab.sway, Math.sin(t * 1.5) * 0.24 * lab.sway);
  };
  return X;
}
