// 第一章加长 C《玩具火车》。全屏共享镜头，两人站在车顶。火车自己跑，进度只有一个量：S.leg（第几条线）+ S.s（车中点的弧长）。
// ── 三条线首尾重叠成"人字形"：A 正着开 → 到头换向 → B 倒着开（镜头朝后，两人换职责）→ 换向 → C 全速冲断桥 ──
// A：布布扎路牌（岔道）、软木塞；铁铁按住=刹车、搬铁疙瘩。横梁：低的跳，高的按"冲"趴下，靴子往另一边躲
//    出站 → 单岔口 CP1 → 急弯刹车 → 书隧道 → 双岔口 CP2 → 吊桥（一拉一刹）→ 脱钩、吸回来 CP3 → 连环
// B：布布按住=刹车，铁铁扳道岔；升降闸门要卡时间                                                CP4
// C：刹车掉了，连环障碍 → 一起按住加压 → 飞过断桥 → 落在 E 台，头顶是电缆盘                      CP5
// 失败：撞上就鸣笛倒退十几个单位再来；已经清掉的障碍不会回来。p.rider 每帧重新挂上，复活后自动回到车顶。
import { THREE, V, PI, TAU, clamp, lerp, damp, smooth, rnd, reseed, rbox, cyl, lathe, tube, ball, canvasTex, HAND, NIGHT, kit, inst, spool, note, cork } from './x1a-kit.js';
import { createFlow } from './x-kit.js';
import { makeLeg, branchLeg, layTrack, makeTrain, stripes, pic, beam, bookTower, ROOF, CAR } from './x1c-train.js';

const HALF = 3.05, FRONT = 6.0; // 车中心到整列车中点、整列车半长

