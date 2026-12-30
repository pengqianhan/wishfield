// 第三章 · 嘘：潜行。声音会吵醒哨兵；一人喊一人溜、偷手电绊线、压住会响的地板、合钻纸箱、最后狂奔关门。
// 逻辑全部在 update 里推进（没有异步等待），被抓只退回最近的检查点。
import * as THREE from 'three';
import { createFlow } from './x-kit.js';
import { createSet, NIGHT, G, V, clamp, lerp, damp, smoothstep, ease, turnTo, flat, rnd, reseed, pick, PI, TAU, GUARD_SVG } from './x3a-set.js';
import { createArmy } from './x3a-army.js';

const QUIET = 4.6; // 低于这个速度就没声音（跑满是 6.5）
const Z = { door: -24, wall: -45, s2: -58, gate: -91, s3: -92, lane: [-97, -114], s4: -120, box: -125, boxEnd: -161, run: -168, shutter: -205, bridge: [-222, -231], last: -252 };

function build(game) {
  reseed(31);
  const { scene, players, audio, fx, world } = game, [bubu, tie] = players, flow = createFlow(game), set = createSet(game, { tint: { floorWood: ['woodLight', 0x93a2d2], wallWood: ['woodLight', 0x6f80bc], beamWood: ['woodLight', 0x5f6ea2] } }), { D } = set;
  game.stage.setMood({ ...NIGHT, background: 0x081024, hemi: [0x86a4ee, 0x2a2a44, 0.9], fog: [0x0c1834, 26, 96] });
  game.setPath([[0, 0, 6], [0, 0, -24], [0, 0, -60], [0, 0, -120], [0, 0, -200], [0, 0, -262]]);
  game.cameraHint({ pos: [0, 0, -120], radius: 600, pitch: 0.47, dist: 8.6 });
  game.speaker('guard', { name: '夹子兵', svg: GUARD_SVG, voice: 'clock', pitch: 1.7 });
  const army = createArmy(game, set, 16);
  const sfx = (n, pos, volume = 1, pitch = 1) => audio.sfx(n, { pos, volume, pitch }), say = game.say, W = V();
  const FX = (n, ...a) => fx[n]?.(...a);

  const S = { t: 0, door: 0, latch: 0, rope: 0, lock: 0, s1: false, downs: 0, gate: 0, carpet: 0, carpetOn: false, half: false, boxed: false, inBox: [false, false], run: false, shut: 0, bridge: 0, last: 0, done: false, caught: 0, said: {}, bx: 0, bz: Z.box, bv: V(), sus: 0, mark: 0, cat: 0, lit: false };
  const once = (k, fn) => { if (S.said[k]) return false; S.said[k] = true; fn(); return true; };
  const line = (k, who, text, s = 2.4) => once(k, () => say(who, text, s));

  const cps = [[0, 2.4], [0, -32.2], [0, -60.5], [0, -95.4], [0, -121.8], [0, -169]].map(([x, z]) => game.checkpoint({ pos: [x, 0, z], radius: 0, spawns: [[x - 1.3, 0.05, z], [x + 1.3, 0.05, z]], killY: -9 }));
  void cps;

  // ==================== 布景 ====================
  const quietBox = (b, x, z, w, d, mat = 'rug', tint = 2.3) => { b.add(mat, G.box(w, 0.1, d, 0.04), [x, 0.04, z], [0, 0, 0], 1, { uv: 0.35, tint }); for (const s of [-1, 1]) { b.add('khaki', new THREE.BoxGeometry(w * 0.94, 0.02, 0.12), [x, 0.1, z + s * (d / 2 - 0.35)]); for (let i = 0; i < w * 3; i++) b.add('khaki', new THREE.BoxGeometry(0.06, 0.04, 0.36), [x - w / 2 + 0.17 + i / 3, 0.03, z + s * (d / 2 + 0.15)], [0, rnd(-0.2, 0.2), 0], 1, { uv: 0 }); } return world.addBox({ pos: [x, 0.03, z], size: [w, 0.12, d], data: { surface: 'paper', quiet: true } }); };
  const hides = [];
  const hideBox = (b, x, z, tint = 0.9) => { // 侧放的鞋盒：口朝着玩家来的方向，哨兵在另一边看不进来
    const w = 3.6, h = 2.7, d = 2.8, T = 0.12;
    b.box('cardboard', [w, h, T], [x, h / 2, z - d / 2], undefined, { tint, r: 0.03 }); for (const s of [-1, 1]) b.box('cardboard', [T, h, d], [x + s * w / 2, h / 2, z], undefined, { tint: tint * 0.9, r: 0.03, noCam: true });
    b.box('cardboard', [w, T, d], [x, h, z], undefined, { tint, r: 0.03, noCam: true }); b.add('cardboard', G.box(w, 0.08, 1.1, 0.03), [x, h + 0.36, z + d / 2 + 0.4], [-0.72, 0, 0], 1, { tint: tint * 1.05 });
    b.add('cloth', G.box(w - 0.3, 0.08, d - 0.2, 0.03), [x, 0.05, z], [0, 0, 0], 1, { tint: 1.1 }); world.addBox({ pos: [x, 0.04, z], size: [w - 0.3, 0.1, d - 0.2], data: { surface: 'paper', quiet: true } });
    b.add('paper', new THREE.PlaneGeometry(1.5, 0.8), [x, 1.6, z - d / 2 + 0.08], [0, 0, 0.05], 1, { uv: 0 });
    hides.push({ x, z, hx: w / 2, hz: d / 2 + 0.25 });
  };
  const fence = (b, z, gap = 2.6, h = 3.7, seed0 = 1) => { // 书和木箱排成的墙，中间留口
    reseed(seed0 * 97 + 5); for (const s of [-1, 1]) for (let x = gap; x < 14.6;) { const w = rnd(0.9, 1.7), H = h + rnd(0, 1.5), k = rnd(); if (k < 0.75) { b.add(pick(['paintRed', 'paintTeal', 'leather', 'cloth', 'cardboard']), G.box(w - 0.06, H, 2.3, 0.14), [s * (x + w / 2), H / 2, z], [0, 0, 0], 1, { tint: rnd(0.45, 0.8) }); for (const y of [0.16, 0.82]) b.add('brass', G.box(w - 0.02, 0.1, 2.32, 0.03), [s * (x + w / 2), H * y, z], [0, 0, 0], 1, { uv: 0 }); x += w; } else { D.crate(b, s * (x + 1), 0, z, 2, H * 0.72, 2.2, 0, { solid: false }); D.can(b, s * (x + 1), H * 0.72, z, 0.6, 1.3, 'canRust', { solid: false }); x += 2; } }
    for (const s of [-1, 1]) world.addBox({ pos: [s * (gap + 7), 2.6, z], size: [14, 7, 2.2], data: { surface: 'paper' } });
  };
  const lampPost = (b, x, z, h = 5) => { b.add('steelDark', G.cyl(0.12, 0.2, h, 10), [x, h / 2, z]).add('brass', G.lathe([[0.1, 0.7], [0.2, 0.6], [0.75, 0.1], [0.8, 0], [0.7, 0]], 20), [x, h - 0.2, z]); bulbs.push([x, h - 0.15, z]); };
  const bulbs = [];

  // 0：洞口与禁闭笼
  let b = set.sec(16, -26); set.shell(b, 16, -26); set.gable(b, 15.6);
  b.add('brass', G.tor(2.1, 0.22, 10, 40), [0, 0.1, 4.6], [PI / 2, 0, 0]).add('walnut', G.lathe([[2.0, 0], [2.6, 0], [2.7, 0.18], [2.3, 0.3], [2.0, 0.2]], 40), [0, 0, 4.6]); // 座钟顶上的圆口
  b.add('rubber', new THREE.CircleGeometry(2.05, 32), [0, 0.02, 4.6], [-PI / 2, 0, 0], 1, { uv: 0, tint: 0.15 }); b.add('brass', G.gear(1.5, 0.14, 16, 0.3), [0, 0.05, 4.6], [PI / 2, 0, 0]);
  world.addCylinder({ pos: [0, 0.08, 4.6], radius: 2.6, height: 0.3, data: { surface: 'wood' } });
  quietBox(b, 0, -2.4, 4.4, 7.5); quietBox(b, -1.2, -17.6, 4.4, 5.6, 'rug', 2.3);
  D.clutter(b, -1, 12, -22, {}); D.clutter(b, 1, 12, -7, {}); D.clutter(b, 1, -18, -22.6, {});
  D.crate(b, -7.4, 0, -8.5, 3, 1.5, 3, 0.1); D.crate(b, -8.6, 0, -12, 2.6, 2.7, 2.8, -0.1); quietBox(b, -4.4, -11.6, 2.6, 2.6, 'rug', 2.3);
  const CAGE = V(6.4, 0, -13); // 鸟笼
  b.add('brass', G.cyl(2.5, 2.6, 0.3, 36), [CAGE.x, 0.15, CAGE.z]); for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU, c = Math.cos(a), s = Math.sin(a); b.add('brass', G.tube([[c * 2.4, 0.3, s * 2.4], [c * 2.4, 2.6, s * 2.4], [c * 1.9, 3.7, s * 1.9], [c * 0.7, 4.4, s * 0.7], [0, 4.5, 0]], 0.045, 18, 5), [CAGE.x, 0, CAGE.z], [0, 0, 0], 1, { uv: 0 }); }
  for (const y of [1.4, 2.6]) b.add('brass', G.tor(2.4, 0.06, 6, 40), [CAGE.x, y, CAGE.z], [PI / 2, 0, 0], 1, { uv: 0 }); b.add('brass', G.tor(0.3, 0.07, 8, 18), [CAGE.x, 4.85, CAGE.z]);
  world.addCylinder({ pos: [CAGE.x, 2.2, CAGE.z], radius: 2.6, height: 4.6, data: { surface: 'metal', noRay: true } });
  const sign = (text, w, h, pos, rot, size = 92, ink = '#3a1712', bg = '#e6d6b2') => { const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 512, c.height); g.strokeStyle = ink; g.lineWidth = 7; g.strokeRect(14, 14, 484, c.height - 28); g.fillStyle = ink; g.font = `900 ${size}px "Songti SC", serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; text.split('\n').forEach((t, i, a) => g.fillText(t, 256, c.height / 2 + (i - (a.length - 1) / 2) * size * 1.12)); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.DoubleSide })); m.position.set(...pos); m.rotation.set(...rot); m.receiveShadow = true; b.g.add(m); return m; };
  sign('禁闭\n上班睡觉', 2.2, 1.5, [CAGE.x - 0.6, 1.25, CAGE.z + 2.75], [0.05, -0.15, 0.04]); lampPost(b, 3.4, -20.6);
  fence(b, Z.door, 2.7, 3.7, 1); sign('将军有令\n保持安静', 3, 1.7, [5.2, 3.1, Z.door + 1.28], [0, 0, -0.02], 100);
  b.add('beamWood', G.box(6.6, 0.7, 1.4, 0.1), [0, 3.75, Z.door], [0, 0, 0], 1, { tint: 1 }); for (const s of [-1, 1]) b.add('beamWood', G.box(0.6, 3.6, 1.3, 0.1), [s * 2.9, 1.8, Z.door]);
  // 罐头电话：对着喊会有人接
  D.can(b, -6.6, 0, -2.2, 0.75, 1.1, 'tin'); b.add('steelDark', G.tube([[0, 0.6, 0], [-1.6, 0.3, -0.6], [-3, 1.4, -0.4], [-5.2, 2.6, 0]], 0.03, 30, 5), [-6.6, 0.3, -2.2]); const PHONE = V(-6.6, 0.6, -2.2); sign('喂', 0.7, 0.7, [-6.6, 0.55, -1.42], [0, 0, 0], 300);
  b.done();
  const leaves = [-1, 1].map((s) => { const g = set.parts((q) => { q.add('trapWood', G.box(2.56, 3.3, 0.24, 0.05), [-s * 1.28, 1.7, 0], [0, 0, 0], 1, { tint: 0.8 }); for (const y of [0.6, 2.8]) q.add('rust', G.box(2.3, 0.26, 0.32, 0.04), [-s * 1.2, y, 0]); q.add('brass', G.tor(0.2, 0.05, 6, 16), [-s * 2.25, 1.8, 0.2]); }); g.position.set(s * 2.6, 0, Z.door + 0.2); return { g, s }; });
  const doorCol = world.addBox({ pos: [0, 1.7, Z.door + 0.2], size: [5.2, 3.6, 0.5], data: { surface: 'wood' } });
  const latch = set.parts((q) => q.add('steelDark', G.box(4.2, 0.3, 0.26, 0.05), [0, 0, 0]).add('paintRed', G.box(0.5, 0.42, 0.34, 0.05), [-1.6, 0, 0.02])); latch.position.set(0, 1.5, Z.door + 0.65);
  const bellRope = set.parts((q) => q.add('brass', G.lathe([[0, 0.5], [0.1, 0.48], [0.18, 0.3], [0.26, 0.08], [0.34, 0], [0.26, 0]], 18)).add('steelDark', G.sph(0.07, 8, 6), [0, -0.03, 0])); bellRope.position.set(CAGE.x - 0.9, 3.1, CAGE.z);
  const ropeRing = set.parts((q) => q.add('brass', G.tor(0.26, 0.07, 8, 20), [0, 0, 0]).add('rug', G.cyl(0.05, 0.05, 1.4, 8), [0, 0.9, 0]).add('rug', G.sph(0.16, 10, 8), [0, -0.3, 0])); ropeRing.position.set(1.9, 2.2, Z.door + 0.9);

  // 1：一个喊、一个溜
  b = set.sec(-26, -58); set.shell(b, -26, -58); D.clutter(b, -1, -27, -43); D.clutter(b, 1, -27, -43); D.clutter(b, -1, -47, -56); D.clutter(b, 1, -47, -56);
  hideBox(b, -7.4, -36.4); hideBox(b, 7.4, -36.4, 0.75); hideBox(b, -7.2, -52.5, 0.75); hideBox(b, 7.2, -52.5);
  D.crate(b, -3, 0, -35.2, 2.8, 1.7, 1.8, 0.06); D.crate(b, 3.1, 0, -35.5, 2.6, 1.7, 1.8, -0.05); quietBox(b, 0, -30.6, 7, 6); fence(b, Z.wall, 2.1, 3.8, 2); lampPost(b, 3.2, -43.2, 4.6); lampPost(b, -9.6, -31, 5);
  sign('此路不通\n有事也别喊', 2.4, 1.6, [-3.9, 2.2, Z.wall + 1.28], [0, 0, 0.03], 84); b.done();

  // 2：偷手电、绊线
  b = set.sec(-58, -92); set.shell(b, -58, -92); D.clutter(b, -1, -59, -90, { x: 12.6 }); D.clutter(b, 1, -59, -90, { x: 12.6 }); quietBox(b, 0, -60.4, 7, 3.4);
  for (const [x, z, w, h, d, r] of [[-5.4, -64.6, 3, 1.7, 1.6, 0.05], [5.2, -64.8, 3.2, 1.7, 1.6, -0.04], [-6.4, -75.6, 3.4, 1.7, 1.7, 0.03], [0.4, -76, 3.2, 1.7, 1.6, 0], [7, -75.4, 2.8, 1.7, 1.7, -0.06], [-3.2, -86.6, 2.6, 1.7, 1.6, 0.1], [4.6, -86.8, 2.6, 1.7, 1.6, 0]]) D.crate(b, x, 0, z, w, h, d, r);
  D.can(b, 9, 0, -70.2, 0.8, 1.6, 'paintTeal'); for (const z of [-69, -81]) for (let i = -4; i <= 4; i++) if (i) b.add('paper', new THREE.CircleGeometry(0.16, 10), [i * 2, 0.015, z], [-PI / 2, 0, 0], 1, { uv: 0, tint: 0.55 }); // 巡逻踩出来的脚印
  fence(b, Z.gate, 2.7, 3.7, 3); lampPost(b, -3.6, -88.4); b.done();
  const boomBar = () => set.parts((q) => { q.add('trapWood', G.box(6.2, 0.36, 0.3, 0.05), [3.1, 0, 0], [0, 0, 0], 1, { tint: 1 }); for (let i = 0; i < 5; i++) q.add('paintRed', G.box(0.6, 0.38, 0.32, 0.05), [0.8 + i * 1.2, 0, 0]); q.add('steelDark', G.box(1.1, 0.8, 0.7, 0.1), [-0.5, 0, 0]); for (let i = 0; i < 6; i++) q.add('steelDark', G.cyl(0.05, 0.05, 1.2, 8), [0.7 + i * 1, -0.6, 0]); }), boom = boomBar(); boom.position.set(-3.0, 1.5, Z.gate + 1.5);
  const boomCol = world.addBox({ pos: [0, 1.7, Z.gate + 0.6], size: [5.4, 3.6, 0.7], data: { surface: 'metal' } });
  const lampMs = [0, 1].map((i) => { const m = new THREE.Mesh(G.sph(0.26, 16, 12), new THREE.MeshStandardMaterial({ color: 0x301008, emissive: 0xff3a18, emissiveIntensity: 2.4, roughness: 0.3 })); m.position.set(i ? 3.5 : -3.5, 4.2, Z.gate + 1.4); b.g.add(m); return m; });

  // 3：营房
  b = set.sec(-92, -120); set.shell(b, -92, -120); quietBox(b, 0, -94.4, 8.6, 4.4); quietBox(b, 0, -105.5, 7.6, 2); quietBox(b, 0, -117, 8.6, 5.4);
  const boards = []; for (let z = Z.lane[0], i = 0; z > Z.lane[1] + 0.1; z -= 1.06, i++) { if (z < -104.4 && z > -106.6) continue; b.add('trapWood', G.box(8.1, 0.16, 0.98, 0.04), [0, 0.1, z - 0.53], [rnd(-0.02, 0.02), rnd(-0.012, 0.012), rnd(-0.008, 0.008)], 1, { tint: rnd(0.5, 0.72) }); for (const s of [-1, 1]) for (const q of [0, 0.22]) b.add('steelDark', G.cyl(0.08, 0.08, 0.06, 8), [s * (3.7 - q), 0.2, z - 0.53], [0, 0, 0], 1, { uv: 0 }); }
  for (const [z0, z1] of [[Z.lane[0], -104.5], [-106.5, Z.lane[1]]]) boards.push(world.addBox({ pos: [0, 0.09, (z0 + z1) / 2], size: [8.1, 0.18, z0 - z1], data: { surface: 'wood', creak: true } }));
  const beds = []; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { // 火柴盒双层床
    const x = s * 7.6, z = -98.4 - i * 6; b.box('cardboard', [4.4, 0.9, 3.4], [x, 0.45, z], undefined, { tint: 0.8, r: 0.05 }); b.add('paintRed', G.box(4.44, 0.5, 3.44, 0.05), [x, 0.45, z], [0, 0, 0], 1, { tint: 0.8 }); b.add('cloth', G.box(3.9, 0.3, 2.9, 0.12), [x, 0.98, z], [0, 0, 0], 1, { tint: 1.1 }); b.add('paper', G.box(0.9, 0.36, 2.2, 0.14), [x + s * 1.5, 1.2, z], [0, 0, 0], 1, { tint: 1 });
    for (const q of [-1, 1]) for (const w of [-1, 1]) b.add('trapWood', G.cyl(0.13, 0.13, 3.6, 8), [x + q * 2.05, 1.8, z + w * 1.55]).add('paintRed', G.sph(0.24, 10, 8), [x + q * 2.05, 3.7, z + w * 1.55]); b.add('cardboard', G.box(4.3, 0.2, 3.3, 0.05), [x, 3.0, z], [0, 0, 0], 1, { tint: 0.7 }); b.add('khaki', G.box(3.6, 0.24, 2.7, 0.1), [x, 3.2, z], [0, 0, 0], 1, { tint: 0.8 }); beds.push([x, 1.12, z, s]);
    world.addBox({ pos: [x, 1.9, z], size: [4.5, 3.8, 3.5], data: { surface: 'paper', noRay: true } });
  }
  for (const s of [-1, 1]) b.col([1, 6, 26], [s * 5, 3, -106], undefined, { noRay: true, noCam: true }); fence(b, -119.6, 2.7, 3.7, 4); sign('营房\n二十只夹子 一起打呼', 3.4, 1.5, [5.4, 2.6, -118.38], [0, 0, 0.02], 52); b.done();
  const nailM = [0, 1].map(() => new THREE.MeshStandardMaterial({ color: 0x50545c, emissive: 0x3fd0c0, emissiveIntensity: 0, metalness: 0.8, roughness: 0.4 }));
  const plates = [[-4.15, -100.8], [4.15, -110.2]].map(([x, z], i) => { const g = set.parts((q) => { q.add(nailM[i], G.box(0.7, 0.24, 6.4, 0.06), [0, 0.3, 0]); for (let k = 0; k < 6; k++) q.add(nailM[i], G.cyl(0.2, 0.2, 0.16, 12), [0, 0.46, -2.7 + k * 1.08]); q.add('paintRed', G.box(0.9, 0.9, 0.9, 0.12), [0, 0.6, 3.4]).add('steel', G.tor(0.32, 0.1, 8, 18, PI), [0, 1.05, 3.4]); }); g.position.set(x, 0, z); return g; });
  // 地毯卷
  const roll = set.parts((q) => q.add('rug', G.cyl(0.85, 0.85, 4.2, 26), [0, 0, 0], [0, 0, PI / 2], 1, { uv: 0.35, tint: 2.3 }).add('khaki', G.tor(0.6, 0.07, 6, 24), [2.11, 0, 0], [0, PI / 2, 0]).add('khaki', G.tor(0.3, 0.07, 6, 20), [2.11, 0, 0], [0, PI / 2, 0])); roll.position.set(0, 0.95, -115.4);
  const carpet = set.parts((q) => q.add('rug', G.box(4, 0.08, 20, 0.03), [0, 0, 10], [0, 0, 0], 1, { uv: 0.35, tint: 2.3 }).add('khaki', G.box(0.14, 0.09, 20, 0.02), [-1.7, 0.01, 10]).add('khaki', G.box(0.14, 0.09, 20, 0.02), [1.7, 0.01, 10])); carpet.position.set(0, 0.23, -115.4); carpet.visible = false; carpet.scale.z = 0.001;
  const carpetCol = world.addBox({ pos: [0, 0.2, -105.4], size: [4, 0.14, 20], data: { surface: 'paper', quiet: true } }); carpetCol.enabled = false;

  // 4：探照灯广场
  b = set.sec(-120, -168); set.shell(b, -120, -168); D.clutter(b, -1, -122, -165, { x: 13 }); D.clutter(b, 1, -122, -165, { x: 13 });
  const blocks = [[-5.4, -133.5, 5, 2], [4.6, -138, 6, 2], [-7.6, -146.4, 4, 2.2], [6.6, -150, 4.6, 2], [-1.6, -154.6, 5.4, 2]]; // 纸箱要绕开的木箱
  for (const [x, z, w, d] of blocks) D.crate(b, x, 0, z, w, 1.5, d, 0); fence(b, -166.6, 3.2, 3.8, 5); quietBox(b, 0, -122, 7, 3.4);
  for (const z of [-137, -149]) b.add('paper', new THREE.PlaneGeometry(4, 0.3), [0, 0.02, z], [-PI / 2, 0, 0], 1, { uv: 0, tint: 0.7 });
  b.done();
  // 探照灯：台灯头改的
  const tower = set.parts((q) => { q.add('steelDark', G.cyl(0.2, 0.3, 9, 12), [0, 4.5, 0]); for (let i = 0; i < 5; i++) q.add('steelDark', G.tor(0.34, 0.05, 6, 18), [0, 1 + i * 1.7, 0], [PI / 2, 0, 0]); }); tower.position.set(-6.6, 2.4, -167.2);
  const lampHead = set.parts((q) => q.add('olive', G.lathe([[0.2, -0.9], [0.7, -0.8], [0.9, -0.2], [1.5, 0.9], [1.6, 1.0], [1.45, 1.0]], 30), [0, 0, 0], [PI / 2, 0, 0]).add(new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 6, 3.4) }), new THREE.CircleGeometry(1.2, 28), [0, 0, 0.75], [0, 0, 0], 1, { uv: 0 })); lampHead.position.set(-6.6, 11.8, -166.4);
  const beam = fx.lightCone(), spotL = game.stage.addLight({ type: 'spot', pos: [-6.6, 11.8, -166], target: [0, 0, -140], color: 0xffd890, intensity: 0, distance: 70, angle: 0.13 });
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { uR: { value: 0 }, uA: { value: 0 } }, vertexShader: 'varying vec2 vP; void main(){ vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 vP; uniform float uR,uA; void main(){ float r=length(vP); vec3 c=mix(vec3(1.,.78,.34),vec3(1.8,.2,.08),uR); gl_FragColor=vec4(c*(smoothstep(1.,.8,r)*.42+smoothstep(.06,0.,abs(r-.95))*.9)*uA,1.); }' })); pool.scale.set(3.6, 1, 3.6); pool.renderOrder = 3; scene.add(pool);
  // 纸箱
  const box = set.parts((q) => { const w = 3, h = 1.9, d = 2.2, t = 0.09; for (const s of [-1, 1]) { q.add('cardboard', G.box(w, h, t, 0.02), [0, h / 2, s * d / 2], [0, 0, 0], 1, { tint: 1 }).add('cardboard', G.box(t, h, d, 0.02), [s * w / 2, h / 2, 0], [0, 0, 0], 1, { tint: 0.88 }); q.add('cardboard', G.box(w * 0.98, t, d * 0.5, 0.02), [0, h + 0.02, s * d * 0.25], [s * 0.05, 0, 0], 1, { tint: 1.05 }); } q.add('paper', G.box(w * 1.01, 0.02, 0.44, 0.005), [0, h + 0.07, 0], [0, 0, 0], 1, { tint: 0.8 });
    for (const x of [-0.68, 0.68]) for (const e of [-0.17, 0.17]) q.add('rubber', new THREE.CircleGeometry(0.1, 14), [x + e, 1.12, d / 2 + 0.06], [0, 0, 0], 1, { uv: 0, tint: 0.2 }).add('rubber', new THREE.CircleGeometry(0.1, 14), [x + e, 1.12, -d / 2 - 0.06], [0, PI, 0], 1, { uv: 0, tint: 0.2 }); }); box.position.set(0, 0, Z.box);
  { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); g.fillStyle = 'rgba(58,23,18,.85)'; g.font = '900 96px "Songti SC", serif'; g.textAlign = 'center'; g.fillText('普通的箱子', 256, 130); g.font = '900 46px "Songti SC", serif'; g.fillText('真的 只是箱子', 256, 205); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.95), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.set(0, 0.52, s * 1.16); if (s < 0) m.rotation.y = PI; box.add(m); } }
  const boxCol = world.addBox({ pos: [0, 0.95, Z.box], size: [3.1, 1.9, 2.3], moving: true, data: { surface: 'paper', noCam: true, noRay: true } });

  // 营房和广场出口的栏杆：抖开地毯、开始狂奔后才抬起来，免得走过头，后面的机关都用不了
  const bars = [[-118.3, 1, () => S.carpetOn], [-165.3, 1.15, () => S.run]].map(([z, k, open]) => { const g = boomBar(); g.scale.x = k; g.position.set(-3 * k, 1.5, z); return { g, z, open, a: 0, col: world.addBox({ pos: [0, 7, z], size: [30, 14, 0.6], data: { surface: 'metal', noCam: true, noRay: true } }) }; });

  // 5：狂奔走廊
  b = set.sec(-168, -222, 80); set.shell(b, -168, -222, { hw: 9 }); b.box('walnut', [18, 1.35, 1.4], [0, 0.67, -181], undefined, { tint: 0.95 }); b.add('paintRed', G.box(18, 0.24, 1.46, 0.05), [0, 1.36, -181], [0, 0, 0], 1, { tint: 1.1 });
  D.crate(b, -5.6, 0, -190, 5.4, 1.6, 1.6); D.crate(b, 5.6, 0, -194, 5.4, 1.6, 1.6); D.clutter(b, -1, -170, -178, { x: 7.6 }); D.clutter(b, 1, -171, -179, { x: 7.6 }); D.clutter(b, 1, -184, -190, { x: 7.8 }); D.clutter(b, -1, -194, -202, { x: 7.8 }); fence(b, Z.shutter, 2.9, 4, 6); D.clutter(b, -1, -208, -219, { x: 7.8 }); D.clutter(b, 1, -208, -219, { x: 7.8 });
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.add('steelDark', G.box(0.16, 3.4, 0.16, 0.03), [s * 8.6, 6.5, -172 - i * 8]); b.done();
  b = set.sec(-222, -266, 80); set.shell(b, -222, -266, { hw: 9, floor: false }); { const f = set.sec(); scene.remove(f.g); b.g.add(f.g); set.shell(f, -231, -266, { hw: 9, roof: false, wallH: 0.6 }); f.done(); }
  b.box('beamWood', [18, 4, 0.8], [0, -2.1, -221.8], undefined, { tint: 0.5 }); b.box('beamWood', [18, 4, 0.8], [0, -2.1, -231.2], undefined, { tint: 0.5 }); b.add('scrap', new THREE.BoxGeometry(18, 0.6, 9), [0, -6, -226.5]); for (let i = 0; i < 26; i++) b.add(pick(['brass', 'steelDark', 'scrap']), G.gear(rnd(0.5, 1.2), 0.2, 10, 0.3, true), [rnd(-8, 8), -5.5, -222.5 - rnd(0, 8)], [rnd(0, 3), rnd(0, 3), 0]);
  D.clutter(b, -1, -233, -248, { x: 7.8 }); D.clutter(b, 1, -233, -248, { x: 7.8 }); fence(b, Z.last - 1, 2.9, 4, 7); b.add('beamWood', G.box(7, 0.8, 1.5, 0.1), [0, 4.1, Z.last - 1]); for (const s of [-1, 1]) b.add('beamWood', G.box(0.7, 4, 1.5, 0.1), [s * 3.1, 2, Z.last - 1]); b.done();
  const shutter = set.parts((q) => { for (let i = 0; i < 7; i++) q.add('steel', G.box(5.8, 0.5, 0.18, 0.06), [0, 0.3 + i * 0.52, 0], [0.1, 0, 0], 1, { tint: 0.8 }); q.add('paintRed', G.box(5.9, 0.3, 0.3, 0.05), [0, 0.12, 0]); }); shutter.position.set(0, 0, Z.shutter); const shutCol = world.addBox({ pos: [0, 2, Z.shutter], size: [5.8, 4, 0.5], moving: true, data: { surface: 'metal' } });
  const weight = set.parts((q) => q.add('steelDark', G.box(1.3, 1.3, 1.1, 0.12)).add('paintYellow', G.box(1.34, 0.3, 1.14, 0.05)).add('steel', G.cyl(0.05, 0.05, 6, 8), [0, 3.4, 0])); weight.position.set(4.1, 1.1, Z.shutter + 1.8);
  const stackOf = (x, z, mat) => { const items = []; for (let r = 0; r < 4; r++) for (let i = 0; i < 4 - r; i++) { const g = set.parts((q) => D.can(q, 0, -0.55, 0, 0.55, 1.1, mat, { solid: false })); g.position.set(x, 0.55 + r * 1.12, z + (i - (3 - r) / 2) * 1.16); items.push({ g, home: g.position.clone(), v: V(), live: false }); } return items; };
  const cansA = stackOf(-6.4, Z.shutter + 5.6, 'paintYellow'), cansB = stackOf(6.4, -217.5, 'canRust');
  const plank = set.parts((q) => { for (let i = 0; i < 4; i++) q.add('trapWood', G.box(1.36, 0.3, 9.8, 0.06), [-2.1 + i * 1.4, 0, -4.9], [0, 0, 0], 1, { tint: rnd(0.7, 0.95) }); for (const z of [-1, -4.9, -8.8]) q.add('rust', G.box(5.8, 0.12, 0.5, 0.04), [0, 0.18, z]); q.add('brass', G.tor(0.36, 0.09, 8, 20), [0, 0.5, -9]); }); plank.position.set(0, -0.16, Z.bridge[0] + 0.2); const plankCol = world.addBox({ pos: [0, -0.16, -226.5], size: [5.7, 0.32, 10], data: { surface: 'wood' } }); plankCol.enabled = false;
  const lastL = [-1, 1].map((s) => { const g = set.parts((q) => { q.add('trapWood', G.box(2.8, 3.7, 0.4, 0.06), [-s * 1.4, 1.9, 0], [0, 0, 0], 1, { tint: 0.75 }); for (const y of [0.7, 3]) q.add('rust', G.box(2.6, 0.34, 0.5, 0.05), [-s * 1.35, y, 0]); q.add('brass', G.tor(0.28, 0.08, 8, 18), [-s * 2.3, 1.9, -0.3]); }); g.position.set(s * 2.8, 0, Z.last); g.rotation.y = s * 1.75; return { g, s }; });
  const lastCol = world.addBox({ pos: [0, 2, Z.last], size: [5.7, 4, 0.7], data: { surface: 'wood' } }); lastCol.enabled = false;
  const pulls = [-1, 1].map((s) => { const g = set.parts((q) => { q.add('steelDark', G.cyl(0.16, 0.22, 2.6, 12), [0, 1.3, 0]).add('steelDark', G.cyl(0.6, 0.66, 0.2, 18), [0, 0.1, 0]); if (s < 0) q.add('brass', G.tor(0.34, 0.09, 8, 22), [0, 1.7, 0.3]).add('rug', G.sph(0.16, 10, 8), [0, 1.25, 0.32]); else q.add('paintRed', G.box(0.9, 0.7, 0.5, 0.1), [0, 1.7, 0.25]).add('steel', G.tor(0.3, 0.1, 8, 18, PI), [0, 2.05, 0.25]); }); g.position.set(s * 3.2, 0, Z.last - 6.9); return g; }); // 关门的拉绳和配重
  // 门后：远处一台弹珠台的轮廓
  const neon = [new THREE.MeshBasicMaterial({ color: new THREE.Color(0.02, 0.02, 0.03) }), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.02, 0.02, 0.03) })];
  { const g = set.parts((q) => { q.add('walnut', G.box(11, 3.2, 2, 0.2), [0, 1.6, 0], [0, 0, 0], 1, { tint: 0.7 }).add('steelDark', G.box(11.4, 0.4, 2.3, 0.1), [0, 3.3, 0]); q.add(neon[0], G.tor(1.8, 0.09, 8, 40), [-2.6, 5.6, 0]).add(neon[1], G.tor(1.2, 0.09, 8, 40), [1.4, 6.3, 0]).add(neon[0], G.box(9.6, 0.14, 0.14, 0.05), [0, 3.7, 0.9]).add(neon[1], G.tor(0.8, 0.09, 8, 30), [3.6, 4.9, 0]); }, {}); g.position.set(0, 0, -264); }
  const neonL = game.stage.addLight({ type: 'point', pos: [0, 5, -260], color: 0xff4a6a, intensity: 0, distance: 26 });

  // 灯泡、浮尘、月光
  const bulbM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 12, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.2, 1.4) }), bulbs.length); bulbs.forEach((p, i) => bulbM.setMatrixAt(i, new THREE.Matrix4().makeTranslation(...p))); scene.add(bulbM);
  const lampL = [0, 1].map(() => game.stage.addLight({ type: 'point', pos: [0, 4, 0], color: 0xffb060, intensity: 0, distance: 15 }));
  for (const [z, s] of [[-6, 1], [-14, -1], [-35, 1], [-52, -1], [-70, 1], [-84, -1], [-103, 1], [-111, -1], [-131, -1], [-150, 1], [-187, 1], [-210, -1], [-240, 1]]) set.shaft(s * 5, 6.4, z, 5.4, 17, [0.2, 0, -s * 0.62]);
  for (const z of [-10, -45, -78, -106, -145, -195, -240]) fx.motes({ center: [0, 4, z], size: [22, 8, 30], count: 60, color: '#a8c0ff' });
  { // 两侧墙根的碎零件
    const nuts = [], gears = [], boardsL = []; for (let z = 10; z > -262; z -= 2.1) { const hw = z < -168 ? 8.2 : 13; if (z < -221 && z > -232) continue; const s = rnd() < 0.5 ? -1 : 1; nuts.push({ p: [s * rnd(hw - 3.4, hw), 0.14, z], r: [PI / 2 + rnd(-0.3, 0.3), 0, rnd(0, 6)], s: rnd(0.24, 0.5) }); if (rnd() < 0.7) gears.push({ p: [-s * rnd(hw - 3, hw), 0.1, z], r: [PI / 2 + rnd(-0.15, 0.15), 0, rnd(0, 6)], s: rnd(0.35, 0.9) }); if (rnd() < 0.25) boardsL.push({ p: [s * rnd(hw - 2, hw), 0.12, z], r: [0, rnd(0, 3), rnd(-0.05, 0.05)], s: rnd(0.5, 0.9) }); }
    set.scatter(G.tor(0.5, 0.24, 5, 6), 'steel', nuts); set.scatter(G.gear(1, 0.24, 12, 0.34, true), 'brass', gears); set.scatter(set.wuv(G.box(1.1, 0.24, 4.4, 0.05)), 'beamWood', boardsL);
  }
  const shade = set.shadowGeneral(11), sheet = set.sheet(17, 8.6, 1, 8.9, Z.door - 1.9); shade.position.set(-4, 8.4, Z.door - 1.7); const sheetRod = set.parts((q) => { q.add('steelDark', G.cyl(0.07, 0.07, 19, 8), [1, 13.2, Z.door - 1.85], [0, 0, PI / 2]); for (let i = 0; i < 6; i++) q.add('trapWood', G.box(0.5, 0.9, 0.2, 0.06), [-6.5 + i * 3, 13.1, Z.door - 1.8]); }); sheet.material.color.setRGB(0.1, 0.12, 0.24); sheet.visible = sheetRod.visible = false; // 只在开场那一镜出现，平时会挡镜头 // 将军的影子，开场和狂奔时用

  // 铜纽扣
  for (const p of [[-8.6, 3.3, -12], [0, 0.8, -54.5], [9.6, 0.8, -66.6], [-9.6, 0.8, -84], [0, 1.0, -100.8], [8.6, 0.7, -146], [-5.6, 2.4, -190]]) game.collect({ pos: p });

  // ==================== 声音 ====================
  const noise = [0, 0], loud = [0, 0], air = [0, 0], gy = [0, 0], pulses = [], stepT = [0, 0];
  const inHide = (p) => hides.some((h) => Math.abs(p.pos.x - h.x) < h.hx && Math.abs(p.pos.z - h.z) < h.hz);
  const hidden = (p) => !p.alive || !!p.rider || inHide(p) || S.grab?.p === p;
  const guards = [];
  function pulse(pos, r, kind, who) {
    pulses.push({ x: pos.x, y: pos.y, z: pos.z, r, t: 0, kind });
    for (const m of guards) { if (!m.on || m.st === 'down' || !m.ears) continue; const d = flat(pos, m.pos); if (d > r) continue; if (kind === 'shout' && m.st !== 'sleep') lure(m, pos); else { m.alert += (kind === 'shout' ? 0.7 : 0.34) * (1.15 - 0.6 * d / r) * m.ears; m.lastHeard = who; m.hold = 0.9; if (m.alert > 0.3) m.iconS = 1.4; } }
  }
  function hearing(dt) {
    players.forEach((p, i) => {
      const quiet = !!p.ground?.data.quiet, sp = Math.hypot(p.vel.x, p.vel.z); let want = 0;
      if (p.alive && !p.rider && !p.locked) {
        if (p.grounded) { gy[i] = p.pos.y; if (!quiet && sp > QUIET) want = lerp(3.6, 6.6, clamp((sp - QUIET) / (6.5 - QUIET), 0, 1)) + (sp > 9 ? 2 : 0); if (air[i] < -5 && !quiet) { const k = clamp((-air[i] - 5) / 15, 0, 1); pulse(p.pos, 4 + k * 5.5, 'land', p); } air[i] = 0; } else air[i] = p.vel.y;
        if (p.grounded && p.ground?.data.creak && !S.silent && sp > 0.4 && (stepT[i] += sp * dt) > 1.05) { stepT[i] = 0; sfx('creak', p.pos, 0.9, rnd(0.8, 1.2)); pulse(p.pos, 9, 'creak', p); line('creak', 'tietie', '地板会响。得有人压住钉子。'); }
      }
      noise[i] += (want - noise[i]) * (1 - Math.exp(-dt * (want > noise[i] ? 5 : 9))); if (noise[i] < 0.1) noise[i] = 0;
    });
  }
  game.on('shout', (p) => {
    if (p.rider && S.boxed) { catShout(p); return; }
    if (S.run) return;
    pulse(p.pos, 17, 'shout', p);
    if (flat(p.pos, PHONE) < 3.2) { const k = S.phone = (S.phone ?? 0) + 1; flow.wait(0.7).then(() => say('guard', ['喂？这里是厨房。', '说了是厨房！没有剩饭！', '……你们是不是没事干？'][Math.min(k - 1, 2)], 2.4)); }
  });

  // ==================== 哨兵 ====================
  function guard(o) { const m = army.add(o); Object.assign(m, { home: m.pos.clone(), hy: m.yaw, route: null, ri: 0, st: 'post', t: 0, alert: 0, hold: 0, ears: 1, who: null, walk: 2.5, sweep: 0, leash: null, wps: [], ...o, pos: m.pos }); if (m.st === 'sleep') { m.set('sleep'); Object.assign(m.P, m.T); } guards.push(m); return m; }
  const go = (m, st) => { m.st = st; m.t = 0; };
  function moveTo(m, x, z, sp, dt) { const dx = x - m.pos.x, dz = z - m.pos.z, d = Math.hypot(dx, dz); if (d > 0.05) { m.yaw += turnTo(m.yaw, Math.atan2(dx, dz)) * (1 - Math.exp(-dt * 8)); const v = Math.min(sp, d / dt) * Math.max(0.15, Math.cos(turnTo(m.yaw, Math.atan2(dx, dz)))); m.pos.x += dx / d * v * dt; m.pos.z += dz / d * v * dt; m.speed = v; } return d; }
  function lure(m, pos) { if (!m.leash || ['spot', 'chase', 'grab', 'blind', 'down', 'flee'].includes(m.st)) return; const to = m.leash(pos); if (!to) return; m.wps = to; m.look = V(pos.x, 0, pos.z); m.iconS = 1.6; m.fill = 0.5; go(m, 'heard'); sfx('alert', m.pos, 0.4, 0.7); }
  const los = (m, p) => { W.set(p.pos.x, p.pos.y + 0.7, p.pos.z); const a = V(m.pos.x, 1.45, m.pos.z), d = W.sub(a), L = d.length(); return !world.raycast(a, d.divideScalar(L), L - 0.3, (c) => c.data.noRay); };
  function sense(m, dt) {
    let gain = 0, who = null; m.red = 0;
    for (const p of players) {
      if (hidden(p) || Math.abs(p.pos.y - m.pos.y) > 4.5) continue; const d = flat(p.pos, m.pos), n = noise[p.id];
      if (m.ears && n > d) { const g = (0.45 + 0.8 * (1 - d / n)) * m.ears; loud[p.id] = 1; if (g > gain) { gain = g; who = p; } }
      if (m.st !== 'sleep' && m.torch && m.light > 0.5 && d < m.range && Math.abs(turnTo(m.yaw + m.P.headY * 0.5, Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z))) < m.fov && los(m, p)) { const g = 1.0 + 1.5 * (1 - d / m.range); m.red = 1; if (g > gain) { gain = g; who = p; } }
      if (m.st !== 'sleep' && d < 1.3) { gain = 3; who = p; }
    }
    if (gain) { if (m.alert < 0.05) { sfx('tick', m.pos, 0.8, 1.5); game.vibrate(who.id, 40); } m.alert += gain * dt; m.hold = 0.7; m.who = who; } else if ((m.hold -= dt) < 0) m.alert = Math.max(0, m.alert - dt * 0.45);
    if (m.alert >= 1) { m.alert = 1; m.who ??= m.lastHeard ?? players[0]; go(m, 'spot'); m.set('alert', 220); m.jump(5.5); m.iconS = 2; sfx('alert', m.pos); game.vibrate(m.who.id, 160); m.onSpot?.(m); }
  }
  function grab(m, p) { if (S.grab || !p.alive || p.rider) return; S.caught++; S.grab = { p, m, t: 0 }; p.stopTool(); go(m, 'grab'); m.set('snap', 260); sfx('bossSnap', m.pos, 0.8, 1.5); game.shake(0.3, p.pos); game.vibrate(p.id, 220); FX('sparks', V(p.pos.x, 1, p.pos.z), null, 10); p.rider = (q) => { q.pos.set(m.pos.x + Math.sin(m.yaw) * 0.75, m.pos.y + 1.25 + Math.sin(game.time * 30) * 0.05, m.pos.z + Math.cos(m.yaw) * 0.75); q.yaw = m.yaw + PI / 2; }; if (S.caught <= 6) say('guard', pick(['逮住一只！', '半夜不睡，关门外！', '哪来的回哪去！']), 1.6); }
  const back = (m) => { m.who = null; m.alert = 0; m.wps = []; go(m, 'return'); };
  function think(m, dt) {
    m.t += dt; m.speed = 0; m.icon = -1; m.spin = 0;
    if (!['spot', 'chase', 'grab', 'down', 'flee', 'off', 'blind'].includes(m.st)) sense(m, dt);
    switch (m.st) {
      case 'sleep': m.set(m.alert > 0.35 ? 'stir' : 'sleep'); m.icon = m.alert > 0.02 ? 1 : 0; m.fill = m.alert; if (m.alert <= 0.02 && Math.sin(m.snore * 1.9) > 0.98 && m.t > 2) { m.t = 0; sfx('snore', m.pos, 0.5, 0.9 + m.id * 0.03); } break;
      case 'post': m.set('idle'); m.yaw += turnTo(m.yaw, m.hy + Math.sin(m.t * 0.9) * m.sweep) * (1 - Math.exp(-dt * 5)); break;
      case 'patrol': { const [x, z] = m.route[m.ri]; if ((m.rest ?? 0) > 0) { m.rest -= dt; m.set('look'); m.T.headY = Math.sin(m.rest * 5) * 0.7; } else { m.set('idle'); m.T.headY = 0; if (moveTo(m, x, z, m.walk, dt) < 0.15) { m.ri = (m.ri + 1) % m.route.length; m.rest = 1.1; } } break; }
      case 'heard': m.set('look'); m.icon = 1; m.fill = 0.5; m.yaw += turnTo(m.yaw, Math.atan2(m.look.x - m.pos.x, m.look.z - m.pos.z)) * (1 - Math.exp(-dt * 6)); if (m.t > 0.55) { go(m, 'lure'); } break;
      case 'lure': m.icon = 1; m.fill = 0.5; m.set('look'); m.T.headY = 0; if (!m.wps.length) { go(m, 'search'); break; } if (moveTo(m, m.wps[0][0], m.wps[0][1], 3.3, dt) < 0.2) m.wps.shift(); break;
      case 'search': m.icon = 1; m.fill = 0.5 * (1 - m.t / 4.2); m.set('look'); m.yaw += turnTo(m.yaw, Math.atan2(m.look.x - m.pos.x, m.look.z - m.pos.z) + Math.sin(m.t * 2.4) * 0.35) * (1 - Math.exp(-dt * 6)); m.T.headY = Math.sin(m.t * 3) * 0.4; if (m.t > 4.2) { m.T.headY = 0; back(m); if (m.leash) line('miss', 'guard', '……听错了。风吧。', 1.8); } break;
      case 'return': { m.set('idle'); if (m.wasSleep) { if (moveTo(m, m.home.x, m.home.z, 3, dt) < 0.2) { m.pos.copy(m.home); m.yaw = m.hy; go(m, 'sleep'); } break; } if (m.route) { go(m, 'patrol'); break; } if (m.gate && (m.pos.z - m.gate) * (m.home.z - m.gate) < 0) { if (moveTo(m, 0, m.gate - 0.4 * Math.sign(m.pos.z - m.gate), 3.2, dt) < 0.3) m.pos.z = m.gate + 0.45 * Math.sign(m.home.z - m.gate); } else if (moveTo(m, m.home.x, m.home.z, 3.2, dt) < 0.2) { m.yaw += turnTo(m.yaw, m.hy) * (1 - Math.exp(-dt * 5)); if (Math.abs(turnTo(m.yaw, m.hy)) < 0.1) go(m, 'post'); } break; }
      case 'spot': m.icon = 2; m.fill = 1; m.red = 1; m.yaw += turnTo(m.yaw, Math.atan2(m.who.pos.x - m.pos.x, m.who.pos.z - m.pos.z)) * (1 - Math.exp(-dt * 10)); if (m.caged) { if (m.t > 3.2) { m.alert = 0; m.set('sleep'); go(m, 'sleep'); } break; } if (m.st === 'spot' && m.t > 0.7) { m.wasSleep = m.pose0 === 'sleep'; go(m, 'chase'); m.set('chase'); } break;
      case 'chase': { m.icon = 2; m.fill = 1; m.red = 1; const p = m.who, d = flat(p.pos, m.pos); if (hidden(p) || d > 15 || m.t > 3.4 || S.grab) { m.look = p.pos.clone(); m.wps = []; m.alert = 0.4; go(m, 'search'); m.t = 2; break; } moveTo(m, p.pos.x, p.pos.z, 7.4 + m.t * 0.4, dt); if (d < 1.35 && p.pos.y - m.pos.y < 2) grab(m, p); break; }
      case 'grab': m.icon = 2; m.fill = 1; break;
      case 'blind': { m.set('blind'); m.icon = 1; m.fill = 1 - m.t / 17; m.T.headY = Math.sin(m.t * 3) * 0.6; const [x, z] = m.route[m.ri]; if (moveTo(m, x, z, 3.5, dt) < 0.15) m.ri = (m.ri + 1) % m.route.length; for (const p of players) if (!hidden(p) && flat(p.pos, m.pos) < 1.1 && p.grounded) { p.launch([Math.sign(p.pos.x - m.pos.x || 1) * 5, 7, 3]); m.kick({ lean: -5 }); say('guard', '谁？墙吗？', 1.4); } if (m.t > 17) { m.torch = true; m.pull = 0; go(m, 'patrol'); say('guard', '嘿嘿，备用手电。', 1.8); sfx('flashOn', m.pos); } break; }
      case 'down': m.set('down', 60); m.icon = 3; break;
      case 'flee': m.set('scared', 200); moveTo(m, m.fx, m.fz, 9, dt); if (m.t > 2.4) { m.on = false; m.st = 'off'; } break;
      case 'mob': break;
    }
  }

  // ---- 各段的哨兵
  const caged = guard({ pos: [CAGE.x, 0.32, CAGE.z], yaw: -0.5, st: 'sleep', torch: false, caged: true, scale: 0.95, ears: 1.7, onSpot() { S.lock = 3; S.rope = 0; sfx('timerRing', CAGE, 0.7); line('bell', 'guard', '吵死了！门给我锁上！', 2); once('bell2', () => flow.wait(2.2).then(() => say('tietie', '建议：慢慢走。', 2))); } });
  const post = guard({ pos: [0, 0, -41.6], yaw: 0, sweep: 0.42, range: 9.2, fov: 0.46, gate: Z.wall, leash: (p) => { const s = Math.sign(p.x) || 1; if (p.z > Z.wall) { const w = [[s * 3.9, -39.4]]; if (post.pos.z < Z.wall) w.unshift([0, Z.wall + 0.6]); return p.z < -27 ? w : null; } const w = [[s * 4.0, -50.6]]; if (post.pos.z > Z.wall) w.unshift([0, Z.wall + 0.8], [0, Z.wall - 1.2]); return p.z > Z.s2 ? w : null; } });
  const patrols = [[-69, 1], [-81, -1]].map(([z, s], i) => guard({ pos: [-s * 8, 0, z], yaw: s * PI / 2, st: 'patrol', route: [[s * 8.4, z], [-s * 8.4, z]], range: 9, fov: 0.4, walk: 2.6, ears: 0.8, home: V(-s * 8, 0, z), n: i }));
  const sleepers = beds.map(([x, y, z, s], i) => guard({ pos: [x - s * 0.6, y - 0.02, z], yaw: -s * PI / 2, st: 'sleep', torch: false, scale: 0.9, ears: 0.95, pose0: 'sleep', bed: i }));
  for (const m of sleepers) m.onSpot = () => { S.bunk = 0.9; };
  const inspector = guard({ pos: [10, 0, -147], yaw: -PI / 2, st: 'off', range: 7 }); inspector.on = false;
  const mob = Array.from({ length: 8 }, (_, i) => { const m = guard({ pos: [(i % 4 - 1.5) * 2.4, 0, -150 + Math.floor(i / 4) * 2.4], yaw: PI, st: 'off', torch: i % 3 === 0, range: 8 }); m.on = false; m.off = [(i % 4 - 1.5) * 2.5 + (i > 3 ? 1.1 : 0), Math.floor(i / 4) * 2.3 + (i % 2) * 0.7]; return m; });

  // ==================== 机关 ====================
  const T = {};
  T.latch = game.target({ by: 'magnet', kind: 'hold', pos: () => W.set(-1.6, 1.5 + S.latch * 1.2, Z.door + 0.8), range: 6.5, label: '吸起门闩', canUse: () => S.door < 1 && S.lock <= 0 });
  T.rope = game.target({ by: 'needle', kind: 'hold', pos: () => W2.copy(ropeRing.position), range: 6.5, label: '拉门绳', canUse: () => S.door < 1 && S.lock <= 0 }); const W2 = V(), W3 = V();
  // 偷手电
  const drops = patrols.map(() => { const g = set.parts((q) => q.add('brass', G.lathe([[0, -0.3], [0.075, -0.3], [0.08, 0], [0.09, 0.05], [0.16, 0.2], [0.17, 0.26], [0, 0.24]], 16), [0, 0, 0], [PI / 2, 0, 0]).add(new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 4.4, 2) }), new THREE.CircleGeometry(0.14, 14), [0, 0, 0.27], [0, 0, 0], 1, { uv: 0 })); g.visible = false; g.scale.setScalar(1.3); return { g, t: -1, from: V() }; });
  T.torch = patrols.map((m, i) => game.target({ by: 'magnet', kind: 'hold', pos: () => (m.muzzle ? W3.copy(m.muzzle) : W3.copy(m.pos)), range: 8, label: '吸走手电', canUse: () => m.torch && !['down', 'off', 'chase', 'grab'].includes(m.st), onHold: (p, dt) => { if (!m.torch) return; m.pull = (m.pull ?? 0) + dt / 0.85; m.kick({ aR: Math.sin(game.time * 40) * 1.4 }); m.fill = 0.4; if (m.pull >= 1) { m.torch = false; m.alert = 0; const d = drops[i]; d.t = 0; d.from.copy(m.muzzle); d.g.visible = true; go(m, 'blind'); sfx('clang', m.pos, 0.6, 1.4); sfx('flashOff', m.pos); m.jump(4); line('blind', 'guard', '谁把灯关了？', 1.8); } }, onEnd: () => { m.pull = 0; } }));
  // 绊线
  const wires = [[0, -67.1, -70.9], [0, -79.1, -82.9]].map(([x, z0, z1], i) => { for (const z of [z0, z1]) { const g = set.parts((q) => q.add('steel', G.cyl(0.16, 0.2, 1.1, 14), [0, 0.55, 0]).add('brass', G.tor(0.24, 0.07, 8, 18), [0, 1.2, 0]).add('steelDark', G.cyl(0.42, 0.46, 0.12, 6), [0, 0.06, 0])); g.position.set(x, 0, z); world.addCylinder({ pos: [x, 0.6, z], radius: 0.24, height: 1.2, data: { surface: 'metal', noRay: true, noCam: true } }); } const th = fx.thread(); th.visible = false; const w = { x, z0, z1, on: false, th, k: 0 };
    w.target = game.target({ by: 'needle', kind: 'tap', pos: [x, 1.2, z0], range: 8.5, label: '绑绊线', canUse: () => !w.on && patrols[i].st !== 'down', onStart: () => { w.on = true; w.k = 0; sfx('threadTight', V(x, 1, z0)); line('wire', 'bubu', '绊线，绑好了！'); if (patrols[i].st !== 'blind') line('wire2', 'tietie', '他有手电，看得见线。', 2.2); } }); return w; });
  T.plate = plates.map((g, i) => game.target({ by: 'magnet', kind: 'hold', pos: [g.position.x, 1.1, g.position.z + 3.4], range: i ? 17 : 11, label: '压住地板钉', canUse: () => !S.carpetOn && tie.pos.z > -100 && (i ? S.half : !S.half) }));
  T.roll = game.target({ by: 'needle', kind: 'tap', pos: () => W2.copy(roll.position), range: 6, label: '抖开地毯', canUse: () => !S.carpetOn && bubu.pos.z < Z.lane[1] + 1, onStart: () => { S.carpetOn = true; sfx('curtain', roll.position); say('bubu', '铁铁，踩地毯过来！', 2); } });
  const boxT = [['needle', 0], ['magnet', 1]].map(([by, i]) => game.target({ by, kind: 'tap', pos: () => W2.set(S.bx + (i ? 0.7 : -0.7), 1.6, S.bz), range: 4.2, label: '钻进纸箱', canUse: () => S.zone === 4 && !S.inBox[i] && !S.boxed, onStart: (p) => enterBox(i, p) }));
  T.weight = game.target({ by: 'magnet', kind: 'hold', pos: () => W3.copy(weight.position), range: 9, label: '吸住配重，升闸门', canUse: () => S.run && S.shut < 1 && tie.pos.z < -190 });
  T.cansA = game.target({ by: 'needle', kind: 'tap', pos: [-6.2, 2.6, Z.shutter + 5.6], range: 9, label: '拽倒罐头', canUse: () => S.run && !S.fallA, onStart: () => { S.fallA = true; topple(cansA, 1); } });
  T.bridge = game.target({ by: 'needle', kind: 'hold', pos: () => W2.set(0, 0.3 + (1 - S.bridge) * 8.6, Z.bridge[0] - 1.2 - S.bridge * 7), range: 14, label: '拉下吊桥', canUse: () => S.run && S.shut >= 1 && S.bridge < 1 });
  T.cansB = game.target({ by: 'magnet', kind: 'tap', pos: [6.2, 2.6, -217.5], range: 9, label: '吸倒罐头', canUse: () => S.run && !S.fallB, onStart: () => { S.fallB = true; topple(cansB, -1); } });
  T.lastN = game.target({ by: 'needle', kind: 'hold', pos: [-3.2, 1.7, Z.last - 6.6], range: 9, label: '一起按住：关门', canUse: () => S.run && S.last < 1 && bubu.pos.z < Z.last - 1 });
  T.lastM = game.target({ by: 'magnet', kind: 'hold', pos: [3.2, 1.7, Z.last - 6.6], range: 9, label: '一起按住：关门', canUse: () => S.run && S.last < 1 && tie.pos.z < Z.last - 1 });
  function topple(items, dir) { sfx('clang', items[0].home, 1, 0.8); sfx('explosion', items[0].home, 0.35, 1.6); game.shake(0.35); S.stall = 2.6; items.forEach((c, i) => { c.live = true; c.v.set(dir * rnd(4, 8), rnd(1, 5), rnd(-1, 3.4)); }); once('top' + dir, () => say(dir > 0 ? 'bubu' : 'tietie', dir > 0 ? '接好！送你们的！' : '抱歉。罐头没有摆稳。', 1.8)); }
  const resetCans = (items) => items.forEach((c) => { c.live = false; c.g.position.copy(c.home); c.g.rotation.set(0, 0, 0); c.v.set(0, 0, 0); });

  // ---------- 纸箱 ----------
  function enterBox(i, p) {
    if (S.inBox[i]) return; S.inBox[i] = true; sfx('boxOpen', p.pos, 0.7, 1.2); FX('dust', p.pos, 1); p.pose('sit');
    p.rider = (q, dt) => { const s = i ? 0.68 : -0.68; q.pos.set(S.bx + s, box.position.y + 0.02, S.bz + 0.1); q.yaw = PI; if (q.input.jump && !S.boxed) { q.rider = null; S.inBox[i] = false; q.pose(null); q.teleport([S.bx + s * 3.4, 0.1, S.bz + 1.4]); } };
    if (S.inBox[0] && S.inBox[1]) { S.boxed = true; boxCol.enabled = false; players.forEach((q) => q.pose(null)); game.shareView(boxView); line('box', 'bubu', '挤死了！往前走，一起！', 2.2); once('boxT', () => say('tietie', '被灯照到，就别动。', 2.2)); }
    else line('box1', i ? 'tietie' : 'bubu', i ? '我是一个箱子。' : '快进来！装箱子！', 2);
  }
  const camP = V(0, 9, Z.box + 12), boxView = { yaw: PI, update(c, dt) { const k = 1 - Math.exp(-dt * 3); camP.lerp(W.set(S.bx * 0.7, 10.4, S.bz + 12.4), dt ? k : 1); c.position.copy(camP); c.lookAt(S.bx * 0.75, 0.4, S.bz - 4.2); c.fov = 42; c.userData.focus = 15; } };
  function catShout(p) { if (!S.cat || S.cat === 9) { sfx('tick', p.pos); return; } S.meow ??= [-9, -9]; S.meow[p.id] = game.time; FX('ripple', V(S.bx, 0.1, S.bz), 3); }
  const NOISE_POS = V();
  function boxStep(dt) {
    const a = bubu.input, c = tie.input, la = Math.hypot(a.x, a.y), lc = Math.hypot(c.x, c.y); let vx = 0, vz = 0, wob = 0; const talk = S.cat > 0 && S.cat < 9;
    if (!talk && !S.boxFail) { const dot = la > 0.25 && lc > 0.25 ? (a.x * c.x + a.y * c.y) / (la * lc) : -1; if (la > 0.25 && lc > 0.25 && dot > 0.45) { vx = (a.x + c.x) / 2; vz = (a.y + c.y) / 2; } else if (la > 0.25 || lc > 0.25) { vx = (a.x + c.x) * 0.1; vz = (a.y + c.y) * 0.1; wob = 1; S.wobT = (S.wobT ?? 0) + dt; if (S.wobT > 2.5) line('wob', 'tietie', '方向不一致。箱子会裂。', 2); } }
    const l = Math.hypot(vx, vz); if (l > 1) { vx /= l; vz /= l; }
    S.bv.x = damp(S.bv.x, vx * 4.7, 9, dt); S.bv.z = damp(S.bv.z, vz * 4.7, 9, dt); let nx = clamp(S.bx + S.bv.x * dt, -9.4, 9.4), nz = Math.min(S.bz + S.bv.z * dt, Z.box + 1.5);
    for (const [x, z, w, d] of blocks) { const ox = w / 2 + 1.55 - Math.abs(nx - x), oz = d / 2 + 1.15 - Math.abs(nz - z); if (ox > 0 && oz > 0) { if (ox < oz) nx += Math.sign(nx - x) * ox; else nz += Math.sign(nz - z) * oz; } }
    const sp = Math.hypot(nx - S.bx, nz - S.bz) / Math.max(dt, 1e-3); S.bx = nx; S.bz = nz; S.boxSp = sp; S.walk = (S.walk ?? 0) + sp * dt;
    box.position.set(S.bx, 0.16 + Math.abs(Math.sin(S.walk * 2.4)) * 0.13 * Math.min(1, sp), S.bz); box.rotation.set(0, wob * Math.sin(game.time * 22) * 0.03 - S.bv.x * 0.015, Math.sin(S.walk * 2.4) * 0.035 * Math.min(1, sp) + wob * Math.sin(game.time * 31) * 0.02);
    if (sp > 1 && Math.floor(S.walk / 1.3) !== S.stepN) { S.stepN = Math.floor(S.walk / 1.3); sfx('step_paper', box.position, 0.4); }
    // 探照灯
    S.lx = damp(S.lx ?? 7, talk ? 9 : Math.sin(S.t * 0.62) * 8.2, 3, dt); S.lz = damp(S.lz ?? S.bz - 8, S.bz - 1.6 + Math.sin(S.t * 0.41 + 1) * 6, 1.6, dt);
    const d = Math.hypot(S.lx - S.bx, S.lz - S.bz); S.lit = d < 4.3 && !talk; if (S.lit && sp > 0.55) { S.sus += dt * 1.5; if (Math.random() < 0.2) game.vibrate(0, 20); } else S.sus = Math.max(0, S.sus - dt * (S.lit ? 0.3 : 0.7));
    if (S.lit) line('lit', 'bubu', '嘘！别动！', 1.4);
    if (S.sus >= 1 && !S.boxFail) { S.boxFail = 1.5; sfx('alert', box.position); say('guard', pick(['箱子长腿了！', '那个箱子在走！']), 1.8); game.shake(0.3); }
    if (S.boxFail && (S.boxFail -= dt) <= 0) { S.boxFail = 0; S.sus = 0; const m = [Z.box, -137, -149][S.mark]; FX('poof', V(S.bx, 1, S.bz)); S.bx = 0; S.bz = m; S.bv.set(0, 0, 0); sfx('swing', box.position); }
    if (S.bz < -137 && S.mark < 1) S.mark = 1; if (S.bz < -149 && S.mark < 2) S.mark = 2;
    // 口令：要一起学猫叫
    if (!S.cat && S.bz < -142.5) { S.cat = 1; S.catT = 0; inspector.on = true; inspector.pos.set(S.bx > 0 ? -9.5 : 9.5, 0, S.bz - 2.6); inspector.st = 'mob'; inspector.set('idle'); inspector.torch = true; }
    if (talk) { S.catT += dt; const m = inspector; if (S.cat === 1) { const d2 = moveTo(m, S.bx + Math.sign(m.pos.x - S.bx || 1) * 0.4, S.bz - 3.0, 3.6, dt); if (d2 < 0.3) { S.cat = 2; S.catT = 0; m.speed = 0; } } else { m.speed = 0; m.yaw += turnTo(m.yaw, Math.atan2(S.bx - m.pos.x, S.bz - m.pos.z)) * (1 - Math.exp(-dt * 6)); m.set('look'); m.T.headR = Math.sin(m.y0 * 2) * 0.25; m.icon = 1; m.fill = 0.6; if (S.cat === 2 && S.catT > 0.5) { S.cat = 3; say('guard', '这箱子刚才在这儿吗？', 2); m.kick({ lean: 3 }); } else if (S.cat === 3 && S.catT > 3) { S.cat = 4; say('bubu', '一起喊！学猫叫！', 2); }
      if (S.meow) { const [x, y] = S.meow, gap = Math.abs(x - y); if (gap < 1.1) { S.cat = 9; S.meow = null; audio.sfx('shout_bubu', { pitch: 1.7 }); audio.sfx('shout_tietie', { pitch: 1.5 }); say('bubu', '喵——呜——！', 1.4); say('guard', '猫？！猫啊——！！', 1.6); go(m, 'flee'); m.fx = m.pos.x > 0 ? 13 : -13; m.fz = m.pos.z - 8; m.jump(8); m.torch = false; sfx('alert', m.pos, 1, 1.4); } else if (game.time - Math.max(x, y) > 1.2) { S.meow = null; line('half', 'guard', '只有半只猫？', 1.6); } } } }
    if (S.bz < Z.boxEnd && !S.run && !S.boxFail) startRun();
  }

  // ---------- 狂奔 ----------
  const runView = { yaw: PI, update(c, dt) { const zs = players.filter((p) => p.alive).map((p) => p.pos.z), zm = zs.length ? (Math.max(...zs) * 0.6 + Math.min(...zs) * 0.4) : -170, xm = (bubu.pos.x + tie.pos.x) / 2, k = dt ? 1 - Math.exp(-dt * 3.4) : 1, close = S.last > 0.05; camP.lerp(W.set(xm * 0.45, close ? 6.5 : 10.4, zm + (close ? 10 : 16)), k); camP.y = Math.max(camP.y, 3); c.position.copy(camP); c.lookAt(xm * 0.5, 0.4, zm - (close ? 5.5 : 2.6)); c.fov = 47; c.userData.focus = 13; } };
  function startRun() {
    S.run = true; S.boxed = false; S.inBox = [true, true]; S.runT = 0; S.shutHold = 0;
    players.forEach((p, i) => { p.rider = null; p.pose(null); p.reset([S.bx * 0.4 + (i ? 1.2 : -1.2), 0.1, Z.run - 1]); }); flow.reach(5);
    box.visible = false; boxCol.enabled = false; FX('poof', V(S.bx, 1, S.bz)); FX('paper', V(S.bx, 1.4, S.bz), 24); FX('paper', V(S.bx, 1, Z.run), 20); sfx('gateClang', V(S.bx, 1, S.bz)); sfx('alert'); audio.intensity(1); game.shake(0.7); game.slowmo(0.35, 0.5);
    game.stage.setMood({ hemi: [0xc08a9a, 0x40242a, 0.95], background: 0x1c0e18, fog: [0x26121c, 26, 92], sun: { color: 0xffb0a0, intensity: 3, dir: [-5, 9, -4] } }, 1);
    set.bark('入侵者！全体起立！追！', 2.6); placeMob(-154); game.shareView(runView); camP.set(0, 9, Z.run + 14); game.objective('快跑！一直往前！跳过去！');
  }
  function placeMob(z) { S.mobZ = z; S.stall = 0; mob.forEach((m, i) => { m.on = true; m.st = 'mob'; m.pos.set(m.off[0] * 0.8, 0, z + m.off[1]); m.yaw = PI; m.set('chase'); }); }
  function runStep(dt) {
    S.runT += dt; const alive = players.filter((p) => p.alive), last = Math.max(...alive.map((p) => p.pos.z), -400), gap = S.mobZ - last;
    if (S.last < 1) {
      S.stall -= dt; const lim = S.shut < 1 ? Z.shutter + 1.4 : S.bridge < 1 ? Z.bridge[0] + 0.6 : Z.last + 0.9; let v = S.stall > 0 ? 0.8 : gap > 13 ? 8 : gap > 7 ? 5.7 : 4.4; if (S.runT < 1.2) v = 1; S.mobZ = Math.max(lim, S.mobZ - v * dt);
      for (const p of alive) if (!S.grab && (p.pos.z > S.mobZ - 0.6 || p.pos.y < -3)) { runFail(p); break; }
    }
    mob.forEach((m, i) => { const s = Math.sin(S.t * 1.7 + i * 2) * 0.5, tx = clamp((m.off[0] + s) * (S.mobZ < -200 ? 0.85 : 1), -7, 7), tz = S.mobZ + m.off[1]; m.t += dt; const px = m.pos.x, pz = m.pos.z; m.pos.x = damp(px, tx, 5, dt); m.pos.z = damp(pz, tz, 9, dt); if (m.pos.z < -221.6 && m.pos.z > -231.2 && S.bridge >= 1) m.pos.x = clamp(m.pos.x, -2.4, 2.4); const v = Math.hypot(m.pos.x - px, m.pos.z - pz) / Math.max(dt, 1e-3); m.speed = Math.min(9, v); m.yaw += turnTo(m.yaw, PI) * Math.min(1, dt * 8); if (v < 1.2) m.set(i % 2 ? 'alert' : 'chase'); else m.set('chase'); m.icon = i < 3 ? 2 : -1; m.fill = 1; m.red = 1; if (m.pos.z < -180 + 1.6 && m.pos.z > -182 && !m.hop) m.jump(8.5); if (Math.random() < dt * 0.9 && !m.hop) m.jump(4); });
    if (Math.floor(S.runT * 3.4) !== S.stomp) { S.stomp = Math.floor(S.runT * 3.4); sfx('step_metal', V(0, 0, S.mobZ), 1, 0.6); if (gap < 9) { game.shake(0.12); game.vibrate(alive[0]?.id ?? 0, 25); } }
    // 闸门
    if (S.shut < 1) { const on = tie.active === T.weight; if (on && S.shut === 0) sfx('trainChug', weight.position, 0.6); S.shut = clamp(S.shut + dt * (on ? 1 / 1.1 : -0.8), 0, 1); if (S.shut >= 1) { sfx('gateClang', shutter.position); S.runMark = Math.max(S.runMark ?? 0, 1); game.objective('布布：按住“飞针”拉下吊桥；铁铁：吸倒罐头'); } }
    const sy = ease(S.shut) * 4.2; if (Math.abs(shutter.position.y - sy) > 1e-4) { shutter.position.y = sy; shutCol.setPose([0, 2 + sy, Z.shutter]); weight.position.y = 1.1 + (1 - S.shut) * 1.4; }
    if (S.shut >= 1 && S.bridge < 1) { const on = bubu.active === T.bridge; S.bridge = clamp(S.bridge + dt * (on ? 1 / 1.1 : -0.7), 0, 1); if (S.bridge >= 1) { plankCol.enabled = true; sfx('gateClang', V(0, 0, -231)); game.shake(0.4); FX('dust', V(0, 0.2, -231), 2); S.runMark = 2; game.objective('冲进门里，一起按住能力键关门！'); } } plank.rotation.x = (1 - ease(S.bridge)) * 1.42;
    if (last < Z.last - 1) { const on = (bubu.active === T.lastN) + (tie.active === T.lastM); if (S.last < 1) { S.last = clamp(S.last + dt * (on === 2 ? 1 / 1.3 : on ? 0.12 : -0.3), on ? 0 : 0, 1); if (S.last >= 1) closeDoor(); } }
    pulls.forEach((g, i) => (g.rotation.x = damp(g.rotation.x, (i ? tie.active === T.lastM : bubu.active === T.lastN) ? 0.3 : 0, 8, dt))); const a = 1.75 * (1 - ease(S.last)); for (const { g, s } of lastL) g.rotation.y = s * a;
    if (S.shut < 1 && last < -196) line('g1', 'tietie', '闸门我来！你拦住他们！', 1.8);
  }
  function runFail(p) { // 被追上：叼住扔回上一个路标，两人一起重来
    S.grab = { p, m: mob[0], t: 0, run: true }; S.caught++; sfx('bossSnap', p.pos, 0.8, 1.4); game.shake(0.5); game.vibrate(p.id, 250); p.rider = (q) => { q.pos.y += (1.3 - q.pos.y) * 0.2; q.yaw += 0.2; }; }
  function runBack() { const k = S.runMark ?? 0, z = [Z.run - 2, Z.shutter - 2.5, Z.bridge[1] - 2.5][k]; players.forEach((p, i) => { p.rider = null; p.reset([i ? 1.3 : -1.3, 0.1, z]); FX('poof', p.pos); }); placeMob(z + [14, 13, 14][k]); S.runT = 0; S.last = 0; if (k < 1) { S.fallA = false; resetCans(cansA); S.shut = 0; } if (k < 2) { S.fallB = false; resetCans(cansB); S.bridge = 0; plankCol.enabled = false; } }
  function closeDoor() { S.last = 1; S.done = true; lastCol.enabled = true; sfx('gateClang', V(0, 1, Z.last)); sfx('door', V(0, 1, Z.last)); game.shake(0.8); FX('dust', V(0, 0.4, Z.last), 3); mob.forEach((m) => { m.set('alert'); }); game.objective(''); audio.intensity(0.1); S.endT = 0; players.forEach((p) => p.pose('celebrate')); }
  function finale() {
    game.shareView(null); game.stage.setMood({ ...NIGHT, background: 0x140a18, hemi: [0x9a80d0, 0x2c2030, 0.8], fog: [0x160e24, 22, 80] }, 0.8);
    flow.end([
      { from: [3.0, 2.8, -259], to: [1.6, 2.3, -258.2], look: [0, 0.35, -254], time: 2.6, focus: 5, say: [['guard', '里面有人吗？', 1.2], ['tietie', '……喵。', 1.2]], onStart() { players.forEach((p, i) => { p.teleport([i ? 0.8 : -0.8, 0.05, Z.last - 2]); p.yaw = PI; p.pose(null); }); } },
      { from: [0.3, 2.2, -253.3], to: [0, 2.7, -254.2], look: [0, 2.6, -262], lookTo: [0, 4.4, -264], time: 2.8, focus: 9, say: ['bubu', '那是……弹珠台？', 2], onStart() { S.neon = 1; sfx('charge', V(0, 4, -262)); } },
    ], () => mob.forEach((m) => (m.on = false)));
  }

  // ==================== 每帧 ====================
  const zoneOf = () => (S.run ? 5 : S.carpetOn && game.checkpointIndex >= 4 ? 4 : game.checkpointIndex); let objT = '';
  const obj = (t) => { if (t !== objT) { objT = t; game.objective(t); } };
  const tasks = () => {
    if (S.done || S.run) return;
    switch (S.zone) {
      case 0: return obj(S.lock > 0 ? '嘘……等他睡着，再开门' : bubu.pos.z > -14 && tie.pos.z > -14 ? '轻推摇杆慢慢走；跑和跳有声音' : '铁铁：按住“磁力”抬门闩；布布：按住“飞针”拉门');
      case 1: return obj(players.some((p) => p.pos.z < Z.wall - 1) && !flow.both((p) => p.pos.z < Z.wall - 1) ? '对面的人躲进盒子喊，换另一个溜过来' : '一个躲进盒子按“喊”引开他，另一个溜过去');
      case 2: return obj(patrols.some((m) => m.st === 'blind') ? '布布：快绑绊线，他现在看不见！' : `铁铁：吸走手电；布布：用“飞针”绑绊线（${S.downs}/2）`);
      case 3: return obj(S.carpetOn ? '铁铁：踩着地毯慢慢过来' : bubu.pos.z < Z.lane[1] + 1 ? '布布：对着地毯卷按“飞针”，抖开地毯' : '铁铁：按住“磁力”压钉子；布布：趁不响走过去');
      case 4: return obj(!S.boxed ? '两人都钻进纸箱：按能力键' : S.cat > 0 && S.cat < 9 ? '两人一起按“喊”，学猫叫！' : '往同一个方向推摇杆；灯照到就别动');
    }
  };
  game.add({ update(dt) {
    S.t += dt; loud[0] = loud[1] = 0; S.zone = zoneOf(); if (S.lock > 0) S.lock -= dt;
    hearing(dt);
    // 压地板
    const holdP = T.plate.findIndex((t) => tie.active === t); S.silent = S.carpetOn ? false : holdP >= 0; if (S.zone === 3) { if (bubu.pos.z < -104.5 && !S.half) { S.half = true; line('half2', 'tietie', '站稳。我换下一块。'); } else if (S.half && !S.carpetOn && bubu.pos.z > -101) S.half = false; nailM.forEach((m, i) => (m.emissiveIntensity = damp(m.emissiveIntensity, holdP === i ? 1.6 : S.half === !!i && !S.carpetOn ? 0.25 + 0.2 * Math.sin(S.t * 5) : 0, 8, dt))); if (S.silent) { const on = holdP; boards[on].data.creak = false; boards[1 - on].data.creak = true; S.silent = false; } else boards.forEach((c) => (c.data.creak = true)); if (S.bunk > 0) S.bunk -= dt; }
    for (const m of guards) if (m.on) think(m, dt);
    if (S.grab) { const g = S.grab; g.t += dt; if (g.t > 0.95) { S.grab = null; if (g.run) runBack(); else { g.p.rider = null; FX('poof', g.p.pos); g.p.reset(game.spawnPoint(g.p.id)); FX('poof', g.p.pos); sfx('respawn', g.p.pos); back(g.m); if (S.caught === 2) say('bubu', '轻点推！轻点！', 1.8); } } }
    // 0 门
    if (S.door < 1) { const a = tie.active === T.latch, c = bubu.active === T.rope; if (S.lock > 0) { S.latch = damp(S.latch, 0, 14, dt); S.rope = 0; if (a || c) { tie.active && (T.latch.enabled = false); bubu.active && (T.rope.enabled = false); } } else { T.latch.enabled = T.rope.enabled = true; S.latch = clamp(S.latch + dt * (a ? 1.6 : -2.2), 0, 1); if (S.latch >= 1 && c) { S.rope += dt / 1.3; if (Math.random() < 0.1) sfx('creak', leaves[0].g.position, 0.3, 0.7); } else { if (c && !a) line('rope', 'bubu', '门闩卡着！铁铁，吸起来！', 2.2); S.rope = Math.max(0, S.rope - dt); } if (S.rope >= 1) { S.door = 1; doorCol.enabled = false; sfx('door', leaves[0].g.position); flow.reach(1); say('bubu', '开了。……轻点关。', 1.8); } }
      latch.position.y = 1.5 + ease(S.latch) * 1.2; ropeRing.position.y = 2.2 - S.rope * 0.6 - (c ? 0.12 : 0); }
    S.doorA = damp(S.doorA ?? 0, S.door ? 1 : S.rope * 0.12, 3, dt); for (const { g, s } of leaves) g.rotation.y = s * S.doorA * 1.9; latch.visible = ropeRing.visible = !S.door || S.doorA < 0.7; if (caged.st === 'spot') bellRope.rotation.z = Math.sin(S.t * 40) * 0.4; else bellRope.rotation.z = damp(bellRope.rotation.z, 0, 5, dt);
    // 1 → 2
    if (S.zone === 1 && flow.both((p) => p.pos.z < Z.s2 + 0.5 && !p.rider)) { flow.reach(2); line('s2', 'bubu', '两只巡逻的。先关灯，再下绊子。', 2.6); }
    // 2 绊线
    wires.forEach((w, i) => { const m = patrols[i]; w.k = Math.min(1, w.k + dt * 4); w.th.visible = w.on; if (w.on) w.th.set(W.set(w.x, 1.15, w.z0), W2.set(w.x, lerp(1.15, 0.5, 1) + 0.0, lerp(w.z0, w.z1, w.k)), 0.02);
      const s = Math.sign(m.pos.x - w.x); if (w.on && m.side && s !== m.side && s) { if (m.st === 'blind') { go(m, 'down'); m.ears = 0; m.torch = false; m.icon = 3; w.on = false; S.downs++; m.speed = 0; sfx('swing', m.pos); sfx('clang', m.pos, 1, 0.8); sfx('explosion', m.pos, 0.3, 1.8); FX('land', m.pos, 1); FX('sparks', V(m.pos.x, 0.5, m.pos.z), null, 18); game.shake(0.3, m.pos); game.slowmo(0.3, 0.25); line('down' + S.downs, S.downs === 1 ? 'bubu' : 'tietie', S.downs === 1 ? '倒！好听！' : '第二只。整整齐齐。', 1.8); if (S.downs === 2) { flow.reach(3); sfx('checkpoint'); } }
        else if (m.st === 'patrol') { m.jump(6.5); w.on = false; sfx('cut', m.pos); say('guard', '哼，这线我看得见。', 1.8); } } if (s) m.side = s; });
    if (S.downs >= 2 && S.gate < 1) { S.gate = Math.min(1, S.gate + dt * 0.8); if (S.gate >= 0.6) boomCol.enabled = false; } boom.rotation.z = ease(S.gate) * 1.35; boom.visible = players.some((p) => p.pos.z > Z.gate - 1.5); lampMs.forEach((m, i) => { const on = S.downs > i; m.material.emissive.setHex(on ? 0x40ff90 : 0xff3a18); });
    drops.forEach((d, i) => { if (d.t < 0) return; d.t += dt; const m = patrols[i]; if (d.t < 0.45) { const k = d.t / 0.45; d.g.position.lerpVectors(d.from, W.set(tie.pos.x, tie.pos.y + 0.9, tie.pos.z), k); d.g.position.y += Math.sin(k * PI) * 1.2; d.g.rotation.set(k * 12, k * 5, 0); d.v = V(1.2, 3, 1); } else if (d.v.y > -20 && d.g.position.y > 0.24) { d.v.y -= 20 * dt; d.g.position.addScaledVector(d.v, dt); d.g.rotation.x += dt * 5; if (d.g.position.y <= 0.24) { d.g.position.y = 0.24; d.g.rotation.set(0, 2 + i, 0); sfx('clang', d.g.position, 0.3, 1.6); } } if (m.torch && d.t > 2) d.g.visible = d.t < 0; });
    // 出口栏杆
    for (const b of bars) { const on = b.open(); if (on && b.col.enabled) { b.col.enabled = false; sfx('swing', b.g.position); } b.a = clamp(b.a + (on ? dt * 1.2 : 0), 0, 1); b.g.rotation.z = ease(b.a) * 1.35; b.g.visible = players.some((p) => p.pos.z > b.z - 1.5); }
    // 3 地毯
    if (S.carpetOn && S.carpet < 1) { S.carpet = Math.min(1, S.carpet + dt / 1.5); const L = 20 * ease(S.carpet); carpet.visible = true; carpet.scale.z = Math.max(0.001, S.carpet >= 1 ? 1 : L / 20); roll.position.z = -115.4 + L; roll.rotation.x = L / 0.85; const r = 1 - 0.75 * S.carpet; roll.scale.set(1, r, r); roll.position.y = 0.2 + 0.85 * r; if (S.carpet >= 1) { carpetCol.enabled = true; roll.visible = false; } }
    if (S.carpetOn && S.zone === 3 && flow.both((p) => p.pos.z < -114.6)) { flow.reach(4); line('s4', 'bubu', '前面有探照灯……和一个箱子。', 2.4); }
    // 4 纸箱
    if (S.boxed) boxStep(dt); else if (S.zone === 4) { S.lx = Math.sin(S.t * 0.62) * 8; S.lz = -139 + Math.sin(S.t * 0.41) * 5; box.position.set(S.bx, 0, S.bz); }
    const lightOn = S.zone === 4 || (S.zone === 3 && bubu.pos.z < -112); { const on = lightOn ? 1 : 0; S.la = damp(S.la ?? 0, on, 4, dt); beam.visible = S.la > 0.05; const h = lampHead.position; W.set((S.lx ?? 0) - h.x, -h.y, (S.lz ?? -140) - h.z); lampHead.lookAt(S.lx ?? 0, 0, S.lz ?? -140); const L = W.length(); if (beam.visible) beam.set(h, W, L, Math.atan(3.4 / L), S.la * 0.85); spotL.target.position.set(S.lx ?? 0, 0, S.lz ?? -140); spotL.intensity = S.la * 5200; spotL.angle = Math.atan(4 / L); pool.position.set(S.lx ?? 0, 0.03, S.lz ?? -140); pool.visible = S.la > 0.05; pool.material.uniforms.uA.value = S.la; pool.material.uniforms.uR.value = damp(pool.material.uniforms.uR.value, S.lit && S.sus > 0.05 ? 1 : 0, 8, dt); }
    if (S.run && !S.grab) runStep(dt); else if (S.run) mob.forEach((m) => (m.speed = 0));
    for (const it of [cansA, cansB]) for (const c of it) if (c.live) { c.v.y -= 24 * dt; c.g.position.addScaledVector(c.v, dt); c.g.rotation.z -= c.v.x * dt * 1.4; c.g.rotation.x += c.v.z * dt; if (c.g.position.y < 0.55) { c.g.position.y = 0.55; if (c.v.y < -3) sfx('clang', c.g.position, 0.3, rnd(1, 1.6)); c.v.y *= -0.35; c.v.x *= 0.88; c.v.z *= 0.9; } c.g.position.x = clamp(c.g.position.x, -8, 8); if (Math.abs(c.v.x) < 0.15 && Math.abs(c.v.y) < 0.4) c.live = false; }
    if (S.done && S.endT !== undefined && (S.endT += dt) > 1.5) { S.endT = undefined; finale(); }
    if (S.neon) { S.neon += dt; const f = S.neon < 1.9 ? (Math.sin(S.neon * 47) > 0.2 ? 0.6 : 0.05) : 1; neon[0].color.setRGB(4.5 * f, 0.5 * f, 0.9 * f); neon[1].color.setRGB(0.5 * f, 1.8 * f, 5 * f); neonL.intensity = 260 * f; }
    sheet.visible = sheetRod.visible = !!game.cut && S.shadeT !== undefined;
    if (S.shadeT !== undefined) { S.shadeT += dt; shade.material.opacity = 0.8 * smoothstep(S.shadeT, 0.1, 0.6) * (1 - smoothstep(S.shadeT, 3, 4)); { const k = smoothstep(S.shadeT, 0, 0.25) * (1 - smoothstep(S.shadeT, 3, 3.6)) * (0.92 + 0.08 * Math.sin(S.shadeT * 23)); sheet.material.color.setRGB(lerp(0.1, 1.5, k), lerp(0.12, 1.4, k), lerp(0.24, 1.2, k)); } shade.position.x = -2.4 + S.shadeT * 1.5; shade.position.y = 8.6 + Math.abs(Math.sin(S.shadeT * 5)) * 0.25; }
    // 画圈
    players.forEach((p, i) => {
      if (!p.alive || p.rider) return; const y = p.grounded ? p.pos.y : gy[i], n = noise[i], sp = Math.hypot(p.vel.x, p.vel.z);
      if (inHide(p)) set.ring(p.pos.x, y, p.pos.z, 0.85, 1, [0.4, 0.8, 1.6], 0.9); else if (n > 0.6) set.ring(p.pos.x, y, p.pos.z, n, 0, loud[i] ? [2.4, 0.5, 0.14] : [1.35, 1.05, 0.5], loud[i] ? 0.95 : 0.6); else if (sp > 0.5 && p.grounded && !S.run) set.ring(p.pos.x, y, p.pos.z, 0.75, 1, [0.45, 0.75, 1.3], 0.7);
    });
    for (const q of pulses) { q.t += dt * (q.kind === 'shout' ? 1.5 : 2.4); const k = Math.min(1, q.t); set.ring(q.x, q.y, q.z, q.r * ease(k), 2, q.kind === 'shout' ? [1.8, 1.4, 0.5] : [1.8, 0.8, 0.25], (1 - k) * 1.2); } for (let i = pulses.length; i--;) if (pulses[i].t >= 1) pulses.splice(i, 1);
    set.endRings();
    army.update(dt, game.cut ? [game.cut.camera.position] : [bubu.pos, tie.pos]);
    { const eye = game.cut ? game.cut.camera.position : W3.copy(bubu.pos).add(tie.pos).multiplyScalar(0.5), near = bulbs.map((p) => [Math.abs(p[2] - eye.z) + Math.abs(p[0] - eye.x) * 0.1, p]).sort((a, c) => a[0] - c[0]); lampL.forEach((l, i) => { const [d, p] = near[i]; l.intensity = damp(l.intensity, d < 26 ? 95 : 0, 5, dt); if (l.intensity < 4 || l.position.z === p[2]) l.position.set(p[0], p[1] - 0.4, p[2]); else if (l.position.z !== p[2]) l.intensity = damp(l.intensity, 0, 14, dt); }); }
    if (game.checkpointIndex >= 0) tasks();
  } });

  // 卡住 40 秒的提示
  flow.hint(() => S.zone === 0 && S.door < 1 && flow.ready, 'tietie', '我抬门闩，你拉绳子，同时按住。');
  flow.hint(() => S.zone === 1, 'bubu', '你躲盒子里喊，我从另一边溜。'); flow.hint(() => S.zone === 2, 'tietie', '我先吸手电，你马上绑线。');
  flow.hint(() => S.zone === 3 && !S.carpetOn && bubu.pos.z >= Z.lane[1] + 1, 'tietie', '我压着钉子，你走。换块时等一下。'); flow.hint(() => S.zone === 3 && !S.carpetOn && bubu.pos.z < Z.lane[1] + 1, 'tietie', '那卷地毯，用针抖开。'); flow.hint(() => S.zone === 3 && S.carpetOn, 'bubu', '踩着地毯过来，慢慢走！');
  flow.hint(() => S.boxed && !(S.cat > 0 && S.cat < 9), 'bubu', '一起往前推！灯来了就停！'); flow.hint(() => S.cat > 2 && S.cat < 9, 'bubu', '数到三，一起按“喊”！', 14); flow.hint(() => S.run && !S.done, 'bubu', '按住能力键！', 20);

  // ==================== 开场 ====================
  S.shadeT = undefined;
  flow.start([
    { from: [4.6, 2.6, -3.6], to: [2.6, 1.9, -1.4], look: [0, 0.8, 2.6], time: 2.4, focus: 6, say: ['bubu', '阁楼！八音盒就在前面！', 2] },
    { from: [-2.6, 3.2, -13], to: [-1.4, 3.6, -14.4], look: [0.4, 6.8, Z.door], lookTo: [1.2, 7.4, Z.door], time: 2.9, focus: 12, onStart() { S.shadeT = 0; sfx('bossStomp', V(0, 0, -30), 0.5); set.bark('都给我站好！谁睡觉，关禁闭！', 2.6); } },
    { from: [2.6, 2.2, -8.2], to: [3.4, 2.0, -9.2], look: [CAGE.x, 1.6, CAGE.z], time: 2.2, focus: 5, say: ['tietie', '关着的那只，还在睡。', 2] },
  ], () => line('go', 'bubu', '嘘。踮着脚走。', 1.8));
  if (game.fastCut) S.shadeT = undefined;

  // ==================== 调试 ====================
  const solve = {
    door() { S.door = 1; S.latch = S.rope = 1; S.doorA = 1; doorCol.enabled = false; }, s1() { S.s1 = true; },
    s2() { patrols.forEach((m) => { m.st = 'down'; m.torch = false; m.ears = 0; m.set('down'); Object.assign(m.P, m.T); }); S.downs = 2; S.gate = 1; boomCol.enabled = false; }, s3() { S.half = S.carpetOn = true; }, box() { S.inBox = [true, true]; S.bz = Z.boxEnd - 0.5; },
  };
  function goto(i) {
    players.forEach((p) => { p.rider = null; p.pose(null); }); S.grab = null; if (game.shared) game.shareView(null);
    if (i >= 1) solve.door(); if (i >= 2) solve.s1(); if (i >= 3) solve.s2(); if (i >= 4) solve.s3(); game.checkpointIndex = Math.min(i, 5); flow.ready = true;
    if (i >= 5) { S.bx = 0; S.bz = Z.boxEnd; startRun(); } else game.warp(i);
  }
  game.x3a = { goto, solve, S, T, guards, patrols, post, sleepers, noise, mob, army, set, Z, hides, startRun, caged, bars };
}

export default {
  id: 'x3a', index: 3, title: '嘘', subtitle: '他守着八音盒', music: 'sneak',
  assets: [],
  build,
};
