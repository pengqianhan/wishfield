// 第五章加长关共用：纸张工具、旁白、台词排队、剪刀、手电、弹起的立体件、书壳和房间。手感数值和 ch5 一致。
import * as THREE from 'three';
import { Atlas, createPaper, Kit, INK, rnd, reseed, shade, smooth, oval, rect, line, wash, scribble, patch, text } from './ch5-paper.js';

const PI = Math.PI;
const { clamp, lerp, damp } = THREE.MathUtils;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const ease = (t) => t * t * (3 - 2 * t);
export const spring = (t) => (t <= 0 ? 0 : t > 1.5 ? 1 : 1 - Math.exp(-5.2 * t) * Math.cos(10.5 * t));
export const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const mixC = (() => { const a = new THREE.Color(), b = new THREE.Color(); return (x, y, t) => '#' + a.set(x).lerp(b.set(y), clamp(t, 0, 1)).getHexString(); })();
export const blot = (x, z) => Math.sin(x * 0.31 + z * 0.17) * 0.5 + Math.sin(x * 0.13 - z * 0.29 + 2) * 0.35 + Math.sin(x * 0.7 + z * 0.55) * 0.15;
export const fillAll = (g, b, c) => { g.fillStyle = c; g.fillRect(b[0] - 1, b[1] - 1, b[2] - b[0] + 2, b[3] - b[1] + 2); };

export const BOOK_SVG = `<svg viewBox="0 0 64 64"><path d="M6 14 Q19 8 32 15 Q45 8 58 14 L58 52 Q45 46 32 53 Q19 46 6 52Z" fill="#f3e8cc" stroke="#6b4426" stroke-width="2.5"/><path d="M32 15V53" stroke="#b99a6b" stroke-width="2"/><path d="M11 20q8-3 16 0M37 20q8-3 16 0" stroke="#c9b48a" stroke-width="1.6" fill="none"/><circle class="nw-eye" cx="21" cy="29" r="4" fill="#3b2a26"/><circle class="nw-eye" cx="43" cy="29" r="4" fill="#3b2a26"/><path d="M14 23q6-4 12 0M38 23q6-4 12 0" stroke="#3b2a26" stroke-width="2.4" fill="none" stroke-linecap="round"/><ellipse class="nw-mouth" cx="32" cy="41" rx="7" ry="3.4" fill="#a3402e"/></svg>`;

