// 司晨：铁皮公鸡风向标。剪影铁皮拼成的身子，弹簧姿态驱动；能站在杆上转，也能飞。
import * as THREE from 'three';
import { Kit, G } from './ch3-boss.js';
import { V, PI, TAU } from './ch6-set.js';

// (z, y) 平面里的轮廓，厚度沿 X；正面 = +Z
function cut(pts, t = 0.16, { bevel = 0.035, smooth = true } = {}) {
  const s = new THREE.Shape(), q = smooth ? new THREE.CatmullRomCurve3(pts.map(([a, b]) => V(a, b, 0)), true, 'catmullrom', 0.5).getPoints(pts.length * 7).map((p) => [p.x, p.y]) : pts;
  q.forEach(([a, b], i) => s[i ? 'lineTo' : 'moveTo'](a, b));
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 8 }); g.translate(0, 0, -t / 2); g.rotateY(-PI / 2); return g;
}
const LETTER = { // 用铁条拼字母：[x, y, 宽, 高, 转角]
  N: [[-0.35, 0, 0.16, 1.1, 0], [0.35, 0, 0.16, 1.1, 0], [0, 0, 0.16, 1.18, 0.58]], E: [[-0.32, 0, 0.16, 1.1, 0], [0.05, 0.47, 0.8, 0.16, 0], [0, 0, 0.62, 0.16, 0], [0.05, -0.47, 0.8, 0.16, 0]],
  S: [[0, 0.47, 0.8, 0.16, 0], [0, 0, 0.8, 0.16, 0], [0, -0.47, 0.8, 0.16, 0], [-0.32, 0.24, 0.16, 0.6, 0], [0.32, -0.24, 0.16, 0.6, 0]], W: [[-0.42, 0, 0.15, 1.14, 0.16], [0.42, 0, 0.15, 1.14, -0.16], [-0.14, -0.14, 0.15, 0.82, -0.3], [0.14, -0.14, 0.15, 0.82, 0.3]],
};
const REST = { y: 0, pitch: 0, roll: 0, neck: 0, head: 0, jaw: 0.05, wing: 0, flapA: 0, tail: 0, body: 0, legs: 0, brow: 0.25 };

