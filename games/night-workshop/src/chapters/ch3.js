// 第三章《捕鼠夹将军》：阁楼砧板上的三阶段 Boss 战 + 上弦结局。
// 流程全部用生成器写（yield 一次 = 一帧，返回 dt），重来时直接丢掉生成器，不会有残留的异步回调。
import * as THREE from 'three';
import { Kit, G, safeMats, createBoss } from './ch3-boss.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const ease = (t) => t * t * (3 - 2 * t);
const NAME = '捕鼠夹将军';
const R1 = 13, R2 = 9.4; // 砧板半径：完整 / 塌陷后

const NIGHT = {
  background: 0x0c1424, fog: [0x101a2c, 34, 120], hemi: [0x7f9ccc, 0x3a2a1c, 0.75],
  sun: { color: 0xa9c2ff, intensity: 3.2, dir: [-5, 9, -5] }, exposure: 1.05,
  bloom: { strength: 0.55, threshold: 1 }, dof: { focusRange: 9, strength: 0.7 }, vignette: 0.35, env: 0.4,
};
const RAGE = { ...NIGHT, background: 0x1a1220, fog: [0x201622, 30, 110], hemi: [0x9a86a8, 0x4a2214, 0.75], sun: { color: 0xc9b2e0, intensity: 3.2, dir: [-5, 9, -5] } };
const DAWN = {
  background: 0xf0c08c, fog: [0xe8b98c, 40, 150], hemi: [0xffe2bc, 0x7a5636, 1.05],
  sun: { color: 0xffb468, intensity: 4.2, dir: [3, 4.2, -9] }, exposure: 1.05,
  bloom: { strength: 0.7, threshold: 1 }, dof: { focusRange: 9, strength: 0.8 }, vignette: 0.25, env: 0.75,
};

