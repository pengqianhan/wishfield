// 皮影戏的布景：幕布、戏台、剪影布景（镂空处透出灯光）、大灰狼、旧手套
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rnd, shade, smooth, oval, rect, line, wash, scribble, patch, text, drawFox, drawTin, INK } from './ch5-paper.js';
import { fillAll, mixC } from './x5-tools.js';

const PI = Math.PI, { damp, lerp } = THREE.MathUtils;
export const FY = -2.6, LY = -2.15, LZ = 11.6, BLACK = '#170a06', MID = '#7a3f16', FAR = '#c07a30', RED = '#6a1410', GREEN = '#24361a', OCHRE = '#7a4a12';
const sh = (p) => new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y)));
const hole = (s, p) => { s.holes.push(new THREE.Path(p.map(([x, y]) => new THREE.Vector2(x, y)))); return s; };
const dot = (x, y, r, n = 10) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * PI * 2) * r, y + Math.sin(i / n * PI * 2) * r]);
const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

export function createTheatre(game, D, X1, lampXs) {
  const { scene } = game, S = {};
  // ───── 幕布：每盏灯一团光 ─────
  const n = lampXs.length, U = { uX: { value: lampXs.map((x) => x) }, uI: { value: lampXs.map(() => 0) }, uC: { value: lampXs.map(() => new THREE.Color(1, 0.93, 0.8)) }, uT: { value: 0 } };
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(X1 + 60, 13), new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec2 p; void main(){ vec4 w = modelMatrix * vec4( position, 1. ); p = w.xy; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec2 p; uniform float uX[${n}]; uniform float uI[${n}]; uniform vec3 uC[${n}]; uniform float uT;
      float h( vec2 q ){ return fract( sin( dot( q, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
      float ns( vec2 q ){ vec2 i = floor( q ), f = fract( q ); f = f * f * ( 3. - 2. * f ); return mix( mix( h( i ), h( i + vec2( 1., 0. ) ), f.x ), mix( h( i + vec2( 0., 1. ) ), h( i + 1. ), f.x ), f.y ); }
      void main(){ vec3 s = vec3( .06, .035, .025 );
        for( int i = 0; i < ${n}; i ++ ){ vec2 d = ( p - vec2( uX[ i ], 2.6 ) ) / vec2( 14., 8.5 ); float g = exp( - dot( d, d ) ); s += uC[ i ] * uI[ i ] * ( .1 * exp( - d.x * d.x * .35 ) + .92 * g ); }
        float w = .95 + .05 * sin( p.x * 34. ) * sin( p.y * 34. ), b = .86 + .26 * ns( p * .55 ) , fold = 1. + .045 * sin( p.x * .9 + sin( p.y * .4 + uT * .5 ) * .5 ), fib = .95 + .1 * ns( vec2( p.x * 2.2, p.y * 26. ) );
        vec3 c = vec3( 1., .74, .42 ) * s * w * b * fold * fib; c *= 1. - .35 * smoothstep( 6., 9.5, p.y );
        gl_FragColor = vec4( c, 1. ); }` }));
  cloth.position.set(X1 / 2, 5, 0); cloth.frustumCulled = false; scene.add(cloth); S.U = U; S.cloth = cloth;

  // ───── 剪影：一批形状合成一个网格 ─────
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }), _c = new THREE.Color();
  S.batch = () => { const list = [], b = {
    add(shape, color, { x = 0, y = 0, s = 1, z = 0.05, rot = 0, flip = 1 } = {}) { const g = new THREE.ShapeGeometry(shape instanceof THREE.Shape ? shape : sh(shape), 6); g.scale(s * flip, s, 1); g.rotateZ(rot); g.translate(x, y, z); _c.set(color); const m = g.attributes.position.count, a = new Float32Array(m * 3); for (let i = 0; i < m; i++) a.set([_c.r, _c.g, _c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); g.deleteAttribute('normal'); list.push(g); return b; },
    mesh() { const m = new THREE.Mesh(mergeGeometries(list), mat); list.forEach((g) => g.dispose()); scene.add(m); return m; } }; return b; };
  // 能走的地：黑色的边，镂空花纹
  S.land = (b, x0, x1, y, bottom = -1.5) => {
    const s = sh(box(x0, bottom, x1, y)), w = x1 - x0, H = y - bottom;
    const slots = Math.max(1, Math.floor((w - 0.5) / 1.15)), g = (w - 0.5) / slots; for (let i = 0; i < slots; i++) { const c = x0 + 0.25 + (i + 0.5) * g; hole(s, box(c - g * 0.36, y - 0.42, c + g * 0.36, y - 0.3)); if (i % 2) hole(s, [[c, y - 0.95], [c + 0.2, y - 0.75], [c, y - 0.55], [c - 0.2, y - 0.75]]); else hole(s, dot(c, y - 0.75, 0.13)); }
    if (H > 3) for (let j = 1; j < H - 1.2; j += 1.5) for (let i = 0; i < slots; i++) { const c = x0 + 0.25 + (i + 0.5) * g, yy = y - 1.1 - j; if (yy < bottom + 0.6) continue; if ((i + (j / 1.5 | 0)) % 2) { hole(s, box(c - g * 0.26, yy - 0.4, c - 0.05, yy + 0.4)); hole(s, box(c + 0.05, yy - 0.4, c + g * 0.26, yy + 0.4)); } else hole(s, smooth([[c - 0.3, yy], [c, yy + 0.38], [c + 0.3, yy], [c, yy - 0.38]], 3)); }
    b.add(s, BLACK, { z: 0.05 });
  };
  const A = {
    pine(b, x, y, s, c = BLACK) { for (let i = 0; i < 4; i++) { const w = 1.5 - i * 0.3, q = sh(smooth([[-w, 0], [-w * 0.5, 0.42], [0, 0.55], [w * 0.5, 0.42], [w, 0], [w * 0.4, 0.1], [0, 0.02], [-w * 0.4, 0.1]], 3)); for (let k = -1; k <= 1; k++) hole(q, dot(k * w * 0.36, 0.24, 0.07, 6)); b.add(q, c, { x: x + (i % 2 ? 0.25 : -0.2) * s, y: y + (1.1 + i * 0.62) * s, s, z: 0.04 }); } b.add([[-0.13, 0], [0.13, 0], [0.22, 1.2], [0.05, 3.2], [-0.05, 3.2], [0.02, 1.4]], c, { x, y, s, z: 0.04 }); },
    pagoda(b, x, y, s, c = BLACK, n = 3) { for (let i = 0; i < n; i++) { const w = 1.5 - i * 0.28, yy = i * 1.35, body = sh(box(-w * 0.62, yy, w * 0.62, yy + 1)); hole(body, box(-w * 0.42, yy + 0.18, -0.1, yy + 0.78)); hole(body, box(0.1, yy + 0.18, w * 0.42, yy + 0.78)); b.add(body, c, { x, y, s, z: 0.035 }); const r = sh(smooth([[-w * 1.25, yy + 1.18], [-w * 0.7, yy + 1.0], [w * 0.7, yy + 1.0], [w * 1.25, yy + 1.18], [w * 0.55, yy + 1.32], [0, yy + 1.42], [-w * 0.55, yy + 1.32]], 4)); for (let k = -2; k <= 2; k++) hole(r, dot(k * w * 0.24, yy + 1.18, 0.05, 6)); b.add(r, i % 2 ? RED : c, { x, y, s, z: 0.04 }); } b.add([[-0.08, 0], [0.08, 0], [0, 0.9]], c, { x, y: y + n * 1.35 * s, s, z: 0.04 }); },
    cloud(b, x, y, s, c = MID) { const q = sh(smooth([[-1.7, 0], [1.7, 0], [2.1, 0.35], [1.4, 0.75], [0.7, 0.62], [0.1, 1.05], [-0.7, 0.85], [-1.2, 0.95], [-1.95, 0.45]], 4)); hole(q, smooth([[-1.2, 0.3], [-0.6, 0.5], [0, 0.3], [-0.6, 0.38]], 3)); hole(q, smooth([[0.3, 0.28], [0.9, 0.45], [1.5, 0.28], [0.9, 0.34]], 3)); b.add(q, c, { x, y, s, z: 0.02 }); },
    // 远山：一整条，颜色按幕慢慢变
    range(x0, x1, y, h, z, seed, cols) {
      const pos = [], col = [], idx = [], m = Math.round((x1 - x0) / 1.2), c = new THREE.Color(), d = new THREE.Color(); for (let i = 0; i <= m; i++) { const x = lerp(x0, x1, i / m), yy = y + h * (0.5 + 0.3 * Math.sin(x * 0.21 + seed) + 0.2 * Math.sin(x * 0.47 + seed * 2)); let j = 0; while (j < cols.length - 2 && x > cols[j + 1][0]) j++; const a = cols[j], b = cols[j + 1]; c.set(a[1]).lerp(d.set(b[1]), THREE.MathUtils.smoothstep(x, a[0], b[0])); pos.push(x, -1.6, z, x, yy, z); col.push(c.r * 0.72, c.g * 0.72, c.b * 0.72, c.r, c.g, c.b); if (i) { const q = i * 2; idx.push(q - 2, q, q - 1, q - 1, q, q + 1); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); const q = new THREE.Mesh(g, mat); q.frustumCulled = false; scene.add(q); return q; },
    hills(b, x0, x1, y, h, c, z, seed) { const p = [[x0, -1.5]], m = Math.round((x1 - x0) / 1.2); for (let i = 0; i <= m; i++) { const x = lerp(x0, x1, i / m); p.push([x, y + h * (0.5 + 0.3 * Math.sin(x * 0.21 + seed) + 0.2 * Math.sin(x * 0.47 + seed * 2))]); } p.push([x1, -1.5]); b.add(p, c, { z }); },
    lantern(b, x, y, s) { const q = sh(oval(0, 0, 0.42, 0.5, 14, 0)); for (const k of [-0.2, 0, 0.2]) hole(q, box(k - 0.04, -0.3, k + 0.04, 0.3)); b.add(q, RED, { x, y, s, z: 0.045 }); b.add(box(-0.02, 0.5, 0.02, 1.6), BLACK, { x, y, s, z: 0.045 }); b.add(box(-0.22, 0.44, 0.22, 0.54), BLACK, { x, y, s, z: 0.047 }); b.add([[-0.1, -0.5], [0.1, -0.5], [0.06, -1.1], [-0.06, -1.1]], OCHRE, { x, y, s, z: 0.045 }); },
    fence(b, x0, x1, y) { for (let x = x0; x <= x1; x += 0.5) b.add([[-0.05, 0], [0.05, 0], [0.05, 0.62], [0, 0.72], [-0.05, 0.62]], BLACK, { x, y, z: 0.045 }); b.add(box(x0, 0.4, x1, 0.47), BLACK, { y, z: 0.045 }); },
    waves(b, x0, x1, y) { for (let r = 0; r < 2; r++) { const p = [[x0, -1.6]]; for (let x = x0; x <= x1 + 0.01; x += 0.25) p.push([Math.min(x, x1), y - r * 0.35 + 0.16 * Math.abs(Math.sin(x * 1.9 + r))]); p.push([x1, -1.6]); b.add(p, r ? '#143038' : '#2c5a5e', { z: 0.03 + r * 0.006 }); } },
    moon(b, x, y, r) { b.add(dot(0, 0, r, 40), '#ffe6b0', { x, y, z: 0.012 }); b.add(dot(-r * 0.3, r * 0.1, r * 0.2, 16), '#f0c884', { x, y, z: 0.014 }); b.add(dot(r * 0.35, -r * 0.25, r * 0.14, 14), '#f0c884', { x, y, z: 0.014 }); },
  }; S.A = A;

  // ───── 戏台：台口、台板、帷幔 ─────
  const { atlas, kit } = D, k = kit();
  const front = atlas.art(rect(0, 0, 8, 1.3), 90, (g, b) => { fillAll(g, b, '#8a2a22'); wash(g, rect(...b), '#8a2a22'); for (const y of [0.08, 1.22]) line(g, [[0, y], [8, y]], '#d8a440', 0.07); for (let i = 0; i < 4; i++) { const x = 1 + i * 2; patch(g, smooth([[x - 0.75, 0.65], [x - 0.3, 0.98], [x, 0.8], [x + 0.3, 0.98], [x + 0.75, 0.65], [x + 0.3, 0.32], [x, 0.5], [x - 0.3, 0.32]], 4), i % 2 ? '#d8a440' : '#2f6f66', { s: 0.4, lw: 0.04 }); patch(g, oval(x, 0.65, 0.13), '#f4e2b8', { s: 0.2, lw: 0.03 }); } });
  const val = atlas.art([[0, 2.4], ...Array.from({ length: 33 }, (_, i) => [i / 4, 0.55 - 0.55 * Math.abs(Math.sin(i / 4 * PI / 2))]), [8, 2.4]], 60, (g, b) => { fillAll(g, b, '#7a1c1c'); wash(g, rect(...b), '#7a1c1c', 1.3); for (let x = 0; x < 8; x += 0.4) line(g, [[x, 2.4], [x + rnd(-0.05, 0.05), 0]], shade('#7a1c1c', x % 0.8 < 0.4 ? -0.35 : 0.2), 0.06); for (let i = 0; i <= 32; i++) { const x = i / 4, y = 0.55 - 0.55 * Math.abs(Math.sin(x * PI / 2)); patch(g, oval(x, y + 0.12, 0.09), '#d8a440', { s: 0.15, lw: 0.02 }); } });
  for (let x = -24; x < X1 + 24; x += 8) { k.card(front, [x, -2.62, 0.75], undefined, { d: 0.3 }); k.box(8, 0.12, 0.7, '#d8a440', [x + 4, -1.3, 0.72], undefined, { wax: 0.2 }); k.card(val, [x, 7.7, 0.5], undefined, { d: 0.12 }); }
  // 台板：一块块长木板，画在贴图上
  const ZD = 13.3, deck = atlas.art(rect(0, 0, 8, ZD), 44, (g, b) => { fillAll(g, b, '#9a6236'); for (let i = 0; i < 6; i++) { const x = i * 8 / 6, w = 8 / 6, c = shade('#a06a3c', rnd(-0.16, 0.12)); g.fillStyle = c; g.fillRect(x, 0, w, ZD); for (let n = 0; n < 16; n++) { const y = rnd(0, ZD), xx = x + rnd(0.1, w - 0.1); line(g, [[xx, y], [xx + rnd(-0.06, 0.06), y + rnd(1, 4)]], shade(c, rnd(-0.28, 0.12)), rnd(0.015, 0.05)); } line(g, [[x, 0], [x, ZD]], '#3a2010', 0.06); const cut = 2 + (i * 5.1) % 9; line(g, [[x, cut], [x + w, cut]], '#3a2010', 0.045); for (const e of [0.2, w - 0.2]) for (const q of [-0.18, 0.18]) { g.fillStyle = '#2a170c'; g.beginPath(); g.arc(x + e, cut + q, 0.035, 0, 7); g.fill(); } } });
  for (let x = -24; x < X1 + 24; x += 8) { const pg = new THREE.PlaneGeometry(8, ZD); pg.rotateX(-PI / 2); k.raw(pg, (i, nx, ny, nz, px, py, pz) => ['#ffffff', deck.uv(px + 4, ZD / 2 - pz), 0.12], [x + 4, FY, 0.7 + ZD / 2]); }
  D.solid([X1 / 2, FY - 0.7, 0.7 + ZD / 2], [X1 + 48, 1.4, ZD]);
  scene.add(k.mesh({ cast: false }));

  // ───── 灯座：手电架在小木箱上 ─────
  const lens = [], lg = []; for (const x of lampXs) {
    const g = new THREE.Group(); g.position.set(x, FY, LZ + 0.4); if (game.assets.has('vintage_flashlight')) { const m = game.assets.make('vintage_flashlight'); m.scale.multiplyScalar(0.26); const w = new THREE.Group(); w.add(m); const c = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3()); m.position.sub(c); w.rotation.y = PI; w.position.set(0, 0.55, 0.2); g.add(w); }
    const kb = kit(); kb.box(0.9, 0.24, 1.3, '#d8a440', [0, 0.12, 0.2]); g.add(kb.mesh()); const lm = new THREE.MeshBasicMaterial({ color: '#3a3428', fog: false }), l = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), lm); l.position.set(0, 0.5, -0.42); g.add(l); lens.push(lm); lg.push(g); scene.add(g);
  }
  S.lens = lens; S.lg = lg; const _on = new THREE.Color(4, 3.2, 2);
  S.want = lampXs.map(() => 0); S.tint = lampXs.map(() => new THREE.Color(1, 0.93, 0.8));
  S.update = (dt, t) => { U.uT.value = t; for (let i = 0; i < n; i++) { U.uI.value[i] = damp(U.uI.value[i], S.want[i] * (0.985 + 0.015 * Math.sin(t * 11 + i * 3)), 5, dt); U.uC.value[i].lerp(S.tint[i], 1 - Math.exp(-dt * 4)); lens[i].color.set('#3a3428').lerp(_on, Math.min(1, U.uI.value[i])); } };
  return S;
}

// ───── 大灰狼：一只手影 ─────
export function createWolf(scene) {
  const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: '#0f0605', fog: false, side: THREE.DoubleSide }), soft = new THREE.MeshBasicMaterial({ color: '#5a2c12', fog: false, side: THREE.DoubleSide, transparent: true, opacity: 0.55, depthWrite: false });
  const up = sh(smooth([[-1.75, -1.6], [-1.6, 0.6], [-1.3, 2.2], [-1.55, 3.5], [-1.25, 4.75], [-0.75, 3.75], [-0.4, 3.35], [0.05, 3.7], [0.45, 4.35], [0.55, 3.35], [1.1, 3.05], [2.2, 2.75], [3.3, 2.5], [3.62, 2.15], [3.3, 1.9], [2.2, 1.85], [1.1, 1.62], [0.75, 1.2], [0.85, 0.2], [0.95, -1.6]], 5));
  hole(up, smooth([[0.62, 2.7], [0.95, 2.9], [1.3, 2.72], [0.95, 2.66]], 4)); for (const y of [2.18, 2.42]) hole(up, [[1.9, y], [3.1, y - 0.06], [3.1, y - 0.02], [1.9, y + 0.045]]); // 眼睛；指缝
  hole(up, box(-1.45, -0.62, 0.8, -0.5));
  const jaw = sh(smooth([[0, 0.12], [1.1, 0.1], [2.25, 0.2], [2.45, 0], [2.1, -0.24], [1.0, -0.5], [-0.1, -0.62], [-0.3, -0.2]], 4)); hole(jaw, [[1.0, -0.12], [2.0, -0.02], [2.0, 0.02], [1.0, -0.06]]);
  const U = new THREE.Mesh(new THREE.ShapeGeometry(up, 4), m), J = new THREE.Group(), jm = new THREE.Mesh(new THREE.ShapeGeometry(jaw, 4), m), S1 = new THREE.Mesh(U.geometry, soft); S1.scale.set(1.035, 1.03, 1); S1.position.set(-0.05, -0.04, -0.01); J.position.set(0.85, 1.45, 0.001); J.add(jm); g.add(S1, U, J); g.position.z = 0.09; g.visible = false; scene.add(g);
  const w = { g, x: 0, y: 0, jaw: 0, want: 0, rear: 0, s: 1, vis: false, ph: 0, shake: 0 };
  w.update = (dt, t, v) => { g.visible = w.vis; if (!w.vis) return; w.ph += dt * (2 + Math.abs(v) * 1.5); w.jaw = damp(w.jaw, w.want, 16, dt); w.shake = Math.max(0, w.shake - dt); J.rotation.z = -0.06 - w.jaw * 0.62; const bob = Math.abs(Math.sin(w.ph)) * 0.35 * Math.min(1, Math.abs(v) / 3); g.position.set(w.x + (w.shake ? Math.sin(t * 45) * 0.12 : 0), w.y + bob, 0.09); g.rotation.z = -0.07 * Math.min(1, v / 5) + w.rear * 0.22 + Math.sin(t * 1.7) * 0.015; g.scale.set(w.s * (v < -0.5 ? -1 : 1), w.s, 1); };
  return w;
}
// 一双旧手套，插在竹竿上：狼的真身
export function createGloves(game, pos) {
  const g = new THREE.Group(), m = game.mats.get('felt', { color: '#6f7480' }), cap = (r, l, p, rz, rx = 0) => { const q = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 6, 12), m); q.position.set(...p); q.rotation.set(rx, 0, rz); q.castShadow = q.receiveShadow = true; g.add(q); return q; };
  cap(0.26, 0.42, [0, 1.35, 0], 0); [[0.34, 1.62, -1.25], [0.36, 1.5, -1.4], [0.34, 1.36, -1.62], [0.3, 1.18, -1.75]].forEach(([x, y, r], i) => cap(0.085, i === 3 ? 0.3 : 0.42, [x, y, (i % 2) * 0.05], r)); cap(0.09, 0.3, [-0.06, 1.86, 0], 0.25); cap(0.085, 0.28, [0.12, 1.88, 0.05], -0.3);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.32, 0.4, 18), game.mats.get('felt', { color: '#8a3a30' })); cuff.position.y = 0.92; cuff.castShadow = true; g.add(cuff); const st = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 10), game.mats.get('woodLight')); st.position.y = 0.4; g.add(st); g.position.set(...pos); game.scene.add(g); return g;
}
export { sh, hole, dot, box, scribble, drawFox, drawTin, text, INK };
