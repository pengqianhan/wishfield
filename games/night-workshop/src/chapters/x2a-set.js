// 半夜的棋盘：布景。月光房间、小棋桌、座钟正面和门、木尺桥、跳棋垛、棋钟、头像。
import * as THREE from 'three';
import { rbox, cylG, lathe, torus, ball, v3, rnd, canvasTex, clockFace, lightBeam, gearGeo, damp, clamp, PI, TAU } from './x2a-kit.js';

const BOOKS = ['#a8453a', '#4b7a62', '#46709c', '#a3743c', '#7a4a72', '#c29a50', '#6b6a68', '#c9683f', '#54889a'];
const { sin, cos, min } = Math;

// 棋盘下面的桌子：围板 + 四条车削的腿
export function table(K, area, z, w, d) {
  const b = K.reg(area + '_far'), leg = [[0.62, -30], [0.62, -28], [0.36, -27], [0.42, -18], [0.62, -10], [0.36, -6], [0.36, -5.4], [0.7, -5], [0.7, -1]];
  for (const s of [-1, 1]) { b.add('wood', rbox(0.7, 1.7, d - 2.4, 0.08), [s * (w / 2 - 1), -2.2, z]); b.add('wood', rbox(w - 2.4, 1.7, 0.7, 0.08), [0, -2.2, z + s * (d / 2 - 1)]); for (const q of [-1, 1]) b.add('wood', lathe(leg, 14), [s * (w / 2 - 1.1), 0, z + q * (d / 2 - 1.1)]); }
}

export function room(game, K) {
  const { scene, mats } = game, far = K.reg('bg_far'), leather = mats.get('leather', { vertexColors: true, color: new THREE.Color(1.5, 2.6, 3), normalScale: 0.45 });
  far.add('wood', new THREE.BoxGeometry(130, 1, 200), [26, -30.5, -60], null, null, 0.1);
  far.add('plaster', new THREE.BoxGeometry(1, 110, 190), [-34, 20, -60], null, null, 0.035);
  far.add('plaster', new THREE.BoxGeometry(1, 110, 190), [76, 20, -60], null, null, 0.035);
  far.add('fabric', new THREE.BoxGeometry(40, 0.3, 90), [24, -29.8, -60], null, null, 0.1);
  // 右边一排大窗
  const pane = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.42, 0.62, 1.05), fog: false });
  for (const z of [-22, -78]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(34, 46), pane); win.position.set(75.3, 18, z); win.rotation.y = -PI / 2; scene.add(win);
    for (const dz of [-17, 0, 17]) far.add('woodPainted', rbox(1.4, 48, 1.3), [75, 18, z + dz]); for (const dy of [-23, 0, 23]) far.add('woodPainted', rbox(1.4, 1.3, 35), [75, 18 + dy, z]);
  }
  lightBeam(scene, [62, 40, -10], [0, -2, -20], 7, 13, '#8fb4ff', 0.09); lightBeam(scene, [62, 42, -56], [0, -2, -70], 7, 14, '#8fb4ff', 0.09); lightBeam(scene, [62, 44, -92], [0, -2, -106], 7, 14, '#8fb4ff', 0.1);
  // 左边顶天立地的书柜
  for (const [y, h0, h1] of [[-19, 7, 10], [-6, 7, 10], [7, 6.5, 10], [20, 6, 9]]) {
    far.add('wood', rbox(7, 0.9, 150, 0.1), [-28, y - 0.45, -52]);
    for (let z = 20; z > -124;) { const th = rnd(1, 2.6), h = rnd(h0, h1), c = BOOKS[Math.floor(rnd(0, BOOKS.length))]; if (rnd() < 0.09) { z -= rnd(1.5, 4); continue; } far.add(leather, new THREE.BoxGeometry(5, h, th - 0.08), [-27 + rnd(-0.4, 0.3), y + h / 2, z - th / 2], null, c); z -= th; }
  }
  for (const z of [22, -14, -50, -86, -126]) far.add('wood', rbox(7.4, 60, 1), [-28, 4, z]);
}

