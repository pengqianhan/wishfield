// 第三章 · 老弹珠台：一人钻进玻璃弹珠当球，一人坐挡板车管挡板。点灯 → 上层拿勋章 → 换人撞兵 → 双球砸立牌。
import * as THREE from 'three';
import { createFlow } from './x-kit.js';
import { createSet, NIGHT, G, V, clamp, lerp, damp, smoothstep, ease, turnTo, rnd, reseed, pick, PI, TAU, GUARD_SVG } from './x3a-set.js';
import { createArmy } from './x3a-army.js';
import { createTable, layout, R, LANE, VMAX } from './x3b-table.js';
import { buildArt } from './x3b-art.js';

function build(game) {
  reseed(77);
  const { scene, players, audio, fx } = game, [bubu, tie] = players, flow = createFlow(game), set = createSet(game, { tint: { floorWood: ['woodLight', 0x6f78a8], wallWood: ['woodLight', 0x4a5078], beamWood: ['woodLight', 0x4a4a70] }, far: 90, barkSide: true }), { D } = set;
  game.stage.setMood({ ...NIGHT, background: 0x0c0c1c, hemi: [0xaab4f0, 0x3a2438, 0.72], sun: { color: 0xffe8cc, intensity: 2.05, dir: [-4, 9, 3] }, fog: [0x10101f, 46, 130], bloom: { strength: 0.75, threshold: 1 }, dof: { focusRange: 34, strength: 0.4 }, exposure: 1.02 });
  game.setPath([[0, 0, 26], [0, 0, 12], [0, 0, 7]]);
  game.cameraHint({ pos: [0, 0, 16], radius: 60, yaw: PI, pitch: 0.4, dist: 7.6 });
  game.speaker('guard', { name: '夹子兵', svg: GUARD_SVG, voice: 'clock', pitch: 1.7 });
  const cps = [[0, 21], [0, 12], [0, 12], [0, 12], [0, 12]].map(([x, z]) => game.checkpoint({ pos: [x, 0, z], radius: 0, spawns: [[x - 1.6, 0.05, z], [x + 1.6, 0.05, z]], killY: -7 })); void cps;
  const T = createTable(), L = layout(T), army = createArmy(game, set, 9), A = buildArt(game, set, T, L);
  const sfx = (n, pos, volume = 1, pitch = 1) => audio.sfx(n, { pos, volume, pitch }), say = game.say, FX = (n, ...a) => fx[n]?.(...a), W = V(), W2 = V();
  const at = (b, y = R) => V(b.x, y, b.z);

  // ==================== 台子外面 ====================
  let b = set.sec(34, -100, 200); set.shell(b, 34, -104, { hw: 30, y: -11, wallH: 26, roof: false });
  b.box('trapWood', [34, 1, 21], [0, -0.5, 17.4], undefined, { tint: 0.62, r: 0.1 }); for (let i = 0; i < 9; i++) b.add('beamWood', G.box(0.05, 0.02, 20.8, 0.01), [-14.4 + i * 3.6, 0.005, 17.4], [0, 0, 0], 1, { tint: 0.6 });
  for (const x of [-15, 15]) for (const z of [9, 26]) b.add('beamWood', G.box(1.6, 10, 1.6, 0.1), [x, -6, z]); D.crate(b, -11, 0, 24, 4, 3, 3.4, 0.2); D.crate(b, 11.4, 0, 23.4, 4.4, 2.4, 3.4, -0.15); D.can(b, 12.4, 0, 18.4, 1, 2, 'paintRed'); D.spool(b, -13.4, 0, 18.6, 1.2, 2.1, 'paintTeal'); D.jar(b, 14.2, 0, 13.2, 1, 2.4); b.col([2, 2.4, 2], [14.2, 1.2, 13.2]);
  b.col([34, 6, 1], [0, 3, 6.6], undefined, { noCam: true, noRay: true }); for (const s of [-1, 1]) b.col([1, 8, 21], [s * 17.2, 3, 17.4], undefined, { noCam: true }); b.col([34, 8, 1], [0, 3, 28.4], undefined, { noCam: true });
  b.add('rug', G.box(9, 0.1, 5, 0.04), [0, 0.04, 21], [0, 0, 0], 1, { uv: 0.35, tint: 1.5 });
  { const c = document.createElement('canvas'); c.width = 512; c.height = 384; const g = c.getContext('2d'); g.fillStyle = '#efe2c0'; g.fillRect(0, 0, 512, 384); g.strokeStyle = '#9c3524'; g.lineWidth = 12; g.strokeRect(14, 14, 484, 356); g.fillStyle = '#9c3524'; g.fillRect(130, 190, 250, 56); g.fillRect(190, 136, 120, 60); g.fillRect(300, 152, 130, 18); for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(150 + i * 52, 262, 24, 0, TAU); g.fill(); } g.textAlign = 'center'; g.font = '900 74px "Songti SC", serif'; g.fillText('发条坦克', 256, 100); g.font = '900 40px "Songti SC", serif'; g.fillText('轻拿轻放　会开炮', 256, 344); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.4), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 })); m.position.set(-11 - Math.sin(0.2) * 1.78, 1.6, 24 - Math.cos(0.2) * 1.78); m.rotation.y = PI + 0.2; scene.add(m); }
  // 投币口：没用，但会响
  b.add('steel', G.box(2.2, 2.4, 0.3, 0.1), [7.2, 0.9, 6.95], [0, 0, 0], 1).add('steelDark', G.box(0.2, 0.9, 0.34, 0.04), [7.2, 1.3, 7.0]).add('paintRed', G.box(1.4, 0.4, 0.36, 0.08), [7.2, 0.35, 7.0], [0, 0, 0], 1, { tint: 1.5 }); const COIN = V(7.2, 1, 7.6);
  b.add('brass', G.lathe([[0, 0.2], [0.9, 0.2], [1.1, 0.35], [1.15, 0.5], [1.05, 0.5], [0.8, 0.32], [0, 0.3]], 32), [2.6, 0, 11.4]); // 弹珠底座
  for (let i = 0; i < 16; i++) b.add(pick(['brass', 'steelDark', 'scrap']), G.gear(rnd(1, 2.4), 0.4, 12, 0.3, true), [rnd(-28, 28), -10.8, rnd(-90, 4)], [PI / 2 + rnd(-0.1, 0.1), 0, rnd(0, 3)]);
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) D.crate(b, s * rnd(20, 25), -11, -8 - i * 18, rnd(5, 8), rnd(4, 9), rnd(5, 8), rnd(-0.3, 0.3), { solid: false }); b.done();
  set.sky(0, 16, -128, 150, 60); fx.motes({ center: [0, 6, -10], size: [30, 9, 40], count: 90, color: '#ffd8b0' }); fx.motes({ center: [0, 6, -66], size: [30, 9, 40], count: 90, color: '#b0c8ff' });
  const Lr = game.stage.addLight({ type: 'point', pos: [-13, 5, -10], color: 0xff4038, intensity: 150, distance: 30 }), Lb = game.stage.addLight({ type: 'point', pos: [15, 5, -10], color: 0x3a78ff, intensity: 190, distance: 30 }), Lf = game.stage.addLight({ type: 'point', pos: [0, 3, -30], color: 0xffa040, intensity: 0, distance: 18 });
  for (const p of [[-13.4, 2.8, 18.6], [0, 0.8, -28.2], [-10.15, 0.8, -8], [9.8, 0.8, -40.4], [0, 0.8, -68], [10, 0.8, -72]]) game.collect({ pos: p });

  // ==================== 状态 ====================
  const S = { phase: 'walk', t: 0, pt: 0, score: 0, combo: 0, comboT: 0, best: 0, lamps: [false, false, false], medals: [false, false, false, false, false], ramp: false, op: null, seat: [false, false], hp: 10, drains: 0, msg: '', msgT: 0, flash: 0, kb: [1, 1], said: {}, jackpot: 0, focus: V(0, 0, 12), cartZ: 3.5, ev: [], over: 0, auto: 0 };
  const line = (k, who, t, s = 2) => { if (S.said[k]) return; S.said[k] = 1; say(who, t, s); };
  const msg = (t, s = 1.6, flash = false) => { S.msg = t; S.msgT = s; if (flash) S.flash = s; };
  const balls = players.map((p) => { const q = T.ball({ live: false }), m = A.marble(p.id ? '#35c9b8' : '#ff8a3a'); Object.assign(q, { p, m, mode: 'off', t: 0, cd: 0, charge: 0, dashT: 0, q: new THREE.Quaternion(), glow: 0, hook: null }); return q; });
  const ballOf = (p) => balls[p.id], isBall = (p) => ballOf(p).mode === 'play';
  const add = (n, x, z) => { if (S.comboT > 0) S.combo++; else S.combo = 1; S.comboT = 2.2; S.best = Math.max(S.best, S.combo); const k = 1 + Math.min(4, Math.floor(S.combo / 5)); S.score += n * k; if (S.combo === 10 || S.combo === 20 || S.combo === 35) { msg(`连击 ${S.combo}`, 1.2, true); sfx('noteBell', V(x, 1, z), 0.8, 1 + S.combo * 0.02); } };

  // ---------- 坐进弹珠 / 挡板车 ----------
  const X = new THREE.Vector3(1, 0, 0), dq = new THREE.Quaternion();
  const ballRider = (p) => { const q = ballOf(p), s = Math.min(1, q.sp / 14); p.pos.set(q.x, q.y - 0.56 + Math.abs(Math.sin(game.time * 9)) * 0.05 * s, q.z); if (q.sp > 1.2) p.yaw += turnTo(p.yaw, Math.atan2(q.vx, q.vz)) * 0.12; p.vel.set(q.vx * 0.22, 0, q.vz * 0.22); };
  const opRider = (p) => { p.pos.set(-13.8, 1.84, S.cartZ + 0.25); p.yaw = PI / 2 + 0.5; };
  const cannon = { label: '挡板', pose: 'none', hideLine: true };
  const drop = (p) => { p.lock(true); p.lock(false); }; // 结束按住的柱子
  function assign(op) { // op：谁管挡板；null 表示两人都是球
    S.op = op; players.forEach((p, i) => { drop(p); game.tool(i, op === i ? cannon : null); p.pose(null); if (op === i) { p.rider = opRider; const q = balls[i]; q.live = false; q.mode = 'off'; q.m.mesh.visible = q.m.blob.visible = false; } else p.rider = ballRider; });
  }
  const toLane = (q) => { Object.assign(q, { x: LANE, z: 1.1, y: R, vx: 0, vz: 0, mode: 'lane', live: true, held: true, t: 0, rope: null, hook: null, charge: 0, still: 0, ax: 0, az: 0 }); q.m.mesh.visible = q.m.blob.visible = true; if (!S.kb[0] || !S.kb[1]) S.kb = [1, 1]; };
  function launch(q, k = 0.7) { q.held = null; q.mode = 'play'; q.t = 0; q.vz = -lerp(37.6, 45, k); q.vx = 0; q.g = 1; sfx('pinLaunch', at(q)); game.vibrate(q.p.id, 160); game.shake(0.12); q.m.trail ??= null; A.plunger.position.z = 1.6; }
  function drain(q) { drop(q.p); q.mode = 'drain'; q.live = false; q.t = 0; S.drains++; S.combo = 0; S.comboT = 0; sfx('wrongNote', at(q), 0.7); FX('poof', at(q)); msg('漏了！再来', 1.4); if (S.drains === 1) say('tietie', S.op === 1 ? '……我按晚了。零点一秒。' : '我掉下去了。算你的。', 2.2); else if (S.drains % 3 === 0) say(S.op === 0 ? 'tietie' : 'bubu', pick(['挡板！按挡板啊！', '往中间推摇杆，别走边上！', '没事，再来一球！']), 2); }

  // ---------- 柱子：布布勾线甩，铁铁吸住借力 ----------
  const hooks = L.post.map((c, i) => ['needle', 'magnet'].map((by, k) => game.target({ by, kind: 'hold', pos: [c.x, 1.3, c.z], range: 7.6, label: k ? '吸住柱子' : '勾住柱子', canUse: (p) => isBall(p) && p.id === k && Math.hypot(ballOf(p).x - c.x, ballOf(p).z - c.z) > R + 0.5, onStart: (p) => { const q = ballOf(p), d = Math.hypot(q.x - c.x, q.z - c.z); q.hook = { c, k, t: 0, i }; if (!k) q.rope = { x: c.x, z: c.z, len: Math.max(1.7, d * 0.96) }; }, onHold: (p, dt) => {
    const q = ballOf(p); if (q.mode !== 'play' || !q.hook) return; q.hook.t += dt; const dx = c.x - q.x, dz = c.z - q.z, d = Math.hypot(dx, dz) || 1; if (!k) { const sp = q.sp, tx = -dz / d, tz = dx / d, s = Math.sign(q.vx * tx + q.vz * tz) || 1; if (sp < 21) { q.vx += tx * s * 46 * dt; q.vz += tz * s * 46 * dt; } if (q.rope) q.rope.len = Math.max(1.7, q.rope.len - dt * 1.6); } else { if (d > R + 0.62) { q.vx += dx / d * 95 * dt; q.vz += dz / d * 95 * dt; q.vx *= 1 - 3 * dt; q.vz *= 1 - 3 * dt; } else { q.vx = q.vz = 0; q.stuck = c; q.g = 0; if (!q.hook.on) { q.hook.on = true; sfx('clang', at(q), 0.8); game.vibrate(p.id, 60); } } } if (q.hook.t > 2.6) q.hook.done = true;
  }, onEnd: (p) => { const q = ballOf(p), h = q.hook; q.hook = null; q.rope = null; q.g = 1; if (!h || q.mode !== 'play') return; if (!k) { q.vx *= 1.14; q.vz *= 1.14; if (q.sp > 8) { sfx('swing', at(q)); A.fling = 1; line('fling', 'bubu', '甩——出去——！', 1.4); } } else if (h.on) { const ix = p.input.x, iz = p.input.y, l = Math.hypot(ix, iz); let vx = l > 0.3 ? ix / l : 0, vz = l > 0.3 ? iz / l : -1; { const a = Math.atan2(vz, vx); let bd = l > 0.3 ? 0.5 : 9; for (const [x, z] of S.phase === 'p1' || S.phase === 'p2' ? [] : wants()) { const dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz) || 1, e = Math.abs(turnTo(a, Math.atan2(dz, dx))) + d * 0.01; if (e < bd) { bd = e; vx = dx / d; vz = dz / d; } } } q.vx = vx * 33; q.vz = vz * 33; q.stuck = null; sfx('launch', at(q)); FX('shockwave', at(q, 0.4), 2.4, '#5fe0d0'); line('mag', 'tietie', '借力。发射。', 1.4); } } })));
  void hooks;

  // ---------- 瞄准辅助：挡板打出去时，朝最近的“该打的东西”稍微修正；拖得越久修得越多 ----------
  const wants = () => { const o = []; const lampP = (i) => [[-10.6, -21.1], [10.6, -21.1], [0, -34]][i]; if (S.phase === 'p1') { if (S.ramp) o.push([-9.5, -29]); else S.lamps.forEach((v, i) => !v && o.push(lampP(i))); } else if (S.phase === 'p2') { if (balls[0].z > -47) o.push([-9.5, -29]); L.medal.forEach((m, i) => !S.medals[i] && o.push([m.x, m.z])); } else if (S.phase === 'p3') men.forEach((m) => m.up && o.push([m.pos.x, m.pos.z])); else if (S.phase === 'p4') o.push([L.boss.x, L.boss.z]); return o; };
  T.aim = (q, vx, vz, sp) => { const a = Math.atan2(vz, vx); let best = null, bd = lerp(S.phase === 'p1' && S.ramp ? 0.2 : 0.13, 0.42, S.ease ?? 0); for (const [x, z] of wants()) { if (z > q.z - 3) continue; const [ux, uz] = T.angleTo(q, x, z, sp * 0.93), d = Math.abs(turnTo(a, Math.atan2(uz, ux))); if (d < bd) { bd = d; best = [ux, uz]; } } return best ? [best[0] * sp, best[1] * sp] : [vx, vz]; };

  // ---------- 行军的夹子兵 ----------
  const men = Array.from({ length: 8 }, (_, i) => { const m = army.add({ pos: [0, -9, -20], yaw: 0, torch: false, scale: 0.86 }); m.on = false; m.up = false; m.c = T.circle(0, -20, 0.85, { type: 'man', e: 0.12, on: false, m }); m.row = i < 4 ? 0 : 1; m.k = (i % 4) - 1.5; m.v = V(); return m; });
  L.boss = T.circle(0, -18.6, 2.1, { type: 'boss', e: 0.7, kick: 15, on: false });
  L.stop = T.circle(0, 1.5, 0.5, { type: 'stop', e: 0.8, kick: 13, on: false });

  // ==================== 流程 ====================
  const nextPhase = (p) => { S.phase = p; S.pt = 0; };
  function startP1() { nextPhase('p1'); flow.reach(1); assign(1); toLane(balls[0]); game.shareView(view); camReset(); msg('发射！', 2); audio.intensity(0.5); line('p1', 'tietie', '我坐这儿。你，滚。', 1.8); }
  function lampHit(i, x, z) { if (S.lamps[i]) return add(300, x, z); S.lamps[i] = true; add(5000, x, z); S.jackpot = 0.8; msg(`灯 ${S.lamps.filter(Boolean).length}/3`, 1.8, true); sfx('noteBell', V(x, 1, z), 1, 1 + i * 0.25); FX('burst', V(x, 1.2, z), '#ffd060', 26); game.shake(0.2); S.kb = [1, 1]; const n = S.lamps.filter(Boolean).length; if (n === 1) line('l1', 'bubu', '亮了一盏！还有两盏！'); if (n === 3) { S.ramp = true; L.rampGate.on = false; sfx('gateClang', V(-10, 1, -27)); sfx('jackpot'); msg('坡道开了！', 3, true); say('tietie', '左边坡道开了。往左上打。', 2.4); } }
  function medalHit(i, x, z) { if (S.medals[i]) return; S.medals[i] = true; L.medal[i].on = false; add(10000, x, z); const n = S.medals.filter(Boolean).length; msg(`勋章 ${n}/5`, 1.8, true); sfx('drawerShut', V(x, 1, z)); sfx('noteBell', V(x, 1, z), 1, 1 + n * 0.18); FX('burst', V(x, 1.2, z), '#ffd060', 30); FX('sparks', V(x, 1, z), null, 16); game.shake(0.25); S.kb = [1, 1]; if (n === 1) line('m1', 'bubu', '勋章？他自己给自己发的！', 2); if (n === 5) jackpotSwap(); }
  function jackpotSwap() { nextPhase('swap'); S.score += 50000; msg('头奖！', 3, true); sfx('jackpot'); FX('confetti', at(balls[0], 3)); game.slowmo(0.35, 0.7); game.shake(0.5); const q = balls[0]; drop(bubu); q.held = true; q.rope = q.hook = null; set.bark('谁动了我的勋章？！', 2.4); }
  function wave2() { S.wave = 2; S.rush = false; men.forEach((m, i) => { m.up = m.on = true; m.c.on = true; m.form = i / 8 * TAU; m.pos.set(0, 0, -21); m.set('chase'); m.P.fall = 0; m.spin = 0; m.dead = 0; m.jump(7); }); msg('第二队！', 2, true); set.bark('转圈！转圈他就瞄不准！', 2.4, 0.8); FX('poof', V(0, 1, -21)); }
  function guards() { S.guarded = true; men.slice(0, 4).forEach((m, i) => { m.up = m.on = true; m.c.on = true; m.form = i / 4 * TAU; m.set('chase'); m.P.fall = 0; m.spin = 0; m.dead = 0; m.pos.set(L.boss.x, 0, L.boss.z); m.jump(8); }); msg('保镖来了', 1.6, true); set.bark('保镖！围住我的脸！', 2, 0.8); }
  function startP3() { nextPhase('p3'); S.wave = 1; S.rush = false; flow.reach(3); assign(0); toLane(balls[1]); L.rampGate.on = true; S.ramp = false; men.forEach((m) => { m.up = m.on = true; m.c.on = true; m.form = -1; m.spin = 0; m.pos.set(m.k * 4.4, 0, m.row ? -27.5 : -20); m.set('chase'); m.P.fall = 0; m.ears = 0; m.dead = 0; }); msg('换人！', 2.4, true); say('bubu', '换我按挡板！你去滚！', 2); set.bark('列队！挡住那颗球！', 2.6, 0.7); }
  function manHit(m, q, v) { if (!m.up) return; m.up = false; m.c.on = false; m.dead = 0.01; const l = Math.hypot(q.vx, q.vz) || 1; m.v.set(q.vx * 0.5 + rnd(-4, 4), 11 + rnd(0, 5), q.vz * 0.5); m.set('down', 200); add(7500, m.pos.x, m.pos.z); sfx('clang', m.pos, 1, rnd(0.9, 1.3)); sfx('bumper', m.pos); FX('burst', V(m.pos.x, 1.2, m.pos.z), '#ff8a50', 22); FX('sparks', V(m.pos.x, 1, m.pos.z), null, 14); game.shake(0.28); q.vx *= 0.9; q.vz *= 0.9; void l; if (S.phase === 'p4') return; const n = men.filter((k) => !k.up).length; msg(`撞倒 ${n}/8`, 1.4, true); if (n === 1 && S.wave === 1) say('guard', '保龄球？！没人说有保龄球！', 2); if (n === 4) { S.rush = true; say('guard', '抓住那颗球！抓——', 1.8); } if (n === 8) { if (S.wave === 2) say('bubu', '全倒！铁铁你真会滚！', 1.8); S.jackpot = 2; sfx('jackpot'); msg('全倒！', 2.4, true); } }
  function startP4() { nextPhase('p4'); flow.reach(4); assign(null); S.hp = 12; S.guarded = false; balls.forEach((q, i) => { toLane(q); q.z -= i * 1.9; q.wait = 1.1 + i * 0.9; }); men.forEach((m) => { m.on = m.up = false; m.c.on = false; }); L.boss.on = true; L.stop.on = true; L.midGate.on = true; msg('双球！', 3, true); sfx('jackpot'); audio.intensity(1); say('tietie', '两个都是球。那谁按挡板？', 2); say('bubu', '都按！你管右边我管左边！', 2.2); }
  function bossHit(q, v) { if (S.phase !== 'p4' || A.boss.cd > 0 || S.hp <= 0) return; A.boss.cd = 0.22; const n = q.dashT > 0 || v > 30 ? 2 : 1; S.hp = Math.max(0, S.hp - n); A.boss.k = 1; add(25000, L.boss.x, L.boss.z); const p = V(L.boss.x, 2.4, L.boss.z + 1); FX('sparks', p, null, 26); FX('burst', p, '#ffb050', 22); sfx('bossHurt', p, 0.7, 1.5); sfx('bumper', p); game.shake(0.32); msg(`立牌 ${S.hp}/12`, 1.2, true); if (S.hp <= 9 && !S.said.face) { S.said.face = 1; set.bark('哎！别打脸！', 1.8, 0.8); } if (S.hp <= 7 && !S.guarded) guards(); if (S.hp <= 4 && !S.mad) { S.mad = true; set.bark('我只是一块木板！', 2, 0.8); } if (S.hp <= 0) win(); }
  function win() { nextPhase('win'); S.score += 100000; msg('大头奖！！', 9, true); sfx('jackpot'); sfx('explosion', V(L.boss.x, 1, L.boss.z), 0.9); FX('confetti', V(0, 4, -20)); FX('confetti', V(-6, 4, -28)); FX('confetti', V(6, 4, -14)); game.slowmo(0.25, 0.8); game.shake(0.9); L.boss.on = false; players.forEach(drop); balls.forEach((q) => { q.rope = q.hook = null; q.held = true; q.mode = 'win'; }); say('bubu', '通关！我是球王！', 2); }
  function finale() {
    const cam = V(0, 24, -40); game.shareView(null); players.forEach((p) => { p.rider = null; }); assignNone();
    flow.end([
      { from: [9, 15, -30], to: [5, 11, -44], look: [0, 2, -70], lookTo: [0, 4, -86], time: 2.6, focus: 30, say: ['tietie', `分数 ${S.score}。破纪录了。`, 2], onStart() { S.out = 0.01; S.flash = 3; } },
      { from: [3.4, 2.6, 13.6], to: [2.4, 2.1, 14.6], look: [0, 0.9, 19], time: 2.8, focus: 6, say: ['bubu', '那边箱子里……是坦克吗？', 2.2], onStart() { S.out = 0; balls.forEach((q) => { q.m.mesh.visible = q.m.blob.visible = false; }); players.forEach((p, i) => { p.teleport([i ? 0.9 : -0.9, 0.05, 19]); p.yaw = 0.5; p.pose('celebrate'); }); } },
    ]); void cam;
  }
  const assignNone = () => players.forEach((p, i) => { p.stopTool(); game.tool(i, null); });
  game.on('finish', assignNone);

  // ---------- 开始前：各就各位 ----------
  const marble0 = A.marble('#ff8a3a'); marble0.mesh.position.set(2.6, 1.14, 11.4); marble0.blob.position.set(2.6, 0.34, 11.4); marble0.mesh.visible = marble0.blob.visible = true;
  game.target({ by: 'needle', kind: 'tap', pos: [2.6, 1.5, 11.4], range: 5, label: '钻进弹珠', canUse: () => S.phase === 'walk' && !S.seat[0], onStart: (p) => { S.seat[0] = true; sfx('boxOpen', p.pos, 0.8, 1.6); marble0.mesh.visible = marble0.blob.visible = false; const q = balls[0]; Object.assign(q, { x: 2.6, z: 11.4, y: 1.14, mode: 'wait', live: false }); q.m.mesh.visible = q.m.blob.visible = true; p.rider = ballRider; line('in', 'bubu', '有点挤。但是好玩！', 1.8); } });
  game.target({ by: 'magnet', kind: 'tap', pos: () => W2.set(-13.8, 2.4, S.cartZ), range: 7.5, label: '坐上挡板车', canUse: () => S.phase === 'walk' && !S.seat[1], onStart: (p) => { S.seat[1] = true; sfx('railClank', p.pos); p.rider = opRider; line('cart', 'tietie', '这两根拉杆，管挡板。', 1.8); } });
  let coinN = 0; const coin = (p) => { if (V(p.pos.x, 1, p.pos.z).distanceTo(COIN) > 2.8 || S.phase !== 'walk') return; coinN++; sfx('noteBell', COIN, 0.8, 0.9 + coinN * 0.12); S.flash = 0.8; say(p.id ? 'tietie' : 'bubu', p.id ? '投币口。我没有口袋。' : '没钱！喊它也没用！', 1.8); }; game.on('shout', (p) => { coin(p); const q = ballOf(p); if (q.mode === 'play') { FX('ripple', at(q, 0.1), 2); } });

  // ==================== 镜头 ====================
  const camP = V(0, 30, 14), camL = V(), view = { yaw: PI, update(c, dt) {
    const act = balls.filter((q) => q.mode !== 'off' && q.mode !== 'wait'); let z = -9, x = 1; if (act.length) { z = Math.max(...act.map((q) => q.z + clamp(q.vz * (q.vz > 0 ? 0.4 : 0.1), -6, 14))); x = 1 + (act.reduce((a, q) => a + q.x, 0) / act.length) * 0.12; }
    const inUp = act.length === 1 && act[0].z < -46.5; z = inUp ? -58.4 : clamp(z + 15, -50, -9); if (act.every((q) => q.mode === 'lane' || q.mode === 'drain')) z = -9; const k = dt ? 1 - Math.exp(-dt * (4.2 + Math.min(5, Math.abs(z - S.focus.z) * 0.28))) : 1; S.focus.x = lerp(S.focus.x, x, k); S.focus.z = lerp(S.focus.z, z, k); const wide = inUp ? 3 : S.phase === 'p4' ? 1.5 : 0; S.wide = lerp(S.wide ?? 0, wide, dt ? 1 - Math.exp(-dt * 2) : 1);
    camP.set(S.focus.x * 0.8 + 0.2, 22 + S.wide, S.focus.z + 20 + S.wide * 0.67); camL.set(S.focus.x, 0, S.focus.z - 0.6); c.position.copy(camP); c.lookAt(camL); c.fov = 44; c.userData.focus = 30;
  } };
  const camReset = () => view.update(game.shared?.camera ?? new THREE.PerspectiveCamera(), 0);

  // ==================== 每帧 ====================
  const isOn = (p, side) => { const i = p.input; return i.abilityDown || i.jumpDown || (side < 0 ? i.x < -0.35 : i.x > 0.35); };
  function flippers(dt) {
    let l = false, r = false; if (S.op !== null) { const p = players[S.op]; l = isOn(p, -1); r = isOn(p, 1); } else if (S.phase === 'p4') { l = bubu.input.jumpDown; r = tie.input.jumpDown; S.autoT = (S.autoT ?? 0) - dt; for (const q of balls) if (q.mode === 'play' && q.z > -4 && q.sp < 5) { q.rest = (q.rest ?? 0) + dt; if (q.rest > 1.5) { S.autoT = 0.2; S.autoS = q.x < 0 ? -1 : 1; q.rest = 0; } } else q.rest = 0; if (S.autoT > 0) { if (S.autoS < 0) l = true; else r = true; } }
    const seeUp = balls.some((q) => q.mode === 'play' && q.z < -46.5); [...L.fl, ...L.fu].forEach((f, i) => { const on = (i % 2 ? r : l); if (on && !f.on) { if ((i < 2) !== seeUp || S.phase === 'p4') { sfx('flipper', V(f.x, 0.5, f.z), 1, i % 2 ? 1.05 : 0.95); if (S.op !== null) game.vibrate(S.op, 18); } } f.on = on; });
    A.cart.lv.forEach((m, i) => { m.rotation.x = damp(m.rotation.x, (i ? r : l) ? 0.75 : -0.35, 26, dt); });
  }
  function driveBall(q, dt) {
    const p = q.p, i = p.input; q.t += dt; q.cd -= dt; q.dashT -= dt; if (q.mode === 'play') {
      const l = Math.min(1, Math.hypot(i.x, i.y)), a = q.sp < 7 ? 17 : 11; q.ax = l > 0.2 ? i.x * a : 0; q.az = l > 0.2 ? i.y * a * 0.8 : 0; q.held = q.stuck && q.hook?.on ? true : null; if (q.stuck && !q.hook) q.stuck = null;
      if (i.dash && q.cd <= 0 && !q.hook) { q.cd = 1.5; q.dashT = 0.45; const s = q.sp || 1, dx = l > 0.3 ? i.x / l : q.vx / s, dz = l > 0.3 ? i.y / l : q.vz / s; q.vx += dx * 13; q.vz += dz * 13; sfx('dash', at(q)); FX('dash', at(q, 0.5), V(dx, 0, dz)); FX('shockwave', at(q, 0.3), 2, p.color); game.vibrate(p.id, 40); }
      if (q.hook?.done) drop(p);
      if (L.rampGate.on === false && q.x < -7.9 && q.z < -28 && q.z > -56 && q.vz < 1) { q.vz = Math.min(q.vz, -24) - 34 * dt; q.vx *= 1 - 4 * dt; } // 坡道带弹射
      if (q.z > 3.3 && q.x < 11.2) { if (S.phase === 'p4') { q.vz = -30; q.z = 2.4; q.vx = -q.x * 0.6; } else drain(q); } else if (q.x > 11.2 && q.z > 1.6 && q.t > 0.5) toLane(q);
      if (q.still > 1.4 && !q.hook) { q.still = 0; q.vx += rnd(-7, 7); q.vz -= rnd(6, 12); sfx('bumper', at(q), 0.5); }
      if (Math.abs(q.x) > 15 || q.z < -90 || !isFinite(q.x + q.z)) toLane(q);
    } else if (q.mode === 'lane') {
      const op = S.op !== null ? players[S.op] : null; if (op) { const down = op.input.abilityDown || op.input.jumpDown; if (down) { q.charge = Math.min(1, q.charge + dt * 1.25); q.held2 = true; } else if (q.held2) { q.held2 = false; launch(q, q.charge); q.charge = 0; } else if (i.dash || q.t > 9) launch(q, 0.6); A.plunger.position.z = damp(A.plunger.position.z, 2.2 + q.charge * 1.9, 16, dt); if (q.mode === 'lane') q.z = 1.1 + q.charge * 1.9; } else if (q.t > q.wait) launch(q, 0.75);
    } else if (q.mode === 'drain' && q.t > 1.0) toLane(q);
  }
  function hit(h) {
    const o = h.o, q = h.b, v = V(h.x, 0.8, h.z), k = clamp(h.v / 30, 0, 1); q.glow = Math.max(q.glow, k);
    if (h.flip) { S.lastFlip = game.time; sfx('bumper', v, 0.35, 0.7); game.vibrate(q.p.id, 45); if (h.v > 40) FX('sparks', v, null, 6); return; }
    switch (o.type) {
      case 'bumper': { const a = A.bump.find((m) => m.c === o); a.k = 1; add(500, h.x, h.z); sfx('bumper', v, 1, 0.9 + (o.i % 3) * 0.14); FX('burst', v, o.i % 2 ? '#5a9cff' : '#ff6a4a', 10); S.ring.push({ x: o.x, z: o.z, t: 0, c: o.i % 2 ? [0.5, 1.3, 3.4] : [3.2, 0.7, 0.4], r: 4 }); Lf.position.set(o.x, 2.6, o.z); Lf.color.setHex(o.i % 2 ? 0x4a88ff : 0xff5030); Lf.intensity = 260; game.shake(0.1); game.vibrate(q.p.id, 60); break; }
      case 'sling': A.sling.find((m) => m.s === o.side).k = 1; add(110, h.x, h.z); sfx('flipper', v, 0.8, 1.5); break;
      case 'lamp': { const a = A.lamp[o.i]; a.k = 1; if (S.phase === 'p1') lampHit(o.i, h.x, h.z); else { add(1000, h.x, h.z); sfx('noteBell', v, 0.6, 1.2); } break; }
      case 'medal': if (S.phase === 'p2' || S.phase === 'p1') medalHit(o.i, h.x, h.z); break;
      case 'kickback': break;
      case 'man': manHit(o.m, q, h.v); break;
      case 'boss': bossHit(q, h.v); break;
      case 'gate': sfx('clang', v, 0.5); if (S.phase === 'p1') line('gate', 'bubu', '坡道关着！先打三盏灯！', 2.2); break;
      case 'stop': sfx('bumper', v, 0.7, 1.4); break;
      case 'post': add(50, h.x, h.z); sfx('noteBell', v, 0.35, 1.6); break;
      case 'ball': sfx('clang', v, 0.7, 1.7); FX('sparks', v, null, 8); break;
      default: if (h.v > 7) sfx('noteWood', v, k * 0.5, 0.8 + k * 0.5);
    }
  }
  S.ring = [];
  let objT = ''; const obj = (t) => { if (t !== objT) game.objective((objT = t)); };
  const tasks = () => { const q = balls[S.op === 0 ? 1 : 0], pn = S.op === 0 ? '布布' : '铁铁', bn = S.op === 0 ? '铁铁' : '布布';
    if (S.phase === 'walk') return obj(S.seat[0] ? '铁铁：到左边，坐上挡板车' : S.seat[1] ? '布布：钻进玻璃弹珠' : '布布钻进弹珠，铁铁坐上挡板车');
    if (S.phase === 'win' || S.phase === 'swap') return obj(''); if (S.phase === 'p4') return obj('按“跳”打挡板：布布管左，铁铁管右！砸立牌');
    if (q.mode === 'lane') return obj(`${pn}：按住“挡板”蓄力，松手发射`);
    if (S.phase === 'p1') return obj(S.ramp ? '往左边坡道打，冲上去！' : `${pn}：按“挡板”；${bn}：推摇杆偏一点，打亮三盏灯`);
    if (S.phase === 'p2') return obj(q.z > -46 ? '掉下来了，再走一次左边坡道' : `打掉将军的五枚勋章（${S.medals.filter(Boolean).length}/5）`);
    if (S.phase === 'p3') return obj(`铁铁：按住“磁力”吸柱子，松手弹出去撞兵（${men.filter((m) => !m.up).length}/8）`); };
  game.add({ update(dt) {
    S.t += dt; S.pt += dt; S.msgT -= dt; S.flash -= dt; if (S.comboT > 0 && (S.comboT -= dt) <= 0) S.combo = 0; S.ease = clamp((S.pt - 35) / 60, 0, 1);
    if (S.phase === 'walk' && S.seat[0] && S.seat[1] && (S.sit = (S.sit ?? 0) + dt) > 1.1) startP1();
    flippers(dt); balls.forEach((q) => q.mode !== 'off' && q.mode !== 'wait' && driveBall(q, dt));
    // 兵的位置
    if (S.phase === 'p3' || (S.phase === 'p4' && S.guarded)) { men.forEach((m) => { if (m.up && S.phase === 'p4') { m.form += dt * 0.9; m.pos.x = damp(m.pos.x, L.boss.x + Math.cos(m.form) * 4.3, 6, dt); m.pos.z = damp(m.pos.z, L.boss.z + Math.sin(m.form) * 3.9, 6, dt); m.speed = 4; m.yaw = Math.atan2(m.pos.x - L.boss.x, m.pos.z - L.boss.z); m.c.x = m.pos.x; m.c.z = m.pos.z; } else if (m.up && S.rush) { const q = balls[1], dx = q.x - m.pos.x, dz = q.z - m.pos.z, d = Math.hypot(dx, dz) || 1; m.speed = 4.2; m.yaw += turnTo(m.yaw, Math.atan2(dx, dz)) * (1 - Math.exp(-dt * 7)); if (q.mode === 'play' && q.z > -46) { m.pos.x = clamp(m.pos.x + dx / d * 3.6 * dt, -8, 8); m.pos.z = clamp(m.pos.z + dz / d * 3.6 * dt, -28, -14); } m.c.x = m.pos.x; m.c.z = m.pos.z; } else if (m.up && m.form >= 0) { m.form += dt * 0.75; m.speed = 3.4; m.pos.x = damp(m.pos.x, Math.cos(m.form) * 6.4, 5, dt); m.pos.z = damp(m.pos.z, -20.6 + Math.sin(m.form) * 5.4, 5, dt); m.yaw = Math.atan2(-Math.sin(m.form), Math.cos(m.form)); m.c.x = m.pos.x; m.c.z = m.pos.z; } else if (m.up) { const x = m.k * 4.3 + Math.sin(S.t * 0.7 + m.row * 2) * 2.2, z = (m.row ? -28 : -20.5) + Math.sin(S.t * 0.5 + m.row) * 0.8; m.speed = 2.6; m.yaw = damp(m.yaw, Math.cos(S.t * 0.7 + m.row * 2) > 0 ? PI / 2 : -PI / 2, 8, dt); m.pos.set(x, 0, z); m.c.x = x; m.c.z = z; } }); if (S.phase === 'p3' && men.every((m) => !m.up) && (S.over += dt) > 2.4) { S.over = 0; if (S.wave === 1) wave2(); else startP4(); } if (S.phase === 'p3' && S.pt > (S.wave === 1 ? 45 : 85) && (S.auto += dt) > 8) { S.auto = 0; const m = men.find((q) => q.up); if (m) { m.up = false; m.c.on = false; m.dead = 0.01; m.v.set(0, 5, 2); m.set('down', 200); say('guard', '我……我自己躺。', 1.6); } } }
    men.forEach((m) => { if (m.dead > 0 && m.on) { m.dead += dt; m.v.y -= 30 * dt; m.pos.addScaledVector(m.v, dt); m.spin += dt * 9; if (m.pos.y < 0 && m.v.y < 0 && m.dead < 1.6) { m.pos.y = 0; m.v.y *= -0.45; m.v.x *= 0.7; m.v.z *= 0.7; if (Math.abs(m.v.y) < 2) m.spin -= dt * 9; } if (m.dead > 1.6) m.pos.y -= dt * 5; if (m.dead > 2.4) m.on = false; } });
    if (S.phase === 'p1' && !S.ramp && S.pt > 100 && (S.auto += dt) > 16) { S.auto = 0; const i = S.lamps.indexOf(false); if (i >= 0) { lampHit(i, ...[[-10, -21], [10, -21], [0, -33]][i]); say('tietie', '接触不良，自己亮了一盏。', 2); } }
    if (S.phase === 'p2' && S.pt > 95 && (S.auto += dt) > 14) { S.auto = 0; const i = S.medals.indexOf(false); if (i >= 0) { medalHit(i, L.medal[i].x, L.medal[i].z); line('rust', 'tietie', '勋章生锈了，自己掉了一枚。', 2); } }
    if (S.phase === 'p4') { const sp = S.mad ? 1.15 : 0.62; L.boss.vx = 0; L.boss.x = Math.sin(S.pt * sp) * 5.4; L.boss.z = -18.6 + Math.sin(S.pt * sp * 0.6) * 1.4; if (S.pt > 80 && S.hp > 1 && (S.auto += dt) > 10) { S.auto = 0; S.hp--; } }
    T.update(S.phase === 'walk' ? 0 : dt);
    for (const h of T.hits.slice()) hit(h);
    // 出口道的弹射（每边一次，得分后补满）
    balls.forEach((q) => { if (q.mode !== 'play') return; for (const s of [0, 1]) { const k = L.kick[s]; k.on = false; if (Math.sign(q.x) === (s ? 1 : -1) && Math.abs(q.x) > 8.9 && Math.abs(q.x) < 11.3 && q.z > -2.6 && q.z < 0.5 && q.vz > 0 && (S.kb[s] || S.phase === 'p4')) { S.kb[s] = 0; q.vz = -33; q.vx = 0; A.kick[s].k = 1; sfx('pinLaunch', at(q), 0.9, 1.3); FX('sparks', at(q, 0.6), null, 12); game.shake(0.15); game.vibrate(q.p.id, 90); msg('救回来了！', 1.2); line('kb', 'bubu', '弹回来了！吓死我了！', 1.6); } } });
    // 阶段推进
    const q0 = balls[0]; if (S.phase === 'p1' && S.ramp && q0.z < -57.5) { nextPhase('p2'); flow.reach(2); msg('上层！', 2, true); sfx('checkpoint'); say('bubu', '上来了！那五块牌子是什么？', 2.2); }
    if (S.phase === 'swap') { const q = q0, k = Math.min(1, S.pt / 1.4); q.held = true; q.x = damp(q.x, 0, 3, dt); q.z = damp(q.z, -66, 3, dt); q.y = R + Math.sin(k * PI / 2) * 2.4; q.vx = 6; if (S.pt > 1.5) line('swap', 'tietie', '轮到我了。请让一下。', 1.8); if (S.pt > 2.5) { q.y = R; startP3(); } } else balls.forEach((q) => { if (q.mode === 'play' || q.mode === 'lane') q.y = R; });
    if (S.phase === 'win') { balls.forEach((q, i) => { const a = S.pt * 4 + i * PI, r = 5 - Math.min(4, S.pt * 1.6); q.x = damp(q.x, Math.cos(a) * r, 5, dt); q.z = damp(q.z, -24 + Math.sin(a) * r, 5, dt); q.y = damp(q.y, 3.4, 3, dt); q.vx = -Math.sin(a) * 9; q.vz = Math.cos(a) * 9; }); A.boss.g.rotation.z += dt * 2.4; A.boss.g.position.y -= dt * 3; if (Math.random() < dt * 5) { const p = V(rnd(-9, 9), rnd(1, 4), rnd(-38, -6)); FX('burst', p, pick(['#ff6a4a', '#5a9cff', '#ffd060']), 26); sfx('jackpot', p, 0.4, rnd(0.9, 1.3)); } if (S.pt > 2.9 && !S.fin) { S.fin = true; finale(); } }
    if (S.out) { S.out += dt; balls.forEach((q, i) => { q.held = true; q.x = damp(q.x, i ? 1.2 : -1.2, 5, dt); q.y = 1.4 + Math.abs(Math.sin(S.out * 2.4 + i)) * 3; q.x += Math.sin(S.out * 3 + i * PI) * dt * 9; q.z = -46 - S.out * 13; q.vz = -24; }); }
    // 画面
    S.cartZ = damp(S.cartZ, S.phase === 'walk' ? 5 : clamp(S.focus.z + 3.2, -84, 2), 5, dt); A.cart.g.position.set(-13.8, 1.72, S.cartZ);
    balls.forEach((q) => { const m = q.m; if (!m.mesh.visible) return; q.y ??= R; m.mesh.position.set(q.x, q.y, q.z); m.blob.position.set(q.x, q.mode === 'wait' ? 0.34 : 0.03, q.z); const s = q.held && !S.out && S.phase !== 'swap' ? 0 : q.sp; if (s > 0.1) { W.set(q.vz, 0, -q.vx).normalize(); m.mesh.quaternion.premultiply(dq.setFromAxisAngle(W, s * dt / R)); } q.glow = Math.max(0, q.glow - dt * 3); m.m.uniforms.uK.value = Math.max(q.glow, q.dashT > 0 ? 0.8 : 0) + (q.hook ? 0.35 : 0); const ready = q.mode === 'play' && q.cd <= 0; if (q.mode === 'play' && S.phase !== 'win' && S.phase !== 'swap') set.ring(q.x, 0, q.z, 1.25, ready ? 1 : 3, q.p.id ? [0.02, 0.5, 0.42] : [0.95, 0.26, 0.02], ready ? 1 : 0.6, 1 - clamp(q.cd / 1.5, 0, 1)); });
    A.fl.forEach(({ f, g }) => { g.rotation.y = f.side * f.a; });
    A.bump.forEach((a) => { a.k = Math.max(0, a.k - dt * 5); a.top.position.y = 0.95 - a.k * 0.28; a.top.scale.setScalar(1 + a.k * 0.16); a.cap.emissiveIntensity = 0.45 + a.k * 5 + 0.25 * Math.sin(S.t * 3 + a.c.x); });
    A.sling.forEach((a) => { a.k = Math.max(0, a.k - dt * 7); a.band.position.x = a.x - a.s * a.k * 0.5; a.m.color.setRGB(0.6 + a.k * 5, 0.5 + a.k * 4, 0.3 + a.k * 2); });
    A.post.forEach((a, i) => { const near = balls.some((q) => q.mode === 'play' && Math.hypot(q.x - a.c.x, q.z - a.c.z) < 7.6), mg = S.op === 0; a.m.emissive.setHex(mg ? 0x38e0cc : 0xff9a3c); a.m.emissiveIntensity = damp(a.m.emissiveIntensity, near ? 3.4 : 0.9 + 0.3 * Math.sin(S.t * 2 + i), 8, dt); });
    A.lamp.forEach((a, i) => { a.k = Math.max(0, a.k - dt * 4); a.g.children.forEach((m) => (m.position.z = -a.k * 0.25)); a.m.emissiveIntensity = S.phase === 'p1' && !S.lamps[i] ? 0.5 + 0.5 * Math.sin(S.t * 6) : S.lamps[i] ? 1.8 : 0.1; });
    A.medal.forEach((a, i) => { a.y = damp(a.y, S.medals[i] ? -1.75 : 0, 14, dt); a.g.position.y = a.y; a.m.emissiveIntensity = S.phase === 'p2' ? 0.5 + 0.4 * Math.sin(S.t * 5 + i) : 0.15; });
    A.gate.position.y = damp(A.gate.position.y, L.rampGate.on ? 0 : -1.4, 8, dt); A.kick.forEach((a, i) => { a.k = Math.max(0, a.k - dt * 3); a.g.position.z = -0.9 - a.k * 1.6; const v = S.kb[i] || S.phase === 'p4' ? 1 : 0; a.m.color.setRGB(0.15 + v * 3.6, 0.12 + v * 0.6, 0.1 + v * 0.3); });
    A.stop.position.y = damp(A.stop.position.y, L.stop.on ? 0 : -2, 6, dt); if (balls.every((q) => q.mode !== 'lane')) A.plunger.position.z = damp(A.plunger.position.z, 2.2, 10, dt);
    { const o = A.boss, up = S.phase === 'p4'; if (!up && S.phase !== 'win') o.g.position.y = -7; o.cd = (o.cd ?? 0) - dt; o.k = Math.max(0, o.k - dt * 3); if (up) { o.g.position.set(L.boss.x, damp(o.g.position.y, 0, 5, dt), L.boss.z); o.tilt.rotation.x = -0.42 - o.k * 0.5; o.g.rotation.y = Math.sin(S.t * 1.3) * 0.2 + Math.sin(S.t * 40) * o.k * 0.3; o.m.emissiveIntensity = 0.12 + o.k * 1.6; } }
    for (const r of S.ring) { r.t += dt * 2.6; set.ring(r.x, 0, r.z, 1.4 + r.r * ease(Math.min(1, r.t)), 2, r.c, 1 - r.t); } S.ring = S.ring.filter((r) => r.t < 1); set.endRings();
    Lf.intensity = damp(Lf.intensity, 0, 9, dt); const pul = 1 + 0.12 * Math.sin(S.t * 4) + (S.flash > 0 ? 0.6 * Math.sin(S.t * 34) : 0); if (game.shared) { Lr.position.z = Lb.position.z = S.focus.z - 2; } Lr.intensity = 150 * pul; Lb.intensity = 190 * pul; A.neon[0].color.setRGB(4.2 * pul, 0.5 * pul, 0.5 * pul); A.neon[1].color.setRGB(0.4 * pul, 1.4 * pul, 5 * pul);
    const party = S.flash > 0, wv = (n, i) => 0.5 + 0.5 * Math.sin(S.t * n + i * 0.9); A.lights((g, i) => { if (party) return wv(26, i) > 0.5 ? 1 : 0.1; if (g === 'ramp') return S.ramp ? wv(9, -i) : 0.05; if (g.startsWith('lamp')) { const k = +g[4]; return S.lamps[k] ? 1 : S.phase === 'p1' ? wv(6, 0) : 0.1; } if (g.startsWith('medal')) { const k = +g[5]; return S.medals[k] ? 0.05 : S.phase === 'p2' ? wv(7, k) : 0.1; } if (g.startsWith('kb')) return S.kb[+g[2]] ? 1 : 0.05; if (g === 'arrow') return wv(5, -i) * 0.8; return wv(3, i) * 0.7; }, dt);
    const ph = S.phase, dots = ph === 'p1' ? S.lamps : ph === 'p2' ? S.medals : ph === 'p3' ? men.map((m) => !m.up) : ph === 'p4' ? Array.from({ length: 12 }, (_, i) => i >= S.hp) : [];
    A.dmd({ show: !!game.shared && !game.cut, score: S.score.toLocaleString('en-US'), big: S.msgT > 0 ? S.msg : S.combo > 2 ? `连击 ${S.combo}` : ph === 'p1' ? (S.ramp ? '上坡道' : '点灯') : ph === 'p2' ? '勋章' : ph === 'p3' ? '撞兵' : ph === 'p4' ? '砸他' : '', line: S.combo > 5 ? `分数 ×${1 + Math.min(4, Math.floor(S.combo / 5))}` : `漏球 ${S.drains}`, dots, flash: S.flash > 0 }, dt);
    army.update(dt, game.cut ? [game.cut.camera.position] : [bubu.pos, tie.pos]); tasks();
  } });

  flow.hint(() => S.phase === 'walk' && flow.ready, 'bubu', '我进弹珠，你坐左边那辆小车。'); flow.hint(() => S.phase === 'p1' && !S.ramp, 'tietie', '球滚到挡板尖上再按，会打得更偏。'); flow.hint(() => S.phase === 'p1' && S.ramp, 'bubu', '用右边挡板打！往左上去！');
  flow.hint(() => S.phase === 'p2', 'tietie', '靠近柱子按住“飞针”，能荡起来。'); flow.hint(() => S.phase === 'p3', 'bubu', '吸住柱子，推着摇杆松手！'); flow.hint(() => S.phase === 'p4', 'bubu', '按“冲”撞他！撞得更狠！', 25);

  flow.start([
    { from: [-7, 9, -24], to: [7, 12, -34], look: [0, 0, -46], lookTo: [0, 3, -84], time: 3.4, focus: 40, say: ['bubu', '弹珠台！怎么是他的脸？', 2.2], onStart() { S.flash = 3; sfx('jackpot', V(0, 0, -40), 0.6); } },
    { from: [0, 5.4, 28.4], to: [0, 5.0, 27.4], look: [0, -0.5, 19], lookTo: [0, -0.2, 17.5], time: 2.8, focus: 8, say: ['tietie', '路被它挡住了。只能打通关。', 2.4] },
  ]);

  // ==================== 调试 ====================
  const solve = { seats() { S.seat = [true, true]; marble0.mesh.visible = marble0.blob.visible = false; }, lamps() { S.lamps.fill(true); S.ramp = true; L.rampGate.on = false; }, medals() { S.medals.fill(true); L.medal.forEach((m) => (m.on = false)); }, men() { men.forEach((m) => { m.up = m.on = false; m.c.on = false; }); }, boss() { S.hp = 1; } };
  function goto(i) {
    flow.ready = true; S.lamps.fill(false); S.medals.fill(false); L.medal.forEach((m) => (m.on = true)); S.ramp = false; L.rampGate.on = true; S.rush = false; S.auto = S.over = 0; S.hp = 12; S.mad = false; S.guarded = false; L.boss.on = L.stop.on = false; men.forEach((m) => { m.up = m.on = false; m.c.on = false; }); players.forEach((p) => { p.rider = null; p.reset([0, 0.1, 20]); }); if (!i) { game.checkpointIndex = 0; return; } solve.seats(); if (!game.shared) game.shareView(view); game.checkpointIndex = i;
    if (i === 1) startP1(); if (i === 2) { solve.lamps(); assign(1); nextPhase('p2'); const q = balls[0]; toLane(q); Object.assign(q, { x: -9.4, z: -58.5, vx: 6, vz: -24, mode: 'play', held: null }); } if (i >= 3) { solve.lamps(); solve.medals(); } if (i === 3) startP3(); if (i === 4) { solve.men(); startP4(); } camReset(); game.checkpointIndex = i;
  }
  game.x3b = { goto, solve, S, T, L, balls, men, A, launch };
}

export default { id: 'x3b', index: 3, title: '老弹珠台', subtitle: '过去的唯一办法：打通关', music: 'pinball', assets: [], build };