export function createDesk(game, { atlasSize = 2048, seed = 23 } = {}) {
  reseed(seed);
  const { scene, world, stage, fx, audio, mats, players, assets } = game, [bubu, tietie] = players;
  const atlas = new Atlas(atlasSize), paper = createPaper(atlas), kit = () => new Kit(paper);
  const _a = V(), _b = V(), _c = V();
  const sfx = (n, pos, o = {}) => audio.sfx(n, { pos, ...o });
  game.speaker('book', { name: '旁白', svg: BOOK_SVG, voice: 'clock', pitch: 1.28 });
  const D = { atlas, paper, kit, sfx, said: [] };

  // ───── 台词：一句说完再说下一句 ─────
  const lines = []; let speaking = null;
  const pump = () => { if (speaking || !lines.length || game.finished) return; const l = lines.shift(), k = (speaking = {}), done = () => { if (speaking === k) { speaking = null; pump(); } }; Promise.resolve(game.say(...l)).then(done, done); };
  D.say = (who, t, sec) => { D.said.push([who, t]); if (lines.length < 4) lines.push([who, t, sec]); pump(); };
  D.hush = () => { lines.length = 0; speaking = null; game.ui.clearSay?.(); };

  // ───── 碰撞 ─────
  D.solid = (pos, size, o = {}) => world.addBox({ pos, size, ...o, data: { surface: 'paper', noCam: !!o.noCam, ...o.data } });
  D.drum = (pos, radius, height, o = {}) => world.addCylinder({ pos, radius, height, ...o, data: { surface: 'paper', noCam: !!o.noCam, ...o.data } });

  // ───── 画 ─────
  D.signArt = (w, h, paint, col = '#f2e3bd', ppu = 62) => { const p = rect(-w / 2, 0, w / 2, h, 0.07); return atlas.art(p, ppu, (g, b) => { fillAll(g, b, col); wash(g, rect(...b), col, 0.7); paint(g, b); line(g, p, INK, 0.035, true); }); };
  D.stripArt = (w, h, bumps, col, { ppu = 24, low = 0, line2, extra, step = 1.2 } = {}) => {
    const p = [[-w / 2, -low], [w / 2, -low]], n = Math.round(w * step); for (let i = 0; i <= n; i++) { const x = w / 2 - (i / n) * w; p.push([x, h * bumps(x) + rnd(-0.03, 0.03)]); }
    return atlas.art(p, ppu, (g, b) => { fillAll(g, b, col); for (let x = b[0]; x < b[2]; x += h * 1.6) wash(g, rect(x, b[1], x + h * 1.9, b[3]), col, 0.8); scribble(g, rect(...b), shade(col, -0.18), { gap: 0.3, w: 0.2, a: 0.45, angle: 0.5 }); extra?.(g, b); line(g, p.slice(2), line2 ?? shade(col, -0.5), 0.09); });
  };
  let edges = null;
  const edgesArt = () => (edges ??= atlas.art(rect(0, 0, 8, 1.6), 48, (g, b) => { fillAll(g, b, '#eadcbb'); for (let y = 0; y < 1.6; y += 0.045) { g.strokeStyle = `rgba(110,78,44,${rnd(0.12, 0.5)})`; g.lineWidth = rnd(0.008, 0.022); g.beginPath(); g.moveTo(0, y); g.lineTo(4, y + rnd(-0.012, 0.012)); g.lineTo(8, y); g.stroke(); } }));
  // 一块能走的厚纸：顶面按 paint(x,z) 上色，侧面是书页边
  D.slab = (k, x0, x1, za, zb, paint, { H = 5, y = 0, wax = 0.3, cell = 1.1, solid = true } = {}) => {
    const w = x1 - x0, d = za - zb, cx = (x0 + x1) / 2, cz = (za + zb) / 2, e = edgesArt();
    const top = new THREE.PlaneGeometry(w, d, Math.ceil(w / cell), Math.ceil(d / cell)); top.rotateX(-PI / 2);
    k.raw(top, (i, nx, ny, nz, x, _y, z) => [paint(x + cx, z + cz), null, wax], [cx, y, cz]);
    const side = (len, pos, ry) => k.raw(new THREE.PlaneGeometry(len, H), (i, nx, ny, nz, x, yy) => ['#fff6e2', e.uv((x / len + 0.5) * 8, (yy / H + 0.5) * 1.6), 0], pos, [0, ry, 0]);
    side(w, [cx, y - H / 2, za], 0); side(w, [cx, y - H / 2, zb], PI); side(d, [x1, y - H / 2, cz], PI / 2); side(d, [x0, y - H / 2, cz], -PI / 2);
    return solid ? D.solid([cx, y - H / 2, cz], [w, H, d]) : null;
  };

  // ───── 立体件：绕底边从平放弹起来 ─────
  const pieces = []; D.pieces = pieces;
  D.piece = (parent, k, pos, { fold = -1, axis = 'x', delay = 0, cast = true, open = true } = {}) => {
    const g = new THREE.Group(); g.position.set(...pos); g.add(k.mesh({ cast })); parent.add(g);
    const q = { g, fold, axis, t: open ? 99 : -1, delay, pop(d = 0) { if (q.t < 0) { q.t = -d; q.go = true; q.rung = false; } }, flat() { q.t = -1; q.go = false; set(q); }, up() { q.t = 99; q.go = false; set(q); } };
    pieces.push(q); set(q); return q;
  };
  function set(q) { const a = q.go || q.t >= 0 ? 1 - spring(q.t) : 1; q.g.rotation[q.axis] = q.fold * PI / 2 * a * 0.992; }

  // ───── 剪刀 ─────
  const cuts = []; D.cuts = cuts;
  D.cuttable = (o) => {
    const c = { range: 5, on: true, ...o, at: () => (typeof o.pos === 'function' ? o.pos() : o.pos), ok: () => c.on && !game.cut && (!o.can || o.can()) };
    c.cut = () => { if (!c.ok()) return false; if (c.once !== false) c.on = false; const w = c.at().clone(); sfx('cut', w); fx.paper?.(w, 12); game.vibrate(0, 35); if (c.t) c.t.enabled = c.on; c.fn(w); return true; };
    if (c.mark) c.t = game.target({ by: 'needle', kind: 'tap', pos: c.at, range: c.range, label: c.mark, canUse: c.ok, onStart: () => { snap(); c.cut(); } });
    cuts.push(c); return c;
  };
  const sciG = new THREE.Group(), blades = [-1, 1].map((e) => {
    const h = new THREE.Group(), sh = new THREE.Shape(); sh.moveTo(0, -0.03); sh.lineTo(0.05 * e, -0.02); sh.lineTo(0.035 * e, 0.3); sh.quadraticCurveTo(0, 0.4, -0.012 * e, 0.36); sh.closePath();
    const b = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.004, bevelSegments: 1 }), mats.get('steel')); b.rotation.x = PI / 2; b.position.y = e * 0.008; h.add(b);
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.024, 10, 24), mats.get('paintRed')); r.rotation.x = PI / 2; r.position.set(-e * 0.075, 0, -0.16); r.scale.y = 1.3; h.add(r);
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.03, 0.14), mats.get('paintRed')); s.position.set(-e * 0.03, 0, -0.05); s.rotation.y = -e * 0.3; h.add(s); h.traverse((m) => { m.castShadow = true; }); sciG.add(h); h.position.z = 0.2; return h;
  });
  { const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 12), mats.get('brass')); pin.position.z = 0.2; sciG.add(pin); }
  let snapT = 9, aimT = 0, teased = -99; const snap = () => { snapT = 0; };
  D.sciG = sciG; D.snap = snap;
  D.snip = (p) => {
    snap(); let best = null, bs = 9;
    for (const c of cuts) { if (!c.ok()) continue; const w = c.at(), dx = w.x - p.pos.x, dz = w.z - p.pos.z, d = Math.hypot(dx, dz), dy = Math.abs(w.y - p.pos.y - 0.7); if (d > c.range || dy > (c.tall ?? 4.6)) continue; const a = Math.abs(wrapA(Math.atan2(dx, dz) - p.yaw)); if (d > 1.4 && a > 0.62) continue; const s = d * 0.3 + a; if (s < bs) { bs = s; best = c; } }
    if (best) { p.aim = best.at().clone(); aimT = 0.3; best.cut(); return best; }
    const tip = V(p.pos.x + Math.sin(p.yaw) * 1.1, p.pos.y + 0.75, p.pos.z + Math.cos(p.yaw) * 1.1);
    p.aim = tip.clone().add(V(Math.sin(p.yaw), 0, Math.cos(p.yaw))); aimT = 0.25;
    sfx('cut', p.pos, { pitch: 1.25, volume: 0.6 }); fx.paper?.(tip, 4);
    const m = tietie; if (p === bubu && m.alive && !m.rider && !p.rider && m.pos.distanceTo(p.pos) < 2 && !m.locked) { m.launch([Math.sin(p.yaw) * 2, 5, Math.cos(p.yaw) * 2]); if (game.time - teased > 25) { teased = game.time; D.say('tietie', '说了别剪我。', 1.6); } }
    return null;
  };
  D.scissors = { label: '剪刀', model: sciG, pose: 'aim', hideLine: true, onPress: (p) => D.snip(p) };

  // ───── 手电 ─────
  const torch = { on: false, from: V(), dir: V(0, 0, -1), len: 20, half: 0.3, k: 0, cone: null, power: 480, slow: 0.5, aimed: null };
  const interests = []; D.torch = torch; D.interests = interests;   // { at(), r, ok?, any?, w8? }
  const torchG = new THREE.Group(); D.torchG = torchG;
  if (assets.has('vintage_flashlight')) { const m = assets.make('vintage_flashlight'); m.scale.multiplyScalar(0.14); const h = new THREE.Group(); h.add(m); torchG.add(h); const c = new THREE.Box3().setFromObject(m).getCenter(V()); m.position.sub(c); h.position.z = 0.2; } else {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.5, 20), mats.get('paintRed')); b.rotation.x = PI / 2; b.position.z = 0.12; const h = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.08, 0.2, 24), mats.get('steel')); h.rotation.x = PI / 2; h.position.z = 0.46; torchG.add(b, h);
  }
  const lensM = new THREE.MeshBasicMaterial({ color: '#4a4438' }), lens = new THREE.Mesh(new THREE.CircleGeometry(0.12, 24), lensM); lens.position.z = 0.64; torchG.add(lens);
  const spot = stage.addLight({ type: 'spot', pos: [0, 1, 0], color: '#fff0c8', intensity: 0, distance: 46, target: [0, 0, -8], angle: 0.34 }); D.spot = spot;
  const DOWN = V(0, -1, 0);
  const overEdge = (p) => { const { x, y } = p.input, c = game.cameraYaw(p.id), fx = Math.sin(c), fz = Math.cos(c), mx = -fz * x - fx * y, mz = fx * x - fz * y, l = Math.hypot(mx, mz); return l > 0.05 && !world.raycast(_a.set(p.pos.x + mx / l * 0.6, p.pos.y + 0.5, p.pos.z + mz / l * 0.6), DOWN, 2.3); };
  D.torchTool = {
    label: '手电', model: torchG, pose: 'aim', hideLine: true,
    onPress(p) { torch.on = true; torch.dir.set(Math.sin(p.yaw), -0.05, Math.cos(p.yaw)); sfx('flashOn', p.pos); },
    onHold(p, dt) {
      if (!torch.on) return;
      p.slow = torch.slow; if (p.grounded && !p.rider && overEdge(p)) p.slow = 0;
      const s = p.avatar.socket('tool') ?? p.avatar.socket('hand'); s ? s.getWorldPosition(torch.from) : torch.from.set(p.pos.x, p.pos.y + 0.8, p.pos.z);
      let best = null, bs = 1e9;
      for (const it of interests) {
        if (it.ok && !it.ok()) continue;
        const w = it.at(); _a.copy(w).sub(torch.from); const d = _a.length(); if (d > torch.len + it.r) continue;
        const hx = w.x - p.pos.x, hz = w.z - p.pos.z, hd = Math.hypot(hx, hz), a = Math.abs(wrapA(Math.atan2(hx, hz) - p.yaw)); if (a > (it.any ? 4 : hd < 1.8 + it.r * 0.5 ? 1.25 : 0.68)) continue;
        const sc = a + d * 0.014 + (it.any ? 0.7 : 0) + (it.w8 ?? 0); if (sc < bs) { bs = sc; best = it; }
      }
      if (best) { _b.copy(best.at()); if (Math.hypot(_b.x - p.pos.x, _b.z - p.pos.z) < 1.8) torch.from.set(p.pos.x, p.pos.y + 0.9, p.pos.z); } else _b.set(p.pos.x + Math.sin(p.yaw) * 10, p.pos.y + 0.4, p.pos.z + Math.cos(p.yaw) * 10);
      torch.aimed = best;
      _a.copy(_b).sub(torch.from).normalize(); torch.dir.lerp(_a, 1 - Math.exp(-dt * 13)).normalize();
      p.aim = (p.aim ?? V()).copy(torch.from).addScaledVector(torch.dir, 6);
    },
    onRelease(p) { if (torch.on) sfx('flashOff', p.pos); torch.on = false; torch.aimed = null; p.aim = null; p.slow = 1; },
  };
  D.lit = (pos, r = 0) => { if (!torch.on) return false; _c.copy(pos).sub(torch.from); const d = _c.length(); if (d < 0.8 + r) return true; if (d > torch.len + r) return false; return Math.acos(clamp(_c.dot(torch.dir) / d, -1, 1)) < torch.half + Math.atan(r / d); };
  D.inkMat = (o = {}) => paper.make({ transparent: true, opacity: 0, emissive: new THREE.Color('#ff5a3a'), emissiveIntensity: 0, depthWrite: false, ...o });

  // ───── 书壳、桌子、昏暗的房间 ─────
  D.room = ({ y = 0, coverW = 47, coverL = 260, tableL = 460 } = {}) => {
    const rig = new THREE.Group(); scene.add(rig);
    const add = (geo, mat, pos, rot) => { const m = new THREE.Mesh(geo, mat); m.position.set(...pos); if (rot) m.rotation.set(...rot); m.receiveShadow = true; rig.add(m); return m; };
    const cover = mats.get('fabric', { color: '#7d2f2a' }), dark = new THREE.MeshStandardMaterial({ color: '#1a1512', roughness: 1 });
    const cv = new THREE.BoxGeometry(coverW, 0.7, coverL); mats.worldUV(cv, 0.12); add(cv, cover, [0, y - 5.5, -coverL / 2 + 70]);
    const tb = new THREE.PlaneGeometry(420, tableL); mats.worldUV(tb, 0.05); add(tb, mats.get('wood'), [0, y - 6.2, -tableL / 2 + 150], [-PI / 2, 0, 0]);
    const far = new THREE.Group(); rig.add(far);
    const boxes = []; for (const [x, yy, z, w, h, d] of [[-110, 16, -150, 60, 46, 26], [-100, 34, -168, 50, 34, 10], [96, 10, -170, 80, 34, 30], [120, 40, -60, 22, 90, 70], [-130, 40, -30, 20, 90, 90]]) boxes.push([[w, h, d], [x, yy, z]]);
    for (const [s, p] of boxes) { const m = add(new THREE.BoxGeometry(...s), dark, p); far.add(m); }
    const lampM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb060').multiplyScalar(2.1), fog: false }); far.add(add(new THREE.CylinderGeometry(11, 17, 17, 32, 1, true), lampM, [74, 52, -176]), add(new THREE.CylinderGeometry(0.8, 0.8, 50, 8), dark, [74, 20, -176]));
    const c = document.createElement('canvas'); c.width = 256; c.height = 320; const g = c.getContext('2d'), q = g.createLinearGradient(0, 0, 0, 320); q.addColorStop(0, '#0f1a30'); q.addColorStop(1, '#3a5478'); g.fillStyle = q; g.fillRect(0, 0, 256, 320); g.strokeStyle = 'rgba(190,215,250,.35)'; for (let i = 0; i < 130; i++) { const x = rnd(0, 256), yy = rnd(0, 320); g.lineWidth = rnd(0.5, 1.6); g.beginPath(); g.moveTo(x, yy); g.lineTo(x - 3, yy + rnd(8, 26)); g.stroke(); } g.fillStyle = '#05070c'; for (const x of [0, 122, 246]) g.fillRect(x, 0, 12, 320); for (const yy of [0, 150, 310]) g.fillRect(0, yy, 256, 11);
    const wt = new THREE.CanvasTexture(c); wt.colorSpace = THREE.SRGBColorSpace; far.add(add(new THREE.PlaneGeometry(70, 88), new THREE.MeshBasicMaterial({ map: wt, fog: false }), [-36, 50, -205]));
    D.rig = rig; D.far = far; return rig;
  };

  // ───── 每帧 ─────
  const _white = new THREE.Color(2.2, 2.0, 1.6);
  game.add({ update(dt) {
    for (const q of pieces) if (q.go) { q.t += dt; set(q); if (q.t > 0 && !q.rung) { q.rung = true; if (rnd() < 0.5) sfx('paperUnfold', q.g.getWorldPosition(V()), { volume: 0.5, pitch: rnd(0.85, 1.25) }); } if (q.t > 1.6) { q.go = false; q.t = 99; set(q); } }
    snapT += dt; aimT -= dt; const op = snapT < 0.07 ? lerp(0.42, 0.02, snapT / 0.07) : snapT < 0.3 ? lerp(0.02, 0.3, (snapT - 0.07) / 0.23) : 0.3; blades[0].rotation.y = op; blades[1].rotation.y = -op; if (aimT <= 0 && aimT > -0.1) bubu.aim = null;
    torch.k = damp(torch.k, torch.on ? 1 : 0, torch.on ? 16 : 11, dt); if (!torch.on && torch.k < 0.01) torch.k = 0;
    spot.position.copy(torch.from).addScaledVector(torch.dir, 0.7); spot.target.position.copy(spot.position).add(torch.dir); spot.angle = torch.half * 1.12; spot.intensity = torch.k * torch.power; lensM.color.set('#4a4438').lerp(_white, torch.k);
    torch.cone ??= fx.lightCone?.() ?? null; if (torch.cone) { torch.cone.visible = torch.k > 0.01; if (torch.cone.visible) torch.cone.set(torch.from, torch.dir, torch.len, torch.half, torch.k * 1.3); }
  } });
  return D;
}

// 环形小表：蓄力、湿度。跟着人头顶，永远朝镜头
export function createGauge(scene, color) {
  const u = { k: { value: 0 }, c: { value: new THREE.Color(color) } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: u,
    vertexShader: 'varying vec2 v; void main(){ v = uv * 2. - 1.; vec4 p = modelViewMatrix * vec4( 0., 0., 0., 1. ); p.xy += position.xy; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying vec2 v; uniform float k; uniform vec3 c; void main(){ float r = length( v ), a = atan( v.x, v.y ) / 6.2832 + .5; a = fract( a + .5 ); float ring = smoothstep( .95, .88, r ) * smoothstep( .56, .63, r ); if( ring < .02 ) discard; float on = step( a, k ); gl_FragColor = vec4( mix( vec3( .06, .05, .05 ), c, on ), ring * mix( .55, 1., on ) ); }' }));
  m.renderOrder = 20; m.frustumCulled = false; m.visible = false; scene.add(m);
  return { mesh: m, set(pos, k) { m.visible = k > 0.01; if (m.visible) { m.position.copy(pos); u.k.value = k; } }, color(c) { u.c.value.set(c); } };
}
