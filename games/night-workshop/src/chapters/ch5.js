// 第五章《立体书》
// ── 每"页"占一段独立的 Z（页内坐标 z 从 0 往负走），一次只画一页；翻页在过场里完成 ──
// 页1 森林  CP0 起点 → 断桥(喊) → 吊桥(剪) → CP1 → 隐形木桩过河，大树倒下成桥
// 页2 大海  CP2 码头 → 纸浪上的船 → CP3 小岛：灯塔照礁石 → 剪绳子放吊舱
// 页3 城堡  CP4 书脊两边，互报暗号 → CP5 影子拼钥匙
// 页4 墨水  CP6 翻页狂奔 → CP7 中途 → CP8 折纸鹤
// 页5 最后一页  CP9 三个人的画
import * as THREE from 'three';
import { Atlas, createPaper, createSheet, Kit, INK, rnd, reseed, shade, smooth, oval, rect, line, wash, scribble, patch, text, dashes, drawFox, drawTin, drawKid } from './ch5-paper.js';
import { inkMaterial, seaMaterial, createFlood, createTentacle, createCrane, boatKit } from './ch5-ink.js';

const PI = Math.PI;
const { clamp, lerp, damp, smoothstep } = THREE.MathUtils;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ease = (t) => t * t * (3 - 2 * t);
const spring = (t) => (t <= 0 ? 0 : t > 1.5 ? 1 : 1 - Math.exp(-5.2 * t) * Math.cos(10.5 * t)); // 弹起：冲过头再回来
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const Z0 = [0, -170, -340, -520, -1000];
const mixC = (() => { const a = new THREE.Color(), b = new THREE.Color(); return (x, y, t) => '#' + a.set(x).lerp(b.set(y), clamp(t, 0, 1)).getHexString(); })();
const blot = (x, z) => Math.sin(x * 0.31 + z * 0.17) * 0.5 + Math.sin(x * 0.13 - z * 0.29 + 2) * 0.35 + Math.sin(x * 0.7 + z * 0.55) * 0.15; // 水彩那种大块深浅

const BOOK_SVG = `<svg viewBox="0 0 64 64"><path d="M6 14 Q19 8 32 15 Q45 8 58 14 L58 52 Q45 46 32 53 Q19 46 6 52Z" fill="#f3e8cc" stroke="#6b4426" stroke-width="2.5"/><path d="M32 15V53" stroke="#b99a6b" stroke-width="2"/><path d="M11 20q8-3 16 0M37 20q8-3 16 0" stroke="#c9b48a" stroke-width="1.6" fill="none"/><circle class="nw-eye" cx="21" cy="29" r="4" fill="#3b2a26"/><circle class="nw-eye" cx="43" cy="29" r="4" fill="#3b2a26"/><path d="M14 23q6-4 12 0M38 23q6-4 12 0" stroke="#3b2a26" stroke-width="2.4" fill="none" stroke-linecap="round"/><ellipse class="nw-mouth" cx="32" cy="41" rx="7" ry="3.4" fill="#a3402e"/></svg>`;

