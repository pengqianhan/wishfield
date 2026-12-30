// x6c 的滑道：一段一段的转弯和坡度积分成等弧长的路，再沿路扫出水槽、水面，两边铺屋顶、街灯和窗户。
import * as THREE from 'three';
import { G, V, PI, TAU, clamp, lerp, smoothstep, rng, clock } from './x6a-kit.js';

// [长度, 转多少弧度（正=往左）, 坡度]
const SEG = [
  [60, 0, 0.03], [70, 0.45, 0.07], [80, -0.8, 0.08], [70, 0.5, 0.06], [50, 0, 0.10], // 认识
  [90, 0.8, 0.07], [90, -1.2, 0.09], [80, 0.7, 0.07], [60, 0, 0.12], [80, -0.7, 0.08], [80, 0.9, 0.08], [90, -0.6, 0.08], // 闸门
  [90, 0.5, 0.08], [90, 0.4, 0.10], [100, -1.3, 0.09], [90, 0.6, 0.07], [80, 0.3, 0.05], // 风扇和伞
  [150, -0.3, 0.02], [150, 0.4, 0.02], // 大水池
  [90, 0.3, 0.09], [90, -1.2, 0.11], [90, 1.2, 0.10], [90, -1.0, 0.11], [100, 0.9, 0.10], [90, -0.3, 0.09], // 同一片瓦
  [80, 0.7, 0.11], [80, -1.1, 0.12], [80, 1.1, 0.13], [80, -0.8, 0.12], [90, -0.45, 0.10], // 全速
  [100, 0, 0.20], [60, 0, -0.12], [140, 0, 0], // 大跳台
];
export const LEN = SEG.reduce((a, s) => a + s[0], 0);
let acc = 0; const at = []; for (const s of SEG) { at.push(acc); acc += s[0]; }
export const MARK = { start: 0, gates: at[5], tools: at[12], pool: at[17], tile: at[19], fast: at[25], ramp: at[30], lip: at[32] }; // 各段起点
const POOL = MARK.pool, TILE = MARK.tile, FAST = MARK.fast, LIP = MARK.lip;

const N = LEN + 60, X = new Float32Array(N), Y = new Float32Array(N), Z = new Float32Array(N), H = new Float32Array(N), S = new Float32Array(N), K = new Float32Array(N);
export function buildPath(y0 = 0) {
  let turn = new Float32Array(N), slope = new Float32Array(N); for (let i = 0, k = 0; i < N; i++) { while (k < SEG.length - 1 && i >= at[k] + SEG[k][0]) k++; turn[i] = i < LEN ? SEG[k][1] / SEG[k][0] : 0; slope[i] = i < LEN ? SEG[k][2] : 0; }
  const blur = (a, w) => { const o = new Float32Array(N); let sum = 0; for (let i = -w; i <= w; i++) sum += a[clamp(i, 0, N - 1)]; for (let i = 0; i < N; i++) { o[i] = sum / (2 * w + 1); sum += a[clamp(i + w + 1, 0, N - 1)] - a[clamp(i - w, 0, N - 1)]; } return o; };
  turn = blur(blur(turn, 14), 12); const sl = blur(blur(slope, 9), 7); for (let i = LIP - 14; i < N; i++) sl[i] = i < LIP ? slope[LIP - 20] : 0; // 跳台口要硬
  let h = 0, x = 0, y = y0, z = 0; for (let i = 0; i < N; i++) { X[i] = x; Y[i] = y; Z[i] = z; H[i] = h; S[i] = sl[i]; K[i] = turn[i]; h += turn[i]; const c = Math.cos(Math.atan(sl[i])); x -= Math.sin(h) * c; z -= Math.cos(h) * c; y -= Math.sin(Math.atan(sl[i])); }
}
const samp = (a, s) => { s = clamp(s, 0, N - 1.001); const i = Math.floor(s), k = s - i; return a[i] + (a[i + 1] - a[i]) * k; };
export const heading = (s) => samp(H, s), curve = (s) => samp(K, s), slopeAt = (s) => samp(S, s), yawAt = (s) => PI + samp(H, s);
export const bankAt = (s) => clamp((samp(K, s - 5) + samp(K, s) + samp(K, s + 5)) / 3 * 15, -0.3, 0.3);

