// 和解与大结局：上油 → 天亮 → 缝标签 → 清晨的工作台 → 盒子打开。
import * as THREE from 'three';
import { Kit, G } from './ch3-boss.js';
import { V, PI, TAU, clamp, lerp, ease, turnTo, canvasTex, HAND, U } from './ch6-set.js';

const F = V(600, 0, 0); // 清晨工作台搭在远处，和屋顶互不干扰
const at = (x, y, z) => [F.x + x, F.y + y, F.z + z];
const DAWN = { background: '#d9a68a', fog: ['#e2b596', 60, 420], hemi: ['#ffe6cc', '#7a6a66', 1.25], sun: { color: '#ffbe7c', intensity: 4.6, dir: [0.5, 0.5, -0.85] }, exposure: 1.12, bloom: { strength: 0.6, threshold: 1 }, dof: { focusRange: 9, strength: 0.6 }, vignette: 0.22, tint: '#fffaf2', env: 0.8 };
const MORNING = { background: '#c9a98c', fog: ['#d8bfa2', 60, 260], hemi: ['#ffe9d0', '#6a4a34', 1.0], sun: { color: '#ffcf96', intensity: 5.0, dir: [0.42, 0.72, 0.86] }, exposure: 1.1, bloom: { strength: 0.55, threshold: 1 }, dof: { focusRange: 5, strength: 1 }, vignette: 0.3, tint: '#fff9f0', env: 0.65 };