export default {
  id: 'x1c', index: 1, title: '玩具火车', subtitle: '火车自己会跑，难的是让它听话', music: 'train',
  assets: ['metal_toolbox', 'wooden_crate_01', 'cardboard_box_01', 'rubber_duck_toy', 'drill_press_01', 'vintage_oil_lamp', 'boombox', 'can_rusted', 'potted_plant_04', 'mantel_clock_01', 'spray_paint_bottles', 'alarm_clock_01'],

  build(game) {
    reseed(41);
    const { scene, stage, fx, audio, players } = game, [bubu, tietie] = players;
    const flow = createFlow(game), K = kit(game), M = K.M;
    const sfx = (n, pos, o = {}) => audio.sfx(n, { pos, ...o }), say = (w, t, s) => game.say(w, t, s);
    stage.setMood({ ...NIGHT, background: '#070b16', fog: ['#0c1424', 40, 200], hemi: ['#7f98cc', '#4a3526', 1.15], sun: { color: '#a8c2f4', intensity: 3.3, dir: [-0.55, 0.7, 0.4] }, exposure: 1.36, bloom: { strength: 0.62, threshold: 1 }, dof: { focusRange: 22, strength: 0.55 }, vignette: 0.3, env: 0.75 });
    game.setPath([[0, 6, 14], [0, 6, -60]]);

    // ═════ 线路 ═════
    const legA = makeLeg([[0, 6, 26], [0, 6, 10], [0, 6, -30], [0, 6, -66], [10, 6, -96], [36, 6.5, -118], [70, 7, -122], [100, 8, -108], [118, 9, -78], [120, 10, -42], [108, 11, -8], [80, 12, 18], [44, 13.4, 34], [8, 15, 34], [-20, 16, 16], [-32, 16, -16], [-34, 16.4, -52], [-34, 16.4, -100], [-34, 16, -140], [-26, 15, -172], [-2, 14, -192], [26, 13, -196], [50, 13, -196], [70, 13, -196], [90, 13, -196]]);
    const legB = makeLeg([[90, 13, -196], [70, 13, -196], [50, 13, -196], [32, 13, -197.5], [10, 12.6, -206], [-10, 12, -223], [-22, 11, -247], [-20, 10, -275], [-3, 9, -294], [24, 8.2, -302], [52, 8, -302], [74, 8, -302], [94, 8, -302]]);
    const legC = makeLeg([[94, 8, -302], [74, 8, -302], [52, 8, -302], [32, 8, -304], [8, 8, -313], [-8, 8, -332], [-13, 8, -360], [-13, 8, -400], [-13, 8, -440], [-13, 8.3, -470], [-13, 10.8, -488], [-13, 13.2, -500], [-13, 12.6, -512], [-13, 9.4, -523], [-13, 6.55, -532], [-13, 6.4, -542], [-13, 6.4, -580]]);
    const legs = [legA, legB, legC], DIR = [1, -1, 1], zAt = (leg, z) => { let s = 0; const o = {}; while (s < leg.len && leg.at(s, o).p.z > z) s += 0.5; return s; };
    const RAMP = zAt(legC, -489), LAND = zAt(legC, -532), STOP = zAt(legC, -548);

    // ═════ 事件表：s 是沿线位置 ═════
    const EV = [
      [ // A
        { k: 'junk', s: 74, by: 'magnet', kind: 'nut' }, { k: 'beam', s: 96, kind: 'low' }, { k: 'junk', s: 114, by: 'needle', kind: 'cork' }, { k: 'fork', s: 146, main: 1, names: ['猫窝', '车站'], gag: '那是猫窝。猫今天不在，算你们走运。' },
        { k: 'beam', s: 168, kind: 'high' }, { k: 'slow', s: 184, s1: 214, lim: 4.4 }, { k: 'beam', s: 246, kind: 'left' }, { k: 'beam', s: 262, kind: 'right' }, { k: 'beam', s: 278, kind: 'low' }, { k: 'junk', s: 296, by: 'magnet', kind: 'wrench' }, { k: 'beam', s: 312, kind: 'high' },
        { k: 'fork', s: 352, main: -1, names: ['车站', '洗衣机'], gag: '洗衣机。上次进去的袜子还没出来。' }, { k: 'fork', s: 374, main: 1, names: ['废品堆', '车站'], gag: '废品堆。你们提前了几年。', twin: true },
        { k: 'bridge', s: 414 }, { k: 'split', s: 446, s1: 506 }, { k: 'beam', s: 462, kind: 'low', wag: true }, { k: 'beam', s: 484, kind: 'high', wag: true },
        { k: 'junk', s: 560, by: 'needle', kind: 'cork' }, { k: 'beam', s: 576, kind: 'right' }, { k: 'junk', s: 592, by: 'magnet', kind: 'nut' }, { k: 'fork', s: 622, main: -1, names: ['车站', '别来'], gag: '牌子都写了，“别来”。' }, { k: 'beam', s: 642, kind: 'low' }, { k: 'beam', s: 654, kind: 'high' }, { k: 'slow', s: 668, s1: 700, lim: 4.6 },
      ], [ // B
        { k: 'junk', s: 66, by: 'needle', kind: 'cork' }, { k: 'fork', s: 98, main: -1, names: ['主线', '床底'], gag: '床底下。灰比你们俩还高。' }, { k: 'beam', s: 116, kind: 'high' }, { k: 'gate', s: 138, per: 4.4, ph: 0 }, { k: 'gate', s: 162, per: 4.4, ph: 2 }, { k: 'junk', s: 184, by: 'magnet', kind: 'wrench' }, { k: 'fork', s: 212, main: 1, names: ['水沟', '主线'], gag: '水沟。幸好今天没下雨。' }, { k: 'slow', s: 224, s1: 246, lim: 4.4 },
      ], [ // C
        { k: 'junk', s: 52, by: 'magnet', kind: 'nut' }, { k: 'beam', s: 72, kind: 'low' }, { k: 'junk', s: 92, by: 'needle', kind: 'cork' }, { k: 'fork', s: 122, main: 1, names: ['悬崖', '也是悬崖'], gag: '这边的悬崖没有桥。回去走有桥的。' }, { k: 'beam', s: 140, kind: 'high' }, { k: 'beam', s: 156, kind: 'left' }, { k: 'junk', s: 172, by: 'magnet', kind: 'wrench' }, { k: 'beam', s: 188, kind: 'low' }, { k: 'boost', s: 200 },
      ]];
    EV.forEach((l, i) => l.forEach((e) => { e.leg = i; e.ok = false; }));
    const speed = (leg, s) => (leg === 0 ? (s < 130 ? 6 : s < 180 ? 6.4 : s < 330 ? 7 : s < 430 ? 6 : s < 520 ? 5 : 7.6) : leg === 1 ? (s < 60 ? 5 : 6.2) : 11.5);

    // ═════ 状态 ═════
    const S = { phase: 'intro', leg: 0, s: 22, v: 0, mode: 'wait', side: null, sep: 0, split: 0, tip: 0, wedge: false, brakeOff: false, hold: [false, false], brake: 0, boost: 0, fails: 0, turnK: 0, bells: 0, done: false, landed: false };
    const L = players.map((p, i) => ({ car: i ? 0 : 1, x: 0, z: i ? -0.6 : 0.6, h: 0, vh: 0, n: 0, duck: 0, stun: 0, sp: 0 }));
    const track = (s, o) => (S.side && s > S.side.s ? S.side.branch.at(s - S.side.s + 6, o) : legs[S.leg].at(s, o));

    // ═════ 铺轨和布景 ═════
    const groups = [], BR = EV[0].find((e) => e.k === 'bridge');
    groups.push(...layTrack(K, legA, 6, legA.len, { skip: [[BR.s, BR.s + 10]] }), ...layTrack(K, legB, 44, legB.len), ...layTrack(K, legC, 44, RAMP - 1.5, { pillars: true }));
    const SMt = stripes(), T = makeTrain(K, scene), samples = []; legs.forEach((l, i) => { for (let s = 0; s < l.len; s += 5) if (!(i === 2 && s > RAMP)) samples.push(l.at(s).p.clone()); });
    const cells = new Map(), sec = (c) => { const i = Math.round(c.x / 40), j = Math.round(c.z / 40), k = i + ',' + j; if (!cells.has(k)) { const b = K.bag(); b.group.userData.c = V(i * 40, 0, j * 40); groups.push(b.group); cells.set(k, b); } return cells.get(k); }; // 按 40×40 的格子合并，少几百次绘制
    const put = (leg, s, fn) => { const o = leg.at(s), b = sec(o.p.clone()); fn(b.at(o.p.toArray(), [0, o.yaw, 0]), o); return b; }, wood = (n) => M(n);
    const dirArrow = () => { const s = new THREE.Shape(); s.moveTo(-1.5, -0.28); s.lineTo(0.5, -0.28); s.lineTo(0.5, -0.72); s.lineTo(1.6, 0); s.lineTo(0.5, 0.72); s.lineTo(0.5, 0.28); s.lineTo(-1.5, 0.28); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }); };
    const later = [];
    for (const list of EV) for (const e of list) {
      const leg = legs[e.leg], o = leg.at(e.s), at = o.p.clone(), yaw = o.yaw, R = V(-Math.cos(yaw), 0, Math.sin(yaw));
      if (e.k === 'beam') later.push(put(leg, e.s, (b) => beam(K, b, e.kind, SMt)));
      else if (e.k === 'junk') { // 铁轨上的东西
        const g = new THREE.Group(); g.position.copy(at); g.rotation.y = yaw; scene.add(g); e.g = g; e.home = at.clone(); const b = K.bag(g);
        if (e.kind === 'nut') { const s = new THREE.Shape(); for (let i = 0; i < 6; i++) { const a = i * PI / 3; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 1.5, Math.sin(a) * 1.5); } const h = new THREE.Path(); h.absarc(0, 0, 0.78, 0, TAU, true); s.holes.push(h); const n = new THREE.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2, curveSegments: 24 }); b.add('steel', n, [0, 1.35, -0.4], [0, 0, 0.5]).add('steel', n, [0.5, 0.15, 0.9], [-PI / 2, 0, 0.2]); }
        else if (e.kind === 'wrench') b.add('steel', rbox(4.6, 0.6, 0.4, 0.16, 2), [0, 0.9, 0], [0, 0, 0.24]).add('steel', new THREE.TorusGeometry(0.75, 0.3, 10, 24), [-2.5, 0.3, 0]).add('steel', new THREE.TorusGeometry(0.75, 0.3, 10, 20, 4.6), [2.5, 1.5, 0], [0, 0, -1.9]).add('rust', rbox(2.4, 0.5, 0.36, 0.12), [0.2, 0.3, 0.7], [0, 0.5, 0]);
        else { b.add('cork', cyl(1.05, 2.6, 26, 1.3), [0, 1.05, 0], [0, 0.4, PI / 2]).add('cork', cyl(0.7, 1.5, 22, 0.85), [0.7, 0.6, -1.5], [PI / 2, 0, 0.7]).add('steel', new THREE.TorusGeometry(0.42, 0.08, 8, 22), [-1.5, 1.4, 0.2], [0, PI / 2, 0]); }
        b.flush();
        e.t = game.target({ by: e.by, kind: 'tap', pos: () => g.position.clone().setY(g.position.y + 1.2), range: 44, label: e.by === 'needle' ? '扎走软木塞' : '吸走铁疙瘩', canUse: () => S.leg === e.leg && !e.ok && S.mode !== 'wait' && !S.side && e.s - front() < 34 && e.s > front() - 1,
          onStart(p) { e.ok = true; e.t.enabled = false; sfx(e.by === 'needle' ? 'needle' : 'magnetOn', p.pos); sfx('launch', g.position, { volume: 0.7 }); const w = rnd() < 0.5 ? -1 : 1, y0 = g.position.y; flow.tween(1.3, (k) => { g.position.copy(e.home).addScaledVector(R, w * k * 15); g.position.y = y0 + 9 * k - 26 * k * k; g.rotation.set(k * 7, yaw + k * 5, k * 4); if (k === 1) g.visible = false; }); } });
      } else if (e.k === 'fork') { // 岔道：路牌、箭头、死路
        e.branch = branchLeg(leg, e.s, -e.main); e.set = -e.main; const wasS = e.s; groups.push(...layTrack(K, e.branch, 6.5, 34, { chunk: 40 }));
        const end = e.branch.at(33), eb = sec(end.p.clone()), kb = eb.at(end.p.toArray(), [0, end.yaw, 0]); for (let i = 0; i < 9; i++) kb.add(M('felt', { color: ['#f3ede0', '#e2d6c0', '#efe6d4'][i % 3] }), ball(1, 14, 10), [rnd(-1.8, 1.8), rnd(0.2, 1.8), rnd(0.4, 2.4)], [0, 0, 0], rnd(0.9, 1.4)); for (const x of [-2.2, 2.2]) kb.add('paintRed', rbox(0.5, 3, 0.5, 0.1), [x, 1.2, 1.2]); kb.add(SMt.high, rbox(5, 0.8, 0.4, 0.08), [0, 2.4, 1], [0, 0, 0], 1, 0.5); later.push(eb);
        // 提前的路牌：左右各写去哪儿
        const sb = put(leg, e.s - (e.twin ? 40 : 27), (b) => { const x = (e.twin ? 1 : -1) * 5.6; b.add('wood', cyl(0.2, ROOF + 20, 10), [x, (ROOF + 6 - 20) / 2 + 3, 0]); [0, 1].forEach((i) => { const good = (i ? 1 : -1) === e.main; b.add(pic((i ? '' : '← ') + e.names[i] + (i ? ' →' : ''), good ? '#e9f0d8' : '#f0dcc8', good ? '#24502c' : '#7a2a18', 512, 150, 84), new THREE.PlaneGeometry(5.0, 1.45), [x, ROOF + 4.6 - i * 1.6, -0.2], [0, PI, 0], 1, 0); b.add('wood', rbox(5.2, 1.55, 0.16, 0.05), [x, ROOF + 4.6 - i * 1.6, 0]); }); if (e.twin) b.add(pic('第二个岔口', '#f3d77a', '#2a2320', 384, 90, 54), new THREE.PlaneGeometry(3.4, 0.8), [x, ROOF + 6.1, -0.2], [0, PI, 0], 1, 0); }); later.push(sb);
        // 龙门架上的大箭头：现在扳向哪边
        later.push(put(leg, e.s + 1, (b) => { for (const x of [-3.6, 3.6]) b.add('steelDark', rbox(0.3, ROOF + 15, 0.3, 0.05), [x, (ROOF + 5.6 - 9.6) / 2, 0]); b.add('steelDark', rbox(7.6, 0.4, 0.4, 0.06), [0, ROOF + 5.6, 0]); }));
        const g = new THREE.Group(); g.position.copy(at).addScaledVector(V(Math.sin(yaw), 0, Math.cos(yaw)), 0.6); g.position.y += ROOF + 4.5; g.rotation.y = yaw + PI; scene.add(g); e.arrow = new THREE.Group(); g.add(e.arrow); e.am = new THREE.MeshStandardMaterial({ color: '#3a2a10', emissive: '#ffb53a', emissiveIntensity: 3, roughness: 0.4 }); const am = new THREE.Mesh(dirArrow(), e.am); e.arrow.add(am); { const b = K.bag(e.arrow); b.add('steelDark', new THREE.CylinderGeometry(1.95, 1.95, 0.14, 40), [0, 0, -0.1], [PI / 2, 0, 0]).add('brass', new THREE.TorusGeometry(1.95, 0.1, 8, 44), [0, 0, 0]); b.flush(); } e.ag = g; e.ang = e.set > 0 ? 0 : PI; e.arrow.rotation.z = e.ang;
        e.t = game.target({ by: e.leg === 1 ? 'magnet' : 'needle', kind: 'tap', pos: () => g.position, range: 46, label: '扳道岔', canUse: () => S.leg === e.leg && !S.side && S.mode !== 'wait' && wasS - front() < 38 && wasS > front() + 0.6, onStart(p) { e.set *= -1; sfx(e.leg === 1 ? 'magnetOn' : 'needle', p.pos); sfx('railClank', g.position); sfx('lever', g.position); fx.sparks(g.position, null, 8); } });
      } else if (e.k === 'slow') { for (const [s, t] of [[e.s - 20, '急弯'], [e.s - 6, '慢！']]) later.push(put(leg, s, (b) => { b.add('steelDark', cyl(0.12, ROOF + 10, 10), [4.6, (ROOF + 1 - 10) / 2 + 2, 0]).add('paintYellow', rbox(2.7, 1.7, 0.14, 0.08), [4.6, ROOF + 2.2, 0.1]).add(pic(t, '#f0b52a', '#1c1814', 256, 160, 100), new THREE.PlaneGeometry(2.5, 1.5), [4.6, ROOF + 2.2, 0.02], [0, PI, 0], 1, 0); })); }
      else if (e.k === 'bridge') { // 翘着的尺子桥，铰链在对岸
        const h = leg.at(e.s + 10), g = new THREE.Group(); g.position.copy(h.p); g.position.y -= 0.2; g.rotation.y = h.yaw + PI; scene.add(g); e.g = new THREE.Group(); g.add(e.g); const b = K.bag(e.g); b.add('woodLight', rbox(4.3, 0.3, 10, 0.06), [0, -0.2, 5]).add('steel', rbox(0.2, 0.2, 10, 0.04), [-1.18, 0.1, 5]).add('steel', rbox(0.2, 0.2, 10, 0.04), [1.18, 0.1, 5]); for (let i = 0; i < 8; i++) b.add('wood', rbox(3.5, 0.16, 0.6, 0.04), [0, 0.0, 0.7 + i * 1.25]); for (const x of [-2, 2]) b.add('paintRed', rbox(0.14, 0.4, 10, 0.03), [x, 0.05, 5]); b.add('brass', new THREE.TorusGeometry(0.5, 0.12, 8, 24), [0, -0.5, 9.6], [0, PI / 2, 0]).add('paintRed', ball(0.3, 14, 10), [0, -1.05, 9.6]); b.flush(); e.kv = 0; const tip = V();
        for (const s of [e.s - 1.2, e.s + 11.4]) later.push(put(leg, s, (k) => { for (const x of [-3, 3]) k.add('wood', rbox(0.9, ROOF + 16, 0.9, 0.1), [x, (ROOF + 2 - 14) / 2, 0]); }));
        e.t = game.target({ by: 'needle', kind: 'hold', pos: () => e.g.localToWorld(tip.set(0, -0.5, 9.6)), range: 60, label: '按住：把桥拉下来', canUse: () => S.leg === 0 && !e.ok && e.s - front() < 42 && e.s > front() - 1 && S.mode !== 'wait', onStart() { sfx('threadTight', g.position); } });
      } else if (e.k === 'gate') { const g = new THREE.Group(); g.position.copy(at); g.rotation.y = yaw; scene.add(g); e.g = new THREE.Group(); g.add(e.g); const b = K.bag(e.g); b.add('paintTeal', rbox(6, 3.6, 0.7, 0.2, 2), [0, 2.2, 0]).add(SMt.high, rbox(6.06, 0.7, 0.76, 0.1), [0, 0.8, 0], [0, 0, 0], 1, 0.4).add('steel', new THREE.TorusGeometry(0.4, 0.09, 8, 22), [0, 4.3, 0]); b.flush(); e.lm = new THREE.MeshStandardMaterial({ color: '#100', emissive: '#ff2a10', emissiveIntensity: 5 }); for (const x of [-3.7, 3.7]) { const m = new THREE.Mesh(ball(0.36, 18, 12), e.lm); m.position.set(x, ROOF + 3.4, -0.5); g.add(m); }
        later.push(put(leg, e.s, (k) => { for (const x of [-3.7, 3.7]) k.add('wood', rbox(0.8, ROOF + 21, 0.8, 0.1), [x, (ROOF + 9 - 12) / 2, 0]); k.add('wood', rbox(8.6, 0.7, 1, 0.1), [0, ROOF + 9, 0]); })); e.up = 1; }
      else if (e.k === 'boost') later.push(put(leg, e.s, (b) => { b.add('steelDark', cyl(0.14, ROOF + 10, 10), [5, (ROOF + 2 - 10) / 2 + 2, 0]).add(pic('桥断了\n别减速', '#c22f1c', '#fff3dc', 320, 240, 84), new THREE.PlaneGeometry(4, 3), [5, ROOF + 4, 0], [0, PI, 0], 1, 0); }));
    }
    const front = () => S.s + FRONT;

    // 书隧道
    for (let s = 232; s < 322; s += 7.5) later.push(put(legA, s, (b, o) => { const h = o.p.y + 8.4; for (const e of [-1, 1]) { const k = b.at([e * 7.6, -o.p.y, 0], [0, PI / 2 * (rnd() < 0.5 ? 1 : 1), 0]); bookTower(k, h, 6.4, 4.2); } bookTower(b.at([0, 8.5, 0], [0, PI / 2, 0]), 1.4, 6.6, 19.6); }));
    { const bulbs = [], C = []; for (let s = 226; s < 326; s += 2.4) { const o = legA.at(s), r = V(-Math.cos(o.yaw), 0, Math.sin(o.yaw)); for (const e of [-1, 1]) { const p = o.p.clone().addScaledVector(r, e * 4.7); bulbs.push([[p.x, p.y + 6.2 + Math.sin(s * 0.8) * 0.5, p.z], [0, 0, 0], 1]); C.push(['#ffb04a', '#ff5a3c', '#5ac8ff', '#ffe08a'][bulbs.length % 4]); } } const m = inst(scene, ball(0.17, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' }), bulbs, false), c = new THREE.Color(); C.forEach((x, i) => m.setColorAt(i, c.set(x).multiplyScalar(4))); }

    // 车站
    later.push(put(legA, 26, (b) => { b.add('woodLight', rbox(5, 0.4, 26, 0.08), [5.4, 1.4, 2], [0, 0, 0], 1, 0.2).add('wood', rbox(4.6, 8, 25, 0.1), [5.4, -2.8, 2], [0, 0, 0], 1, 0.2); b.add(pic('工坊站', '#e9f0d8', '#24502c', 512, 170, 110), new THREE.PlaneGeometry(4.4, 1.5), [5.6, 6.6, 9.8], [0, PI, 0], 1, 0).add('wood', rbox(4.6, 1.7, 0.16, 0.05), [5.6, 6.6, 9.95]); for (const x of [3.8, 7.4]) b.add('wood', cyl(0.14, 6, 10), [x, 4.4, 10]); spool(b.at([6.8, 1.6, -4]), 0.9, 1.5, M('felt', { color: '#e0525e' })); cork(b.at([6.2, 1.6, 0]), 0.5, 1); for (const x of [-6]) bookTower(b.at([x - 2, -6, 8]), 9, 6, 5); }));
    // 沿途大件：避开所有轨道
    const clear = (x, z, r) => samples.every((p) => Math.hypot(p.x - x, p.z - z) > r), props = [];
    const big = [['metal_toolbox', 1.5, 7], ['wooden_crate_01', 1.1, 10], ['cardboard_box_01', 1.6, 8], ['rubber_duck_toy', 1.5, 5], ['drill_press_01', 1.0, 7], ['vintage_oil_lamp', 0.9, 4], ['boombox', 1.0, 8], ['can_rusted', 2.6, 4], ['potted_plant_04', 2.4, 5], ['mantel_clock_01', 1.8, 9], ['spray_paint_bottles', 2.6, 5], ['alarm_clock_01', 2.4, 6]]; let bi = 0;
    legs.forEach((l, li) => { for (let s = 34 + li * 30; s < (li === 2 ? RAMP : l.len) - 6; s += 24) { const o = l.at(s), w = (Math.floor(s / 24) % 2 ? 1 : -1), d = rnd(11, 17), x = o.p.x - Math.cos(o.yaw) * d * w, z = o.p.z + Math.sin(o.yaw) * d * w, [n, k, r] = big[bi++ % big.length]; if (!clear(x, z, r + 1.5)) continue; const y = Math.max(0, o.p.y - rnd(4, 7)); const b = sec(V(x, y, z)); if (y > 0.8) bookTower(b.at([x, 0, z], [0, rnd(0, 3), 0]), y, r * 1.25, r * 1.1); const g = game.prop(n, { pos: [x, y, z], rot: [0, rnd(0, 6), 0], scale: k, collider: 'none' }); g.mesh.traverse((m) => { m.castShadow = false; }); b.group.attach(g.mesh); later.push(b); } });
    for (let i = 0; i < 60; i++) { const x = rnd(-44, 136), z = rnd(44, -330), h = rnd(3, 16); if (!clear(x, z, 9)) continue; const b = sec(V(x, h / 2, z)); bookTower(b.at([x, 0, z], [0, rnd(0, 3), 0]), h, rnd(5, 9), rnd(4, 7)); later.push(b); }
    const wk = K.workshop({ z0: 90, z1: -640, wallX: -56, floorY: 0, pegs: [-10, -70, -150, -250, -340, -430], windows: [[-55, 40, -40, PI / 2, 0.85], [-55, 40, -110, PI / 2, 0.85], [-55, 40, -300, PI / 2, 0.85], [-55, 40, -390, PI / 2, 0.85], [150, 40, -30, -PI / 2, 1.2], [150, 40, -200, -PI / 2, 1.2], [-10, 44, -636, 0, 1.6]], furniture: false }); wk.children.forEach((m) => { m.receiveShadow = true; });

    // 终点：E 台，门架上架着电缆盘（和下一节对上）
    { const y = 6, z0 = -527, b = sec(V(-13, 6, -548)); b.at([-13, 0, 0]); K.desk(b, y, z0, -590, -22, -4); K.litter(b.group, y, -21, -5, -536, -586, 9, 0.5); later.push(b);
      const F = -550; for (const e of [-1, 1]) b.add('wood', rbox(1.4, 7.4, 4.6, 0.12), [-13 + e * 6.6, y + 3.7, F]); b.add('wood', rbox(14.8, 0.6, 5, 0.12), [-13, y + 7.7, F], [0, 0, 0], 1, 0.25, true);
      const r = b.at([-13, y + 8 + 2.7, F], [0, 0, PI / 2]), RR = 2.7; for (const e of [-1, 1]) { r.add('woodLight', lathe([[0.4, -0.25], [RR - 0.05, -0.25], [RR, -0.2], [RR, 0.2], [RR - 0.05, 0.25], [0.4, 0.25], [0.4, -0.25]], 40), [0, e * 3.7, 0]); for (let i = 0; i < 8; i++) { const a = i * PI / 4; r.add('steelDark', cyl(0.14, 0.12, 10), [Math.cos(a) * 2, e * 4.0, Math.sin(a) * 2]); } r.add('steelDark', new THREE.TorusGeometry(RR - 0.02, 0.06, 6, 40), [0, e * 3.7, 0], [PI / 2, 0, 0]); } const p = [[0.5, -3.5]]; for (let i = 0; i <= 24; i++) { const q = -3.4 + i * 0.28; p.push([2.0, q], [2.16, q + 0.14]); } p.push([0.5, 3.5]); r.add(M('felt', { color: '#e65238' }), lathe(p, 32));
      const br = sec(V(-13, 8, -484)), o = legC.at(RAMP - 2); for (let i = 0; i < 5; i++) br.add('wood', rbox(rnd(0.5, 1.2), 0.24, rnd(1.6, 3.4), 0.05), [-13 + rnd(-1.8, 1.8), o.p.y - 0.4, o.p.z - rnd(0.6, 2)], [rnd(-0.2, 0.3), rnd(-0.3, 0.3), 0]); later.push(br); }
    // 铃铛：跳起来能撞响，没用，但好听
    const bells = [[0, 58], [0, 130], [0, 222], [0, 536], [0, 612]].map(([l, s], i) => { const o = legs[l].at(s), g = new THREE.Group(); g.position.copy(o.p); g.position.y += ROOF + 3.35; g.rotation.y = o.yaw; scene.add(g); const b = K.bag(g); b.add('brass', lathe([[0, 0.42], [0.2, 0.4], [0.3, 0.2], [0.34, -0.1], [0.5, -0.3], [0.46, -0.34], [0.26, -0.1], [0, 0.3]], 24), [0, 0, 0]).add('steelDark', ball(0.1, 10, 8), [0, -0.3, 0]); b.flush(); later.push(put(legs[l], s, (k) => { for (const x of [-3, 3]) k.add('steelDark', cyl(0.09, ROOF + 14, 8), [x, (ROOF + 4.2 - 9.8) / 2, 0]); k.add('steelDark', cyl(0.05, 6, 8), [0, ROOF + 4.1, 0], [0, 0, PI / 2]); })); return { g, s, l, i, hit: false, w: 0 }; });
    cells.forEach((b) => b.flush());
    const batch = groups.filter((g) => g.userData.c);

    // ═════ 灯 ═════
    const head = stage.addLight({ type: 'spot', pos: [0, 9, 0], color: '#ffcf8a', intensity: 1500, distance: 90, target: [0, 6, -20], angle: 0.5 }), warm = stage.addLight({ type: 'point', pos: [0, 12, 0], color: '#ffb870', intensity: 150, distance: 26 });
    const fire = stage.addLight({ type: 'point', pos: [0, 9, 0], color: '#ff8a3c', intensity: 40, distance: 12 }), endL = stage.addLight({ type: 'point', pos: [-9, 16, -540], color: '#ffb468', intensity: 260, distance: 46 }); const cone = fx.lightCone?.();
    fx.motes({ center: V(0, 12, -20), size: V(50, 16, 80), count: 160, color: '#ffd9a0' }); fx.motes({ center: V(-34, 22, -80), size: V(30, 16, 130), count: 160, color: '#bfd0ff' }); fx.motes({ center: V(-13, 14, -420), size: V(40, 18, 160), count: 160, color: '#bfd0ff' });

    // ═════ 纽扣 7 枚：车顶上要跳、要挪才够得着 ═════
    for (const [l, s, x, h] of [[0, 86, 0.9, 1.0], [0, 158, -0.9, 0.9], [0, 270, 0, 2.4], [0, 436, 0.9, 0.9], [0, 584, -0.9, 0.9], [1, 126, 0, 2.5], [2, 82, 0.9, 1.0]]) { const o = legs[l].at(s), p = o.p.clone().add(V(-Math.cos(o.yaw) * x, ROOF + h, Math.sin(o.yaw) * x)); game.collect({ pos: p.toArray(), kind: 'button' }); }

    // ═════ 检查点：跟着车走 ═════
    const CPS = [[0, 22], [0, 152], [0, 384], [0, 524], [1, 22], [2, 22]]; const cps = CPS.map(([l, s]) => { const p = legs[l].at(s).p; return game.checkpoint({ pos: p, radius: 0, spawns: [p, p], killY: -200 }); });
    const reach = (i) => { if (game.checkpointIndex < i) { game.checkpoints[i].pos.copy(T.wagon.position).y += ROOF; flow.reach(i); } };

    // ═════ 能力：按住 = 刹车 / 加压 ═════
    [0, 1].forEach((i) => game.tool(i, { pose: 'aim', onPress(p) { if (S.mode === 'run' && brakeman() === i) sfx('steamHiss', p.pos, { volume: 0.35 }); }, onHold(p) { S.hold[i] = true; } }));
    const brakeman = () => (S.leg === 0 ? 1 : S.leg === 1 ? 0 : -1);
    const wedgeG = new THREE.Group(); scene.add(wedgeG); { const o = legA.at(29.3); wedgeG.position.copy(o.p); wedgeG.rotation.y = o.yaw; const b = K.bag(wedgeG), s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(1.4, 0); s.lineTo(0, 1.1); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 }); g.rotateY(-PI / 2); for (const x of [-0.75, 1.6]) b.add('woodLight', g, [x, 0.02, 0]); b.add('paintRed', new THREE.TorusGeometry(0.3, 0.08, 8, 20), [0, 1.0, 0.3]).add('wood', rbox(3.2, 0.24, 0.3, 0.06), [0, 0.5, 0.3]); b.flush(); }
    const tWedge = game.target({ by: 'needle', kind: 'tap', pos: () => wedgeG.position.clone().setY(wedgeG.position.y + 1.1), range: 30, label: '拔木楔', canUse: () => S.phase === 'play' && !S.wedge, onStart(p) { S.wedge = true; tWedge.enabled = false; sfx('needle', p.pos); flow.tween(0.9, (k) => { wedgeG.position.x = -k * 9; wedgeG.position.y = 6 + 6 * k - 16 * k * k; wedgeG.rotation.z = k * 6; if (k === 1) wedgeG.visible = false; }); go(); } });
    const levG = new THREE.Group(); T.loco.add(levG); levG.position.set(1.0, ROOF, 0.95); { const b = K.bag(levG); b.add('steel', cyl(0.06, 1.0, 10), [0, 0.5, 0]).add('paintRed', ball(0.16, 14, 10), [0, 1.05, 0]).add('steelDark', rbox(0.4, 0.16, 0.6, 0.05), [0, 0.06, 0]); b.flush(); }
    const tLev = game.target({ by: 'magnet', kind: 'tap', pos: () => T.loco.localToWorld(V(1.0, ROOF + 0.9, 0.95)), range: 20, label: '松开刹车杆', canUse: () => S.phase === 'play' && !S.brakeOff, onStart(p) { S.brakeOff = true; tLev.enabled = false; sfx('magnetOn', p.pos); sfx('lever', p.pos); go(); } });
    function go() { if (S.wedge && S.brakeOff && S.mode === 'wait') { S.mode = 'run'; S.v = 0; sfx('trainWhistle', T.loco.position); audio.intensity(0.5); chug ??= audio.loop('gear', { pos: T.loco.position }); } }
    let chug = null;
    // 挂钩
    const SP = EV[0].find((e) => e.k === 'split'), hookPos = (c) => T.cars[c].localToWorld(V(0, 1.3, c ? 3.1 : -3.1));
    const tReel = game.target({ by: 'magnet', kind: 'hold', pos: () => hookPos(L[1].car ? 0 : 1), range: 48, label: '按住：吸回车厢', canUse: () => S.split === 1 && S.far && S.sep > 1.0, onStart(p) { sfx('magnetOn', p.pos); } });
    const tHook = game.target({ by: 'needle', kind: 'tap', pos: () => hookPos(1), range: 30, label: '扎住挂钩！', canUse: () => S.split === 1 && S.far && S.sep < 1.5, onStart(p) { S.split = 2; SP.ok = true; sfx('needle', p.pos); sfx('clang', p.pos); fx.sparks(hookPos(1), null, 26); game.shake(0.3); say('bubu', '扎住了！这回缝了死结！', 1.9); reach(3); } });

    // ═════ 车顶上的走动 ═════
    const _f = V(), _w = V();
    function ride(p, dt) {
      const l = L[p.id], inp = p.input, cy = game.shared?.yaw ?? PI, car = T.cars[l.car], Y = car.rotation.y; l.duck = Math.max(0, l.duck - dt); l.stun = Math.max(0, l.stun - dt);
      const fx0 = Math.sin(cy), fz0 = Math.cos(cy), k = 4.8 * (l.stun > 0 ? 0.25 : l.duck > 0 ? 0.5 : 1), wx = (-fz0 * inp.x - fx0 * inp.y) * k, wz = (fx0 * inp.x - fz0 * inp.y) * k, lx = wx * Math.cos(Y) - wz * Math.sin(Y), lz = wx * Math.sin(Y) + wz * Math.cos(Y), am = Math.hypot(lx, lz);
      l.x = clamp(l.x + lx * dt, -1.08, 1.08); l.z += lz * dt; const lo = l.car ? -2.55 : -2.6, hi = l.car ? 2.6 : 1.1;
      if (S.sep < 0.9 && l.car === 0 && l.z < lo) { l.car = 1; l.z = 2.58; } else if (S.sep < 0.9 && l.car === 1 && l.z > hi) { l.car = 0; l.z = -2.58; } else l.z = clamp(l.z, lo, hi);
      if (inp.jump && l.stun <= 0 && (l.h <= 0 || l.n < 2)) { l.n = l.h <= 0 ? 1 : 2; l.vh = l.n === 1 ? 9.4 : 7.8; l.h = Math.max(l.h, 0.001); l.duck = 0; p.avatar.jump(l.n === 2); sfx(l.n === 2 ? 'doubleJump' : 'jump', p.pos); }
      if (inp.dash && l.h <= 0 && l.duck <= 0.1) { l.duck = 0.85; sfx('dash', p.pos, { volume: 0.7 }); game.vibrate(p.id, 25); }
      if (l.h > 0) { l.vh -= (l.vh > 0 ? 26 : 34) * dt; l.h += l.vh * dt; if (l.h <= 0) { l.h = 0; p.avatar.land(Math.min(1, -l.vh / 14)); l.vh = 0; l.n = 0; sfx('land', p.pos, { volume: 0.4 }); } }
      const m = players[1 - p.id], q = L[1 - p.id]; if (m.alive && q.car === l.car) { const dx = l.x - q.x, dz = l.z - q.z, d = Math.hypot(dx, dz); if (d < 0.75 && d > 1e-3 && Math.abs(l.h - q.h) < 1) { l.x += dx / d * (0.75 - d) * 0.5; l.z += dz / d * (0.75 - d) * 0.5; } }
      car.updateMatrixWorld(); p.pos.set(l.x, ROOF + l.h - (l.duck > 0 ? 0.12 : 0), l.z).applyMatrix4(car.matrixWorld); if (am > 0.3) { const want = Math.atan2(wx, wz); l.face = want; l.ft = 0.8; } else if (S.split === 1 || (l.ft = (l.ft ?? 0) - dt) < 0) l.face = S.split === 1 ? Math.atan2(hookPos(1).x - p.pos.x, hookPos(1).z - p.pos.z) : cy; /* 脱钩时一停下就回头看着缺口，能力才瞄得到身后的挂钩 */ if (l.face !== undefined) p.yaw += Math.atan2(Math.sin(l.face - p.yaw), Math.cos(l.face - p.yaw)) * (1 - Math.exp(-dt * 12));
      p.vel.set(wx, l.vh, wz); p.grounded = l.h <= 0; p.pose(l.duck > 0 ? 'sit' : S.done ? 'celebrate' : null);
    }

    // ═════ 每帧 ═════
    const cam = { yaw: PI, c: V(), zoom: 0, low: 0 }, _o = {}, _o2 = {}, _q = V(); let cull = 0, clack = 0, smokeT = 0;
    const FAIL = [['tietie', '撞了。倒车，重来。'], ['bubu', '我的牙都要震掉了！'], ['tietie', '保险不赔这个。'], ['bubu', '再来再来！']];
    const TIPS = { junk: '木头归小狐狸扎，铁归铁皮的吸。早点动手。', slow: '拐弯之前就按住，别等拐了再按。', bridge: '一个拉桥，一个刹车。急什么。', gate: '亮绿灯再过。没亮就按住刹车。', boost: '两个人都按住，一直按到飞起来。', fork: '路牌在岔口前面。看完再扳。' };
    function crash(back, line, e) { if (e) { e.fail = (e.fail ?? 0) + 1; if (e.fail > 1 && !line) line = TIPS[e.k]; } S.mode = 'back'; S.back = Math.max(S.leg ? 14 : 20, S.s - back); S.v = -1; S.fails++; S.tip = 0; const p = T.cars[S.leg === 1 ? 1 : 0].position; game.shake(0.7); sfx('clang', p, { pitch: 0.7 }); sfx('trainWhistle', p, { volume: 0.7, pitch: 0.9 }); fx.sparks(V(p.x, p.y + 1.5, p.z), null, 30); fx.dust(p, 3); if (line) say('clock', line, 2.6); else { const f = FAIL[(S.fails - 1) % FAIL.length]; say(f[0], f[1], 1.6); } }
    function step(dt, t) {
      const list = EV[S.leg], hold = S.hold.slice(); S.hold[0] = S.hold[1] = false; const bm = brakeman(), f0 = front(); S.brake = damp(S.brake, bm >= 0 && hold[bm] && S.mode === 'run' ? 1 : 0, 9, dt);
      // ── 速度 ──
      if (S.mode === 'run') {
        let want = speed(S.leg, S.s); if (S.leg < 2) want = lerp(want, 1.5, S.brake); if (S.split === 1) want = f0 > SP.s1 + 14 ? 0 : f0 > SP.s1 ? 0.7 : Math.min(want, 4.8);
        if (S.leg === 2 && f0 > EV[2].at(-1).s) { S.boost = damp(S.boost, (hold[0] ? 0.5 : 0) + (hold[1] ? 0.5 : 0), 3, dt); want += S.boost * 5; }
        S.v = damp(S.v, want, want < S.v ? 2.6 : S.leg === 2 ? 1.7 : 1.0, dt);
      } else if (S.mode === 'side') { S.v = damp(S.v, 6.5, 2, dt); if (f0 > S.side.s + 24.5) crash(f0 - S.side.s + 30, (S.side.fail ?? 0) > 1 ? null : S.side.gag, S.side); }
      else if (S.mode === 'back') { S.v = damp(S.v, -10, 2.4, dt); if (S.side && f0 < S.side.s - 0.2) S.side = null; if (S.s <= S.back + 2.5) { S.v = damp(S.v, -1, 12, dt); } if (S.s <= S.back) { S.mode = 'run'; S.v = 0; } }
      else if (S.mode === 'fly') S.v = damp(S.v, 17, 2, dt); else if (S.mode === 'slide') { S.v = Math.max(0, S.v - dt * 7.2); if (STOP - S.s < 5) S.v = Math.min(S.v, Math.max(0, (STOP - S.s) * 1.5)); if (Math.random() < dt * 30) fx.sparks(V(T.loco.position.x + rnd(-1, 1), 6.1, T.loco.position.z), null, 5); if (S.v < 0.25 || S.s >= STOP - 0.1) { S.v = 0; if (!S.done) arrive(); } }
      else if (S.mode === 'turn') { S.v = damp(S.v, 0, 6, dt); S.turnK += dt; if (S.turnK > 0.7 && !S.flipped) { S.flipped = true; S.s = legs[S.leg].len - S.s; S.leg++; S.v = 0; sfx('railClank', T.loco.position); } if (S.turnK > 2.4) { S.mode = 'run'; S.flipped = false; S.turnK = 0; sfx('trainWhistle', T.loco.position, { pitch: 1.1 }); } }
      const ds = S.v * dt; S.s += ds; const f = front();
      // ── 事件 ──
      if (S.mode === 'run') for (const e of list) {
        if (e.k === 'junk' && !e.ok && f > e.s - 1.1 && f < e.s + 3) { crash(17, null, e); e.g.position.copy(e.home); fx.burst(e.home, '#ffd27a', 16); break; }
        if (e.k === 'fork' && f0 <= e.s && f > e.s && e.set !== e.main) { S.side = e; S.mode = 'side'; say('bubu', '不对不对！走错了！', 1.4); break; }
        if (e.k === 'slow' && f > e.s && f < e.s1 + 4 && S.v > e.lim + 0.5 + 0.35 * Math.min(3, e.fail ?? 0)) { S.tip += dt * 1.15; if (S.tip > 1.25) { crash(f - e.s + 16, null, e); if (e.fail === 1) say('tietie', '弯太急。下回按住刹车。', 1.9); break; } } else if (e.k === 'slow' && f > e.s && f < e.s1) S.tip = Math.max(0, S.tip - dt * 2);
        if (e.k === 'bridge' && !e.ok && f > e.s - 0.6) { crash(20, null, e); break; }
        if (e.k === 'gate') { if (f > e.s - 1 && f < e.s + 15) e.lock = true; else if (f > e.s + 15) e.ok = true; if (f0 <= e.s - 0.6 && f > e.s - 0.6 && e.y < 3.2) { e.lock = false; crash(13, null, e); break; } }
        if (e.k === 'boost' && f > RAMP - 1) { if (S.v < 13.6 - 0.4 * Math.min(4, e.fail ?? 0)) { crash(f - e.s + 26, null, e); if (e.fail === 1) say('tietie', '不够快。两个人都得按住。', 2); } else { S.mode = 'fly'; game.slowmo(0.42, 1.0); game.shake(0.4); sfx('launch', T.loco.position); sfx('trainWhistle', T.loco.position, { pitch: 1.25 }); say('bubu', '飞——起——来——了——', 1.8); } break; }
      }
      if (S.mode === 'fly' && f > LAND) { S.mode = 'slide'; S.v = 13; game.shake(1); sfx('explosion', T.loco.position, { volume: 0.7 }); sfx('clang', T.loco.position, { pitch: 0.6 }); fx.dust(T.loco.position, 5); fx.shockwave(V(T.loco.position.x, 6.2, T.loco.position.z), 7, '#ffcf8a'); players.forEach((p) => game.vibrate(p.id, 300)); }
      const br = list === EV[0] ? BR : null; if (br) { if (bubu.active === br.t) { br.kv = Math.min(1, br.kv + dt / 3.4); if (!br.told) { br.told = true; } if (Math.random() < dt * 5) sfx('crank', br.g.parent.position, { volume: 0.5 }); } else if (!br.ok) br.kv = Math.max(0, br.kv - dt / 7); if (br.kv >= 1 && !br.ok) { br.ok = true; br.t.enabled = false; const q = br.g.parent.position; sfx('clang', q); fx.dust(q, 3); game.shake(0.3); } br.g.rotation.x = -(1 - smooth(br.kv)) * 1.35; }
      for (const e of list) { if (e.k === 'gate') { const ph = ((t + e.ph) % e.per) / e.per, up = e.ok || e.lock || ph < 0.6; e.y = damp(e.y ?? 6, up ? 6.6 : 0, up ? 5 : 9, dt); e.g.position.y = e.y; const g = e.ok || e.lock || (ph < 0.44); e.lm.emissive.set(g ? '#30ff60' : ph < 0.6 && up ? '#ffc030' : '#ff2a10'); if (!up && !e.dn) { e.dn = true; sfx('bossStomp', e.g.parent.position, { volume: 0.3, pitch: 1.4 }); } if (up) e.dn = false; } if (e.k === 'fork') { const a = e.set > 0 ? 0 : PI; e.ang = damp(e.ang, a, 9, dt); e.arrow.rotation.z = e.ang; const near = e.s - f < 40 && e.s > f; e.am.emissiveIntensity = near ? 3 + Math.sin(t * 8) * 1.4 : 1.6; } }
      // ── 脱钩 ──
      if (S.leg === 0 && S.split === 0 && f > SP.s && S.mode === 'run') { S.split = 1; S.sv = 3.4; sfx('clang', hookPos(1)); sfx('railClank', hookPos(1)); fx.sparks(hookPos(1), null, 30); game.shake(0.5); const w = L[0].car ? 'bubu' : L[1].car ? 'tietie' : 'bubu'; say(w, '喂喂喂！后面这节掉队了！', 1.8); say('tietie', '挂钩松了。我来吸。', 1.5); }
      if (S.split === 1) { const pull = tietie.active === tReel; S.sv = damp(S.sv, pull ? -3.0 : S.sep < 9 ? 1.5 : 0, 2.6, dt); S.sep = clamp(S.sep + S.sv * dt, 0.75, 11); if (S.sep > 4) S.far = true; /* 先真的掉队，才谈得上吸回来 */ if (S.sep <= 0.75 && S.sv < 0) S.sv = 0; } else if (S.sep > 0) S.sep = Math.max(0, S.sep - dt * 4);
      // ── 换向 ──
      if (S.mode === 'run' && S.leg < 2 && f > legs[S.leg].len - 7) { S.mode = 'turn'; S.turnK = 0; sfx('steamHiss', T.loco.position); game.shake(0.25); if (S.leg === 0) { say('clock', '前面没路了。倒着开吧。', 1.9); say('bubu', '那我管刹车！你管道岔！', 1.8); } else { say('tietie', '坏消息，刹车掉了。', 1.6); say('bubu', '……好消息呢？', 1.3); } }
      if (S.leg === 1 && S.mode === 'run') reach(4); if (S.leg === 2 && S.mode === 'run') reach(5);
      return ds;
    }
    function placeCars(dt, t) {
      const D = DIR[S.leg], P = [S.s + D * HALF, S.s - D * (HALF + S.sep)]; T.cars.forEach((g, i) => { const o = track(P[i], _o); g.position.copy(o.p); const w = Math.min(1, Math.abs(S.v) / 7), fl = S.mode === 'fly' ? 1 : 0; g.position.y += Math.abs(Math.sin(t * 13 + i * 2)) * 0.025 * w; g.rotation.set(-o.pitch * D, o.yaw + (D < 0 ? PI : 0), Math.sin(t * 6.4 + i) * 0.012 * w + S.tip * 0.2 * (i ? 0.9 : 1) + fl * Math.sin(t * 5) * 0.04, 'YXZ'); g.updateMatrixWorld(); });
      players.forEach((p, i) => { L[i].sp = P[L[i].car] + D * L[i].z; });
    }
    const view = { yaw: PI, update(c, dt) {
      const o = legs[S.leg].at(S.s + 5, _o), o1 = track(S.s - S.sep * 0.5, _o2), flip = S.mode === 'turn' && !S.flipped ? smooth(clamp(S.turnK / 0.7, 0, 1)) * PI * 0.5 : S.mode === 'turn' ? PI * 0.5 - PI * 0.5 - (1 - smooth(clamp((S.turnK - 0.7) / 0.9, 0, 1))) * PI * 0.5 : 0;
      const want = o.yaw + flip, snap = dt === 0 || cam.snap; cam.snap = false; cam.yaw += Math.atan2(Math.sin(want - cam.yaw), Math.cos(want - cam.yaw)) * (snap ? 1 : 1 - Math.exp(-dt * (S.mode === 'turn' ? 14 : 3.4))); if (game.shared) game.shared.yaw = S.mode === 'turn' ? legs[S.leg].at(S.s).yaw : cam.yaw; else this.yaw = cam.yaw;
      const tun = S.leg === 0 && S.s > 222 && S.s < 330 ? 1 : 0; cam.low = damp(cam.low, tun, 2, dt || 0.016); cam.zoom = damp(cam.zoom, S.mode === 'fly' ? 1 : S.leg === 2 ? 0.45 : 0, 2, dt || 0.016); cam.c.lerp(o1.p, snap ? 1 : 1 - Math.exp(-dt * 11));
      const spread = S.sep * 0.75, d = 12.6 + spread + cam.zoom * 3.5 - cam.low * 1.6, h = 8.4 + spread * 0.6 - cam.low * 1.9 - cam.zoom * 1.4, sx = Math.sin(cam.yaw), sz = Math.cos(cam.yaw), side = cam.zoom * 2.4 * (S.mode === 'fly' ? 2 : 0.4);
      c.position.set(cam.c.x - sx * d - sz * side, cam.c.y + h, cam.c.z - sz * d + sx * side); c.lookAt(cam.c.x + sx * 8.5, cam.c.y + 2.6, cam.c.z + sz * 8.5); c.fov = 47 + Math.max(0, S.v - 6) * 1.1; c.updateProjectionMatrix(); if (S.v > 9) { c.position.x += Math.sin(game.time * 31) * 0.03; c.position.y += Math.sin(game.time * 37) * 0.03; } c.updateMatrixWorld();
    } };

    game.add({ update(dt, t) {
      // 被横梁撞一下会松手：只要还按着，就替他重新抓住
      for (const [p, h] of [[tietie, tReel], [bubu, BR.t]]) if (p.input.abilityDown && !p.active && p.candidate === h) p.input.ability = true;
      const ds = step(dt, t); placeCars(dt, t); T.roll(ds * DIR[S.leg]);
      // 人一直在车上：复活、传送后自动挂回来
      players.forEach((p, i) => { if (p.alive && p.rider !== ride) p.rider = ride; const l = L[i], c = T.cars[l.car]; for (const k of cps) { k.spawns[i].set(l.x, ROOF, l.z).applyMatrix4(c.matrixWorld); } });
      // 横梁、铃铛
      const D = DIR[S.leg]; for (const e of EV[S.leg]) if (e.k === 'beam' && S.mode !== 'back') players.forEach((p, i) => { const l = L[i]; if (!p.alive || S.side || Math.abs(l.sp - e.s) > 0.45) return; const cy = game.shared?.yaw ?? PI, car = T.cars[l.car], Y = car.rotation.y, sx = -Math.cos(cy) * (l.x * Math.cos(Y)) + Math.sin(cy) * (-l.x * Math.sin(Y)), hit = e.kind === 'low' ? l.h < 0.55 : e.kind === 'high' ? l.h + (l.duck > 0 ? 0.6 : 1.15) > 1.02 : e.kind === 'left' ? sx < 0.12 : sx > -0.12; if (hit && p.hurt(1)) { l.stun = 0.5; l.vh = 3; l.h = Math.max(l.h, 0.01); fx.burst(V(p.pos.x, p.pos.y + 0.8, p.pos.z), '#ffe0a0', 14); if (!e.told) { e.told = true; if (e.kind === 'low') say('clock', '低的要跳。', 1.3); if (e.kind === 'high') say('clock', '高的要趴下。按“冲”。', 1.6); } } });
      for (const b of bells) { b.w *= Math.exp(-dt * 1.6); b.g.rotation.x = Math.sin(t * 11) * b.w; if (b.l === S.leg && !b.hit) players.forEach((p, i) => { if (Math.abs(L[i].sp - b.s) < 0.7 && L[i].h > 1.35) { b.hit = true; b.w = 0.9; S.bells++; sfx('noteBell', b.g.position, { pitch: [1, 1.125, 1.25, 1.5, 2][b.i] }); fx.burst(b.g.position, '#ffe2a0', 12); if (S.bells === 5) { say('clock', '五个铃全撞了。没有奖品。', 2.2); fx.confetti(p.pos); } } }); }
      // 烟、光、声音
      if ((smokeT -= dt * (0.6 + Math.abs(S.v) * 0.35)) < 0 && S.mode !== 'wait') { smokeT = 0.55; const p = T.loco.localToWorld(_q.set(0, 4.3, 2.0)); fx.smoke(p.clone()); if (S.v > 1 && (clack = (clack + 1) % 2) === 0) sfx('trainChug', p, { volume: 0.5, pitch: 0.9 + S.v * 0.03 }); }
      T.loco.localToWorld(head.position.set(0, 2.6, 3.2)); T.loco.localToWorld(head.target.position.set(0, 0.6, 22)); T.loco.localToWorld(fire.position.set(0, 2.4, -3.4)); fire.intensity = 34 + Math.sin(t * 17) * 8; warm.position.set(cam.c.x, cam.c.y + 9, cam.c.z); T.lampM.emissiveIntensity = 9 + Math.sin(t * 21) * 0.8;
      if (cone) { cone.visible = true; const a = head.position, b = _q.copy(head.target.position).sub(a).normalize(); cone.set(a, b, 20, 0.32, 0.55); }
      if (S.brake > 0.4 && S.v > 1.6 && S.mode === 'run') { if (Math.random() < dt * 24) { const c = T.cars[S.leg === 1 ? 1 : 0]; fx.sparks(c.localToWorld(_q.set(Math.random() < 0.5 ? 1.2 : -1.2, 0.1, rnd(-1.6, 1.6))).clone(), null, 3); } }
      chug?.volume?.(clamp(Math.abs(S.v) / 9, 0.05, 0.8)); chug?.pitch?.(0.8 + Math.abs(S.v) * 0.05);
      // 远处不画
      if ((cull -= dt) < 0) { cull = 0.2; const c = game.cut ? game.cut.camera.position : cam.c, far = game.cut ? 150 : 92; for (const g of batch) g.visible = Math.hypot(g.userData.c.x - c.x, g.userData.c.z - c.z) < far; for (const l of EV) for (const e of l) { const g = e.k === 'junk' ? e.g : e.ag ?? (e.k === 'gate' || e.k === 'bridge' ? e.g.parent : null); if (g && !(e.k === 'junk' && e.ok)) g.visible = Math.hypot(g.position.x - c.x, g.position.z - c.z) < far; } }
      // 到检查点
      if (S.leg === 0 && S.mode === 'run') { if (S.s > 154) reach(1); if (S.s > 386) reach(2); }
    } });
    function arrive() { S.done = true; S.mode = 'stop'; chug?.stop?.(); chug = null; audio.intensity(0.3); game.objective(''); fx.poof(T.loco.position); sfx('steamHiss', T.loco.position); sfx('creak', V(-13, 16, -550));
      flow.tween(0.9, () => {}).then(() => flow.end([{ from: [-2.6, 10.6, -529], to: [-3.6, 9.4, -531], look: [-12.5, 9.6, -546], lookTo: [-12.5, 12.6, -549], time: 4, say: [['bubu', '我们……飞过来了！', 1.6], ['tietie', '准点到站。', 1.4]] }])); }

    // ═════ 台词、任务、提示 ═════
    const live = (f) => () => S.phase === 'play' && !S.done && f(), nearEv = (l, i, d) => () => S.leg === l && EV[l][i].s - front() < d && EV[l][i].s > front();
    const cue = (l, i, d, fn) => flow.once(live(nearEv(l, i, d)), fn);
    flow.once(live(() => S.mode === 'run'), () => { say('bubu', '开动啦！我管路牌！', 1.5); say('tietie', '我管刹车，和铁疙瘩。', 1.7); });
    cue(0, 1, 20, () => say('bubu', '低梁！准备跳！', 1.4)); cue(0, 2, 24, () => say('tietie', '那是软木塞。吸不动，你扎。', 1.8)); cue(0, 3, 32, () => say('bubu', '牌子写着，车站往右！', 1.6)); cue(0, 4, 20, () => say('tietie', '高梁。按“冲”，趴下。', 1.6)); cue(0, 5, 18, () => say('tietie', '急弯。我刹住。', 1.3)); cue(0, 6, 22, () => say('bubu', '隧道！有靴子！往另一边躲！', 1.8));
    cue(0, 11, 38, () => { say('tietie', '两个岔口挨着，牌子也挨着。', 1.9); }); cue(0, 13, 36, () => { say('bubu', '桥还翘着！我拉它，你慢点开！', 2); }); cue(1, 3, 30, () => say('tietie', '闸门一上一下。看准再过。', 1.8)); cue(2, 8, 30, () => { say('bubu', '桥断了！！', 1); say('tietie', '那就别减速。一起按住！', 1.6); });
    flow.hint(live(() => S.mode === 'wait'), 'clock', '木楔归小狐狸，刹车杆归铁皮的。都松开才走。'); flow.hint(live(() => S.split === 1), 'clock', '铁皮的按住吸，靠近了小狐狸扎挂钩。', 25);
    function goal() {
      if (S.phase !== 'play' || S.done) return null; const f = front(); if (S.mode === 'wait') return !S.wedge && !S.brakeOff ? '布布：“飞针”拔木楔  铁铁：“磁力”松刹车杆' : S.wedge ? '铁铁：用“磁力”松开刹车杆' : '布布：用“飞针”拔掉车轮下的木楔';
      if (S.mode === 'back') return '倒车重来，看准了再过'; if (S.mode === 'side') return '走错了……'; if (S.mode === 'fly' || S.mode === 'slide') return '抓紧！！'; if (S.mode === 'turn') return S.leg === 0 || S.leg === 1 && S.flipped ? '换手：布布按住=刹车，铁铁扳道岔' : '刹车没了！看路！';
      if (S.split === 1) return !S.far ? '后面那节掉队了！' : S.sep < 1.5 ? '布布：快扎住挂钩！' : tietie.active === tReel ? '铁铁：按住别松  布布：小心横梁' : '铁铁：按住“磁力”，把车厢吸回来';
      const e = EV[S.leg].find((q) => (q.s1 ?? q.s) > f - 1 && !q.ok && q.k !== 'split' && !(q.k === 'gate' && q.lock) && !(q.k === 'fork' && q.set === q.main) && q.s - f < 38); const sw = S.leg === 1 ? '铁铁' : '布布', bk = S.leg === 1 ? '布布' : '铁铁', key = S.leg === 1 ? '飞针' : '磁力';
      if (S.leg === 2 && f > EV[2].at(-1).s - 14) return '两人一起按住“飞针”和“磁力”，冲过断桥！'; if (!e) return S.leg === 1 ? '倒着开：布布按住=刹车，铁铁扳道岔' : S.leg === 2 ? '刹车没了！看路！' : '看前面：路牌、横梁、铁轨上的东西';
      if (e.k === 'junk') return e.by === 'needle' ? '布布：扎走铁轨上的软木塞' : '铁铁：吸走铁轨上的铁疙瘩'; if (e.k === 'fork') return `${sw}：看路牌，扳箭头`; if (e.k === 'beam') return e.kind === 'low' ? '低梁：按“跳”' : e.kind === 'high' ? '高梁：按“冲”趴下' : e.kind === 'left' ? '靴子在左边，往右躲' : '靴子在右边，往左躲'; if (e.k === 'slow') return `${bk}：按住“${key}”刹车，过急弯`; if (e.k === 'bridge') return '布布：按住拉桥  铁铁：按住刹车等一等'; if (e.k === 'gate') return `${bk}：按住“${key}”刹车，绿灯再过`; return null;
    }
    let gt = 0; game.add({ update(dt) { if ((gt += dt) < 0.2) return; gt = 0; const g = goal(); if (g && g !== game.objectiveText) game.objective(g); } });

    // ═════ 开场 ═════
    placeCars(0, 0); cam.snap = true; game.shareView(view);
    flow.start([
      { from: [9, 11, 1], to: [7, 9.4, -4], look: [0, 8, 4], lookTo: [0, 8, 6], time: 3.4, say: ['bubu', '真的能坐！我要坐车顶！', 1.8] },
      { from: [16, 22, 26], to: [12, 20, 22], look: [0, 6, -30], lookTo: [6, 6, -60], time: 4, say: ['clock', '绕工坊一圈，免票。刹车不太灵。', 2.6] },
    ], () => { S.phase = 'play'; });

    // ═════ 调试 ═════
    const at = (leg, s) => { S.leg = leg; S.s = s; S.v = 5; S.mode = 'run'; S.side = null; S.wedge = S.brakeOff = true; wedgeG.visible = false; tWedge.enabled = tLev.enabled = false; for (let l = 0; l <= leg; l++) for (const e of EV[l]) if (l < leg || (e.s1 ?? e.s) < s + FRONT) { e.ok = true; if (e.k === 'junk') { e.g.visible = false; e.t.enabled = false; } if (e.k === 'fork') e.set = e.main; if (e.k === 'bridge') { e.kv = 1; e.g.rotation.x = 0; e.t.enabled = false; } if (e.k === 'split') { S.split = 2; S.sep = 0; } } placeCars(0, 0); cam.snap = true; cull = 0; };
    game.x1c = { S, L, EV, legs, RAMP, LAND, STOP, front, at, solve: { start() { at(0, 22); }, all() { EV.forEach((l) => l.forEach((e) => { e.ok = true; if (e.k === 'fork') e.set = e.main; if (e.k === 'junk') e.g.visible = false; })); BR.kv = 1; S.split = 2; } }, goto(i) { S.phase = 'play'; if (i > 0) at(...CPS[i]); game.warp(i); } };
  },
};
