// 第四章 · 冰箱里
// 规则：“水枪”喷出的水落在冷东西上就结冰；“泡泡”飘进冷风就冻成冰球。冰面打滑。
// ── 节拍（朝 -Z）──
// 认识  A  y0    z  14→-26   按亮冰箱灯；铁铁把水面冻成路；布布站在滴水口上，铁铁喷出冰柱把她顶上去         CP0
// 展开  B  y5.2  z -26→-40   布布往冷风里吹泡泡冻成冰球，铁铁用水枪把球冲去砸霜墙                         CP1
//       C  y5.2  z -40→-60   “汤锅冰壶”：铁铁在前头铺冰，布布在后头推热汤锅，化开冰瀑布                    CP2
//       D  y5.2  z -60→-90   布布上高台放冰球滚下滑梯，铁铁掐着点冻住水沟（五秒就化），三下砸开冻盖子      （同 CP2）
// 反转  E  y5.2  z -92→-136  停电，冰只能撑三秒半，走过的路在消失；一人踩总闸，一人冲旋钮，重新制冷        CP3
// 高潮  F  冰滑道 540 长      两人踩着大冰球往下滚：铁铁冻水沟，布布吹冰球砸墙，一起跳胡萝卜              CP4
// 纽扣 7。无用互动：果冻会弹会唱、剩菜盒一碰就响、冰箱灯按钮可以反复按。
import * as THREE from 'three';
import { createKit, nearFade, V, PI, TAU, clamp, lerp, damp, smooth, rnd, mtx, Bag, rbox, cyl, lathe, tube, ball, ring, plate, canvasTex, HAND, G, pot, lemon, waveAt, grid } from './x4a-kit.js';
import { createIce, iceMaterial, frostRock } from './x4b-ice.js';
import { fridgeMats, carton, eggs, jellyGeo, cheese, cabbage, carrot, carrotGeo, bottle, vent, frostPatch } from './x4b-set.js';
import { jar } from './x4a-set.js';
import { createSlide } from './x4b-slide.js';

