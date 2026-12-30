// 第四章《漏水的厨房》
// ── 布局（1 单位 = 5 厘米，朝 -Z 前进）──
// A 滴水板 y0    z +13→-15    试玩；茶杯滑轮：水枪灌杯子，把布布吊上碗架；布布用泡泡把铁铁接上去      CP0
//   碗架   y4.6  z -15→-23    后面是积水沟（掉下去能游回来），11 宽：踩泡泡过去 / 坐泡泡过去
// B 灶台   y4.6  z -34→-79    第一排炉头（浇灭 5 秒）CP1；煤气火帘缺口（泡泡、火、煤气阀配合）CP2；锅盖电梯
// C 水槽   y11.2→9 z -79→-122 升降水位的筏子 CP3；对岸踏板开闸门
//   水管间 y9    z -122→-146  报压力、关阀门 CP4；开闸
// D 急流   s 0→334            饭盒船，浮标 CP5–8（见 ch4-river.js）
// E 书架   z -487→-520        顶风走到立体书 CP9
import * as THREE from 'three';
import { V, PI, TAU, clamp, lerp, damp, smooth, rnd, reseed, mtx, Bag, rbox, cyl, lathe, tube, ball, ring, plate, canvasTex, HAND, kitchenMats, G, fork, knife, spoon, lemonSlice, lemon, sponge, soapBottle, matchbox, pot, TOMATO_SVG, makeTomato, makeLabel } from './ch4-kit.js';
import { makeWater, grid, waveAt } from './ch4-water.js';
import { createTools } from './ch4-tools.js';
import { createRiver, zOf, sOf, cx, hy, LEN } from './ch4-river.js';

