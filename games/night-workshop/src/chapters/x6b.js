// x6b《避雷针》：雷专打最高的金属。铁铁引雷，布布的纸伞把电隔开，电就顺着铜线走。
// ── 路线（z 从 6 往 -Z）──
// 甲 y0   8→-26    认识：站铜板 + 撑伞，两次点亮铁门          CP0
// 乙 y0  -26→-61   展开1：布布摇升避雷针，铁铁吹风向标选线，放下两截吊桥   CP1
// 丙 y0→14 -64     展开2：旧电梯，连充两次；半空有根弯针比铁铁高，要吹趴下   CP2
// 丁 y14 -67→-125  反转：铁铁保险丝烧了，布布举汤勺引雷，铁铁吹开雨帘   CP3
// 戊 y16→26 -126→  高潮：一排避雷针依次点亮，给大招牌通电           CP4、CP5
import * as THREE from 'three';
import { createKit, G, Kit, V, PI, TAU, clamp, lerp, damp, turnTo, rng, strikeRing, crowShape, canvasTex, HAND } from './x6a-kit.js';
import { createParts, ARC } from './x6b-set.js';

const STEEL = {
  background: '#0b1522', fog: ['#33475e', 46, 280], hemi: ['#86a8d8', '#2b3440', 1.25],
  sun: { color: '#9fbcf2', intensity: 3.1, dir: [-0.5, 0.95, 0.42] }, exposure: 1.28,
  bloom: { strength: 0.75, threshold: 1 }, dof: { focusRange: 10, strength: 0.55 }, vignette: 0.32, tint: '#eef5ff', env: 0.75,
};

