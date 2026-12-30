// 第六章三个新关卡（x6a / x6b / x6c）共用：布景 + 工具 + 协程 + 跳转 + 几种发光和烟雾的小着色器。
import * as THREE from 'three';
import { Kit, G, safeMats } from './ch3-boss.js';
import { createSet, V, PI, TAU, clamp, lerp, turnTo, ease, smoothstep, canvasTex, pick, HAND } from './ch6-set.js';
import { createTools } from './ch6-tools.js';

export { Kit, G, V, PI, TAU, clamp, lerp, turnTo, ease, smoothstep, canvasTex, pick, HAND };
export const damp = THREE.MathUtils.damp;
// 自己的随机数：布景每次都长一样
export const rng = (seed = 7) => (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); };

const ROOSTER = `<svg viewBox="0 0 64 64"><rect x="2" y="2" width="60" height="60" rx="30" fill="#2b3a4c"/>
<path d="M14 60c2-14 8-20 16-24l-4-12c-1-8 6-14 13-14s13 6 12 14l-5 12c5 6 7 14 7 24z" fill="#8a4a2c" stroke="#3a1c10" stroke-width="2"/>
<path d="M27 14c-3-6 1-9 4-6 1-6 6-6 7-1 3-4 8-2 6 3 3 0 4 4 1 6z" fill="#b3321f" stroke="#4a130b" stroke-width="1.6"/>
<path class="nw-mouth" d="M49 23l13 4-13 5z" fill="#d9a441" stroke="#5a3c10" stroke-width="1.4"/>
<path d="M46 32c4 2 4 9 0 10-4-1-5-7-3-10z" fill="#b3321f"/><circle cx="40" cy="22" r="5.4" fill="#ffe2a0" stroke="#3a1c10" stroke-width="1.6"/><circle class="nw-eye" cx="41.5" cy="22" r="2.6" fill="#1c0f08"/></svg>`;

