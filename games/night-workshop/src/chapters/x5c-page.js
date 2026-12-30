// 漫画页的底子：网点材质（没颜色时是黑白网点，上了色就化开成彩色）、格子和边框、背景画、拟声字、对话泡
import * as THREE from 'three';
import { rnd, shade, smooth, oval, rect, line, text, drawFox, drawTin } from './ch5-paper.js';
import { fillAll, ease, spring } from './x5-tools.js';

const PI = Math.PI, { clamp, lerp } = THREE.MathUtils, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const W = 11.4, H = 6.2, G = 0.8, PX = W + G, PY = H + G, BLK = '#15131a', WHT = '#f6f3ea', FONT = '"PingFang SC","Heiti SC","Microsoft YaHei",sans-serif';
export const ROW = (r) => -PY * r, COL = (c) => (c ? G / 2 : -G / 2 - W); // 某行的地面高度；某列的左边缘

// ───── 网点材质 ─────
export function createComic(paper) {
  const mats = [], make = (tint = 0, o = {}) => {
    const m = paper.make({ normalScale: new THREE.Vector2(0.3, 0.3), ...o }), base = m.onBeforeCompile, u = { value: tint }; m.userData.tint = u; m.name = 'x5comic'; mats.push(m);
    m.onBeforeCompile = (s) => {
      base(s); s.uniforms.uTint = u;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPg;').replace('#include <project_vertex>', '#include <project_vertex>\nvPg = ( modelMatrix * vec4( transformed, 1. ) ).xy;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTint; varying vec2 vPg;').replace('#include <opaque_fragment>', `
        { vec2 q = mat2( .7071, -.7071, .7071, .7071 ) * vPg * 6.4; float d = length( fract( q ) - .5 ), tone = dot( outgoingLight, vec3( .3, .59, .11 ) ) * 1.25;
          float r = .74 * sqrt( clamp( ( .78 - tone ) * 1.15, 0., 1. ) ), ink = 1. - smoothstep( r - .07, r + .07, d ); ink = tone > .74 ? 0. : ink;
          vec3 bw = mix( vec3( .92, .9, .85 ), vec3( .03, .027, .04 ), ink ); float on = smoothstep( -.05, .05, uTint * .86 - .06 - d );
          outgoingLight = mix( bw, outgoingLight, on ); }
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'x5comic'; return m;
  };
  return { make, flat: make(0), full: make(1) };
}

// ───── 描黑边的方块：正面一圈墨线 ─────
export function block(k, x0, x1, y0, y1, { z0 = -2.6, z1 = 0.9, col = WHT, lw = 0.09, hatch = 0 } = {}) {
  const w = x1 - x0, h = y1 - y0, d = z1 - z0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, z = z1 + 0.012; k.box(w, h, d, col, [cx, cy, (z0 + z1) / 2], undefined, { wax: 0 });
  for (const e of [-1, 1]) { k.box(lw, h, 0.03, BLK, [cx + e * (w - lw) / 2, cy, z], undefined, { wax: 0 }); k.box(w, lw, 0.03, BLK, [cx, cy + e * (h - lw) / 2, z], undefined, { wax: 0 }); }
  if (hatch) for (let i = 1; i < h / hatch; i++) { const y = y1 - i * hatch; k.box(w, 0.045, 0.02, BLK, [cx, y, z], undefined, { wax: 0 }); for (let j = 0; j < w / (hatch * 1.8); j++) k.box(0.045, hatch, 0.02, BLK, [x0 + (j + (i % 2 ? 0.5 : 1)) * hatch * 1.8, y + hatch / 2, z], undefined, { wax: 0 }); }
}

// ───── 背景画：白底、墨线、一种专色 ─────
export function backArt(atlas, w, theme, ac, ppu = 34) {
  return atlas.art(rect(0, 0, w, H), ppu, (g) => {
    fillAll(g, [0, 0, w, H], WHT); const A = ac, D = (cx, cy, r, c = A) => { g.fillStyle = c; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); }, poly = (p, c) => { g.fillStyle = c; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
    const dots = (y0, y1, c, inv) => { for (let y = 0, j = 0; y < H; y += 0.17, j++) for (let x = (j % 2) * 0.17; x < w; x += 0.34) { let k = clamp((y - y0) / (y1 - y0), 0, 1); if (inv) k = 1 - k; if (k > 0.02) D(x, y, 0.13 * Math.sqrt(k), c); } };
    const rays = (cx, cy, n, c) => { for (let i = 0; i < n; i++) { const a = i / n * PI * 2, b = a + PI / n; poly([[cx, cy], [cx + Math.cos(a) * 14, cy + Math.sin(a) * 14], [cx + Math.cos(b) * 14, cy + Math.sin(b) * 14]], c); } };
    const cloud = (x, y, s) => { const p = smooth([[-1.5, 0], [1.5, 0], [1.8, 0.4], [1.2, 0.75], [0.6, 0.65], [0.1, 1.1], [-0.6, 0.85], [-1.2, 0.8], [-1.75, 0.4]].map(([a, b]) => [x + a * s, y + b * s]), 4); poly(p, '#ffffff'); line(g, p, BLK, 0.07, true); };
    const city = (y, c, seed) => { let x = -0.3; for (let i = 0; x < w; i++) { const bw = 0.8 + ((i * 7 + seed) % 5) * 0.22, bh = y + 0.6 + ((i * 13 + seed) % 7) * 0.32; poly([[x, 0], [x + bw, 0], [x + bw, bh], [x, bh]], c); line(g, [[x, 0], [x, bh], [x + bw, bh], [x + bw, 0]], BLK, 0.05); for (let yy = bh - 0.4; yy > 0.4; yy -= 0.5) for (let xx = x + 0.2; xx < x + bw - 0.2; xx += 0.35) { g.fillStyle = (Math.round(xx * 9 + yy * 5 + seed) % 3) ? '#ffffff' : BLK; g.fillRect(xx, yy, 0.17, 0.24); } x += bw + 0.06; } };
    if (theme === 'farm') { D(w * 0.8, 4.4, 1.15); dots(3.4, 7.4, A); cloud(2.4, 4.6, 0.8); cloud(6.6, 5, 0.55); poly(smooth([[-1, 0], [-1, 1.4], [3, 2.1], [7, 1.2], [w + 1, 2.0], [w + 1, 0]], 5), '#d9d5cb'); line(g, smooth([[-1, 1.4], [3, 2.1], [7, 1.2], [w + 1, 2.0]], 5, false), BLK, 0.07); }
    if (theme === 'room') { for (let x = 0; x < w; x += 0.76) for (let y = 0; y < H; y += 0.76) { g.strokeStyle = '#c9c5bb'; g.lineWidth = 0.035; g.strokeRect(x, y, 0.76, 0.76); if ((Math.round(x / 0.76) + Math.round(y / 0.76)) % 5 === 0) { g.fillStyle = A; g.fillRect(x + 0.05, y + 0.05, 0.66, 0.66); } } }
    if (theme === 'sea') { dots(-1, 5.5, A, true); for (let j = 0; j < 5; j++) { const p = []; for (let x = -0.2; x < w + 0.3; x += 0.2) p.push([x, 0.6 + j * 0.8 + 0.12 * Math.sin(x * 2.4 + j * 2)]); line(g, p, BLK, 0.05); } cloud(3.2, 4.9, 0.7); }
    if (theme === 'cave') { fillAll(g, [0, 0, w, H], '#2a2730'); dots(0.5, 6.5, A); for (let i = 0; i < 9; i++) poly([[i * 1.4, H], [i * 1.4 + 1.3, H], [i * 1.4 + 0.6, H - 0.7 - (i * 5 % 4) * 0.35]], BLK); }
    if (theme === 'burst') { rays(w * 0.5, H * 0.45, 22, A); dots(4.2, 7.5, BLK); }
    if (theme === 'castle') { dots(1, 7, A); city(1.0, '#e4e0d6', 3); }
    if (theme === 'city') { dots(1.5, 7, A); city(0.4, '#cfcbc0', 1); }
    if (theme === 'dream') { for (let i = 0; i < 7; i++) line(g, oval(w * 0.5, H / 2, 0.8 + i * 0.95, 0.5 + i * 0.6, 40, 0), i % 2 ? A : '#c9c5bb', 0.28, true); for (let i = 0; i < 16; i++) D(rnd(0.4, w - 0.4), rnd(0.4, H - 0.4), rnd(0.05, 0.12), BLK); }
    if (theme === 'speed') { for (let i = 0; i < 46; i++) { const y = rnd(0, H), l = rnd(2, 8), x = rnd(-1, w), h = rnd(0.02, 0.09); poly([[x, y], [x + l, y + h / 2], [x, y + h]], i % 3 ? BLK : A); } dots(-3, 3, A, true); }
    if (theme === 'check') { for (let x = 0; x < w; x += 0.95) for (let y = 0; y < H; y += 0.95) if ((Math.round(x / 0.95) + Math.round(y / 0.95)) % 2) { g.fillStyle = A; g.fillRect(x, y, 0.95, 0.95); } dots(3.5, 8, WHT); }
    if (theme === 'final') { rays(w * 0.5, H * 0.35, 40, A); dots(3.6, 8, WHT); drawFox(g, w * 0.5 - 6.4, 0.3, 4.6, { like: 1 }); drawTin(g, w * 0.5 + 6.6, 0.3, 4.6, { like: 1 }); }
  });
}

// ───── 拟声字 ─────
export function createWords(game, D, C) {
  const { atlas, kit } = D, star = (n, r0, r1, sx = 1.25) => Array.from({ length: n * 2 }, (_, i) => { const a = i / (n * 2) * PI * 2, r = (i % 2 ? r0 : r1) * (0.9 + 0.2 * Math.sin(i * 7.3)); return [Math.cos(a) * r * sx, Math.sin(a) * r]; });
  const mk = (str, c, c2) => { const p = star(11, 1.0, 1.42, str.length > 2 ? 1.6 : 1.35), art = atlas.art(p, 62, (g, b) => { fillAll(g, b, c); line(g, p, BLK, 0.13, true); const s = str.length > 2 ? 0.95 : 1.15; for (const [dx, dy, col] of [[0.07, -0.07, BLK], [-0.03, 0.03, BLK], [0.03, 0.03, BLK], [-0.03, -0.03, BLK], [0, 0, c2]]) text(g, str, dx, dy, s, col, 0.08, 'center', FONT); }); const k = kit(); k.card(art, [0, 0, 0], undefined, { d: 0.42, edge: shade(c, -0.45), wax: 0 }); const m = k.mesh({ mat: C.full }); m.visible = false; game.scene.add(m); return { m, t: 9, x: 0, y: 0, s: 1, a: 0, hold: 1.4 }; };
  const list = { 砰: mk('砰！', '#f2c21a', '#e0301c'), 咔嚓: mk('咔嚓', '#ffffff', '#e0301c'), 哗: mk('哗——', '#5fb6e8', '#ffffff'), 叮: mk('叮！', '#ffe06a', '#1c7a6a'), 轰: mk('轰！', '#e8572a', '#ffe06a'), 啵: mk('啵', '#f0a8c8', '#7a2a5a'), 咚: mk('咚', '#c9c5bb', BLK), 锵: mk('锵！', '#e0301c', '#ffe06a'), 擦: mk('擦擦', '#f3b6c6', '#5a3040') };
  return { list, pop(name, x, y, s = 1, hold = 1.3) { const w = list[name]; Object.assign(w, { t: 0, x, y, s, hold, a: rnd(-0.18, 0.18) }); w.m.visible = true; }, update(dt) { for (const n in list) { const w = list[n]; if (!w.m.visible) continue; w.t += dt; const out = clamp((w.t - w.hold) / 0.35, 0, 1); w.m.position.set(w.x, w.y - out * out * 2.2, 1.7); w.m.rotation.set(0.12 * Math.sin(w.t * 3), 0.25 * Math.sin(w.t * 2.2), w.a - out * 0.6); w.m.scale.setScalar(Math.max(0.01, w.s * spring(w.t * 1.6) * (1 - out * 0.8))); if (out >= 1) w.m.visible = false; } } };
}

// ───── 对话泡：喊一声就冒出来，能踩 ─────
export function createBubbles(game, D, C, panelOf, sayings) {
  const { atlas, kit } = D, LIFE = 6.5;
  const art = (str, tail) => { const p = [...oval(0, 0, 1.36, 0.6, 34, 0)]; p.splice(tail > 0 ? 22 : 27, 1, [tail * 0.42, -1.05]); return atlas.art(p, 56, (g, b) => { fillAll(g, b, '#ffffff'); line(g, p, BLK, 0.1, true); text(g, str, 0, 0.0, str.length > 2 ? 0.6 : 0.8, BLK, 0, 'center', FONT); }); };
  const list = game.players.map((p, i) => { const ms = sayings[i].map((s, j) => { const k = kit(); k.card(art(s, i ? -1 : 1), [0, 0, 0], undefined, { d: 0.9, edge: '#dcd8ce', wax: 0 }); const m = k.mesh({ mat: C.full }); m.visible = false; game.scene.add(m); return m; }); const col = game.world.addBox({ pos: [0, -90, 0], size: [2.5, 0.24, 2.2], oneWay: true, moving: true, data: { surface: 'paper', noCam: true, bubble: i } }); col.enabled = false; return { ms, col, t: 99, x: 0, y: -90, n: 0, top: 0, flip: false }; });
  const B = { list, LIFE,
    say(p) { const b = list[p.id], q = panelOf(p); if (!q) return; b.ms.forEach((m) => { m.visible = false; }); b.n = (b.n + 1) % b.ms.length; b.t = 0; b.x = clamp(p.pos.x, q.x0 + 1.45, q.x1 - 1.45); b.y = Math.min(p.pos.y + 1.78, q.y0 + H - 0.75); b.top = b.y + 0.55; b.q = q; b.ms[b.n].visible = true; b.col.setPose([b.x, b.top - 0.12, 0]); b.col.enabled = true; D.sfx('bubblePop', p.pos, { pitch: 0.8 }); },
    clear() { for (const b of list) b.t = 99; },
    update(dt, t) { for (const b of list) { const m = b.ms[b.n]; if (b.t > LIFE + 0.3) { if (m.visible) { m.visible = false; b.col.enabled = false; } continue; } b.t += dt; const out = clamp((b.t - LIFE) / 0.3, 0, 1), blink = b.t > LIFE - 1.5 ? 0.04 * Math.sin(t * 22) : 0; if (out > 0) b.col.enabled = false; m.scale.setScalar(Math.max(0.01, (spring(b.t * 1.7) + blink) * (1 - ease(out)))); const y = b.q.flip ? 2 * b.q.yc - b.y : b.y; m.position.set(b.x, y, 0.1); } } };
  return B;
}
export { lerp, V };
