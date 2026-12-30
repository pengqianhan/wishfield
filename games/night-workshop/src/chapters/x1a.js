// 第一章加长 A《零件抽屉》。朝 -Z 看着柜子往上爬，柜面阶梯式后退，每面抽屉墙顶上是一个露台，掉下去只落回露台。
// ── 尺寸（1 单位 = 5 厘米）：5 列 × 列宽 4.4，行高 2.4，抽屉顶面 = 行底 + 2.1，拉出 3.4 ──
// 桌面 y0    z +13→-6     台灯（空灯座）、前台铃                                      CP0
// A 墙 z-6   y0→7.2       3 行。铁铁拉抽屉，布布爬；头顶挡路的推回去；布布拔木闩       → CP1 露台一 y7.2
// B 墙 z-16  y7.2→19.2    5 行。红把手会自己滑回；滚珠；布布拔绳头，木隔板倒下成走廊 y14.4 CP2；图钉、弹簧 → CP3 露台二 y19.2
// C 墙 z-26  y19.2→31.2   5 行。反转：布布钻进背后夹层推抽屉，铁铁爬；没推出去的抽屉尾巴是布布的台阶 → CP4 柜顶 y31.2
// B 墙后半：布布弹上去；铁铁太重弹不动 → 坐吊篮，布布钩住绳子往后走把他拽上来，铁铁边升边推开头顶的抽屉
// 高潮：两人合抬灯泡，柜子前倾，抽屉一格格弹出来又掉下去，斜着往下冲；中途露台二 CP5；一次掉超过 5.2 灯泡会碎
import { THREE, V, PI, clamp, lerp, damp, smooth, rnd, reseed, rbox, cyl, lathe, tube, ball, NIGHT, kit, pencil, book, note, spool, inst } from './x1a-kit.js';
import { createFlow } from './x-kit.js';
import { CW, RH, TOP, OUT, colX, WALLS, BACK, HALF, LEN, LENC, LABELS, labelMaterial, drawerGeos, contentGeos, lampBody, makeBulb, buildShell } from './x1a-cabinet.js';

const CATS = [24.0, 28.8], HATCH = [5, 9, -33.3, -36.3], COR = 14.4;