function build(game) {
  const { audio, ui, fx, players } = game, scene = game.scene, mat = safeMats(game);
  game.stage.setMood(NIGHT);
  game.setPath([[0, 0, 12], [0, 0, 4], [0, 0, -4], [0, 0, -12]]);
  game.checkpoint({ pos: [0, 0, 7.4], radius: 3, spawns: [[-1.6, 0.05, 7.4], [1.6, 0.05, 7.4]], killY: -4.5 });
  game.respawnTime = 5;
  game.resultsAt = V(0, 0.25, -5.6); // 结算画面绕着落地的八音盒转

  const set = buildAttic(game, mat, { R1, R2 });
  const box = buildMusicBox(game, mat);
  const boss = createBoss(game);
  boss.arenaR = R1;

  // ---------- 小工具 ----------
  const sfx = (n, pos, volume = 1, pitch = 1) => audio.sfx?.(n, { pos, volume, pitch });
  const FX = (n, ...a) => { try { fx[n]?.(...a); } catch (e) { if (!FX.bad) { FX.bad = 1; console.warn('ch3 fx', n, e); } } };
  const alive = () => players.filter((p) => p.alive);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const inArena = (v, m = 1.5) => { const r = Math.hypot(v.x, v.z), k = st.R - m; if (r > k) { v.x *= k / r; v.z *= k / r; } return v; };
  const say = (who, text, s) => { game.say(who, text, s); };

  const st = { phase: 0, state: '', hp: 1, hits: 0, R: R1, ease: 0, fails: 0, armor: 0, line: 0, focus: null, finished: false, log: [] };
  const setState = (s) => { st.state = s; st.log.push(`${game.time.toFixed(1)} P${st.phase} ${s}`); if (st.log.length > 300) st.log.shift(); };
  const slow = () => 1 + st.ease * 0.18; // 预警、攻击时间放长
  const wide = () => 1 + st.ease * 0.35; // 伤害窗口放长
  const bar = () => ui.bossBar?.({ name: NAME, hp: Math.max(0, st.hp), phase: Math.max(1, st.phase) });

  // 将军的台词：盖了章的军令条
  const barkEl = document.createElement('div');
  barkEl.style.cssText = 'position:absolute;left:50%;top:24.5vh;transform:translate(-50%,-14px) rotate(-1deg);opacity:0;transition:opacity .16s,transform .22s;z-index:40;pointer-events:none;background:#e9dcbc;color:#3a1712;border:2px solid #7d2a1e;outline:1px solid #7d2a1e;outline-offset:-7px;padding:1.5vh 2.6vw 1.6vh;font-size:3.5vh;font-weight:800;letter-spacing:.06em;box-shadow:0 8px 24px rgba(0,0,0,.45);white-space:nowrap';
  (document.getElementById('ui') ?? document.body).append(barkEl);
  document.querySelectorAll('[data-ch3bark]').forEach((e) => e.remove()); barkEl.dataset.ch3bark = '1';
  let barkT = 0;
  function bark(text, s = 2.6, mood = 1) {
    barkEl.textContent = text; barkEl.style.top = game.cut ? '78vh' : '24.5vh'; barkEl.style.opacity = 1; barkEl.style.transform = 'translate(-50%,0) rotate(-1deg)'; barkT = s;
    sfx('talk_clock', boss.pos, 1, 0.6 * mood); if (boss.alive) boss.kick({ jaw: 5, headPitch: -1.2 });
  }
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  // ---------- 协程 ----------
  let brain = null, tasks = [];
  const step = (g, dt) => { try { return g.next(dt).done; } catch (e) { console.error('ch3', st.state, e); return true; } };
  const run = (g) => { tasks.push(g); g.next(0); return g; };
  function* wait(t) { while (t > 0) t -= yield; }
  function* cine(shots) { // 过场；nocut 时只触发每个镜头的开始动作
    if (game.fastCut) { for (const s of shots) { s.onStart?.(); yield* wait(0.1); } return; }
    ui.bossBar?.(null); let done = false, t = 0; const max = shots.reduce((a, s) => a + (s.time ?? 3) + 6, 15);
    game.cutscene(shots).then(() => (done = true), () => (done = true));
    while (!done && t < max) t += yield;
    barkT = 0; if (!st.over) bar();
  }

  // ---------- 地面预警标记 ----------
  const MK = 14, markers = [];
  const markMat = () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    uniforms: { uP: { value: 0 }, uA: { value: 1 }, uC: { value: new THREE.Color(2.6, 0.42, 0.1) }, uRect: { value: 0 }, uT: { value: 0 }, uS: { value: new THREE.Vector2(1, 1) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vUv; uniform float uP,uA,uRect,uT; uniform vec3 uC; uniform vec2 uS;
      void main(){ vec2 p=(vUv-.5)*2.; float a;
        if(uRect<.5){ float r=length(p); if(r>1.) discard;
          float w=.07; float edge=smoothstep(w,0.,abs(r-.93)); float fill=smoothstep(uP,uP-.06,r)*.42;
          float ang=atan(p.y,p.x); float dash=step(.0,sin(ang*12.+uT*3.))*smoothstep(.05,0.,abs(r-.78))*.5;
          a=edge+fill+dash+.10; }
        else { vec2 d=(1.-abs(p))*uS; float e=min(d.x,d.y); float edge=smoothstep(.16,.04,e);
          float ch=step(.55,fract((vUv.y*uS.y*2.-abs(p.x)*uS.x)*.45-uT*1.6))*.26; a=edge+ch*step(vUv.y,max(uP,.02)+.02)+.10; }
        gl_FragColor=vec4(uC,a*uA*.85); }`,
  });
  const disk = new THREE.PlaneGeometry(2, 2); disk.rotateX(-Math.PI / 2);
  for (let i = 0; i < MK; i++) { const m = new THREE.Mesh(disk, markMat()); m.visible = false; m.renderOrder = 3; scene.add(m); markers.push(m); }
  function mark(x, z, r, { rect = 0, len = 1, yaw = 0, color } = {}) {
    const m = markers.find((q) => !q.visible) ?? markers[0], u = m.material.uniforms;
    m.visible = true; m.position.set(x, 0.05, z); m.rotation.y = yaw; m.scale.set(r, 1, rect ? len / 2 : r);
    u.uRect.value = rect; u.uP.value = 0; u.uA.value = 1; u.uS.value.set(r, rect ? len / 2 : r); u.uC.value.setRGB(...(color ?? [2.6, 0.42, 0.1]));
    return { m, set p(v) { u.uP.value = v; }, set a(v) { u.uA.value = v; }, at(x2, z2) { m.position.x = x2; m.position.z = z2; }, off() { m.visible = false; } };
  }

  // ---------- 冲击波环 ----------
  const ringGeo = new THREE.TorusGeometry(1, 0.03, 6, 72); ringGeo.rotateX(Math.PI / 2);
  const ringPool = Array.from({ length: 4 }, () => {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshStandardMaterial({ color: 0x8a5a30, emissive: 0xff7a28, emissiveIntensity: 1.6, transparent: true, opacity: 0.9, roughness: 0.8 }));
    m.visible = false; scene.add(m); return m;
  });
  function* ring(x, z, speed = 7.6, max = st.R + 4) {
    const m = ringPool.find((q) => !q.visible) ?? ringPool[0], hit = new Set(); let r = 1.4, dusty = 0;
    m.visible = true; m.position.set(x, 0.12, z); FX('shockwave', V(x, 0.1, z), 5, '#ffb070');
    try {
      while (r < max) {
        const dt = yield; r += speed / slow() * dt;
        const f = 1 - r / max; m.scale.set(r, 13 * Math.min(1, f * 3), r); m.material.opacity = Math.min(0.95, f * 2.2);
        if ((dusty -= dt) < 0) { dusty = 0.05; const a = rnd(0, 6.28), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (Math.hypot(px, pz) < st.R) FX('dust', V(px, 0.05, pz), 0.5); }
        for (const p of alive()) if (!hit.has(p) && Math.abs(Math.hypot(p.pos.x - x, p.pos.z - z) - r) < 0.45 && p.pos.y < 0.55 && p.pos.y > -0.5) { hit.add(p); p.hurt(1, V(x, 0, z)); }
      }
    } finally { m.visible = false; }
  }

  // ---------- 场上物件：掩体、桩子、砝码、钉子、小老鼠夹 ----------
  const covers = [[-7.6, 4.2], [7.6, -4.2]].map(([x, z], i) => {
    const g = new THREE.Group(); const k = new Kit(mat); // 线轴 / 顶针一样的圆台
    k.add(G.lathe([[0, 1.3], [1.12, 1.3], [1.2, 1.22], [1.2, 1.08], [0.86, 0.98], [0.86, 0.32], [1.2, 0.22], [1.2, 0], [0, 0]], 36), 'woodLight');
    k.add(G.cyl(0.98, 0.98, 0.62, 36, true), i ? 'paintTeal' : 'paintRed', [0, 0.65, 0]);
    k.build(g); scene.add(g); g.position.set(x, -2.4, z);
    const col = game.world.addCylinder({ pos: [x, -1.75, z], radius: 1.18, height: 1.3, moving: true, data: { surface: 'wood', noCam: true, noRay: true } });
    g.visible = false; return { g, col, x, z, y: -2.4, want: -2.4, low: -2.4 };
  });
  const stakes = [[-6.2, 0], [6.2, 0]].map(([x, z]) => {
    const g = new THREE.Group(), k = new Kit(mat); // 大羊眼螺丝
    const h = G.helix(0.27, 0.05, 8, 1.4, 14); h.rotateX(-Math.PI / 2);
    k.add(G.cyl(0.26, 0.26, 2.2, 16), 'steel', [0, 1.1, 0]).add(h, 'steel', [0, 0.1, 0]).add(G.cyl(0.5, 0.6, 0.16, 6), 'steel', [0, 1.7, 0]);
    k.add(G.tor(0.46, 0.14, 10, 24), 'steel', [0, 2.6, 0]);
    k.build(g); scene.add(g); g.position.set(x, -3.6, z);
    const col = game.world.addCylinder({ pos: [x, -3, z], radius: 0.4, height: 2.6, moving: true, data: { surface: 'metal', noCam: true, noRay: true } });
    g.visible = false; return { g, col, x, z, y: -3.6, want: -3.6, low: -3.6, top: V(x, 1.15, z) };
  });
  const weights = [0, 1].map((i) => {
    const g = new THREE.Group(), k = new Kit(mat); // 天平砝码
    k.add(G.lathe([[0, 1.5], [0.26, 1.48], [0.36, 1.36], [0.3, 1.2], [0.16, 1.12], [0.16, 1.0], [0.62, 0.92], [0.72, 0.8], [0.72, 0.1], [0.64, 0], [0, 0]], 30), i ? 'steel' : 'brass');
    k.add(G.tor(0.725, 0.03, 6, 30), i ? 'steel' : 'brass', [0, 0.5, 0], [Math.PI / 2, 0, 0]); k.build(g); scene.add(g); g.visible = false;
    return { g, mode: 'off', t: 0 };
  });
  const NAILS = 20, nailGeo = (() => { const k = new Kit(mat); const h = G.helix(0.13, 0.03, 7, 1.1, 8, 4); h.rotateX(-Math.PI / 2); k.add(G.cyl(0.11, 0.02, 1.5, 10), 'steel', [0, 0.75, 0]).add(h, 'steel', [0, 0.35, 0]).add(G.cyl(0.36, 0.2, 0.2, 14), 'steel', [0, 1.58, 0]); const t = new THREE.Group(); return k.build(t)[0].geometry; })();
  const nailMesh = new THREE.InstancedMesh(nailGeo, mat('steel'), NAILS); nailMesh.castShadow = true; nailMesh.frustumCulled = false; scene.add(nailMesh);
  const nails = Array.from({ length: NAILS }, (_, i) => ({ i, busy: false })), dummy = new THREE.Object3D();
  const setNail = (i, x, y, z, rx = 0, rz = 0, s = 1) => { dummy.position.set(x, y, z); dummy.rotation.set(rx, 0, rz); dummy.scale.setScalar(s); dummy.updateMatrix(); nailMesh.setMatrixAt(i, dummy.matrix); nailMesh.instanceMatrix.needsUpdate = true; };
  nails.forEach((n) => setNail(n.i, 0, -50, 0));

  const lineThread = fx.thread?.(); if (lineThread) lineThread.visible = false;

  // 小老鼠夹：全部实例化，5 只同场也只多几次绘制
  const miniMesh = (() => {
    const body = new THREE.Group(), jaw = new THREE.Group(); let k = new Kit(mat);
    k.add(G.box(0.85, 0.16, 1.25, 0.04), 'wood', [0, 0.24, 0]).add(G.cyl(0.05, 0.05, 1.0, 8), 'steelDark', [0, 0.36, -0.1], [0, 0, Math.PI / 2]);
    for (const s of [-1, 1]) for (const z of [-0.4, 0.4]) k.add(G.cyl(0.19, 0.19, 0.1, 14), 'steelDark', [s * 0.48, 0.19, z], [0, 0, Math.PI / 2]);
    k.add(G.tube([[0, 0.24, -0.6], [0.1, 0.4, -0.9], [-0.12, 0.62, -1.15], [0.1, 0.8, -1.3]], 0.035, 16, 6), 'steelDark');
    for (const s of [-1, 1]) k.add(G.cyl(0.2, 0.2, 0.05, 14), 'wood', [s * 0.3, 0.62, -0.22], [Math.PI / 2, 0, 0]); // 耳朵
    const parts = k.build(body).map((m) => ({ m, jaw: false }));
    k = new Kit(mat); k.add(G.tube([[-0.38, 0, 0], [-0.38, 0.04, 0.66], [0, 0.06, 0.74], [0.38, 0.04, 0.66], [0.38, 0, 0]], 0.05, 30, 6), 'steelDark');
    for (const s of [-1, 1]) k.add(G.sph(0.1, 10, 8), boss.eyeMat, [s * 0.16, 0.2, 0.05]);
    parts.push(...k.build(jaw).map((m) => ({ m, jaw: true })));
    return parts.map(({ m, jaw: isJaw }, i) => { const im = new THREE.InstancedMesh(m.geometry, m.material, 5); im.castShadow = i === 0; im.receiveShadow = true; im.frustumCulled = false; im.visible = false; scene.add(im); return { im, isJaw }; });
  })();
  const minis = Array.from({ length: 5 }, () => { // g、jaw 只当骨头用
    const g = new THREE.Group(), jaw = new THREE.Group(); g.add(jaw); jaw.position.set(0, 0.36, -0.1); g.visible = false;
    return { g, jaw, mode: 'off', t: 0, v: V(), yaw: 0 };
  });
  function drawMinis() {
    const on = minis.filter((m) => m.g.visible); on.forEach((m) => m.g.updateMatrixWorld(true));
    for (const { im, isJaw } of miniMesh) { im.visible = on.length > 0; im.count = on.length; on.forEach((m, i) => im.setMatrixAt(i, (isJaw ? m.jaw : m.g).matrixWorld)); im.instanceMatrix.needsUpdate = true; }
  }

  // ---------- 能力目标 ----------
  const T = {}; const bossPt = (n, x, y, z) => { const o = V(); return () => boss.worldOf(n, x, y, z, o); };
  const off = () => { for (const k in T) (Array.isArray(T[k]) ? T[k] : [T[k]]).forEach((t) => (t.enabled = false)); };
  T.armor = game.target({ by: 'magnet', kind: 'hold', pos: bossPt(boss.nodes.chest, 0, -0.5, 1.3), range: 11, label: '掀开胸甲', enabled: false, onStart() { sfx('clang', boss.pos, 0.7); } });
  T.heart = game.target({ by: 'needle', kind: 'tap', pos: bossPt(boss.nodes.chest, 0, 0, 1.0), range: 11, label: '刺发条心脏', enabled: false, onStart: () => hitHeart() });
  T.stakes = stakes.map((s, i) => game.target({ by: 'needle', kind: 'tap', pos: s.top, range: 12, label: i ? '把线缠上' : '把线缠上', enabled: false, onStart: () => tie(i) }));
  T.leg = game.target({ by: 'needle', kind: 'hold', pos: () => boss.legs[0].foot.position, range: 13, label: '拉紧线', enabled: false });
  T.weights = weights.map((w) => game.target({ by: 'magnet', kind: 'tap', pos: () => _w.copy(w.g.position).setY(w.g.position.y + 0.8), range: 13, label: '弹射砝码', enabled: false, onStart: () => run(throwWeight(w)) }));
  const _w = V();
  T.miniN = minis.map((m) => game.target({ by: 'needle', kind: 'tap', pos: () => _m.copy(m.g.position).setY(m.g.position.y + 0.4), range: 9, label: '钉住', enabled: false, onStart: () => pinMini(m) }));
  T.miniM = minis.map((m) => game.target({ by: 'magnet', kind: 'tap', pos: () => _m.copy(m.g.position).setY(m.g.position.y + 0.4), range: 9, label: '弹飞', enabled: false, onStart: (p) => flingMini(m, p) }));
  const _m = V();
  T.keyN = game.target({ by: 'needle', kind: 'tap', pos: bossPt(boss.nodes.rear, 0, 0.1, -2.1), range: 10, label: '卡住发条', enabled: false, onStart: () => (st.back = (st.back ?? 0) + 0.5) });
  T.keyM = game.target({ by: 'magnet', kind: 'hold', pos: bossPt(boss.nodes.rear, 0, 0.1, -2.1), range: 10, label: '拽发条', enabled: false, onHold: (p, dt) => { st.back = (st.back ?? 0) + dt / 0.9; boss.key.rotation.z -= dt * 14; if (Math.random() < 0.3) FX('sparks', boss.worldOf(boss.nodes.rear, 0, 0.1, -2, V()), null, 3); } });
  T.finN = game.target({ by: 'needle', kind: 'hold', pos: bossPt(boss.upper, 0, 0.3, 3.4), range: 13, label: '一起按：勾住上颚', enabled: false, onStart: () => (st.finA = game.time) });
  T.finM = game.target({ by: 'magnet', kind: 'hold', pos: bossPt(boss.lower, 0, -0.4, 3.2), range: 13, label: '一起按：吸住下颚', enabled: false, onStart: () => (st.finB = game.time) });
  const windPt = V(); const wind = (i) => ({ kind: 'hold', pos: () => box.keyPos(windPt), range: 7, label: '上弦', enabled: false, onStart: () => windTap(i), onHold: (p, dt) => windHold(i, dt) });
  T.windN = game.target({ by: 'needle', ...wind(0) });
  T.windM = game.target({ by: 'magnet', ...wind(1) });

  // ---------- 受击 ----------
  function damage(v, big = false) {
    st.hp -= v; st.hits++; bar();
    boss.kick({ headPitch: -7, chestPitch: -4, headRoll: rnd(-6, 6), chestY: 5, jaw: 9 }); boss.eye = 4; run((function* () { yield* wait(0.25); boss.eye = 1.5; })());
    const c = boss.worldOf(boss.nodes.chest, 0, 0, 1, V());
    sfx('bossHurt', c, 1, rnd(0.92, 1.1)); sfx('clang', c, 0.6); FX('sparks', c, null, big ? 40 : 24); FX('burst', c, '#ffb050', big ? 30 : 16);
    game.slowmo?.(0.25, big ? 0.22 : 0.1); game.shake(big ? 0.5 : 0.28, boss.pos);
  }
  const OW = ['唔！那是勋章！', '非礼！', '这……这是战术性受伤！', '军医！……哦，没有军医。', '疼！不，不疼！'];
  function hitHeart() {
    if (st.winHits >= 3) return;
    st.winHits++; damage(1 / 24); if (st.winHits === 1 || Math.random() < 0.25) bark(pick(OW), 1.6, 1.3);
  }

  // ---------- 移动 ----------
  function drive(dt, x, z, speed, turn = 3.2) {
    const dx = x - boss.pos.x, dz = z - boss.pos.z, d = Math.hypot(dx, dz);
    if (d > 0.2) boss.yaw += clamp(turnTo(boss.yaw, Math.atan2(dx, dz)), -turn * dt, turn * dt);
    const al = Math.max(0, Math.cos(turnTo(boss.yaw, Math.atan2(dx, dz)))), v = d > 0.15 ? speed * al : 0;
    boss.vel.x += (Math.sin(boss.yaw) * v - boss.vel.x) * Math.min(1, dt * 6); boss.vel.z += (Math.cos(boss.yaw) * v - boss.vel.z) * Math.min(1, dt * 6);
    boss.pos.x += boss.vel.x * dt; boss.pos.z += boss.vel.z * dt; inArena(boss.pos, 2.4);
    return d;
  }
  const halt = () => boss.vel.set(0, 0, 0);
  const target = () => { const a = alive(); if (!a.length) return players[0]; if (a.length === 1) return a[0]; st.turn = 1 - (st.turn ?? 0); return Math.random() < 0.7 ? a[st.turn] : a[flat(a[0].pos, boss.pos) < flat(a[1].pos, boss.pos) ? 0 : 1]; };
  function* faceTo(pt, t, turn = 5) { while (t > 0) { const dt = yield; t -= dt; boss.yaw += clamp(turnTo(boss.yaw, Math.atan2(pt.x - boss.pos.x, pt.z - boss.pos.z)), -turn * dt, turn * dt); boss.vel.multiplyScalar(1 - Math.min(1, dt * 8)); } }
  function* stalk(p, near, max, speed = 3.4) { boss.pose({ brow: 0.35 }); let t = 0; while (t < max && flat(p.pos, boss.pos) > near) { const dt = yield; t += dt; drive(dt, p.pos.x, p.pos.z, speed / slow()); } halt(); }

  // ---------- 招式 ----------
  function* bite(p, quick = 1) {
    setState('bite');
    const tel = 1.15 * slow() * quick, r = 1.9, at = V(p.pos.x, 0, p.pos.z), m = mark(at.x, at.z, r);
    try {
      boss.pose({ chestY: 5.1, chestZ: 0.3, headY: 7.3, headZ: 0.7, headPitch: -0.28, jaw: 1.25, chestPitch: -0.3, brow: 0.5, rearY: 2.7 }, 70, 0.6);
      sfx('gear', boss.pos, 1, 0.8); sfx('bossRoar', boss.pos, 0.5, 1.5); let t = 0;
      while (t < tel) {
        const dt = yield; t += dt; m.p = t / tel; boss.shakeAmt = 0.02 + 0.05 * (t / tel);
        if (t < tel - 0.4) { at.lerp(V(p.pos.x, 0, p.pos.z), 1 - Math.exp(-dt * 9)); inArena(at, 1.2); m.at(at.x, at.z); }
        boss.yaw += clamp(turnTo(boss.yaw, Math.atan2(at.x - boss.pos.x, at.z - boss.pos.z)), -6 * dt, 6 * dt);
      }
      boss.shakeAmt = 0;
      const dir = V(Math.sin(boss.yaw), 0, Math.cos(boss.yaw)), from = boss.pos.clone(), to = inArena(at.clone().addScaledVector(dir, -4.7), 1.2);
      boss.pose({ chestY: 3.7, chestZ: 1.3, headY: 1.75, headZ: 2.5, headPitch: 0.46, jaw: 0.9, chestPitch: 0.05, brow: 0.5, rearY: 3.4 }, 300, 0.8);
      for (t = 0; t < 0.2;) { t += yield; boss.pos.lerpVectors(from, to, ease(Math.min(1, t / 0.2))); boss.vel.copy(to).sub(from).multiplyScalar(2); }
      halt(); boss.T.jaw = 0.02; sfx('bossSnap', at); game.shake(0.55, at); FX('land', at, 1); FX('sparks', at, null, 18);
      let hit = false; for (const q of alive()) if (flat(q.pos, at) < r && q.pos.y < 2.2) hit = q.hurt(1, boss.pos) || hit;
      yield* wait(0.18); return hit;
    } finally { m.off(); boss.shakeAmt = 0; }
  }

  function* stomp(n = 1) {
    setState('stomp');
    for (let i = 0; i < n; i++) {
      const tel = (i ? 0.75 : 1.0) * slow(), c = () => V(boss.pos.x + Math.sin(boss.yaw) * 2, 0, boss.pos.z + Math.cos(boss.yaw) * 2), a = c(), m = mark(a.x, a.z, 3);
      try {
        boss.pose({ chestY: 6.1, chestZ: -0.2, chestPitch: -0.65, headY: 8.0, headZ: 0.2, headPitch: -0.15, jaw: 0.7, rearY: 2.9, rearZ: -1.6, brow: 0.4 }, 60, 0.7);
        boss.legLift(0, [-2.2, 3.4, 2.6]); boss.legLift(1, [2.2, 3.4, 2.6]); sfx('gear', boss.pos, 1, 0.7);
        for (let t = 0; t < tel;) { t += yield; m.p = t / tel; }
        boss.legLift(0, [-2.2, 0, 2.4]); boss.legLift(1, [2.2, 0, 2.4]); boss.pose({ chestY: 3.2, chestPitch: 0.15, headY: 4.6, headZ: 2.4, headPitch: 0.35, jaw: 0.1 }, 320, 0.7);
        yield* wait(0.11);
        boss.legLift(0, null); boss.legLift(1, null); sfx('bossStomp', a); game.shake(0.7, a); FX('land', a, 1); FX('dust', a, 2);
        for (const q of alive()) if (flat(q.pos, a) < 3 && q.pos.y < 0.6) q.hurt(1, boss.pos);
        run(ring(a.x, a.z)); yield* wait(0.45 * slow());
      } finally { m.off(); boss.legLift(0, null); boss.legLift(1, null); }
    }
    boss.pose(); yield* wait(0.35);
  }

  function* leap(getPt, { r = 2.8, high = 7.5, wave = true } = {}) {
    setState('leap');
    const pt = inArena(getPt().clone().setY(0), 2.6), m = mark(pt.x, pt.z, r), from = boss.pos.clone();
    try {
      boss.pose({ chestY: 2.6, rearY: 1.6, headY: 3.7, headZ: 1.9, jaw: 0.1, brow: 0.45, headPitch: -0.1 }, 90, 0.7); sfx('gear', boss.pos, 1, 1.3);
      yield* faceTo(pt, 0.75 * slow());
      sfx('launch', boss.pos, 1, 0.55); FX('land', boss.pos, 1);
      boss.pose({ chestY: 5.2, rearY: 3.4, headY: 6.6, headPitch: 0.4, jaw: 0.8 }, 120, 0.6);
      const air = 1.05 * slow(); let lastY = 0;
      for (let t = 0; t < air;) {
        const dt = yield; t += dt; const k = Math.min(1, t / air); m.p = k;
        if (k < 0.55) { const q = inArena(getPt().clone().setY(0), 2.6); pt.lerp(q, 1 - Math.exp(-dt * 5)); m.at(pt.x, pt.z); }
        boss.pos.lerpVectors(from, pt, ease(k)); boss.pos.y = Math.sin(k * Math.PI) * high; lastY = boss.pos.y;
      }
      boss.pos.y = 0; halt(); boss.snapFeet(); void lastY;
      boss.pose({ chestY: 2.5, rearY: 1.7, headY: 3.6, headZ: 2.5, headPitch: 0.4, jaw: 0.05 }, 280, 0.45);
      sfx('bossStomp', pt); sfx('swing', pt, 0.6, 0.6); game.shake(0.85, pt); FX('land', pt, 1); FX('dust', pt, 3);
      for (const q of alive()) if (flat(q.pos, pt) < r && q.pos.y < 2) q.hurt(1, pt.clone().addScaledVector(V(Math.sin(boss.yaw), 0, Math.cos(boss.yaw)), -0.5));
      if (wave) run(ring(pt.x, pt.z));
      yield* wait(0.5); boss.pose({}, 60, 0.4); yield* wait(0.45);
    } finally { m.off(); boss.pos.y = 0; }
  }

  function* dropNail(x, z) {
    const n = nails.find((q) => !q.busy); if (!n) return; n.busy = true;
    const m = mark(x, z, 0.95), tel = 1.15 * slow(), rx = rnd(-0.25, 0.25), rz = rnd(-0.25, 0.25);
    try {
      for (let t = 0; t < tel;) { t += yield; m.p = t / tel; const k = Math.min(1, t / tel); setNail(n.i, x, 22 * (1 - k * k), z, Math.PI * 6 * (1 - k) + rx + Math.PI, rz, 1.15); }
      m.off(); setNail(n.i, x, 1.35, z, Math.PI + rx, rz, 1.15);
      sfx('clang', V(x, 0, z), 0.5, rnd(1.2, 1.6)); FX('sparks', V(x, 0.1, z), null, 8); FX('dust', V(x, 0, z), 0.6);
      for (const q of alive()) if (Math.hypot(q.pos.x - x, q.pos.z - z) < 1.05 && q.pos.y < 2) q.hurt(1, V(x + rnd(-0.1, 0.1), 0, z));
      yield* wait(1.6); for (let t = 0; t < 0.5;) { t += yield; setNail(n.i, x, 1.35 - t * 5, z, Math.PI + rx, rz, 1.15); }
    } finally { m.off(); n.busy = false; setNail(n.i, 0, -50, 0); }
  }
  function* nailRain(waves = 3) {
    setState('nails'); bark(pick(['五金，自由射击！', '螺丝！钉子！都给我上！', '炮兵，就是我！']), 2);
    for (let w = 0; w < waves; w++) {
      boss.pose({ chestPitch: -0.5, headY: 6.8, headZ: 1.4, headPitch: -0.95, jaw: 1.2, chestY: 4.9 }, 110, 0.5); sfx('launch', boss.pos, 0.8, 0.8);
      const c = boss.worldOf(boss.nodes.head, 0, 0.6, 3, V()); FX('smoke', c); FX('sparks', c, V(0, 1, 0), 14);
      yield* wait(0.25); boss.T.headPitch = -0.5;
      for (const p of alive()) run(dropNail(p.pos.x + p.vel.x * 0.5, p.pos.z + p.vel.z * 0.5));
      for (let i = 0; i < 3 - Math.min(2, st.ease); i++) { const a = rnd(0, 6.28), r = Math.sqrt(Math.random()) * (st.R - 1.5); run(dropNail(Math.cos(a) * r, Math.sin(a) * r)); yield* wait(0.12); }
      yield* wait(0.7 * slow());
    }
    boss.pose(); yield* wait(0.6);
  }

  // 发条小老鼠夹
  function* summon(n) {
    setState('summon'); bark(pick(['勤务兵！出列！', '小的们，开饭！', '预备队！全体都有！']), 2);
    boss.pose({ headY: 4.6, headZ: 2.6, jaw: 1.2, headPitch: 0.1, chestY: 3.6 }, 90, 0.6); yield* wait(0.5);
    for (let i = 0; i < n; i++) {
      const m = minis.find((q) => q.mode === 'off'); if (!m) break;
      const a = boss.yaw + (i - (n - 1) / 2) * 0.6; m.g.position.copy(boss.worldOf(boss.nodes.head, 0, 0.2, 2.6, V())); m.g.visible = true; m.g.rotation.set(0, a, 0); m.g.scale.setScalar(1);
      m.yaw = a; m.mode = 'toss'; m.t = 0;
      const P = m.g.position, to = inArena(V(P.x + Math.sin(a) * 4, 0, P.z + Math.cos(a) * 4).multiplyScalar(0.7), 3), T0 = 0.85; // 先定落点再反算初速，保证落在场内
      m.v.set((to.x - P.x) / T0, 12 * T0 - P.y / T0, (to.z - P.z) / T0); sfx('launch', boss.pos, 0.6, 1.8); boss.kick({ jaw: 6 }); yield* wait(0.22);
    }
    boss.pose(); yield* wait(0.5);
  }
  const miniOff = (m) => { m.mode = 'off'; m.g.visible = false; };
  function pinMini(m) { if (m.mode === 'off') return; m.mode = 'pinned'; m.t = 0; m.g.position.y = 0; sfx('threadTight', m.g.position); sfx('bossSnap', m.g.position, 0.4, 2); FX('sparks', m.g.position, null, 10); }
  function flingMini(m, p) { if (m.mode === 'off') return; const d = V().subVectors(m.g.position, p.pos).setY(0).normalize(); m.mode = 'fling'; m.t = 0; m.v.set(d.x * 15, 9, d.z * 15); sfx('launch', m.g.position, 0.9, 1.5); FX('burst', m.g.position, '#59d0c0', 14); }
  function updateMinis(dt) {
    minis.forEach((m, i) => {
      const act = m.mode === 'chase' || m.mode === 'wind' || m.mode === 'hop'; T.miniN[i].enabled = act; T.miniM[i].enabled = act || m.mode === 'pinned';
      if (m.mode === 'off') return;
      m.t += dt; const g = m.g, P = g.position;
      if (m.mode === 'toss' || m.mode === 'fling') {
        m.v.y -= 24 * dt; P.addScaledVector(m.v, dt); g.rotation.x += dt * (m.mode === 'fling' ? 14 : 0);
        const inside = Math.hypot(P.x, P.z) < st.R;
        if (m.mode === 'toss' && P.y < 0 && inside) { P.y = 0; m.mode = 'chase'; m.t = 0; g.rotation.x = 0; FX('land', P, 0.4); sfx('land', P, 0.7, 1.5); }
        if (m.mode === 'fling' && ((P.y < 0 && inside && m.t > 0.3) || m.t > 1.6)) { FX('poof', P); FX('sparks', P, null, 16); sfx('bossBreak', P, 0.3, 1.8); miniOff(m); }
        if (P.y < -6) miniOff(m); return;
      }
      if (m.mode === 'pinned') { m.jaw.rotation.x = 0; g.rotation.z = Math.sin(m.t * 40) * 0.08; if (m.t > 1.6) { FX('poof', P); sfx('bossBreak', P, 0.3, 2); miniOff(m); } return; }
      const ps = alive(); let p = ps[0]; for (const q of ps) if (flat(q.pos, P) < flat(p.pos, P)) p = q;
      if (!p) return; const d = flat(p.pos, P), want = Math.atan2(p.pos.x - P.x, p.pos.z - P.z);
      if (m.mode === 'chase') {
        m.yaw += clamp(turnTo(m.yaw, want), -4 * dt, 4 * dt); const v = m.t < 0.6 ? 0 : 3.1 / slow();
        P.x += Math.sin(m.yaw) * v * dt; P.z += Math.cos(m.yaw) * v * dt;
        for (const o of minis) if (o !== m && o.mode === 'chase') { const e = flat(o.g.position, P); if (e < 1.2 && e > 0.01) { P.x += (P.x - o.g.position.x) / e * dt * 2; P.z += (P.z - o.g.position.z) / e * dt * 2; } }
        inArena(P, 0.6); P.y = Math.abs(Math.sin(m.t * 14)) * 0.06; m.jaw.rotation.x = -0.35 - Math.abs(Math.sin(m.t * 9)) * 0.35; g.rotation.set(0, m.yaw, Math.sin(m.t * 14) * 0.05);
        if (d < 2.0 && m.t > 0.8) { m.mode = 'wind'; m.t = 0; sfx('gear', P, 0.6, 2); }
      } else if (m.mode === 'wind') { // 蓄力：后仰张嘴
        m.jaw.rotation.x = -1.7; g.rotation.x = -0.35 * Math.min(1, m.t * 5); m.yaw += clamp(turnTo(m.yaw, want), -3 * dt, 3 * dt); g.rotation.y = m.yaw;
        if (m.t > 0.55 * slow()) { m.mode = 'hop'; m.t = 0; m.bit = false; }
      } else { // 扑
        const k = m.t / 0.3; g.rotation.x = 0.2; if (k < 1) { P.x += Math.sin(m.yaw) * 7.5 * dt; P.z += Math.cos(m.yaw) * 7.5 * dt; P.y = Math.sin(k * Math.PI) * 0.7; } else { P.y = 0; m.jaw.rotation.x = 0; g.rotation.x = 0; }
        if (k > 0.6 && !m.bit) { m.bit = true; sfx('bossSnap', P, 0.5, 1.8); for (const q of ps) if (flat(q.pos, P) < 1.05 && q.pos.y < 1) q.hurt(1, P); }
        if (m.t > 1.4) { m.mode = 'chase'; m.t = 0; } inArena(P, 0.5);
      }
    });
  }

  // ---------- 第二阶段：绊线与砝码 ----------
  function tie(i) {
    if (st.line === 2) return;
    sfx('threadTight', stakes[i].top); FX('burst', stakes[i].top, '#ffb060', 12); T.stakes[i].enabled = false;
    if (st.line === 0) { st.line = 1; st.lineFrom = i; st.lineT = 9 * wide(); return; }
    st.line = 2; T.stakes.forEach((t) => (t.enabled = false)); say('bubu', pick(['线拉好了！引他过来！', '绊马索，手工的！']));
  }
  function updateLine(dt) {
    if (!lineThread) return;
    lineThread.visible = st.line > 0; if (!st.line) return;
    if (st.line === 1) {
      st.lineT -= dt; const p = players[0], h = p.avatar?.socket?.('hand')?.getWorldPosition(_w) ?? _w.copy(p.pos).setY(p.pos.y + 0.7);
      lineThread.set(stakes[st.lineFrom].top, h, 0.6);
      if (st.lineT < 0 || !p.alive) { st.line = 0; T.stakes.forEach((t) => (t.enabled = st.canTie)); }
    } else lineThread.set(stakes[0].top, stakes[1].top, 0.15);
  }
  const openStakes = (on) => { st.canTie = on; if (!on) st.line = 0; T.stakes.forEach((t, i) => (t.enabled = on && !(st.line === 1 && st.lineFrom === i) && st.line < 2)); };

  function* landWeight(w, x, z, from) {
    w.mode = 'fly'; w.g.visible = true; const a = from ?? V(x, 24, z), t0 = from ? 0.7 : 1.3, m = from ? null : mark(x, z, 1.3);
    try {
      for (let t = 0; t < t0;) { t += yield; const k = Math.min(1, t / t0); if (m) m.p = k; w.g.position.set(lerp(a.x, x, k), from ? lerp(a.y, 0, k) + Math.sin(k * Math.PI) * 2.5 : a.y * (1 - k * k), lerp(a.z, z, k)); w.g.rotation.x = from ? (1 - k) * 9 : 0; }
      w.g.position.set(x, 0, z); w.g.rotation.set(0, 0, 0); sfx('bossStomp', w.g.position, 0.6, 1.5); FX('land', w.g.position, 0.8); game.shake(0.25, w.g.position);
      if (m) for (const q of alive()) if (Math.hypot(q.pos.x - x, q.pos.z - z) < 1.3 && q.pos.y < 1.5) q.hurt(1, V(x + 0.1, 0, z));
      w.mode = 'idle';
    } finally { m?.off(); if (w.mode === 'fly') { w.mode = 'idle'; w.g.position.set(x, 0, z); w.g.rotation.set(0, 0, 0); } }
  }
  function* throwWeight(w) {
    if (w.mode !== 'idle' || !st.down) return;
    w.mode = 'fly'; const a = w.g.position.clone(); sfx('launch', a, 1, 0.8); FX('burst', a, '#59d0c0', 16);
    const b = V();
    for (let t = 0; t < 0.5;) { t += yield; const k = Math.min(1, t / 0.5); boss.worldOf(boss.nodes.chest, 0, 0.6, -0.2, b); w.g.position.lerpVectors(a, b, k); w.g.position.y += Math.sin(k * Math.PI) * 5; w.g.rotation.x = k * 12; }
    sfx('clang', b, 1, 0.7);
    if (st.down) { st.downHits++; damage(1 / 15, true); bark(pick(['重火力？！他们有重火力！', '谁批准你们用砝码的！', '唔！两百克！']), 1.7, 1.2); }
    const an = rnd(0, 6.28), r = rnd(4.5, 7.5); yield* landWeight(w, Math.cos(an) * r, Math.sin(an) * r, b.clone());
  }
  function* fetchWeights() { const spots = [[-3.4, 4.6], [3.6, -4.4]]; for (let i = 0; i < 2; i++) if (weights[i].mode === 'off') { run(landWeight(weights[i], ...spots[i])); yield* wait(0.5); } }

  function* charge() {
    setState('charge-prep'); const side = boss.pos.z >= 0 ? 1 : -1, sx = 0, sz = side * 8.2;
    for (let t = 0; t < 3 && Math.hypot(boss.pos.x - sx, boss.pos.z - sz) > 0.7;) { const dt = yield; t += dt; drive(dt, sx, sz, 6.5, 5); }
    halt(); bark(pick(['全军——冲锋！', '骑兵！冲——锋！']), 2);
    const pt = V(0, 0, -side * 20), len = 14, m = mark(0, side * 1.0, 2.2, { rect: 1, len, yaw: side > 0 ? 0 : Math.PI });
    try {
      boss.pose({ chestY: 3.6, headY: 4.4, headZ: 2.6, headPitch: 0.25, rearY: 3.7, brow: 0.6, jaw: 0.5 }, 90, 0.6);
      for (let t = 0, d = 1.25 * slow(); t < d;) { const dt = yield; t += dt; m.p = t / d; boss.yaw += clamp(turnTo(boss.yaw, Math.atan2(pt.x - boss.pos.x, pt.z - boss.pos.z)), -5 * dt, 5 * dt); if (Math.sin(t * 16) > 0.9) FX('dust', boss.legs[2].pos, 1); boss.legLift(0, Math.sin(t * 9) > 0 ? [-2.2, 1, 2.4] : null); }
      boss.legLift(0, null); setState('charge'); sfx('bossRoar', boss.pos, 0.9, 1.1); boss.T.jaw = 1;
      let v = 4; const hit = new Set(); let tripped = false;
      for (let t = 0; t < 2.4;) {
        const dt = yield; t += dt; v = Math.min(13.5, v + 30 * dt); boss.vel.set(0, 0, -side * v); boss.pos.z += boss.vel.z * dt; boss.pos.x *= 1 - dt * 2;
        for (const q of alive()) if (!hit.has(q) && flat(q.pos, V(boss.pos.x, 0, boss.pos.z - side * 2)) < 2.4 && q.pos.y < 3) { hit.add(q); q.hurt(1, boss.pos); }
        if (st.line === 2 && boss.pos.z * side < 2.1) { tripped = true; break; }
        if (boss.pos.z * side < -8) break;
      }
      if (!tripped) { halt(); boss.pose(); yield* wait(0.6); return false; }
    } finally { m.off(); boss.legLift(0, null); }
    // 绊倒：脸着地滑出去
    setState('trip'); st.line = 0; openStakes(false); sfx('threadTight', stakes[0].top, 1, 0.6); sfx('swing', boss.pos, 1, 0.5); game.slowmo?.(0.35, 0.5);
    boss.splay = 1; boss.pose({ chestY: 1.5, rearY: 2.4, headY: 1.2, headZ: 3.2, headPitch: 0.1, jaw: 0.25, brow: -0.3, chestPitch: 0.25 }, 160, 0.55);
    const z0 = boss.pos.z; for (let t = 0; t < 0.6;) { const dt = yield; t += dt; const k = Math.min(1, t / 0.6); boss.pos.z = z0 - side * 4.6 * (1 - (1 - k) ** 2); boss.vel.multiplyScalar(1 - dt * 4); if (Math.random() < 0.5) FX('dust', V(boss.pos.x + rnd(-2, 2), 0, boss.pos.z), 1); }
    halt(); sfx('bossStomp', boss.pos); game.shake(0.9, boss.pos); FX('land', boss.pos, 1); boss.T.rearY = 1.4; bark(pick(['谁在地上拉的线？！', '军纪呢？！军纪！', '本将军……自愿卧倒。']), 2.2);
    return true;
  }
  function* downWindow() {
    setState('window-2'); st.down = true; st.downHits = 0; let left = 6.5 * wide(), told = 0;
    try {
      while (left > 0 && st.downHits < 2) {
        const dt = yield, held = players[0].active === T.leg; left -= dt * (held ? 0.4 : 1); boss.shakeAmt = left < 1.8 ? 0.08 : held ? 0.05 : 0.02;
        T.leg.enabled = true; weights.forEach((w, i) => (T.weights[i].enabled = w.mode === 'idle'));
        if (!told && left < 5.4 * wide()) { told = 1; if (!st.taught2) { st.taught2 = 1; say('tietie', '砝码。质量乘以加速度，等于他疼。'); } }
        if (held && lineThread) { lineThread.visible = true; }
      }
      yield* wait(0.5);
    } finally { st.down = false; T.leg.enabled = false; T.weights.forEach((t) => (t.enabled = false)); boss.shakeAmt = 0; boss.splay = 0; }
    boss.pose({}, 60, 0.45); sfx('bossRoar', boss.pos, 0.7, 1); yield* shove(); yield* wait(0.7);
  }
  function* shove() { // 起身时把贴身的人推开，不掉血
    FX('shockwave', V(boss.pos.x, 0.2, boss.pos.z), 4, '#ffd0a0');
    for (const p of alive()) { const d = flat(p.pos, boss.pos); if (d < 4.6 && p.pos.y < 3) { const a = Math.atan2(p.pos.x - boss.pos.x, p.pos.z - boss.pos.z), out = Math.hypot(p.pos.x, p.pos.z) > st.R - 4 ? -1 : 1; p.launch([Math.sin(a) * 5 * out, 6, Math.cos(a) * 5 * out]); } }
    yield;
  }

  // ---------- 第一阶段的伤害窗口 ----------
  function* stuckWindow() {
    setState('window-1'); st.winHits = 0; st.armor = 0; let left = 8 * wide(), grace = 0;
    boss.pose({ chestY: 3.9, chestZ: 0.9, headY: 1.75, headZ: 2.9, headPitch: 0.46, jaw: 0.02, chestPitch: -0.22, brow: -0.35, rearY: 3.0 }, 90, 0.6);
    bark(pick(['唔……木板投敌了！', '松口！这是命令！', '本将军没有卡住！本将军在休整！']), 2.2, 1.2);
    try {
      while (left > 0 && st.winHits < 3) {
        const dt = yield, held = players[1].active === T.armor; left -= dt; grace = held ? 0.4 : grace - dt;
        T.armor.enabled = true; st.armor = clamp(st.armor + (grace > 0 ? dt * 1.8 : -dt * 3), 0, 1); boss.T.plate = st.armor;
        T.heart.enabled = st.armor > 0.65; boss.T.headRoll = Math.sin(game.time * 13) * 0.12; boss.T.rearY = 3.0 + Math.sin(game.time * 9) * 0.25;
        if (held && Math.random() < 0.15) FX('sparks', boss.worldOf(boss.plate, 0, 0, 0, V()), null, 3);
        if (left < 1.4) boss.shakeAmt = 0.09;
      }
      yield* wait(0.45);
    } finally { T.armor.enabled = T.heart.enabled = false; st.armor = 0; boss.shakeAmt = 0; }
    boss.pose({ headY: 7.2, headPitch: -0.4, jaw: 0.9, chestY: 5 }, 150, 0.4); sfx('bossRoar', boss.pos, 0.9); FX('dust', boss.pos, 2); game.shake(0.4, boss.pos); yield* shove(); yield* wait(0.8); boss.pose(); yield* wait(0.3);
  }

  // ---------- 第三阶段 ----------
  function* goCenter() { if (Math.hypot(boss.pos.x, boss.pos.z) > 1.6) yield* leap(() => V(0, 0, 0), { r: 3, wave: false }); }
  function* whip(turns = 2, dir = 1) {
    yield* goCenter(); setState('whip');
    const W = boss.whip, tel = 1.35 * slow(), L = boss.whipLen; let a = boss.yaw; const c = mark(0, 0, L, { color: [2.2, 0.5, 0.12] });
    let hum = null;
    try {
      boss.pose({ chestY: 3.2, headY: 4.4, headZ: 1.8, rearY: 2.6, jaw: 0.6, brow: 0.6 }, 90, 0.6); W.visible = true; sfx('gear', boss.pos, 1, 0.6); bark(pick(['全体——扫地！', '钢丝鞭！一鞭一个！']), 1.8);
      for (let t = 0; t < tel;) { t += yield; const k = Math.min(1, t / tel); c.p = k; c.a = 0.6; W.scale.set(1, 1, 0.1 + 0.9 * ease(k)); W.position.set(boss.pos.x, 0, boss.pos.z); W.rotation.y = a - dir * 0.6 * ease(k); }
      a -= dir * 0.6; hum = audio.loop?.('wind', { pos: boss.pos }); c.a = 0.22; c.p = 0;
      let gone = 0, w = 0; const hit = new Map(), max = 2.15 / slow();
      while (gone < turns * Math.PI * 2) {
        const dt = yield; w = Math.min(max, w + dt * 3); const da = w * dt; gone += da; const prev = a; a += dir * da; W.rotation.y = a; boss.yaw = a; boss.T.headYaw = dir * 0.3; hum?.volume?.(0.8);
        const tip = V(Math.sin(a) * L, 0.3, Math.cos(a) * L); if (Math.random() < 0.6) FX('sparks', tip, null, 2);
        for (const p of alive()) {
          const x = p.pos.x - boss.pos.x, z = p.pos.z - boss.pos.z, r = Math.hypot(x, z); if (r < 1.2 || r > L + 0.4 || p.pos.y > 0.72 || p.pos.y < -0.5) continue;
          const pa = Math.atan2(x, z), rel = turnTo(prev, pa) * dir, wd = 0.34 / r; if (rel > -wd && rel < da + wd && (hit.get(p) ?? -9) < game.time - 1) { hit.set(p, game.time); p.hurt(1, V(p.pos.x - Math.cos(a) * dir, 0, p.pos.z + Math.sin(a) * dir)); }
        }
      }
      for (let t = 0; t < 0.4;) { t += yield; W.scale.z = Math.max(0.05, 1 - t * 2.5); a += dir * w * 0.016 * (1 - t); W.rotation.y = a; }
    } finally { W.visible = false; c.off(); hum?.stop?.(); }
    boss.pose({ headRoll: 0.25, headY: 5.4 }, 50, 0.3); yield* wait(0.9); // 转晕了
  }

  function* chase(hitsMax) { // 追一个，另一个才够得着背后的发条
    let hits = 0, prey = target();
    for (let round = 0; round < 2 && hits < hitsMax; round++) {
      if (!prey.alive) prey = alive()[0] ?? prey;
      const other = players[1 - prey.id]; setState(`chase-${prey.kind}`); st.back = 0; st.prey = prey;
      bark(prey.id ? '你！铁皮的！别跑！' : '你！带尾巴的！站住！', 2, 1.1); game.objective(prey.id ? '他追铁铁！布布：飞针卡住背后的发条' : '他追布布！铁铁：按住磁力拽背后的发条');
      const tg = other.id ? T.keyM : T.keyN, m = mark(prey.pos.x, prey.pos.z, 1.1, { color: [2.8, 0.2, 0.1] }); let snap = 0, cd = 0.8, ok = false;
      boss.keySpeed = 7; boss.pose({ chestY: 4.0, headY: 5.0, headZ: 2.7, jaw: 0.7, brow: 0.55 }, 90, 0.6);
      try {
        for (let t = 0; t < 9 * wide();) {
          const dt = yield; t += dt; cd -= dt; if (!prey.alive) break;
          m.at(prey.pos.x, prey.pos.z); m.p = 0.3 + 0.3 * Math.sin(t * 8); tg.enabled = other.alive && t > 1.5; // 等他真的追起来，背后才露出来
          const d = flat(prey.pos, boss.pos); drive(dt, prey.pos.x, prey.pos.z, snap > 0 ? 1 : 5.1 / slow(), 3.0 / slow());
          if (snap > 0) { snap -= dt; if (snap <= 0) { boss.T.jaw = 0.05; boss.T.headY = 2.2; boss.stiff = 260; const h = V(boss.pos.x + Math.sin(boss.yaw) * 4.2, 0, boss.pos.z + Math.cos(boss.yaw) * 4.2); sfx('bossSnap', h); game.shake(0.3, h); if (prey.alive && flat(prey.pos, h) < 1.7 && prey.pos.y < 2) prey.hurt(1, boss.pos); cd = 1.5; run((function* () { yield* wait(0.35); if (st.state.startsWith('chase')) boss.pose({ chestY: 4.0, headY: 5.0, headZ: 2.7, jaw: 0.7, brow: 0.55 }, 90, 0.6); })()); } }
          else if (d < 5.2 && cd <= 0) { snap = 0.5 * slow(); boss.T.jaw = 1.25; boss.T.headY = 6; boss.T.headPitch = -0.2; sfx('gear', boss.pos, 0.9, 1.4); }
          if (st.back >= 1) { ok = true; break; }
        }
      } finally { tg.enabled = false; m.off(); boss.keySpeed = 1.2; }
      if (!ok) { bark('哼！跑得倒是整齐！', 1.6); break; }
      hits++; halt(); setState('stagger'); damage(st.per3, true); bark(pick(['背后偷袭！算什么好汉！', '发条！我的发条！', '两面夹击？那是我的战术！']), 1.8, 1.3);
      boss.pose({ chestY: 3.3, headY: 4.2, headRoll: 0.4, jaw: 0.6, rearY: 2.4, brow: -0.3 }, 60, 0.35); FX('smoke', boss.worldOf(boss.nodes.rear, 0, 0.5, -1.4, V())); yield* wait(1.5); prey = other;
    }
    boss.pose(); yield* wait(0.4);
  }

  function* finale() {
    st.hp = 0.02; bar(); game.objective('“飞针”“磁力”一起按，把他的嘴合上！');
    for (;;) {
      yield* goCenter(); setState('final'); halt(); st.finA = st.finB = null; // null = 这一轮还没按过
      boss.splay = 0.6; boss.pose({ chestY: 2.6, rearY: 1.9, headY: 3.0, headZ: 2.4, headPitch: -0.12, jaw: 1.35, brow: 0.6 }, 80, 0.5); sfx('bossRoar', boss.pos, 1, 0.8); bark('本将军……还有……最后一口！', 2.6); boss.shakeAmt = 0.07;
      let ok = false;
      try {
        for (let t = 0; t < 13 * wide();) {
          t += yield; T.finN.enabled = T.finM.enabled = true;
          const a = players[0].active === T.finN, b = players[1].active === T.finM, pull = (a ? 1 : 0) + (b ? 1 : 0);
          boss.T.jaw = 1.35 - pull * 0.28 + Math.sin(t * 5) * 0.05; if (pull === 1 && !st.finHint && (st.finHint = game.time)) game.objective('一个人不够，“飞针”“磁力”一起按！');
          const near = 1.1 * wide(); if ((a && b) || (st.finA !== null && st.finB !== null && Math.abs(st.finA - st.finB) < near)) { ok = true; break; }
        }
      } finally { T.finN.enabled = T.finM.enabled = false; boss.shakeAmt = 0; }
      if (ok) return;
      boss.splay = 0; boss.pose({ jaw: 0.05, headY: 4 }, 240); sfx('bossSnap', boss.pos); bark('哈！没胆量！', 1.6); yield* wait(0.5); yield* whip(1, Math.random() < 0.5 ? 1 : -1);
    }
  }

  // ---------- 开场与各阶段 ----------
  const L = (...a) => a; // [谁, 说什么]
  const rel = (x, y, z) => { const c = Math.cos(boss.yaw), s = Math.sin(boss.yaw); return [boss.pos.x + x * c + z * s, y, boss.pos.z - x * s + z * c]; }; // 以将军正面为准的机位
  function* intro1() {
    boss.eye = 0; boss.sway = 0.15; boss.pose({ chestY: 1.6, rearY: 1.5, headY: 1.7, headZ: 2.4, headPitch: 0.25, jaw: 0, brow: 0 }); boss.splay = 0.8; Object.assign(boss.P, boss.T); boss.snapFeet();
    const wake = () => { boss.eye = 2.5; boss.sway = 1; boss.splay = 0; boss.pose({ jaw: 0.9, headY: 6.8, headPitch: -0.2 }, 45, 0.45); sfx('bossRoar', boss.pos); game.shake(0.5); FX('dust', boss.pos, 3); audio.intensity?.(0.5); };
    yield* cine([
      { from: [9, 8, 15], to: [4, 6.5, 12], look: [0, 6, -14], lookTo: [0, 7.5, -14], time: 4.2, say: L('clock', '八音盒就吊在上面。看守……也在。') },
      { from: [3.5, 1.4, 4.5], to: [2.8, 1.6, 5], look: [0, 1.6, -4], time: 3, say: L('bubu', '就这？一堆废铁。') },
      { from: [-4.6, 1.0, 5.4], to: [-5.2, 1.3, 7.4], look: [0, 2.6, -4], lookTo: [0, 5.2, -3.6], time: 2.8, onStart: wake },
      { from: [3.8, 6.0, 7.6], to: [2.6, 6.4, 6.2], look: [0, 6.7, -2], time: 3, onStart: () => { boss.pose({ jaw: 0.35, headY: 6.3, headPitch: 0.05, brow: 0.5 }, 60, 0.5); bark('站住！熄灯号早吹过了！', 2.8); } },
      { from: [-2.6, 2.4, 3.2], to: [-2.2, 2.0, 3.6], look: [0, 0.9, 7.6], time: 3, say: [L('tietie', '从结构上讲，他是个捕鼠夹。'), L('bubu', '从脸上讲，他是个麻烦。')] },
      { from: [-0.6, 3.0, 9.4], to: [-0.3, 3.4, 6.8], look: [0, 5.6, -3], time: 2.6, onStart: () => { bark('两只老鼠！拿下！', 2.4); boss.pose({ jaw: 0.85, headY: 6.4, headPitch: 0.1, brow: 0.6 }, 80, 0.5); } },
    ]);
    boss.eye = 1.5; boss.sway = 1; boss.splay = 0; boss.pose(); say('bubu', '我是狐狸！'); yield* wait(0.8);
  }
  function* phase1(skip) {
    st.hp = 1; st.hits = 0; bar(); if (!skip) yield* intro1();
    audio.intensity?.(0.55); game.objective('引他扑空，夹子会卡在木板里');
    for (let c = 0; st.hits < 8; c++) {
      const p = target(); yield* stalk(p, 7.5, 2.6);
      if (c > 0) yield* stomp(st.hits >= 3 && st.ease < 2 ? 2 : 1);
      for (let i = 0; i < 2; i++) { const q = target(); yield* stalk(q, 8, 1.2); const hit = yield* bite(q); if (!hit) break; boss.pose({ headPitch: -0.3, jaw: 0.6 }, 90, 0.4); bark(pick(['哈！夹得好！', '正中靶心！']), 1.4); yield* wait(1.0); }
      game.objective('铁铁：按住磁力掀胸甲；布布：飞针刺心脏');
      yield* stuckWindow(); game.objective('引他扑空，夹子会卡在木板里');
    }
    startPhase(2);
  }

  function* phase2(skip) {
    st.hp = 2 / 3; st.hits = 0; bar(); setState('intro-2');
    if (!skip) {
      boss.pose({ chestY: 3, rearY: 2.2, headY: 4 }, 60, 0.4);
      yield* cine([
        { from: rel(6, 2.6, 11), to: rel(4.8, 3.2, 9.4), look: rel(0, 5, 1.5), time: 2.8, onStart: () => { bark('弹簧腿——预热！', 2.4); boss.pose({ chestY: 5.2, headY: 7, jaw: 1 }, 40, 0.18); sfx('bossRoar', boss.pos); } },
        { from: [9, 6, 9], to: [7.5, 5, 8], look: [0, 0.5, 0], time: 2.8, onStart: () => raise(true), say: L('tietie', '两根桩。一根线。你懂我意思。') },
      ]);
    }
    raise(true); boss.pose(); audio.intensity?.(0.75); run(fetchWeights()); openStakes(true); game.objective('布布：用飞针连起两根桩子，绊倒他');
    if (!skip) say('bubu', '懂。绊他一跤。');
    for (let c = 0; st.hits < 5; c++) {
      const seq = c === 0 ? ['leap', 'nails'] : c % 2 ? ['minis', 'leap', 'nails'] : ['leap', 'leap', 'nails'];
      for (const a of seq) {
        if (st.line === 2) break;
        if (a === 'leap') yield* leap(((p) => () => p.pos)(target())); else if (a === 'nails') yield* nailRain(st.ease ? 2 : 3); else yield* summon(3 + (st.ease ? 0 : c > 1 ? 1 : 0));
        yield* wait(0.35);
      }
      if (st.line === 2 && (yield* charge())) {
        game.objective('铁铁：磁力弹射砝码；布布：按住飞针拉紧线'); yield* downWindow();
        if (st.hits >= 5) break; game.objective('布布：用飞针连起两根桩子，绊倒他'); run((function* () { yield* wait(3.5); openStakes(true); })());
      }
    }
    startPhase(3);
  }
  function raise(on) { stakes.forEach((s) => (s.want = on ? 0 : -3.6)); covers.forEach((c) => (c.want = on ? 0 : -2.4)); if (on) sfx('gear', V(), 0.8, 0.9); }

  function collapse(instant) {
    if (st.R === R2) return; st.R = R2; boss.arenaR = R2; set.collapse(instant); covers.forEach((c) => (c.want = -9)); stakes.forEach((s) => (s.want = -3.6));
    if (!instant) { sfx('explosion', V(), 0.8, 0.7); sfx('bossBreak', V(), 1, 0.6); game.shake(1); }
  }
  function* phase3(skip) {
    st.hp = 1 / 3; st.hits = 0; st.per3 = (1 / 3 - 0.02) / 4; bar(); setState('intro-3'); game.stage.setMood(RAGE, 2);
    const inside = () => players.forEach((p) => { if (Math.hypot(p.pos.x, p.pos.z) > R2 - 1.5 && p.alive) p.teleport(game.spawnPoint(p.id)); });
    if (!skip) {
      yield* cine([
        { from: rel(-3.6, 4.6, 11), to: rel(-2.2, 5.2, 9), look: rel(0, 5.8, 2), time: 2.8, onStart: () => { boss.rage = 1; boss.eye = 3; bark('撤退？我的字典里没有撤退！', 2.6); boss.pose({ jaw: 0.8, headY: 6.8, brow: 0.7 }, 60, 0.4); sfx('bossRoar', boss.pos); } },
        { from: [12, 8, 13], to: [14, 10, 15], look: [0, 0, 0], time: 3.4, onStart: () => { inside(); boss.pose({ chestY: 3, headY: 4 }, 260, 0.5); collapse(false); run((function* () { yield* wait(1.3); bark('……我根本没有字典！', 1.9); })()); } },
      ]);
    }
    inside(); collapse(skip); boss.rage = 1; boss.eye = 2; boss.pose(); audio.intensity?.(1);
    if (!skip) say('tietie', '边上塌了。往中间站。');
    for (let c = 0; st.hits < 4; c++) {
      game.objective('跳过钢丝鞭'); yield* whip(st.ease ? 1.5 : 2, c % 2 ? -1 : 1);
      if (c > 0) { yield* stalk(target(), 6, 1.2, 4.5); yield* stomp(2); }
      game.objective('他追一个，另一个动他背后的发条'); yield* chase(4 - st.hits);
    }
    yield* finale(); startPhase('ending', { keep: true });
  }

  // ---------- 结局 ----------
  let windP = 0, lastWho = -1, windT = 0, windSpin = 0;
  function windTap(i) { windP += lastWho !== i ? 0.05 : 0.022; lastWho = i; windSpin = 1; players[i].pose('wind'); sfx('tick', box.keyPos(V()), 1, 0.8 + windP * 0.6); }
  function windHold(i, dt) { windP += dt * (players[0].active === T.windN && players[1].active === T.windM ? 0.055 : 0.03); windSpin = Math.max(windSpin, 0.7); }
  function* ending() {
    st.finished = false; setState('clamp'); ui.bossBar?.({ name: NAME, hp: 0, phase: 3 }); audio.intensity?.(0.2); boss.pose({ chestY: 2.6, rearY: 1.9, headY: 2.6, headZ: 2.4, headPitch: 0, jaw: 0, brow: -0.4 }, 420, 0.9);
    const c = () => boss.worldOf(boss.nodes.head, 0, 0, 2, V());
    game.slowmo?.(0.22, 1.5); sfx('bossSnap', boss.pos, 1, 0.7); sfx('magnetOn', boss.pos); FX('shockwave', c(), 9, '#fff0c0'); FX('burst', c(), '#ffe0a0', 40); game.shake(1);
    st.over = true; game.respawnTime = 1.6;
    const boom = () => { if (!boss.alive) return; sfx('explosion', boss.pos); sfx('bossBreak', boss.pos); FX('shockwave', V(boss.pos.x, 0.5, boss.pos.z), 12, '#ffb060'); FX('burst', V(boss.pos.x, 3, boss.pos.z), '#ffc070', 60); FX('sparks', V(boss.pos.x, 3, boss.pos.z), null, 60); FX('smoke', V(boss.pos.x, 2, boss.pos.z)); boss.rage = 0; boss.eye = 0.7; boss.shatter(); game.shake(1); };
    if (!game.fastCut) yield* wait(0.2);
    yield* cine([
      { from: rel(8, 3.6, 10), to: rel(6.6, 3.2, 9), look: rel(0, 2.4, 1), time: 2.2, onStart: () => run((function* () { yield* wait(0.55); boom(); game.slowmo?.(0.25, 1.4); })()) },
      { from: rel(3.6, 2.0, 12), to: rel(2.4, 2.2, 10.4), look: rel(0, 1.4, 3.2), time: 3.2, onStart: () => { run((function* () { yield* wait(0.4); bark('唔唔唔！（本将军……暂时休整。）', 3); boss.eye = 1.6; yield* wait(2.6); boss.eye = 0.25; })()); } },
      { from: [1.3, 1.7, 2.6], to: [0.7, 1.6, 3.2], look: [0, 1, 7.4], time: 2.6, onStart: () => { gather(); boss.tidy(-6.0, -6.6, 0.8); }, say: [L('bubu', '他把自己夹住了。'), L('tietie', '设计如此。他一直是个好夹子。')] },
    ]);
    boom(); ui.bossBar?.(null); gather(); boss.tidy(-6.0, -6.6, 0.8); st.focus = V(0, 1, -5.5); setState('descend'); audio.music?.('ending'); audio.intensity?.(0.05); game.stage.setMood({ ...NIGHT, hemi: [0x9fb0cc, 0x4a3422, 0.95] }, 3);
    boss.eye = 0; const down = run(box.descend()); void down;
    if (!game.fastCut) yield* cine([{ from: [5, 3, 6], to: [4, 2.6, 4], look: [0, 8, -12], lookTo: [0, 1.6, -5.5], time: 4.6, say: L('clock', '……还愣着？上弦。') }]);
    yield* wait(game.fastCut ? 5 : 0.3); box.land();
    // 上弦：交替按或一起按住都行
    setState('wind'); T.windN.enabled = T.windM.enabled = true; let stage = -1, idle = 0, said = 0;
    while (windP < 1) {
      const dt = yield; windT += dt; windSpin = Math.max(0, windSpin - dt * 2.2); box.turn(dt * (windSpin * 5)); idle = windSpin > 0 ? 0 : idle + dt;
      players.forEach((p, i) => { if (p.active !== (i ? T.windM : T.windN) && windSpin <= 0) p.pose(null); });
      const s = Math.floor(windP * 5); if (s !== stage) { stage = s; audio.intensity?.(0.05 + windP * 0.75); if (s > 0) sfx('musicbox', box.pos, 0.6 + windP * 0.4, 1); box.wake(windP); set.eyes(windP * 0.25); game.objective(`轮流按“飞针”“磁力”上弦  ${'●'.repeat(clamp(s, 0, 5))}${'○'.repeat(clamp(5 - s, 0, 5))}`); if (s === 2 && !said) { said = 1; say('bubu', '你转太慢了。'); say('tietie', '你转太快了。'); } }
      if (idle > 9) { idle = 0; say('tietie', '靠近八音盒，按“飞针”“磁力”。你一下，我一下。'); }
    }
    T.windN.enabled = T.windM.enabled = false; setState('dawn'); game.objective(''); box.play(); audio.intensity?.(1); FX('confetti', V(0, 4, -5)); players.forEach((p) => p.pose('celebrate'));
    game.stage.setMood(DAWN, 7); set.dawn(7); yield* wait(1.2);
    const sit = () => players.forEach((p, i) => { p.teleport([i ? 3.1 : 1.25, set.sillY, set.sillZ]); p.yaw = Math.PI; p.pose('sit'); });
    const steps = () => run((function* () { audio.intensity?.(0.1); for (let i = 0; i < 6; i++) { sfx('step_wood', V(6, -4, -10), 0.5 + i * 0.12, 0.5); yield* wait(0.62); } sfx('door', V(10, 0, 0), 1, 0.8); })());
    const freeze = () => { // 坐着僵住：停掉角色动画，换章（finished 归零）时自动还原
      if (st.frozen) return; st.frozen = true; sfx('tick', V(), 1, 0.7); set.eyes(0);
      players.forEach(({ avatar: a }) => { const live = a.update; let ended = false; a.update = (...x) => { if (game.finished) ended = true; else if (ended) { a.update = live; live.apply(a, x); } }; });
    };
    yield* cine([
      { from: [2.6, 3.4, -0.6], to: [-1.8, 3.2, -0.9], look: [0, 2.7, -5.6], time: 4.6 },
      { from: [-10, 5.5, 1], to: [-13, 6, -1], look: [-23, 6, -6], time: 3.2, onStart: () => { set.eyes(1); sfx('checkpoint', V(-20, 5, 0), 0.8); } },
      { from: [12, 5.5, 3], to: [14, 6, 1], look: [23, 6.4, -4], time: 2.8, onStart: () => sfx('checkpoint', V(20, 5, 0), 0.8, 1.2) },
      { from: [1.4, 4.8, -12.5], to: [2.1, 3.9, -17], look: [2.2, 3.5, -26], time: 4.2, onStart: sit, say: L('clock', '吵了一夜，就为了拧一把钥匙。……拧得还行。') },
      { from: [4.4, 2.9, -29.8], to: [3.9, 2.8, -30.0], look: [2.1, 2.1, -24], fov: 34, time: 5, onStart: sit, say: [L('tietie', '你刚才等了我半拍。'), L('bubu', '……风大，没听清。'), L('tietie', '屋里没有风。')] },
      { from: [1.0, 2.6, -29.0], to: [1.3, 2.5, -28.7], look: [1.9, 2.0, -24], fov: 32, time: 4, say: [L('bubu', '下次你走前面。'), L('tietie', '你是说，还有下次。')] },
      { from: [2.3, 3.6, -16.4], to: [2.2, 3.4, -17.2], look: [2.2, 3.9, -26], time: 4, onStart: steps, say: [L('clock', '嘘。他上楼了。')] },
      { from: [2.2, 2.8, -18.6], to: [2.2, 2.8, -19], look: [2.2, 2.7, -26], fov: 34, time: 2.6, onStart: freeze },
    ]);
    sit(); freeze(); setState('done'); st.finished = true; barkT = 0; game.finishChapter(); for (;;) yield;
  }
  const gather = () => players.forEach((p) => { if (!p.alive) p.reset(game.spawnPoint(p.id)); else if (flat(p.pos, game.spawnPoint(p.id)) > 3) p.teleport(game.spawnPoint(p.id)); p.yaw = Math.PI; });

  // ---------- 切换阶段（开场、重来、调试都走这里） ----------
  function clean() {
    for (const g of tasks) g.return?.(); tasks = []; brain?.return?.(); brain = null; off();
    markers.forEach((m) => (m.visible = false)); ringPool.forEach((m) => (m.visible = false)); minis.forEach(miniOff);
    nails.forEach((n) => { n.busy = false; setNail(n.i, 0, -50, 0); });
    Object.assign(st, { line: 0, canTie: false, down: false, armor: 0, winHits: 0, back: 0, prey: null, focus: null }); if (lineThread) lineThread.visible = false;
    boss.shakeAmt = 0; boss.splay = 0; boss.pos.y = 0; boss.whip.visible = false; barkT = 0;
  }
  const GEN = { 1: phase1, 2: phase2, 3: phase3, final: phase3, ending };
  function startPhase(n, { skipIntro = false, keep = false, respawn = false } = {}) { next = { n, skipIntro, keep, respawn }; }
  let next = null;
  function enter({ n, skipIntro, keep, respawn }) {
    clean(); st.over = n === 'ending'; const num = typeof n === 'number' ? n : 3; if (num !== st.phase && !respawn) st.fails = 0; st.phase = num; setState('start');
    if (respawn || !boss.alive) { boss.reset(0, -5, 0); }
    if (num < 2) raise(false); if (num === 2) raise(true); if (num !== 2) weights.forEach((w) => { w.mode = 'off'; w.g.visible = false; });
    boss.rage = num === 3 && n !== 'ending' ? 1 : 0;
    if (respawn) { players.forEach((p) => p.reset(game.spawnPoint(p.id))); players.forEach((p) => (p.snapCamera = true)); }
    if (n === 'final') { collapse(true); brain = (function* () { yield* finale(); startPhase('ending', { keep: true }); })(); st.hits = 4; st.per3 = 0.07; }
    else { if (n === 'ending') collapse(true); brain = GEN[n](skipIntro); }
    void keep; brain.next(0);
  }

  let wiping = 0;
  game.on('wipe', () => {
    if (st.over || wiping > 0) return; // 结局里掉下去只是各自复活
    wiping = 1.3; setState('wipe'); st.fails++; if (st.fails >= 2) st.ease = Math.min(2, st.ease + 1);
    if (st.fails === 1) say('clock', '再来。离天亮还有一会儿。');
  });

  // ---------- 每帧 ----------
  boss.onStep = (p, sp) => { sfx('bossStomp', p, 0.16 + Math.min(0.25, sp * 0.03), 1.6); FX('dust', p, 0.5); game.shake(0.05 + sp * 0.008, p); };
  boss.onBit = (p) => { if (Math.random() < 0.5) sfx('clang', p, 0.4, rnd(0.7, 1.4)); FX('dust', p, 0.8); };
  const hints = players.map((p) => game.cameraHint({ pos: [p.pos.x, p.pos.y, p.pos.z], radius: 60, yaw: Math.PI, pitch: 0.27, dist: 10.5 }));
  const rise = (o, dt, hy) => { if (Math.abs(o.want - o.y) < 0.002) return; o.y += clamp(o.want - o.y, -7 * dt, 4.5 * dt); o.g.position.y = o.y; o.g.visible = o.y > (o.low ?? -99) + 0.02; o.col.setPose([o.x, o.y + hy, o.z]); if (Math.random() < 0.3) FX('dust', V(o.x + rnd(-1, 1), 0, o.z + rnd(-1, 1)), 0.4); };

  game.add({
    update(dt, t) {
      if (dt <= 0) return;
      if (st.finished) { barkEl.remove(); players.forEach((p) => p.lock(true)); set.update(dt, t); box.update(dt, t); return; } // 过关后只剩八音盒在转
      if (wiping > 0 && (wiping -= dt) <= 0) startPhase(st.phase, { skipIntro: true, respawn: true });
      if (next) { const n = next; next = null; enter(n); }
      if (brain && step(brain, dt)) { const crashed = !next; brain = null; if (crashed && !st.finished) startPhase(st.phase, { skipIntro: true, respawn: true }); }
      const list = tasks; tasks = []; const keep = list.filter((g) => !step(g, dt)); tasks = next ? [...keep, ...tasks] : keep.concat(tasks);
      boss.update(dt); updateMinis(dt); drawMinis(); updateLine(dt); set.update(dt, t); box.update(dt, t);
      stakes.forEach((s) => rise(s, dt, 1.3)); covers.forEach((c) => rise(c, dt, 0.65));
      nailMesh.visible = nails.some((n) => n.busy);
      markers.forEach((m) => { if (m.visible) m.material.uniforms.uT.value = t; });
      if (barkT > 0) { barkT -= dt; } else if (barkEl.style.opacity !== '0') { barkEl.style.opacity = 0; barkEl.style.transform = 'translate(-50%,-14px) rotate(-1deg)'; }
      if (st.frozen) players.forEach((p) => { p.lock(true); });
      // 身体不让人穿过去；镜头始终对着将军
      const f = st.focus ?? boss.pos;
      players.forEach((p, i) => {
        if (boss.alive && p.alive && boss.pos.y < 1.5 && p.pos.y < 3.6) { const dx = p.pos.x - boss.pos.x, dz = p.pos.z - boss.pos.z, d = Math.hypot(dx, dz) || 0.01, r = 1.75; if (d < r) { const k = (r - d) * Math.min(1, dt * 14); p.pos.x += (dx / d) * k; p.pos.z += (dz / d) * k; } }
        const h = hints[i], d = flat(f, p.pos); h.pos.copy(p.pos);
        if (d > 2.6) h.yaw = Math.atan2(f.x - p.pos.x, f.z - p.pos.z);
        if (st.focus) h.yaw = Math.PI + clamp(turnTo(Math.PI, h.yaw), -0.55, 0.55); // 结局时从正面看八音盒，零件都在背后
        h.dist = st.focus ? 8.5 : clamp(12.8 - d * 0.22, 10.2, 12.4); h.pitch = st.focus ? 0.24 : clamp(0.27 - d * 0.006, 0.17, 0.25);
      });
    },
  });

  // 分屏时把画面整体下移一点：人物靠下，高大的将军不被血条切掉头。结束时还原。
  const shift = (on) => game.cameras.forEach(({ camera: c }) => { c.view = on ? { enabled: true, fullWidth: 1, fullHeight: 1, offsetX: 0, offsetY: -0.13, width: 1, height: 1 } : null; c.updateProjectionMatrix(); });
  shift(true); game.on('finish', () => shift(false));

  // 调试钩子：__game.boss.goto(1|2|3|'final'|'ending')
  game.boss = { st, model: boss, box, set, T, get state() { return st.state; }, get phase() { return st.phase; }, get hp() { return st.hp; }, get log() { return st.log; }, get ease() { return st.ease; }, get finished() { return st.finished; }, goto: (n) => startPhase(n, { skipIntro: true, respawn: true }) };
  boss.reset(0, -5, 0); startPhase(1);
}

export default {
  id: 'ch3', index: 3, title: '捕鼠夹将军', subtitle: '阁楼 · 天亮以前', music: 'boss',
  assets: ['adjustable_wrench', 'pliers', 'cross_pein_hammer', 'handsaw_wood', 'can_rusted', 'metal_toolbox', 'vintage_hand_drill', 'alarm_clock_01', 'rubber_duck_toy'],
  build,
};

// ==================== 布景：阁楼、砧板擂台、废料堆、窗外的天、吊着的八音盒 ====================
const TAU = Math.PI * 2;
let seed = 7; const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const rr = (a, b) => a + rand() * (b - a);

// 端面年轮：画一张大图，颜色和凹凸共用一套笔画
function endGrain(size = 2048) {
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = size; return c; };
  const col = mk(), bmp = mk(), c = col.getContext('2d'), b = bmp.getContext('2d'), S = size / 2;
  c.fillStyle = '#8a5f38'; c.fillRect(0, 0, size, size); b.fillStyle = '#909090'; b.fillRect(0, 0, size, size);
  const ox = S * 0.94, oy = S * 1.05;
  const loop = (g, r, w, style, ph) => { g.strokeStyle = style; g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 120; i++) { const a = (i / 120) * TAU, q = r * (1 + 0.018 * Math.sin(a * 3 + ph * 0.02) + 0.01 * Math.sin(a * 7 + ph * 0.05) + 0.004 * Math.sin(a * 17 + ph)); g[i ? 'lineTo' : 'moveTo'](ox + Math.cos(a) * q, oy + Math.sin(a) * q); } g.stroke(); };
  for (let r = 6, i = 0; r < S * 1.5; i++) {
    const w = rr(5, 15); loop(c, r, w, `rgba(${60 + rand() * 40 | 0},${34 + rand() * 24 | 0},${16 + rand() * 12 | 0},${rr(0.18, 0.55)})`, i); loop(c, r + w * 0.6, rr(1, 3), `rgba(38,20,9,${rr(0.4, 0.8)})`, i); loop(b, r + w * 0.6, 3, 'rgba(60,60,60,.6)', i); r += w * rr(1.1, 1.9);
  }
  const g1 = c.createRadialGradient(S, S, S * 0.2, S, S, S); g1.addColorStop(0, 'rgba(255,214,150,.20)'); g1.addColorStop(0.7, 'rgba(90,50,20,.05)'); g1.addColorStop(1, 'rgba(20,10,4,.62)'); c.fillStyle = g1; c.fillRect(0, 0, size, size);
  for (let i = 0; i < 17; i++) { // 径向裂缝
    const a = rr(0, TAU), r0 = rr(0.05, 0.6) * S, r1 = r0 + rr(0.15, 0.5) * S, w = rr(2, 9);
    for (const [g, st] of [[c, 'rgba(14,7,3,.9)'], [b, '#101010']]) { g.fillStyle = st; g.beginPath(); const n = 14, pt = (k, s) => { const r = lerp(r0, r1, k / n), q = a + Math.sin(k * 1.7 + i) * 0.012, d = s * w * Math.sin((k / n) * Math.PI); return [ox + Math.cos(q) * r - Math.sin(q) * d, oy + Math.sin(q) * r + Math.cos(q) * d]; }; for (let k = 0; k <= n; k++) g[k ? 'lineTo' : 'moveTo'](...pt(k, 1)); for (let k = n; k >= 0; k--) g.lineTo(...pt(k, -1)); g.fill(); }
  }
  for (let i = 0; i < 230; i++) { // 刀痕
    const x = S + (rand() + rand() - 1) * S * 0.9, y = S + (rand() + rand() - 1) * S * 0.9, a = rand() < 0.7 ? rr(-0.5, 0.3) : rr(0, 3), l = rr(30, 260);
    const line = (g, s, w, o = 0) => { g.strokeStyle = s; g.lineWidth = w; g.beginPath(); g.moveTo(x, y + o); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l + o); g.stroke(); };
    line(c, `rgba(30,15,6,${rr(0.25, 0.7)})`, rr(1.5, 4)); line(c, 'rgba(230,180,120,.16)', 2, 3); line(b, '#2a2a2a', rr(2, 5));
  }
  for (let i = 0; i < 26; i++) { const x = rr(0, size), y = rr(0, size), r = rr(20, 150), q = c.createRadialGradient(x, y, r * 0.3, x, y, r); q.addColorStop(0, `rgba(20,12,8,${rr(0.1, 0.32)})`); q.addColorStop(1, 'rgba(20,12,8,0)'); c.fillStyle = q; c.fillRect(x - r, y - r, r * 2, r * 2); }
  c.save(); c.translate(S * 1.02, S * 1.62); c.rotate(-0.1); c.globalAlpha = 0.5; c.strokeStyle = c.fillStyle = '#2a1408'; c.lineWidth = 9; c.strokeRect(-190, -74, 380, 148); c.font = '900 92px serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('工坊 · 七', 0, 6); c.restore();
  const tex = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  return new THREE.MeshStandardMaterial({ map: tex(col, true), bumpMap: tex(bmp), bumpScale: 2.2, roughness: 0.74, metalness: 0 });
}

const jag = (a) => 9.72 + 0.16 * Math.sin(a * 7 + 1) + 0.11 * Math.sin(a * 13 + 2) + 0.07 * Math.sin(a * 29);
// 扇形木块：顶面用年轮贴图，侧面用木头
function slab(rin, rout, a0, a1, n, h, R) {
  const top = [], topUv = [], sd = [], sdUv = [];
  const P = (r, a, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
  const tri = (A, U, a, b, c, ua, ub, uc) => { A.push(...a, ...b, ...c); U.push(...ua, ...ub, ...uc); };
  const uv = (p) => [p[0] / (2 * R) + 0.5, 0.5 - p[2] / (2 * R)];
  for (let i = 0; i < n; i++) {
    const p = lerp(a0, a1, i / n), q = lerp(a0, a1, (i + 1) / n), ip = rin ? rin(p) : 0, iq = rin ? rin(q) : 0, op = rout(p), oq = rout(q);
    const A = P(ip, p, 0), B = P(op, p, 0), C = P(oq, q, 0), D = P(iq, q, 0);
    tri(top, topUv, A, C, B, uv(A), uv(C), uv(B)); if (rin) tri(top, topUv, A, D, C, uv(A), uv(D), uv(C));
    const wall = (x, y, u0, u1) => { const x2 = [x[0], -h, x[2]], y2 = [y[0], -h, y[2]]; tri(sd, sdUv, x, y, y2, [u0, 0], [u1, 0], [u1, h / 4]); tri(sd, sdUv, x, y2, x2, [u0, 0], [u1, h / 4], [u0, h / 4]); };
    wall(B, C, p * R / 4, q * R / 4); if (rin) wall(D, A, q * R / 4, p * R / 4);
    if (rin && i === 0) wall(A, B, 0, 1); if (rin && i === n - 1) wall(C, D, 0, 1);
  }
  const geo = (p, u) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.computeVertexNormals(); return g; };
  return [geo(top, topUv), geo(sd, sdUv)];
}

function buildAttic(game, mat, { R1, R2 }) {
  seed = 7;
  const scene = game.scene, grain = endGrain(), side = mat('logSide');
  const add = (o, cast = true, recv = true) => { o.castShadow = cast; o.receiveShadow = recv; scene.add(o); return o; };
  const wuv = (g, s = 0.12) => { try { return game.mats.worldUV(g, s) ?? g; } catch { return g; } };
  const H = 2.2;

  // ---------- 擂台 ----------
  const full = new THREE.Group(); scene.add(full);
  slab(null, () => R1, 0, TAU, 96, H, R1).forEach((g, i) => { const m = new THREE.Mesh(g, i ? side : grain); m.receiveShadow = true; m.castShadow = !!i; full.add(m); });
  const inner = new THREE.Group(); scene.add(inner); inner.visible = false;
  slab(null, jag, 0, TAU, 160, H, R1).forEach((g, i) => { const m = new THREE.Mesh(g, i ? side : grain); m.receiveShadow = true; m.castShadow = !!i; inner.add(m); });
  const SEG = 9, segs = [];
  for (let s = 0; s < SEG; s++) {
    const a0 = (s / SEG) * TAU, a1 = ((s + 1) / SEG) * TAU, mid = (a0 + a1) / 2, cx = Math.cos(mid) * 11.4, cz = Math.sin(mid) * 11.4, g = new THREE.Group();
    slab(jag, () => R1, a0, a1, 18, H, R1).forEach((q, i) => { q.translate(-cx, 0, -cz); const m = new THREE.Mesh(q, i ? side : grain); m.receiveShadow = true; m.castShadow = !!i; g.add(m); });
    g.position.set(cx, 0, cz); g.visible = false; scene.add(g); segs.push({ g, v: V(), w: V(), delay: 0.25 + rr(0, 0.9), out: V(Math.cos(mid), 0, Math.sin(mid)) });
  }
  const band = add(new THREE.Mesh(G.lathe([[R1 + 0.02, -0.45], [R1 + 0.14, -0.5], [R1 + 0.14, -1.45], [R1 + 0.02, -1.5]], 96), mat('steelDark')));
  const colFull = game.world.addCylinder({ pos: [0, -H / 2, 0], radius: R1, height: H, data: { surface: 'wood' } });
  const colIn = game.world.addCylinder({ pos: [0, -H / 2, 0], radius: R2 + 0.25, height: H, data: { surface: 'wood' } }); colIn.enabled = false;

  // 擂台下面：老工具箱
  let k = new Kit(mat);
  k.add(wuv(G.box(19, 7, 13, 0.4), 0.2), 'paintRed', [0, -5.9, 0]).add(wuv(G.box(19.5, 0.5, 13.5, 0.15), 0.2), 'steelDark', [0, -3.4, 0]);
  for (const x of [-6, 6]) k.add(G.box(1.6, 1.9, 0.4, 0.1), 'brass', [x, -4, 6.75]);
  k.add(G.tube([[-3, -4.6, 6.7], [-2.6, -5.5, 7.4], [2.6, -5.5, 7.4], [3, -4.6, 6.7]], 0.28, 40, 10), 'steel');
  k.build(scene);

  // ---------- 屋子（全部静态件攒到一个 Kit 里，最后一次合并） ----------
  const S = new Kit(mat); k = S;
  k.add(wuv(new THREE.BoxGeometry(70, 1, 70), 0.1), 'beamWood', [0, -9.9, 0]);
  const wall = (w, h, x, y, z, ry = 0) => k.add(wuv(new THREE.BoxGeometry(w, h, 1), 0.1), 'wallWood', [x, y, z], [0, ry, 0]);
  wall(22, 40, -19.5, 9, -27); wall(22, 40, 19.5, 9, -27); wall(17, 12, 0, -5, -27); wall(17, 12, 0, 25, -27);
  wall(62, 40, -29, 9, 2, Math.PI / 2); wall(62, 40, 29, 9, 2, Math.PI / 2); wall(62, 40, 0, 9, 32);
  // 窗框与窗台
  k.add(wuv(G.box(19.5, 0.7, 5, 0.12), 0.15), 'frameWood', [0, 1.05, -24.8]);
  game.world.addBox({ pos: [0, 1.05, -24.8], size: [19.5, 0.7, 5], data: { surface: 'wood', noCam: true } }); // 结局要坐在上面
  for (const x of [-8.7, 8.7]) k.add(wuv(G.box(1, 18.6, 1.6, 0.12), 0.15), 'frameWood', [x, 10, -26.6]);
  k.add(wuv(G.box(18.6, 1, 1.6, 0.12), 0.15), 'frameWood', [0, 19.2, -26.6]);
  k.add(wuv(G.box(0.5, 18, 0.5, 0.08), 0.15), 'frameWood', [0, 10, -27]);
  for (const x of [-4.3, 4.3]) k.add(wuv(G.box(0.32, 18, 0.4, 0.06), 0.15), 'frameWood', [x, 10, -27]);
  for (const y of [7.2, 13]) k.add(wuv(G.box(17.6, 0.32, 0.4, 0.06), 0.15), 'frameWood', [0, y, -27]);
  // 房梁、架子
  for (const z of [-20, -10, 0, 10, 20]) k.add(wuv(G.box(58, 1.4, 1.2, 0.15), 0.1), 'beamWood', [0, 23.5, z]);
  k.add(wuv(G.box(1.2, 1.2, 50, 0.12), 0.1), 'beamWood', [0, 21.6, -2]);
  for (const s of [-1, 1]) {
    k.add(wuv(G.box(5, 0.6, 34, 0.1), 0.12), 'woodLight', [s * 25.6, 4.4, -3]);
    for (const z of [-17, -3, 11]) k.add(wuv(G.box(4.4, 0.5, 0.5, 0.08), 0.12), 'steelDark', [s * 26, 3.6, z], [0, 0, s * 0.5]);
    k.add(wuv(G.box(0.4, 9, 26, 0.1), 0.12), 'cork', [s * 28.3, 13.4, -3]); // 挂工具的洞板
  }

  // 窗外的天
  const skyU = { uD: { value: 0 }, uT: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(260, 130), new THREE.ShaderMaterial({
    uniforms: skyU, depthWrite: false, fog: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vUv; uniform float uD,uT;
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ float y=vUv.y; vec2 p=vUv*vec2(260.,130.);
        vec3 ng=mix(vec3(.10,.17,.32),vec3(.012,.025,.07),smoothstep(.28,.85,y));
        vec2 g=floor(p*1.1); float st=step(.985,h(g))*smoothstep(.45,.0,length(fract(p*1.1)-.5))*(.6+.4*sin(uT*2.+h(g+3.)*40.)); ng+=st*vec3(1.1,1.2,1.5)*smoothstep(.35,.6,y);
        float m=length(p-vec2(116.,86.)); ng+=vec3(1.6,1.7,1.9)*smoothstep(3.2,2.9,m)*(.8+.2*n(p*1.2))+vec3(.18,.24,.36)*exp(-m*.14);
        vec3 dg=mix(vec3(1.05,.40,.13),vec3(.66,.36,.25),smoothstep(.40,.60,y)); dg=mix(dg,vec3(.17,.27,.44),smoothstep(.52,.85,y));
        float s=length(p-vec2(136.,69.)); dg+=vec3(4.2,2.7,1.2)*smoothstep(3.6,3.2,s)+vec3(.85,.36,.10)*exp(-s*.07);
        float cl=n(p*vec2(.05,.16)+uT*.02)*.6+n(p*vec2(.12,.4))*.4; cl=smoothstep(.5,.85,cl)*smoothstep(.9,.4,y); ng+=cl*vec3(.03,.05,.09); dg+=cl*vec3(.42,.15,.07);
        gl_FragColor=vec4(mix(ng,dg,uD),1.); }`,
  }));
  sky.position.set(0, 14, -95); sky.renderOrder = -2; scene.add(sky);
  // 远处屋顶
  const roofMat = new THREE.MeshBasicMaterial({ color: 0x0a1120, fog: false }), litMat = new THREE.MeshBasicMaterial({ color: 0xffb45a, fog: false });
  k = new Kit(mat);
  for (let i = 0; i < 26; i++) {
    const x = -78 + i * 6.3 + rr(-1, 1), w = rr(6, 10), h = rr(8, 19), z = -78 + rr(-8, 8); k.add(new THREE.BoxGeometry(w, h, 4), roofMat, [x, -12 + h / 2, z]).add(G.cyl(0.01, w * 0.74, rr(3, 5), 4), roofMat, [x, -12 + h + 1.9, z], [0, Math.PI / 4, 0]);
    if (rand() < 0.6) k.add(new THREE.BoxGeometry(1, 2.4, 1), roofMat, [x + w * 0.25, -12 + h + 2.4, z]); if (rand() < 0.45) k.add(new THREE.PlaneGeometry(0.8, 1.1), litMat, [x + rr(-2, 2), -12 + h - rr(1, 4), z + 2.05]);
  }
  k.build(scene, { cast: false, receive: false });

  // 晨光光柱
  const shaftMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 vUv; uniform float uA; void main(){ float a=smoothstep(0.,.25,vUv.x)*smoothstep(1.,.75,vUv.x)*vUv.y*vUv.y*smoothstep(1.,.9,vUv.y); gl_FragColor=vec4(vec3(1.,.62,.28)*a*uA,1.); }' });
  const shafts = new THREE.Group(); shafts.visible = false; scene.add(shafts);
  for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 34), shaftMat); m.position.set(-6.2 + i * 4.2, 5.6, -13); m.rotation.set(1.13, 0, 0.16, 'XYZ'); shafts.add(m); }

  // ---------- 废料堆 ----------
  const mound = (x, z) => { const r = Math.hypot(x, z), a = Math.atan2(z, x), s = Math.abs(Math.cos(a)); return -9 + smoothstep(r, 14, 25) * (5.5 + 5 * s + 2.2 * Math.sin(a * 5 + 1) + 1.3 * Math.sin(a * 11)) * (z < -12 && Math.abs(x) < 13 ? 0.55 : 1); };
  const mg = new THREE.PlaneGeometry(60, 60, 60, 60); mg.rotateX(-Math.PI / 2);
  for (let i = 0, p = mg.attributes.position; i < p.count; i++) p.setY(i, mound(p.getX(i), p.getZ(i)) - 0.5 + rr(-0.35, 0.35)); mg.computeVertexNormals(); wuv(mg, 0.15);
  add(new THREE.Mesh(mg, mat('scrap')), false);
  const dummy = new THREE.Object3D();
  const scatter = (geo, m, n, [s0, s1], lift = 0) => {
    const im = new THREE.InstancedMesh(geo, m, n);
    for (let i = 0; i < n; i++) {
      const a = rr(0, TAU), r = 14.6 + Math.pow(rand(), 0.8) * 11, x = Math.cos(a) * r, z = Math.sin(a) * r; if (z < -21 || z > 28) { i--; continue; }
      dummy.position.set(x, mound(x, z) + lift + rr(-0.2, 0.3), z); dummy.rotation.set(rr(0, TAU), rr(0, TAU), rr(0, TAU)); dummy.scale.setScalar(rr(s0, s1)); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
      const c = rr(0.55, 1.05); im.setColorAt(i, new THREE.Color(c, c * rr(0.9, 1), c * rr(0.82, 1)));
    }
    im.frustumCulled = false; return add(im, false);
  };
  const merged = (fn) => { const q = new Kit(mat), g = new THREE.Group(); fn(q); return q.build(g)[0].geometry; };
  scatter(G.gear(1, 0.24, 12, 0.34, true), mat('brass'), 90, [0.5, 1.7], 0.2);
  scatter(G.gear(1, 0.2, 10, 0.4, true), mat('steelDark'), 70, [0.6, 2.1], 0.2);
  scatter(merged((q) => q.add(G.tor(0.5, 0.24, 6, 6), 'steel')), mat('steel'), 130, [0.5, 1.3]);
  scatter(merged((q) => q.add(G.cyl(0.16, 0.13, 2.6, 8), 'steel').add(G.cyl(0.4, 0.4, 0.3, 6), 'steel', [0, 1.35, 0])), mat('rust'), 150, [0.6, 1.5]);
  scatter(G.helix(0.5, 0.09, 6, 2.2, 9, 4), mat('steel'), 46, [0.7, 1.6]);
  scatter(G.lathe([[0, 0], [1, 0], [1.05, 0.08], [1, 0.2], [1, 2.2], [1.05, 2.3], [0.9, 2.3], [0.9, 0.3], [0, 0.3]], 20), mat('paintTeal'), 26, [0.8, 1.5]);
  scatter(wuv(G.box(1.2, 0.5, 5, 0.06)), mat('beamWood'), 40, [0.7, 1.4]);

  // 大件：挂在两侧墙上、插在废料里的工具（有写实模型就用，没有就用自己拼的）
  const wrenchFb = (len, m) => () => { const q = new Kit(mat), g = new THREE.Group(), w = G.wrench(len, len * 0.13, len * 0.06); w.rotateX(-Math.PI / 2); q.add(w, m, [0, 0.8, 0]); q.build(g); return g; };
  const P = (name, pos, rot, scale, fallback) => { try { const o = game.prop(name, { pos, rot, scale, collider: 'none', fallback }); o.mesh.traverse((m) => { if (m.isMesh) m.castShadow = false; }); return o; } catch (e) { console.warn('ch3 prop', name, e); } };
  const hammerFb = () => { const q = new Kit(mat), g = new THREE.Group(); q.add(G.cyl(0.22, 0.28, 5.2, 14), 'woodLight', [0, 2.6, 0]).add(G.box(2.2, 0.8, 0.8, 0.15), 'steelDark', [0, 5.3, 0]); q.build(g); return g; };
  const sawFb = () => { const q = new Kit(mat), g = new THREE.Group(), s = new THREE.Shape(); s.moveTo(-6, 0.2); s.lineTo(4, 0.2); s.lineTo(4, 2.8); s.lineTo(-6, 1.4); const e = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false }); e.rotateY(Math.PI / 2); q.add(e, 'steel').add(G.box(0.5, 2.8, 2.6, 0.2), 'woodLight', [0.04, 1.6, -5]); q.build(g); return g; };
  const pliersFb = () => { const q = new Kit(mat), g = new THREE.Group(); for (const s of [-1, 1]) q.add(G.tube([[s * 0.55, 0, 0], [s * 0.6, 1.2, 0], [s * 0.1, 2.3, 0], [-s * 0.18, 3.6, 0]], 0.17, 24, 8), 'paintRed'); q.add(G.cyl(0.3, 0.3, 0.3, 16), 'steel', [0, 2.3, 0], [Math.PI / 2, 0, 0]); q.build(g); return g; };
  for (const s of [-1, 1]) {
    P('handsaw_wood', [s * 27.7, 13, -8], [0, 0, 0], 1.0, sawFb);
    P('adjustable_wrench', [s * 27.7, 10.6, 2], [0, Math.PI / 2, 0], 1.25, wrenchFb(5, 'steel'));
    if (s > 0) P('cross_pein_hammer', [s * 27.7, 11, 6], [Math.PI, Math.PI / 2, 0], 1.1, hammerFb);
    if (s < 0) P('pliers', [s * 27.7, 11.6, -1.6], [Math.PI, Math.PI / 2, 0], 1.3, pliersFb);
  }
  P('metal_toolbox', [-20, -1.6, -13], [0.1, 0.7, -0.12], 1, () => { const q = new Kit(mat), g = new THREE.Group(); q.add(G.box(8, 5, 5.6, 0.3), 'paintTeal', [0, 2.5, 0]).add(G.tor(1.4, 0.2, 8, 20, Math.PI), 'steel', [0, 5, 0]); q.build(g); return g; });
  P('vintage_hand_drill', [19.5, -1, -12], [0.15, 0.4, 0.5], 1, wrenchFb(9, 'rust'));
  P('can_rusted', [17, -2.4, 9], [0.5, 0, 0.7], 1.3, () => { const q = new Kit(mat), g = new THREE.Group(); q.add(G.cyl(1.25, 1.25, 3, 28), 'rust', [0, 1.5, 0]); q.build(g); return g; });
  P('alarm_clock_01', [25.2, 4.7, 8], [0, -Math.PI / 2, 0], 1, () => { const q = new Kit(mat), g = new THREE.Group(); q.add(G.cyl(1.7, 1.7, 1.2, 32), 'brass', [0, 1.9, 0], [Math.PI / 2, 0, 0]).add(G.cyl(1.5, 1.5, 0.06, 32), 'paper', [0, 1.9, 0.62], [Math.PI / 2, 0, 0]); q.build(g); return g; });
  P('rubber_duck_toy', [-25, 4.7, 7], [0, Math.PI / 2, 0], 0.55, () => { const q = new Kit(mat), g = new THREE.Group(); q.add(G.sph(2, 22, 16), 'paintYellow', [0, 1.7, 0], [0, 0, 0], [1, 0.8, 1.3]).add(G.sph(1.2, 20, 14), 'paintYellow', [0, 4, 1.1]).add(G.cone(0.5, 1.2), 'paintRed', [0, 3.9, 2.6], [Math.PI / 2, 0, 0]); q.build(g); return g; });

  // ---------- 一排旧玩具，眼睛最后会亮 ----------
  k = S; const eyes = [];
  const toy = (type, x, y, z, yaw, s = 1) => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), at = (p) => V(...p).multiplyScalar(s).applyQuaternion(q).add(V(x, y, z));
    const a = (g, m, p, r = [0, 0, 0], sc = 1) => { const e = new THREE.Euler().setFromQuaternion(q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)))), w = at(p); k.add(g, m, [w.x, w.y, w.z], [e.x, e.y, e.z], Array.isArray(sc) ? sc.map((v) => v * s) : sc * s); };
    const ey = (p, r = 0.1) => eyes.push({ p: at(p), r: r * s });
    if (type === 0) { // 铁皮兵
      a(G.cyl(0.42, 0.5, 1.3, 16), 'paintRed', [0, 1.35, 0]); a(G.cyl(0.2, 0.2, 0.8, 12), 'steelDark', [-0.22, 0.4, 0]); a(G.cyl(0.2, 0.2, 0.8, 12), 'steelDark', [0.22, 0.4, 0]); a(G.sph(0.36, 16, 12), 'woodLight', [0, 2.3, 0]); a(G.cyl(0.36, 0.33, 0.8, 16), 'steelDark', [0, 2.9, 0]);
      for (const h of [-1, 1]) { a(G.cyl(0.12, 0.12, 1.1, 10), 'paintRed', [h * 0.55, 1.4, 0], [0, 0, h * 0.12]); ey([h * 0.13, 2.35, 0.33], 0.07); }
    } else if (type === 1) { // 小熊
      const f = 'feltBrown'; a(G.sph(0.8, 18, 14), f, [0, 0.8, 0], [0, 0, 0], [1, 1.05, 0.85]); a(G.sph(0.62, 18, 14), f, [0, 1.95, 0.05]); a(G.sph(0.26, 12, 10), 'woodLight', [0, 1.82, 0.55]);
      for (const h of [-1, 1]) { a(G.sph(0.22, 12, 10), f, [h * 0.46, 2.45, 0]); a(G.sph(0.3, 12, 10), f, [h * 0.6, 0.3, 0.6], [0, 0, 0], [0.8, 0.8, 1.5]); a(G.sph(0.26, 12, 10), f, [h * 0.8, 1.1, 0.25], [0, 0, h * 0.7], [0.8, 1.6, 0.8]); ey([h * 0.22, 2.08, 0.58], 0.09); }
    } else if (type === 2) { // 铁皮机器人
      a(G.box(1.2, 1.3, 0.8, 0.1), 'paintTeal', [0, 1.3, 0]); a(G.box(0.9, 0.7, 0.7, 0.1), 'steel', [0, 2.4, 0]); a(G.cyl(0.05, 0.05, 0.5, 8), 'brass', [0, 3, 0]);
      for (const h of [-1, 1]) { a(G.box(0.4, 0.7, 0.5, 0.05), 'steelDark', [h * 0.32, 0.35, 0]); a(G.box(0.25, 1.1, 0.3, 0.05), 'steel', [h * 0.8, 1.35, 0]); ey([h * 0.2, 2.45, 0.38], 0.1); }
    } else if (type === 3) { // 不倒翁套娃
      a(G.lathe([[0, 0], [0.7, 0.05], [0.85, 0.6], [0.7, 1.3], [0.5, 1.6], [0.52, 1.95], [0.35, 2.35], [0, 2.45]], 24), 'paintYellow', [0, 0, 0]); a(G.sph(0.4, 16, 12), 'woodLight', [0, 1.9, 0.18], [0, 0, 0], [1, 0.95, 0.9]); for (const h of [-1, 1]) ey([h * 0.15, 1.95, 0.56], 0.06);
    } else { // 木马
      a(G.box(0.6, 0.7, 1.7, 0.2), 'woodLight', [0, 1.3, 0]); a(G.box(0.4, 1.1, 0.5, 0.12), 'woodLight', [0, 1.9, 0.85], [0.5, 0, 0]); a(G.box(0.36, 0.42, 0.85, 0.12), 'woodLight', [0, 2.4, 1.3], [0.2, 0, 0]);
      for (const h of [-1, 1]) { a(G.cyl(0.09, 0.09, 1.1, 8), 'wood', [h * 0.24, 0.65, 0.6]); a(G.cyl(0.09, 0.09, 1.1, 8), 'wood', [h * 0.24, 0.65, -0.6]); a(G.tor(1.5, 0.09, 6, 20, 1.6), 'paintRed', [h * 0.24, 1.6, 0], [0, Math.PI / 2, -2.37]); ey([h * 0.2, 2.5, 1.4], 0.07); }
    }
  };
  const felt = (() => { try { return game.mats.get('felt', { color: 0x7a5232 }); } catch { return mat('wood'); } })();
  const km = k.mat; k.mat = (n) => (n === 'feltBrown' ? felt : km(n));
  [[0, -5.5], [1, -9], [3, -2.4], [0, 1], [2, 4]].forEach(([t, z]) => toy(t, -24.6, 4.7, z, Math.PI / 2 - 0.15, 1.15));
  [[2, -8], [4, -4], [1, 0], [3, 3.2], [0, 5.4]].forEach(([t, z]) => toy(t, 24.6, 4.7, z, -Math.PI / 2 + 0.15, 1.15));
  toy(1, -6.6, 1.4, -24.2, 0.35, 0.9); toy(0, 6.7, 1.4, -24.4, -0.3, 0.9); toy(3, 5.6, 1.4, -24.7, -0.2, 0.7);
  const eyeM = new THREE.MeshStandardMaterial({ color: 0x140c06, emissive: 0xffc870, emissiveIntensity: 0, roughness: 0.15 });
  const eyeI = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9), eyeM, eyes.length); eyes.forEach((e, i) => { dummy.position.copy(e.p); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(e.r); dummy.updateMatrix(); eyeI.setMatrixAt(i, dummy.matrix); }); eyeI.frustumCulled = false; scene.add(eyeI);
  let eyeWant = 0;

  // ---------- 光 ----------
  const L = (o) => { try { return game.stage.addLight?.(o); } catch { return null; } };
  const lamp = L({ type: 'spot', pos: [5, 20, 10], target: [0, 0, -1], color: 0xffc890, intensity: 1500, distance: 60, angle: 0.75 });
  L({ type: 'point', pos: [-21, 11, 0], color: 0xffa050, intensity: 160, distance: 34 });
  L({ type: 'point', pos: [21, 11, -4], color: 0xffa050, intensity: 130, distance: 34 });
  k.add(G.lathe([[0.3, 2], [0.5, 1.9], [0.7, 1.2], [2.3, 0.1], [2.4, 0], [2.25, 0], [0.6, 1.1]], 36), 'paintTeal', [5, 20, 10], [0.35, 0, 0.2]).add(G.cyl(0.07, 0.07, 6, 8), 'rubber', [5, 24.5, 10.2]); S.build(scene, { cast: false });
  const bulb = new THREE.Mesh(G.sph(0.55), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.4, 1.9) })); bulb.position.set(5, 20.2, 10); scene.add(bulb);
  try { game.fx.motes?.({ center: [0, 5, -2], size: [26, 11, 24], count: 260, color: '#ffd8a0' }); } catch { /* 没有也行 */ }

  // ---------- 变化 ----------
  let fall = -1, dawnT = 0, dawnS = 0;
  return {
    sillY: 1.4, sillZ: -25.0,
    eyes(v) { eyeWant = v; },
    dawn(s) { dawnS = 1 / s; shafts.visible = true; },
    collapse(instant) {
      full.visible = false; inner.visible = true; colFull.enabled = false; colIn.enabled = true;
      if (instant) { band.visible = false; segs.forEach((s) => (s.g.visible = false)); fall = -1; return; }
      fall = 0; segs.forEach((s) => { s.g.visible = true; s.v.set(0, 0, 0); s.w.set(-s.out.z * rr(0.3, 0.9), rr(-0.2, 0.2), s.out.x * rr(0.3, 0.9)); });
    },
    update(dt, t) {
      skyU.uT.value = t;
      if (dawnS) { dawnT = Math.min(1, dawnT + dt * dawnS); skyU.uD.value = smoothstep(dawnT, 0, 1); shaftMat.uniforms.uA.value = dawnT * 0.34; roofMat.color.setRGB(lerp(0.004, 0.16, dawnT), lerp(0.006, 0.075, dawnT), lerp(0.016, 0.06, dawnT)); if (lamp) lamp.intensity = lerp(1500, 260, dawnT); }
      eyeM.emissiveIntensity += (eyeWant * 3.2 - eyeM.emissiveIntensity) * Math.min(1, dt * 3);
      if (fall >= 0) {
        fall += dt; band.position.y -= Math.max(0, fall - 0.3) * 14 * dt; band.rotation.x += dt * 0.12; let live = false;
        for (const s of segs) {
          if (!s.g.visible) continue; live = true;
          if (fall < s.delay) { s.g.position.y = Math.sin(fall * 60 + s.delay * 9) * 0.04; continue; }
          s.v.y -= 16 * dt; s.v.addScaledVector(s.out, 2.2 * dt); s.g.position.addScaledVector(s.v, dt); s.g.rotation.x += s.w.x * dt; s.g.rotation.z += s.w.z * dt;
          if (s.g.position.y < -13) s.g.visible = false;
        }
        if (!live) { fall = -1; band.visible = false; }
      }
    },
  };
}