// 座钟正面：门洞在正中，双开门，门后是暖光和齿轮
export function facade(game, K, Z0) {
  const { scene, mats } = game, H = 7.4, W = 5.2, b = K.reg('three_far');
  for (const [x, y, w, h] of [[-12.6 - 0.3, 14, 20.6, 90], [12.6 + 0.3, 14, 20.6, 90], [0, H + 22, W + 0.4, 44], [0, -16, W + 0.4, 31]]) b.add('wood', rbox(w, h, 1.2, 0.1), [x, y, Z0]);
  for (const s of [-1, 1]) K.hit([s * 12.9, 6, Z0], [20.6, 14, 1.2]);
  const f = K.reg('three');
  for (const s of [-1, 1]) { f.add('woodLight', rbox(0.8, H + 0.6, 0.9, 0.2), [s * (W / 2 + 0.3), H / 2, Z0 + 0.6]); f.add('wood', cylG(1.8, 88, 20), [s * 21, 14, Z0 + 1]); f.add('brass', ball(0.42), [s * (W / 2 + 0.3), H + 0.8, Z0 + 0.8]); }
  f.add('woodLight', rbox(W + 2.2, 0.9, 1.1, 0.2), [0, H + 0.4, Z0 + 0.7]).add('brass', torus(1.4, 0.16, 10, 40, PI), [0, H + 0.8, Z0 + 0.8]);
  for (const y of [12.4, 48]) f.add('woodLight', rbox(46, 1.6, 2.6, 0.3), [0, y, Z0 + 1]);
  const map = clockFace(), face = new THREE.Mesh(new THREE.CircleGeometry(10, 72), new THREE.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.5, roughness: 0.5 }));
  face.position.set(0, 25.5, Z0 + 0.75); K.parent('three').add(face);
  f.add('brass', torus(10.2, 0.5, 14, 80), [0, 25.5, Z0 + 0.8]);
  const hands = [[0.7, 6.4, 0.5], [0.45, 8.8, -0.12]].map(([w, l, a], i) => { const g = K.rig((q) => q.add('steelDark', rbox(w, l, 0.2), [0, l * 0.38, 0]), { parent: K.parent('three') }); g.position.set(0, 25.5, Z0 + 1.1 + i * 0.15); g.rotation.z = a; return g; });
  f.add('brass', cylG(0.7, 0.8, 24).rotateX(PI / 2), [0, 25.5, Z0 + 1.2]);
  // 门后
  K.solid('three', 'floor', [0, -0.6, Z0 - 4], [W + 3, 1.2, 9], { bevel: 0.1 });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(18, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.82, 0.32), fog: false })); glow.position.set(0, 5, Z0 - 14); K.parent('three').add(glow);
  const cogs = [[-3, 4, 14, 0.4], [3.4, 6, 18, -0.31], [1.4, -0.2, 12, 0.47]].map(([x, y, N, w]) => { const m = new THREE.Mesh(gearGeo(N, { t: 1.4, spokes: 5 }), mats.get('brass')); m.scale.setScalar(0.42); m.position.set(x, y, Z0 - 11); m.userData.w = w; K.parent('three').add(m); return m; });
  // 两扇门
  const doors = [-1, 1].map((s) => {
    const w = W / 2, g = K.rig((q) => {
      q.add('wood', rbox(w - 0.04, H, 0.42, 0.06), [-s * w / 2, H / 2, 0]);
      for (const y of [1.9, 5.3]) { q.add('woodLight', rbox(w - 0.8, 2.6, 0.16, 0.1), [-s * w / 2, y, 0.24]); q.add('wood', rbox(w - 1.3, 2.1, 0.14, 0.12), [-s * w / 2, y, 0.32]); }
      q.add('brass', torus(0.3, 0.08, 8, 24), [-s * (w - 0.42), 3.5, 0.42]).add('brass', cylG(0.24, 0.16, 20).rotateX(PI / 2), [-s * (w - 0.42), 3.8, 0.3]); for (const y of [0.8, 3.6, 6.4]) q.add('brass', rbox(0.7, 0.24, 0.1, 0.03), [-s * 0.4, y, 0.26]);
    }, { parent: K.parent('three') }); g.position.set(s * w, 0, Z0 + 0.1); return g;
  });
  const col = K.hit([0, H / 2, Z0], [W, H, 0.8]);
  return { pos: v3(0, 3, Z0), open: false, k: 0, update(dt, t) { this.k = damp(this.k, this.open ? 1 : 0, 1.8, dt); col.enabled = this.k < 0.3; doors.forEach((d, i) => { d.rotation.y = (i ? -1 : 1) * this.k * -1.9 * -1; }); for (const c of cogs) c.rotation.z = t * c.userData.w; hands[1].rotation.z = -0.12 - t * 0.01; } };
}