export default {
  id: 'x1a', index: 1, title: '零件抽屉', subtitle: '灯泡在最上层，抽屉就是楼梯', music: 'x1',
  assets: ['Lantern_01', 'small_oil_can_01', 'screwdriver', 'can_rusted', 'russian_food_cans_01', 'cardboard_box_01', 'alarm_clock_01'],

  build(game) {
    reseed(17);
    const { scene, world, stage, fx, audio, players } = game, [bubu, tietie] = players;
    const flow = createFlow(game), K = kit(game), M = K.M;
    const sfx = (n, pos, o = {}) => audio.sfx(n, { pos, ...o }), say = (w, t, s) => game.say(w, t, s);
    stage.setMood({ ...NIGHT, dof: { focusRange: 9, strength: 0.7 } });
    game.setPath([[0, 0, 14], [0, 0, -14], [0, 0, -50]]);

    // ═════ 柜子整体会前倾：所有碰撞体登记在 rig 里，按 cab 的矩阵摆 ═════
    const cab = new THREE.Group(); cab.matrixAutoUpdate = false; scene.add(cab);
    const cabQ = new THREE.Quaternion(), PIVOT = V(0, 0, -6), _m = new THREE.Matrix4(), _rq = new THREE.Quaternion(), _p = V(), _q = V();
    let tilt = 0; const rig = [];
    const toW = (v) => v.applyMatrix4(cab.matrix), local = (p, out) => out.copy(p).applyMatrix4(inv), inv = new THREE.Matrix4();
    const onCab = (pos, size, o) => { const c = K.solid(pos, size, o); rig.push({ c, p: V(...pos), q: o?.rot ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...o.rot)) : null }); return c; };
    function setTilt(a) {
      tilt = a; cabQ.setFromAxisAngle(V(1, 0, 0), a);
      cab.matrix.makeTranslation(PIVOT.x, PIVOT.y, PIVOT.z).multiply(_m.makeRotationFromQuaternion(cabQ)).multiply(_m.makeTranslation(-PIVOT.x, -PIVOT.y, -PIVOT.z)); cab.matrixWorldNeedsUpdate = true; inv.copy(cab.matrix).invert();
      for (const r of rig) r.c.setPose(toW(_p.copy(r.p)), r.q ? _rq.copy(cabQ).multiply(r.q) : cabQ);
      for (const d of list) if (d.col) pose(d);
    }

    // ═════ 桌面 ═════
    const D0 = K.bag(); K.desk(D0, 0, 13, -5.6, -14, 14); K.litter(D0.group, 0, -13, 13, 11, -4, 10, 3);
    const SOCKET = lampBody(D0, M('paintTeal')); K.drum([-10.6, 0.4, 3.4], 2.5, 0.8, { s: 'metal' });
    book(D0.at([10.2, 0, 7.6], [0, -0.2, 0]), 4.6, 0.8, 3.2, 'leather'); K.solid([10.2, 0.4, 7.6], [4.6, 0.8, 3.2], { rot: [0, -0.2, 0], s: 'paper' });
    note(D0, [-3.4, 0.01, 4.6], 0.15, '灯泡在\n零件柜\n最上层', '#f3d77a', 2.4); pencil(D0.at([2.6, 0, 6.8], [0, 0.5, 0]), 3.6, 0.09, 'paintRed'); K.ring(D0, 7, 0, -1.6); K.ring(D0, -8, 0, 8.6, 2);
    game.prop('small_oil_can_01', { pos: [-12, 0, -2.6], rot: [0, 1.9, 0], collider: 'box' }).mesh.traverse((m) => { m.castShadow = false; }); game.prop('screwdriver', { pos: [8.4, 0, 3.6], rot: [PI / 2, 0, 0.7], collider: 'none' });
    { // 前台铃：没用，但很响
      const g = D0.at([6.2, 0, 1.2]); g.add('steelDark', cyl(0.95, 0.16, 32), [0, 0.08, 0]).add('brass', lathe([[0.82, 0.2], [0.84, 0.3], [0.7, 0.62], [0.36, 0.86], [0, 0.92]], 36)).add('steel', cyl(0.1, 0.22, 14), [0, 1.0, 0]).add('steel', cyl(0.16, 0.06, 16), [0, 1.12, 0]);
    }
    let dings = 0; const bell = K.drum([6.2, 0.5, 1.2], 0.85, 1.0, { s: 'metal' }); bell.bounce = 10.5;
    game.add({ update() { for (const p of players) { const on = p.alive && Math.hypot(p.pos.x - 6.2, p.pos.z - 1.2) < 1.2 && p.pos.y > 0.9 && p.pos.y < 1.5 && p.vel.y > 8; if (on && !p.dinged) { sfx('noteBell', bell.pos, { pitch: 1 + (dings % 8) * 0.125 }); fx.burst(V(6.2, 1.3, 1.2), '#ffe2a0', 8); if (++dings === 6) say('clock', '别按了。前台三年没人了。', 2.4); } p.dinged = on; } } });
    K.workshop({ z0: 60, z1: -190, wallX: -27, pegs: [-4, -62], windows: [[52, 38, -150, -0.35, 1.3], [120, 34, -20, -PI / 2, 1.3]], furniture: true });
    D0.flush();

    // ═════ 柜体 ═════
    buildShell(K, cab, { cats: CATS, hatch: HATCH });
    onCab([0, -3.9, -22], [HALF * 2, 22.2, 32], { s: 'metal' });                                    // A 段以下（顶 7.2）
    onCab([0, 13.2, -27], [HALF * 2, 12, 22], { s: 'metal' });                                       // B 段（顶 19.2）
    onCab([0, 24.9, -28], [HALF * 2, 11.4, 4], { s: 'metal' });                                      // C 段前框
    { const [a, b, c, d] = HATCH, y = 30.9; onCab([0, y, (-26 + c) / 2], [HALF * 2, 0.6, -26 - c]); onCab([0, y, (d + BACK) / 2], [HALF * 2, 0.6, d - BACK]); onCab([(a - HALF) / 2, y, (c + d) / 2], [a + HALF, 0.6, c - d]); onCab([(b + HALF) / 2, y, (c + d) / 2], [HALF - b, 0.6, c - d]); }
    for (const w of WALLS) onCab([0, w.y + w.rows * RH - 0.354, w.z], [HALF * 2, 0.5, 0.5], { rot: [PI / 4, 0, 0], noCam: true });   // 台沿的小斜面：最上一格走着就能上露台
    onCab([0, 25, BACK - 0.5], [HALF * 2, 12, 1], { noCam: true }); for (const e of [-1, 1]) onCab([e * (HALF + 0.5), 25, -34], [1, 12, 8], { noCam: true });
    for (const y of CATS) onCab([0, y - 0.1, -34.8], [HALF * 2, 0.2, 2.4], { noCam: true, oneWay: true });
    onCab([7, CATS[1] + 0.26, -34.8], [3.2, 0.52, 2.2], { noCam: true, s: 'paper' });                // 天窗下的垫脚书
    onCab([-13.3, -2.7, -13.5], [3.8, 24.6, 3.1]); onCab([-13.3, -1.5, -10.4], [3.8, 27, 3.1]);

    // ═════ 抽屉 ═════
    // key = 墙行列；type: free 停在哪算哪，red 过一会儿自己滑回去
    const ACT = {
      '001': { label: '螺母', content: 'nut' }, '021': { label: '纽扣', content: 'button', out: 1 }, '012': { label: '棉花', content: 'cotton' }, '023': { label: '垫圈', content: 'washer', bar: 1 }, '000': { label: '别打开', content: 'card', clown: 1 },
      104: { label: '螺丝', content: 'screw', type: 'red' }, 113: { label: '毛毡边', content: 'felt', type: 'red' }, 122: { label: '滚珠', content: 'bearing' }, 131: { label: '图钉', content: 'tack' }, 133: { label: '弹簧', content: 'spring' }, 143: { label: '螺母', content: 'nut', out: 1 },
      204: { label: '右边的', content: 'cotton' }, 213: { label: '备用眼睛', content: 'button' }, 222: { label: '说明书', content: 'card' }, 231: { label: '更没用的', content: 'felt' }, 240: { label: '左边的', content: 'cotton' }, 233: { label: '齿轮', content: 'washer', out: 1 },
      134: { label: '旧钥匙', content: 'screw', out: 1 }, 144: { label: '发条', content: 'nut', out: 1 }, 100: { path: 1 }, 211: { path: 1 }, 244: { path: 1, label: '橡皮筋' }, 140: { path: 1, label: '发条', content: 'screw' }, 104.5: {},
    };
    const list = [], at = {}, types = ['nut', 'screw', 'washer', 'cotton', 'button', 'felt', 'card'];
    for (const w of WALLS) for (let r = 0; r < w.rows; r++) for (let c = 0; c < 5; c++) {
      if (w.id === 2 && r === 0 && c === 0) continue;                                                // 缺一格：布布的入口
      const k = `${w.id}${r}${c}`, a = ACT[k], d = { k, w, r, c, x: colX(c), y: w.y + r * RH, z: w.z, len: w.id === 2 ? LENC : LEN, act: !!a && !a.path, type: a?.type ?? 'free', bar: !!a?.bar, clown: !!a?.clown, e: a?.out ? OUT : 0, want: a?.out ? OUT : 0, t: 0, i: list.length, content: a?.content ?? types[Math.floor(rnd(0, 7))], label: LABELS.indexOf(a?.label ?? LABELS[Math.floor(rnd(15, 32))]), off: V(), tumble: 0, wob: 0, back: w.id === 2 && !!a && !a.path };
      list.push(d); at[k] = d;
    }
    const PATH = ['244', '233', '222', '211', null, '140', '131', '122', '113', '104', null, '023', '012', '001'];   // 高潮的下楼路线；null 是露台
    const G = drawerGeos(), CG = contentGeos(M), n = list.length, zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const IM = (geo, mat, cnt, cast) => { const m = new THREE.InstancedMesh(geo, mat, cnt); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; cab.add(m); return m; };
    const iFront = IM(G.frontG, M('paint', { color: '#ffffff' }), n, true), iBody = IM(G.body, M('woodLight'), n, true), iPull = IM(G.pull, M('brass'), n, false);
    const labelM = labelMaterial(), cell = (g, ids) => g.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(ids.flatMap((i) => [i % 4, i >> 2])), 2));
    cell(G.label, list.map((d) => d.label)); const iLabel = IM(G.label, labelM, n, false);
    const backs = list.filter((d) => d.w.id === 2); backs.forEach((d, i) => { d.bi = i; });
    const iCapTop = IM(G.capTop, M('woodLight'), backs.length, true), iCapBack = IM(G.capBack, M('steelDark'), backs.length, false), iCapRing = IM(G.capRing, M('brass'), backs.length, false);
    const bl = G.label.clone(); bl.rotateY(PI); cell(bl, backs.map((d) => d.label)); const iBackLabel = IM(bl, labelM, backs.length, false);
    const col = new THREE.Color(), tint = (d) => iFront.setColorAt(d.i, col.set(d.act && d.w.id < 2 ? (d.type === 'red' ? '#c8402a' : '#8fd0ac') : d.w.id === 2 && d.act ? '#e0a45c' : ['#3f7257', '#386a50', '#457a5e'][d.i % 3]));
    list.forEach(tint);
    for (const d of backs) iCapBack.setColorAt(d.bi, col.set(d.act ? '#ffd9a0' : '#8a8f96'));
    const iCont = {}; for (const t in CG) { const own = list.filter((d) => d.content === t); own.forEach((d, i) => { d.ci = i; }); iCont[t] = IM(CG[t].geo, CG[t].mat, Math.max(1, own.length), t === 'spring'); iCont[t].count = 0; }
    list.forEach((d) => { if (d.act || PATH.includes(d.k) || d.clown) { d.col = world.addBox({ pos: [0, -99, 0], size: [4.05, 2.0, d.len], moving: true, data: { surface: 'metal', d } }); if (d.content === 'spring') d.col.bounce = 14.5; } });

    const _e = new THREE.Euler(), _Q = new THREE.Quaternion(), ONE = V(1, 1, 1), SZ = V();
    function pose(d) { // 碰撞跟着抽屉走
      d.col.enabled = !d.tumble && (d.e > 0.06 || d.back);
      d.col.setPose(toW(_p.set(d.x + d.wob, d.y + TOP - 1, d.z + d.e - d.len / 2 + 0.15)), cabQ);
    }
    function draw(d) {
      const z = d.z + d.e + d.off.z; _p.set(d.x + d.wob + d.off.x, d.y + d.off.y, z); _Q.setFromEuler(_e.set(d.tumble * 1.3, 0, d.tumble * 0.4 * (d.c - 2)));
      _m.compose(_p, _Q, ONE); iFront.setMatrixAt(d.i, _m); iPull.setMatrixAt(d.i, _m); iLabel.setMatrixAt(d.i, _m);
      d.open = d.e > 0.12 || d.tumble > 0; (d.m ??= new THREE.Matrix4()).copy(_m); if (d.open || d.back) (d.mb ??= new THREE.Matrix4()).compose(_p, _Q, SZ.set(1, 1, d.len / LEN));
      if (d.bi !== undefined) { if (d.back || d.tumble) _p.z -= d.len; else _p.z = -30.08; _m.compose(_p, _Q, ONE); iCapBack.setMatrixAt(d.bi, _m); iBackLabel.setMatrixAt(d.bi, _m); iCapTop.setMatrixAt(d.bi, d.back ? _m : zero); iCapRing.setMatrixAt(d.bi, d.act ? _m : zero); }
    }
    const flush = () => { // 关着的抽屉看不见肚子和内容，不送进显卡
      let nb = 0; const nc = {}; for (const d of list) { if ((d.open && (S.run === 'off' || d.e > 0.25)) || d.back) iBody.setMatrixAt(nb++, d.mb); if (d.open && (S.run === 'off' || d.e > 1.4)) { const c = iCont[d.content], i = nc[d.content] ?? 0; c.setMatrixAt(i, d.m); nc[d.content] = i + 1; } }
      iBody.castShadow = iFront.castShadow = S.run === 'off'; iBody.count = nb; for (const t in iCont) { iCont[t].count = nc[t] ?? 0; iCont[t].visible = iCont[t].count > 0; iCont[t].instanceMatrix.needsUpdate = true; }
      for (const m of [iFront, iPull, iLabel, iBody, iCapBack, iCapTop, iCapRing, iBackLabel]) m.instanceMatrix.needsUpdate = true;
    };
    const front = (d) => toW(V(d.x, d.y + 1, d.z + d.e + 0.4));
    function slide(d, want, quiet) {
      if (d.want === want) return; d.want = want; d.t = 0; if (quiet) return;
      sfx(want ? 'drawerOpen' : 'drawerShut', front(d), { pitch: 0.92 + (d.i % 5) * 0.04 }); fx.dust(front(d), 1);
    }
    const snap = (k, out, o = {}) => { const d = at[k]; d.want = d.e = out ? OUT : 0; Object.assign(d, o); draw(d); if (d.col) pose(d); };
    const standing = (d) => players.some((p) => p.alive && p.ground === d.col);

    // ═════ 状态 ═════
    const S = { phase: 'intro', bar: false, peg: false, plank: 0, grill: false, crawl: null, inside: false, lift: 0, got: false, clown: false, done: false, run: 'off', seg: 0 };
    const both = flow.both, on = (p, y) => p.alive && p.grounded && Math.abs(p.pos.y - y) < 0.6;

    // ── 木闩（A 墙）：两个铁鼻子上横着一根木条 ──
    const barG = new THREE.Group(); cab.add(barG); barG.position.set(colX(3), 6.05, -5.52);
    { const b = K.bag(barG); b.add('woodLight', rbox(4.9, 0.55, 0.3, 0.1, 2), [0, 0, 0]).add('paintRed', rbox(0.5, 0.58, 0.33, 0.08), [-1.9, 0, 0]).add('paintRed', rbox(0.5, 0.58, 0.33, 0.08), [1.9, 0, 0]).add('brass', cyl(0.2, 0.16, 16), [0, 0, 0.18], [PI / 2, 0, 0]); b.flush(); }
    const tBar = game.target({ by: 'needle', kind: 'tap', pos: () => barG.position, range: 9, label: '拔木闩', canUse: (p) => !S.bar && p.pos.y > 3.6 && p.pos.y < 8,
      onStart() { pullBar(); say('bubu', '木闩拔了！这格能拉了！', 2); } });
    function pullBar(quiet) {
      if (S.bar) return; S.bar = true; at['023'].bar = false; tBar.enabled = false; if (quiet) { barG.visible = false; return; }
      sfx('threadTight', barG.position); flow.tween(0.9, (k) => { barG.position.set(colX(3) - k * 7, 6.05 + 3 * k - 12 * k * k, -5.5 + k * 5); barG.rotation.set(k * 5, k * 2, k * 7); if (k === 1) barG.visible = false; });
    }

    // ── 木隔板（B 墙）：立在左边，绳头一拔就倒下，变成高走廊 ──
    const plankG = new THREE.Group(); cab.add(plankG); plankG.position.set(-11.9, COR, -7.5);
    { const b = K.bag(plankG); b.at([10.6, -0.15, 0]).add('woodLight', rbox(21.2, 0.3, 2.4, 0.06), [0, 0, 0], [0, 0, 0], 1, 0.2, true); for (const x of [0.6, 7, 14, 20.6]) b.add('steelDark', rbox(0.5, 0.36, 2.5, 0.05), [x, -0.15, 0]); for (const e of [-1, 1]) b.add('paintRed', rbox(21, 0.06, 0.12, 0.02), [10.6, 0.02, e * 1.0]); b.add('steelDark', cyl(0.24, 2.7, 16), [0, -0.15, 0], [PI / 2, 0, 0]); b.flush(); }
    const plankCol = onCab([-1.3, COR - 0.15, -7.5], [21.2, 0.3, 2.4], { noCam: true }); plankCol.enabled = false;
    const PEG = V(-10.2, 15.6, -15.2), pegG = new THREE.Group(); cab.add(pegG); pegG.position.copy(PEG);
    { const b = K.bag(pegG); b.add('cork', cyl(0.42, 0.9, 18, 0.5), [0, 0, 0], [PI / 2, 0, 0]).add('paintRed', cyl(0.52, 0.1, 20), [0, 0, 0.46], [PI / 2, 0, 0]).add('brass', new THREE.TorusGeometry(0.24, 0.06, 8, 20), [0, -0.1, 0.62]); b.flush(); }
    const pegLine = fx.thread(); plankG.rotation.z = PI / 2 + 0.03;
    const tPeg = game.target({ by: 'needle', kind: 'tap', pos: PEG, range: 13, label: '拔绳头', canUse: (p) => !S.peg && p.pos.y > 13.2 && p.pos.y < 19, onStart() { dropPlank(); } });
    function dropPlank(quiet) {
      if (S.peg) return; S.peg = true; tPeg.enabled = false; pegLine.visible = false;
      for (const k of ['104', '113', '122']) { const d = at[k]; d.type = 'free'; d.locked = true; slide(d, OUT, true); }                                              // 爬过的路留着：掉下去可以自己再上来
      if (quiet) { plankG.rotation.z = 0; plankCol.enabled = true; S.plank = 1; pegG.visible = false; return; }
      sfx('threadTight', PEG); flow.tween(0.6, (k) => { pegG.position.set(PEG.x + k * 3, PEG.y + 2 * k - 9 * k * k, PEG.z + k * 6); pegG.rotation.x = k * 9; if (k === 1) pegG.visible = false; });
      flow.tween(1.25, (k) => { const q = k < 0.78 ? Math.pow(k / 0.78, 2.4) : 1 - Math.sin((k - 0.78) / 0.22 * PI) * 0.03; plankG.rotation.z = (PI / 2 + 0.03) * (1 - q); if (k === 1) {
        plankG.rotation.z = 0; plankCol.enabled = true; plankCol.setPose(toW(V(-1.3, COR - 0.15, -7.5)), cabQ); S.plank = 1; const e = V(8.6, COR, -7.5); sfx('clang', e, { pitch: 0.7 }); game.shake(0.4, e); fx.dust(e, 3); fx.dust(V(0, COR, -7.5), 2);
        for (const p of players) if (p.alive && Math.abs(p.pos.z + 7.5) < 1.6 && p.pos.y > COR - 1.4 && p.pos.y < COR) p.teleport([p.pos.x, COR + 0.05, p.pos.z]);
      } });
      flow.reach(2);
    }

    // ── 吊篮（B 墙右边）：布布钩住绳子往后走，铁铁坐在里面往上升 ──
    const BX = colX(4), BZ = -12.2, BLOW = 12.2, basket = { y: BLOW, v: 0, crane: null }, basketG = new THREE.Group(); cab.add(basketG); basketG.position.set(BX, BLOW, BZ);
    { const b = K.bag(basketG); b.add('woodLight', rbox(3.5, 0.24, 3.2, 0.06), [0, -0.12, 0], [0, 0, 0], 1, 0.25, true).add('steelDark', rbox(3.6, 0.12, 0.14, 0.03), [0, 0.04, 1.6]).add('steelDark', rbox(3.6, 0.12, 0.14, 0.03), [0, 0.04, -1.6]); for (const e of [-1, 1]) { b.add('steelDark', rbox(0.14, 0.5, 3.3, 0.04), [e * 1.76, 0.1, 0]); b.add('steel', tube([[e * 1.7, 0, 1.2], [e * 1.72, 1.9, 0.2], [e * 0.9, 2.6, 0]], 0.05, 20, 6)).add('steel', tube([[e * 1.7, 0, -1.2], [e * 1.72, 1.9, -0.2], [e * 0.9, 2.6, 0]], 0.05, 20, 6)); } b.add('steel', cyl(0.06, 1.9, 8), [0, 2.6, 0], [0, 0, PI / 2]).add('brass', new THREE.TorusGeometry(0.2, 0.05, 8, 18), [0, 2.8, 0]); b.flush();
      const crane = new THREE.Group(); cab.add(crane); basket.crane = crane; const c = K.bag(crane); c.at([BX, 19.2, 0]).add('wood', rbox(0.4, 4.4, 0.4, 0.06), [1.9, 2.2, -16.7]).add('wood', rbox(0.4, 4.4, 0.4, 0.06), [-1.9, 2.2, -16.7]).add('wood', rbox(4.4, 0.4, 0.44, 0.06), [0, 4.4, -16.7]).add('wood', rbox(0.34, 0.34, 5.2, 0.06), [0, 4.5, -14.4]).add('brass', new THREE.TorusGeometry(0.34, 0.1, 8, 24), [0, 4.1, BZ], [0, PI / 2, 0]).add('brass', new THREE.TorusGeometry(0.34, 0.1, 8, 24), [0, 4.1, -16.7], [0, PI / 2, 0]); c.flush(); }
    const basketCol = world.addBox({ pos: [BX, BLOW - 0.12, BZ], size: [3.5, 0.24, 3.2], moving: true, oneWay: true, data: { surface: 'wood', noCam: true } });
    const ropeA = fx.thread(), ropeB = fx.thread(), RING = V(BX, 20.7, -17.3), ringG = new THREE.Group(); cab.add(ringG); { const b = K.bag(ringG); b.add('brass', new THREE.TorusGeometry(0.3, 0.07, 8, 22), [0, 0, 0]).add('paintRed', cyl(0.12, 0.5, 12), [0, 0.5, 0]); b.flush(); }
    const inBasket = () => tietie.alive && tietie.ground === basketCol;
    const tRope = game.target({ by: 'needle', kind: 'hold', pos: () => RING, range: 9.5, label: '按住：拽吊篮', canUse: (p) => S.run === 'off' && game.checkpointIndex === 2 && p.pos.y > 18.8 && p.pos.y < 21, onStart() { sfx('threadTight', RING); } });
    function rideBasket(dt, t) {
      const holding = bubu.active === tRope; let goal = BLOW; if (holding) goal = BLOW + clamp((Math.hypot(bubu.pos.x - RING.x, bubu.pos.z - RING.z) - 1.6) * 1.12, 0, 7.05);
      // 头顶的抽屉没推回去就卡住
      let cap = 19.25; for (const k of ['134', '144']) { const d = at[k]; if (d.e > 0.5 && d.y > basket.y - 0.4) cap = Math.min(cap, d.y - 1.32); }
      const jam = holding && goal > cap + 0.4; if (jam && !S.jam) { S.jam = true; sfx('clang', basketG.position); } if (!jam) S.jam = false;
      const v = clamp((Math.min(goal, cap) - basket.y) * 5, -2.4, 3.2); basket.v = damp(basket.v, v, 9, dt); basket.y += basket.v * dt; S.basket = basket.y;
      const bz = BZ - smooth((basket.y - 16.6) / 2.4) * 2.15; basketG.position.set(BX, basket.y, bz); basketG.rotation.z = Math.sin(t * 2.4) * 0.02 + (jam ? Math.sin(t * 30) * 0.02 : 0); basketCol.setPose(_p.set(BX, basket.y - 0.12, bz));
      if (holding && Math.abs(basket.v) > 0.5 && (S.crk = (S.crk ?? 0) - dt) < 0) { S.crk = 0.34; sfx('crank', RING, { volume: 0.5 }); }
      if (game.checkpointIndex > 2 && basket.crane.visible) { basket.up = (basket.up ?? 0) + dt; basket.crane.position.y = smooth((basket.up - 0.6) / 1.4) * 9; if (basket.up > 2) basket.crane.visible = ringG.visible = ropeA.visible = ropeB.visible = false; } // 用完了，吊臂收上去，不挡镜头
      if (!basket.crane.visible) return;
      ringG.position.copy(RING); ringG.position.y += basket.crane.position.y; ringG.rotation.z = Math.sin(t * 3) * 0.1; ropeA.set(_p.set(BX, basket.y + 2.95, bz), _q.set(BX, 23.0 + basket.crane.position.y, BZ), 0); ropeB.set(_p.set(BX, 23.0 + basket.crane.position.y, -16.7), _q.copy(RING).setY(21.2 + basket.crane.position.y), holding ? 0 : 0.15);
    }

    // ── 夹层入口（C 墙缺的那一格）──
    const HOLE = V(colX(0), 20.35, -26), grillG = new THREE.Group(); cab.add(grillG); grillG.position.copy(HOLE);
    { const b = K.bag(cab); const black = new THREE.MeshBasicMaterial({ color: '#05070a' }); b.add(black, new THREE.PlaneGeometry(4.1, 2.1), [HOLE.x, HOLE.y, -25.94], [0, 0, 0], 1, 0); b.add('steelDark', rbox(4.3, 0.14, 0.2, 0.04), [HOLE.x, 21.45, -25.9]); b.add(new THREE.MeshBasicMaterial({ color: '#3c5a86' }), new THREE.PlaneGeometry(4.0, 2.1), [HOLE.x, HOLE.y, -30.12], [0, PI, 0], 1, 0); b.flush(false);
      const g = K.bag(grillG); for (let i = 0; i < 9; i++) g.add('steelDark', cyl(0.05, 2.1, 8), [-1.9 + i * 0.475, 0, 0.12]); for (let i = 0; i < 5; i++) g.add('steelDark', cyl(0.05, 4.1, 8), [0, -0.96 + i * 0.48, 0.16], [0, 0, PI / 2]); g.add('steelDark', rbox(4.3, 0.16, 0.16, 0.04), [0, 1.02, 0.14]).add('steelDark', rbox(4.3, 0.16, 0.16, 0.04), [0, -1.02, 0.14]); g.flush(); }
    const tGrill = game.target({ by: 'magnet', kind: 'tap', pos: () => _q.copy(HOLE).setZ(-25.7), range: 20, label: '扯掉铁网', canUse: (p) => !S.grill && p.pos.y > 18.6 && p.pos.y < 24 && p.pos.z > -26, onStart() { openHole(); say('tietie', '洞口归你。我肩膀太方。', 2); } });
    function openHole(quiet) {
      if (S.grill) return; S.grill = true; tGrill.enabled = false; if (quiet) { grillG.visible = false; return; }
      sfx('clang', HOLE); fx.sparks(V(HOLE.x, HOLE.y, -25.5), null, 16); flow.tween(0.8, (k) => { grillG.position.set(HOLE.x + k * 1.5, HOLE.y - 1.05 * k * k + Math.sin(k * PI) * 0.8, -26 + k * 3.6); grillG.rotation.x = -k * PI / 2; });
    }
    const crawl = (from, to) => { S.crawl = { t: 0, from, to }; sfx('dash', HOLE, { volume: 0.7 }); };
    const nearHole = (p) => Math.abs(p.pos.x - HOLE.x) < 4.5;
    game.target({ by: 'needle', kind: 'tap', pos: () => _q.set(HOLE.x, 20.2, -25.8), range: 7, label: '钻进去', canUse: (p) => S.grill && !S.crawl && S.run === 'off' && p.pos.y > 18.6 && p.pos.y < 21.5 && p.pos.z > -26 && nearHole(p), onStart() { crawl(-25.4, -31.4); } });
    game.target({ by: 'needle', kind: 'tap', pos: () => _q.set(HOLE.x, 20.2, -30.4), range: 5, label: '钻出去', canUse: (p) => !S.crawl && S.run === 'off' && p.pos.y > 18.6 && p.pos.y < 21 && p.pos.z < -30 && nearHole(p) && !pickN, onStart() { crawl(-30.6, -24.6); } });
    const crawlRide = (p) => { const c = S.crawl; if (!c) { p.rider = null; return; } const k = smooth(c.t / 0.9); p.pos.set(HOLE.x, 19.22 + Math.abs(Math.sin(k * 16)) * 0.08, lerp(c.from, c.to, k)); p.yaw = c.to < c.from ? PI : 0; };

    // ═════ 选抽屉：站哪一列管哪一列，高度跟着爬的人 ═════
    let pickM = null, pickN = null; const refY = [0, 0];
    const onDrawer = (p) => p.ground?.data.d || (!p.grounded && p.onD);
    function choose(wall, op, climber, reach) {
      const top = wall.y + wall.rows * RH, ref = climber.alive && refY[climber.id] < top - 0.4 && refY[climber.id] > wall.y - 1 ? refY[climber.id] : refY[op.id] < top - 0.4 ? Math.max(wall.y, wall.id === 2 ? wall.y : refY[op.id]) : wall.y, want = ref + 2.3;
      let best = null, bs = Infinity;
      for (const d of list) {
        if (d.w !== wall || !d.act || d.locked || d.bar || standing(d)) continue;
        const dx = Math.abs(op.pos.x - d.x), dy = d.y + 1.1 - op.pos.y; if (dx > 3.2 || dy < reach[0] || dy > reach[1]) continue;
        const s = Math.max(0, dx - CW / 2) * 20 + Math.abs(d.y + TOP - want) - (d.y > ref ? 0.01 : 0); if (s < bs) { bs = s; best = d; }
      }
      const up = best?.want && at[`${wall.id}${best.r + 1}${best.c}`]; if (up?.act && up.want && !up.locked && !standing(up) && up.y + 1.1 - op.pos.y < reach[1]) return up;   // 紧挨着头顶的那格也开着：先管它
      return best;
    }
    const tMag = game.target({ by: 'magnet', kind: 'tap', pos: () => (pickM ? toW(_q.set(pickM.x, pickM.y + 0.9, pickM.z + pickM.e + 0.35)) : _q.set(0, -99, 0)), range: 19, label: '拉出来', canUse: () => !!pickM, onStart(p) { toggle(pickM, p); } });
    const tNee = game.target({ by: 'needle', kind: 'tap', pos: () => (pickN ? toW(_q.set(pickN.x, pickN.y + 0.7, pickN.z + pickN.e - pickN.len - 0.2)) : _q.set(0, -99, 0)), range: 15, label: '推出去', canUse: () => !!pickN, onStart(p) { toggle(pickN, p); } });
    function toggle(d, p) {
      if (!d) return; slide(d, d.want > 0 ? 0 : OUT); game.vibrate(p.id, 25); game.shake(0.08, front(d));
      if (d.clown && d.want && !S.clown) popClown();
    }
    // 选中的抽屉发亮：两个人都看得见
    const hiM = new THREE.MeshStandardMaterial({ color: '#2a1a08', emissive: '#ffb04a', emissiveIntensity: 2.4, roughness: 0.4 });
    const hiGeo = (() => { const s = new THREE.Shape(); s.moveTo(-2.12, -1.12); s.lineTo(2.12, -1.12); s.lineTo(2.12, 1.12); s.lineTo(-2.12, 1.12); s.closePath(); const h = new THREE.Path(); h.moveTo(-2.0, -1.0); h.lineTo(-2.0, 1.0); h.lineTo(2.0, 1.0); h.lineTo(2.0, -1.0); h.closePath(); s.holes.push(h); return new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false }); })();
    const hiA = new THREE.Mesh(hiGeo, hiM), hiB = new THREE.Mesh(hiGeo, hiM); cab.add(hiA, hiB);

    // ── "别打开"：弹簧小丑 ──
    const clownG = new THREE.Group(); cab.add(clownG); clownG.position.set(colX(0), 1.9, -4.2); clownG.scale.set(1, 0.02, 1); clownG.visible = false;
    { const b = K.bag(clownG), h = []; for (let i = 0; i <= 110; i++) { const a = i / 110 * PI * 14; h.push([Math.cos(a) * 0.42, i / 110 * 1.7, Math.sin(a) * 0.42]); }
      b.add('steel', tube(h, 0.06, 160, 6)).add(M('felt', { color: '#f6e6cf' }), ball(0.62, 24, 16), [0, 2.2, 0]).add('paintRed', ball(0.17, 14, 10), [0, 2.2, 0.62]).add(M('felt', { color: '#e8503a' }), new THREE.ConeGeometry(0.5, 1.1, 20), [0, 3.1, 0]).add(M('felt', { color: '#ffcf4a' }), ball(0.16, 12, 8), [0, 3.7, 0]);
      for (const e of [-1, 1]) b.add('rubber', ball(0.09, 10, 8), [e * 0.24, 2.34, 0.55]).add(M('felt', { color: '#ff9a3c' }), ball(0.26, 14, 10), [e * 0.6, 2.36, 0]); b.add('paintRed', new THREE.TorusGeometry(0.26, 0.05, 6, 16, PI), [0, 2.08, 0.55], [0.2, 0, PI]); b.flush(); }
    function popClown() {
      S.clown = true; clownG.visible = true; const p = V(colX(0), 4, -3); sfx('launch', p, { pitch: 1.3 }); sfx('bubblePop', p, { pitch: 0.6 }); fx.confetti(p); game.shake(0.3, p); clownBtn = 0;
      flow.tween(1.6, (k) => { const s = 1 - Math.exp(-6 * k) * Math.cos(k * 26); clownG.scale.y = Math.max(0.02, s); clownG.rotation.z = Math.sin(k * 20) * 0.3 * (1 - k); });
      say('tietie', '标签上写了，“别打开”。', 2); say('bubu', '那写给谁看的！', 1.6);
    }
    let clownBtn = -1;

    // ═════ 纽扣 7 枚：跟着柜子走 ═════
    const btn = (pos) => { const k = scene.children.length; game.collect({ pos, kind: 'button' }); return scene.children[k] ?? null; };
    btn([12.2, 0.8, 10.4]); const cb = btn([-8.8, 0.8, 0.6]);
    for (const p of [[10.2, 8.0, -14.8], [8.0, 15.2, -7.5], [9.8, 20, -36.8], [-10, 24.8, -34.8], [10, 32, -36.8]]) { const m = btn(p); if (m) cab.add(m); }

    // ═════ 检查点 ═════
    const cp = (pos, spawns, killY) => game.checkpoint({ pos, radius: 0, spawns, killY });
    cp([0, 0, 3], [[-1.6, 0.05, 5], [1.6, 0.05, 5]], -6);
    cp([0, 7.2, -9], [[-1.4, 7.25, -8.4], [1.4, 7.25, -8.4]], 3.5);
    cp([-8, COR, -7.5], [[-6.5, COR + 0.05, -7.5], [-9, COR + 0.05, -7.5]], 3.5);
    cp([0, 19.2, -19], [[-4.4, 19.25, -19], [-1.4, 19.25, -19]], 15);
    cp([0, 31.2, -29], [[-1.4, 31.25, -29], [1.4, 31.25, -29]], 27);
    cp([-6, 19.2, -20], [[-7, 19.25, -20], [-4.4, 19.25, -20]], -8);
    const RUNSPAWN = [[[5.2, 31.3, -28.6], [8.4, 31.3, -28.6]], [[-9, 19.3, -20.5], [-6.4, 19.3, -20.5]]];

    // ═════ 灯泡 ═════
    const bulb = makeBulb(M), BULB0 = V(-0.4, 31.75, -32.2); bulb.group.position.copy(BULB0); scene.add(bulb.group);
    { const b = K.bag(cab), k = b.at([BULB0.x, 31.2, BULB0.z]); for (const [x, z, w, d] of [[0, 1.3, 2.8, 0.12], [0, -1.3, 2.8, 0.12], [1.35, 0, 0.12, 2.6], [-1.35, 0, 0.12, 2.6]]) k.add('cardboard', rbox(w, 0.95, d, 0.03), [x, 0.48, z]); for (let i = 0; i < 14; i++) k.add(M('felt', { color: '#f3ede0' }), ball(1, 10, 7), [rnd(-1, 1), 0.42, rnd(-0.95, 0.95)], [0, 0, 0], [0.5, 0.26, 0.5]); b.flush(); onCab([BULB0.x, 31.6, BULB0.z], [2.8, 0.8, 2.7], { s: 'paper' }); }
    const canLift = (p) => S.run === 'off' && !S.got && p.pos.y > 30.6 && flow.both((q) => q.pos.y > 30.6);
    const tLift = ['needle', 'magnet'].map((by, i) => game.target({ by, kind: 'hold', pos: () => _q.copy(bulb.group.position).setY(bulb.group.position.y + (i ? 0.3 : 1.6)), range: 8, label: i ? '按住：托灯头' : '按住：吊住灯泡', canUse: canLift, onStart() { sfx(i ? 'magnetOn' : 'threadTight', bulb.group.position, { volume: 0.6 }); } }));

    // ═════ 灯 ═════
    const fill = stage.addLight({ type: 'point', pos: [0, 8, 3], color: '#ffb468', intensity: 190, distance: 34 });
    const fillB = stage.addLight({ type: 'point', pos: [0, 26, -36.4], color: '#ff9f4a', intensity: 95, distance: 20 });
    const bulbL = stage.addLight({ type: 'point', pos: BULB0.toArray(), color: '#ffc27a', intensity: 26, distance: 14 });
    const topL = stage.addLight({ type: 'spot', pos: [6, 48, -20], color: '#cfe0ff', intensity: 900, distance: 40, target: [0, 31, -32], angle: 0.42 });
    cab.add(topL, topL.target);
    const lant = game.prop('Lantern_01', { pos: [-3.4, 19.2, -36.9], rot: [0, 0.4, 0], scale: 0.62, collider: 'none' }); cab.add(lant.mesh); lant.mesh.traverse((m) => { m.castShadow = false; }); game.add({ update() { lant.mesh.visible = !!game.cut || bubu.pos.z < -29; } });
    for (const [name, pos, rot, scale] of [['can_rusted', [-9.8, 7.2, -8.2], [0, 1, 0], 0.62], ['russian_food_cans_01', [10, 19.2, -22.6], [0, -0.5, 0], 0.8], ['alarm_clock_01', [3, 31.2, -37], [0, 0.2, 0], 0.62]]) { const r = game.prop(name, { pos, rot, scale, collider: 'none' }); cab.add(r.mesh); r.mesh.traverse((m) => { m.castShadow = false; }); }
    for (const [y, z] of [[5, 2], [13, -9], [25, -20], [36, -31]]) fx.motes({ center: V(0, y, z), size: V(24, 10, 12), count: 70, color: '#bfd0ff' }); fx.motes({ center: V(0, 25, -34), size: V(20, 10, 7), count: 60, color: '#ffc890' });

    // ═════ 滚珠瀑布 ═════
    const NB = 150, balls = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 9, 6), CG.bearing.mat, NB), bs = []; balls.castShadow = false; balls.frustumCulled = false; balls.visible = false; cab.add(balls);
    const floorAt = (z) => (z > -6 ? 0 : z > -16 ? 7.2 : z > -26 ? 19.2 : 31.2);
    const dropBall = (b, any) => { b.r = rnd(0.16, 0.34); b.x = rnd(-10.5, 10.5); b.z = any ? rnd(-37, 6) : rnd(-37, -30); b.y = floorAt(b.z) + rnd(0.4, 4); b.vz = rnd(2, 6); b.vx = rnd(-1.4, 1.4); b.vy = 0; };
    for (let i = 0; i < NB; i++) { const b = {}; dropBall(b, true); bs.push(b); }

    // ═════ 高潮：抽屉楼梯 ═════
    const steps = PATH.map((k) => (k ? { d: at[k], st: 'hid', t: 0, gone: 0 } : null));
    const seg0 = steps.slice(0, 4), seg1 = steps.slice(5).filter(Boolean), GATE_M = steps[5], GATE_N = steps[11];
    const ch = { t: 0, yank: false, cut: false, lastY: [0, 0], moved: false }; let wind = null;
    const ahead = (v, p) => { v.z = Math.min(v.z, p.pos.z - 1.2); return v; }; // 人站在露台边上时，目标正好在脚下偏后，会被当成“镜头背后”：往前挪一点才瞄得到
    const tYank = game.target({ by: 'magnet', kind: 'tap', pos: () => ahead(toW(_q.set(GATE_M.d.x, GATE_M.d.y + 1.2, -15.6)), tietie), range: 26, label: '拽出来！', canUse: (p) => S.run === 'go' && S.seg === 1 && !ch.yank && p.pos.y < 24, onStart() { ch.yank = true; pop(GATE_M); say('tietie', '出来！', 0.9); } });
    const tCut = game.target({ by: 'needle', kind: 'tap', pos: () => ahead(toW(_q.set(GATE_N.d.x, GATE_N.d.y + 1.2, -5.5)), bubu), range: 26, label: '拔木闩！', canUse: (p) => S.run === 'go' && S.seg === 1 && !ch.cut && p.pos.y < 13 && p.pos.y > 5, onStart() { ch.cut = true; pop(GATE_N); barG.visible = false; say('bubu', '开！', 0.8); } });
    function pop(s) { if (s.st !== 'hid') return; s.st = 'out'; s.t = 0; s.gone = 0; const d = s.d; d.tumble = 0; d.off.set(0, 0, 0); d.want = OUT; sfx('drawerOpen', front(d), { pitch: 1.15 }); fx.dust(front(d), 2); game.shake(0.16, front(d)); }
    function hideStep(s) { if (!s) return; s.st = 'hid'; s.t = s.gone = 0; const d = s.d; d.tumble = 0; d.off.set(0, 0, 0); d.wob = 0; d.want = d.e = 0; draw(d); pose(d); }
    function armRun(seg) { // 从第 seg 段重新摆好
      S.seg = seg; for (const s of steps) hideStep(s); ch.yank = ch.cut = false; ch.moved = false; barG.visible = true; barG.position.set(colX(3), 6.05, -5.52); barG.rotation.set(0, 0, 0); if (seg === 0) pop(steps[0]); ch.lastY[0] = ch.lastY[1] = seg ? 19.2 : 31.2;
    }
    function startRun() {
      S.got = true; S.run = 'cine'; for (const d of list) { d.locked = true; d.back = false; if (!PATH.includes(d.k)) d.want = 0; } at['000'].want = 0; clownG.visible = false; plankCol.enabled = false; plankG.visible = false;
      if (at['133'].col) at['133'].col.bounce = 0; at['023'].bar = false; tMag.enabled = tNee.enabled = false; basketG.visible = ringG.visible = ropeA.visible = ropeB.visible = false; basketCol.enabled = false; balls.visible = true; game.checkpoints[4].killY = -8; audio.intensity(1); wind ??= audio.loop('motor', { pos: V(0, 10, -8) }); wind?.volume?.(0.5);
      game.objective('顺着弹出来的抽屉往下冲！'); armRun(0);
    }
    const RUNSHOT = [{ from: [15, 37, -9], to: [13, 35, -7], look: [0, 31, -31], lookTo: [0, 27, -28], time: 3.4, say: [['tietie', '柜子头重脚轻。要倒。', 1.6], ['bubu', '你早说啊！', 1.1]] }];

    game.add({ update(dt, t) {
      // ── 位置记录 ──
      for (const p of players) { local(p.pos, _q); const ly = _q.y; if (p.grounded) { p.onD = !!p.ground?.data.d; refY[p.id] = ly;
        if (S.run === 'go' && p.alive && ch.lastY[p.id] - ly > 5.2) { fx.burst(p.pos, '#ffd27a', 30); sfx('clang', p.pos, { pitch: 1.6 }); p.die(); if (!ch.told) { ch.told = true; say('clock', '一层一层下。灯泡摔了我可不赔。', 2.2); } } ch.lastY[p.id] = ly; } }
      if (S.crawl) { S.crawl.t += dt; bubu.rider = crawlRide; if (!bubu.alive) S.crawl = null; else if (S.crawl.t > 0.9) { crawlRide(bubu); bubu.rider = null; bubu.snapCamera = true; if (S.crawl.to < -30) S.inside = true; S.crawl = null; } }
      const mezz = bubu.alive && bubu.pos.z < -30 && bubu.pos.y > 18.8 && bubu.pos.y < 30.4;
      // ── 选中哪个抽屉 ──
      pickM = pickN = null;
      if (S.phase === 'play' && S.run === 'off') {
        const p = tietie; if (p.alive && !p.ground?.data.d) { if (p.pos.y < 6.6 && p.pos.z > -6.4) pickM = choose(WALLS[0], p, bubu, [-3, 9]); else if (p.pos.y < 18.4 && p.pos.y > 6.6 && p.pos.z > -16) pickM = choose(WALLS[1], p, bubu, [-4.6, 6.3]); }
        if (inBasket()) { const above = ['134', '144'].map((k) => at[k]).filter((d) => d.want > 0 && d.y > basket.y - 0.5); pickM = above[0] ?? null; }
        if (mezz) pickN = choose(WALLS[2], bubu, tietie, [-5.6, 4.6]);
      }
      tMag.label = pickM?.want ? '推回去' : '拉出来'; tNee.label = pickN?.want ? '拉回来' : '推出去';
      hiM.emissiveIntensity = 2 + Math.sin(t * 7) * 0.9; hiA.visible = !!pickM; hiB.visible = !!pickN;
      if (pickM) hiA.position.set(pickM.x, pickM.y + 1.2, pickM.z + pickM.e + 0.16); if (pickN) hiB.position.set(pickN.x, pickN.y + 1.2, pickN.z + pickN.e + 0.16);
      // ── 抽屉运动 ──
      let moved = false;
      for (const d of list) {
        const e0 = d.e, w0 = d.wob;
        if (d.type === 'red' && !d.locked && d.want) { d.t += dt; if (d.t > 5) { d.want = 0; d.slow = true; d.t = 0; } else if (d.t > 3.9) d.wob = Math.sin(t * 46) * 0.05; }
        if (d.want) d.slow = false;
        const gap = d.want - d.e; if (Math.abs(gap) > 1e-3) { const v = d.slow ? 1.9 * dt : Math.max(Math.abs(gap) * (1 - Math.exp(-dt * 10)), 2.2 * dt); d.e = Math.abs(gap) <= v ? d.want : d.e + Math.sign(gap) * v; if (d.e === d.want) { if (d.e === 0) { sfx('drawerShut', front(d), { volume: 0.6 }); d.slow = false; } d.wob = 0; } }
        if (!d.want && !d.slow) d.wob = 0;
        if (S.run === 'go' && !PATH.includes(d.k)) { const q = 0.32 + 0.3 * Math.sin(t * (3 + d.i % 4) + d.i * 1.7); d.e = damp(d.e, q, 6, dt); d.want = d.e; }
        if (d.tumble) { d.tumble += dt * 2.2; d.vy -= 30 * dt; d.off.y += d.vy * dt; d.off.z += 5 * dt; if (d.off.y < -46) { d.off.y = -400; } }
        if (d.e !== e0 || d.wob !== w0 || d.tumble) { draw(d); if (d.col) pose(d); moved = true; }
      }
      if (moved) flush();
      // 弹簧弹起来以后，空中再按跳、按冲都不能把劲头削掉
      for (const p of players) { if (S.run === 'off' && !p.grounded && p.vel.y > 13.4 && Math.abs(p.pos.x - at['133'].x) < 3) p.spr = p.vel.y; if (!p.spr) continue; p.spr -= 26 * dt; if (p.spr < 4 || p.grounded || !p.alive) p.spr = 0; else if (p.vel.y < p.spr - 0.6) p.vel.y = p.spr; }
      // 滚珠站不稳；图钉扎脚
      for (const p of players) { const d = p.ground?.data.d; if (!d || !p.alive || S.run !== 'off') continue; if (d.content === 'bearing' && !S.peg) { p.pos.z += dt * 0.9; p.pos.x += Math.sin(t * 5) * dt * 0.9; if (Math.random() < dt * 6) sfx('tick', p.pos, { volume: 0.3, pitch: 1.6 }); } if (d.content === 'tack' && p.hurt(1, V(p.pos.x, p.pos.y, p.pos.z - 1)) && !S.ouch) { S.ouch = true; say('bubu', '嗷！图钉！谁拉的这格！', 1.8); } }
      if (S.run === 'off') { rideBasket(dt, t); // 弹簧弹不动铁铁：原路退回走廊
        if (tietie.alive && tietie.vel.y > 10 && Math.abs(tietie.pos.x - colX(3)) < 2.3 && tietie.pos.y > 16.2 && tietie.pos.y < 17.6 && tietie.pos.z < -12.2) { tietie.vel.set((3 - tietie.pos.x) * 0.5, 7.5, 8.6); if (!S.heavy) { S.heavy = true; say('tietie', '我太重。弹簧把我退货了。', 2.2); } } }
      // 小丑的纽扣
      if (cb?.parent) { if (clownBtn < 0) { cb.position.x = 999; } else { clownBtn = Math.min(1, clownBtn + dt * 1.4); cb.position.x = -8.8 + 2.6 * clownBtn; cb.position.z = lerp(-3, 0.6, clownBtn); } }
      // 绳子
      if (!S.peg) pegLine.set(PEG, _p.set(-11.9 - Math.sin(0.03) * 18, COR + 18, -7.5), 0.35);
      // ── 灯泡 ──
      if (!S.got) {
        const up = tLift.every((q, i) => players[i].active === q); S.lift = clamp(S.lift + (up ? dt / 1.8 : -dt / 0.9), 0, 1);
        bulb.group.position.set(BULB0.x + Math.sin(t * 9) * 0.05 * S.lift, BULB0.y + smooth(S.lift) * 2.2, BULB0.z); bulb.group.rotation.z = Math.sin(t * 5) * 0.12 * S.lift;
        if (S.lift >= 1) { sfx('win', bulb.group.position); fx.burst(bulb.group.position, '#ffd27a', 40); startRun(); game.cutscene(RUNSHOT).then(() => { if (S.run === 'cine') S.run = 'go'; }); }
      } else if (S.run !== 'fin') { _p.set(tietie.pos.x, tietie.pos.y + 1.62, tietie.pos.z); if (!tietie.alive) _p.y += 0.6; const p = bulb.group.position; p.lerp(_p, 1 - Math.exp(-dt * 22)); bulb.group.rotation.set(tietie.vel.z * 0.02, 0, -tietie.vel.x * 0.025 + Math.sin(t * 8) * 0.05); }
      const glow = S.got ? 0.75 + Math.sin(t * 13) * 0.12 : 0.15 + S.lift * 0.6; bulb.glow(glow); bulbL.position.copy(bulb.group.position).y += 1; bulbL.intensity = S.got ? 120 * glow : 24 + S.lift * 80; bulbL.distance = S.got ? 24 : 14;
      // ── 前倾 ──
      const want = S.run === 'go' || S.run === 'reset' || S.run === 'cine' ? (S.seg ? 0.15 : 0.085) + Math.sin(t * 2.1) * 0.012 : S.run === 'back' || S.run === 'fin' ? 0 : 0;
      if (S.run !== 'off') { if (S.run === 'back') { ch.tv = (ch.tv ?? 0) + (-tilt * 46 - (ch.tv ?? 0) * 5) * dt; setTilt(tilt + ch.tv * dt); } else if (Math.abs(want - tilt) > 1e-4) setTilt(damp(tilt, want, 1.6, dt)); }
      // ── 高潮流程 ──
      if (S.run === 'go' || S.run === 'reset') {
        const cpt = game.checkpoints[game.checkpointIndex]; RUNSPAWN[S.seg].forEach((s, i) => toW(cpt.spawns[i].set(...s)));
        ch.creak = (ch.creak ?? 0) - dt; if (ch.creak < 0) { ch.creak = rnd(0.9, 1.7); sfx('creak', V(0, 12, -10), { pitch: rnd(0.7, 1) }); game.shake(rnd(0.12, 0.26)); fx.dust(toW(V(rnd(-9, 9), 19.4, -16)), 2); }
      }
      if (S.run === 'go') {
        const act = S.seg ? seg1 : seg0;
        act.forEach((s, i) => {
          const d = s.d;
          if (s.st === 'hid') { const prev = act[i - 1]; if (prev && s !== GATE_N && (prev.st === 'land' || prev.st === 'fell') && prev.t > 0.12) pop(s); return; }
          if (s.st === 'out' && standing(d)) { s.st = 'land'; s.t = 0; }
          if (s.st === 'land') { s.t += dt; const passed = players.every((p) => { local(p.pos, _q); return p.alive && _q.y < d.y + TOP - 1.2; }); s.gone = passed ? s.gone + dt : 0;
            if (s.t > 3.4 || s.gone > 0.3) d.wob = Math.sin(t * 50) * 0.06; if (s.gone > 0.7 || s.t > 7) { s.st = 'fell'; d.tumble = 0.01; d.vy = 1; pose(d); sfx('drawerShut', front(d), { pitch: 0.6 }); fx.dust(front(d), 2); } } else if (s.st === 'fell') s.t += dt;
        });
        if (S.seg === 0 && both((p) => p.grounded && local(p.pos, _q).y < 20.4)) { S.seg = 1; flow.reach(5); game.objective('铁铁：用“磁力”把红灯那格拽出来'); ch.lastY[0] = ch.lastY[1] = 19.2; }
        if (S.seg === 1 && ch.yank && !ch.cut) game.objective(both((p) => local(p.pos, _q).y < 8.2 && p.grounded) || players.some((p) => p.grounded && local(p.pos, _q).y < 8.2) ? '布布：用“飞针”拔掉木闩' : '顺着弹出来的抽屉往下冲！'); else if (ch.cut) game.objective('最后几格，冲到桌上！');
        if (players.some((p) => !p.alive)) { S.run = 'reset'; ch.t = 1.75; ch.moved = false; }
        else if (S.seg === 1 && both((p) => p.pos.y < 0.8 && p.grounded && p.pos.z > -6.2)) finish();
      } else if (S.run === 'reset') {
        ch.t -= dt; if (ch.t <= 0 && !ch.moved && players.every((p) => p.alive)) { armRun(S.seg); ch.moved = true; ch.t = 0.5; const cpt = game.checkpoints[game.checkpointIndex]; players.forEach((p, i) => p.teleport(cpt.spawns[i])); } if (ch.moved && ch.t <= 0) { S.run = 'go'; if (S.seg) game.objective('铁铁：用“磁力”把红灯那格拽出来'); }
      } else if (S.run === 'back') {
        ch.bt += dt; for (const d of list) if (!d.shutAt) { const q = 0.35 + d.y * 0.028 + d.c * 0.035; if (ch.bt > q) { d.shutAt = 1; d.tumble = 0; d.off.set(0, 0, 0); d.want = 0; if (d.e < 0.3) d.e = 0.9; if (d.i % 4 === 0) { sfx('drawerShut', front(d), { pitch: 0.8 + d.y * 0.012 }); game.shake(0.12); } } }
      }
      // 下一格指路：闪灯
      const nx = S.run === 'go' ? (S.seg === 1 && !ch.yank ? GATE_M.d : S.seg === 1 && !ch.cut && GATE_N.st === 'hid' && seg1.slice(0, 5).every((s) => s.st !== 'hid') ? GATE_N.d : (S.seg ? seg1 : seg0).find((s) => s.st === 'out')?.d) : null;
      if (nx) { hiA.visible = true; hiA.position.set(nx.x, nx.y + 1.2, nx.z + nx.e + 0.18); }
      // 滚珠
      if (balls.visible) { for (let i = 0; i < NB; i++) { const b = bs[i], f = floorAt(b.z); b.vy -= 26 * dt; b.vz = Math.min(7.5, b.vz + dt * 3); b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const g = floorAt(b.z); if (b.y < g + b.r) { if (g > f - 0.1 && b.y < g - 1) b.z = lerp(b.z, b.z, 1); b.y = g + b.r; b.vy = Math.abs(b.vy) * 0.42; if (b.vy < 1) b.vy = 0; } if (b.z > 11 || Math.abs(b.x) > 12) { if (S.run === 'back' || S.run === 'fin') b.y = -60; else dropBall(b); } _m.makeScale(b.r, b.r, b.r).setPosition(b.x, b.y, b.z); balls.setMatrixAt(i, _m); } balls.instanceMatrix.needsUpdate = true; }
      // ── 灯跟着人 ──
      const a = tietie.pos, c = mezz ? tietie.pos : _p.copy(bubu.pos), mx = (a.x + c.x) / 2, my = Math.max(a.y, c.y * 0.5 + a.y * 0.5), mz = Math.max(a.z, c.z), q = 1 - Math.exp(-dt * 2.5);
      fill.position.x += (mx * 0.6 + 2 - fill.position.x) * q; fill.position.y += (my + 5.5 - fill.position.y) * q; fill.position.z += (mz + 5 - fill.position.z) * q; fill.intensity = 190 + Math.sin(t * 9) * 5;
      fillB.position.set(mezz ? lerp(fillB.position.x, bubu.pos.x * 0.7, q) : -3.4, mezz ? lerp(fillB.position.y, bubu.pos.y + 2.6, q) : 21.4, -36.2);
    } });
    function finish() {
      S.run = 'back'; S.done = true; ch.bt = 0; ch.tv = 0; wind?.stop(); wind = null; audio.intensity(0.3); game.objective(''); players.forEach((p) => p.pose('celebrate')); sfx('creak', V(0, 14, -10), { pitch: 0.6 }); game.shake(0.5);
      flow.tween(2.1, () => {}).then(() => flow.end([
        { from: [2.5, 9.6, 12.5], to: [0.6, 10.4, 11.5], look: [-3.2, 12, 5.4], lookTo: [-3.6, 12.2, 5.4], time: 2.8, say: [['bubu', '拧上了！……怎么不亮？', 1.7], ['tietie', '没装电池。当然不亮。', 1.8]] },
      ], () => { S.run = 'fin'; bulb.group.position.copy(SOCKET).add(V(0.02, 0.45, 0)); bulb.group.rotation.set(0, 0, PI + 0.32); bulb.glow(0); bulbL.intensity = 0; balls.visible = false; }));
    }

    // ═════ 流程、台词、提示 ═════
    flow.once(() => both((p) => on(p, 7.2) && p.pos.z < -5.4), () => { flow.reach(1); say('tietie', '红的带弹簧，会自己滑回去。', 2.2); });
    flow.once(() => both((p) => on(p, 19.2) && p.pos.z < -15.4), () => { flow.reach(3); say('tietie', '这排拉手是铜的。铜，吸不动。', 2.3); say('bubu', '左边缺一格！我从背后推！', 1.9); });
    flow.once(() => both((p) => p.grounded && p.pos.y > 30.7), () => { flow.reach(4); say('bubu', '灯泡！它睡得好香！', 1.7); say('tietie', '易碎品。一起抬。', 1.6); });
    const live = (f) => () => S.phase === 'play' && S.run === 'off' && f();
    flow.once(live(() => at['001'].want > 0), () => say('tietie', '我站哪一列，就管哪一列。', 2.2));
    flow.once(live(() => bubu.ground === at['001'].col), () => { if (at['021'].want) { say('bubu', '哎哟！头顶那格挡着我！', 1.8); say('tietie', '那就推回去。', 1.3); } });
    flow.once(live(() => bubu.ground === at['122'].col && !S.peg), () => { say('bubu', '滚、滚珠！站不稳！', 1.6); });
    flow.once(live(() => S.plank && tietie.pos.y > 13.8 && tietie.grounded), () => { say('tietie', '图钉那格别踩。弹簧那格……随你。', 2.6); });
    flow.once(live(() => game.checkpointIndex === 2 && bubu.pos.y > 19 && bubu.grounded), () => { say('bubu', '右边有个吊篮！你坐进去，我拽你！', 2.2); say('tietie', '你拽得动？', 1.2); });
    flow.once(live(() => S.jam && inBasket()), () => say('tietie', '卡住了。抽屉归我，你别松手。', 2));
    flow.once(live(() => S.inside), () => { say('bubu', '里面好黑……左右全反了！', 2); say('tietie', '你的左，还是我的左？', 1.8); });
    flow.once(live(() => S.inside && bubu.pos.y > 21 && bubu.grounded && bubu.pos.z < -30), () => say('bubu', '没推出去的，屁股正好给我垫脚！', 2.4));
    flow.hint(live(() => game.checkpointIndex === 0), 'clock', '铁皮的站到抽屉前按“磁力”。浅绿的才拉得动。');
    flow.hint(live(() => game.checkpointIndex === 1), 'clock', '红抽屉撑不了几秒。喊一声，再跳。');
    flow.hint(live(() => game.checkpointIndex === 2 && bubu.pos.y < 18.8), 'clock', '弹簧拉出来，头顶那格推回去，跳上去。');
    flow.hint(live(() => game.checkpointIndex === 2 && bubu.pos.y > 18.8), 'clock', '铁皮的坐吊篮。小狐狸钩住绳环，往后走。');
    flow.hint(live(() => game.checkpointIndex === 3), 'clock', '小狐狸站到哪一列后面，就能推哪一列。');
    flow.hint(live(() => game.checkpointIndex === 4), 'clock', '两个人都按住，别松手。灯泡不咬人。');

    const need = (k, out) => (at[k].want > 0) === out;
    function goal() { // 每一步谁做什么
      if (S.phase !== 'play' || S.run !== 'off') return null; const i = game.checkpointIndex, by = refY[0], ty = refY[1];
      if (i === 0) { if (by > 7) return '铁铁：顺着抽屉爬上来'; if (need('001', false)) return '铁铁：站到浅绿抽屉前，按“磁力”拉出来'; if (by < 1.5) return '布布：跳上拉出来的抽屉'; if (need('021', true)) return '铁铁：把布布头顶那格推回去'; if (need('012', false)) return '铁铁：拉出中间那格'; if (by < 4) return '布布：跳上棉花抽屉'; if (!S.bar) return '布布：用“飞针”拔掉木闩'; if (need('023', false)) return '铁铁：拉出右上那格'; return '布布：一格一格爬上去'; }
      if (i === 1) { if (by > 13.6) return '布布：用“飞针”拔左边的绳头'; if (by > 11) return '铁铁：拉出中间的“滚珠”给布布'; if (by > 8.8) return '铁铁：快，拉左边一列的红抽屉！'; return at['104'].want ? '布布：趁红抽屉没滑回去，跳上去' : '铁铁：拉出最右边的红抽屉'; }
      if (i === 2) { if (by > 18.8) { if (ty > 18.8) return null; if (inBasket()) return S.jam || (pickM && basket.y > BLOW + 0.4) ? '铁铁：把头顶的抽屉推回去  布布：按住别松' : '布布：按住“飞针”钩住绳环，往后走'; return ty < 11.9 ? '铁铁：踩左边木箱，上高走廊' : '铁铁：从走廊跳进右边的吊篮'; } if (ty < 13.8) return '铁铁：踩左边木箱，上高走廊'; if (need('133', false)) return '铁铁：拉出“弹簧”那格'; if (need('143', true)) return '铁铁：把弹簧头顶那格推回去'; return '布布：跳上“弹簧”，弹到顶上'; }
      if (i === 3) { if (!S.grill) return '铁铁：用“磁力”扯掉左边洞口的铁网'; if (bubu.pos.y > 30.6) return ty > 30.6 ? null : '布布：从天窗跳回去，接着帮铁铁'; if (bubu.pos.z > -30) return '布布：按“飞针”钻进左边的洞'; const c = tietie.ground?.data.d?.k;
        if (ty > 30.6) return '布布：爬上栈道，从天窗钻出来'; if (ty < 20) return need('204', false) ? '布布：推“右边的”，给铁铁当台阶' : '铁铁：跳上推出来的抽屉'; if (ty < 22.5) return need('213', false) ? '布布：推“备用眼睛”' : '铁铁：跳上“备用眼睛”';
        if (ty < 25) { if (bubu.pos.y < 23.6) return need('204', true) ? '布布：把“右边的”拉回来，自己踩着上去' : '布布：踩着“右边的”，跳上栈道'; if (need('233', true)) return '布布：把挡着铁铁的“齿轮”拉回来'; return need('222', false) ? '布布：推“说明书”' : '铁铁：跳上“说明书”'; }
        if (ty < 27.4) return need('231', false) ? '布布：推“更没用的”' : '铁铁：跳上“更没用的”'; if (bubu.pos.y < 28.4) return need('222', true) ? '布布：把“说明书”拉回来，自己踩' : '布布：踩着“说明书”，上第二层栈道'; return need('240', false) ? '布布：推“左边的”' : '铁铁：跳上去，就到顶了'; }
      if (i === 4) return S.lift > 0.05 ? '两人一起按住，别松手！' : '两人站到灯泡旁，一起按住能力键抬'.replace('能力键', '“飞针”和“磁力”'); return null;
    }
    let gt = 0; game.add({ update(dt) { if ((gt += dt) < 0.25) return; gt = 0; const g = goal(); if (g && g !== game.objectiveText) game.objective(g); } });

    // ═════ 镜头：一直正对柜子；夹层里反过来看 ═════
    const H = (pos, radius, pitch, dist, yaw = PI) => game.cameraHint({ pos, radius, yaw, pitch, dist });
    H([0, 3, -2], 15, 0.1, 11.5); H([0, 9, -9], 12, 0.12, 11); H([-13, 11, -11], 5, 0.3, 10); H([0, 16, -9], 9, 0.16, 11); H([8.8, 15.5, -13.5], 4.4, 0.16, 10.5); H([0, 21, -20], 12, 0.12, 11.5);
    for (const x of [-8, 0, 8]) { for (const y of [20, 24.4, 28.8]) H([x, y, -34.2], 5.6, y > 28 ? 0.03 : 0.12, y > 28 ? 7.4 : 8.6, 0); for (const z of [-28.6, -33.5]) H([x, 32.4, z], 4.7, 0.34, 9.5); }
    const runCam = game.cameraHint({ pos: [0, 15, -10], radius: 80, yaw: PI, pitch: 0.42, dist: 13.5 }); runCam.enabled = false;
    game.add({ update() { const r = S.run === 'go' || S.run === 'reset' || S.run === 'back'; if (runCam.enabled !== r) { runCam.enabled = r; runCam.radius = r ? 1e6 : 80; } } });

    list.forEach((d) => { draw(d); if (d.col) pose(d); }); setTilt(0); flush(); iFront.instanceColor.needsUpdate = iCapBack.instanceColor.needsUpdate = true;

    // ═════ 开场 ═════
    flow.start([
      { from: [2.6, 8.6, 13.5], to: [1.2, 9.4, 12.4], look: [-3.4, 12.2, 5.4], time: 2.6, say: ['bubu', '灯座是空的！灯泡呢？', 1.8] },
      { from: [9, 7, 11], to: [7, 27, 4], look: [0, 6, -12], lookTo: [0, 31, -31], time: 4.4, say: ['clock', '零件柜，最上面。抽屉没锁，自己爬。', 2.8] },
    ], () => { S.phase = 'play'; if (game.checkpointIndex === 0) say('tietie', '铁抽屉。归我管。', 1.6); });

    // ═════ 调试：goto(i) 直接到检查点 i，前面的机关补成解开的样子 ═════
    const solve = {
      a() { pullBar(true); snap('021', 0); for (const k of ['001', '012', '023']) snap(k, 1); },
      peg() { dropPlank(true); for (const k of ['104', '113', '122']) snap(k, 1, { locked: true, type: 'free' }); },
      b() { snap('133', 1); snap('143', 0); snap('134', 0); snap('144', 0); }, hole() { openHole(true); },
      lift() { bulb.group.position.copy(BULB0).y += 2.2; if (!S.got) startRun(); }, mid() { S.run = 'go'; flow.reach(5); armRun(1); setTilt(0.15); },
    };
    game.x1a = { S, solve, at, ch, steps, get pickM() { return pickM; }, get pickN() { return pickN; }, get tilt() { return tilt; }, startRun, goto(i) {
      S.phase = 'play'; if (i > 0) solve.a(); if (i > 1) solve.peg(); if (i > 2) solve.b(); if (i > 3) solve.hole(); if (i > 4) { solve.lift(); solve.mid(); }
      flush(); game.warp(i); if (i === 5) RUNSPAWN[1].forEach((s, k) => { toW(game.checkpoints[5].spawns[k].set(...s)); players[k].reset(game.checkpoints[5].spawns[k]); });
    } };
  },
};
