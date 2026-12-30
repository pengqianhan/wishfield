// 第一章加长 B《油漆架》。一条规则：脚上什么颜色，就只站得住什么颜色的板子；别的颜色在自己那半屏里是透明的，踩上就漏下去。
// ── 尺寸表（朝 -Z；1 单位 = 5 厘米）──
// A 架 y0    z 8→-12       黄盘、蓝盘、画布（踩脚印玩）                                CP0
//   交叉色板：黄蓝两条路中途对调
// B 架 y1.2  z -30→-44     铁铁按住铁坠压歪铁皮槽，布布按住塞子放漆，给两条玻璃路刷色   CP1
// C 架 y2.6  z -60.4→-74   两人跳进同一个盆混成绿色；绿板子中间有稀释剂水帘，一人关一人过 CP2
// D 架 y4.4  z -91→-104    反转：海绵滚筒洗干净，盘子放反（左蓝右黄）                  CP3
//   左路蓝漆只有铁铁能放，右路黄漆只有布布能放：按住给对方铺路；小岛 z -112、-124（CP4）；最后一段互相按住一起走
// E 架 y5.8  z -142.4→-152 搅拌机：左右半板按节拍换色                                  CP5
//   六排 → 旋转调色盘（心 z -187.2，r 8）→ M 岛 z -196.6→-201.6 CP6 → 喷头对调颜色 → 六排更快
// F 架 y5.8  z -228→-244   海绵洗脚，看见铁轨
// 每个玩家各自的碰撞：包一层 p.update，更新谁就只打开谁能站的板子；离开本关（newScene / finish）时还原。
import { THREE, V, PI, TAU, clamp, lerp, damp, smooth, rnd, reseed, rbox, cyl, lathe, tube, ball, plate, canvasTex, HAND, LAMP, kit, note, pencil, book, inst } from './x1a-kit.js';
import { createFlow } from './x-kit.js';
import { PAINT, lin, merge, wet, coatGeo, clothTex, swirlTex, canParts, canLabel, stream, decals, socks } from './x1b-paint.js';

const DISC = { x: 0, z: -187.2, r: 8, y: 5.8 };

