// 司晨战：① 转风向、撒铁羽毛 ② 俯冲、撞避雷针 ③ 旋风。擂台圆心在世界原点。
import * as THREE from 'three';
import { Kit, G } from './ch3-boss.js';
import { V, PI, TAU, clamp, lerp, ease, turnTo, flat, pick, rnd, reseed } from './ch6-set.js';
import { createRooster } from './ch6-rooster.js';

const NAME = '司晨 · 屋顶管理员', RAD = 13, AXIS = V(0, 3.2, 0);
const ORBIT = 8.4; // 旋风里绕他的半径

export function createBattle(K) {
  const { game, set, M, mat, players, bubu, tie, sfx, FX, say, tools, S } = K, scene = game.scene, { audio, ui } = game;
  const R = createRooster(K), rand = (a, b) => a + Math.random() * (b - a);
  const st = { on: false, phase: 0, state: '', hp: 1, hits: 0, shield: 3, ease: 0, fails: 0, log: [], over: false, finished: false, back: 0, prey: null, grind: false, blow: 0, fin: 0, spin: 0 };
  const setState = (s) => { st.state = s; st.log.push(`${game.time.toFixed(1)} P${st.phase} ${s}`); if (st.log.length > 400) st.log.shift(); };
  const slow = () => 1 + st.ease * 0.18, wide = () => 1 + st.ease * 0.35, alive = () => players.filter((p) => p.alive);
  const bar = () => ui.bossBar?.({ name: NAME, hp: Math.max(0, st.hp), phase: Math.max(1, st.phase) });
  let barkAt = -9; const bark = (text, force) => { if (!force && game.time - barkAt < 5) return; barkAt = game.time; say('rooster', text, 1.7); R.kick({ jaw: 6, neck: -2 }); };
  // 只跟这一场有关的协程，重来时一起丢掉
  let brain = null, tasks = [], next = null; const step = (g, dt) => { try { return g.next(dt).done; } catch (e) { console.error('ch6 boss', st.state, e); return true; } };
  const run = (g) => { tasks.push(g); g.next(0); return g; }, wait = K.wait;

  const rods = buildArena();

  // ---------- 地面标记：圆、长条 ----------
  const markMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { uP: { value: 0 }, uA: { value: 1 }, uC: { value: new THREE.Color(2.6, 0.42, 0.1) }, uRect: { value: 0 }, uT: set.windU.uT, uS: { value: new THREE.Vector2(1, 1) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vUv; uniform float uP,uA,uRect,uT; uniform vec3 uC; uniform vec2 uS;
      void main(){ vec2 p=(vUv-.5)*2.; float a;
        if(uRect<.5){ float r=length(p); if(r>1.) discard; a=smoothstep(.07,0.,abs(r-.93))+smoothstep(uP,uP-.06,r)*.42+step(.0,sin(atan(p.y,p.x)*12.+uT*3.))*smoothstep(.05,0.,abs(r-.78))*.5+.1; }
        else { vec2 d=(1.-abs(p))*uS; float e=min(d.x,d.y); a=smoothstep(.16,.04,e)+step(.55,fract((vUv.y*uS.y*2.-abs(p.x)*uS.x)*.45-uT*1.6))*.26*step(vUv.y,max(uP,.02)+.02)+.1; }
        gl_FragColor=vec4(uC,a*uA*.85); }` });
  const disk = new THREE.PlaneGeometry(2, 2); disk.rotateX(-PI / 2); const markers = Array.from({ length: 12 }, () => { const m = new THREE.Mesh(disk, markMat()); m.visible = false; m.renderOrder = 3; scene.add(m); return m; });
  function mark(x, z, r, { rect = 0, len = 1, yaw = 0, color = [2.6, 0.42, 0.1] } = {}) { const m = markers.find((q) => !q.visible) ?? markers[0], u = m.material.uniforms; m.visible = true; m.position.set(x, 0.07, z); m.rotation.y = yaw; m.scale.set(r, 1, rect ? len / 2 : r); u.uRect.value = rect; u.uP.value = 0; u.uS.value.set(r, rect ? len / 2 : r); u.uC.value.setRGB(...color); return { m, set p(v) { u.uP.value = v; }, at(a, b) { m.position.x = a; m.position.z = b; }, off() { m.visible = false; } }; }

  // ---------- 地上的风向：一整片会流动的箭头 ----------
  const floorU = { uT: set.windU.uT, uDir: { value: new THREE.Vector2(1, 0) }, uA: { value: 0 }, uC: { value: new THREE.Color(2.4, 1.3, 0.3) }, uM: { value: 0 } };
  const floorG = new THREE.CircleGeometry(RAD - 0.7, 64); floorG.rotateX(-PI / 2);
  const floor = new THREE.Mesh(floorG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: floorU, vertexShader: 'varying vec2 vP; void main(){ vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 vP; uniform vec2 uDir; uniform float uA,uM; uniform vec3 uC; void main(){ vec2 s=vec2(-uDir.y,uDir.x); float a=dot(vP,uDir), b=dot(vP,s); float col=floor(b/2.6+.5); float x=(b-col*2.6)/1.3; float y=fract((a-uM)/4.2+fract(col*.37)); float ch=smoothstep(.09,.05,abs(y-.55+abs(x)*.28))*smoothstep(.62,.52,abs(x)); float r=length(vP)/12.3; gl_FragColor=vec4(uC,ch*uA*smoothstep(1.,.8,r)*smoothstep(.16,.24,r)*.75); }' }));
  floor.position.y = 0.05; floor.renderOrder = 2; scene.add(floor);

  // ---------- 铁羽毛 ----------
  const FN = 20, fGeo = (() => { const s = new THREE.Shape(); s.moveTo(0, -0.9); s.quadraticCurveTo(0.34, -0.2, 0.2, 0.55); s.lineTo(0, 1.0); s.lineTo(-0.2, 0.55); s.quadraticCurveTo(-0.34, -0.2, 0, -0.9); const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.02, bevelSegments: 1 }); g.rotateX(PI / 2); return g; })();
  const fMat = new THREE.MeshStandardMaterial({ color: 0xd88a5c, metalness: 0.7, roughness: 0.35, emissive: 0xff6a20, emissiveIntensity: 0.6 }), fMesh = new THREE.InstancedMesh(fGeo, fMat, FN); fMesh.frustumCulled = false; fMesh.castShadow = true; fMesh.visible = false; scene.add(fMesh);
  const feathers = Array.from({ length: FN }, (_, i) => ({ i, mode: 'off', p: V(), v: V(), t: 0, roll: 0 })), dm = new THREE.Object3D();
  const aimPt = V(); const bossAim = () => (st.phase === 1 ? aimPt.set(0, 2.6, 0) : aimPt.copy(R.pos).setY(R.pos.y + 1.6));
  feathers.forEach((f) => tools.thing({ pos: () => f.p, r: 0.9, w: 0.55, angle: 1.15, on: () => f.mode === 'fly' || f.mode === 'stuck' || f.mode === 'hang', blow: (dt, pw) => { f.push = (f.push ?? 0) + dt * pw; if (f.push > 0.09) { f.mode = 'back'; f.t = 0; f.push = 0; sfx('featherClang', f.p, 0.8, 1.5); FX('sparks', f.p, null, 6); game.vibrate(1, 25); } } }));
  function feather(from, mode = 'hang') { const f = feathers.find((q) => q.mode === 'off') ?? feathers.find((q) => q.mode === 'stuck'); if (!f) return null; f.mode = mode; f.p.copy(from); f.v.set(0, 0, 0); f.t = 0; f.push = 0; f.roll = Math.random() * TAU; return f; }
  const clearFeathers = () => feathers.forEach((f) => (f.mode = 'off'));
  const chestOf = (p, o) => o.set(p.pos.x, p.pos.y + 0.7, p.pos.z), _a = V(), _b = V(), _c = V();
  function updateFeathers(dt) {
    let any = false;
    for (const f of feathers) {
      dm.scale.setScalar(f.mode === 'off' ? 0 : 1); if (f.mode !== 'off') {
        any = true; f.t += dt;
        if (f.mode === 'fly') {
          f.p.addScaledVector(f.v, dt); f.roll += dt * 9; _b.copy(f.v).normalize();
          for (const p of alive()) { if (f.mode !== 'fly' || chestOf(p, _a).distanceTo(f.p) > 0.95) continue; const hold = st.phase === 3 ? p === bubu && bubu.toolOn : tools.blocked(p, _b); if (hold) { f.mode = 'stuck'; f.t = 0; f.p.addScaledVector(_b, -0.8); sfx('featherClang', f.p, 1); FX('sparks', f.p, null, 10); game.vibrate(0, 40); st.blocks = (st.blocks ?? 0) + 1; if (st.phase === 3) { f.mode = 'off'; } } else if (p.hurt(1, _c.copy(f.p).addScaledVector(_b, -1))) f.mode = 'off'; }
          if (bubu.alive && f.mode === 'fly' && st.phase < 3) { chestOf(bubu, _a).addScaledVector(tools.shieldDir, 0.9); if (_a.distanceTo(f.p) < 1.25 && tools.blocked(bubu, _b)) { f.mode = 'stuck'; f.t = 0; sfx('featherClang', f.p, 1); FX('sparks', f.p, null, 10); game.vibrate(0, 40); st.blocks = (st.blocks ?? 0) + 1; } }
          if (f.mode === 'fly' && f.p.y < 0.35 && f.v.y < 0 && Math.hypot(f.p.x, f.p.z) < RAD) { f.mode = 'stuck'; f.t = 0; sfx('featherClang', f.p, 0.4, 0.8); } if (Math.hypot(f.p.x, f.p.z) > RAD + 3 || f.p.y < -3 || f.t > 4) f.mode = 'off';
        } else if (f.mode === 'stuck') { f.p.y += (0.75 - f.p.y) * Math.min(1, dt * 12); f.v.set(0.1, -1, 0.1); if (f.t > 4.2) { f.mode = 'off'; } } // 插在地上一会儿，也能吹回去
        else if (f.mode === 'back') { _b.copy(bossAim()).sub(f.p); const d = _b.length(); f.v.copy(_b.normalize()).multiplyScalar(22); f.p.addScaledVector(f.v, dt); f.roll += dt * 16; if (Math.random() < 0.5) FX('sparks', f.p, null, 1); if (d < 1.5) { f.mode = 'off'; onReturn(f.p); } else if (f.t > 2) f.mode = 'off'; }
        dm.position.copy(f.p); if (f.v.lengthSq() > 0.01) dm.lookAt(_c.copy(f.p).add(f.v)); else dm.rotation.set(0, f.roll, 0); dm.rotateZ(f.roll * (f.mode === 'stuck' ? 0 : 1)); // 羽尖朝飞行方向
        if (f.mode === 'stuck') dm.rotateX(Math.sin(f.t * 40) * 0.2 * Math.exp(-f.t * 5));
      }
      dm.updateMatrix(); fMesh.setMatrixAt(f.i, dm.matrix);
    }
    fMesh.visible = any; if (any) fMesh.instanceMatrix.needsUpdate = true;
  }
  function onReturn(at) {
    FX('sparks', at, null, 22); FX('feathers', at, 6); sfx('clang', at, 0.9, 1.2); game.shake(0.18, at); R.kick({ roll: rand(-3, 3), pitch: -2 });
    if (st.phase === 1 && st.shield > 0 && st.canBreak) { st.shield--; R.setShield(st.shield * 2); bark(pick(['那是我的羽毛！', '禁止退货！', '毁坏公物，罚款！'])); if (st.shield === 0) { sfx('bossBreak', at, 0.8, 1.2); game.slowmo?.(0.3, 0.3); game.shake(0.5); } }
  }

  // ---------- 受击 ----------
  function damage(v, at, big) { st.hp -= v; st.hits++; bar(); R.kick({ pitch: -7, neck: -6, head: 5, jaw: 9, roll: rand(-6, 6) }); R.eye = 6; run((function* () { yield* wait(0.3); R.eye = 2.4; })()); sfx('roosterHurt', at, 1, rand(0.95, 1.1)); sfx('clang', at, 0.7); FX('sparks', at, null, big ? 40 : 26); FX('feathers', at, big ? 16 : 9); FX('burst', at, '#ffc070', big ? 30 : 18); FX('paper', at, 6); game.slowmo?.(0.25, big ? 0.22 : 0.12); game.shake(big ? 0.55 : 0.3, at); }
  const OW = ['放肆！那是转轴！', '哎哟！……我是说，警告一次！', '本屋顶规定：不许戳！', '轻点！那里本来就疼！'];

  // ---------- 第一阶段 ----------
  const lifts = [[4.6, 4.6], [-4.6, 4.6], [4.6, -4.6], [-4.6, -4.6]].map(([x, z]) => tools.lift(x, z, 0, 7.6, 1.9, () => st.vents, { puff: true, v: 6.5 })), cols = lifts.map((l) => K.flight.column(l.x, 0.1, l.z, 1.6, 7.5));
  tools.gust.zone = ((old) => (p) => (st.on ? Math.hypot(p.pos.x, p.pos.z) < RAD + 1 && p.pos.y < 9 : old?.(p)))(null);
  const DIRS = [0, 1, 2, 3].map((i) => i * PI / 2);
  function* windBlow(dirYaw, warn, blow, power) { // 预示 → 吹
    const g = tools.gust, dx = Math.sin(dirYaw), dz = Math.cos(dirYaw); floorU.uDir.value.set(dx, dz); g.speed = 5; g.air = 6.4; sfx('weatherSpin', R.pos, 0.9);
    const y0 = R.yaw, dy = turnTo(R.yaw, dirYaw); for (let t = 0; t < warn;) { t += yield; const k = Math.min(1, t / 0.7); R.yaw = y0 + dy * ease(k); if (k >= 1 && !st.locked) { st.locked = 1; sfx('clang', R.pos, 0.4, 0.7); } g.dir.set(dx, 0, dz); g.warn = k; floorU.uA.value = 0.35 + 0.5 * k; floorU.uC.value.setRGB(2.4, 1.2, 0.25); floorU.uM.value += 0; }
    st.locked = 0; sfx('dash', V(), 1, 0.45); game.shake(0.15);
    for (let t = 0; t < blow;) { const dt = yield; t += dt; g.power = Math.min(power, t * 3) * (t > blow - 0.35 ? Math.max(0, (blow - t) / 0.35) : 1); g.warn = 1; floorU.uA.value = 1; floorU.uC.value.setRGB(0.5, 1.5, 2.4); floorU.uM.value += dt * 13; }
    g.power = g.warn = 0; for (let t = 0; t < 0.4;) { t += yield; floorU.uA.value = Math.max(0, 1 - t * 2.5); }
  }
  function* volley(dirYaw, n) { // 羽毛先抛到上风口悬着、亮一下，再顺着风射出来
    const d = V(Math.sin(dirYaw), 0, Math.cos(dirYaw)), s = V(d.z, 0, -d.x), list = []; setState('volley'); R.pose({ wing: 0.9, tail: 0.8, neck: -0.25, jaw: 0.6 }, 90, 0.5); sfx('featherClang', R.pos, 0.8, 0.7); FX('feathers', R.at(R.tailG, 0, 1.4, -1), 8);
    const ps = alive().length ? alive() : players; for (let i = 0; i < n; i++) { const p = ps[i % ps.length], off = i < ps.length ? 0 : rand(-1, 1) > 0 ? rand(2.2, 4.5) : -rand(2.2, 4.5), side = clamp(p.pos.x * s.x + p.pos.z * s.z + off, -10, 10), back = -Math.sqrt(RAD * RAD - side * side) + 0.5; const f = feather(R.pos.clone().setY(R.pos.y + 2)); if (!f) continue; f.home = V(s.x * side + d.x * back, 1.0, s.z * side + d.z * back); f.start = f.p.clone(); f.v.copy(d).multiplyScalar(0.2); const len = -back * 2; list.push({ f, m: mark(s.x * side, s.z * side, 0.55, { rect: 1, len, yaw: dirYaw + PI }), at: 1.15 * slow() + i * 0.16 }); }
    try {
      for (let t = 0; list.some((q) => !q.done) && t < 4;) { const dt = yield; t += dt; for (const q of list) { if (q.done) continue; const f = q.f; q.m.p = Math.min(1, t / q.at); if (f.mode !== 'hang') { q.done = true; q.m.off(); continue; } const k = Math.min(1, t / 0.6); f.p.lerpVectors(f.start, f.home, ease(k)); f.p.y += Math.sin(k * PI) * 4; f.roll += dt * (3 + 20 * Math.max(0, t - q.at + 0.4)); if (t >= q.at) { f.mode = 'fly'; f.t = 0; f.p.copy(f.home); f.v.copy(d).multiplyScalar(14.5 / slow()); sfx('dash', f.p, 0.5, 1.8); q.done = true; run((function* () { yield* wait(0.5); q.m.off(); })()); } } }
    } finally { list.forEach((q) => q.m.off()); }
    R.pose({}, 60, 0.6);
  }
  tools.threatFn = (p) => { // 纸伞自动朝向来袭的东西
    if (!st.on) return null; if (st.diveDir) return st.diveDir; let best = null, bd = 12; for (const f of feathers) if (f.mode === 'fly' || f.mode === 'hang') { const d = f.p.distanceTo(p.pos); if (d < bd && f.v.lengthSq() > 0.001) { bd = d; best = f.v; } }
    if (tools.gust.warn > 0 || tools.gust.power > 0) return tools.gust.dir; return best ? _d.copy(best).normalize() : null;
  }; const _d = V();
  function* window1() {
    setState('window-1'); st.canBreak = false; clearFeathers(); st.vents = true; let left = 10 * wide(), cd = 0, hits = 0; tools.gust.power = tools.gust.warn = 0; floorU.uA.value = 0; game.objective('布布：从热气口撑伞飞上去，撞转轴！铁铁：在下面吹她');
    R.pose({ pitch: 0.35, neck: 0.7, head: 0.5, wing: 0.25, roll: 0.15, brow: -0.4, jaw: 0.3 }, 40, 0.35); bark(pick(['护罩！我的护罩！', '谁准你们拆的？！', '本屋顶……暂停营业。']), true); if (!st.taught1) { st.taught1 = 1; say('bubu', '转轴露出来了！吹我上去！'); }
    try {
      while (left > 0 && hits < 2 && st.hits < 4) {
        const dt = yield; left -= dt; cd -= dt; R.yaw += dt * (1.2 + Math.sin(game.time * 3)); R.T.roll = Math.sin(game.time * 4) * 0.2; axisGlow(true);
        if (cd <= 0 && bubu.alive && !bubu.grounded && Math.hypot(bubu.pos.x, bubu.pos.z) < 2.3 && bubu.pos.y > 1.9 && bubu.pos.y < 9.4) { cd = 0.9; hits++; left = Math.max(left, 4.5); const a = Math.atan2(bubu.pos.x, bubu.pos.z); damage(1 / 12, V(0, 3.6, 0), hits === 2); bark(pick(OW)); bubu.launch([Math.sin(a) * 4.5, 7.5, Math.cos(a) * 4.5]); st.spinKick = 1; }
      }
      yield* wait(0.6);
    } finally { st.vents = false; axisGlow(false); }
    st.shield = 3; R.setShield(6); st.canBreak = true; R.pose({ neck: -0.3, jaw: 0.9, wing: 0.8 }, 90, 0.5); sfx('gear', R.pos, 0.8); sfx('bossRoar', R.pos, 0.4, 1.9); yield* wait(0.8); R.pose();
  }
  const axis = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.12, 10, 30), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.6, 0.4) })); axis.rotation.x = PI / 2; axis.position.copy(AXIS); axis.visible = false; scene.add(axis);
  const axisGlow = (on) => { axis.visible = on; if (on) { const s = 1 + Math.sin(game.time * 7) * 0.18; axis.scale.set(s, s, 1); axis.position.y = 3.3 + Math.sin(game.time * 3) * 0.25; } };
  function* phase1(skip) {
    st.hp = 1; st.hits = 0; st.shield = 3; R.setShield(6); st.canBreak = true; if (!skip) yield* intro1(); bar(); audio.music?.('roof'); audio.intensity?.(0.55);
    const goal = '铁铁：用“风扇”把铁羽毛吹回去  布布：用“纸伞”挡'; game.objective(goal); let last = -1;
    for (let c = 0; st.hits < 4; c++) {
      let i; do i = Math.floor(Math.random() * 4); while (i === last); last = i; setState('turn'); const y = DIRS[i] + PI * 0; if (c === 0) { say('tietie', '箭头指哪，风就往哪吹。'); } else if (c === 1) say('bubu', '铁铁，把羽毛给他吹回去！');
      const w = run(windBlow(y, 1.35 * slow(), 3.6, c ? 1 : 0.7)); void w; yield* wait(0.75); yield* volley(y, 3 + Math.min(2, c) - Math.min(1, st.ease)); yield* wait(0.5); if (st.shield > 0) { yield* wait(1.0); if (c > 0 && c % 2) { yield* drops(3 - Math.min(1, st.ease)); } }
      if (st.shield <= 0) { yield* K.until(() => tools.gust.power <= 0.05); yield* window1(); game.objective(goal); }
    }
    startPhase(2);
  }
  // 羽毛从天上掉下来：圆圈预警，落地后插着，能吹回去
  function* drops(n) {
    setState('drops'); R.pose({ wing: 1.0, flapA: 0.25, neck: -0.5, jaw: 0.8 }, 80, 0.5); R.flapSpeed = 16; bark(pick(['下冰雹喽——铁的！', '清场！清场！', '本屋顶规定：注意高空坠物。']));
    for (let i = 0; i < n; i++) { for (const p of alive()) run(drop(p.pos.x + p.vel.x * 0.5, p.pos.z + p.vel.z * 0.5)); const a = rand(0, TAU), r = Math.sqrt(Math.random()) * 11; run(drop(Math.cos(a) * r, Math.sin(a) * r)); yield* wait(0.75 * slow()); }
    R.flapSpeed = 0; R.pose(); yield* wait(0.7);
  }
  function* drop(x, z) {
    const r0 = Math.hypot(x, z); if (r0 > RAD - 1.2) { x *= (RAD - 1.2) / r0; z *= (RAD - 1.2) / r0; } if (r0 < 2.8) return; const m = mark(x, z, 1.0), f = feather(V(x, 18, z)), tel = 1.15 * slow(); if (!f) return m.off();
    try { for (let t = 0; t < tel;) { t += yield; m.p = t / tel; if (f.mode === 'hang') { f.p.y = 1 + 17 * (1 - (t / tel) ** 2); f.v.set(0, -1, 0.02); f.roll += 0.3; } } } finally { m.off(); }
    if (f.mode !== 'hang') return; sfx('featherClang', f.p, 0.7, rand(0.8, 1.2)); FX('sparks', V(x, 0.2, z), null, 8); for (const q of alive()) if (Math.hypot(q.pos.x - x, q.pos.z - z) < 1.05 && q.pos.y < 2) q.hurt(1, V(x + 0.1, 0, z)); f.mode = 'stuck'; f.t = 0;
  }

  // ---------- 第二阶段：飞 ----------
  const grindThing = tools.thing({ pos: () => _g.copy(R.pos).setY(R.pos.y + 1.3), r: 2.2, w: 0.2, angle: 2.4, on: () => st.grind || st.diving, blow: (dt, pw) => { st.blow += dt * pw; } }), _g = V(); void grindThing;
  function* flyTo(to, sec, face, high = 0) { const a = R.pos.clone(), y0 = R.yaw; for (let t = 0; t < sec;) { const dt = yield; t += dt; const k = Math.min(1, t / sec), e = ease(k); R.pos.lerpVectors(a, to, e); R.pos.y += Math.sin(k * PI) * high; if (face) { const f = typeof face === 'function' ? face() : face; R.yaw += turnTo(R.yaw, Math.atan2(f.x - R.pos.x, f.z - R.pos.z)) * Math.min(1, dt * 5); } else R.yaw = y0 + turnTo(y0, Math.atan2(to.x - a.x, to.z - a.z)) * Math.min(1, k * 4); } }
  const FLY = { wing: 1, flapA: 0.55, neck: 0.1, legs: 0.5 };
  function* dive(p) {
    setState('dive-warn'); R.onPole = false; R.flapSpeed = 11; R.pose(FLY, 70, 0.6); const a = Math.atan2(p.pos.x, p.pos.z) + PI + rand(-0.7, 0.7), from = V(Math.sin(a) * 15.5, 6.4, Math.cos(a) * 15.5); yield* flyTo(from, 1.1 * slow(), () => p.pos, 2);
    const tg = V(p.pos.x, 0, p.pos.z), dir = V(), m = mark(0, 0, 1.5, { rect: 1, len: 30 }), tel = 1.45 * slow(); R.pose({ ...FLY, pitch: -0.45, neck: -0.7, jaw: 1, flapA: 0.8 }, 80, 0.5); sfx('roosterCrow', R.pos, 0.9, 1.15); bark(pick(['本屋顶规定：靠边站！', '让开！公务飞行！', '啄你，是给你面子！'])); let hit = false, blocked = false;
    try {
      for (let t = 0; t < tel;) { const dt = yield; t += dt; m.p = t / tel; if (t < tel - 0.45 && p.alive) tg.lerp(_a.set(p.pos.x, 0, p.pos.z), Math.min(1, dt * 8)); dir.subVectors(tg, R.pos).setY(0).normalize(); const L = Math.hypot(tg.x - R.pos.x, tg.z - R.pos.z) + 9; m.m.position.set(R.pos.x + dir.x * L / 2, 0.07, R.pos.z + dir.z * L / 2); m.m.rotation.y = Math.atan2(dir.x, dir.z) + PI; m.m.scale.z = L / 2; m.m.material.uniforms.uS.value.y = L / 2; R.yaw += turnTo(R.yaw, Math.atan2(dir.x, dir.z)) * Math.min(1, dt * 8); if (t > tel - 0.6) st.diveDir = dir; }
      setState('dive'); st.diveDir = dir; st.diving = true; st.blow = 0; R.pose({ wing: 0.75, pitch: 0.5, neck: 0.55, jaw: 0.15, legs: 0.9 }, 160, 0.7); sfx('dash', R.pos, 1, 0.7); const seen = new Set(); let v = 8, gone = 0; const D = Math.hypot(tg.x - R.pos.x, tg.z - R.pos.z);
      while (gone < D + 13) {
        const dt = yield, b0 = st.blow; v = Math.min(20 / slow(), v + 40 * dt); const vv = b0 > 0.05 ? v * 0.6 : v; st.blow = Math.max(0, st.blow - dt * 0.5); gone += vv * dt; R.pos.x += dir.x * vv * dt; R.pos.z += dir.z * vv * dt; const k = clamp(gone / D, 0, 1.8); R.pos.y = k < 1 ? lerp(6.4, 0.55, ease(Math.min(1, k * 1.25))) : lerp(0.55, 7, ease(clamp((gone - D) / 12, 0, 1))); if (k > 1.05) { m.off(); R.T.pitch = -0.4; R.T.wing = 1; }
        if (Math.random() < 0.6) FX('dust', V(R.pos.x, 0.1, R.pos.z), 0.8);
        if (R.pos.y < 2.2 && bubu.alive && bubu.toolOn && tools.shield) { _a.set(bubu.pos.x - R.pos.x, 0, bubu.pos.z - R.pos.z); const al = _a.dot(dir); if (al > -0.5 && al < 3.2 && Math.abs(_a.x * dir.z - _a.z * dir.x) < 2 && tools.blocked(bubu, dir)) { blocked = true; break; } }
        for (const q of alive()) if (!seen.has(q) && R.pos.y < 3 && Math.hypot(q.pos.x - R.pos.x - dir.x * 1.2, q.pos.z - R.pos.z - dir.z * 1.2) < 1.45 && q.pos.y < 2.4) { seen.add(q); if (!tools.blocked(q, dir, 3.4)) hit = q.hurt(1, R.pos) || hit; }
      }
    } finally { m.off(); st.diving = false; if (!blocked) st.diveDir = null; }
    if (blocked) return yield* grind(dir); R.pose(FLY, 70, 0.6); if (hit) bark(pick(['记过一次！', '早说了靠边站！'])); return false;
  }
  function* grind(dir) { // 顶在伞上：铁铁这时候吹
    setState('window-2'); st.grind = true; st.blow = 0; st.diveDir = dir; sfx('clang', R.pos, 1, 0.8); sfx('umbrellaOpen', bubu.pos, 1, 0.6); game.shake(0.5, R.pos); game.slowmo?.(0.35, 0.18); FX('shockwave', V(bubu.pos.x, 1, bubu.pos.z), 3, '#ffe0b0'); if (!st.taught2) { st.taught2 = 1; say('bubu', '顶住了！铁铁，吹他！'); } game.objective('布布别松手！铁铁：用“风扇”吹他！');
    R.pose({ wing: 1, flapA: 0.9, pitch: -0.1, neck: 0.35, jaw: 0.5, legs: 0.8 }, 120, 0.5); R.flapSpeed = 26; let left = 2.6 * wide(), ok = false;
    try { while (left > 0) { const dt = yield; left -= dt; if (!bubu.alive || !bubu.toolOn) break; bubu.pos.addScaledVector(dir, dt * 1.3); const r = Math.hypot(bubu.pos.x, bubu.pos.z); if (r > RAD - 1) { bubu.pos.x *= (RAD - 1) / r; bubu.pos.z *= (RAD - 1) / r; } R.pos.set(bubu.pos.x - dir.x * 3.1, 0.65, bubu.pos.z - dir.z * 3.1); R.yaw = Math.atan2(dir.x, dir.z) + Math.sin(game.time * 30) * 0.05; if (Math.random() < 0.7) FX('sparks', V(bubu.pos.x - dir.x * 1.1, 1.2, bubu.pos.z - dir.z * 1.1), null, 3); game.vibrate(0, 20); if (st.blow > 0.32) { ok = true; break; } } } finally { st.grind = false; st.diveDir = null; }
    if (!ok) { R.flapSpeed = 11; R.pose(FLY, 70, 0.6); bark('哼，雨伞！雕虫小技！'); if (bubu.alive) bubu.launch([dir.x * 5, 6, dir.z * 5]); game.objective(OBJ2); return false; }
    // 被吹飞：顺着风扇方向，撞上最近的避雷针
    setState('blown'); const fd = tools.fanDir.clone().setY(0).normalize(); let rod = rods[0], best = -9; for (const q of rods) { const s = _a.set(q.x - R.pos.x, 0, q.z - R.pos.z).normalize().dot(fd) - Math.hypot(q.x - R.pos.x, q.z - R.pos.z) * 0.02; if (s > best) { best = s; rod = q; } }
    sfx('launch', R.pos, 1, 0.7); game.shake(0.4); const a0 = R.pos.clone(), y0 = R.yaw; R.pose({ wing: 0.8, flapA: 1, roll: 0.8, neck: -0.8, jaw: 1.1, brow: -0.5 }, 90, 0.4); bark('哎——哎——方向！我的方向！', true);
    for (let t = 0; t < 0.75;) { t += yield; const k = Math.min(1, t / 0.75); R.pos.lerpVectors(a0, _a.set(rod.x, 6.3, rod.z), k); R.pos.y += Math.sin(k * PI) * 2; R.yaw = y0 + k * 9; }
    sfx('clang', R.pos, 1, 0.6); set.flash(1.4, V(rod.x + 6, 60, rod.z - 8), V(rod.x, 8, rod.z)); FX('lightning', V(rod.x - 4, 55, rod.z - 4), V(rod.x, 8, rod.z)); sfx('thunder', R.pos, 1); damage(1 / 9, R.pos.clone().setY(7.5), true); st.zap = 0.9; R.shake = 0.25; R.pose({ wing: 1.1, flapA: 0, neck: -0.9, jaw: 1.2, tail: 1.2, brow: -0.6 }, 260, 0.4); say(...pick([['tietie', '避雷针。安装规范，效果良好。'], ['bubu', '外焦里嫩！'], ['rooster', '停——电——了？']]));
    yield* wait(1.0); R.shake = 0; R.pose({ pitch: 0.7, neck: 0.9, wing: 0.2, jaw: 0.3 }, 40, 0.4); FX('smoke', R.pos.clone().setY(7.5)); const y1 = R.pos.y; for (let t = 0; t < 0.6;) { t += yield; R.pos.y = lerp(y1, 5.4, ease(Math.min(1, t / 0.6))); } yield* wait(0.5); R.flapSpeed = 11; R.pose(FLY, 60, 0.6); game.objective(OBJ2); return true;
  }
  const OBJ2 = '他俯冲时：布布按住“纸伞”顶住，铁铁用“风扇”吹飞他';
  const target = () => { const a = alive(); if (a.length < 2) return a[0] ?? bubu; st.turn = 1 - (st.turn ?? 1); return a[st.turn]; };
  function* phase2(skip) {
    st.hp = 2 / 3; st.hits = 0; setState('intro-2'); R.setShield(0); tools.gust.power = tools.gust.warn = 0; floorU.uA.value = 0;
    if (!skip) yield* K.cine([
      { from: [-7, 2.4, 10], to: [-5.4, 3, 8.6], look: [0, 7.4, 0], time: 2.8, onStart: () => { bark('铆钉松了……正好！', true); R.shake = 0.1; R.pose({ wing: 0.8, flapA: 0.6, neck: -0.5, jaw: 1 }, 60, 0.4); R.flapSpeed = 14; } },
      { from: [9, 2.2, 10], to: [11, 3, 12], look: [0, 7, 0], lookTo: [0, 11, -2], time: 3, onStart: () => { R.shake = 0; R.onPole = false; sfx('bossBreak', R.pos, 0.7, 1.4); sfx('roosterCrow', R.pos, 1); FX('feathers', R.pos, 20); run(flyTo(V(0, 9.5, -3), 1.4, bubu.pos)); }, say: [['bubu', '他会飞？！'], ['tietie', '铁皮的比重是七点八。不合理。']] },
    ]);
    R.shake = 0; R.onPole = false; R.flapSpeed = 11; R.pose(FLY, 70, 0.6); bar(); audio.intensity?.(0.75); game.objective(OBJ2); if (R.pos.y < 6) R.pos.set(0, 9, -4);
    if (!st.taughtB) { st.taughtB = 1; say('tietie', '他冲过来，你顶住。我来吹。'); }
    for (let c = 0; st.hits < 3; c++) { const ok = yield* dive(target()); if (st.hits >= 3) break; if (!ok && c % 3 === 2) { yield* flyTo(V(0, 8.5, 0), 0.9, () => alive()[0]?.pos ?? V(0, 0, 9)); yield* drops(2); } else yield* wait(0.3); if (ok && st.hits < 3 && c > 0) { yield* flyTo(V(0, 8.5, 0), 1, () => alive()[0]?.pos ?? V(0, 0, 9)); yield* drops(2 - Math.min(1, st.ease)); } }
    startPhase(3);
  }

  // ---------- 第三阶段：旋风 ----------
  const W = players.map((p, i) => ({ p, a: i ? 0.5 : -0.5, h: 3, va: 0, vh: 0, dash: 0, cd: 0, k: 0 }));
  const ride = (i) => (p, dt) => {
    const w = W[i], inp = p.input, shield = p === bubu && p.toolOn ? 0.55 : p.active ? 0.6 : 1; w.cd -= dt; if (inp.dash && w.cd <= 0) { w.dash = 0.2; w.cd = 0.6; w.dd = Math.abs(inp.x) > 0.2 ? Math.sign(inp.x) : 1; sfx('dash', p.pos); FX('dash', p.pos, V(Math.cos(w.a) * w.dd, 0, -Math.sin(w.a) * w.dd)); } w.dash -= dt;
    const ta = w.dash > 0 ? w.dd * 2.3 : inp.x * 0.98 * shield, th = -inp.y * 6 * shield + (inp.jumpDown ? 4.5 : 0); w.va += (ta - w.va) * Math.min(1, dt * 7); w.vh += (th - w.vh) * Math.min(1, dt * 6); w.a += (w.va + 0.13) * dt; w.h = clamp(w.h + w.vh * dt, 1.4, 9); w.k = Math.min(1, w.k + dt * 1.1);
    const o = W[1 - i]; if (o.p.alive && Math.abs(turnTo(w.a, o.a)) < 0.13 && Math.abs(w.h - o.h) < 1) w.a -= Math.sign(turnTo(w.a, o.a) || (i ? -1 : 1)) * dt * 0.9;
    const x = Math.sin(w.a) * ORBIT, z = Math.cos(w.a) * ORBIT, y = w.h + Math.sin(game.time * 2.2 + i * 2) * 0.18; if (w.k < 1) { p.pos.x = lerp(p.pos.x, x, w.k * 0.2); p.pos.y = lerp(p.pos.y, y, w.k * 0.2); p.pos.z = lerp(p.pos.z, z, w.k * 0.2); } else p.pos.set(x, y, z); p.yaw = w.a + PI + w.va * 0.3; p.vel.set(Math.cos(w.a) * w.va * ORBIT, w.vh, -Math.sin(w.a) * w.va * ORBIT);
  };
  const rides = [ride(0), ride(1)];
  function lift(on) { players.forEach((p, i) => { if (on) { if (p.rider !== rides[i]) { W[i].a = Math.atan2(p.pos.x, p.pos.z); W[i].h = Math.max(1.4, p.pos.y); W[i].k = 0; W[i].va = W[i].vh = 0; } p.stopTool(); p.gliding = null; p.rider = rides[i]; } else if (p.rider) { p.rider = null; } }); K.cps[7].killY = on ? -99 : -7; }
  // 旋风：两层锥面，云雾条纹
  const twU = { uT: set.windU.uT, uA: { value: 0 } }, twist = [[2.6, 7.6, 0.8], [9.6, 16, 0.5]].map(([r0, r1, a], i) => { const g = new THREE.CylinderGeometry(r1, r0, 24, 48, 10, true), m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: i ? THREE.BackSide : THREE.DoubleSide, uniforms: { ...twU, uK: { value: a }, uD: { value: i ? 0.55 : 1.4 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; vec3 p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }',
    fragmentShader: 'varying vec2 vUv; uniform float uT,uA,uK,uD; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); } void main(){ float u=vUv.x*6.2832; vec2 c=vec2(cos(u-uT*uD*1.6+vUv.y*5.),sin(u-uT*uD*1.6+vUv.y*5.)); float a=n(c*2.2+vec2(0.,vUv.y*5.))*.6+n(c*5.+vec2(3.,vUv.y*12.))*.4; a=smoothstep(.45,.85,a)*smoothstep(0.,.12,vUv.y)*smoothstep(1.,.6,vUv.y); gl_FragColor=vec4(vec3(.62,.72,.92),a*uA*uK*.5); }' })); m.position.y = 10.5; m.visible = false; m.renderOrder = 4; scene.add(m); return m; });
  // 跟着转的花盆、信箱：碰到掉血
  const junk = [0, 1, 2].map((i) => { const g = new THREE.Group(), k = new Kit(mat); if (i === 1) k.add(G.box(1.1, 1.0, 1.5, 0.2), 'paintRed').add(G.cyl(0.55, 0.55, 1.5, 18), 'paintRed', [0, 0.45, 0], [PI / 2, 0, 0]); else k.add(G.lathe([[0, -0.7], [0.55, -0.7], [0.8, 0.45], [0.92, 0.45], [0.92, 0.75], [0.75, 0.75], [0, 0.6]], 22), M.clay).add(G.sph(0.6, 10, 8), mat('paintTeal', { color: 0xa8d890 }), [0, 0.9, 0]); k.build(g); g.visible = false; scene.add(g); return { g, a: i * TAU / 3, h: [2.2, 5.2, 7.6][i], w: -(0.62 + i * 0.1), hit: 0 }; });
  function updateWhirl(dt) {
    const on = st.whirl ? 1 : 0; twU.uA.value += (on - twU.uA.value) * Math.min(1, dt * 1.6); twist.forEach((m) => (m.visible = twU.uA.value > 0.02));
    for (const j of junk) { j.g.visible = st.junk && st.whirl; if (!j.g.visible) continue; j.a += j.w * dt / slow(); const y = j.h + Math.sin(game.time * 0.9 + j.h) * 0.9; j.g.position.set(Math.sin(j.a) * ORBIT, y, Math.cos(j.a) * ORBIT); j.g.rotation.x += dt * 1.7; j.g.rotation.z += dt * 1.1; for (const p of alive()) if (p.pos.distanceTo(_a.copy(j.g.position).setY(y - 0.6)) < 1.35) { if (!(p === bubu && bubu.toolOn)) p.hurt(1, j.g.position); } }
    if (st.whirl && Math.random() < dt * 5) FX('paper', V(rand(-9, 9), rand(1, 9), rand(-9, 9)), 3);
  }
  const behind = (p) => { const w = W[p.id]; return Math.abs(turnTo(R.yaw + PI, w.a)); };
  const boltPos = V(), boltAt = () => R.at(R.bolt, 0, 0, -0.3, boltPos);
  const T = {
    boltN: game.target({ by: 'needle', kind: 'tap', pos: boltAt, range: 14, label: '戳尾巴上的插销', enabled: false, canUse: (p) => behind(p) < 1.05, onStart: () => { st.back += 0.5; sfx('clang', boltPos, 0.6, 1.5); FX('sparks', boltPos, null, 10); } }),
    boltM: game.target({ by: 'magnet', kind: 'hold', pos: boltAt, range: 14, label: '吹尾巴上的插销', enabled: false, canUse: (p) => behind(p) < 1.05, onHold: (p, dt) => { if (behind(p) > 1.25) return; st.back += dt / 0.95; st.jet = 0.15; if (Math.random() < 0.3) FX('sparks', boltPos, null, 3); } }),
    finN: game.target({ by: 'needle', kind: 'hold', pos: () => R.at(R.arrow, 0, 0, -4.4, _n), range: 16, label: '一起按：用伞钩住尾巴', enabled: false, onStart: () => (st.finA = game.time) }),
    finM: game.target({ by: 'magnet', kind: 'hold', pos: () => R.at(R.arrow, 0, 0, 4.4, _m), range: 16, label: '一起按：顶风吹箭头', enabled: false, onStart: () => (st.finB = game.time) }),
  }, _n = V(), _m = V(); const offT = () => { for (const k in T) T[k].enabled = false; };
  const jet = game.fx.gust?.() ?? null; if (jet) jet.visible = false; const hook = game.fx.thread?.() ?? null; if (hook) hook.visible = false;

  function* shoot(p, n) { // 瞄一下再连发
    const m = V(); R.pose({ wing: 0.9, neck: -0.45, jaw: 0.9, tail: 0.5 }, 90, 0.5); sfx('featherClang', R.pos, 0.6, 0.7); const list = []; for (let i = 0; i < n; i++) { const f = feather(R.at(R.head, 0, 0, 1)); if (f) list.push(f); }
    for (let t = 0; t < 0.75 * slow();) { t += yield; list.forEach((f, i) => { if (f.mode !== 'hang') return; R.at(R.head, (i - (n - 1) / 2) * 0.9, 1.2, 1.6, f.p); chestOf(p, m); f.v.subVectors(m, f.p).normalize().multiplyScalar(0.2); f.roll += 0.4; }); }
    for (let i = 0; i < list.length; i++) { const f = list[i]; if (f.mode === 'hang') { chestOf(p, m); m.addScaledVector(p.vel, 0.25); f.v.subVectors(m, f.p).normalize().multiplyScalar(11.5 / slow()); f.mode = 'fly'; f.t = 0; sfx('dash', f.p, 0.5, 1.8); R.kick({ neck: 5 }); } yield* wait(0.24); }
    R.pose({ wing: 0.6, flapA: 0.2 }, 60, 0.6);
  }
  function* chase(max) {
    let hits = 0, prey = target();
    for (let round = 0; round < 2 && hits < max; round++) {
      if (!prey.alive) prey = alive()[0] ?? prey; const other = players[1 - prey.id], tg = other.id ? T.boltM : T.boltN; setState(`chase-${prey.kind}`); st.back = 0; st.prey = prey;
      bark(prey.id ? '铁皮的！你的登记证呢？' : '毛茸茸的！别跑！', true); game.objective(prey.id ? '他盯上铁铁！布布：绕到他背后，戳尾巴上的插销' : '他盯上布布！铁铁：绕到他背后，按住“风扇”吹插销'); let cd = 1.0, ok = false, shooting = null, shots = 0;
      try {
        for (let t = 0; t < 13 * wide();) {
          const dt = yield; t += dt; cd -= dt; if (!prey.alive) break; tg.enabled = other.alive && t > 0.8; const w = W[prey.id], d = turnTo(R.yaw, w.a); R.yaw += clamp(d, -1.25 / slow() * dt, 1.25 / slow() * dt); R.pos.y += (clamp(prey.pos.y - 1.6, 2.4, 6) - R.pos.y) * Math.min(1, dt * 1.2);
          if (cd <= 0 && Math.abs(d) < 0.7) { cd = 2.5 * slow(); shots++; shooting = run(shoot(shots % 3 === 0 && other.alive ? other : prey, st.ease ? 2 : 3)); } if (st.back >= 1) { ok = true; break; }
        }
      } finally { tg.enabled = false; shooting?.return?.(); feathers.forEach((f) => { if (f.mode === 'hang') f.mode = 'off'; }); }
      if (!ok) { bark('转得倒挺齐！'); break; }
      hits++; setState('stagger'); damage(st.per3, R.at(R.bolt).clone(), true); bark(pick(['插销！那是出厂零件！', '谁在后面？！', '两边一起来？违规！']), true); R.pose({ pitch: 0.4, neck: 0.8, roll: 0.5, wing: 0.3, brow: -0.4 }, 50, 0.35); const y0 = R.yaw; for (let t = 0; t < 1.5;) { t += yield; R.yaw = y0 + ease(Math.min(1, t / 1.5)) * TAU; } R.pose({ wing: 0.6, flapA: 0.2 }, 60, 0.6); prey = other;
    }
    yield* wait(0.4);
  }
  function* finalStop() {
    st.hp = 0.03; bar(); game.objective('“纸伞”“风扇”一起按住，让他停下来！'); say('tietie', '一头钩住，一头顶住。一起！');
    for (;;) {
      setState('final'); st.finA = st.finB = null; st.fin = 0; clearFeathers(); R.pose({ wing: 1.1, flapA: 0.3, neck: -0.4, jaw: 1, tail: 1 }, 90, 0.5); R.flapSpeed = 20; bark('停不下来……停不下来了！', true); let ok = false;
      try {
        for (let t = 0; t < 15 * wide();) {
          const dt = yield; t += dt; T.finN.enabled = T.finM.enabled = true; const a = bubu.active === T.finN, b = tie.active === T.finM; const n = (a ? 1 : 0) + (b ? 1 : 0); st.fin = clamp(st.fin + (n === 2 ? dt / 1.5 : -dt * 0.4), 0, 1); st.spin = lerp(n ? 5 : 7.5, 0.6, st.fin); R.yaw += st.spin * dt; R.shake = 0.08 + (n ? 0.12 : 0); R.pos.y += (4.4 - R.pos.y) * dt; if (b) st.jet = 0.1; if (n === 2) { if (Math.random() < 0.5) FX('sparks', R.at(R.arrow, 0, 0, -4.2, _c), null, 4); game.shake(0.06); } if (n === 1 && !st.finHint) { st.finHint = 1; say(a ? 'bubu' : 'tietie', a ? '一个人拉不住！铁铁，吹！' : '推力不足。布布，请钩住。'); }
          if (st.fin >= 1) { ok = true; break; }
        }
      } finally { offT(); R.shake = 0; }
      if (ok) return; bark('谁……谁来管管我！'); yield* shoot(target(), 3); yield* wait(0.8);
    }
  }
  function* phase3(skip, final) {
    st.hp = 1 / 3; st.hits = 0; st.per3 = (1 / 3 - 0.03) / 4; setState('intro-3'); R.setShield(0); R.onPole = false; R.flapSpeed = 14; const up = () => { st.whirl = true; lift(true); set.mood({ hemi: ['#a6b4e0', '#54506a', 1.45], fog: ['#1d2844', 40, 220] }, 2); };
    if (!skip) yield* K.cine([
      { from: [-9, 3.4, 15], to: [-7.4, 4, 13], look: [0, 8.6, 0], time: 2.6, onStart: () => { R.pos.set(0, 6.5, 0); R.pose({ wing: 1.1, neck: -0.6, jaw: 1.1 }, 50, 0.4); sfx('roosterCrow', R.pos, 1, 0.85); set.flash(1.2, V(-30, 80, -60), V(-20, 0, -60)); bark('好！那就，谁也别想站稳！', true); } },
      { from: [16, 4, 18], to: [19, 9, 20], look: [0, 4, 0], lookTo: [0, 6, 0], time: 3.4, onStart: () => { up(); st.spinCut = 1; sfx('swing', V(), 1, 0.4); game.shake(0.6); }, say: [['bubu', '我脚下没了！'], ['tietie', '你本来也常常没有。']] },
    ]);
    st.spinCut = 0; R.pos.set(0, 5, 0); up(); st.junk = true; bar(); audio.intensity?.(1); R.pose({ wing: 0.6, flapA: 0.2 }, 60, 0.6); if (!skip) say('tietie', '左右绕圈，上下升降。冲刺也能用。'); yield* wait(1.1);
    if (!final) for (let c = 0; st.hits < 4; c++) yield* chase(4 - st.hits);
    st.junk = false; yield* finalStop(); startPhase('ending');
  }
  function* ending() {
    setState('ending'); st.over = true; game.respawnTime = 1.6; ui.bossBar?.(null); players.forEach((p, i) => { if (!p.alive) { p.reset(game.spawnPoint(i)); } }); audio.intensity?.(0.2); game.slowmo?.(0.3, 0.8); FX('shockwave', R.pos.clone(), 9, '#fff0d0'); sfx('clang', R.pos, 1, 0.5); game.shake(0.8);
    yield* K.finale.run(R, st, { lift, setState }); st.finished = true; setState('done'); game.finishChapter(); for (;;) yield;
  }
  const L = (...a) => a;
  function* intro1() {
    R.reset(); R.yaw = 0.4;
    yield* K.cine([
      { from: [-5.4, 2.0, 15.5], to: [-4.4, 1.9, 14.6], look: [0, 1.6, 7.5], lookTo: [0, 5.2, 0], time: 3.2, onStart: () => { R.pose({ neck: 0.5, head: 0.3 }, 30, 0.8); }, say: L('bubu', '标签！在他窝里！') },
      { from: [5.4, 3.2, -8.5], to: [4.2, 3.6, -9.5], look: [0, 1.4, -15.5], time: 2.8, onStart: () => FX('paper', V(0, 2.4, -15), 14), say: L('tietie', '信、作业、彩票……还有我们的半张。') },
      { from: [-3.6, 8.2, 8.4], to: [-2.6, 8.0, 7.0], look: [0, 8.2, 0.4], time: 3.2, onStart: () => { R.pose({ neck: -0.35, jaw: 0.6, wing: 0.35, brow: 0.5 }, 60, 0.4); sfx('weatherSpin', R.pos); run((function* () { const y0 = R.yaw; for (let t = 0; t < 1;) { t += yield; R.yaw = y0 + turnTo(y0, 0) * ease(Math.min(1, t)); } })()); }, say: L('rooster', '站住。本屋顶禁止降落。') },
      { from: [3, 1.5, 4.6], to: [2.4, 1.6, 5.2], look: [0, 0.9, 8.6], time: 3, say: [L('tietie', '请问是哪一条规定？'), L('rooster', '第一条：屋顶归我。没有第二条。')] },
      { from: [-7, 5, 13], to: [-5, 6, 12], look: [0, 5.6, 0], time: 3, onStart: () => { set.flash(1.2, V(20, 80, -60), V(12, 0, -60)); R.pose({ wing: 1, neck: -0.7, jaw: 1.2, tail: 0.8 }, 70, 0.4); sfx('roosterCrow', R.pos, 1); game.shake(0.4); }, say: [L('bubu', '那半张是我们的！还来！'), L('rooster', '吹上来的，就是没人要的。')] },
    ]);
    R.pose(); yield* wait(0.5);
  }

  // ---------- 切换阶段 ----------
  function clean() {
    tasks.forEach((g) => g.return?.()); tasks = []; brain?.return?.(); brain = null; offT(); markers.forEach((m) => (m.visible = false)); clearFeathers(); lift(false); Object.assign(st, { vents: false, canBreak: false, grind: false, diving: false, diveDir: null, whirl: false, junk: false, blow: 0, back: 0, jet: 0, spinCut: 0, prey: null, locked: 0 }); axisGlow(false); tools.gust.power = tools.gust.warn = 0; tools.gust.dir.set(1, 0, 0); floorU.uA.value = 0; R.shake = 0; players.forEach((p) => { p.slow = 1; });
  }
  const startPhase = (n, o = {}) => { next = { n, ...o }; };
  function enter({ n, skip = false, respawn = false }) {
    clean(); const num = n === 'final' || n === 'ending' || n === 'home' ? 3 : n; if (num !== st.phase && !respawn) st.fails = 0; st.phase = num; st.over = n === 'ending' || n === 'home'; K.finale.skipTo = n === 'home' ? 'home' : null; setState('start'); if (respawn) { players.forEach((p) => p.reset(game.spawnPoint(p.id))); R.reset(); }
    brain = n === 1 ? phase1(skip) : n === 2 ? phase2(skip) : n === 3 ? phase3(skip) : n === 'final' ? phase3(true, true) : ending(); if (n === 'final') st.hits = 4;
  }
  let wiping = 0;
  game.on('wipe', () => { if (!st.on || st.over || wiping > 0) return; wiping = 1.3; setState('wipe'); st.fails++; if (st.fails >= 2) st.ease = Math.min(2, st.ease + 1); if (st.fails === 1) say('clock', '再来。天亮还早。'); else bark('记录在案：第' + '一二三四五六七八九十'[Math.min(9, st.fails - 1)] + '次。', true); });

  const hints = players.map(() => game.cameraHint({ pos: [0, 0, 0], radius: 60, yaw: PI, pitch: 0.27, dist: 10.5 })); hints.forEach((h) => (h.enabled = false));
  const shift = (on) => game.cameras.forEach(({ camera: c }) => { c.view = on ? { enabled: true, fullWidth: 1, fullHeight: 1, offsetX: 0, offsetY: -0.12, width: 1, height: 1 } : null; c.updateProjectionMatrix(); });
  game.on('finish', () => shift(false)); R.reset(); R.pose({ neck: 0.4, head: 0.2 }, 30, 0.8);

  const B = {
    st, R, T, rods, feathers, W, floor,
    show(mode) { if (mode === 'watch') { R.yaw = 0.5; R.pose({ neck: -0.3, jaw: 0.8, wing: 0.5, brow: 0.5 }, 50, 0.4); sfx('roosterCrow', R.pos, 0.8); } },
    start(n = 1, skip = false) { st.on = true; wiping = 0; game.respawnTime = 5; shift(true); hints.forEach((h) => (h.enabled = true)); startPhase(n, { skip, respawn: skip }); },
    stop() { if (!st.on) return; clean(); next = null; st.on = false; st.finished = false; st.over = false; ui.bossBar?.(null); shift(false); hints.forEach((h) => (h.enabled = false)); game.respawnTime = 1.6; R.reset(); },
    calm() { hints.forEach((h) => (h.enabled = false)); shift(false); },
    api: (jump) => ({ st, model: R, T, B, get state() { return st.state; }, get phase() { return st.phase; }, get hp() { return st.hp; }, get log() { return st.log; }, get ease() { return st.ease; }, get finished() { return st.finished; }, goto: jump }),
    update(dt, t) {
      { const c = K.viewCenter(); R.view = !st.on || game.cut || st.over || st.phase === 3 || st.state === 'dive' || st.state === 'window-2' ? null : Math.atan2(c.x - R.pos.x, c.z - R.pos.z); R.view2 = R.onPole ? 0.8 : 0.45; }
      const near = Math.min(bubu.pos.z, tie.pos.z) < 130 || game.cut; R.rig.visible = R.base.visible = near && Math.abs(bubu.pos.x) < 200; cols.forEach((m) => (m.visible = !!st.vents)); if (near) R.update(dt); if (!st.on) return;
      if (wiping > 0 && (wiping -= dt) <= 0) startPhase(st.phase === 3 && st.hits >= 4 ? 'final' : st.phase, { skip: true, respawn: true });
      if (next) { const n = next; next = null; enter(n); }
      if (brain && step(brain, dt)) { brain = null; if (!next && !st.finished) startPhase(st.phase, { skip: true, respawn: true }); }
      const list = tasks; tasks = []; const keep = list.filter((g) => !step(g, dt)); tasks = keep.concat(tasks);
      updateFeathers(dt); updateWhirl(dt); if (st.spinCut) R.yaw += dt * 5; st.jet = (st.jet ?? 0) - dt; tools.forceFan = st.jet > 0;
      if (jet) { jet.visible = st.jet > 0 && tie.alive; if (jet.visible) { const at = st.state === 'final' ? R.at(R.arrow, 0, 0, 4.4, _a) : boltAt(); tie.avatar.socket('tool').getWorldPosition(_b); jet.set(_b, _c.subVectors(at, _b).normalize(), _b.distanceTo(at), 1); } }
      if (hook) { hook.visible = bubu.active === T.finN && bubu.alive; if (hook.visible) hook.set(bubu.avatar.socket('tool').getWorldPosition(_b), R.at(R.arrow, 0, 0, -4.4, _a), 0); }
      if (st.zap > 0) { st.zap -= dt; if (Math.random() < 0.4) FX('sparks', R.pos.clone().add(V(rand(-1, 1), rand(0, 3), rand(-1, 1))), null, 5); }
      if (!K.ownLights) { const l = K.lamps[3]; l.position.copy(R.at(R.head, 0, 0.4, 1.8, _a)); l.color?.set?.('#ffb050'); l.intensity = R.eye * 9; }
      // 他的身子挡人；镜头对着他
      players.forEach((p, i) => {
        if (p.alive && p.grounded && !p.rider && p.pos.y > 1.1 && Math.hypot(p.pos.x, p.pos.z) < 2.6) { const a = p.pos.lengthSq() ? Math.atan2(p.pos.x, p.pos.z + 0.01) : 0; p.launch([Math.sin(a) * 5, 4, Math.cos(a) * 5]); } // 底座和杆顶不让站
        if (p.alive && !p.rider && !st.over) { const c = R.onPole ? _a.set(0, 0, 0) : R.pos, r = R.onPole ? 2.45 : 1.5; if (!R.onPole && R.pos.y < 2 && !st.grind) { const d = flat(p.pos, c) || 0.01; if (d < r) { p.pos.x += (p.pos.x - c.x) / d * (r - d) * 0.3; p.pos.z += (p.pos.z - c.z) / d * (r - d) * 0.3; } } }
        const h = hints[i]; if (st.over) return; h.pos.copy(p.pos); const f = st.phase === 2 && (st.state === 'dive' || st.state === 'dive-warn' || st.state === 'window-2') && flat(R.pos, p.pos) > 3.5 ? R.pos : _a.set(0, 0, 0), d = flat(f, p.pos); if (d > 2.2) h.yaw = Math.atan2(f.x - p.pos.x, f.z - p.pos.z);
        if (p.rider) { h.pitch = 0.32; h.dist = 10.5; } else { h.dist = clamp(14.2 - d * 0.2, 11.5, 13.4); h.pitch = clamp(0.25 - d * 0.009, 0.12, 0.23); }
      });
    },
  };
  return B;

  // ==================== 擂台：圆形铅皮屋顶、三根避雷针、纸窝 ====================
  function buildArena() {
    reseed(5); const b = set.section(20, -30), w = game.world; b.group.userData.z = [150, -40];
    b.add('lead', G.lathe([[0, -0.5], [RAD, -0.5], [RAD, 0], [0, 0]], 72)).add('lead', G.tor(RAD - 0.35, 0.28, 10, 72), [0, 0.12, 0], [PI / 2, 0, 0]).add('trim', G.lathe([[RAD - 1, -0.5], [RAD + 0.5, -0.5], [RAD + 0.7, -0.8], [RAD + 0.3, -1.4], [RAD - 0.6, -2.2], [RAD - 1, -2.2]], 72));
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; b.add('lead', G.box(0.18, 0.1, RAD - 3.2, 0.04), [Math.sin(a) * (RAD / 2 + 1), 0.02, Math.cos(a) * (RAD / 2 + 1)], [0, a, 0]); } b.add('lead', G.tor(6.6, 0.07, 6, 64), [0, 0.02, 0], [PI / 2, 0, 0]);
    b.add('brick', new THREE.CylinderGeometry(RAD - 1, RAD - 0.4, 44, 40, 1, true), [0, -24, 0], undefined, 1, 0.12); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + 0.3; b.at([Math.sin(a) * (RAD - 0.9), -8, Math.cos(a) * (RAD - 0.9)], [0, a, 0]).add('trim', G.box(2.8, 4, 0.5, 0.1), [0, 0, 0]).add('glowWin', new THREE.PlaneGeometry(2, 3.2), [0, 0, 0.27], undefined, 1, 0).add('trim', G.box(0.16, 3.2, 0.2, 0.03), [0, 0, 0.3]); }
    for (const [x, z] of [[4.6, 4.6], [-4.6, 4.6], [4.6, -4.6], [-4.6, -4.6]]) { b.add('iron', G.lathe([[0, 0], [1.4, 0], [1.4, 0.1], [1.2, 0.16], [0, 0.16]], 24), [x, 0, z]); for (let i = -2; i < 3; i++) b.add('tin', G.box(2.1 - Math.abs(i) * 0.32, 0.05, 0.14, 0.02), [x, 0.18, z + i * 0.4]); }
    w.addCylinder({ pos: [0, -1.5, 0], radius: RAD, height: 3, data: { surface: 'metal' } }); w.addCylinder({ pos: [0, 0.65, 0], radius: 2.3, height: 1.3, data: { surface: 'metal', noCam: true, noRay: true } }); w.addCylinder({ pos: [0, 3, 0], radius: 0.4, height: 3.6, data: { surface: 'metal', noCam: true, noRay: true } });
    for (let i = 0; i < 28; i++) { const a = (i + 0.5) / 28 * TAU; w.addBox({ pos: [Math.sin(a) * (RAD - 0.1), 0.25, Math.cos(a) * (RAD - 0.1)], size: [RAD * TAU / 28 + 0.1, 0.62, 0.5], rot: [0, a, 0], data: { surface: 'metal', noCam: true, noRay: true } }); }
    const list = [[2.35, 1], [-2.35, 2], [0.02 + PI, 3]].map(([a, i]) => { const x = Math.sin(a) * 11, z = Math.cos(a) * 11; if (i < 3) set.chimney(b, x, 0, z, { w: 2, d: 2, h: 3.2, pots: 1 }); else { set.chimney(b, x, 0, z, { w: 3.4, d: 1.8, h: 2.6, pots: 2 }); } b.add('iron', G.cyl(0.06, 0.1, 5, 8), [x + (i === 3 ? 0 : 0.7), 5.8, z]).add('brass', G.cone(0.16, 0.7, 10), [x + (i === 3 ? 0 : 0.7), 8.5, z]).add('brass', G.sph(0.24, 12, 8), [x + (i === 3 ? 0 : 0.7), 7.7, z]); return { x, z }; });
    // 烟囱后面的纸窝：信、作业、彩票
    const nest = new THREE.Group(); nest.position.set(0, 0, 0); b.group.add(nest); const cols = [0xf2e8d0, 0xd8e4ee, 0xf0d8a0, 0xe8c8bc], geo = new THREE.BoxGeometry(1, 0.02, 0.72), im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.85, color: 0xffffff }), 210), d = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < 210; i++) { const a = rnd(0, TAU), q = Math.pow(rnd(), 0.6), r = 1.2 + q * 2.4, ring = i < 150; d.position.set(Math.cos(a) * r, 0.9 + (ring ? Math.sin((r - 1.2) / 2.4 * PI) * 0.9 : 0.2) + rnd(0, 0.35), -16.4 + Math.sin(a) * r * 0.8); d.rotation.set(rnd(-0.6, 0.6), rnd(0, TAU), rnd(-0.6, 0.6)); d.scale.setScalar(rnd(0.6, 1.15)); d.updateMatrix(); im.setMatrixAt(i, d.matrix); c.setHex(pick(cols)); im.setColorAt(i, c); } im.castShadow = false; im.receiveShadow = true; nest.add(im);
    b.add('beam', G.cyl(3.4, 2.4, 1.6, 20), [0, 0.1, -16.4]).add('iron', G.box(0.5, 0.5, 5, 0.08), [-2, -1, -14.6], [0.5, 0, 0]).add('iron', G.box(0.5, 0.5, 5, 0.08), [2, -1, -14.6], [0.5, 0, 0]); for (let i = 0; i < 40; i++) { const a = rnd(0, TAU); b.add('wood', G.cyl(0.05, 0.04, rnd(1.6, 3), 5), [Math.cos(a) * 3, 0.7 + rnd(-0.4, 0.5), -16.4 + Math.sin(a) * 2.9], [rnd(-0.4, 0.4), -a + rnd(-0.3, 0.3), PI / 2 + rnd(-0.3, 0.3)]); }
    b.flush({ cast: ['brick', 'iron', 'clay', 'beam'] }); return list;
  }
}