export function createFinale(K) {
  const { game, set, mat, M, players, bubu, tie, sfx, FX, say, tools, S } = K, scene = game.scene, { audio, ui } = game;
  const E = { on: false, oil: 0, last: -1, spin: 0, frozen: false, homeOn: false };

  // ---------- 标签：同一张画布，撕成两半 ----------
  const TEAR = [0.02, -0.05, 0.06, -0.02, 0.07, 0.0, -0.06, 0.03, -0.03]; // 撕口的左右偏移，从上到下
  const tagTex = canvasTex(1024, 512, (c, w, h) => {
    c.fillStyle = '#dcc08c'; c.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(${90 + Math.random() * 90 | 0},${60 + Math.random() * 50 | 0},30,${Math.random() * 0.12})`; c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 16, 1); }
    for (const [x, y, r] of [[250, 400, 120], [800, 90, 150], [620, 420, 90]]) { const g = c.createRadialGradient(x, y, r * 0.5, x, y, r); g.addColorStop(0, 'rgba(110,80,40,.05)'); g.addColorStop(0.85, 'rgba(110,80,40,.24)'); g.addColorStop(1, 'rgba(110,80,40,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }
    c.strokeStyle = 'rgba(120,40,24,.7)'; c.lineWidth = 7; c.strokeRect(34, 34, w - 68, h - 68); c.fillStyle = '#2c241e'; c.textBaseline = 'middle'; c.textAlign = 'center';
    c.font = `150px ${HAND}`; c.fillText('铁铁', 218, 190); c.font = `96px ${HAND}`; c.fillText('和', 418, 198); c.font = `150px ${HAND}`; c.fillText('布布', 690, 190); c.font = `96px ${HAND}`; c.fillText('收', 894, 198);
    c.font = `84px ${HAND}`; c.textAlign = 'left'; c.fillText('寄：', 250, 380); c.fillText('小满', 588, 380);
  });
  const tagM = new THREE.MeshStandardMaterial({ map: tagTex, roughness: 0.85, side: THREE.DoubleSide });
  function halfTag(i, s = 1) { // 中心在整张标签的中心，两半拼起来正好
    const W = 2.4, H = 1.2, sh = new THREE.Shape(), edge = TEAR.map((d, k) => [d * W * 0.5, H / 2 - k / (TEAR.length - 1) * H]);
    if (i) { sh.moveTo(edge[0][0], H / 2); sh.lineTo(W / 2 - 0.16, H / 2); sh.lineTo(W / 2, H / 2 - 0.16); sh.lineTo(W / 2, -H / 2 + 0.16); sh.lineTo(W / 2 - 0.16, -H / 2); [...edge].reverse().forEach(([x, y]) => sh.lineTo(x, y)); }
    else { sh.moveTo(-W / 2 + 0.16, H / 2); edge.forEach(([x, y]) => sh.lineTo(x, y)); sh.lineTo(-W / 2 + 0.16, -H / 2); sh.lineTo(-W / 2, -H / 2 + 0.16); sh.lineTo(-W / 2, H / 2 - 0.16); const o = new THREE.Path(); o.absarc(-W / 2 + 0.2, 0, 0.07, 0, TAU, true); sh.holes.push(o); }
    const g = new THREE.ShapeGeometry(sh, 6), p = g.attributes.position, uv = g.attributes.uv; for (let k = 0; k < p.count; k++) uv.setXY(k, p.getX(k) / W + 0.5, p.getY(k) / H + 0.5); const m = new THREE.Mesh(g, tagM); m.castShadow = true; const r = new THREE.Group(); r.add(m); r.scale.setScalar(s); return r;
  }
  // 拼好的标签：两半 + 一排红线针脚，n 针
  const NST = 9;
  function wholeTag(s = 1) {
    const g = new THREE.Group(), a = halfTag(0), b = halfTag(1); g.add(a, b); const red = new THREE.MeshStandardMaterial({ color: 0xc22a1c, roughness: 0.6 }), st = []; // 歪歪扭扭
    for (let i = 0; i < NST; i++) { const y = 0.5 - i / (NST - 1) * 1.0, x = TEAR[Math.round(i / (NST - 1) * 8)] * 1.2, j = Math.sin(i * 7.3) * 0.05; const t = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(x - 0.13 + j, y + 0.03 + j, 0.005), V(x + j * 0.4, y, 0.05), V(x + 0.13 + j, y - 0.03 - j * 0.6, 0.005)]), 8, 0.017, 6), m = new THREE.Mesh(t, red); m.castShadow = true; g.add(m); st.push(m); if (i % 2) { const q = m.clone(); q.rotation.z = 0.7; q.position.set(y * 0.644 + x * 0.235, -x * 0.644 + y * 0.235, 0); g.add(q); st.push(q); } }
    g.scale.setScalar(s); g.userData = { a, b, stitches: st, show(k) { st.forEach((m, i) => (m.visible = i < k * st.length)); } }; return g;
  }

  // ---------- 屋顶上：缝标签的特写 ----------
  const roofTag = wholeTag(1.15); roofTag.rotation.x = -PI / 2; roofTag.position.set(3.4, 0.16, -8.6); roofTag.visible = false; scene.add(roofTag);
  const needle = new THREE.Group(); { const k = new Kit(mat); k.add(G.cyl(0.03, 0.006, 1.1, 8), 'steel', [0, 0.55, 0]).add(G.tor(0.05, 0.014, 6, 12), 'steel', [0, 1.13, 0], [0, 0, 0], [0.7, 1.5, 1]); k.build(needle); } needle.visible = false; scene.add(needle); const redLine = game.fx.thread?.() ?? null; if (redLine) redLine.visible = false;

  // ---------- 油壶 ----------
  const oilG = new THREE.Group(); oilG.visible = false; oilG.position.set(1.25, 1.3, 1.0); oilG.rotation.y = PI * 0.78; scene.add(oilG);
  if (game.assets.has('small_oil_can_01')) { const m = game.assets.make('small_oil_can_01'); m.scale.setScalar(0.5); oilG.add(m); } else { const k = new Kit(mat); k.add(G.cyl(0.55, 0.6, 0.8, 22), 'paintTeal', [0, 0.4, 0]).add(G.cone(0.55, 0.5, 22), 'paintTeal', [0, 1.05, 0]).add(G.tube([[0, 1.2, 0], [0.5, 1.7, 0], [1.4, 2.2, 0]], 0.05, 16, 6), 'brass'); k.build(oilG); }
  const oilT = [0, 1].map((i) => game.target({ by: i ? 'magnet' : 'needle', kind: 'hold', pos: V(1.0, 2.7, 1.4), range: 9, label: '轮流按：上油', enabled: false, onStart: () => oilTap(i), onHold: (p, dt) => { E.oil += dt * 0.02; } }));
  function oilTap(i) { E.oil += E.last !== i ? 0.095 : 0.035; E.last = i; E.spin = 1; players[i].pose('wind'); sfx('oilSquirt', oilG.position, 1, 0.9 + E.oil * 0.4); FX('burst', V(0.2, 4.6, 0.2), '#d9a441', 10); E.squash = 1; if (E.R) { E.want += 0.22 + E.oil * 0.9; sfx('weatherSpin', E.R.pos, 0.6, 0.7 + E.oil * 0.6); } }

  // ==================== 清晨的工作台 ====================
  const home = new THREE.Group(); home.visible = false; scene.add(home); const box = {}, mender = new THREE.Group();
  const homeTag = wholeTag(0.95); home.add(homeTag);
  {
    const b = new set.Bag(home), wood = game.mats.get('wood'), P = (n, x, y, z, ry, s, rx = 0) => { if (!game.assets.has(n)) return; const m = game.assets.make(n); m.scale.setScalar(s); m.rotation.set(rx, ry, 0); m.position.set(...at(x, y, z)); m.traverse((o) => { if (o.isMesh) o.receiveShadow = true; }); home.add(m); };
    for (let i = 0; i < 9; i++) b.add(wood, G.box(5.3, 1, 34, 0.08), at(-21.6 + i * 5.4, -0.5, 0), undefined, 1, 0.18);
    const wall = game.mats.get('plaster', { color: 0xc9b094 }), trim = game.mats.get('woodPainted'); b.add(wall, new THREE.BoxGeometry(64, 34, 1), at(0, 10, -19), undefined, 1, 0.08); for (const s of [-1, 1]) b.add(wall, new THREE.BoxGeometry(1, 34, 44), at(s * 29, 10, 2), undefined, 1, 0.08).add(wall, new THREE.BoxGeometry(18, 34, 1), at(s * 20.5, 10, 23), undefined, 1, 0.08);
    b.add(wall, new THREE.BoxGeometry(23, 8, 1), at(0, -2.4, 23), undefined, 1, 0.08).add(wall, new THREE.BoxGeometry(23, 8, 1), at(0, 23, 23), undefined, 1, 0.08); for (const x of [-11.4, 0, 11.4]) b.add(trim, G.box(0.8, 18, 0.8, 0.1), at(x, 10.5, 22.6)); for (const y of [1.8, 10.5, 19.2]) b.add(trim, G.box(23, 0.8, 0.8, 0.1), at(0, y, 22.6)); b.add(trim, G.box(25, 0.6, 3, 0.1), at(0, 1.5, 21.4));
    b.add(game.mats.get('woodLight'), G.box(30, 0.7, 4, 0.1), at(-6, 9, -16.6)).add(game.mats.get('woodLight'), G.box(30, 0.7, 4, 0.1), at(-6, 14.5, -16.6)); for (const [x, h, c] of [[-18, 3.4, 'paintRed'], [-16.6, 3.8, 'paintTeal'], [-15.3, 3.2, 'leather'], [-14, 3.6, 'paintYellow'], [4, 3.4, 'paintTeal'], [5.4, 3, 'paintRed']]) b.add(game.mats.get(c), G.box(1.2, h, 2.8, 0.1), at(x, 9.35 + h / 2, -16.6)); // 架上的书
    for (let i = 0; i < 5; i++) b.add(game.mats.get(['paintRed', 'paintTeal', 'paintYellow', 'steel', 'brass'][i]), G.cyl(0.8, 0.8, 2 + (i % 3) * 0.5, 22), at(-9 + i * 2.2, 15.9 + (i % 3) * 0.25, -16.4));
    P('Lantern_01', 9.5, 0, -9, -0.4, 0.9); P('potted_plant_04', -13, 0, -9, 0.6, 1.1); P('small_oil_can_01', 14, 0, -4, -0.8, 0.7); P('adjustable_wrench', -9.6, 0.3, 3.4, 0.5, 0.8, PI / 2); P('screwdriver', 8.6, 0.25, 4.6, 0, 0.9, PI / 2);
    // 线轴、碎线头
    b.add(game.mats.get('woodLight'), G.lathe([[0, 0], [0.8, 0], [0.8, 0.16], [0.45, 0.3], [0.45, 1.3], [0.8, 1.44], [0.8, 1.6], [0, 1.6]], 26), at(5.6, 0, 1.8)).add(game.mats.get('felt', { color: '#c22a1c' }), G.cyl(0.68, 0.68, 1, 26), at(5.6, 0.8, 1.8)); b.add(game.mats.get('felt', { color: '#c22a1c' }), G.tube([at(5, 0.1, 2.2), at(3.6, 0.04, 3.4), at(2.4, 0.04, 3.0), at(1.4, 0.05, 3.8)], 0.025, 40, 5));
    // 打开的纸盒
    const card = game.mats.get('cardboard'), W = 5.4, D = 3.6, H = 2.7; b.add(card, G.box(W, 0.1, D, 0.02), at(0, 0.06, -1.4)); for (const s of [-1, 1]) b.add(card, G.box(0.1, H, D, 0.02), at(s * W / 2, H / 2, -1.4)); b.add(card, G.box(W, H, 0.1, 0.02), at(0, H / 2, -1.4 - D / 2)); for (let i = 0; i < 70; i++) { const q = G.box(0.06, 0.02, 0.8, 0.005); b.add(game.mats.get('paper'), q, at(Math.sin(i * 12.9) * 2.4, 0.16 + (i % 5) * 0.05, -1.4 + Math.sin(i * 7.7) * 1.5), [Math.sin(i) * 0.4, i * 2.4, 0], 1, 0); }
    b.flush({ cast: true }); home.children.forEach((m) => { if (m.material === wall || m.material === trim) m.castShadow = false; });
    box.front = new THREE.Mesh(G.box(W, H, 0.1, 0.02), card); box.front.position.set(...at(0, H / 2, -1.4 + D / 2)); box.front.castShadow = box.front.receiveShadow = true; home.add(box.front);
    box.flaps = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([x, z]) => { const p = new THREE.Group(); p.position.set(...at(x * W / 2, H, -1.4 + z * D / 2)); const m = new THREE.Mesh(G.box(x ? W / 2 : W, 0.08, x ? D : D / 2, 0.02), card); m.position.set(-x * W / 4, x ? 0 : 0.09, -z * D / 4); /* 前后两片压在左右两片上面 */ m.castShadow = m.receiveShadow = true; p.add(m); home.add(p); return { p, x, z }; });
    box.open = 1; box.set = (k) => { box.open = k; box.flaps.forEach(({ p, x, z }, i) => { const o = clamp(k * 1.35 - (i < 2 ? 0 : 0.35), 0, 1); p.rotation.set(z * o * 2.35, 0, -x * o * 2.35); }); }; box.set(1);
    // 修理匠：只有影子。网格不画颜色，只投影
    const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), sil = (pts) => { const s = new THREE.Shape(new THREE.CatmullRomCurve3(pts.map(([x, y]) => V(x, y, 0)), true, 'catmullrom', 0.5).getPoints(90).map((p) => new THREE.Vector2(p.x, p.y))), m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: false }), ghost); m.castShadow = true; m.frustumCulled = false; return m; };
    const body = sil([[-6, -16], [-6.4, -6], [-5.4, -1.6], [-2, 0], [-1.6, 1.4], [-3, 3], [-3.2, 6], [-2.6, 7.4], [-3.6, 7.8], [-2.2, 9.4], [0, 10], [2.2, 9.4], [3.6, 7.8], [2.6, 7.4], [3.2, 6], [3, 3], [1.6, 1.4], [2, 0], [5.4, -1.6], [6.4, -6], [6, -16]]); mender.add(body);
    const arm = new THREE.Group(); arm.add(sil([[-1.1, 9], [-1.2, 1], [-1.5, -0.4], [-2.6, -1.6], [-2.9, -2.6], [-2.2, -2.7], [-1.4, -1.9], [-1.5, -4.6], [-0.9, -5], [-0.6, -3.2], [-0.35, -5.4], [0.3, -5.4], [0.35, -3.2], [0.75, -5], [1.3, -4.5], [1.0, -2.6], [1.7, -3.4], [2.1, -2.9], [1.4, -0.6], [1.2, 1], [1.1, 9]])); mender.add(arm); mender.userData = { arm, body }; mender.visible = false; home.add(mender);
  }
  const SUN = V(...MORNING.sun.dir).normalize(), tgt = V();
  function placeMender(x, y, armX, armY, on = true) { // 把剪影放在太阳和桌面之间
    mender.visible = on; tgt.set(...at(x, 0, y)); mender.position.copy(tgt).addScaledVector(SUN, 26); mender.lookAt(tgt.addScaledVector(SUN, 60)); mender.userData.arm.position.set(armX, armY, 0);
  }

  // ---------- 两个主角摆姿势、僵住 ----------
  function sit(p, x, y, z, yaw, lean = 0, pose = 'sit') { if (!p.alive) p.reset(game.spawnPoint(p.id)); p.rider = null; p.gliding = null; p.stopTool(); p.pos.set(x, y, z); p.vel.set(0, 0, 0); p.yaw = yaw; p.hold = { x, y, z, yaw, lean }; p.pose(pose); p.lock(true); }
  function pin() { for (const p of players) { const h = p.hold; if (!h) continue; p.pos.set(h.x, h.y, h.z); p.vel.set(0, 0, 0); p.yaw = h.yaw; p.avatar.root.rotation.z = h.lean; p.avatar.root.rotation.x = h.back ?? 0; p.lock(true); } }
  // 角色动画只包一层：过场里可以停住装玩具；换章后第一次更新时自动还原
  const live = players.map((p) => p.avatar.update); let patched = false;
  function patch() {
    if (patched) return; patched = true;
    players.forEach((p, i) => { const a = p.avatar; let ended = false; a.update = (...x) => { if (game.finished) ended = true; else if (ended) { a.update = live[i]; a.root.rotation.x = a.root.rotation.z = 0; p.hold = null; return live[i].apply(a, x); } if (!E.frozen) return live[i].apply(a, x); }; });
  }
  function freeze() { patch(); E.frozen = true; }
  const thaw = () => { E.frozen = false; };
  const bone = (i, n) => players[i].avatar.root.getObjectByName(n);
  const hideTools = () => { game.tool(0, null); game.tool(1, null); };

  // ---------- 流程 ----------
  E.run = function* (R, st, { lift, setState }) {
    const { wait } = K; let mine = []; E.on = true; // 每个镜头自己的小动作，换镜头（包括跳过）时一起作废，免得迟到的黑场盖住后面
    const run = (g) => { mine.push(g); return K.run(g); }, fresh = () => { mine.forEach((g) => g.return?.()); mine = []; }, cine = function* (shots) { yield* K.cine(shots.map((s) => ({ ...s, onStart: () => { fresh(); s.onStart?.(); } }))); fresh(); };
    let spinner = null; E.R = R; E.want = R.yaw; E.oil = 0; E.last = -1;
    if (!E.skipTo) { // 测试时可以直接跳到工作台
    // 停转、落回杆上
    const land = () => { st.whirl = st.junk = false; lift(false); players.forEach((p, i) => { p.reset(game.spawnPoint(p.id)); p.yaw = PI; void i; }); }, drop = function* () { const a = R.pos.clone(), y0 = R.yaw, dy = turnTo(y0, 0.95); for (let t = 0; t < 1.1;) { t += yield; const k = Math.min(1, t / 1.1); R.pos.lerpVectors(a, R.home, ease(k)); R.yaw = y0 + dy * ease(k); } E.want = R.yaw; R.onPole = true; R.pos.copy(R.home); sfx('clang', R.pos, 1, 0.6); FX('sparks', R.pos.clone(), null, 30); FX('land', V(0, 1.3, 0), 1); game.shake(0.4); };
    const sad = () => { R.flapSpeed = 0; R.pose({ neck: 0.75, head: 0.45, wing: 0.12, brow: -0.7, pitch: 0.12 }, 22, 0.8); R.eye = 1.2; };
    land(); R.flapSpeed = 0; K.run(drop()); sad(); set.mood({ hemi: ['#a8bade', '#565060', 1.4], fog: ['#22304c', 50, 280] }, 3); if (K.rain) K.rain.amount = 0.45; K.storm?.volume?.(0.25); K.battle.calm();
    yield* cine([
      { from: [-7, 5, 12], to: [-4.6, 5, 9.4], look: [0, 5.2, 0], lookTo: [0, 6.6, 0], time: 4.2, onStart: land, say: [['rooster', '……转不动了。'], ['rooster', '其实，早就转不动了。']] },
      { from: [2.6, 2.4, 4.2], to: [2.0, 2.2, 4.8], look: [0, 0.2, 8.6], time: 3.4, say: [['tietie', '轴承锈死。至少十一年没上油。'], ['bubu', '所以你脾气才这么臭？']] },
      { from: [-3.6, 7.4, 7.4], to: [-3.2, 7.3, 6.6], look: [0, 6.6, 0.6], time: 3.4, say: [['rooster', '本屋顶……没有规定谁来上油。']] },
      { from: [4.6, 3.2, 6.4], to: [3.8, 3.4, 5.2], look: [0.8, 2.6, 0.8], time: 3, onStart: () => { oilG.visible = true; sfx('clang', oilG.position, 0.4, 1.6); }, say: [['bubu', '那就现在规定。我们来。']] },
    ]);
    land(); R.onPole = true; R.pos.copy(R.home); sad(); oilG.visible = true; players.forEach((p) => p.lock(false)); setState('oil'); oilT.forEach((t) => (t.enabled = true)); E.want = R.yaw; let idle = 0, told = 0, lastS = -1; const cam = players.map(() => game.cameraHint({ pos: [0, 0, 0], radius: 40, yaw: PI, pitch: 0.2, dist: 10 }));
    while (E.oil < 1) {
      const dt = yield; E.spin = Math.max(0, E.spin - dt * 2); idle = E.spin > 0 ? 0 : idle + dt; cam.forEach((h, i) => { const p = players[i]; h.pos.copy(p.pos); if (Math.hypot(p.pos.x, p.pos.z) > 3) h.yaw = Math.atan2(-p.pos.x, -p.pos.z); }); players.forEach((p, i) => { if (p.active !== oilT[i] && E.spin <= 0) p.pose(null); });
      R.yaw += clamp(E.want - R.yaw, 0, (0.5 + E.oil * 3) * dt); R.T.neck = lerp(0.75, -0.1, E.oil); R.T.head = lerp(0.45, 0, E.oil); R.T.brow = lerp(-0.7, -0.2, E.oil); R.eye = 1.2 + E.oil * 2;
      const s = Math.min(5, Math.floor(E.oil * 5)); if (s !== lastS) { lastS = s; game.objective(`到油壶边，轮流按“纸伞”“风扇”上油  ${'●'.repeat(s)}${'○'.repeat(5 - s)}`); if (s === 2 && !told) { told = 1; say('rooster', '哎……那里。对，就是那里。'); say('tietie', '请勿发出奇怪的声音。'); } if (s === 4) say('rooster', '……有点凉。有点……顺。'); }
      if (idle > 9) { idle = 0; say('bubu', '走到油壶边上，你按一下，我按一下。'); }
    }
    oilT.forEach((t) => (t.enabled = false)); cam.forEach((h) => (h.enabled = false)); game.objective(''); setState('dawn'); players.forEach((p) => p.pose(null));
    // 天亮
    let spinV = 0.5; spinner = K.run((function* () { for (;;) { const dt = yield; spinV += (2.4 - spinV) * dt * 0.5; R.yaw += spinV * dt; } })()); const dawnStart = () => { if (S.calmSky) return; S.calmSky = true; audio.music?.('finale'); audio.intensity?.(0.4); set.mood(DAWN, 6); K.storm?.volume?.(0); tools.calm = 0.03; K.run((function* () { for (let t = 0; t < 6;) { t += yield; U.uDawn.value = Math.max(U.uDawn.value, ease(Math.min(1, t / 6))); if (K.rain) K.rain.amount = Math.max(0, 0.45 - t * 0.15); } })()); };
    const joy = () => { R.eye = 3.4; R.pose({ neck: -0.25, wing: 0.7, tail: 0.6, brow: -0.1, jaw: 0.2 }, 50, 0.45); }, crow = () => { R.pose({ neck: -0.8, head: -0.3, wing: 1, tail: 1, jaw: 1.2, flapA: 0.2 }, 70, 0.4); sfx('roosterCrow', R.pos, 1); FX('paper', V(0, 8, 0), 20); FX('confetti', V(0, 9, 0)); game.shake(0.2); };
    const give = () => run((function* () { const L2 = K.labelM; L2.visible = true; for (let t = 0; t < 2.6;) { t += yield; const k = Math.min(1, t / 2.6); L2.scale.setScalar(0.8); L2.position.set(lerp(0.4, -0.1, k) + Math.sin(t * 3) * 0.8 * (1 - k), lerp(6.5, 1.5, ease(k)), lerp(2, 7.2, k)); L2.rotation.set(0.35 + Math.sin(t * 4) * 0.7 * (1 - k), PI + 0.25 + Math.sin(t * 2.3) * 0.9 * (1 - k), Math.sin(t * 3.1) * 0.5 * (1 - k)); } })());
    yield* cine([
      { from: [-8, 4, 11], to: [-10, 6, 9], look: [0, 6.4, 0], time: 4.2, onStart: () => { dawnStart(); joy(); }, say: [['rooster', '转……转起来了？！']] },
      { from: [9, 3, 14], to: [6, 4, 17], look: [0, 6.6, 0], lookTo: [0, 7.4, 0], time: 4, onStart: crow },
      { from: [-3, 8.3, 6], to: [-2.6, 8.2, 5.4], look: [0, 8, 0.6], time: 3.4, onStart: joy, say: [['rooster', '咳。这个……是你们的。']] },
      { from: [-2.4, 1.9, 3.2], to: [-1.6, 1.7, 3.8], look: [0, 1.1, 8.2], time: 4, onStart: () => { land(); give(); }, say: [['rooster', '本屋顶新规定：两位，随时可以来。']] },
    ]);
    dawnStart(); U.uDawn.value = 1; joy(); K.labelM.visible = false; setState('finale'); hideTools(); K.ownLights = true; K.lamps[0].intensity = K.lamps[1].intensity = K.lamps[3].intensity = 0;
    // 屋顶边上坐着，把标签缝起来
    const A = 2.75, ex = Math.sin(A), ez = Math.cos(A), onEdge = () => { thaw(); set.mood(DAWN); U.uDawn.value = 1; if (K.rain) K.rain.amount = 0; oilG.visible = false; K.lamps[2].intensity = 120; sit(bubu, ex * 12.75 - ez * 0.5, 0.58, ez * 12.75 + ex * 0.5, A); sit(tie, ex * 12.75 + ez * 0.5, 0.58, ez * 12.75 - ex * 0.5, A); };
    const O = (out, side, y) => [ex * (12.7 + out) - ez * side, y, ez * (12.7 + out) + ex * side];
    const TP = roofTag.position, sew = () => { roofTag.visible = needle.visible = true; const u = roofTag.userData; u.show(0); run((function* () {
      for (let t = 0; t < 1.3;) { t += yield; const k = ease(Math.min(1, t / 1.3)); u.a.position.x = -(1 - k) * 0.9; u.b.position.x = (1 - k) * 0.9; u.a.rotation.z = (1 - k) * 0.12; u.b.rotation.z = -(1 - k) * 0.16; } sfx('paperUnfold', TP, 0.8);
      for (let i = 0; i <= NST; i++) { const y = 0.5 - i / NST; for (let t = 0; t < 0.36;) { t += yield; const k = t / 0.36, s = i % 2 ? 1 : -1; needle.position.set(TP.x + lerp(-0.24, 0.24, k) * s, TP.y + 0.05 + Math.sin(k * PI) * 0.35, TP.z - y * 1.15); needle.rotation.set(0.3, 0, -s * (1.1 - k * 0.6)); if (redLine) { redLine.visible = true; redLine.set(V(TP.x - 0.1, TP.y + 0.05, TP.z - (y + 0.06) * 1.15), needle.localToWorld(V(0, 1.13, 0)), 0.5); } } sfx('needle', TP, 0.4, 1.3); u.show((i + 0.5) / NST); } u.show(1); if (redLine) redLine.visible = false; needle.visible = false; sfx('threadTight', TP, 0.7);
    })()); }, sewn = () => { roofTag.visible = true; needle.visible = false; if (redLine) redLine.visible = false; const u = roofTag.userData; u.a.position.x = u.b.position.x = u.a.rotation.z = u.b.rotation.z = 0; u.show(1); };
    onEdge(); yield* cine([
      { from: O(-7.5, 0.6, 2.7), to: O(-5.2, 0.3, 2.1), look: O(2, 0, 1.4), time: 4.6, onStart: onEdge, say: [['tietie', '我的半张，你的半张。'], ['bubu', '别动，我来缝。']] },
      { from: [TP.x, 3.0, TP.z + 1.7], to: [TP.x, 2.5, TP.z + 1.3], look: [TP.x, 0.1, TP.z + 0.05], fov: 40, time: 5.6, onStart: sew, say: [['tietie', '针脚歪了。'], ['bubu', '这叫手工。']] },
      { from: [TP.x, 2.55, TP.z + 1.75], to: [TP.x, 2.3, TP.z + 1.5], look: [TP.x, 0.1, TP.z + 0.12], fov: 36, time: 4.6, onStart: sewn, say: [['bubu', '“铁铁和布布收”……'], ['tietie', '原来，我们是同一个包裹。']] },
      { from: O(4.6, 1.2, 1.7), to: O(4.0, 0.8, 1.6), look: O(0, 0, 1.25), fov: 34, time: 6, onStart: onEdge, say: [['tietie', '你刚才哭了。'], ['bubu', '毛毡不会哭。是雨。'], ['tietie', '雨早就停了。'], ['bubu', '……闭嘴，上弦。']] },
      { from: O(5.6, -2.6, 2.3), to: O(9.5, -4.6, 4.6), look: O(-1, 0, 1.6), lookTo: O(-6, 0, 3.4), time: 5, onStart: () => { onEdge(); run((function* () { yield* wait(3.9); if (!game.fastCut) ui.fade(1, 1); })()); } },
    ]);
    } else { hideTools(); K.ownLights = true; S.calmSky = true; if (K.rain) K.rain.amount = 0; K.storm?.volume?.(0); lift(false); audio.music?.('finale'); }
    // 清晨的工作台
    spinner?.return?.(); roofTag.visible = false; const morning = () => { tools.calm = 0; ui.fade(0, 0.7); E.homeOn = home.visible = true; set.mood(MORNING); U.uDawn.value = 1; K.lamps[2].intensity = 0; K.lamps[0].color.set('#ffd9a8'); K.lamps[0].position.set(...at(-6, 6, 6)); K.lamps[0].intensity = 60; box.set(1); box.front.visible = true; };
    const lean = (off = 0) => { thaw(); sit(bubu, ...at(-0.44 + off, 0.02, 2.6), 0.16, -0.13); sit(tie, ...at(0.46 + off, 0.02, 2.6), -0.12, 0.15); homeTag.visible = true; homeTag.position.set(...at(0.05 + off, 0.2, 3.75)); homeTag.rotation.set(-1.2, 0, 0.05); homeTag.scale.setScalar(0.62); };
    const still = (d = 0.5) => run((function* () { yield* wait(d); freeze(); })());
    const steps = (n, d0) => run((function* () { yield* wait(d0); for (let i = 0; i < n; i++) { sfx('step_wood', V(...at(14 - i * 2, 0, 18)), 0.5 + i * 0.1, 0.5); game.shake(0.03 + i * 0.01); yield* wait(0.62); } })());
    const loom = (sec, a, b) => run((function* () { for (let t = 0; t < sec;) { t += yield; const k = ease(Math.min(1, t / sec)); placeMender(lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k), lerp(a[3], b[3], k) + Math.sin(t * 2.2) * 0.15); } })());
    const insideAt = () => { thaw(); homeTag.visible = false; sit(bubu, ...at(-0.62, 0.2, -1.75), 0.1, -0.05); sit(tie, ...at(0.62, 0.2, -1.75), -0.1, 0.05); };
    const twitch = () => run((function* () { yield* wait(2.5); const e = bone(0, 'earL'), e2 = bone(0, 'earL2'); for (let t = 0; t < 0.42;) { t += yield; const k = Math.sin(Math.min(1, t / 0.42) * PI * 3) * Math.exp(-t * 3) * 0.5; if (e) e.rotation.z = -k; if (e2) e2.rotation.z = -k * 0.8; } sfx('tick', V(...at(0, 0, 0)), 0.5, 1.6); yield* wait(0.75); const n = bone(1, 'ant0'), n2 = bone(1, 'ant1'); const r = n?.rotation.z ?? 0; for (let t = 0; t < 0.6;) { t += yield; const k = Math.sin(t * 34) * Math.exp(-t * 6) * 0.5; if (n) n.rotation.z = r + k; if (n2) n2.rotation.z = k * 0.7; } sfx('tick', V(...at(0, 0, 0)), 0.5, 2.1); yield* wait(0.85); if (!game.fastCut) ui.fade(1, 0.04); audio.sfx?.('padDown'); })());
    const spill = (sec) => run((function* () { const l = K.lamps[2]; for (let t = 0; t < sec;) { t += yield; const k = ease(Math.min(1, t / sec)); box.set(k); l.position.set(...at(1.5, 11, 5)); l.target.position.set(...at(0, 0.6, -1.8)); l.intensity = 800 * k; set.mood({ hemi: ['#ffe9d0', '#6a4a34', 0.12 + 0.88 * k], sun: { ...MORNING.sun, intensity: 0.2 + 3.8 * k } }); } })());
    morning(); lean(); yield* cine([
      { from: at(7.5, 5.2, 13), to: at(4.2, 3.4, 10), look: at(0, 1.4, 1), lookTo: at(0, 0.9, 2.6), time: 4.6, onStart: () => { morning(); lean(); still(1.2); steps(6, 0.6); } },
      { from: at(1.6, 1.5, 6.6), to: at(1.1, 1.3, 6.1), look: at(0, 0.75, 2.7), fov: 36, time: 4.6, onStart: () => { lean(); still(0.05); loom(3.2, [14, 3, 5, 8], [1.5, 1, 4.5, 6]); sfx('door', V(...at(10, 0, 18)), 0.8); }, say: [['mender', '咦？怎么跑到这儿来了。']] },
      { from: at(0.1, 3.2, 7.0), to: at(0.1, 2.9, 6.5), look: at(0.05, 0.25, 3.15), fov: 33, time: 4.6, onStart: () => { still(0); loom(4.6, [1.5, 1, 4.5, 6], [0.6, 2.4, 1.4, 1.5]); }, say: [['mender', '标签……缝得歪歪扭扭的。'], ['mender', '……那就一起寄吧。']] },
      { from: at(-1.2, 7.6, 3.4), to: at(-0.6, 6.4, 2.0), look: at(0, 0.4, -1.5), fov: 40, time: 3.6, onStart: () => { insideAt(); still(0.6); loom(1.2, [0.6, 2.4, 1.4, 1.5], [-9, -3, 0, 9]); run((function* () { yield* wait(1.3); sfx('paperUnfold', V(...at(0, 1, 0)), 1); for (let t = 0; t < 1.6;) { t += yield; box.set(1 - ease(Math.min(1, t / 1.6))); } sfx('padDown', V(...at(0, 2, 0)), 1, 0.7); yield* wait(0.2); if (!game.fastCut) ui.fade(1, 0.5); })()); } },
      // 黑场：路上的声音
      { from: at(0, 1.25, 1.9), look: at(0, 1.0, -1.75), fov: 40, time: 3.6, onStart: () => { mender.visible = false; box.set(0); box.front.visible = false; insideAt(); still(0.5); ui.fade(1, 0); run((function* () { sfx('door', V(...at(0, 0, 0)), 0.7, 0.8); yield* wait(0.9); const m = audio.loop?.('motor'); try { m?.volume?.(0.3); yield* wait(1.7); } finally { m?.stop?.(); } sfx('timerRing', V(...at(0, 0, 0)), 0.35, 1.5); })()); } },
      { from: at(0, 1.3, 2.5), to: at(0, 1.2, 2.0), look: at(0, 0.98, -1.75), fov: 37, time: 6.6, onStart: () => { mender.visible = false; box.front.visible = false; insideAt(); still(0.3); box.set(0); set.mood({ hemi: ['#ffe9d0', '#6a4a34', 0.12], sun: { ...MORNING.sun, intensity: 0.2 } }); ui.fade(0, 0.25); sfx('boxOpen', V(...at(0, 2, 0)), 1); spill(1.7); twitch(); } },
    ]);
    // 结算小景：盒子前并排坐着，标签立在脚边
    S.ending = true; K.battle.show?.('gone'); roofTag.visible = false; tableau(); yield* wait(0.1);
  };
  function tableau() {
    E.homeOn = home.visible = true; mender.visible = false; box.set(1); box.front.visible = true; set.mood(MORNING); U.uDawn.value = 1; K.lamps[2].intensity = 0; K.lamps[0].position.set(...at(-6, 6, 6)); K.lamps[0].intensity = 60; const was = E.frozen; if (was) thaw();
    sit(bubu, ...at(-0.44, 0.02, 11.6), 0.16, -0.13); sit(tie, ...at(0.46, 0.02, 11.6), -0.12, 0.15); homeTag.visible = true; homeTag.position.set(...at(0.05, 0.2, 12.75)); homeTag.rotation.set(-1.2, 0, 0.05); homeTag.scale.setScalar(0.62); game.resultsAt = V(...at(0, 0.2, 11.6)); // 离纸盒远一点，结算镜头绕一圈都不挡 E.done = true;
patch();
  }

  E.stop = () => { if (!E.on) return; E.on = false; E.frozen = false; oilT.forEach((t) => (t.enabled = false)); oilG.visible = roofTag.visible = needle.visible = home.visible = false; players.forEach((p) => { p.hold = null; }); K.ownLights = S.calmSky = false; U.uDawn.value = 0; tools.calm = 0.12; game.tool(0, tools.defs[0]); game.tool(1, tools.defs[1]); }; // 测试跳转用
  E.update = (dt) => {
    if (!E.on) return; if (E.squash > 0) { E.squash = Math.max(0, E.squash - dt * 4); oilG.scale.set(1 + E.squash * 0.12, 1 - E.squash * 0.18, 1 + E.squash * 0.12); }
    if (players.some((p) => p.hold)) pin();
  };
  // 过关后 pin 要继续；换章时清掉
  game.on('finish', () => { if (redLine) redLine.visible = false; });
  return Object.assign(E, { halfTag, wholeTag, tableau, home, box, mender, F, placeMender, freeze, thaw, DAWN, MORNING });
}
