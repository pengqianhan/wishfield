// x6b 的电器零件：导线、铜板、雨帘、吊桥、铁门、电梯、汤勺、大招牌。每样东西只画自己那几笔，离远了不画。
import * as THREE from 'three';
import { Kit, G, V, PI, TAU, clamp, lerp, damp, canvasTex, HAND, clock, waterSheet } from './x6a-kit.js';

export const ARC = new THREE.Color(0.45, 0.85, 2.6);

export function createParts(K) {
  const { game, set, mat, M, world, scene, tools } = K, sfx = K.sfx, FX = K.FX, list = [];
  const nearZ = (z, a = 54, b = 13) => (e) => e.z - z < a && z - e.z < b, P = { add: (o) => (list.push(o), o), nearZ };
  P.update = (dt, t) => { for (const o of list) o.update?.(dt, t); };
  // 紫铜：导电的东西都是这个颜色，一眼认得出
  M.cu = K.own('copper', { color: 0xf0a878, roughness: 0.42 }); M.iso = new THREE.MeshStandardMaterial({ color: 0xe8efe9, roughness: 0.25 });
  const uT = clock();
  // 不动的零件都并进当前这一段的袋子里，少画几笔
  const bags = []; P.use = (z, a = 58, b = 15) => (bags.push((P.cur = K.group(nearZ(z, a, b)))), P.cur); P.flush = () => bags.forEach((b) => b.flush({ cast: false }));
  const into = (x, y, z) => { const b = P.cur.at([x, y, z]), o = { add(g, m, pos, rot) { b.add(m, g, pos, rot, 1); return o; }, build() {} }; return o; };

  // ---------- 导线：雷沿着它跑。uP 电流走到哪，uL 常亮 ----------
  const wireM = (u) => { const m = new THREE.MeshStandardMaterial({ color: 0xc87848, metalness: 0.85, roughness: 0.42 }); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u, { uT }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vK;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK=uv.x;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vK; uniform float uP,uL,uT,uN;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float d=uP-vK; float a=step(0.,d)*exp(-d*7.)*7.*step(uP,1.6); float fl=.55+.45*sin(vK*uN*3.-uT*16.); totalEmissiveRadiance+=vec3(.28,.62,1.7)*(a+uL*(.35+.75*fl*fl)); }'); }; m.customProgramCacheKey = () => 'x6bwire'; return m; };
  P.wire = (pts, { r = 0.09, clips = true, z } = {}) => {
    const u = { uP: { value: 9 }, uL: { value: 0 }, uN: { value: 1 } }, g = new THREE.Group(), vs = pts.map((p) => V(...p)); let len = 0; for (let i = 1; i < vs.length; i++) len += vs[i].distanceTo(vs[i - 1]); u.uN.value = len / 2;
    const path = new THREE.CurvePath(); for (let i = 1; i < vs.length; i++) path.add(new THREE.LineCurve3(vs[i - 1], vs[i])); const seg = Math.max(8, Math.round(len * 2.2)), tube = new THREE.Mesh(new THREE.TubeGeometry(path, seg, r, 6), wireM(u)); tube.castShadow = false; g.add(tube);
    if (clips) { const k = into(0, 0, 0); for (let i = 1; i < vs.length; i++) { const d = vs[i].distanceTo(vs[i - 1]), n = Math.floor(d / 2.6); for (let j = 1; j <= n; j++) { const p = vs[i - 1].clone().lerp(vs[i], j / (n + 1)); k.add(G.cyl(0.17, 0.2, 0.2, 10), M.iso, [p.x, p.y - 0.06, p.z]); } } for (const p of vs) k.add(G.sph(0.15, 10, 8), M.cu, [p.x, p.y, p.z]); k.build(g, { cast: false }); }
    scene.add(g); const zs = pts.map((p) => p[2]), z0 = Math.max(...zs), z1 = Math.min(...zs); K.show(g, (e) => e.z - z0 < 52 && z1 - e.z < 13);
    const W = { u, len, on: false, at: (k) => path.getPoint(clamp(k, 0, 1)), run(sec, done) { u.uP.value = 0; sfx('zap', vs[0], 0.7); K.tween(sec ?? Math.min(0.9, len / 26), (q) => { u.uP.value = q; if (Math.random() < 0.3) FX('sparks', W.at(q), null, 3); }, () => { u.uP.value = 1; K.tween(0.4, (q) => (u.uP.value = 1 + q * 0.7), () => (u.uP.value = 9)); done?.(); }); }, update(dt) { u.uL.value = damp(u.uL.value, W.on ? 1 : 0, 5, dt); }, reset() { u.uP.value = 9; } };
    return P.add(W);
  };

  // ---------- 铜板：铁铁站上去，雷就顺着导线走 ----------
  const boltT = canvasTex(256, 256, (c) => { c.clearRect(0, 0, 256, 256); c.strokeStyle = '#fff'; c.lineWidth = 9; c.beginPath(); c.arc(128, 128, 112, 0, TAU); c.stroke(); c.lineWidth = 4; c.beginPath(); c.arc(128, 128, 96, 0, TAU); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); for (const [i, [x, y]] of [[146, 40], [82, 140], [122, 140], [104, 216], [176, 108], [134, 108]].entries()) i ? c.lineTo(x, y) : c.moveTo(x, y); c.fill(); });
  P.plate = (x, y, z, { r = 1.65, dyn = false } = {}) => {
    const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g); const k = dyn ? new Kit(mat) : into(x, y, z); k.add(G.lathe([[0, 0.05], [r, 0.05], [r + 0.14, 0.03], [r + 0.16, 0]], 44), M.cu).add(G.tor(r + 0.1, 0.07, 6, 44), M.brass, [0, 0.02, 0], [PI / 2, 0, 0]); for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + 0.3; k.add(G.sph(0.12, 8, 6), M.iso, [Math.cos(a) * (r + 0.3), 0.04, Math.sin(a) * (r + 0.3)]); } k.build(g, { cast: false });
    const dm = new THREE.MeshBasicMaterial({ map: boltT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0x000000 }), d = new THREE.Mesh(new THREE.PlaneGeometry(r * 1.9, r * 1.9), dm); d.rotation.x = -PI / 2; d.position.y = 0.075; g.add(d); K.show(g, nearZ(z));
    const L = { g, pos: V(x, y, z), r, glow: 0, want: false, done: false, has: (p) => p.alive && p.grounded && Math.hypot(p.pos.x - g.position.x, p.pos.z - g.position.z) < r + 0.1 && Math.abs(p.pos.y - g.position.y) < 0.6, hit() { L.glow = 3; }, update(dt, t) { L.pos.copy(g.position); L.glow = damp(L.glow, L.done ? 0.35 : L.want ? 0.8 + 0.5 * Math.sin(t * 5) : 0.08, 6, dt); dm.color.setRGB(0.35 * L.glow, 0.75 * L.glow, 1.7 * L.glow); } };
    return P.add(L);
  };

  // ---------- 雨帘：从破檐沟里倒下来，水会把雷带跑；铁铁能吹开 ----------
  P.curtain = (x, y, z, w = 4.6, h = 6.4, { pipe = true, on = () => true, drift = 0 } = {}) => {
    const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g); const s = waterSheet(w, h); s.position.y = h; s.userData.u.uNear.value = 1; g.add(s); // 人穿过去以后，挡在镜头前的水变透明
    if (pipe) { const k = into(x, y, z), sh = new THREE.Shape(); sh.absarc(0, 0, 0.42, PI, TAU, false); sh.lineTo(0.34, 0); sh.absarc(0, 0, 0.34, TAU, PI, true); const gg = new THREE.ExtrudeGeometry(sh, { depth: w + 0.6, bevelEnabled: false, curveSegments: 10 }); k.add(gg, M.tin, [-(w + 0.6) / 2, h + 0.3, 0], [0, PI / 2, 0]).add(G.cyl(0.09, 0.09, 0.9, 8), M.iron, [-w / 2, h + 0.7, 0]).add(G.cyl(0.09, 0.09, 0.9, 8), M.iron, [w / 2, h + 0.7, 0]).add(G.cyl(0.12, 0.12, w + 1, 10), M.rust, [0, h + 1.15, 0], [0, 0, PI / 2]); k.build(g, { cast: false }); }
    K.show(g, nearZ(z, 58, 20));
    const C = { g, x, z, y, w, b: 0, hold: 0, active: on, get open() { return !on() || C.b > 0.55; }, over: (p, m = 0.7) => on() && Math.abs(p.pos.z - z) < m && Math.abs(p.pos.x - g.position.x) < w / 2 && p.pos.y < y + h && p.pos.y > y - 1, update(dt, t) {
      s.visible = on(); C.hold -= dt; if (C.hold <= 0) C.b = Math.max(0, C.b - dt * 0.9); if (drift) g.position.x = x + Math.sin(t * 0.8 + z) * drift; s.userData.u.uK.value = 1 - C.b * 1.05; s.userData.u.uB.value = C.b * 0.9;
      if (g.visible && on() && Math.random() < dt * 14 * (1 - C.b)) FX('splash', V(g.position.x + (Math.random() - 0.5) * w, y + 0.05, z + (Math.random() - 0.5) * 0.3), 0.16);
    } };
    tools.thing({ pos: () => V(g.position.x, y + 1.7, z), r: w / 2 + 0.2, w: 0.8, angle: 1.5, on, blow: (dt, pw, dir, p) => { if (Math.abs(p.pos.z - z) > 6.2 || Math.abs(p.pos.y - y) > 2.6) return; if (C.b < 0.2 && C.hold <= 0) sfx('splash', g.position, 0.4, 0.8); C.b = Math.min(1, C.b + dt * 3.4 * pw); C.hold = 0.55; } });
    return P.add(C);
  };

  // ---------- 吊桥：一头装铰链，来电就“哐”地放平 ----------
  P.bridge = (x, y, z, len, { w = 3.4, dir = -1, z1 } = {}) => {
    const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g); const k = new Kit(mat), n = Math.round(len / 0.8); for (let i = 0; i < n; i++) k.add(G.box(w, 0.2, len / n - 0.05, 0.04), M.wood, [0, -0.1, dir * (i + 0.5) * len / n]); for (const s of [-1, 1]) k.add(G.box(0.16, 0.3, len, 0.03), M.iron, [s * (w / 2 - 0.1), -0.24, dir * len / 2]).add(G.box(0.09, 0.12, len, 0.02), M.cu, [s * (w / 2 - 0.1), 0.02, dir * len / 2]); k.build(g);
    const kb = into(x, y, z); for (const s of [-1, 1]) kb.add(G.box(0.7, 1.1, 0.9, 0.08), M.iron, [s * (w / 2 + 0.5), 0.5, -dir * 0.5]).add(G.cyl(0.36, 0.36, 0.5, 18), M.cu, [s * (w / 2 + 0.5), 0.75, -dir * 0.5], [0, 0, PI / 2]); for (const s of [-1, 1]) K.solid([x + s * (w / 2 + 0.5), y + 0.5, z - dir * 0.5], [0.7, 1.1, 0.9]);
    K.show(g, nearZ(z)); const col = K.solid([x, y - 0.12, z + dir * len / 2], [w, 0.24, len], { s: 'wood' }); col.enabled = false; void z1;
    const B = { g, down: false, a: 1, v: 0, x, z: z + dir * len / 2, set(on, snap) { B.down = on; if (snap) { B.a = on ? 0 : 1; B.v = 0; col.enabled = on; } else if (on) { sfx('gear', g.position, 0.8); } }, update(dt) { const want = B.down ? 0 : 1; if (B.a !== want) { if (B.down) { B.v += dt * 5; B.a -= B.v * dt; if (B.a <= 0) { B.a = 0; if (B.v > 0.8) { B.v *= -0.22; B.a = 0.001; } else B.v = 0; if (!col.enabled) { col.enabled = true; sfx('gateClang', g.position); sfx('land', V(x, y, B.z), 0.9, 0.7); game.shake(0.3); FX('dust', V(x, y, B.z), 1.5); FX('splash', V(x, y, B.z), 0.6); } } } else B.a = Math.min(1, B.a + dt * 0.8); } g.rotation.x = -dir * B.a * 1.42; } };
    g.rotation.x = -dir * 1.42; return P.add(B);
  };

  // ---------- 铁门：两盏灯都亮就往上提 ----------
  P.gate = (y, z, { lamps = 1, w = 4.4, half = 9.4, h = 4.8 } = {}) => {
    const b = K.group(nearZ(z)), g = new THREE.Group(); g.position.set(0, y, z); scene.add(g); K.show(g, nearZ(z));
    for (const s of [-1, 1]) { const len = half - w / 2, cx = s * (w / 2 + len / 2), n = Math.round(len / 1.5); for (let r = 0; r < 7; r++) for (let i = 0; i < n; i++) b.add('brick', new THREE.BoxGeometry(len / n - 0.08, 0.54, 0.9), [cx - len / 2 + (i + 0.5) * len / n + (r % 2 ? 0.12 : -0.12), y + 0.3 + r * 0.6, z], undefined, 1, 0.3); b.add('dark', new THREE.BoxGeometry(len - 0.2, 4.2, 0.7), [cx, y + 2.1, z]).add('lead', G.box(len + 0.3, 0.3, 1.3, 0.06), [cx, y + 4.4, z], undefined, 1, 0.2); b.add('iron', G.box(0.4, h + 1.2, 1.1, 0.06), [s * (w / 2 + 0.1), y + (h + 1.2) / 2, z]); K.solid([cx, y + 13, z], [len, 30, 0.9], { noCam: false }); for (let i = 0; i < 5; i++) b.add('iron', G.cone(0.1, 0.8, 6), [cx - len / 2 + (i + 0.5) * len / 5, y + 4.9, z]); }
    b.add('iron', G.box(w + 1.2, 0.6, 1.2, 0.08), [0, y + h + 1.1, z]).add('cu', G.cyl(0.34, 0.34, w - 0.6, 18), [0, y + h + 1.1, z + 0.75], [0, 0, PI / 2]); b.flush({ cast: ['brick', 'iron', 'lead'] });
    const k = new Kit(mat); for (let i = 0; i < 7; i++) k.add(G.cyl(0.08, 0.08, h, 8), M.iron, [-w / 2 + 0.35 + i * (w - 0.7) / 6, h / 2, 0]); for (const q of [0.4, 2.2, h - 0.4]) k.add(G.box(w - 0.2, 0.22, 0.2, 0.03), M.iron, [0, q, 0]); k.add(G.cyl(0.6, 0.6, 0.14, 26), M.cu, [0, 2.2, 0.14], [PI / 2, 0, 0]); k.build(g); const col = K.solid([0, y + 15, z], [w, 30, 0.5]);
    const bulbs = Array.from({ length: lamps }, (_, i) => { const m = new THREE.MeshStandardMaterial({ color: 0x20303c, emissive: ARC, emissiveIntensity: 0, roughness: 0.2 }), o = new THREE.Mesh(G.sph(0.36, 18, 12), m); o.position.set((i - (lamps - 1) / 2) * 1.5, y + h + 1.95, z + 0.1); scene.add(o); K.show(o, nearZ(z)); return m; });
    const Q = { z, lit: Array(lamps).fill(0), open: false, k: 0, light(i) { if (Q.lit[i]) return; Q.lit[i] = 1; const p = V((i - (lamps - 1) / 2) * 1.5, y + h + 1.95, z); sfx('lever', p); FX('burst', p, '#8fd0ff', 18); if (Q.lit.every(Boolean)) K.after(0.35, () => { Q.open = true; sfx('gateClang', g.position); sfx('gear', g.position); }); }, set(on) { Q.open = !!on; Q.lit.fill(on ? 1 : 0); Q.k = on ? 1 : 0; }, update(dt, t) { Q.k = clamp(Q.k + (Q.open ? dt * 0.9 : -dt * 2), 0, 1); const e = Q.k * Q.k * (3 - 2 * Q.k); g.position.y = y + e * (h - 0.3); col.enabled = Q.k < 0.55; bulbs.forEach((m, i) => (m.emissiveIntensity = damp(m.emissiveIntensity, Q.lit[i] ? 1.9 + Math.sin(t * 11 + i) * 0.2 : 0.02, 8, dt))); } };
    return P.add(Q);
  };

  // ---------- 汤勺：长柄，举起来比谁都高 ----------
  P.ladle = () => { const g = new THREE.Group(), k = new Kit(mat), hot = new THREE.MeshStandardMaterial({ color: 0xdfe6ea, metalness: 0.95, roughness: 0.22, emissive: ARC, emissiveIntensity: 0 }); k.add(G.cyl(0.06, 0.075, 0.5, 10), mat('rubber'), [0, 0, 0.05], [PI / 2, 0, 0]).add(G.tor(0.09, 0.025, 6, 14), 'brass', [0, 0, -0.24], [0, PI / 2, 0]).add(G.cyl(0.03, 0.04, 1.15, 8), hot, [0, 0, 0.85], [PI / 2, 0, 0]).add(new THREE.SphereGeometry(0.34, 22, 12, 0, TAU, 0, PI / 2), hot, [0, 0.12, 1.66], [PI, 0, 0]).add(new THREE.SphereGeometry(0.31, 22, 12, 0, TAU, 0, PI / 2), hot, [0, 0.12, 1.66], [PI, 0, 0]).add(G.tor(0.33, 0.03, 7, 26), hot, [0, 0.12, 1.66], [PI / 2, 0, 0]); k.build(g); g.hot = hot; return g; };

  // ---------- 弯避雷针：比铁铁高，风扇能把它吹趴下 ----------
  P.bent = (x, y, z, { len = 3, side = 1, on = () => true, post = 1 } = {}) => {
    const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g); const k = new Kit(mat); k.add(G.tube([[0, 0, 0], [0.12, len * 0.35, 0], [-0.1, len * 0.7, 0], [0, len, 0]], 0.075, 20, 8), M.cu).add(G.sph(0.2, 14, 10), M.cu, [0, len, 0]).add(G.cone(0.08, 0.5, 8), M.cu, [0, len + 0.3, 0]); for (let i = 0; i < 9; i++) k.add(G.tor(0.2, 0.05, 6, 16), M.iron, [0, 0.05 + i * 0.07, 0], [PI / 2, 0, 0]); k.build(g);
    const kf = into(x, y, z); kf.add(G.box(0.8, 0.5, 0.8, 0.08), M.iron, [0, -0.25, 0]).add(G.cyl(0.2, 0.26, post, 12), M.iron, [0, -0.4 - post / 2, 0]); K.show(g, nearZ(z));
    const R = { g, a: 0, v: 0, hold: 0, x, y, z, on, get h() { return y + len * Math.cos(R.a) + 0.4; }, tip: () => V(x + side * Math.sin(R.a) * len, y + Math.cos(R.a) * len, z), update(dt, t) { R.hold -= dt; const want = R.hold > 0 ? 1.62 : 0; R.v += ((want - R.a) * (R.hold > 0 ? 60 : 26) - R.v * (R.hold > 0 ? 12 : 3.2)) * dt; R.a = clamp(R.a + R.v * dt, -0.5, 1.66); g.rotation.z = -side * R.a + Math.sin(t * 2.3 + x) * 0.02; } };
    tools.thing({ pos: () => V(x, y + 1.4, z), r: 1.5, w: 0.8, angle: 3.2, on, blow: () => { if (R.hold <= -0.4) sfx('swing', g.position, 0.6, 0.7); R.hold = 0.5; } }); return P.add(R);
  };

  // ---------- 大招牌：深夜工坊 ----------
  P.sign = (x, y, z) => {
    const b = K.group(() => true), tex = (ch) => canvasTex(256, 256, (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, 256, 256); c.lineJoin = 'round'; c.font = `bold 208px ${HAND}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.strokeStyle = '#777'; c.lineWidth = 16; c.strokeText(ch, 128, 140); c.fillStyle = '#fff'; c.fillText(ch, 128, 140); }), S = 7.4;
    const letters = [...'深夜工坊'].map((ch, i) => { const t = tex(ch), m = new THREE.MeshStandardMaterial({ color: 0x46525e, map: t, emissive: 0xffa64a, emissiveMap: t, emissiveIntensity: 0, roughness: 0.5 }), o = new THREE.Mesh(new THREE.PlaneGeometry(S * 0.94, S * 0.94), m); o.position.set(x + (i - 1.5) * S - 1.6, y, z + 0.5); scene.add(o); return { m, o, k: 0, on: false }; });
    { const s = new THREE.Shape([[-2.4, 0.8], [0.6, 0.8], [0.6, 2.2], [3.2, 0], [0.6, -2.2], [0.6, -0.8], [-2.4, -0.8]].map((p) => new THREE.Vector2(...p))), m = new THREE.MeshStandardMaterial({ color: 0x46525e, emissive: new THREE.Color(0.5, 0.9, 2.2), emissiveIntensity: 0, roughness: 0.5 }), o = new THREE.Mesh(new THREE.ShapeGeometry(s), m); o.position.set(x + 2.5 * S - 1.1, y, z + 0.5); scene.add(o); letters.push({ m, o, k: 0, on: false }); }
    const w = S * 5 + 1.4; for (let i = 0; i < 5; i++) b.add('dark', G.box(S - 0.3, S - 0.2, 0.5, 0.1), [x + (i - 1.5) * S - (i === 4 ? 1.3 : 1.6), y, z + 0.1]).add('rust', G.box(S - 0.1, 0.34, 0.8, 0.06), [x + (i - 1.5) * S - 1.6, y + S / 2, z + 0.2]).add('rust', G.box(S - 0.1, 0.34, 0.8, 0.06), [x + (i - 1.5) * S - 1.6, y - S / 2, z + 0.2]); for (let i = 0; i <= 5; i++) b.add('iron', G.box(0.4, S * 2.4, 0.4, 0.05), [x + (i - 2) * S - 1.6, y - S * 0.7, z - 0.4]); for (let i = 0; i < 5; i++) b.add('iron', G.box(0.2, S * 1.24, 0.2, 0.03), [x + (i - 1.5) * S - 1.6, y - S * 1.1, z - 0.5], [0, 0, i % 2 ? 0.86 : -0.86]);
    b.flush({ cast: false }); const bulbs = [], dummy = new THREE.Object3D(); for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) for (const s of [-1, 1]) bulbs.push([i, x + (i - 1.5) * S - 1.6 + (j - 3) * S / 7, y + s * S / 2, z + 0.68]); const im = new THREE.InstancedMesh(G.sph(0.17, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), bulbs.length), col = new THREE.Color(); im.frustumCulled = false; scene.add(im); bulbs.forEach((q, n) => { dummy.position.set(q[1], q[2], q[3]); dummy.updateMatrix(); im.setMatrixAt(n, dummy.matrix); im.setColorAt(n, col.setRGB(0.1, 0.1, 0.12)); });
    const Q = { letters, w, x, y, z, light(i) { const l = letters[i]; if (l.on) return; l.on = true; sfx('flashOn', l.o.position); sfx('zap', l.o.position, 0.6); FX('burst', l.o.position, '#ffd08a', 30); }, set(n) { letters.forEach((l, i) => { l.on = i < n; l.k = l.on ? 1 : 0; l.t = 9; }); }, update(dt, t) { letters.forEach((l, i) => { l.t = l.on ? (l.t ?? 0) + dt : 0; const fl = l.on ? (l.t < 0.9 ? (Math.sin(l.t * 46) > -0.2 ? 1 : 0.1) : 1 + Math.sin(t * 9 + i * 5) * 0.03) : 0; l.m.emissiveIntensity = fl * (i === 4 ? 1.5 : 1.9); }); bulbs.forEach((q, n) => { const on = letters[q[0]].on, k = on ? 0.6 + 3.2 * (Math.floor(t * 7 + n / 2) % 3 === 0 ? 1 : 0.15) : 0.08; im.setColorAt(n, col.setRGB(k, k * 0.62, k * 0.25)); }); im.instanceColor.needsUpdate = true; } };
    return P.add(Q);
  };

  // ---------- 立着的避雷针：点亮后顶上的玻璃球发光 ----------
  P.rod = (x, y, z, h = 2.4) => { const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g); const k = into(x, y, z); k.add(G.box(0.8, 0.3, 0.8, 0.06), M.lead, [0, 0.15, 0]).add(G.cyl(0.07, 0.1, h, 10), M.cu, [0, h / 2, 0]).add(G.cone(0.07, 0.7, 8), M.cu, [0, h + 0.75, 0]); for (const q of [0.5, 0.75, 1]) k.add(G.tor(0.17, 0.05, 6, 16), M.iso, [0, q, 0], [PI / 2, 0, 0]); k.build(g); const m = new THREE.MeshStandardMaterial({ color: 0x9fc4d8, emissive: ARC, emissiveIntensity: 0, roughness: 0.1, transparent: true, opacity: 0.85 }), o = new THREE.Mesh(G.sph(0.36, 20, 14), m); o.position.y = h + 0.15; g.add(o); K.show(g, nearZ(z, 60)); K.solid([x, y + 1, z], [0.5, 2, 0.5]); const R = { on: false, top: V(x, y + h + 0.9, z), h: y + h + 0.9, update(dt, t) { m.emissiveIntensity = damp(m.emissiveIntensity, R.on ? 2.2 + Math.sin(t * 17 + z) * 0.4 : 0, 8, dt); } }; return P.add(R); };
  // ---------- 线圈：把电交给它 ----------
  P.coil = (x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g); const m = new THREE.MeshStandardMaterial({ color: 0xd8904e, metalness: 0.8, roughness: 0.35, emissive: ARC, emissiveIntensity: 0 }), k = new Kit(mat); into(x, y, z).add(G.cyl(0.8, 0.95, 0.4, 24), M.iron, [0, 0.2, 0]).add(G.cyl(0.42, 0.42, 1.8, 20), M.iso, [0, 1.2, 0]); k.add(G.sph(0.62, 22, 16), m, [0, 2.5, 0]); for (let i = 0; i < 9; i++) k.add(G.tor(0.5, 0.075, 7, 26), m, [0, 0.55 + i * 0.17, 0], [PI / 2, 0, 0]); k.build(g, { cast: false }); K.show(g, nearZ(z)); K.solid([x, y + 1.2, z], [1.4, 2.4, 1.4]); return P.add({ g, pos: V(x, y + 2.4, z), on: false, want: false, update(dt, t) { m.emissiveIntensity = damp(m.emissiveIntensity, this.on ? 1.8 + Math.sin(t * 15) * 0.3 : this.want ? 0.5 + 0.4 * Math.sin(t * 7) : 0, 8, dt); } }); };
  return P;
}
