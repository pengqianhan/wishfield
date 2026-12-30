// 折纸动物园的高潮：动物赛跑。自动往前跑，左右躲、跳；绣线只有螃蟹剪得断，高墙只有青蛙跳得过
import * as THREE from 'three';
import { rnd, shade, smooth, oval, rect, line, wash, scribble, patch, text, INK } from './ch5-paper.js';
import { fillAll, spring, mixC, blot } from './x5-tools.js';

const PI = Math.PI, { clamp, lerp, damp } = THREE.MathUtils;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const L = 296, HALF = 8;
const PLAN = [['log', 24], ['log', 38], ['yarn', 54], ['wall', 74], ['pit', 94], ['log', 108], ['yarn', 122], ['wall', 140], ['log', 160], ['pit', 174], ['yarn', 188], ['wall', 204], ['log', 224], ['log', 234], ['yarn', 248], ['pit', 262], ['log', 278]];

export function createRace(game, D, zoo, flow, Z0) {
  const { scene, fx, audio, players } = game, { atlas, sfx } = D, _a = V(), _b = V(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = V(1, 1, 1);
  const R = { state: 'wait', t: 0, count: 0, bumps: 0, rank: 0, L, Z0, obs: [], end: Z0 - L };
  const root = new THREE.Group(); scene.add(root); R.root = root;

  // ───── 跑道 ─────
  const pits = PLAN.filter((p) => p[0] === 'pit').map((p) => p[1]), PAGE = ['#e9c98f', '#d9b27e', '#e6c0a2', '#cfc08c'];
  const track = (x, z) => { const d = Z0 - z, lane = Math.abs(x) < HALF, base = PAGE[Math.floor(clamp(d + 20, 0, 999) / 46) % 4]; return lane ? mixC(base, shade(base, -0.14), blot(x * 2, z) * 0.5 + 0.5) : mixC('#7fa35a', '#a9b85e', blot(x, z) * 0.5 + 0.5); };
  { let a = Z0 + 4; const secs = []; for (const d of pits) { secs.push([a, Z0 - d + 2.6]); a = Z0 - d - 2.6; } secs.push([a, Z0 - L - 26]);
    for (const [za, zb] of secs) for (let z = za; z > zb; z -= 60) { const e = Math.max(zb, z - 60), k = D.kit(); D.slab(k, -21, 21, z, e, track, { H: 7, cell: 1.6 }); for (const s of [-1, 1]) for (let q = z - 1.2; q > e; q -= 2.4) k.box(0.22, 0.02, 1.3, '#f7ecd4', [s * (HALF - 0.2), 0.01, q], undefined, { wax: 0.1 }); for (let i = 0; i < 9; i++) { const c = ['#d8452e', '#3f8f86', '#e8b03a', '#5f86c8', '#f1e3c4'][i % 5], q = rnd(0.25, 0.55); k.shape([[-q, -q], [q, -q], [q, q], [-q, q]], c, [rnd(-7, 7), 0.015 + i * 0.002, rnd(z, e)], [-PI / 2, 0, rnd(0, 3)], { d: 0.01 }); } const m = k.mesh({ cast: false }); m.userData.z = [z, e]; root.add(m); }
    for (const s of [-1, 1]) D.solid([s * (HALF + 0.5), 5, Z0 - L / 2 - 10], [1, 24, L + 30], { noCam: true, data: { wall: true } });
    D.solid([0, 5, Z0 - L - 25], [44, 24, 1], { noCam: true, data: { wall: true } }); }
  { const k = D.kit(); for (const d of pits) for (const s of [-1, 1]) k.box(13, 6.9, 5.4, '#c9a877', [s * (HALF + 7), -3.52, Z0 - d]); root.add(k.mesh({ cast: false })); } // 跑道外面的边不断开，给对手跑

  // ───── 两边弹起来的树 ─────
  const crown = (cy, rx, ry, tw = 0.42) => { const p = [[-tw, 0], [tw, 0], [tw * 0.8, cy - ry * 0.9]]; for (let i = 0; i <= 20; i++) { const a = -1.35 + (i / 20) * (PI * 2 - 0.44), k = 1 + Math.sin(i * 1.9) * 0.09; p.push([Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]); } p.push([-tw * 0.8, cy - ry * 0.9]); return p; };
  const cone = [[-0.35, 0], [0.35, 0], [0.32, 1.1], [2.0, 1.0], [0.9, 2.9], [1.5, 2.8], [0, 6.4], [-1.5, 2.8], [-0.9, 2.9], [-2.0, 1.0], [-0.32, 1.1]];
  const treeArt = (p, c, c2) => atlas.art(p, 30, (g, b) => { fillAll(g, b, c); wash(g, rect(...b), c, 1.2); g.fillStyle = shade(c, 0.45); for (let y = b[1]; y < b[3]; y += 0.5) for (let x = b[0]; x < b[2]; x += 0.5) { g.beginPath(); c2 ? g.arc(x + ((y / 0.5) & 1) * 0.25, y, 0.09, 0, 7) : g.rect(x + ((y / 0.5) & 1) * 0.25, y, 0.22, 0.06); g.fill(); } patch(g, [[-0.5, -0.1], [0.5, -0.1], [0.35, 1.5], [-0.35, 1.5]], '#8a5a36', { lw: 0.05 }); line(g, p, shade(c, -0.55), 0.08, true); });
  const arts = [treeArt(crown(4.2, 2.3, 2.1), '#5f9f58', 1), treeArt(cone, '#3f8a7a', 0), treeArt(crown(4.8, 1.6, 2.7), '#e08a4a', 1), treeArt(cone, '#c85a4a', 0)], N = 34;
  const trees = arts.map((art, n) => { const k = D.kit(); k.card(art, [0, 0, 0], undefined, { d: 0.16 }); const im = new THREE.InstancedMesh(k.mesh().geometry, D.paper.mat, N); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; root.add(im);
    const st = Array.from({ length: N }, (_, i) => ({ x: (i % 2 ? 1 : -1) * rnd(11.2, i % 3 ? 14 : 19), z: Z0 + 2 - (i + n / 4) * (L + 12) / N, t: -1, s: rnd(0.8, 1.5), ry: rnd(-0.25, 0.25), dl: rnd(0, 0.35) })); return { im, st }; });
  const putTree = (T, i) => { const q = T.st[i], a = q.t < 0 ? 1 : 1 - spring(q.t - q.dl); _m.compose(_a.set(q.x, 0.02 + (i % 5) * 0.01, q.z), _q.setFromEuler(_e.set(-PI / 2 * 0.985 * a, q.ry * (1 - a), 0)), _s.setScalar(q.s)); T.im.setMatrixAt(i, _m); };
  trees.forEach((T) => { T.st.forEach((_, i) => putTree(T, i)); });

  // ───── 障碍 ─────
  const wav = (n, amp) => (x) => 1 - amp + amp * Math.abs(Math.sin(x * n));
  const bush = D.stripArt(15.6, 1.05, wav(1.4, 0.3), '#d98a3e', { ppu: 34 }), bush2 = D.stripArt(15.6, 1.05, wav(2.1, 0.4), '#7f9a3e', { ppu: 34 });
  const wallA = atlas.art([[-7.8, 0], [7.8, 0], ...Array.from({ length: 13 }, (_, i) => [7.8 - i * 1.3, i % 2 ? 2.95 : 3.45])], 34, (g, b) => { fillAll(g, b, '#c65a4c'); wash(g, rect(...b), '#c65a4c'); for (let y = 0.7; y < 4; y += 0.7) line(g, [[-8, y], [8, y]], '#8a3428', 0.05); for (let r = 0; r < 6; r++) for (let x = -8 + (r & 1) * 0.8; x < 8; x += 1.6) line(g, [[x, r * 0.7], [x, r * 0.7 + 0.7]], '#8a3428', 0.05); for (const x of [-4.6, 0, 4.6]) { patch(g, oval(x, 1.6, 1.05), '#f6e6c4', { s: 1 }); line(g, [[x, 1.0], [x, 2.2]], '#2f7a4a', 0.16); line(g, [[x - 0.5, 1.7], [x, 2.25], [x + 0.5, 1.7]], '#2f7a4a', 0.16); } });
  const yarnM = new THREE.MeshStandardMaterial({ color: '#d8407a', roughness: 0.95 }), postM = '#b98a55';
  { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); g.strokeStyle = 'rgba(90,10,40,.55)'; g.lineWidth = 7; for (let i = -64; i < 128; i += 16) { g.beginPath(); g.moveTo(i, 64); g.lineTo(i + 40, 0); g.stroke(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 14); t.colorSpace = THREE.SRGBColorSpace; yarnM.map = t; } R.yarnM = yarnM;
  const yg = new THREE.CylinderGeometry(0.17, 0.17, HALF + 0.1, 10).rotateZ(PI / 2), padArt = atlas.art(oval(0, 0, 1.5, 1.5, 26, 0.02), 50, (g, b) => { fillAll(g, b, '#7fc25a'); wash(g, rect(...b), '#7fc25a'); line(g, oval(0, 0, 1.35, 1.35, 24, 0), '#2f6a2a', 0.09, true); patch(g, [[-0.8, 0.35], [0, -0.7], [0.8, 0.35], [0.35, 0.35], [0, -0.1], [-0.35, 0.35]], '#f4f0e0', { s: 0.6 }); });
  for (const [type, d] of PLAN) {
    if (type === 'pit') { R.obs.push({ type, d, z: Z0 - d, open: true, t: 99 }); continue; }
    const z = Z0 - d, o = { type, d, z, t: -1, open: false, fall: 0, g: new THREE.Group() }; o.g.position.set(0, 0, z); root.add(o.g); const k = D.kit();
    if (type === 'log') { k.card(d % 4 ? bush : bush2, [0, 0, 0], undefined, { d: 0.5, both: true }); o.col = D.solid([0, 0.4, z], [16, 0.8, 0.5], { noCam: true }); }
    if (type === 'wall') { k.card(wallA, [0, 0, 0], undefined, { d: 0.4, both: true }); o.col = D.solid([0, 1.45, z], [16, 2.9, 0.5], { noCam: true }); const kp = D.kit(); kp.card(padArt, [0, 0.03, z - 5.2], [-PI / 2, 0, 0], { d: 0.05 }); root.add(kp.mesh({ cast: false })); o.pad = V(0, 0.02, z - 5.2); zoo.pads.push({ at: () => o.pad, r: 5.5, ok: () => R.state === 'run' && !o.open && Math.abs((zoo.who('frog')?.pos.z ?? 999) - z) < 14 }); }
    if (type === 'yarn') { for (const s of [-1, 1]) { k.box(0.4, 4, 0.4, postM, [s * (HALF - 0.1), 2, 0]); k.geo(new THREE.SphereGeometry(0.42, 14, 10), '#d8407a', [s * (HALF - 0.1), 4.2, 0]); } o.halves = []; for (const y of [0.7, 1.6, 2.5]) for (const s of [-1, 1]) { const h = new THREE.Group(), m = new THREE.Mesh(yg, yarnM); m.position.x = -s * HALF / 2; m.castShadow = true; h.add(m); h.position.set(s * HALF, y, (y - 1.6) * 0.1); h.userData = { s, y }; o.g.add(h); o.halves.push(h); } o.col = D.solid([0, 3, z], [16, 6, 0.4], { noCam: true }); }
    o.g.add(k.mesh()); o.col.enabled = false; R.obs.push(o);
  }
  const _t = V(), nextYarn = () => { const c = zoo.who('crab'); return c && R.obs.find((o) => o.type === 'yarn' && !o.open && o.t > 0 && c.pos.z > o.z - 0.5 && c.pos.z < o.z + 9.5); };
  for (const by of ['needle', 'magnet']) game.target({ by, kind: 'tap', pos: () => { const o = nextYarn(), c = zoo.who('crab'); return o ? _t.set(clamp(c.pos.x, -6, 6), 1.5, o.z) : _t.set(0, -50, 0); }, range: 10, label: '剪断！', canUse: (p) => zoo.of(p) === 'crab' && R.state === 'run' && !!nextYarn(), onStart: (p) => { const o = nextYarn(); if (o) { zoo.mount[p.id].snap = 1; cutYarn(o); } } });
  const cutYarn = (o) => { o.open = true; o.col.enabled = false; const w = V(zoo.who('crab')?.pos.x ?? 0, 1.5, o.z); sfx('cut', w, { pitch: 0.7 }); sfx('threadTight', w); fx.burst(w, '#ff7ab0', 22); game.shake(0.15, w); };
  zoo.onLand = (p) => { if (R.state !== 'run' || zoo.of(p) !== 'frog') return; const o = R.obs.find((q) => q.type === 'wall' && !q.open && p.pos.z < q.z - 0.6 && p.pos.z > q.z - 12); if (o) { o.open = true; o.col.enabled = false; sfx('frogHop', p.pos, { pitch: 0.7 }); sfx('paperUnfold', p.pos, { pitch: 0.7 }); fx.shockwave?.(p.pos, 3, '#9fe07a'); game.shake(0.3, p.pos); } };

  // ───── 起点和终点 ─────
  const arch = (z, str, c) => { const k = D.kit(), a = atlas.art([[-9.4, 0], [-8.2, 0], [-8.2, 5.4], [8.2, 5.4], [8.2, 0], [9.4, 0], [9.4, 8.2], [4, 8.6], [0, 9.2], [-4, 8.6], [-9.4, 8.2]], 34, (g, b) => { fillAll(g, b, c); wash(g, rect(...b), c, 0.8); for (let x = -9; x < 9; x += 1.2) { g.fillStyle = shade(c, 0.5); g.fillRect(x, 5.5, 0.6, 0.34); g.fillRect(x + 0.6, 5.84, 0.6, 0.34); } text(g, str, 0, 7.3, 1.9, '#fff6e2', 0.01); }); k.card(a, [0, 0, 0], undefined, { d: 0.3, both: true }); const m = k.mesh(); m.position.z = z; root.add(m); return m; };
  R.start = arch(Z0, '起　点', '#2f7f76'); R.goal = arch(Z0 - L, '终　点', '#c8402e'); game.collect({ pos: [0, 4.4, Z0 - 74], kind: 'button' });

  // ───── 流程 ─────
  const al = () => players.filter((p) => p.alive), dist = (p) => Z0 - p.pos.z, NPC = { elephant: { x: -5.6, d: -3 }, chick: { x: 5.4, d: -3 } };
  R.ready = () => zoo.who('frog') && zoo.who('crab') && players.every((p) => p.alive && p.pos.z < Z0 + 7.5);
  R.begin = () => { R.state = 'count'; R.t = 0; R.count = 0; audio.intensity(0.5); for (const k in NPC) { const a = zoo.all[k]; a.npc = true; a.vis = true; a.ready = true; a.o.k = 1; a.grow = 1; a.yaw = PI; } };
  R.finish = () => { R.state = 'done'; zoo.race = false; for (const o of R.obs) { o.open = true; if (o.col) o.col.enabled = false; } };
  R.update = (dt, t) => {
    if (!root.visible) return;
    const lead = al().length ? Math.max(...al().map(dist)) : 0;
    // 弹起
    if (R.state !== 'wait') {
      for (const T of trees) { let dirty = false; T.st.forEach((q, i) => { if (q.t < 0 && Z0 - q.z < lead + 38) { q.t = 0; if (rnd() < 0.3) sfx('paperUnfold', _b.set(q.x, 1, q.z), { volume: 0.4, pitch: rnd(0.9, 1.4) }); } if (q.t >= 0 && q.t < 2) { q.t += dt; putTree(T, i); dirty = true; } }); if (dirty) T.im.instanceMatrix.needsUpdate = true; }
    }
    for (const o of R.obs) {
      if (o.type === 'pit') continue;
      if (o.t < 0 && lead > o.d - 34 && R.state !== 'wait') { o.t = 0; o.col.enabled = !o.open; } if (o.t >= 0) o.t += dt; if (o.open) o.fall = Math.min(1, o.fall + dt * 2.6);
      const up = o.t < 0 ? 0 : spring(o.t), f = o.type === 'wall' ? 1 - (1 - (1 - o.fall) ** 2) : 1; o.g.visible = Math.abs(lead - o.d) < 70; o.g.rotation.x = -PI / 2 * 0.99 * (1 - up * f); if (o.type === 'wall' && o.open) o.g.rotation.x = -PI / 2 * 0.99 * o.fall * o.fall;
      if (o.halves) for (const h of o.halves) { const { s, y } = h.userData; h.rotation.z = o.open ? s * 1.35 * o.fall : Math.sin(t * 5 + y * 3) * 0.012 * s; h.rotation.y = o.open ? s * 0.6 * o.fall : 0; }
    }
    for (const m of root.children) if (m.userData.z) m.visible = m.userData.z[1] < Z0 - lead + 30 && m.userData.z[0] > Z0 - lead - 130;
    if (R.state === 'count') {
      R.t += dt; for (const p of players) { p.slow = 0; p.input.jump = p.input.ability = false; }
      const n = Math.floor(R.t / 0.8); if (n !== R.count && n <= 3) { R.count = n; if (n < 3) { game.ui.toast(String(3 - n)); sfx('timerRing', players[0].pos, { pitch: 1 }); } } if (n === 0 && !R.told) { R.told = true; game.ui.toast('3'); }
      if (R.t > 2.4) { R.state = 'run'; R.t = 0; zoo.race = true; game.ui.toast('跑！'); sfx('trainWhistle', players[0].pos); audio.intensity(1); game.shake(0.3); game.objective('青蛙跳高墙，螃蟹剪绣线'); }
    } else if (R.state === 'run') {
      R.t += dt;
      { const f = players.find((p) => zoo.of(p) === 'frog'); if (f?.alive && f.grounded) for (const o of R.obs) if (o.type === 'wall' && !o.open && f.pos.z < o.z - 0.6) { o.open = true; o.col.enabled = false; } } // 青蛙已经在墙那边了，墙一定要倒，不然螃蟹过不去
      for (const p of al()) if (p.grounded && !R.obs.some((o) => Math.abs(o.z - p.pos.z) < 4)) game.checkpoints[game.checkpointIndex]?.spawns[p.id].set(clamp(p.pos.x, -5, 5), 0.1, p.pos.z); // 半路倒下，从附近接着跑
      for (const p of al()) {
        const mate = players[1 - p.id], gap = mate.alive ? dist(mate) - dist(p) : 0, inp = p.input, w = clamp(inp.x, -1, 1) * 0.62, y = game.cameraYaw(p.id), fx0 = Math.sin(y), fz = Math.cos(y), fin = dist(p) > L + 4;
        const ux = w, uz = fin ? 0 : -1; inp.x = -fz * ux + fx0 * uz; inp.y = -fx0 * ux - fz * uz; const a = zoo.mount[p.id];
        if (!a || a.leapT === 0) p.slow = clamp(10.4 + clamp(gap * 0.3, -2.4, 3.2), 7, 13.6) / 6.5; if (fin) p.slow = 0.4;
        if (p.pos.y < -1.4) { const o = R.obs.find((q) => q.type === 'pit' && Math.abs(q.z - p.pos.z) < 5), z = (o?.z ?? p.pos.z) - 5; fx.poof(p.pos); p.teleport([clamp(p.pos.x, -6, 6), 1.2, z]); p.snapCamera = false; if (a) { a.grow = 0; a.leapT = 0; } R.bumps++; game.vibrate(p.id, 90); sfx('foldPaper', p.pos); }
        if (a && p.grounded && (R.dust = (R.dust ?? 0) - dt) < 0) { R.dust = 0.07; fx.dust(p.pos, 0.6); }
      }
      for (const k in NPC) { const n = NPC[k], a = zoo.all[k], prog = lead / L, off = (k === 'elephant' ? -8 + 25 * Math.sin(clamp(prog * 1.12, 0, 1) * PI) : -6 + 22 * Math.sin(clamp(prog * 1.45, 0, 1) * PI)) + (R.t > 66 ? 16 : 0); n.d = damp(n.d, Math.min(lead + off, L + 5), 1.4, dt); const z = Z0 - n.d; a.v = Math.min(13, Math.abs(a.pos.z - z) / Math.max(dt, 1e-3)); let up = 0; for (const o of R.obs) { const e = Math.abs(o.z - z); if (e < 4.5 && (o.type === 'pit' || !o.open)) up = Math.max(up, Math.cos(e / 4.5 * PI / 2) * (o.type === 'log' ? 1.8 : 3.9)); } a.pos.set(n.x + Math.sin(t * 1.3) * 0.5, k === 'chick' ? 2.4 + Math.sin(t * 5) * 0.5 + up * 0.5 : up, z); a.g = k !== 'chick' && up < 0.1; if (k === 'chick' && a.flapT > 0.5) a.flapT = 0; a.vy = 0; }
      if (players.every((p) => p.alive && dist(p) > L + 0.5)) { R.rank = NPC.elephant.d > L ? 2 : 1; R.time = R.t; R.finish(); R.onDone?.(); }
    }
    if (R.state === 'count' || R.state === 'wait') for (const k in NPC) { const a = zoo.all[k]; if (a?.npc) { a.pos.set(k === 'elephant' ? -8.6 : 7.4, 0, Z0 + 3); a.v = 0; a.g = true; } }
  };
  R.skipTo = () => { R.state = 'done'; };
  return R;
}
export { smooth, scribble, INK, lerp };