export default {
  id: 'ch5', index: 5, title: '立体书', subtitle: '别把书页弄湿', music: 'ch5',
  assets: ['vintage_flashlight', 'stationery_supplies'],

  build(game) {
    reseed(11);
    const { scene, world, stage, fx, audio, mats, players, assets } = game;
    const [bubu, tietie] = players;

    // ═════ 氛围 ═════
    const MOOD = [
      { background: '#1a120c', fog: ['#2c2118', 60, 210], hemi: ['#c2d3ea', '#7a6040', 1.05], sun: { color: '#ffe2c0', intensity: 3.7, dir: [0.56, 0.66, 0.42] }, exposure: 0.92, bloom: { strength: 0.45, threshold: 1.1 }, dof: { focusRange: 14, strength: 0.62 }, vignette: 0.28, tint: '#fffaf2', env: 0.45 },
      { background: '#101622', fog: ['#1b2736', 60, 210], hemi: ['#b4cdf0', '#4a5a74', 1.1], sun: { color: '#ffe8cc', intensity: 3.5, dir: [-0.54, 0.66, 0.45] }, exposure: 0.94, bloom: { strength: 0.5, threshold: 1.1 }, dof: { focusRange: 13, strength: 0.65 }, vignette: 0.28, tint: '#f8fbff', env: 0.5 },
      { background: '#1a1220', fog: ['#2a2030', 60, 200], hemi: ['#cbbfe6', '#6a4a50', 1.0], sun: { color: '#ffd2a0', intensity: 3.5, dir: [0.5, 0.7, 0.46] }, exposure: 0.92, bloom: { strength: 0.5, threshold: 1.1 }, dof: { focusRange: 15, strength: 0.6 }, vignette: 0.3, tint: '#fff8f4', env: 0.45 },
      { background: '#140c0c', fog: ['#24161a', 50, 190], hemi: ['#b6b8e0', '#5a3a34', 0.95], sun: { color: '#ffc898', intensity: 3.8, dir: [-0.62, 0.62, 0.34] }, exposure: 0.92, bloom: { strength: 0.6, threshold: 1.05 }, dof: { focusRange: 16, strength: 0.6 }, vignette: 0.32, tint: '#fff6ee', env: 0.6 },
      { background: '#1c1610', fog: ['#3a2f22', 50, 170], hemi: ['#e6dccb', '#8a7050', 1.0], sun: { color: '#ffe8cc', intensity: 3.1, dir: [0.42, 0.74, 0.5] }, exposure: 0.92, bloom: { strength: 0.5, threshold: 1.1 }, dof: { focusRange: 7, strength: 0.95 }, vignette: 0.36, tint: '#fff9ee', env: 0.45 },
    ];
    stage.setMood(MOOD[0]);
    game.setPath([[0, 0, 10], [0, 0, -60], [0, 0, -170], [0, 0, -340], [0, 0, -520], [0, 0, -800], [0, 0, -1040]]);
    game.speaker('book', { name: '旁白', svg: BOOK_SVG, voice: 'clock', pitch: 1.28 });

    // 页首检查点由翻页激活（半径 0），页中检查点等谜题解开
    const cps = [
      { pg: 0, z: 2, s: [-1.4, 1.4] }, { pg: 0, z: -56, s: [-1.4, 1.4], r: 7 },
      { pg: 1, z: 2, s: [-1.4, 1.4] }, { pg: 1, z: -36.5, s: [6, 8.4], r: 9 },
      { pg: 2, z: 2, s: [-6, 6] }, { pg: 2, z: -31, s: [-1.4, 1.4], r: 7 },
      { pg: 3, z: -1, s: [-1.4, 1.4] }, { pg: 3, z: -65, s: [-1.4, 1.4], r: 5 }, { pg: 3, z: -104, s: [-1.4, 1.4], r: 6 },
      { pg: 4, z: 2, s: [-1.4, 1.4] },
    ].map((c) => ({ ...c, obj: game.checkpoint({ pos: [0, 0, Z0[c.pg] + c.z], radius: 0, spawns: c.s.map((x) => [x, 0.05, Z0[c.pg] + c.z]), killY: c.pg === 3 ? -4.5 : -5 }) }));
    const PAGE_CP = [0, 2, 4, 6, 9];

    const S = { phase: 'intro', page: 0, turning: false, gap1: false, draw: false, tree: false, storm: false, far: false, gondola: 'pier', shuttle: false, step: 0, spine: false, fish: false, shaft: false, teeth: false, key: false, inkBridge: false, gates: [0, 0], chase: 'idle', fly: 'idle', calm: 0, end: false };
    const D = { S, cps, Z0 }; game.ch5 = D;

    // ═════ 小工具 ═════
    const tasks = [], tween = (sec, fn, done) => tasks.push({ t: 0, sec, fn, done });
    const waits = [], when = (test, fn) => waits.push({ test, fn });
    const both = (f) => players.every((p) => p.alive && f(p)), some = (f) => players.some((p) => p.alive && f(p));
    const sfx = (n, pos, o = {}) => audio.sfx(n, { pos, ...o });
    // 台词自己排队：一句说完再说下一句，免得互相顶掉
    const lines = []; let speaking = null;
    const pump = () => { if (speaking || !lines.length || S.end) return; const l = lines.shift(), k = (speaking = {}), done = () => { if (speaking === k) { speaking = null; pump(); } }; Promise.resolve(game.say(...l)).then(done, done); };
    const say = (who, t, sec) => { if (lines.length < 5) lines.push([who, t, sec]); pump(); };
    const hush = () => { lines.length = 0; speaking = null; game.ui.clearSay?.(); };
    const cpWhen = (i, test) => when(test, () => { cps[i].obj.radius = cps[i].r; });

    const atlas = new Atlas(4096), paper = createPaper(atlas), kit = () => new Kit(paper);
    const pages = Z0.map((z0, i) => { const g = new THREE.Group(); g.position.z = z0; g.visible = i === 0; scene.add(g); return { i, z0, g, stat: kit(), pieces: [], loose: [], mode: 'up', t: 99 }; });
    const cur = () => pages[S.page];
    const lz = (p) => p.pos.z - Z0[S.page];                                // 玩家在本页里的 z
    const here = (n) => S.page === n && S.phase === 'play' && !S.turning;
    const solid = (pg, pos, size, o = {}) => world.addBox({ pos: [pos[0], pos[1], pos[2] + pg.z0], size, ...o, data: { surface: 'paper', noCam: !!o.noCam } });
    const drum = (pg, pos, radius, height, o = {}) => world.addCylinder({ pos: [pos[0], pos[1], pos[2] + pg.z0], radius, height, ...o, data: { surface: 'paper', noCam: !!o.noCam } });
    const at = (pg, x, y, z) => V(x, y, z + pg.z0);
    const _a = V(), _b = V(), _c = V(), _d = V(), _r = V(), _v = V(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = V(1, 1, 1), _e = new THREE.Euler();
    const movers = [];                                                     // { pg, update }：只在所在页更新
    // 一件弹起的立体件：绕底边的折线从平放立起来
    const piece = (pg, k, pos, { fold = -1, axis = 'x', delay, cast = true } = {}) => {
      const g = new THREE.Group(); g.position.set(...pos); g.add(k.mesh({ cast })); pg.g.add(g);
      pg.pieces.push({ g, fold, axis, delay: delay ?? 0.15 + Math.max(0, -pos[2]) * 0.011 + rnd(0, 0.22), rung: true }); return g;
    };
    const poseOf = (pg) => { for (const q of pg.pieces) { const t = pg.t - q.delay, a = pg.mode === 'up' ? 1 - spring(t) : ease(clamp((pg.t - q.delay * 0.25) / 0.45, 0, 1)); q.g.rotation[q.axis] = q.fold * PI / 2 * a * 0.992; if (pg.mode === 'up' && t > 0 && !q.rung) { q.rung = true; if (rnd() < 0.6) sfx('paperUnfold', q.g.getWorldPosition(V()), { volume: 0.55, pitch: rnd(0.85, 1.25) }); } } };
    const popUp = (pg) => { pg.mode = 'up'; pg.t = 0; pg.pieces.forEach((q) => (q.rung = false)); poseOf(pg); };
    const foldDown = (pg) => { pg.mode = 'down'; pg.t = 0; sfx('paperUnfold', V(0, 0, pg.z0 - 40), { pitch: 0.7 }); };
    const setUp = (pg) => { pg.mode = 'up'; pg.t = 99; poseOf(pg); };

    // ═════ 画 ═════（轮廓 = 剪刀剪出来的形状）
    const fillAll = (g, b, c) => { g.fillStyle = c; g.fillRect(b[0] - 1, b[1] - 1, b[2] - b[0] + 2, b[3] - b[1] + 2); };
    const crown = (cy, rx, ry, tw = 0.45, n = 26, bump = 0.09) => { const p = [[-tw, 0], [tw, 0], [tw * 0.8, cy - ry * 0.9]]; for (let i = 0; i <= n; i++) { const a = -1.35 + (i / n) * (PI * 2 - 0.44), k = 1 + Math.sin(i * 1.9) * bump + rnd(-0.03, 0.03); p.push([Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]); } p.push([-tw * 0.8, cy - ry * 0.9]); return p; };
    const treeArt = (cy, rx, ry, col, fruit) => { const p = crown(cy, rx, ry); return atlas.art(p, 40, (g, b) => {
      fillAll(g, b, col); wash(g, rect(...b), col, 1.3); scribble(g, rect(b[0], cy - ry * 1.1, b[2], b[3]), shade(col, -0.22), { gap: 0.24, w: 0.17, a: 0.5 }); scribble(g, oval(-rx * 0.25, cy + ry * 0.3, rx * 0.5, ry * 0.45), shade(col, 0.3), { gap: 0.2, w: 0.14, a: 0.55, angle: 0.4 });
      patch(g, [[-0.6, -0.1], [0.6, -0.1], [0.4, cy - ry * 0.75], [-0.4, cy - ry * 0.75]], '#8a5a36', { lw: 0.06 });
      if (fruit) for (let i = 0; i < 6; i++) patch(g, oval(rnd(-0.65, 0.65) * rx, cy + rnd(-0.5, 0.6) * ry, 0.2), fruit, { s: 0.5, lw: 0.04 });
      line(g, p, shade(col, -0.62), 0.07, true);
    }); };
    const pinePts = [[-0.4, 0], [0.4, 0], [0.35, 1.2], [2.1, 1.0], [1.1, 2.9], [1.7, 2.8], [0.8, 4.6], [1.2, 4.6], [0.05, 7.1], [-1.3, 4.5], [-0.75, 4.6], [-1.8, 2.7], [-1.15, 2.9], [-2.0, 1.1], [-0.35, 1.2]];
    const A = {
      tree1: treeArt(4.3, 2.4, 2.2, '#6fa64a', '#c8402e'), tree2: treeArt(4.9, 1.7, 2.8, '#4f8f5c'), tree3: treeArt(3.6, 2.0, 1.7, '#a8b944', '#f0b92e'),
      pine: atlas.art(pinePts, 40, (g, b) => { fillAll(g, b, '#3f7d5e'); wash(g, rect(...b), '#3f7d5e', 1.3); scribble(g, rect(b[0], 1, b[2], b[3]), '#2c5f49', { gap: 0.22, w: 0.15, a: 0.6 }); patch(g, rect(-0.5, -0.1, 0.5, 1.25), '#8a5a36'); line(g, pinePts, '#1c3a30', 0.07, true); }),
    };
    const stripArt = (w, h, bumps, col, { ppu = 24, low = 0, line2, extra, sharp } = {}) => { // 一长条起伏的剪影
      const p = [[-w / 2, -low], [w / 2, -low]], n = Math.round(w * 1.2); for (let i = 0; i <= n; i++) { const x = w / 2 - (i / n) * w; p.push([x, h * bumps(x) + (sharp ? 0 : rnd(-0.03, 0.03))]); }
      return atlas.art(p, ppu, (g, b) => { fillAll(g, b, col); for (let x = b[0]; x < b[2]; x += h * 1.6) wash(g, rect(x, b[1], x + h * 1.9, b[3]), col, 0.8); scribble(g, rect(...b), shade(col, -0.18), { gap: 0.3, w: 0.2, a: 0.45, angle: 0.5 }); extra?.(g, b); line(g, p.slice(2), line2 ?? shade(col, -0.5), 0.09); });
    };
    const edgesArt = atlas.art(rect(0, 0, 8, 1.6), 64, (g, b) => { fillAll(g, b, '#eadcbb'); for (let y = 0; y < 1.6; y += 0.045) { g.strokeStyle = `rgba(110,78,44,${rnd(0.12, 0.5)})`; g.lineWidth = rnd(0.008, 0.022); g.beginPath(); g.moveTo(0, y); g.lineTo(4, y + rnd(-0.012, 0.012)); g.lineTo(8, y); g.stroke(); } });
    const signArt = (w, h, paint, col = '#f2e3bd', ppu = 62) => { const p = rect(-w / 2, 0, w / 2, h, 0.07); return atlas.art(p, ppu, (g, b) => { fillAll(g, b, col); wash(g, rect(...b), col, 0.7); paint(g, b); line(g, p, INK, 0.035, true); }); };
    const daisy = (c, ctr) => { const p = [[-0.05, 0], [0.05, 0], [0.05, 0.75]]; for (let i = 0; i <= 18; i++) { const a = -1.4 + i / 18 * 5.94, k = 0.34 + Math.sin(i * 2.05) * 0.1; p.push([Math.cos(a) * k, 1.12 + Math.sin(a) * k]); } p.push([-0.05, 0.75]); return atlas.art(p, 90, (g, b) => { fillAll(g, b, c); scribble(g, rect(b[0], 0.7, b[2], b[3]), shade(c, -0.2), { gap: 0.1, w: 0.07 }); g.fillStyle = '#5b9440'; g.fillRect(-0.06, -0.1, 0.12, 0.86); patch(g, oval(0, 1.12, 0.14), ctr, { s: 0.3, lw: 0.03 }); dashes(g, -0.1, 0.12, 0.1, 0.12, 0.02); }); };
    const RIB = ['#e2742c', '#1f8c84', '#f0b92e', '#c8402e'];
    const FLOWER = [daisy('#f4f0e6', '#f0b92e'), daisy('#ee7f95', '#f7e3a0'), daisy('#f0b03a', '#8a4a26')];

    // ═════ 书页（能走的面）═════
    const slab = (pg, x0, x1, za, zb, paint, { H = 5, y = 0, wax = 0.3 } = {}) => {
      const w = x1 - x0, d = za - zb, cx = (x0 + x1) / 2, cz = (za + zb) / 2, k = pg.stat;
      const top = new THREE.PlaneGeometry(w, d, Math.ceil(w / 1.1), Math.ceil(d / 1.1)); top.rotateX(-PI / 2);
      k.raw(top, (i, nx, ny, nz, x, _y, z) => [paint(x + cx, z + cz), null, wax], [cx, y, cz]);
      const side = (len, pos, ry) => { const g = new THREE.PlaneGeometry(len, H); k.raw(g, (i, nx, ny, nz, x, yy) => ['#fff6e2', edgesArt.uv((x / len + 0.5) * 8, (yy / H + 0.5) * 1.6), 0], pos, [0, ry, 0]); };
      side(w, [cx, y - H / 2, za], 0); side(w, [cx, y - H / 2, zb], PI); side(d, [x1, y - H / 2, cz], PI / 2); side(d, [x0, y - H / 2, cz], -PI / 2);
      solid(pg, [cx, y - H / 2, cz], [w, H, d]);
    };
    const wallsX = (pg, x, za, zb) => { for (const e of [-1, 1]) solid(pg, [e * (x + 0.5), 6, (za + zb) / 2], [1, 20, za - zb], { noCam: true }); };
    const backWall = (pg, z) => solid(pg, [0, 6, z + 0.5], [44, 20, 1], { noCam: true });

    // 书的外壳、桌子、昏暗的客厅：跟着当前这一页走
    const rig = new THREE.Group(); scene.add(rig);
    {
      const add = (geo, mat, pos, rot) => { const m = new THREE.Mesh(geo, mat); m.position.set(...pos); if (rot) m.rotation.set(...rot); m.receiveShadow = true; rig.add(m); return m; };
      const cover = mats.get('fabric', { color: '#7d2f2a' }), dark = new THREE.MeshStandardMaterial({ color: '#1a1512', roughness: 1 });
      const cv = new THREE.BoxGeometry(47, 0.7, 260); mats.worldUV(cv, 0.12); add(cv, cover, [0, -5.5, -60]);
      const tb = new THREE.PlaneGeometry(420, 460); mats.worldUV(tb, 0.05); add(tb, mats.get('wood'), [0, -6.2, -80], [-PI / 2, 0, 0]);
      for (const [x, y, z, w, h, d] of [[-110, 16, -150, 60, 46, 26], [-100, 34, -168, 50, 34, 10], [96, 10, -170, 80, 34, 30], [120, 40, -60, 22, 90, 70], [-130, 40, -30, 20, 90, 90]]) add(new THREE.BoxGeometry(w, h, d), dark, [x, y, z]);
      const lampM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb060').multiplyScalar(2.1), fog: false }); add(new THREE.CylinderGeometry(11, 17, 17, 32, 1, true), lampM, [74, 52, -176]); add(new THREE.CylinderGeometry(0.8, 0.8, 50, 8), dark, [74, 20, -176]);
      const c = document.createElement('canvas'); c.width = 256; c.height = 320; const g = c.getContext('2d'), q = g.createLinearGradient(0, 0, 0, 320); q.addColorStop(0, '#0f1a30'); q.addColorStop(1, '#3a5478'); g.fillStyle = q; g.fillRect(0, 0, 256, 320); g.strokeStyle = 'rgba(190,215,250,.35)'; for (let i = 0; i < 130; i++) { const x = rnd(0, 256), y = rnd(0, 320); g.lineWidth = rnd(0.5, 1.6); g.beginPath(); g.moveTo(x, y); g.lineTo(x - 3, y + rnd(8, 26)); g.stroke(); } g.fillStyle = '#05070c'; for (const x of [0, 122, 246]) g.fillRect(x, 0, 12, 320); for (const y of [0, 150, 310]) g.fillRect(0, y, 256, 11);
      const wt = new THREE.CanvasTexture(c); wt.colorSpace = THREE.SRGBColorSpace; add(new THREE.PlaneGeometry(70, 88), new THREE.MeshBasicMaterial({ map: wt, fog: false }), [-36, 50, -205]);
      if (assets.has('stationery_supplies')) { const m = assets.make('stationery_supplies'); m.scale.multiplyScalar(5); m.position.set(-40, -6.1, -34); m.rotation.y = 0.7; m.traverse((o) => { o.castShadow = false; }); rig.add(m); }
    }
    const sheetAtlas = new Atlas(2048), sheetArt = sheetAtlas.art(rect(0, 0, 22, 110), 18, (g, b) => { // 翻页的大纸：两面都看得见，所以不写字
      fillAll(g, b, '#f7ecd4'); for (let y = 0; y < 110; y += 22) wash(g, rect(0, y, 22, y + 24), '#f7ecd4', 0.6); line(g, rect(1.2, 1.2, 20.8, 108.8, 0.1), '#d98a5a', 0.16, true);
      for (let i = 0; i < 5; i++) { const y = 6 + i * 21; (i % 2 ? drawTin : drawFox)(g, 6.5, y, 5, { like: 0.7 }); patch(g, oval(16, y + 9, 1.7), '#f7cf4a', { s: 2, lw: 0.12 }); for (let j = 0; j < 4; j++) line(g, smooth([[11.5, y + 1 + j * 1.3], [14, y + 1.4 + j * 1.3], [16.5, y + 0.8 + j * 1.3], [19.5, y + 1.2 + j * 1.3]], 5, false), '#8fa6c8', 0.12); }
    });
    const sheet = createSheet(paper, sheetArt, sheetAtlas.texture()); scene.add(sheet);

    // ═════ 灯（一开始就建好，只调亮度）═════
    const torchSpot = stage.addLight({ type: 'spot', pos: [0, 1, 0], color: '#fff0c8', intensity: 0, distance: 46, target: [0, 0, -8], angle: 0.34 });
    const aux = stage.addLight({ type: 'point', pos: [0, 6, -20], color: '#ffc27a', intensity: 0, distance: 40 });
    const stageSpot = stage.addLight({ type: 'spot', pos: [0, 16, -1010], color: '#ffe0b0', intensity: 0, distance: 60, target: [0, 4, -1026], angle: 0.5 });

    // ═════ 剪刀 ═════
    const cuts = [];
    // 能剪的东西：pos 世界坐标；mark 有准星提示；fn 剪断后做什么
    const cuttable = (o) => {
      const c = { range: 5, on: true, ...o, at: () => (typeof o.pos === 'function' ? o.pos() : o.pos), ok: () => c.on && S.page === c.pg.i && !S.turning && (!o.can || o.can()) };
      c.cut = () => { if (!c.ok()) return; if (c.once !== false) c.on = false; const w = c.at().clone(); sfx('cut', w); fx.paper?.(w, 12); game.vibrate(0, 35); if (c.t) c.t.enabled = c.on; c.fn(); };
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
    let snapT = 9, aimT = 0; const snap = () => { snapT = 0; };
    const mini = { on: false, tap() {} };
    let teased = -99;
    function snip(p) {
      if (mini.on) return mini.tap(0);
      snap(); let best = null, bs = 9;
      for (const c of cuts) { if (!c.ok()) continue; const w = c.at(), dx = w.x - p.pos.x, dz = w.z - p.pos.z, d = Math.hypot(dx, dz), dy = Math.abs(w.y - p.pos.y - 0.7); if (d > c.range || dy > 4.6) continue; const a = Math.abs(wrapA(Math.atan2(dx, dz) - p.yaw)); if (d > 1.4 && a > 0.62) continue; const s = d * 0.3 + a; if (s < bs) { bs = s; best = c; } }
      if (best) { p.aim = best.at().clone(); aimT = 0.3; best.cut(); return; }
      const tip = V(p.pos.x + Math.sin(p.yaw) * 1.1, p.pos.y + 0.75, p.pos.z + Math.cos(p.yaw) * 1.1);
      p.aim = tip.clone().add(V(Math.sin(p.yaw), 0, Math.cos(p.yaw))); aimT = 0.25;
      sfx('cut', p.pos, { pitch: 1.25, volume: 0.6 }); fx.paper?.(tip, 4);
      const m = tietie; if (m.alive && !m.rider && !p.rider && m.pos.distanceTo(p.pos) < 2 && !m.locked) { m.launch([Math.sin(p.yaw) * 2, 5, Math.cos(p.yaw) * 2]); if (game.time - teased > 25) { teased = game.time; say('tietie', '别剪我。我是铁的。', 1.8); } }
    }
    game.tool(0, { label: '剪刀', model: sciG, pose: 'aim', hideLine: true, onPress: snip });

    // ═════ 手电 ═════
    const torch = { on: false, from: V(), dir: V(0, 0, -1), len: 20, half: 0.3, boost: false, k: 0, cone: null };
    const interests = [];                                                  // 手电会自动对准的东西：{ pg, at(), r, ok?, any? }
    const inks = [];
    const torchG = new THREE.Group();
    if (assets.has('vintage_flashlight')) { const m = assets.make('vintage_flashlight'); m.scale.multiplyScalar(0.14); const h = new THREE.Group(); h.add(m); torchG.add(h); torchG.userData.real = h; const bb = new THREE.Box3().setFromObject(m), c = bb.getCenter(V()); m.position.sub(c); h.position.z = 0.2; } else {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.5, 20), mats.get('paintRed')); b.rotation.x = PI / 2; b.position.z = 0.12; const h = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.08, 0.2, 24), mats.get('steel')); h.rotation.x = PI / 2; h.position.z = 0.46; torchG.add(b, h);
    }
    const lensM = new THREE.MeshBasicMaterial({ color: '#4a4438' }), lens = new THREE.Mesh(new THREE.CircleGeometry(0.12, 24), lensM); lens.position.z = 0.64; torchG.add(lens);
    game.tool(1, {
      label: '手电', model: torchG, pose: 'aim', hideLine: true,
      onPress(p) { if (mini.on) return mini.tap(1); torch.on = true; torch.dir.set(Math.sin(p.yaw), -0.05, Math.cos(p.yaw)); sfx('flashOn', p.pos); },
      onHold(p, dt) {
        if (mini.on || !torch.on) return;
        p.slow = S.page === 3 ? 0.62 : 0.5; if (p.grounded && !p.rider && overEdge(p)) p.slow = 0; // 举着手电时不会自己走下桌沿，原地转身照样行
        const s = p.avatar.socket('tool') ?? p.avatar.socket('hand'); s ? s.getWorldPosition(torch.from) : torch.from.set(p.pos.x, p.pos.y + 0.8, p.pos.z);
        let best = null, bs = 1e9;
        // 搭档踩在墨水平台上：照他脚下和你面朝的下一块；搭档在半空：照他要落的那块
        const under = bubu.alive ? inks.find((k) => k.col && k.pg.i === S.page && bubu.ground === k.col) : null, air = bubu.alive && !bubu.grounded && inks.some((k) => k.col && k.pg.i === S.page && Math.hypot(k.w.x - bubu.pos.x, k.w.z - bubu.pos.z) < 5);
        const mate = under || air ? bubu : null; if (air) _d.copy(bubu.pos).addScaledVector(bubu.vel, 0.22).setY(0);
        for (const it of interests) {
          if (it.pg.i !== S.page || (it.ok && !it.ok())) continue;
          _a.copy(it.at()).sub(torch.from); const d = _a.length(); if (d > torch.len + it.r) continue;
          const w = it.at(), hx = w.x - p.pos.x, hz = w.z - p.pos.z, hd = Math.hypot(hx, hz), a = Math.abs(wrapA(Math.atan2(hx, hz) - p.yaw)); if (a > (it.any ? 4 : hd < 1.8 ? 1.25 : 0.68)) continue; // 角度从身体算：贴着东西站时灯口会越过它
          const sc = a + d * 0.014 + (it.any ? 0.7 : 0) + (it.ink && it === under ? 1.2 : 0) + (it.ink && mate ? (air ? it.at().distanceTo(_d) * 0.16 : it.at().distanceTo(mate.pos) * 0.04) - 0.3 + (it.at().z > mate.pos.z + 0.8 ? 0.4 : 0) : 0) + (it.w8 ?? 0); if (sc < bs) { bs = sc; best = it; }
        }
        if (best) { _b.copy(best.at()); if (mate && best.ink && best.at().distanceTo(mate.pos) < 9) _b.lerp(mate.pos, air ? 0.25 : 0.45); } // 搭档脚下和下一块一起照住
        if (best && Math.hypot(best.at().x - p.pos.x, best.at().z - p.pos.z) < 1.8) torch.from.set(p.pos.x, p.pos.y + 0.9, p.pos.z);
        if (!best) { const r = S.page === 3 ? 9 : 10; _b.set(p.pos.x + Math.sin(p.yaw) * r, p.pos.y + 0.4, p.pos.z + Math.cos(p.yaw) * r); }
        torch.aimed = best;
        _a.copy(_b).sub(torch.from).normalize(); torch.dir.lerp(_a, 1 - Math.exp(-dt * 13)).normalize();
        p.aim = (p.aim ?? V()).copy(torch.from).addScaledVector(torch.dir, 6);
      },
      onRelease(p) { if (torch.on) sfx('flashOff', p.pos); torch.on = false; torch.aimed = null; p.aim = null; p.slow = 1; },
    });
    const DOWN = V(0, -1, 0);
    function overEdge(p) { const { x, y } = p.input, c = game.cameraYaw(p.id), fx = Math.sin(c), fz = Math.cos(c), mx = -fz * x - fx * y, mz = fx * x - fz * y, l = Math.hypot(mx, mz); return l > 0.05 && !world.raycast(_a.set(p.pos.x + mx / l * 0.6, p.pos.y + 0.5, p.pos.z + mz / l * 0.6), DOWN, 2.3); }
    // 某点（半径 r）在不在光里
    const lit = (pos, r = 0) => { if (!torch.on) return false; _c.copy(pos).sub(torch.from); const d = _c.length(); if (d < 0.8 + r) return true; if (d > torch.len + r) return false; return Math.acos(clamp(_c.dot(torch.dir) / d, -1, 1)) < torch.half + Math.atan(r / d); };
    D.torch = torch; D.lit = lit;

    // 隐形墨水：在光里显形、变实心，移开 0.4 秒后消失
    const inkMat = () => paper.make({ transparent: true, opacity: 0, emissive: new THREE.Color('#5fa8ff'), emissiveIntensity: 0 });
    const STUMP = atlas.art(oval(0, 0, 1.25, 1.25, 26, 0.035), 80, (g, b) => { fillAll(g, b, '#c9d6ff'); wash(g, rect(...b), '#b4c6ff'); for (let q = 0.82; q > 0.1; q -= 0.2) line(g, oval(rnd(-0.05, 0.05), 0, 1.25 * q, 1.25 * q, 22, 0.05), '#2f4fc0', 0.045, true); line(g, oval(0, 0, 1.19, 1.19, 26, 0.02), '#22399a', 0.07, true); });
    const dashG = (() => { const k = kit(); for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2; k.box(0.42, 0.01, 0.07, '#6f8fe8', [Math.sin(a) * 1.2, 0, Math.cos(a) * 1.2], [0, a, 0], { wax: 0 }); } return k; })().mesh({ cast: false }).geometry;
    const dashM = new THREE.MeshBasicMaterial({ color: '#7f9ff2', transparent: true, opacity: 0.3, depthWrite: false });
    const inkPlat = (pg, x, y, z, r = 1.25) => {
      const k = kit(); k.card(STUMP, [0, -0.1, 0], [-PI / 2, 0, 0], { d: 0.2, s: r / 1.25, back: '#8fa6ea', edge: '#dfe7ff', wax: 0.1 });
      const mesh = k.mesh({ mat: inkMat(), cast: false }); mesh.position.set(x, y, z); mesh.visible = false; pg.g.add(mesh);
      const hint = new THREE.Mesh(dashG, dashM); hint.position.set(x, y - 0.02, z); hint.scale.setScalar(r / 1.25); pg.g.add(hint);
      const col = drum(pg, [x, y - 0.15, z], r, 0.3, { oneWay: true, noCam: true }); col.enabled = false;
      const o = { pg, mesh, hint, col, at: () => o.w, w: at(pg, x, y, z), r, hot: 0, k: 0, ink: true }; inks.push(o); interests.push(o); return o;
    };
    // 只是看的隐形画
    const inkSign = (pg, art, pos, rot = [0, 0, 0]) => { const k = kit(); k.card(art, [0, 0, 0], [0, 0, 0], { d: 0.02, back: '#dfe7ff' }); const mesh = k.mesh({ mat: inkMat(), cast: false }); mesh.position.set(...pos); mesh.rotation.set(...rot); mesh.visible = false; pg.g.add(mesh); const o = { pg, mesh, w: at(pg, pos[0], pos[1] + 1, pos[2]), at: () => o.w, r: 1, hot: 0, k: 0, w8: 0.15 }; inks.push(o); interests.push(o); return o; };

    // ═════ 会倒的纸板桥：底边铰在 z，朝 dir 倒 ═════
    const fallBridge = (pg, { x = 0, z, len, w, dir = -1, build }) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); const k = kit(); build(k); g.add(k.mesh()); pg.g.add(g);
      const col = solid(pg, [x, -0.09, z + dir * len / 2], [w, 0.24, len]); col.enabled = false;
      const stand = solid(pg, [x, 5, z], [w, 10, 0.4], { noCam: true });
      const b = { g, a: 0, w: 0, state: 'up', col, stand, pg, drop(now) { if (b.state !== 'up') return; b.state = 'fall'; stand.enabled = false; b.w = 0.25; if (now) { b.a = PI / 2; b.w = 0; b.state = 'down'; col.enabled = true; g.rotation.x = dir * PI / 2; g.position.y = 0.05; } else sfx('paperRip', at(pg, x, 1, z)); },
        update(dt) { if (b.state !== 'fall') return; b.w += 4.6 * Math.sin(Math.max(b.a, 0.08)) * dt; b.a += b.w * dt; if (b.a >= PI / 2) { b.a = PI / 2; const e = at(pg, x, 0, z + dir * (len - 0.6)); if (b.w > 1) { sfx('land', e, { volume: 1 }); sfx('paperUnfold', e, { pitch: 0.7 }); fx.dust(e, 3); fx.paper?.(e, 14); game.shake(0.35, e); } b.w *= -0.22; if (Math.abs(b.w) < 0.12) { b.state = 'down'; b.w = 0; } col.enabled = true; } g.rotation.x = dir * b.a; g.position.y = 0.05 * b.a / (PI / 2); } };
      movers.push(b); return b;
    };

    // 小花：能剪，剪了就倒，过一会儿自己粘回去
    const flowers = (pg, list) => {
      FLOWER.forEach((art, n) => {
        const mine = list.filter((_, i) => i % 3 === n); if (!mine.length) return; const k = kit(); k.card(art, [0, 0, 0], [0, 0, 0], { d: 0.05, wax: 0.2 });
        const geo = k.mesh().geometry, im = new THREE.InstancedMesh(geo, paper.mat, mine.length); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; pg.g.add(im);
        const st = mine.map(([x, z]) => ({ x, z, a: 0, t: -1, ry: rnd(-0.4, 0.4), s: rnd(0.8, 1.25) }));
        const put = (i) => { const q = st[i]; _m.compose(_a.set(q.x, 0.02, q.z), _q.setFromEuler(_e.set(q.a, q.ry, 0)), _s.setScalar(q.s)); im.setMatrixAt(i, _m); im.instanceMatrix.needsUpdate = true; _s.set(1, 1, 1); };
        st.forEach((q, i) => { put(i); cuttable({ pg, pos: at(pg, q.x, 0.4, q.z), range: 1.9, once: false, can: () => q.t < 0, fn() { q.t = 0; } }); });
        movers.push({ pg, update(dt) { st.forEach((q, i) => { if (q.t < 0) return; q.t += dt; q.a = q.t < 9 ? -PI / 2 * Math.min(1, (q.t * 2.2) ** 2) : -PI / 2 * (1 - spring(q.t - 9)); if (q.t > 10.6) { q.t = -1; q.a = 0; } put(i); }); } });
      });
    };
    // 贴在地上的小剪纸（叶子、石子、贝壳、星星），不挡路
    const stick = (() => { const mk = (p, c, f) => atlas.art(p, 70, (g, b) => { fillAll(g, b, c); wash(g, rect(...b), c); f?.(g, b); line(g, p, shade(c, -0.5), 0.035, true); }); const star = []; for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2 + 0.3, q = i % 2 ? 0.2 : 0.46; star.push([Math.cos(a) * q, Math.sin(a) * q]); }
      const leaf = smooth([[-0.45, 0], [-0.1, 0.2], [0.45, 0.02], [-0.05, -0.2]], 5); return { leafA: mk(leaf, '#d9822e', (g) => line(g, [[-0.45, 0], [0.4, 0.02]], '#8a4a1a', 0.03)), leafB: mk(leaf, '#6f9c3e', (g) => line(g, [[-0.45, 0], [0.4, 0.02]], '#3f6424', 0.03)), stone: mk(oval(0, 0, 0.42, 0.3, 12, 0.1), '#b9b2a6'), stone2: mk(oval(0, 0, 0.28, 0.24, 10, 0.12), '#cfc4ae'), shell: mk([[-0.08, -0.25], [0.08, -0.25], [0.36, 0.1], [0.22, 0.28], [0, 0.34], [-0.22, 0.28], [-0.36, 0.1]], '#f0b8a0', (g) => { for (const x of [-0.2, 0, 0.2]) line(g, [[0, -0.22], [x, 0.26]], '#b86a54', 0.025); }), star: mk(star, '#e8a83a'), tuft: mk([[-0.3, -0.1], [-0.36, 0.4], [-0.12, 0.05], [0, 0.55], [0.1, 0.05], [0.36, 0.42], [0.3, -0.1]], '#6d9a3c'), paw: mk(oval(0, 0, 0.3, 0.26, 12, 0.05), '#d8b070') }; })();
    const litter = (pg, names, n, x0, x1, zs) => { for (let i = 0; i < n; i++) { const z = zs[i % zs.length], e = i % 2 ? 1 : -1, a = stick[names[i % names.length]]; pg.stat.card(a, [e * rnd(x0, x1), 0.02 + (i % 5) * 0.004, rnd(z[0], z[1])], [-PI / 2, 0, rnd(-2.6, 2.6)], { d: 0.035, s: rnd(0.7, 1.35), wax: 0.3 }); } };
    // 铅笔打的格子
    const ruled = (pg, x0, x1, za, zb, gap, c, w = 0.035) => { for (let x = x0; x <= x1 + 0.01; x += gap) pg.stat.box(w, 0.012, za - zb, c, [x + rnd(-0.04, 0.04), 0.004, (za + zb) / 2], [0, rnd(-0.004, 0.004), 0], { wax: 0 }); for (let z = za; z >= zb - 0.01; z -= gap) pg.stat.box(x1 - x0, 0.012, w, c, [(x0 + x1) / 2, 0.005, z + rnd(-0.04, 0.04)], [0, rnd(-0.003, 0.003), 0], { wax: 0 }); };
    // 过关的页角
    const cornerArt = signArt(3.4, 2.5, (g) => { text(g, '翻 页', -0.1, 1.72, 0.8, '#b8321e', 0.04); line(g, [[-1.1, 0.75], [1.0, 0.8]], '#b8321e', 0.12); line(g, [[0.5, 1.15], [1.1, 0.8], [0.5, 0.42]], '#b8321e', 0.12); });
    const exits = [];
    const exitAt = (pg, z, next) => {
      const k = kit(); k.card(cornerArt, [0, 0.9, 0], [0, 0, 0.03], { both: true }); k.box(0.16, 1.1, 0.1, '#b98a55', [0, 0.5, -0.1]); piece(pg, k, [4.6, 0, z - 2.2]);
      const ring = kit(); for (let i = 0; i < 22; i++) { const a = i / 22 * PI * 2; ring.box(0.5, 0.03, 0.14, i % 2 ? '#e0702a' : '#1f8c84', [Math.sin(a) * 3.3, 0.02, z + Math.cos(a) * 3.3], [0, a, 0], { wax: 0.5 }); } pg.g.add(ring.mesh({ cast: false }));
      exits.push({ pg, pos: at(pg, 0, 0, z), next, told: false });
    };
    const buttons = (pg, list) => { for (const [x, y, z] of list) { const n = scene.children.length; game.collect({ pos: [x, y, z + pg.z0], kind: 'button' }); for (const m of scene.children.slice(n)) { m.visible = pg.i === 0; pg.loose.push(m); } } };

    // ════════════════ 页一：森林 ════════════════
    const p1 = pages[0];
    {
      const pth = (x, z) => 1 - smoothstep(Math.abs(x + Math.sin(z * 0.16) * 1.3), 2.6, 4.2), g1 = (x, z) => mixC(mixC('#93b75c', '#b7cc6e', blot(x, z) * 0.5 + 0.5), mixC('#f3e2b4', '#e8cf97', blot(z, x) + 0.4), pth(x, z));
      slab(p1, -21, 21, 9, -12, g1); slab(p1, -21, 21, -24, -40, g1); slab(p1, -21, 21, -52, -66, g1); slab(p1, -21, 21, -84, -99, g1);
      wallsX(p1, 12.5, 9, -99); backWall(p1, 7.5); solid(p1, [0, 6, -97.5], [44, 20, 1], { noCam: true });
      // 沟里的纸水
      const riv = [0, 1, 2].map((i) => stripArt(44, 1.2, (x) => 0.75 + 0.25 * Math.sin(x * 1.25 + i * 2), ['#4f97c4', '#3b7fb4', '#6fb2d6'][i], { low: 1.6 }));
      for (const [a, b, dz] of [[-13, -23.5, 2.6], [-41, -51.5, 2.6], [-67, -83.5, 2.75]]) for (let z = a, i = 0; z > b; z -= dz, i++) p1.stat.card(riv[i % 3], [i % 2 ? 1 : -1, -3.6 + (i % 2) * 0.3, z], [0, 0, 0], { d: 0.12, back: '#2f6a9a' });
      // 两边一层一层的树
      const T = [A.tree1, A.tree2, A.tree3, A.pine];
      let n = 0; for (const e of [-1, 1]) for (const [x, zs] of [[14.4, [4, -6, -29, -38, -55, -64, -87, -95]], [18.2, [0, -9, -26, -34, -58, -90]]]) for (let i = 0; i < zs.length; i += 2) {
        const k = kit(), z = zs[i]; for (const q of [0, 1]) { const zz = zs[i + q]; if (zz === undefined) continue; k.card(T[n++ % 4], [rnd(-0.9, 0.9), 0, zz - z], [0, rnd(-0.12, 0.12), 0], { s: rnd(0.95, 1.4) * (x > 16 ? 1.25 : 0.95), d: 0.18, tint: x > 16 ? '#b9c8c0' : '#ffffff' }); } piece(p1, k, [e * x, 0, z]);
      }
      const hill = (h, col, f, x) => stripArt(56, h, (t) => 0.62 + 0.3 * Math.sin(t * f + x) + 0.08 * Math.sin(t * f * 2.7), col, { ppu: 20 });
      for (const [h, col, f, x, z] of [[9, '#5f9a5a', 0.17, 0, -101], [14, '#7fb0a0', 0.13, 2, -106], [19, '#a7c6d8', 0.1, 4, -112]]) { const k = kit(); k.card(hill(h, col, f, x), [0, 0, 0], [0, 0, 0], { d: 0.3 }); piece(p1, k, [0, -0.3, z], { delay: 0.9 + z * -0.004 }); }
      const bush = [0, 1].map((i) => stripArt(7, 1.6, (x) => Math.max(0.12, Math.sqrt(Math.max(0, 1 - (x / 3.5) ** 2)) * (0.8 + 0.2 * Math.sin(x * 4 + i))), i ? '#6a9f48' : '#88b04c', { ppu: 40 }));
      for (const [x, z] of [[-11.4, -11], [11.2, -10.8], [-10.8, -24.8], [11.6, -39], [-11.2, -52.8], [11.3, -65], [-11.4, -85], [11.2, -85.4]]) p1.stat.card(bush[Math.abs(z) % 2 | 0], [x, 0, z], [0, 0, 0], { d: 0.14 });
      flowers(p1, Array.from({ length: 27 }, (_, i) => { const e = i % 2 ? 1 : -1, z = [[7, -11], [-25, -39], [-53, -65], [-86, -96]][i % 4]; return [e * rnd(4.8, 11.8), rnd(...z)]; }));
      litter(p1, ['leafA', 'tuft', 'stone', 'leafB', 'tuft', 'stone2'], 92, 1.2, 11.6, [[8, -11.4], [-24.6, -39], [-52.6, -65.4], [-84.6, -97]]);
      // 牌子：第一次看见那两个家伙，画得很丑
      const s1 = signArt(4.2, 3, (g) => { drawFox(g, -0.9, 0.42, 1.9, { like: 0.1 }); drawTin(g, 1.0, 0.4, 1.9, { like: 0.1 }); }); const k1 = kit(); k1.card(s1, [0, 1, 0], [0, 0, -0.04]); for (const x of [-1.3, 1.3]) k1.box(0.18, 1.3, 0.12, '#b98a55', [x, 0.6, -0.12]); piece(p1, k1, [-6.6, 0, -8.5]);
      inkSign(p1, signArt(3.6, 2, (g) => { text(g, '不许偷看！', 0, 1.3, 0.62, '#2f4fc0', 0.05); text(g, '——小满', 0.6, 0.55, 0.42, '#2f4fc0'); }, '#cdd9ff'), [-9, 0.7, -64]);
      exitAt(p1, -92, 1);
    }
    // ① 断桥：按"喊"抗议，旁白改口，桥就补上了
    const plank = stripArt(2.1, 5, () => 1, '#d9a866', { ppu: 46, sharp: true, extra: (g, b) => { for (let i = 0; i < 5; i++) line(g, [[b[0], i * 1.0 + 0.5], [b[2], i * 1.0 + 0.5 + rnd(-0.1, 0.1)]], '#8a5a32', 0.05); } });
    const planks = []; // 6 块板：头尾两块本来就在，中间四块是改口之后弹出来的
    for (let i = 0; i < 6; i++) { const k = kit(), g = new THREE.Group(); k.card(plank, [0, 0, 0], [-PI / 2, 0, PI / 2], { d: 0.16, back: '#b98a55' }); k.list[0].translate(2.5, 0, 0); g.add(k.mesh()); g.position.set(0, -0.06, -13.05 - i * 2); p1.g.add(g); const col = solid(p1, [0, -0.1, -13.0 - i * 2], [5, 0.24, 2.08]); planks.push({ g, col, i, mid: i > 0 && i < 5 }); if (i > 0 && i < 5) { g.rotation.x = 1.45; g.position.y = -1.6; col.enabled = false; } }
    const fixGap = (now) => {
      if (S.gap1) return; S.gap1 = true;
      planks.filter((q) => q.mid).forEach((q, n) => { const d = now ? 0 : 0.35 + n * 0.22; tween(d + (now ? 0.01 : 1.1), (k) => { const t = k * (d + 1.1) - d, s = now ? 1 : spring(t); q.g.rotation.x = 1.45 * (1 - s); q.g.position.y = lerp(-1.6, -0.06, clamp(s, 0, 1.2)); if (t > 0.3 || now) q.col.enabled = true; if (t > 0 && !q.s) { q.s = true; if (!now) { sfx('paperUnfold', at(p1, 0, 0, -13 - q.i * 2), { pitch: 0.9 + n * 0.12 }); fx.dust(at(p1, 0, 0, -13 - q.i * 2), 1); } } }); });
    };
    let gapTold = false;
    game.on('shout', (p) => {
      if (here(0) && !S.gap1 && !S.gapAsk && lz(p) < -5 && lz(p) > -14.5) { S.gapAsk = true; hush(); say('bubu', '断桥？！那我们怎么过？', 1.8); say('book', '……好吧。一座勉强能走的桥。', 2.6); tween(1.9, () => {}, () => { fixGap(); game.objective(''); }); }
      else if (here(1) && !S.storm && lz(p) > -9) stormOn();
    });
    // ② 吊桥：剪开虚线
    const drawArt = (() => { const p = rect(-2.6, 0, 2.6, 13, 0.05); return atlas.art(p, 48, (g, b) => { fillAll(g, b, '#dcae6c'); wash(g, rect(...b), '#dcae6c'); for (let y = 1.6; y < 13; y += 1.3) line(g, [[-2.6, y], [2.6, y + rnd(-0.08, 0.08)]], '#8a5a32', 0.07); scribble(g, rect(...b), '#c08a48', { gap: 0.3, w: 0.16, a: 0.4 }); text(g, '桥', 0, 8.6, 2.6, '#a3402e', 0.06); dashes(g, -2.6, 0.95, 2.6, 0.95, 0.1); text(g, '✂', -2.0, 1.45, 0.9, '#c8321e'); line(g, p, INK, 0.08, true); }); })();
    const bridge2 = fallBridge(p1, { z: -40.2, len: 13, w: 5.2, build: (k) => k.card(drawArt, [0, 0, 0], [0, 0, 0], { d: 0.2 }) });
    { const k = p1.stat; for (const e of [-1, 1]) { k.box(0.9, 4.2, 0.9, '#8fa0a8', [e * 3.4, 2.1, -39.4], [0, 0, 0], { edge: '#c9d2d4' }); solid(p1, [e * 3.4, 2.1, -39.4], [0.9, 4.2, 0.9]); } k.box(8.4, 0.5, 1, '#c8402e', [0, 4.4, -39.4]); }
    const cBridge = cuttable({ pg: p1, pos: at(p1, 0, 1.2, -40.1), range: 6, mark: '剪开虚线', can: () => bubu.pos.z < -24, fn() { S.draw = true; bridge2.drop(); game.objective(''); } });
    // ③ 隐形木桩过河，对岸的大树
    const stumps = [[-2.4, -68.6], [1, -70.9], [3.8, -74], [0.8, -77.2], [-2, -80.6]].map(([x, z]) => inkPlat(p1, x, 0, z, 1.65));
    const bigTree = (() => { const p = [[-1.5, 0], [1.5, 0], [1.35, 11.5], ...smooth([[3.2, 12.4], [3.7, 15], [2.4, 18.2], [0, 19.4], [-2.6, 18], [-3.6, 15], [-3.1, 12.4]], 5, false), [-1.35, 11.5]]; return atlas.art(p, 40, (g, b) => { fillAll(g, b, '#7fae4a'); wash(g, rect(b[0], 11, b[2], b[3]), '#7fae4a', 1.2); scribble(g, rect(b[0], 11, b[2], b[3]), '#5b8c3a', { gap: 0.3, w: 0.2 }); for (let i = 0; i < 7; i++) patch(g, oval(rnd(-2.4, 2.4), rnd(13, 18), 0.32), '#c8402e', { s: 0.6 }); patch(g, rect(-1.7, -0.2, 1.7, 11.9), '#b07a48', { s: 2, lw: 0.08 }); for (let y = 1.4; y < 11; y += 0.9) line(g, [[-1.2, y], [1.2, y + rnd(-0.3, 0.3)]], '#7a4e2a', 0.05); dashes(g, -1.5, 0.95, 1.5, 0.95, 0.1); line(g, p, '#4a3020', 0.09, true); }); })();
    const treeBridge = fallBridge(p1, { x: 0, z: -85.8, len: 20.3, w: 2.9, dir: 1, build: (k) => k.card(bigTree, [0, 0, 0], [0, 0, 0], { d: 0.24, s: 1.05, both: true }) });
    const cTree = cuttable({ pg: p1, pos: at(p1, 0, 1.2, -85.8), range: 5.5, mark: '剪倒大树', can: () => bubu.pos.z < -83.6, fn() { S.tree = true; treeBridge.drop(); say('bubu', '倒——啦——！', 1.6); game.objective('铁铁：踩着大树过来'); } });
    buttons(p1, [[-9.6, 0.8, -28], [9.8, 0.8, -60], [3.8, 1.3, -74]]);
    // 彩蛋：太阳是用绳子挂着的
    const sunG = new THREE.Group(); { const p = []; for (let i = 0; i < 28; i++) { const a = i / 28 * PI * 2, r = i % 2 ? 2.2 : 3.1; p.push([Math.cos(a) * r, Math.sin(a) * r]); } const art = atlas.art(p, 34, (g, b) => { fillAll(g, b, '#f0b02e'); scribble(g, rect(...b), '#e2842a', { gap: 0.25, w: 0.18 }); patch(g, oval(0, 0, 1.9), '#f7cf4a', { s: 1.4, lw: 0.08 }); for (const e of [-1, 1]) patch(g, oval(e * 0.6, 0.35, 0.16), INK, { s: 0.3 }); line(g, smooth([[-0.7, -0.35], [0, -0.75], [0.7, -0.35]], 5, false), INK, 0.1); }); const k = kit(); k.card(art, [0, 0, 0]); sunG.add(k.mesh()); sunG.position.set(9, 13, -46); p1.g.add(sunG); }
    const sunLine = fx.thread(), pegW = at(p1, 9.4, 0.7, -34); p1.stat.box(0.5, 0.9, 0.5, '#b98a55', [9.4, 0.45, -34]);
    let sunT = -1, sunBack = false;
    cuttable({ pg: p1, pos: pegW, range: 3, mark: '剪断？', once: false, can: () => sunT < 0, fn() { sunT = 0; sunBack = false; hush(); say('book', '等等，那根绳子是——', 1.2); stage.setMood({ sun: { color: '#7f97d8', intensity: 1.5 }, exposure: 0.8 }, 0.8); tween(2.4, () => {}, () => say('bubu', '……我什么都没剪。', 1.8)); } });
    movers.push({ pg: p1, update(dt, t) {
      if (sunT >= 0) { sunT += dt; if (sunT < 5) { sunG.position.y = Math.max(-9, 13 - 15 * sunT * sunT); sunG.rotation.z = sunT * 1.2; } else { sunG.position.y = lerp(-9, 13, spring((sunT - 5) * 0.8)); sunG.rotation.z = 0; if (!sunBack) { sunBack = true; stage.setMood(MOOD[0], 1.2); say('book', '第二天，太阳照常升起。哼。', 2.6); } if (sunT > 7.5) sunT = -1; } }
      else sunG.rotation.z = Math.sin(t * 0.8) * 0.06;
      sunLine.visible = !S.turning && sunT < 0; if (sunLine.visible) sunLine.set(pegW, _a.set(9, 16, p1.z0 - 46), 0.02);
    } });

    // ════════════════ 页二：大海 ════════════════
    const p2 = pages[1];
    const sand = (x, z) => mixC('#f0dca8', '#e2c184', blot(x, z) * 0.5 + 0.5);
    const waves = [], boats = [], reefs = [];
    {
      slab(p2, -13, 13, 9, -8, sand); slab(p2, -11, 11, -33, -47, sand); slab(p2, -11, 11, -77, -92, sand); backWall(p2, 7.5); wallsX(p2, 12.5, 9, -8); wallsX(p2, 10.6, -77, -92); solid(p2, [0, 6, -90.5], [44, 20, 1], { noCam: true });
      const wv = [0, 1, 2, 3].map((i) => stripArt(64, 1.5, (x) => 0.62 + 0.38 * Math.pow(Math.abs(Math.sin(x * 0.52 + i)), 0.7), ['#3f86c0', '#5ba3cf', '#2f6fa8', '#7cbad8'][i], { low: 2.4, ppu: 19, line2: '#f4f8f6' }));
      const wave = (z, i, amp, sp, y = -2.3) => { const k = kit(); k.card(wv[i % 4], [0, 0, 0], [0, 0, 0], { d: 0.16, back: '#24598a' }); const m = k.mesh(); m.position.set(0, y, z); p2.g.add(m); waves.push({ m, amp, sp, ph: i * 1.7, y, z }); };
      let i = 0; for (let z = -9.4; z > -33; z -= 2.25) wave(z, i++, 2.6, 0.55 + (i % 3) * 0.12); for (let z = -49; z > -77; z -= 3.5) wave(z, i++, 2.2, 0.5 + (i % 3) * 0.1); for (const z of [-95, -99, -104]) wave(z, i++, 3, 0.4, -1.4);
      litter(p2, ['shell', 'star', 'stone2', 'stone', 'shell'], 54, 0.8, 10.4, [[8, -7.4], [-33.6, -46.4], [-77.6, -90]]);
      // 五排纸船
      [[-11.4, '#c8402e'], [-15.9, '#1f8c84'], [-20.4, '#f0b92e'], [-24.9, '#c8402e'], [-29.4, '#4f6fc0']].forEach(([z, c], n) => { for (const x0 of [-9.5, 0, 9.5]) { const k = boatKit(kit(), '#f6efdf', c), g = new THREE.Group(); g.add(k.mesh()); p2.g.add(g); boats.push({ g, z, x0, n, col: solid(p2, [x0, -0.15, z], [3.5, 0.3, 2.75], { moving: true }) }); } });
      // 小岛、灯塔
      const k = p2.stat; for (let j = 0; j < 5; j++) k.geo(new THREE.CylinderGeometry(2.3 - j * 0.02, 2.4 - j * 0.02, 1.4, 28), j % 2 ? '#c8402e' : '#f4ead2', [-6.4, 0.7 + j * 1.4, -41.5], undefined, undefined, 0.5);
      k.geo(new THREE.CylinderGeometry(2.7, 2.7, 0.16, 28), '#e8c98e', [-6.4, 6.96, -41.5]); drum(p2, [-6.4, 3.52, -41.5], 2.55, 7.04);
      for (const [x, z, h] of [[3.6, -38.6, 1.4], [1.0, -37.8, 2.8], [-1.7, -37.8, 4.2], [-3.1, -39.9, 5.6]]) { const q = Math.round(h / 1.4); for (let j = 0; j < q; j++) k.box(2.3, 1.36, 2.3, RIB[(j + q) % 4], [x, 0.7 + j * 1.4, z], [0, 0, 0], { wax: 0.55 }); k.box(2.34, 0.08, 2.34, '#f2dfb4', [x, h - 0.03, z]); solid(p2, [x, h / 2, z], [2.3, h, 2.3]); }
      solid(p2, [-9.1, 8.4, -41.5], [0.4, 2.8, 5.4], { noCam: true }); solid(p2, [-6.4, 8.4, -38.8], [5.4, 2.8, 0.4], { noCam: true });
      for (let j = 0; j < 7; j++) { const a = -0.2 + j * 0.62; k.box(0.1, 0.9, 0.1, '#c8402e', [-6.4 - Math.sin(a) * 2.5, 7.45, -41.5 + Math.cos(a) * 2.5]); }
      k.geo(new THREE.TorusGeometry(1.5, 0.12, 10, 40), '#e0a83a', [-6.4, 8.75, -43.9], undefined, undefined, 0.1); for (const e of [-1, 1]) k.box(0.14, 1.8, 0.14, '#b98a55', [-6.4 + e * 1.5, 7.9, -43.9]);
      // 云、鲸鱼、远处的船帆上又是那两位
      const cloud = atlas.art(smooth([[-3, 0], [3, 0], [3.6, 0.9], [2.4, 1.8], [1, 1.7], [0, 2.6], [-1.6, 2.1], [-2.4, 1.6], [-3.6, 0.9]], 5), 34, (g, b) => { fillAll(g, b, '#eef0ee'); scribble(g, rect(...b), '#b9c8dc', { gap: 0.35, w: 0.18, a: 0.4 }); });
      for (const [x, y, z, s] of [[-14, 12, -60, 1.6], [12, 14, -70, 1.9], [-4, 16, -96, 2.2], [17, 11, -40, 1.3], [-17, 10, -22, 1.3], [8, 15, -104, 2]]) { const c = kit(); c.card(cloud, [0, 0, 0], undefined, { s, d: 0.14 }); c.box(0.05, 16, 0.05, '#d8c8a8', [0, 2 * s + 8, 0], undefined, { wax: 0 }); const m = c.mesh(); m.position.set(x, y, z); p2.g.add(m); waves.push({ m, amp: 0.8, sp: 0.25, ph: x, y, z, x, cloud: true }); }
      const whale = atlas.art(smooth([[-4, 0], [4.4, 0], [5, 1.6], [6.2, 3.2], [4.6, 2.8], [3.6, 3.6], [3.4, 2], [0, 3.4], [-3.4, 2.8], [-4.8, 1.2]], 5), 34, (g, b) => { fillAll(g, b, '#5a7fb0'); wash(g, rect(...b), '#5a7fb0'); scribble(g, rect(...b), '#3f6494', { gap: 0.3, w: 0.18 }); patch(g, smooth([[-4.4, 0.1], [2, 0.1], [0, 0.9], [-3.8, 1]]), '#e8eef2', { s: 1 }); patch(g, oval(-2.8, 1.7, 0.16), INK, { s: 0.3 }); line(g, smooth([[-4.2, 1.1], [-3.2, 0.95], [-2.4, 1.2]], 4, false), INK, 0.07); });
      { const c = kit(); c.card(whale, [0, 0, 0]); const m = c.mesh(); p2.g.add(m); m.position.z = -30; waves.push({ m, amp: 1.6, sp: 0.35, ph: 1, y: -0.8, z: -30, x: -19, bob: 0.8 }); }
      const sail = atlas.art([[-4, 1.6], [4, 1.6], [3.4, 9.5], [-3.4, 9.5]], 58, (g, b) => { fillAll(g, b, '#f4ead2'); wash(g, rect(...b), '#f4ead2', 0.6); drawFox(g, -1.7, 2.5, 4.6, { like: 0.55 }); drawTin(g, 1.7, 2.5, 4.6, { like: 0.55 }); });
      { const c = kit(); c.card(sail, [0, 0, 0]); c.shape([[-6, 0], [5, 0], [6.4, 2], [-7, 2]], '#a8663a', [0, 0, 0.2]); c.box(0.3, 11, 0.2, '#8a5a32', [0, 5.4, -0.2]); const m = c.mesh(); m.scale.setScalar(1.15); m.position.z = -62; p2.g.add(m); waves.push({ m, amp: 1.2, sp: 0.3, ph: 2, y: -1.2, z: -62, x: 14, bob: 0.4, tilt: 0.04 }); }
      flowers(p2, [[-9, -34.5], [8.8, -35], [9.4, -45], [5, -45.6], [-9.5, -79], [9, -80], [-8, -88]]);
      for (const [x, z] of [[0, -49.6], [3.2, -52.7], [5.6, -56.1], [3.1, -59.5], [-0.6, -62.2], [-3.6, -65.4], [-1.5, -69], [1.4, -72.8]]) reefs.push(inkPlat(p2, x, 0, z, 1.75));
      inkSign(p2, signArt(3.4, 1.8, (g) => { text(g, '第八次出海', 0, 1.15, 0.55, '#2f4fc0'); text(g, '还是没晕船', 0, 0.5, 0.42, '#2f4fc0'); }, '#cdd9ff'), [8, 0.6, -46]);
      exitAt(p2, -85.5, 2);
    }
    let clockSea = 0;
    const TOWER = V(-6.4, 7.04, -41.5), onTower = () => tietie.alive && S.page === 1 && Math.hypot(tietie.pos.x - TOWER.x, lz(tietie) - TOWER.z) < 2.9 && tietie.pos.y > 6.6;
    function stormOn() { if (S.storm) return; S.storm = true; hush(); say('book', '……那就：海上，巨浪滔天！', 2.4); stage.setMood({ sun: { color: '#dfe6ff', intensity: 2.9 }, hemi: ['#a4bfe6', '#40506c', 1.05] }, 2.5); game.shake(0.3); }
    // 吊舱：缆车
    const GT = V(-6.4, 6.87, -45.75), GQ = V(2.5, -0.15, -75.2), gon = { k: 1, want: 1, hold: 0, pos: GQ.clone() }, gonG = new THREE.Group(); p2.g.add(gonG);
    { const k = kit(); k.box(3.1, 0.3, 3.1, '#d99a4e', [0, 0, 0], undefined, { edge: '#f2dcae' }); for (const [x, z, w, d] of [[-1.5, 0, 0.12, 3.1], [1.5, 0, 0.12, 3.1]]) k.box(w, 0.7, d, '#c8402e', [x, 0.5, z]); for (const x of [-1.4, 1.4]) for (const z of [-1.4, 1.4]) k.box(0.07, 5, 0.07, '#8a5a32', [x, 2.5, z]); k.box(3, 0.16, 0.5, '#8a5a32', [0, 5, 0]); gonG.add(k.mesh()); }
    const gonBar = (() => { const k = kit(); for (const z of [-1.55, 1.55]) k.box(3.1, 0.28, 0.06, '#f0b92e', [0, 1.1, z]); return k.mesh(); })(); gonG.add(gonBar);
    const gonCol = solid(p2, [GQ.x, GQ.y, GQ.z], [3.1, 0.3, 3.1], { moving: true }), gonWall = [[0, -1.62, 3.2, 0.16], [0, 1.62, 3.2, 0.16], [-1.62, 0, 0.16, 3.2], [1.62, 0, 0.16, 3.2]].map(([x, z, w, d]) => { const c = solid(p2, [GQ.x + x, GQ.y + 1.5, GQ.z + z], [w, 2.8, d], { moving: true, noCam: true }); c.off = [x, z]; return c; }), rail = solid(p2, [-6.4, 8.4, -44.2], [5.4, 2.8, 0.4], { noCam: true });
    const cable = fx.thread(), cableA = at(p2, GT.x - 2.4, GT.y + 5.8, GT.z + 3), cableB = at(p2, GQ.x, GQ.y + 5.2, GQ.z - 4); { const k = p2.stat; k.box(0.3, 6.4, 0.3, '#8a5a32', [-8.7, 9.7, -42.8]); k.box(0.35, 5.6, 0.35, '#8a5a32', [GQ.x, 2.6, -79.4]); solid(p2, [GQ.x, 2.6, -79.4], [0.35, 5.6, 0.35]); }
    const bagArt = atlas.art(smooth([[-0.5, 0], [0.5, 0], [0.72, 0.6], [0.4, 1.2], [0.25, 1.5], [-0.25, 1.5], [-0.4, 1.2], [-0.72, 0.6]], 4), 60, (g, b) => { fillAll(g, b, '#c9a06a'); wash(g, rect(...b), '#c9a06a'); text(g, '沙', 0, 0.65, 0.6, '#7a4a22'); });
    const bags = [5.2, 8].map((x, i) => { const k = kit(); k.card(bagArt, [0, 0, 0], undefined, { s: 1.15, d: 0.5 }); const g = k.mesh(); g.position.set(x, 2.1, -79.4); p2.g.add(g); p2.stat.box(0.25, 6, 0.25, '#8a5a32', [x - 0.9, 3, -79.8]); p2.stat.box(1.3, 0.2, 0.2, '#8a5a32', [x - 0.35, 5.8, -79.6]); const l = fx.thread(); return { g, l, x, v: 0, cut: false, i }; });
    const onGon = (p) => p.alive && Math.abs(p.pos.x - gon.pos.x) < 1.5 && Math.abs(lz(p) - gon.pos.z) < 1.5 && p.pos.y > gon.pos.y - 0.1 && p.pos.y < gon.pos.y + 1.6;
    const cutBag = (i) => { bags[i].cut = true; if (i === 0) { S.gondola = 'up'; gon.want = 0; say('bubu', '吊舱来了！铁铁，坐上去！', 2.2); game.objective('铁铁坐进吊舱，布布剪第二个沙袋'); } else { S.gondola = 'down'; gon.want = 1; S.shuttle = true; say('tietie', '等等，我还没系安全——', 1.6); } };
    const cBags = [cuttable({ pg: p2, pos: at(p2, 5.2, 2.6, -79.2), range: 4.5, mark: '剪绳子', can: () => bubu.pos.z < p2.z0 - 76, fn: () => cutBag(0) }), cuttable({ pg: p2, pos: at(p2, 8, 2.6, -79.2), range: 4.5, mark: '剪绳子', can: () => bubu.pos.z < p2.z0 - 76 && S.gondola === 'up' && gon.k < 0.03 && onGon(tietie), fn: () => cutBag(1) })];
    buttons(p2, [[0, 1.3, -20.4], [-1.7, 5.2, -37.8], [5.6, 1.3, -56.1]]);
    movers.push({ pg: p2, update(dt, t) {
      S.calm = damp(S.calm, S.storm ? 1 : 0.12, 1.2, dt); clockSea += dt * S.calm;
      for (const w of waves) { const T = w.cloud ? t : clockSea; w.m.position.x = (w.x ?? 0) + Math.sin(T * w.sp + w.ph) * w.amp; w.m.position.y = w.y + Math.sin(T * w.sp * 2 + w.ph) * (w.bob ?? (w.cloud ? 0.2 : 0.28)) * (w.cloud ? 1 : S.calm); if (w.tilt) w.m.rotation.z = Math.sin(t * 0.8) * w.tilt; }
      for (const b of boats) { const e = b.n % 2 ? 1 : -1, x = b.x0 + Math.sin(clockSea * 0.62 + b.n * 1.1) * 4 * e, y = Math.sin(clockSea * 1.3 + b.n + b.x0) * 0.12; b.g.position.set(x, y, b.z); b.g.rotation.z = Math.sin(clockSea * 1.1 + b.x0) * 0.03; b.col.setPose(_a.set(x, y - 0.15, b.z + p2.z0)); }
      // 吊舱自己当电梯：两根都剪开以后，谁要坐都行
      if (S.shuttle) { const on = players.filter(onGon); gon.hold += dt; if (gon.k > 0.98 && !on.length && players.some((p) => p.alive && lz(p) > -60) && gon.hold > 2) { gon.want = 0; gon.hold = 0; } else if (gon.k < 0.02 && on.length && gon.hold > 0.9) { gon.want = 1; gon.hold = 0; } if (gon.k > 0.02 && gon.k < 0.98) gon.hold = 0; }
      const sp = 0.17 * (0.25 + 0.75 * Math.min(1, 6 * Math.min(gon.k + 0.02, 1.02 - gon.k))); gon.k += clamp(gon.want - gon.k, -sp * dt, sp * dt); gon.pos.lerpVectors(GT, GQ, gon.k); gon.pos.y += Math.sin(gon.k * PI) * -1.1; gonG.position.copy(gon.pos); gonWall.forEach((c, i) => { c.setPose(_a.set(gon.pos.x + c.off[0], gon.pos.y + 1.5, gon.pos.z + c.off[1] + p2.z0)); if (i < 2) c.enabled = gon.k > 0.03 && gon.k < 0.97; }); gonBar.visible = gonWall[0].enabled; // 行驶时前后拦一根纸条，免得按着往前走就掉下去
       gonG.rotation.x = Math.sin(t * 1.6) * 0.02 * Math.sin(gon.k * PI);
      gonCol.setPose(_a.set(gon.pos.x, gon.pos.y, gon.pos.z + p2.z0)); rail.enabled = gon.k > 0.04;
      cable.visible = !S.turning; cable.set(cableA, cableB, 0.05);
      for (const b of bags) { b.l.visible = !b.cut && !S.turning; if (!b.cut) { b.g.rotation.z = Math.sin(t * 1.4 + b.i) * 0.05; b.l.set(at(p2, b.x, 5.8, -79.6), at(p2, b.x, 3.75, -79.4), 0); } else if (b.g.position.y > 0) { b.v -= 24 * dt; b.g.position.y = Math.max(0, b.g.position.y + b.v * dt); if (b.g.position.y === 0) { const w = at(p2, b.x, 0, -79.4); sfx('land', w); fx.dust(w, 2); game.shake(0.2); } } }
      // 灯塔里手电照得更远、更集中
      torch.boost = onTower(); aux.position.copy(at(p2, TOWER.x, 8.6, -43.6)); aux.intensity = damp(aux.intensity, torch.on && torch.boost ? 120 : 0, 6, dt);
      if (!S.far && bubu.alive && bubu.grounded && lz(bubu) < -77.2) { S.far = true; cps[3].obj.spawns[0].set(1, 0.05, p2.z0 - 81); hush(); say('bubu', '到啦！这儿有个吊舱！', 2); game.objective('布布：剪断沙袋的绳子'); }
    } });

    // ════════════════ 页三：城堡 ════════════════
    const p3 = pages[2];
    const FOX = [{ item: 'umbrella' }, { item: 'umbrella', flip: true }, { item: 'flower' }, { item: 'hat' }], TIN = [{ item: 'balloon' }, { item: 'balloon', flip: true }, { item: 'flag' }, { item: 'umbrella' }];
    const pick2 = () => { const a = Math.random() < 0.5 ? 0 : 1, b = 2 + (Math.random() * 2 | 0); return Math.random() < 0.5 ? [a, b] : [b, a]; }; // 总有一张要说清楚朝哪边
    const code = { fox: pick2(), tin: pick2() }; D.code = code;
    const flags = [], cards = [], gate3 = [], doors = []; let spineG;
    {
      const stone = (x, z) => mixC(mixC('#dcc9e0', '#cbb2cf', blot(x, z) * 0.5 + 0.5), '#f1e0c4', 1 - smoothstep(Math.abs(Math.abs(x) - (z > -28 ? 6.5 : 0)), 1.8, 3.6)); slab(p3, -21, 21, 9, -67, stone); wallsX(p3, 12.4, 9, -67); backWall(p3, 7.5); solid(p3, [0, 6, -65.5], [44, 20, 1], { noCam: true });
      ruled(p3, -20.4, 20.4, 8.4, -66, 3.4, '#8f789c'); litter(p3, ['stone', 'leafA', 'stone2', 'star'], 40, 1.4, 11.8, [[7, -26], [-30, -55], [-58, -65]]);
      const brick = (g, b, c) => { for (let y = b[1], r = 0; y < b[3]; y += 0.9, r++) { line(g, [[b[0], y], [b[2], y + rnd(-0.05, 0.05)]], shade(c, -0.35), 0.05); for (let x = b[0] + (r % 2) * 1; x < b[2]; x += 2) line(g, [[x, y], [x + rnd(-0.06, 0.06), y + 0.9]], shade(c, -0.35), 0.045); } };
      const cren = (w, h, c, ppu = 26, extra) => { const p = [[-w / 2, 0], [w / 2, 0]], n = Math.max(3, Math.round(w / 1.5) | 1), s = w / n; for (let i = 0; i < n; i++) { const x = w / 2 - i * s, y = i % 2 ? h - 0.8 : h; p.push([x, y], [x - s, y]); } return atlas.art(p, ppu, (g, b) => { fillAll(g, b, c); for (let y = b[1]; y < b[3]; y += 5) wash(g, rect(b[0], y, b[2], y + 6), c, 0.8); brick(g, b, c); extra?.(g, b); line(g, p, shade(c, -0.6), 0.09, true); }); };
      const tower = (h, c, roof) => { const w = 3, p = [[-w / 2, 0], [w / 2, 0], [w / 2, h], [w / 2 + 0.5, h], [0, h + 4.2], [-w / 2 - 0.5, h], [-w / 2, h]]; return atlas.art(p, 30, (g, b) => { fillAll(g, b, c); wash(g, rect(...b), c); brick(g, [b[0], 0, b[2], h], c); patch(g, [[-w / 2 - 0.6, h], [w / 2 + 0.6, h], [0, h + 4.3]], roof, { s: 1.4, lw: 0.08 }); patch(g, [[-0.4, h - 2.8], [0.4, h - 2.8], [0.4, h - 1.6], [0, h - 1.1], [-0.4, h - 1.6]], '#3a2c50', { s: 0.6 }); }); };
      const tw = [tower(8, '#c9b4d6', '#c8402e'), tower(11, '#b7a3cc', '#3d5fa8'), tower(6.5, '#d8c2c8', '#e09a34')];
      let n = 0; for (const e of [-1, 1]) for (const [x, zs] of [[14.6, [3, -9, -19, -34, -45, -56]], [18.6, [-4, -14, -26, -40, -52, -62]]]) for (let i = 0; i < zs.length; i += 2) { const k = kit(); for (const q of [0, 1]) k.card(tw[n++ % 3], [rnd(-0.7, 0.7), 0, zs[i + q] - zs[i]], [0, rnd(-0.1, 0.1), 0], { d: 0.2, s: x > 16 ? 1.35 : 1, tint: x > 16 ? '#a9a4c4' : '#ffffff' }); piece(p3, k, [e * x, 0, zs[i]]); }
      for (const [w, h, c, z] of [[46, 13, '#a792bd', -70], [56, 20, '#8d86b8', -77]]) { const k = kit(); k.card(cren(w, h, c, 18), [0, 0, 0]); piece(p3, k, [0, -0.2, z], { delay: 1 }); }
      // 书脊：把页面隔成两半
      { const sp = cren(36, 9.5, '#e6cf9c', 22, (g) => { for (let i = 0; i < 9; i++) line(g, [[-16 + i * 4, 1], [-15 + i * 4, 8]], '#c9a866', 0.06); }), k = kit(); k.card(sp, [0, 0, 0], [0, PI / 2, 0], { d: 0.7, both: true }); spineG = new THREE.Group(); spineG.add(k.mesh()); spineG.position.set(0, 0, -10); p3.g.add(spineG); } gate3.push(solid(p3, [0, 7, -10], [0.8, 14, 36]));
      // 两边尽头的墙：贴着给对方看的画
      const end = cren(12.6, 8.4, '#cdb6d2', 30);
      for (const e of [-1, 1]) { const g = new THREE.Group(), k = kit(); k.card(end, [0, 0, 0], undefined, { d: 0.3 });
        const mine = e < 0 ? code.tin : code.fox, draw = e < 0 ? drawTin : drawFox, L = e < 0 ? TIN : FOX, no = e < 0 ? ['②', '④'] : ['①', '③'];
        const mural = signArt(8.6, 4.8, (c) => { for (const i of [0, 1]) { const x = -2.15 + i * 4.3; wash(c, rect(x - 1.95, 0.3, x + 1.95, 4.5, 0.05), i ? '#d9e6d2' : '#f3dcc4'); line(c, rect(x - 1.95, 0.3, x + 1.95, 4.5, 0.05), INK, 0.05, true); draw(c, x + (L[mine[i]].flip ? 0.25 : -0.25), 0.6, 2.75, { like: 0.8, ...L[mine[i]] }); text(c, no[i], x - 1.45, 4.0, 0.8, '#b8321e'); } }, '#fbf3df', 74);
        k.card(mural, [0, 2.4, 0.3], [0, 0, e * 0.015], { d: 0.08 }); for (const x of [-4.1, 4.1]) k.box(1.1, 0.42, 0.02, '#d8d2a0', [x, 7.1, 0.38], [0, 0, x > 0 ? -0.6 : 0.6], { wax: 0 }); g.add(k.mesh()); g.position.set(e * 6.6, 0, -27.6); p3.g.add(g); gate3.push(solid(p3, [e * 6.6, 7, -27.6], [12.6, 14, 0.6])); gate3['g' + e] = g; }
      // 布布这边：四面旗；铁铁这边：四张卡
      p3.stat.box(11.6, 0.14, 0.14, '#8a5a32', [-6.6, 4.5, -15]); for (const x of [-12.2, -1.0]) p3.stat.box(0.24, 4.6, 0.24, '#8a5a32', [x, 2.3, -15]);
      for (let i = 0; i < 4; i++) {
        const a = signArt(2.3, 2.9, (g) => { drawFox(g, FOX[i].flip ? 0.16 : -0.16, 0.28, 2.1, { like: 0.8, ...FOX[i] }); }, ['#f7d9b0', '#d7e6cf', '#f4c9c9', '#cfdcf0'][i], 74), g = new THREE.Group(), k = kit(); k.card(a, [0, -2.9, 0], undefined, { d: 0.08, both: true }); for (const x of [-0.8, 0.8]) k.box(0.05, 1, 0.05, '#c9a877', [x, 0.45, 0], undefined, { wax: 0 }); g.add(k.mesh()); g.position.set(-10.8 + i * 2.8, 3.6, -15); p3.g.add(g);
        const f = { g, i, y: 3.6, v: 0, state: 'up', t: 0 }; flags.push(f); f.c = cuttable({ pg: p3, pos: at(p3, g.position.x, 2.1, -14.8), range: 3.4, mark: '剪这一面', once: false, can: () => f.state === 'up' && S.step < 4 && bubu.pos.x < 0, fn: () => cutFlag(f) });
        const b = signArt(2.3, 2.9, (g2) => { drawTin(g2, TIN[i].flip ? 0.16 : -0.16, 0.28, 2.1, { like: 0.8, ...TIN[i] }); }, ['#cfdcf0', '#f7d9b0', '#d7e6cf', '#f4c9c9'][i], 74), g2 = new THREE.Group(), k2 = kit(); k2.card(b, [0, 0.4, 0], undefined, { d: 0.12 }); k2.box(0.9, 0.5, 0.7, '#b98a55', [0, 0.25, 0]); g2.add(k2.mesh({ mat: paper.make({ emissive: new THREE.Color('#ffb84a'), emissiveIntensity: 0 }) })); g2.position.set(2.4 + i * 2.8, 0, -15.5); p3.g.add(g2); const col = solid(p3, [g2.position.x, 1.6, -15.5], [2.3, 3.2, 0.5], { noCam: true });
        const c = { g: g2, col, i, k: 0, done: false, bad: 0, at: () => c.w, w: at(p3, g2.position.x, 1.8, -15.4), pg: p3, r: 0.8, ok: () => S.step < 4 && !c.done }; cards.push(c); interests.push(c);
      }
      // 影子厅
      const sh = new THREE.Shape([[-12, 0], [-2.3, 0], [-2.3, 3.4], [-1.6, 4.3], [0, 4.8], [1.6, 4.3], [2.3, 3.4], [2.3, 0], [12, 0], [12, 13], [-12, 13]].map(([x, y]) => new THREE.Vector2(x, y)));
      { const k = kit(); k.shape(sh, '#f3e6cc', [0, 0, 0], undefined, { d: 0.4, wax: 0.05 }); piece(p3, k, [0, 0, -57], { delay: 1.1 }); }
      for (const e of [-1, 1]) solid(p3, [e * 7.3, 7, -57], [10, 14, 0.8]); solid(p3, [0, 9.4, -57], [5, 9, 0.8]);
      const leaf = atlas.art([[0, 0], [2.25, 0], [2.25, 4.75], [0.7, 4.3], [0, 3.4]], 50, (g, b) => { fillAll(g, b, '#a8623a'); wash(g, rect(...b), '#a8623a'); for (let x = 0.4; x < 2.2; x += 0.45) line(g, [[x, 0], [x, 4.8]], '#6f3d22', 0.05); patch(g, oval(1.9, 2.1, 0.13), '#e0a83a', { s: 0.3 }); });
      for (const e of [-1, 1]) { const g = new THREE.Group(), k = kit(); k.card(leaf, [0, 0, 0], [0, e > 0 ? PI : 0, 0], { d: 0.2, both: true }); g.add(k.mesh()); g.position.set(e * 2.28, 0, -57); p3.g.add(g); doors.push(g); } gate3.door = solid(p3, [0, 2.5, -57], [4.6, 5, 0.6]);
      flowers(p3, [[-11, 2], [11.2, 1], [-3, -20], [3, -21], [-11, -33], [10.8, -36], [-10.6, -52], [10.5, -51], [11, -60]]);
      inkSign(p3, signArt(3.6, 1.8, (g) => { text(g, '钥匙的影子', 0, 1.15, 0.55, '#2f4fc0'); text(g, '也能开门', 0, 0.5, 0.48, '#2f4fc0'); }, '#cdd9ff'), [-9.5, 0.7, -47]);
      exitAt(p3, -61.8, 3);
    }
    const goodStep = () => { S.step++; sfx('checkpoint', bubu.pos); if (S.step === 4) openSpine(); };
    function cutFlag(f) {
      f.state = 'fall'; f.v = 0; const want = S.step === 0 ? code.fox[0] : S.step === 2 ? code.fox[1] : -1;
      if (f.i === want) { f.good = true; fx.burst(at(p3, f.g.position.x, 2, -14.6), '#ffd27a', 18); hush(); goodStep(); if (S.step < 4) say('book', S.step === 1 ? '……没错，先是这只狐狸。' : '……接着又是他。', 2); }
      else { game.shake(0.12); hush(); say('book', want < 0 ? '还没轮到狐狸。铁皮人先来。' : '不对不对，我写的不是这只。', 2.4); f.t = 2.2; }
    }
    function litCard(c) { const want = S.step === 1 ? code.tin[0] : S.step === 3 ? code.tin[1] : -1; if (c.i === want) { c.done = true; fx.burst(c.w, '#7fe0d8', 18); hush(); goodStep(); if (S.step < 4) say('book', '……然后，铁皮人登场。', 2); } else { c.bad = 1.6; c.k = 0; sfx('uiMove', c.w); hush(); say('book', want < 0 ? '还没轮到铁皮人。狐狸先来。' : '不是他。你看清楚一点。', 2.4); } }
    function openSpine(now) {
      if (S.spine) return; S.spine = true; S.step = 4; gate3.slice(0, 3).forEach((c) => (c.enabled = false)); cards.forEach((c) => (c.col.enabled = false)); if (!now) { hush(); say('book', '……于是，墙没有了。真拿你们没办法。', 2.8); game.shake(0.4); game.objective(''); sfx('paperRip', at(p3, 0, 3, -10)); }
      const g = [gate3['g-1'], gate3.g1]; tween(now ? 0.01 : 1.6, (k) => { spineG.position.y = -11 * ease(k); g.forEach((q) => { q.rotation.x = -PI / 2 * ease(clamp(k * 1.5 - 0.3, 0, 1)); }); cards.forEach((c) => { c.g.rotation.x = -PI / 2 * 0.99 * ease(clamp(k * 1.6 - 0.5, 0, 1)); }); }, () => { spineG.visible = false; g.forEach((q) => { q.visible = false; }); });
    }
    // 影子谜题：手电是真的点光源，影子按投影矩阵算
    const LS = V(2.2, 0.95, -31.5), ZW = -56.75, frac = (z) => (z - LS.z) / (ZW - LS.z), pieceAt = (tx, ty, z) => V(LS.x + (tx - LS.x) * frac(z), LS.y + (ty - LS.y) * frac(z), z);
    const shadowM = new THREE.MeshBasicMaterial({ color: '#2a1f3a', transparent: true, opacity: 0, fog: false, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const v2s = (p) => new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y)));
    const ringSh = (() => { const s = new THREE.Shape(); s.absarc(0, 0, 1.5, 0, PI * 2); const h = new THREE.Path(); h.absarc(-0.1, 0, 0.8, 0, PI * 2, true); s.holes.push(h); return s; })();
    const parts = [
      { n: 'ring', T: [-2.9, 7.2], z: -39.5, sh: ringSh, col: '#e0a83a', off: [0, 0, 0] },
      { n: 'shaft', T: [0.6, 7.2], z: -44, sh: v2s([[-2.4, -0.34], [2.4, -0.34], [2.4, 0.34], [-2.4, 0.34]]), col: '#c8402e', off: [-2.6, 0.7, 1.25] },
      { n: 'teeth', T: [2.1, 6.3], z: -48.5, sh: v2s([[-1.0, 0.7], [1.0, 0.7], [1.0, -0.7], [0.5, -0.7], [0.5, 0], [0, 0], [0, -0.5], [-0.5, -0.5], [-0.5, 0], [-1.0, 0]]), col: '#1f8c84', off: [2.4, 0.5, -1.9] },
      { n: 'fish', T: [-0.4, 7.0], z: -36.5, sh: v2s(smooth([[-4.6, 0], [-2, 1.9], [1.6, 1.5], [3, 0.4], [4.6, 1.7], [4.4, -1.6], [3, -0.4], [1.4, -1.5], [-2.2, -1.8]], 6)), col: '#4f8fd0', off: [0, 0, 0] },
    ].map((o) => {
      const f = frac(o.z), home = pieceAt(o.T[0], o.T[1], o.z), g = new THREE.Group(), k = kit(); k.shape(o.sh, o.col, [0, 0, 0], undefined, { s: [f, f, 1], d: 0.1 }); const mesh = k.mesh(); g.add(mesh); p3.g.add(g);
      const sm = new THREE.Mesh(mesh.geometry, shadowM); sm.matrixAutoUpdate = false; sm.frustumCulled = false; sm.renderOrder = 3; scene.add(sm); p3.loose.push(sm); sm.visible = false;
      return { ...o, home, g, sm, k: o.off.some(Boolean) ? 0 : 1, line: fx.thread(), gone: false, fall: 0, spin: 0 };
    });
    const [, pShaft, pTeeth, pFish] = parts;
    const placePart = (o, t) => { const a = 1 - o.k; o.g.position.set(o.home.x + o.off[0] * a, o.home.y + o.off[1] * a - o.fall, o.home.z); o.g.rotation.z = o.off[2] * a + (o.gone ? o.spin : Math.sin(t * 1.3 + o.z) * 0.015); };
    parts.forEach((o) => placePart(o, 0));
    const freePart = (o, key) => { S[key] = true; tween(1.3, (k) => { o.k = spring(k * 1.3); }, () => { o.k = 1; }); };
    const partPos = (o) => () => _d.copy(o.g.position).setZ(o.g.position.z + p3.z0);
    const cFish = cuttable({ pg: p3, pos: partPos(pFish), range: 6, mark: '剪掉它', can: () => S.spine, fn() { S.fish = true; pFish.gone = true; say('bubu', '鱼别挡道！', 1.4); tween(1.2, (k) => { pFish.fall = 9 * k * k; pFish.spin = k * 2; }, () => { pFish.g.visible = false; }); } });
    const cShaft = cuttable({ pg: p3, pos: partPos(pShaft), range: 7.5, mark: '剪开胶带', can: () => S.spine, fn: () => freePart(pShaft, 'shaft') });
    const cTeeth = cuttable({ pg: p3, pos: partPos(pTeeth), range: 7.5, mark: '剪开胶带', can: () => S.spine, fn: () => freePart(pTeeth, 'teeth') });
    const _wall = at(p3, -0.2, 6.9, -56.8); interests.push({ pg: p3, at: () => _wall, r: 9, ok: () => S.spine && !S.key, w8: -0.3 });
    { // 地上的脚印；墙上画着钥匙的虚线框
      const foot = atlas.art(oval(0, 0, 1.2, 1.2, 24, 0.03), 80, (g, b) => { fillAll(g, b, '#f6d98a'); line(g, oval(0, 0, 1.08, 1.08, 24), '#c8321e', 0.06, true); for (const e of [-1, 1]) { patch(g, smooth([[e * 0.18, -0.5], [e * 0.5, -0.45], [e * 0.55, 0.2], [e * 0.36, 0.6], [e * 0.14, 0.2]]), '#1f8c84', { s: 0.4 }); } }); p3.stat.card(foot, [LS.x, 0.03, LS.z + 0.3], [-PI / 2, 0, 0], { d: 0.03 });
      const k = kit(), dot = (p) => { for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 0.42)); for (let j = 0; j < n; j++) { const t = (j + 0.5) / n; k.box(L / n * 0.55, 0.07, 0.02, '#c8321e', [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0], [0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])], { wax: 0 }); } } };
      dot(oval(-2.9, 7.2, 1.72, 1.72, 16, 0)); dot(oval(-3.0, 7.2, 0.6, 0.6, 8, 0)); dot([[-1.3, 7.75], [3.2, 7.75], [3.3, 5.4], [0.9, 5.4], [0.9, 6.65], [-1.3, 6.65]]); piece(p3, k, [0, 0, -56.72], { delay: 1.1, cast: false });
    }
    buttons(p3, [[-11.2, 0.8, -23], [11.2, 0.8, -23], [-9.4, 0.8, -52]]);
    let keyT = 0; const _gold = new THREE.Color('#e8a020');
    const openKey = (now) => { if (S.key) return; S.key = true; gate3.door.enabled = false; if (!now) { hush(); sfx('win', at(p3, 0, 6, -57)); say('book', '……影子转了一圈，门开了。', 2.4); fx.confetti(at(p3, 0, 6, -55)); game.objective(''); } tween(now ? 0.01 : 1.4, (k) => { doors[0].rotation.y = -1.9 * ease(k); doors[1].rotation.y = 1.9 * ease(k); }); };
    movers.push({ pg: p3, update(dt, t) {
      for (const f of flags) { if (f.state === 'fall') { f.v -= 20 * dt; f.y = Math.max(0.1, f.y + f.v * dt); f.g.position.y = f.y; f.g.rotation.x = -PI / 2 * clamp(1 - f.y / 3.6, 0, 1); if (f.y <= 0.1 && !f.good && (f.t -= dt) < 0) { f.state = 'back'; f.t = 0; } } else if (f.state === 'back') { f.t += dt; const k = spring(f.t); f.y = lerp(0.1, 3.6, k); f.g.position.y = f.y; f.g.rotation.x = -PI / 2 * (1 - k); if (f.t > 1.4) { f.state = 'up'; f.y = 3.6; f.g.position.y = 3.6; f.g.rotation.x = 0; } } else f.g.rotation.x = Math.sin(t * 1.2 + f.i) * 0.03; }
      for (const c of cards) { const M = c.g.children[0].material; c.bad = Math.max(0, c.bad - dt); if (!c.done && c.bad <= 0 && S.step < 4) { if (torch.on && torch.aimed === c && lit(c.w, 0.4)) { c.k += dt / 0.95; if (c.k >= 1) litCard(c); } else c.k = Math.max(0, c.k - dt * 1.6); } M.emissiveIntensity = damp(M.emissiveIntensity, c.done ? 0.35 : c.k * 0.45, 10, dt); c.g.rotation.z = c.bad > 0 ? Math.sin(t * 40) * 0.05 * c.bad : 0; }
      // 影子
      for (const o of parts) { placePart(o, t); o.line.visible = !o.gone && !S.turning && S.spine; if (o.line.visible) o.line.set(_a.set(o.g.position.x, 15, o.home.z + p3.z0), _b.set(o.g.position.x, o.g.position.y + 0.3, o.home.z + p3.z0), 0); }
      const face = torch.on && torch.dir.z < -0.55 && lz(tietie) > -36.3 && S.spine; let err = 9;
      if (face || S.key) {
        const L = _a.set(tietie.pos.x, tietie.pos.y + 0.95, lz(tietie)), d = Math.hypot(L.x - LS.x, L.z - LS.z); if (S.key) L.copy(LS); else L.lerp(LS, 1 - smoothstep(d, 0.7, 1.7)); // 站得差不多就算对
        const zw = ZW + p3.z0, l0 = L.z + p3.z0; _m.set(-(zw - l0), 0, -L.x, L.x * zw, 0, -(zw - l0), -L.y, L.y * zw, 0, 0, -zw, zw * l0, 0, 0, -1, l0);
        err = 0; for (const o of parts) { o.g.updateWorldMatrix(true, true); o.sm.matrix.multiplyMatrices(_m, o.g.children[0].matrixWorld); o.sm.matrixWorldNeedsUpdate = true; if (o !== pFish) { const s = (ZW - L.z) / (o.g.position.z - L.z); err = Math.max(err, Math.hypot(L.x + (o.g.position.x - L.x) * s - o.T[0], L.y + (o.g.position.y - L.y) * s - o.T[1])); } }
      }
      shadowM.opacity = damp(shadowM.opacity, face || S.key ? 0.82 : 0, 12, dt); for (const o of parts) o.sm.visible = shadowM.opacity > 0.02 && !S.turning && !o.gone;
      D.err = err; const good = face && !S.key && S.fish && S.shaft && S.teeth && pShaft.k > 0.97 && pTeeth.k > 0.97 && err < 1.0; keyT = good ? keyT + dt : 0; if (keyT > 0.9) openKey();
      if (S.key) shadowM.color.lerp(_gold, 1 - Math.exp(-dt * 3));
    } });

    // ════════════════ 页四：墨水 ════════════════
    const p4 = pages[3], inkM = inkMaterial(), flood = createFlood(p4.g, inkM, 40);
    const SEG = [[6, -14], [-14, -28], [-28, -37.3], [-39.5, -49], [-61, -74], [-74, -88], [-88, -101], [-101, -119]], segs = [];
    {
      const T = ['从前', '有一只狐狸', '和一个铁皮人', '他们谁也', '不服谁', '可是', '跑起来的时候', '总在一起'];
      SEG.forEach(([a, b], i) => {
        const w = 14, d = a - b, side = i % 2 ? 1 : -1, g = new THREE.Group(), k = kit(), col0 = ['#f6ecd4', '#f3e4c2', '#efe6d6'][i % 3];
        const art = atlas.art(rect(-w / 2, -d / 2, w / 2, d / 2), 26, (c, bb) => { fillAll(c, bb, col0); wash(c, rect(...bb), col0, 0.6); for (let y = -d / 2 + 1; y < d / 2 - 0.5; y += 1.25) { c.strokeStyle = 'rgba(90,120,170,.35)'; c.lineWidth = 0.05; c.beginPath(); c.moveTo(-w / 2, y); c.lineTo(w / 2, y); c.stroke(); } line(c, [[-w / 2 + 1.5, -d / 2], [-w / 2 + 1.5, d / 2]], '#d07a6a', 0.05); text(c, T[i], 0, 0.6, T[i].length > 4 ? 1.7 : 2.4, '#5a4a44', rnd(-0.05, 0.05)); if (i % 2) drawFox(c, 4, -d / 2 + 0.6, 2.6, { like: 0.9 }); else drawTin(c, -3.4, -d / 2 + 0.6, 2.6, { like: 0.9 }); });
        k.box(w, 0.4, d, '#ffffff', [-side * w / 2, -0.2, 0], undefined, { edge: '#e9dcc0', wax: 0.1, art }); g.add(k.mesh()); g.position.set(side * w / 2, 0, (a + b) / 2); p4.g.add(g);
        const col = solid(p4, [0, -0.2, (a + b) / 2], [w, 0.4, d]), s = { g, col, side, a, b, on: i < 2, i }; col.enabled = s.on; g.rotation.z = i < 2 ? 0 : -side * PI * 0.97; segs.push(s);
      });
      for (const e of [-1, 1]) solid(p4, [e * 7.4, 5, -56], [0.8, 14, 130], { noCam: true }); backWall(p4, 5.5); solid(p4, [0, 6, -119.5], [20, 20, 1], { noCam: true });
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(200, 600, 64, 190), D.seaM = seaMaterial()); sea.rotation.x = -PI / 2; sea.position.set(0, -4.2, -230); sea.receiveShadow = true; p4.g.add(sea);
      // 乱飞的书页
      const pgG = kit(); pgG.box(4.4, 0.05, 6, '#efe4ca', [0, 0, 0], undefined, { wax: 0.05 }); const N = 46, im = new THREE.InstancedMesh(pgG.mesh().geometry, paper.mat, N); im.frustumCulled = false; im.castShadow = true; p4.g.add(im); const st = Array.from({ length: N }, (_, i) => { const e = i % 2 ? 1 : -1; return { x: e * rnd(11, 30), y: rnd(-1, 15), z: -i * 8.2 + 6, a: rnd(0, 6), s: rnd(0.8, 2.2), v: rnd(0.3, 0.9) }; });
      movers.push({ pg: p4, update(dt, t) { st.forEach((q, i) => { _m.compose(_a.set(q.x + Math.sin(t * q.v + q.a) * 2, q.y + Math.sin(t * q.v * 1.3 + q.a) * 1.2, q.z), _q.setFromEuler(_e.set(Math.sin(t * q.v + q.a) * 0.9 + 0.5, q.a, Math.cos(t * q.v * 0.8 + q.a) * 0.8)), _s.setScalar(q.s)); im.setMatrixAt(i, _m); }); _s.set(1, 1, 1); im.instanceMatrix.needsUpdate = true; } });
    }
    // 墨水瓶
    const bottle = new THREE.Group(); { const m = new THREE.MeshPhysicalMaterial({ color: '#10182e', roughness: 0.08, clearcoat: 1, envMapIntensity: 1.6 }); const pts = [[0, 0], [3.2, 0], [3.4, 0.3], [3.4, 4], [3, 4.7], [1.5, 5.2], [1.5, 6], [1.75, 6.1], [1.75, 6.5], [1.2, 6.5], [1.2, 5.6]].map(([x, y]) => new THREE.Vector2(x, y)); const b = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), m); b.castShadow = true; bottle.add(b); const plug = new THREE.Mesh(new THREE.CircleGeometry(1.3, 24), m); plug.rotation.x = -PI / 2; plug.position.y = 5.9; bottle.add(plug); const la = signArt(4.4, 2.2, (g) => { text(g, '蓝 黑 墨 水', 0, 1.25, 0.72, '#22305a'); text(g, '小心打翻', 0, 0.5, 0.42, '#a3402e'); }); const k = kit(); k.card(la, [0, 1.1, -3.45], [0, PI, 0], { d: 0.05 }); bottle.add(k.mesh()); bottle.position.set(0, 0, 20); bottle.scale.setScalar(1.5); p4.g.add(bottle); }
    // 挡路的纸条
    const barrier = (z, n, id) => {
      const rows = Array.from({ length: n }, (_, i) => { const c = RIB[i % 3], halves = [-1, 1].map((e) => { const g = new THREE.Group(), k = kit(); k.box(8.5, 0.85, 0.07, c, [-e * 4.25, 0, 0], undefined, { edge: c, wax: 0.5 }); k.box(0.12, 1.1, 0.1, '#fff6e2', [-e * 8.4, 0, 0.03]); g.add(k.mesh()); g.position.set(e * 8.4, 0.8 + i * 1.15, z + i * 0.18); g.rotation.z = e * (i % 2 ? 0.07 : -0.07); p4.g.add(g); return { g, e, r0: g.rotation.z }; }); return { halves, cut: false }; });
      const col = solid(p4, [0, 4, z], [15, 9, 0.5], { noCam: true }), o = { rows, col, z, left: n };
      o.cut = (now) => { const r = rows.find((q) => !q.cut); if (!r) return; r.cut = true; o.left--; S.gates[id]++; r.halves.forEach((h) => tween(now ? 0.01 : 0.7, (k) => { h.g.rotation.z = h.r0 + h.e * -1.5 * ease(k); h.g.rotation.y = h.e * 1.2 * k; h.g.scale.setScalar(1 - 0.35 * k); }, () => { h.g.visible = false; })); if (!o.left) { col.enabled = false; o.c.on = false; o.c.t.enabled = false; } };
      o.c = cuttable({ pg: p4, pos: () => _r.set(clamp(bubu.pos.x, -5, 5), 0.9 + (n - o.left) * 1.1, z + p4.z0), range: 5.5, once: false, mark: '剪断！', can: () => o.left > 0, fn: () => o.cut() }); return o;
    };
    const bars = [barrier(-24, 2, 0), barrier(-82, 3, 1)];
    const inkStep = [[-1.8, -51.4], [1.6, -54.8], [-1, -58.2]].map(([x, z]) => inkPlat(p4, x, 0, z, 1.6));
    const flapArt = atlas.art(rect(-2.3, 0, 2.3, 14), 40, (g, b) => { fillAll(g, b, '#e8b45c'); wash(g, rect(...b), '#e8b45c'); scribble(g, rect(...b), '#d0923a', { gap: 0.3, w: 0.18 }); for (let i = 0; i < 4; i++) { const y = 2.4 + i * 2.9; line(g, [[-1, y], [0, y + 1.1], [1, y]], '#a3402e', 0.2); } dashes(g, -2.3, 0.9, 2.3, 0.9, 0.1); });
    const flap = fallBridge(p4, { z: -62.6, len: 14, w: 4.6, dir: 1, build: (k) => k.card(flapArt, [0, 0, 0], undefined, { both: true }) }); flap.stand.enabled = false;
    const cFlap = cuttable({ pg: p4, pos: at(p4, 0, 1.1, -62.6), range: 6, mark: '剪开虚线', can: () => bubu.pos.z < p4.z0 - 60.6, fn() { S.inkBridge = true; flap.drop(); say('bubu', '桥！快跑快跑快跑！', 1.4); } });
    // 从身后甩过头顶的墨点：看不见墨浪时也知道它就在后面（只是吓唬人）
    const DN = 22, rain = [], rainM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 10, 8), inkM, DN), blotM = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 18).rotateX(-PI / 2), inkM, DN), _rm = new THREE.Matrix4(), _rq = new THREE.Quaternion(), _rs = V();
    for (const q of [rainM, blotM]) { q.frustumCulled = false; q.castShadow = q === rainM; p4.g.add(q); } for (let i = 0; i < DN; i++) rain.push({ a: V(), b: V(), t: 9, r: 1 });
    let rainT = 0, rainI = 0;
    const inkRain = (dt, back) => {
      rainT -= dt; if (S.chase === 'roll' && rainT <= 0) { rainT = 0.17; const d = rain[rainI++ % DN], x = rnd(-6.8, 6.8); d.a.set(x * 0.6, 1.6, flood.z); d.b.set(x, 0.02, Math.min(flood.z - 3, back + 3 - rnd(0, 13))); d.t = 0; d.r = rnd(0.25, 0.75); d.hit = false; }
      rain.forEach((d, i) => { d.t += dt; const k = d.t / 0.95, on = k < 1; if (on) _v.lerpVectors(d.a, d.b, k).setY(1.6 * (1 - k) + Math.sin(k * PI) * 4.2); rainM.setMatrixAt(i, _rm.compose(_v, _rq, _rs.setScalar(on ? 1.1 : 0)));
        if (!on && !d.hit) { d.hit = true; d.land = segs.some((q) => q.on && d.b.z < q.a && d.b.z > q.b); } const e = !on && d.land ? Math.min(1, (k - 1) * 9) * clamp((4.2 - k) / 1.2, 0, 1) : 0; blotM.setMatrixAt(i, _rm.compose(d.b, _rq, _rs.set(d.r * e, 1, d.r * e * 1.15))); });
      rainM.instanceMatrix.needsUpdate = blotM.instanceMatrix.needsUpdate = true;
    };
    const _ink = V(); interests.push({ pg: p4, at: () => _ink, r: 2, any: true, ok: () => S.chase === 'roll' && _ink.z - tietie.pos.z < 15 });
    buttons(p4, [[5, 0.8, -44], [-5, 0.8, -78]]);
    // 折纸鹤
    const crane = createCrane(paper), craneP = V(0, 1.3, -112); crane.position.copy(craneP); crane.rotation.y = PI; p4.g.add(crane); p4.stat.box(3, 0.24, 5, '#c8402e', [0, 0.12, -112], undefined, { edge: '#f2dcae' });
    const nets = [], tents = [];
    for (const z of [-150, -212, -268]) {
      const g = new THREE.Group(), halves = [-1, 1].map((e) => { const h = new THREE.Group(), k = kit(); for (let i = 0; i < 4; i++) k.box(18, 1, 0.08, RIB[i], [-e * 9, 2 + i * 2.7, i * 0.15], [0, 0, (i % 2 ? 1 : -1) * 0.05], { edge: RIB[i], wax: 0.5 }); h.add(k.mesh()); h.position.x = e * 18; g.add(h); return { h, e }; }); g.position.z = z; p4.g.add(g);
      const o = { g, z, cut: false }; o.snip = () => { if (o.cut) return; o.cut = true; tween(0.6, (k) => halves.forEach(({ h, e }) => { h.rotation.y = e * -1.9 * ease(k); h.rotation.z = e * 0.4 * k; })); }; cuttable({ pg: p4, pos: () => _r.set(craneP.x, craneP.y + 1, z + p4.z0), range: 24, mark: '剪断！', can: () => S.fly === 'fly' && !o.cut && craneP.z - z < 23 && craneP.z > z + 1, fn: o.snip }); nets.push(o);
    }
    for (const [x, z] of [[-3.5, -172], [4, -190], [-4.5, -230], [3, -236], [0, -250], [-4, -288], [4, -292]]) { const o = createTentacle(p4.g, inkM, { x, z, h: 13, y: -4.5 }); o.burn = 0; o.w = V(); tents.push(o); interests.push({ pg: p4, at: () => o.w, r: 1.2, ok: () => S.fly === 'fly' && o.up > 0.2 && o.hurt <= 0 && craneP.z - o.z < 34 && craneP.z > o.z - 2 }); }
    const blank = kit(); blank.box(90, 70, 0.4, '#fff7e6', [0, 20, -372], undefined, { wax: 0 }); p4.g.add(blank.mesh({ cast: false, mat: paper.make({ emissive: new THREE.Color('#ffe9c8'), emissiveIntensity: 0.75 }) }));

    const chase = { t: 0, v: 0, moved: false, snd: 0 }; D.chase = chase; D.flood = flood;
    const seg4 = () => (game.checkpointIndex >= 8 ? 2 : game.checkpointIndex >= 7 ? 1 : 0), startZ = () => [17, -47, -88][seg4()];
    const landSeg = (s, now) => { if (s.on) return; s.on = true; if (now) { s.g.rotation.z = 0; s.col.enabled = true; return; } const e = at(p4, 0, 0, (s.a + s.b) / 2); sfx('pageTurn', e); tween(0.62, (k) => { s.g.rotation.z = -s.side * PI * 0.97 * (1 - k * k * (1.6 - 0.6 * k)); if (k > 0.86) s.col.enabled = true; }, () => { s.g.rotation.z = 0; fx.dust(e, 3); game.shake(0.28, e); sfx('land', e); }); };
    movers.push({ pg: p4, update(dt, t) {
      const al = players.filter((p) => p.alive), back = al.length ? Math.max(...al.map(lz)) : 0, front = al.length ? Math.min(...al.map(lz)) : 0;
      for (const s of segs) if (!s.on && front < s.a + (s.i === 4 ? 24 : 17)) landSeg(s);
      // 墨浪
      const near = al.reduce((a, p) => (lz(p) > lz(a) ? p : a), al[0] ?? tietie); _ink.set(clamp(near.pos.x, -5, 5), 0.8, flood.z - 0.3 + p4.z0);
      const burn = S.chase === 'roll' && torch.on && lit(_ink, 1.6); flood.flinch = damp(flood.flinch, burn ? 1 : 0, 7, dt); flood.lightX = _ink.x; if (burn && (chase.snd -= dt) < 0) { chase.snd = 0.35; sfx('steamHiss', _ink, { volume: 0.5 }); fx.steam?.(_ink, 0.5); }
      if (S.chase === 'idle' && S.fly === 'idle' && S.phase === 'play' && !S.turning) { flood.z = Math.max(flood.z, startZ()); if (al.length === 2 && back < [-3.5, -66.5, -106][seg4()]) { S.chase = 'roll'; chase.v = 2; audio.intensity(1); flood.z = Math.max(back + 11, Math.min(flood.z, back + 17)); game.objective('快跑！墨水追上来了！'); game.shake(0.5); sfx('bossRoar', _ink, { pitch: 0.6, volume: 0.5 }); } }
      else if (S.chase === 'roll') {
        const gap = flood.z - 0.6 - back, stuckB = bars.some((b) => b.left && front < b.z + 7) || (!S.inkBridge && front < -40 && back > -61);
        let want = gap > 11 ? 10 : gap > 7 ? 7 : gap > 5 ? 6 : gap > 3 ? 4.9 : 3.8; if (stuckB) want = Math.min(want, gap > 6 ? 5 : gap > 3.5 ? 1.25 : 0.8); if (burn) want = gap < 9 ? -1.6 : 0.8;
        chase.v = damp(chase.v, want, 4, dt); flood.z -= chase.v * dt; if ((chase.t += dt) > 0.4) { chase.t = 0; game.shake(clamp(0.2 - gap * 0.014, 0, 0.18)); sfx('inkSplat', _ink, { volume: 0.35, pitch: rnd(0.7, 1.1) }); }
        if (!game.god) for (const p of al) if (lz(p) > flood.z - 0.1 && p.pos.y < 2.4) p.die();
        if (players.some((p) => !p.alive) && S.fly === 'idle') { S.chase = 'reset'; chase.t = 1; chase.moved = false; }
      } else if (S.chase === 'reset') {
        chase.t -= dt; if (chase.t <= 0 && !chase.moved) { chase.moved = true; const c = cps[game.checkpointIndex].obj; players.forEach((p, i) => { if (p.alive) p.teleport(c.spawns[i]); }); flood.z = startZ(); }
        if (chase.moved && players.every((p) => p.alive)) { S.chase = 'idle'; game.objective('一口气往前跑！'); chase.t = 0; }
      }
      inkRain(dt, back); flood.update(dt, t, 0); D.seaM.userData.t.value = t;
      // 折纸鹤
      crane.wing(Math.sin(t * (S.fly === 'fly' ? 6.5 : 1.6)) * (S.fly === 'fly' ? 0.55 : 0.12) + (S.fly === 'idle' ? 0.5 : 0.1));
      if (S.fly === 'idle' && S.phase === 'play' && !S.turning && both((p) => Math.hypot(p.pos.x, lz(p) + 112) < 3.6)) takeOff();
      if (S.fly === 'fly') flyStep(dt, t); else crane.position.copy(craneP);
      for (const o of tents) { o.want = S.fly === 'fly' && craneP.z - o.z < 46 && craneP.z > o.z - 6 ? 1 : 0; o.reach.set(clamp(craneP.x - o.x, -3, 3) * 0.8, 0, 0); o.update(dt, t); o.w.set(o.tip.x, Math.min(o.tip.y, craneP.y + 1.5), o.tip.z + p4.z0); if (o.up > 0.2 && o.hurt <= 0 && lit(o.w, 1.4)) { o.burn += dt; if (o.burn > 0.4) { o.hurt = 4; o.burn = 0; sfx('steamHiss', o.w); fx.steam?.(o.w, 1); fx.splash?.(o.w, 0.7); } } else o.burn = Math.max(0, o.burn - dt); }
    } });
    const fly = { v: V(), hit: 0, hits: 0, sp: 0, roll: 0, t: 0 }; D.fly = fly; D.craneP = craneP;
    const flyView = { yaw: PI, update(c) { const z = craneP.z + p4.z0; c.fov = 50; c.position.set(craneP.x * 0.55, craneP.y + 4.6, z + 14.5); c.lookAt(craneP.x * 0.8, craneP.y + 0.9, z - 9); c.userData.focus = 15; } };
    function takeOff() {
      if (S.fly !== 'idle') return; S.fly = 'fly'; S.chase = 'done'; fly.t = 0; fly.sp = 3; hush(); game.objective('一起推摇杆，一起转！'); audio.intensity(1); sfx('paperUnfold', at(p4, 0, 1, -112)); sfx('launch', at(p4, 0, 1, -112));
      players.forEach((p, i) => { p.stopTool(); p.pose('sit'); p.rider = (q) => { crane.seat(i, q.pos); q.pos.y -= 0.25; q.yaw = PI; }; });
      game.shareView(flyView); say('tietie', '纸做的鹤。载重多少？', 2); say('bubu', '别算了！飞！', 1.4);
    }
    function flyStep(dt, t) {
      fly.t += dt; fly.hit = Math.max(0, fly.hit - dt); const ix = players.reduce((a, p) => a + p.input.x, 0) / 2, iy = players.reduce((a, p) => a - p.input.y, 0) / 2;
      fly.sp = damp(fly.sp, fly.hit > 0 ? 7 : 13.5, 1.6, dt); fly.v.x = damp(fly.v.x, ix * 9, 4, dt); fly.v.y = damp(fly.v.y, iy * 6 + (craneP.y < 4.5 ? 3.4 : 0) + (fly.t < 1.6 ? 4 : 0), 3.5, dt);
      craneP.x = clamp(craneP.x + fly.v.x * dt, -8, 8); craneP.y = clamp(craneP.y + fly.v.y * dt, 1.3, 11); craneP.z -= fly.sp * dt; if (craneP.y > 10.9) fly.v.y = Math.min(0, fly.v.y);
      fly.roll = damp(fly.roll, -fly.v.x * 0.06 + (fly.hit > 0 ? Math.sin(t * 24) * 0.22 : 0), 6, dt); crane.position.set(craneP.x, craneP.y + Math.sin(t * 6.5 + 2) * 0.16, craneP.z); crane.rotation.set(0, PI + fly.v.x * -0.03, -fly.roll); crane.updateMatrixWorld(true);
      flood.z = Math.max(craneP.z + 7, flood.z - 16 * dt); flood.h = 1.6; flood.mesh.position.y = flood.drops.position.y = damp(flood.mesh.position.y, craneP.z < -122 ? -4.2 : 0, 2, dt);
      rig.position.z = Z0[3] + Math.min(0, craneP.z + 112);
      const bump = (why) => { fly.hit = 0.9; fly.hits++; const w = at(p4, craneP.x, craneP.y, craneP.z); game.shake(0.6); sfx('hurt', w); fx.paper?.(w, 24); if (fly.hits === 1) say('bubu', why, 1.6); };
      for (const n of nets) if (!n.cut && craneP.z < n.z + 1.5) { n.snip(); bump('纸条！我来剪！……晚了。'); }
      for (const o of tents) if (o.up > 0.45 && o.hurt <= 0 && Math.abs(craneP.z - o.z) < 1.6 && Math.abs(o.tip.x - craneP.x) < 2.4 && !o.hitOnce) { o.hitOnce = true; o.hurt = 3; bump('铁铁！照它！'); }
      if (craneP.z < -352) { S.fly = 'done'; turn(4); }
    }

    // ════════════════ 页五：最后一页 ════════════════
    const p5 = pages[4]; let label, labelHome;
    {
      const pg = (x, z) => mixC(mixC('#f6eedb', '#ece0c4', blot(x, z) * 0.5 + 0.5), '#fdf7e8', 1 - smoothstep(Math.abs(x), 1.5, 5)); slab(p5, -21, 21, 9, -40, pg, { wax: 0.05 }); wallsX(p5, 12.5, 9, -40); backWall(p5, 7.5); solid(p5, [0, 6, -24.6], [44, 20, 0.6], { noCam: true });
      const big = atlas.art(rect(-7.5, 0, 7.5, 10.4, 0.08), 84, (g, b) => {
        fillAll(g, b, '#fbf4e2'); wash(g, rect(...b), '#fbf4e2', 0.5); for (let i = 0; i < 5; i++) wash(g, oval(-6 + i * 3, 9.6, 1.8, 0.8), '#bcd8ee', 0.7); patch(g, oval(5.7, 8.9, 0.85), '#f7cf4a', { s: 1 }); for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2; line(g, [[5.7 + Math.cos(a) * 1.1, 8.9 + Math.sin(a) * 1.1], [5.7 + Math.cos(a) * 1.5, 8.9 + Math.sin(a) * 1.5]], '#e2842a', 0.09); }
        patch(g, smooth([[-7.6, -0.2], [7.6, -0.2], [7.6, 1.7], [3, 2.1], [-2, 1.8], [-7.6, 2.2]]), '#9cc06a', { s: 1.8, outline: null }); for (let i = 0; i < 24; i++) { const x = rnd(-7, 7), y = rnd(0.3, 1.4); line(g, [[x, y], [x + rnd(-0.1, 0.1), y + 0.35]], '#5f9440', 0.05); }
        drawFox(g, -3.6, 1.35, 5.2, { like: 1, hand: 0.05 }); drawKid(g, 0, 1.3, 6.3, { hand: 0.05 }); drawTin(g, 3.7, 1.3, 5.2, { like: 1, flip: true, hand: 0.05 }); // 手拉手
        text(g, '布布', -3.8, 8.1, 0.62, '#c8562a', 0.05); text(g, '小满', 0, 9.05, 0.7, '#3b2a26'); text(g, '铁铁', 3.9, 8.1, 0.62, '#1f7a74', -0.04); text(g, '我们三个', -4.6, 0.78, 0.86, '#7a3a2a', 0.02); line(g, rect(...b), '#d8c4a0', 0.12, true);
      });
      const k = kit(); k.card(big, [0, 0.3, 0], [-0.045, 0, 0], { d: 0.26, wax: 0.12 }); for (const e of [-1, 1]) { k.box(2, 0.55, 0.03, '#e6dfae', [e * 6.9, 10.3, 0.05], [0, 0, e * -0.7], { wax: 0 }); k.box(0.5, 5.4, 2.6, '#cdb48a', [e * 4.6, 2.6, -1.5]); } piece(p5, k, [0, 0, -24], { delay: 0.7 });
      // 两只小纸人：很旧的，折痕都磨白了
      const f = signArt(1.9, 2.1, (g) => drawFox(g, -0.12, 0.15, 1.8, { like: 1 }), '#f7ead0', 80), tt = signArt(1.9, 2.1, (g) => drawTin(g, -0.05, 0.15, 1.8, { like: 1 }), '#e2ece6', 80); for (const [a, x, r] of [[f, -10, 0.5], [tt, 10, -0.5]]) { const q = kit(); q.card(a, [0, 0, 0], [0, r, 0]); piece(p5, q, [x, 0, -19]); }
      ruled(p5, -20.4, 20.4, 8.4, -39, 4.8, '#c9b48e', 0.03);
      for (let i = 0; i < 26; i++) p5.stat.shape(oval(0, 0, 0.09, 0.09, 6), RIB[i % 4], [rnd(-9, 9), 0.03, rnd(-4, -20)], [-PI / 2, 0, rnd(0, 3)], { d: 0.02 }); // 蜡笔屑
      for (const [x, z, r, c] of [[-8.6, -7, 0.5, '#e2742c'], [8.2, -12, -0.9, '#1f8c84'], [-7.4, -15, 1.6, '#f0b92e']]) { const q = p5.stat.at([x, 0.34, z], [0, r, 0]).at([0, 0, 0], [0, 0, PI / 2]); q.geo(new THREE.CylinderGeometry(0.34, 0.34, 3.4, 16), c, [0, 0, 0], undefined, undefined, 0.2); q.geo(new THREE.CylinderGeometry(0.12, 0.32, 0.7, 16), shade(c, -0.1), [0, 2.05, 0], undefined, undefined, 0.6); q.geo(new THREE.CylinderGeometry(0.36, 0.36, 2.3, 16), '#f3e8cc', [0, -0.2, 0], undefined, undefined, 0.05); solid(p5, [x, 0.34, z], [3.4, 0.68, 0.7], { rot: [0, r, 0] }); }
      flowers(p5, [[-9.5, -21], [-8.4, -22], [9.4, -21.4], [8.2, -22.2], [-10.6, -20.4], [10.8, -20.6]]);
      // 半张标签
      const tag = [[-0.9, -0.5], [0.55, -0.5], [0.9, -0.2], [0.9, 0.2], [0.55, 0.5], [-0.9, 0.5], [-0.78, 0.3], [-0.95, 0.12], [-0.76, -0.1], [-0.92, -0.3]], ta = atlas.art(tag, 110, (g, b) => { fillAll(g, b, '#c99a5e'); wash(g, rect(...b), '#c99a5e', 0.8); patch(g, oval(0.6, 0, 0.1), '#f3e2bd', { s: 0.2 }); for (const y of [0.2, -0.02, -0.24]) line(g, [[-0.62, y], [0.3, y + rnd(-0.03, 0.03)]], '#7a4e2a', 0.03); }), q = kit(); q.card(ta, [0, 0, 0], undefined, { d: 0.03, both: true, wax: 0.05 }); label = new THREE.Group(); label.add(q.mesh()); label.scale.setScalar(1.15); labelHome = V(1.9, 1.35, -23.55); label.position.copy(labelHome); label.rotation.set(-0.05, 0, 0.2); p5.g.add(label);
    }
    const heart = { t: 0, state: 'walk' }; D.heart = heart;

    // ═════ 可选小游戏：纸相扑 ═════
    const RING = V(-8.6, 0, -33); { const k = p1.stat; k.geo(new THREE.CylinderGeometry(1.9, 2.0, 0.5, 36), '#d9b27a', [RING.x, 0.25, RING.z]); k.geo(new THREE.TorusGeometry(1.55, 0.09, 8, 40), '#f4ead2', [RING.x, 0.52, RING.z], [PI / 2, 0, 0]); drum(p1, [RING.x, 0.25, RING.z], 1.95, 0.5);
      const s = signArt(3, 1.5, (g) => { text(g, '纸相扑', 0, 0.98, 0.66, '#a3402e', 0.03); text(g, '敢不敢', 0, 0.4, 0.4, INK); }); const q = kit(); q.card(s, [0, 1.3, 0]); q.box(0.14, 1.5, 0.1, '#b98a55', [0, 0.7, -0.1]); piece(p1, q, [RING.x - 0.2, 0, RING.z - 2.6]); }
    const sumoArt = [drawFox, drawTin].map((f, i) => atlas.art(smooth([[-0.75, 0], [0.75, 0], [0.95, 0.8], [0.8, 1.9], [0.5, 2.3], [-0.5, 2.3], [-0.8, 1.9], [-0.95, 0.8]], 5), 84, (g, b) => { fillAll(g, b, i ? '#cfe6e0' : '#f7dcb8'); wash(g, rect(...b), i ? '#cfe6e0' : '#f7dcb8', 0.6); f(g, 0, 0.1, 1.95, { like: 0.8 }); patch(g, rect(-0.42, 0.3, 0.42, 0.55, 0.03), '#f4f0e6', { s: 0.3 }); }));
    const sumo = sumoArt.map((a, i) => { const g = new THREE.Group(), k = kit(); k.card(a, [0, 0, 0], [0, i ? -0.5 : 0.5, 0], { d: 0.08, s: 0.72, both: true }); g.add(k.mesh()); g.position.set(RING.x + (i ? 0.7 : -0.7), 0.52, RING.z); p1.g.add(g); return g; });
    Object.assign(mini, { x: 0, ph: [0, 2], cd: [0, 0], win: [0, 0], t: 0, rest: 0, push: [0, 0], lost: -1 });
    const sumoView = { yaw: PI, update(c) { c.fov = 40; c.position.set(RING.x, 3.1, RING.z + 6.4); c.lookAt(RING.x, 0.95, RING.z); c.userData.focus = 6.8; } };
    const score = () => game.objective(`纸相扑 ${mini.win[0]} : ${mini.win[1]}　前倾时按“剪刀”／“手电”`);
    const startSumo = () => { if (mini.on) return; if (!both((p) => Math.hypot(p.pos.x - RING.x, lz(p) - RING.z) < 6)) { say('book', '相扑要两个人。把你朋友叫来。', 2.4); return; } mini.on = true; Object.assign(mini, { x: 0, win: [0, 0], t: 0, rest: 1.4, lost: -1 }); hush(); players.forEach((p, i) => { p.stopTool(); p.pose('sit'); p.rider = (q) => { q.pos.set(RING.x + (i ? 2.9 : -2.9), 0, RING.z + 0.6); q.yaw = i ? -PI / 2 + 0.3 : PI / 2 - 0.3; }; }); game.shareView(sumoView); say('book', '纸人往前倾的那一下，再按！', 2.6); score(); };
    for (const by of ['needle', 'magnet']) game.target({ by, kind: 'tap', pos: at(p1, RING.x, 1.2, RING.z), range: 3.4, label: '来一局纸相扑', canUse: () => here(0) && !mini.on && mini.t <= 0, onStart: startSumo });
    mini.tap = (i) => { if (mini.rest > 0 || mini.cd[i] > 0) return; mini.cd[i] = 0.26; const f = Math.sin(mini.ph[i]), good = f > 0.35, dir = i ? -1 : 1; mini.x += dir * (good ? 0.11 + 0.19 * f : -0.05); mini.push[i] = good ? 1 : -0.6; sfx(good ? 'bossStomp' : 'uiMove', sumo[i].getWorldPosition(V()), { volume: good ? 0.5 : 0.8, pitch: 1.6 }); if (good) { fx.dust(at(p1, RING.x + mini.x, 0.55, RING.z), 0.8); game.vibrate(1 - i, 40); } };
    const endSumo = (w) => { mini.on = false; mini.t = 4; game.shareView(null); players.forEach((p, i) => { p.rider = null; p.pose(null); p.teleport(at(p1, RING.x + (i ? 2.8 : -1.8), 0.05, RING.z + 2.6)); }); game.objective(S.draw ? '' : '布布：用“剪刀”剪开虚线'); fx.confetti(at(p1, RING.x, 2, RING.z)); sfx('win', players[w].pos); w ? (say('tietie', '重心低。物理赢了。', 2), say('bubu', '纸太软了！不算！', 1.8)) : (say('bubu', '哈！我天下无敌！', 1.8), say('tietie', '你推的时候叫得太大声。', 2.2)); };
    movers.push({ pg: p1, update(dt) {
      if (!mini.on) { mini.t = Math.max(0, mini.t - dt); return; }
      mini.t += dt; mini.rest -= dt; for (const i of [0, 1]) { mini.cd[i] -= dt; mini.ph[i] += dt * (4.6 + mini.t * 0.05); mini.push[i] = damp(mini.push[i], 0, 7, dt); }
      for (const i of [0, 1]) { const d = i ? -1 : 1, lean = Math.sin(mini.ph[i]) * 0.24 + mini.push[i] * 0.22; sumo[i].position.x = RING.x + mini.x * 1.1 + (i ? 0.7 : -0.7) + d * mini.push[i] * 0.12; sumo[i].rotation.z = mini.lost === i ? d * 1.4 * Math.min(1, (1.6 - mini.rest) * 3) : -d * lean; sumo[i].position.y = 0.52 + Math.abs(Math.sin(mini.ph[i])) * 0.05; }
      if (mini.lost < 0 && Math.abs(mini.x) > 1) { const w = mini.x > 0 ? 0 : 1; mini.win[w]++; mini.lost = 1 - w; mini.rest = 1.6; sfx('land', sumo[0].getWorldPosition(V())); game.shake(0.3); score(); }
      if (mini.lost >= 0 && mini.rest <= 0.05) { mini.x = 0; mini.lost = -1; if (Math.max(...mini.win) >= 2) return endSumo(mini.win[0] > mini.win[1] ? 0 : 1); }
      if (mini.t > 45) endSumo(mini.win[0] === mini.win[1] ? (mini.x > 0 ? 0 : 1) : mini.win[0] > mini.win[1] ? 0 : 1);
    } });
    D.mini = mini;

    pages.forEach((pg) => { if (pg.stat.list.length) pg.g.add(pg.stat.mesh()); });
    D.atlasUsed = [atlas.x, atlas.y + atlas.h];

    // ═════ 翻页 ═════
    const threads = [sunLine, cable, ...bags.map((b) => b.l), ...parts.map((o) => o.line)];
    const show = (n) => { pages.forEach((q, i) => { q.g.visible = i === n; q.loose.forEach((m) => { m.visible = i === n && m.material !== shadowM; }); }); rig.position.z = Z0[n]; threads.forEach((l) => { l.visible = false; }); aux.intensity = 0; torch.boost = false; };
    show(0);
    function openPage(n, instant) { S.page = n; show(n); stage.setMood(MOOD[n], instant ? 0 : 0.8); if (n === 3) flood.z = 17; instant ? setUp(pages[n]) : (popUp(pages[n]), pages[n].t = n < 4 ? -0.75 : 0); }
    const tipBottle = () => { sfx('door', V(0, 4, p4.z0 + 20)); tween(0.9, (k) => { bottle.rotation.x = -PI / 2 * k * k; bottle.position.y = 0.4 + Math.sin(k * PI) * 0.6 + 4.4 * k * k; }, () => { game.shake(0.7); sfx('inkSplat', V(0, 0, p4.z0 + 14)); fx.splash?.(V(0, 0.4, p4.z0 + 12), 1); }); };
    const INTRO = {
      1: () => { const z = p2.z0; return [{ from: [0, 17, z + 27], to: [0, 9, z + 17], look: [0, 1, z - 22], lookTo: [0, 0, z - 5], time: 4.6, say: ['book', '第二页。海上，风平浪静。', 2.6] }]; },
      2: () => { const z = p3.z0; return [{ from: [0, 20, z + 26], to: [0, 13, z + 18], look: [0, 1, z - 18], lookTo: [0, 2, z - 12], time: 4.8, say: ['book', '第三页。一堵墙，把他们分开了。', 3] }, { from: [-9.2, 1.9, z - 2.2], to: [-8.6, 1.7, z - 1.6], look: [-5.6, 0.5, z + 2.1], time: 2.8, say: ['bubu', '铁铁？你在那边吗？', 1.8] }, { from: [9.2, 1.9, z - 2.2], to: [8.6, 1.7, z - 1.6], look: [5.6, 0.5, z + 2.1], time: 2.8, say: ['tietie', '在。我这边画的都是你。', 2.2] }]; },
      3: () => { const z = p4.z0; return [{ from: [0, 14, z - 26], to: [4, 6, z - 12], look: [0, 1, z - 6], lookTo: [0, 3, z + 8], time: 3.6, say: ['book', '第四页。然后，一切都很顺利。', 2.6] }, { from: [12, 5.5, z - 7], to: [10.5, 5, z - 9], look: [0, 3, z + 16], lookTo: [0, 1.6, z + 9], time: 3.6, onStart: () => tipBottle(), say: ['book', '……哎呀。墨水瓶倒了。', 2.2] }, { from: [3.4, 2.2, z - 7], to: [2.4, 1.8, z - 6], look: [0, 1, z - 1], time: 1.8, say: ['bubu', '改掉！快改掉！', 1.4] }]; },
      4: () => { const z = p5.z0; return [{ from: [0, 6, z + 16], to: [0, 4.4, z + 12], look: [0, 3, z - 24], lookTo: [0, 4, z - 24], time: 5.2 }]; },
    };
    function turn(n) {
      if (S.turning || S.page >= n) return; S.turning = true; S.phase = 'cut'; game.objective(''); hush(); const a = cur(), b = pages[n], ez = n === 4 ? 0 : a.z0 + Math.min(...players.map(lz)); let entered = false;
      players.forEach((p) => { p.lock(true); p.slow = 1; p.gliding = null; });
      const enter = () => { if (entered) return; entered = true; game.shareView(null); openPage(n); game.checkpointIndex = PAGE_CP[n]; const c = cps[PAGE_CP[n]].obj; players.forEach((p, i) => { p.rider = null; p.pose(null); if (!p.alive) p.respawn(c.spawns[i]); p.teleport(_v.copy(c.spawns[i]).setY(n < 4 && !game.fastCut ? 24 + i * 5 : 0.05)); p.yaw = PI; }); sheet.position.set(0, 0, b.z0 - 25); }; // 新的一页先铺好，人再从天上掉下来
      const flip = (k0, k1, sec) => { sheet.visible = true; sheet.material.opacity = 1; tween(sec, (k) => sheet.userData.set(lerp(k0, k1, k1 < 1 ? ease(k) : k * k)), () => { if (k1 < 1) return; const e = V(-8, 0, b.z0 - 8); fx.dust(e, 3); game.shake(0.25); sfx('land', e); tween(0.35, (k) => { sheet.material.opacity = 1 - k; }, () => { sheet.visible = false; }); }); };
      const first = n === 4 ? { from: [craneP.x, craneP.y + 5, p4.z0 - 338], to: [0, 14, p4.z0 - 366], look: [0, 16, p4.z0 - 372], time: 1.1 }
        : { from: [3, 13, ez + 19], to: [0, 15, ez + 22], look: [0, 2, ez - 6], time: 1.9, onStart() { foldDown(a); sheet.position.set(Math.max(...players.map((p) => p.pos.x)) + 0.9, 0, ez - 12); sfx('pageTurn', V(0, 4, ez)); flip(0, 0.62, 1.9); } };
      const intro = INTRO[n](), st = intro[0].onStart; intro[0].onStart = () => { enter(); sfx('pageTurn', V(0, 4, b.z0)); if (n < 4) flip(0.55, 1, 1.0); else { audio.music(null); audio.intensity(0); } st?.(); };
      game.cutscene([first, ...intro]).then(() => { enter(); sheet.visible = false; setUp(b); setUp(a); if (n === 3) { bottle.rotation.x = -PI / 2; bottle.position.y = 4.8; } if (n === 4) { audio.music(null); audio.intensity(0); } players.forEach((p) => p.lock(false)); S.turning = false; S.phase = 'play'; onEnter[n]?.(); });
    }
    D.turn = turn; D.openPage = openPage;
    const onEnter = {
      1() { say('bubu', '风平浪静？好无聊啊。', 2); game.objective('按“喊”，给故事加点浪'); }, // 不喊也会自己起浪
      2() { game.objective('把你墙上的画，念给对面听'); say('book', '你看见的，是对面要找的。', 2.8); },
      3() { game.objective('一口气往前跑！'); say('tietie', '墨水怕光。我断后。', 1.8); },
      4() { game.objective(''); tween(14, () => {}, () => { if (heart.state === 'walk') game.objective('走近一点看'); }); },
    };

    // 从某一页开始（前面插了别的小节）：把这一页的开场镜头补上
    D.begin = (i) => {
      const n = cps[i].pg; lastCp = i; settle(i); S.phase = 'cut'; if (n === 3) flood.z = 17;
      game.cutscene(INTRO[n]()).then(() => { if (n === 3) { bottle.rotation.x = -PI / 2; bottle.position.y = 4.8; } S.phase = 'play'; onEnter[n]?.(); });
    };

    // ═════ 每帧 ═════
    cpWhen(1, () => S.draw && here(0) && both((p) => lz(p) < -52.3)); cpWhen(3, () => here(1) && both((p) => lz(p) < -33.2)); cpWhen(5, () => S.spine && here(2) && both((p) => lz(p) < -28.5)); cpWhen(7, () => here(3) && both((p) => lz(p) < -61.2)); cpWhen(8, () => here(3) && both((p) => lz(p) < -101.5));
    let lastCp = -1; const _white = new THREE.Color(2.2, 2.0, 1.6);
    // 直接跳检查点（重生、调试）时把前面的谜题补成解开的样子
    const settle = (i) => { const n = cps[i].pg; if (n !== S.page && !S.turning) { hush(); openPage(n, true); S.phase = 'play'; onEnter[n]?.(); } if (i >= 1) { fixGap(true); if (!S.draw) { S.draw = true; cBridge.on = false; cBridge.t.enabled = false; bridge2.drop(true); } } if (i >= 3) S.storm = true; if (i >= 5) openSpine(true); if (n === 3) { for (const s of segs) if (s.a > cps[i].z - 10) landSeg(s, true); if (i >= 7) { while (bars[0].left) bars[0].cut(true); S.inkBridge = true; flap.drop(true); } if (i >= 8) while (bars[1].left) bars[1].cut(true); } };
    game.add({ update(dt, t) {
      for (const k of tasks.slice()) { k.t += dt; const q = Math.min(1, k.t / k.sec); k.fn(q); if (q >= 1) { tasks.splice(tasks.indexOf(k), 1); k.done?.(); } }
      for (const w of waits.slice()) if (w.test()) { waits.splice(waits.indexOf(w), 1); w.fn(); }
      if (game.checkpointIndex !== lastCp) { lastCp = game.checkpointIndex; if (!S.turning && lastCp >= 0) settle(lastCp); }
      const pg = cur(); if (pg.t < 8) { pg.t += dt; poseOf(pg); }
      // 剪刀开合
      snapT += dt; aimT -= dt; const op = snapT < 0.07 ? lerp(0.42, 0.02, snapT / 0.07) : snapT < 0.3 ? lerp(0.02, 0.3, (snapT - 0.07) / 0.23) : 0.3; blades[0].rotation.y = op; blades[1].rotation.y = -op; if (aimT <= 0) bubu.aim = null;
      // 光
      torch.len = damp(torch.len, torch.boost ? 42 : S.fly === 'fly' || (S.page === 1 && lz(tietie) < -76) ? 34 : 20, 6, dt); torch.half = damp(torch.half, torch.boost ? 0.17 : 0.3, 6, dt); torch.k = damp(torch.k, torch.on ? 1 : 0, torch.on ? 16 : 11, dt); if (!torch.on && torch.k < 0.01) torch.k = 0;
      torchSpot.position.copy(torch.from).addScaledVector(torch.dir, S.fly === 'fly' ? 2.6 : 0.7); torchSpot.target.position.copy(torchSpot.position).add(torch.dir); torchSpot.angle = torch.half * 1.12; torchSpot.intensity = torch.k * (torch.boost ? 2600 : S.page === 3 ? 240 : 480); lensM.color.set('#4a4438').lerp(_white, torch.k);
      torch.cone ??= fx.lightCone?.() ?? null; if (torch.cone) { torch.cone.visible = torch.k > 0.01; if (torch.cone.visible) torch.cone.set(torch.from, torch.dir, torch.len, torch.half, torch.k * 1.3); }
      dashM.opacity = 0.24 + 0.16 * Math.sin(t * 2.4);
      for (const k of inks) {
        if (k.pg !== pg) continue; const L = lit(k.w, k.r * 0.8); if (L) k.hot = 0.4; else k.hot = Math.max(0, k.hot - dt); const on = k.hot > 0; if (on && k.k < 0.02) sfx('uiMove', k.w, { volume: 0.4, pitch: 1.6 });
        k.k = damp(k.k, on ? (L ? 1 : 0.45) : 0, on ? 14 : 16, dt); if (k.k < 0.01) k.k = 0; k.mesh.visible = k.k > 0; k.mesh.material.opacity = Math.min(1, k.k * 1.05); k.mesh.material.emissiveIntensity = 0.12 + 0.2 * k.k + (L ? 0 : 0.1 * Math.sin(t * 40)); if (k.hint) k.hint.visible = k.k < 0.6; if (k.col) k.col.enabled = on;
      }
      // 落地辅助：快落到亮着的墨水平台边上时，往中间带一点（只在边缘一圈起作用）
      for (const p of players) {
        if (!p.alive || p.grounded || p.rider || p.vel.y > -1 || p.pos.y > 2.2 || p.pos.y < -0.2) continue; let best = null, bd = 99;
        for (const k of inks) { if (!k.col || k.pg !== pg || k.hot <= 0) continue; const dx = k.w.x - p.pos.x, dz = k.w.z - p.pos.z, d = Math.hypot(dx, dz); if (d < bd && d < k.r + 1 && (d < k.r || dx * p.vel.x + dz * p.vel.z > 0)) { bd = d; best = k; } } // 不往身后那块拉
        if (best && bd > best.r * 0.6) { const q = Math.min(3.4 * dt, bd) / bd; p.pos.x += (best.w.x - p.pos.x) * q; p.pos.z += (best.w.z - p.pos.z) * q; }
      }
      for (const m of movers) if (m.pg === pg) m.update(dt, t);
      // 出口
      if (S.phase === 'play' && !S.turning && !mini.on) for (const e of exits) { if (e.pg !== pg) continue; const n = players.map((p) => p.alive && Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) < 3.6 && p.pos.y < 3); if (n[0] && n[1]) turn(e.next); else if ((n[0] || n[1]) && !e.told) { e.told = true; game.ui.toast(n[0] ? '等等铁铁' : '等等布布'); } }
      // 掉队太远：旁白把人拎过来
      if (here(2) || here(0)) for (const p of players) { const i = game.checkpointIndex, z = cps[i].z; p.lost = i % 2 === 1 && p.alive && p.grounded && lz(p) > z + 14 ? (p.lost ?? 0) + dt : 0; if (p.lost > 2) { p.lost = 0; fx.poof(p.pos); p.teleport(cps[i].obj.spawns[p.id]); fx.poof(p.pos); say('book', '落下一个。我翻回去捡。', 2); } }
      finale(dt, t);
    } });

    // ═════ 收尾 ═════
    const TALK = [[0, 'bubu', '左边那个……是我。', 2], [3, 'tietie', '右边是我。掉漆的地方都对。', 2.6], [6.6, 'bubu', '所以不是长得像。', 1.8], [9.4, 'tietie', '我的发条停过。你换过棉花。', 2.6], [13.2, 'bubu', '……我们本来就认识。', 2.4]];
    function finale(dt, t) {
      if (S.page !== 4 || S.phase !== 'play') return;
      stageSpot.intensity = damp(stageSpot.intensity, 900, 0.8, dt); if (heart.state === 'blow') return;
      label.rotation.z = 0.2 + Math.sin(t * 2.2) * 0.03;
      if (heart.state === 'walk') { if (both((p) => lz(p) < -13)) heart.state = 'look'; }
      else if (heart.state === 'look') { heart.t += dt; if (heart.t > 5.5) { heart.state = 'talk'; heart.t = 0; heart.n = 0; } }
      else if (heart.state === 'talk') { heart.t += dt; const l = TALK[heart.n]; if (l && heart.t > l[0]) { heart.n++; game.say(l[1], l[2], l[3]); } if (heart.t > 17) { heart.state = 'blow'; blow(); } }
    }
    function blow() {
      const z = p5.z0, from = label.position.clone(), rot = label.rotation.clone(); let gust = null;
      const path = new THREE.CatmullRomCurve3([from, V(1.2, 2.6, -20), V(-2, 4.6, -15), V(-7, 9, -22), V(-16, 20, -50), V(-34, 46, -140), V(-36, 52, -200)]);
      const go = () => { audio.sfx('fanBlow'); gust = fx.gust?.(); gust?.set(V(12, 3, z - 14), V(-1, 0.25, -0.35).normalize(), 26, 1); tween(7, (k) => { path.getPoint(k < 0.42 ? 0.5 * (k / 0.42) ** 1.5 : 0.5 + 0.5 * ((k - 0.42) / 0.58) ** 1.15, label.position); label.scale.setScalar(1 + Math.max(0, k - 0.42) * 4.5); label.rotation.set(rot.x + k * 13, k * 9, rot.z + k * 7); }, () => { gust?.dispose?.(); }); fx.paper?.(V(0, 2, z - 20), 24); };
      const mid = _v.addVectors(bubu.pos, tietie.pos).multiplyScalar(0.5).clone();
      game.cutscene([
        { from: [3.4, 2.4, z - 19.4], to: [2.6, 1.9, z - 21], look: [1.9, 1.35, z - 23.6], time: 3.2, say: ['tietie', '那儿夹着……半张标签！', 2.2] },
        { from: [mid.x - 5, 3, mid.z + 7], to: [mid.x - 6, 4, mid.z + 8], look: [0, 3, z - 20], lookTo: [-6, 8, z - 26], time: 3, onStart: go, say: ['bubu', '抓住它！', 1.2] },
        { from: [4, 5, z + 6], to: [0, 9, z + 2], look: [-9, 11, z - 30], lookTo: [-34, 47, z - 196], time: 4.4, say: ['book', '剩下的故事，你们自己写吧。', 3] },
      ]).then(() => { S.end = true; game.finishChapter(); });
    }
    D.blow = blow;

    // ═════ 镜头 ═════
    const hint = (pg, x, y, z, o) => game.cameraHint({ pos: [x, y, z + pg.z0], ...o });
    hint(p1, 0, 0, -62, { radius: 7, pitch: 0.42, dist: 9.5 }); hint(p1, 0, 0, -74, { radius: 7, pitch: 0.5, dist: 9 }); hint(p1, 0, 0, -34, { radius: 5, pitch: 0.3, dist: 8.5 });
    for (const z of [-12, -20, -28]) hint(p2, 0, 0, z, { radius: 7, pitch: 0.56, dist: 9.5 }); hint(p2, -6.4, 7, -41.5, { radius: 3.4, pitch: 0.44, dist: 7.5 }); for (const z of [-50, -58, -66, -73]) hint(p2, 1, 0, z, { radius: 6, pitch: 0.55, dist: 9.5 });
    for (const e of [-1, 1]) { hint(p3, e * 6.6, 0, -7, { radius: 9, pitch: 0.16, dist: 8.5 }); hint(p3, e * 6.6, 0, -20, { radius: 5, pitch: 0.12, dist: 8.5 }); }
    hint(p3, 2, 0, -33, { radius: 6.5, pitch: 0.14, dist: 8.5 }); hint(p3, 0, 0, -45, { radius: 8, pitch: 0.2, dist: 9 });
    for (let z = 0; z > -112; z -= 9) hint(p4, 0, 0, z, { radius: 8, pitch: 0.84, dist: 12.5 });
    hint(p5, 0, 0, -8, { radius: 9, pitch: 0.2, dist: 8 }); hint(p5, 0, 0, -20, { radius: 9, pitch: 0.06, dist: 9.5 });

    // ═════ 开场 ═════
    players.forEach((p) => p.pose('sit'));
    if (!game.fastCut) p1.pieces.forEach((q) => { q.g.rotation[q.axis] = q.fold * PI / 2 * 0.992; });
    game.cutscene([
      { from: [0, 44, 30], to: [0, 24, 27], look: [0, 0, -14], lookTo: [0, 0, -18], time: 4.2, onStart: () => popUp(p1), say: ['book', '从前，有一本很久没人翻的书。', 3] },
      { from: [-3.6, 1.5, -1.8], to: [-2.9, 1.3, -0.9], look: [-0.9, 0.35, 2.1], time: 3.2, say: ['bubu', '疼——咦，地是软的。', 2] },
      { from: [3.7, 1.7, -1.7], to: [3.0, 1.45, -0.8], look: [0.9, 0.35, 2.1], time: 3.4, say: ['tietie', '是纸。我们掉进书里了。', 2.4] },
      { from: [0, 3, 8.5], to: [0, 4.6, 11], look: [0, -1.4, -4], lookTo: [0, 0, -20], time: 4, say: ['book', '为了剧情，他们捡到剪刀和手电。', 3] },
    ]).then(() => { setUp(p1); players.forEach((p) => p.pose(null)); S.phase = 'play'; if (game.checkpointIndex > 0) return; game.objective('点按“剪刀”，按住“手电”，试试看'); say('bubu', '我不是你故事里的狐狸！', 2); });

    // ═════ 台词触发 ═════
    const act = (test, fn) => when(() => S.phase === 'play' && !S.turning && !mini.on && test(), fn);
    const some0 = (n, z) => here(n) && some((p) => lz(p) < z);
    act(() => some0(0, -4), () => { say('bubu', '这画的谁啊，真丑。', 1.8); say('tietie', '有点像你。', 1.4); say('bubu', '长得像而已！', 1.4); });
    act(() => some0(0, -8.5) && !S.gap1, () => { gapTold = true; say('book', '从前，森林里有一座断桥。', 2.4); game.objective('按“喊”，跟旁白抗议'); });
    act(() => some0(0, -26) && !S.draw, () => { say('book', '前面是一座立着的桥。很立。', 2.4); game.objective('布布：用“剪刀”剪开虚线'); });
    act(() => S.draw && some0(0, -53), () => { say('book', '河上什么也没有。真的没有。', 2.4); say('tietie', '有。手电照得出来。', 2); game.objective('铁铁按住“手电”，布布踩着光走'); });
    act(() => here(0) && !S.tree && bubu.alive && bubu.grounded && lz(bubu) < -84.2, () => { say('bubu', '到了！这棵树，借我用用。', 2.2); game.objective('布布：剪倒大树，给铁铁当桥'); });
    act(() => here(1) && S.storm && some((p) => lz(p) < -9), () => game.objective('踩着纸船，跳到小岛'));
    act(() => here(1) && both((p) => lz(p) < -33.2), () => { say('bubu', '帆上那俩，怎么又是他们？', 2.2); say('tietie', '巧合。统计学上的。', 2); game.objective('铁铁爬上灯塔，用“手电”照海面'); });
    act(() => onTower() && !S.far, () => { say('tietie', '灯塔视野不错。礁石在水下面。', 2.4); game.objective('铁铁照路，布布踩着礁石过海'); });
    act(() => here(1) && S.shuttle && tietie.alive && lz(tietie) < -77, () => { say('tietie', '我不晕船。我晕绳子。', 2); game.objective('一起去翻页'); });
    act(() => here(2) && some((p) => lz(p) < -7) && S.step < 4, () => { say('bubu', '……它也背着针。', 1.8); say('tietie', '它肚子上也写着 7。', 2); say('bubu', '长得像而已。再说一遍。', 2); });
    act(() => here(2) && S.spine && both((p) => lz(p) < -28.5) && !S.key, () => { say('book', '城堡的门锁着。钥匙？没有。', 2.6); say('tietie', '有影子就行。', 1.6); game.objective('铁铁站上脚印照墙，布布剪胶带'); });
    act(() => S.key && here(2), () => game.objective('穿过大门，翻页'));
    act(() => here(3) && some((p) => lz(p) < -40) && !S.inkBridge, () => { say('tietie', '前面没字了！我来照！', 1.6); game.objective('铁铁照路，布布过去剪桥'); });
    act(() => here(3) && some((p) => lz(p) < -102), () => { say('bubu', '折纸鹤！上去！', 1.6); game.objective('两个人都跳上折纸鹤'); });
    let stormT = 0, gapT = 0; game.add({ update(dt) { if (here(1) && !S.storm) { stormT += dt; if (stormT > 9 || some((p) => lz(p) < -8.5)) stormOn(); } if (here(0) && gapTold && !S.gap1) { gapT += dt; if (gapT > 30) { say('book', '……你们倒是抗议一下啊。算了。', 2.6); fixGap(); } } } });

    // ── 同一步 40 秒没进展就提醒 ──
    const hints = [
      [() => here(0), () => (!S.gap1 ? 0 : !S.draw ? 1 : !S.tree ? (lz(bubu) < -83 ? 3 : 2) : 4), '不满意就喊出来。我脾气很好的。', '红色虚线，就是给剪刀看的。', '铁皮人在岸边按住“手电”，狐狸跟着光跳。', '对岸那棵树，底下有虚线。', '两个人都站进圈里，才翻得了页。'],
      [() => here(1), () => (both((p) => lz(p) < -33) || S.far ? (!S.far ? 1 : S.gondola === 'pier' ? 2 : !S.shuttle ? 3 : 4) : 0), '船来了再跳。别跳在船走了以后。', '灯塔有台阶。上去按住“手电”，慢慢转。', '狐狸，沙袋的绳子，剪。', '铁皮人坐进吊舱，狐狸再剪第二根。', '圈里站好，翻页。'],
      [() => here(2), () => (!S.spine ? S.step : !(S.fish && S.shaft && S.teeth) ? 4 : !S.key ? 5 : 6), '铁铁念①给布布听：手里拿什么，朝哪边。', '布布念②给铁铁听。看仔细朝向。', '铁铁念③，布布剪。', '布布念④，铁铁照住别动。', '鱼剪掉，胶带剪开，都挂在半空。', '铁皮人站在脚印上，对着墙照。', '门开了。还等什么。'],
      [() => here(3), () => (bars[0].left ? 0 : !S.inkBridge ? 1 : bars[1].left ? 2 : 3), '彩色纸条挡路，剪刀剪，多剪几下。', '铁铁照出圆片，布布跳过去剪桥。', '又是纸条。一个剪，一个照墨水。', '两个人都站到纸鹤旁边。'],
    ].map(([on, step, ...l]) => ({ on, step, l, t: 0, last: -1 }));
    let tick = 0; game.add({ update(dt) { tick += dt; if (tick < 0.5) return; const d = tick; tick = 0; if (S.phase !== 'play' || mini.on) return; for (const h of hints) { if (!h.on()) { h.t = 0; continue; } const s = h.step(); if (s !== h.last) { h.last = s; h.t = 0; } h.t += d; if (h.t > 40) { h.t = 0; if (h.l[s]) say('book', h.l[s], 3.6); } } } });

    Object.assign(D, { pages, segs, bars, inks, stumps, reefs, inkStep, boats, gon, flags, cards, parts, LS, crane, tents, nets, cuts, interests, setUp, popUp, sheet, startSumo, exits, takeOff, torchG,
      solve: { gap: () => fixGap(true), draw: () => cBridge.cut(), tree: () => cTree.cut(), storm: stormOn, bag0: () => cBags[0].cut(), bag1: () => cBags[1].cut(), spine: () => openSpine(), fish: () => cFish.cut(), shaft: () => cShaft.cut(), teeth: () => cTeeth.cut(), key: () => openKey(), bar: (i) => bars[i].cut(), flap: () => cFlap.cut() } });
  },
};