// 关卡骨架。opts: { mood, rain, far }。返回 K：每关往 K.level(dt,t) 里写自己的逐帧逻辑，用 K.play(flow, restore) 开始
export function createKit(game, id, { mood, storm = 0.5, tools: useTools = true } = {}) {
  const { players, audio, fx, scene, stage, world } = game, [bubu, tie] = players; uniT.length = 0;
  game.speaker('rooster', { name: '司晨', svg: ROOSTER, voice: 'clock', pitch: 1.75 });
  const set = createSet(game), mat = safeMats(game), S = { step: '', log: [], cp: 0 };
  const K = { game, id, set, mat, M: set.M, S, players, bubu, tie, world, scene, fx, audio, lamps: [] };
  const sfx = K.sfx = (n, pos, volume = 1, pitch = 1) => audio.sfx?.(n, { pos, volume, pitch });
  const FX = K.FX = (n, ...a) => { try { fx[n]?.(...a); } catch (e) { if (!K.bad) { K.bad = 1; console.warn(id, 'fx', n, e); } } };
  K.say = (who, text, s) => { game.say(who, text, s); };
  const vc = V(); K.viewCenter = () => vc.addVectors(bubu.pos, tie.pos).multiplyScalar(0.5).setY(Math.max(bubu.pos.y, tie.pos.y) + 2.5);
  K.both = (f) => players.every((p) => p.alive && f(p));
  K.some = (f) => players.some((p) => p.alive && f(p));
  K.buzz = (ms, i) => { if (i === undefined) { game.vibrate(0, ms); game.vibrate(1, ms); } else game.vibrate(i, ms); };
  if (mood) set.mood(mood);

  // ---------- 协程：yield 一次等一帧，拿到 dt ----------
  let tasks = [], brain = null, next = null, flow = null, restore = null;
  const stepGen = (g, dt) => { try { return g.next(dt).done; } catch (e) { console.error(id, S.step, e); return true; } };
  K.run = (g) => { tasks.push(g); g.next(0); return g; };
  K.wait = function* (t) { while (t > 0) t -= yield; };
  K.until = function* (f) { while (!f()) yield; };
  K.tween = (sec, fn, done) => K.run((function* () { for (let t = 0; t < sec;) { t += yield; fn(Math.min(1, t / sec)); } done?.(); })());
  K.after = (sec, fn) => K.tween(sec, () => {}, fn);
  K.cine = function* (shots) { // 跳过过场时只触发每个镜头的开始动作
    if (game.fastCut) { for (const s of shots) { s.onStart?.(); yield* K.wait(0.05); } return; }
    const job = K.job = { dead: false }; shots = shots.map((s) => ({ ...s, onStart: () => { if (job.dead) game.cut.skip = true; else s.onStart?.(); } }));
    let done = false, t = 0; const max = shots.reduce((a, s) => a + (s.time ?? 3) + 7, 15); K.cutting = true;
    game.cutscene(shots).then(() => (done = true), () => (done = true)); while (!done && t < max) t += yield; K.cutting = false;
  };

  // ---------- 任务、提示、检查点 ----------
  let hintT = 0, hintI = 0, hints = [];
  K.step = (name, text, h = []) => { S.step = name; S.log.push(`${game.stats.time.toFixed(1)} ${name}`); game.objective(text); hintT = 0; hintI = 0; hints = h; };
  K.nudge = () => { hintT = 0; }; // 有进展就重新计时
  K.cps = [];
  K.checkpoint = (c) => { const o = game.checkpoint(c); o.radius = 0; K.cps.push(o); return o; };
  K.reach = (i) => { if (game.checkpointIndex >= i) return; game.checkpointIndex = i; const c = K.cps[i].pos; sfx('checkpoint', c); FX('burst', V(c.x, c.y + 1, c.z), '#ffd27a', 20); S.log.push(`${game.stats.time.toFixed(1)} cp${i}`); };
  let ending = false;
  K.end = function* (shots = []) { if (ending) return; ending = true; hints = []; game.ui?.clearSay?.(); if (shots.length) yield* K.cine(shots); game.finishChapter(); };

  // ---------- 工具 ----------
  const tools = K.tools = useTools ? createTools(game, K) : null;
  K.storm = storm ? audio.loop?.('storm') : null; K.storm?.volume?.(storm);
  game.on('finish', () => { tools?.stop(); K.storm?.stop?.(); K.onFinish?.(); });

  // 自己的一份材质：可以改着色器；照片贴图晚到时跟着换
  const follow = []; K.own = (name, over, patch, key = '') => {
    const s = game.mats.get(name, over), m = s.clone(); m.userData = {}; m.name = name; m.onBeforeCompile = (sh, r) => { s.onBeforeCompile.call(m, sh, r); patch?.(sh); }; m.customProgramCacheKey = () => (s.customProgramCacheKey?.() ?? '') + key;
    follow.push([m, s]); return m;
  };

  // 灯：一开始就建好，之后只改位置和亮度
  K.lamp = (o) => { const l = stage.addLight(o); K.lamps.push(l); return l; };
  K.solid = (pos, size, o = {}) => world.addBox({ pos, size, rot: o.rot, moving: o.moving, oneWay: o.oneWay, bounce: o.bounce, data: { surface: o.s ?? 'metal', noCam: o.noCam !== false, noRay: !!o.noRay, cover: !!o.cover } });
  // 分段：离得远就不画。near(cameraPos) 返回真才画；默认按 y 或 z 的距离
  const groups = []; K.group = (test) => { const g = new THREE.Group(); scene.add(g); if (test) groups.push([g, test]); const b = new set.Bag(g); b.group = g; return b; };
  K.show = (g, test) => { groups.push([g, test]); return g; };
  K.eyes = () => (game.cut ? [game.cut.camera.position] : game.shared ? [game.shared.camera.position] : [game.cameras[0].camera.position, game.cameras[1].camera.position]);

  // ---------- 每帧 ----------
  game.add({ update(dt, t) {
    if (dt <= 0) return;
    const list = tasks; tasks = []; const keep = list.filter((g) => !stepGen(g, dt)); tasks = keep.concat(tasks);
    if (next !== null) { const n = next; next = null; enter(n); }
    if (brain && stepGen(brain, dt)) brain = null;
    set.update(dt, t); tools?.update(dt, t); K.level?.(dt, t);
    const eyes = K.eyes(); for (const [g, test] of groups) { const on = eyes.some(test); if (g.visible !== on) g.visible = on; }
    for (const u of uniT) u.value = t % 1000;
    for (const [m, s] of follow) if (m.map !== s.map) { for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) m[k] = s[k]; m.needsUpdate = true; }
    if (hints.length && !game.cut && !game.quiet && (hintT += dt) > 40) { hintT = 12; const h = hints[hintI++ % hints.length]; K.say(h[0], h[1]); }
  } });

  // ---------- 跳转（测试用，也用来重来） ----------
  function enter(i) {
    if (K.job) K.job.dead = true; if (game.cut) game.cut.skip = true;
    tasks.forEach((g) => g.return?.()); tasks = []; brain?.return?.(); brain = null; K.cutting = false; ending = false;
    game.checkpointIndex = i; players.forEach((p) => { p.rider = null; p.pose(null); p.lock(false); }); game.shareView(null); restore?.(i);
    players.forEach((p) => { p.reset(game.spawnPoint(p.id)); p.snapCamera = true; }); brain = flow(i);
  }
  K.play = (f, r) => { flow = f; restore = r; brain = f(0); };
  K.goto = (i) => { next = i; };
  return K;
}

