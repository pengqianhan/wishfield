// 发条盒：布景。蓝钢圆筒、带门洞的挡板、脚踏轮、钟肚子里的墙和齿轮。
import * as THREE from 'three';
import { Batch, rbox, cylG, lathe, torus, ball, tube, v3, rnd, gearGeo, GearWorks, lightBeam, PI, TAU } from './x2a-kit.js';
import { wrap } from './x2b-drum.js';

const { sin, cos, max, min, abs, ceil, round } = Math;
const rad = (a, r, z = 0) => [sin(a) * r, -cos(a) * r, z];

// 离镜头太近就点状消失：镜头跟在人后面 7 米，刚穿过的挡板不能糊在脸上
export function nearFade(mats, src, a = 5.4, b = 7) {
  const m = src.clone(), prev = src.onBeforeCompile; m.userData = {};
  m.onBeforeCompile = (s, r) => {
    prev?.(s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      { float nwF = smoothstep( ${a.toFixed(2)}, ${b.toFixed(2)}, length( vViewPosition ) ); if ( nwF < .995 && fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) >= nwF ) discard; }`);
  };
  m.customProgramCacheKey = () => `nw-near-${src.customProgramCacheKey?.() ?? ''}-${a}`;
  mats.ready?.().then(() => { for (const k of ['map', 'normalMap', 'aoMap', 'roughnessMap', 'metalnessMap']) if (src[k]) m[k] = src[k]; m.needsUpdate = true; });
  return m;
}
export function palette(mats) {
  const C = (r, g, b) => new THREE.Color(r, g, b);
  const P = {
    blue: mats.get('steel', { color: C(0.2, 0.33, 0.8), dust: 0.05 }), blueLight: mats.get('steel', { color: C(0.34, 0.52, 1.05), dust: 0.04 }), brass: mats.get('brass'), steel: mats.get('steel'), dark: mats.get('steelDark'),
    amber: new THREE.MeshStandardMaterial({ color: '#3a1d05', emissive: '#ffab45', emissiveIntensity: 2.4, roughness: 0.5 }), moon: new THREE.MeshStandardMaterial({ color: '#1c2a40', emissive: '#a9cfff', emissiveIntensity: 1.8, roughness: 0.4 }),
  };
  P.nBlue = nearFade(mats, mats.get('steel', { color: C(0.26, 0.42, 0.95), dust: 0.05 })); P.nBrass = nearFade(mats, P.brass); P.nAmber = nearFade(mats, P.amber); P.nDark = nearFade(mats, P.dark); P.nMoon = nearFade(mats, P.moon);
  return P;
}

// 圆筒外壳：一圈钢板留缝，黄铜箍，铆钉。画在 D.group 里，跟着转
export function shell(game, P, D, { staves = 20, hoop = 5.5, gap = 0.82 } = {}) {
  const b = new Batch(game.mats), h = new Batch(game.mats), L = D.z0 - D.z1, zc = (D.z0 + D.z1) / 2, R = D.R, w = (TAU * R / staves) * gap;
  for (let i = 0; i < staves; i++) { const a = (i / staves) * TAU; b.add(i % 5 === 0 ? P.blueLight : P.blue, rbox(w, 0.28, L - 0.1, 0.05), rad(a, R + 0.15, zc), [0, 0, a]); }
  const n = max(2, round(L / hoop));
  for (let i = 0; i <= n; i++) {
    const z = D.z0 - 0.3 - ((L - 0.6) * i) / n;
    h.add(P.brass, torus(R + 0.36, 0.17, 6, 48), [0, 0, z]);
    h.add(P.brass, lathe([[R - 0.03, 0.2], [R - 0.03, -0.2], [R + 0.1, -0.2]], 56).rotateX(PI / 2), [0, 0, z]); // 筒里面看到的箍
    for (let k = 0; k < staves; k += 2) { const a = ((k + 0.25) / staves) * TAU; h.add(P.steel, cylG(0.09, 0.08, 6), rad(a, R - 0.04, z), [0, 0, a]); }
  }
  b.build(D.group); h.build(D.group, false); // 只有钢板投影：转起来光从缝里扫过
}
// 筒口固定不动的铜圈（带一圈琥珀小灯）
export function mouth(b, P, D, z, face = 1) {
  b.add(P.brass, lathe([[D.R + 0.05, -0.5], [D.R + 0.9, -0.5], [D.R + 1.1, -0.2], [D.R + 1.1, 0.3], [D.R + 0.8, 0.5], [D.R + 0.05, 0.5], [D.R + 0.05, -0.5]], 60).rotateX(PI / 2), [D.x, D.y, z]);
  for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU, q = rad(a, D.R + 0.62); b.add(P.amber, ball(0.12, 7, 5), [D.x + q[0], D.y + q[1], z + face * 0.52]); }
}
// 外圈齿环：和脚踏轮的小齿轮咬合（看得见力从哪来）
export function ringGear(R0, N, m, t) {
  const r = (N * m) / 2, s = new THREE.Shape(), n = N * 4;
  for (let i = 0; i <= n; i++) { const a = (i / n) * TAU, q = i % 4 < 2 ? r + m * 0.8 : r - m; s[i ? 'lineTo' : 'moveTo'](cos(a) * q, sin(a) * q); }
  const h = new THREE.Path(); h.absarc(0, 0, R0, 0, TAU, true); s.holes.push(h);
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1, curveSegments: 40 }); g.translate(0, 0, -t / 2); return g;
}

// 带门洞的挡板。doors=[{a, w, h}]；windows：中间一圈圆窗，能看到隔壁
export function disc(b, P, R, z, doors, { hub = 0, windows = 7, t = 0.36, color = P.nBlue, frame = P.nAmber } = {}) {
  const pts = [], push = (a, r) => pts.push(new THREE.Vector2(sin(a) * r, -cos(a) * r)), list = [...doors].sort((p, q) => p.a - q.a), RO = R - 0.03;
  const arc = (a0, a1, r) => { const n = max(2, ceil((a1 - a0) / 0.09)); for (let i = 0; i <= n; i++) push(a0 + ((a1 - a0) * i) / n, r); };
  if (!list.length) arc(0, TAU - 0.001, RO);
  list.forEach((d, i) => { const n = list[(i + 1) % list.length], a1 = n.a - n.w + (i === list.length - 1 ? TAU : 0); arc(d.a - d.w, d.a + d.w, R - d.h); arc(d.a + d.w, a1, RO); });
  const s = new THREE.Shape(pts); if (hub) { const h = new THREE.Path(); h.absarc(0, 0, hub, 0, TAU, true); s.holes.push(h); }
  const rw = (max(hub, 0.9) + R - 2.8) / 2 + 0.1; if (windows) for (let i = 0; i < windows; i++) { const a = ((i + 0.5) / windows) * TAU, h = new THREE.Path(); h.absarc(cos(a) * rw, sin(a) * rw, hub ? 0.45 : 0.72, 0, TAU, true); s.holes.push(h); b.add(P.nBrass, torus(hub ? 0.47 : 0.75, 0.08, 6, 22), [cos(a) * rw, sin(a) * rw, z]); }
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 18 }); g.translate(0, 0, z - t / 2); b.add(color, g);
  if (hub) b.add(P.nBrass, torus(hub + 0.05, 0.16, 8, 44), [0, 0, z]); else b.add(P.nBrass, cylG(0.85, t + 0.3, 28).rotateX(PI / 2), [0, 0, z]);
  const gaps = list.length ? list.map((d, i) => { const n = list[(i + 1) % list.length]; return [d.a + d.w, n.a - n.w + (i === list.length - 1 ? TAU : 0)]; }) : [[0, TAU]];
  for (const [a0, a1] of gaps) { b.add(P.nBrass, torus(R - 0.24, 0.13, 6, max(8, ceil((a1 - a0) * 9)), a1 - a0).rotateZ(a0 - PI / 2), [0, 0, z]); for (let a = a0 + 0.12; a < a1 - 0.06; a += 0.3) b.add(P.nBrass, cylG(0.11, t + 0.16, 6).rotateX(PI / 2), rad(a, R - 0.62, z)); }
  for (const d of list) { // 门框：两边铜条，内沿琥珀灯条，远远就看得见门在哪
    for (const q of [-1, 1]) { const a = d.a + q * d.w; b.add(P.nBrass, rbox(0.26, d.h, t + 0.3, 0.06), rad(a + q * 0.02, R - d.h / 2, z), [0, 0, a]); b.add(frame, rbox(0.08, d.h - 0.2, t + 0.36, 0.02), rad(a - q * 0.012, R - d.h / 2, z), [0, 0, a]); }
    b.add(P.nBrass, torus(R - d.h, 0.17, 6, 12, d.w * 2).rotateZ(d.a - d.w - PI / 2), [0, 0, z]); b.add(frame, torus(R - d.h + 0.16, 0.05, 6, 12, d.w * 2).rotateZ(d.a - d.w - PI / 2), [0, 0, z]);
  }
}
// 筒壁上的长隔板
export function fin(b, P, R, a, h, z0, z1) {
  const L = z0 - z1, zc = (z0 + z1) / 2; b.add(P.steel, rbox(0.3, h, L, 0.06), rad(a, R - h / 2, zc), [0, 0, a]); b.add(P.brass, cylG(0.17, L, 10).rotateX(PI / 2), rad(a, R - h, zc));
  for (let i = 0; i < L / 1.4; i++) b.add('paintYellow', rbox(0.34, 0.2, 0.5, 0.02), rad(a, R - h + 0.42, z0 - 0.7 - i * 1.4), [0, 0, a]);
}
// 脚踏轮
export function wheelMesh(game, P, W) {
  const b = new Batch(game.mats), L = W.z0 - W.z1, zc = (W.z0 + W.z1) / 2, n = 24;
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; b.add(i % 6 ? 'floor' : 'paintYellow', rbox((TAU * W.R / n) * 0.84, 0.24, L - 0.1, 0.05), rad(a, W.R + 0.13, zc), [0, 0, a]); }
  for (const z of [W.z0 - 0.15, zc, W.z1 + 0.15]) b.add(P.brass, torus(W.R + 0.36, 0.2, 8, 60), [0, 0, z]);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; b.add(P.steel, rbox(0.24, W.R - 0.4, 0.18, 0.05), rad(a, W.R / 2 + 0.2, W.z1 + 0.1), [0, 0, a]); }
  b.add(P.brass, cylG(0.8, 0.8, 26).rotateX(PI / 2), [0, 0, W.z1 + 0.1]); b.build(W.group);
}

// ---------- 钟肚子里 ----------
export function interior(game, K, P) {
  const { scene, mats, fx } = game, far = K.reg('bg_far'), Z0 = 14, Z1 = -258, X = 27;
  for (const s of [-1, 1]) { for (let z = Z0; z > Z1; z -= 4.4) far.add('wood', new THREE.BoxGeometry(0.7, 84, 4.34), [s * (X + rnd(0, 0.14)), 14, z - 2.2], null, null, 0.16); for (let y = -14; y < 50; y += 13) far.add('woodLight', new THREE.BoxGeometry(0.9, 1, Z0 - Z1), [s * (X - 0.5), y, (Z0 + Z1) / 2]); }
  far.add('wood', new THREE.BoxGeometry(56, 1, Z0 - Z1), [0, -24, (Z0 + Z1) / 2], null, null, 0.12); far.add('wood', new THREE.BoxGeometry(56, 90, 1), [0, 14, Z1], null, null, 0.12); far.add('wood', new THREE.BoxGeometry(56, 90, 1), [0, 14, Z0 + 1], null, null, 0.12);
  for (let z = -8; z > -250; z -= 30) far.add('wood', new THREE.BoxGeometry(56, 1.6, 1.8), [0, 36, z]);
  const works = [], span = (z0, z1, fn) => { const g = flowGroup(K, z0, z1), w = new GearWorks(game, g); fn(w); w.build(); works.push(w); };
  const R = X - 1.6;
  span(10, -70, (w) => { w.train({ m: 0.9, at: [-R, 24, -14], N: 28, plane: 'yz', speed: 0.2, links: [{ N: 12, a: 0.6 }, { N: 18, a: -0.5, mat: 'copper' }] }); w.train({ m: 0.9, at: [R, 13, -22], N: 28, plane: 'yz', speed: -0.24, links: [{ N: 18, a: 0.5, mat: 'copper' }, { N: 12, a: 0.1 }] }); w.train({ m: 1.1, at: [12, -12, -30], N: 28, plane: 'xz', speed: 0.12, links: [{ N: 18, a: 1.2, mat: 'copper' }] }); });
  span(-70, -160, (w) => { w.train({ m: 0.9, at: [-R, 20, -84], N: 28, plane: 'yz', speed: 0.2, links: [{ N: 18, a: -0.6, mat: 'copper' }, { N: 12, a: 0.4 }] }); w.train({ m: 0.9, at: [R, 24, -118], N: 28, plane: 'yz', speed: -0.24, links: [{ N: 12, a: 2.6 }, { N: 18, a: 3.0, mat: 'copper' }] }); w.train({ m: 1.1, at: [-10, -10, -112], N: 28, plane: 'xz', speed: 0.12, links: [{ N: 18, a: 1.2, mat: 'copper' }] }); });
  span(-160, -258, (w) => { w.train({ m: 0.9, at: [-R, 16, -176], N: 28, plane: 'yz', speed: 0.5, links: [{ N: 18, a: -0.6, mat: 'copper' }] }); w.train({ m: 0.9, at: [R, 20, -196], N: 28, plane: 'yz', speed: -0.5, links: [{ N: 12, a: 2.6 }] }); w.train({ m: 0.8, at: [-7, 13, -256.6], N: 28, plane: 'xy', speed: 0.5, links: [{ N: 18, a: 0.25, mat: 'copper' }, { N: 12, a: -0.5 }] }); });
  for (const [x, z, y] of [[-20, -20, 12], [19, -40, 18], [-19, -76, 22], [20, -98, 14], [-20, -130, 20], [19, -160, 24]]) { K.chain([x, y, z], [x, 50, z], { mat: 'brass', s: 1.2, parent: flowGroup(K, z + 1, z - 1) }); far.add('brass', cylG(0.9, 3.6, 20), [x, y - 1.8, z]).add('brass', cylG(0.05, 0.8, 20, 0.9), [x, y - 4, z]); }
  lightBeam(scene, [18, 48, -10], [-4, -4, -26], 2.4, 6, '#b9d0ff', 0.24); lightBeam(scene, [18, 50, -50], [2, 4, -60], 2, 5, '#b9d0ff', 0.24); lightBeam(scene, [-18, 50, -100], [2, 4, -112], 2.2, 6, '#ffd6a0', 0.18); lightBeam(scene, [18, 50, -144], [0, 4, -152], 2.2, 5.5, '#b9d0ff', 0.24); lightBeam(scene, [16, 50, -226], [0, -2, -238], 3, 8, '#b9d0ff', 0.3);
  for (const z of [-20, -100, -200]) fx.motes({ center: [0, 12, z], size: [40, 30, 70], count: 170, color: '#ffcf86' });
  return { update(dt) { for (const w of works) if (w.parent.visible) w.update(dt); } };
}
const flowGroup = (K, z0, z1) => K.area(`g${z0}|${z1}`, z0, z1, 74);

// 平台：木板 + 铜边 + 支柱
export function deck(K, P, name, pos, size, { legs = true, trim = true } = {}) {
  K.solid(name, 'floor', [pos[0], pos[1] - 0.5, pos[2]], [size[0], 1, size[1]], { bevel: 0.14 });
  const b = K.reg(name); if (trim) for (const s of [-1, 1]) b.add('brass', rbox(size[0] - 0.3, 0.14, 0.18, 0.04), [pos[0], pos[1] - 0.28, pos[2] + s * (size[1] / 2 + 0.02)]);
  if (legs) for (const sx of size[0] > 5 ? [-1, 1] : [0]) for (const sz of size[1] > 8 ? [-1, 1] : [0]) K.reg(name + '_far').add('wood', rbox(0.9, pos[1] + 24, 0.9), [pos[0] + sx * (size[0] / 2 - 1), (pos[1] - 24) / 2 - 0.5, pos[2] + sz * (size[1] / 2 - 1)]);
}

// 台面上的摆设：散落的齿轮、弹簧、台灯、上弦钥匙；地上嵌的铜箭头指着往哪走
export function clutter(K, P, name, list) {
  const b = K.reg(name), n = K.reg(name + '_far');
  for (const [kind, x, y, z, rot = 0, s = 1] of list) {
    if (kind === 'gears') { let h = y; [[18, 'brass'], [12, 'copper'], [18, 'steel']].slice(0, s > 1 ? 3 : 2).forEach(([N, m], i) => { const k = 0.13 * (s > 1 ? 1.25 : 1); b.add(m, gearGeo(N, { t: 2, solid: true }).scale(k, k, k), [x + i * 0.12, h + k, z - i * 0.1], [PI / 2, 0, rot + i]); h += 2 * k + 0.02; }); K.hit([x, (y + h) / 2, z], [2.2 * s, h - y, 2.2 * s], { surface: 'metal' }); }
    if (kind === 'spring') { const pts = []; for (let i = 0; i <= 60; i++) { const a = (i / 60) * TAU * 6; pts.push([cos(a) * 0.55 * s, (i / 60) * 1.7 * s, sin(a) * 0.55 * s]); } b.add('steel', tube(pts, 0.08 * s, 96, 6), [x, y + 0.1, z]); K.hit([x, y + 0.85 * s, z], [1.1 * s, 1.7 * s, 1.1 * s], { surface: 'metal' }); }
    if (kind === 'lamp') { b.add(P.brass, lathe([[0, 0], [0.42, 0], [0.42, 0.12], [0.14, 0.24], [0.1, 1.1], [0.3, 1.24], [0.3, 1.32], [0, 1.32]], 16), [x, y, z]); n.add(P.amber, lathe([[0.2, 1.32], [0.3, 1.5], [0.26, 1.85], [0.12, 2]], 14), [x, y, z]); b.add(P.brass, lathe([[0.34, 1.98], [0.14, 2.16], [0, 2.26]], 14), [x, y, z]); for (let i = 0; i < 4; i++) b.add(P.brass, cylG(0.025, 0.7, 5), [x + cos(i * PI / 2) * 0.33, y + 1.65, z + sin(i * PI / 2) * 0.33]); K.hit([x, y + 1, z], [0.8, 2, 0.8], { surface: 'metal', noCam: true }); }
    if (kind === 'key') { const g = (geo, p, r) => b.add('brass', geo.applyMatrix4(new THREE.Matrix4().compose(v3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), v3(1, 1, 1))).rotateY(rot), [x, y + 0.24, z]); g(cylG(0.22, 3, 14), [0, 0, 0], [0, 0, PI / 2]); for (const q of [-1, 1]) g(torus(0.62, 0.17, 8, 22), [2, 0, q * 0.62], [PI / 2, 0, 0]); g(rbox(0.6, 0.6, 0.6, 0.08), [-1.6, 0, 0], [0, 0, 0]); K.hit([x, y + 0.24, z], [5, 0.5, 2.2], { rot: [0, rot, 0], surface: 'metal' }); }
    if (kind === 'arrow') for (let i = 0; i < 3; i++) for (const q of [-1, 1]) n.add('brass', rbox(1.5, 0.03, 0.22, 0.01), [x + q * 0.5, y + 0.012, z - i * 0.9], [0, q * -0.62, 0]);
    if (kind === 'ring') { n.add('brass', torus(2.4 * s, 0.07, 4, 48).rotateX(PI / 2).scale(1, 0.4, 1), [x, y + 0.01, z]); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; n.add(i % 3 ? 'brass' : 'copper', rbox(i % 3 ? 0.1 : 0.2, 0.03, i % 3 ? 0.4 : 0.7, 0.01), [x + sin(a) * 2 * s, y + 0.012, z + cos(a) * 2 * s], [0, a, 0]); } }
  }
}