export default {
  id: 'x1b', index: 1, title: '油漆架', subtitle: '脚上什么色，就只站得住什么色', music: 'x1',
  assets: ['spray_paint_bottles', 'can_rusted', 'russian_food_cans_01', 'flathead_screwdriver', 'wooden_hammer_01', 'measuring_tape_01'],

  build(game) {
    reseed(29);
    const { scene, world, stage, fx, audio, players, mats } = game, [bubu, tietie] = players;
    const flow = createFlow(game), K = kit(game), M = K.M, both = flow.both, some = flow.some;
    const sfx = (n, pos, o = {}) => audio.sfx(n, { pos, ...o }), say = (w, t, s) => game.say(w, t, s);
    stage.setMood({ ...LAMP, background: '#17120f', fog: ['#231a14', 46, 210], hemi: ['#c4bcb4', '#6a4a30', 1.1], sun: { color: '#ffdcb0', intensity: 3.3, dir: [-0.46, 0.78, 0.42] }, tint: '#fffcf6', dof: { focusRange: 15, strength: 0.6 }, env: 0.95 });
    game.setPath([[0, 0, 10], [0, 0, -60], [0, 0, -130], [0, 0, -250]]);

    // ═════ 状态 ═════
    const S = { phase: 'intro', mixed: false, mix: 0, pour: null, tilt: 0, lanes: [null, null], water: true, run: false, s: 0, bt: 0, whisk: -140, prints: 0, done: false };
    const paint = [null, null], sock = players.map((p) => socks(p)), D = decals(scene);
    function setPaint(p, k, quiet) {
      if (paint[p.id] === k) return; paint[p.id] = k; sock[p.id].set(k); if (quiet) return;
      const at = V(p.pos.x, p.pos.y + 0.3, p.pos.z); if (k) { sfx('paintSplat', at); fx.burst(at, PAINT[k], 26); if (p.grounded) D.splat(p.pos.x, p.pos.y, p.pos.z, rnd(0, 6), k, 1); } else { sfx('splash', at, { volume: 0.5 }); fx.burst(at, '#dfeef2', 18); } game.vibrate(p.id, 40);
    }

    // ═════ 板子：玻璃底 + 一层会变透明的漆 ═════
    const pads = [], glassAt = [], posts = [], clips = [];
    function pad(x, y, z, w, d, c = null, o = {}) {
      const m = new THREE.Mesh(o.geo ?? coatGeo(w, d), wet(PAINT[c ?? 'W'], { transparent: true })), pd = { x, y, z, w, d, color: null, old: null, grace: 0, grow: 1, mesh: m, mat: m.material, target: new THREE.Color(PAINT[c ?? 'W']), sink: 0, hold: 0, ...o };
      m.position.set(x, y + 0.045, z); m.receiveShadow = true; m.castShadow = false; m.visible = false; scene.add(m);
      m.onBeforeRender = (r, s, cam) => { const who = cam === game.cameras[0].camera ? 0 : cam === game.cameras[1].camera ? 1 : -1, ok = who < 0 || pd.color === paint[who]; pd.mat.opacity = ok ? 1 : 0.2; pd.mat.depthWrite = ok; pd.mat.clearcoat = ok ? 1 : 0.4; };
      pd.col = world.addBox({ pos: [x, y - 0.25, z], size: [w, 0.5, d], moving: true, data: { surface: 'metal', noCam: true, pd } }); pd.col.enabled = false;
      if (!o.bare) { glassAt.push([[x, y - 0.16, z], [0, 0, 0], [w / 3, 1, d / 3]]); for (const a of [-1, 1]) for (const b of [-1, 1]) clips.push([[x + a * (w / 2 - 0.12), y - 0.14, z + b * (d / 2 - 0.12)], [0, 0, 0], 1]); posts.push([[x, (y - 0.3 - 16) / 2, z], [0, 0, 0], [1, y - 0.3 + 16, 1]]); }
      pads.push(pd); if (c) setPad(pd, c, true); return pd;
    }
    function setPad(pd, c, quiet) {
      if (pd.color === c) return; pd.old = pd.color; pd.grace = pd.old && c ? 0.3 : 0; pd.color = c; if (c) { pd.target.set(PAINT[c]); if (!pd.mesh.visible) { pd.mat.color.set(PAINT[c]); pd.grow = quiet ? 1 : 0; } pd.mesh.visible = true; }
      if (!quiet && c) { const p = V(pd.x, pd.y + 0.1, pd.z); sfx('paintSplat', p, { volume: 0.6 }); fx.burst(p, PAINT[c], 14); }
    }
    const stands = (pd, k) => !!k && !pd.gone && (pd.color === k || (pd.grace > 0 && pd.old === k));

    // ═════ 每人各自的碰撞 ═════
    const discCol = K.drum([DISC.x, DISC.y - 0.3, DISC.z], DISC.r, 0.6, { moving: true, noCam: true }); let discA = 0;
    const discAt = (x, z) => { const r = Math.hypot(x - DISC.x, z - DISC.z); if (r < 1.7) return '*'; if (r > DISC.r + 0.5) return null; let a = (Math.atan2(x - DISC.x, z - DISC.z) - discA) % TAU; if (a < 0) a += TAU; return Math.floor(a / (TAU / 8)) % 2 ? 'B' : 'Y'; };
    const gate = (i) => { const k = paint[i], p = players[i].pos; for (const pd of pads) pd.col.enabled = stands(pd, k); const d = discAt(p.x, p.z); discCol.enabled = d === null || d === '*' || d === k || Math.hypot(p.x - DISC.x, p.z - DISC.z) > DISC.r; };
    const ungate = () => { for (const pd of pads) pd.col.enabled = !!pd.color && !pd.gone; discCol.enabled = true; };
    const orig = players.map((p) => ({ update: p.update, newScene: p.newScene })); let wrapped = true;
    function restore() { if (!wrapped) return; wrapped = false; players.forEach((p, i) => { p.update = orig[i].update; p.newScene = orig[i].newScene; }); sock.forEach((s) => s.dispose()); }
    players.forEach((p, i) => { p.update = (dt, yaw) => { gate(i); orig[i].update(dt, yaw); ungate(); }; p.newScene = () => { restore(); p.newScene(); }; });
    game.on('finish', () => flow.wait(1.2).then(restore));

    // ═════ 搭景 ═════
    const cloth = clothTex(); const floorM = new THREE.MeshStandardMaterial({ map: cloth, roughness: 0.82, color: '#d9cdb8' }), rack = K.bag();
    const secs = []; const sec = (z0, z1) => { const b = K.bag(); b.group.userData.z = [z0, z1]; secs.push(b.group); return b; };
    function shelf(b, y, z0, z1, x0 = -9, x1 = 9) { // 架板：漆布面、铁包边、立柱
      const w = x1 - x0, d = z0 - z1, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      b.add(floorM, rbox(w, 0.36, d, 0.06), [cx, y - 0.18, cz], [0, rnd() < 0.5 ? 0 : 0, 0], 1, 0.085); b.add('steelDark', rbox(w + 0.2, 0.5, d + 0.2, 0.08), [cx, y - 0.56, cz]);
      for (const x of [x0 + 0.5, x1 - 0.5]) for (const z of [z0 - 0.6, z1 + 0.6]) b.add('steelDark', rbox(0.5, y + 15, 0.5, 0.05), [x, (y - 15.8) / 2, z]);
      b.add('woodLight', rbox(w + 0.24, 0.16, 0.14, 0.04), [cx, y - 0.1, z0 + 0.1], [0, 0, 0], 1, 0.25, true).add('woodLight', rbox(w + 0.24, 0.16, 0.14, 0.04), [cx, y - 0.1, z1 - 0.1], [0, 0, 0], 1, 0.25, true);
      return K.solid([cx, y - 0.45, cz], [w, 0.9, d], { s: 'paper' });
    }
    // 桶：统一实例化。kind：站着的、躺着的都行
    const CP = canParts(), cans = []; const can = (x, y, z, c, s = 1, rot = [0, 0, 0], solid = false, lo = false) => { cans.push({ m: [[x, y, z], rot, s], c, lo, z }); if (solid) K.drum([x, y + 1.6 * s, z], 1.5 * s, 3.2 * s, { s: 'metal', noCam: s < 0.6 }); };
    const KEY = Object.keys(PAINT).filter((k) => k !== 'W'), any = () => KEY[Math.floor(rnd(0, KEY.length))];
    const puddle = (b, x, y, z, r, c) => { const s = new THREE.Shape(), a = rnd(0, 6); for (let i = 0; i <= 40; i++) { const t = i / 40 * TAU, q = r * (1 + 0.16 * Math.sin(t * 3 + a) + 0.09 * Math.sin(t * 5 + a * 2)); s[i ? 'lineTo' : 'moveTo'](Math.cos(t) * q, Math.sin(t) * q); } b.add(wetC[c], plate(s, 0.02, 0.05), [x, y - 0.02, z], [0, 0, 0], 1, 0); };
    const wetC = Object.fromEntries(Object.entries(PAINT).map(([k, c]) => [k, wet(c)]));
    // 漆盘：铁皮盘子盛着漆，踩进去就上色
    const zones = [];
    function tray(b, x, y, z, k, r = 1.5) {
      b.add('steel', lathe([[0, 0.02], [r, 0.02], [r + 0.16, 0.2], [r + 0.26, 0.22], [r + 0.2, 0.26], [r + 0.08, 0.24], [r - 0.05, 0.07], [0, 0.07]], 40), [x, y, z]); b.add(wetC[k], cyl(r + 0.03, 0.05, 40), [x, y + 0.1, z], [0, 0, 0], 1, 0);
      for (let i = 0; i < 5; i++) { const a = rnd(0, 6), q = r + rnd(0.5, 1.3); puddle(b, x + Math.cos(a) * q, y, z + Math.sin(a) * q, rnd(0.12, 0.34), k); }
      zones.push({ x, y, z, r, k });
    }

    // A 架
    const A = sec(10, -32); shelf(A, 0, 8, -12, -9.5, 9.5); tray(A, -3.4, 0, -5, 'Y'); tray(A, 3.4, 0, -5, 'B');
    for (const [x, z, c, s] of [[-8, 6, 'R', 0.9], [-8.2, 2.4, 'G', 0.7], [8.2, 6.6, 'P', 0.8], [8.4, -8.8, 'O', 0.8], [-8.3, -9.6, 'B', 0.62]]) can(x, 0, z, c, s, [0, rnd(0, 6), 0], true);
    can(-6.9, 1.02, -1.4, 'Y', 0.68, [0, 0.6, PI / 2]); can(6.7, 1.02, -1.2, 'B', 0.68, [0, 2.5, -PI / 2]); K.drum([-6.4, 0.9, -1.4], 1.0, 1.8, { s: 'metal' }); K.drum([6.4, 0.9, -1.2], 1.0, 1.8, { s: 'metal' });
    puddle(A, -4.4, 0, -2.4, 1.2, 'Y'); puddle(A, 4.4, 0, -2.6, 1.2, 'B'); puddle(A, -6, 0, 5, 0.8, 'R'); puddle(A, 6.6, 0, 3.8, 0.7, 'P');
    note(A, [0.2, 0.01, -9.2], 0.08, '脚上\n什么色\n就踩\n什么色', '#f7efd8', 2.6);
    { // 画布：踩出来的画
      A.add('woodLight', rbox(5.0, 0.16, 0.22, 0.04), [-0.2, 0.08, 6.6]).add('woodLight', rbox(5.0, 0.16, 0.22, 0.04), [-0.2, 0.08, 2.2]).add('woodLight', rbox(0.22, 0.16, 4.6, 0.04), [-2.6, 0.08, 4.4]).add('woodLight', rbox(0.22, 0.16, 4.6, 0.04), [2.2, 0.08, 4.4]).add(new THREE.MeshStandardMaterial({ color: '#f4efe3', roughness: 0.9 }), rbox(4.7, 0.05, 4.3, 0.01), [-0.2, 0.03, 4.4]); }
    // 交叉色板
    const X1 = [[-2.7, 0, -14.6], [-2.7, 0, -18.8], [2.7, 0.6, -23], [2.7, 1.2, -27.2]];
    for (const [x, y, z] of X1) { pad(x, y, z, 3, 3, 'Y'); pad(-x, y, z, 3, 3, 'B'); }
    pad(-7.6, 0.4, -21, 2.4, 2.4, 'Y'); pad(7.6, 0.9, -24.8, 2.4, 2.4, 'B');

    // B 架 + 铁皮槽
    const B = sec(-28, -62); shelf(B, 1.2, -30, -44); for (const [x, z, c, s] of [[-7.8, -33, 'O', 0.85], [7.8, -32.4, 'R', 0.7], [8, -41, 'P', 0.9]]) can(x, 1.2, z, c, s, [0, rnd(0, 6), 0], true);
    note(B, [-5.4, 1.21, -35.6], 0.2, '玻璃滑\n先刷漆', '#f3d77a'); pencil(B.at([3.6, 1.2, -34.6], [0, 0.4, 0]), 3.2, 0.09, 'paintTeal'); puddle(B, 5.4, 1.2, -36.6, 0.9, 'B'); puddle(B, -3.4, 1.2, -32.6, 0.8, 'Y');
    const laneZ = [-46.6, -50.6, -54.6, -58.4], laneY = [1.2, 1.2, 1.9, 2.55], lanes = [-4.4, 4.4].map((x) => laneZ.map((z, i) => pad(x, laneY[i], z, 3, 3)));
    const GUT = V(0, 7.6, -46.6), gutG = new THREE.Group(); gutG.position.copy(GUT); scene.add(gutG);
    {
      for (const x of [-7, 7]) B.add('steelDark', rbox(0.42, 28, 0.42, 0.06), [x, -1.5, -47.4]); B.add('wood', rbox(15, 0.5, 3.4, 0.08), [0, 11.3, -47.4], [0, 0, 0], 1, 0.22, true); B.add('steelDark', rbox(0.3, 4, 0.3, 0.05), [0, 9.3, -48.4]);
      B.at([0, 9.0, -46.6]).add('steel', lathe([[0.32, -0.7], [0.36, -0.1], [1.0, 0.5], [1.06, 0.52], [0.98, 0.46], [0.28, -0.1], [0.24, -0.7]], 26));
      const g = K.bag(gutG), s = new THREE.Shape(); s.absarc(0, 0, 0.62, PI, 0, false); s.lineTo(0.54, 0); s.absarc(0, 0, 0.54, 0, PI, true); s.closePath(); const hp = new THREE.ExtrudeGeometry(s, { depth: 8.6, bevelEnabled: false, curveSegments: 14 }); hp.translate(0, 0, -4.3); hp.rotateY(PI / 2); g.add('steel', hp, [0, 0, 0], [0, 0, 0], 1, 0.3);
      g.add('brass', cyl(0.2, 1.6, 16), [0, 0, 0], [PI / 2, 0, 0]); for (const e of [-1, 1]) { g.add('steelDark', cyl(0.05, 1.5, 8), [e * 3.9, -1.2, 0]); g.add('steelDark', ball(0.62, 24, 16), [e * 3.9, -2.3, 0]).add('paintRed', new THREE.TorusGeometry(0.63, 0.07, 8, 28), [e * 3.9, -2.3, 0], [PI / 2, 0, 0]); } g.flush();
    }
    const SPOUT = [V(-1.5, 11.1, -45.4), V(1.5, 11.1, -45.4)]; can(-1.7, 13.0, -47.8, 'Y', 0.95, [PI / 2 - 0.25, 0, 0]); can(1.7, 13.0, -47.8, 'B', 0.95, [PI / 2 - 0.25, 0, 0]);
    const corkG = SPOUT.map((p, i) => { const g = new THREE.Group(); g.position.set(p.x, 12.3, -44.6); scene.add(g); const b = K.bag(g); b.add('cork', cyl(0.3, 0.6, 16, 0.36), [0, 0, 0], [PI / 2, 0, 0]).add('brass', new THREE.TorusGeometry(0.24, 0.05, 8, 20), [0, -0.1, 0.44]).add(wetC[i ? 'B' : 'Y'], cyl(0.38, 0.06, 18), [0, 0, 0.3], [PI / 2, 0, 0]); b.flush(); return g; });
    const st1 = stream(scene), st2 = stream(scene), st3 = stream(scene), st4 = stream(scene);

    // C 架 + 混色盆 + 绿板 + 水帘
    const C = sec(-58, -92); shelf(C, 2.6, -60.4, -74); tray(C, -6.6, 2.6, -63.4, 'Y', 1.1); tray(C, 6.6, 2.6, -63.4, 'B', 1.1); can(-7.6, 2.6, -71.6, 'G', 0.95, [0, 1, 0], true); can(7.8, 2.6, -68, 'O', 0.8, [0, 2, 0], true);
    note(C, [4.4, 2.61, -70.4], -0.15, '黄 + 蓝\n= ？', '#e9b7a2');
    const BAS = V(0, 2.6, -67.4), mixM = wet('#d8d2c2'), mixG = new THREE.Group(); mixG.position.set(0, 2.98, BAS.z); scene.add(mixG);
    C.add(wetC.W, lathe([[0, 0.02], [2.4, 0.02], [2.7, 0.3], [2.78, 0.62], [2.9, 0.66], [2.86, 0.7], [2.68, 0.68], [2.5, 0.34], [2.2, 0.12], [0, 0.12]], 48), [0, 2.6, BAS.z], [0, 0, 0], 1, 0); C.add(wetC.B, new THREE.TorusGeometry(2.82, 0.05, 8, 48), [0, 3.27, BAS.z], [PI / 2, 0, 0], 1, 0);
    { const m = new THREE.Mesh(new THREE.CircleGeometry(2.62, 48), mixM); m.rotation.x = -PI / 2; m.receiveShadow = true; mixG.add(m); const b = K.bag(mixG); for (let i = 0; i < 3; i++) b.add(i ? wetC.Y : wetC.B, new THREE.TorusGeometry(0.8 + i * 0.55, 0.05, 4, 30, 3.6), [0, 0.0, 0], [PI / 2, 0, i * 2.1], 1, 0); b.flush(); mixG.children[1].visible = false; }
    const G1 = [[0, 2.6, -76.2], [-2.8, 3.2, -80], [-1, 3.9, -84.9], [2.4, 4.4, -88.6]]; for (const [x, y, z] of G1) pad(x, y, z, 3.1, 3.1, 'G'); pad(6.4, 3.6, -80.6, 2.4, 2.4, 'G');
    const WZ = -82.45; // 稀释剂水帘
    C.add('steel', cyl(0.3, 13, 16), [0, 11.6, WZ], [0, 0, PI / 2]).add('steelDark', rbox(0.4, 27, 0.4, 0.05), [-6.6, -2, WZ]).add('steelDark', rbox(0.4, 27, 0.4, 0.05), [6.6, -2, WZ]); for (let i = 0; i < 21; i++) C.add('steelDark', cyl(0.07, 0.16, 8), [-5 + i * 0.5, 11.28, WZ]);
    can(8.6, 10.2, WZ, 'W', 1.1, [0, 0.5, 0]); C.add('steelDark', rbox(4, 0.3, 4, 0.06), [8.6, 10.05, WZ]);
    const dropM = new THREE.MeshStandardMaterial({ color: '#cfeaf2', transparent: true, opacity: 0.55, roughness: 0.05, emissive: '#7fb8cc', emissiveIntensity: 0.35, depthWrite: false }), drops = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.05, 1, 6), dropM, 120); drops.frustumCulled = false; scene.add(drops); const dropS = Array.from({ length: 120 }, (_, i) => ({ x: -5 + (i % 21) * 0.5 + rnd(-0.06, 0.06), k: rnd(0, 1), l: rnd(0.7, 1.7) })); let flowK = 1;
    const wheels = [];
    for (const [z, y, px] of [[-76.4, 6, 6.4], [-105.2, 7.6, 11]]) { const g = new THREE.Group(); g.position.set(px, y, z); scene.add(g); const b = K.bag(g); b.add('paintRed', new THREE.TorusGeometry(0.72, 0.12, 10, 32), [0, 0, 0]).add('steelDark', cyl(0.16, 0.5, 14), [0, 0, -0.1], [PI / 2, 0, 0]); for (let i = 0; i < 3; i++) b.add('paintRed', rbox(1.36, 0.14, 0.12, 0.04), [0, 0, 0], [0, 0, i * PI / 3]); b.flush(); wheels.push(g);
      const st = z > -90 ? C : null; (st ?? rack).add('steelDark', cyl(0.12, y + 16, 10), [px, (y - 16) / 2, z - 0.35]).add('steelDark', cyl(0.12, 6, 10), [px, y + 3, z - 0.35]); }
    const rags = []; for (const [z, y, px] of [[-76.4, 6, 6.4], [-105.2, 7.6, 11]]) { const g = new THREE.Group(); g.position.set(-px, y, z); scene.add(g); const b = K.bag(g); b.add(M('felt', { color: '#e8743c' }), ball(0.55, 16, 12), [0, 0, 0], [0, 0, 0], [1, 0.8, 0.8]).add(M('felt', { color: '#e8743c' }), rbox(0.5, 1.4, 0.16, 0.06), [0.1, -0.8, 0.1], [0, 0, 0.12]).add('brass', new THREE.TorusGeometry(0.24, 0.05, 8, 20), [0, 0.1, 0.5]); b.flush(); rags.push(g); (z > -90 ? C : rack).add('steel', cyl(0.14, y + 16, 10), [-px, (y - 16) / 2, z - 0.5]).add('steel', cyl(0.14, 5, 10), [-px, y + 2.5, z - 0.5]); }

    // D 架 + 海绵滚筒 + 放反的盘子
    const Dd = sec(-90, -118); shelf(Dd, 4.4, -91, -104, -9.5, 9.5); tray(Dd, -5.5, 4.4, -100.4, 'B', 1.5); tray(Dd, 5.5, 4.4, -100.4, 'Y', 1.5); note(Dd, [0, 4.41, -101.4], 0.05, '← 蓝\n黄 →\n别踩错', '#f7efd8', 2.4);
    const spongeM = new THREE.MeshStandardMaterial({ color: '#f2c14a', roughness: 1, map: canvasTex(256, 256, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 420; i++) { g.fillStyle = `rgba(110,70,10,${rnd(0.2, 0.6)})`; g.beginPath(); g.arc(rnd(0, 256), rnd(0, 256), rnd(1, 7), 0, 7); g.fill(); } }) }); spongeM.map.wrapS = spongeM.map.wrapT = THREE.RepeatWrapping;
    const rollers = []; function roller(b, y, z, half = 9) { const g = new THREE.Group(); g.position.set(0, y + 2.6, z); scene.add(g); const see = (mat) => (r, sc, cam) => { const i = cam === game.cameras[0].camera ? 0 : cam === game.cameras[1].camera ? 1 : -1, hide = S.done || (i >= 0 && players[i].pos.z < z - 0.6 && cam.position.z > z); mat.opacity = hide ? 0.12 : 1; mat.depthWrite = !hide; }, sm = spongeM.clone(), fm = M('felt', { color: '#f6e7c0' }).clone(); sm.transparent = fm.transparent = true; // 走过去以后，挡在镜头前的滚筒变淡
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, half * 2 - 1.2, 28), sm); m.onBeforeRender = see(sm); m.rotation.z = PI / 2; m.castShadow = true; const h = new THREE.Group(); h.add(m); g.add(h); for (const x of [-half + 0.2, half - 0.2]) b.add('steelDark', rbox(0.4, 3.6, 0.5, 0.06), [x, y + 1.8, z]); b; b.add('steel', cyl(0.12, 0.9, 12), [-half + 0.4, y + 2.6, z], [0, 0, PI / 2]).add('steel', cyl(0.12, 0.9, 12), [half - 0.4, y + 2.6, z], [0, 0, PI / 2]);
      const fr = []; for (let i = 0; i < 40; i++) fr.push([[-half + 0.9 + i * (half * 2 - 1.8) / 39, y + 1.25, z], [0, rnd(0, 6), rnd(-0.06, 0.06)], [1, rnd(0.85, 1.1), 1]]); const f = inst(b.group, new THREE.CylinderGeometry(0.2, 0.26, 1.9, 7), fm, fr, true); f.onBeforeRender = see(fm); rollers.push({ h, z, fr: f }); zones.push({ wash: true, z, y }); }
    roller(Dd, 4.4, -95.6);

    // 互相铺路：左蓝右黄
    const SX = 5.5, duo = [-1, 1].map((e) => [[pad(e * SX, 4.4, -108, 3.4, 5)], [pad(e * SX, 5.0, -117.7, 3.2, 3), pad(e * SX, 5.6, -121.7, 3.2, 3)], [pad(e * SX, 5.8, -135.6, 3.4, 13.2)]]), DC = ['B', 'Y'];
    const D1 = sec(-104, -146); for (const e of [-1, 1]) { shelf(D1, 4.4, -112, -115.4, e * SX - 2.2, e * SX + 2.2); shelf(D1, 5.8, -124.2, -128.8, e * SX - 2.4, e * SX + 2.4); }
    const SUPZ = [-107.4, -119, -134], VZ = [...SUPZ, -153.8].map((z) => z + 1.1), valve = [[], []]; // 第四个阀门在 E 架：先到的人回头也能接着帮
    for (const z of SUPZ) { D1.add('steelDark', rbox(0.5, 27, 0.5, 0.06), [0, -2.4, z - 1.6]).add('wood', rbox(7.4, 0.4, 3, 0.08), [0, 11.1, z - 0.2], [0, 0, 0], 1, 0.22, true); }
    VZ.forEach((vz, i) => [-1, 1].forEach((e, k) => { const z = vz - 1.1; if (i < 3) can(e * 2.0, 12.4, z - 0.6, DC[k], 0.8, [0, e * PI / 2, 0]); const g = new THREE.Group(); g.position.set(e * (i < 3 ? 2.6 : 7.8), 10.3, z + 1.1); scene.add(g); const b = K.bag(g); if (k) b.add('cork', cyl(0.34, 0.7, 16, 0.42), [0, 0, 0], [PI / 2, 0, 0]).add('brass', new THREE.TorusGeometry(0.26, 0.06, 8, 20), [0, -0.1, 0.5]).add(wetC.Y, cyl(0.44, 0.07, 18), [0, 0, 0.34], [PI / 2, 0, 0]); else b.add('steelDark', rbox(1.1, 1.2, 0.16, 0.05), [0, 0, 0]).add(wetC.B, rbox(0.9, 0.3, 0.2, 0.05), [0, 0, 0.02]).add('steel', cyl(0.12, 1.3, 12), [0, 0.6, 0], [0, 0, PI / 2]); b.flush(); valve[k].push(g);
      if (i < 3) D1.add('steel', tube([[e * 2.0, 12.2, z + 0.4], [e * 2.4, 11.2, z + 0.7], [e * 2.7, 10.2, z + 0.7]], 0.32, 16, 10)); }));
    for (const e of [-1, 1]) { D1.add('steel', cyl(0.16, 47, 12), [e * 9.3, 11.75, -129.6], [PI / 2, 0, 0], 1, 0.3); for (let z = -107; z > -153; z -= 5) D1.add(wetC[e < 0 ? 'B' : 'Y'], cyl(0.2, 0.9, 12), [e * 9.3, 11.75, z], [PI / 2, 0, 0], 1, 0); // 两根总管：四只阀门开的是同一股漆
      VZ.forEach((z, i) => { const x = i < 3 ? 2.6 : 7.8; D1.add('steel', cyl(0.12, 9.3 - x, 10), [e * (9.3 + x) / 2, 11.75, z], [0, 0, PI / 2]).add('steel', cyl(0.1, 1.2, 10), [e * x, 11.2, z]).add('steelDark', rbox(0.36, 27.4, 0.36, 0.06), [e * 9.7, -1.6, z]); }); }

    // E 架 + 搅拌缸
    tray(D1, -7.0, 5.8, -125.5, 'B', 0.72); tray(D1, 7.0, 5.8, -125.5, 'Y', 0.72); // 岛上各备一小盘：回头被海绵洗秃了也能重新上色
    const E = sec(-140, -180); shelf(E, 5.8, -142.4, -152, -9.5, 9.5); tray(E, -5.5, 5.8, -146.4, 'B', 1.4); tray(E, 5.5, 5.8, -146.4, 'Y', 1.4); note(E, [0, 5.81, -147.6], -0.1, '搅拌机\n会自己开\n别慌', '#f3d77a', 2.4);
    const vat = new THREE.Mesh(new THREE.CircleGeometry(46, 72), new THREE.MeshPhysicalMaterial({ map: swirlTex(), roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.0 })); vat.rotation.x = -PI / 2; vat.position.set(0, -1.6, -190); vat.receiveShadow = true; scene.add(vat);
    { const b = sec(-140, -250); b.add('steel', lathe([[46, -10], [46.4, -10], [46.8, 1.6], [47.3, 1.9], [46.6, 2.1], [46, 1.6], [45.9, -2]], 80), [0, -1.4, -190]); }
    const half = [coatGeo(4.1, 3.4), coatGeo(4.1, 3.4)], rows = [];
    for (let g = 0; g < 2; g++) for (let i = 0; i < 6; i++) { const z = (g ? -203.6 : -154.6) - i * 4.3, r = { g, i, z, k: 0, p: [-1, 1].map((e, s) => pad(e * 2.12, 5.8, z, 4.1, 3.4, null, { geo: half[(i + s) % 2], side: s })) }; rows.push(r); }
    const rowColor = (r, side, s) => ((side + s + (r.g ? r.i : 0)) % 2 ? 'Y' : 'B');
    const paintRows = (quiet) => rows.forEach((r) => r.p.forEach((pd) => setPad(pd, rowColor(r, pd.side, S.s), quiet)));
    // 旋转调色盘
    const discG = new THREE.Group(); discG.position.set(DISC.x, DISC.y, DISC.z); scene.add(discG); const wedges = [];
    { const b = K.bag(discG); b.add('woodLight', lathe([[0, -0.5], [DISC.r, -0.5], [DISC.r + 0.14, -0.3], [DISC.r + 0.1, -0.08], [DISC.r - 0.1, -0.02], [0, -0.02]], 64), [0, 0, 0], [0, 0, 0], 1, 0.16); b.add('brass', cyl(1.66, 0.12, 40), [0, 0.02, 0]).add('brass', lathe([[0, 0.05], [0.6, 0.05], [0.5, 0.3], [0.2, 0.42], [0, 0.44]], 24), [0, 0, 0]); b.flush();
      for (let i = 0; i < 8; i++) { const s = new THREE.Shape(), a0 = i * TAU / 8 + 0.03, a1 = (i + 1) * TAU / 8 - 0.03, P = (r, a) => [Math.sin(a) * r, -Math.cos(a) * r]; s.moveTo(...P(1.8, a0)); for (let k = 0; k <= 12; k++) s.lineTo(...P(DISC.r - 0.35 + Math.sin(k * 1.9 + i) * 0.12, lerp(a0, a1, k / 12))); s.lineTo(...P(1.8, a1)); s.closePath(); const g = plate(s, 0.05, 0.04), m = new THREE.Mesh(g, wet(PAINT[i % 2 ? 'B' : 'Y'], { transparent: true })), c = i % 2 ? 'B' : 'Y'; m.position.y = -0.04; m.receiveShadow = true; m.onBeforeRender = (r, sc, cam) => { const who = cam === game.cameras[0].camera ? 0 : cam === game.cameras[1].camera ? 1 : -1, ok = who < 0 || c === paint[who]; m.material.opacity = ok ? 1 : 0.16; m.material.depthWrite = ok; }; discG.add(m); wedges.push(m); } }
    rack.add('steelDark', cyl(0.8, 10, 24), [0, 0.2, DISC.z]);
    // M 岛 + 喷头
    const MM = sec(-194, -232); shelf(MM, 5.8, -196.6, -201.6, -6, 6);
    { const b = MM; for (const x of [-5.4, 5.4]) b.add('steelDark', rbox(0.4, 5, 0.4, 0.06), [x, 8.3, -200.2]); b.add('steel', cyl(0.24, 11.2, 14), [0, 10.7, -200.2], [0, 0, PI / 2]); for (let i = 0; i < 9; i++) b.add(i % 2 ? wetC.Y : wetC.B, lathe([[0.1, 0], [0.24, -0.4], [0.2, -0.44], [0, -0.44]], 14), [-4.4 + i * 1.1, 10.5, -200.2], [0, 0, 0], 1, 0); note(b, [-3.6, 5.81, -198], 0.1, '小心\n喷头\n会对调', '#e9b7a2', 2); }
    // F 架：海绵、铁轨
    const F = sec(-226, -262); shelf(F, 5.8, -228, -246, -9.5, 9.5); roller(F, 5.8, -232);
    { for (const x of [-1.3, 1.3]) F.add('steel', rbox(0.18, 0.24, 30, 0.04), [x, 6.1, -254]); for (let i = 0; i < 22; i++) F.add('wood', rbox(4.2, 0.2, 0.7, 0.05), [0, 5.92, -240 - i * 1.35], [0, 0, 0], 1, 0.22, true); F.add('wood', rbox(6, 0.6, 18, 0.1), [0, 5.45, -255]); F.add('steelDark', rbox(0.3, 5.6, 0.3, 0.05), [4.2, 8.6, -241]).add('paintRed', rbox(3.2, 1.1, 0.16, 0.06), [4.2, 11.2, -240.9]);
      const sign = new THREE.MeshStandardMaterial({ roughness: 0.7, map: canvasTex(512, 176, (g, w, h) => { g.fillStyle = '#f2e8cc'; g.fillRect(0, 0, w, h); g.strokeStyle = '#a3240f'; g.lineWidth = 10; g.strokeRect(10, 10, w - 20, h - 20); g.fillStyle = '#2a2320'; g.font = `700 92px ${HAND}`; g.textAlign = 'center'; g.fillText('火车站 →', w / 2, 122); }) }); F.add(sign, new THREE.PlaneGeometry(3.0, 0.98), [4.2, 11.2, -240.8], [0, 0, 0], 1, 0); }

    // 背景：两边的货架，摆满漆桶
    K.workshop({ z0: 60, z1: -340, wallX: -27, pegs: [-20, -90, -170, -236], windows: [[36, 40, -330, 0, 1.4], [120, 34, -90, -PI / 2, 1.3]], furniture: false });
    for (const [x, tiers] of [[-19, [-6, 1, 8, 15]], [22, [-9, -3]]]) for (const y of tiers) { rack.add('steelDark', rbox(5.4, 0.4, 260, 0.06), [x, y - 0.2, -120]); for (let z = 6; z > -246; z -= rnd(3.4, 5.6)) if (rnd() < 0.8) can(x + rnd(-0.8, 0.8), y, z, any(), rnd(0.75, 1.25), [0, rnd(0, 6), 0], false, true); }
    for (let z = 10; z > -250; z -= 26) for (const x of [-21.4, -16.6]) rack.add('steelDark', rbox(0.4, 34, 0.4, 0.05), [x, 2, z]);
    for (const z of [-24, -52, -83, -124]) { const b = sec(z + 12, z - 12); for (let i = 0; i < 7; i++) puddle(b, rnd(-10, 10), -14.95, z + rnd(-8, 8), rnd(1.4, 4), any()); }
    game.prop('spray_paint_bottles', { pos: [6.6, 1.2, -40.6], rot: [0, -0.7, 0], scale: 0.8, collider: 'box' }); game.prop('flathead_screwdriver', { pos: [-6, 4.4, -93], rot: [PI / 2, 0, 1.1], collider: 'none' }); game.prop('can_rusted', { pos: [7.6, 5.8, -150], scale: 0.9, collider: 'cylinder' }); game.prop('wooden_hammer_01', { pos: [-7, 2.6, -67], rot: [PI / 2, 0, 0.3], scale: 0.8, collider: 'none' });

    // 合并静态几何、实例化
    [A, B, C, Dd, D1, E, MM, F, rack].forEach((b) => b.flush()); secs.forEach((g) => { if (!g.children.length) return; });
    for (const g of secs) if (g.userData.bag) g.userData.bag.flush();
    inst(scene, rbox(3, 0.24, 3, 0.05, 2), M('glass', { opacity: 0.2, color: '#d6f0f2', envMapIntensity: 2.2 }), glassAt, false).frustumCulled = false; inst(scene, cyl(0.16, 1, 12), M('steelDark'), posts, false).frustumCulled = false; inst(scene, rbox(0.34, 0.2, 0.34, 0.05), M('brass'), clips, false).frustumCulled = false;
    { const L = canLabel(), LO = canParts(1.5, 3.2, true), wetW = wet('#ffffff'), group = (list, P, lo) => { if (!list.length) return; const g = new THREE.Group(), z = list.map((c) => c.z); g.userData.z = [Math.max(...z) + 2, Math.min(...z) - 2]; scene.add(g); secs.push(g);
        const mk = (geo, m, paintIt, shadow) => { const im = inst(g, geo, m, list.map((c) => c.m), shadow); if (paintIt) list.forEach((c, i) => im.setColorAt(i, lin(c.c))); }; mk(P.body, M('steel'), false, !lo); mk(P.label, L, true, false); mk(P.lid, wetW, true, false); if (P.wire) mk(P.wire, M('steelDark'), false, false); };
      const near = cans.filter((c) => !c.lo), far = cans.filter((c) => c.lo); for (let z = 20; z > -260; z -= 70) { group(near.filter((c) => c.z <= z && c.z > z - 70), CP, false); group(far.filter((c) => c.z <= z && c.z > z - 70), LO, true); } }
    paintRows(true);

    // 搅拌棒
    const whisk = new THREE.Group(); scene.add(whisk); { const b = K.bag(whisk); b.add('steel', cyl(0.35, 26, 18), [0, 12, 0]); for (let i = 0; i < 4; i++) { const a = i * PI / 2; b.at([0, 0, 0], [0, a, 0]).add('steel', rbox(6.4, 1.5, 0.22, 0.1), [3.4, 0.6, 0], [0.5, 0, 0]).add('steel', rbox(5.2, 1.2, 0.2, 0.1), [2.8, 4.6, 0], [-0.4, 0, 0]); } b.add('paintRed', cyl(1.1, 2.4, 28), [0, 15, 0]); b.flush(); } whisk.position.set(0, -1, -140); whisk.visible = false;

    // ═════ 灯 ═════
    const fill = stage.addLight({ type: 'point', pos: [2, 9, 6], color: '#ffe2bc', intensity: 110, distance: 34 });
    const spotMix = stage.addLight({ type: 'spot', pos: [0, 30, -170], color: '#fff0d8', intensity: 0, distance: 90, target: [0, 0, -192], angle: 0.9 });
    for (const z of [0, -38, -68, -98, -130, -160, -200, -236]) fx.motes({ center: V(0, 8, z), size: V(24, 12, 30), count: 60, color: '#ffe2b8' });

    // ═════ 能力目标 ═════
    const corks = ['Y', 'B'].map((k, i) => game.target({ by: 'needle', kind: 'hold', pos: corkG[i].position.clone(), range: 26, label: `按住：放${k === 'Y' ? '黄' : '蓝'}漆`, canUse: (p) => p.pos.z < -29 && p.pos.z > -74 && game.checkpointIndex < 3, onStart() { S.pour = k; sfx('bubblePop', corkG[i].position); }, onEnd() { S.pour = null; } }));
    const weights = [-1, 1].map((e) => game.target({ by: 'magnet', kind: 'hold', pos: () => _v.set(e * 3.9, -2.3, 0).applyAxisAngle(ZA, gutG.rotation.z).add(GUT), range: 24, label: e < 0 ? '按住：往左压' : '按住：往右压', canUse: (p) => p.pos.z < -29 && p.pos.z > -74 && game.checkpointIndex < 3, onStart() { S.tilt = e; }, onEnd() { S.tilt = 0; } }));
    const _v = V(), _w = V(), ZA = V(0, 0, 1);
    const shut = [false, false]; [0, 1].forEach((k) => { const range = k ? 32 : 21, c = (p) => (k ? p.pos.z < -77 && p.pos.z > -104.5 : p.pos.z < -60 && p.pos.z > -77) && game.checkpointIndex < 3; // 近的管架子上，远的管绿板和对岸：永远在身前
     
      game.target({ by: 'magnet', kind: 'hold', pos: wheels[k].position.clone(), range, label: '按住：拧死阀门', canUse: c, onStart() { shut[1] = true; }, onEnd() { shut[1] = false; } }); game.target({ by: 'needle', kind: 'hold', pos: rags[k].position.clone(), range, label: '按住：拽紧塞布', canUse: c, onStart() { shut[0] = true; }, onEnd() { shut[0] = false; } }); });
    // 给搭档铺路：对着搭档下一段的那只桶
    const stageOf = (p) => (p.pos.z > -111.8 ? 0 : p.pos.z > -123.9 ? 1 : 2);
    const ahead = (p) => { const i = VZ.findIndex((z) => z < p.pos.z - 1); return i < 0 ? 3 : i; }; // 永远用身前最近的那只阀门，同一根管子
    const helped = [1, 0].map((mate, me) => { const side = me === 0 ? 1 : 0, m = players[mate]; return game.target({ by: me ? 'magnet' : 'needle', kind: 'hold', range: 32, label: me ? '按住：给布布放蓝漆' : '按住：给铁铁放黄漆', pos: () => valve[side][ahead(players[me])].position,
      canUse: (p) => p.pos.z < -90.5 && p.pos.z > -152.5 && game.checkpointIndex >= 3 && m.alive && m.pos.z < -96 && m.pos.z > -142.2 && paint[mate] === DC[side], onStart() { sfx('bubblePop', valve[side][ahead(players[me])].position); } }); });

    const dyn = [gutG, ...corkG, ...wheels, ...rags, ...valve[0], ...valve[1], ...rollers.map((r) => r.h.parent), mixG]; // 会动的小机关：离得远就不画
    // ═════ 每帧 ═════
    let waste = 0, flip = [0, 0]; const last = players.map(() => ({ x: 0, z: 0, side: 1, air: false, vy: 0 })), laneT = [0, 0], laneC = [null, null], holdT = [0, 0];
    const deck = (p) => p.grounded && p.ground && !p.ground.data.pd && p.ground !== discCol;
    game.add({ update(dt, t) {
      // ── 上色、洗掉 ──
      for (const p of players) {
        sock[p.id].update(dt); const L = last[p.id]; if (!p.alive) { L.air = false; continue; }
        for (const z of zones) { if (z.wash) { if (Math.abs(p.pos.z - z.z) < 0.55 && Math.abs(p.pos.y - z.y) < 2.6 && paint[p.id]) { setPaint(p, null); sfx('step_paper', p.pos, { pitch: 0.6 }); } } else if (p.grounded && Math.abs(p.pos.y - z.y) < 0.5 && Math.hypot(p.pos.x - z.x, p.pos.z - z.z) < z.r && S.phase === 'play') setPaint(p, z.k); }
        // 脚印
        if (paint[p.id] && deck(p)) { const d = Math.hypot(p.pos.x - L.x, p.pos.z - L.z); if (L.air) { D.splat(p.pos.x, p.pos.y, p.pos.z, rnd(0, 6), paint[p.id], 0.6 + Math.min(0.8, -L.vy / 24)); if (-L.vy > 6) fx.burst(V(p.pos.x, p.pos.y + 0.1, p.pos.z), PAINT[paint[p.id]], 8); L.x = p.pos.x; L.z = p.pos.z; } else if (d > 0.46) { L.x = p.pos.x; L.z = p.pos.z; L.side *= -1; D.foot(p.pos.x + Math.cos(p.yaw) * 0.12 * L.side, p.pos.y, p.pos.z - Math.sin(p.yaw) * 0.12 * L.side, p.yaw + PI, paint[p.id]); if (p.pos.z > 2.2 && p.pos.z < 6.6 && Math.abs(p.pos.x + 0.2) < 2.4) { S.prints++; if (S.prints === 16) say('clock', '抽象派。起价两毛。', 2); if (S.prints === 60) say('clock', '别画了。我改口，一毛。', 2); } } }
        L.air = !p.grounded; L.vy = p.grounded ? 0 : Math.min(L.vy, p.vel.y);
        // 混色盆
        const inB = Math.hypot(p.pos.x, p.pos.z - BAS.z) < 2.5 && p.pos.y < 3.4 && p.pos.y > 2.4; p.inBasin = inB; if (inB && S.mixed && paint[p.id] !== 'G') { setPaint(p, 'G'); }
        // 水帘
        if (flowK > 0.5 && Math.abs(p.pos.z - WZ) < 0.5 && Math.abs(p.pos.x) < 5.4 && p.pos.y < 11 && paint[p.id]) { setPaint(p, null); if (!S.washed) { S.washed = true; say('tietie', '稀释剂。碰到就掉色。', 1.8); } }
        // 喷头对调
        const z0 = L.pz ?? p.pos.z; if (z0 > -200.2 && p.pos.z <= -200.2 && z0 - p.pos.z < 3 && p.pos.y > 4) { setPaint(p, paint[p.id] === 'Y' ? 'B' : 'Y'); fx.poof(V(p.pos.x, p.pos.y + 1, p.pos.z)); sfx('steamHiss', p.pos, { volume: 0.7 }); } L.pz = p.pos.z;
      }
      if (!S.mixed) { const a = bubu.inBasin && tietie.inBasin && new Set(paint).size === 2 && paint.every((k) => k === 'Y' || k === 'B'); const n = players.filter((p) => p.inBasin && paint[p.id]); S.mix = clamp(S.mix + (a ? dt / 1.1 : -dt), 0, 1); mixM.color.lerp(a ? lin('G') : n.length ? lin(paint[n[0].id]) : _c.set('#d8d2c2'), 1 - Math.exp(-dt * (a ? 3 : 2))); mixG.children[1].visible = a; mixG.rotation.y -= dt * (a ? 5 : 0.2); if (a && Math.random() < dt * 14) fx.burst(V(rnd(-1.8, 1.8), 3.1, BAS.z + rnd(-1.8, 1.8)), PAINT[Math.random() < 0.5 ? 'Y' : 'B'], 5);
        if (S.mix >= 1) { mixNow(); fx.shockwave(V(0, 3, BAS.z), 4, PAINT.G); fx.burst(V(0, 3.4, BAS.z), PAINT.G, 50); sfx('win', BAS); game.shake(0.2, BAS); say('bubu', '绿了！我们俩一个色了！', 2); say('tietie', '黄加蓝。基础知识。', 1.6); } } else mixG.rotation.y -= dt * 0.3;
      // ── 漆板动画 ──
      for (const pd of pads) { if (pd.grace > 0) pd.grace -= dt; if (pd.fade) { pd.fade -= dt; if (pd.fade <= 0) { pd.fade = 0; setPad(pd, null); } } if (!pd.mesh.visible) continue; pd.mat.color.lerp(pd.target, 1 - Math.exp(-dt * 12)); const g = pd.color ? 1 : 0; pd.grow = clamp(pd.grow + (g ? dt * 3.2 : -dt * 3), 0, 1); const k = smooth(pd.grow); pd.mesh.scale.set(lerp(0.15, 1, k), lerp(0.4, 1, k), lerp(0.15, 1, k)); if (!pd.color && pd.grow <= 0) pd.mesh.visible = false; }
      // ── B 段：铁皮槽 ──
      const near1 = some((p) => p.pos.z < -26 && p.pos.z > -76); gutG.rotation.z = damp(gutG.rotation.z, S.tilt ? S.tilt * -0.2 : Math.sin(t * 1.3) * 0.02, 5, dt); const lean = Math.abs(gutG.rotation.z) > 0.12 ? -Math.sign(gutG.rotation.z) : 0;
      if (near1) { const pi = S.pour === 'B' ? 1 : 0, on = !!S.pour; corkG.forEach((g, i) => { g.position.z = damp(g.position.z, S.pour === (i ? 'B' : 'Y') ? -43.6 : -44.6, 9, dt); }); st1.set(_v.set(SPOUT[pi].x, 12.1, -44.9), _w.set(0, 9.3, -46.6), on, S.pour ?? st1.c, 0.2, dt, t); if (on) st1.c = S.pour;
        const side = lean < 0 ? 0 : 1; if (lean) _v.set(lean * 4.3, 0, 0).applyAxisAngle(ZA, gutG.rotation.z).add(GUT); else _v.copy(GUT); _w.set(lean * 4.4, lean ? 1.3 : -14, -46.6); st2.set(_v, _w, on && st1.k > 0.6, S.pour ?? st1.c, 0.24, dt, t);
        if (on && st2.k > 0.7) { if (lean) { if (laneC[side] !== S.pour) { laneC[side] = S.pour; laneT[side] = 0; } laneT[side] += dt; lanes[side].forEach((pd, i) => { if (laneT[side] > 0.1 + i * 0.36) setPad(pd, S.pour); }); if (laneT[side] > 1.25) S.lanes[side] = S.pour; waste = 0; } else if ((waste += dt) > 2.2 && !S.wasted) { S.wasted = true; say('clock', '全倒地上了。地板谢谢你们。', 2.2); } if (Math.random() < dt * 9) { sfx('paintPour', GUT, { volume: 0.5 }); if (lean) fx.burst(V(lean * 4.4 + rnd(-0.8, 0.8), 1.5, -46.6 + rnd(-0.8, 0.8)), PAINT[S.pour], 3); } }
      } else st1.mesh.visible = st2.mesh.visible = false;
      // ── C 段：水帘 ──
      const off = shut[0] || shut[1]; S.water = !off; flowK = damp(flowK, off ? 0 : 1, off ? 9 : 5, dt); const near2 = some((p) => p.pos.z < -52 && p.pos.z > -112); drops.visible = near2;
      if (near2) { dropS.forEach((d, i) => { d.k += dt * (1.5 + d.l * 0.2); if (d.k > 1) d.k -= 1; const y = 11.2 - d.k * d.k * 25; if (flowK < 0.04 || (off && d.k < 0.5 * (1 - flowK))) _m.makeScale(0, 0, 0); else _m.makeScale(1, d.l * (0.6 + d.k * 1.6), 1).setPosition(d.x, y, WZ); drops.setMatrixAt(i, _m); }); drops.instanceMatrix.needsUpdate = true; if (!off && Math.random() < dt * 5) fx.ripple?.(V(rnd(-5, 5), 3.3, WZ), 0.3); if (!off && Math.random() < dt * 3) sfx('waterDrop', V(0, 5, WZ), { volume: 0.4 }); }
      wheels.forEach((g) => { g.rotation.z = damp(g.rotation.z, shut[1] ? -3 : 0, 6, dt); }); rags.forEach((g, i) => { g.position.x = damp(g.position.x, (i ? -11 : -6.4) + (shut[0] ? 0.7 : 0), 8, dt); });
      // ── 海绵滚筒 ──
      rollers.forEach((r) => { if (some((p) => Math.abs(p.pos.z - r.z) < 40)) r.h.rotation.x += dt * 2.2; });
      // ── D 段：互相铺路 ──
      helped.forEach((h, me) => { const mate = players[1 - me], side = me === 0 ? 1 : 0, on = players[me].active === h, st = stageOf(mate), z = [-107.4, -119, -135.5][st], str = me ? st4 : st3; holdT[me] = on ? holdT[me] + dt : 0; const vi = ahead(players[me]); valve[side].forEach((g, i) => { g.rotation.x = damp(g.rotation.x, on && i === vi ? (side ? 0 : -1.1) : 0, 8, dt); g.position.z = damp(g.position.z, VZ[i] + (on && i === vi && side ? 0.9 : 0), 8, dt); });
        const e = side ? 1 : -1; str.set(_v.set(e * 2.8, 10.0, SUPZ[st] + 0.75), _w.set(e * SX, [4.5, 5.5, 5.9][st], z), on, DC[side], 0.22, dt, t); if (on && holdT[me] > 0.28) { duo[side][st].forEach((pd, i) => { if (holdT[me] > 0.28 + i * 0.22) { setPad(pd, DC[side]); pd.fade = st === 2 ? 1.9 : 1.4; } }); if (Math.random() < dt * 8) sfx('paintPour', _w, { volume: 0.4 }); } });
      // ── 高潮：节拍 ──
      const nearE = some((p) => p.pos.z < -120); vat.visible = nearE; if (nearE) { vat.rotation.z += dt * (S.run ? 0.28 : 0.05); }
      discA += dt * 0.5; discG.rotation.y = discA; discCol.setPose(null, _q.setFromAxisAngle(UP, discA)); discG.visible = nearE;
      if (S.run && !S.done) {
        const fast = players.every((p) => p.pos.z < -196) || players.filter((p) => p.alive).every((p) => p.pos.z < -190); S.T = fast ? 2.3 : 2.9; S.bt += dt; const left = S.T - S.bt, tk = left < 0.95 ? Math.floor(left / 0.32) : 9;
        if (tk !== S.tk) { S.tk = tk; if (tk < 3) { sfx('tick', _v.set(0, 6, (bubu.pos.z + tietie.pos.z) / 2), { volume: 1.2, pitch: 1.2 + (2 - tk) * 0.2 }); } }
        for (const r of rows) for (const pd of r.p) { const w = left < 0.95 && !pd.gone ? Math.abs(Math.sin(left * 9.8)) : 0; pd.mat.emissive.copy(_c.set(PAINT[pd.color ?? 'W'])).multiplyScalar(w * 0.55); pd.mesh.position.y = (pd.yy ?? pd.y) + 0.045 - w * 0.05; }
        if (left <= 0) { S.bt = 0; S.s++; paintRows(); sfx('padDown', _v.set(0, 6, (bubu.pos.z + tietie.pos.z) / 2), { pitch: 1.3 }); game.shake(0.12); rows.forEach((r) => r.p.forEach((pd) => pd.mat.emissive.set('#000'))); }
        // 搅拌棒跟在后面，越近越慢
        const home = game.checkpoints[game.checkpointIndex].spawns, back = Math.max(...players.map((p, i) => (p.alive ? p.pos.z : home[i].z))), gap = S.whisk - back; S.whisk = gap < 4 ? damp(S.whisk, back + 7, 7, dt) : S.whisk - (gap > 18 ? 8 : gap > 10 ? 3.4 : 1.1) * dt; S.whisk = Math.max(S.whisk, -222);
        // 搭档已经站上中间那座岛：掉下去的人直接从岛上接着来，不用从头跑
        if (game.checkpointIndex === 5) players.forEach((p, i) => { const m = players[1 - i], ok = m.alive && m.grounded && m.pos.z < -196.6 && m.pos.z > -201.6; if (p.alive || ok) home[i].set(ok ? (i ? 1.6 : -1.6) : (i ? 2.4 : -2.4), 5.85, ok ? -198 : -149.6); });
        whisk.position.z = S.whisk; whisk.rotation.y -= dt * 3.4; if (Math.random() < dt * 10) fx.burst(V(rnd(-6, 6), 0.4, S.whisk + rnd(-6, 6)), PAINT[any()], 6);
        for (const r of rows) { const sunk = r.z > S.whisk - 5.2; r.k = clamp(r.k + (sunk ? dt * 1.6 : -dt * 2.4), 0, 1); for (const pd of r.p) { pd.gone = r.k > 0.35; const y = 5.8 - smooth(r.k) * 9; if (pd.yy !== y) { pd.yy = y; pd.mesh.position.y = y + 0.045; pd.mesh.rotation.z = r.k * (pd.side ? -0.5 : 0.5); pd.col.setPose(_v.set(pd.x, y - 0.25, pd.z)); } } }
      }
      whisk.visible = S.run && nearE; spotMix.intensity = damp(spotMix.intensity, S.run ? 2600 : 0, 2, dt);
      // 裁剪：离两人都远的就不画
      const zs = game.cut ? [game.cut.camera.position.z] : players.map((p) => p.pos.z), see = (a, b) => zs.some((z) => a > z - 74 && b < z + 22); for (const g of secs) { const [a, b] = g.userData.z; g.visible = see(a, b); } const far = game.cut ? 90 : 50; for (const g of dyn) g.visible = zs.some((z) => g.position.z > z - far && g.position.z < z + 16); for (const pd of pads) if (pd.color && pd.grow > 0) pd.mesh.visible = zs.some((z) => pd.z > z - 50 && pd.z < z + 16);
      const mz = Math.min(...players.map((p) => p.pos.z)), my = Math.max(...players.map((p) => p.pos.y)), q = 1 - Math.exp(-dt * 2.4); fill.position.x += (1.5 - fill.position.x) * q; fill.position.y += (my + 7.5 - fill.position.y) * q; fill.position.z += ((mz + Math.max(...players.map((p) => p.pos.z))) / 2 - 2 - fill.position.z) * q;
    } });
    const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), UP = V(0, 1, 0);
    function mixNow() { S.mixed = true; mixM.color.copy(lin('G')); mixG.children[1].visible = false; }

    // ═════ 检查点 ═════
    const cp = (pos, spawns, killY) => game.checkpoint({ pos, radius: 0, spawns, killY });
    cp([0, 0, 4], [[-1.6, 0.05, 0], [1.6, 0.05, 0]], -5); cp([0, 1.2, -34], [[-1.6, 1.25, -34], [1.6, 1.25, -34]], -4); cp([0, 2.6, -63], [[-2.6, 2.65, -62.6], [2.6, 2.65, -62.6]], -2.5); cp([0, 4.4, -93], [[-1.6, 4.45, -93], [1.6, 4.45, -93]], -1);
    cp([0, 5.8, -126.4], [[-SX, 5.85, -126.4], [SX, 5.85, -126.4]], 0); cp([0, 5.8, -149], [[-2.4, 5.85, -149.6], [2.4, 5.85, -149.6]], 0.2); cp([0, 5.8, -198], [[-1.6, 5.85, -198], [1.6, 5.85, -198]], 0.2);
    game.add({ update() { const c = game.checkpoints[4]; players.forEach((p, i) => { const s = paint[i] === 'B' ? -1 : paint[i] === 'Y' ? 1 : i ? 1 : -1; c.spawns[i].set(s * SX, 5.85, -126.4 + (paint[0] === paint[1] ? i * 1.2 : 0)); }); } });
    const on = (p, z0, z1) => p.alive && p.grounded && p.pos.z < z0 && p.pos.z > z1 && deck(p);
    flow.once(() => both((p) => on(p, -30, -44)), () => { flow.reach(1); say('tietie', '玻璃太滑，先刷上漆才站得住。', 2.2); say('bubu', '我拔塞子！你管它往哪边流！', 2); });
    flow.once(() => both((p) => on(p, -60.4, -74)), () => { flow.reach(2); say('bubu', '前面是绿的？咱俩谁也不是绿的。', 2.4); });
    flow.once(() => both((p) => on(p, -91, -104)), () => { flow.reach(3); say('tietie', '前面有海绵。洗干净，重新上色。', 2.2); });
    flow.once(() => both((p) => p.pos.z < -124.2 && p.pos.z > -129 && p.grounded), () => { flow.reach(4); say('tietie', '最后一段。一起按住，一起走。', 2.2); say('bubu', '谁先松手谁是小狗！', 1.6); });
    flow.once(() => both((p) => on(p, -142.4, -152)), () => { flow.reach(5); startRun(); });
    flow.once(() => both((p) => on(p, -196.6, -201.6)), () => { flow.reach(6); say('tietie', '喷头会对调颜色。记住自己是谁。', 2.2); });
    function startRun() { if (S.run) return; S.run = true; S.bt = 0; S.whisk = -136; audio.intensity(1); sfx('door', V(0, 6, -160), { pitch: 0.6 }); game.shake(0.4); say('clock', '搅拌机自己开了。它一直想要观众。', 2.4); say('bubu', '颜色一换，咱俩就换边！', 1.8); }
    flow.once(() => S.run && both((p) => on(p, -233.4, -246)), () => { S.done = true; audio.intensity(0.3); game.objective(''); players.forEach((p) => p.pose('celebrate')); sfx('trainWhistle', V(0, 8, -270));
      flow.end([{ from: [-13.4, 10.6, -233.8], to: [-12, 10, -234.4], look: [2, 7.2, -239.6], lookTo: [2.6, 7.5, -240.4], time: 3.6, say: [['bubu', '听！汽笛！那边有火车！', 1.8], ['tietie', '先擦脚。人家是新刷的漆。', 1.9]] }]); });

    // ═════ 台词、提示 ═════
    const live = (f) => () => S.phase === 'play' && !S.done && f();
    flow.once(live(() => paint[0] && paint[1]), () => { say('clock', '脚上什么色，就只站得住什么色。', 2.6); });
    flow.once(live(() => some((p) => p.pos.z < -8.5) && paint[0]), () => { say('bubu', '另一半怎么是透明的？', 1.7); say('tietie', '在我这边很结实。各走各的。', 2); });
    flow.once(live(() => S.lanes[0] && S.lanes[1]), () => say('bubu', '两条路都好了！走！', 1.6));
    flow.once(live(() => both((p) => on(p, -96.6, -104))), () => { say('bubu', '把我刷秃了！哎，盘子放反了？', 2.2); say('tietie', '你踩蓝的，我踩黄的。换换。', 2); });
    flow.once(live(() => helped.some((h, i) => players[i].active === h)), () => { say('bubu', '你的路捏在我手里哦。', 1.8); say('tietie', '你的也在我手里。公平。', 1.8); });
    flow.once(live(() => S.run && some((p) => p.pos.z < -178 && p.grounded)), () => say('bubu', '转盘！踩自己那块，挪到正中间！', 2.2));
    flow.hint(live(() => game.checkpointIndex === 0), 'clock', '两个盘子，一人踩一个。然后看脚下的颜色走。'); flow.hint(live(() => game.checkpointIndex === 1), 'clock', '铁皮的压住一边，小狐狸拔塞子。各刷一色。');
    flow.hint(live(() => game.checkpointIndex === 2 && !S.mixed), 'clock', '一黄一蓝，一起站进那个大盆。'); flow.hint(live(() => game.checkpointIndex === 2 && S.mixed), 'clock', '一个人拧住水，另一个先过。过去的再帮忙拧。');
    flow.hint(live(() => game.checkpointIndex === 3), 'clock', '按住别松，漆才不会流光。让对方先走。'); flow.hint(live(() => game.checkpointIndex === 4), 'clock', '两个人都按住，一起慢慢往前走。'); flow.hint(live(() => S.run), 'clock', '听三声嘀嗒。响完就换边。');

    function goal() {
      if (S.phase !== 'play' || S.done) return null; const i = game.checkpointIndex, P = paint, z = players.map((p) => p.pos.z);
      if (i === 0) return !P[0] || !P[1] ? (!P[0] && !P[1] ? '布布踩黄盘子，铁铁踩蓝盘子' : `${P[0] ? '铁铁' : '布布'}：去漆盘里踩一脚`) : '只踩和自己脚上一样的颜色';
      if (i === 1) { const miss = players.filter((p) => !S.lanes.includes(P[p.id])); if (!miss.length) return '两条路都刷好了，踩自己的颜色过去'; const c = P[miss[0].id] === 'B' ? '蓝' : '黄', e = !S.lanes[0] ? '左' : '右'; if (S.pour && !lean()) return '铁铁：按住一边的铁坠，把槽压歪'; return `铁铁：按住${e}边铁坠  布布：按住${c}桶塞子`; }
      if (i === 2) { if (!S.mixed) return new Set(P).size < 2 ? '一个踩黄、一个踩蓝，再一起进大盆' : '两人一起跳进大盆，站着别动'; const w = players.filter((p) => P[p.id] !== 'G' && z[p.id] > -76); if (w.length) return `${w.map((p) => p.name).join('、')}：到盆里染成绿色`; const far = z.map((v) => v < -83); if (far[0] !== far[1]) return far[0] ? '布布：按住拽紧塞布  铁铁：过水帘' : '铁铁：按住拧死阀门  布布：过水帘'; return '铁铁：按住“磁力”拧死阀门  布布：踩绿板过水帘'; }
      if (i === 3 || i === 4) { if (P[0] !== 'B' || P[1] !== 'Y') { if (z[0] > -95 || z[1] > -95) return '往前走，让海绵把脚洗干净'; return P[0] !== 'B' ? '布布：踩左边的蓝盘子' : '铁铁：踩右边的黄盘子'; } const a = stageOf(bubu), b = stageOf(tietie), ea = z[0] < -142, eb = z[1] < -142; if (ea && eb) return null; if (a === 2 && b === 2 && !ea && !eb) return '两人都按住能力键，一起慢慢往前走'.replace('能力键', '“飞针”和“磁力”'); if (eb || (!ea && b > a)) return '铁铁：按住“磁力”放蓝漆  布布：走'; return '布布：按住“飞针”放黄漆  铁铁：先走'; }
      if (i >= 5) return some((p) => p.pos.z < -200.2 && p.pos.z > -228) ? '颜色对调了！看清脚上再踩' : '踩自己的颜色，三声嘀嗒后换边'; return null;
    }
    const lean = () => Math.abs(gutG.rotation.z) > 0.12;
    let gt = 0; game.add({ update(dt) { if ((gt += dt) < 0.25) return; gt = 0; const g = goal(); if (g && g !== game.objectiveText) game.objective(g); } });

    // ═════ 收集品 7 枚 ═════
    for (const pos of [[8.2, 3.2, 6.6], [-7.6, 1.4, -21], [7.6, 1.9, -24.8], [-7.8, 4.7, -33], [6.4, 4.6, -80.6], [-7.2, 6.6, -127.6], [0, 6.8, -187.2]]) game.collect({ pos, kind: 'button' });

    // ═════ 镜头 ═════
    const H = (pos, radius, pitch, dist) => game.cameraHint({ pos, radius, pitch, dist });
    H([0, 0, -8], 9, 0.42, 9); H([0, 0.5, -21], 10, 0.5, 10); H([0, 2, -40], 9, 0.2, 11.5); H([0, 2, -53], 9, 0.44, 10.5); H([0, 3, -67], 8, 0.4, 9.5); H([0, 3.6, -81], 11, 0.36, 10.5); H([0, 5, -98], 8, 0.34, 10);
    for (const e of [-1, 1]) for (const z of [-108, -118, -127, -136]) H([e * SX, 5, z], 5.8, 0.3, 11); H([0, 6, -147], 6, 0.4, 10); for (const z of [-156, -163, -170, -177]) H([0, 6, z], 6, 0.62, 11.5); H([0, 6, DISC.z], 10, 0.7, 13); H([0, 6, -199], 4.4, 0.5, 11); for (const z of [-205, -212, -219, -226]) H([0, 6, z], 6, 0.62, 11.5); H([0, 6, -237], 8, 0.34, 9.5);

    // ═════ 开场 ═════
    flow.start([
      { from: [11, 9, 13], to: [8, 7, 9], look: [0, 1, -14], lookTo: [0, 1.4, -26], time: 3.4, say: ['bubu', '哇，谁把漆全打翻了？', 1.8] },
      { from: [3.4, 1.7, -6.6], to: [2.2, 1.5, -5.2], look: [0, 0.8, 0], time: 3.4, say: ['tietie', '不是我。我昨天刚做的保养。', 2.4] },
    ], () => { S.phase = 'play'; });
    game.objective('布布踩黄盘子，铁铁踩蓝盘子');

    // ═════ 调试 ═════
    const solve = {
      dye(a = 'Y', b = 'B') { setPaint(bubu, a, true); setPaint(tietie, b, true); }, lanes() { lanes[0].forEach((p) => setPad(p, 'Y', true)); lanes[1].forEach((p) => setPad(p, 'B', true)); S.lanes = ['Y', 'B']; laneC[0] = 'Y'; laneC[1] = 'B'; }, mix() { mixNow(); }, swap() { solve.dye('B', 'Y'); }, run() { startRun(); },
    };
    game.x1b = { S, solve, paint, pads, rows, setPaint, setPad, discAt, get discA() { return discA; }, lanes, duo, helped, goto(i) { S.phase = 'play'; if (i > 0) solve.dye(); if (i > 1) solve.lanes(); if (i > 2) { solve.mix(); solve.dye('G', 'G'); } if (i > 3) solve.swap(); if (i > 5) solve.run(); game.warp(i); } };
  },
};