// 一段段的槽：c 离中线多远，w 半宽，d 边沿多高，dy 整体高低
const st = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export function lane(i, s) {
  if (s >= POOL && s < TILE) { const f = 1 - st(TILE - 62, TILE - 8, s); return { c: 0, w: lerp(2.05, 6.6, f), d: lerp(1.35, 1.05, f), dy: -1.5, both: true }; }
  if (s >= TILE && s < FAST) return { c: 0, w: 2.05, d: 1.35, dy: -1.5, both: true };
  const e = i ? 1 : -1; if (s >= FAST) { const j = st(MARK.ramp - 40, MARK.ramp + 20, s); return { c: e * lerp(2.6, 2.1, j), w: 1.5, d: 1.15, dy: -3 }; }
  const spread = 0.9 * (st(MARK.gates + 180, MARK.gates + 230, s) - st(MARK.gates + 330, MARK.gates + 380, s)); return { c: e * (2.6 + spread), w: 1.5, d: 1.15, dy: 0 };
}
export const prof = (l, u) => l.d * Math.pow(Math.abs(u) / l.w, 2.2);
// 水面：中间平，靠边贴着槽壁；人和东西都浮在水面上
const WQ = (l) => l.w * (l.w > 3 ? 0.93 : 0.62), level = (l) => prof(l, WQ(l)) * lerp(0.62, 0.3, clamp((l.w - 2.05) / 2, 0, 1));
export const surf = (l, u) => Math.max(prof(l, u), level(l));

const _r = V(), _u = V(), _t = V();
export function frame(s, out) { // 位置、前、右、上
  const h = heading(s), sl = Math.atan(slopeAt(s)), b = bankAt(s), ch = Math.cos(h), sh = Math.sin(h);
  out.t.set(-sh * Math.cos(sl), -Math.sin(sl), -ch * Math.cos(sl)); _r.set(ch, 0, -sh); _u.crossVectors(_r, out.t).normalize(); out.r.copy(_r).multiplyScalar(Math.cos(b)).addScaledVector(_u, Math.sin(b)); out.u.crossVectors(out.r, out.t).normalize(); out.p.set(samp(X, s), samp(Y, s), samp(Z, s)); return out;
}
const F = { p: V(), t: V(), r: V(), u: V() };
export const newFrame = () => ({ p: V(), t: V(), r: V(), u: V() });
// 槽里一点：lane i，横向 u，离面 h
export function pos(i, s, u, h, out) { const l = lane(i, s); frame(s, F); return out.copy(F.p).addScaledVector(F.r, l.c + u).addScaledVector(F.u, surf(l, clamp(u, -l.w, l.w)) + h + l.dy); }

// ---------- 几何 ----------
// 沿 s 扫一条带子：pts(s) 返回一排 [横向, 高]（相对中线，已含 dy）
function sweep(s0, s1, step, pts, uvScale = 0.2) {
  const n = Math.max(1, Math.round((s1 - s0) / step)), P = [], U = [], I = []; let m = 0;
  for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n, row = pts(s); m = row.length; frame(s, F); let len = 0; row.forEach(([x, y], j) => { if (j) len += Math.hypot(x - row[j - 1][0], y - row[j - 1][1]); P.push(F.p.x + F.r.x * x + F.u.x * y, F.p.y + F.r.y * x + F.u.y * y, F.p.z + F.r.z * x + F.u.z * y); U.push(len * uvScale, s * uvScale); }); }
  for (let i = 0; i < n; i++) for (let j = 0; j + 1 < m; j++) { const a = i * m + j, b = a + m; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}