function build(game) {
  const K = createKit(game, 'x6b', { mood: STEEL, storm: 0.6 }), { S, M, mat, bubu, tie, players, sfx, FX, say, set, tools, fx, audio, scene } = K, P = createParts(K);
  Object.assign(S, { lit: 0, zaps: 0, ladle: false, up: false, juice: 0, fuse: false, crank: 0, rodY: 1, ant: PI, antV: 0, bell: 0, gnome: 0 });
  const deckBox = (b, y, x0, x1, z0, z1, o) => set.deck(b, y, x0, x1, z0, z1, o), bagZ = (z, a = 75, b = 40) => K.group((e) => e.z - z < a && z - e.z < b), _p = V();
  game.setPath([[0, 0, 10], [0, 0, -26], [0, 0, -62], [0, 14, -68], [0, 14, -124], [0, 26, -190]]);
  const CP = [[0, 0, 5], [0, 0, -29.5], [0, 0, -55.5], [0, 14, -70], [0, 16, -121.5], [0, 23.2, -168.2]];
  CP.forEach(([x, y, z], i) => K.checkpoint({ pos: [x, y, z], spawns: [[-1.5, y + 0.1, z], [1.5, y + 0.1, z]], killY: i < 3 ? -9 : y - 9 }));

  const respawnAt = (i, y, z) => K.cps[i].spawns.forEach((v, n) => v.set(n ? 1.5 : -1.5, y + 0.1, z)); // 一段路走通了，复活点跟着往前挪

  // ==================== 屋顶 ====================
  const R = rng(31); void R;
  // 这一关偏冷：砖墙、木头都压成铁青，只有铜线是橙的
  M.brick.color.set(0x66788c); M.wall.color.set(0x6f8093); M.trim.color.set(0x9fb2c4); M.wood.color.set(0x9aa0a4); M.beam.color.set(0x7c8890); M.lead.color.set(0x7f93aa); M.rust.color.set(0x9a8f90); M.clay.color.set(0x8c8a90);
  // 两边：蓝灰瓦坡、烟囱、亮窗
  const sides = (b, y, z0, z1, x = 9) => { const len = z0 - z1, zc = (z0 + z1) / 2; for (const s of [-1, 1]) { const m = new THREE.Mesh(set.tileRoof(len, 9, { cw: 2, rh: 2.6 }), M.tileB); m.rotation.set(0.62, s * PI / 2, 0, 'YXZ'); m.position.set(s * (x + 3.6), y - 2.9, zc); m.receiveShadow = true; b.group.add(m); b.add('tin', G.cyl(0.42, 0.42, len, 14), [s * (x + 7.4), y - 5.7, zc], [PI / 2, 0, 0]).add('wall', new THREE.BoxGeometry(1, 16, len - 0.6), [s * (x + 6.8), y - 13.8, zc], undefined, 1, 0.1); b.add('trim', G.box(0.5, 0.7, len, 0.08), [s * (x - 0.25), y + 0.35, zc], undefined, 1, 0.2).add('lead', G.box(0.7, 0.12, len, 0.04), [s * (x - 0.25), y + 0.74, zc], undefined, 1, 0.2); K.solid([s * (x - 0.25), y + 0.4, zc], [0.5, 0.8, len]); } };
  const flush = (b) => b.flush({ cast: ['brick', 'iron', 'lead', 'trim', 'clay', 'cu', 'wood'] });
  { // 甲
    const b = bagZ(-9); deckBox(b, 0, -9, 9, 10, -27.5, { h: 26 }); sides(b, 0, 10, -26); set.chimney(b, 0, 0, 12.2, { w: 4.4, d: 3.2, h: 5.6 }); K.solid([0, 13, 10.4], [19, 30, 0.8]); set.chimney(b, -7, 0, -13.5, { w: 2, d: 2, h: 3.2 }); set.chimney(b, 7, 0, -21.5, { w: 2, d: 2, h: 3.6 });
    b.add('iron', G.box(2.2, 1.6, 1.4, 0.1), [7, 0.8, -10]).add('ventTin', G.cyl(0.5, 0.5, 1.2, 18), [7, 2.1, -10]); K.solid([7, 0.8, -10], [2.2, 1.6, 1.4]); flush(b);
    const c = bagZ(-40); deckBox(c, 0, -9, 9, -26.4, -44, { h: 26 }); sides(c, 0, -26.6, -44); set.chimney(c, 7.3, 0, -41.5, { w: 2.2, d: 2.2, h: 4 }); flush(c);
    const d = bagZ(-57); deckBox(d, 0, -9, 9, -52, -61.8, { h: 26 }); sides(d, 0, -52, -61.8); set.chimney(d, -7, 0, -54, { w: 2, d: 2, h: 3 }); flush(d);
    const e = bagZ(-86, 80, 34); deckBox(e, 14, -9, 9, -67.2, -104, { h: 40 }); sides(e, 14, -67.2, -104); for (const x of [-6, -2, 2, 6]) for (const y of [2.4, 7.6]) if (Math.abs(x) > 3) e.add('trim', G.box(2, 2.8, 0.3, 0.06), [x, y, -66.75]).add('glowWin', new THREE.PlaneGeometry(1.5, 2.2), [x, y, -66.55], undefined, 1, 0).add('trim', G.box(0.1, 2.2, 0.1, 0.02), [x, y, -66.5]).add('trim', G.box(1.5, 0.1, 0.1, 0.02), [x, y + 0.2, -66.5]);
    set.chimney(e, 7, 14, -75, { w: 2.2, d: 2.2, h: 4 }); set.chimney(e, -7.2, 14, -84, { w: 2, d: 2, h: 3.2 }); set.chimney(e, 7.2, 14, -93, { w: 2, d: 2, h: 3.4 }); flush(e);
    const f = bagZ(-117, 80, 34); deckBox(f, 14, -9, 9, -110, -118, { h: 40 }); sides(f, 14, -110, -117.9); deckBox(f, 16, -9, 9, -118, -126, { h: 42 }); sides(f, 16, -118.1, -125.6); f.add('wood', G.box(3.4, 1, 1.8, 0.08), [0, 14.5, -117.2]).add('wood', G.box(3.4, 1, 1.8, 0.08), [-5.5, 14.5, -117.2]); K.solid([0, 14.5, -117.2], [3.4, 1, 1.8], { s: 'wood' }); K.solid([-5.5, 14.5, -117.2], [3.4, 1, 1.8], { s: 'wood' }); set.chimney(f, 7.2, 16, -123.5, { w: 2, d: 2, h: 3 }); flush(f);
    // 戊：一级一级往上的屋脊
    for (let i = 0; i < 5; i++) { const y = 16 + i * 2.4, z = -126.5 - i * 13.5, b2 = bagZ(z - 5, 84, 40), wd = i === 4 ? 8 : 4.6; if (i === 3) { deckBox(b2, y, -4.6, 4.6, z, z - 2.6, { h: 40 }); deckBox(b2, y, -4.6, 4.6, z - 8.2, z - 10.8, { h: 40 }); } else deckBox(b2, y, -wd, wd, z, z - (i === 4 ? 13 : 10.8), { h: 40 }); if (i < 4) { b2.add('lead', G.box(3.6, 1.2, 2, 0.1), [0, y + 0.6, z - 9.8], undefined, 1, 0.2).add('tin', G.box(3.7, 0.1, 2.1, 0.04), [0, y + 1.2, z - 9.8]); K.solid([0, y + 0.6, z - 9.8], [3.6, 1.2, 2]); } for (const s of [-1, 1]) { const m = new THREE.Mesh(set.tileRoof(i === 4 ? 13 : 10.8, 8, { cw: 2, rh: 2.6 }), M.tileB); m.rotation.set(0.75, s * PI / 2, 0, 'YXZ'); m.position.set(s * (wd + 2.6), y - 3.4, z - (i === 4 ? 6.5 : 5.4)); m.receiveShadow = true; b2.group.add(m); b2.add('cu', G.cyl(0.13, 0.13, 10.6, 8), [s * (wd - 0.2), y + 0.12, z - 5.4], [PI / 2, 0, 0]); } flush(b2); }
  }
  const SIGN = P.sign(0, 34.5, -208);

  // ==================== 电器 ====================
  P.use(-14);
  const g1 = P.gate(0, -26, { lamps: 2 }), g2 = P.gate(14, -86), g3 = P.gate(16, -125.6), LZ = -64.5;
  const a1 = P.plate(-4.6, 0, -6), a2 = P.plate(4.6, 0, -16.5);
  const w1 = P.wire([[-4.6, 0.14, -7.9], [-4.6, 0.14, -23.6], [-1.6, 0.14, -23.6], [-1.6, 0.14, -25.2], [-2.7, 0.14, -25.2], [-2.7, 5.8, -25.2]]), w2 = P.wire([[4.6, 0.14, -18.4], [4.6, 0.14, -23.6], [2.7, 0.14, -23.6], [2.7, 0.14, -25.2], [2.7, 5.8, -25.2]]);
  P.use(-42); // 乙：升降避雷针 + 摇把 + 风向标
  const RD = V(-5.4, 0, -38), VN = V(2.8, 0, -36.5), rodG = new THREE.Group(), crankG = new THREE.Group();
  { const b = bagZ(-38); b.add('lead', G.lathe([[1.1, 0], [1.05, 0.5], [0.8, 0.62], [0.72, 1.0], [0.55, 1.06], [0, 1.06]], 28), [RD.x, 0, RD.z], undefined, 1, 0.3); for (let i = 0; i < 3; i++) b.add('iso', G.tor(0.66 - i * 0.05, 0.09, 8, 28), [RD.x, 0.7 + i * 0.16, RD.z], [PI / 2, 0, 0]); K.solid([RD.x, 0.55, RD.z], [1.8, 1.1, 1.8]);
    b.add('iron', G.box(0.9, 1.1, 0.8, 0.08), [RD.x, 0.55, RD.z + 2.6]).add('brass', G.tor(0.34, 0.05, 6, 20), [RD.x, 0.9, RD.z + 3.05]).add('iron', G.box(0.16, 0.14, 1.6, 0.03), [RD.x, 0.12, RD.z + 1.5]); K.solid([RD.x, 0.55, RD.z + 2.6], [0.9, 1.1, 0.8]);
    b.add('lead', G.lathe([[2.0, 0], [1.94, 0.34], [1.8, 0.4], [0, 0.4]], 36), [VN.x, 0, VN.z], undefined, 1, 0.3).add('iron', G.cyl(0.12, 0.18, 2.3, 12), [VN.x, 1.4, VN.z]); K.solid([VN.x, 1, VN.z], [0.6, 2, 0.6]); game.world.addCylinder({ pos: [VN.x, 0.2, VN.z], radius: 1.95, height: 0.4, data: { surface: 'metal' } }); flush(b);
    const k = new Kit(mat); k.add(G.cyl(0.09, 0.13, 6.4, 10), M.cu, [0, -3.2, 0]).add(G.cone(0.09, 0.8, 8), M.cu, [0, 0.4, 0]).add(G.sph(0.22, 16, 10), M.cu, [0, -0.1, 0]); for (let i = 0; i < 4; i++) k.add(G.tor(0.14, 0.04, 6, 14), M.brass, [0, -1.2 - i * 1.4, 0], [PI / 2, 0, 0]); k.build(rodG); rodG.position.copy(RD); scene.add(rodG); K.show(rodG, P.nearZ(RD.z));
    const c = new Kit(mat); c.add(G.cyl(0.05, 0.05, 0.5, 8), M.iron, [0, 0, 0.2], [PI / 2, 0, 0]).add(G.box(0.1, 0.62, 0.08, 0.03), M.iron, [0, 0.3, 0.42]).add(G.cyl(0.07, 0.07, 0.34, 10), 'paintRed', [0, 0.58, 0.6], [PI / 2, 0, 0]); c.build(crankG); crankG.position.set(RD.x, 0.9, RD.z + 3); scene.add(crankG); K.show(crankG, P.nearZ(RD.z)); }
  // 风向标：箭头指着哪个铜头，电就往哪走。0=吊桥近端 1=吊桥远端 2=门铃
  const OUT = [{ a: -PI / 2 }, { a: PI / 2 }, { a: 0 }], vaneG = new THREE.Group(), contactM = OUT.map((_, i) => new THREE.MeshStandardMaterial({ color: 0xd08a58, metalness: 0.8, roughness: 0.35, emissive: i === 2 ? new THREE.Color(1.6, 0.7, 0.2) : ARC, emissiveIntensity: 0 }));
  { const k = new Kit(mat); k.add(G.cyl(0.09, 0.09, 2.7, 8), M.cu, [0, 0, 0.1], [PI / 2, 0, 0]).add(G.cone(0.3, 0.8, 12), M.cu, [0, 0, 1.7], [PI / 2, 0, 0]).add(G.box(0.07, 0.9, 1.0, 0.03), M.cu, [0, 0, -1.2]).add(G.sph(0.24, 14, 10), M.brass).add(G.box(0.05, 1.5, 0.05, 0.01), M.iron, [0, 0.8, 0]); k.build(vaneG); const hen = crowShape(M.iron); hen.scale.setScalar(0.3); hen.rotation.y = PI / 2; hen.position.y = 0.5; vaneG.add(hen); vaneG.position.set(VN.x, 2.55, VN.z); scene.add(vaneG); K.show(vaneG, P.nearZ(VN.z));
    OUT.forEach((o, i) => { const g = new THREE.Group(), q = new Kit(mat); q.add(G.sph(0.3, 16, 12), contactM[i], [0, 2.55, 0]); q.build(g, { cast: false }); o.p = V(VN.x + Math.sin(o.a) * 2.05, 0, VN.z + Math.cos(o.a) * 2.05); P.cur.add(M.cu, G.cyl(0.08, 0.1, 2.2, 8), [o.p.x, 1.4, o.p.z]).add(M.iso, G.cyl(0.2, 0.24, 0.3, 12), [o.p.x, 0.5, o.p.z]); g.position.copy(o.p); scene.add(g); K.show(g, P.nearZ(VN.z)); K.solid([o.p.x, 1.2, o.p.z], [0.3, 2.4, 0.3]); }); }
  const wr = P.wire([[RD.x + 0.9, 0.14, RD.z], [-2, 0.14, RD.z], [-2, 0.14, -39.6], [VN.x, 0.14, -39.6], [VN.x, 0.3, VN.z - 1.9]]);
  const wo = [P.wire([[OUT[0].p.x, 0.5, OUT[0].p.z], [-0.2, 0.14, OUT[0].p.z], [-0.2, 0.14, -42.8], [-2.2, 0.14, -42.8], [-2.2, 0.7, -43.4]]), P.wire([[OUT[1].p.x, 0.5, OUT[1].p.z], [5.8, 0.14, OUT[1].p.z], [5.8, 0.14, -43.6], [5.8, 4.4, -43.6], [5.8, 4.4, -52.6], [5.8, 0.14, -52.6], [2.2, 0.14, -52.6]]), P.wire([[OUT[2].p.x, 0.5, OUT[2].p.z], [OUT[2].p.x, 0.14, -31.4], [8.3, 0.14, -31.4], [8.3, 1.7, -31.4]])];
  { const b = bagZ(-48); for (const z of [-43.6, -52.6]) b.add('iron', G.cyl(0.1, 0.14, 4.6, 8), [5.8, 2.3, z]).add('iso', G.cyl(0.2, 0.2, 0.3, 12), [5.8, 4.5, z]); flush(b); }
  // 门铃：接错线就响。没用，但是好玩
  const bellPos = V(8.5, 2.1, -31.4), bellG = new THREE.Group(); { const k = new Kit(mat); k.add(G.sph(0.42, 20, 12), 'brass', [0, 0.3, 0], undefined, [1, 0.7, 1]).add(G.box(0.4, 1.3, 1.1, 0.06), M.wood, [0.2, 0, 0]).add(G.cyl(0.13, 0.13, 0.2, 12), 'paintRed', [-0.06, -0.3, 0], [0, 0, PI / 2]); k.build(bellG); bellG.position.copy(bellPos); scene.add(bellG); K.show(bellG, P.nearZ(-31)); const b = bagZ(-31); b.add('brick', new THREE.BoxGeometry(0.7, 3.6, 2.2), [8.8, 1.8, -31.4], undefined, 1, 0.3); flush(b); K.solid([8.8, 1.8, -31.4], [0.7, 3.6, 2.2]); const t = canvasTex(220, 90, (c) => { c.fillStyle = '#e5d6b0'; c.fillRect(0, 0, 220, 90); c.fillStyle = '#7a2a18'; c.font = `bold 50px ${HAND}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('司晨 收', 110, 48); }), m = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.58), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 })); m.rotation.y = -PI / 2; m.position.set(8.42, 3.1, -31.4); scene.add(m); K.show(m, P.nearZ(-31)); }
  const br1 = P.bridge(0, 0, -44, 4, { dir: -1 }), br2 = P.bridge(0, 0, -52, 4, { dir: 1 });
  const tCrank = game.target({ by: 'needle', kind: 'hold', pos: V(RD.x, 1.0, RD.z + 3), range: 4.6, label: '摇起避雷针', enabled: false, onStart() { S.crank = 1; sfx('threadTight', RD); }, onEnd() { S.crank = 0; } });
  tools.thing({ pos: () => _p.copy(vaneG.position), r: 2.2, w: 0.5, on: () => S.step === 'vane', angle: 3.2, blow: (dt, pw, dir) => { S.antV += clamp(turnTo(S.ant, Math.atan2(dir.x, dir.z)) * 5, -3, 3) * dt * 3 * pw; S.antBlow = 0.25; } });
  P.use(LZ, 60, 26); // 丙：旧电梯
  const LF = { y: 0, v: 0, want: 0, t: 0, g: new THREE.Group() }, liftCol = K.solid([0, -0.2, LZ], [5, 0.4, 5], { moving: true }), lp = P.plate(0, 0, LZ, { r: 1.7, dyn: true });
  { const k = new Kit(mat); k.add(G.box(5, 0.3, 5, 0.06), M.iron, [0, -0.15, 0]); for (let i = 0; i < 6; i++) k.add(G.box(0.76, 0.06, 4.8, 0.02), M.wood, [-2.05 + i * 0.82, 0, 0]); for (const x of [-1, 1]) for (const z of [-1, 1]) k.add(G.cyl(0.07, 0.07, 1, 8), M.brass, [x * 2.4, 0.5, z * 2.4]); for (const x of [-1, 1]) k.add(G.cyl(0.05, 0.05, 4.8, 8), M.brass, [x * 2.4, 0.95, 0], [PI / 2, 0, 0]); k.build(LF.g); scene.add(LF.g); K.show(LF.g, P.nearZ(LZ, 80, 40));
    const b = bagZ(LZ, 80, 40); for (const x of [-1, 1]) for (const z of [-62.2, -66.8]) { b.add('iron', G.box(0.34, 21, 0.34, 0.04), [x * 2.95, 10.5, z]); for (let y = 1; y < 20; y += 2.6) b.add('iron', G.box(0.14, 0.14, 5, 0.03), [x * 2.95, y, LZ], [(y / 2.6 | 0) % 2 ? 0.5 : -0.5, 0, 0]); } b.add('iron', G.box(6.6, 0.5, 5.2, 0.06), [0, 21, LZ]).add('cu', G.cyl(0.9, 0.9, 0.4, 28), [0, 20.2, LZ], [0, 0, PI / 2]).add('rust', G.box(1.6, 1.2, 1.4, 0.1), [1.8, 20.2, LZ]).add('iron', G.cyl(0.05, 0.05, 6, 6), [0, 17.4, LZ]); flush(b); }
  const lw = P.wire([[2.95, 0.4, -62], [2.95, 20, -62], [1.8, 20.2, -63.6]], { r: 0.11 }), bent = P.bent(4.5, 7.6, LZ, { len: 3, side: 1, post: 0.5, on: () => S.step === 'lift' && LF.y > 5 });
  { const b = bagZ(LZ); b.add('iron', G.box(1.8, 0.24, 0.3, 0.04), [3.8, 7.1, LZ]).add('iron', G.box(1.6, 0.16, 0.2, 0.03), [3.8, 6.6, LZ], [0, 0, 0.6]); flush(b); }
  P.use(-84); // 丁：雨帘、汤勺、线圈
  const c1 = P.plate(0, 14, -79.5), cu1 = P.curtain(0, 14, -79.5, 5, 6.4, { on: () => !c1.done }), wc1 = P.wire([[1.9, 14.14, -79.5], [3.6, 14.14, -79.5], [3.6, 14.14, -85.2], [2.7, 14.14, -85.2], [2.7, 19.8, -85.2]]);
  const near2 = (z) => () => K.some((p) => p.pos.z < z), wetA = near2(-84), wetB = near2(-101); P.use(-97);
  const c2 = P.plate(-4.4, 14, -92.6), row2 = [-5.7, 0, 5.7].map((x) => P.curtain(x, 14, -97.4, 5.7, 6.4, { on: () => !k2.on && wetA() })); P.use(-116); const c3 = P.plate(5.2, 14, -112), row3 = [-5.7, 0, 5.7].map((x) => P.curtain(x, 14, -115, 5.7, 6.4, { on: () => !k3.on && wetB() })), row4 = [-4.3, 4.3].map((x) => P.curtain(x, 16, -121.6, 8.6, 6.4, { on: () => !k3.on && wetB() }));
  const coil = P.coil;
  const k2 = coil(5.6, 14, -101.5), k3 = coil(-6, 16, -123.6), br3 = P.bridge(0, 14, -104, 6.1, { dir: -1, w: 4 }), wk2 = P.wire([[4.6, 14.14, -101.5], [2.5, 14.14, -101.5], [2.5, 14.14, -103.2]]), wk3 = P.wire([[-5, 16.14, -123.6], [-2.7, 16.14, -124.8], [-2.7, 21.8, -124.8]]);
  // 屋顶上的烤炉摊：汤勺插在锅里
  const TB = V(-5.6, 14, -72.5), ladle = P.ladle(), ladleProp = P.ladle(); ladleProp.position.set(TB.x + 0.3, 15.5, TB.z); ladleProp.rotation.set(-1.9, 0.5, 0); scene.add(ladleProp);
  { const b = bagZ(TB.z); b.add('wood', G.box(2.6, 0.14, 1.4, 0.04), [TB.x, 14.95, TB.z]); for (const x of [-1, 1]) for (const z of [-1, 1]) b.add('beam', G.box(0.14, 0.9, 0.14, 0.02), [TB.x + x * 1.1, 14.45, TB.z + z * 0.5]); b.add('iron', G.lathe([[0, 0], [0.5, 0.02], [0.56, 0.5], [0.62, 0.52], [0.58, 0.56], [0.5, 0.5], [0.46, 0.08], [0, 0.06]], 26), [TB.x + 0.3, 15.02, TB.z]).add('clay', G.cyl(0.2, 0.16, 0.34, 14), [TB.x - 0.8, 15.2, TB.z + 0.2]); b.add('clothRed', new THREE.PlaneGeometry(4, 2.6), [TB.x, 17.2, TB.z], [-1.2, 0, 0]); for (const x of [-1.8, 1.8]) b.add('beam', G.cyl(0.06, 0.06, 3.4, 8), [TB.x + x, 15.7, TB.z + 0.9]); flush(b); K.solid([TB.x, 14.5, TB.z], [2.6, 1, 1.4]); }
  // 戊：五段屋脊
  const Yi = (i) => 16 + i * 2.4, Zi = (i) => -126.5 - i * 13.5, d = [[0, 0, 5], [0, 1, 5], [0, 2, 5], [0, 3, 5.4], [-5, 4, 5], [5, 4, 5], [0, 4, 9]].map(([x, i, z]) => (P.use(Zi(i) - 6), P.plate(x, Yi(i), Zi(i) - z, { dyn: i === 3 })));
  const rods = [0, 1, 2, 3].map((i) => (P.use(Zi(i) - 7), P.rod(i % 2 ? -3.6 : 3.6, Yi(i), Zi(i) - 7.6, 0.9))).concat([P.rod(-7, Yi(4), Zi(4) - 11, 1.1)]), cuD = P.curtain(0, Yi(1), Zi(1) - 5, 5, 6.4, { on: () => !d[1].done && S.step.startsWith('ridge') }), bentD = P.bent(-3.7, Yi(2) + 0.9, Zi(2) - 5, { len: 3, side: -1, post: 0.8, on: () => S.step === 'ridge2' });
  const tray = { g: d[3].g, x: 0, col: K.solid([0, Yi(3) - 0.2, Zi(3) - 5.4], [4.2, 0.4, 4.2], { moving: true }), m: new THREE.Group() }; { const k = new Kit(mat); k.add(G.box(4.2, 0.36, 4.2, 0.08), M.iron, [0, -0.2, 0]).add(G.box(4.3, 0.12, 0.2, 0.03), M.cu, [0, 0, 2.05]).add(G.box(4.3, 0.12, 0.2, 0.03), M.cu, [0, 0, -2.05]); for (const x of [-1, 1]) for (const z of [-1, 1]) k.add(G.cyl(0.04, 0.04, 9, 6), M.iron, [x * 2, 4.4, z * 2]); k.build(tray.m); scene.add(tray.m); K.show(tray.m, P.nearZ(Zi(3))); const b = bagZ(Zi(3)); for (const z of [-3.4, -7.4]) b.add('iron', G.cyl(0.12, 0.12, 13, 10), [0, Yi(3) + 8.9, Zi(3) + z], [0, 0, PI / 2]); for (const x of [-6.4, 6.4]) b.add('iron', G.box(0.36, 14, 0.36, 0.04), [x, Yi(3) + 2.2, Zi(3) - 5.4]).add('iron', G.box(0.36, 0.36, 5, 0.04), [x, Yi(3) + 8.9, Zi(3) - 5.4]); flush(b); }
  // 矮人：喊一声，他把金属鱼竿举起来
  const GN = V(6.4, 0, -4.5), gnome = new THREE.Group(), pole = new THREE.Group(); { if (game.assets.has('garden_gnome')) { const m = game.assets.make('garden_gnome'); const bx = new THREE.Box3().setFromObject(m), s = 1.7 / (bx.max.y - bx.min.y || 1); m.scale.multiplyScalar(s); gnome.add(m); } else { const k = new Kit(mat); k.add(G.cone(0.5, 1, 16), 'paintRed', [0, 1.4, 0]).add(G.sph(0.4, 16, 10), M.clay, [0, 0.8, 0]).add(G.cyl(0.4, 0.5, 0.7, 16), 'paintTeal', [0, 0.35, 0]); k.build(gnome); } const k = new Kit(mat); k.add(G.cyl(0.035, 0.05, 3.4, 8), M.cu, [0, 1.7, 0]).add(G.sph(0.1, 8, 6), M.cu, [0, 3.4, 0]); k.build(pole); pole.position.set(0.5, 0.5, 0.1); gnome.add(pole); gnome.position.copy(GN); gnome.rotation.y = -0.4; scene.add(gnome); K.show(gnome, P.nearZ(GN.z)); K.solid([GN.x, 0.8, GN.z], [0.9, 1.6, 0.9]); }
  // 司晨的影子，站在招牌顶上
  const crow = crowShape(new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.6, metalness: 0.4 })); crow.position.set(-12, 38.4, -208); crow.scale.setScalar(0.8); scene.add(crow); K.show(crow, (e) => e.z < -120);

  P.flush();
  // 铜纽扣
  for (const p of [[-7.8, 0.9, -19.5], [7.4, 4.9, -10], [-7.6, 0.9, -42.6], [7.6, 0.9, -57], [-7, 18.2, -84], [7.6, 14.9, -99], [6.8, Yi(4) + 0.9, Zi(4) - 11.6]]) game.collect({ pos: p });

  // ==================== 雷 ====================
  const ring = strikeRing(), beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.16, 46, 12, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0 }, uT: { value: 0 } }, vertexShader: 'varying vec2 vU; varying float vF; void main(){ vU=uv; vec3 n=normalize(normalMatrix*normal); vF=pow(abs(n.z),1.5); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 vU; varying float vF; uniform float uA,uT; void main(){ float s=.5+.5*sin(vU.y*70.+uT*40.); gl_FragColor=vec4(vec3(.25,.55,1.5)*uA*vF*(.35+.5*s*uA)*smoothstep(1.,.35,vU.y),1.); }' })); beam.renderOrder = 5; beam.visible = false; scene.add(ring, beam);
  const Z = { on: false, T: 5.4, t: 0, tick: 0, n: 0, target: null, lead: 2.4 }; S.Z = Z;
  const covered = (p) => bubu.alive && bubu.toolOn && !S.ladle && bubu.grounded && p.alive && Math.hypot(bubu.pos.x - p.pos.x, bubu.pos.z - p.pos.z) < 2 && Math.abs(bubu.pos.y - p.pos.y) < 1.3;
  const floor = (p) => (p.grounded || !p.lastG ? (p.lastG = p.pos.y) : p.lastG);
  const metals = []; // { on(), h(), top(), foot(), hit() }
  const metal = (o) => { metals.push(o); return o; };
  metal({ id: 'tie', on: () => tie.alive && !S.fuse, h: () => floor(tie) + 1.5, top: () => V(tie.pos.x, tie.pos.y + 1.5, tie.pos.z), foot: () => V(tie.pos.x, floor(tie), tie.pos.z), hit: hitTie });
  metal({ id: 'ladle', on: () => bubu.alive && S.ladle && S.up, h: () => floor(bubu) + 3.2, top: () => V(bubu.pos.x, bubu.pos.y + 3, bubu.pos.z), foot: () => V(bubu.pos.x, floor(bubu), bubu.pos.z), hit: hitLadle });
  metal({ id: 'rod', on: () => S.step === 'vane' || S.step === 'gap', h: () => S.rodY, top: () => V(RD.x, S.rodY, RD.z), foot: () => V(RD.x, 0, RD.z + 0), hit: hitRod });
  metal({ id: 'gnome', on: () => S.gnome > 0, h: () => 4, top: () => V(GN.x - 0.4, 4, GN.z), foot: () => GN.clone(), hit() { S.gnome = 0; S.gn = (S.gn ?? 0) + 1; S.spin = 2.2; sfx('timerRing', GN, 0.5, 1.6); FX('burst', V(GN.x, 1.6, GN.z), '#ffd27a', 24); FX('smoke', V(GN.x, 2, GN.z)); if (S.gn === 1) say('bubu', '他胡子都竖起来了！'); } });
  metal({ id: 'bent', on: () => S.step === 'lift' && LF.y > 5, h: () => bent.h, top: () => bent.tip(), foot: () => V(4.5, 7.6, LZ), hit() { bentHit(); } });
  metal({ id: 'bentD', on: () => S.step === 'ridge2', h: () => bentD.h, top: () => bentD.tip(), foot: () => V(-3.7, Yi(2), Zi(2) - 5), hit() { bentHit(); } });
  metal({ id: 'far', on: () => true, h: () => -99, top: () => V(farAt.x + 13, farAt.y - 1, farAt.z - 12), foot: () => V(farAt.x + 13, farAt.y - 4, farAt.z - 12), hit() {} }); const farAt = V();
  function bentHit() { if (S.bentTold !== S.step) { S.bentTold = S.step; say('tietie', '弯针比我高。我用风扇把它吹倒。'); } }
  function bolt(to, power = 1) { const a = V(to.x + (Math.random() - 0.5) * 12, to.y + 46, to.z - 6 - Math.random() * 8); FX('lightning', a, to); set.flash(power, a, to); sfx('thunder', to, 0.9); sfx('zap', to, 1); game.shake(0.45); boltL.position.copy(to); boltL.position.y += 4; boltL.position.z += 2; S.boltI = 620 * power; }
  const boltL = K.lamp({ type: 'point', pos: [0, 5, 0], color: '#9cc4ff', intensity: 0, distance: 46 });
  const arcs = (from, to) => FX('lightning', from, to);
  // 打在铁铁身上：有伞就顺着伞骨进铜板；没伞就麻一下
  function hitTie() {
    const L = P_plate(tie), cov = covered(tie), foot = V(tie.pos.x, floor(tie), tie.pos.z);
    if (!cov) { S.zaps++; K.buzz(260, 1); FX('sparks', tie.pos, V(0, 1, 0), 40); FX('smoke', V(tie.pos.x, tie.pos.y + 1.4, tie.pos.z)); sfx('steamHiss', tie.pos, 0.5); if (tie.hp > 1) tie.hurt(1); tie.vel.y = 7; S.fry = 1.1; if (S.zaps === 1) say('tietie', '我麻了。字面意义。'); else if (S.zaps === 3) say('bubu', '听到第三声之前，躲到我伞下！'); return; }
    const top = V(bubu.pos.x, bubu.pos.y + 2.3, bubu.pos.z); K.buzz(90); FX('shockwave', V(foot.x, foot.y + 0.1, foot.z), 3, '#9fd0ff'); for (let i = 0; i < 2; i++) { const a = Math.random() * TAU; arcs(top, V(foot.x + Math.cos(a) * 1.7, foot.y + 0.1, foot.z + Math.sin(a) * 1.7)); }
    if (!L) { FX('sparks', foot, V(0, 1, 0), 24); if (!S.offTold) { S.offTold = 1; say('tietie', '伞有效。但我没站在铜板上。'); } return; }
    if (L.wetBy && !L.wetBy.open) { FX('steam', foot, 1.4); sfx('steamHiss', foot, 0.9); if (!S.wetTold) { S.wetTold = 1; say('bubu', '水把电带跑了！先吹开！'); } return; }
    L.hit(); S.good = (S.good ?? 0) + 1; L.charge?.();
  }
  function hitRod() { rodPulse(); const o = OUT.findIndex((c) => Math.abs(turnTo(S.ant, c.a)) < 0.42); K.nudge(); wr.run(0.5, () => { vaneSpark(); if (o < 0) { sfx('steamHiss', vaneG.position, 0.6); if (!S.missTold) { S.missTold = 1; say('tietie', '箭头没碰到铜头。我再吹准一点。'); } return; } contactM[o].emissiveIntensity = 4; wo[o].run(undefined, () => { if (o === 2) { S.bell++; S.ring = 1.6; sfx('timerRing', bellPos, 0.6, 1.3); sfx('noteBell', bellPos, 0.9); if (S.bell === 1) { say('rooster', '谁？本尊不在家！放下纸就走！'); } } else { const b = o ? br2 : br1; if (!b.down) { b.set(true); wo[o].on = true; } } }); }); }
  const rodPulse = () => { FX('sparks', V(RD.x, 1.2, RD.z), null, 20); }, vaneSpark = () => FX('sparks', vaneG.position, null, 24);
  // 汤勺挨劈：站在铜板上直接通电；丁段后两关是把电“端”走
  function hitLadle() {
    const L = P_plate(bubu), foot = V(bubu.pos.x, floor(bubu), bubu.pos.z);
    if (!L) { S.zapB = (S.zapB ?? 0) + 1; K.buzz(240, 0); FX('sparks', bubu.pos, V(0, 1, 0), 34); if (bubu.hp > 1) bubu.hurt(1); bubu.vel.y = 6; S.fryB = 1; if (S.zapB === 1) say('bubu', '哇呀！得站到铜板上！'); return; }
    K.buzz(90); if (L.wetBy && !L.wetBy.open) { FX('steam', V(foot.x, foot.y + 1.6, foot.z), 1.8); sfx('steamHiss', foot, 1); if (!S.wet2) { S.wet2 = 1; say('bubu', '雨水把电冲走了！铁铁，吹开它！'); } return; }
    L.hit(); S.good = (S.good ?? 0) + 1; FX('shockwave', V(foot.x, foot.y + 0.1, foot.z), 3, '#9fd0ff');
    if (L.carry) { S.juice = S.juiceMax = L.carry; sfx('charge', bubu.pos); } else L.charge?.();
  }
  const plates = [a1, a2, lp, c1, c2, c3, ...d]; const P_plate = (p) => plates.find((L) => L.want && L.has(p)); c1.wetBy = cu1; d[1].wetBy = cuD; c2.carry = 9; c3.carry = 16;
  function strikes(dt, t) {
    const live = Z.on && !game.cut; if (!live) { ring.visible = beam.visible = false; Z.t = Math.min(Z.t, Z.T - Z.lead - 0.1); return; }
    // 离要用的铜板还远（正在赶路、跳空档）就先攒着，不在半空劈人
    { const who = S.ladle ? bubu : tie, L = plates.find((p) => p.want), R2 = S.step.startsWith('ridge') ? 6.5 : 13, near = S.step === 'vane' || (L && Math.hypot(L.pos.x - who.pos.x, L.pos.z - who.pos.z) < R2 && Math.abs(L.pos.y - who.pos.y) < 1.6) || S.gnome > 0; if (!near && !Z.tick) Z.t = Math.min(Z.t, Z.T - Z.lead - 0.2); }
    Z.t += dt; const left = Z.T - Z.t; let best = null, bh = -1e9; for (const m of metals) if (m.on()) { const h = m.h(); if (h > bh) { bh = h; best = m; } } Z.target = best.id;
    const k = clamp(1 - left / Z.lead, 0, 1), n = left > Z.lead ? 0 : Math.min(3, 1 + Math.floor((Z.lead - left) / (Z.lead / 3))); if (n !== Z.tick) { Z.tick = n; if (n) { const at = best.foot(); sfx('tick', at, 1, 0.8 + n * 0.22); sfx('noteBell', at, 0.35, 0.7 + n * 0.25); game.vibrate(best.id === 'ladle' ? 0 : 1, 20 + n * 14); if (n === 3) sfx('charge', at, 0.7, 1.4); } }
    const f = best.foot(), top = best.top(), show = n > 0; ring.visible = beam.visible = show; if (show) { ring.position.set(f.x, f.y + 0.1, f.z); const u = ring.userData.u; u.uK.value = k; u.uN.value = n; u.uA.value = damp(u.uA.value, 1, 9, dt); u.uC.value.copy(best.id === 'tie' && covered(tie) || best.id === 'ladle' && P_plate(bubu) ? OKC : ARC); beam.position.set(top.x, top.y + 23, top.z); beam.material.uniforms.uA.value = 0.25 + k * k * 1.1; beam.material.uniforms.uT.value = t % 100; if (k > 0.5 && Math.random() < dt * 16) FX('sparks', top, null, 2); } else ring.userData.u.uA.value = 0;
    if (left <= 0) { Z.t = 0; Z.n++; Z.tick = 0; bolt(top, 1); best.hit(); Z.last = best.id; Z.after?.(best.id); }
  }
  const OKC = new THREE.Color(1.5, 1.25, 0.45);

  // ==================== 灯 ====================
  const LP = players.map(() => K.lamp({ type: 'point', pos: [0, 3, 3], color: '#dfeaff', intensity: 34, distance: 15 })), LW = K.lamp({ type: 'point', pos: [6, 4, -10], color: '#ffb468', intensity: 60, distance: 22 }), LB = K.lamp({ type: 'point', pos: [0, 1.2, 0], color: '#5fa8ff', intensity: 0, distance: 14 }), LS = K.lamp({ type: 'point', pos: [0, 33, -196], color: '#ffa850', intensity: 0, distance: 90 });
  const rain = fx.rain?.({ center: V(0, 4, 0), size: [30, 16, 34], amount: 0.75, wind: [3, 1] }); K.onFinish = () => rain?.stop?.();

  // ==================== 汤勺当工具 ====================
  const umbDef = tools.defs[0], ladDef = { label: '举汤勺', model: ladle, pose: 'aim', hideLine: true, onPress(p) { sfx('swing', p.pos, 0.6, 1.3); }, onHold(p) { S.up = true; p.slow = S.juice > 0 ? 1 : 0.7; }, onRelease(p) { S.up = false; p.slow = 1; } };
  function giveLadle(on) { if (S.ladle === on) return; S.ladle = on; S.up = false; S.juice = 0; bubu.pose(null); bubu.slow = 1; game.tool(0, on ? ladDef : umbDef); ladleProp.visible = !on && S.lit === 0; if (on) { sfx('collect', bubu.pos); FX('burst', bubu.pos, '#cfe6ff', 16); } }
  function carry(dt, t) {
    ladle.hot.emissiveIntensity = damp(ladle.hot.emissiveIntensity, S.juice > 0 ? 1.4 + Math.sin(t * 30) * 0.6 : Z.tick && S.up ? Z.tick * 0.3 : 0, 10, dt); if (S.juice <= 0) return;
    const before = Math.ceil(S.juice); S.juice -= dt; if (Math.ceil(S.juice) !== before && S.juice < 4) { sfx('tick', bubu.pos, 0.8, 1.5); game.vibrate(0, 30); } if (Math.random() < dt * 12) FX('sparks', V(bubu.pos.x, bubu.pos.y + (S.up ? 2.8 : 1.2), bubu.pos.z), null, 3);
    const lose = (why) => { S.juice = 0; FX('steam', V(bubu.pos.x, bubu.pos.y + 1.8, bubu.pos.z), 1.6); sfx('steamHiss', bubu.pos, 0.9); K.buzz(140, 0); S.lost = (S.lost ?? 0) + 1; if (S.lost === 1) say('bubu', why ? '淋湿了，电漏光啦！再来！' : '慢了，电跑光啦！'); };
    if (!bubu.alive) return lose(); for (const c of [...row2, ...row3, ...row4]) if (c.over(bubu) && !c.open) return lose(true); if (S.juice <= 0) return lose();
    const k = S.step === 'carry1' ? k2 : S.step === 'carry2' ? k3 : null; if (k && !k.on && Math.hypot(bubu.pos.x - k.pos.x, bubu.pos.z - k.pos.z) < 3) { k.on = true; S.juice = 0; arcs(V(bubu.pos.x, bubu.pos.y + 2, bubu.pos.z), k.pos); sfx('zap', k.pos, 1); sfx('win', k.pos, 0.4); FX('burst', k.pos, '#a8d8ff', 30); game.shake(0.3); K.buzz(120); }
  }

  // ==================== 流程 ====================
  function* guide(cond, tell) { let cur = ''; while (!cond()) { const s = tell(); if (s && s !== cur) { cur = s; game.objective(s); } yield; } }
  const want = (...L) => plates.forEach((p) => { p.want = L.includes(p); }), past = (z) => K.both((p) => p.pos.z < z && p.grounded), rhythm = (T, lead) => { Z.T = T; Z.lead = lead; Z.t = Math.min(Z.t, 0.6); };
  // 雷沿着点亮的针一路跑过去
  function chain(n) { for (let i = 1; i < n; i++) K.after(0.12 * i, () => { arcs(rods[i - 1].top, rods[i].top); sfx('zap', rods[i].top, 0.35, 1 + i * 0.12); }); K.after(0.12 * n + 0.1, () => { if (n) arcs(rods[n - 1].top, V((n - 2.5) * 7, 33, -205)); }); }
  function* flow(from) {
    const at = (n) => from <= n;
    if (at(0)) {
      yield* K.cine([
        { from: [9, 9, 12], to: [7, 7.5, 9], look: [-2, 5, -16], lookTo: [-1, 4, -22], time: 3.2, onStart: () => { Z.on = false; K.after(0.8, () => { bolt(V(-7, 3.6, -13.5), 1); FX('sparks', V(-7, 4, -13.5), null, 30); }); }, say: ['bubu', '哇！雷劈在烟囱尖上了！'] },
        { from: [-3.4, 1.6, 1], to: [-2.6, 1.5, 1.6], look: [1, 1, 5], lookTo: [1.2, 1.1, 5], time: 3.6, onStart: () => { players.forEach((p, i) => { p.teleport([i ? 1.3 : -0.8, 0.05, 5]); p.yaw = PI; }); }, say: [['tietie', '雷专打最高的金属。最高的……是我。']] },
      ]);
      Z.on = true; rhythm(6.2, 2.7); Z.t = 0; want(a1);
      K.step('plate1', '铁铁：站上铜板　布布：靠近他，第三声前按住“纸伞”', [['bubu', '响三声就打雷！你站铜板，我撑伞！'], ['tietie', '你撑伞，雷就从我身边绕进铜线。']]); K.after(0.8, () => say('bubu', '纸伞不导电！躲到我伞下面来！'));
      a1.charge = () => { if (a1.done) return; a1.done = true; a1.want = false; w1.on = true; w1.run(1.1, () => g1.light(0)); }; a2.charge = () => { if (a2.done) return; a2.done = true; a2.want = false; w2.on = true; w2.run(0.8, () => g1.light(1)); };
      yield* K.until(() => a1.done); say('tietie', '通电了。我是一根合格的导线。'); want(a2); K.step('plate2', '还差一盏灯：去右边那块铜板，再来一次', [['bubu', '那边还有一块铜板，快！'], ['tietie', '亮圈在谁脚下，雷就打谁。']]);
      yield* K.until(() => a2.done); K.step('gate1', '门开了，一起过去', [['bubu', '走，进门！']]); yield* K.until(() => past(-28)); K.reach(1);
    }
    if (at(1)) {
      want(); g1.set(true); rhythm(6.4, 2.7); tCrank.enabled = true; K.step('vane', '布布：第三声前按住摇把　铁铁：把箭头吹向一个铜头', [['tietie', '我站到对面吹，箭头就转过去。'], ['bubu', '第三声前我摇起避雷针，雷就不劈你！']]); say('bubu', '这根避雷针能摇起来！比你高！'); say('tietie', '终于有东西比我高。请摇。');
      yield* guide(() => (br1.down && br2.down && br1.a < 0.05 && br2.a < 0.05) || past(-52.5), () => (!br1.down && !br2.down ? '布布：第三声前按住摇把　铁铁：把箭头吹向一个铜头' : !br1.down ? '还差一截桥：铁铁把箭头吹向左边的铜头' : '还差一截桥：铁铁把箭头吹向右边的铜头'));
      tCrank.enabled = false; K.step('gap', '吊桥通了，一起过去', [['bubu', '过桥，过桥！']]); yield* K.until(() => past(-53)); K.reach(2);
    }
    if (at(2)) {
      want(lp); br1.set(true, br1.a > 0.05 && from === 2); br2.set(true, br2.a > 0.05 && from === 2); g1.set(true); rhythm(5.6, 2.4); S.charge = 0; LF.want = 0;
      K.step('lift', '铁铁：站到电梯的铜板上　布布：给他撑伞', [['tietie', '一次电升半层。请连续两次。'], ['bubu', '弯针比你高，雷就跑偏了。吹倒它！']]); say('bubu', '电梯！没电。你站中间去。');
      lp.charge = () => { if (S.powered) return; S.charge++; lw.run(0.7, () => { sfx('gear', LF.g.position); if (LF.y < 5) { LF.want = 7; LF.t = 17.5; if (S.charge === 1) say('tietie', '半层。弯针比我高，请等我吹倒它。'); } else { LF.want = 14; S.powered = true; lw.on = true; sfx('gateClang', LF.g.position); } }); };
      yield* guide(() => K.both((p) => p.pos.y > 13.6 && p.grounded && p.pos.z < -66.8), () => (S.powered ? (LF.y > 13.5 ? '到顶了，往前走' : LF.y < 1 ? '电梯有电了：站上去就会升' : '抓稳！') : LF.y > 3 && K.some((p) => p.pos.y < 3) ? '等电梯降下来，两个人一起站上去' : LF.y > 5 ? '铁铁：按住“风扇”吹倒弯针　布布：同时给他撑伞' : '铁铁：站到电梯的铜板上　布布：给他撑伞'));
      K.reach(3); sfx('zap', tie.pos); FX('smoke', V(tie.pos.x, tie.pos.y + 1.5, tie.pos.z)); FX('sparks', tie.pos, null, 20);
    }
    if (at(3)) {
      S.fuse = true; want(c1); rhythm(5.6, 2.4); K.step('ladle', '布布：去左边的锅里拿汤勺', [['bubu', '锅里那把长勺子，铁的！'], ['tietie', '我的保险丝烧了，雷不认我了。换你。']]); say('tietie', '保险丝烧断了。雷不认识我了。'); say('bubu', '那换我来当最高的！……用什么呢？');
      yield* K.until(() => bubu.alive && Math.hypot(bubu.pos.x - TB.x, bubu.pos.z - TB.z) < 2.7 && bubu.pos.y > 13); giveLadle(true); say('bubu', '汤勺！比你高半个头！');
      K.step('soup', '布布：上铜板按住“举汤勺”　铁铁：用“风扇”吹雨帘', [['tietie', '雨水会把电冲走。我来吹开。'], ['bubu', '第三声的时候，雨帘得是开的！']]); c1.charge = () => { if (c1.done) return; c1.done = true; c1.want = false; wc1.on = true; wc1.run(0.8, () => g2.light(0)); };
      yield* K.until(() => c1.done); say('tietie', '汤勺性能良好。请勿再用它喝汤。'); K.step('gate2', '门开了，一起过去', [['bubu', '走！']]); yield* K.until(() => past(-87.5));
      respawnAt(3, 14, -89); want(c2); k2.want = true; K.step('carry1', '布布：举勺接雷，带电跑到线圈旁　铁铁：先吹开雨帘', [['bubu', '你先去把雨帘吹开，我接了电就冲！'], ['tietie', '走我吹开的那一道。碰到水就漏电。']]);
      yield* guide(() => k2.on, () => (S.juice > 0 ? '布布：快跑！穿过吹开的雨帘，跑到亮着的线圈旁' : '布布：站上铜板举勺接雷　铁铁：在雨帘前吹开一道')); wk2.on = true; k2.want = false; wk2.run(0.4, () => br3.set(true)); say('tietie', '外卖送电，准时到达。'); want(c3); k3.want = true;
      K.step('cross3', '桥放下来了，一起过去', [['bubu', '过桥！']]); yield* K.until(() => past(-110.2) || k3.on);
      respawnAt(3, 14, -112); K.step('carry2', '布布：再接一勺雷，雨帘有两道　铁铁：一道道吹开', [['tietie', '我吹开第一道，等你过了再去第二道。'], ['bubu', '别走散！你在前，我在后！']]);
      yield* guide(() => k3.on, () => (S.juice > 0 ? '布布：快！穿过两道雨帘，跑到上面的线圈旁' : '布布：站上右边铜板举勺接雷　铁铁：守着第一道雨帘')); k3.want = false; wk3.on = true; wk3.run(0.5, () => g3.light(0)); want(); yield* K.wait(0.6); S.fuse = false; giveLadle(false); ladleProp.visible = false; FX('burst', tie.pos, '#8fe0ff', 20); say('bubu', '勺柄里有根保险丝！装给你！'); say('tietie', '我又是最高的了。谢谢。大概。');
      K.step('gate3', '门开了，上屋脊：前面是一排避雷针', [['bubu', '一起进门！']]); yield* K.until(() => past(-126.8)); K.reach(4);
    }
    // 高潮：五段屋脊
    audio.intensity?.(0.8); if (from >= 4) { S.fuse = false; giveLadle(false); ladleProp.visible = false; } g3.set(true); rhythm(4.4, 2.1); if (from <= 4) SIGN.set(0);
    const ridge = [['ridge0', '站上铜板，撑伞，点亮避雷针和招牌'], ['ridge1', '铁铁：在铜板上往上吹开雨帘　布布：给他撑伞'], ['ridge2', '铁铁：吹倒旁边的弯针　布布：给他撑伞'], ['ridge3', '跳上摇晃的铜板，两个人都站稳，撑伞']], hint = [[['bubu', '一根一根点亮，招牌就亮了！']], [['tietie', '我一边吹，你一边撑伞。同时按住。']], [['tietie', '弯针比我高，吹倒它雷才打我。']], [['bubu', '站中间！伞别松手！']]];
    if (from <= 4) say('bubu', '你看！那是咱们工坊的招牌！'); if (from <= 4) K.after(2.6, () => say('tietie', '五个字，五道雷。不要停。'));
    for (let i = from >= 5 ? 3 : 0; i < 4; i++) { K.step(ridge[i][0], ridge[i][1], hint[i]); want(d[i]); d[i].charge = () => { if (d[i].done) return; d[i].done = true; d[i].want = false; rods[i].on = true; if (i < 3) respawnAt(4, Yi(i), Zi(i) - 2.4); S.lit = i + 1; arcs(V(tie.pos.x, tie.pos.y + 1, tie.pos.z), rods[i].top); chain(i + 1); K.after(0.12 * (i + 1) + 0.25, () => SIGN.light(i)); }; yield* K.until(() => d[i].done); if (i === 2) { K.step('hop', '往上跳，去下一根', [['bubu', '踩着台子跳过去！']]); yield* K.until(() => past(Zi(2) - 13.2) || K.both((p) => p.pos.y > Yi(3) - 0.4)); K.reach(5); } }
    // 最后一段：三块铜板接连亮，跟着跑
    K.step('ridge4', '最后一段：哪块铜板亮，就一起跑到哪块', [['bubu', '看亮的那块！跑过去再撑伞！'], ['tietie', '伞下面走得慢。先跑，再撑。']]); rhythm(3.8, 2.1); say('bubu', '最后一个！雷越来越快了！'); audio.intensity?.(1); yield* K.until(() => K.some((p) => p.pos.y > Yi(4) - 0.4)); Z.t = 0;
    for (let i = 0; i < 3; i++) { const L = d[4 + i]; want(L); L.charge = () => { if (L.done) return; L.done = true; L.want = false; arcs(V(tie.pos.x, tie.pos.y + 1, tie.pos.z), rods[4].top); chain(5); game.shake(0.3 + i * 0.15); sfx('lever', L.pos, 1, 1 + i * 0.2); }; yield* K.until(() => L.done); }
    want(); Z.on = false; rods[4].on = true; S.lit = 5; game.objective(''); yield* K.wait(0.4);
    yield* K.end([
      { from: [0, Yi(4) + 3.4, Zi(4) + 5], to: [0, Yi(4) + 4.4, Zi(4) + 1.5], look: [0, 34, -206], lookTo: [0, 36, -206], time: 3.4, onStart: () => { players.forEach((p, i) => { p.teleport([i ? 1.1 : -1.1, Yi(4) + 0.05, Zi(4) - 9]); p.yaw = PI; }); bubu.pose('celebrate'); chain(5); K.after(0.5, () => { bolt(V(0, 41, -205), 1.2); SIGN.light(4); LS.intensity = 0; S.big = 1; sfx('win', V(0, 34, -200), 0.8); }); K.after(1.5, () => sfx('roosterCrow', crow.position, 0.8)); }, say: ['bubu', '亮啦——！整条街都看得见！'] },
      { from: [-3.6, Yi(4) + 1.9, Zi(4) - 14.5], to: [-3, Yi(4) + 1.8, Zi(4) - 14], look: [0.4, Yi(4) + 1, Zi(4) - 9], time: 2.6, onStart: () => { players.forEach((p) => { p.yaw = 0; }); }, say: [['tietie', '箭头指着天线。请跟着箭头走。']] },
    ]);
  }

  // ==================== 每帧 ====================
  const cams = players.map(() => game.cameraHint({ pos: [0, 0, 0], radius: 3, yaw: PI, pitch: 0.07, dist: 9.4 })); // 上屋脊以后抬一点头，招牌一直在前面
  K.level = (dt, t) => {
    cams.forEach((c, i) => { c.pos.copy(players[i].pos); c.enabled = players[i].pos.z < -126.5; c.pitch = lerp(0.07, -0.02, clamp((-160 - players[i].pos.z) / 20, 0, 1)); });
    P.update(dt, t); strikes(dt, t); if (S.ladle) carry(dt, t);
    // 伞举过头顶、勺举过头顶
    const over = bubu.toolOn && bubu.grounded && bubu.alive; if (over !== S.over) { S.over = over; bubu.pose(over ? 'glide' : null); } if (S.ladle && over) bubu.aim = null;
    S.fry = Math.max(0, (S.fry ?? 0) - dt); S.fryB = Math.max(0, (S.fryB ?? 0) - dt); if (S.fry > 0 && Math.random() < dt * 20) FX('sparks', V(tie.pos.x, tie.pos.y + 1, tie.pos.z), null, 2); if (S.fryB > 0 && Math.random() < dt * 14) FX('smoke', V(bubu.pos.x, bubu.pos.y + 1.4, bubu.pos.z));
    // 升降针
    S.rodY = clamp(S.rodY + (S.crank && S.step === 'vane' ? 5.2 : -4.2) * dt, 1.1, 6.8); rodG.position.y = S.rodY; if (S.crank) { crankG.rotation.z -= dt * 9; if (S.rodY < 6.7 && Math.random() < dt * 9) sfx('crank', RD, 0.5); } else if (S.rodY > 1.15) crankG.rotation.z += dt * 7;
    // 风向标：吹到哪停到哪，靠近铜头会轻轻吸住
    S.antBlow = (S.antBlow ?? 0) - dt; if (S.antBlow <= 0) for (const o of OUT) { const q = turnTo(S.ant, o.a); if (Math.abs(q) < 0.5) S.antV += q * 9 * dt; } S.antV *= Math.exp(-dt * (S.antBlow > 0 ? 1.2 : 3)); S.ant += S.antV * dt; vaneG.rotation.y = S.ant; OUT.forEach((o, i) => (contactM[i].emissiveIntensity = damp(contactM[i].emissiveIntensity, Math.abs(turnTo(S.ant, o.a)) < 0.42 ? 1.3 : 0.05, 6, dt)));
    S.ring = Math.max(0, (S.ring ?? 0) - dt); bellG.rotation.z = Math.sin(t * 60) * 0.06 * S.ring; pole.rotation.z = damp(pole.rotation.z, S.gnome ? 0.1 : -1.35, 8, dt); S.gnome = Math.max(0, S.gnome - dt); S.spin = Math.max(0, (S.spin ?? 0) - dt); gnome.rotation.y += S.spin * dt * 14; gnome.position.y = Math.abs(Math.sin(S.spin * 9)) * 0.35 * Math.min(1, S.spin);
    // 电梯
    { const on = players.filter((p) => p.alive && p.ground === liftCol).length; if (S.powered) { if (K.some((p) => p.pos.y < 6 && p.pos.z < -52 && p.alive) && LF.y > 13.5 && !on) LF.want = 0; if (on && (LF.wait = (LF.wait ?? 0) + dt) > 0.7) LF.want = 14; if (!on) LF.wait = 0; } else if (LF.want > 0 && (LF.t = Math.min(LF.t - dt, K.some((p) => p.pos.y < 3 && LF.y > 4) ? 3 : 99)) < 0) { LF.want = 0; sfx('steamHiss', LF.g.position, 0.6); }
      const dy = LF.want - LF.y, v = clamp(dy * 3, S.powered ? -4.5 : -2.2, 3.4); LF.v = damp(LF.v, v, 5, dt); LF.y = clamp(LF.y + LF.v * dt, 0, 14); if (Math.abs(dy) < 0.02) { LF.y = LF.want; LF.v = 0; } LF.g.position.set(0, LF.y, LZ); lp.g.position.y = LF.y + 0.02; liftCol.setPose([0, LF.y - 0.2, LZ]); }
    // 晃来晃去的铜板
    { const Y = Yi(3), x = S.step === 'ridge3' || S.step === 'hop' ? Math.sin(t * 0.75) * 1.35 : 0; tray.x = damp(tray.x, x, 3, dt); tray.m.position.set(tray.x, Y, Zi(3) - 5.4); d[3].g.position.x = tray.x; tray.col.setPose([tray.x, Y - 0.2, Zi(3) - 5.4]); }
    crow.rotation.z = Math.sin(t * 1.3) * 0.02;
    // 灯
    boltL.intensity = S.boltI = damp(S.boltI ?? 0, 0, 7, dt); LP.forEach((l, i) => { const p = players[i]; l.position.set(p.pos.x + 1.2, p.pos.y + 3, p.pos.z + 3.4); }); const zc = (bubu.pos.z + tie.pos.z) / 2, near = [[7.4, 3.4, -10, 70], [7.4, 3, -31.4, 90], [0, 3, -56, 40], [-5.6, 16.4, -72.5, 90], [5, 17, -97, 50], [0, 19, -122, 50]].reduce((a, q) => (Math.abs(q[2] - zc) < Math.abs(a[2] - zc) ? q : a)); LW.position.set(near[0], near[1], near[2]); LW.intensity = damp(LW.intensity, zc < -128 ? 0 : near[3], 4, dt);
    const L = plates.find((p) => p.want); if (L) LB.position.set(L.pos.x, L.pos.y + 1, L.pos.z); LB.intensity = damp(LB.intensity, L ? 26 + 14 * Math.sin(t * 5) : 0, 6, dt); LS.intensity = damp(LS.intensity, S.lit * 420 + (S.big ? 2600 : 0), 4, dt);
    const c = K.viewCenter(); if (rain) { const e = game.cut?.camera.position; rain.center.set(e ? e.x * 0.5 : 0, (e ? e.y : c.y) + 3, (e ? e.z : c.z) - 5); } farAt.set(c.x, c.y, c.z); if (Math.random() < dt / 16 && !game.cut) set.flash(0.4);
  };
  game.on('shout', (p) => { if (Math.hypot(p.pos.x - GN.x, p.pos.z - GN.z) < 4.2 && p.pos.y < 3 && !S.gnome) { S.gnome = 7.5; sfx('jump', GN, 0.7, 0.6); FX('dust', GN, 0.6); } });

  // ==================== 跳转 ====================
  function restore(i) {
    respawnAt(3, 14, -70); respawnAt(4, 16, -121.5); giveLadle(false); Object.assign(S, { fuse: i === 3, powered: i > 2, charge: 0, crank: 0, juice: 0, up: false, lit: i >= 5 ? 3 : 0, big: 0, over: false, gnome: 0, slip: 0 }); Z.on = true; Z.t = 0; ladleProp.visible = i < 4;
    plates.forEach((p, n) => { p.want = false; p.done = i >= 5 && n < 9 && n > 5 || (i > 0 && n < 2); }); g1.set(i > 0); g2.set(i > 3); g3.set(i > 3); br1.set(i > 1, true); br2.set(i > 1, true); br3.set(i > 3, true); k2.on = k3.on = i > 3; k2.want = k3.want = false; tCrank.enabled = false; S.rodY = 1.1; S.ant = PI * 0.99; S.antV = 0;
    LF.y = LF.want = i > 2 ? 14 : 0; LF.v = 0; w1.on = w2.on = i > 0; wo[0].on = wo[1].on = i > 1; lw.on = i > 2; wc1.on = wk2.on = wk3.on = i > 3; rods.forEach((r, n) => (r.on = i >= 5 && n < 3)); SIGN.set(i >= 5 ? 3 : 0);
  }
  game.x6b = { goto: K.goto, S, K, Z, plates, gates: [g1, g2, g3], bridges: [br1, br2, br3], lift: LF, rows: [row2, row3, row4], cu1, cuD, bent, bentD, k2, k3, d, tray, covered, solve: { gate1: () => { a1.charge?.(); a2.charge?.(); }, bridge: () => { br1.set(true); br2.set(true); }, lift: () => { S.powered = true; LF.want = 14; }, soup: () => c1.charge?.(), carry1: () => (k2.on = true), carry2: () => (k3.on = true) } };
  K.play(flow, restore);
}

export default {
  id: 'x6b', index: 6, title: '避雷针', subtitle: '雷专打最高的那个', music: 'x6',
  assets: ['garden_gnome'],
  build,
};
