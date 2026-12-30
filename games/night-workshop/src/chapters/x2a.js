// 第二章加长：半夜的棋盘。棋子每拍走一步，红格子是它下一步要踩的地方。
// 过河（认红格）→ 骑马骑车（马能挡车，车能推兵）→ 引皇后踩陷阱 → 护送小兵升变，将军
import * as THREE from 'three';
import { createFlow } from './x-kit.js';
import { createBuilder, reseed, rnd, v3, rbox, cylG, lathe, torus, ball, tube, lightBeam, canvasTex, clockFace, clamp, damp, lerp, smoothstep, ease, PI, TAU } from './x2a-kit.js';
import { CELL, TYPES, PieceSet, Board, Marks, MARK, metronome } from './x2a-pieces.js';
import { room, table, facade, ruler, checkers, chessClock, SVG } from './x2a-set.js';

const L_MOVES = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]], DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]];
const { sign, abs, hypot, atan2, sin, cos, max, min, floor } = Math;
const turnTo = (a, b) => atan2(sin(b - a), cos(b - a));

export default {
  id: 'x2a', index: 2, title: '半夜的棋盘', subtitle: '红格子别站，棋子不长眼', music: 'x2',
  assets: ['vintage_oil_lamp', 'mantel_clock_01', 'potted_plant_04', 'book_encyclopedia_set_01', 'wooden_bowl_02'],

  build(game) {
    reseed(23);
    const { scene, world, mats, stage, players, fx, audio } = game, [B, T] = players;
    const flow = createFlow(game), K = createBuilder(game, flow), { inBox } = K;
    const say = (...a) => game.say(...a), sfx = (n, pos, o = {}) => audio.sfx(n, { pos, ...o });
    const S = { stage: 0, solved: {}, gen: 0 }; // stage：0 过河 1 马车一 2 马车二 3 皇后 4 护送 5 结束
    game.speaker('pawn', { name: '小兵', svg: SVG.pawn, voice: 'tietie', pitch: 1.55 });
    game.speaker('queen', { name: '黑皇后', svg: SVG.queen, voice: 'bubu', pitch: 0.78 });

    // ---------- 氛围：月光从右边的大窗进来 ----------
    stage.setMood({ background: '#070c1a', fog: ['#0f1b36', 32, 128], hemi: ['#6d93e0', '#2a2230', 0.85], sun: { color: '#a9c6ff', intensity: 4.4, dir: [0.8, 0.95, 0.25] }, exposure: 1.1, bloom: { strength: 0.4, threshold: 1 }, dof: { focusRange: 13, strength: 0.5 }, vignette: 0.34, env: 0.5 });
    const lampA = stage.addLight({ pos: [-9.5, 8.5, -36], color: '#ffb061', intensity: 150, distance: 26 });
    const lampB = stage.addLight({ pos: [-9.5, 8.5, -90], color: '#ffb061', intensity: 140, distance: 26 });
    const doorL = stage.addLight({ pos: [0, 5, -134], color: '#ffc27a', intensity: 0, distance: 34 });
    stage.addLight({ pos: [8, 7, -112], color: '#ff9a7a', intensity: 70, distance: 22 });

    // ---------- 地形 ----------
    K.area('one', 10, -31, 60); K.area('two', -31, -80, 62); K.area('three', -80, -130, 62);
    const b1 = new Board(game, K, 'one', { cols: 6, rows: 7, z0: -1.5 }), b2 = new Board(game, K, 'two', { cols: 8, rows: 4, z0: -41 }), b3 = new Board(game, K, 'two', { cols: 8, rows: 5, z0: -62 });
    const TRAPS = [{ c: 5, r: 5, by: 0 }, { c: 2, r: 2, by: 1 }, { c: 3, r: 4, by: 2 }], trapAt = (c, r) => TRAPS.find((t) => t.c === c && t.r === r);
    const b4 = new Board(game, K, 'three', { cols: 8, rows: 8, z0: -94.5, hole: (c, r) => !!trapAt(c, r), gate: [-106.5 + 1.5, 2.6] });
    K.solid('one', 'floor', [0, -0.6, 3], [15, 1.2, 9], { bevel: 0.2 });
    K.solid('two', 'floor', [0, -0.6, -36.4], [20, 1.2, 7.6], { bevel: 0.2 });
    K.solid('three', 'floor', [0, -0.6, -90.2], [20, 1.2, 7], { bevel: 0.2 });
    K.solid('three', 'floor', [0, -0.6, -124.6], [26, 1.2, 11], { bevel: 0.2 });
    for (const [a, z, w, d] of [['one', 3, 15, 9], ['one', -12, 18, 21], ['two', -36.4, 20, 7.6], ['two', -47, 24, 12], ['two', -69.5, 24, 15], ['three', -90.2, 20, 7], ['three', -106.5, 24, 24], ['three', -124.6, 26, 11]]) table(K, a, z, w, d);
    room(game, K); const clock = facade(game, K, -131);
    game.setPath([[0, 0, 8], [0, 0, -20], [0, 0, -40], [0, 0, -70], [0, 0, -95], [0, 0, -119], [0, 0, -140]]);
    game.checkpoint({ pos: [0, 0, 3], radius: 0, spawns: [[-1.4, 0.1, 3.4], [1.4, 0.1, 3.4]], killY: -12 });
    game.checkpoint({ pos: [0, 0, -36], radius: 0, spawns: [[-2, 0.1, -36], [2, 0.1, -36]], killY: -12 });
    game.checkpoint({ pos: [0, 0, -63.5], radius: 0, spawns: [[-4.5, 0.1, -63.5], [4.5, 0.1, -63.5]], killY: -12 });
    game.checkpoint({ pos: [0, 0, -90], radius: 0, spawns: [[-2, 0.1, -90], [2, 0.1, -90]], killY: -12 });
    game.checkpoint({ pos: [0, 0, -96], radius: 0, spawns: [[-7.5, 0.1, -96], [7.5, 0.1, -96]], killY: -12 });
    game.checkpoint({ pos: [0, 0, -121], radius: 0, spawns: [[-2.4, 0.1, -121], [2.4, 0.1, -121]], killY: -12 });
    for (const p of [[-7.5, 1, -6], [-8.6, 5.4, -34.6], [10.5, 5.6, -48.5], [-10.5, 1, -75.5], [2.2, 2.4, -82], [-4.5, 8, -102], [10.9, 2.9, -124.5]]) game.collect({ pos: p });

    // 木尺桥：谜题解开才倒下来
    const bridges = [ruler(game, K, 'one', -22.9, -32.7), ruler(game, K, 'two', -53.5, -61.6), ruler(game, K, 'two', -77.5, -86.8)];

    // ---------- 棋子 ----------
    const sets = { one: new PieceSet(game, K.parent('one')), two: new PieceSet(game, K.parent('two')), three: new PieceSet(game, K.parent('three')) }, all = [];
    const spawn = (set, type, side, board, c, r, o = {}) => {
      const p = sets[set].add(type, side, { board, c, r, home: [c, r], mv: null, tilt: 0, set, ...o }); all.push(p);
      if (board) board.at(c, r, p.obj.position); else p.obj.position.set(...o.pos);
      p.obj.rotation.y = o.yaw ?? (side === 'black' ? 0 : PI);
      p.col = world.addCylinder({ pos: [p.obj.position.x, p.obj.position.y + p.top / 2, p.obj.position.z], radius: p.rad * 0.96, height: p.top, moving: true, data: { surface: 'wood', noCam: true, piece: p } });
      return p;
    };
    const _p = v3(), _d = v3();
    // 走一步。slide 贴着台面滑（一路都会撞人），否则跳过去（落地才砸人）
    const go = (p, to, { slide = false, dur = 0.34, arc = 1.6, foe = false, onLand } = {}) => {
      const from = p.obj.position.clone(), d = _d.copy(to).sub(from).setY(0);
      if (d.lengthSq() > 0.01 && !p.keepYaw) p.face = atan2(d.x, d.z);
      p.mv = { from, to: to.clone(), t: 0, dur: slide ? clamp(d.length() / 34, 0.22, 0.6) : dur, slide, arc, foe, onLand };
      if (slide) sfx('whoosh', from, { volume: 0.5 });
    };
    const goCell = (p, c, r, o) => { p.c = c; p.r = r; go(p, p.board.at(c, r, _p), o); };
    // 被砸：往棋盘中间弹，不往边上弹
    const bump = (q, at) => { if (q.rider || !q.alive) return; const b = abs(q.pos.x) > 7 ? [q.pos.x + sign(q.pos.x) * 2, 0, q.pos.z] : [at.x, 0, at.z]; if (q.hurt(1, b)) { S.hits = (S.hits ?? 0) + 1; if (S.hits === 1) say(q === B ? 'bubu' : 'tietie', q === B ? '嗷！走路不看人啊！' : '被压了。凹痕：一处。', 2); } };
    const overlap = (q, x, z, h) => q.alive && !q.rider && abs(q.pos.x - x) < h && abs(q.pos.z - z) < h;
    const movePieces = (dt) => {
      for (const p of all) {
        const o = p.obj, m = p.mv;
        if (p.face !== undefined) o.rotation.y += turnTo(o.rotation.y, p.face) * (1 - Math.exp(-dt * 14));
        if (m) {
          m.t += dt; const k = min(1, m.t / m.dur), e = m.slide ? 1 - (1 - k) ** 2 : ease(k);
          o.position.lerpVectors(m.from, m.to, e); if (!m.slide) o.position.y = lerp(m.from.y, m.to.y, k) + sin(k * PI) * m.arc;
          p.tilt = m.slide ? sin(k * PI) * 0.12 : sin(k * TAU) * -0.1;
          if (m.foe && m.slide) for (const q of players) if (overlap(q, o.position.x, o.position.z, 1.28) && q.pos.y < o.position.y + p.top - 0.5) bump(q, o.position);
          if (k >= 1) {
            p.mv = null; p.tilt = 0; p.squash = 1; sfx('chessMove', o.position, { volume: 0.8, pitch: 1.25 - p.rad * 0.3 }); fx.land(o.position, m.slide ? 0.25 : 0.55);
            if (m.foe && !m.slide) for (const q of players) if (overlap(q, o.position.x, o.position.z, 1.3) && q.pos.y < 2) bump(q, o.position);
            if (!m.foe) for (const q of players) if (overlap(q, o.position.x, o.position.z, p.rad) && q.pos.y < 1.6) q.launch([(q.pos.x - o.position.x) * 3 || 3, 7, (q.pos.z - o.position.z) * 3]); // 自己的棋子只会把人挤开
            m.onLand?.();
          }
        }
        o.rotation.x = p.tilt + (p.lean ?? 0); p.squash = damp(p.squash ?? 0, 0, 9, dt); const s = (p.squash ?? 0) * 0.13; o.scale.set(1 + s * 0.6, 1 - s, 1 + s * 0.6);
        if (p.col.enabled) p.col.setPose(_p.set(o.position.x, o.position.y + p.top / 2, o.position.z));
      }
      for (const s of Object.values(sets)) if (s.parent.visible) s.sync();
    };

    // ---------- 节拍 ----------
    const beat = { T: 2.4, t: 0, n: 0, k: 0 }, marks = new Marks(scene, 110), mets = [];
    const actors = []; // { on(), plan(n), strike(n), mark(k) }
    S.beat = beat;
    const PERIOD = [2.4, 1.75, 1.75, 2.4, 2.1, 2.4];
    let ticks = 0;
    const stepBeat = (dt) => {
      beat.t += dt; beat.k = min(1, beat.t / beat.T);
      const q = beat.k < 0.5 ? 0 : beat.k < 0.68 ? 1 : beat.k < 0.84 ? 2 : 3;
      if (q > ticks) { ticks = q; for (const p of players) sfx('tick', p.pos, { volume: 0.4 + q * 0.12, pitch: 0.9 + q * 0.16 }); }
      if (beat.t < beat.T) return;
      beat.t -= beat.T; beat.n++; beat.k = 0; ticks = 0; beat.T = S.tempo ?? PERIOD[S.stage];
      for (const a of actors) if (a.on()) a.strike(beat.n);
      for (const a of actors) if (a.on()) a.plan(beat.n);
    };

    // ================================================================ 一、过河
    // 固定走法的巡逻棋子：way 是一圈格子，slide 表示滑过去
    const patrol = (type, way, slide) => {
      const p = spawn('one', type, 'black', b1, ...way[0]); let i = 0, next = way[0], cells = [];
      const look = () => { next = way[(i + 1) % way.length]; cells = []; if (next[0] === p.c && next[1] === p.r) return; if (!slide) cells.push(next); else { const [dc, dr] = [sign(next[0] - p.c), sign(next[1] - p.r)]; for (let c = p.c, r = p.r; c !== next[0] || r !== next[1];) { c += dc; r += dr; cells.push([c, r]); } } };
      look();
      actors.push({ on: () => S.stage === 0, plan: look, strike() { i++; if (cells.length) goCell(p, ...next, { slide, foe: true }); }, mark(k) { for (const [c, r] of cells) marks.put(b1.at(c, r, _p), MARK.red, k); } });
      return p;
    };
    patrol('rook', [[0, 1], [5, 1]], true); patrol('pawn', [[1, 2], [1, 3]]); patrol('pawn', [[4, 3], [4, 2]]);
    patrol('knight', [[0, 4], [2, 5], [3, 3], [5, 4], [3, 5], [2, 3]]);
    patrol('rook', [[5, 6], [5, 6], [0, 6], [0, 6]], true);
    const pads = [[1, 6], [4, 6]].map(([c, r]) => game.pad({ pos: b1.at(c, r).toArray(), radius: 1.05 }));
    const open1 = () => { if (S.solved.cross) return; S.solved.cross = true; S.stage = 1; beat.t = 0; bridges[0].open(); pads.forEach((p) => { p.enabled = false; }); flow.reach(1); game.objective('过桥，去下一张棋桌'); say('tietie', '同时踩，才算数。规矩就是规矩。', 2.4); };

    // ================================================================ 二、马和车
    const horse = spawn('two', 'knight', 'white', b2, 1, 0), cart = spawn('two', 'rook', 'white', b2, 7, 0);
    const mounts = [Object.assign(horse, { who: B, mark: MARK.gold, sel: null }), Object.assign(cart, { who: T, mark: MARK.teal, sel: null })];
    // 鞍垫和铁箍：一眼看出谁骑谁
    const saddle = K.rig((b) => { const f = mats.get('felt', { color: '#e08a3c' }); b.add(f, rbox(0.98, 0.14, 0.72, 0.06), [0, 2.96, -0.28], [0.35, 0, 0]); b.add(f, rbox(0.92, 1.5, 0.12, 0.05), [0, 2.14, -0.86], [0.3, 0, 0]); for (const s of [-1, 1]) b.add('brass', ball(0.09, 10, 8), [s * 0.36, 1.5, -1.08]); b.add('brass', torus(0.62, 0.05, 6, 28).rotateX(PI / 2 - 0.5), [0, 2.0, 0.42]); }, { parent: K.parent('two') });
    const band = K.rig((b) => { b.add('paintTeal', cylG(0.76, 0.42, 32), [0, 1.24, 0]); b.add('steel', cylG(0.6, 0.12, 28), [0, 2.14, 0]); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; b.add('brass', ball(0.07, 8, 6), [sin(a) * 0.77, 1.24, cos(a) * 0.77]); } }, { parent: K.parent('two') });
    const PUZ = [
      { board: b2, fixed: [[5, 0], [7, 2], [3, 1], [1, 2]], ks: [3, 3], rs: [4, 3], start: [[1, 0], [7, 0]], key: 'ride1' },
      { board: b3, fixed: [[6, 4], [2, 4], [4, 1], [3, 1]], ks: [4, 4], rs: [7, 4], start: [[3, 0], [4, 0]], pawn: [4, 4], key: 'ride2' },
    ];
    for (const z of PUZ) for (const [c, r] of z.fixed) checkers(K, 'two', z.board.at(c, r), 3 + ((c * 3 + r) % 3));
    const lazy = spawn('two', 'pawn', 'black', b3, 4, 4, { keepYaw: true }); lazy.away = 0;
    const puz = () => PUZ[S.stage - 1];
    const same = (a, b) => a[0] === b[0] && a[1] === b[1];
    const free = (z, c, r) => z.board.has(c, r) && !z.fixed.some((f) => same(f, [c, r]));
    const holder = (z, c, r) => [horse, cart, lazy].find((p) => p.board === z.board && p.c === c && p.r === r);
    // 车能滑到哪：撞上兵就把兵顶开一格，自己停在兵原来的位置
    const slideOf = (z, p, [dc, dr]) => {
      let c = p.c, r = p.r, push = null; const cells = [];
      for (;;) { const nc = c + dc, nr = r + dr; if (!free(z, nc, nr)) break; const h = holder(z, nc, nr); if (h === lazy) { const q = [nc + dc, nr + dr]; if (free(z, ...q) && !holder(z, ...q)) { push = q; c = nc; r = nr; cells.push([c, r]); } break; } if (h) break; c = nc; r = nr; cells.push([c, r]); }
      return { c, r, cells, push };
    };
    const hops = (z, p) => L_MOVES.map(([a, b]) => [p.c + a, p.r + b]).filter(([c, r]) => free(z, c, r) && !holder(z, c, r));
    // 摇杆指向（世界坐标），没推返回 null
    const stick = (q) => { const { x, y } = q.input; if (hypot(x, y) < 0.35) return null; const a = game.cameraYaw(q.id), fx0 = sin(a), fz = cos(a), l = hypot(x, y); return [(-fz * x - fx0 * y) / l, (fx0 * x - fz * y) / l]; };
    const choose = (z, m) => {
      const s = stick(m.who); if (!s) m.armed = true; if (!s || m.mv || (!m.armed && m.seatT < 0.8)) return; // 刚骑上时手还推着摇杆，不算选格子
      const want = [s[0], -s[1]]; // 列向右、行向前
      if (m === horse) { let best = null, bs = 0.55; for (const [c, r] of hops(z, m)) { const dx = c - m.c, dy = r - m.r, d = (dx * want[0] + dy * want[1]) / hypot(dx, dy) + (m.sel ? (same(m.sel, [c, r]) ? 0.05 : 0) + (abs(m.sel[1] - m.r) === abs(dy) ? 0.04 : 0) : 0); if (d > bs) { bs = d; best = [c, r]; } } if (best && !(m.sel && same(m.sel, best))) { m.sel = best; sfx('uiMove', m.obj.position, { volume: 0.5 }); } }
      else { const d = abs(want[0]) > abs(want[1]) ? [sign(want[0]), 0] : [0, sign(want[1])]; if (!m.sel || !same(m.sel, d)) { m.sel = d; sfx('uiMove', m.obj.position, { volume: 0.5 }); } }
    };
    const getOn = (m) => { const q = m.who; q.rider = (p, dt) => { p.pos.copy(m.obj.position); p.pos.y += m.seat * m.obj.scale.y; if (m === horse) { p.pos.x -= sin(m.obj.rotation.y) * 0.2; p.pos.z -= cos(m.obj.rotation.y) * 0.2; } p.yaw += turnTo(p.yaw, m.obj.rotation.y) * (1 - Math.exp(-dt * 10)); }; q.pose('sit'); m.sel = null; m.armed = false; m.squash = 1; m.seatT = 0; sfx(q === B ? 'threadTight' : 'clang', q.pos, { volume: 0.7 }); S.ridden ??= {}; S.ridden[q.id] = true; };
    const getOff = (m, kick = true) => { const q = m.who; if (!q.rider) return; const s = stick(q) ?? [0, 0.8]; q.rider = null; q.pose(null); if (kick) q.launch([s[0] * 5.5, 8, s[1] * 5.5]); };
    for (const m of mounts) game.target({ by: m.who.by, kind: 'tap', pos: () => _d.copy(m.obj.position).setY(m.obj.position.y + 1.7), range: 13, label: m === horse ? '骑上马' : '吸上战车', canUse: (p) => !p.rider && !m.mv && (S.stage === 1 || S.stage === 2) && p.pos.z < -31, onStart: () => getOn(m) });
    const onStar = (z) => same([horse.c, horse.r], z.ks) && same([cart.c, cart.r], z.rs) && !horse.mv && !cart.mv;
    actors.push({
      on: () => S.stage === 1 || S.stage === 2,
      strike() {
        const z = puz(); if (S.carry) return;
        if (horse.sel && horse.who.rider && !holder(z, ...horse.sel)) goCell(horse, ...horse.sel, { arc: 2.6, dur: 0.42 });
        if (cart.sel && cart.who.rider) { const m = slideOf(z, cart, cart.sel); if (m.cells.length) { goCell(cart, m.c, m.r, { slide: true }); if (m.push) { lazy.away = 0; sfx('chessCapture', lazy.obj.position); goCell(lazy, ...m.push, { slide: true }); if (!S.pushed) { S.pushed = true; say('pawn', '哎哎哎！我站这儿好好的！', 2); } } } else sfx('padUp', cart.obj.position); }
        horse.sel = cart.sel = null;
        // 被顶开的兵过几拍自己走回来（原位空着才回）
        if (S.stage === 2 && !same([lazy.c, lazy.r], lazy.home) && ++lazy.away > 6 && !holder(z, ...lazy.home)) { goCell(lazy, ...lazy.home, { arc: 1.2 }); lazy.away = 0; }
      },
      plan() {},
      mark(k) {
        const z = puz(); if (!z || S.carry) return;
        marks.put(z.board.at(...z.ks, _p), MARK.star, same([horse.c, horse.r], z.ks) ? 1 : 0); marks.put(z.board.at(...z.rs, _p), MARK.star, same([cart.c, cart.r], z.rs) ? 1 : 0);
        if (horse.who.rider && !horse.mv) for (const h of hops(z, horse)) marks.put(z.board.at(...h, _p), MARK.gold, horse.sel && same(horse.sel, h) ? 1 : 0, 1, k);
        if (cart.who.rider && !cart.mv) for (const d of DIRS) { const m = slideOf(z, cart, d), sel = cart.sel && same(cart.sel, d); m.cells.forEach((c, i) => { const last = i === m.cells.length - 1; if (last || sel) marks.put(z.board.at(...c, _p), MARK.teal, last && sel ? 1 : 0, last || sel ? 1 : 0.5, k); }); }
      },
    });
    // 两颗棋子都到位：桥放下，棋子驮着人一起跳过去
    const leap = (to, then) => {
      S.carry = true; let left = 2; const gen = S.gen; sfx('win', horse.obj.position, { volume: 0.5 });
      mounts.forEach((m, i) => { fx.burst(_p.copy(m.obj.position).setY(3), m.who.color, 24); flow.wait(0.5 + i * 0.25).then(() => go(m, to[i], { arc: 6, dur: 1.15, onLand: () => { game.shake(0.3, m.obj.position); if (!--left && gen === S.gen) { S.carry = false; then(); } } })); });
    };
    const solveRide1 = () => { if (S.solved.ride1) return; S.solved.ride1 = true; bridges[1].open(); say('bubu', '驾！它自己跳起来了！', 2); leap(PUZ[1].start.map((c) => b3.at(...c)), begin2); };
    const begin2 = () => { S.stage = 2; mounts.forEach((m, i) => { m.board = b3; [m.c, m.r] = PUZ[1].start[i]; m.sel = null; b3.at(m.c, m.r, m.obj.position); }); flow.reach(2); game.objective('把占着星星的小兵顶开，马和车都停上星星'); if (!game.quiet) { say('pawn', '这颗星星是我的床。不让。', 2.4); } };
    const solveRide2 = () => { if (S.solved.ride2) return; S.solved.ride2 = true; bridges[2].open(); leap([v3(-7, 0, -90), v3(7, 0, -90)], begin3); };
    const begin3 = () => { S.stage = 3; mounts.forEach((m, i) => { getOff(m, false); m.board = null; m.obj.position.set(i ? 7 : -7, 0, -90); }); flow.reach(3); game.objective('走上最大的棋盘'); };

    // ================================================================ 三、皇后
    const queen = spawn('three', 'queen', 'black', b4, 4, 7);
    const Q = (S.Q = { on: false, prey: null, taunt: null, path: [], drops: 0, down: 0, armed: false });
    const hatch = TRAPS.map((t) => {
      const at = b4.at(t.c, t.r), pit = new THREE.Mesh(new THREE.PlaneGeometry(CELL, CELL).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0x020203 })); pit.position.set(at.x, -0.28, at.z); K.parent('three').add(pit);
      const doors = [-1, 1].map((s) => { const g = K.rig((b) => { b.add('steelDark', rbox(CELL / 2 - 0.06, 0.18, CELL - 0.1, 0.04), [-s * (CELL / 4), -0.1, 0]); for (const z of [-0.9, 0, 0.9]) b.add(t.by === 1 ? 'paintTeal' : t.by === 0 ? 'paintYellow' : s < 0 ? 'paintYellow' : 'paintTeal', rbox(0.9, 0.03, 0.3, 0.01), [-s * (CELL / 4), 0.0, z], [0, 0.6, 0]); }, { parent: K.parent('three') }); g.position.set(at.x + s * (CELL / 2 - 0.02), 0, at.z); return g; });
      return Object.assign(t, { at, doors, open: 0, k: 0, used: false, pull: [0, 0] });
    });
    const levers = [-1, 1].map((s, i) => {
      const g = K.rig((b) => { b.add('floor', rbox(4, 0.8, 5, 0.12), [0, -0.46, 0]); b.add('wood', rbox(0.9, 9, 0.9), [0, -5, 0]); b.add('steelDark', rbox(1.5, 0.7, 1.2, 0.1), [0, 0.3, 0]); b.add(i ? 'paintTeal' : 'paintYellow', torus(0.95, 0.09, 8, 28).rotateX(PI / 2), [0, 0.08, 0]); }, { parent: K.parent('three') });
      const arm = K.rig((b) => { b.add('steel', cylG(0.13, 2.6, 12), [0, 1.3, 0]); b.add(i ? 'paintTeal' : mats.get('felt', { color: '#e08a3c' }), ball(0.36), [0, 2.7, 0]); }, { parent: g }); arm.position.y = 0.5;
      g.position.set(s * 14.6, 0, b4.at(0, 3).z); K.hit([s * 14.6, -0.46, g.position.z], [4, 0.8, 5]); K.hit([s * 14.6, 0.6, g.position.z], [1.2, 1.2, 1], { surface: 'metal' });
      return { g, arm, t: 0, s };
    });
    const live = () => TRAPS.filter((t) => !t.used && (t.by === 2 ? Q.drops >= 2 : true));
    const pull = (i) => {
      const L = levers[i]; if (L.t > 0) return; L.t = 1; sfx('lever', L.g.position);
      for (const t of TRAPS) { if (t.by === i) t.open = 1.3; else if (t.by === 2 && live().includes(t)) { t.pull[i] = 2.2; if (t.pull[0] > 0 && t.pull[1] > 0) t.open = 1.3; } if (t.open === 1.3) spring(t); }
    };
    const spring = (t) => { sfx('door', t.at, { pitch: 1.3 }); for (const p of players) if (p.alive && abs(p.pos.x - t.at.x) < 1.4 && abs(p.pos.z - t.at.z) < 1.4 && p.pos.y < 1) { p.launch([0, 21.5, 0]); if (!S.boing) { S.boing = true; say(p === B ? 'bubu' : 'tietie', p === B ? '喂！我还在上面呢！' : '你在测试我的重量吗。', 2); } } };
    levers.forEach((L, i) => game.target({ by: i ? 'magnet' : 'needle', kind: 'tap', pos: () => _d.set(L.g.position.x - L.s * 0.2, 2.6, L.g.position.z), range: 7, label: '拉开陷阱', canUse: () => (S.stage === 3 ? Q.on : S.stage === 5) && L.t <= 0, onStart: () => pull(i) }));
    game.on('shout', (p) => { if (S.stage !== 3 || !Q.on) return; Q.taunt = p; if (Q.said !== p.id) { Q.said = p.id; } fx.burst(_p.copy(queen.obj.position).setY(4.4), '#ff5a3c', 10); });
    // 皇后挑路：能直接到就直接到，不能就走一步尽量靠近
    const line = (c0, r0, c1, r1) => { const dc = sign(c1 - c0), dr = sign(r1 - r0), n = max(abs(c1 - c0), abs(r1 - r0)); if (dc && dr && abs(c1 - c0) !== abs(r1 - r0)) return null; return Array.from({ length: n }, (_, i) => [c0 + dc * (i + 1), r0 + dr * (i + 1)]); };
    const planQueen = () => {
      const alive = players.filter((p) => p.alive && p.pos.z < b4.z0 + 0.5 && p.pos.z > b4.z1 - 1); Q.path = []; if (!alive.length || Q.down > 0) return;
      const o = queen.obj.position, prey = alive.includes(Q.taunt) ? Q.taunt : alive.reduce((a, b) => (a.pos.distanceTo(o) < b.pos.distanceTo(o) ? a : b)); Q.prey = prey;
      let [c, r] = b4.cell(prey.pos); c = clamp(c, 0, 7); r = clamp(r, 0, 7);
      const direct = line(queen.c, queen.r, c, r); if (direct?.length) { Q.path = direct; return; }
      let best = null, bs = 1e9; // 停在一个下一步就能打到人的格子
      for (const [dc, dr] of [...DIRS, [1, 1], [1, -1], [-1, 1], [-1, -1]]) for (let i = 1; i < 8; i++) { const nc = queen.c + dc * i, nr = queen.r + dr * i; if (!b4.has(nc, nr)) break; const s = max(abs(nc - c), abs(nr - r)) + (line(nc, nr, c, r) ? 0 : 3); if (s < bs) { bs = s; best = line(queen.c, queen.r, nc, nr); } }
      Q.path = best ?? [];
    };
    actors.push({ on: () => S.stage === 3 && Q.on && Q.down <= 0, plan: planQueen, strike() { if (Q.path.length) goCell(queen, ...Q.path.at(-1), { slide: true, foe: true, onLand: () => game.shake(0.22, queen.obj.position) }); Q.path = []; }, mark(k) { for (const [c, r] of Q.path) marks.put(b4.at(c, r, _p), MARK.red, k); } });
    const dropQueen = (t) => {
      Q.drops++; Q.down = 3.4; Q.path = []; Q.taunt = null; t.used = t.by !== 2 || Q.drops >= 3; queen.mv = null; queen.col.enabled = false; go(queen, _p.copy(t.at).setY(-7), { dur: 0.7, arc: 1.6 });
      sfx('chessCapture', t.at, { pitch: 0.7 }); game.shake(0.45, t.at); fx.dust(t.at, 3); game.slowmo(0.45, 0.45);
      if (Q.drops === 1) { say('queen', '放肆！谁在本宫脚下开洞！', 2.4); say('bubu', '换另一边！这次换你当诱饵！', 2.2); game.objective(t.by === 0 ? '布布喊一声引开皇后，铁铁拉青色陷阱' : '铁铁喊一声引开皇后，布布拉橙色陷阱'); }
      if (Q.drops === 2) { say('queen', '两次！两次！！', 1.8); say('tietie', '中间那个要两根拉杆一起拉。', 2.4); game.objective('引她踩中间的双色格，两人同时拉开'); }
      if (Q.drops >= 3) winQueen();
    };
    const winQueen = () => { if (S.solved.queen) return; S.solved.queen = true; Q.on = false; queen.show = false; queen.col.enabled = false; flow.reach(4); say('queen', '本宫……去楼下……休息一下……', 2.4); flow.wait(2.2).then(startEscort); };

    // ================================================================ 四、护送小兵
    const kids = [[2, '#e08a3c'], [5, '#3fa79b']].map(([c, color], i) => { const p = spawn('three', 'pawn', 'white', b4, c, 0, { show: false }); p.col.enabled = false; p.scarf = K.rig((b) => { const m = mats.get('felt', { color }); b.add(m, torus(0.46, 0.2, 10, 24).rotateX(PI / 2), [0, 1.4, 0]); for (const q of [-1, 1]) b.add(m, rbox(0.34, 0.95, 0.12, 0.05), [q * 0.22, 1.0, -0.6], [0.4, 0, q * 0.2]); }, { parent: K.parent('three') }); p.scarf.visible = false; return p; });
    const king = spawn('three', 'king', 'black', null, 0, 0, { pos: [0, 0, -124.2], keepYaw: true });
    // 两侧等着冲出来的黑车：左边的有铜环（布布勾），右边的包铁皮（铁铁吸）
    const raiders = [-1, 1].flatMap((s) => [0, 1].map(() => { const p = spawn('three', 'rook', 'black', null, 0, 0, { pos: [0, -60, 0], show: false, keepYaw: true, side2: s }); p.col.enabled = false; p.state = 'idle'; p.badge = K.rig((b) => { if (s < 0) { b.add('brass', torus(0.42, 0.1, 8, 22), [0, 1.5, 0.78]); } else b.add('steel', cylG(0.78, 0.5, 28), [0, 1.24, 0]); }, { parent: K.parent('three') }); p.badge.visible = false; return p; }));
    const E = (S.E = { on: false, n: 0, lost: 0, stomp: [], done: [false, false] });
    // 每两拍一轮：先有车冲出来，挡住了，小兵才往前走一步
    const WAVES = [[[-1, 0]], [[1, 1]], [[-1, 1]], [[1, 0], [-1, 1]], [[-1, 0], [1, 1]], [[1, 0], [-1, 0]], [[-1, 1], [1, 0]]];
    const startEscort = () => {
      S.stage = 4; S.tempo = undefined; E.on = true; queen.show = false; queen.col.enabled = false; kids.forEach((k, i) => { k.show = k.scarf.visible = k.col.enabled = true; k.obj.position.y = 9; go(k, b4.at(k.c, 0, _p), { arc: 0.1, dur: 0.6 }); k.keepYaw = true; k.obj.rotation.y = PI; });
      if (game.quiet) return; say('pawn', '老大！带我们去底线！我们要升职！', 2.6); say('bubu', '黑车冲出来就勾住它！', 2); game.objective('布布拽住左边的黑车，铁铁拽住右边的');
    };
    S.startEscort = startEscort;
    raiders.forEach((a) => { a.target = game.target({ by: a.side2 < 0 ? 'needle' : 'magnet', kind: 'hold', pos: () => _d.set(a.obj.position.x, 1.5, a.obj.position.z), range: 13, label: a.side2 < 0 ? '按住：勾住它' : '按住：吸住它', canUse: () => a.state === 'aim', onHold: () => { a.held = 0.2; } }); });
    const launchWave = () => {
      const lead = min(...kids.map((k) => k.r)), list = WAVES[clamp(lead, 0, WAVES.length - 1)];
      for (const [s, who] of list) { let k = kids[who]; if (E.done[who]) k = kids[1 - who]; if (E.done[kids.indexOf(k)]) continue; const near = kids[s < 0 ? 0 : 1]; if (near.r === k.r && !E.done[s < 0 ? 0 : 1]) k = near; const a = raiders.find((r) => r.side2 === s && r.state === 'idle'); if (!a) continue; a.state = 'aim'; a.prey = k; a.held = 0; a.show = true; a.badge.visible = true; a.obj.rotation.set(0, s < 0 ? PI / 2 : -PI / 2, 0); a.lean = 0; b4.at(s < 0 ? 0 : 7, k.r, a.obj.position); sfx('chessMove', a.obj.position, { pitch: 0.7 }); }
    };
    const resolveWave = () => {
      for (const a of raiders) {
        if (a.state !== 'aim') continue; const s = a.side2, k = a.prey;
        if (a.held > 0) { a.state = 'gone'; a.keepYaw = true; sfx('clang', a.obj.position); fx.sparks(_p.copy(a.obj.position).setY(1.5), null, 22); game.shake(0.2, a.obj.position); go(a, _p.set(a.obj.position.x + s * 12, -14, a.obj.position.z), { arc: 7, dur: 0.95, onLand: () => { a.state = 'idle'; a.show = a.badge.visible = false; } }); E.saved = (E.saved ?? 0) + 1; }
        else { a.state = 'gone'; go(a, _p.copy(k.obj.position), { slide: true, foe: true, onLand: () => { sfx('chessCapture', k.obj.position); k.r = max(0, k.r - 1); go(k, b4.at(k.c, k.r, _p), { arc: 4, dur: 0.6 }); fx.poof(k.obj.position); E.lost++; if (E.lost === 1) say('pawn', '哎哟！退一步，再来！', 1.8); go(a, _p.set(a.obj.position.x - s * 0, 0, a.obj.position.z), { arc: 0.4, dur: 0.3, onLand: () => { fx.poof(a.obj.position); a.state = 'idle'; a.show = a.badge.visible = false; a.obj.position.y = -60; } }); } }); }
      }
    };
    actors.push({
      on: () => S.stage === 4 && E.on,
      plan(n) {
        E.n++; E.stomp = [];
        if (E.n % 2 === 1) launchWave(); else if (E.n > 4) for (const p of players) if (p.alive && p.pos.z < b4.z0 && p.pos.z > b4.z1) E.stomp.push(b4.cell(p.pos).map((v) => clamp(v, 0, 7))); // 空拍里，国王往人脚下扔棋子
      },
      strike() {
        if (E.n % 2 === 1) resolveWave();
        else kids.forEach((k, i) => { if (E.done[i] || k.mv) return; if (k.r < 7) goCell(k, k.c, k.r + 1, { arc: 1.3 }); if (k.r === 7) { E.done[i] = true; promote(k, i); } });
        E.stomp.forEach((c, i) => { const s = stomps[i]; if (!s) return; s.show = true; s.c = c[0]; s.r = c[1]; b4.at(...c, s.obj.position); s.obj.position.y = 9; go(s, b4.at(...c, _p), { dur: 0.22, arc: 0, foe: true, onLand: () => flow.wait(0.5).then(() => { fx.poof(s.obj.position); s.show = false; s.obj.position.y = -60; }) }); });
      },
      mark(k) {
        for (const a of raiders) if (a.state === 'aim') { const [c1, r] = [a.prey.c, a.prey.r]; for (let c = a.side2 < 0 ? 1 : 6; ; c -= a.side2) { marks.put(b4.at(c, r, _p), MARK.red, k, a.held > 0 ? 0.35 : 1); if (c === c1) break; } }
        for (const c of E.stomp) marks.put(b4.at(...c, _p), MARK.red, k);
      },
    });
    const stomps = [0, 1].map(() => { const p = spawn('three', 'pawn', 'black', null, 0, 0, { pos: [0, -60, 0], show: false, keepYaw: true }); p.col.enabled = false; return p; });
    const crowned = kids.map((k) => { const p = spawn('three', 'queen', 'white', null, 0, 0, { pos: [0, -60, 0], show: false, keepYaw: true, yaw: PI }); p.col.enabled = false; return p; });
    const promote = (k, i) => flow.wait(0.4).then(() => {
      const at = b4.at(k.c, 7), q = crowned[i]; k.show = k.scarf.visible = k.col.enabled = false; q.show = true; q.obj.position.copy(at); q.squash = 1; q.col.enabled = true; fx.confetti(_p.copy(at).setY(3)); fx.burst(_p.copy(at).setY(2), k === kids[0] ? '#ffb05c' : '#7ff0e0', 40); sfx('win', at); game.shake(0.3, at);
      if (E.done[0] && E.done[1]) { E.on = false; for (const a of raiders) if (a.state === 'aim') { a.state = 'idle'; a.show = a.badge.visible = false; } S.check = 0.01; S.shout = [0, 0]; flow.reach(5); say('pawn', '升职了！老大，下令吧！', 2); game.objective('两人一起按“喊”：将军！'); }
    });
    game.on('shout', (p) => { if (S.check && !S.mate) S.shout[p.id] = 2.5; });
    const checkmate = () => {
      if (S.mate) return; S.mate = true; S.stage = 5; E.on = false; E.stomp = []; game.objective(''); sfx('boxOpen', king.obj.position); game.shake(0.5);
      crowned.forEach((q, i) => { q.show = true; q.obj.position.copy(b4.at(i ? 5 : 2, 7)); go(q, v3(i ? 6.4 : -6.4, 0, -122.4), { slide: true }); });
      S.fall = 0.001; king.col.enabled = false; game.ui.clearSay?.();
      if (!game.quiet) game.cutscene([
        { from: [7, 4.2, -114], to: [5, 3.4, -116], look: [0, 2.4, -124], time: 2.6, focus: 11, say: ['clock', '将军。……这盘棋，他下了四十年。', 2.4] },
        { from: [-6, 6, -112], to: [-3, 4.6, -116], look: [0, 4, -131], lookTo: [0, 3.4, -131], time: 2.8, say: ['clock', '行吧，进来。鞋底擦擦。', 2] },
      ]).then(() => { game.objective('走进座钟'); });
      flow.wait(game.quiet ? 0.1 : 1.6).then(() => { clock.open = true; sfx('door', clock.pos); });
    };
    S.mateNow = checkmate;

    // ---------- 场景里的小东西 ----------
    K.flush();
    for (const s of Object.values(sets)) s.build();
    const cc = chessClock(game, K, [6.6, 0, -34.4], () => { S.cc = (S.cc ?? 0) + 1; if (S.cc === 1) say('clock', '别乱按！那盘棋我还在想呢！', 2.2); if (S.cc === 4) say('clock', '再按，我让你俩也等四十年。', 2.4); });
    mets.push(metronome(K, [-5.6, 0, 2.2], 0.85), metronome(K, [-6, 0, -88.2], 1));
    for (const [x, z] of [[-5.6, 2.2], [-6, -88.2]]) K.hit([x, 1.6, z], [1.8, 3.2, 1.8], { noCam: true });
    game.prop('vintage_oil_lamp', { pos: [-8.4, 0, -38.2], scale: 0.42, collider: 'cylinder' }); game.prop('vintage_oil_lamp', { pos: [-8.6, 0, -92], scale: 0.42, collider: 'cylinder' });
    game.prop('mantel_clock_01', { pos: [5.4, 0, 4.6], rot: [0, -0.5, 0], scale: 0.62 }); game.prop('potted_plant_04', { pos: [-6, 0, 6], scale: 0.7, collider: 'cylinder' });
    game.prop('book_encyclopedia_set_01', { pos: [-8.6, 0, -34.6], rot: [0, 0.3, 0], scale: 0.62 });
    fx.motes({ center: [2, 7, -30], size: [26, 14, 70], count: 260, color: '#bcd2ff' }); fx.motes({ center: [0, 7, -100], size: [28, 14, 60], count: 220, color: '#bcd2ff' });

    // ---------- 每帧 ----------
    const camera = [game.cameraHint({ pos: [0, 0, -12], radius: 15.5, yaw: PI, pitch: 0.6, dist: 9 }), game.cameraHint({ pos: [0, 0, -47], radius: 13.6, yaw: PI, pitch: 0.74, dist: 11.5 }), game.cameraHint({ pos: [0, 0, -69.5], radius: 14.6, yaw: PI, pitch: 0.74, dist: 12 }), game.cameraHint({ pos: [0, 0, -106.5], radius: 19, yaw: PI, pitch: 0.66, dist: 11 })];
    game.add({ update(dt, t) {
      K.dismountDead();
      for (const m of mounts) { // 骑着的时候：摇杆选格子，跳 = 下来
        const q = m.who; m.seatT = (m.seatT ?? 0) + dt;
        if (!q.rider) { m.sel = null; continue; }
        if (S.carry || !puz()) continue;
        choose(puz(), m); if (q.input.jump && m.seatT > 0.3 && !m.mv) getOff(m);
      }
      if (!game.cut) stepBeat(dt);
      movePieces(dt);
      saddle.position.copy(horse.obj.position); saddle.quaternion.copy(horse.obj.quaternion); saddle.scale.copy(horse.obj.scale); band.position.copy(cart.obj.position); band.quaternion.copy(cart.obj.quaternion); band.scale.copy(cart.obj.scale);
      for (const p of [...kids]) { p.scarf.position.copy(p.obj.position); p.scarf.quaternion.copy(p.obj.quaternion); p.scarf.scale.copy(p.obj.scale); }
      for (const a of raiders) { a.held -= dt; if (a.state === 'aim') { const base = b4.at(a.side2 < 0 ? 0 : 7, a.prey.r, _p), pullB = a.held > 0; a.obj.position.x = damp(a.obj.position.x, base.x + a.side2 * (pullB ? 0.9 : 0.2 - beat.k * 0.4), 10, dt); a.lean = damp(a.lean ?? 0, pullB ? -0.28 : 0.1 * beat.k, 10, dt); if (pullB) a.obj.position.z = base.z + sin(t * 50) * 0.04; } a.badge.position.copy(a.obj.position); a.badge.quaternion.copy(a.obj.quaternion); }
      marks.begin(t); if (!game.cut || S.cutMarks) for (const a of actors) if (a.on()) a.mark(beat.k);
      if (S.stage === 3 && !S.solved.queen) for (const h of TRAPS) if (live().includes(h)) marks.put(_p.copy(h.at), MARK.trap, h.by, 1, queen.c === h.c && queen.r === h.r && !queen.mv && Q.down <= 0 ? 0.5 + 0.5 * sin(t * 16) : 0);
      marks.end();
      for (const m of mets) m.set(beat.n, beat.k); cc.update(dt, beat);

      // 过河
      if (S.stage === 0 && pads[0].count && pads[1].count) open1();
      // 马车
      if ((S.stage === 1 || S.stage === 2) && !S.carry && !S.solved[puz().key] && onStar(puz())) (S.stage === 1 ? solveRide1 : solveRide2)();
      // 皇后
      for (const L of levers) { L.t = max(0, L.t - dt / 1.3); L.arm.rotation.z = -L.s * lerp(-0.5, 0.6, smoothstep(L.t, 0, 1) * (L.t > 0 ? 1 : 0)); }
      for (const h of TRAPS) { h.open -= dt; h.pull[0] -= dt; h.pull[1] -= dt; h.k = damp(h.k, h.open > 0 ? 1 : 0, 16, dt); h.doors.forEach((d, i) => { d.rotation.z = (i ? 1 : -1) * h.k * 1.4; }); if (h.open > 0 && S.stage === 3 && Q.on && Q.down <= 0 && !h.used && queen.c === h.c && queen.r === h.r && !queen.mv) dropQueen(h); }
      if (S.stage === 3 && Q.on && Q.down > 0 && (Q.down -= dt) <= 0) { queen.show = true; queen.col.enabled = true; queen.c = 4; queen.r = 7; queen.obj.position.copy(b4.at(4, 7)).setY(12); go(queen, b4.at(4, 7, _p), { dur: 0.4, arc: 0, onLand: () => game.shake(0.4, queen.obj.position) }); S.tempo = Q.drops === 1 ? 2.15 : 1.95; }
      // 将军
      if (S.check && !S.mate) { S.check += dt; S.shout[0] -= dt; S.shout[1] -= dt; if ((S.shout[0] > 0 && S.shout[1] > 0) || S.check > 16) checkmate(); }
      if (S.fall) { S.fall += dt; const k = clamp((S.fall - 0.7) / 1.1, 0, 1); king.lean = -(k ** 2.2) * 1.42 + (k >= 1 ? sin(min(1, (S.fall - 1.8) * 3) * PI) * 0.08 : sin(S.fall * 22) * 0.02 * (1 - k)); if (k >= 1 && !S.thud) { S.thud = true; sfx('explosion', king.obj.position, { volume: 0.4, pitch: 0.8 }); sfx('timerRing', clock.pos); game.shake(0.7); fx.dust(v3(0, 0.3, -128), 4); } }
      doorL.intensity = damp(doorL.intensity, clock.open ? 260 : 0, 2, dt); clock.update(dt, t);
      lampA.intensity = 146 + sin(t * 9) * 6 + sin(t * 23) * 4; lampB.intensity = 136 + sin(t * 8 + 2) * 6 + sin(t * 21) * 4;
      if (S.mate && clock.k > 0.6 && !game.cut && flow.both((p) => p.pos.z < -127.4 && abs(p.pos.x) < 3.4)) flow.end([]);
    } });

    // ---------- 台词和提示 ----------
    flow.start([
      { from: [13, 11, 10], to: [9, 8, 0], look: [0, 0, -14], lookTo: [0, 1, -30], time: 3.4, focus: 26, say: ['clock', '小声点。我和师傅的棋还没下完。', 2.4] },
      { from: [3.6, 2, -1.4], to: [3, 1.7, -0.6], look: [0, 0.9, 3.4], time: 2.8, say: ['bubu', '门就在棋盘后面？走过去不就完了。', 2.4] },
    ], () => { game.objective('红格子别站：走到对面，两人各踩一块踏板'); });
    flow.once(() => flow.ready && flow.some((p) => p.pos.z < -2), () => say('tietie', '它们一拍走一步。红格，是下一步。', 2.6));
    flow.once(() => S.stage === 0 && flow.ready && flow.some((p) => p.pos.z < -18), () => { say('bubu', '等车滑过去，咱俩一起踩！', 2.2); });
    flow.once(() => S.stage === 1 && flow.some((p) => p.pos.z < -33 && p.pos.y > -1), () => { say('clock', '那匹马脾气好。车嘛，刹不住。', 2.4); game.objective('布布按“飞针”骑马，铁铁按“磁力”上战车'); });
    flow.once(() => S.ridden?.[0] && S.ridden?.[1], () => { if (S.stage === 1) game.objective('推摇杆选格子，到拍就走；把两颗都停上星星'); });
    flow.once(() => S.ridden?.[1], () => say('tietie', '这车一滑到底。请系好安全带。', 2.4));
    flow.once(() => S.stage === 3 && flow.both((p) => p.pos.z < -95 && p.pos.y > -1), () => {
      const begin = () => { Q.on = true; beat.t = 0; beat.T = 2.4; game.objective('一人把皇后引上陷阱格，一人拉同色拉杆'); say('bubu', '喊一声她就追谁！这个我擅长。', 2.4); };
      game.cutscene([{ from: [6.4, 2.6, -108], to: [4.6, 2, -110.4], look: [1.6, 2.5, -117], time: 3, focus: 8, say: ['queen', '两只玩具，也敢上本宫的棋盘？', 2.6] }]).then(begin);
    });
    flow.once(() => S.stage === 5 && S.mate, () => {});
    flow.hint(() => S.stage === 0 && flow.ready, 'clock', '等横着跑的车停下，两人一起踩。', 45);
    flow.hint(() => S.stage === 1 && !(B.rider && T.rider), 'clock', '毛的骑马，铁的上车。按能力，不是按我。', 35);
    flow.hint(() => S.stage === 1 && B.rider && T.rider, 'clock', '马走日，车走直线。看准发亮的格子。', 40);
    flow.hint(() => S.stage === 2 && !S.pushed, 'clock', '车刹不住？让马站在前面，替它挡一下。', 40);
    flow.hint(() => S.stage === 2 && S.pushed, 'clock', '兵一走，马赶紧跳上去。慢了他又回来睡。', 40);
    flow.hint(() => S.stage === 3 && Q.on, 'clock', '站在陷阱格上等脚下变红，再跑。她准来。', 40);
    flow.hint(() => S.stage === 4 && E.on, 'clock', '站近一点，提前按住。车一冲就拽住了。', 40);

    // ---------- 调试 ----------
    const ride = (m, z, i) => { m.board = z.board; [m.c, m.r] = z.start[i]; m.mv = null; z.board.at(m.c, m.r, m.obj.position); };
    S.pieces = { horse, cart, lazy, queen, king, kids, raiders }; S.puz = PUZ; S.traps = TRAPS; S.levers = levers; S.boards = [b1, b2, b3, b4]; S.pads = pads; S.beatNow = beat; S.clock = clock; S.marks = marks; S.all = all;
    game.x2a = {
      S, solve: { cross: open1, ride1: solveRide1, ride2: solveRide2, queen: winQueen, escort: () => { E.done = [true, true]; kids.forEach(promote); }, mate: checkmate },
      goto(i) {
        flow.ready = true; S.gen++; S.carry = false; players.forEach((p) => { p.rider = null; p.pose(null); });
        if (i >= 1) { S.solved.cross = true; S.stage = 1; bridges[0].open(true); pads.forEach((p) => { p.enabled = false; }); }
        if (i >= 2) { S.solved.ride1 = true; S.stage = 2; bridges[1].open(true); mounts.forEach((m, k) => ride(m, PUZ[1], k)); }
        if (i >= 3) { S.solved.ride2 = true; S.stage = 3; bridges[2].open(true); mounts.forEach((m, k) => { m.board = null; m.mv = null; m.obj.position.set(k ? 7 : -7, 0, -90); }); }
        if (i >= 4) { S.solved.queen = true; Q.on = false; Q.drops = 3; TRAPS.forEach((t) => { t.used = true; }); queen.show = false; queen.col.enabled = false; }
        game.warp(i); beat.t = 0;
        if (i === 4) startEscort(); if (i >= 5) { E.on = false; S.stage = 4; checkmate(); }
      },
    };
  },
};
