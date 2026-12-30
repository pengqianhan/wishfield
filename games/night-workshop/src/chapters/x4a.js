// 第四章 · 蚂蚁搬家
// 规则：蚂蚁去最近的糖，绕开水。布布沾了糖，“泡泡”就裹着糖飞，落地撒成一堆；铁铁的“水枪”把地打湿，蚂蚁就不敢过。一堆糖只够四十五只。
// ── 节拍（1 单位 = 5 厘米，朝 -Z）──
// 认识  A  y0    z  14→-42   铁铁打湿果酱，布布把糖撒到饭勺上 → 蚂蚁抬勺搭桥；对岸撒两堆，推开罐头     CP0
// 展开  B  y0    z -42→-77   蜂蜜在中间捣乱；左右各撒一堆，两队一起推擀面杖，擀面杖填平沟              CP1
//       C  y0→6  z -77→-96   铁铁按住水枪冲水轮关水，布布把蚂蚁引到墙根，蚂蚁叠成坡，布布上去放尺子      CP2
// 反转  D  y6.2  z -96→-146  引路的变保镖：铁铁喷得壁虎张嘴，布布塞泡泡，喂饱四个它就飘走              CP3
// 高潮  E  y6→0  z -150→-290 抬着蛋糕跑，水在后面追：布布往前撒糖加速，铁铁冲开挡路的，躲茶包          CP4
// 纽扣 6：果酱罐顶、沟上方、罐头后、擀面杖尽头的瓶盖上、上层瓶子缝、蛋糕路上的茶包旁。无用互动：对蚂蚁“喊”会立正报数；敲空罐头会响。
import * as THREE from 'three';
import { createKit, nearFade, V, PI, TAU, clamp, lerp, damp, smooth, rnd, mtx, Bag, rbox, cyl, lathe, tube, ball, ring, plate, canvasTex, HAND, G, spoon, fork, makeWater } from './x4a-kit.js';
import { createSwarm, WALK, SLOT, GONE } from './x4a-ants.js';
import { setMats, wrap, jar, jarGeo, tin, sack, moundGeo, crystals, makeGecko, makeCaptain, makeQueen, SVG77, SVGQ } from './x4a-set.js';