// ==================== 着色器小件 ====================
const uniT = []; // 每帧写时间
export const clock = () => { const u = { value: 0 }; uniT.push(u); return u; };

// 热气柱：发光的上升流线。uP 强度，uTop 能到多高（0..1）
export function heatColumn(r, h, color = [1, 0.42, 0.12], { seg = 24, flat = false } = {}) {
  const u = { uT: clock(), uC: { value: new THREE.Color(...color) }, uP: { value: 0 }, uTop: { value: 1 }, uK: { value: h / 7 } };
  const m = new THREE.Mesh(flat ? new THREE.PlaneGeometry(r * 2, h) : new THREE.CylinderGeometry(r * 1.05, r * 0.8, h, seg, 1, true), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: u,
    vertexShader: 'varying vec2 vUv; varying float vF; void main(){ vUv=uv; vec4 p=modelViewMatrix*vec4(position,1.); vec3 n=normalize(normalMatrix*normal); vF=smoothstep(.1,1.,abs(n.z))*smoothstep(120.,40.,-p.z); gl_Position=projectionMatrix*p; }',
    fragmentShader: `varying vec2 vUv; varying float vF; uniform float uT,uP,uTop,uK; uniform vec3 uC;
      float h1(float x){ return fract(sin(x*91.7)*437.5); } float n1(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); float a=h1(i.x+i.y*57.),b=h1(i.x+1.+i.y*57.),c=h1(i.x+i.y*57.+57.),d=h1(i.x+i.y*57.+58.); return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
      void main(){ float y=vUv.y*uK*3., x=vUv.x*26.; float w=n1(vec2(x*.5+sin(y*.8-uT*2.)*.7,y-uT*4.6)); float s=smoothstep(.45,.95,w)+.35*smoothstep(.3,.9,n1(vec2(x*1.7,y*.7-uT*7.)));
        float top=smoothstep(uTop+.02,uTop-.16,vUv.y)*smoothstep(0.,.03,vUv.y); float a=(.035+.75*s*s)*top*uP; gl_FragColor=vec4(uC*a*vF*(1.2-.5*vUv.y/max(uTop,.05)),1.); }`,
  }));
  m.renderOrder = 4; m.userData.u = u; return m;
}