export default {
  id: 'ch4', index: 4, title: '漏水的厨房', subtitle: '标签在漂，快追', music: 'ch4',
  assets: ['brass_pan_01', 'jug_01', 'pot_enamel_01', 'lemon', 'food_apple_01', 'food_lime_01', 'yellow_onion', 'croissant', 'carrot_cake', 'wooden_spoon', 'vintage_electric_kettle', 'potted_plant_04', 'desk_lamp_arm_01'],

  build(game) {
    reseed(11);
    const { scene, world, stage, fx, audio, mats, players } = game, [B, T] = players;
    const K = kitchenMats(mats), M = (n, o) => mats.get(n, o);
    const S = game.ch4 = { cup: 0, fires: [], level: 7.2, gate: false, pipes: { on: false, score: 0, need: 6, ev: [null, null] }, sluice: false, arena: null, flags: {}, solve: {}, log: [] };
    players.forEach((p) => p.avatar.root.scale.setScalar(1));

    // ── 氛围 ──
    const MOOD = {
      sink: { background: '#0b141c', fog: ['#12212c', 46, 190], hemi: ['#a9c8dc', '#5a4a3a', 1.15], sun: { color: '#d3e4f6', intensity: 3.3, dir: [0.5, 0.85, 0.42] }, exposure: 1.22, bloom: { strength: 0.42, threshold: 1 }, dof: { focusRange: 7, strength: 0.7 }, vignette: 0.28, tint: '#f7fbff', env: 0.85 },
      stove: { background: '#120d0a', fog: ['#1d1613', 40, 165], hemi: ['#a8b6c4', '#6a4028', 1.05], sun: { color: '#ffe2c0', intensity: 3.2, dir: [0.5, 0.85, 0.42] }, exposure: 1.2, bloom: { strength: 0.5, threshold: 1 }, dof: { focusRange: 7, strength: 0.65 }, vignette: 0.3, tint: '#fffaf4', env: 0.8 },
      river: { background: '#0c1820', fog: ['#142836', 60, 210], hemi: ['#b4d2e4', '#4f4a42', 1.2], sun: { color: '#dcebf8', intensity: 3.4, dir: [0.45, 0.8, 0.5] }, exposure: 1.24, bloom: { strength: 0.42, threshold: 1 }, dof: { focusRange: 14, strength: 0.45 }, vignette: 0.26, tint: '#f8fcff', env: 0.9 },
      living: { background: '#140d08', fog: ['#22160d', 40, 150], hemi: ['#b5a48e', '#5a3a20', 1.1], sun: { color: '#ffd3a0', intensity: 3.3, dir: [0.4, 0.85, 0.45] }, exposure: 1.2, bloom: { strength: 0.5, threshold: 1 }, dof: { focusRange: 8, strength: 0.6 }, vignette: 0.32, tint: '#fffaf2', env: 0.75 },
    };
    let mood = 'sink'; stage.setMood(MOOD.sink);
    game.setPath([[0, 0, 12], [0, 0, -8], [0, 4.6, -18], [0, 4.6, -34], [0, 4.6, -60], [0, 4.6, -76], [0, 11.2, -82], [0, 9, -89], [0, 9, -106], [0, 9, -125], [0, 9, -146], [0, 8, -156], [0, 4, -300], [0, -1.5, -486], [0, -1.5, -520]]);

    // ── 检查点：全部由剧情状态激活，不靠走进去 ──
    const cp = (pos, spawns, killY) => game.checkpoint({ pos, radius: 0, spawns, killY });
    cp([0, 0, 8], [[-1.4, 0.1, 8], [1.4, 0.1, 8]], -6);
    cp([0, 4.6, -37], [[-1.4, 4.7, -37], [1.4, 4.7, -37]], 0.2);
    cp([0, 4.6, -70], [[-1.4, 4.7, -69.6], [1.4, 4.7, -69.6]], 0.2);
    cp([0, 9, -89], [[1.6, 9.1, -89.6], [-1.6, 9.1, -89.6]], -9);
    cp([0, 9, -125], [[-3, 9.1, -125], [3, 9.1, -125]], -9);
    cp([0, 9, -148], [[-1.4, 9.1, -147.6], [1.4, 9.1, -147.6]], -9);
    for (const s of [78, 152, 222]) cp([cx(s), hy(s), zOf(s)], [[cx(s) - 0.8, hy(s) + 0.5, zOf(s)], [cx(s) + 0.8, hy(s) + 0.5, zOf(s)]], -60);
    cp([0, -0.7, -491], [[-1.4, -0.6, -491], [1.4, -0.6, -491]], -14);
    const activate = (i) => { if (game.checkpointIndex >= i) return; game.checkpointIndex = i; const c = game.checkpoints[i]; audio.sfx('checkpoint', { pos: c.pos }); for (const p of players) if (p.alive) fx.burst(V(p.pos.x, p.pos.y + 1, p.pos.z), '#ffd27a', 14); };

    // ── 小工具 ──
    const sections = [], bagsToFlush = [];
    const section = (z0, z1) => { const g = new THREE.Group(); g.userData.z = [z0, z1]; scene.add(g); sections.push(g); const b = new Bag(g, mats); b.group = g; bagsToFlush.push(b); return b; };
    const hit = (pos, size, o = {}) => world.addBox({ pos, size, rot: o.rot, moving: o.moving, oneWay: o.oneWay, bounce: o.bounce, data: { surface: o.s ?? 'metal', noCam: !!o.noCam, noJet: !!o.noJet, noBubble: !!o.noBubble } });
    const drum = (pos, radius, height, o = {}) => world.addCylinder({ pos, radius, height, bounce: o.bounce, data: { surface: o.s ?? 'metal', noCam: !!o.noCam } });
    const slab = (b, m, pos, size, o = {}) => { b.add(m, rbox(...size, o.r ?? 0.12, o.r > 0.2 ? 3 : 1), pos, o.rot, 1, o.uv ?? 0.12, o.turn); return hit(pos, size, o); };
    const rig = (build, shadow = true) => { const g = new THREE.Group(), b = new Bag(g, mats); build(b); b.flush(shadow); scene.add(g); return g; };
    const inst = (parent, geo, mat, items, shadow = true) => { const m = new THREE.InstancedMesh(geo, mat, items.length); items.forEach((it, i) => m.setMatrixAt(i, mtx(...it))); m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); parent.add(m); return m; };
    const real = (b, name, pos, ry = 0, s = 1, fb) => { // 写实模型只当摆设；没有就用自己搭的
      const r = game.prop(name, { pos, rot: [0, ry, 0], scale: s, collider: 'none', fallback: () => { const g = new THREE.Group(), q = new Bag(g, mats); fb ? fb(q) : q.add(K.enamel, G.cup(1, 2)); return q.flush(); } }); b.group.add(r.mesh); return r; };
    const triggers = [], hints = [], tasks = [];
    const once = (cond, fn) => triggers.push({ cond, fn });
    const hint = (cond, who, text, wait = 40) => hints.push({ cond, who, text, wait, t: 0 });
    const tween = (sec, fn, done) => tasks.push({ t: 0, sec, fn, done });
    const say = (...a) => { if (a[0] === 'tomato') tom.talk(a[2] ?? 2.4); return game.say(...a); };
    const sfx = (n, pos, o = {}) => audio.sfx(n, { pos, ...o });
    const both = (f) => players.every((p) => p.alive && f(p)), some = (f) => players.some((p) => p.alive && f(p));
    const inZ = (p, a, b) => p.pos.z < a && p.pos.z > b;
    const tools = createTools(game, K), pools = [], _t = V(), _t2 = V();
    const pool = (o, x0, x1, z0, z1, y) => { const w = makeWater({ rect: [x0, x1, z0, z1], ...o }); const e = { w, x0, x1, z0, z1, y: typeof y === 'function' ? y : () => y }; tools.waters.push(e); pools.push(e); return e; };
    const near = (z, r = 60) => players.some((p) => Math.abs(p.pos.z - z) < r);

    // ── 番茄定时器"三分" ──
    game.speaker('tomato', { name: '三分', svg: TOMATO_SVG, voice: 'clock', pitch: 1.75 });
    const tom = makeTomato(mats, K); scene.add(tom.group); const TOM = [[-5.2, 0, 1.6, 0.5], [-7, 4.6, -39.5, 0.6], [7.2, 4.6, -71, -0.6], [-6, 9, -88.2, 0.5], [0, 9, -127.2, 0], [3.4, 9, -148.4, -0.4]]; let tomAt = -1;
    const tomato = { ride: false };
    const ringJam = () => { tom.ring(1.1); sfx('timerRing', tom.group.position); };

    // ── 标签：一直在前面 ──
    const label = makeLabel(mats); scene.add(label.group); const lab = { pos: V(0, 1.2, 2), want: V(0, 1.2, 2), i: 0, free: true, spin: 0 };
    const WAY = [[0.5, 1.0, -1], [2.5, 1.3, -10], [-1, 6.6, -19], [1.5, 7, -31], [-1.5, 6.4, -41], [1.5, 7, -54], [0, 7, -68], [2, 12.6, -80], [3, 10.4, -93], [6, 11.4, -106], [2, 11.6, -121], [0, 12.4, -133], [0, 11.6, -144]];

    // ── 远景：左墙瓷砖、窗、右边的黑屋子 ──
    const rainMat = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uFlash: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
      fragmentShader: `uniform float uT, uFlash; varying vec2 u; float h( vec2 p ){ return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 43758.5 ); }
      void main(){ vec2 q = u * vec2( 26., 9. ); q.y += uT * ( .5 + h( vec2( floor( q.x ), 1. ) ) * 1.6 ); vec2 c = floor( q ), f = fract( q ) - .5; float r = h( c ), d = smoothstep( .16, .0, length( ( f - vec2( ( r - .5 ) * .6, 0. ) ) * vec2( 1., .5 ) ) ) * step( .45, r ), tr = smoothstep( .09, .0, abs( f.x - ( r - .5 ) * .6 ) ) * step( .45, r ) * smoothstep( -.1, .5, f.y ) * .35;
        vec2 v = u + ( d + tr ) * .06; vec3 s = mix( vec3( .035, .08, .13 ), vec3( .10, .19, .27 ), v.y ); s += vec3( 1., .55, .2 ) * .55 * exp( -pow( length( ( v - vec2( .28, .32 ) ) * vec2( 2., 1. ) ) * 6., 2. ) ); s += vec3( .3, .6, .8 ) * .35 * exp( -pow( length( ( v - vec2( .72, .4 ) ) * vec2( 2., 1. ) ) * 7., 2. ) );
        s *= 1. + d * 1.6; s += vec3( .75, .88, 1. ) * uFlash * ( .5 + v.y ) * 1.6; gl_FragColor = vec4( s, 1. ); }` }); rainMat.userData.noShadow = true;
    const winPos = [];
    const windowOn = (b, x, y, z, w, h) => { b.add(rainMat, new THREE.PlaneGeometry(w, h), [x + 0.05, y, z], [0, PI / 2, 0], 1, 0); const F = M('woodPainted', { color: '#dfe6e2' });
      for (const e of [-1, 0, 1]) b.add(F, rbox(0.7, h + 1, e ? 0.9 : 0.4, 0.08), [x + 0.25, y, z + e * w / 2]); for (const e of [-1, 0.16, 1]) b.add(F, rbox(0.7, Math.abs(e) === 1 ? 0.9 : 0.4, w + 1, 0.08), [x + 0.25, y + e * h / 2, z]); b.add(F, rbox(2.2, 0.4, w + 2.4, 0.1), [x + 1, y - h / 2 - 0.6, z]); winPos.push([x + 3, y, z]); };
    const wallRun = (z0, z1, x, tiles = 15, y0 = -6) => { const b = section(z0, z1), L = z0 - z1, zc = (z0 + z1) / 2; b.add(K.tile, new THREE.PlaneGeometry(L, tiles - y0), [x, (tiles + y0) / 2, zc], [0, PI / 2, 0], 1, 0.114); b.add(K.tileDark, rbox(0.35, 1.1, L, 0.1), [x + 0.1, tiles, zc], undefined, 1, 0.114); b.add(M('plaster', { color: '#9fb0ac' }), new THREE.PlaneGeometry(L, 24), [x, tiles + 12.4, zc], [0, PI / 2, 0], 1, 0.08); return b; };
    const W1 = wallRun(24, -36, -11.6, 7), W2 = wallRun(-36, -86, -11.6), W3 = wallRun(-86, -150, -14.8, 21, -6);
    windowOn(W1, -11.5, 13.4, -4, 15, 11); windowOn(W3, -14.7, 25.5, -103, 20, 9);
    for (const [a, c] of [[-140, -300], [-300, -520]]) { const b = section(a, c); b.group.userData.from = -108; const L = a - c, zc = (a + c) / 2, y = c < -400 ? 0 : 6; b.add(K.tile, new THREE.PlaneGeometry(L, 30), [-24, y + 6, zc], [0, PI / 2, 0], 1, 0.114); b.add(K.tileDark, rbox(0.4, 1.2, L, 0.1), [-23.9, y + 21, zc], undefined, 1, 0.114); b.add(M('plaster', { color: '#9fb0ac' }), new THREE.PlaneGeometry(L, 26), [-24, y + 34, zc], [0, PI / 2, 0], 1, 0.08); for (let z = a - 36; z > c + 20; z -= 62) windowOn(b, -23.9, y + 15, z, 18, 11); }
    { const b = section(30, -520); b.group.userData.always = true; b.add(M('wood', { color: '#5a6470' }), new THREE.PlaneGeometry(150, 600), [70, -26, -240], [-PI / 2, 0, 0], 1, 0.05);
      const cab = M('woodPainted', { color: '#4d6460' }), warm = new THREE.MeshBasicMaterial({ color: '#ffb35c' }); for (let z = 0; z > -520; z -= 34) { b.add(cab, rbox(12, 26, 31, 0.3), [78, -13, z]); b.add(cab, rbox(8, 20, 31, 0.3), [80, 26, z]); if (z % 68 === 0) b.add(warm, rbox(0.4, 0.5, 14, 0.1), [75.6, 15.4, z]); } }

    // ═════ A 滴水板 ═════
    const A = section(14, -34), film = pool({ geo: grid(21.6, 27.6, 22, 28), pos: [0, 0.1, -0.9], depth: 0.35, absorb: 0.55, amp: 0.015, flow: [0.02, 0.05], bump: 0.22, foam: 0.5, caustic: 0.8 }, -10.8, 10.8, -14.7, 12.9, 0.1); A.group.add(film.w.mesh);
    hit([0, -1, -11], [22.4, 2, 50]); A.add(K.wet, rbox(22.4, 1, 50, 0.12), [0, -0.5, -11], undefined, 1, 0.1); A.add(K.enamel, rbox(22.4, 8, 0.6, 0.1), [0, -4.6, 13.8]);
    inst(A.group, rbox(0.34, 0.16, 25, 0.08, 2), K.wet, Array.from({ length: 13 }, (_, i) => [[-8.4 + i * 1.4, 0.02, -1]]), false);
    A.add(K.chrome, tube([[10.9, 0.12, 13], [10.9, 0.12, -14.8]], 0.2, 4, 8)); hit([11.2, 0.3, -1], [0.4, 0.6, 28], { noCam: true });
    hit([-11.8, 12, -36], [0.6, 60, 104], { s: 'wood' });                 // 左墙
    soapBottle(A.at([8, 0, 3.4], [0, -0.5, 0]), K, 1); drum([8, 3.2, 3.4], 1.4, 6.4);
    sponge(A.at([-8, 0, 6.2], [0, 0.3, 0]), K); hit([-8, 0.62, 6.2], [4, 1.24, 2.6], { rot: [0, 0.3, 0], s: 'paper', bounce: 12.5 });
    for (let i = 0; i < 4; i++) A.add([K.china, K.blue, K.china, K.green][i], G.dish(2.1 - i * 0.12), [-8.6, i * 0.3, -9.2]); drum([-8.6, 0.6, -9.2], 1.9, 1.3); lemonSlice(A.at([5.2, 0.06, 8.6]), K, 1.3, 0.24);
    knife(A.at([4.6, 0, -2.2], [0, 2.3, 0]), K.chrome, K.red, 0.8); real(A, 'wooden_spoon', [-3.4, 0.05, 6.4], 0.9, 1, (b) => spoon(b, 'woodLight', 0.6)); real(A, 'jug_01', [-9, 0, -4.6], 2.4, 0.9, (b) => b.add(K.enamel, G.cup(1.5, 3.4))); drum([-9, 1.9, -4.6], 1.5, 3.8);
    real(A, 'food_lime_01', [7.3, 0.05, 7.6], 0.4, 1, (b) => lemon(b, K, 0.7)); matchbox(A.at([9, 0.1, -1.6], [0, 1.2, 0]), K, mats);
    // 杯子琴：水越多音越低，水枪和泡泡都能敲响（无用彩蛋）
    const glasses = [0, 1, 2, 3, 4].map((i) => { const z = -4.6 - i * 2.1, x = 9.3; A.add(K.glass, G.glass(0.72, 2.3), [x, 0.05, z]); A.add(K.water, cyl(0.6, 0.35 + (4 - i) * 0.38, 20), [x, 0.3 + (0.35 + (4 - i) * 0.38) / 2, z]); drum([x, 1.2, z], 0.72, 2.3); let cd = 0;
      const play = () => { if (game.time < cd) return; cd = game.time + 0.45; sfx('spoonTing', V(x, 2, z), { pitch: [0.75, 0.84, 0.945, 1.125, 1.26][i] }); fx.burst(V(x, 2.6, z), '#cdefff', 8); S.log.push('note' + i); };
      tools.wet({ pos: V(x, 1.7, z), r: 0.75, aim: 0.5, range: 7, hit: play }); return { x, z, play }; });

    // 碗架：前面一排立着的盘子，上面搁着木砧板
    hit([0, 2.3, -19], [22.4, 4.6, 8]); A.add('steelDark', rbox(22, 4.1, 6.6, 0.1), [0, 2.05, -19.4]);
    A.add('woodLight', rbox(22.2, 0.5, 8, 0.16, 2), [0, 4.36, -19], undefined, 1, 0.1, true); A.add('wood', rbox(22.3, 0.2, 0.3, 0.06), [0, 4.4, -15.05]);
    for (let i = 0; i < 9; i++) A.add([K.china, K.blue, K.china, K.enamel, K.green][i % 5], G.dish(1.95, 0.3), [-9.4 + i * 2.35, 2.05, -15.75], [PI / 2 - 0.12, 0, 0]);
    for (const y of [0.35, 3.4]) A.add(K.chrome, tube([[-11, y, -15.2], [11, y, -15.2]], 0.09, 2, 8)); for (let i = 0; i <= 18; i++) A.add(K.chrome, cyl(0.055, 4, 6), [-10.6 + i * 1.178, 2.05, -15.2]);
    // 后沟积水 + 回程台阶
    const trough = pool({ geo: grid(22, 11, 26, 14), pos: [0, 1.0, -28.5], depth: 1.0, absorb: 0.5, amp: 0.05, flow: [0.03, 0.08] }, -11, 11, -34, -23, 1.0); A.group.add(trough.w.mesh); game.water({ pos: [0, 0, -28.5], size: [22.4, 2, 11], level: 1.0 });
    sponge(A.at([-7.4, 0, -24.8]), K, 3.6, 1.3, 3.2); hit([-7.4, 0.65, -24.8], [3.6, 1.3, 3.2], { s: 'paper' }); A.add(K.blue, rbox(3, 3, 2.8, 0.3, 3), [-4.1, 1.5, -24.6]); hit([-4.1, 1.5, -24.6], [3, 3, 2.8]);   // 每级都要一次单跳够得着：从水里起跳会矮一截

    // 茶杯滑轮：杯子灌满就下沉，碟子升起来
    const LIFT = { cx: -4.2, sx: 1.6, z: -12.9, fill: 0, k: 0 };
    for (const x of [-7.2, 5]) A.add(K.chrome, cyl(0.16, 10.2, 12), [x, 5.1, -12.9]); A.add(K.chrome, tube([[-7.4, 10.1, -12.9], [5.2, 10.1, -12.9]], 0.16, 2, 10)); for (const x of [LIFT.cx, LIFT.sx]) A.add('brass', ring(0.5, 0.14, 10, 24), [x, 9.8, -12.9]);
    const cup = rig((b) => { b.add(K.enamel, G.cup(1.15, 2.1)); b.add(K.blue, ring(1.13, 0.07, 8, 32), [0, 2.12, 0], [PI / 2, 0, 0]); b.add(K.enamel, tube([[-1.05, 2.0, 0], [-0.7, 3.4, 0], [0, 4.0, 0], [0.7, 3.4, 0], [1.05, 2.0, 0]], 0.06, 20, 6)); }), cupWater = new THREE.Mesh(cyl(0.98, 0.05, 28), K.water); cup.add(cupWater);
    const saucer = game.block({ pos: [LIFT.sx, 0.3, LIFT.z], size: [3.7, 0.34, 3.7], shape: 'cylinder', mat: K.china, moving: true, round: 0.12, data: { surface: 'metal' } }); saucer.mesh.add(new THREE.Mesh(ring(1.5, 0.05, 6, 40), K.blue).rotateX(PI / 2).translateZ(-0.16)); for (const e of [-1, 1]) saucer.mesh.add(new THREE.Mesh(tube([[e * 1.75, 0.1, 0], [e * 1.2, 2.6, 0], [0, 3.6, 0]], 0.045, 16, 6), K.chrome));
    const ropeMat = new THREE.MeshStandardMaterial({ color: '#e8d6ad', roughness: 0.9 }), rope = () => { const m = new THREE.Mesh(cyl(0.05, 1, 6), ropeMat); scene.add(m); return m; }, r1 = rope(), r2 = rope(); const setRope = (m, x, y0, y1) => { m.position.set(x, (y0 + y1) / 2, LIFT.z); m.scale.y = Math.max(0.01, y1 - y0); };
    const cupPos = V(); tools.wet({ pos: () => cupPos.set(LIFT.cx, cup.position.y + 1.9, LIFT.z), r: 1.1, aim: 1.4, range: 10.5, hit: (dt, d, p, q) => { LIFT.fill = Math.min(1, LIFT.fill + dt * 0.62); if (Math.random() < 0.2) tools.splash(q, 0.3); } });
    game.add({ update(dt) {
      LIFT.fill = Math.max(0, LIFT.fill - dt * (some((p) => p.ground === saucer.col) ? 0.045 : 0.09)); LIFT.k = damp(LIFT.k, smooth(LIFT.fill), 2.4, dt); S.cup = LIFT.fill;
      cup.position.set(LIFT.cx, lerp(4.5, 0.35, LIFT.k), LIFT.z); cup.rotation.z = Math.sin(game.time * 1.4) * 0.03; cupWater.position.y = 0.3 + LIFT.fill * 1.6; cupWater.scale.x = cupWater.scale.z = 0.86 + LIFT.fill * 0.14;
      const y = lerp(0.3, 4.55, LIFT.k); game.move(saucer, [LIFT.sx, y, LIFT.z]); setRope(r1, LIFT.cx, cup.position.y + 4, 9.8); setRope(r2, LIFT.sx, y + 3.6, 9.8);
    } });

    // ═════ B 灶台 ═════
    const Bz = section(-34, -80); const Y = 4.6;
    const deck = (z0, z1) => { slab(Bz, K.hob, [0, Y - 2.3, (z0 + z1) / 2], [22.4, 4.6, z0 - z1], { r: 0.1 }); Bz.add(K.chrome, rbox(22.5, 0.24, 0.24, 0.08), [0, Y - 0.1, z0 + 0.02]); Bz.add(K.chrome, rbox(22.5, 0.24, 0.24, 0.08), [0, Y - 0.1, z1 - 0.02]); };
    deck(-33.4, -56); deck(-66.2, -79);
    slab(Bz, K.enamel, [10.6, Y + 0.7, -45], [1.2, 1.5, 21.6], { noCam: true }); for (let i = 0; i < 4; i++) { Bz.add(K.black, cyl(0.62, 0.5, 24), [10.2, Y + 1.5, -38 - i * 4.4], [0, 0, 0.5]); Bz.add(K.red, rbox(0.12, 0.06, 0.5, 0.02), [10, Y + 1.82, -38 - i * 4.4], [0, 0, 0.5]); }
    // 炉架：铸铁圈 + 八根爪
    const grate = (b, x, z, r) => { b.add(K.iron, ring(r, 0.13, 6, 36), [x, Y + 0.12, z], [PI / 2, 0, 0]); for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + 0.2; b.add(K.iron, rbox(r * 0.62, 0.24, 0.24, 0.06), [x + Math.cos(a) * r * 0.72, Y + 0.14, z + Math.sin(a) * r * 0.72], [0, -a, 0]); } b.add('brass', cyl(r * 0.38, 0.3, 28, r * 0.33), [x, Y + 0.12, z]); b.add(K.iron, cyl(r * 0.3, 0.16, 28), [x, Y + 0.34, z]); };
    // 火苗：实例化的火舌，蓝根橙尖
    const tongue = lathe([[0, 0], [0.5, 0.05], [0.62, 0.22], [0.5, 0.5], [0.26, 0.78], [0, 1]], 9);
    const flameMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uP: { value: 1 } },
      vertexShader: `uniform float uT, uP; varying float vY, vR, vK; varying vec3 vN, vV; void main(){ vec4 c = instanceMatrix * vec4( 0., 0., 0., 1. ); float ph = c.x * 2.7 + c.z * 1.9; vec3 q = position; float k = ( .72 + .28 * sin( uT * 11. + ph ) * sin( uT * 6.3 + ph * 1.7 ) ) * uP; q.y *= k; q.x += sin( uT * 9. + ph + q.y * 5. ) * .22 * q.y; q.z += cos( uT * 7.7 + ph * 1.3 + q.y * 4. ) * .18 * q.y; q.xz *= .5 + .5 * uP; vY = position.y; vR = fract( ph ); vN = normalize( normalMatrix * mat3( instanceMatrix ) * normal ); vec4 v = modelViewMatrix * instanceMatrix * vec4( q, 1. ); vV = normalize( -v.xyz ); vK = smoothstep( 2.5, 8.5, -v.z ); gl_Position = projectionMatrix * v; }`,
      fragmentShader: `uniform float uP; varying float vY, vR, vK; varying vec3 vN, vV; void main(){ float e = pow( abs( dot( normalize( vN ), normalize( vV ) ) ), 1.3 ); vec3 c = mix( vec3( .10, .32, 1.5 ), vec3( 2.1, .72, .12 ), smoothstep( .1, .5, vY + vR * .12 ) ); c = mix( c, vec3( 2.4, 1.5, .5 ), smoothstep( .45, .2, abs( vY - .4 ) ) * .5 ); gl_FragColor = vec4( c * e * ( 1. - smoothstep( .55, 1., vY ) ) * uP * vK * .38, 1. ); }` });
    const flames = (parent, list) => { const mat = flameMat(), m = new THREE.InstancedMesh(tongue, mat, list.length); list.forEach((it, i) => m.setMatrixAt(i, mtx(it[0], [0, 0, 0], it[1]))); m.computeBoundingSphere(); m.boundingSphere.radius += 3; m.renderOrder = 3; parent.add(m); return mat; };
    // 一处火：区域、浇灭计时、阀门
    const fire = (o) => { const f = { off: 0, p: 1, valve: () => false, hold: 5, was: true, ...o }; const c = V(...o.pos), hs = V(...o.size).multiplyScalar(0.5), q = V(); let wetT = 0;
      f.on = () => f.off <= 0 && !f.valve(); f.inside = (p, r) => Math.abs(p.x - c.x) < hs.x + r && Math.abs(p.y - c.y) < hs.y + r && Math.abs(p.z - c.z) < hs.z + r; f.c = c;
      f.douse = () => { f.off = f.hold; sfx('steamHiss', c); for (const p of o.steam ?? [o.pos]) tools.steam(V(...p), 0.8); };
      const h = game.hazard({ shape: 'box', pos: o.pos, size: o.size, damage: 1, knock: 8 });
      tools.wet({ pos: () => o.aimAt(q), r: o.wr ?? 1, aim: 1.5, range: 10.5, on: () => f.on() || f.off > f.hold - 0.6, hit: (dt) => { if (f.on() && (wetT += dt) > 0.28) { wetT = 0; f.douse(); } } });
      game.add({ update(dt, t) { f.off -= dt; const on = f.on(); f.p = damp(f.p, on ? 1 : f.off > 0 && f.off < 0.9 && !f.valve() ? 0.22 + Math.random() * 0.16 : f.valve() ? 0.05 : 0, on ? 5 : 9, dt); h.enabled = on && f.p > 0.35; f.mat.uniforms.uT.value = t; f.mat.uniforms.uP.value = f.p; if (on && !f.was && near(c.z, 40)) sfx('launch', c, { pitch: 0.55, volume: 0.6 }); f.was = on; o.update?.(dt, t, f); } });
      tools.fires.push(f); S.fires.push(f); return f; };
    const ringOf = (x, y, z, r, n, h, w = 0.5) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU + r; return [[x + Math.cos(a) * r, y, z + Math.sin(a) * r], [w, h * (0.8 + 0.4 * ((i * 7) % 5) / 5), w]]; });
    for (const x of [-4.8, 4.8]) { grate(Bz, x, -46.2, 3.4); const mat = flames(Bz.group, [...ringOf(x, Y + 0.2, -46.2, 1.5, 11, 3.0, 0.9), ...ringOf(x, Y + 0.2, -46.2, 3.0, 20, 3.9, 0.95), ...[-4.3, 4.3].map((e) => [[x + e, Y, -46.2], [0.8, 2.6, 0.8]]), ...[-47.8, -46.4, -45].map((z, i) => [[Math.sign(x) * (9.9 + (i % 2) * 0.5), Y + (x > 0 ? 1.4 : 0), z], [0.8, 2.4, 0.8]])]);
      fire({ mat, pos: [Math.sign(x) * 5.65, Y + 1.6, -46.2], size: [11.3, 3.4, 5.6], hold: 5.5, /* 一直烧到墙边，不留空道 */ aimAt: (q) => q.set(clamp(T.pos.x, x - 2, x + 2), Y + 0.9, clamp(T.pos.z, -49.2, -43.2)), wr: 1.6, steam: [[x - 2, Y + 0.6, -45.2], [x + 2, Y + 0.6, -47.2], [x, Y + 0.6, -45.2]] }); }
    // 煤气火帘：缺口中间一根喷火的铜管
    const GAS = { on: true }; Bz.add('copper', tube([[-11.4, Y - 1.6, -61.5], [11.2, Y - 1.6, -61.5]], 0.42, 4, 14)); for (let i = 0; i < 12; i++) Bz.add('brass', cyl(0.24, 0.5, 12, 0.18), [-10 + i * 1.82, Y - 1.1, -61.5]); Bz.add('steelDark', rbox(22.4, 0.4, 11, 0.1), [0, 0.4, -61.5]); Bz.add('copper', tube([[11, Y - 1.6, -61.5], [11.6, Y - 1.2, -64], [11.6, Y + 0.3, -68], [9.4, Y + 0.4, -73]], 0.2, 24, 8));
    { const l = []; for (let i = 0; i < 24; i++) l.push([[-10.4 + i * 0.9, Y - 0.9, -61.5 + (i % 2 ? 0.3 : -0.3)], [1.0, 6.4 + (i * 5 % 7) * 0.35, 0.9]]); const mat = flames(Bz.group, l); S.curtain = fire({ mat, pos: [0, Y + 2.2, -61.5], size: [21.6, 7.6, 1.5], hold: 5.5, valve: () => !GAS.on, aimAt: (q) => q.set(clamp(T.pos.x, -9, 9), Y + 0.7, -61.5), wr: 1.5, steam: [[-6, Y, -61.5], [0, Y, -61.5], [6, Y, -61.5]] }); }
    const gasPad = game.pad({ pos: [7.2, Y, -73.4], radius: 1.15, onPress: () => { GAS.on = false; sfx('lever', V(7.2, Y, -73.4)); }, onRelease: () => { GAS.on = true; } }); S.gasPad = gasPad;
    { const s = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1), new THREE.MeshStandardMaterial({ roughness: 0.6, map: canvasTex(416, 160, (g, w, h) => { g.fillStyle = '#e9e0c8'; g.fillRect(0, 0, w, h); g.strokeStyle = '#7a2418'; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16); g.fillStyle = '#7a2418'; g.font = `700 76px ${HAND}`; g.textAlign = 'center'; g.fillText('煤气 关', w / 2, 106); }) })); s.position.set(7.2, Y + 1.7, -75.4); Bz.group.add(s); Bz.add('steel', cyl(0.05, 1.8, 8), [7.2, Y + 0.9, -75.45]); }
    // 锅盖电梯：火一开，蒸汽把锅盖顶上去；浇灭就落下来
    const POT = { z: -76.2, top: Y + 1.5, hi: 11.32, k: 1 }; grate(Bz, 0, POT.z, 2.9); pot(Bz.at([0, Y + 0.32, POT.z]), K.blue, K.enamel, 2.45, 1.0); drum([0, Y + 0.72, POT.z], 2.45, 1.44);
    const lid = game.block({ pos: [0, POT.hi - 0.15, POT.z], size: [5.1, 0.3, 5.1], shape: 'cylinder', mat: K.enamel, moving: true, oneWay: true, round: 0.1, data: { surface: 'metal', noJet: true, noBubble: true } }); lid.mesh.add(new THREE.Mesh(ring(2.5, 0.08, 6, 44), K.blue).rotateX(PI / 2)); { const kn = new THREE.Mesh(cyl(0.34, 0.22, 20, 0.42), K.black); kn.position.y = 0.24; kn.castShadow = true; lid.mesh.add(kn); } S.lid = lid;
    { const mat = flames(Bz.group, ringOf(0, Y + 0.15, POT.z, 2.75, 22, 1.7, 0.7)); S.potFire = fire({ mat, pos: [0, Y + 0.5, POT.z], size: [6.2, 0.9, 6.2], hold: 5, aimAt: (q) => { _t.set(T.pos.x, 0, T.pos.z - POT.z).setLength(2.5); return q.set(_t.x, Y + 0.5, POT.z + _t.z); }, wr: 1.4, steam: [[-1.6, Y + 0.8, POT.z + 2], [1.6, Y + 0.8, POT.z + 2]],
      update(dt, t, me) { const boil = me.on(); POT.k = damp(POT.k, boil ? 1 : 0, boil ? 2.0 : 2.6, dt); const y = lerp(POT.top, POT.hi, POT.k) + (boil ? Math.sin(t * 17) * 0.035 : 0); game.move(lid, [0, y - 0.15, POT.z], [0, 0, Math.sin(t * 13) * 0.012 * me.p]); if (boil && Math.random() < dt * 7 && near(POT.z)) tools.steam(V(rnd(-1.8, 1.8), POT.top + rnd(0, 1), POT.z + rnd(-1.6, 1.6)), 0.55); } }); }
    // 灶后墙 + 上层台面
    slab(Bz, K.tileDark, [0, 5.6, -83], [22.4, 11.2, 8], { r: 0.06, uv: 0.114, noCam: true }); Bz.add('woodLight', rbox(22.5, 0.4, 8.2, 0.14, 2), [0, 11.05, -83], undefined, 1, 0.1, true);
    real(Bz, 'vintage_electric_kettle', [-7.6, 11.2, -83.4], 0.5, 0.9, (b) => pot(b, K.green, K.enamel, 2, 3)); drum([-7.6, 13.4, -83.4], 2.2, 4.6); real(Bz, 'brass_pan_01', [-8.2, Y, -52.6], 0.9, 0.7, (b) => pot(b, 'brass', 'brass', 1.6, 0.7)); real(Bz, 'pot_enamel_01', [7.4, 11.2, -83.6], -0.6, 1, (b) => pot(b, K.red, K.enamel, 1.8, 2.4)); drum([7.4, 12.8, -83.6], 1.9, 3.4);
    real(Bz, 'yellow_onion', [8.6, Y, -52], 0, 1.1, (b) => b.add(K.yellow, ball(0.9), [0, 0.8, 0])); real(Bz, 'croissant', [-7.6, Y, -70.4], 0.4, 0.9, (b) => b.add('woodLight', ball(1, 16, 10), [0, 0.5, 0], undefined, [1.8, 0.5, 0.7])); real(Bz, 'carrot_cake', [7.8, Y, -36.6], 0.4, 0.75, (b) => b.add('cork', cyl(1.6, 1.4, 28), [0, 0.7, 0])); matchbox(Bz.at([-8.4, Y, -36.6], [0, 0.4, 0]), K, mats);
    for (const [i, z] of [[0, -40], [1, -46], [2, -52]]) { Bz.add('steelDark', cyl(0.12, 1, 8), [-11, 16.4, z], [0, 0, PI / 2]); Bz.add(['copper', 'brass', 'steel'][i], cyl(2.5 - i * 0.3, 0.6, 36), [-10.7, 12.4, z], [0, 0, PI / 2]); Bz.add('steelDark', rbox(0.2, 3.4, 0.5, 0.08), [-10.9, 15, z]); }

    // ═════ C 水槽 ═════
    const C = section(-84, -128); C.group.userData.from = -58; const RIM = 9, LO = 0, HI = 7.6;
    slab(C, K.basin, [0, 2.5, -89], [29.6, 13, 4], { r: 0.4 }); hit([-14.8, 14, -118], [0.6, 60, 70]);   // 近沿（顶 9）；左墙
    slab(C, K.basin, [14, 2.5, -106.5], [2.2, 13, 31.2], { r: 0.4, noCam: true });
    slab(C, K.tileDark, [-11.6, 2.5, -106.5], [5.2, 13, 31.2], { r: 0.1, uv: 0.114 }); C.add('woodLight', rbox(5.3, 0.3, 31.2, 0.1), [-11.6, 8.92, -106.5], undefined, 1, 0.1);
    C.add(K.basin, rbox(24, 0.8, 32, 0.1), [2, -4.4, -106.5]); hit([2, -4.5, -106.5], [24, 1, 32]);
    // 斜靠的砧板：掉进槽里也走得回来
    { const L = 17.2, a = Math.atan2(10.4, 13.4); slab(C, 'woodLight', [5.9, 3.75, -92.4], [L, 0.4, 2.5], { rot: [0, 0, -a], s: 'wood', turn: true }); for (let i = -7; i < 8; i++) C.at([5.9, 3.75, -92.4], [0, 0, -a]).add('wood', rbox(0.18, 0.12, 2.3, 0.04), [i * 1.1, 0.23, 0]); }
    for (let i = 0; i < 4; i++) sponge(C.at([0.25 + (i % 2) * 0.12, -4 + i * 2.7, -92.4], [0, (i % 2 ? 0.05 : -0.04), 0]), K, 2.3, 2.7, 2.4);
    hit([0.2, 1.4, -92.3], [2.4, 10.9, 2.7], { s: 'paper' }); hit([-0.35, 5.5, -92.3], [1.3, 4.9, 2.7], { s: 'paper' });   // 撑着砧板高的那头，人不会钻到板底夹住
    const sink = pool({ geo: grid(22, 31, 34, 46), pos: [2, S.level, -106.5], depth: 8, absorb: 0.16, amp: 0.1, flow: [0.015, 0.05], shallow: '#6fd0cc', deep: '#1d6f80', caustic: 1.5, bump: 0.3 }, -9, 13, -122, -91, () => S.level); C.group.add(sink.w.mesh); const sinkW = game.water({ pos: [2, 2.5, -106.5], size: [22, 15, 31], level: S.level, heightAt: (x, z) => waveAt(x, z, game.time, 0.1) });
    // 障碍：抹布杆、叉子栅栏、抹布杆
    const bar = (z, y, col) => { C.add(K.chrome, tube([[0.6, y + 3.6, z], [13.4, y + 3.6, z]], 0.28, 2, 12)); const g = new THREE.PlaneGeometry(10.6, 3.6, 40, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 1.4) * 0.24 * (1.2 - (p.getY(i) + 1.8) / 3.6)); g.computeVertexNormals(); const f = M('fabric', { color: new THREE.Color(col).multiplyScalar(1.8), side: THREE.DoubleSide }); C.add(f, g, [6.6, y + 1.8, z]); C.add(M('fabric', { color: new THREE.Color('#f2ead8').multiplyScalar(1.6) }), rbox(10.7, 0.34, 0.5, 0.1), [6.6, y + 0.2, z]); hit([6.8, y + 2.4, z], [12.4, 4.8, 0.7], { s: 'paper', noCam: true }); };
    const O1 = { z: -101, y: 5.2 }, O2 = { z: -108, y: 5.5 }, O3 = { z: -114.6, y: 4.8 }; bar(O1.z, O1.y, '#c8483a'); bar(O3.z, O3.y, '#3f8f7c');
    for (let i = 0; i < 6; i++) fork(C.at([2.3 + i * 2.06, 0.55, O2.z], [-PI / 2, 0, 0], 1.12), K.chrome); hit([7, (O2.y - 4) / 2, O2.z], [12.4, O2.y + 4, 0.7], { noCam: true });
    { const k = C.at([-3.9, -4, -108]); pot(k, 'copper', 'brass', 4.6, 9); k.add(K.china, G.bowl(3.9, 3), [0, 9, 0]).add(K.blue, G.bowl(3.6, 2.9), [0, 10.4, 0]).add(K.china, G.bowl(3.3, 2.8), [0, 11.8, 0]).add(K.green, G.cup(1.8, 3.6), [0, 13.4, 0]); hit([-3.9, 5.5, -108], [9.6, 19, 9.6], { noCam: true }); }
    // 筏子：一只搪瓷盘
    const RAFT = { x: 6, z: -95.4, y: S.level, idle: 0, block: 0, msg: 0 };
    const raft = game.block({ pos: [6, S.level + 0.2, -95.4], size: [4, 0.42, 4], shape: 'cylinder', mat: K.enamel, moving: true, round: 0.16, data: { surface: 'metal' } }); raft.mesh.add(new THREE.Mesh(ring(1.98, 0.1, 8, 44), K.blue).rotateX(PI / 2).translateZ(-0.2)); raft.mesh.add(new THREE.Mesh(new THREE.CircleGeometry(0.9, 32), new THREE.MeshStandardMaterial({ roughness: 0.3, map: canvasTex(256, 256, (g) => { g.fillStyle = '#f0ece0'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#c33a22'; g.font = `700 150px ${HAND}`; g.textAlign = 'center'; g.fillText('福', 128, 182); }) })).rotateX(-PI / 2).translateZ(0.216)); S.raft = RAFT;
    // 两个水车：左墙上，铁铁喷它就转
    const WHEELS = [{ z: -97.2, dir: 1, col: K.blue, name: '进水' }, { z: -108.4, dir: -1, col: K.red, name: '放水' }].map((w) => {
      w.g = rig((b) => { for (const x of [-0.42, 0.42]) { b.add('brass', ring(1.45, 0.09, 8, 36), [x, 0, 0], [0, PI / 2, 0]); b.add('brass', ring(0.6, 0.07, 8, 24), [x, 0, 0], [0, PI / 2, 0]); } for (let i = 0; i < 10; i++) { const a = i * TAU / 10; b.add(w.col, rbox(0.84, 0.08, 0.72, 0.03), [0, Math.sin(a) * 1.28, Math.cos(a) * 1.28], [-a + 0.4, 0, 0]); if (i % 2) b.add('brass', cyl(0.05, 1.4, 8), [0, Math.sin(a) * 0.72, Math.cos(a) * 0.72], [PI / 2 - a, 0, 0]); } b.add('steelDark', cyl(0.18, 1.5, 14), [0, 0, 0], [0, 0, PI / 2]); });
      w.pos = V(-13.4, 11.5, w.z); w.g.position.copy(w.pos); w.v = 0; w.a = 0; const disc = new THREE.Shape(); disc.absarc(0, 0, 1.9, 0, TAU); C.add(w.col, plate(disc, 0.1), [-14.7, 11.5, w.z], [0, 0, -PI / 2]);
      const s = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.25), new THREE.MeshStandardMaterial({ roughness: 0.5, map: canvasTex(480, 200, (g, W, H) => { g.fillStyle = w.dir > 0 ? '#1f4f86' : '#b5311f'; g.fillRect(0, 0, W, H); g.strokeStyle = '#f3ead2'; g.lineWidth = 8; g.strokeRect(10, 10, W - 20, H - 20); g.fillStyle = '#f7f0dc'; g.font = `700 104px ${HAND}`; g.textAlign = 'center'; g.fillText((w.dir > 0 ? '↑ ' : '↓ ') + w.name, W / 2, 138); }) })); s.position.set(-14.6, 14.3, w.z); s.rotation.y = PI / 2; C.group.add(s);
      const s2 = s.clone(); s2.position.set(-13.2, 9.95, w.z + 2.6); s2.rotation.set(-0.3, 0.45, 0, 'YXZ'); s2.scale.setScalar(0.75); C.group.add(s2);
      tools.wet({ pos: w.pos, r: 1.35, aim: 1.5, range: 11.5, near: 5, hit: (dt) => { w.v = Math.min(9, w.v + dt * 26); } }); return w; }); S.wheels = WHEELS;
    C.add(K.chrome, tube([[-14.4, 17, -94.2], [-12, 17.4, -94.2], [-8.4, 17, -94.2], [-7.6, 15.6, -94.2]], 0.55, 30, 14)); C.add(K.blue, cyl(0.8, 0.5, 20), [-12.6, 18.2, -94.2]);
    const pour = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.6, 1, 16, 1, true), new THREE.MeshStandardMaterial({ color: '#c9edf6', roughness: 0.05, transparent: true, opacity: 0.55, depthWrite: false, envMapIntensity: 2 })); scene.add(pour);
    // 水位尺：两边都看得见
    { const m = new THREE.MeshStandardMaterial({ roughness: 0.4, map: canvasTex(128, 1024, (g, w, h) => { g.fillStyle = '#f2ecd8'; g.fillRect(0, 0, w, h); const y = (v) => h - (v + 4) / 13 * h; g.fillStyle = 'rgba(200,60,40,.5)'; g.fillRect(0, y(6.6), w, y(5.4) - y(6.6)); g.fillStyle = 'rgba(40,120,170,.5)'; g.fillRect(0, y(3.2), w, y(0) - y(3.2)); g.fillStyle = '#2a2018'; for (let v = -4; v < 9; v += 0.5) g.fillRect(0, y(v) - 2, v % 1 ? 34 : 62, 5); }) }); const p = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 13), m); p.position.set(12.86, 2.5, -104.4); p.rotation.y = -PI / 2; C.group.add(p); const q = p.clone(); q.position.set(0.95, 2.5, -103.15); q.rotation.y = 0; C.group.add(q); }
    // 对岸 + 闸门 + 踏板
    slab(C, K.basin, [0, 2.5, -125], [29.6, 13, 6], { r: 0.4 });
    const gate = rig((b) => { b.add(K.chrome, rbox(5.4, 8.4, 0.5, 0.14, 2), [0, 4.2, 0]); for (let i = 0; i < 7; i++) b.add('steelDark', rbox(4.6, 0.16, 0.56, 0.05), [0, 1 + i * 1.05, 0]); b.add(K.red, rbox(1.6, 0.9, 0.62, 0.1), [0, 5.4, 0]); }); gate.position.set(-11.7, RIM, -114); const gateCol = hit([-11.7, RIM + 9, -114], [5.6, 18, 0.8], { noCam: true });
    const openGate = (quiet) => { if (S.gate) return; S.gate = true; tween(quiet ? 0.01 : 1.1, (k) => { gate.position.y = RIM - 8.6 * smooth(k); }, () => { gateCol.enabled = false; }); if (!quiet) { sfx('door', gate.position); game.shake(0.3, gate.position); game.objective('铁铁沿着窗台过来'); say('bubu', '门开了！铁皮，走你那边！', 2.2); } };
    game.pad({ pos: [-4.4, RIM, -124.4], radius: 1.2, hold: false, onPress: () => openGate() });
    // 擂台：一只大盘子
    const ARE = { x: 24.5, y: RIM, z: -89, r: 6.2, on: false, t: 0, score: [0, 0], back: null, next: 0 }; S.arena = ARE;
    C.add('woodLight', rbox(7, 0.4, 2.6, 0.12, 2), [16.4, RIM - 0.2, -89], undefined, 1, 0.12, true); hit([16.4, RIM - 0.2, -89], [7, 0.4, 2.6], { s: 'wood', noCam: true }); C.add(K.china, G.dish(ARE.r + 0.9, 0.5), [ARE.x, RIM - 0.42, ARE.z]); C.add(K.blue, ring(ARE.r + 0.6, 0.1, 6, 56), [ARE.x, RIM + 0.02, ARE.z], [PI / 2, 0, 0]); C.add('steelDark', cyl(1.2, 34, 20, 0.9), [ARE.x, RIM - 17.6, ARE.z]); drum([ARE.x, RIM - 0.55, ARE.z], ARE.r + 0.7, 0.6, { noCam: true });
    soapBottle(C.at([ARE.x + 3.4, RIM - 0.2, ARE.z - 4.2]), K, 0.5); drum([ARE.x + 3.4, RIM + 1.6, ARE.z - 4.2], 0.75, 3.2, { noCam: true });

    // ═════ 水管间 ═════
    const P = section(-120, -152); P.group.userData.from = -80; slab(P, K.tile, [0, 2.5, -137], [29.6, 13, 18.2], { r: 0.06, uv: 0.114 });
    slab(P, K.tileDark, [0, 13.6, -136.4], [2.2, 9.4, 14], { r: 0.1, uv: 0.114 }); P.add(K.chrome, cyl(1.3, 9, 32), [0, 14, -129.2]).add(K.chrome, lathe([[0, 0], [1.9, 0], [1.9, 0.4], [1.4, 0.8], [1.3, 1.2], [0, 1.2]], 36), [0, 9, -129.2]); drum([0, 13.6, -129.2], 1.35, 9.4);
    hit([12.4, 14, -134], [0.6, 60, 24], { noCam: true }); P.add(K.tile, new THREE.PlaneGeometry(24, 9.6), [12.1, 13.8, -134], [0, -PI / 2, 0], 1, 0.114); P.add(K.chrome, tube([[12, 18.8, -122.4], [12, 18.8, -145.6]], 0.22, 2, 10));
    for (const e of [-1, 1]) slab(P, K.tileDark, [e * 9, 14.5, -145.4], [11.8, 11, 1.2], { r: 0.08, uv: 0.114 }); slab(P, K.tileDark, [0, 18.4, -145.4], [6.4, 3.2, 1.2], { r: 0.08, uv: 0.114 });
    const door = rig((b) => { b.add(K.chrome, rbox(6.2, 7.8, 0.6, 0.12, 2), [0, 3.9, 0]); for (const x of [-2.2, 0, 2.2]) b.add('steelDark', rbox(0.3, 7.2, 0.7, 0.06), [x, 3.9, 0]); b.add('brass', ring(1, 0.16, 10, 32), [0, 4.2, 0.5]); for (let i = 0; i < 3; i++) b.add('brass', rbox(2, 0.16, 0.16, 0.05), [0, 4.2, 0.5], [0, 0, i * PI / 3]); }); door.position.set(0, RIM, -145.4); const doorCol = hit([0, RIM + 4, -145.4], [6.4, 8, 0.8]);
    const COL = [['#d8331f', '红', 0], ['#2a77c9', '蓝', 1], ['#e6ab1f', '黄', 2]];
    const shapeGeo = (k) => { const s = new THREE.Shape(); if (k === 0) s.absarc(0, 0, 0.5, 0, TAU); else if (k === 1) { s.moveTo(0, 0.6); s.lineTo(0.58, -0.42); s.lineTo(-0.58, -0.42); s.closePath(); } else { s.moveTo(-0.46, -0.46); s.lineTo(0.46, -0.46); s.lineTo(0.46, 0.46); s.lineTo(-0.46, 0.46); s.closePath(); } return new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1, curveSegments: 24 }); };
    const dialTex = canvasTex(256, 256, (g) => { g.fillStyle = '#f6efd9'; g.fillRect(0, 0, 256, 256); const A0 = PI * 0.8, A1 = PI * 2.2; g.lineWidth = 26; for (const [a, b, c] of [[0, 0.5, '#3f9a5c'], [0.5, 0.75, '#e0a52a'], [0.75, 1, '#cf2f1c']]) { g.strokeStyle = c; g.beginPath(); g.arc(128, 128, 88, lerp(A0, A1, a), lerp(A0, A1, b)); g.stroke(); } g.fillStyle = '#2a1d12'; g.font = '700 30px serif'; g.textAlign = 'center'; g.fillText('压力', 128, 206); });
    // VAL[side][c]：side 0 左屋 1 右屋。阀门在本屋，gg 这块表显示的是对面屋同色阀门的压力
    const VAL = [0, 1].map((side) => COL.map(([hex, name], c) => {
      const e = side ? 1 : -1, x = e * (3.6 + c * 3.4), z = -144.6, m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.3, emissive: hex, emissiveIntensity: 0.12 });
      const g = rig((b) => { b.add(m, ring(0.8, 0.15, 10, 30)); for (let i = 0; i < 3; i++) b.add(m, rbox(1.5, 0.16, 0.14, 0.05), [0, 0, 0], [0, 0, i * PI / 3]); b.add('brass', cyl(0.22, 0.4, 16), [0, 0, 0], [PI / 2, 0, 0]); }); g.position.set(x, RIM + 1.7, z + 0.55); P.add('copper', cyl(0.3, 0.9, 16), [x, RIM + 1.7, z], [PI / 2, 0, 0]).add('copper', tube([[x, RIM, z + 0.1], [x, RIM + 1.7, z + 0.1], [x, RIM + 3.4, z + 0.1], [x, RIM + 9, z - 0.2]], 0.24, 10, 10)); P.add(m, shapeGeo(c), [x, RIM + 3.35, z + 0.4], undefined, 0.72, 0);
      const gg = new THREE.Group(); gg.position.set(x, RIM + 5.7, z + 0.32); const face = new THREE.Mesh(new THREE.CircleGeometry(1.12, 36), new THREE.MeshStandardMaterial({ map: dialTex, roughness: 0.35, emissive: '#ffffff', emissiveMap: dialTex, emissiveIntensity: 0.35 })), rim = new THREE.Mesh(ring(1.2, 0.2, 10, 36), new THREE.MeshStandardMaterial({ color: hex, roughness: 0.25, emissive: hex, emissiveIntensity: 0.35 })), needle = new THREE.Mesh(rbox(0.11, 0.95, 0.06, 0.03).translate(0, 0.38, 0), new THREE.MeshStandardMaterial({ color: '#1a120c' })), sh = new THREE.Mesh(shapeGeo(c), m); needle.position.z = 0.08; sh.position.set(0, -1.85, 0); sh.scale.setScalar(0.8); gg.add(face, rim, needle, sh); P.group.add(gg);
      const v = { side, c, name, x, g, gg, needle, rim, spin: 0, p: 0, pos: V(x, RIM + 1.7, z + 0.9) };
      for (const by of ['needle', 'magnet']) game.target({ by, kind: 'tap', pos: v.pos, range: 3.6, label: `关${name}阀`, canUse: (p) => S.pipes.on && !S.sluice && (p.pos.x > 0) === !!side && p.pos.z < -139, onStart: () => turnValve(side, c) });
      return v; }));
    S.valves = VAL;
    { const pl = canvasTex(640, 150, (g, w, h) => { g.fillStyle = '#efe3c2'; g.fillRect(0, 0, w, h); g.strokeStyle = '#6a4a22'; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16); g.fillStyle = '#4a2c14'; g.font = `700 84px ${HAND}`; g.textAlign = 'center'; g.fillText('隔壁的压力表', w / 2, 104); }); for (const e of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.4), new THREE.MeshStandardMaterial({ map: pl, roughness: 0.7, emissive: '#fff', emissiveMap: pl, emissiveIntensity: 0.2 })); m.position.set(e * 7, RIM + 7.75, -144.15); P.group.add(m); } }
    const pips = [-1, 1].flatMap((e) => Array.from({ length: 6 }, (_, i) => { const m = new THREE.Mesh(ball(0.24, 16, 12), new THREE.MeshStandardMaterial({ color: '#2a1a10', emissive: '#7dffb0', emissiveIntensity: 0 })); m.position.set(e * 7 - 2 + i * 0.8, RIM + 8.8, -144.1); m.userData.i = i; P.group.add(m); return m; }));
    // 码头
    slab(P, 'woodLight', [0, RIM - 0.3, -148.2], [9, 0.6, 5], { s: 'wood' }); P.add('cork', cyl(0.5, 1.4, 16), [-3.8, RIM + 0.5, -150]).add('cork', cyl(0.5, 1.4, 16), [3.8, RIM + 0.5, -150]); P.add(K.tileDark, rbox(29.6, 14, 1, 0.1), [0, 2, -146.4], undefined, 1, 0.114);
    for (const e of [-1, 1]) hit([e * 5.4, RIM + 3, -148.6], [1.2, 8, 6], { noCam: true });

    // ═════ E 客厅书架 ═════
    // 被风吹开的窗：左墙最后一扇，两片窗扇往屋里甩
    const sashGlass = new THREE.MeshStandardMaterial({ color: '#cfe6ee', roughness: 0.05, transparent: true, opacity: 0.2, depthWrite: false, envMapIntensity: 2 });
    const sash = [1, -1].map((e) => { const F = M('woodPainted', { color: '#dfe6e2' }), g = rig((b) => { for (const u of [0.4, 8.5]) b.add(F, rbox(0.4, 10.6, 0.7, 0.08), [0, 0, -e * u]); for (const y of [-5, 1, 5]) b.add(F, rbox(0.4, 0.6, 8.6, 0.08), [0, y, -e * 4.4]); b.add('brass', rbox(0.5, 1, 0.2, 0.06), [0.35, -0.6, -e * 8.4]); }); const m = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 10.2), sashGlass); m.rotation.y = PI / 2; m.position.z = -e * 4.4; g.add(m); g.position.set(-22.9, 15, -460 + e * 9); g.visible = false; return { g, e }; });
    const swing = (k) => sash.forEach(({ g, e }) => { g.rotation.y = -e * (1.75 * smooth(Math.min(1, k * 1.7)) + Math.sin(k * 16) * 0.22 * (1 - k)); });
    const E = section(-476, -530), EY = -0.7;
    slab(E, 'woodLight', [0, EY - 1.5, -505], [44, 3, 34.4], { s: 'wood', uv: 0.1 }); E.add(M('plaster', { color: '#b98d62' }), new THREE.PlaneGeometry(60, 44), [0, 16, -524], undefined, 1, 0.08); E.add('wood', rbox(1.4, 34, 9, 0.2), [-16.8, 14, -516]).add('wood', rbox(1.4, 34, 9, 0.2), [16.8, 14, -516]).add('wood', rbox(34, 1.2, 9, 0.2), [0, 19, -516], undefined, 1, 0.2, true);
    const COVER = ['#8e3b2e', '#2f6b64', '#c08a35', '#445a86', '#6d4b7a']; for (let x = -15.4, i = 0; x < 15; i++) { const w = rnd(1.2, 2.3), h = rnd(8, 13); if (Math.abs(x + w / 2) > 6.6) E.add(M('fabric', { color: new THREE.Color(COVER[i % 5]).multiplyScalar(1.7) }), rbox(w - 0.08, h, 6.4, 0.18), [x + w / 2, EY + h / 2, -516.4], [0, 0, rnd(-0.03, 0.03)]); x += w; }
    real(E, 'desk_lamp_arm_01', [9.6, EY, -506], -2.2, 0.8, (b) => b.add('brass', cyl(1.4, 0.4, 24), [0, 0.2, 0]).add('brass', cyl(0.15, 10, 10), [0, 5, 0])); real(E, 'potted_plant_04', [-11.5, EY, -500], 0.4, 1.2, (b) => b.add('rust', cyl(1.2, 2, 24, 1.5), [0, 1, 0])); hit([0, EY + 8, -512.4], [34, 18, 1], { s: 'wood', noCam: true });
    for (const e of [-1, 1]) hit([e * 14, EY + 8, -505], [1, 18, 34], { noCam: true });
    // 立体书：摊开，里面立着纸做的树和城堡
    const book = rig((b) => { const cov = M('fabric', { color: new THREE.Color('#8e3b2e').multiplyScalar(1.8) }); for (const e of [-1, 1]) { b.add(cov, rbox(5.6, 0.25, 7.6, 0.08), [e * 2.8, 0.13, 0]); b.add('paper', rbox(5.2, 0.5, 7.1, 0.12, 2), [e * 2.68, 0.45, 0], [0, 0, e * 0.02]); }
      const pc = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, side: THREE.DoubleSide }), sheet = (pts, m, x, z, ry = 0) => { const s = new THREE.Shape(); s.moveTo(...pts[0]); pts.slice(1).forEach((p) => s.lineTo(...p)); s.closePath(); b.add(m, new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }), [x, 0.7, z], [0, ry, 0]); };
      const wall = pc('#e8b98a'), roof = pc('#c4513a'), tree = pc('#5f9a62'), sky = pc('#a9cfe0'); sheet([[-4, 0], [4, 0], [4, 3.4], [2, 4.6], [0, 3.8], [-2, 4.8], [-4, 3.6]], sky, 0, -2.8); sheet([[-2, 0], [2, 0], [2, 2.6], [1.4, 2.6], [1.4, 3.1], [0.6, 3.1], [0.6, 2.6], [-0.6, 2.6], [-0.6, 3.1], [-1.4, 3.1], [-1.4, 2.6], [-2, 2.6]], wall, 0, -1.6); sheet([[-0.9, 3], [0.9, 3], [0, 4.8]], roof, 0, -1.5);
      for (const [x, z, k] of [[-3.4, -0.6, 1], [3.5, -0.9, 1.2], [-4.2, 0.8, 0.8], [4.3, 0.7, 0.75]]) for (const r of [0, PI / 2]) sheet([[-0.8 * k, 0.5 * k], [-0.15 * k, 0.5 * k], [-0.15 * k, 0], [0.15 * k, 0], [0.15 * k, 0.5 * k], [0.8 * k, 0.5 * k], [0.4 * k, 1.2 * k], [0.6 * k, 1.2 * k], [0, 2.4 * k], [-0.6 * k, 1.2 * k], [-0.4 * k, 1.2 * k]], tree, x, z, r); }); book.position.set(0, EY, -507.6);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(3.4, 40), new THREE.MeshBasicMaterial({ color: '#ffd88a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); glow.rotation.x = -PI / 2; glow.position.set(0, EY + 0.78, -506.8); scene.add(glow);
    const wind = game.wind({ pos: [0, EY + 4, -497], size: [30, 9, 14], force: [22, 0, 9], enabled: false }); let gust = null;

    // ── 灯（一开始就建好，只调强度） ──
    const L1 = stage.addLight({ type: 'point', pos: [2, 9, 2], color: '#ffc78e', intensity: 150, distance: 40 }), Lf = stage.addLight({ type: 'point', pos: [0, 8, -45], color: '#ff7a2c', intensity: 0, distance: 30 }), Lw = stage.addLight({ type: 'point', pos: [-9, 14, -4], color: '#9cc8f2', intensity: 160, distance: 44 });
    // ── 急流 ──
    const ctx = { game, K, tools, section, tomato, say, S, activate };
    const river = createRiver(ctx); S.river = river;
    bagsToFlush.forEach((b) => b.flush());
    fx.motes({ center: V(0, 7, -4), size: V(22, 12, 30), count: 60, color: '#cfe6ff' }); fx.motes({ center: V(0, 16, -108), size: V(24, 12, 34), count: 60, color: '#cfe6ff' }); fx.motes({ center: V(0, 8, -500), size: V(30, 14, 30), count: 90, color: '#ffd9a0' });

    // ── 铜纽扣 ──
    for (const p of [[-8, 4.4, 6.2], [8.6, 1.2, -11.6], [-9.4, 6, -21], [0, 8.4, -28.5], [-9, 6, -53.4], [0, 9.6, -70.4], [8.8, 12.6, -80.6], [10.5, 5.2, -98], [-11.6, 10.4, -111.4], [10.4, 10.6, -130.6]]) game.collect({ pos: p, kind: 'button' });
    for (const [s, u] of [[52, 0], [144, -5.4], [240, 0]]) game.collect({ pos: [cx(s) + u, hy(s) + 1.0, zOf(s)], kind: 'button' });

    // ═════ 水槽：水位和筏子 ═════
    const blockAt = (z) => { const top = S.level + 0.42; if (z < O1.z + 2.5 && z > O1.z - 2.5 && top + 1.35 > O1.y) return 'high'; if (z < O2.z + 2.4 && z > O2.z - 2.4 && S.level < O2.y - 0.05) return 'low'; if (z < O3.z + 2.5 && z > O3.z - 2.5 && top + 1.35 > O3.y) return 'high'; return null; };
    game.add({ update(dt, t) {
      for (const w of WHEELS) { w.v *= Math.exp(-dt * 1.7); w.a += w.v * dt * w.dir; w.g.rotation.x = w.a; }
      // 兜底：铁铁也掉进槽里、没人能放水时，等几秒自动涨满，两人都能游回砧板
      const inSink = (p) => p.alive && p.water && p.pos.z < -91 && p.pos.z > -122;
      RAFT.help = inSink(T) && (inSink(B) || (T.pos.z < O2.z && S.level < O2.y)) ? (RAFT.help ?? 0) + dt : 0;
      if (RAFT.help > 5 && S.level < 7) { if (!RAFT.res) say('tomato', '都下去了？我来放水！浮上来，走砧板！', 2.6); RAFT.res = 1; } if (S.level > 7.3) RAFT.res = 0;
      if (RAFT.res) WHEELS[0].v = Math.max(WHEELS[0].v, 6);
      const rate = (WHEELS[0].v - WHEELS[1].v) * 0.32; S.level = clamp(S.level + rate * dt, LO, HI); sinkW.level = S.level; sink.w.mesh.position.y = S.level; sink.w.u.uDepth.value = S.level + 4;
      const fillK = clamp(WHEELS[0].v / 6, 0, 1); pour.visible = near(-94, 70); pour.scale.set(0.35 + fillK * 0.9, 15.4 - S.level, 0.35 + fillK * 0.9); pour.position.set(-7.6, (15.4 + S.level) / 2, -94.2); if (pour.visible && Math.random() < dt * (2 + fillK * 14)) { tools.splash(V(-7.6, S.level + 0.1, -94.2), 0.2 + fillK * 0.4); sink.w.ripple(-7.6, -94.2, 0.5 + fillK); }
      sink.w.vortex(0, -5.4, -117.6, WHEELS[1].v > 0.6 ? 3.6 : -1, clamp(WHEELS[1].v / 6, 0, 1) * 1.3);
      const on = some((p) => p.ground === raft.col); RAFT.idle = on ? 0 : RAFT.idle + dt; const want = on ? -119.2 : RAFT.idle > 2.2 ? -95.4 : RAFT.z, sp = on ? 2.7 : 4.2;
      const nz = RAFT.z + clamp(want - RAFT.z, -sp * dt, sp * dt), here = blockAt(RAFT.z), next = blockAt(nz), moved = !here && !next && nz !== RAFT.z; if (moved) RAFT.z = nz;
      RAFT.block = on ? here || next : null; if (RAFT.block && t - RAFT.msg > 7 && !S.gate) { RAFT.msg = t; sfx('clang', V(RAFT.x, S.level, RAFT.z), { volume: 0.5 }); say('bubu', (RAFT.block === 'high' ? ['太高了！过不去！放水！', '低点！低点！要碰头！'] : ['叉子挡着！加水！', '高点！再高点！'])[Math.floor(Math.random() * 2)], 1.8); }
      let y = S.level + 0.2; if (here === 'high') y = Math.min(y, (Math.abs(RAFT.z - O1.z) < 3 ? O1 : O3).y - 1.6); if (here === 'low') y = Math.max(y, O2.y + 0.2);
      RAFT.y = damp(RAFT.y, y, 9, dt); game.move(raft, [RAFT.x, RAFT.y + Math.sin(t * 1.7) * 0.04, RAFT.z], [Math.sin(t * 1.3) * 0.015, 0, Math.cos(t * 1.1) * 0.015]); sink.w.circle(0, RAFT.x, RAFT.z, 2, 0.9); if (moved && Math.random() < dt * 4) sink.w.ripple(RAFT.x, RAFT.z + 1, 0.5);
      let ci = 1; for (let i = 0; i < 6; i++) sink.w.circle(ci++, 2.3 + i * 2.06, O2.z, 0.32, 0.8); sink.w.circle(ci++, -3.9, -108, 4.7, 0.8);
      for (const p of players) if (p.water && Math.hypot(p.vel.x, p.vel.z) > 1.5 && Math.random() < dt * 5) tools.ripple(p.pos.x, p.pos.y + 0.8, p.pos.z, 0.6);
    } });

    // ═════ 水管间：一边的表报另一边的阀门 ═════
    const PI6 = S.pipes, lastC = [-1, -1]; let evN = 0, evGap = 1.2;
    const sideOf = (p) => (p.pos.x > 0 ? 1 : 0), inPipes = (p) => p.alive && inZ(p, -128.5, -145.5) && Math.abs(p.pos.x) > 0.9;
    function newEvent(side) { let c; do c = Math.floor(Math.random() * 3); while (c === lastC[side] && Math.random() < 0.8); lastC[side] = c; PI6.ev[side] = { c, t: 0, T: PI6.score < 2 ? 11 : 9 }; sfx('tick', VAL[1 - side][c].gg.position); }
    function turnValve(side, c) {
      const v = VAL[side][c], e = PI6.ev[side]; v.spin = 9; sfx('lever', v.pos);
      if (e && e.c === c) { PI6.ev[side] = null; PI6.score++; tools.steam(v.pos, 0.4); sfx('steamHiss', v.pos, { volume: 0.6 }); fx.burst(v.pos, COL[c][0], 16); evGap = Math.max(evGap, 0.9); if (PI6.score >= PI6.need) solvePipes(); else if (PI6.score === 3 && !S.flags.half) { S.flags.half = 1; say('tomato', '一半了！一半——叮铃铃铃！', 2.2); ringJam(); } return; }
      v.spin = -5; for (let i = 0; i < 3; i++) tools.splash(V(v.x + rnd(-0.4, 0.4), RIM + 1.7, -143), 0.6); const p = players.find((q) => inPipes(q) && sideOf(q) === side); p?.launch([0, 5, 5]); if (e) e.t += 1.2; if (!S.flags.wrong) { S.flags.wrong = 1; say(p === T ? 'tietie' : 'bubu', p === T ? '拧错了。我洗了把脸。' : '呸呸呸！不是这个！', 2); }
    }
    function burst(side) { const e = PI6.ev[side], v = VAL[side][e.c]; PI6.ev[side] = null; PI6.score = Math.max(0, PI6.score - 1); game.shake(0.4, v.pos); sfx('splash', v.pos, { pitch: 0.7 }); for (let i = 0; i < 8; i++) tools.splash(V(v.x + rnd(-1, 1), RIM + rnd(1, 3), -143.4 + rnd(0, 1)), 0.9); for (const p of players) if (inPipes(p) && sideOf(p) === side) p.launch([0, 6.5, 7]); if (!S.flags.burst) { S.flags.burst = 1; say('tomato', '爆了！红针就要喊！喊颜色！', 2.4); } evGap = 1.6; }
    function solvePipes(quiet) {
      if (S.sluice) return; S.sluice = true; PI6.on = false; PI6.score = PI6.need; PI6.ev = [null, null]; doorCol.enabled = false; if (quiet) { door.position.y = RIM - 8.2; return; }
      tween(1.6, (k) => { door.position.y = RIM - 8.2 * smooth(k); }); sfx('door', door.position); game.shake(0.6);
      game.cutscene([{ from: [0, 13.5, -134], to: [0, 12.4, -140], look: [0, 11, -146], lookTo: [0, 8.6, -160], time: 3.4, fov: 52, say: ['tomato', '开闸了！整个台面都要淹了！', 2.4] }, { from: [6, 13, -146], to: [2.6, 11.4, -148.6], look: [0, 8.6, -154], time: 2.8, say: ['tietie', '有船。严格来说，是饭盒。', 2.4] }]).then(() => { game.objective('一起跳上饭盒'); activate(5); });
    }
    game.add({ update(dt, t) {
      PI6.ready = new Set(players.filter(inPipes).map(sideOf)).size === 2;
      if (!S.sluice && !PI6.on && PI6.ready && !game.cut) { PI6.on = true; evGap = 2.4; }
      if (PI6.on && PI6.ready && !game.cut) { evGap -= dt; const open = PI6.ev.filter(Boolean).length; if (evGap <= 0 && open < (PI6.score >= 3 ? 2 : 1)) { newEvent(open ? (PI6.ev[0] ? 1 : 0) : (evN++ % 2)); evGap = PI6.score >= 3 ? 2.2 : 1.6; } for (const s of [0, 1]) { const e = PI6.ev[s]; if (e && (e.t += dt) > e.T) burst(s); } }
      if (!near(-138, 50)) return;
      for (const s of [0, 1]) for (const v of VAL[s]) { const e = PI6.ev[s], mine = e && e.c === v.c, hot = mine ? clamp(0.35 + e.t / e.T * 0.65, 0, 1) : 0.12 + Math.sin(t * 1.3 + v.c * 2 + s) * 0.05, gv = VAL[1 - s][v.c]; v.p = damp(v.p, hot, 5, dt); // v 的压力显示在对面屋的表上
        gv.needle.rotation.z = lerp(PI * 0.7, -PI * 0.7, v.p) + (v.p > 0.4 ? Math.sin(t * 46) * 0.05 * v.p : 0); gv.rim.material.emissiveIntensity = v.p > 0.3 ? 0.8 + Math.abs(Math.sin(t * 7)) * 2.6 * v.p : 0.25; gv.gg.scale.setScalar(v.p > 0.3 ? 1 + Math.sin(t * 14) * 0.03 : 1);
        v.spin = damp(v.spin, 0, 3, dt); v.g.rotation.z += v.spin * dt; if (mine && e.t > 1 && Math.random() < dt * 0.8) sfx('tick', gv.gg.position, { pitch: 0.8 + v.p }); }
      for (const m of pips) m.material.emissiveIntensity = damp(m.material.emissiveIntensity, m.userData.i < PI6.score ? 2.6 : 0, 6, dt);
    } });

    // ═════ 泡泡擂台（可选） ═════
    const toast = (s) => game.ui.toast?.(s);
    const arenaTouch = (b) => (p) => { if (b.dead || !ARE.on) return; ARE.score[p.id] += b.gold ? 3 : 1; tools.pop(b, 'arena'); game.vibrate(p.id, 30); fx.burst(b.pos, p.color, b.gold ? 26 : 12); };
    const startArena = () => {
      if (ARE.on || ARE.busy) return; ARE.busy = true; ARE.back = players.map((p) => p.pos.clone()); tools.clear(); players.forEach((p, i) => { p.stopTool(); p.rider = null; p.teleport([ARE.x + (i ? 2.6 : -2.6), RIM + 0.1, ARE.z + 2]); }); S.objSave = game.objectiveText;
      game.cutscene([{ from: [ARE.x + 6, RIM + 6, ARE.z + 11], to: [ARE.x, RIM + 5, ARE.z + 11], look: [ARE.x, RIM + 1, ARE.z], time: 2.6, say: ['tomato', '泡泡擂台！戳得多的赢！三十秒！', 2.6] }]).then(() => { Object.assign(ARE, { on: true, t: 30, score: [0, 0], next: 0 }); game.shareView({ yaw: PI, update(c) { c.position.set(ARE.x, RIM + 8.2, ARE.z + 11.4); c.lookAt(ARE.x, RIM + 0.9, ARE.z - 0.5); c.fov = 44; c.userData.focus = 17; } }); });
    };
    for (const by of ['needle', 'magnet']) game.target({ by, kind: 'tap', pos: [ARE.x + 3.4, RIM + 2.2, ARE.z - 4.2], range: 4.4, label: '泡泡擂台', canUse: (p) => !ARE.on && !ARE.busy && Math.hypot(p.pos.x - ARE.x, p.pos.z - ARE.z) < ARE.r + 1 && players.every((q) => q.alive), onStart: startArena });
    const endArena = () => {
      ARE.on = false; const [a, b] = ARE.score; for (const q of [...tools.bubbles]) if (q.arena) tools.pop(q, 'gone'); audio.sfx('win'); fx.confetti?.(V(ARE.x, RIM + 2, ARE.z)); const w = a === b ? null : a > b ? B : T; w?.pose('celebrate'); toast(`布布 ${a} : ${b} 铁铁`);
      if (!w) say('tomato', '平手！重来！不对，没时间了！', 2.4); else if (w === B) { say('bubu', '我爪子快，没办法。', 2); say('tietie', '我在让水压。', 2); } else { say('tietie', '统计完毕。我赢了。', 2); say('bubu', '你有水枪！这不算！', 2); }
      tween(2.8, () => {}, () => { game.shareView(null); game.objective(S.objSave); players.forEach((p, i) => { p.pose(null); if (p.alive) p.teleport(ARE.back[i]); }); ARE.busy = false; });
    };
    game.add({ update(dt) {
      if (!ARE.on) return; ARE.t -= dt; game.objective(`布布 ${ARE.score[0]} : ${ARE.score[1]} 铁铁　还剩 ${Math.max(0, Math.ceil(ARE.t))} 秒`);
      if ((ARE.next -= dt) < 0 && tools.bubbles.filter((b) => b.arena).length < 9) { ARE.next = 0.42; const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * (ARE.r - 1), gold = Math.random() < 0.14, vx = Math.random() * 1.6 - 0.8, vz = Math.random() * 1.6 - 0.8;
        const b = tools.spawn(V(ARE.x + Math.cos(a) * r, RIM + 0.2, ARE.z + Math.sin(a) * r), V(), { r: gold ? 0.45 : 0.62, life: 8, arena: (q, d, tt) => { q.vel.set(vx + Math.sin(tt * 2 + a) * 0.6, 0.55, vz + Math.cos(tt * 1.7 + a) * 0.6); const dx = q.pos.x - ARE.x, dz = q.pos.z - ARE.z; if (Math.hypot(dx, dz) > ARE.r - 0.5) { q.vel.x -= dx * 0.5; q.vel.z -= dz * 0.5; } } }); b.gold = gold; b.touch = arenaTouch(b); }
      for (const p of players) { if (!p.alive) { p.respawn(V(ARE.x, RIM + 0.2, ARE.z)); continue; } const dx = p.pos.x - ARE.x, dz = p.pos.z - ARE.z, d = Math.hypot(dx, dz); if (d > ARE.r) { p.pos.x = ARE.x + dx / d * ARE.r; p.pos.z = ARE.z + dz / d * ARE.r; } if (p.pos.y < RIM - 1) p.teleport([ARE.x, RIM + 0.2, ARE.z]); }
      if (ARE.t <= 0) endArena();
    } });

    // ═════ 剧情 ═════
    let flashK = 0, nextFlash = 9; const flash = (k) => { flashK = Math.max(flashK, k); };
    game.objective('');
    game.cutscene([
      { from: [-2, 15.5, 6], to: [-4.5, 14.4, 2], look: [-11.5, 13.4, -4], lookTo: [-11.5, 12.6, -5], time: 3.2, fov: 40, onStart: () => { flash(1); sfx('thunder', V(-14, 14, 0)); }, say: ['tietie', '我的另外半张标签……', 2.2] },
      { from: [2.4, 1.7, 5.5], to: [1.6, 1.3, 2.4], look: [0.4, 0.9, -1], lookTo: [1.4, 1.1, -5], time: 3.2, fov: 44, say: ['bubu', '在那儿！红绳子！它在漂！', 2.2] },
      { from: [-2.4, 1.6, 6], to: [-3.6, 1.5, 4.8], look: [-5.2, 0.9, 1.6], time: 3.6, fov: 38, onStart: () => tom.hop(), say: [['tomato', '我叫三分！我只说三分钟！', 2], ['tomato', '水在涨，台面撑不了多——叮铃铃铃！', 2.4]] },
      { from: [5, 3.4, 13.5], to: [3, 3, 13], look: [0, 1.2, 6], time: 2.6, onStart: () => ringJam(), say: [['bubu', '……它卡住了。', 1.4], ['tietie', '先追标签。这是规定。', 1.8]] },
    ]).then(() => { game.objective('试试新能力：布布“泡泡”，铁铁“水枪”'); S.flags.intro = 1; S.t0 = game.time; });
    tools.give();
    once(() => S.flags.intro && game.checkpointIndex === 0 && game.time - S.t0 > 2, () => { say('tomato', '毛的按“泡泡”！能踩，能弹！', 2.4); say('tomato', '铁的按住“水枪”！见什么喷什么！', 2.4); });
    tools.onBounce = (p) => { if (!S.flags.bounce) { S.flags.bounce = 1; say(p === B ? 'bubu' : 'tietie', p === B ? '哈！弹得比我自己跳高！' : '弹性良好。再来一次。', 2); } };
    tools.onCapture = () => { if (!S.flags.cap) { S.flags.cap = 1; say('tietie', '我在泡泡里。请不要戳。', 2); say('tomato', '摇杆飘着走，“水枪”往后喷就加速！', 2.6); } };
    tools.onFountain = () => { if (!S.flags.fount) { S.flags.fount = 1; say('bubu', '喂！湿了！……再高点。', 2); } };
    tools.onBurn = () => { if (!S.flags.burn) { S.flags.burn = 1; say('tomato', '泡泡怕火！先浇灭！', 2); } };
    // 戳三分：喷他会骂人（无用彩蛋）
    { let cd = 0, n = 0; const L = ['我不防水！', '你再喷我提前响！', '……有点舒服。别停。', '好了好了，时间到！']; tools.wet({ pos: () => _t2.copy(tom.group.position).setY(tom.group.position.y + 0.9), r: 0.95, aim: 0.3, range: 6, on: () => !tomato.ride, hit: () => { if (game.time < cd) return; tom.hop(); cd = game.time + 4; if (n % 4 === 1) ringJam(); say('tomato', L[n++ % 4], 1.8); } }); }
    // 布布已经过去、铁铁还在后面：不用转身对准，泡泡自己会去找他
    tools.fetch = () => { const b = B.pos, q = T.pos; return (b.y > 4.3 && b.z < -14.6 && b.z > -23.2 && q.y < 3.4 && q.z > -15.4) || (b.y > 4.3 && b.z < -33.4 && b.z > -41 && q.z > -33.4) || (b.z < -66 && b.z > -79 && q.z > -57 && q.z < -48); };
    const at = (i) => game.checkpointIndex === i, past = (z, y) => (p) => p.pos.z < z && p.pos.y > y && p.grounded;
    once(() => at(0) && some((p) => p.pos.z < -2) && S.flags.intro, () => { game.objective('铁铁用水枪灌满茶杯，把布布吊上碗架'); say('tomato', '左边那只空杯子！灌满它就往下沉！', 2.8); });
    once(() => at(0) && B.pos.y > 4.3 && B.pos.z < -14.5 && T.pos.y < 3, () => { game.objective('布布朝铁铁吹“泡泡”，把他接上来'); say('bubu', '上来吧，铁皮。我给你吹个电梯。', 2.6); });
    once(() => at(0) && both((p) => p.pos.y > 4.3 && p.pos.z < -14.5), () => { game.objective('过积水沟：踩泡泡，或者坐泡泡'); say('tomato', '前面断了！布布踩泡泡跳，铁铁坐泡泡飘！', 3); });
    hint(() => at(0) && B.pos.y < 3 && T.pos.y < 3 && B.pos.z > -15 && S.flags.intro, 'tomato', '布布站碟子上，铁铁按住“水枪”喷杯子！');
    hint(() => at(0) && B.pos.y > 4.3 && T.pos.y < 3 && T.pos.z > -15, 'tomato', '布布对着铁铁按“泡泡”，他就能飘上来！', 25);
    hint(() => at(0) && both((p) => p.pos.z < -14.5), 'tomato', '泡泡里按住“水枪”，就能往前冲！', 25);
    once(() => both(past(-34.4, 4.3)), () => { if (!at(0)) return; activate(1); game.objective('铁铁喷灭炉火，趁灭着赶紧过'); say('tomato', '灭了火只有五秒！五！四！', 2.2); });
    once(() => both((p) => p.pos.z < -49.6) && at(1), () => { game.checkpoints[1].spawns.forEach((v) => (v.z = -51.6)); /* 过了第一排火，复活点跟着往前挪 */ game.objective('火帘挡路：灭火、吹泡泡、关煤气'); say('tietie', '这道火我能压五秒。你先过去。', 2.6); say('bubu', '对面有个煤气开关，我去踩住！', 2.6); });
    hint(() => at(1) && both((p) => p.pos.z > -43), 'tomato', '铁铁对着炉头按住“水枪”！布布跟紧！');
    hint(() => at(1) && both((p) => p.pos.z < -48 && p.pos.z > -57), 'tomato', '火一灭，布布吹泡泡垫脚，跳过去！', 25);
    hint(() => at(1) && B.pos.z < -66 && T.pos.z > -57, 'tomato', '布布：先给铁铁吹泡泡，再去踩煤气板！', 20);
    hint(() => at(1) && T.pos.z < -66 && B.pos.z > -57, 'tomato', '铁铁在这边也能灭火，布布踩泡泡过！', 20);
    once(() => both(past(-67.2, 4.3)), () => { if (game.checkpointIndex > 2) return; activate(2); game.objective('锅盖电梯：灭火降下来，站上去等它烧开'); say('tomato', '水一开，锅盖就顶上去！', 2.4); });
    hint(() => at(2) && both((p) => p.pos.y < 8), 'tomato', '铁铁喷灭锅底的火，锅盖就落下来！', 28);
    once(() => S.potFire.off > 0 && at(2), () => say('bubu', '落下来了！快，站上去！', 1.8));
    once(() => game.checkpointIndex <= 3 && both((p) => p.pos.y > 8.5 && p.pos.z < -78.8), () => { game.cutscene([{ from: [9, 19, -83], to: [5, 17, -86], look: [2, 5, -106], lookTo: [2, 7, -118], time: 3.8, fov: 54, say: ['tomato', '大水槽！左边两个水车管水位！', 2.6] }]).then(() => { game.objective('铁铁管水位，布布坐盘子过水槽'); }); });
    once(() => both(past(-86.8, 8.5)), () => { if (game.checkpointIndex > 3) return; activate(3); say('tietie', '我走窗台。蓝的进水，红的放水。', 2.6); say('bubu', '我坐盘子。你听我喊高低！', 2.4); });
    hint(() => at(3) && !S.gate && T.pos.z > -92, 'tomato', '铁铁走左边窗台，用“水枪”冲水车！', 25);
    hint(() => at(3) && !S.gate && !some((p) => p.ground === raft.col), 'tomato', '布布跳到白盘子上，它自己会漂！', 25);
    hint(() => at(3) && !S.gate && some((p) => p.ground === raft.col), 'tomato', '抹布要低水位钻，叉子要高水位过！', 35);
    once(() => some((p) => p.pos.z < -122.3 && p.pos.y > 8.6) && !S.gate, () => { game.objective('踩下踏板，给铁铁开门'); say('bubu', '过来啦！踏板在这儿！', 1.8); });
    once(() => both(past(-122.2, 8.6)), () => { if (game.checkpointIndex > 4) return; openGate(true); activate(4); game.objective('一人一边：看隔壁的表，喊他关哪个阀'); say('tomato', '水管要爆！表在你这边，阀在他那边！', 3); say('tomato', '看见红针就喊颜色！快！', 2.2); });
    hint(() => at(4) && !S.sluice && !PI6.ready, 'tomato', '一人站左屋，一人站右屋！', 14);
    hint(() => at(4) && !S.sluice && PI6.ready && PI6.score < 3, 'tomato', '你墙上的表，是他的水管！喊出来！', 35);
    ctx.onSync = (n) => { if (n === 3) say('bubu', '一、二！一、二！', 1.4); if (n === 12) say('tietie', '节奏正确。继续。', 1.6); };
    ctx.onBuoy = (i) => { say('tomato', ['', '前面有个小坡！抓稳！', '餐具漂过来了！左右躲！', '洋葱！苹果！会滚的都要躲！'][i], 1.8); };
    ctx.onCapsize = (why, n) => { say(n % 2 ? 'tietie' : 'bubu', n % 2 ? '建议下次不要翻。' : '咕噜……再来！', 1.8); }; ctx.onHit = () => { if (!S.flags.bump) { S.flags.bump = 1; say('bubu', '那是叉子！叉子！', 1.4); } };
    ctx.onRiver = (s) => { const f = S.flags; if (s > 104 && s < 126 && !f.w1) { f.w1 = 1; say('tomato', '漩涡在右边！往左！铁铁使劲划！', 2.2); } if (s > 190 && !f.w2) { f.w2 = 1; say('tomato', '瀑布！瀑布！瀑——叮铃铃铃！', 2.2); ringJam(); } if (s > 205.5 && !f.w3) { f.w3 = 1; game.slowmo(0.5, 0.45); } if (s > 216 && !f.w5) { f.w5 = 1; say('bubu', '再来一次！！', 1.4); } if (s > 288 && !f.w4) { f.w4 = 1; say('bubu', '够得着！再近一点！', 1.8); } };
    ctx.onRiverEnd = () => ending1();
    function board() { S.flags.boat = 1; game.objective('一起按“划桨”走直，单边划转弯，推摇杆侧身躲'); river.start(0); say('tomato', '毛的划左，铁的划右！一起划就走直！', 3); }
    game.add({ update() { const far = B.pos.z > -330; if (sash[0].g.visible === far) sash.forEach((q) => { q.g.visible = !far; }); } });
    game.add({ update() {
      if (river.seat.active || river.seat.done || !S.sluice || game.cut || ARE.on) return; const i = game.checkpointIndex;
      if (i >= 6 && i <= 8) { S.flags.boat = 1; game.objective('一起划！'); river.start(river.BUOY[i - 5] + 1); return; } if (i < 4 || i > 5) return;
      const by = players.map((p) => p.alive && Math.hypot(p.pos.x - river.seat.x, p.pos.z - river.seat.z) < 3.4 && p.pos.z < -149.6); if (by[0] && by[1]) { activate(5); board(); } else if ((by[0] || by[1]) && !S.flags.waitBoat) { S.flags.waitBoat = 1; toast(by[0] ? '等等铁铁' : '等等布布'); }
    } });
    const blow = () => { if (S.flags.blown) return; S.flags.blown = 1; tween(1.5, swing); wind.enabled = true; gust ??= fx.gust?.() ?? null; if (gust) { gust.set(V(-14, EY + 3, -490), V(0.95, 0.04, -0.3), 26, 1); gust.visible = true; } fx.paper?.(V(0, EY + 4, -492), 24); const a = lab.pos.clone(); tween(3.6, (k) => { const q = smooth(k); lab.pos.set(lerp(a.x, 0, q) + Math.sin(k * 9) * 3 * (1 - k), lerp(a.y, EY + 1.6, q) + Math.sin(k * PI) * 7, lerp(a.z, -507, q)); lab.spin = 9 * (1 - k); }, () => { lab.spin = 0; }); };
    function ending1() {
      if (S.flags.end1) return; S.flags.end1 = 1; lab.free = false;
      game.cutscene([
        { from: [-5.4, hy(LEN) + 3.4, zOf(LEN - 1)], to: [-4.4, hy(LEN) + 2.8, zOf(LEN)], look: [-0.2, hy(LEN) + 1, zOf(LEN - 3.6)], time: 2.4, fov: 40, onStart: () => { lab.pos.set(0.4, hy(LEN) + 1.2, zOf(LEN + 0.6)); }, say: ['bubu', '我碰到了！我碰到绳子了！', 1.8] },
        { from: [-3, 12.5, -479], to: [-5, 13, -476], look: [-23.5, 14.6, -461], time: 2, fov: 52, onStart: () => { flash(1.4); sfx('thunder', V(-22, 14, -462)); sfx('door', V(-22, 14, -462)); game.shake(0.7); blow(); } },
        { from: [7, 5, -488], to: [5, 4, -494], look: [0, 3, -498], lookTo: [0, EY + 1.4, -507], time: 3.2, fov: 46, say: ['tietie', '它飞进那本书里了。', 2] },
      ]).then(landE);
    }
    function landE() { if (S.flags.landE) return; S.flags.landE = S.flags.end1 = 1; lab.free = false; river.seat.done = true; if (river.seat.active) river.stop(); players.forEach((p, i) => p.reset([i ? 1.4 : -1.4, EY + 0.1, -490.6])); activate(9); blow(); game.objective('顶着风，走到立体书那儿'); say('tomato', '我就送到这儿！三分钟到——叮！', 2.4); }
    let sucking = false;
    game.add({ update() {
      if (!S.flags.landE || sucking || game.cut || !both((p) => p.grounded && Math.hypot(p.pos.x, p.pos.z + 505.4) < 5.2)) return; sucking = true; wind.enabled = false; if (gust) gust.visible = false;
      const st0 = players.map((p) => p.pos.clone()); const suck = () => { sfx('pageTurn', book.position); players.forEach((p, i) => { p.rider = () => {}; tween(2.2, (k) => { const q = k * k; p.pos.set(lerp(st0[i].x, 0, q) + Math.cos(k * 14 + i * PI) * (1 - k) * 2.2 * Math.min(1, k * 4), lerp(st0[i].y, EY + 0.6, q) + Math.sin(k * PI) * 2.6, lerp(st0[i].z, -507, q) + Math.sin(k * 14 + i * PI) * (1 - k) * 1.6 * Math.min(1, k * 4)); p.yaw += 0.3 * k; p.avatar.root.scale.setScalar(Math.max(0.04, 1 - q * 0.96)); }); }); tween(2.4, (k) => { glow.material.opacity = Math.sin(k * PI) * 0.9; }, () => fx.paper?.(V(0, EY + 1.6, -507), 40)); };
      game.cutscene([
        { from: [4.4, EY + 3.4, -499.4], to: [3.2, EY + 2.8, -501.6], look: [0, EY + 1.4, -507], time: 2.8, fov: 42, say: ['bubu', '夹在书里了。我来拿——', 2] },
        { from: [0, EY + 7.5, -497.4], to: [0, EY + 6.2, -500.6], look: [0, EY + 1.2, -507], time: 3.2, fov: 46, onStart: suck, say: ['tietie', '布布，书在吸——', 1.6] },
      ]).then(() => { game.finishChapter(); setTimeout(() => players.forEach((p) => { p.rider = null; p.avatar.root.scale.setScalar(1); }), 1700); }); // 1.7 秒后画面已经全黑，把人恢复原样
    } });

    // ── 调度 ──
    // 水里泡久了：冒个大泡泡把人托回岸上。爬上来的台阶在镜头背后，第一次来的人找不到
    const wet = [0, 0];
    const rescue = (p) => {
      const ditch = p.pos.z > -40, from = p.pos.clone(), to = ditch ? V(clamp(p.pos.x, -7, 7), 4.75, -20.2) : game.spawnPoint(p.id).clone().add(V(0, 0.2, 0)); let k = 0;
      const b = tools.spawn(from.clone().setY(from.y + 0.6), V(), { r: 1.05, life: 20, arena: (q) => q.vel.set(0, 0, 0) });
      p.stopTool(); sfx('bubble', from, { pitch: 0.6 }); game.vibrate(p.id, 60); tools.splash(from, 0.6);
      p.rider = (q, dt) => {
        k = Math.min(1, k + dt / 1.5); const up = Math.sin(Math.min(1, k * 1.6) * PI / 2), go = clamp((k - 0.35) / 0.65, 0, 1), e = go * go * (3 - 2 * go);
        q.pos.set(lerp(from.x, to.x, e), lerp(from.y, Math.max(from.y, to.y) + 1.6, up) - (k > 0.62 ? (k - 0.62) / 0.38 * 1.6 : 0), lerp(from.z, to.z, e)); q.vel.set(0, 0, 0); b.pos.copy(q.pos).y += 0.62;
        if (k >= 1) { q.rider = null; q.vel.set(0, 2, 0); if (!b.dead) tools.pop(b, 'gone'); }
      };
      if (S.flags.rescued !== 1) { S.flags.rescued = 1; say('tomato', '捞起来！下次看准了再跳！', 2.2); }
    };
    const watchWet = (dt) => players.forEach((p, i) => {
      const lim = p.pos.z < -22 && p.pos.z > -35 ? 3.5 : p.pos.z < -92 && p.pos.z > -123 ? 11 : 1e9;
      if (!p.alive || p.rider || p.locked || game.cut) wet[i] = 0; else wet[i] = p.water ? wet[i] + dt : p.grounded ? 0 : wet[i];
      if (wet[i] > lim) { wet[i] = 0; rescue(p); }
    });
    const LP = [[12, 3, 9, 3], [-14, 1, 12, -14], [-34, 3, 12, -36], [-56, 3, 12, -60], [-78, 0, 17, -78], [-92, 0, 17, -98], [-122, 0, 17, -124], [-140, 0, 16, -138], [-150, 0, 15, -153]];
    game.add({ update(dt, t) {
      for (let i = triggers.length; i--;) if (triggers[i]?.cond()) triggers.splice(i, 1)[0].fn();
      for (const k of [...tasks]) { k.t = Math.min(1, k.t + dt / k.sec); k.fn(k.t); if (k.t >= 1) { tasks.splice(tasks.indexOf(k), 1); k.done?.(); } }
      if (!game.cut && !ARE.on) for (const h of hints) { if (!h.cond()) { h.t = 0; continue; } if ((h.t += dt) > h.wait) { h.t = 0; say(h.who, h.text, 3.6); } }
      watchWet(dt); tools.update(dt, t); for (const e of pools) e.w.tick(t); river.update(dt, t); rainMat.uniforms.uT.value = t;
      for (const g of glasses) for (const b of tools.bubbles) if (Math.hypot(b.pos.x - g.x, b.pos.z - g.z) < b.r + 0.75 && b.pos.y < 3.3) g.play();
      // 直接传送过来的情况：按检查点补齐状态
      const ci = game.checkpointIndex; if (ci >= 4) openGate(true); if (ci >= 5 && !S.sluice) solvePipes(true); if (ci >= 9 && !S.flags.end1) landE();
      // 三分
      const ti = river.seat.active ? 6 : S.flags.landE ? 7 : Math.min(5, ci), g = tom.group;
      if (ti === 6) { const b = river.boat; g.position.set(0, 0.1, 1.75).applyEuler(b.rotation).add(b.position); g.rotation.y = river.seat.yaw + PI; g.scale.setScalar(0.72); } else if (ti !== tomAt) { g.position.set(...(ti === 7 ? [-4.4, EY, -489.4] : TOM[ti])); g.rotation.y = ti === 7 ? 0.6 : TOM[ti][3]; g.scale.setScalar(1); } tomAt = ti; tom.update(dt);
      // 标签
      const lead = Math.min(B.pos.z, T.pos.z);
      if (lab.free && S.sluice) { const s = Math.max(4, sOf(river.seat.z)), q = Math.min(LEN + 2, s + lerp(15, 5.5, clamp((s - 280) / 40, 0, 1))); lab.want.set(cx(q) + Math.sin(t * 0.9) * 1.2, hy(q) + 0.35, zOf(q)); lab.pos.lerp(lab.want, 1 - Math.exp(-dt * 4)); lab.pos.y = river.surf(lab.pos.x, lab.pos.z) + 0.3; }
      else if (lab.free) { while (lab.i < WAY.length - 1 && lead - WAY[lab.i][2] < 9.5) lab.i++; lab.want.set(...WAY[lab.i]); lab.want.x += Math.sin(t * 0.7) * 0.9; lab.want.y += Math.sin(t * 1.3) * 0.25; lab.pos.lerp(lab.want, 1 - Math.exp(-dt * 1.5)); }
      label.group.position.copy(lab.pos); label.group.rotation.set(0.75 + Math.sin(t * 1.9) * 0.22, lab.spin ? label.group.rotation.y + lab.spin * dt : 0.35 + Math.sin(t * 0.8) * 0.4, Math.sin(t * 1.5) * 0.24); label.group.visible = !sucking;
      // 灯：暖光跟着人，炉火光跟着最近的火，窗光带闪电
      const z = (B.pos.z + T.pos.z) / 2; let i = 0; while (i < LP.length - 2 && z < LP[i + 1][0]) i++; const a = LP[i], b = LP[i + 1], k = clamp((a[0] - z) / (a[0] - b[0]), 0, 1), q = 1 - Math.exp(-dt * 2.5); let lx = lerp(a[1], b[1], k), ly = lerp(a[2], b[2], k), lz = lerp(a[3], b[3], k);
      if (z < -152) { lx = 5; ly = hy(sOf(Math.max(z, -486))) + 9; lz = z - 7; } if (z < -486) { lx = 5; ly = EY + 10; lz = -503; } if (Math.abs(lz - L1.position.z) > 40) L1.position.set(lx, ly, lz); L1.position.x += (lx - L1.position.x) * q; L1.position.y += (ly - L1.position.y) * q; L1.position.z += (lz - L1.position.z) * q;
      let bf = null, bd = 1e9; for (const f of S.fires) { const d = Math.abs(f.c.z - z); if (d < bd) { bd = d; bf = f; } } if (bd < 40) { Lf.position.set(bf.c.x * 0.4, Y + 3, bf.c.z + 0.5); Lf.intensity = damp(Lf.intensity, bf.p * (90 + Math.sin(t * 19) * 12), 8, dt); } else Lf.intensity = 0;
      nextFlash -= dt; if (nextFlash < 0) { nextFlash = 11 + Math.random() * 13; flash(0.8); tween(0.7, () => {}, () => sfx('thunder', V(-14, 14, z), { volume: 0.7 })); } flashK *= Math.exp(-dt * 5.5); const fl = flashK * (0.6 + 0.4 * Math.sin(t * 60)); rainMat.uniforms.uFlash.value = fl;
      let wp = winPos[0]; for (const w of winPos) if (Math.abs(w[2] - z + 8) < Math.abs(wp[2] - z + 8)) wp = w; Lw.position.set(...wp); Lw.intensity = 130 + fl * 2600;
      // 区段显隐、氛围
      const cz = game.cut?.camera.position.z ?? z, zl = Math.min(lead, cz), zh = Math.max(B.pos.z, T.pos.z, cz); for (const s of sections) { if (s.userData.always) continue; const [z0, z1] = s.userData.z, on = z0 > zl - 82 && z1 < zh + 14 && zl < (s.userData.from ?? 99); if (on !== s.visible) s.visible = on; }
      for (const o of autos) { const oz = o.userData.az, on = oz > zl - 58 && oz < zh + 12 && zl < o.userData.from; if (on !== o.visible) o.visible = on; }
      const mk = z < -478 ? 'living' : z < -152 ? 'river' : z < -36 && z > -84 ? 'stove' : 'sink'; if (mk !== mood) { mood = mk; stage.setMood(MOOD[mk], 2); }
    } });
    game.cameraHint({ pos: [0, 4.6, -13], radius: 7, pitch: 0.3, dist: 8.2 }); game.cameraHint({ pos: [0, Y, -61], radius: 13, pitch: 0.34, dist: 8.4 }); game.cameraHint({ pos: [0, Y + 1, -73], radius: 6, pitch: 0.2, dist: 8.6 });
    game.cameraHint({ pos: [0, 10, -87.5], radius: 7.5, yaw: PI, pitch: 0.74, dist: 9.5 });
    game.cameraHint({ pos: [6, 4, -106], radius: 16, yaw: PI, pitch: 0.42, dist: 9 }); game.cameraHint({ pos: [-11.4, 9.5, -103], radius: 8, yaw: PI + 0.42, pitch: 0.36, dist: 7.4 }); for (const e of [-1, 1]) game.cameraHint({ pos: [e * 6.6, RIM, -138.5], radius: 7.5, yaw: PI, pitch: 0.03, dist: 9.8 });

    // 散件（机关、纽扣）离得远也不画
    const keep = new Set([label.group, tom.group, pour, glow, river.boat, ...river.own, ...players.map((p) => p.avatar.root)]);
    const autos = scene.children.filter((o) => !o.isLight && (o.isMesh || o.isGroup) && !o.userData.z && !o.userData.keep && !keep.has(o) && !/fx/.test(o.name) && o.position.z < 13 && Math.abs(o.position.z) > 0.01);
    for (const o of autos) { o.userData.az = o.position.z; o.userData.from = o.position.z < -120 ? -80 : o.position.z < -90 ? -58 : 99; }

    // ── 测试钩子 ──
    S.goto = (i) => { if (i >= 4) openGate(true); if (i >= 5) solvePipes(true); S.flags.intro = 1; S.t0 ??= 0; game.checkpointIndex = i; if (i >= 9) landE(); else players.forEach((p) => { p.rider = null; p.reset(game.spawnPoint(p.id)); }); };
    S.solve = { gate: () => openGate(true), pipes: () => solvePipes(true), board, landE }; Object.assign(S, { tools, LIFT, lab, POT, startArena, tom, pools, O1, O2, O3, GAS, turnValve, activate });
  },
};
