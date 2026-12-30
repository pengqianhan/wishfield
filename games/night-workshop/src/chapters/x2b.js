// 第二章加长：发条盒。一个人踩轮子，整个圆筒跟着转；另一个人在筒里，墙变成地，地变成墙。
// A 铁铁踩、布布进（门洞、月亮锁、隔板当电梯）→ B 布布踩、铁铁进（吸着筒壁翻过隔墙、喂钢球）→ C 两人同筒（同向才转、对站才稳）→ D 发条松了，一路跑出去
import * as THREE from 'three';
import { createFlow } from './x-kit.js';
import { createBuilder, Batch, reseed, v3, rbox, cylG, lathe, torus, ball, gearGeo, clamp, damp, lerp, smoothstep, PI, TAU } from './x2a-kit.js';
import { createDrums, treadTorque, Marble, wrap } from './x2b-drum.js';
import { nearFade, palette, shell, mouth, ringGear, disc, fin, wheelMesh, interior, deck, clutter } from './x2b-set.js';

const { sin, cos, abs, sign, min, max, hypot } = Math;

export default {
  id: 'x2b', index: 2, title: '发条盒', subtitle: '一个跑，一个滚', music: 'x2',
  assets: ['small_oil_can_01', 'wooden_crate_01'],

  build(game) {
    reseed(41);
    const { scene, world, mats, stage, players, fx, audio } = game, [B, T] = players;
    const flow = createFlow(game), K = createBuilder(game, flow), P = palette(mats);
    const say = (...a) => game.say(...a), sfx = (n, pos, o = {}) => audio.sfx(n, { pos, ...o });
    const S = { phase: 'A', solved: {}, speed: 0 }; // speed：最后一段转得多快
    const MOOD = { background: '#070b14', fog: ['#111b30', 26, 104], hemi: ['#93acd8', '#2c1c10', 0.62], sun: { color: '#cfdcff', intensity: 3.7, dir: [0.42, 1, 0.3] }, exposure: 1.12, bloom: { strength: 0.45, threshold: 1 }, dof: { focusRange: 10, strength: 0.5 }, vignette: 0.4, env: 0.55 };
    stage.setMood(MOOD);

    // ---------- 尺寸 ----------
    const R = 7, RW = 5.4, YA = 0, YB = 6.6, CB = YB + R, WX = 14.5; // A 筒底在 0，B、C、D 筒底在 6.6
    K.area('A', 12, -46, 74); K.area('B', -46, -98, 74); K.area('C', -98, -150, 58); K.area('D', -150, -250, 62);
    const drums = createDrums(game), mk = (name, y, z0, z1, r = R, x = 0) => drums.add({ x, y, R: r, z0, z1, parent: K.parent(name) });
    const A = mk('A', YA + R, -4, -44), W1 = mk('A', 4 + RW, -5, -10.5, RW, -WX), BB = mk('B', CB, -60, -96), W2 = mk('B', 10.6 + RW, -62, -67.5, RW, WX);
    const C1 = mk('C', CB, -111.5, -126), C2 = mk('C', CB, -126, -141), D1 = mk('D', CB, -151.5, -169.5), R1 = mk('D', CB, -169.5, -173), D2 = mk('D', CB, -173, -191), R2 = mk('D', CB, -191, -194.5), D3 = mk('D', CB, -194.5, -213.5);
    S.drums = drums; Object.assign(S, { A, W1, BB, W2, C1, C2, D1, D2, D3, R1, R2 });

    game.setPath([[0, 0, 8], [0, 0, -44], [0, 6.6, -52], [0, 6.6, -100], [0, 6.6, -150], [0, 6.6, -214], [0, 2, -250]]);
    const cp = (pos, spawns, killY) => game.checkpoint({ pos, radius: 0, spawns, killY });
    cp([0, 0, 4], [[1.5, 0.1, 3], [-6, 0.1, 3]], -11); cp([0, YB, -51], [[5, YB + 0.1, -51], [0, YB + 0.1, -51]], -6); cp([0, YB, -103], [[-1.6, YB + 0.1, -101], [1.6, YB + 0.1, -101]], -5);
    cp([0, YB, -146], [[-1.6, YB + 0.1, -146], [1.6, YB + 0.1, -146]], -5); cp([0, YB, -171], [[-1.2, YB + 0.3, -171.2], [1.2, YB + 0.3, -171.2]], -5); cp([0, YB, -192.6], [[-1.2, YB + 0.3, -192.8], [1.2, YB + 0.3, -192.8]], -5);
    for (const p of [[4.6, 4.7, -1.2], [5.1, 4.9, -10.5], [0, 8.4, -43], [-WX + 0.9, 7.2, -29.6], [0, CB + 2.6, -71], [-5.1, YB + 4.9, -123.2], [5.4, CB - 2, -171.4]]) game.collect({ pos: p });

    // ---------- 台子和走道 ----------
    deck(K, P, 'A', [-6, 0, 2.7], [26, 12.6]); K.solid('A', 'wood', [-WX, 1.5, -3], [7.4, 4, 4], { bevel: 0.1 }); K.solid('A', 'floor', [-WX, 3.75, -2.9], [7.6, 0.5, 4.4], { bevel: 0.1 });
    K.hit([-6, 4, 9.3], [26, 9, 0.6], { noCam: true }); K.hit([7.4, 4, 2.7], [0.6, 9, 13], { noCam: true }); K.hit([-19.4, 4, 2.7], [0.6, 9, 13], { noCam: true });
    for (const [z0, z1, y] of [[-10.6, -20, 4], [-23, -28, 4], [-31.5, -38.5, 5.3], [-41, -47, YB]]) deck(K, P, 'A', [-WX, y, (z0 + z1) / 2], [3.6, z0 - z1], { trim: false });
    deck(K, P, 'B', [0, YB, -52], [36, 12.4]); K.solid('B', 'floor', [0, YB - 0.5, -59.2], [14.6, 1, 2], { bevel: 0.1 }); K.solid('A', 'floor', [0, YB - 0.3, -40.2], [2.6, 0.6, 9.2], { bevel: 0.08 }); K.solid('A', 'floor', [0, YB - 0.3, -45.2], [3.4, 0.6, 2], { bevel: 0.08 });
    K.reg('A').add(P.brass, cylG(0.5, 9.4, 20).rotateX(PI / 2), [0, YB - 0.75, -40.2]);
    K.solid('B', 'wood', [WX, 8.1, -59.2], [7.4, 4, 4.6], { bevel: 0.1 }); K.solid('B', 'floor', [WX, 10.35, -59.4], [7.6, 0.5, 5], { bevel: 0.1 });
    for (const [z0, z1, y] of [[-67.6, -76, 10.6], [-79, -86, 9.6], [-89, -98, 8.2]]) deck(K, P, 'B', [WX, y, (z0 + z1) / 2], [3.6, z0 - z1], { trim: false });
    deck(K, P, 'C', [0, YB, -103.8], [36, 13]); K.solid('C', 'floor', [0, YB - 0.5, -96.8], [14.6, 1, 1.6], { bevel: 0.1 }); K.solid('C', 'floor', [0, YB - 0.5, -111], [14.6, 1, 1.6], { bevel: 0.1 }); deck(K, P, 'C', [0, YB, -146.2], [14, 8]); K.solid('C', 'floor', [0, YB - 0.5, -141.6], [14.6, 1, 1.6], { bevel: 0.1 }); K.solid('D', 'floor', [0, YB - 0.5, -151], [14.6, 1, 1.4], { bevel: 0.1 }); K.solid('A', 'floor', [0, -0.5, -3.8], [14.6, 1, 0.9], { bevel: 0.1 });
    // 筒口的唇边：从平台斜着走过来也能顺着弧面走进去，走偏了是被挡住，不是掉进缝里
    const lip = (D, z, dir) => { const y0 = D.y - D.R; for (const s of [-1, 1]) for (let x = 0.7; x < D.R; x += 0.6) {
      const h = D.R - Math.sqrt(D.R * D.R - x * x), X = D.x + s * x;
      if (h < 1.25) { const L = 1.15, k = Math.atan2(h, L); world.addBox({ pos: [X, y0 + h / 2 - 0.15 * cos(k), z + dir * (L / 2 - 0.05 - 0.15 * sin(k))], size: [0.62, 0.3, hypot(L, h) + 0.1], rot: [dir * k, 0, 0], data: { surface: 'metal', noCam: true } }); }
      else K.hit([X, y0 + h / 2, z + dir * 0.1], [0.62, h, 0.5], { surface: 'metal', noCam: true });
    } for (const s of [-1, 1]) if (D.R > 6) K.hit([D.x + s * 5.45, y0 + 1.6, z + dir * 1.8], [4, 3.2, 0.3], { rot: [0, -s * dir * 0.36, 0], surface: 'metal', noCam: true }); }; // 最外侧斜着的护边：顶着走会自己滑向中间
    for (const [D, z, dir] of [[A, -4, 1], [W1, -5, 1], [BB, -60, 1], [W2, -62, 1], [BB, -96, -1], [C1, -111.5, 1], [C2, -141, -1], [D1, -151.5, 1]]) lip(D, z, dir);
    deck(K, P, 'D', [0, 2, -236], [22, 24]); K.hit([0, 8, -248.4], [24, 16, 0.6], { noCam: true }); for (const q of [-1, 1]) K.hit([q * 11.3, 8, -238], [0.6, 16, 22], { noCam: true });
    { const b = K.reg('A'), g = ringGear(R + 0.38, 40, 0.42, 0.8); b.add(P.brass, g, [0, 0, -999]); } // 只为预热材质
    for (const [D, z, f, n] of [[A, -4, 1, 'A'], [A, -44, -1, 'A'], [BB, -60, 1, 'B'], [BB, -96, -1, 'B'], [C1, -111.5, 1, 'C'], [C2, -141, -1, 'C'], [D1, -151.5, 1, 'D'], [D3, -213.5, -1, 'D']]) mouth(K.reg(n + '_far'), P, D, z, f);
    for (const D of [A, BB, C1, C2, D1, D2, D3]) { const n = D === A ? 'A' : D === BB ? 'B' : D === C1 || D === C2 ? 'C' : 'D', b = K.reg(n); for (const z of [D.z0 - 3, D.z1 + 3]) for (const s of [-1, 1]) { const q = [sin(s * 0.7) * (R + 1.2), -cos(0.7) * (R + 1.2)]; b.add(P.steel, cylG(0.8, 1.6, 20).rotateX(PI / 2), [q[0], D.y + q[1], z]); b.add('wood', rbox(1.3, 14, 1.1), [q[0] * 1.1, D.y + q[1] - 7.6, z]); } }

    // ---------- 筒的外壳和挡板 ----------
    for (const D of [A, BB, C1, C2, D1, D2, D3, R1, R2]) shell(game, P, D, { hoop: D.z0 - D.z1 < 5 ? 3 : 5.6 });
    for (const W of [W1, W2]) wheelMesh(game, P, W);
    const inDrum = (D, build, cast = true) => { const b = new Batch(mats); build(b); b.build(D.group, cast); };
    const fixed = (name, D, build) => K.rig(build, { parent: K.parent(name) }).position.set(D.x, D.y, 0);
    const DW = 0.33, DH = 2.9; // 门洞半宽（弧度）和高
    // 传动：脚踏轮后面的小齿轮咬着大筒外圈
    const cogs = [[A, W1, -WX, 'A', -7.6], [BB, W2, WX, 'B', -64.6]].map(([D, W, x, n, z]) => {
      inDrum(D, (b) => b.add(P.brass, ringGear(R + 0.38, 40, 0.42, 0.8), [0, 0, z]));
      const m = new THREE.Mesh(gearGeo(10, { t: 1.6, spokes: 4 }), P.brass), dx = D.x - W.x, dy = D.y - W.y, l = hypot(dx, dy); m.scale.setScalar(0.42); m.position.set(D.x - (dx / l) * (0.42 * 25 + 0.05), D.y - (dy / l) * (0.42 * 25 + 0.05), z); m.castShadow = true; K.parent(n).add(m);
      return { m, D };
    });

    // A：门洞 → 月亮锁 → 隔板当电梯
    const dA1 = { a: 1.95, w: DW, h: DH }, dA2 = { a: -2.3, w: DW, h: DH }; const FA = [[0.6, 1.1, -19, -28], [2.6, 1.1, -19, -28], [4.6, 1.1, -19, -28]], BIG = [[1.2, 2.7, -33, -41.5], [1.2 + PI, 2.7, -33, -41.5]];
    A.disc(-16, [dA1]); A.disc(-30, [dA2]); const moonGate = A.shutter(-30, dA2);
    A.fins = [...FA, ...BIG].map(([a, h, z0, z1]) => { A.box(a, R - h / 2, (z0 + z1) / 2, [0.34, h, z0 - z1]); return { a, h, z0, z1 }; });
    inDrum(A, (b) => { disc(b, P, R, -16, [dA1]); disc(b, P, R, -30, [dA2], { frame: P.nMoon }); for (const f of A.fins) fin(b, P, R, f.a, f.h, f.z0, f.z1); });
    const crescent = (() => { const s = new THREE.Shape(); s.absarc(0, 0, 0.72, 0.6, TAU - 0.6, false); s.absarc(0.42, 0, 0.6, TAU - 0.9, 0.9, true); return new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: false, curveSegments: 20 }); })();
    // 闸板：开锁后往轴心缩进去
    const gateMesh = (D, z, d, parent, icon) => { const g = K.rig((b) => { b.add(P.nDark, rbox(2 * R * sin(d.w) - 0.1, d.h - 0.1, 0.24, 0.05), [0, d.h / 2, 0]); for (const y of [0.5, d.h - 0.5]) b.add(P.nBrass, rbox(2 * R * sin(d.w) - 0.2, 0.18, 0.34, 0.04), [0, y, 0]); if (icon) b.add(P.nMoon, icon.clone(), [0, d.h / 2, 0.14]); }, { parent }); g.userData = { k: 0, d }; g.position.set(sin(d.a) * R, -cos(d.a) * R, z); g.rotation.z = d.a; return g; };
    const moonMesh = gateMesh(A, -30, dA2, A.group, crescent);
    const slideGate = (g, open, dt) => { const u = g.userData; u.k = damp(u.k, open ? 1 : 0, 3.5, dt); const r = R - u.k * (u.d.h + 0.1); g.position.x = sin(u.d.a) * r; g.position.y = -cos(u.d.a) * r; g.position.z += (g.userData.z ??= g.position.z) - 0.42 * min(1, u.k * 6) - g.position.z; };
    // A 出口：固定的墙，圆洞在轴心
    const still = (name, D, z, doors, o = {}) => { D.disc(z, doors, { spin: false, ...o }); fixed(name, D, (b) => disc(b, P, R, z, doors, { ...o, color: P.nDark })); };
    still('A', A, -44, [], { hub: 1.9 });

    // B：左进右出的隔墙 → 喂钢球
    const dB0 = { a: -0.5, w: 0.3, h: DH }, dB1 = { a: 0.5, w: 0.3, h: DH }, dB2 = { a: 0, w: DW, h: DH };
    still('B', BB, -62.4, [dB0]); still('B', BB, -76, [dB1]); still('B', BB, -96, [dB2]); const ballGate = BB.shutter(-96, dB2, { spin: false }), ballGroup = new THREE.Group(); ballGroup.position.set(0, CB, 0); K.parent('B').add(ballGroup); const ballMesh = gateMesh(BB, -96, dB2, ballGroup);
    K.hit([0, CB - 2.95, -69.2], [0.4, 6.7, 13.2], { surface: 'metal', noCam: true });
    K.rig((b) => { b.add(P.dark, rbox(0.36, 6.6, 13.1, 0.06), [0, CB - 2.95, -69.2]); b.add(P.brass, cylG(0.36, 13.4, 20).rotateX(PI / 2), [0, CB + 0.4, -69.2]); for (let i = 0; i < 6; i++) for (const y of [-1, -3, -5]) for (const s of [-1, 1]) b.add(P.brass, cylG(0.12, 0.12, 6).rotateZ(PI / 2), [s * 0.2, CB + y, -64 - i * 2.1]); }, { parent: K.parent('B') });
    const plates = [0, TAU / 3, (2 * TAU) / 3].map((a) => ({ a, z: -69.2 }));
    inDrum(BB, (b) => { for (const q of plates) { b.add(P.steel, rbox(2.6, 0.22, 3.4, 0.08), [sin(q.a) * (R - 0.16), -cos(q.a) * (R - 0.16), q.z], [0, 0, q.a]); b.add('paintTeal', torus(0.8, 0.12, 8, 28).rotateX(PI / 2), [sin(q.a) * (R - 0.3), -cos(q.a) * (R - 0.3), q.z], [0, 0, q.a]); } });
    // 漏斗：钢球从正上方掉下来才接得住
    const FY = CB + 0.7, FW = 1.75;
    K.rig((b) => { for (const s of [-1, 1]) { b.add(P.brass, rbox(0.16, 1.9, 13, 0.05), [s * 1.15, FY - 0.55, -86], [0, 0, -s * 0.62]); b.add(P.amber, rbox(0.08, 0.08, 12.8, 0.02), [s * 1.72, FY + 0.25, -86]); } for (const z of [-79.6, -92.4]) b.add(P.brass, rbox(2.6, 1.3, 0.16, 0.05), [0, FY - 0.7, z]); b.add(P.dark, cylG(0.55, 17, 18).rotateX(PI / 2), [0, FY - 1.7, -87.6]); b.add(P.brass, torus(0.8, 0.14, 8, 28), [0, FY - 1.7, -95.6]); }, { parent: K.parent('B') });
    K.hit([0, FY - 1.1, -86], [1.8, 1.8, 13], { surface: 'metal', noCam: true });
    const lamps = [-1, 1].map((s) => { const m = new THREE.Mesh(ball(0.3), new THREE.MeshStandardMaterial({ color: '#3a1d05', emissive: '#ffab45', emissiveIntensity: 0.08 })); m.position.set(s * 0.8, CB - 2.6, -95.6); K.parent('B').add(m); return m; });

    // C：同向才转 → 对站才稳
    const dC1 = { a: 2.75, w: DW, h: DH }, dC2 = { a: 0, w: DW, h: DH };
    C1.disc(-125.4, [dC1]); inDrum(C1, (b) => { disc(b, P, R, -125.4, [dC1]); fin(b, P, R, 0.9, 1.1, -114, -121); fin(b, P, R, -1.3, 1.1, -114, -121); }); C1.fins = [[0.9, 1.1, -114, -121], [-1.3, 1.1, -114, -121]].map(([a, h, z0, z1]) => { C1.box(a, R - h / 2, (z0 + z1) / 2, [0.34, h, z0 - z1]); return { a, h, z0, z1 }; });
    still('C', C2, -141, [dC2]); const endGate = C2.shutter(-141, dC2, { spin: false }), endGroup = new THREE.Group(); endGroup.position.set(0, CB, 0); K.parent('C').add(endGroup); const endMesh = gateMesh(C2, -141, dC2, endGroup);
    const LA = 0.52, locks = [-1, 1].map((s, i) => { const at = v3(sin(s * LA) * (R - 2.1), CB - cos(LA) * (R - 2.1), -140.3); const g = K.rig((b) => { if (i) { b.add(P.steel, rbox(1.3, 1.3, 0.3, 0.1)); b.add('paintTeal', torus(0.42, 0.09, 8, 24), [0, 0, 0.18]); } else { b.add(P.dark, cylG(0.62, 0.3, 24).rotateX(PI / 2)); b.add(mats.get('felt', { color: '#e08a3c' }), torus(0.42, 0.12, 8, 24), [0, 0, 0.22]); } }, { parent: K.parent('C') }); g.position.copy(at); return { at, g, s, held: 0 }; });
    const gauge = K.rig((b) => { b.add(P.brass, torus(0.95, 0.12, 8, 36), [0, 0, 0]); }, { parent: K.parent('C') }); gauge.position.set(0, CB - 2.4, -140.4); const fill = new THREE.Mesh(new THREE.CircleGeometry(0.86, 36), new THREE.MeshStandardMaterial({ color: '#241204', emissive: '#ffab45', emissiveIntensity: 0.05 })); fill.position.copy(gauge.position); K.parent('C').add(fill);

    // D：发条松了
    const two = (a) => [{ a, w: 0.42, h: 3 }, { a: a + PI, w: 0.42, h: 3 }], F1 = [[0, 1.1, -154.5, -158.5], [2.1, 1.1, -154.5, -158.5], [4.2, 1.1, -154.5, -158.5], [1.05, 1.1, -162, -166.5], [3.1, 1.1, -162, -166.5], [5.2, 1.1, -162, -166.5]], F2 = [[0.4, 1.1, -175.5, -180], [2.5, 1.1, -175.5, -180], [4.6, 1.1, -175.5, -180]], F3 = [[0, 1.1, -197, -200.5], [PI, 1.1, -197, -200.5], [1.5, 1.1, -208.4, -212], [4.6, 1.1, -208.4, -212]];
    for (const [D, F, doors, z] of [[D1, F1, two(0.9), -160.3], [D2, F2, two(0), -184.5], [D3, F3, two(0.6), -204.4]]) { D.fins = F.map(([a, h, z0, z1]) => { D.box(a, R - h / 2, (z0 + z1) / 2, [0.34, h, z0 - z1]); return { a, h, z0, z1 }; }); if (doors) D.disc(z, doors); inDrum(D, (b) => { for (const f of D.fins) fin(b, P, R, f.a, f.h, f.z0, f.z1); if (doors) disc(b, P, R, z, doors); }); }
    const dD = { a: 0, w: DW, h: DH }; still('D', D1, -151.9, [dD]); const runGate = D1.shutter(-151.9, dD, { spin: false }), runGroup = new THREE.Group(); runGroup.position.set(0, CB, 0); K.parent('D').add(runGroup); const runMesh = gateMesh(D1, -151.9, dD, runGroup);
    // 后面追上来的发条钢带
    const coil = (() => { const pts = []; for (let i = 0; i <= 150; i++) { const k = i / 150, a = k * TAU * 5; pts.push(v3(cos(a) * (6.3 - k * 4.2), sin(a) * (6.3 - k * 4.2), -k * 2.4)); } const c = new THREE.CatmullRomCurve3(pts), n = 220, pos = [], idx = []; for (let i = 0; i <= n; i++) { const p = c.getPoint(i / n); pos.push(p.x, p.y, p.z + 0.32, p.x, p.y, p.z - 0.32); if (i < n) { const q = i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(pos.flatMap((_, i) => (i % 3 ? [] : [i * 0.02, i % 2])), 2)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, nearFade(mats, mats.get('steel', { side: THREE.DoubleSide }), 3, 5)); m.position.set(0, CB, -127); m.visible = false; m.castShadow = true; K.parent('D').add(m); return m; })();

    // ---------- 钢球 ----------
    const marbles = [[A, -21, 0.75, 0.9], [A, -24, 0.75, -0.8], [A, -27, 0.75, 0.3], [BB, -82.5, 0.95, 0.5], [BB, -89.5, 0.95, -0.5]].map(([D, z, r, a]) => { const m = new Marble(D, z, r, a); m.mesh = new THREE.Mesh(ball(r, 28, 20), P.steel); const ring = new THREE.Mesh(torus(r * 0.99, 0.05, 6, 32).rotateY(PI / 2), D === A ? mats.get('paintYellow') : mats.get('paintTeal')); m.mesh.add(ring); m.mesh.castShadow = true; K.parent(D === A ? 'A' : 'B').add(m.mesh); return m; });
    const feed = marbles.slice(3);

    // ---------- 道具 ----------
    game.prop('wooden_crate_01', { pos: [4.3, 0, -1.3], rot: [0, 0.12, 0], scale: 0.27 });
    clutter(K, P, 'A', [['lamp', -8.6, 0, -2.4], ['lamp', 6.4, 0, 2.6], ['arrow', 0, 0, 1.2], ['ring', -14.5, 0, 2.4, 0, 0.9], ['gears', -17.6, 0, 6.6, 0.4, 1.2], ['spring', -5.4, 0, 7.6], ['key', 4.2, 0, 6.8, 0.5]]);
    clutter(K, P, 'B', [['lamp', 8.6, YB, -57], ['lamp', -8.6, YB, -57], ['arrow', 0, YB, -53.6], ['ring', 14.5, YB, -52.6, 0, 0.9], ['gears', 9.4, YB, -48, 1, 1.2], ['spring', -10, YB, -55.8, 0, 1.1], ['gears', -16.6, YB, -56, 0.3]]);
    clutter(K, P, 'C', [['lamp', 8.6, YB, -109.2], ['lamp', -8.6, YB, -109.2], ['arrow', 0, YB, -105.6], ['gears', -10, YB, -107, 0.8, 1.2], ['spring', 8.6, YB, -108, 0, 1.2], ['key', -8, YB, -100.4, -0.5], ['lamp', 6.4, YB, -148.4], ['lamp', -6.4, YB, -148.4], ['arrow', 0, YB, -145.2]]);
    clutter(K, P, 'D', [['ring', 0, 2, -236, 0, 2.2], ['lamp', 8, 2, -228], ['lamp', -8, 2, -228], ['gears', -8, 2, -243, 0, 1.2], ['spring', 7.4, 2, -243.4, 0, 1.3]]);
    const oil = game.prop('small_oil_can_01', { pos: [-9.2, 0, 5.8], rot: [0, 0.7, 0], scale: 0.5 }); let drops = 0;
    for (const by of ['needle', 'magnet']) game.target({ by, kind: 'tap', pos: v3(-9.2, 2.6, 5.8), range: 4.4, label: '滴一滴油', onStart: () => { drops++; sfx('oilSquirt', oil.mesh.position); fx.burst(v3(-8, 2.4, 5.4), '#c98a2e', 12); if (drops === 1) say('clock', '嘶——凉！谁往我肚子里滴油！', 2.2); if (drops === 3) say('clock', '……左边一点。哎，对，就那儿。', 2.4); } });
    // 进轮子的铁板 / 铜环
    K.rig((b) => { b.add(P.steel, rbox(2.2, 0.2, 1.6, 0.06), [-WX, 5.9, -2.6]); b.add('paintTeal', torus(0.5, 0.09, 8, 24).rotateX(PI / 2), [-WX, 5.78, -2.6]); }, { parent: K.parent('A') }); K.chain([-WX, 6, -2.6], [-WX, 36, -2.6], { parent: K.parent('A') });
    K.rig((b) => { b.add(P.brass, torus(0.5, 0.11, 10, 26), [WX, 12.5, -58.8]); }, { parent: K.parent('B') }); K.chain([WX, 13.1, -58.8], [WX, 36, -58.8], { mat: 'brass', parent: K.parent('B') });
    game.target({ by: 'magnet', kind: 'zip', pos: v3(-WX, 5.75, -2.6), range: 13, label: '吸上去', canUse: (p) => p.pos.y < 3 && p.pos.z > -4 });
    game.target({ by: 'needle', kind: 'zip', pos: v3(WX, 12.3, -58.8), range: 14, label: '拽上去', canUse: (p) => p.pos.y > 5 && p.pos.y < 9.6 && p.pos.z < -46 && p.pos.z > -60 });
    for (const q of plates) q.t = game.target({ by: 'magnet', kind: 'zip', pos: () => BB.at(q.a, R - 0.7, q.z, (q.v ??= v3())), range: 6.6, label: '吸住筒壁', canUse: (p) => S.phase === 'B' && p.pos.z < -61 && p.pos.z > -77 && abs(wrap(q.a + BB.theta)) < 2.3 && sign(wrap(q.a + BB.theta)) === sign(p.pos.x || -1) });
    for (const m of feed) m.t = game.target({ by: 'magnet', kind: 'hold', pos: () => (m.v ??= v3()).set(m.x, m.y, m.z), range: 13.5, label: '按住：吸住钢球', canUse: (p) => !m.gone && p.pos.z < -76 && p.pos.z > -96, onStart: () => sfx('clang', m.mesh.position, { volume: 0.5 }), onHold: () => { m.held = 0.12; } });
    locks.forEach((l, i) => { l.t = game.target({ by: i ? 'magnet' : 'needle', kind: 'hold', pos: l.at, range: 3.5, label: '按住：开锁', canUse: () => S.phase === 'C' && !S.solved.C2, onHold: () => { l.held = 0.15; } }); });
    // 中间平台的棘爪拉杆：锁住 A 筒，放铁铁出来
    const pawl = K.rig((b) => { b.add(P.dark, rbox(1.5, 0.7, 1.2, 0.1), [0, 0.35, 0]); }, { parent: K.parent('B') }); pawl.position.set(-4.6, YB, -49.4); const pawlArm = K.rig((b) => { b.add(P.steel, cylG(0.13, 2.4, 12), [0, 1.2, 0]); b.add('paintRed', ball(0.34), [0, 2.5, 0]); }, { parent: pawl }); pawlArm.position.y = 0.5; K.hit([-4.6, YB + 0.7, -49.4], [1.4, 1.4, 1.1], { surface: 'metal' });
    for (const by of ['needle', 'magnet']) game.target({ by, kind: 'tap', pos: v3(-4.6, YB + 2.6, -49.2), range: 7, label: '扳下棘爪', canUse: (p) => !S.solved.A && p.pos.z < -44 && p.pos.y > 5, onStart: () => solveA() });
    // 脚踏轮后面的栅栏：搭档到了对面才打开
    const bars = [W1, W2].map((W, i) => { const g = K.rig((b) => { for (let k = -3; k <= 3; k++) b.add(P.dark, cylG(0.13, 6, 10), [k * 0.95, 3, 0]); for (const y of [0.7, 3, 5.3]) b.add(P.steel, rbox(6.6, 0.26, 0.26, 0.05), [0, y, 0]); }, { parent: K.parent(i ? 'B' : 'A') }); g.position.set(W.x, W.y - RW, W.z1 - 0.05); const col = K.hit([W.x, W.y, W.z1 - 0.05], [9, 11, 0.4], { surface: 'metal', noCam: true }); return { g, col, W, k: 0, open: false }; });
    for (const W of [W1, W2]) for (const s of [-1, 1]) K.hit([W.x + s * (RW + 0.5), W.y - 1, W.z1 - 0.4], [1.2, 9, 0.6], { noCam: true });

    K.flush(); const inside = interior(game, K, P); K.flush();

    // ---------- 灯：两盏跟着人，筒里才看得清 ----------
    const lantern = players.map((p) => stage.addLight({ pos: [0, 4, 0], color: '#ffeeda', intensity: 60, distance: 15 }));
    const roomL = [stage.addLight({ pos: [0, 15, -51], color: '#ffb866', intensity: 170, distance: 30 }), stage.addLight({ pos: [-8, 9, 2], color: '#ffb866', intensity: 120, distance: 26 }), stage.addLight({ pos: [0, 15, -104], color: '#ffb866', intensity: 170, distance: 30 })];

    // ---------- 解谜 ----------
    const solveA = () => { if (S.solved.A) return; S.solved.A = true; S.phase = 'B'; bars[0].open = true; sfx('lever', pawl.position); sfx('clang', pawl.position, { pitch: 0.6 }); game.shake(0.25, pawl.position); flow.reach(1); say('bubu', '到了！栅栏开了，你从外面绕过来！', 2.4); game.objective('铁铁从外面的走道绕过来'); };
    const solveB = () => { if (S.solved.B) return; S.solved.B = true; S.phase = 'C'; bars[1].open = true; sfx('door', v3(0, YB, -96)); game.shake(0.3); flow.reach(2); say('tietie', '两球全进。我可以去考驾照了。', 2.4); game.objective('铁铁走前门，布布从外面走道绕过去'); };
    const solveC = () => { if (S.solved.C2) return; S.solved.C1 = S.solved.C2 = true; sfx('door', v3(0, YB, -141)); game.shake(0.3); flow.reach(3); say('bubu', '站着不动也算本事？', 1.8); say('tietie', '平衡，是一门艺术。', 1.8); game.objective('继续往前走'); };
    const snap = () => { if (S.solved.snap) return; S.solved.snap = true; const go = () => { S.phase = 'D'; S.runT = 0; coil.visible = true; S.chase = -127; game.objective('发条松了！往前跑，顺着转！'); audio.intensity?.(1); };
      sfx('explosion', v3(0, CB, -152), { volume: 0.5, pitch: 0.8 }); sfx('bossSnap', v3(0, CB, -152)); game.shake(0.8); stage.setMood({ sun: { color: '#ffd2a8', intensity: 3.4, dir: [0.42, 1, 0.3] }, hemi: ['#d0a080', '#2c1210', 0.7], fog: ['#2a1610', 26, 104] }, 1.5);
      if (game.quiet) return go(); game.cutscene([{ from: [5.4, YB + 4.6, -139], to: [4, YB + 3.4, -140.6], look: [0, YB + 3, -152], lookTo: [0, YB + 2.4, -152], time: 2.8, say: ['clock', '糟了，发条松了——快跑，要打嗝了！', 2.6] }]).then(go); };
    Object.assign(S, { marbles, feed, plates, locks, bars, lamps, solveA, solveB, solveC, snap });

    // ---------- 每帧 ----------
    const near = players.map((p) => game.cameraHint({ pos: [0, -500, 0], radius: 2.2, yaw: PI, pitch: 0.3, dist: 7.4 }));
    const wIn = (W) => players.filter((p) => drums.inside(W, p, 0.1) && p.grounded), was = { hits: [0, 0] };
    const tread = (W, dt) => { let k = 0; for (const p of wIn(W)) { k += treadTorque(W.R, drums.phi(W, p), true); if (abs(p.input.x) > abs(p.input.y) * 0.8 || abs(p.input.y) < 0.2) p.pos.z = damp(p.pos.z, (W.z0 + W.z1) / 2, 9, dt); } W.omega = damp(W.omega, clamp(k, -1.3, 1.3), 7, dt); return W.omega; };
    let creak = 0, tickA = 0, loop = null;
    const GEAR = 0.6;
    game.add({ update(dt, t) {
      K.dismountDead(); inside.update(dt);
      // 谁在转筒
      const w1 = tread(W1, dt), w2 = tread(W2, dt);
      A.omega = S.solved.A ? damp(A.omega, 0, 5, dt) : w1 * GEAR;
      BB.omega = S.phase === 'B' ? w2 * GEAR : damp(BB.omega, 0, 5, dt);
      { // C：前半截又重又紧，两人往同一边走才推得动；后半截刚上过油，一偏就转
        const lean = (D) => players.reduce((s, p) => s + (drums.inside(D, p) && p.grounded ? sin(clamp(drums.phi(D, p), -1.1, 1.1)) : 0), 0) / 2, alone = flow.some((p) => p.pos.z < -126.4), a = lean(C1) * (alone ? 2 : 1), b = lean(C2); // 搭档已经过去了，剩下的人自己也推得动
        C1.omega = damp(C1.omega, S.phase === 'C' ? -1.8 * sign(a) * max(0, abs(a) - 0.34) : 0, 8, dt); C2.omega = damp(C2.omega, S.phase === 'C' && !S.solved.C2 ? -1.9 * b : 0, 6, dt);
        S.stuckLean = abs(a) > 0.2 && abs(a) <= 0.37;
      }
      if (S.phase === 'D') { S.runT += dt; const k = smoothstep(S.runT, 0, 2.5), more = 1 + min(0.18, S.runT * 0.004); D1.omega = -0.5 * k * more; D2.omega = 0.62 * k * more; D3.omega = -0.78 * k * more; }
      drums.update(dt);
      cogs.forEach(({ m, D }) => { m.rotation.z = -D.theta * 4; });

      // 门、闸板、栅栏
      const top = abs(wrap(dA2.a + A.theta)) > PI - 0.34; S.moonT = !S.solved.moon && top && flow.some((p) => drums.inside(A, p) && p.pos.z < -16.6) ? (S.moonT ?? 0) + dt : 0;
      if (S.moonT > 0.25) { S.solved.moon = true; moonGate.enabled = false; sfx('clang', v3(0, 12, -30)); fx.sparks(A.at(dA2.a, 5, -29.6), null, 24); game.shake(0.2); say('bubu', '开了开了！再把门转下来！', 2); game.objective('铁铁继续踩：把月亮门转回布布脚下'); }
      slideGate(moonMesh, S.solved.moon, dt); slideGate(ballMesh, S.solved.B, dt); ballGate.enabled = !S.solved.B; slideGate(endMesh, S.solved.C2, dt); endGate.enabled = !S.solved.C2; slideGate(runMesh, S.phase === 'D', dt); runGate.enabled = S.phase !== 'D';
      for (const b of bars) { b.k = damp(b.k, b.open ? 1 : 0, 2.4, dt); b.g.position.y = b.W.y - RW + b.k * 5.4; b.col.enabled = b.k < 0.55; }
      pawlArm.rotation.z = damp(pawlArm.rotation.z, S.solved.A ? -0.6 : 0.6, 10, dt);

      // 钢球
      for (const m of marbles) {
        m.update(dt, m.D.fins); m.mesh.visible = !m.gone; m.mesh.position.set(m.x, m.y, m.z); m.mesh.rotation.z = m.roll;
        if (m.hit) { sfx('clang', m.mesh.position, { volume: 0.3 + m.hit * 0.5, pitch: 0.7 }); if (m.hit > 0.5) game.shake(0.12, m.mesh.position); m.hit = 0; }
        if (m.gone) continue;
        for (const p of players) if (p.alive && !p.active?.zip && abs(p.pos.z - m.z) < m.r + 0.3 && hypot(p.pos.x - m.x, p.pos.y + 0.55 - m.y) < m.r + 0.42 && (was.hits[p.id] -= 0) <= 0) { const sp = hypot(m.vx - p.vel.x, m.vy); was.hits[p.id] = 0.7; if (sp > 3.4 && m.D === A) p.hurt(1, [m.x, 0, m.z]); else p.launch([sign(p.pos.x - m.x || 1) * 4, 6, 1.5]); sfx('clang', p.pos, { pitch: 1.2 }); }
      }
      was.hits[0] -= dt; was.hits[1] -= dt;
      for (const m of feed) if (!m.gone && abs(m.x) < FW && m.y < FY + 0.5 && m.y > FY - 0.6 && m.vy < 0 && m.held <= 0) { m.gone = true; const n = feed.filter((q) => q.gone).length; lamps[n - 1].material.emissiveIntensity = 4; sfx('jackpot', m.mesh.position, { volume: 0.7 }); sfx('clang', m.mesh.position, { pitch: 0.6 }); fx.burst(m.mesh.position, '#ffcf7a', 26); game.shake(0.25, m.mesh.position); if (n === 1) { say('bubu', '进了！再来一个！', 1.6); game.objective('还差一颗：吸住，转到头顶，松手'); } else flow.wait(0.7).then(solveB); }

      // B 段：吸在筒壁上，转到底部会被刮下来
      for (const q of plates) q.t.enabled = S.phase === 'B' && abs(wrap(q.a + BB.theta)) > 0.75;

      // C 段：两把锁同时按住
      for (const l of locks) { l.held -= dt; l.g.scale.setScalar(damp(l.g.scale.x, S.solved.C2 ? 0.001 : l.held > 0 ? 1.18 : 1, S.solved.C2 ? 5 : 12, dt)); l.g.visible = l.g.scale.x > 0.02; }
      if (S.phase === 'C' && !S.solved.C2) { S.lock = clamp((S.lock ?? 0) + (locks.every((l) => l.held > 0) ? dt / 1.3 : -dt * 0.7), 0, 1); fill.material.emissiveIntensity = 0.05 + S.lock * 4; if (S.lock >= 1) solveC(); }

      // D 段：钢带追在后面，碰到就被弹一把（往前弹，不耽误跑）
      if (S.phase === 'D') {
        if (S.runT > 2.2) S.chase -= 2.7 * dt; const lead = min(...players.map((p) => p.pos.z)); S.chase = min(S.chase, lead + 34); const last = max(...players.map((p) => (p.alive ? p.pos.z : -999))); if (last > S.chase + 3) S.chase = last + 9; // 有人刚复活在后面：钢带缩回去
        coil.position.set(sin(t * 7) * 0.3, CB + cos(t * 6) * 0.3, max(S.chase, -212)); coil.rotation.z -= dt * 7;
        for (const p of players) if (p.alive && !p.flung && p.pos.z > S.chase + 0.4 && S.runT > 2.4) { if (p.hp > 1) p.hurt(1, [p.pos.x, 0, p.pos.z + 2]); p.launch([-p.pos.x * 0.4, 9, -13]); sfx('bossSnap', p.pos, { volume: 0.6 }); S.chase = max(S.chase, p.pos.z + 12); } // 弹一把就缩回去一截，不会连着打
        if (flow.some((p) => p.pos.z < -170)) flow.reach(4); if (flow.some((p) => p.pos.z < -191.6)) flow.reach(5);
        if ((creak -= dt) < 0) { creak = 0.32; sfx('gear', v3(0, CB, lead), { volume: 0.5, pitch: 1.2 + S.runT * 0.01 }); game.shake(0.1); }
        for (const p of players) if (p.alive && !p.flung && p.pos.z < -213.4) { p.flung = true; p.launch([-p.pos.x * 0.8, 15.5, -17.5]); fx.burst(p.pos, p.color, 30); fx.shockwave?.(v3(0, CB - 5, -214), 9, '#ffd79a'); game.slowmo(0.5, 0.35); if (!S.fly) { S.fly = true; say(p === B ? 'bubu' : 'tietie', p === B ? '呜——哇——！' : '我又在飞。我还是不喜欢。', 2); } }
      }
      for (const p of players) if (p.flung && (!p.alive || p.pos.z > -200)) p.flung = false;
      for (const p of players) if (p.flung && p.grounded && p.pos.y < 4 && !p.landed) { p.landed = true; fx.land(p.pos, 1); game.shake(0.4, p.pos); }

      // 复活点跟着进度走：重来不用从头
      if (S.phase === 'A') { const s = game.checkpoints[0].spawns[0]; const z = drums.inside(A, B) ? B.pos.z : 9; if (z < -31.4 && s.z > -31) s.set(0, 0.4, -31.7); else if (z < -17.2 && s.z > -17) s.set(0, 0.4, -17.5); }
      if (S.phase === 'C' && flow.both((p) => p.pos.z < -126.6)) { const q = game.checkpoints[2].spawns; if (q[0].z > -120) { q[0].set(-1.4, YB + 0.4, -127.6); q[1].set(1.4, YB + 0.4, -127.6); } }
      if (S.phase === 'B' && drums.inside(BB, T) && T.pos.z < -77.4) game.checkpoints[1].spawns[1].set(0, YB + 0.4, -77.8);

      // 镜头：在筒里平视，被带到高处就往上仰；踩轮子的人斜着看得见大筒
      players.forEach((p, i) => {
        const h = near[i], D = drums.feel[i].drum, W = D === W1 || D === W2; h.pos.copy(p.pos); h.enabled = !!D || p.active?.kind === 'zip';
        if (W) { h.yaw = PI + (D === W1 ? -0.42 : 0.42); h.pitch = 0.16; h.dist = 8.2; } else { const up = D ? (p.pos.y - (D.y - D.R)) / (2 * D.R) : 0; h.yaw = PI; h.pitch = lerp(0.3, -0.3, smoothstep(up, 0.15, 0.85)); h.dist = S.phase === 'D' ? 7.8 : 7.2; }
        const L = lantern[i], on = D && !W; L.position.set(p.pos.x * 0.8, p.pos.y + 3 - (on ? smoothstep(p.pos.y - (D.y - D.R), 6, 13) * 4 : 0), p.pos.z + 0.6); L.intensity = damp(L.intensity, on ? 70 : 26, 4, dt);
        const tilt = D && p.grounded && p.ground?.data.slab !== undefined ? drums.feel[i].phi * 0.8 : 0, rt = p.avatar.root; rt.rotation.order = 'ZYX'; rt.rotation.z = damp(rt.rotation.z, tilt, 10, dt); // 贴着筒壁歪着站
      });
      roomL[0].intensity = 165 + sin(t * 7) * 6;
      // 齿轮声
      const spin = max(abs(A.omega), abs(BB.omega), abs(C1.omega), abs(C2.omega)); tickA += spin * dt; if (tickA > 0.28) { tickA = 0; sfx('tick', v3(B.pos.x, B.pos.y, B.pos.z), { volume: 0.35, pitch: 0.7 }); }
      if (!loop && !game.cut) loop = audio.loop?.('gear', {}); loop?.volume?.(min(0.5, spin * 0.6 + (S.phase === 'D' ? 0.4 : 0)));

      if (S.phase === 'C' && S.solved.C2 && !S.solved.snap && flow.both((p) => p.pos.z < -142.6)) snap();
      if (S.phase === 'D' && flow.both((p) => p.pos.z < -223 && p.grounded)) finish();
    } });
    const tidy = () => { for (const p of players) { p.avatar.root.rotation.order = 'XYZ'; p.avatar.root.rotation.z = 0; p.flung = p.landed = undefined; } loop?.stop?.(); audio.intensity?.(0.2); };
    const finish = () => { if (flow.ending) return; tidy(); B.pose('celebrate'); T.pose('wave');
      flow.end([{ from: [7, 6, -224], to: [5, 4.6, -226], look: [0, 3, -236], time: 2.8, say: ['clock', '嗝——！舒服。堵了三十年了。', 2.4] }, { from: [-3.4, 3.8, -231], to: [-2.8, 3.4, -231.6], look: [0, 2.8, -236], time: 2.4, say: ['tietie', '不客气。洗衣费另算。', 2] }], () => { players.forEach((p, i) => { p.teleport([i ? 1 : -1, 2.05, -236]); p.yaw = i ? -0.3 : 0.3; }); }); };

    // ---------- 台词和提示 ----------
    flow.start([
      { from: [-16, 17, 13], to: [-11, 14, 9], look: [2, 6, -20], lookTo: [1, 6, -30], time: 3.6, focus: 32, say: ['clock', '这是我的发条盒。轻点转，我怕痒。', 2.6] },
      { from: [-9, 1.9, 0.2], to: [-8.7, 1.7, 0.7], look: [-3.4, 0.8, 3.6], time: 2.6, say: ['tietie', '看起来像滚筒洗衣机。', 2] },
    ], () => { game.objective('铁铁按“磁力”上左轮，布布走进圆筒'); });
    flow.once(() => S.phase === 'A' && drums.inside(W1, T), () => { say('tietie', '我往哪边走，大筒就往哪边滚。', 2.4); });
    flow.once(() => S.phase === 'A' && drums.inside(A, B) && B.pos.z < -8, () => { say('bubu', '门在墙上！把它转到我脚下！', 2.4); game.objective('铁铁踩轮子转筒，布布喊“左、右、停”'); });
    flow.once(() => S.phase === 'A' && drums.inside(A, B) && B.pos.z < -17, () => { say('bubu', '月亮门锁着……转到头顶上试试？', 2.4); game.objective('把月亮门转到最顶上，锁就开了'); });
    flow.once(() => S.phase === 'A' && drums.inside(A, B) && B.pos.z < -31, () => { say('bubu', '出口在正中间！隔板能当电梯。', 2.4); game.objective('铁铁一直转，布布被托高后跳上中间'); });
    flow.once(() => S.phase === 'A' && B.pos.z < -45.6 && B.pos.y > 5, () => game.objective('布布按“飞针”扳红头拉杆，放出铁铁'));
    flow.once(() => S.phase === 'B' && flow.both((p) => p.pos.z < -45.5 && p.pos.y > 5), () => { say('tietie', '换你跑。我进去享受一下。', 2.2); game.objective('布布按“飞针”上右轮，铁铁走进圆筒'); });
    flow.once(() => S.phase === 'B' && drums.inside(BB, T) && T.pos.z < -63, () => { say('tietie', '有堵墙。我得从天花板上过去。', 2.4); game.objective('铁铁按“磁力”吸铁板，布布转筒翻墙'); });
    flow.once(() => S.phase === 'B' && T.active?.kind === 'zip' && T.pos.y > CB + 2, () => say('tietie', '血液倒流。我没有血液。', 2.2));
    flow.once(() => S.phase === 'B' && drums.inside(BB, T) && T.pos.z < -77, () => { say('tietie', '钢球要从头顶掉进漏斗。你转，我松手。', 2.8); game.objective('铁铁按住“磁力”吸球，转到头顶再松手'); });
    flow.once(() => S.phase === 'C' && drums.inside(C1, B) && drums.inside(C1, T), () => { say('bubu', '这回没人踩轮子？那就一起踩！', 2.2); game.objective('两人往同一边走，才推得动'); });
    flow.once(() => S.phase === 'C' && S.stuckLean, () => say('tietie', '你往左，我往右，它就往哪儿都不去。', 2.6));
    flow.once(() => S.phase === 'C' && flow.both((p) => p.pos.z < -126.4), () => { say('bubu', '哇，这节好滑！别动别动！', 2); game.objective('一人站一边稳住，同时按住能力键'); });
    flow.hint(() => S.phase === 'A' && !drums.inside(W1, T) && !drums.inside(W1, B), 'clock', '铁皮的，左边吊着块铁板，吸上去。', 30);
    flow.hint(() => S.phase === 'A' && !S.solved.moon && drums.inside(A, B) && B.pos.z < -17, 'clock', '月亮要挂在天上。把门转到最高处。', 40);
    flow.hint(() => S.phase === 'A' && drums.inside(A, B) && B.pos.z < -31, 'clock', '一直往同一边转，大隔板自己会来接人。', 40);
    flow.hint(() => S.phase === 'B' && drums.inside(BB, T) && T.pos.z > -76, 'clock', '吸住铁板别松，让毛的往右边跑。', 40);
    flow.hint(() => S.phase === 'B' && drums.inside(BB, T) && T.pos.z < -76, 'clock', '球到正头顶再松手。喊一声“停”！', 40);
    flow.hint(() => S.phase === 'C' && drums.inside(C1, B) && drums.inside(C1, T), 'clock', '一二一，都往右走！推到门朝下。', 40);
    flow.hint(() => S.phase === 'C' && drums.inside(C2, B) && drums.inside(C2, T), 'clock', '一左一右站好，一起按。像天平那样。', 35);

    // ---------- 调试 ----------
    game.x2b = {
      S, solve: { A: solveA, B: solveB, C1: () => { C1.theta = -dC1.a; }, C2: solveC, snap },
      goto(i) {
        flow.ready = true; players.forEach((p) => { p.rider = null; p.flung = false; }); audio.intensity?.(0.2); S.phase = 'A'; coil.visible = false;
        if (i >= 1) { S.solved.A = S.solved.moon = true; S.phase = 'B'; bars[0].open = true; moonGate.enabled = false; }
        if (i >= 2) { S.solved.B = true; S.phase = 'C'; bars[1].open = true; feed.forEach((m) => { m.gone = true; }); lamps.forEach((l) => { l.material.emissiveIntensity = 4; }); }
        if (i >= 3) { S.solved.C1 = S.solved.C2 = true; }
        game.objective(['铁铁按“磁力”上左轮，布布走进圆筒', '布布按“飞针”上右轮，铁铁走进圆筒', '两人一起走进圆筒', '继续往前走', '发条松了！往前跑，顺着转！', '发条松了！往前跑，顺着转！'][i] ?? '');
        game.warp(i); if (i >= 4) { S.solved.snap = true; S.phase = 'D'; S.runT = 2; S.chase = (i === 4 ? -158 : -180); coil.visible = true; }
      },
    };
  },
};