// ---------- 八音盒 ----------
// title：标题画面用，只要盒子本身，放在原点（脚垫底在 y = -0.24），没有吊链、点光和碰撞
export function buildMusicBox(game, mat, { title = false } = {}) {
  mat = safeMats(game); // 用到本章的胡桃木配色，外面传什么都行
  const scene = game.scene, root = new THREE.Group(); scene.add(root);
  const wuv = (g, s = 0.25) => { try { return game.mats.worldUV(g, s) ?? g; } catch { return g; } };
  const W = 5.2, D = 3.4;
  let k = new Kit(mat);
  // 箱体：四面板 + 底 + 铜包角
  k.add(wuv(G.box(W, 0.3, D, 0.08)), 'walnut', [0, 0.15, 0]).add(wuv(G.box(W, 1.6, 0.22, 0.06)), 'walnut', [0, 1.0, D / 2 - 0.11]).add(wuv(G.box(W, 1.6, 0.22, 0.06)), 'walnut', [0, 1.0, -D / 2 + 0.11]);
  for (const s of [-1, 1]) k.add(wuv(G.box(0.22, 1.6, D, 0.06)), 'walnut', [s * (W / 2 - 0.11), 1.0, 0]);
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.add(G.box(0.3, 1.66, 0.3, 0.06), 'brass', [x * (W / 2 - 0.1), 1.0, z * (D / 2 - 0.1)]).add(G.sph(0.24, 14, 10), 'brass', [x * (W / 2 - 0.25), 0, z * (D / 2 - 0.25)]);
  k.add(G.box(W - 0.6, 0.05, 0.06, 0.02), 'brass', [0, 1.45, D / 2 + 0.01]).add(G.box(W - 0.6, 0.05, 0.06, 0.02), 'brass', [0, 0.5, D / 2 + 0.01]);
  k.add(wuv(G.box(W - 0.4, 0.08, D - 0.4, 0.02)), 'brass', [0, 1.0, 0]); // 机芯底板
  // 梳齿
  for (let i = 0; i < 26; i++) k.add(new THREE.BoxGeometry(0.075, 0.035, 0.95 - i * 0.017), 'steel', [-1.95 + i * 0.1, 1.42, 0.98 - (0.95 - i * 0.017) / 2 + 0.0]);
  k.add(G.box(2.8, 0.2, 0.34, 0.04), 'steelDark', [-0.7, 1.34, 1.08]); for (let i = 0; i < 4; i++) k.add(G.cyl(0.09, 0.09, 0.1, 6), 'brass', [-1.7 + i * 0.66, 1.48, 1.08]);
  for (const x of [-2.12, 0.85]) k.add(G.box(0.14, 0.8, 0.5, 0.03), 'brass', [x, 1.3, -0.35]);
  k.add(G.cyl(0.62, 0.62, 0.7, 28), 'brass', [1.7, 1.42, -0.75]).add(G.cyl(0.3, 0.3, 0.8, 20), 'steelDark', [1.7, 1.46, -0.75]); // 发条盒
  // 盖子（打开）+ 镜子
  const lid = new THREE.Group(); lid.position.set(0, 1.8, -D / 2 + 0.05); lid.rotation.x = -0.32; root.add(lid);
  const lk = new Kit(mat); lk.add(wuv(G.box(W, D - 0.1, 0.24, 0.07)), 'walnut', [0, D / 2, 0]).add(G.box(W - 0.7, D - 0.8, 0.05, 0.02), new THREE.MeshStandardMaterial({ color: 0x4d565f, metalness: 0.85, roughness: 0.45 }), [0, D / 2, 0.13]);
  for (const s of [-1, 1]) lk.add(G.box(0.12, D - 0.7, 0.08, 0.02), 'brass', [s * (W / 2 - 0.32), D / 2, 0.14]).add(G.cyl(0.1, 0.1, 0.8, 12), 'brass', [s * 1.6, 0, 0], [0, 0, Math.PI / 2]); lk.add(G.box(W - 0.6, 0.12, 0.08, 0.02), 'brass', [0, D - 0.42, 0.14]).add(G.box(W - 0.6, 0.12, 0.08, 0.02), 'brass', [0, 0.36, 0.14]);
  lk.build(lid);
  k.build(root);
  // 音筒
  const drum = new THREE.Group(); drum.position.set(-0.65, 1.42, -0.35); root.add(drum);
  k = new Kit(mat); k.add(G.cyl(0.42, 0.42, 2.7, 36), 'brass', [0, 0, 0], [0, 0, Math.PI / 2]).add(G.gear(0.6, 0.1, 22, 0.2), 'brass', [1.42, 0, 0], [0, Math.PI / 2, 0]); k.build(drum);
  const pins = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.014, 0.018, 0.07, 5), mat('steel'), 230), d = new THREE.Object3D();
  for (let i = 0; i < 230; i++) { const a = rr(0, TAU); d.position.set(-1.3 + Math.floor(rand() * 26) * 0.1, Math.cos(a) * 0.45, Math.sin(a) * 0.45); d.rotation.set(a, 0, 0); d.updateMatrix(); pins.setMatrixAt(i, d.matrix); } drum.add(pins);
  // 小舞者
  const dancer = new THREE.Group(); dancer.position.set(1.55, 1.05, 0.55); root.add(dancer);
  const skin = new THREE.MeshPhysicalMaterial({ color: 0xf1ddcc, roughness: 0.25, clearcoat: 0.8, emissive: 0xffb070, emissiveIntensity: 0 }), silk = new THREE.MeshPhysicalMaterial({ color: 0xe9b9b4, roughness: 0.5, side: THREE.DoubleSide, sheen: 1, emissive: 0xff9070, emissiveIntensity: 0 }), hair = new THREE.MeshStandardMaterial({ color: 0x3a2116, roughness: 0.5 });
  k = new Kit(mat);
  k.add(G.cyl(0.52, 0.6, 0.12, 28), 'brass', [0, 0.06, 0]).add(G.cyl(0.05, 0.05, 0.3, 10), 'steel', [0, 0.2, 0]);
  k.add(G.cyl(0.075, 0.035, 0.85, 12), skin, [0, 0.76, 0]).add(G.tube([[0, 1.16, 0], [0.22, 0.98, 0.02], [0.05, 0.78, 0.04]], 0.05, 16, 8), skin); // 单腿立、一腿收
  k.add(G.lathe([[0, 1.62], [0.11, 1.6], [0.135, 1.5], [0.1, 1.36], [0.13, 1.22], [0.16, 1.16], [0, 1.14]], 20), silk).add(G.cyl(0.045, 0.05, 0.14, 10), skin, [0, 1.68, 0]).add(G.sph(0.125, 18, 14), skin, [0, 1.85, 0], [0, 0, 0], [0.92, 1.08, 0.95]);
  k.add(G.sph(0.132, 16, 12), hair, [0, 1.875, -0.02], [0, 0, 0], [0.95, 1, 0.95]).add(G.sph(0.065, 12, 10), hair, [0, 2.03, -0.03]);
  for (const s of [-1, 1]) k.add(G.tube([[s * 0.11, 1.58, 0], [s * 0.34, 1.72, 0.04], [s * 0.3, 2.02, 0.06], [s * 0.06, 2.2, 0.04]], 0.032, 20, 8), skin);
  const tutu = new THREE.LatheGeometry([[0.1, 1.24], [0.3, 1.26], [0.52, 1.2], [0.62, 1.15]].map((p) => new THREE.Vector2(...p)), 64), tp = tutu.attributes.position;
  for (let i = 0; i < tp.count; i++) { const x = tp.getX(i), z = tp.getZ(i), r = Math.hypot(x, z); tp.setY(i, tp.getY(i) + Math.sin(Math.atan2(z, x) * 16) * 0.05 * r); } tutu.computeVertexNormals(); k.add(tutu, silk).add(tutu, silk, [0, -0.05, 0], [0, 0.2, 0], [0.9, 1, 0.9]);
  k.build(dancer);
  // 大发条钥匙（正面）
  const key = new THREE.Group(); key.position.set(0, 1.02, D / 2 + 0.1); root.add(key);
  k = new Kit(mat); k.add(G.cyl(0.13, 0.13, 0.9, 14), 'brass', [0, 0, 0.35], [Math.PI / 2, 0, 0]).add(G.cyl(0.36, 0.4, 0.12, 24), 'brass', [0, 0, 0.02], [Math.PI / 2, 0, 0]).add(G.box(0.5, 0.3, 0.2, 0.05), 'brass', [0, 0, 0.8]);
  for (const s of [-1, 1]) k.add(G.tor(0.36, 0.11, 10, 26), 'brass', [s * 0.52, 0, 0.8]); k.build(key);

  // 吊链
  if (!title) for (const x of [-1, 1]) for (const z of [-1, 1]) { const m = new THREE.Mesh(G.tube([[x * 2.3, 1.8, z * 1.45], [x * 1.1, 4.3, z * 0.7], [0, 6.4, 0]], 0.045, 10, 5), mat('steelDark')); m.name = 'sling'; root.add(m); }
  const slings = root.children.filter((c) => c.name === 'sling');
  const LINKS = 46, chain = new THREE.InstancedMesh(G.tor(0.2, 0.055, 6, 12), mat('steelDark'), LINKS); chain.frustumCulled = false; if (!title) scene.add(chain);
  const TOP = 21, HANG = V(0, 9.2, -14), LAND = V(0, 0.25, -5.6);
  const pulley = new THREE.Group(); if (!title) scene.add(pulley); k = new Kit(mat); k.add(G.cyl(0.8, 0.8, 0.24, 24), 'steelDark', [0, 0, 0], [0, 0, Math.PI / 2]).add(G.box(0.7, 1.4, 0.5, 0.1), 'rust', [0, 0.4, 0]); k.build(pulley);
  const light = title ? null : (() => { try { return game.stage.addLight?.({ type: 'point', pos: [0, 12, -12], color: 0xffc070, intensity: 24, distance: 20 }); } catch { return null; } })();
  let sway = 0, playing = 0, glow = 0, landed = title, hookY = 0;
  const cols = [];
  function layChain() {
    const x0 = root.position.x, z0 = root.position.z, y0 = root.position.y + 6.4 + hookY; let n = 0;
    for (let i = 0; i < LINKS; i++) { const y = y0 + i * 0.32; if (y > TOP) break; d.position.set(x0 * 0.9, y, z0); d.rotation.set(0, (i % 2) * Math.PI / 2, 0); d.scale.set(1, 1.15, 1); d.updateMatrix(); chain.setMatrixAt(n++, d.matrix); }
    chain.count = n; chain.instanceMatrix.needsUpdate = true; pulley.position.set(x0, TOP, z0);
  }
  if (!title) { root.position.copy(HANG); layChain(); }
  return {
    root, get pos() { return root.position; }, key, dancer,
    keyPos: (o) => o.set(0, 1.02, D / 2 + 0.9).applyQuaternion(root.quaternion).add(root.position),
    *descend() { for (let t = 0; t < 4.4;) { t += yield; const e = smoothstep(t / 4.4, 0, 1); root.position.lerpVectors(HANG, LAND, e); root.position.y = lerp(HANG.y, LAND.y, e * e * (0.4 + 0.6 * e)); sway = (1 - e) * 1.6; layChain(); } },
    land() {
      if (landed) return; landed = true; root.position.copy(LAND); root.rotation.set(0, 0, 0); sway = 0;
      cols.push(game.world.addBox({ pos: [LAND.x, 1.05, LAND.z], size: [W, 1.9, D], data: { surface: 'wood', noCam: true } })); game.audio.sfx?.('bossStomp', { pos: root.position, volume: 0.6, pitch: 1.4 }); try { game.fx.land(root.position, 1); } catch { /* 可缺 */ } slings.forEach((s) => (s.visible = false));
    },
    turn(a) { key.rotation.z -= a; drum.rotation.x += a * 0.3; dancer.rotation.y += a * 0.15; },
    wake(p) { glow = p; },
    play() { playing = 1; glow = 1; },
    update(dt, t) {
      if (!landed) { root.rotation.z = Math.sin(t * 0.7) * (0.02 + sway * 0.05); root.rotation.y = Math.sin(t * 0.35) * (landed ? 0 : 0.12) * Math.min(1, root.position.y / 4); }
      else if (!title && hookY < 16) { hookY += dt * 6; layChain(); }
      if (playing) { drum.rotation.x += dt * 0.9; dancer.rotation.y += dt * 1.7; key.rotation.z += dt * 0.7; }
      skin.emissiveIntensity += (glow * 0.1 - skin.emissiveIntensity) * dt * 2; silk.emissiveIntensity = skin.emissiveIntensity;
      if (light) { light.position.set(root.position.x + 1.2, root.position.y + 3.8, root.position.z + 3.2); light.intensity = 24 + glow * 26 + (playing ? Math.sin(t * 3) * 3 : 0); }
    },
  };
}
