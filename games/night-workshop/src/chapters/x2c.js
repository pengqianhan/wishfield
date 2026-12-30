// 第二章加长：报时鸟剧场。规则只有一条——灯笼落地的那一拍，站在同色的格子上（铃和锣用能力键）。
// 验票进场 → 试音（顺便量出电视延迟）→ 学唱 → 互相报谱 → 跳房子 → 大幕掉了，听拍子拉绳 → 正式演出 → 电梯
import * as THREE from 'three';
import { createFlow } from './x-kit.js';
import { createBuilder, Batch, reseed, v3, rbox, cylG, torus, ball, clamp, damp, lerp, smoothstep, rnd, PI, TAU } from './x2a-kit.js';
import { Song, parse, semi, PHRASES, FINALE, DANCES, CALLS, BASS, PLATE, BELL, GONG, SPB } from './x2c-tune.js';
import { theatre, Floor, Falling, Crowd, createMadam, drawRoll, instanced, glowMat, cellPos, COLORS, BELL_AT, GONG_AT, MADAM, SY, ROWS, FRONT } from './x2c-set.js';

const { sin, cos, abs, min, max, hypot, floor, round } = Math;
const MINE = ['#ff9d3c', '#46dcc8'];

export default {
  id: 'x2c', index: 2, title: '报时鸟剧场', subtitle: '今晚，你们就是乐队', music: null,
  assets: [],

  build(game) {
    reseed(77);
    const { scene, world, mats, stage, players, fx, audio } = game, [B, T] = players;
    const flow = createFlow(game), K = createBuilder(game, flow);
    const say = (...a) => game.say(...a), sfx = (n, pos, o = {}) => audio.sfx(n, { pos, ...o });
    game.speaker('madam', { name: '布谷夫人', svg: MADAM, voice: 'bubu', pitch: 0.66 });
    const S = { act: 0, gen: 0, show: 0, hype: 0.1, ropeK: 0, exit: false, off: [0, 0], cal: [[], []], song: null, share: false, dark: 0, ratio: 0, pads: [false, false], beat: 0 };
    const MOOD = { background: '#0b0508', fog: ['#1d0d14', 34, 90], hemi: ['#ffd9b8', '#3a1016', 0.5], sun: { color: '#ffe3bd', intensity: 2.5, dir: [0.25, 1, 0.75] }, exposure: 1.14, bloom: { strength: 0.55, threshold: 1 }, dof: { focusRange: 12, strength: 0.45 }, vignette: 0.45, env: 0.45 };
    const DARK = { ...MOOD, hemi: ['#6f86c8', '#140a16', 0.34], sun: { color: '#7f97d8', intensity: 0.5, dir: [0.25, 1, 0.75] }, fog: ['#0a0a18', 34, 90], env: 0.2 };
    stage.setMood(MOOD);

    K.area('H', 12, -20, 60); K.area('S', -20, -40, 60);
    const G = theatre(game, K), PS = K.parent('S'), floorG = new Floor(game, PS), fall = new Falling(PS), crowd = new Crowd(game, K.parent('H')), madam = createMadam(game, PS); madam.root.position.set(0, SY + 4.7, -36.4); madam.out = 0; Object.assign(S, { G, crowd, madam });
    K.reg('S'); game.setPath([[0, 0, 9], [0, 0, -14], [0, 1.6, -24], [0, 1.6, -38]]);
    const spawn = (i) => (i === 4 ? [[-5, SY + 0.1, -21.4], [5, SY + 0.1, -21.4]] : [[-4.5, SY + 0.1, ROWS[1]], [4.5, SY + 0.1, ROWS[1]]]), cp = (pos, spawns, killY) => game.checkpoint({ pos, radius: 0, spawns, killY });
    cp([0, 0, 7], [[-1.6, 0.1, 7.2], [1.6, 0.1, 7.2]], -3); for (let i = 1; i < 6; i++) cp([0, SY, ROWS[1]], spawn(i), -3);
    for (const p of [[-13.4, 0.9, 7.6], [11.6, 2.4, -12.4], [-8, 5.2, -17], [8, 5.2, -17], [-11, SY + 0.9, -34], [11, SY + 0.9, -34]]) game.collect({ pos: p });

    // ---------- 验票口 ----------
    const pads = [-1, 1].map((s, i) => game.pad({ pos: [s * 1.5, 0.05, 2.6], radius: 0.95, onPress: () => { S.pads[i] = true; if (S.pads[0] && S.pads[1]) openGate(); }, onRelease: () => { S.pads[i] = false; } }));
    const posts = K.rig((b) => { for (const s of [-2.6, 2.6]) { b.add('brass', cylG(0.42, 0.1, 20), [s, 0.08, 0]); b.add('brass', cylG(0.08, 1.7, 12), [s, 0.9, 0]); b.add('brass', ball(0.17, 14, 10), [s, 1.82, 0]); } }, { parent: K.parent('H') }); posts.position.z = 0.4;
    const rope = K.rig((b) => { const pts = []; for (let i = 0; i <= 12; i++) { const u = i / 12; pts.push(new THREE.Vector3(5.2 * u, -sin(u * PI) * 0.5, 0)); } b.add(mats.get('felt', { color: '#b01528' }), new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.1, 8)); }, { parent: K.parent('H') }); rope.position.set(-2.6, 1.55, 0.4); const ropeCol = K.hit([0, 1.5, 0.4], [5.2, 3, 0.3], { noCam: true }); let gateK = 0;
    const openGate = () => { if (S.gate) return; S.gate = true; ropeCol.enabled = false; sfx('lever', posts.position); sfx('applause', v3(0, 2, -4), { volume: 0.35 }); say('madam', '没票？那就上台演出，抵票钱！', 2.4); game.objective('踩着乐池里的鼓，跳上舞台'); };
    // 爆米花：没用，但是会炸
    const corn = K.rig((b) => { b.add('paper', new THREE.CylinderGeometry(0.75, 0.55, 1.5, 20, 1), [0, 0.75, 0]); for (let i = 0; i < 10; i += 2) { const a = (i / 10) * TAU; b.add('paintRed', rbox(0.3, 1.44, 0.03, 0.01), [cos(a) * 0.66, 0.75, sin(a) * 0.66], [0, -a + PI / 2, 0]); } for (let i = 0; i < 26; i++) { const a = rnd(0, TAU), r = rnd(0, 0.55); b.add(mats.get('paint', { color: i % 3 ? '#fff1c8' : '#ffd070' }), ball(rnd(0.14, 0.22), 7, 5), [cos(a) * r, 1.5 + (0.55 - r) * 0.6, sin(a) * r]); } }, { parent: K.parent('H') }); corn.position.set(-3.6, 0, 7.8); K.hit([-3.6, 0.8, 7.8], [1.4, 1.6, 1.4], { surface: 'paper' }); let pops = 0;
    for (const by of ['needle', 'magnet']) game.target({ by, kind: 'tap', pos: v3(-3.6, 1.8, 7.8), range: 4.2, label: '戳爆米花', onStart: () => { fx.burst(v3(-3.6, 2.2, 7.8), '#ffe9b0', 40); sfx('bubblePop', corn.position, { pitch: 0.8 + (pops % 4) * 0.2 }); if (++pops === 3) say('madam', '剧场内禁止投喂狐狸！', 2); } });

    // ---------- 灯 ----------
    const front = [-1, 1].map((s) => stage.addLight({ pos: [s * 7, SY + 7.4, -17.4], color: '#ffd8a4', intensity: 420, distance: 32 })), back = stage.addLight({ pos: [0, SY + 9, -33], color: '#7fa4ff', intensity: 160, distance: 20 }), hall = stage.addLight({ pos: [0, 9, -2], color: '#ffb27a', intensity: 260, distance: 26 }), shaft = stage.addLight({ pos: [0, SY + 3.4, -37.4], color: '#ffc27a', intensity: 0, distance: 14 });
    K.flush();
    const pips = instanced(ball(0.2, 12, 8), glowMat(new THREE.MeshStandardMaterial({ color: '#2a1a0a' })), 8, PS);

    // ---------- 声音 ----------
    const NOTE = ['noteBell', 'noteWood'], voice = (n, vol = 1) => { if (n.kind === 'hit') { if (n.who) { sfx('noteString', GONG_AT, { pitch: semi(GONG), volume: 1.1 * vol }); sfx('clang', GONG_AT, { pitch: 0.5, volume: 0.35 * vol }); } else sfx('noteBell', BELL_AT, { pitch: semi(BELL), volume: vol }); } else sfx(NOTE[n.who], cellPos(n.cell), { pitch: semi(n.n), volume: vol }); };
    const cuckoo = () => { sfx('noteWood', madam.root.position, { pitch: semi(7) }); flow.wait(0.3).then(() => sfx('noteWood', madam.root.position, { pitch: semi(3) })); madam.flap = 1; };
    const where = (n) => (n.kind === 'hit' ? (n.who ? GONG_AT : BELL_AT) : cellPos(n.cell)), colorOf = (n) => (n.kind === 'hit' ? MINE[n.who] : S.dance ? MINE[n.who] : COLORS[n.cell[0]]);

    // ---------- 判定 ----------
    const cellOf = (p) => { if (!p.alive || p.pos.y < SY - 0.4 || p.pos.y > SY + 3.4) return null; const c = floor(p.pos.x / 3 + 3), r = ROWS.findIndex((z) => abs(p.pos.z - z) <= 1.5); return c < 0 || c > 5 || r < 0 ? null : [c, r]; };
    const env = {
      off: S.off, on: (who, cell) => { const c = cellOf(players[who]); return !!c && c[0] === cell[0] && c[1] === cell[1]; },
      hit(n, late) {
        voice(n); const at = where(n), col = colorOf(n); if (n.kind === 'step') floorG.flash(n.cell, col, 2.2); else G.ring[n.who] = 1;
        fx.burst(v3(at.x, at.y + 0.5, at.z + (n.kind === 'hit' ? 1 : 0)), col, 12 + round(S.hype * 14)); game.vibrate?.(n.who, 25); madam.look = players[n.who].pos;
        if (S.final) { crowd.cheer(0.16); if (S.song.combo % 12 === 0) { fx.confetti(v3(rnd(-8, 8), SY + 8, -23)); sfx('applause', v3(0, 2, -8), { volume: 0.4 }); } }
      },
      miss(n) { if (n.kind === 'step') floorG.flash(n.cell, '#4a2530', 0.7); if (S.t - (S.lastMiss ?? -9) > 0.7) sfx('wrongNote', where(n), { volume: 0.22 }); S.lastMiss = S.t; },
      beat(i) { S.beat = i; tock(i); S.onBeat?.(i); },
    };
    const tock = (i) => { sfx('tick', v3(0, SY, -24), { volume: i < 0 ? 0.9 : 0.45, pitch: ((i % 4) + 4) % 4 ? 1.1 : 0.8 }); if (S.final && i >= 0 && i % 2 === 0) { const root = BASS[floor(i / 4)], clash = S.song.notes.some((n) => n.b === i && n.kind === 'hit' && n.who); if (root !== undefined && !clash) sfx('noteString', v3(0, SY, -24), { pitch: semi(i % 4 ? min(root + 7, -5) : root), volume: 0.7 }); } };
    // 能力键：铃和锣一直挂在那儿，什么时候都能敲
    for (const who of [0, 1]) S['ring' + who] = game.target({ by: who ? 'magnet' : 'needle', kind: 'tap', pos: who ? GONG_AT : BELL_AT, range: 24, label: who ? '敲锣' : '敲铃', canUse: (p) => p.pos.z < FRONT && p.pos.y > 0.8 && S.act < 6 && !S.hoist, onStart: () => { if (S.calOn && S.song) { const n = S.song.notes.filter((q) => q.who === who).sort((a, b) => abs(S.song.t - a.t) - abs(S.song.t - b.t))[0], d = n ? S.song.t - n.t : 9; if (abs(d) < 0.55) S.cal[who].push(d); } if (!S.song?.press(who)) { G.ring[who] = 0.7; voice({ kind: 'hit', who }, 0.4); } } });

    // ---------- 流程工具：跳关时旧流程自动作废 ----------
    const act = (fn) => { const g = ++S.gen; S.song = S.songDone = S.onBeat = S.hoist = null; S.calOn = S.dance = S.final = S.demo = false; const guard = (p) => p.then((r) => (g === S.gen ? r : new Promise(() => {}))); return fn({ W: (s) => guard(flow.wait(s)), talk: (...a) => { madam.talk = a[2]; say(...a); return guard(flow.wait(a[2] * 0.85)); }, cut: (shots) => guard(game.cutscene(shots)), play: (score, o = {}) => guard(new Promise((done) => { S.demo = !!o.demo; S.song = new Song(score, o.demo ? { ...env, on: () => true, hit(n) { voice(n, 0.9); madam.note(); if (n.kind === 'step') floorG.flash(n.cell, colorOf(n), 1.8); else G.ring[n.who] = 1; }, miss() {} } : env, o); if (o.demo) for (const n of S.song.notes) if (n.kind === 'hit') n.press = true; S.songDone = done; })) }); };
    // 练到及格为止；连错两次夫人就放水
    const until = async (A, score, o, line) => { for (let k = 0; ; k++) { const r = await A.play(score, o); if (r >= 0.5) return r; if (k >= 1) { await A.talk('madam', '……算了，差不多。下一段！', 1.8); return r; } await A.talk('madam', line, 2); } };
    const share = (on) => { if (on === S.share) return; S.share = on; game.shareView(on ? { yaw: PI, update(c, dt) { const z = S.hoist || S.act === 4.5 ? 1 : 0; S.camK = damp(S.camK ?? z, z, 2, dt); const k = S.camK, t = game.time; c.position.set(sin(t * 0.21) * 0.5, lerp(8.9, 7.2, k) + sin(t * 0.17) * 0.12, lerp(-3.6, -4.6, k)); c.lookAt(sin(t * 0.13) * 0.2, lerp(SY + 2.7, SY + 3.4, k), -28); if (c.fov !== 44) { c.fov = 44; c.updateProjectionMatrix(); } } } : null); };
    const wallFront = K.hit([0, SY + 4, FRONT - 0.1], [28, 9, 0.3], { noCam: true }); wallFront.enabled = false;
    const place = (a, b) => { B.teleport(a); T.teleport(b); };

    // ---------- 六幕 ----------
    const acts = {
      1: () => act(async (A) => { // 登台、试音、学唱
        S.act = 1; share(true); wallFront.enabled = true; G.open = 1; sfx('curtain', v3(0, 6, -23)); flow.reach(1); game.objective('听布谷夫人说完'); await A.W(0.9); madam.out = 1; cuckoo(); await A.W(0.9);
        await A.talk('madam', '想坐电梯？先陪我唱完午夜曲。', 2.6);
        if (!S.calDone) { say('madam', '先试音！灯笼碰到铃和锣，就按能力键。', 3); madam.talk = 3; game.objective('灯笼碰到的那一下：布布按飞针，铁铁按磁力'); await A.W(1.2); S.calOn = true; S.cal = [[], []]; await A.play(parse('bg . bg . bg . bg . bg . bg .'), { count: 5, early: 0.5 }); S.calOn = false; S.calDone = true; for (const i of [0, 1]) { const l = S.cal[i].sort((a, b) => a - b); if (l.length >= 3) S.off[i] = clamp(l[floor(l.length / 2)], -0.05, 0.22); } }
        await A.talk('madam', '学一句。灯笼落地时，人要站在那一格！', 2.8);
        for (let i = 0; i < 3; i++) {
          if (i === 1) await A.talk('madam', '铃归狐狸，锣归铁皮。别抢。', 2.2);
          game.objective('听，她先唱一遍'); await A.play(parse(PHRASES[i]), { demo: true, count: 2 });
          game.objective(i ? '踩格子，到铃和锣时按能力键' : '布布管左三格，铁铁管右三格'); await until(A, parse(PHRASES[i]), { count: 5 }, '不急，看灯笼。再来一次！');
        }
        S.hype = 0.25; crowd.cheer(0.8); sfx('applause', v3(0, 2, -8), { volume: 0.5 }); say('bubu', '我会弹琴了！用脚！', 1.8); await A.W(1.6); acts[2]();
      }),
      2: () => act(async (A) => { // 互相报谱
        S.act = 2; share(true); G.open = 1; madam.out = 1; wallFront.enabled = true; flow.reach(2); game.objective('听布谷夫人说完'); await A.talk('madam', '考考默契。你们的谱子，写在对方墙上！', 2.8); G.wallK = 1; sfx('curtain', v3(0, 8, -28), { pitch: 1.2 }); drawRoll(G.rolls[0], null, null, 1); drawRoll(G.rolls[1], null, null, 0);
        place([-4.5, SY + 0.1, ROWS[2]], [4.5, SY + 0.1, ROWS[2]]); G.wallCol.enabled = true; share(false); game.objective('你的谱在对方那半边：互相喊，按拍踩');
        const list = [0, 1].map((w) => CALLS.notes.filter((n) => n.who === w).map((n) => (n.kind === 'hit' ? (w ? 'g' : 'b') : n.cell[0])));
        const beat = (i) => { const k = floor((i + 3) / 4); if (((i % 4) + 4) % 4 === 1 || i === -8) { drawRoll(G.rolls[0], list[1][i === -8 ? 0 : k], list[1][(i === -8 ? 0 : k) + 1], 1); drawRoll(G.rolls[1], list[0][i === -8 ? 0 : k], list[0][(i === -8 ? 0 : k) + 1], 0); sfx('pageTurn', v3(0, 5, -33), { volume: 0.6 }); } if (i === 5) say('tietie', '“月亮！”……不，在你那边。', 2); };
        await A.W(1.6); S.onBeat = beat; await until(A, CALLS, { count: 8, early: 0.75 }, '嗓门再大点！喊出来！再来！'); S.onBeat = null;
        G.wallK = 0; G.wallCol.enabled = false; S.hype = 0.4; crowd.cheer(0.9); sfx('applause', v3(0, 2, -8), { volume: 0.5 }); await A.W(0.8); acts[3]();
      }),
      3: () => act(async (A) => { // 跳房子
        S.act = 3; share(true); G.open = 1; madam.out = 1; G.wallK = 0; G.wallCol.enabled = false; wallFront.enabled = true; flow.reach(3); game.objective('布布踩橙色，铁铁踩青色'); await A.talk('madam', '跳房子！踩自己的颜色，两拍一步。', 2.6);
        S.dance = true; await until(A, DANCES[0], { count: 5 }, '脚乱了没事，盯住自己的颜色！');
        crowd.cheer(0.8); say('madam', '换边！从对方眼前过去，别撞上！', 2.4); await A.W(1.4); S.dance = true; await until(A, DANCES[1], { count: 5 }, '再走一遍，慢慢来！'); S.dance = false; S.hype = 0.5; acts[4]();
      }),
      4: () => act(async (A) => { // 大幕掉了
        S.act = 4; share(true); G.open = 1; wallFront.enabled = true; flow.reach(4); game.objective(''); crowd.cheer(1); sfx('applause', v3(0, 2, -8), { volume: 0.7 }); await A.talk('madam', '漂亮！来，大幕——', 1.6);
        S.act = 4.5; G.up = 0; S.dark = 1; S.hype = 0; stage.setMood(DARK, 0.4); sfx('creak', v3(0, 10, -23)); sfx('curtain', v3(0, 6, -23), { pitch: 0.7 }); place([-5, SY + 0.1, -21.4], [5, SY + 0.1, -21.4]); madam.out = 0; await A.W(0.35); sfx('bossStomp', v3(0, SY, -23), { volume: 0.6 }); game.shake(0.5); fx.land?.(v3(-5, SY, -22.8), 1); fx.land?.(v3(5, SY, -22.8), 1); await A.W(1.1);
        say('tietie', '……不是我。', 1.6); await A.W(1.5); S.ropeK = 1; say('madam', '灯灭了不要紧！听观众跺脚，轮流拉！', 3); game.objective('听拍子轮流拉：布布一下，铁铁一下');
        await new Promise((done) => { S.hoist = { t: -SPB * 4.5, n: 0, both: false, k: -99, last: -1, got: {}, idle: 0, done }; });
      }),
      5: () => act(async (A) => { // 正式演出
        S.act = 5; share(true); S.hoist = null; S.ropeK = 0; G.up = 1; G.open = 1; S.dark = 0; stage.setMood({ ...MOOD, exposure: 1.2 }, 1.2); wallFront.enabled = true; flow.reach(5); S.show = 0.25; S.hype = 0.45; madam.out = 1; cuckoo(); crowd.cheer(1); sfx('applause', v3(0, 2, -8), { volume: 0.8 }); game.objective('正式演出：踩格子，敲铃敲锣'); await A.talk('madam', '幕起！正式演出，从头来！', 2.2);
        S.final = true; S.ratio = await A.play(parse(FINALE), { count: 6 }); const r = S.ratio;
        S.show = max(0.5, r); S.hype = max(0.5, r); crowd.cheer(1.4); sfx('applause', v3(0, 2, -8)); sfx('win', v3(0, 5, -26), { volume: 0.5 }); for (let i = 0; i < 5; i++) { fx.confetti(v3(-8 + i * 4, SY + 8, -23)); await A.W(0.25); } S.final = false; players.forEach((p) => p.pose('celebrate')); game.vibrate?.(0, 200); game.vibrate?.(1, 200);
        await A.talk('madam', r > 0.85 ? '……我有点东西进眼睛里了。是灰尘。' : r > 0.5 ? '还行。比上一任强，他是只闹钟。' : '我听过更难听的。不多，但听过。', 3); players.forEach((p) => p.pose(null)); acts[6]();
      }),
      6: () => act(async () => { S.act = 6; G.open = G.up = 1; madam.out = 1; S.show = max(S.show, 0.6); S.exit = true; sfx('door', v3(0, SY, -35)); share(false); wallFront.enabled = false; game.objective('一起走进小屋下面的电梯'); say('bubu', '电梯开了！', 1.6); }),
    };
    S.acts = acts;

    // ---------- 拉幕 ----------
    const good = (H) => { H.n++; H.idle = 0; G.up = clamp(H.n / 13, 0, 1); sfx('crank', v3(0, 6, -22), { volume: 0.7 }); sfx(H.n % 2 ? 'noteWood' : 'noteBell', v3(0, 4, -22), { pitch: semi(PLATE[(H.n * 2) % 6]) }); if (H.n === 8) { H.both = true; H.got = {}; say('madam', '对了！现在——一起拉！', 2); game.objective('现在两人同时拉，两拍一次'); } if (H.n >= 13) { S.hoist = null; acts[5](); } };
    const pull = (who) => {
      const H = S.hoist; if (!H || H.t < -SPB) return; const f = (H.t - S.off[who]) / SPB, step = H.both ? 2 : 1, k = round(f / step) * step, d = abs(f - k) * SPB, easy = H.idle > 9; G.pull[who] = 1; fx.burst(G.ropes[who].position, MINE[who], 8);
      if (!easy && (d > (H.both ? 0.42 : 0.3) || (!H.both && ((k % 2) + 2) % 2 !== who))) { sfx('creak', G.ropes[who].position, { volume: 0.5 }); H.slip = 1; return; }
      if (H.both) { H.got[who] = H.t; if (H.got[1 - who] !== undefined && abs(H.got[0] - H.got[1]) < (easy ? 1.6 : 0.6)) { H.got = {}; good(H); } } else if (k !== H.k || easy) { H.k = k; good(H); }
    };
    G.ropes.forEach((r, i) => game.target({ by: i ? 'magnet' : 'needle', kind: 'tap', pos: () => (r.userData.v ??= v3()).copy(r.position).setY(SY + 3.3), range: 26, label: '拉！', canUse: () => !!S.hoist && S.hoist.t > -SPB, onStart: () => pull(i) }));

    // ---------- 每帧 ----------
    const near = [B.pos, T.pos], tread = [null, null], _p = v3();
    game.add({ update(dt, t) {
      S.t = t; gateK = damp(gateK, S.gate ? 1 : 0, 3, dt); rope.rotation.y = -gateK * 1.5; rope.position.y = 1.55 - gateK * 0.2; corn.rotation.y = t * 0.1;
      if (S.song) { S.song.update(dt); if (S.song?.done) { const r = S.song.ratio, d = S.songDone; S.song = S.songDone = null; S.demo = false; d?.(r); } }
      const H = S.hoist, bf = S.song ? S.song.beatF : H ? H.t / SPB : t / SPB / 2;
      if (H) { H.t += dt; H.idle += dt; if (H.idle > 22 || H.help) { H.help = (H.help ?? 0) + dt; if (H.help > SPB * 2) { H.help = 0.001; good(H); return; } } // 实在拉不动，观众上来帮忙
        const k = floor(H.t / SPB + 1e-6); while (H.last < k) { H.last++; if (H.last < 0) continue; const me = ((H.last % 2) + 2) % 2, on = !H.both || me === 0; if (on) { sfx('bossStomp', v3(0, 0, -9), { volume: 0.55, pitch: H.both ? 0.9 : me ? 0.8 : 1.15 }); crowd.hop = max(crowd.hop, 0.55); if (H.both) { game.vibrate?.(0, 45); game.vibrate?.(1, 45); } else game.vibrate?.(me, 45); H.flash = [H.both || me === 0 ? 1 : 0, H.both || me === 1 ? 1 : 0]; } } }
      for (const w of [0, 1]) S['ring' + w].marker = !!S.song && !S.demo && S.act !== 2 && S.song.notes.some((n) => n.who === w && n.kind === 'hit' && !n.state && n.t - S.song.t < S.song.lead * SPB * 1.2);
      // 灯笼、光圈、地砖
      fall.begin(); if (S.song && !S.demo && S.act !== 2) for (const n of S.song.notes) { const lead = S.song.lead * SPB, k = 1 - (n.t - S.song.t) / lead; if (n.state || k < 0) continue; const at = where(n), c = colorOf(n); fall.put(at, min(1, k), c, n.kind === 'hit', n.kind === 'hit' ? 0.9 : 1); if (n.kind === 'step') floorG.set(n.cell, c, 0.12 + 0.75 * k * k); } fall.end();
      players.forEach((p, i) => { const c = cellOf(p), id = c ? c[1] * 6 + c[0] : null; if (c) floorG.set(c, MINE[i], 0.34); if (id !== tread[i]) { tread[i] = id; if (c && !S.song && !S.hoist && c[1] === 1 && S.act !== 2 && game.time > 1) { voice({ kind: 'step', who: i, cell: c, n: PLATE[c[0]] }, 0.6); floorG.flash(c, COLORS[c[0]], 1.4); } } }); // 没演出的时候，地板就是一架脚踩钢琴
      floorG.update(dt, S.dark ? 0.02 : S.dance ? 0.05 : 0.12); floorG.icons.material.opacity = damp(floorG.icons.material.opacity, S.dance || S.dark ? 0.08 : 0.55, 4, dt);
      // 鼓
      for (const d of G.drums) for (const p of players) if (p.alive && hypot(p.pos.x - d.x, p.pos.z + 17) < 1.8 && p.pos.y < 0.7 && p.pos.y > 0 && p.vel.y > 8 && t - (d.at ?? -1) > 0.25) { d.at = t; d.y = 1; sfx('noteString', d.g.position, { pitch: semi([-24, -17, -12, -5, 0][d.i]), volume: 1.2 }); sfx('bossStomp', d.g.position, { volume: 0.25, pitch: 1.4 }); if (!S.drum) { S.drum = true; say('bubu', '这鼓会弹人！', 1.6); } }
      // 演出越好，舞台越热闹
      if (S.final && S.song) { const done = S.song.notes.filter((n) => n.state).length, r = done ? S.song.hits / done : 0.6, k = clamp(S.song.t / (S.song.beats * SPB), 0, 1); S.show = damp(S.show, 0.2 + k * 0.8 * r, 1.2, dt); S.hype = damp(S.hype, 0.35 + r * 0.65 * smoothstep(k, 0, 0.6), 1.2, dt); }
      const arch = S.final && S.song ? S.song.hits / S.song.total : S.act >= 5 ? max(S.ratio, 0.2) : H ? H.n / 13 : 0.35 + 0.65 * (S.show); G.setBulbs(arch, t, S.dark ? 0.35 : 1);
      const pulse = max(0, 1 - ((((bf % 1) + 1) % 1) * 2.4)); G.foot.material.emissiveIntensity = S.dark ? 0.3 + pulse * 2.6 : 1.6 + pulse * 1.4; if (H?.flash) H.flash = H.flash.map((f) => damp(f, 0, 6, dt));
      G.update(dt, t, S); crowd.update(dt, t, bf, S.hype, B.pos.z > -14 || T.pos.z > -14 ? near : null); madam.beat = bf; if (!S.song && !game.cut) madam.look = B.pos.z < T.pos.z ? B.pos : T.pos; madam.update(dt, t, S.hype);
      front.forEach((l, i) => { l.intensity = damp(l.intensity, S.dark ? 26 + (H?.flash?.[i] ?? 0) * 190 : 400 + S.hype * 160 * pulse, S.dark ? 14 : 5, dt); }); back.intensity = damp(back.intensity, S.dark ? 20 : 150 + S.show * 160, 4, dt); hall.intensity = damp(hall.intensity, S.dark ? 26 + pulse * 30 : S.share ? 70 : 260, 3, dt); shaft.intensity = damp(shaft.intensity, S.exit ? 130 : 0, 3, dt);
      const beam = S.dark ? 0 : S.share ? 0.1 + S.hype * 0.13 : 0; players.forEach((p, i) => G.aim(i, _p.set(p.pos.x, SY, min(p.pos.z, -22)), MINE[i], H ? 0.05 + (H.flash?.[i] ?? 0) * 0.3 : beam)); for (const i of [2, 3]) G.aim(i, _p.set(sin(t * 0.9 + i * 2.6) * 8, SY + S.show * 3, -30 + cos(t * 0.7 + i) * 3), COLORS[(floor(bf / 4) + i * 2 + 600) % 6], S.dark ? 0 : S.show * 0.2);
      // 报谱那段的四拍小灯
      const pb = S.act === 2 && S.song ? ((floor(S.song.beatF) - 1) % 4 + 4) % 4 : -1; for (let i = 0; i < 8; i++) { const g = G.rolls[i < 4 ? 0 : 1].g.position; _p.set(g.x - 1.2 + (i % 4) * 0.8, g.y - 2.55, g.z + 0.2); m4.makeTranslation(_p.x, _p.y, _p.z); pips.setMatrixAt(i, m4); const f = i % 4 <= pb ? (i % 4 === 3 ? 3 : 1.4) : 0.06; pips.glow.setXYZ(i, f, f * 0.62, f * 0.2); } pips.instanceMatrix.needsUpdate = pips.glow.needsUpdate = true; pips.visible = G.wallNow > 0.05;
      for (const [i, p] of players.entries()) { const h = hintsC[i]; h.enabled = S.act === 2 && G.wallK > 0; h.pos.copy(p.pos); }
      if (S.act === 6 && !flow.ending && flow.both((p) => p.pos.z < -36.6 && abs(p.pos.x) < 2.2)) finish();
    } });
    const m4 = new THREE.Matrix4(), hintsC = players.map(() => game.cameraHint({ pos: [0, -500, 0], radius: 2.2, yaw: PI, pitch: 0.17, dist: 10.6 }));
    const finish = () => flow.end([{ from: [0, SY + 3.4, -27.4], to: [0, SY + 3, -28.6], look: [0, SY + 2, -38], time: 2.6, say: ['madam', '下次演出，记得买票！', 2.2] }], () => { players.forEach((p, i) => { p.teleport([i ? 0.8 : -0.8, SY + 0.05, -38]); p.yaw = 0; p.pose('wave'); }); });

    // ---------- 开场和提示 ----------
    flow.start([
      { from: [5.4, 7.6, 8.6], to: [2.4, 5.2, 4.4], look: [0, 5.4, -22], time: 3.4, focus: 24, say: ['clock', '嘘——布谷夫人的剧场。三十年没开张了。', 2.8] },
      { from: [0.5, 2.8, 1], to: [0, 2.3, 1.9], look: [0, 0.9, 7.2], time: 2.8, say: ['madam', '验票！两位，一人踩一块铜垫。', 2.4] },
    ], () => { game.objective('一人踩一块铜垫，验票进场'); say('tietie', '我们没买票。', 1.6); });
    flow.once(() => S.act === 0 && S.gate && flow.both((p) => p.pos.z < FRONT - 0.4 && p.pos.y > SY - 0.2 && p.grounded), () => acts[1]());
    flow.hint(() => S.act === 0 && !S.gate, 'clock', '那两块亮着的铜垫，一人一块。', 30);
    flow.hint(() => S.act === 0 && S.gate, 'clock', '鼓面会弹人，借它的力跳上舞台。', 30);
    flow.hint(() => !!S.hoist, 'madam', '脚灯亮哪边，就轮到哪边拉！', 14);
    flow.hint(() => S.act === 6, 'madam', '电梯就在我家楼下。慢走不送！', 30);

    game.x2c = {
      S, acts, solve: { gate: openGate, song: () => { if (S.song) { for (const n of S.song.notes) if (!n.state) S.song.score(n, 0); S.song.t = S.song.beats * SPB; } }, hoist: () => { for (let i = 0; i < 13 && S.hoist; i++) good(S.hoist); } },
      goto(i) { flow.ready = true; S.gen++; S.song = S.hoist = null; S.gate = i > 0; ropeCol.enabled = i === 0; S.exit = false; S.dark = 0; S.ropeK = 0; G.up = 1; G.wallK = 0; G.wallCol.enabled = false; S.calDone = i > 1; S.act = 0; S.show = 0; wallFront.enabled = false; stage.setMood(MOOD); if (!i) share(false); game.warp(min(i, 5)); if (i) acts[i](); },
    };
  },
};