// 一团往上（或往下）飘的火星，全在着色器里动。box 半宽、高、数量
export function embers(rx, h, rz, n, { color = [3.4, 1.15, 0.25], speed = 5, size = 0.11, sway = 0.6 } = {}) {
  const g = new THREE.BufferGeometry(), s = new Float32Array(n * 4), rand = rng(n * 7 + 3); for (let i = 0; i < n * 4; i++) s[i] = rand();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 4));
  const u = { uT: clock(), uP: { value: 1 }, uTop: { value: 1 }, uB: { value: V(rx, h, rz) }, uV: { value: speed }, uS: { value: size }, uW: { value: sway }, uC: { value: new THREE.Color(...color) }, uMove: { value: 0 } };
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: u,
    vertexShader: `attribute vec4 aS; uniform float uT,uP,uTop,uV,uS,uW,uMove; uniform vec3 uB; varying float vA;
      void main(){ float k=fract(aS.y+(uT*uV*(.6+.8*aS.w)+uMove)/uB.y); vec3 p=vec3((aS.x-.5)*2.*uB.x,k*uB.y,(aS.z-.5)*2.*uB.z); p.x+=sin(uT*(1.5+aS.w*2.)+aS.w*30.)*uW; p.z+=cos(uT*(1.2+aS.x*2.)+aS.y*30.)*uW*.6;
        vA=smoothstep(uTop+.02,uTop-.25,k)*smoothstep(0.,.05,k)*step(aS.w,.25+.75*uP)*(.4+.6*fract(sin(uT*9.+aS.x*80.)*.5+.5)); vec4 q=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*q; gl_PointSize=clamp(uS*(.5+aS.w)*projectionMatrix[1][1]*900./-q.z,1.,40.); vA*=smoothstep(.6,3.,-q.z); }`,
    fragmentShader: 'varying float vA; uniform vec3 uC; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(uC*vA*smoothstep(.5,.0,d)*1.4,1.); }',
  }));
  m.frustumCulled = false; m.renderOrder = 6; m.userData.u = u; return m;
}

// 烟团池：一次绘制画完全部软烟，set(i, x,y,z, 大小, 浓度)
export function puffs(n, { color = 0x8d8580, glow = 0 } = {}) {
  const tex = canvasTex(128, 128, (c) => { for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 6 + (i % 7) * 4.6, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, g = c.createRadialGradient(x, y, 1, x, y, 26); g.addColorStop(0, 'rgba(255,255,255,.17)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); } }, false);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); a.setUsage(THREE.DynamicDrawUsage); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', a); g.setAttribute('aQ', b); g.instanceCount = n;
  const u = { uT: clock(), uMap: { value: tex }, uC: { value: new THREE.Color(color) }, uG: { value: glow }, uHot: { value: new THREE.Color(1, 0.35, 0.1) } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u,
    vertexShader: 'attribute vec4 aP; attribute vec2 aQ; uniform float uT; varying vec2 vU; varying float vA; varying float vY; void main(){ vec4 c=viewMatrix*vec4(aP.xyz,1.); float r=aQ.y+uT*.25*(fract(aQ.y*3.7)-.5); vec2 p=position.xy; p=vec2(p.x*cos(r)-p.y*sin(r),p.x*sin(r)+p.y*cos(r)); c.xy+=p*aP.w; vU=position.xy*.5+.5; vY=p.y; vA=aQ.x*smoothstep(1.2,4.5,-c.z); gl_Position=projectionMatrix*c; }',
    fragmentShader: 'varying vec2 vU; varying float vA; varying float vY; uniform sampler2D uMap; uniform vec3 uC,uHot; uniform float uG; void main(){ float a=texture2D(uMap,vU).a; a*=1.3; gl_FragColor=vec4(uC*(.62+.3*vY)+uHot*uG*(.5-.5*vY),clamp(a*vA,0.,.96)); }' }));
  m.frustumCulled = false; m.renderOrder = 7; m.userData.u = u;
  m.set = (i, x, y, z, s, al, r = i * 1.7) => { a.setXYZW(i, x, y, z, s); b.setXY(i, al, r); };
  m.done = () => { a.needsUpdate = b.needsUpdate = true; };
  return m;
}