const TOP = 6.2, Z0 = -150, LEN = 138;
export default {
  id: 'x4a', index: 4, title: '蚂蚁搬家', subtitle: '它们把标签当饼干扛走了', music: 'x4',
  assets: ['wooden_spoon', 'can_rusted', 'jug_01', 'wooden_bowl_01', 'wooden_bowl_02', 'food_apple_01', 'croissant', 'carrot_cake', 'wicker_basket_01', 'yellow_onion', 'pot_enamel_01', 'lemon'],

  build(game) {
    const S = game.x4a = { flags: {}, solve: {} };
    const X = createKit(game, S, { seed: 41 }), { scene, stage, fx, audio, mats, players, B, T, K, M, F, tools, sfx, say } = X, Q = setMats(M), f = S.flags;
    const MOOD = {
      low: { background: '#1c1008', fog: ['#2e1b0d', 38, 150], hemi: ['#ffe6c4', '#7a4a26', 1.2], sun: { color: '#ffe0b0', intensity: 3.5, dir: [0.62, 0.82, 0.36] }, exposure: 1.2, bloom: { strength: 0.42, threshold: 1 }, dof: { focusRange: 7.5, strength: 0.6 }, vignette: 0.3, tint: '#fffaf3', env: 0.85 },
      high: { background: '#160e0a', fog: ['#281a12', 36, 140], hemi: ['#f3dcc4', '#6a4226', 1.1], sun: { color: '#ffd49a', intensity: 3.5, dir: [0.7, 0.72, 0.3] }, exposure: 1.2, bloom: { strength: 0.45, threshold: 1 }, dof: { focusRange: 8, strength: 0.6 }, vignette: 0.33, tint: '#fff8ee', env: 0.8 },
      run: { background: '#14171a', fog: ['#28302f', 40, 150], hemi: ['#e8e6d8', '#5e4a34', 1.2], sun: { color: '#ffe2b4', intensity: 3.5, dir: [0.55, 0.82, 0.4] }, exposure: 1.22, bloom: { strength: 0.42, threshold: 1 }, dof: { focusRange: 12, strength: 0.45 }, vignette: 0.28, tint: '#fdfaf2', env: 0.9 },
    };
    let mood = 'low'; stage.setMood(MOOD.low);
    game.setPath([[0, 0, 12], [0, 0, -10], [-1, 0, -24], [0, 0, -40], [0, 0, -56], [0, 0, -72], [0, 0, -86], [0, TOP, -98], [0, TOP, -120], [0, TOP, -146], [0, 4, -200], [0, 0, -300]]);
    X.cp([0, 0, 9], [[-1.4, 0.1, 9], [1.4, 0.1, 9]], -7);
    X.cp([0, 0, -45], [[-1.4, 0.1, -45.5], [1.4, 0.1, -45.5]], -7);
    X.cp([0, 0, -80], [[-1.4, 0.1, -80], [1.4, 0.1, -80]], -7);
    X.cp([0, TOP, -100], [[-1.4, TOP + 0.1, -100], [1.4, TOP + 0.1, -100]], -7);
    X.cp([0, TOP, Z0 + 2], [[-1.6, TOP + 1.2, Z0 + 3.2], [1.6, TOP + 1.2, Z0 + 3.2]], -30);
    X.tomSpots([[5.4, 0, 5.4, -0.5], [6.4, 0, -46.5, -0.7], [-6.4, 0, -80.5, 0.6], [6.4, TOP, -101.5, -0.6], [0, TOP, Z0, 0]]);
    game.speaker('ant', { name: '七十七', svg: SVG77, voice: 'tietie', pitch: 1.9 }); game.speaker('queen', { name: '蚁后', svg: SVGQ, voice: 'bubu', pitch: 0.72 });

    // ═════ 高度、湿地、蚁群 ═════
    const GATE = {}; let rulerOn = false, pinDown = false, spoonOn = false;
    const slopeY = (z) => clamp((-89.6 - z) / 6.6, 0, 1) * TOP;
    const hAt = (x, z) => { if (z < -96.2) return z < Z0 + 3 ? hy(Z0 - z) : TOP; if (rulerOn && x > 3.8 && x < 6.6 && z < -89.6) return slopeY(z) + 0.05; if (spoonOn && z < -12.4 && z > -24.6 && x > -5.2 && x < -0.8) return 0.12; return 0; };
    const wetM = X.mask({ x0: -12, x1: 12, z0: -148, z1: 14, cell: 0.4 });
    const sw = createSwarm(X, { n: 110, extra: 8, x0: -12, x1: 12, z0: -156, z1: 14.4, hAt, wet: (x, z) => wetM.at(x, z) }); S.sw = sw; const ants = sw.ants;
    GATE.spoon = sw.gate(-4, -2, -23, -14); sw.wall(-12, -4, -23, -14); sw.wall(-2, 12, -23, -14);
    GATE.can = sw.gate(-2.8, 2.8, -43, -41); sw.wall(-12, -2.8, -43, -41); sw.wall(2.8, 12, -43, -41);
    GATE.pin = sw.gate(-8.6, 8.6, -77.4, -69.4); sw.wall(-12, -8.6, -77.4, -69.4); sw.wall(8.6, 12, -77.4, -69.4);
    GATE.ruler = sw.gate(4, 6.4, -97, -95); sw.wall(-12, 4, -97, -95); sw.wall(6.4, 12, -97, -95); const flank = [sw.gate(3.2, 4, -95, -90.6, true), sw.gate(6.4, 7.2, -95, -90.6, true)];
    const captain = makeCaptain(mats, K); scene.add(captain.group); sw.hideCaptain = true; ants[0].big = 1.7;
    { const ant = ants[0]; ant.spd = 4.3; }

    // ═════ 橱柜外壳 ═════
    const plank = M('woodLight', { color: '#f6e3c6' }), wallM = M('woodLight', { color: '#b9946a' }), dark = M('woodLight', { color: '#96714e' }), dim = M('wood', { color: '#8d7258' });
    const floorBox = (b, z0, z1, y = 0, m = plank, h = 1.2) => { X.hit([0, y - h / 2, (z0 + z1) / 2], [24.6, h, z0 - z1], { s: 'wood' }); const n = Math.round((z0 - z1) / 6.2), L = (z0 - z1) / n; for (let i = 0; i < n; i++) for (const [x, w] of [[-8.2, 8], [0, 8.2], [8.2, 8]]) b.add(m, rbox(w - 0.05, h, L - 0.04, 0.05), [x, y - h / 2 - ((i * 7 + x) % 3) * 0.004, z0 - (i + 0.5) * L], undefined, 1, 0.1); };
    const shellRun = (z0, z1, y0, top, far) => { const b = X.section(z0, z1, far), s = X.shell(b), L = z0 - z1, zc = (z0 + z1) / 2, hgt = top - y0;
      s.add(wallM, new THREE.PlaneGeometry(L, hgt), [-12.2, y0 + hgt / 2, zc], [0, PI / 2, 0], 1, 0.07); s.add(wallM, new THREE.PlaneGeometry(L, hgt), [12.2, y0 + hgt / 2, zc], [0, -PI / 2, 0], 1, 0.07); s.add(dim, new THREE.PlaneGeometry(25, L), [0, top, zc], [PI / 2, 0, 0], 1, 0.06);
      for (let z = z0 - 5; z > z1; z -= 12) { s.add(dark, rbox(0.5, hgt, 1.1, 0.1), [-12, y0 + hgt / 2, z]); s.add(dark, rbox(0.5, hgt, 1.1, 0.1), [12, y0 + hgt / 2, z]); s.add(dark, rbox(24.4, 0.9, 0.9, 0.1), [0, top - 0.4, z]); } s.add(dark, rbox(0.4, 0.7, L, 0.08), [-12, y0 + 0.35, zc]).add(dark, rbox(0.4, 0.7, L, 0.08), [12, y0 + 0.35, zc]); return b; };
    const A = shellRun(16, -42, -8, 17), Bz = shellRun(-42, -77, -8, 17), C = shellRun(-77, -97, -3, 20, 50), D = shellRun(-97, -148, -3, 21, 52), E1 = shellRun(-148, -222, -10, 21, 62), E2 = shellRun(-222, -304, -10, 21, 90);
    X.hit([-12.6, 10, -140], [0.8, 60, 330], { s: 'wood' }); X.hit([12.6, 10, -140], [0.8, 60, 330], { s: 'wood' }); X.hit([0, 6, 14.6], [25, 14, 0.8], { noCam: true, s: 'wood' });
    // 右边柜门的缝：一线灯光斜着照进来
    const slit = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd08a').multiplyScalar(2.2) }); slit.userData.noShadow = true;
    for (const [z, y, g] of [[2, 6.5, A], [-32, 6.5, A], [-58, 6.5, Bz], [-88, 9, C], [-112, 13, D], [-136, 13, D], [-176, 12, E1], [-206, 10, E1], [-240, 7, E2], [-272, 6, E2]]) { g.add(slit, rbox(0.1, 11, 0.24, 0.02), [12.1, y, z]); for (const e of [0, 1]) X.shaft(g, [5.4 - e * 0.6, y - 2.6 + e, z - 0.5 - e * 1.6], [0, 0.12 * e, -1.02], 6.4, 15.5, '#ffd9a0', 0.12); }
    // 摆设：放下去同时登记碰撞和蚂蚁绕行
    const put = (x, z, r, h, y = 0, o = {}) => { X.drum([x, y + h / 2, z], r, h, { noCam: h > 5, ...o }); if (z > Z0 - 2) sw.disc(x, z, r + 0.35); };
    const P = {
      jar: (b, x, z, r, h, fill, cap, y = 0, label) => { jar(b.at([x, y, z], [0, rnd(0, 6), 0]), K, Q, r, h, fill, cap, label); put(x, z, r, h * 1.08, y); }, tin: (b, x, z, r, h, label, y = 0, ry) => { tin(b.at([x, y, z], [0, ry ?? rnd(-0.4, 0.4), 0]), Q, r, h, label); put(x, z, r, h, y); }, sack: (b, x, z, r, h, y = 0, ry = 0, label) => { sack(b.at([x, y, z], [0, ry, 0]), Q, r, h, label); put(x, z, r, h, y, { s: 'paper' }); },
    };
    const flour = X.board('面粉', 2, 1.2, { bg: '#f1e6ca', fg: '#1f4f86' }).material, riceL = X.board('大米', 2, 1.2, { bg: '#f1e6ca', fg: '#8c2219' }).material;

    // ═════ 糖：泡泡裹着飞，落地成堆 ═════
    const stations = []; const station = (b, x, z, r = 1.9, h = 1.0, y = 0) => { b.add(Q.sugar, moundGeo(r, h), [x, y - 0.02, z], undefined, 1, 0.5); X.inst(b, new THREE.BoxGeometry(1, 1, 1), Q.crystal, crystals(70, r * 1.25, h * 0.9, 0.1).map((c) => [[c[0][0] + x, c[0][1] + y, c[0][2] + z], c[1], c[2]])); stations.push({ x, z, y, r: r + 1.1 }); };
    let charges = 0, tick = 0; const cubes = new THREE.InstancedMesh(rbox(0.2, 0.2, 0.2, 0.04), Q.crystal, 3); cubes.frustumCulled = false; scene.add(cubes); const _m = new THREE.Matrix4(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0), _p = V(), _p2 = V();
    const grainGeo = (() => { const g = new THREE.Group(), b = new Bag(g, mats); for (let i = 0; i < 16; i++) { const a = rnd(0, TAU), u = rnd(-1, 1), r = Math.cbrt(rnd()) * 0.62, q = Math.sqrt(1 - u * u), s = rnd(0.12, 0.24); b.add(Q.crystal, rbox(s, s, s, 0.02), [Math.cos(a) * q * r, u * r * 0.8 - 0.1, Math.sin(a) * q * r], [rnd(0, 3), rnd(0, 3), 0]); } b.flush(); return g.children[0].geometry; })();
    const heaps = []; S.heaps = heaps; const heapGeo = moundGeo(1.15, 0.72, 22), pool = Array.from({ length: 5 }, () => { const g = new THREE.Group(), m = new THREE.Mesh(heapGeo, Q.sugar); m.castShadow = m.receiveShadow = true; g.add(m); const c = X.inst(g, new THREE.BoxGeometry(1, 1, 1), Q.crystal, crystals(26, 1.2, 0.7, 0.11)); c.castShadow = false; g.visible = false; scene.add(g); return { g, used: false }; });
    const dropHeap = (h) => { h.dead = true; sw.remove(h.food); h.vis.used = false; h.vis.g.visible = false; heaps.splice(heaps.indexOf(h), 1); }; S.dropHeap = dropHeap;
    function spill(x, y, z) {
      if (S.ride) { S.ride.sugarAt(x, z); }
      let st = null; for (const s of sites) if (s.on() && Math.hypot(x - s.x, z - s.z) < s.r + 0.6) st = s;
      if (st) { const n = heaps.filter((h) => h.site === st).length; const a = n * 2.1 + 0.6; x = st.x + (st.max > 1 ? Math.cos(a) * 1.3 : 0); z = st.z + (st.max > 1 ? Math.sin(a) * 0.8 : 0); }
      sfx('paintPour', V(x, y, z), { pitch: 1.6, volume: 0.5 }); fx.burst(V(x, hAt(x, z) + 0.4, z), '#fffaf0', 16);
      if (S.ride) return null; if (sw.solidAt(x, z)) return null;
      const vis = pool.find((q) => !q.used); if (!vis) return null; vis.used = true; vis.g.visible = true; vis.g.position.set(x, hAt(x, z), z); vis.g.rotation.y = rnd(0, 6); vis.g.scale.setScalar(0.1);
      const h = { food: sw.food([x, hAt(x, z), z], { r: 1.0, cap: 45 }), vis, amt: 1, site: st, t: 0, x, z }; heaps.push(h); if (heaps.length > 4) dropHeap(heaps.find((q) => !q.lock) ?? heaps[0]);
      if (!f.spill) { f.spill = 1; say('ant', '糖！同志们，天上掉糖了！', 2); } return h;
    }
    S.spill = spill;
    let yawPrev = PI; const mouth = { pos: V(), alive: true, rider: null };
    tools.onBlow = (b) => {
      const dir = V(Math.sin(yawPrev), 0, Math.cos(yawPrev)), p = B;
      if (S.gecko?.gaping && Math.hypot(S.gecko.at.x - p.pos.x, S.gecko.at.z - p.pos.z) < 17) { b.to = mouth; b.geck = true; p.yaw = Math.atan2(S.gecko.at.x - p.pos.x, S.gecko.at.z - p.pos.z); return; } // 张着嘴就往嘴里飞
      if (!S.ride && charges <= 0) return; if (!S.ride) charges--; b.sugar = true; b.to = null; b.rise = -0.7; b.life = 9; const g = new THREE.Mesh(grainGeo, Q.crystal); g.castShadow = true; b.m.add(g); b.g = g; b.onPop = (by) => { if (by !== 'gone') spill(b.pos.x, b.pos.y, b.pos.z); };
      sfx('paintPour', p.pos, { pitch: 2, volume: 0.4 });
      if (S.ride) return S.ride.toss(b);
      // 前方有机关：帮着瞄，正好落上去
      let best = null, bs = 0.62; for (const s of sites) { if (!s.on()) continue; const dx = s.x - p.pos.x, dz = s.z - p.pos.z, d = Math.hypot(dx, dz), a = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - yawPrev), Math.cos(Math.atan2(dx, dz) - yawPrev))); if (d < 11 && a < bs) { bs = a; best = { dx: dx / d, dz: dz / d, d }; } }
      p.yaw = best ? Math.atan2(best.dx, best.dz) : yawPrev; if (best) dir.set(best.dx, 0, best.dz); const v = best ? Math.max(0.2, best.d - 0.95) * 2.4 : 5 * 2.4; b.pos.set(p.pos.x, p.pos.y + 0.95, p.pos.z).addScaledVector(dir, 0.95); b.vel.copy(dir).multiplyScalar(v);
    };

    // 机关：糖撒在这儿、蚂蚁够数就动
    const sites = []; S.sites = sites; const site = (o) => { const s = { r: 2.6, max: 1, n: 0, on: () => true, y: 1.4, ...o }; s.ui = X.counter(1.0); sites.push(s); s.ring = X.mesh(new THREE.RingGeometry(s.r * 0.86, s.r, 40), new THREE.MeshBasicMaterial({ color: '#ffd98a', transparent: true, opacity: 0.35, depthWrite: false }), [s.x, hAt(s.x, s.z) + 0.03, s.z], scene, false); s.ring.rotation.x = -PI / 2; return s; };

    // ═════ A 糖罐、果酱、饭勺、罐头 ═════
    floorBox(A, 15, -14); floorBox(A, -23, -42); X.hit([0, -4, -18.5], [24, 0.4, 9], { s: 'wood' }).enabled = false; A.add(dim, rbox(24.4, 0.6, 9.4, 0.1), [0, -7.6, -18.5]); for (const z of [-14, -23]) A.add(dark, rbox(24.4, 0.3, 0.2, 0.05), [0, -0.12, z + (z > -20 ? 0 : 0)]);
    { const q = A.at([-6.6, 2.05, 3.2], [0, 0.25, 0]).at([0, 0, 0], [0, 0, -PI / 2 - 0.05]); q.add(K.glass, jarGeo(2.1, 5.2), [0, -4.2, 0]); q.add(Q.sugar, cyl(1.85, 3.4, 26), [0.35, -2.2, 0], undefined, [0.8, 1, 0.98]); X.hit([-8.6, 1.9, 3.7], [5, 3.8, 4], { rot: [0, 0.25, 0] }); sw.wall(-12, -6.2, 1.4, 6); const l = X.board('白糖', 2.2, 1.3, { bg: '#f6f1e2', fg: '#c2311f' }); l.position.set(-8.3, 2.6, 5.95); l.rotation.set(-0.35, 0.25, 0); A.group.add(l); A.add(Q.cap, cyl(1.7, 0.7, 36), [-5.4, 0.36, 8.4], [0.03, 0, 0]); put(-5.4, 8.4, 1.7, 0.72); }
    station(A, -4.4, 3.0, 2.0, 1.05);
    { const q = A.at([9.2, 1.75, -6.6], [0, -0.35, 0]).at([0, 0, 0], [0, 0, PI / 2 + 0.06]); q.add(K.glass, jarGeo(1.8, 4.2), [0, -3.2, 0]); q.add(Q.jam, cyl(1.55, 2.6, 24), [-0.3, -1.6, 0], undefined, [0.75, 1, 0.98]); X.hit([10, 1.7, -7.2], [3.8, 3.4, 3.4], { rot: [0, -0.35, 0] }); sw.wall(7.8, 12, -9.4, -4.8); }
    const jamG = X.rig((b) => { b.add(Q.jam, moundGeo(1.9, 0.34), [0, 0.02, 0]); for (let i = 0; i < 5; i++) b.add(Q.jam, ball(0.3, 12, 8), [Math.cos(i * 1.4) * 1.0, 0.24, Math.sin(i * 1.4) * 0.9], undefined, [1, 0.7, 1]); }, A); jamG.position.set(6, 0, -5.4);
    const JAM = { food: sw.food([6, 0, -5.4], { r: 1.5, cap: 200, infinite: true }), g: jamG, k: 1 };
    tools.wet({ pos: V(6, 0.35, -5.4), r: 1.1, aim: 1.6, range: 11, on: () => JAM.k > 0.5, hit: () => { sw.scare = { x: 6, z: -5.4 }; wetM.paint(6, -5.4, 2.9); } });
    // 饭勺：柄宽 2.2，够人走
    const paddle = X.rig((b) => { const s = new THREE.Shape(); s.moveTo(-1.05, 6); s.quadraticCurveTo(0, 6.5, 1.05, 6); s.lineTo(1.1, -1.4); s.quadraticCurveTo(1.3, -2.4, 1.9, -3.0); s.bezierCurveTo(2.4, -4.4, 1.6, -6.2, 0, -6.2); s.bezierCurveTo(-1.6, -6.2, -2.4, -4.4, -1.9, -3.0); s.quadraticCurveTo(-1.3, -2.4, -1.1, -1.4); s.closePath(); const g = plate(s, 0.16, 0.035); g.rotateY(PI); b.add(M('woodLight', { color: '#f0cf9c' }), g, [0, -0.09, 0], undefined, 1, 0.14); b.add('wood', cyl(0.22, 0.24, 18), [0, 0, 5.3]); });
    // plate 之后 Z 反了：勺头要朝 -Z
    const PD = { pos: V(-5.6, 0.12, -8.6), yaw: -0.95, cols: [[X.hit([0, 0, 0], [2.2, 0.22, 8], { moving: true, s: 'wood', noJet: true }), 2.1], [X.hit([0, 0, 0], [3.7, 0.22, 4.2], { moving: true, s: 'wood', noJet: true }), -4]] };
    const setPaddle = () => { paddle.position.copy(PD.pos); paddle.rotation.y = PD.yaw; const q = paddle.quaternion; for (const [c, z] of PD.cols) c.setPose(_p.set(0, 0, z).applyQuaternion(q).add(PD.pos), q); }; setPaddle();
    const S1 = site({ id: 'spoon', x: -5.6, z: -8.6, r: 2.8, need: 40, on: () => !f.spoon, go: () => solveSpoon() });
    function solveSpoon(quiet) {
      if (f.spoon) return; f.spoon = 1; const end = V(-3, 0.02, -18.5); const fin = () => { PD.pos.copy(end); PD.yaw = 0; setPaddle(); spoonOn = true; GATE.spoon.set(true); sw.remove(JAM.food); };
      if (quiet) { JAM.k = 0; return fin(); } const near = sw.near(S1.x, S1.z, 5.5).sort((a, b) => Math.hypot(a.x - S1.x, a.z - S1.z) - Math.hypot(b.x - S1.x, b.z - S1.z)).slice(0, 48);
      const job = sw.job(near, (i) => { const e = i % 2 ? 1 : -1, z = -5.6 + (i >> 1) * 0.5, w = z < -2 ? 1.75 : 1.0; _p2.set(e * w, 0, z).applyAxisAngle(_y, PD.yaw).add(PD.pos); if (_p2.z < -13.5) { _p2.z = -13.4 + ((i * 5) % 9) * 0.22; } return { x: _p2.x, y: 0, z: _p2.z, yaw: PD.yaw + PI, pitch: -0.12, move: S1.mv }; }); S1.mv = 0.3;
      sfx('antMarch', V(-5, 0, -8)); say('ant', '四十只到齐！起——勺！', 2); const p0 = PD.pos.clone(), y0 = PD.yaw;
      F.tween(0.9, (k) => { PD.pos.y = lerp(0.12, 0.62, smooth(k)); setPaddle(); }).then(() => { S1.mv = 3; return F.tween(2.8, (k) => { const q = smooth(k); PD.pos.set(lerp(p0.x, -3, q), 0.62 + Math.sin(k * 40) * 0.02, lerp(p0.z, -8.4, q)); PD.yaw = lerp(y0, 0, q); setPaddle(); }); }).then(() => F.tween(2.6, (k) => { PD.pos.set(-3, 0.62, lerp(-8.4, -18.5, k * k * (2 - k))); setPaddle(); })).then(() => F.tween(0.28, (k) => { PD.pos.y = lerp(0.62, 0.02, k * k); setPaddle(); })).then(() => { fin(); job.free(); sfx('clang', PD.pos, { pitch: 0.6 }); sfx('step_wood', PD.pos); fx.land(V(-3, 0, -14), 0.8); fx.land(V(-3, 0, -23), 0.8); game.shake(0.3, PD.pos); S.obj('过饭勺桥。对岸有罐头堵着门'); });
    }
    const _y = V(0, 1, 0);
    F.once(() => f.spoon && JAM.food.on === false, () => F.tween(1.6, (k) => { JAM.k = 1 - k; jamG.scale.set(1 - k * 0.9, 1 - k, 1 - k * 0.9); jamG.visible = k < 1; }));
    // 对岸：糖碗、饼干渣、罐头门
    X.model('wooden_bowl_02', [-8.8, 0, -28.6], 0.4, 1, A, (b) => b.add('wood', G.bowl(1.3, 1.4))); put(-8.8, -28.6, 1.25, 1.4); station(A, -6.6, -27.6, 1.5, 0.7);
    const crG = X.rig((b) => { const m = M('cork', { color: '#e2ab62' }); b.add(m, cyl(1.5, 0.42, 30), [0.4, 0.45, -0.3], [0.32, 0, 0.1]); for (let i = 0; i < 16; i++) b.add(m, rbox(rnd(0.12, 0.42), rnd(0.1, 0.25), rnd(0.12, 0.4), 0.05), [rnd(-1.7, 1.7), 0.1, rnd(-1.2, 1.7)], [0, rnd(0, 3), 0]); }, A); crG.position.set(7.2, 0, -30);
    const CRUMB = { food: sw.food([7.2, 0, -30], { r: 1.5, cap: 200, infinite: true, on: false }) }; F.once(() => f.spoon, () => { CRUMB.food.on = !f.can; });
    tools.wet({ pos: V(7.2, 0.5, -30), r: 1.1, aim: 1.6, range: 11, on: () => CRUMB.food.on && !f.can, hit: () => { sw.scare = { x: 7.2, z: -30 }; wetM.paint(7.2, -30, 2.9); } });
    const wall = (b, z, x0, h, top) => { for (const e of [-1, 1]) X.slab(b, wallM, [e * (x0 + 12.4) / 2, top / 2, z], [12.4 - x0, top, 0.9], { r: 0.08, uv: 0.08, s: 'wood' }); X.slab(b, wallM, [0, (top + h) / 2, z], [x0 * 2, top - h, 0.9], { r: 0.08, uv: 0.08, s: 'wood', turn: true }); b.add(dark, rbox(x0 * 2 + 1.2, 0.6, 1.2, 0.1), [0, h + 0.1, z]); for (const e of [-1, 1]) b.add(dark, rbox(0.6, h, 1.2, 0.1), [e * (x0 + 0.1), h / 2, z]); };
    wall(A, -42, 2.9, 4.5, 17);
    const canG = X.rig((b) => tin(b, Q, 2.35, 3.9, Q.peach)); const canC = X.drum([0, 1.95, -42], 2.35, 3.9, { moving: true }), CAN = V(0, 0, -42), setCan = () => { canG.position.copy(CAN); canC.setPose(_p.copy(CAN).setY(1.95)); }; setCan();
    { let cd = 0; tools.wet({ pos: () => _p.copy(CAN).setY(2), r: 2.2, aim: 0.12, range: 7, hit: () => { if (game.time > cd) { cd = game.time + 0.5; sfx('clang', CAN, { pitch: 0.8, volume: 0.4 }); } } }); }
    const S2 = site({ id: 'can', x: 0, z: -37.4, r: 2.8, need: 60, max: 2, on: () => f.spoon && !f.can, go: () => solveCan() });
    function solveCan(quiet) {
      if (f.can) return; f.can = 1; const fin = () => { CAN.set(8.2, 0, -47.6); setCan(); GATE.can.set(true); sw.remove(CRUMB.food); HONEY.food.on = !f.pin; crG.visible = false; sw.disc(8.2, -47.6, 2.7); }; if (quiet) return fin();
      let dirY = PI; const job = sw.job(sw.near(S2.x, S2.z, 6).slice(0, 72), (i) => { const row = Math.floor(i / 16), a = dirY + PI + ((i % 16) - 7.5) * 0.17, r = 2.75 + row * 0.6; return { x: CAN.x + Math.sin(a) * r, y: 0, z: CAN.z + Math.cos(a) * r, yaw: a + PI, move: 3, pitch: row ? 0 : -0.25 }; }); sfx('creak', CAN);
      const go = async () => { await F.tween(1.2, (k) => { CAN.x = Math.sin(k * 60) * 0.03; setCan(); }); sfx('chessMove', CAN, { pitch: 0.5 }); await F.tween(3, (k) => { CAN.set(0, 0, lerp(-42, -47.4, smooth(k))); setCan(); if (Math.random() < 0.2) fx.dust(CAN, 0.6); }); dirY = PI / 2; await F.tween(2.2, (k) => { CAN.set(lerp(0, 8.2, smooth(k)), 0, lerp(-47.4, -47.6, k)); setCan(); }); job.free(); fin(); sfx('clang', CAN, { pitch: 0.7 }); game.shake(0.25, CAN); }; go();
    }
    P.tin(A, -9.6, -10.6, 1.9, 4.4, Q.fish); P.jar(A, 9.6, 6.6, 1.7, 5.4, Q.bean, Q.capG); P.sack(A, 9.2, 1.4, 2.0, 5.6, 0, -0.5, flour); P.jar(A, -10.2, 11, 1.5, 5, Q.noodle, Q.capY); P.tin(A, -9.4, -36.4, 2.1, 5, Q.tea); P.jar(A, 9.8, -37.6, 1.7, 5.6, Q.paprika, Q.cap); P.jar(A, 10.4, -25.2, 1.4, 4.6, Q.herb, Q.capG); X.model('wooden_spoon', [8.2, 0.05, 10.6], 2.2, 1, A, (b) => spoon(b, 'woodLight', 0.6)); X.model('yellow_onion', [-10.2, 0, -4.4], 0, 1.1, A, (b) => b.add(K.yellow, ball(0.9), [0, 0.8, 0])); put(-10.2, -4.4, 0.8, 1.7);
    A.add(Q.paperY, rbox(2.6, 5.4, 1.2, 0.05), [-10.4, 2.7, -32.4], [0, 0.5, 0]); put(-10.4, -32.4, 1.4, 5.4); for (let i = 0; i < 9; i++) A.add(Q.noodle, cyl(0.08, 5.6, 6), [-10.6 + (i % 3) * 0.2, 3.3, -32.2 - (i / 3 | 0) * 0.18], [0.05 * (i % 3), 0, 0.05 * ((i % 4) - 1.5)]);

    // ═════ B 蜂蜜、擀面杖 ═════
    floorBox(Bz, -42, -74); Bz.add(dim, rbox(24, 0.4, 3.4, 0.05), [0, -3.4, -75.6]); for (const z of [-73.9, -77.3]) Bz.add(dark, rbox(24.4, 3.4, 0.16, 0.05), [0, -1.72, z]);
    const honeyG = X.rig((b) => { b.add(Q.honey, moundGeo(2.0, 0.42), [0, 0.02, 0]); b.add(Q.honey, moundGeo(0.8, 0.8), [0, 0.1, 0]); }, Bz); honeyG.position.set(0, 0, -57.5);
    const drip = X.rig((b) => { b.add('woodLight', tube([[0, 11.2, 0], [0, 13, 0.3], [0, 17, 0.6]], 0.16, 12, 8)); for (let i = 0; i < 5; i++) b.add('woodLight', cyl(0.8 - Math.abs(i - 2) * 0.17, 0.2, 20), [0, 10.2 + i * 0.3, 0]); b.add(Q.honey, cyl(0.86, 0.7, 20, 0.7), [0, 10.7, 0]); b.add(Q.honey, cyl(0.09, 9.6, 8, 0.05), [0, 5.2, 0]); }, Bz); drip.position.set(0, 0, -57.5);
    const HONEY = { food: sw.food([0, 0, -57.5], { r: 1.6, cap: 200, infinite: true, on: false }) }; tools.wet({ pos: V(0, 0.45, -57.5), r: 1.2, aim: 1.5, range: 11, on: () => !f.pin, hit: () => { sw.scare = { x: 0, z: -57.5 }; wetM.paint(0, -57.5, 3.1); } });
    station(Bz, -8.2, -50.6, 1.7, 0.9); sack(Bz.at([-10.4, 0, -51.6], [0, 0.9, 0]), Q, 1.7, 4.6); put(-10.4, -51.6, 1.6, 4.4);
    wall(Bz, -72.6, 9, 3.3, 17); Bz.add(K.china, rbox(5, 1.5, 0.2, 0.1), [0, 6.6, -72.05]); { const l = X.board('擀面杖归位处', 5, 1.4, { bg: '#e9dcc0' }); l.position.set(0, 6.6, -71.9); Bz.group.add(l); }
    const pin = X.rig((b) => { const m = M('woodLight', { color: '#eac08a' }); b.add(m, cyl(1.45, 12.4, 36), [0, 0, 0], [0, 0, PI / 2], 1, 0.12); for (const e of [-1, 1]) { b.add('wood', lathe([[0, 0], [0.62, 0], [0.5, 0.3], [0.72, 1.2], [0.62, 2.0], [0, 2.2]], 24), [e * 6.2, 0, 0], [0, 0, -e * PI / 2]); b.add(K.red, ring(1.46, 0.06, 6, 36), [e * 5.2, 0, 0], [0, PI / 2, 0]); } });
    const PIN = { z: -70.2, y: 1.45, roll: 0, yaw: 0 }, pinC = X.drum([0, 1.45, -70.2], 1.45, 16.8, { rot: [0, 0, PI / 2], moving: true, s: 'wood', noCam: true }), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), qz = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, PI / 2)), pinTop = X.hit([0, -0.3, -75.6], [17, 0.6, 3.3], { s: 'wood' }); pinTop.enabled = false;
    const setPin = () => { _q.setFromAxisAngle(_y, PIN.yaw); _q2.setFromAxisAngle(_x, PIN.roll); pin.quaternion.copy(_q).multiply(_q2); pin.position.set(0, PIN.y, PIN.z); if (pinC.enabled) pinC.setPose(pin.position, _q2.copy(_q).multiply(qz)); }; const _x = V(1, 0, 0); setPin();
    const S3 = [-1, 1].map((e) => site({ id: e < 0 ? 'pinL' : 'pinR', x: e * 6.6, z: -66.4, r: 2.5, need: 35, on: () => f.can && !f.pin, pair: true }));
    function solvePin(quiet) {
      if (f.pin) return; f.pin = 1; sw.remove(HONEY.food); const fin = () => { PIN.z = -75.6; PIN.y = -1.45; PIN.yaw = 0; setPin(); pinC.enabled = false; pinTop.enabled = true; GATE.pin.set(true); honeyG.visible = false; }; if (quiet) return fin();
      const jobs = S3.map((s) => sw.job(sw.near(s.x, s.z, 5).slice(0, 44), (i) => ({ x: s.x + ((i % 11) - 5) * 0.52, y: 0, z: Math.max(PIN.z + 1.75 + ((i / 11) | 0) * 0.6, -73.2 + ((i * 3) % 7) * 0.3), yaw: PI, move: 3, pitch: i < 11 ? -0.3 : 0 }))); sfx('creak', V(0, 1, -70)); const s0 = PIN.yaw;
      const go = async () => { await F.tween(1, (k) => { PIN.yaw = lerp(s0, 0, smooth(k)); setPin(); }); await F.tween(2.4, (k) => { const q = k * k; PIN.z = lerp(-70.2, -74.4, q); PIN.roll = -q * 4.2 / 1.45; setPin(); if (Math.random() < 0.3) sfx('chessMove', pin.position, { pitch: 0.4, volume: 0.5 }); }); await F.tween(0.42, (k) => { PIN.z = lerp(-74.4, -75.6, k); PIN.y = lerp(1.45, -1.45, k * k); PIN.roll -= 0.05; setPin(); }); jobs.forEach((j) => j.free()); fin(); sfx('explosion', pin.position, { volume: 0.4, pitch: 1.4 }); game.shake(0.6, pin.position); for (let i = -3; i < 4; i++) fx.dust(V(i * 2.4, 0, -75.6), 1.4); F.reach(2); S.obj('过去看看：墙上在漏水'); }; go();
    }
    P.jar(Bz, 10, -55, 1.8, 6, Q.rice, Q.cap); P.tin(Bz, 9.6, -62.4, 1.9, 4.2, Q.fish); P.jar(Bz, -10.1, -57.6, 1.6, 5.2, Q.pepper, Q.capY); P.jar(Bz, -9.8, -63, 1.5, 4.4, Q.bean, Q.cap); P.jar(Bz, 10.4, -51.8, 1.3, 4.2, Q.herb, Q.capG); X.model('food_apple_01', [-6.6, 0, -45.2], 0.5, 1, Bz, (b) => b.add(K.red, ball(0.9), [0, 0.8, 0])); put(-6.6, -45.2, 0.9, 1.6);

    // ═════ C 漏水的墙：蚂蚁叠坡 ═════
    floorBox(C, -77.2, -96.4); X.hit([0, TOP / 2 - 0.4, -122], [24.6, TOP + 0.8, 51.6], { s: 'wood' });
    for (let i = 0; i < 4; i++) { const x = -9.2 + i * 6.13; C.add(M('woodPainted', { color: '#c9b48e' }), rbox(5.9, 5.3, 0.4, 0.14, 2), [x, 3.1, -96.0], undefined, 1, 0.1); C.add('brass', tube([[x - 0.8, 3.6, -95.7], [x - 0.6, 3.3, -95.3], [x + 0.6, 3.3, -95.3], [x + 0.8, 3.6, -95.7]], 0.1, 16, 8)); } C.add(plank, rbox(24.5, 0.5, 1.0, 0.12, 2), [0, TOP - 0.26, -96.2], undefined, 1, 0.1, true);
    const FLOW = { k: 1, valve: 0, off: false, v: 0 }; C.add('copper', tube([[-11.8, 3.4, -86], [-11.6, 8, -87], [-11.4, 11.4, -90], [-6, 11.6, -96.6], [0, 11.5, -96.8], [0, 10.6, -96.0], [0, 9.6, -95.6]], 0.34, 60, 12)); for (const p of [[-11.5, 9, -88], [-5, 11.6, -96.7]]) C.add('brass', cyl(0.5, 0.6, 16), p, [0.6, 0, 0.3]);
    const wheel = X.rig((b) => { b.add('brass', ring(1.5, 0.1, 8, 36), [0, 0, 0], [0, PI / 2, 0]); b.add('brass', ring(0.55, 0.08, 8, 24), [0, 0, 0], [0, PI / 2, 0]); for (let i = 0; i < 8; i++) { const a = i * TAU / 8; b.add(K.blue, rbox(0.9, 0.09, 0.8, 0.03), [0, Math.sin(a) * 1.3, Math.cos(a) * 1.3], [-a + 0.4, 0, 0]); b.add('brass', cyl(0.05, 1.3, 8), [0, Math.sin(a) * 0.75, Math.cos(a) * 0.75], [PI / 2 - a, 0, 0]); } b.add('steelDark', cyl(0.2, 1.4, 14), [0, 0, 0], [0, 0, PI / 2]); }, C); wheel.position.set(-10.9, 3.4, -86);
    { const s = X.board('↓ 关水', 2.4, 1, { bg: '#1f4f86', fg: '#f7f0dc' }); s.position.set(-11.85, 6.2, -86); s.rotation.y = PI / 2; C.group.add(s); const s2 = s.clone(); s2.position.set(-9.8, 0.75, -83.4); s2.rotation.set(-0.25, 0.5, 0, 'YXZ'); C.group.add(s2); }
    tools.wet({ pos: V(-10.9, 3.4, -86), r: 1.5, aim: 1.7, range: 12, near: 5, on: () => !FLOW.off, hit: (dt) => { FLOW.valve = Math.min(1, FLOW.valve + dt * 3.2); FLOW.v = Math.min(9, FLOW.v + dt * 26); } });
    const fallMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uK: { value: 1 } }, vertexShader: 'varying vec2 u; uniform float uT; void main(){ u = uv; vec3 p = position; p.z += sin( p.x * 3. + uT * 6. + p.y * 1.3 ) * .06; gl_Position = projectionMatrix * modelViewMatrix * vec4( p, 1. ); }',
      fragmentShader: 'uniform float uT, uK; varying vec2 u; float h( vec2 p ){ return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 43758.5 ); } float n( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + 1. ), f.x ), f.y ); } void main(){ float w = abs( u.x - .5 ) * 2., s = n( vec2( u.x * 26., u.y * 3. + uT * 5. ) ) * .6 + n( vec2( u.x * 60., u.y * 9. + uT * 9. ) ) * .4; float e = smoothstep( uK * 1.02, uK * .55, w + ( s - .5 ) * .5 ); float a = e * ( .3 + s * .6 ) * step( .01, uK ); gl_FragColor = vec4( mix( vec3( .35, .62, .7 ), vec3( 1.25, 1.35, 1.4 ), smoothstep( .45, .85, s ) ), a ); }' });
    const fall = X.mesh(new THREE.PlaneGeometry(7.4, 6.2, 12, 8), fallMat, [0, 3.1, -95.6], C, false); fall.renderOrder = 3; const fall2 = X.mesh(new THREE.PlaneGeometry(1.5, 3.6, 4, 8), fallMat, [0, 7.9, -95.55], C, false); fall2.renderOrder = 3;
    const puddle = X.pool({ geo: new THREE.CircleGeometry(4.6, 40).rotateX(-PI / 2), pos: [0, 0.03, -94.2], depth: 0.3, absorb: 0.7, amp: 0.01, foam: 0.4, bump: 0.25 }, -4.6, 4.6, -96, -90, 0.03, C); GATE.falls = sw.gate(-4, 3.2, -95, -92.4);
    // 蚂蚁坡
    const LAD = { k: 0, job: null, col: null }; { const L = Math.hypot(6.6, TOP), a = Math.atan2(TOP, 6.6); LAD.a = a; LAD.col = X.hit([0, TOP / 2 - 0.12, -92.9 + 0.12], [3.5, 0.3, L + 0.5], { rot: [a, 0, 0], s: 'paper', noJet: true, noCam: true }); LAD.col.enabled = false; }
    const S4 = site({ id: 'ladder', x: 0, z: -88.2, r: 3, need: 50, max: 2, on: () => f.pin && !f.ruler, y: 2 });
    station(C, 8.4, -82.4, 1.6, 0.85); X.model('wicker_basket_01', [10, 0, -87.4], 0.9, 0.6, C); put(10, -87.4, 1.7, 2);
    const ruler = X.rig((b) => { const s = std1({ roughness: 0.5, map: canvasTex(1024, 256, (g, w, h) => { g.fillStyle = '#e9c98c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(120,76,30,${Math.random() * 0.18})`; g.beginPath(); const y = Math.random() * h; g.moveTo(0, y); g.bezierCurveTo(w / 3, y + 8, w * 0.6, y - 8, w, y); g.stroke(); } g.fillStyle = '#3a2412'; for (let i = 0; i <= 80; i++) g.fillRect(i * w / 80, 0, 3, i % 10 ? (i % 5 ? 34 : 52) : 78); g.font = '700 54px Georgia,serif'; for (let i = 0; i < 8; i++) g.fillText(i, i * w / 8 + 10, 128); }) }); b.add('woodLight', rbox(2.6, 0.22, 9.5, 0.05), [0, 0, 0]); const p = new THREE.PlaneGeometry(9.5, 2.56); p.rotateX(-PI / 2); p.rotateY(PI / 2); b.add(s, p, [0, 0.115, 0], undefined, 1, 0); });
    const RL = { k: 0, col: X.hit([5.2, 0, -92.9], [2.6, 0.22, 9.5], { s: 'wood', moving: true, noJet: true, noCam: true }) }; const setRuler = (k) => { RL.k = k; const s = clamp(k / 0.45, 0, 1), r = smooth(clamp((k - 0.45) / 0.55, 0, 1)), a = LAD.a * r; const zc = lerp(-101.4, -95.6, smooth(s)); if (r <= 0) { ruler.position.set(5.2, TOP + 0.12, zc); ruler.rotation.set(0, 0, 0); } else { const cz = lerp(-95.6, -92.9, r), cy = lerp(TOP + 0.12, TOP / 2 + 0.02, r); ruler.position.set(5.2, cy, cz); ruler.rotation.set(a, 0, 0); } RL.col.setPose(ruler.position, ruler.quaternion); }; setRuler(0);
    function solveRuler(quiet) { if (f.ruler) return; f.ruler = 1; FLOW.off = true; const fin = () => { setRuler(1); rulerOn = true; GATE.ruler.set(true); flank.forEach((g) => g.set(false)); LAD.job?.free(); LAD.job = null; LAD.col.enabled = false; LAD.k = 0; CAKE.food.on = true; }; if (quiet) return fin(); sfx('lever', V(8, TOP, -99)); F.tween(1.5, setRuler).then(() => { sfx('clang', V(5, 0, -90), { pitch: 0.5 }); game.shake(0.35, V(5, 3, -92)); fx.dust(V(5.2, 0, -89.6), 1.2); fin(); S.obj('铁铁和蚂蚁从尺子上来'); }); }
    const rPad = game.pad({ pos: [8.9, TOP, -98.6], radius: 1.05, hold: false, onPress: () => solveRuler() }); { const s = X.board('推尺子', 2.2, 0.9); s.position.set(8.9, TOP + 1.9, -100.6); D.group.add(s); D.add('steel', cyl(0.05, 1.6, 8), [8.9, TOP + 0.8, -100.65]); }

    // ═════ D 壁虎 ═════
    { const n = 8; for (let i = 0; i < n; i++) for (const [x, w] of [[-8.2, 8], [0, 8.2], [8.2, 8]]) D.add(M('woodLight', { color: '#efd8b4' }), rbox(w - 0.05, 0.4, 6.36, 0.05), [x, TOP - 0.2, -96.9 - (i + 0.5) * 6.4 + 0.2], undefined, 1, 0.1); }
    for (const [x, z, k] of [[-9.8, -104, 0], [9.9, -106.4, 1], [10.2, -112, 2], [-10, -122.6, 3], [9.7, -120, 4], [-9.9, -139, 5], [10, -137.4, 6], [-10.2, -133, 1], [9.9, -143, 0], [-9.6, -110.6, 6], [9.9, -125.6, 2]]) [() => P.jar(D, x, z, 1.7, 5.4, Q.paprika, Q.cap, TOP), () => P.tin(D, x, z, 1.9, 4.2, Q.tea, TOP), () => P.jar(D, x, z, 1.5, 6, Q.rice, Q.capG, TOP), () => P.sack(D, x, z, 1.9, 5.2, TOP, 0.4, riceL), () => P.sack(D, x, z, 2, 5.6, TOP, -0.4, flour), () => P.tin(D, x, z, 2, 5, Q.fish, TOP), () => P.jar(D, x, z, 1.6, 5, Q.bean, Q.capY, TOP)][k]();
    const geo = makeGecko(mats); scene.add(geo.group, geo.tongue, geo.tip); const PERCH = [[-7.4, 11.3, -116.4, 1], [7.4, 11.3, -130.4, -1]]; for (const [x, , z] of PERCH) { const e = Math.sign(x); X.slab(D, wallM, [e * 8.8, TOP + 6.4, z - 0.6], [7, 13, 0.9], { r: 0.1, uv: 0.08, s: 'wood' }); D.add(dark, rbox(0.7, 13, 1.2, 0.1), [e * 5.2, TOP + 6.4, z - 0.6]); sw.wall(e < 0 ? -12.2 : 4.8, e < 0 ? -4.8 : 12.2, z - 1.4, z + 0.2); } const GK = S.gecko = { on: false, i: 0, st: 'hide', t: 0, wet: 0, gaping: false, fed: 0, need: 4, at: V(), aim: V(), eaten: [], jump: 0, done: false };
    const perchPose = (i, pos, q) => { const [x, y, z, e] = PERCH[i % 2]; pos.set(x, y, z); const up = V(0, 0, 1), fwd = V(e * 0.5, -0.86, 0).normalize(), side = V().crossVectors(up, fwd).normalize(); q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, up, fwd)); return pos; };
    const gp0 = V(), gp1 = V(), gq0 = new THREE.Quaternion(), gq1 = new THREE.Quaternion(); perchPose(0, geo.group.position, geo.group.quaternion); geo.group.scale.setScalar(1.15);
    tools.wet({ pos: () => geo.mouth(_p), r: 1.7, aim: 2.2, range: 14, on: () => GK.on && !GK.jump && GK.st !== 'hide', hit: (dt) => { if (GK.gaping) { GK.t = Math.max(GK.t, 0.5); return; } GK.wet += dt; geo.st.squint = 0.2; if (GK.wet > 0.55) gape(); } });
    function gape() { GK.st = 'gape'; GK.gaping = true; GK.t = 3.2; GK.wet = 0; geo.st.wantOpen = 1; geo.hideTongue(); sfx('roosterHurt', GK.at, { pitch: 0.7, volume: 0.6 }); spit(4); if (!f.gape) { f.gape = 1; say('tomato', '嘴张开了！往里塞“泡泡”！', 2.2); } }
    function spit(n) { for (let k = 0; k < n && GK.eaten.length; k++) { const a = GK.eaten.pop(); geo.mouth(_p); a.x = clamp(_p.x, -4.4, 4.4); a.y = _p.y; a.z = _p.z + 1; sw.wash(a, -Math.sign(_p.x) * 0.5, 0.8, 0.8); } }
    function swallow() { GK.fed++; GK.gaping = false; GK.st = 'burp'; GK.t = 1.1; geo.st.wantOpen = 0; geo.st.squint = 0; sfx('bubble', GK.at, { pitch: 0.5 }); spit(99); fx.burst(GK.at, '#bfeaff', 18); game.shake(0.15, GK.at); const L = ['嗝。', '嗝——', '嗝！嗝！']; if (GK.fed < GK.need) { if (GK.fed === 1) say('bubu', '它在打嗝！再来！', 1.8); game.objective(`铁铁喷壁虎，嘴一张布布就塞“泡泡”　${GK.fed}/${GK.need}`); } else floatAway(); }
    let floatB = null; function floatAway(quiet) { if (GK.done) return; GK.done = true; GK.on = false; GK.st = 'float'; GK.t = 0; spit(99); if (quiet) { geo.group.visible = false; return; } floatB = tools.spawn(geo.group.position.clone(), V(), { r: 3.6, life: 30, arena: (q, dt, t) => { q.vel.set(-Math.sign(q.pos.x) * 0.7, 1.15, -0.4); if (q.pos.y > 19) { tools.pop(q, 'gone'); geo.group.visible = false; } } }); floatB.show = 0.6; sfx('bubble', GK.at, { pitch: 0.35 }); sw.salute(); }
    const stepGecko = (dt, t) => {
      if (!X.near(-120, 70)) { geo.group.visible = false; return; } if (!GK.done || floatB) geo.group.visible = GK.st !== 'float' || !floatB?.dead;
      geo.mouth(GK.at); mouth.pos.copy(GK.at).y -= 0.75; geo.st.look.copy(GK.st === 'aim' || GK.st === 'lash' ? GK.aim : (B.pos.distanceTo(GK.at) < T.pos.distanceTo(GK.at) ? B : T).pos); geo.st.fat = damp(geo.st.fat, GK.fed / GK.need, 4, dt); GK.t -= dt; GK.wet = Math.max(0, GK.wet - dt * 0.25);
      if (GK.st === 'float') { if (floatB && !floatB.dead) { geo.group.position.copy(floatB.pos).y -= 0.4; geo.group.rotation.set(Math.sin(t) * 0.4, geo.group.rotation.y + dt * 0.8, Math.sin(t * 0.8) * 0.4); geo.st.wantOpen = 0.25; } geo.update(dt); return; }
      if (GK.jump > 0) { GK.jump = Math.max(0, GK.jump - dt / 0.9); const k = 1 - GK.jump; geo.group.position.lerpVectors(gp0, gp1, smooth(k)); geo.group.position.y += Math.sin(k * PI) * 2.4; geo.group.quaternion.slerpQuaternions(gq0, gq1, smooth(k)); if (GK.jump === 0) { sfx('bossStomp', GK.at, { volume: 0.4, pitch: 1.6 }); game.shake(0.2, GK.at); GK.st = 'idle'; GK.t = 1.2; } }
      else if (GK.on && !game.cut) {
        if (GK.st === 'idle' && GK.t <= 0) { let best = null, bd = 15; for (const a of ants) if (a.st === WALK && !a.ext && a.z < -97 && a.z > Z0 + 5) { const d = Math.hypot(a.x - GK.at.x, a.y - GK.at.y, a.z - GK.at.z); if (d < bd) { bd = d; best = a; } } if (best) { GK.st = 'aim'; GK.t = 1.15; GK.prey = best; GK.aim.set(best.x, best.y + 0.2, best.z); sfx('uiMove', GK.at, { pitch: 0.6 }); } else GK.t = 0.5; }
        else if (GK.st === 'aim') { if (GK.t > 0.35 && GK.prey?.st === WALK) GK.aim.lerp(_p.set(GK.prey.x, GK.prey.y + 0.2, GK.prey.z), 1 - Math.exp(-dt * 8)); geo.st.wantOpen = 0.18; if (GK.t <= 0) { GK.st = 'lash'; GK.t = 0.5; geo.st.wantOpen = 0.45; sfx('needle', GK.at, { pitch: 0.6 }); GK.bit = false; } }
        else if (GK.st === 'lash') { const k = 1 - GK.t / 0.5, r = k < 0.35 ? k / 0.35 : 1 - (k - 0.35) / 0.65; _p2.lerpVectors(GK.at, GK.aim, clamp(r, 0.02, 1)); geo.lash(GK.at, _p2);
          if (!GK.bit && k > 0.33) { GK.bit = true; sfx('boxOpen', GK.aim, { pitch: 1.6, volume: 0.5 }); let n = 0; for (const a of ants) if (!a.ext && a.st === WALK && a.i && n < 7 && Math.hypot(a.x - GK.aim.x, a.z - GK.aim.z) < 1.5) { n++; a.st = GONE; GK.eaten.push(a); a.food = null; } for (const p of players) if (p.alive && Math.hypot(p.pos.x - GK.aim.x, p.pos.z - GK.aim.z) < 0.9 && Math.abs(p.pos.y - GK.aim.y) < 1.5) p.hurt(1, GK.at); if (n && !f.eaten) { f.eaten = 1; say('ant', '救命！第六小队没了！', 1.8); } }
          if (GK.t <= 0) { geo.hideTongue(); geo.st.wantOpen = 0; GK.st = 'idle'; GK.t = GK.eaten.length > 40 ? 6 : 2.2; if (GK.eaten.length > 48) spit(30); } }
        else if (GK.st === 'gape') { geo.st.wantOpen = 1; geo.st.squint = 0.1; if (Math.random() < dt * 8) tools.splash(GK.at, 0.15); if (GK.t <= 0) { GK.gaping = false; GK.st = 'idle'; GK.t = 1.4; geo.st.wantOpen = 0; } }
        else if (GK.st === 'burp' && GK.t <= 0) { GK.i++; gp0.copy(geo.group.position); gq0.copy(geo.group.quaternion); perchPose(GK.i, gp1, gq1); GK.jump = 1; sfx('launch', GK.at, { pitch: 0.7 }); }
        if (GK.gaping) for (const b of tools.bubbles) if (!b.dead && !b.rider && !b.arena && b.pos.distanceTo(GK.at) < b.r + 1.35) { b.onPop = null; tools.pop(b, 'gone'); swallow(); break; }
      }
      geo.update(dt);
    };

    // ═════ E 抬蛋糕 ═════
    function hy(s) { return s < 30 ? TOP : s < 52 ? lerp(TOP, 3.2, (s - 30) / 22) : s < 84 ? 3.2 : s < 106 ? lerp(3.2, 0, (s - 84) / 22) : 0; }
    const px = (s) => Math.sin((s - 10) * 0.075) * 3.6 * clamp(s / 24, 0, 1) * clamp((LEN - s) / 22, 0, 1), pz = (s) => Z0 - s;
    const runM = M('woodLight', { color: '#efdcbe' }); for (const [a, b] of [[-3, 30], [30, 52], [52, 84], [84, 106], [106, LEN + 20]]) { const ya = hy(a), yb = hy(b), L = Math.hypot(b - a, yb - ya), an = Math.atan2(yb - ya, b - a), g = b <= 72 ? E1 : E2, n = Math.max(2, Math.round(L / 6)); X.hit([0, (ya + yb) / 2 - 0.6, pz((a + b) / 2)], [24.6, 1.2, L + 0.2], { rot: [an, 0, 0], s: 'wood' }); const q = g.at([0, (ya + yb) / 2 - 0.6, pz((a + b) / 2)], [an, 0, 0]); for (let i = 0; i < n; i++) for (const [x, w] of [[-8.2, 8], [0, 8.2], [8.2, 8]]) q.add(runM, rbox(w - 0.05, 1.2, L / n - 0.05, 0.05), [x, -(i % 2) * 0.004, L / 2 - (i + 0.5) * L / n], undefined, 1, 0.1); }
    X.hit([0, 3, pz(LEN + 22)], [25, 30, 1], { s: 'wood' });
    { let i = 0; for (let s = 6; s < LEN + 14; s += 6.4) for (const e of [-1, 1]) { const g = s < 72 ? E1 : E2, x = px(s) + e * rnd(9.2, 10.4), y = hy(s) - 0.15, X0 = clamp(x, -10.6, 10.6), k = i++ % 7; [() => jar(g.at([X0, y, pz(s)]), K, Q, 1.6, rnd(4.6, 6.2), [Q.paprika, Q.rice, Q.bean, Q.herb][i % 4], [Q.cap, Q.capG, Q.capY][i % 3]), () => tin(g.at([X0, y, pz(s)], [0, rnd(-0.6, 0.6), 0]), Q, 1.8, rnd(3.6, 5), [Q.fish, Q.tea, Q.peach][i % 3]), () => sack(g.at([X0, y, pz(s)], [0, -e * 0.7, 0]), Q, 1.9, 5.2, null)][k % 3](); X.drum([X0, y + 2.4, pz(s)], 1.7, 5, { noCam: true, noBubble: true }); } }
    const tray = X.rig((b) => { b.add('woodLight', rbox(7.2, 0.34, 9.4, 0.14, 2), [0, 0, 0], undefined, 1, 0.12); b.add(K.blue, rbox(7.4, 0.12, 0.3, 0.05), [0, 0.1, 4.6]).add(K.blue, rbox(7.4, 0.12, 0.3, 0.05), [0, 0.1, -4.6]); b.add(Q.sugar, moundGeo(3.0, 0.1, 30), [0, 0.17, -1.2]); b.add(K.china, G.dish(2.9, 0.3), [0, 0.16, -1.6]); });
    const cakeR = X.model('carrot_cake', [0, 0, 0], 0.3, 1.0, tray, (b) => { b.add(M('cork'), cyl(2.1, 1.7, 36), [0, 0.85, 0]); b.add(Q.sugar, cyl(2.15, 0.3, 36), [0, 1.8, 0]); }); { const m = cakeR.mesh; m.traverse((o) => { if (o.material) o.material = nearFade(o.material.clone(), 2.6, 6); }); m.position.x += 0; m.position.y += 0.3; m.position.z += -1.6; }
    const trayC = X.hit([0, 0, 0], [7.2, 0.34, 9.4], { moving: true, s: 'wood', noBubble: true, noJet: true, noCam: true }), cakeC = X.drum([0, 0, 0], 2.05, 2.1, { moving: true, s: 'paper', noBubble: true, noCam: true, noJet: true });
    const CAKE = { food: sw.food([0, TOP, Z0], { r: 3.4, cap: 200, infinite: true, on: false }), s: 0, y: 0, v: 0 }; S.cake = CAKE;
    const setCake = (dt = 0) => { const s = CAKE.s, an = -Math.atan2(hy(s + 1) - hy(s - 1), 2), ya = PI + Math.atan2(px(s + 1) - px(s - 1), -2) - PI; tray.position.set(px(s), hy(s) + 0.17 + CAKE.y, pz(s)); tray.rotation.set(-an, Math.atan2(-(px(s + 1) - px(s - 1)), 2), Math.sin(game.time * 7) * 0.008 * CAKE.v, 'YXZ'); tray.updateMatrixWorld(); trayC.setPose(tray.position, tray.quaternion); cakeC.setPose(_p.set(0, 1.35, -1.6).applyMatrix4(tray.matrixWorld), tray.quaternion); }; setCake();
    const LOGS = [[19, 0.95, 'cin'], [42, 0.8, 'pasta'], [66, 1.05, 'cin'], [90, 0.8, 'pasta'], [112, 1.1, 'cin']].map(([s, r, k], i) => { const g = X.rig((b) => { if (k === 'cin') { for (const e of [-1, 1]) b.add(Q.cinnamon, tube([[-5, 0, e * r * 0.3], [0, 0.05, e * r * 0.36], [5, 0, e * r * 0.3]], r * 0.62, 12, 14)); for (const e of [-1, 1]) for (const x of [-5, 5]) b.add(Q.pepper, cyl(r * 0.4, 0.04, 14), [x, 0, e * r * 0.3], [0, 0, PI / 2]); } else for (let j = 0; j < 3; j++) b.add(Q.noodle, tube([[-4.6 + j * 0.3, [0, 0, r * 0.9][j] - r * 0.4, [-0.6, 0.6, 0][j]], [4.8 - j * 0.4, [0, 0, r * 0.9][j] - r * 0.4, [-0.5, 0.7, 0.1][j]]], r * 0.52, 3, 14)); }, s < 72 ? E1 : E2); const L = { s, r, g, hp: 0, gone: 0, dir: i % 2 ? 1 : -1, col: X.hit([px(s), hy(s) + r, pz(s)], [10, r * 2, r * 2], { s: 'wood', moving: true, noCam: true }), pos: V(px(s), hy(s) + r, pz(s)), sh: 0 }; g.position.copy(L.pos);
      tools.wet({ pos: () => _p.copy(L.pos), r: 1.7, aim: 2, range: 13, near: 3, on: () => !!S.ride && !L.gone, hit: (dt) => { L.hp += dt; L.sh = 0.2; if (L.hp > 0.85) clearLog(L); } }); return L; }); S.logs = LOGS;
    function clearLog(L, quiet) { if (L.gone) return; L.gone = 1; L.col.enabled = false; const p0 = L.pos.clone(), g = L.g; if (quiet) { g.visible = false; return; } sfx('clang', p0, { pitch: 0.5, volume: 0.6 }); fx.splash?.(p0, 0.8); game.shake(0.2, p0); F.tween(0.9, (k) => { g.position.set(p0.x + L.dir * k * 13, p0.y + Math.sin(k * PI) * 3.4, p0.z - k * 2); g.rotation.set(k * 5, L.dir * k * 1.4, L.dir * -k * 0.8); if (k >= 1) g.visible = false; }); }
    // 晃来晃去的茶包
    const BAGS = [31, 57, 79, 101].map((s, i) => { const g = X.rig((b) => { b.add(M('fabric', { color: '#efe6cf' }), rbox(1.9, 2.3, 0.7, 0.28, 3), [0, -7, 0]); b.add(Q.pepper, rbox(1.5, 1.3, 0.74, 0.2, 2), [0, -7.35, 0]); b.add(K.enamel, cyl(0.03, 6, 6), [0, -2.9, 0]); b.add([K.red, K.green, K.yellow, K.blue][i], rbox(1.0, 0.9, 0.05, 0.02), [0, 0, 0.05]); }, s < 72 ? E1 : E2); g.position.set(px(s), hy(s) + 9.4, pz(s)); return { s, g, ph: i * 1.7, cd: 0 }; });
    // 追来的水
    const FL = { s: -14, mesh: null }; { const g = new THREE.PlaneGeometry(25, 56, 14, 28); g.rotateX(-PI / 2); const w = makeWater({ geo: g, pos: [0, 0, 0], depth: 1.4, absorb: 0.42, amp: 0.05, flow: [0.02, -0.5], bump: 0.45, foam: 1.1, shallow: '#86cbd6', deep: '#256a80', caustic: 0.8 }); w.mesh.frustumCulled = false; w.mesh.visible = false; scene.add(w.mesh); FL.w = w; X.pools.push({ w, x0: 0, x1: 0, z0: 0, z1: 0, y: () => 0 }); FL.base = g.attributes.position.array.slice(); }
    const foamB = X.inst(scene, ball(1, 10, 7), std1({ color: '#f4fbff', roughness: 0.5, emissive: '#bfe0ea', emissiveIntensity: 0.15 }), Array.from({ length: 56 }, () => [[0, -50, 0], [0, 0, 0], 0.5]), false); foamB.frustumCulled = false; const FB = Array.from({ length: 56 }, () => ({ x: rnd(-12, 12), k: rnd(0.35, 1.05), p: rnd(0, 6) }));
    const depthAt = (d) => d < 0 ? 0 : Math.min(1.7, 0.35 + d * 0.16) + Math.exp(-((d - 1.6) ** 2) / 2) * 0.55;
    const floodW = game.water({ pos: [0, 0, pz(LEN / 2)], size: [25, 60, LEN + 60], level: 0, flow: [0, 0, -3.4], heightAt: (x, z) => { const d = FL.s - (Z0 - z); return d < 0 ? -40 : hy(Z0 - z) + depthAt(d); } }); floodW.enabled = false; floodW.bottom = -30;
    const stepFlood = (dt, t) => { const on = !!(S.ride || f.end); FL.w.mesh.visible = foamB.visible = on; if (!on) return; const p = FL.w.mesh.geometry.attributes.position, b = FL.base; for (let i = 0; i < p.count; i++) { const d = b[i * 3 + 2] + 28, s = FL.s - d, ed = Math.sin(b[i * 3] * 0.9 + t * 3) * 0.35; p.setXYZ(i, b[i * 3], hy(clamp(s, -3, 400)) + depthAt(d + (d < 0.5 ? 0 : ed)) - (d < 0.3 ? 0.15 : 0), pz(s + (d < 1 ? ed : 0))); } p.needsUpdate = true; FL.w.mesh.geometry.computeVertexNormals();
      FB.forEach((q, i) => { const s = FL.s - 0.5 - ((i % 3) * 0.5) + Math.sin(t * 4 + q.p) * 0.3, k = q.k * (0.8 + Math.sin(t * 6 + q.p) * 0.2); foamB.setMatrixAt(i, _m.makeScale(k, k * 0.75, k).setPosition(q.x + Math.sin(t * 1.4 + q.p) * 0.4, hy(clamp(s, -3, 400)) + 0.35 + Math.abs(Math.sin(t * 5 + q.p)) * 0.35, pz(s))); }); foamB.instanceMatrix.needsUpdate = true; if (Math.random() < dt * 10) fx.splash?.(_p.set(rnd(-9, 9), hy(clamp(FL.s, 0, 400)) + 0.6, pz(FL.s + 0.5)), 0.5); };
    const MARK = [0, 34, 70, 104]; let boosts = [], resetting = false;
    const underTray = (i) => { const c = i % 6, r = (i / 6) | 0; _p2.set((c - 2.5) * 1.24, -0.62, (r - 4.5) * 0.98).applyMatrix4(tray.matrixWorld); return { x: _p2.x, y: hy(clamp(Z0 - _p2.z, -3, 400)), z: _p2.z, yaw: tray.rotation.y + PI, move: CAKE.v * 0.9 + 0.2 }; };
    function startRide(quiet) {
      if (S.ride) return; sw.remove(CAKE.food); const list = [...ants.filter((a) => !a.ext && a.i !== 0)]; list.forEach((a) => { if (a.st === GONE) { a.x = 0; a.z = Z0 + 6; a.y = TOP; } }); S.rideJob = sw.job(list.slice(0, 60), underTray); S.tail = sw.job([ants[0], ...list.slice(60)], (i) => { const s = i ? CAKE.s + 5.6 + ((i / 7) | 0) * 0.75 : CAKE.s + 6.4 + S.lead, x = px(s) + (i ? ((i % 7) - 3) * 0.62 : 0); return { x: clamp(x, -11, 11), y: hy(s), z: pz(s), yaw: Math.atan2(px(s + 1) - px(s), -1), move: CAKE.v + 0.2 }; }); S.lead = 1.4;
      const R = S.ride = { sugarAt(x, z) { const s = Z0 - z; boosts.push(s); }, toss(b) { const s0 = CAKE.s + 4, s1 = CAKE.s + 15, p0 = b.pos.clone(); let k = 0; b.arena = (q, dt) => { k += dt / 0.75; const s = lerp(s0, s1, k); q.pos.set(lerp(p0.x, px(s1), k), lerp(p0.y, hy(s) + 0.9, k) + Math.sin(k * PI) * 2.2, lerp(p0.z, pz(s1), k)); q.vel.set(0, 0, 0); if (k >= 1) tools.pop(q, 'land'); }; } };
      F.tween(quiet ? 0.01 : 1.2, (k) => { CAKE.y = 0.62 * smooth(k); }); FL.s = CAKE.s - 15; floodW.enabled = true; X.tomFree = true; tom0(); game.objective('布布往前吹糖加速，铁铁“水枪”冲开挡路的'); return R;
    }
    const tom0 = () => { X.tom.group.scale.setScalar(0.72); };
    const heapVis = Array.from({ length: 6 }, (_, i) => { const m = new THREE.Mesh(heapGeo, Q.sugar); m.castShadow = true; m.visible = false; scene.add(m); return m; });
    const onTray = (p) => V(p.id ? 1.9 : -1.9, 0.6, 2.4).applyMatrix4(tray.matrixWorld);
    const setSpawns = () => players.forEach((p, i) => { _p.set(i ? 1.9 : -1.9, 0.4, 2.9).applyMatrix4(tray.matrixWorld); game.checkpoints[4].spawns[i].copy(_p); });
    const _mi = new THREE.Matrix4(); const stepRide = (dt, t) => {
      if (!S.ride) { return; } const C0 = CAKE; let stop = null; for (const L of LOGS) if (!L.gone && L.s - L.r - C0.s < 5.9 && L.s > C0.s) stop = L;
      boosts = boosts.filter((s) => s > C0.s + 2 && s < C0.s + 30); heapVis.forEach((m, i) => { const s = boosts[i]; m.visible = s !== undefined; if (m.visible) m.position.set(px(s), hy(s), pz(s)); });
      const want = f.arrive || resetting || game.cut ? 0 : stop ? 0 : boosts.length ? 4.7 : 2.3; C0.v = damp(C0.v, want, want ? 3 : 9, dt); if (C0.v > 0.02) C0.s = Math.min(LEN, C0.s + C0.v * dt); setCake(dt); S.lead = damp(S.lead, stop ? -1.4 : 1.4, 4, dt); S.stop = stop;
      for (const L of LOGS) if (!L.gone) { L.sh -= dt; L.g.position.set(L.pos.x + (L.sh > 0 ? Math.sin(t * 50) * 0.08 : 0), L.pos.y, L.pos.z); L.g.rotation.x = L.sh > 0 ? L.hp * 0.3 : 0; }
      if (!resetting && !game.cut) { const gap = C0.s - FL.s; if (!f.arrive || FL.s < LEN - 7) FL.s += dt * (f.arrive ? 4 : gap > 11 ? 3.1 + Math.min(5, (gap - 11) * 0.7) : gap > 7.5 ? 2.9 : 1.9); // 越近越慢，留口气
        if (gap < 5.2 && !f.arrive) { resetting = true; S.resets = (S.resets ?? 0) + 1; sfx('splash', tray.position); game.ui.fade?.(1, 0.3); say(S.resets % 2 ? 'ant' : 'tomato', S.resets % 2 ? '撤！退回去重来！' : '泡水的蛋糕不算蛋糕！', 2); F.wait(0.45).then(() => { const m = MARK.filter((q) => q <= C0.s).pop() ?? 0; C0.s = m; FL.s = m - 17; boosts = []; setCake(); setSpawns(); players.forEach((p, i) => { p.rider = null; if (p.alive) p.reset(game.checkpoints[4].spawns[i]); }); game.ui.fade?.(0, 0.4); resetting = false; }); } }
      setSpawns(); _mi.copy(tray.matrixWorld).invert(); // 托盘从身下铲过来就顺势站上去；掉在后面跟不上就用泡泡接回来
      if (!resetting && !f.arrive) players.forEach((p, i) => { if (!p.alive || p.rider || game.cut) return; _p.copy(p.pos).applyMatrix4(_mi); if (Math.abs(_p.x) < 3.9 && Math.abs(_p.z) < 5.0 && _p.y < 0.17 && _p.y > -0.9) { if (Math.hypot(_p.x, _p.z) < 2.5) { const h = Math.hypot(_p.x, _p.z) || 1; _p.x *= 2.7 / h; _p.z *= 2.7 / h; } _p.y = 0.22; _p.applyMatrix4(tray.matrixWorld); p.pos.copy(_p); if (p.vel.y < 0) p.vel.y = 0; } S.late ??= [0, 0]; S.late[i] = _p.z > 7.5 || Math.abs(_p.x) > 9 ? S.late[i] + dt : 0; if (S.late[i] > 2.2 || p.pos.y < hy(clamp(C0.s, 0, LEN)) - 6) { S.late[i] = 0; X.rescue(p, () => onTray(p)); } });
      for (const b of BAGS) { b.a = Math.sin(t * 1.55 + b.ph) * 0.62; b.g.rotation.z = b.a; b.cd -= dt; _p.set(0, -7, 0).applyQuaternion(b.g.quaternion).add(b.g.position); if (b.cd < 0) for (const p of players) if (p.alive && !p.rider && Math.abs(p.pos.z - _p.z) < 0.75 && Math.abs(p.pos.x - _p.x) < 1.35 && p.pos.y < _p.y + 1.2 && p.pos.y + 1.2 > _p.y - 1.1) { b.cd = 0.8; const d = Math.sign(Math.cos(t * 1.55 + b.ph)) || 1; p.launch([d * 5.5, 6.5, 2]); game.vibrate(p.id, 60); sfx('land', _p); if (!f.bag) { f.bag = 1; } } }
      const tg = X.tom.group; _p.set(-2.9, 0.17, 3.9).applyMatrix4(tray.matrixWorld); tg.position.copy(_p); tg.rotation.y = tray.rotation.y + 0.4;
      if (C0.s >= LEN - 0.05 && !f.arrive && players.every((p) => p.alive)) { f.arrive = 1; finale(); }
    };
    // 蚁穴：饼干盒
    { const s = LEN + 11, z = pz(s), g = E2; g.add(Q.biscuit, new THREE.CylinderGeometry(6.4, 6.4, 6.4, 60, 1, true, 0.34, TAU - 0.68), [0, 3.4, z], [0, 0, 0], 1, 0); g.add(Q.tinTop, cyl(6.55, 0.5, 60), [0, 6.8, z]); g.add(Q.tinTop, ring(6.42, 0.14, 8, 60), [0, 0.2, z], [PI / 2, 0, 0]); g.add(dim, new THREE.PlaneGeometry(4.6, 6), [0, 3, z + 5.9]); g.add('brass', ring(2.0, 0.16, 8, 40, PI), [0, 2.4, z + 6.12]); for (const e of [-1, 1]) { g.add('brass', cyl(0.17, 2.5, 10), [e * 2, 1.2, z + 6.12]); g.add(K.red, rbox(1.3, 3.2, 0.06, 0.02), [e * 3.9, 4.0, z + 5.4], [0, e * 0.62, 0]); } const l = X.board('蚁 宫', 3.4, 1.2, { bg: '#7a2418', fg: '#ffe2a0' }); l.position.set(0, 5.5, z + 6.45); g.group.add(l); X.drum([0, 3.5, z], 6.4, 7, { noCam: true }); }
    const queen = makeQueen(mats, K); queen.group.position.set(0, 7.05, pz(LEN + 7.4)); queen.group.visible = false; scene.add(queen.group);

    // ── 标签：八只蚂蚁扛着，一直在前头 ──
    const lab = X.lab; lab.sway = 0; lab.free = false; const crew = { x: 1, z: -3, s: 0 }, WAY = [[2, -3], [2.4, -12.6], [-3, -14.4], [-3, -23.6], [1, -30], [0, -36.5], [0, -48], [3.4, -53], [2, -64], [0, -80], [2, -86], [5.2, -89], [5.2, -97.4], [2, -106], [-1, -120], [1, -134], [0, -141]]; let wi = 0;
    ants.filter((a) => a.ext).forEach((a, i) => { a.st = SLOT; a.si = i; a.slot = (k) => { const e = k % 2 ? 1 : -1, l = ((k >> 1) - 1.5) * 0.62; _p2.set(l, 0, e * 0.5).applyAxisAngle(_y, crew.yaw ?? 0); return { x: crew.x + _p2.x, y: hAt(crew.x + _p2.x, crew.z + _p2.z), z: crew.z + _p2.z, yaw: crew.dir ?? PI, move: crew.mv ?? 1 }; }; });
    const solidFor = (z) => (z < -13.4 && !spoonOn) || (z < -37 && !f.can) || (z < -65 && !pinOpen()) || (z < -88 && !rulerOn); const pinOpen = () => pinTop.enabled;
    const stepLabel = (dt, t) => { if (f.end) return; if (S.ride) { lab.g.visible = false; ants.forEach((a) => { if (a.ext) a.st = GONE; }); return; } const lead = Math.min(B.pos.z, T.pos.z); const w = WAY[wi]; const dx = w[0] - crew.x, dz = w[1] - crew.z, d = Math.hypot(dx, dz); let v = 0; if (d < 0.4) { if (wi < WAY.length - 1 && !solidFor(WAY[wi + 1][1]) && lead - WAY[wi + 1][1] < 19) wi++; } else { v = lead - crew.z < 11 ? 5.4 : 3.2; crew.x += dx / d * v * dt; crew.z += dz / d * v * dt; crew.dir = Math.atan2(dx, dz); crew.yaw = damp(crew.yaw ?? 0, crew.dir - PI / 2, 5, dt); } crew.mv = v; const y = hAt(crew.x, crew.z); lab.pos.set(crew.x, y + 0.62 + Math.abs(Math.sin(t * 9)) * 0.05 * (v ? 1 : 0.2), crew.z); lab.g.rotation.set(0.05, crew.yaw ?? 0, Math.sin(t * 8) * 0.04); };

    // ═════ 剧情 ═════
    S.obj = (t) => game.objective(t); const at = X.at, on = (fn) => () => fn() && !game.cut; sw.scatter(2, -4, 5); sw.replan();
    X.flush(); tools.give();
    // 小零件不投影，只留个头最大的几块：省绘制次数
    const thin = (g, keep) => { const L = []; g.traverse((o) => { if (o.isMesh && o.castShadow) { o.geometry.boundingSphere ?? o.geometry.computeBoundingSphere(); L.push([o.geometry.boundingSphere.radius * Math.max(o.scale.x, o.scale.y, o.scale.z), o]); } }); L.sort((p, q) => q[0] - p[0]).slice(keep).forEach((q) => (q[1].castShadow = false)); }; thin(geo.group, 1); thin(captain.group, 0); thin(lab.g, 0); thin(X.tom.group, 1);
    F.start([
      { from: [5.6, 1.7, 1.4], to: [5.0, 1.4, -0.4], look: [1.4, 0.6, -2.8], lookTo: [1.8, 0.6, -4], time: 3.4, fov: 40, say: ['bubu', '我的标签！它长腿了！', 1.8] },
      { from: [-1.4, 2.6, 5.8], to: [-1.8, 2.2, 4.4], look: [5, 0.4, -5], time: 3.4, fov: 42, say: ['ant', '发现大饼干一块！扛回去！', 2] },
    ], () => { f.intro = 1; S.t0 = game.time; S.obj('铁铁喷湿果酱，布布去糖堆沾糖'); say('tietie', '那不是饼干。那是我的地址。', 2.2); });
    F.once(() => f.intro && game.time - S.t0 > 3.4, () => say('tomato', '蚂蚁认糖，怕水！就这两条！', 2.4));
    F.once(() => charges > 0 && !f.spoon, () => { S.obj('铁铁喷湿果酱，布布朝饭勺吹“泡泡”撒糖'); say('tomato', '沾上糖了！吹出去，落哪儿撒哪儿！', 2.4); });
    F.once(() => f.can === undefined && f.spoon && some((p) => p.pos.z < -24), () => { S.obj('铁铁喷湿饼干渣，布布在罐头前撒两堆糖'); say('ant', '一堆糖只够四十五只。这是编制。', 2.6); });
    F.once(() => f.can && F_both((p) => p.pos.z < -43.4), () => { F.reach(1); S.obj('蜂蜜捣乱：铁铁喷湿它，布布左右各撒一堆'); say('ant', '前方蜂蜜！全体……全体不听指挥了！', 2.4); });
    
    F.once(() => at(2) && F_both((p) => p.pos.z < -78), () => { S.obj('铁铁按住“水枪”冲左边水轮，水就停'); say('ant', '墙湿的！湿墙不爬！这是军规！', 2.4); });
    F.once(on(() => at(2) && FLOW.k < 0.3 && !f.ruler), () => { S.obj('铁铁别松手！布布在墙根撒两堆糖'); });
    F.once(on(() => LAD.job), () => { S.obj('布布踩着蚂蚁坡上去，把尺子推下来'); say('ant', '叠——罗——汉！快上！', 2); });
    F.once(() => f.ruler && F_both((p) => p.pos.y > TOP - 0.4 && p.pos.z < -96.6), () => startD());
    const F_both = (fn) => F.both(fn), some = (fn) => F.some(fn);
    function startD(quiet) { if (f.dStart) return; f.dStart = 1; F.reach(3); if (quiet) { GK.on = true; GK.st = 'idle'; GK.t = 2.5; return; } GK.st = 'idle'; GK.t = 99;
      game.cutscene([{ from: [3, TOP + 2.2, -103], to: [1, TOP + 2.4, -105.5], look: [-6.6, 10.6, -116], time: 3, fov: 42, say: [['ant', '壁、壁、壁……', 1.2], ['tomato', '壁虎！它拿蚂蚁当零食！', 1.8]] }]).then(() => { GK.on = true; GK.t = 1.6; game.objective('铁铁喷壁虎，嘴一张布布就塞“泡泡”　0/4'); say('bubu', '刚才赶着它们走，现在得护着。', 2.2); }); }
    F.once(() => GK.done, () => { S.obj('走到蛋糕那儿，等蚂蚁集合'); });
    const cakeCount = () => ants.reduce((n, a) => n + (a.st === WALK && a.food === CAKE.food && a.fed > 0 ? 1 : 0), 0);
    F.once(() => GK.done && at(3) && F_both((p) => p.pos.z < -139), () => { if (cakeCount() < 60) for (const a of ants) if (!a.ext && a.st !== SLOT && a.z > -132) { a.z = -134 - rnd(0, 6); a.x = rnd(-4, 4); a.y = TOP; a.st = WALK; } });
    F.once(() => GK.done && at(3) && F_both((p) => p.pos.z < -139) && cakeCount() >= 60, () => meet());
    function meet() { game.cutscene([{ from: [5.6, TOP + 3.4, -139.6], to: [4.4, TOP + 2.8, -141.4], look: [0, TOP + 1.4, -150], time: 3, fov: 44, say: [['ant', '标签在蚁后那儿。拿蛋糕换。', 2.2], ['bubu', '成交！抬起来！', 1.4]] }]).then(() => board()); }
    function board() { if (f.board) return; f.board = 1; F.reach(4); players.forEach((p, i) => p.reset(game.checkpoints[4].spawns[i])); startRide(); game.shake(0.4); sfx('thunder', V(0, 8, -130), { volume: 0.5 }); say('tomato', '水灌进来了！快跑！往前撒糖！', 2.4); }
    F.once(() => S.ride && CAKE.s > 26 && !f.arrive, () => say('tietie', '有茶包。注意低头。', 1.6));
    F.once(() => S.stop && !f.arrive, () => say('ant', '有东西挡路！铁的！喷它！', 1.8));
    function finale() {
      queen.group.visible = true; const qz = queen.group.position.z; f.end = 1; lab.g.visible = true; lab.pos.set(0, 8.1, qz + 2.6); lab.g.rotation.set(1.1, 0, 0); boosts = []; heapVis.forEach((m) => (m.visible = false));
      const away = () => { if (f.away) return; f.away = 1; const p0 = lab.pos.clone(); sfx('steamHiss', p0); game.shake(0.5); for (let i = 0; i < 4; i++) tools.steam(V(p0.x + rnd(-1, 1), p0.y - 0.6 + i * 0.8, p0.z), 1); F.tween(2.2, (k) => { lab.pos.set(p0.x + Math.sin(k * 9) * 1.4, p0.y + k * k * 11, p0.z + k * 1.5); lab.g.rotation.set(1 + k * 7, k * 9, 0); }); };
      F.end([
        { from: [4.6, 9.4, qz + 9.5], to: [3.2, 9, qz + 8], look: [0, 8.2, qz + 0.8], time: 3, fov: 40, say: ['queen', '蛋糕收下。这块硬饼干，还你们。', 2.4] },
        { from: [-3.6, 8.4, qz + 9], to: [-3, 9.6, qz + 8.6], look: [0, 8.8, qz + 2], lookTo: [0.6, 14, qz + 2.4], time: 2.8, fov: 46, onStart: away, say: ['bubu', '热气！抓住它——啊！就差一点！', 2] },
      ], () => { FL.s = Math.max(FL.s, LEN - 8); });
    }
    // 地上散着的米粒、豆子
    for (const [b, z0, z1, y] of [[A, 12, -13, 0], [A, -24, -41, 0], [Bz, -43, -73, 0], [C, -78, -92, 0], [D, -98, -146, TOP]]) { const n = Math.round((z0 - z1) * 1.6), at2 = () => { const x = rnd(3.6, 11.4) * (rnd() < 0.5 ? -1 : 1); return [x, y + 0.04, rnd(z1, z0)]; }; X.inst(b, new THREE.SphereGeometry(0.075, 7, 5).scale(1, 0.8, 2.2), Q.rice, Array.from({ length: n }, () => [at2(), [0, rnd(0, 6), 0]])); X.inst(b, new THREE.SphereGeometry(0.15, 9, 7).scale(1, 0.8, 1.35), Q.bean, Array.from({ length: Math.round(n / 5) }, () => { const p = at2(); p[1] += 0.07; return [p, [0, rnd(0, 6), 0]]; })); }
    // 对着蚂蚁喊：立正
    game.on('shout', (p) => { const n = sw.near(p.pos.x, p.pos.z, 9).length; if (n < 5) return; sw.salute(); captain.hop(); sfx('antChirp', p.pos); if ((S.sal = (S.sal ?? 0) + 1) <= 3) say('ant', ['立正！报数！', '到！到！到！到！到！', '首长好！'][S.sal - 1], 1.6); });

    // ── 提示 ──
    F.hint(() => at(0) && !f.spoon && charges === 0 && f.intro && S1.n < 5, 'tomato', '布布踩一脚白糖堆，再按“泡泡”！', 32); F.hint(() => at(0) && !f.spoon && f.intro, 'tomato', '铁铁按住“水枪”喷果酱，蚂蚁就换地方吃！', 45);
    F.hint(() => at(0) && f.spoon && !f.can, 'tomato', '罐头前撒两堆！铁铁把饼干渣喷湿！', 45); F.hint(() => at(1) && !f.pin, 'tomato', '喷湿蜂蜜，趁湿着左右各撒一堆糖！', 40);
    F.hint(() => at(2) && !f.ruler && FLOW.k > 0.5, 'tomato', '左墙蓝水轮！铁铁按住“水枪”冲它！', 30); F.hint(() => at(2) && !f.ruler && FLOW.k <= 0.5 && !LAD.job, 'tomato', '布布，墙根那个圈里撒两堆糖！', 25); F.hint(() => f.ruler && T.pos.y < 3 && at(2), 'tomato', '铁铁走右边那把尺子上去！', 20);
    F.hint(() => at(3) && GK.on && !GK.done, 'tomato', '铁铁按住“水枪”喷它脸！嘴张了布布再吹！', 40); F.hint(() => at(3) && GK.done, 'tomato', '往前走，蛋糕在最里头！', 25);

    // ── 纽扣 ──
    for (const p of [[9.9, 4.4, -7.2], [4.5, 1.6, -18.5], [8.2, 5.2, -47.6], [10.2, 1.2, -69], [-10.6, TOP + 1, -128], [px(64) - 5.4, hy(64) + 2.2, pz(64)]]) game.collect({ pos: p });
    X.drum([10.2, 0.25, -69], 0.9, 0.5); { const c = X.rig((b) => { b.add(K.red, cyl(0.9, 0.5, 26), [0, 0.25, 0]); }, Bz); c.position.set(10.2, 0, -69); }
    game.cameraHint({ pos: [0, 0, -91], radius: 9, pitch: 0.3, dist: 8.4 }); for (const z of [-107, -121, -134]) game.cameraHint({ pos: [0, TOP, z], radius: 9.5, pitch: 0.1, dist: 9 }); const rideCam = game.cameraHint({ pos: [0, 0, 0], radius: 12, pitch: 0.4, dist: 9 }); rideCam.enabled = false;

    // ═════ 每帧 ═════
    const L1 = stage.addLight({ pos: [3, 8, 6], color: '#ffd9a6', intensity: 150, distance: 34 }), L2 = stage.addLight({ pos: [-6, 6, -4], color: '#ffe8c8', intensity: 60, distance: 24 }), L3 = stage.addLight({ pos: [0, 5, -57], color: '#ffb040', intensity: 50, distance: 18 });
    let spT = 0;
    game.add({ update(dt, t) {
      yawPrev = B.yaw; X.update(dt, t); fallMat.uniforms.uT.value = t;
      // 沾糖
      if (B.alive && !S.ride) for (const s of stations) if (Math.hypot(B.pos.x - s.x, B.pos.z - s.z) < s.r && Math.abs(B.pos.y - s.y) < 2 && charges < 3) { if ((tick -= dt) <= 0) { tick = 0.12; charges++; sfx('collect', B.pos, { pitch: 1.2 + charges * 0.15, volume: 0.35 }); fx.burst(V(B.pos.x, B.pos.y + 0.4, B.pos.z), '#ffffff', 8); } } S.charges = S.ride ? 3 : charges;
      const so = B.avatar.socket('tool') ?? B.avatar.socket('hand'); so.getWorldPosition(_p); for (let i = 0; i < 3; i++) { if (i >= S.charges || !B.alive) { cubes.setMatrixAt(i, ZERO); continue; } const a = t * 2.6 + i * TAU / 3; cubes.setMatrixAt(i, _m.makeRotationY(a).setPosition(_p.x + Math.cos(a) * 0.42, _p.y + 0.35 + Math.sin(t * 3 + i) * 0.08, _p.z + Math.sin(a) * 0.42)); } cubes.instanceMatrix.needsUpdate = true;
      let sb = false; for (const b of tools.bubbles) if (b.sugar && !b.dead) { b.g.rotation.y += dt * 2; b.g.rotation.x += dt; if (b.pos.distanceTo(T.pos) < 3) sb = true; if (!b.arena && (b.age > 1.1 && b.vel.y > -0.12 || b.age > 0.5 && b.pos.y - b.r * 0.9 < hAt(b.pos.x, b.pos.z) + 0.14) && !(b.pos.z < -14 && b.pos.z > -23 && !spoonOn)) tools.pop(b, 'land'); else if (b.pos.y < -5) tools.pop(b, 'gone'); } if (sb || tools.bubbles.some((b) => b.geck && !b.dead)) T.freeT = Math.max(T.freeT ?? 0, 0.15);
      // 打湿
      const j = X.jetAt(); if (j && j.z > -147) { if (j.y - hAt(j.x, j.z) < 1.3) { wetM.paint(j.x, j.z, 1.2); sw.scare = { x: j.x, z: j.z }; } for (const a of ants) if (a.st === WALK && !a.ext && Math.hypot(a.x - j.x, a.z - j.z) < 1.0 && Math.abs(a.y - j.y) < 1.4) { sw.wash(a, Math.sin(T.yaw), Math.cos(T.yaw)); if (!f.washed) { f.washed = 1; say('ant', '我不会游泳！我只会报数！', 2); } } }
      wetM.decay(dt / 13); wetM.upload(); wetU.value = t;
      // 糖堆
      for (const h of heaps.slice()) { h.t += dt; if (!h.lock) h.amt -= dt * (h.food.here / 45 / 24 + 0.004) + (wetM.at(h.x, h.z) > 0.5 ? dt * 0.7 : 0); h.vis.g.scale.setScalar(Math.min(1, h.t * 4) * (0.45 + 0.55 * clamp(h.amt, 0, 1))); if (wetM.at(h.x, h.z) > 0.5 && !f.melt) { f.melt = 1; say('bubu', '你把糖冲化了！喷果酱，不是喷糖！', 2.4); } if (h.amt <= 0) dropHeap(h); }
      // 机关计数
      for (const s of sites) { const act = s.on() && !(s === S4 && LAD.job); s.n = act ? ants.reduce((n, a) => n + (a.st === WALK && a.food && (a.fed > 0 || (a.x - a.food.pos.x) ** 2 + (a.z - a.food.pos.z) ** 2 < 10) && heaps.some((h) => h.site === s && h.food === a.food) ? 1 : 0), 0) : 0; const vis = act && X.near(s.z, 30); s.ui.sprite.visible = vis; s.ring.visible = vis; if (!vis) continue; s.ui.set(`${Math.min(s.n, s.need)}/${s.need}`, s.n / s.need, s.n >= s.need); s.ui.sprite.position.set(s.x, s.y + 1.9 + Math.sin(t * 2) * 0.08, s.z); s.ring.material.opacity = 0.28 + Math.sin(t * 3) * 0.1; if (s.go && s.n >= s.need && !game.cut) { s.go(); for (const h of heaps.filter((q) => q.site === s)) dropHeap(h); } }
      if (!f.pin && f.can) { const [a, b] = S3.map((s) => s.n >= s.need); if (a && b) { for (const h of heaps.filter((q) => q.site?.pair)) dropHeap(h); solvePin(); } else { const w = (a ? 1 : 0) - (b ? 1 : 0); PIN.yaw = damp(PIN.yaw, w * 0.1 + (w ? Math.sin(t * 9) * 0.008 : 0), 3, dt); setPin(); S.tilt = w ? (S.tilt ?? 0) + dt : 0; if (w && Math.random() < dt * 0.7) sfx('creak', pin.position, { volume: 0.5 }); } }
      // 水轮、瀑布、蚂蚁坡
      FLOW.valve = Math.max(0, FLOW.valve - dt * 0.42); FLOW.k = damp(FLOW.k, FLOW.off ? 0 : FLOW.valve > 0.45 ? 0 : 1, FLOW.valve > 0.45 || FLOW.off ? 2.6 : 5, dt); FLOW.v = damp(FLOW.v, 0, 1.4, dt); wheel.rotation.x += FLOW.v * dt; fallMat.uniforms.uK.value = FLOW.k < 0.03 ? 0 : FLOW.k; const dry = FLOW.k < 0.3; GATE.falls.set(dry); puddle.w.mesh.visible = true;
      if (X.near(-90, 30) && !dry && Math.random() < dt * 12) fx.splash?.(_p.set(rnd(-3, 3), 0.1, -95), 0.25);
      if (!f.ruler && !LAD.job && S4.n >= S4.need && dry) { const l = sw.near(0, -88.2, 7).slice(0, 84); LAD.k = 0; LAD.lost = false; LAD.job = sw.job(l, (i) => { const n = l.length, row = Math.floor(i / 5), rows = Math.ceil(n / 5), c = i % 5, q = Math.min(1, LAD.k * 1.25 + 0.02 - (rows - row) / rows * 0.0), tt = Math.min((row + 0.5) / rows, q); const z = lerp(-89.7, -96.1, tt), y = lerp(0.0, TOP - 0.28, tt); return { x: (c - 2) * 0.66 + Math.sin(i * 3.1) * 0.12, y: y + Math.sin(game.time * 9 + i) * 0.02, z, yaw: PI + Math.sin(i * 7.3) * 0.5, pitch: -LAD.a, move: LAD.k < 1 ? 3 : 0.25 }; }); for (const h of heaps.filter((q) => q.site === S4)) h.lock = true; sfx('antMarch', V(0, 1, -90)); }
      if (LAD.job) { LAD.k = Math.min(1, LAD.k + dt / 2.4); LAD.col.enabled = LAD.k > 0.96; if (FLOW.k > 0.45 && !f.ruler) { LAD.job.wash(0, 1); LAD.job = null; LAD.col.enabled = false; LAD.lost = true; for (const h of heaps) h.lock = false; sfx('splash', V(0, 2, -93)); for (const p of players) if (Math.abs(p.pos.x) < 2.4 && p.pos.z < -89 && p.pos.z > -96.4) p.launch([0, 4, 7]); } }
      sw.update(dt, t); captain.update(dt, ants[0]); captain.group.visible = ants[0].st !== GONE; stepLabel(dt, t); stepGecko(dt, t); stepRide(dt, t); stepFlood(dt, t); if (queen.group.visible) queen.update(dt);
      // 漂在水里掉队的：一会儿就捞回蛋糕上
      X.watchWet(dt, () => 1.6, (p) => () => onTray(p)); if (S.ride && !f.end && !resetting) for (const p of players) if (p.alive && !p.rider && !game.cut && Z0 - p.pos.z < CAKE.s - 16) X.rescue(p, () => onTray(p));
      // 灯、氛围、镜头
      const z = game.cut ? game.cut.camera.position.z - 5 : (B.pos.z + T.pos.z) / 2, y = Math.max(0, (B.pos.y + T.pos.y) / 2), q = 1 - Math.exp(-dt * 3); if (Math.abs(L1.position.z - z) > 40) { L1.position.set(4, y + 8, z - 4); L2.position.set(-7, y + 5, z - 12); } L1.position.lerp(_p.set(4, y + 8, z - 4), q); L2.position.lerp(_p.set(-7, y + 5.5, z - 12), q); L3.intensity = HONEY.food.on || (!f.pin && X.near(-57, 30)) ? 50 : 0;
      const mk = z < -146 ? 'run' : z < -97 ? 'high' : 'low'; if (mk !== mood) { mood = mk; stage.setMood(MOOD[mk], 2); } rideCam.enabled = !!S.ride; if (S.ride) rideCam.pos.copy(tray.position);
      label2(t);
    } });
    const label2 = () => {};
    // 湿地面
    const wetU = { value: 0 }; { const add = (z0, z1, y, g) => { const w = new THREE.PlaneGeometry(24, z0 - z1, 1, 1); w.rotateX(-PI / 2); const m = new THREE.Mesh(w, wetMat); m.position.set(0, y + 0.022, (z0 + z1) / 2); m.renderOrder = 1; m.receiveShadow = true; g.group.add(m); };
      const wetMat = new THREE.MeshStandardMaterial({ color: '#4a2f1c', roughness: 0.04, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 2.4, polygonOffset: true, polygonOffsetFactor: -2 }); wetMat.onBeforeCompile = (s) => { s.uniforms.uMask = { value: wetM.tex }; s.uniforms.uRect = { value: wetM.rect }; s.uniforms.uT = wetU; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = ( modelMatrix * vec4( position, 1. ) ).xyz;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform sampler2D uMask; uniform vec4 uRect; uniform float uT; float wn( vec2 p ){ return sin( p.x * 2.1 + sin( p.y * 1.7 ) ) * sin( p.y * 2.3 + sin( p.x * 1.3 ) ); }').replace('#include <map_fragment>', 'float wm = texture2D( uMask, ( vW.xz - uRect.xy ) / uRect.zw ).r + wn( vW.xz ) * .09; float wa = smoothstep( .26, .42, wm ), rim = smoothstep( .26, .36, wm ) * smoothstep( .56, .38, wm ); diffuseColor.a = wa * .62; diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .75, .9, .95 ), rim * .35 );').replace('#include <normal_fragment_maps>', 'vec2 g = vec2( wn( vW.xz * 1.7 + uT * .4 ), wn( vW.zx * 1.9 - uT * .35 ) ) * .05 + rim * .22 * vec2( sin( vW.x * 5. ), cos( vW.z * 5. ) ); normal = normalize( ( viewMatrix * vec4( normalize( vec3( g.x, 1., g.y ) ), 0. ) ).xyz );'); };
      add(14, -14, 0, A); add(-23, -42, 0, A); add(-42, -74, 0, Bz); add(-77.2, -96, 0, C); add(-96.6, -146.6, TOP, D); }

    // ── 调试 ──
    S.goto = X.goto((i) => {
      f.intro = 1; S.t0 ??= 0; F.ready = true; if (i >= 1) { solveSpoon(true); solveCan(true); sw.scatter(0, -52, 5); wi = Math.max(wi, 6); } if (i >= 2) { solvePin(true); sw.scatter(0, -82, 4); wi = Math.max(wi, 9); } if (i >= 3) { solveRuler(true); sw.scatter(0, -100, 3.5); wi = Math.max(wi, 12); startD(true); } if (i >= 4) { floatAway(true); f.board = 1; game.checkpointIndex = 4; startRide(true); }
      if (i > 0 && i < 4) { const w = WAY[wi]; crew.x = w[0]; crew.z = w[1]; }
    }, ['铁铁喷湿果酱，布布去糖堆沾糖', '蜂蜜捣乱：铁铁喷湿它，布布左右各撒一堆', '铁铁按住“水枪”冲左边水轮，水就停', '铁铁喷壁虎，嘴一张布布就塞“泡泡”', '布布往前吹糖加速，铁铁“水枪”冲开挡路的']);
    Object.assign(S.solve, { spoon: () => solveSpoon(), can: () => solveCan(), pin: () => solvePin(), ruler: () => solveRuler(), gecko: () => floatAway(), ride: () => board(), log: () => LOGS.forEach((L) => clearLog(L)), spill });
    Object.assign(S, { X, wetM, GATE, FLOW, LAD, FL, GK, startRide, setRuler });
  },
};
const std1 = (o) => new THREE.MeshStandardMaterial(o);