export function createRooster(K) {
  const { game, mat, M } = K, scene = game.scene, mk = (p) => { const g = new THREE.Group(); p.add(g); return g; };
  const ironM = mat('rust', { color: 0xe0a48c, roughness: 0.75 }), ironD = mat('rust', { color: 0x94807c, roughness: 0.7 }), red = mat('paintRed', { color: 0xffc8b8 }), gold = mat('paintYellow', { color: 0xffe6b8 }), teal = mat('paintTeal', { color: 0xd4f4ee });
  const eyeM = new THREE.MeshPhysicalMaterial({ color: 0x6a3208, emissive: 0xffa030, emissiveIntensity: 2.4, roughness: 0.08, clearcoat: 1 }), rust2 = Object.assign(ironM.clone(), { side: THREE.DoubleSide }); rust2.userData = {};

  // ---------- 底座：石墩、立杆、方位字母（不动），护罩（会被打掉） ----------
  const base = mk(scene); let k = new Kit(mat);
  k.add(G.lathe([[0, 0], [2.3, 0], [2.3, 0.35], [2.0, 0.5], [1.9, 1.0], [2.05, 1.15], [1.8, 1.3], [0, 1.3]], 32), M.lead).add(G.cyl(0.24, 0.32, 3.2, 16), ironD, [0, 2.7, 0]).add(G.cyl(0.42, 0.42, 0.3, 18), 'brass', [0, 4.2, 0]);
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2, w = V(Math.sin(a), 0, Math.cos(a)); k.add(G.cyl(0.07, 0.07, 3.3, 8), ironD, [w.x * 1.65, 3.72, w.z * 1.65], i % 2 ? [0, 0, PI / 2] : [PI / 2, 0, 0]);
    for (const [x, y, sx, sy, r] of LETTER['SENW'[i]]) { const g = G.box(sx, sy, 0.14, 0.03); g.rotateZ(r); g.translate(x, y, 0); k.add(g, i === 2 ? red : gold, [w.x * 3.7, 3.8, w.z * 3.7]); } // 字母都朝南，玩家这边看着是正的
  }
  k.build(base);
  const plates = Array.from({ length: 6 }, (_, i) => { const g = mk(base), q = new Kit(mat), a = i / 6 * TAU, e = [Math.sin(-0.46), Math.cos(-0.46)]; q.add(new THREE.CylinderGeometry(1.35, 1.6, 2.3, 8, 1, true, -0.46, 0.92), i % 2 ? M.ventTin : rust2).add(G.box(0.16, 2.3, 0.2, 0.03), ironD, [e[0] * 1.5, 0, e[1] * 1.5]); for (const y of [-0.8, 0, 0.8]) q.add(G.sph(0.08, 8, 6), 'brass', [e[0] * 1.6, y, e[1] * 1.6]); q.build(g); g.rotation.y = a; g.position.y = 2.5; return { g, a, on: true, t: 0 }; });

  // ---------- 会动的部分 ----------
  const rig = mk(scene), yawG = mk(rig), body = mk(yawG), arrow = mk(yawG); yawG.scale.setScalar(0.88);
  k = new Kit(mat); k.add(G.cyl(0.13, 0.13, 7.6, 12), ironD, [0, 0, 0.2], [PI / 2, 0, 0]).add(cut([[4, -0.55], [5.4, 0], [4, 0.55], [4.25, 0]], 0.14, { smooth: false }), red).add(cut([[-3.5, 0], [-4.4, 0.9], [-5.1, 0.9], [-4.5, 0], [-5.1, -0.9], [-4.4, -0.9]], 0.12, { smooth: false }), red).add(G.sph(0.34, 14, 10), 'brass').add(G.cyl(0.3, 0.3, 0.5, 16), 'brass', [0, -0.3, 0]); k.build(arrow);
  k = new Kit(mat); // 躯干
  k.add(cut([[-1.7, 2.5], [-1.0, 2.05], [0.1, 1.9], [0.95, 2.5], [1.5, 2.9], [1.75, 2.2], [1.6, 1.3], [0.9, 0.5], [-0.1, 0.25], [-1.1, 0.7], [-1.7, 1.5]], 0.34), ironM);
  k.add(cut([[0.2, 1.7], [0.9, 2.3], [1.5, 2.5], [1.55, 1.7], [1.2, 0.95], [0.4, 0.55]], 0.56), teal).add(cut([[-1.2, 1.9], [-0.4, 1.7], [0.3, 1.2], [-0.1, 0.55], [-0.9, 0.85]], 0.5), ironD);
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; for (const s of [-1, 1]) k.add(G.sph(0.065, 7, 5), 'brass', [s * 0.2, 1.4 + Math.sin(a) * 0.85, 0.05 + Math.cos(a) * 1.4]); } k.build(body);
  const legs = mk(body); k = new Kit(mat); for (const s of [-1, 1]) { k.add(G.cyl(0.09, 0.07, 0.8, 8), gold, [s * 0.24, 0.12, s * 0.12]); for (const q of [-0.5, 0, 0.5]) k.add(G.cone(0.075, 0.55, 6), gold, [s * 0.24 + q * 0.3, -0.24, s * 0.12 + 0.26], [PI / 2 + 0.25, 0, -q]); } k.build(legs, { cast: false });
  const neck = mk(body); neck.position.set(0, 2.35, 1.15); k = new Kit(mat); k.add(cut([[-0.65, -0.35], [-0.35, 0.5], [0.05, 1.35], [0.6, 1.4], [0.75, 0.6], [0.62, -0.2], [0.1, -0.55]], 0.3), ironM);
  for (let r = 0; r < 4; r++) for (const s of [-1, 1]) k.add(cut([[-0.5 + r * 0.06, 0], [0.5 - r * 0.03, 0], [0.4, -0.42], [0.2, -0.2], [0, -0.46], [-0.2, -0.2], [-0.38, -0.4]], 0.05, { smooth: false, bevel: 0.015 }), r % 2 ? gold : red, [s * (0.24 + r * 0.012), r * 0.3, 0.12 + r * 0.08], [0, 0, -s * 0.12]); k.build(neck);
  const head = mk(neck); head.position.set(0, 1.45, 0.35); k = new Kit(mat);
  k.add(cut([[-0.55, -0.1], [-0.45, 0.55], [0.05, 0.85], [0.6, 0.62], [0.8, 0.1], [0.55, -0.35], [0, -0.45]], 0.44), ironM).add(cut([[0.62, 0.42], [1.5, 0.16], [1.72, -0.12], [1.35, 0.0], [0.7, 0.02]], 0.3, { smooth: false }), gold);
  k.add(cut([[-0.6, 0.5], [-0.72, 1.15], [-0.42, 0.95], [-0.25, 1.5], [0.02, 1.08], [0.25, 1.5], [0.42, 1.0], [0.72, 1.2], [0.66, 0.6], [0, 0.7]], 0.14, { smooth: false }), red); // 冠
  for (const s of [-1, 1]) k.add(G.tor(0.27, 0.06, 8, 20), 'brass', [s * 0.26, 0.24, 0.24], [0, PI / 2, 0]).add(G.sph(0.06, 8, 6), 'brass', [s * 0.27, -0.16, 0.0]); k.build(head);
  k = new Kit(mat); for (const s of [-1, 1]) k.add(G.sph(0.23, 16, 12), eyeM, [s * 0.24, 0.24, 0.24], [0, 0, 0], [0.5, 1, 1]).add(G.sph(0.1, 10, 8), 'rubber', [s * 0.35, 0.24, 0.3], [0, 0, 0], [0.4, 1, 1]); k.build(head, { cast: false });
  const brows = [-1, 1].map((s) => { const b = mk(head); b.position.set(s * 0.34, 0.5, 0.25); new Kit(mat).add(G.box(0.12, 0.1, 0.66, 0.03), 'steelDark').build(b, { cast: false }); return b; });
  const jaw = mk(head); jaw.position.set(0, -0.02, 0.62); new Kit(mat).add(cut([[0, 0], [0.75, 0.0], [0.5, -0.2], [0.05, -0.24]], 0.24, { smooth: false }), gold).build(jaw, { cast: false });
  const wattle = mk(head); wattle.position.set(0, -0.3, 0.62); new Kit(mat).add(cut([[-0.14, 0.05], [0.16, 0.05], [0.2, -0.45], [0, -0.68], [-0.2, -0.45]], 0.12), red).build(wattle, { cast: false });
  // 翅膀：三层铁羽，收拢时贴着身体
  const wings = [-1, 1].map((s) => { const w = mk(body); w.position.set(s * 0.3, 1.85, 0.5); const q = new Kit(mat); for (let r = 0; r < 3; r++) for (let i = 0; i < 5 + r; i++) { const a = 0.25 + i * (0.24 - r * 0.02), l = 1.1 + r * 0.62, f = cut([[0, 0.14], [-l * 0.7, 0.2], [-l, 0], [-l * 0.7, -0.2], [0, -0.14]], 0.04, { bevel: 0.015 }); f.rotateX(-a); q.add(f, [red, gold, ironM][r], [s * (0.12 - r * 0.035), -0.05, 0.1]); } q.add(G.cyl(0.2, 0.2, 0.2, 14), 'brass', [s * 0.14, 0, 0.1], [0, 0, PI / 2]); q.build(w, { cast: [ironM] }); return w; });
  const tailG = mk(body); tailG.position.set(0, 2.1, -1.35); const tail = Array.from({ length: 6 }, (_, i) => { const g = mk(tailG), l = 2.6 - Math.abs(i - 2) * 0.22; new Kit(mat).add(cut([[0, 0.16], [-0.5, l * 0.52], [-1.3, l * 0.8], [-1.95, l * 0.62], [-1.5, l * 0.6], [-0.8, l * 0.34], [-0.2, -0.16]], 0.07), [ironM, teal, red, gold, teal, ironD][i], [(i % 2 ? 1 : -1) * 0.05 * i, 0, 0]).build(g, { cast: i % 2 === 0 }); return g; });
  // 尾轴上的插销：第三阶段的弱点
  const bolt = mk(body); bolt.position.set(0, 1.3, -1.9); new Kit(mat).add(G.cyl(0.2, 0.2, 0.7, 6), eyeM, [0, 0, 0], [PI / 2, 0, 0]).add(G.tor(0.34, 0.07, 8, 20), 'brass', [0, 0, 0.1]).build(bolt, { cast: false });

  const VEL = Object.fromEntries(Object.keys(REST).map((n) => [n, 0])), P = { ...REST }, T = { ...REST };
  const R = {
    base, rig, yawG, body, arrow, neck, head, jaw, wings, tail, tailG, bolt, plates, eyeM, P, T,
    home: V(0, 4.5, 0), pos: V(0, 4.5, 0), yaw: 0, stiff: 80, damp: 0.6, flap: 0, flapSpeed: 0, shake: 0, eye: 2.4, onPole: true, time: 0, twist: 0, view: null,
    pose(p = {}, stiff = 80, damp = 0.6) { Object.assign(T, REST, p); R.stiff = stiff; R.damp = damp; },
    kick(p) { for (const n in p) VEL[n] += p[n]; },
    at(node, x = 0, y = 0, z = 0, o = V()) { node.updateWorldMatrix(true, false); return o.set(x, y, z).applyMatrix4(node.matrixWorld); },
    setShield(n) { plates.forEach((p, i) => { const on = i < n; if (p.on && !on) { p.on = false; p.t = 0.001; } else if (!p.on && on) { p.on = true; p.t = 0; p.g.visible = true; p.g.position.set(0, 2.5, 0); p.g.rotation.set(0, p.a, 0); } }); },
    reset() { R.pos.copy(R.home); R.onPole = true; R.flapSpeed = 0; R.shake = 0; R.eye = 2.4; R.pose(); Object.assign(P, REST); for (const q in VEL) VEL[q] = 0; },
    update(dt) {
      R.time += dt; const t = R.time, h = Math.min(dt, 0.05) / 2;
      for (let s = 0; s < 2; s++) for (const q in P) { const kk = q === 'jaw' ? R.stiff * 2 : R.stiff; VEL[q] += ((T[q] - P[q]) * kk - VEL[q] * 2 * R.damp * Math.sqrt(kk)) * h; P[q] += VEL[q] * h; }
      R.flap += R.flapSpeed * dt; const fl = Math.sin(R.flap) * P.flapA, j = () => (R.shake ? (Math.random() - 0.5) * R.shake : 0);
      rig.position.set(R.pos.x + j(), R.pos.y + P.y + (R.onPole ? 0 : Math.sin(t * 1.9) * 0.18 - fl * 0.25), R.pos.z + j()); yawG.rotation.y = R.yaw;
      { // 他是一片铁皮，正对镜头会薄成一条线：身子自动侧过来一点
        let want = 0; if (R.view !== null) { const a = Math.atan2(Math.sin(R.yaw - R.view), Math.cos(R.yaw - R.view)), m = R.view2 ?? 0.75, s = a < 0 ? -1 : 1, b = Math.abs(a); want = b < m ? s * (m - b) : b > PI - m ? s * (PI - m - b) : 0; }
        R.twist += (want - R.twist) * Math.min(1, dt * 5);
      }
      body.rotation.set(P.pitch, R.twist, P.roll + (R.onPole ? Math.sin(t * 2.3) * 0.015 : 0)); body.position.y = 0.42 + P.body; arrow.rotation.set(P.pitch * 0.35, 0, P.roll * 0.3);
      neck.rotation.x = P.neck + Math.sin(t * 1.7) * 0.03; head.rotation.x = P.head + Math.sin(t * 1.3 + 1) * 0.04; jaw.rotation.x = Math.max(0, P.jaw) * 0.9; wattle.rotation.x = Math.sin(t * 5) * 0.12 + P.jaw * 0.3;
      wings.forEach((w, i) => { const s = i ? 1 : -1; w.rotation.set(-P.wing * 0.35, 0, s * (0.06 + P.wing * 1.35 + fl)); });
      tail.forEach((g, i) => { g.rotation.x = (i - 2.5) * (0.17 + P.tail * 0.2) - 0.05 + Math.sin(t * 2 + i) * 0.03; }); legs.rotation.x = P.legs; brows.forEach((b) => { b.rotation.x = 0.1 + P.brow; });
      eyeM.emissiveIntensity += (R.eye - eyeM.emissiveIntensity) * Math.min(1, dt * 8);
      for (const p of plates) if (!p.on && p.t > 0) { p.t += dt; p.g.position.set(Math.sin(p.a) * p.t * 7, 2.5 + p.t * 6 - 13 * p.t * p.t, Math.cos(p.a) * p.t * 7); p.g.rotation.x += dt * 7; p.g.rotation.z += dt * 5; if (p.t > 2) { p.g.visible = false; p.t = 0; } }
    },
  };
  return R;
}