// 一帘水：往下淌的雨幕。uK 1=完整，0=被吹散
export function waterSheet(w, h, { color = [0.55, 0.72, 0.95], seg = 10 } = {}) {
  const u = { uT: clock(), uK: { value: 1 }, uB: { value: 0 }, uNear: { value: 0 }, uC: { value: new THREE.Color(...color) }, uWH: { value: new THREE.Vector2(w, h) } };
  const g = new THREE.PlaneGeometry(w, h, seg, 12); g.translate(0, -h / 2, 0);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: u,
    vertexShader: 'varying vec2 vUv; varying float vD; uniform float uB,uT; uniform vec2 uWH; void main(){ vUv=uv; vec3 p=position; float k=1.-uv.y; p.z-=uB*k*k*uWH.y*.42; p.z+=sin(uT*9.+uv.x*14.+k*8.)*.05*(.4+uB*3.); vec4 mv=modelViewMatrix*vec4(p,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }',
    fragmentShader: `varying vec2 vUv; varying float vD; uniform float uT,uK,uB,uNear; uniform vec3 uC; uniform vec2 uWH; float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ float x=vUv.x*uWH.x, y=(1.-vUv.y)*uWH.y; float a=n(vec2(x*5.,y*.55-uT*7.)), b=n(vec2(x*13.,y*1.1-uT*12.)); float s=smoothstep(.35,.9,a*.6+b*.5); float hole=smoothstep(uK-.12,uK+.12,1.-n(vec2(x*1.1,y*.5-uT*2.))*.9-.05); float e=smoothstep(0.,.05,vUv.x)*smoothstep(1.,.95,vUv.x);
        float al=(.20+.75*s)*(1.-hole)*e*mix(1.,mix(.1,1.,smoothstep(5.,8.6,vD)),uNear); gl_FragColor=vec4(uC*(.45+1.15*s),al*.85); }` }));
  m.renderOrder = 5; m.userData.u = u; return m;
}

// 地上的落雷光圈：三格倒数 + 收紧的外圈。set(x,y,z, k 0..1, hot)
export function strikeRing(color = [0.5, 0.85, 2.4]) {
  const u = { uT: clock(), uK: { value: 0 }, uN: { value: 0 }, uA: { value: 0 }, uC: { value: new THREE.Color(...color) } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: u, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vP; uniform float uT,uK,uN,uA; uniform vec3 uC; void main(){ float r=length(vP), a=atan(vP.y,vP.x)/6.2832+.5; float edge=smoothstep(.09,.0,abs(r-1.7)); float seg=floor(a*3.); float in3=step(seg+.5,uN)*smoothstep(1.62,1.56,r)*smoothstep(1.1,1.16,r)*smoothstep(0.,.03,fract(a*3.))*smoothstep(1.,.97,fract(a*3.));
      float shrink=smoothstep(.10,.0,abs(r-mix(3.1,1.7,uK)))*uK; float fill=smoothstep(1.7,.2,r)*(.10+.12*uK)*(1.+.5*sin(uT*30.*uK)); gl_FragColor=vec4(uC*(edge*.9+in3*1.5+shrink*.9+fill)*uA,1.); }` }));
  m.rotation.x = -PI / 2; m.renderOrder = 6; m.userData.u = u; m.visible = false; return m;
}

// 剪影公鸡（站在烟囱沿上的司晨）：只要轮廓
export function crowShape(mat) {
  const pts = [[-1.9, 2.6], [-1.5, 3.4], [-0.9, 2.5], [0.1, 2.1], [0.75, 2.9], [0.85, 3.7], [0.65, 4.2], [0.95, 4.15], [1.1, 4.6], [1.3, 4.2], [1.6, 4.4], [1.65, 3.95], [2.2, 3.6], [1.7, 3.45], [1.65, 2.9], [1.8, 2.2], [1.4, 1.2], [0.6, 0.7], [0.5, 0], [0.2, 0], [0.2, 0.65], [-0.5, 0.75], [-1.3, 1.4], [-2.3, 1.7], [-2.6, 2.5], [-2.2, 2.3]];
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), g = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false }); g.translate(0, 0, -0.1);
  return new THREE.Mesh(g, mat);
}