const SH = 5.2, HI = 10.4;
export default {
  id: 'x4b', index: 4, title: '冰箱里', subtitle: '水落上去就结冰，泡泡一冻就成球', music: 'ice',
  assets: ['lemon', 'food_lime_01', 'food_apple_01', 'jug_01', 'pot_enamel_01', 'yellow_onion'],

  build(game) {
    const S = game.x4b = { flags: {}, solve: {} };
    const X = createKit(game, S, { seed: 57 }), { scene, stage, fx, audio, mats, players, B, T, K, M, F, tools, sfx, say } = X, f = S.flags, Q = fridgeMats(M), I = createIce(X), at = X.at; S.I = I; for (const m of [Q.milk, Q.juice, Q.jelly, Q.white, Q.rail, Q.glassG, Q.cheese, K.blue, Q.leaf, Q.leafW]) nearFade(m, 1.6, 4.2);
    const cold = { background: '#0d1a26', fog: ['#22394a', 40, 170], hemi: ['#c4e2f8', '#3d6078', 0.72], sun: { color: '#eaf5ff', intensity: 2.5, dir: [0.4, 0.86, 0.36] }, exposure: 1.0, bloom: { strength: 0.34, threshold: 1 }, dof: { focusRange: 8, strength: 0.6 }, vignette: 0.26, tint: '#f1f9ff', env: 0.95 };
    const MOOD = { cold, dark: { ...cold, background: '#050a12', fog: ['#0a141f', 20, 110], hemi: ['#6f93b8', '#1c2a38', 0.6], sun: { color: '#8fb8e4', intensity: 1.1, dir: [0.4, 0.86, 0.36] }, exposure: 1.1, vignette: 0.42, env: 0.4 },
      off: { ...cold, background: '#120d10', fog: ['#2a2024', 30, 130], hemi: ['#d8c8c4', '#5a4444', 0.95], sun: { color: '#ffcfa4', intensity: 2.6, dir: [0.5, 0.8, 0.4] }, exposure: 1.12, tint: '#fff6f0', env: 0.7 }, slide: { ...cold, background: '#0a1c2e', fog: ['#174c78', 46, 210], sun: { color: '#e4f4ff', intensity: 2.7, dir: [0.35, 0.85, 0.45] }, dof: { focusRange: 18, strength: 0.35 } } };
    let mood = 'dark'; stage.setMood(MOOD.dark);
    game.setPath([[0, 0, 12], [0, 0, -10], [1, 0, -23], [0, SH, -30], [0, SH, -42], [3, SH, -49], [-2, SH, -57], [0, SH, -66], [0, SH, -80], [-2, SH, -92], [0, SH, -110], [0, SH, -134], [0, SH - 4, -170], [0, -20, -400]]);
    X.cp([0, 0, 9], [[-1.4, 0.1, 9], [1.4, 0.1, 9]], -8); X.cp([0, SH, -28.6], [[-1.4, SH + 0.1, -28.4], [1.4, SH + 0.1, -28.4]], -2); X.cp([4, SH, -68.6], [[3, SH + 0.1, -68.8], [5.2, SH + 0.1, -68.8]], -2); X.cp([-7.5, SH, -94], [[-9, SH + 0.1, -94], [-6.4, SH + 0.1, -94]], -2); X.cp([0, SH, -133], [[-1.6, SH + 0.1, -132], [1.6, SH + 0.1, -132]], -400);
    X.tomSpots([[7.4, 0, 4.4, -0.7], [6.6, SH, -30, -0.8], [7.6, SH, -63.6, -0.7], [5.4, SH, -92.4, -0.5], [-6, SH, -131, 0.6]]); X.tomLines = ['我冷！我真的冷！', '别喷了，要结冰的！', '冻住了我就不走了啊！', '叮……叮……（牙齿打架）'];

    // ═════ 外壳 ═════
    const shellRun = (z0, z1, y0, top, far) => { const b = X.section(z0, z1, far), s = X.shell(b), L = z0 - z1, zc = (z0 + z1) / 2, h = top - y0;
      for (const e of [-1, 1]) { s.add(Q.wall, new THREE.PlaneGeometry(L, h), [e * 13.2, y0 + h / 2, zc], [0, -e * PI / 2, 0], 1, 0); for (let y = y0 + 2.6; y < top - 1; y += 5.2) { s.add(Q.white, rbox(0.7, 0.55, L, 0.2, 2), [e * 13, y, zc]); s.add(Q.groove, rbox(0.1, 0.18, L, 0.03), [e * 13.12, y - 0.42, zc]); } }
      s.add(Q.wall, new THREE.PlaneGeometry(27, L), [0, top, zc], [PI / 2, 0, 0], 1, 0); return b; };
    const A = shellRun(16, -26, -5, 17), Bz = shellRun(-26, -60, 0, 20), D = shellRun(-60, -92, 0, 21), E = shellRun(-92, -138, 0, 21);
    X.hit([-13.6, 10, -60], [0.8, 60, 170], { s: 'metal' }); X.hit([13.6, 10, -60], [0.8, 60, 170], { s: 'metal' }); X.hit([0, 8, 14.6], [27, 20, 0.8], { noCam: true });
    // 灯条：后墙上一排，亮度跟着剧情
    const led = Q.led; led.userData.noShadow = true; const LED = { k: 0.06 }; for (const [b, z0, z1] of [[A, 8, -22], [Bz, -30, -56], [D, -64, -88], [E, -96, -132]]) for (const e of [-1, 1]) { b.add(led, rbox(0.16, 0.5, z0 - z1, 0.06), [e * 12.7, b === A ? 11.4 : 16, (z0 + z1) / 2]); }
    for (const [b, x, y, z, r] of [[A, 7, 9, -8, -0.9], [Bz, 7, 13, -46, -0.9], [D, 7, 14, -76, -0.9], [E, 7, 14, -112, -0.9]]) X.shaft(b, [x, y, z], [0, 0.1, r], 7, 16, '#d8f0ff', 0.1);
    const deck = (b, z0, z1, y, h, o = {}) => { X.slab(b, o.m ?? Q.shelf, [0, y - h / 2, (z0 + z1) / 2], [26.6, h, z0 - z1], { r: 0.12, uv: 0 }); b.add(Q.rail, rbox(26.6, 0.34, 0.34, 0.12, 2), [0, y - 0.16, z0 - 0.05]); if (!o.plain) for (let z = z0 - 1.5; z > z1 + 0.6; z -= 1.5) b.add(Q.groove, rbox(26, 0.03, 0.07, 0.01), [0, y + 0.004, z]); };

    // ═════ A 门口、化霜水、滴水口 ═════
    deck(A, 15, -3, 0, 5); deck(A, -15, -26, 0, 5); A.add(Q.groove, rbox(26.6, 0.3, 12, 0.05), [0, -4.2, -9]); X.hit([0, -4.3, -9], [26.6, 0.4, 12.2]);
    const p1 = X.pool({ geo: grid(26.6, 12, 26, 14), pos: [0, -0.19, -9], depth: 3.4, absorb: 0.24, amp: 0.05, flow: [0.02, 0.03], shallow: '#7fd4e6', deep: '#0f4f74', caustic: 1.1, bump: 0.26 }, -13.3, 13.3, -15, -3, -0.19, A); game.water({ pos: [0, -2.2, -9], size: [26.6, 3.8, 12], level: -0.19, heightAt: (x, z) => waveAt(x, z, game.time, 0.05) });
    const F1 = I.field({ x0: -13.3, x1: 13.3, z0: -15, z1: -3, y: -0.19, parent: A, r: 1.7 });
    // 门框和灯按钮
    A.add(Q.white, rbox(1.4, 22, 1.4, 0.3, 2), [-12.6, 6, 13.6]).add(Q.white, rbox(1.4, 22, 1.4, 0.3, 2), [12.6, 6, 13.6]); const btn = X.rig((b) => { b.add(Q.white, rbox(2.2, 2.6, 0.5, 0.3, 2), [0, 0, -0.3]); b.add(K.yellow, cyl(0.62, 0.5, 28), [0, 0, 0.1], [PI / 2, 0, 0]); }, A); btn.position.set(-9.4, 2.1, 1.2); btn.rotation.y = 0; A.add(Q.white, rbox(2.6, 2, 0.9, 0.2, 2), [-9.4, 1, 0.8]); X.hit([-9.4, 1.6, 0.7], [2.6, 3.4, 1.1]);
    { const s = X.board('灯', 1.3, 1.1, { bg: '#ffffff', fg: '#1f4f86' }); s.position.set(-9.4, 4.1, 1.0); A.group.add(s); }
    let pressT = 0, presses = 0; const light = (quiet) => { presses++; pressT = 0.3; if (!f.light) { f.light = 1; if (!quiet) { sfx('flashOn', btn.position); S.obj('铁铁按住“水枪”，把水面冻成路'); say('bubu', '亮了！原来关了门，灯真的会灭。', 2.4); } } else if (!quiet) { sfx('flashOff', btn.position); LED.flick = 0.4; if (presses === 3) say('tietie', '别玩灯。费电。', 1.6); } };
    for (const by of ['needle', 'magnet']) game.target({ by, kind: 'tap', pos: [-9.4, 2.2, 1.5], range: 3.4, label: '按灯', canUse: () => !f.power, onStart: () => light() });
    // 滴水口：喷一喷，冰柱往上长。上头没人就只长一个台阶高，等人站上去
    const pillar = (b, x, z, y, max) => { const P = { x, z, y, h: 0, max, v: 0, t: 0 }; const mat = iceMaterial({ tint: '#bfe6f6' }); const g = lathe([[0, 0], [1.62, 0], [1.5, 0.1], [1.34, 0.3], [1.42, 0.5], [1.3, 0.72], [1.44, 0.9], [1.4, 1.0], [0, 1.0]], 22); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.position.set(x, y, z); (b.group ?? b).add(m); P.mat = mat;
      const col = X.drum([x, y - 1, z], 1.42, 2, { moving: true, noJet: true, noCam: true, noBubble: true }); b.add(Q.groove, ring(1.75, 0.09, 6, 32), [x, y + 0.03, z], [PI / 2, 0, 0]); b.add(Q.white, lathe([[0, 0], [0.5, 0.1], [0.6, 0.6], [0.24, 0.9], [0, 0.9]], 18), [x, y + max + 5.4, z]); const drop = X.mesh(ball(0.13, 8, 6), K.water, [x, 0, z], b, false); const top = X.mesh(new THREE.CircleGeometry(1.4, 28).rotateX(-PI / 2), Q.frost, [x, y, z], b, false);
      tools.wet({ pos: () => V(x, y + 0.5 + Math.min(P.h * 0.3, 1.2), z), r: 1.3, aim: 1.7, range: 11, on: () => I.cold && P.on !== false, hit: (dt) => { P.t = 0.25; } });
      P.set = (h) => { P.h = h; }; P.step = (dt, t) => { P.t -= dt; const on = players.some((p) => p.alive && Math.hypot(p.pos.x - x, p.pos.z - z) < 1.7 && p.pos.y > y + P.h - 0.5), cap = on ? max : 0.7, up = P.t > 0 && P.h < cap; P.v = damp(P.v, up ? 2.3 : P.h > cap + 0.1 ? -1.8 : P.h > 0 && P.t <= 0 ? -0.42 : 0, 6, dt); P.h = clamp(P.h + P.v * dt, 0, max); m.scale.y = Math.max(0.02, P.h); m.visible = P.h > 0.03; top.position.y = y + P.h + 0.012; col.setPose([x, y + P.h - 1 - (P.h < 0.04 ? 0.05 : 0), z]); mat.userData.u.uT.value = t; if (up && Math.random() < dt * 7) { sfx('freeze', V(x, y + P.h, z), { volume: 0.35, pitch: 0.8 + P.h * 0.08 }); fx.burst(V(x, y + P.h, z), '#e8faff', 5); } const k = (t * 0.7 + x) % 1; drop.position.y = lerp(y + max + 5.3, y + P.h, k * k); drop.visible = I.cold; }; P.col = col; return P; };
    const PL1 = pillar(A, 1.5, -24.1, 0, SH + 0.35), PL2 = pillar(D, -2.2, -65.4, SH, HI - SH + 0.35); S.PL = [PL1, PL2];
    // 保鲜抽屉：透明前脸，里头是菜
    X.hit([0, SH / 2, -43], [26.6, SH, 34]); A.add(Q.white, rbox(26.6, 0.7, 0.8, 0.2, 2), [0, SH - 0.36, -26.1]); for (const e of [-1, 1]) { const q = A.at([e * 6.6, 0, -27.4]); cabbage(q.at([e * -3.2, 0.2, -0.4]), Q, 2.1); cabbage(q.at([e * 2, 0.2, -0.2]), Q, 1.8); for (let i = 0; i < 4; i++) carrot(q.at([-1.6 + i * 0.95, 0.5 + (i % 2) * 0.8, 0.4], [0, 0, PI / 2 + rnd(-0.2, 0.2)]), Q, 0.5, 3.6); }
    A.add(new THREE.MeshPhysicalMaterial({ color: '#cfeaf2', roughness: 0.06, transparent: true, opacity: 0.24, depthWrite: false, envMapIntensity: 2 }), rbox(26.4, 4.4, 0.2, 0.08), [0, 2.3, -26.05]); A.add(Q.groove, new THREE.PlaneGeometry(26.6, 5), [0, 2.5, -29.4], undefined, 1, 0); for (const e of [-1, 1]) A.add(Q.rail, rbox(5, 0.4, 0.5, 0.18, 2), [e * 6.6, 3.7, -25.8]);
    carton(A.at([9.8, 0, 9.6], [0, -0.5, 0]), Q, K, Q.milk, 4.4, 7.4, 4.4, K.red); X.hit([9.8, 4.4, 9.6], [4.4, 8.8, 4.4], { rot: [0, -0.5, 0], s: 'paper' }); bottle(A.at([-10.4, 0, 8.4]), Q, K, 9, 1.4, Q.sauce); X.drum([-10.4, 4.5, 8.4], 1.4, 9); eggs(X, A, Q, 9.8, 0, -20.4, 3, 4, [2, 7]); X.hit([9.8, 0.8, -20.4], [5.6, 1.6, 7.2], { s: 'paper' });
    A.add(Q.left, rbox(4, 0.4, 3.2, 0.1), [-9.6, 2.5, -20]).add(Q.white, rbox(3.9, 2.3, 3.1, 0.3, 2), [-9.6, 1.15, -20]); X.hit([-9.6, 1.35, -20], [4, 2.7, 3.2]); { let cd = 0; const go = () => { if (game.time < cd) return; cd = game.time + 5; sfx('boxOpen', V(-9.6, 2.6, -20)); say('tomato', ['那盒别碰。它在动。', '它又动了。真的。', '……它刚才说话了？'][(S.lf = (S.lf ?? -1) + 1) % 3], 2); }; const s = X.board('', 2.6, 1.2, { lines: ['剩菜', '别问几号的'], bg: '#f2efe4', fg: '#c2311f' }); s.rotation.x = -PI / 2; s.position.set(-9.6, 2.72, -20); A.group.add(s); game.add({ update() { if (players.some((p) => p.alive && p.grounded && Math.abs(p.pos.x + 9.6) < 1.9 && Math.abs(p.pos.z + 20) < 1.6 && p.pos.y > 2.4)) go(); } }); }
    frostPatch(X, A, [-13, 9, -10], [0, PI / 2, 0], 14, 9); frostPatch(X, A, [13, 8, -16], [0, -PI / 2, 0], 16, 8);

    // ═════ B 冷风口、霜墙 ═════
    deck(Bz, -26, -60, SH, 0.5); vent(Bz.at([0, SH + 5.6, -28.6], [0.5, PI, 0]), Q, K, 8, 2.4); Bz.add(Q.white, rbox(0.5, 9, 0.5, 0.1), [-4.6, SH + 8, -28.4]).add(Q.white, rbox(0.5, 9, 0.5, 0.1), [4.6, SH + 8, -28.4]);
    const W1 = I.wind({ x0: -4.4, x1: 4.4, y0: SH, y1: SH + 5, z0: -34.4, z1: -30.4, dir: [0, -0.1, -1], push: 4 });
    const breakable = (b, pos, w, h, hp, need) => { const g = new THREE.Group(), mat = iceMaterial({ tint: '#d2eefa', rough: 0.3 }); g.position.set(...pos); const parts = []; const nx = Math.round(w / 1.3), ny = Math.round(h / 1.2); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const m = new THREE.Object3D(); m.position.set((i - (nx - 1) / 2 + (j % 2 ? 0.24 : -0.24)) * (w / nx) * 0.94, (j + 0.42 + rnd(-0.15, 0.15)) * (h / ny), rnd(-0.2, 0.2)); m.scale.set(rnd(0.95, 1.3), rnd(0.85, 1.25), rnd(0.7, 1.0)); m.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3)); parts.push(m); } const merged = mergeInst(parts, mat); g.clear(); g.add(merged); (b.group ?? b).add(g); const col = X.hit([pos[0], pos[1] + h / 2, pos[2]], [w, h, 1.4], { s: 'metal' }); const o = { g, col, hp, max: hp, dead: false, pos: V(pos[0], pos[1] + h / 2, pos[2]), mesh: merged, n: parts.length, shake: 0, need }; walls.push(o); return o; };
    const walls = [], rockG = frostRock(2); const mergeInst = (parts, mat) => { const m = new THREE.InstancedMesh(rockG, mat, parts.length); parts.forEach((p, i) => { p.updateMatrix(); m.setMatrixAt(i, p.matrix); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m; };
    const crack = (w, quiet) => { if (w.dead) return; w.hp--; if (quiet) w.hp = 0; w.shake = 0.4; const zero = new THREE.Matrix4().makeScale(0, 0, 0); const k = w.n * (1 - w.hp / w.max); for (let i = 0; i < k; i++) w.mesh.setMatrixAt((i * 7) % w.n, zero); w.mesh.instanceMatrix.needsUpdate = true; if (!quiet) { I.chunks(w.pos, 20, 0.34, V(0, 0, -4)); sfx('iceCrack', w.pos, { pitch: 0.7 }); game.shake(0.35, w.pos); } if (w.hp <= 0) { w.dead = true; w.col.enabled = false; w.g.visible = false; if (!quiet) { I.chunks(w.pos, 32, 0.46, V(0, 0, -5)); sfx('explosion', w.pos, { volume: 0.4, pitch: 1.7 }); } w.done?.(quiet); } }; S.crack = crack; S.walls = walls;
    I.onSmash = (b, c, v) => { const w = walls.find((q) => q.col === c && !q.dead); if (!w || v < w.need) return false; crack(w); I.shatter(b); return true; };
    const FW = breakable(Bz, [0, SH, -39], 8.4, 6, 2, 4.4); const block = (b, x0, x1, z, d, h, m, cap) => { const n = Math.max(1, Math.round((x1 - x0) / 4.6)), w = (x1 - x0) / n; for (let i = 0; i < n; i++) carton(b.at([x0 + (i + 0.5) * w, SH, z]), Q, K, m[i % m.length], w - 0.16, h, d, cap); X.hit([(x0 + x1) / 2, SH + h / 2 + 4, z], [x1 - x0, h + 8, d], { s: 'paper', noCam: true }); };
    block(Bz, -13.2, -4.2, -39.2, 3.4, 7.2, [Q.milk, Q.juice], K.red); block(Bz, 4.2, 13.2, -39.2, 3.4, 7.2, [Q.juice, Q.milk], K.green);
    Bz.add(Q.cola, new THREE.CylinderGeometry(1.5, 1.5, 4.8, 32, 1, true), [-11.7, SH + 2.6, -31], [0, 0.8, 0], 1, 0).add(Q.rail, lathe([[0, 0.05], [1.3, 0], [1.5, 0.25], [1.5, 4.95], [1.3, 5.2], [1.1, 5.1], [0, 5.1]], 32), [-11.7, SH, -31]); X.drum([-11.7, SH + 2.6, -31], 1.52, 5.2); bottle(Bz.at([11.8, SH, -34]), Q, K, 9.4, 1.4, Q.pickle); X.drum([11.8, SH + 4.6, -34], 1.4, 9.2); X.model('food_apple_01', [9.2, SH, -28.4], 0.5, 1.2, Bz, (b) => b.add(K.red, ball(1), [0, 0.9, 0])); X.drum([9.2, SH + 0.9, -28.4], 1.0, 1.8);

    // ═════ C 汤锅冰壶 ═════
    const F2 = I.field({ x0: -13.2, x1: 13.2, z0: -58, z1: -41, y: SH, floor: true, life: 17, parent: Bz, r: 1.8, cell: 0.5 });
    const OB = [[-13.2, -0.6, -49.6, -46.2], [4.4, 13.2, -54.4, -51.2]]; block(Bz, -13.2, -0.6, -47.9, 3.4, 5.4, [Q.juice, Q.milk, Q.juice]); { const [x0, x1, z0, z1] = OB[1]; eggs(X, Bz, Q, (x0 + x1) / 2, SH, (z0 + z1) / 2, 5, 2, [3]); X.hit([(x0 + x1) / 2, SH + 1.1, (z0 + z1) / 2], [x1 - x0, 2.2, z1 - z0], { s: 'paper' }); }
    const POT = { x: -7.4, z: -43.6, vx: 0, vz: 0, r: 2.15, on: true, melt: 0 }; const potG = X.rig((b) => { pot(b, K.red, K.enamel, 2.1, 2.1); b.add(Q.broth, cyl(1.96, 0.1, 36), [0, 1.8, 0]); for (let i = 0; i < 5; i++) { const a = i * 1.3; b.add([Q.carrot, Q.leafW, Q.sausage][i % 3], ball(0.28, 10, 8), [Math.cos(a) * 1.1, 1.86, Math.sin(a) * 1.1], undefined, [1, 0.6, 1]); } }); const potC = X.drum([POT.x, SH + 1.15, POT.z], 2.1, 2.3, { moving: true, noCam: true, noJet: true });
    const setPot = () => { potG.position.set(POT.x, SH + 0.02, POT.z); potC.setPose([POT.x, SH + 1.17, POT.z]); }; setPot(); const potRing = X.mesh(new THREE.RingGeometry(2.3, 2.55, 40).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#ff9a4a', transparent: true, opacity: 0.6, depthWrite: false }), [0, 0, 0], scene, false);
    tools.wet({ pos: () => V(POT.x, SH + 1.2, POT.z), r: 2, aim: 0, on: () => POT.on && at(1), hit: (dt, d) => { if (F2.ice(POT.x, POT.z)) { POT.vx += d.x * 3 * dt; POT.vz += d.z * 3 * dt; } } });
    const FALL = { x: -4, z: -59.2, w: 9.6, h: 7, k: 1 }; const iceFall = new THREE.Group(); { const mat = iceMaterial({ tint: '#a9dcf2', rough: 0.14 }); S.fallMat = mat; const L = []; for (let i = 0; i < 26; i++) { const x = (i / 25 - 0.5) * FALL.w, h = rnd(4.6, 7.4); L.push([[x, h / 2, rnd(-0.5, 0.5)], [rnd(-0.05, 0.05), rnd(0, 3), rnd(-0.05, 0.05)], [rnd(0.5, 0.9), h, rnd(0.6, 1)]]); } const m = X.inst(iceFall, new THREE.CylinderGeometry(0.7, 1, 1, 9, 6), mat, L); m.frustumCulled = false; iceFall.position.set(FALL.x, SH, FALL.z); Bz.group.add(iceFall); } const fallC = X.hit([FALL.x, SH + 5, FALL.z], [FALL.w + 0.6, 10, 1.6]);
    block(Bz, -13.2, FALL.x - FALL.w / 2, -59.4, 2.6, 6.4, [Q.milk]); block(Bz, FALL.x + FALL.w / 2, 13.2, -59.4, 2.6, 6.4, [Q.juice, Q.milk, Q.juice], K.yellow);
    const potWalls = [...OB, [-13.2, -4.2, -41.0, -36], [4.2, 13.2, -41.0, -36], [-4.2, 4.2, -38.6, -30], [FALL.x + FALL.w / 2, 13.2, -61, -58], [-13.2, FALL.x - FALL.w / 2, -61, -58], [-20, 20, -70, -58.2], [-16, -13, -70, -30], [13, 16, -70, -30]];
    const stepPot = (dt, t) => {
      if (!POT.on) { potRing.visible = false; return; } const live = !!FW.dead, icy = F2.ice(POT.x, POT.z); potRing.visible = live && X.near(-50, 26); potRing.position.set(POT.x, SH + 0.05, POT.z); potRing.material.opacity = 0.35 + Math.sin(t * 4) * 0.2;
      if (live) for (const p of players) { if (!p.alive || p.rider) continue; const dx = POT.x - p.pos.x, dz = POT.z - p.pos.z, h = Math.hypot(dx, dz); if (h > POT.r + 0.62 || p.pos.y > SH + 1.8 || !(p.input.x || p.input.y)) continue; const cy = game.cameraYaw(p.id), fx0 = Math.sin(cy), fz0 = Math.cos(cy), mx = -fz0 * p.input.x - fx0 * p.input.y, mz = fx0 * p.input.x - fz0 * p.input.y, into = (mx * dx + mz * dz) / h; if (into < 0.25) continue; const a = (icy ? 9.5 : 26) * dt; POT.vx += dx / h * a; POT.vz += dz / h * a; if (!icy && !f.stuckPot && (f.potT = (f.potT ?? 0) + dt) > 0.8) { f.stuckPot = 1; say('bubu', '推……不……动！铁皮，铺冰！', 2); } }
      const sp = Math.hypot(POT.vx, POT.vz), max = icy ? 5.2 : 0.35, dr = icy ? 0.35 : 9; if (sp > max) { const k = lerp(1, max / sp, icy ? 1 : Math.min(1, dt * 14)); POT.vx *= k; POT.vz *= k; } const e = Math.exp(-dt * dr); POT.vx *= e; POT.vz *= e;
      POT.x += POT.vx * dt; POT.z += POT.vz * dt; for (const [x0, x1, z0, z1] of potWalls) { const cx = clamp(POT.x, x0, x1), cz = clamp(POT.z, z0, z1), dx = POT.x - cx, dz = POT.z - cz, d = Math.hypot(dx, dz); if (d < POT.r + 1.05 && d > 1e-3) { POT.vx += dx / d * dt * 2.6; POT.vz += dz / d * dt * 2.6; } if (d < POT.r && d > 1e-3) { POT.x += dx / d * (POT.r - d); POT.z += dz / d * (POT.r - d); const v = POT.vx * dx / d + POT.vz * dz / d; if (v < 0) { POT.vx -= v * 1.45 * dx / d; POT.vz -= v * 1.45 * dz / d; if (v < -1.2) { sfx('clang', potG.position, { pitch: 0.7, volume: 0.5 }); game.shake(0.12, potG.position); } } } } // 蹭着墙会自己漂开一点，免得卡死在角落
      setPot(); potG.rotation.y += (POT.vx - POT.vz) * dt * 0.12; if (icy && sp > 0.8) { if (Math.random() < dt * 4) sfx('iceSlide', potG.position, { volume: 0.25 }); if (!f.curl && sp > 2) { f.curl = 1; say('tomato', '冰壶！擦！擦！往前擦！', 1.8); } } if (Math.random() < dt * 3 && X.near(POT.z, 30)) tools.steam(V(POT.x + rnd(-1, 1), SH + 2.6, POT.z + rnd(-1, 1)), 0.4);
      // 锅底烫，脚下的冰化得快
      const m = F2.mask; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const a = Math.floor((POT.x + i * 0.5 - m.x0) / m.cell), b = Math.floor((POT.z + j * 0.5 - m.z0) / m.cell); if (a >= 0 && b >= 0 && a < m.nx && b < m.nz && i * i + j * j < 12) m.a[b * m.nx + a] = Math.max(0, m.a[b * m.nx + a] - dt * 0.3); }
      if (Math.abs(POT.x - FALL.x) < 4 && POT.z < -54.3 && !f.fall) meltFall();
    };
    function meltFall(quiet) { if (f.fall) return; f.fall = 1; const fin = () => { fallC.enabled = false; iceFall.visible = false; POT.on = false; potRing.visible = false; F2.mask.clear(); F2.on = false; }; if (quiet) { POT.x = -8.6; POT.z = -55.4; setPot(); return fin(); } POT.on = false; const x0 = POT.x, z0 = POT.z; sfx('steamHiss', iceFall.position); 
      F.tween(3.0, (k) => { POT.x = lerp(x0, clamp(x0, -6.4, -1.6), k); POT.z = lerp(z0, -56, smooth(k)); setPot(); iceFall.scale.set(1, 1 - k * k * 0.97, 1); S.fallMat.userData.u.uK.value = 1 - k * 0.5; if (Math.random() < 0.4) tools.steam(V(FALL.x + rnd(-4, 4), SH + rnd(0.5, 5), FALL.z + 1), 1); if (Math.random() < 0.2) tools.splash(V(FALL.x + rnd(-4, 4), SH + 0.2, FALL.z + 0.8), 0.5); }).then(() => { const x1 = POT.x; F.tween(1.2, (k) => { POT.x = lerp(x1, -9.6, smooth(k)); setPot(); }); fin(); F.reach(2); S.obj('布布站上滴水口，铁铁喷冰柱送她上高台'); say('bubu', '开了！闻着还挺香。', 1.8); }); }

    // ═════ D 高台、滑梯、水沟、冻盖子 ═════
    deck(D, -60, -76, SH, 5); deck(D, -82, -92, SH, 5); D.add(Q.groove, rbox(26.6, 0.3, 6, 0.05), [0, 1.4, -79]); X.hit([0, 1.3, -79], [26.6, 0.4, 6.2]);
    const p2 = X.pool({ geo: grid(26.6, 6, 26, 8), pos: [0, SH - 0.19, -79], depth: 2.8, absorb: 0.28, amp: 0.04, flow: [0.09, 0.02], shallow: '#86d2dc', deep: '#155a72', caustic: 1.1 }, -13.3, 13.3, -82, -76, SH - 0.19, D); game.water({ pos: [0, SH - 2.2, -79], size: [26.6, 3.8, 6], level: SH - 0.19 });
    const F3 = I.field({ x0: -13.3, x1: 13.3, z0: -82, z1: -76, y: SH - 0.19, life: 8.5, parent: D, r: 1.7 }); const LX = -8.6; for (const z of [-77.2, -79, -80.8]) tools.wet({ pos: V(LX, SH - 0.2, z), r: 0.9, aim: 3, range: 11, on: () => at(2) && f.fall && !GT.dead && F3.mask.at(LX, z) < 0.86, hit: () => F3.paint(LX, z, 1.8) });
    const heat = new THREE.MeshStandardMaterial({ color: '#3a1408', emissive: '#ff5a1c', emissiveIntensity: 1.6 }); D.add(heat, tube([[-13, 2.2, -78], [13, 2.2, -78]], 0.22, 4, 8)).add(heat, tube([[-13, 2.2, -80], [13, 2.2, -80]], 0.22, 4, 8));
    X.slab(D, Q.shelf, [-8.6, HI - 0.3, -65.5], [9.2, 0.6, 7.4], { r: 0.12, uv: 0 }); D.add(Q.rail, rbox(9.3, 0.4, 0.3, 0.12), [-8.6, HI - 0.24, -61.8]).add(Q.rail, rbox(0.3, 0.4, 7.4, 0.12), [-4.0, HI - 0.24, -65.5]); for (const z of [-62.6, -68.4]) for (const x of [-12.4, -5]) D.add(Q.rail, cyl(0.2, 5, 12), [x, SH + 2.4, z]);
    vent(D.at([LX, HI + 4.6, -68.0], [0.4, PI, 0]), Q, K, 6, 2); const W2 = I.wind({ x0: LX - 3.2, x1: LX + 3.2, y0: HI - 0.5, y1: HI + 4.6, z0: -72.6, z1: -69.0, dir: [0, -0.15, -1], push: 0, r: 1.15 });
    { const L = Math.hypot(6.8, HI - SH - 0.1), a = Math.atan2(HI - SH - 0.1, 6.8); X.slab(D, Q.shelf, [LX, (HI + SH) / 2 - 0.1, -72.6], [4.6, 0.4, L], { rot: [-a, 0, 0], r: 0.1, uv: 0, noCam: true }); const q = D.at([LX, (HI + SH) / 2 - 0.1, -72.6], [-a, 0, 0]); for (const e of [-1, 1]) { q.add(Q.rail, rbox(0.3, 0.9, L, 0.12, 2), [e * 2.3, 0.5, 0]); X.hit([LX + e * 2.3, (HI + SH) / 2 + 0.4, -72.6], [0.3, 1.2, L], { rot: [-a, 0, 0], noCam: true }); } for (let i = -4; i < 5; i++) q.add(Q.led, rbox(0.9, 0.02, 0.12, 0.01), [0, 0.21, i * 0.9]); }
    for (const e of [-1, 1]) X.hit([LX + e * 2.6, SH + 0.5, -87], [0.4, 1, 9], { noCam: true }), D.add(Q.rail, rbox(0.3, 0.8, 8.6, 0.12, 2), [LX + e * 2.6, SH + 0.4, -86.8]);
    // 冻盖子
    const GT = breakable(D, [LX, SH, -91], 5, 5.2, 3, 4.6); S.GT = GT; for (const [x0, x1] of [[-13.3, LX - 2.6], [LX + 2.6, 13.3]]) X.slab(D, Q.white, [(x0 + x1) / 2, SH + 8, -91.4], [x1 - x0, 16, 1], { r: 0.2, uv: 0 }); X.slab(D, Q.white, [LX, SH + 10.6, -91.4], [5.2, 10.8, 1], { r: 0.2, uv: 0 }); D.add(K.blue, ring(3.1, 0.24, 10, 44), [LX, SH + 2.6, -90.7], undefined, [1, 0.96, 1]); { const s = X.board('保 鲜 区', 5, 1.4, { bg: '#e8f4fa', fg: '#1f4f86' }); s.position.set(3.6, SH + 7, -90.85); D.group.add(s); }
    const pips = [0, 1, 2].map((i) => { const m = X.mesh(new THREE.SphereGeometry(0.34, 16, 12), new THREE.MeshStandardMaterial({ color: '#28333a', emissive: '#6fe0ff', emissiveIntensity: 0, roughness: 0.3 }), [LX - 1.2 + i * 1.2, SH + 6.3, -90.8], D, false); return m; });
    bottle(D.at([10.4, SH, -67.6]), Q, K, 9.4, 1.5, Q.sauce); X.drum([10.4, SH + 4.6, -67.6], 1.5, 9.2); cheese(D.at([8.6, SH, -73], [0, 0.6, 0]), Q, 0.95); X.hit([8.6, SH + 0.8, -73], [4.6, 1.6, 4], { s: 'paper', rot: [0, 0.6, 0] }); cabbage(D.at([9.4, SH, -87]), Q, 2.2); X.drum([9.4, SH + 1.9, -87], 2, 3.8, { s: 'paper' }); D.add(Q.melon, new THREE.CircleGeometry(2.4, 36), [2.6, SH + 2.4, -87.2], [-0.19, 0, 0], 1, 0); D.add(Q.rind, new THREE.SphereGeometry(2.5, 32, 16, 0, TAU, 0, PI / 2), [2.6, SH + 2.4, -87.3], [-PI / 2 - 0.35, 0, 0], [1, 0.9, 1]); for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 0.5 + (i % 4) * 0.42; D.add(Q.seed, ball(0.1, 8, 6), [2.6 + Math.cos(a) * r, SH + 2.4 + Math.sin(a) * r * 0.94, -87.12 + Math.sin(a) * r * -0.34], undefined, [1, 1.6, 0.5]); } X.drum([2.6, SH + 2.2, -88.2], 2.3, 4.4, { s: 'paper' });

    // ═════ E 停电：化冰过大池 ═════
    deck(E, -92, -96, SH, 5); deck(E, -126, -138, SH, 5); E.add(Q.groove, rbox(26.6, 0.3, 30, 0.05), [0, 0.8, -111]); X.hit([0, 0.7, -111], [26.6, 0.4, 30.2]);
    const p3 = X.pool({ geo: grid(26.6, 30, 26, 30), pos: [0, SH - 0.19, -111], depth: 4, absorb: 0.22, amp: 0.06, flow: [0.03, 0.06], shallow: '#8fd0d2', deep: '#1c5068', caustic: 1.2 }, -13.3, 13.3, -126, -96, SH - 0.19, E); game.water({ pos: [0, SH - 2.4, -111], size: [26.6, 4.2, 30], level: SH - 0.19, heightAt: (x, z) => waveAt(x, z, game.time, 0.06) });
    const F4 = I.field({ x0: -13.3, x1: 13.3, z0: -126, z1: -96, y: SH - 0.19, life: 5.6, parent: E, r: 1.75, warmOk: true }); S.F4 = F4;
    // 池子里的落脚点
    { const q = E.at([-4.4, SH - 1.6, -102.6]); q.add(K.lemon, new THREE.SphereGeometry(2.6, 32, 16, 0, TAU, PI / 2, PI / 2), [0, 2, 0], undefined, [1, 0.9, 1]).add(K.pith, cyl(2.58, 0.06, 40), [0, 2.02, 0]); for (let i = 0; i < 9; i++) { const s = new THREE.Shape(), a = 0.29; s.moveTo(0.2, 0); s.lineTo(Math.cos(a) * 2.2, Math.sin(a) * 2.2); s.absarc(0, 0, 2.25, a, -a, true); s.closePath(); q.add(K.pulp, plate(s, 0.03, 0.02), [0, 2.04, 0], [0, i * TAU / 9, 0]); } X.drum([-4.4, SH - 0.6, -102.6], 2.55, 2.1, { s: 'paper' }); }
    E.add(K.china, rbox(7, 0.3, 5, 0.15, 2), [4.6, SH - 0.2, -108.4]).add(Q.butter, rbox(5.6, 1.1, 3.6, 0.14, 3), [4.6, SH + 0.45, -108.4]).add(M('paper', { color: '#e8eef2' }), rbox(2.2, 1.18, 3.7, 0.1), [6.4, SH + 0.45, -108.4]); X.hit([4.6, SH - 0.3, -108.4], [7, 0.5, 5]); X.hit([4.6, SH + 0.4, -108.4], [5.6, 1.2, 3.6], { s: 'paper' });
    cheese(E.at([-4.6, SH - 0.7, -114.6], [0, 0.4, 0]), Q, 1); X.hit([-4.6, SH + 0.15, -114.4], [4.4, 1.7, 4.2], { s: 'paper', rot: [0, 0.4, 0] });
    const jel = X.mesh(jellyGeo(2.3, 1.9), Q.jelly, [4.4, SH - 0.5, -120.4], E); const jelC = X.drum([4.4, SH + 0.45, -120.4], 1.9, 1.9, { s: 'paper', bounce: 12.5 }); let jelT = 0; jelC.data.onLand = null; E.add(K.china, G.dish(3.2, 0.3), [4.4, SH - 0.62, -120.4]); X.drum([4.4, SH - 0.5, -120.4], 3, 0.4);
    // 旋钮、总闸
    const DL = { a: -2.2, v: 0, pad: false, need: 2.1 }; S.DL = DL; E.add(Q.white, rbox(26.6, 16, 1, 0.2, 2), [0, SH + 13.6, -138.2]); for (const e of [-1, 1]) E.add(Q.white, rbox(8.8, 6, 1, 0.2, 2), [e * 8.9, SH + 3, -138.2]); E.add(Q.rail, ring(4.4, 0.3, 10, 44, PI), [0, SH + 0.6, -137.7]);
    X.hit([0, SH + 14, -138.2], [26.6, 16, 1]); X.hit([-8.9, SH + 3, -138.2], [8.8, 6, 1]); X.hit([8.9, SH + 3, -138.2], [8.8, 6, 1]); const slideGate = breakable(E, [0, SH, -138], 8.8, 5.6, 1, 99);
    const face = new THREE.Mesh(new THREE.CircleGeometry(3.4, 48), new THREE.MeshStandardMaterial({ roughness: 0.4, map: canvasTex(512, 512, (g) => { g.fillStyle = '#b4c2ca'; g.fillRect(0, 0, 512, 512); g.translate(256, 256); for (let i = 0; i <= 30; i++) { const a = -2.2 + i / 30 * 4.4, c = i > 24 ? '#1f6fb0' : i > 12 ? '#5a94b8' : '#a8b8c0'; g.save(); g.rotate(a); g.fillStyle = c; g.fillRect(-5, -236, 10, i % 6 ? 26 : 46); g.restore(); } g.fillStyle = '#23303a'; g.font = `700 54px ${HAND}`; g.textAlign = 'center'; for (const [t, a] of [['停', -2.2], ['弱', -0.9], ['中', 0.5], ['强冷', 1.95]]) g.fillText(t, Math.sin(a) * 158, -Math.cos(a) * 158 + 18); }) })); face.position.set(0, SH + 9.8, -137.6); E.group.add(face);
    const knob = X.rig((b) => { b.add(Q.rail, cyl(1.5, 0.9, 40), [0, 0, 0.45], [PI / 2, 0, 0]); b.add(Q.white, rbox(0.7, 3.4, 0.8, 0.25, 2), [0, 0, 1.0]); b.add(K.red, rbox(0.3, 0.9, 0.2, 0.06), [0, 1.2, 1.4]); for (let i = 0; i < 6; i++) b.add(K.blue, rbox(0.5, 1.1, 0.6, 0.1), [Math.cos(i * TAU / 6) * 1.75, Math.sin(i * TAU / 6) * 1.75, 0.4], [0, 0, i * TAU / 6]); }, E); knob.position.set(0, SH + 9.8, -137.5);
    tools.wet({ pos: V(0, SH + 9.8, -136.8), r: 2, aim: 1.6, range: 13, near: 6, on: () => at(3) && f.off && !f.power, hit: (dt) => { DL.hit = 0.2; if (!DL.pad && !f.needPad && (f.dlT = (f.dlT ?? 0) + dt) > 1.2) { f.needPad = 1; say('tietie', '没电。得有人踩住总闸。', 2); } } });
    const pad = game.pad({ pos: [8.4, SH, -130.4], radius: 1.25, onPress: () => { DL.pad = true; sfx('charge', V(8, SH, -130)); }, onRelease: () => { DL.pad = false; } }); { const s = X.board('总 闸', 2.6, 1.1, { bg: '#ffd34d', fg: '#23202a' }); s.position.set(8.4, SH + 2.6, -132.6); E.group.add(s); E.add(Q.rail, cyl(0.07, 2.4, 8), [8.4, SH + 1.2, -132.65]); }
    frostPatch(X, E, [0, SH + 14.6, -137.5], [0, 0, 0], 15, 8); carton(E.at([-10.4, SH, -129], [0, 0.5, 0]), Q, K, Q.juice, 4, 6.6, 4, K.green); X.hit([-10.4, SH + 3.6, -129], [4, 7.4, 4], { rot: [0, 0.5, 0], s: 'paper' });
    // 化霜的水珠
    const drips = X.inst(E, ball(0.12, 7, 5), K.water, Array.from({ length: 40 }, () => [[0, -50, 0], [0, 0, 0], 1]), false); drips.frustumCulled = false; const DR = Array.from({ length: 40 }, () => ({ x: rnd(-12, 12), z: rnd(-126, -94), p: rnd(), s: rnd(0.5, 0.9) }));

    // ═════ F 冰滑道 ═════
    const SL = createSlide(X, I, Q, { z0: -139, y0: SH - 0.6, assets: { carrotGeo } }); S.slide = SL;

    // ── 标签：贴在最里面的霜上 ──
    const lab = X.lab; lab.free = false; lab.sway = 0; lab.pos.set(0, SH + 14.4, -137.2); lab.g.rotation.set(PI / 2, 0, 0); lab.g.scale.setScalar(1.7);

    // ═════ 剧情 ═════
    S.obj = (t) => game.objective(t); const both = (fn) => F.both(fn), some = (fn) => F.some(fn); X.flush(); tools.give();
    I.grip = 13; let hum = null; try { hum = audio.loop?.('fridgeHum', { pos: V(0, 10, -60) }); hum?.volume?.(0.5); } catch {}
    F.start([
      { from: [4, 3, 11.4], to: [2.6, 2.6, 8], look: [0, 3, -10], lookTo: [0, 9, -60], time: 3, fov: 46, onStart: () => { lab.g.visible = true; sfx('fridge', V(0, 5, 14)); }, say: ['bubu', '标签被吸到最里头去了！', 2] },
      { from: [-6, 2.4, 6.6], to: [-5.6, 2.2, 6], look: [1, 1, 9], time: 2.8, fov: 42, onStart: () => { sfx('door', V(0, 5, 14)); game.shake(0.3); }, say: ['tietie', '门关了。灯也关了。', 1.8] },
    ], () => { f.intro = 1; S.t0 = game.time; S.obj('太黑了。找到左边的灯按钮，按能力键开灯'); });
    F.once(() => f.light && game.time - S.t0 > 3, () => say('tomato', '冷东西上喷水就结冰！对着水面喷！', 2.4));
    F.once(() => f.light && some((p) => p.icy), () => say('bubu', '哇啊啊——滑——滑——', 1.6));
    F.once(() => at(0) && both((p) => p.pos.z < -15.2 && p.grounded), () => { S.obj('布布站到滴水口上，铁铁喷它，冰柱会长高'); });
    F.once(() => at(0) && B.pos.y > SH - 0.3 && B.pos.z < -26 && T.pos.y < 3, () => { S.obj('布布朝铁铁吹“泡泡”，把他接上来'); say('bubu', '到顶了！铁皮，接住——泡泡！', 2); });
    F.once(() => at(0) && both((p) => p.pos.y > SH - 0.3 && p.pos.z < -26.4), () => { F.reach(1); S.obj('布布往冷风里吹“泡泡”，看它冻成冰球'); say('tomato', '风口下头最冷！往风里吹一个试试！', 2.4); });
    // 站在风口后头、脸朝着风：泡泡直着进风里，不拐去找铁铁
    tools.onBlow = (b) => { const p = B.pos, w = at(1) && !FW.dead && T.pos.z < p.z && p.y > SH - 0.5 && p.z > -33 && Math.abs(p.x) < 5.4 ? W1 : at(2) && !GT.dead && p.y > HI - 0.8 && p.z > -70.5 && p.x < -4 ? W2 : null; if (!w || T.pos.y < p.y - 3 && w === W1) return; b.to = null; b.windy = true; const tx = clamp(p.x, w.x0 + 1, w.x1 - 1), a = Math.atan2(tx - p.x, (w.z0 + w.z1) / 2 - p.z); b.vel.set(Math.sin(a), 0, Math.cos(a)).multiplyScalar(11.8); B.yaw = a; b.pos.set(p.x + Math.sin(a) * 0.95, p.y + 0.85, p.z + Math.cos(a) * 0.95); };
    I.onFreeze = (b, w) => { if (!f.frz) { f.frz = 1; say('tietie', '泡泡硬了。它现在是球。', 2); if (at(1)) S.obj('铁铁用“水枪”冲冰球，砸开霜墙'); } if (w === W2 && !f.b2) { f.b2 = 1; } };
    I.onRiderFrozen = () => { if (!f.rf) { f.rf = 1; say('tietie', '我刚才是一颗冰球。不推荐。', 2); } };
    I.dish = (p) => p.z > -38.4 && p.z < -26.5 && p.y > SH && Math.abs(p.x) > 1.5; // 霜墙前的层板往中间略低，球不会窝在墙角
    I.onSink = () => { if (at(2) && !f.sink) { f.sink = 1; say('bubu', '掉沟里了！先冻沟，我再放球！', 2.2); } };
    FW.done = (q) => { if (q) return; S.obj('铁铁在前头铺冰，布布推热汤锅去化冰瀑布'); F.wait(2.4).then(() => say('tomato', '汤锅是热的！推到冰瀑布跟前去！', 2.4)); };
    F.once(() => at(2) && B.pos.y > HI - 0.4, () => { S.obj('铁铁冻住水沟喊一声，布布就往风里吹球'); say('tietie', '沟底有加热管。冰只能撑几秒。', 2.4); });
    GT.done = (q) => { if (q) return; S.obj('冻住水沟，一起钻过冻盖子'); };
    F.once(() => at(2) && GT.dead && both((p) => p.pos.z < -91.8 && p.grounded), () => powerOff());
    function powerOff(quiet) { if (f.off) return; f.off = 1; I.cold = false; I.balls.slice().forEach((b) => I.shatter(b, true)); F.reach(3); hum?.volume?.(0); if (quiet) return;
      game.cutscene([{ from: [6, SH + 5, -90], to: [4, SH + 4.4, -94], look: [0, SH + 2, -108], lookTo: [0, SH + 6, -130], time: 3.4, fov: 52, say: [['tomato', '咦，嗡嗡声怎么停了？', 1.6], ['tietie', '停电。冰要化了。', 1.6]] }]).then(() => { S.obj('冰只撑几秒：铁铁边铺边走，布布吹泡泡垫脚'); }); }
    F.once(() => f.off && some((p) => p.pos.z < -107), () => say('tomato', '后面的路没了！别回头！', 1.8));
    F.once(() => at(3) && some((p) => p.pos.z < -126.4), () => { S.obj('一人踩住总闸，铁铁用“水枪”冲旋钮'); say('bubu', '旋钮在上头！总闸在右边！', 2); });
    const jelN = ['noteBell', 'noteWood']; F.once(() => S.jel > 0, () => say('bubu', '果冻！再弹一次！', 1.4));
    function powerOn(quiet) { if (f.power) return; f.power = 1; I.cold = true; DL.a = 2.2; F4.life = 0; if (!quiet) { hum?.volume?.(0.8); sfx('fridge', V(0, SH + 8, -136)); game.shake(0.5); say('tietie', '强冷。非常强。', 1.6); F.tween(1.6, (k) => { F4.mask.paint(0, -126, k * 34); if (Math.random() < 0.5) I.chunks(V(rnd(-10, 10), SH, -126 + k * 28), 4, 0.25); sfx('freeze', V(0, SH, -126 + k * 28), { pitch: 0.7 }); }).then(() => crack(slideGate)); } else { F4.fill(); crack(slideGate, true); } F.wait(quiet ? 0.01 : 2.2).then(() => (quiet ? 0 : goSlide())); }
    const labDrop = () => { lab.pos.set(0, SL.y(26) + 2, SL.z(26)); };
    function goSlide() { if (f.slide) return; f.slide = 1; const p0 = lab.pos.clone(); let done = false; const drop = () => { if (done) return; done = true; sfx('iceCrack', p0); I.chunks(p0, 18, 0.5); F.tween(1.5, (k) => { lab.pos.set(Math.sin(k * 8) * 1.2, lerp(p0.y, SH + 1.4, k * k), p0.z + Math.sin(k * PI) * 3 - k * 2); lab.g.rotation.set(PI / 2 - k * 4, k * 5, 0); }); };
      game.cutscene([{ from: [5, SH + 8, -124], to: [4, SH + 6, -127], look: [0, SH + 13, -137], lookTo: [0, SH + 2, -138], time: 3, fov: 50, onStart: drop, say: ['bubu', '标签掉下去了！那是……滑梯？', 2] }]).then(() => { F.reach(4); startSlide(); say('tomato', '踩冰球！毛的吹球砸墙，铁的冻水沟！', 2.6); }); }
    function startSlide(s = 0) { mood = 'slide'; stage.setMood(MOOD.slide, 1.2); S.obj('左右躲、按“跳”；铁铁冻水沟，布布吹球砸墙'); X.tomFree = true; X.tom.group.visible = false; SL.start(s); }
    SL.lab = lab; SL.onEnd = () => finale();
    function finale() { f.end = 1; const e = SL.LEN, y = SL.y(e), z = SL.z(e); F.end([
      { from: [5.4, y + 5.2, z + 1], to: [4.4, y + 5.6, z - 5], look: [0, y + 3.4, z - 6], lookTo: [0, y + 5.4, z - 20], time: 2.8, fov: 50, onStart: () => { SL.fly(); sfx('iceCrack', V(0, y, z)); sfx('explosion', V(0, y, z), { volume: 0.5, pitch: 1.4 }); I.chunks(V(0, y + 2, z - 6), 50, 1.1, V(0, 3, -9)); game.shake(0.8); }, say: ['bubu', '抓住你——嘶！好滑！', 1.8] },
      { from: [-3, y + 6.4, z - 19], to: [-2.4, y + 6.8, z - 21.5], look: [0, y + 2.6, z - 31], time: 2.4, fov: 44, say: ['tietie', '它往水槽那边飞了。', 1.8] },
    ]); }

    // ── 提示 ──
    F.hint(() => f.intro && !f.light, 'tomato', '左边墙柱上有个黄按钮！走近按能力键！', 16); F.hint(() => at(0) && f.light && some((p) => p.pos.z > -14), 'tomato', '铁铁对着水面按住“水枪”，边喷边走！', 40); F.hint(() => at(0) && both((p) => p.pos.z < -15) && B.pos.y < 3, 'tomato', '布布站滴水圈里别动，铁铁一直喷！', 32); F.hint(() => at(0) && B.pos.y > 4 && T.pos.y < 3, 'tomato', '布布对着铁铁按“泡泡”！', 24);
    F.hint(() => at(1) && !FW.dead, 'tomato', '泡泡往风里吹，铁铁拿水冲它撞墙！', 34); F.hint(() => at(1) && FW.dead && !f.fall, 'tomato', '铁铁先喷前面的地，布布再推锅！', 40); F.hint(() => at(2) && B.pos.y < HI - 1 && !GT.dead, 'tomato', '布布站滴水圈，铁铁喷冰柱送上去！', 32); F.hint(() => at(2) && B.pos.y > HI - 1 && !GT.dead, 'tomato', '铁铁喷沟，喊一声“好”，布布吹球！', 36);
    F.hint(() => at(3) && !f.power && both((p) => p.pos.z > -126), 'tomato', '看准下一块吃的，铺一段走一段！', 40); F.hint(() => at(3) && !f.power && some((p) => p.pos.z < -126.4), 'tomato', '布布踩总闸别动，铁铁冲上面的旋钮！', 28);

    // ── 纽扣 ──
    for (const p of [[-9.6, 4, -20], [9.8, 3.4, -9], [-11.7, SH + 6.4, -31], [9.6, SH + 1.2, -44.4], [-11.4, HI + 1, -63.4], [8.6, SH + 3, -73], [4.4, SH + 6, -120.4]]) game.collect({ pos: p });
    game.cameraHint({ pos: [0, 0, -21], radius: 6.5, pitch: 0.3, dist: 8 }); game.cameraHint({ pos: [0, SH, -51], radius: 10, pitch: 0.52, dist: 9.6 }); game.cameraHint({ pos: [LX, HI, -66], radius: 5, yaw: PI, pitch: 0.42, dist: 9 }); game.cameraHint({ pos: [0, SH, -73], radius: 9, yaw: PI, pitch: 0.36, dist: 8.6 }); game.cameraHint({ pos: [0, SH, -111], radius: 15, pitch: 0.46, dist: 9 }); game.cameraHint({ pos: [0, SH, -131], radius: 6.5, pitch: 0.06, dist: 12.5 });

    // ═════ 每帧 ═════
    const L1 = stage.addLight({ pos: [0, 12, 0], color: '#eaf7ff', intensity: 0, distance: 44 }), L2 = stage.addLight({ pos: [-8, 5, -8], color: '#8fd0ff', intensity: 40, distance: 26 }), L3 = stage.addLight({ pos: [POT.x, SH + 4, POT.z], color: '#ff9a50', intensity: 60, distance: 16 }), L4 = stage.addLight({ pos: [0, SH + 10, -112], color: '#ff5030', intensity: 0, distance: 40 }); const _p = V(), _m = new THREE.Matrix4(); const wade = [0, 0];
    game.add({ update(dt, t) {
      X.update(dt, t); I.update(dt, t); PL1.step(dt, t); PL2.step(dt, t); stepPot(dt, t); SL.update(dt, t); S.fallMat.userData.u.uT.value = t; PL2.on = !GT.dead || B.pos.y < HI - 1;
      for (const w of walls) if (w.shake > 0) { w.shake -= dt; w.g.position.x = w.pos.x + Math.sin(t * 60) * w.shake * 0.2; w.mesh.material.userData.u.uT.value = t; }
      pips.forEach((m, i) => { m.material.emissiveIntensity = damp(m.material.emissiveIntensity, i < GT.max - GT.hp ? 3 : 0, 6, dt); });
      if (tools.bubbles.some((b) => b.windy && !b.dead && b.age < 3 && b.pos.distanceTo(T.pos) < 3)) T.freeT = Math.max(T.freeT ?? 0, 0.3);
      // 果冻
      jelT -= dt; for (const p of players) if (p.alive && p.vel.y > 11 && Math.hypot(p.pos.x - 4.4, p.pos.z + 120.4) < 2.2 && jelT < 0) { jelT = 0.5; S.jel = (S.jel ?? 0) + 1; sfx('noteWood', jel.position, { pitch: [0.75, 0.84, 1, 1.12, 1.26][S.jel % 5] }); } const jk = jelT > 0 ? Math.sin(jelT * 30) * jelT * 0.5 : Math.sin(t * 2) * 0.01; jel.scale.set(1 + jk, 1 - jk * 1.4, 1 + jk);
      // 旋钮
      DL.hit = (DL.hit ?? 0) - dt; if (f.off && !f.power) { if (DL.hit > 0 && DL.pad) { DL.a = Math.min(2.2, DL.a + dt * 1.7); if (Math.random() < dt * 12) sfx('tick', knob.position, { pitch: 1 + DL.a * 0.2 }); } else DL.a = Math.max(-2.2, DL.a - dt * 0.55); if (DL.hit > 0 && !DL.pad) DL.jit = Math.sin(t * 50) * 0.04; else DL.jit = 0; if (DL.a >= 2.19) powerOn(); } else if (!f.off) DL.a = 0.5; knob.rotation.z = -(DL.a + (DL.jit ?? 0));
      if (f.off && !f.power && X.near(-112, 40)) { DR.forEach((d, i) => { const k = (t * d.s + d.p) % 1; drips.setMatrixAt(i, _m.makeTranslation(d.x, lerp(SH + 15, SH - 0.3, k * k), d.z)); if (k > 0.97 && Math.random() < 0.2) tools.ripple(d.x, SH - 0.3, d.z, 0.5); }); drips.visible = true; drips.instanceMatrix.needsUpdate = true; } else drips.visible = false;
      // 冷水里游不动，过一会儿就捞回来
      players.forEach((p, i) => { if (p.grounded && !p.water && !p.rider && p.pos.y > -0.5) { const q = I.at(p.pos.x, p.pos.z, p.pos.y); if (!q || q.floor) (S.safe ??= [null, null])[i] = X.solid(p); } p.slow = p.water ? 0.42 : 1; if (p.water && !f.brr) { f.brr = 1; say(i ? 'tietie' : 'bubu', i ? '水温四度。不建议游泳。' : '冷冷冷冷冷！', 1.8); } });
      // 掉回下一层、搭档已经走远：过几秒用泡泡托上来
      players.forEach((p, i) => { p.fellT = p.alive && !p.rider && !game.cut && p.grounded && game.checkpointIndex >= 1 && game.checkpointIndex < 4 && p.pos.y < SH - 2 ? (p.fellT ?? 0) + dt : 0; if (p.fellT > 4) { p.fellT = 0; X.rescue(p, game.spawnPoint(i).clone().add(V(0, 0.4, 0))); } });
      if (!S.slide.on) X.watchWet(dt, () => 2.2, (p) => (S.safe?.[p.id] ?? game.spawnPoint(p.id)).clone().add(V(0, 0.2, 0)));
      // 灯
      pressT -= dt; btn.children.forEach((c) => (c.position.z = pressT > 0 ? -0.12 : 0)); LED.flick = Math.max(0, (LED.flick ?? 0) - dt); const wantL = SL.on ? 1 : !f.light ? 0.05 : LED.flick > 0 ? (Math.sin(t * 40) > 0 ? 1 : 0.1) : f.off && !f.power ? 0.12 : 1; LED.k = damp(LED.k, wantL, 9, dt); led.color.set('#e6f6ff').multiplyScalar(0.06 + LED.k * 2.0);
      const z = game.cut ? game.cut.camera.position.z - 6 : (B.pos.z + T.pos.z) / 2, y = (B.pos.y + T.pos.y) / 2, q = 1 - Math.exp(-dt * 3); if (Math.abs(L1.position.z - z) > 30) { L1.position.set(0, y + 10, z - 4); L2.position.set(-9, y + 5, z - 10); } L1.position.lerp(_p.set(1, y + 10, z - 4), q); L2.position.lerp(_p.set(-9, y + 5, z - 10), q); L1.intensity = 16 + LED.k * 120; L2.intensity = 34 + LED.k * 26; L3.position.set(POT.x, SH + 4, POT.z); L3.intensity = X.near(-50, 34) ? 62 + Math.sin(t * 5) * 5 : 0; L4.intensity = f.off && !f.power ? 90 + Math.sin(t * 3) * 60 : 0;
      const mk = SL.on || f.slide ? 'slide' : !f.light ? 'dark' : f.off && !f.power ? 'off' : 'cold'; if (mk !== mood) { const was = mood; mood = mk; stage.setMood(MOOD[mk], was === 'dark' ? 0.35 : 1.6); }
      if (!f.slide) lab.g.position.y += Math.sin(t * 9) * 0.02;
    } });

    // ── 调试 ──
    S.goto = X.goto((i) => { f.intro = 1; S.t0 ??= 0; F.ready = true; light(true); if (i >= 2) { crack(FW, true); meltFall(true); } if (i >= 3) { crack(GT, true); powerOff(true); } if (i >= 4) { powerOn(true); f.slide = 1; labDrop(); game.checkpointIndex = 4; startSlide(0); } }, ['太黑了。找到左边的灯按钮，按能力键开灯', '布布往冷风里吹“泡泡”，看它冻成冰球', '布布站上滴水口，铁铁喷冰柱送她上高台', '冰只撑几秒：铁铁边铺边走，布布吹泡泡垫脚', '左右躲、按“跳”；铁铁冻水沟，布布吹球砸墙']);
    Object.assign(S.solve, { light: () => light(), frost: () => { while (!FW.dead) crack(FW); }, pot: () => { crack(FW, true); meltFall(); }, gate: () => { while (!GT.dead) crack(GT); }, off: () => powerOff(), power: () => powerOn(), slide: () => goSlide() }); Object.assign(S, { X, POT, F1, F2, F3, FW, pad });
  },
};