// 木尺桥：立着，解开后倒下来（铰链在远端）
let rulerTex = null;
export function ruler(game, K, area, zNear, zFar) {
  const L = zNear - zFar + 1.6, W = 3.4, { audio, fx } = game;
  const g = K.rig((b) => { b.add('woodLight', rbox(W, 0.36, L, 0.08), [0, -0.2, L / 2], null, '#ffffff'); for (const s of [-1, 1]) b.add('brass', rbox(0.12, 0.4, L, 0.03), [s * W / 2, -0.2, L / 2]); b.add('brass', cylG(0.3, W + 0.8, 16).rotateZ(PI / 2), [0, -0.24, 0]); for (const z of [0.7, L - 0.6]) b.add('brass', rbox(W - 0.2, 0.05, 0.5, 0.02), [0, 0, z]); }, { parent: K.parent(area) });
  const tex = canvasTex(256, 1024, (x, w, h) => { x.fillStyle = '#d9b25e'; x.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(90,55,20,${rnd(0.02, 0.09)})`; x.fillRect(rnd(0, w), 0, rnd(1, 5), h); } x.fillStyle = '#2a1c10'; x.font = '600 54px Georgia, serif'; x.textAlign = 'center'; for (let i = 0; i <= 80; i++) { const y = (i / 80) * h, l = i % 10 === 0 ? 84 : i % 5 === 0 ? 58 : 34; x.fillRect(0, y - 1.5, l, 3); x.fillRect(w - l, y - 1.5, l, 3); if (i % 10 === 5) { x.save(); x.translate(w / 2, y); x.rotate(PI / 2); x.fillText(String((i + 5) / 10), 0, 18); x.restore(); } } });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.3, L - 2.2).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 })); face.position.set(0, -0.005, L / 2); face.receiveShadow = true; g.add(face);
  g.position.set(0, 0, zFar - 0.8); g.rotation.x = -1.5;
  const col = K.hit([0, -0.2, zFar - 0.8 + L / 2], [W, 0.4, L], { surface: 'wood', noCam: true }); col.enabled = false;
  let t = -1, hit = false;
  game.add({ update(dt) {
    if (t < 0 || t > 2.4) return; t += dt;
    const k = min(1, (t / 0.95) ** 2), after = Math.max(0, t - 0.95); g.rotation.x = -1.5 * (1 - k) - (k >= 1 ? Math.abs(sin(after * 9)) * 0.06 * Math.exp(-after * 4) : 0);
    if (k >= 1 && !hit) { hit = true; col.enabled = true; const p = v3(0, 0, zNear); audio.sfx('clang', { pos: p, pitch: 0.7 }); audio.sfx('step_wood', { pos: p, volume: 1, pitch: 0.6 }); game.shake(0.4, p); fx.dust(p, 3); fx.dust(v3(0, 0, zFar), 2); }
    if (t > 2.4) g.rotation.x = 0;
  } });
  return { col, get down() { return col.enabled; }, open(now) { if (t >= 0) return; if (now) { t = 9; hit = true; col.enabled = true; g.rotation.x = 0; return; } t = 0; audio.sfx('lever', { pos: v3(0, 4, zFar) }); } };
}

// 一垛跳棋：挡路的障碍
export function checkers(K, area, at, n) {
  const b = K.reg(area), h = 0.52, R = 1.18;
  for (let i = 0; i < n; i++) { const m = i % 2 ? 'paintRed' : 'steelDark', y = h * (i + 0.5), x = at.x + rnd(-0.08, 0.08), z = at.z + rnd(-0.08, 0.08); b.add(m, lathe([[0, -h / 2], [R - 0.08, -h / 2], [R, -h / 2 + 0.08], [R, h / 2 - 0.08], [R - 0.08, h / 2], [R * 0.78, h / 2], [R * 0.72, h / 2 - 0.08], [0, h / 2 - 0.08]], 30), [x, y, z]); }
  const c = K.hit([at.x, (h * n) / 2, at.z], [R * 1.8, h * n, R * 1.8], { noCam: true }); return c;
}

// 棋钟：两个表盘两个按钮，按一下换一边走
export function chessClock(game, K, pos, onHit) {
  const { mats, audio } = game, map = clockFace({ paper: '#efe6cd' });
  const g = K.rig((b) => { b.add('wood', rbox(4.6, 2.6, 1.7, 0.16), [0, 1.45, 0]); b.add('woodLight', rbox(4.9, 0.3, 2, 0.08), [0, 0.15, 0]); for (const s of [-1, 1]) b.add('brass', torus(0.88, 0.1, 10, 40), [s * 1.12, 1.5, 0.87]); }, { parent: K.parent('one') });
  g.position.set(...pos); g.rotation.y = -0.35; K.hit([pos[0], pos[1] + 1.4, pos[2]], [4.7, 2.8, 1.9], { rot: [0, -0.35, 0] });
  const side = [-1, 1].map((s) => { const f = new THREE.Mesh(new THREE.CircleGeometry(0.84, 36), new THREE.MeshStandardMaterial({ map, roughness: 0.4 })); f.position.set(s * 1.12, 1.5, 0.87); g.add(f); const hand = K.rig((b) => b.add('paintRed', rbox(0.07, 0.7, 0.03, 0.01), [0, 0.26, 0]), { parent: g }); hand.position.set(s * 1.12, 1.5, 0.91); const btn = K.rig((b) => b.add('brass', cylG(0.34, 0.5, 20), [0, 0.2, 0]), { parent: g }); btn.position.set(s * 1.12, 2.76, 0); return { hand, btn }; });
  let on = 0; const hit = () => { on = 1 - on; audio.sfx('padDown', { pos: v3(...pos) }); onHit?.(); };
  for (const by of ['needle', 'magnet']) game.target({ by, kind: 'tap', pos: v3(pos[0], pos[1] + 3.2, pos[2]), range: 4.6, label: '拍一下棋钟', onStart: hit });
  return { update(dt) { side.forEach((q, i) => { if (i === on) q.hand.rotation.z -= dt * 0.9; q.btn.position.y = damp(q.btn.position.y, i === on ? 2.86 : 2.62, 16, dt); }); } };
}

export const SVG = {
  pawn: `<svg viewBox="0 0 64 64"><defs><linearGradient id="nwpa" x1="0" x2="1"><stop offset="0" stop-color="#f6e9cc"/><stop offset="1" stop-color="#b08c58"/></linearGradient></defs><path d="M14 62c2-9 8-11 10-17h16c2 6 8 8 10 17z" fill="url(#nwpa)"/><rect x="18" y="41" width="28" height="6" rx="3" fill="#d9a441"/><circle cx="32" cy="25" r="17" fill="url(#nwpa)"/><circle class="nw-eye" cx="25.5" cy="24" r="3" fill="#2a1a10"/><circle class="nw-eye" cx="38.5" cy="24" r="3" fill="#2a1a10"/><path class="nw-mouth" d="M27 33q5 4 10 0" fill="none" stroke="#2a1a10" stroke-width="2.4" stroke-linecap="round"/></svg>`,
  queen: `<svg viewBox="0 0 64 64"><defs><linearGradient id="nwqu" x1="0" x2="1"><stop offset="0" stop-color="#5a4a5c"/><stop offset="1" stop-color="#191320"/></linearGradient></defs><path d="M12 62c3-10 10-10 12-18h16c2 8 9 8 12 18z" fill="url(#nwqu)"/><path d="M13 13l7 12 4-15 8 14 8-14 4 15 7-12-4 24c-3 9-27 9-30 0z" fill="url(#nwqu)"/><g fill="#e3a758"><circle cx="13" cy="12" r="3"/><circle cx="24" cy="9" r="3"/><circle cx="40" cy="9" r="3"/><circle cx="51" cy="12" r="3"/></g><path d="M20 28l9 4M44 28l-9 4" stroke="#e3a758" stroke-width="2.6" stroke-linecap="round"/><circle class="nw-eye" cx="26" cy="34" r="2.6" fill="#ff5a3c"/><circle class="nw-eye" cx="38" cy="34" r="2.6" fill="#ff5a3c"/><path class="nw-mouth" d="M27 41q5-3 10 0" fill="none" stroke="#e3a758" stroke-width="2.4" stroke-linecap="round"/></svg>`,
};