export const CHUNK = 60;
export function buildTrack(KK, gaps) {
  const { game, set, scene } = KK, M = set.M, r = rng(77), groups = [];
  // 水：顺着槽往下冲的急流，带白沫条
  const uT = clock(), waterM = new THREE.MeshStandardMaterial({ color: 0x1d3a4c, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.9 });
  waterM.onBeforeCompile = (s) => {
    s.uniforms.uT = uT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aQ; attribute float aW; varying vec2 vQ; varying float vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=aQ; vW=aW;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vQ; varying float vW; uniform float uT; float qh(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float qn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(qh(i),qh(i+vec2(1,0)),f.x),mix(qh(i+vec2(0,1)),qh(i+vec2(1,1)),f.x),f.y); } float qf=0.;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n{ vec2 p=vec2(vQ.x*2.4,vQ.y*.22-uT*4.2); float a=qn(p), b=qn(p*vec2(2.6,2.2)+7.-vec2(0.,uT*2.5)); float w3=step(1.01,vW); float ed=smoothstep(mix(.78,2.6,w3),mix(1.,3.,w3),abs(vQ.x)); qf=smoothstep(.62,.98,a*.62+b*.46)*mix(.7,.5,w3)+ed*(.2+.45*b); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.46,.66,.80),clamp(qf,0.,1.)); roughnessFactor=mix(.1,.55,qf); diffuseColor.a=clamp(diffuseColor.a+qf*.3,0.,1.); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{ vec2 p=vec2(vQ.x*3.,vQ.y*.5-uT*6.); float e=.18, n0=qn(p), nx=qn(p+vec2(e,0.))-n0, ny=qn(p+vec2(0.,e))-n0; normal=normalize(normal+vec3(-nx,-ny*.6,0.)*1.5); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(.10,.15,.2)*qf;');
  };
  waterM.customProgramCacheKey = () => 'x6cwater';
  const tin = M.tin.clone(); tin.side = THREE.DoubleSide; tin.onBeforeCompile = M.tin.onBeforeCompile; tin.customProgramCacheKey = M.tin.customProgramCacheKey; tin.color.set(0xb7c4cf); tin.userData = {};

  const WALLS = ['wall', 'wallC', 'wallB']; M.wallC = M.wall.clone(); M.wallC.onBeforeCompile = M.wall.onBeforeCompile; M.wallC.customProgramCacheKey = M.wall.customProgramCacheKey; M.wallC.color.set(0x93705c); M.wallC.userData = {}; M.wallB = M.wall.clone(); M.wallB.onBeforeCompile = M.wall.onBeforeCompile; M.wallB.customProgramCacheKey = M.wall.customProgramCacheKey; M.wallB.color.set(0x5f7286); M.wallB.userData = {};
  const row = (l, n = 10, rim = true) => { const a = []; for (let j = 0; j <= n; j++) { const u = lerp(-l.w, l.w, j / n); a.push([l.c + u, prof(l, u) + l.dy]); } if (rim) { a.unshift([l.c - l.w - 0.16, l.d + l.dy + 0.06], [l.c - l.w - 0.12, l.d + l.dy + 0.14]); a.push([l.c + l.w + 0.12, l.d + l.dy + 0.14], [l.c + l.w + 0.16, l.d + l.dy + 0.06]); } return a; };
  const under = (l) => { const a = [], n = 8; for (let j = 0; j <= n; j++) { const u = lerp(l.w + 0.16, -l.w - 0.16, j / n); a.push([l.c + u, l.d * Math.pow(Math.abs(u) / (l.w + 0.16), 2.2) + l.dy - 0.16]); } return a; };
  const water = (l, n = 8) => { const a = [], q = WQ(l); for (let j = 0; j <= n; j++) { const u = lerp(-q, q, j / n); a.push([l.c + u, surf(l, u) + 0.03 + l.dy]); } return a; };
  const cut = (i, a, b) => { let out = [[a, b]]; for (const g of gaps) if (g.lane === i || g.lane === 2) out = out.flatMap(([p, q]) => (g.b <= p || g.a >= q ? [[p, q]] : [[p, g.a], [g.b, q]].filter(([u, v]) => v - u > 0.5))); return out; };
  const pieces = [[-0.01, POOL, 0], [-0.01, POOL, 1], [POOL, TILE, 0, true], [TILE, FAST, 0, true], [FAST, LIP, 0], [FAST, LIP, 1]];

  for (let c = 0; c * CHUNK < LEN - 100; c++) {
    const g = new THREE.Group(), a = c * CHUNK, b = a + CHUNK, bag = new set.Bag(g); bag.group = g; scene.add(g); groups.push({ g, a, b });
    const chan = [], wet = [];
    for (const [p, q, i, both] of pieces) for (const [u, v] of cut(both ? 2 : i, Math.max(p, a, 0), Math.min(q, b))) {
      if (v - u < 0.3) continue; const step = 2; chan.push(sweep(u, v, step, (s) => row(lane(i, Math.min(s, q - 0.01)), both && lane(i, s).w > 3 ? 16 : 10)), sweep(u, v, step, (s) => under(lane(i, Math.min(s, q - 0.01)))));
      const w = sweep(u, v, step, (s) => water(lane(i, Math.min(s, q - 0.01)))), cnt = w.attributes.position.count, Q = new Float32Array(cnt * 2), n = Math.round((v - u) / step), m = cnt / (n + 1); for (let k = 0; k < cnt; k++) { Q[k * 2] = ((k % m) / (m - 1) * 2 - 1) * (both && lane(i, u + 0.1).w > 3 ? 3 : 1); Q[k * 2 + 1] = u + Math.floor(k / m) * (v - u) / n; } w.setAttribute('aQ', new THREE.BufferAttribute(Q, 2)); const wd = both && lane(i, u + 0.1).w > 3; w.setAttribute('aW', new THREE.BufferAttribute(new Float32Array(cnt).fill(wd ? 3 : 1), 1)); wet.push(w);
      // 铁箍
      const l0 = lane(i, u + 1); if (l0.w < 3) for (let s = Math.ceil(u / 7) * 7; s < v - 0.5; s += 7) { const l = lane(i, s), k = bagAt(bag, s, l.c, l.dy); k.add('iron', G.box(0.14, 0.12, 0.34, 0.03), [-l.w - 0.16, l.d + 0.08, 0]).add('iron', G.box(0.14, 0.12, 0.34, 0.03), [l.w + 0.16, l.d + 0.08, 0]).add('iron', new THREE.BoxGeometry(l.w * 1.7, 0.1, 0.26), [0, -0.22, 0]); }
    }
    const joinQ = (list) => {
      let nv = 0, ni = 0; for (const q of list) { nv += q.attributes.position.count; ni += q.index.count; } const hasQ = !!list[0].attributes.aQ, WW = hasQ ? new Float32Array(nv) : null, P = new Float32Array(nv * 3), Nn = new Float32Array(nv * 3), U = new Float32Array(nv * 2), Q = hasQ ? new Float32Array(nv * 2) : null, I = new Uint32Array(ni); let o = 0, k = 0;
      for (const q of list) { P.set(q.attributes.position.array, o * 3); Nn.set(q.attributes.normal.array, o * 3); U.set(q.attributes.uv.array, o * 2); if (hasQ) { Q.set(q.attributes.aQ.array, o * 2); WW.set(q.attributes.aW.array, o); } const a = q.index.array; for (let n = 0; n < a.length; n++) I[k++] = a[n] + o; o += q.attributes.position.count; }
      const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.BufferAttribute(P, 3)); g2.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); g2.setAttribute('uv', new THREE.BufferAttribute(U, 2)); if (hasQ) { g2.setAttribute('aQ', new THREE.BufferAttribute(Q, 2)); g2.setAttribute('aW', new THREE.BufferAttribute(WW, 1)); } g2.setIndex(new THREE.BufferAttribute(I, 1)); return g2; };
    if (chan.length) { const m = new THREE.Mesh(joinQ(chan), tin); m.receiveShadow = true; m.castShadow = true; g.add(m); const w = new THREE.Mesh(joinQ(wet), waterM); w.renderOrder = 1; w.receiveShadow = true; g.add(w); }
    scenery(bag, a, b, r);
    bag.flush({ cast: ['trim', 'iron', 'beam'] });
  }

  function bagAt(bag, s, x, y, ry = 0) { frame(s, F); const p = F.p.clone().addScaledVector(F.r, x).addScaledVector(F.u, y), m = new THREE.Matrix4().makeBasis(F.r, F.u, F.t.clone().negate()).setPosition(p); return new set.Bag(bag.parent, m.multiply(new THREE.Matrix4().makeRotationY(ry)), bag.store); }
  function flatAt(bag, s, x, y) { frame(s, F); const h = heading(s), p = F.p; return bag.at([p.x + Math.cos(h) * x, p.y + y, p.z - Math.sin(h) * x], [0, h, 0]); }

  // ---------- 两边的屋顶、窗户、烟囱、跨过头顶的东西 ----------
  function scenery(bag, a, b, r) {
    const pool = a >= POOL - 10 && a < TILE - 40;
    for (const e of [-1, 1]) for (let q = 0; q < 2; q++) {
      const s = a + (q + 0.5) * CHUNK / 2 + r(-3, 3); if (s > LIP - 6) continue; const near = pool ? 11.5 : 8.2 + r(0, 3.5), w = r(11, 15), L = CHUNK / 2 + r(-3, 1), low = r(-5.4, -2.6), kind = r(), wm = WALLS[Math.floor(r(0, 2.99))], k = flatAt(bag, s, e * (near + w / 2), low), sl = Math.atan(slopeAt(s)) * 0.6;
      if (kind < 0.62) { // 瓦坡朝着滑道
        k.add(wm, new THREE.BoxGeometry(w, 40, L - 1), [0, -20.4, 0], undefined, 1, 0.08).add('trim', G.box(w + 0.6, 0.5, L, 0.1), [0, -0.1, 0], undefined, 1, 0.15); const len = w / 2 / Math.cos(0.7) + 0.8;
        for (const f of [-1, 1]) { const m = new THREE.Mesh(set.tileRoof(L, len, { cw: 2.3, rh: 3.1, amp: 0.3 }), M[r() < 0.6 ? 'tile' : 'tileB']); const kk = k.base.clone().multiply(new THREE.Matrix4().makeTranslation(f * Math.cos(0.7) * len / 2, Math.sin(0.7) * len / 2 + 0.2, 0)).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.7, f * PI / 2, 0, 'YXZ'))); m.applyMatrix4(kk); m.receiveShadow = true; bag.parent.add(m); }
        const tri = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, Math.tan(0.7) * w / 2)]), gg = new THREE.ExtrudeGeometry(tri, { depth: L - 1.2, bevelEnabled: false }); gg.translate(0, 0, -(L - 1.2) / 2); k.add(wm, gg, [0, 0, 0], undefined, 1, 0.08);
        for (let j = 0; j < 3; j++) if (r() < 0.75) win(k, -e * (w / 2 + 0.05), -3.6 - 0, (j - 1) * L / 3.4, -e);
        if (r() < 0.55) set.chimney(k.at([r(-1, 1), 2.2, r(-6, 6)]), 0, 0, 0, { w: 2, d: 2, h: 4.4, pots: 1, solid: false });
      } else { // 高墙：亮着的窗，贴着滑道
        const hh = r(9, 15); k.add(wm, new THREE.BoxGeometry(w, 40 + hh, L - 2), [0, hh / 2 - 20, 0], undefined, 1, 0.08).add('trim', G.box(w + 0.8, 0.6, L - 1.2, 0.1), [0, hh + 0.2, 0], undefined, 1, 0.15).add('trim', G.box(w + 0.4, 0.4, L - 1.6, 0.1), [0, 3.1, 0], undefined, 1, 0.15);
        for (let j = 0; j < 4; j++) for (const y of [0.4, 5.2]) if (r() < 0.62) win(k, -e * (w / 2 + 0.05), y, (j - 1.5) * L / 4.6, -e); if (r() < 0.5) set.chimney(k.at([e * -2, hh, r(-5, 5)]), 0, 0, 0, { w: 1.8, d: 1.8, h: 3.4, pots: 1, solid: false });
        k.add('tin', G.cyl(0.24, 0.24, hh + 6, 12), [-e * (w / 2 + 0.3), hh / 2 - 3, L / 2 - 1.6]); // 落水管
      } void sl;
    }
    // 跨在头顶的：晾衣绳、铁拱、横管
    for (let s = a + r(4, 10); s < Math.min(b, LIP - 30); s += r(24, 34)) { const k = bagAt(bag, s, 0, 0), kind = r(), hh = r(6.4, 7.6), w = pool ? 10 : 7.4; if (pool) continue;
      if (kind < 0.4) { k.add('iron', G.tube([[-w, -2, 0], [-w, hh - 2.4, 0], [-w * 0.5, hh + 0.4, 0], [w * 0.5, hh + 0.4, 0], [w, hh - 2.4, 0], [w, -2, 0]], 0.16, 30, 8)); }
      else if (kind < 0.75) { k.add('tin', G.cyl(0.42, 0.42, w * 2 + 3, 16), [0, hh + 0.6, 0], [0, 0, PI / 2]); for (const x of [-w, 0, w]) k.add('iron', G.tor(0.46, 0.08, 6, 18), [x * 0.7, hh + 0.6, 0], [0, PI / 2, 0]); }
      else { k.add('iron', G.cyl(0.04, 0.04, w * 2 + 2, 5), [0, hh, 0], [0, 0, PI / 2]); for (let j = 0; j < 5; j++) k.add(j % 2 ? 'cloth' : 'clothRed', new THREE.PlaneGeometry(1.9, r(1.6, 2.4)), [-w + 1.6 + j * 3, hh - 1.05, 0]); } }
    // 托着槽的柱子
    for (let s = a + 7; s < b; s += 15) for (const i of [0, 1]) { const l = lane(i, s); if ((l.both && i) || s > LIP - 2) continue; const k = flatAt(bag, s, l.c, l.dy - 0.4); if (l.w > 3) for (const x of [-4, 4]) k.add('beam', new THREE.BoxGeometry(0.6, 26, 0.6), [x, -13.2, 0]); else k.add('beam', new THREE.BoxGeometry(0.42, 24, 0.42), [0, -12.2, 0]).add('beam', new THREE.BoxGeometry(2.6, 0.3, 0.4), [0, -0.2, 0]); }
  }
  function win(k, x, y, z, e) { k.add('trim', G.box(0.3, 3, 2.4, 0.06), [x, y, z]).add('glowWin', new THREE.PlaneGeometry(1.8, 2.4), [x + e * 0.17, y, z], [0, e * PI / 2, 0], 1, 0).add('trim', G.box(0.1, 2.4, 0.12, 0.02), [x + e * 0.2, y, z]).add('trim', G.box(0.1, 0.12, 1.8, 0.02), [x + e * 0.2, y + 0.2, z]).add('trim', G.box(0.8, 0.22, 2.8, 0.05), [x + e * 0.2, y - 1.55, z]); }

  // ---------- 街灯：伸到滑道上方的灯，暖光一盏接一盏掠过 ----------
  const lampS = []; for (let s = 26, e = 1; s < LIP - 40; s += 42, e *= -1) lampS.push([s, e]);
  { const P = [], d = new THREE.Object3D(), pole = new THREE.InstancedMesh(G.tube([[0, -14, 0], [0, 4.4, 0], [-0.5, 5.6, 0], [-2.2, 6.1, 0], [-3.1, 5.7, 0]], 0.13, 26, 7), M.iron, lampS.length), hood = new THREE.InstancedMesh(G.lathe([[0.2, 0.55], [0.3, 0.4], [0.95, 0], [0.9, -0.04], [0.2, 0.3], [0, 0.32]], 20), M.iron, lampS.length), bulb = new THREE.InstancedMesh(G.sph(0.36, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(5.5, 3.1, 1.1) }), lampS.length);
    lampS.forEach(([s, e], i) => { frame(s, F); const l = s >= POOL && s < TILE - 40 ? 8.4 : 5.6, base = F.p.clone().add(V(Math.cos(heading(s)) * e * l, lane(0, s).dy, -Math.sin(heading(s)) * e * l)), a = heading(s) + (e < 0 ? PI : 0), top = base.clone().add(V(-Math.cos(a) * 3.1, 5.5, Math.sin(a) * 3.1)); d.position.copy(base); d.rotation.set(0, a, 0); d.updateMatrix(); pole.setMatrixAt(i, d.matrix); d.position.copy(top); d.updateMatrix(); hood.setMatrixAt(i, d.matrix); d.position.y -= 0.12; d.updateMatrix(); bulb.setMatrixAt(i, d.matrix); P.push({ s, p: top }); });
    for (const m of [pole, hood, bulb]) { m.frustumCulled = false; m.castShadow = m === hood; scene.add(m); } groups.lamps = P; }
  // 照片贴图晚到时跟着换
  groups.sync = () => { for (const [m, q] of [[tin, M.tin], [M.wallB, M.wall], [M.wallC, M.wall]]) if (m.map !== q.map) { for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) m[k] = q[k]; m.needsUpdate = true; } };
  return groups;
}
