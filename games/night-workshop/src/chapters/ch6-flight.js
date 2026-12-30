// 奇观段：一把伞两个人，从 z=602 飞到擂台。布布管升降，铁铁管加速，左右要两人一起推。
import * as THREE from 'three';
import { G } from './ch3-boss.js';
import { V, PI, clamp, lerp, ease, smoothstep, rnd, reseed, pick } from './ch6-set.js';

const Z0 = 602, Z1 = 34;
// 航线中心：慢慢拐弯、起伏
const cx = (z) => { const k = clamp((Z0 - z) / 40, 0, 1) * clamp((z - Z1) / 70, 0, 1); return (Math.sin(z * 0.021) * 9 + Math.sin(z * 0.043 + 1) * 4) * k; };
const cy = (z) => lerp(9, 19, smoothstep(z, 40, 590)) + Math.sin(z * 0.03) * 2.2 * clamp((Z0 - z) / 60, 0, 1);

export function createFlight(K) {
  const { game, set, bubu, tie, sfx, FX, say, tools } = K; reseed(77);
  const F = { on: false, z: Z0, x: 0, y: 16, vx: 0, vy: 0, sp: 14, roll: 0, stun: 0, hits: 0, score: 0, falls: 0, t: 0, grace: 0 };

  // ---------- 屋顶峡谷：两排楼、挡路的烟囱、热气口 ----------
  const towers = [], vents = [], N = 7, chunk = (Z0 - 60) / N;
  for (let c = 0; c < N; c++) {
    const z0 = Z0 - 18 - c * chunk, b = set.section(z0, z0 - chunk);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { // 两侧屋顶
      const z = z0 - (i + 0.5) * chunk / 4, w = rnd(12, 15), x = cx(z) + s * rnd(19, 23), y = cy(z) - rnd(8, 13), m = pick(['tile', 'tileB', 'tile']), k = b.at([x, y, z]);
      k.add('wall', new THREE.BoxGeometry(w - 1, 50, chunk / 4 - 2), [0, -25.4, 0], undefined, 1, 0.08).add('trim', G.box(w, 0.6, chunk / 4 - 1.4, 0.1), [0, -0.2, 0], undefined, 1, 0.15);
      { const h = Math.tan(0.66) * (w / 2 - 0.5), s3 = new THREE.Shape([new THREE.Vector2(-w / 2 + 0.5, 0), new THREE.Vector2(w / 2 - 0.5, 0), new THREE.Vector2(0, h)]), g3 = new THREE.ExtrudeGeometry(s3, { depth: chunk / 4 - 2.4, bevelEnabled: false }); g3.translate(0, -0.3, -(chunk / 4 - 2.4) / 2); k.add('wall', g3, [0, 0, 0], undefined, 1, 0.08); } // 山墙
      const len = w / 2 / Math.cos(0.66) + 0.6; for (const q of [-1, 1]) { const mesh = new THREE.Mesh(set.tileRoof(chunk / 4 - 1, len), set.M[m]); mesh.rotation.set(0.66, q * PI / 2, 0, 'YXZ'); mesh.position.set(x + q * Math.cos(0.66) * len / 2, y + Math.sin(0.66) * len / 2 + 0.1, z); mesh.receiveShadow = true; b.group.add(mesh); }
      for (let j = 0; j < 2; j++) if (rnd() < 0.8) k.add('trim', G.box(0.3, 2.8, 2.2, 0.08), [-s * (w / 2 - 0.5), -4 - j * 5, (j ? 1 : -1) * 4]).add('glowWin', new THREE.PlaneGeometry(1.7, 2.3), [-s * (w / 2 - 0.32), -4 - j * 5, (j ? 1 : -1) * 4], [0, -s * PI / 2, 0], 1, 0);
      if (rnd() < 0.6) set.chimney(k.at([rnd(-2, 2), 2.6, rnd(-4, 4)]), 0, 0, 0, { w: 2, d: 2, h: 4, pots: 1, solid: false });
    }
    // 挡路的烟囱和热气口交替出现
    const tz = z0 - chunk * 0.62, side = c % 2 ? 1 : -1;
    for (const [ox, w] of [[side * 3.8, 3.2], ...(c > 1 ? [[-side * 8.5, 2.8]] : [])]) { const x = cx(tz) + ox, z = tz + (ox * side < 0 ? 12 : 0), h = 30, top = cy(z) + (c % 3 === 2 ? 2.5 : 6); set.chimney(b, x, top - h, z, { w, d: w, h, pots: 2, solid: false }); towers.push({ x, z, r: w / 2 + 0.7, top: top + 1.6 }); }
    const vz = z0 - chunk * 0.14, vx = cx(vz) - side * 2.5, vy = cy(vz) - 11; vents.push({ x: vx, z: vz, y: vy });
    b.add('iron', G.lathe([[0, 0], [2.6, 0], [2.4, 1.6], [3, 2], [2.8, 2.2], [0, 2.1]], 24), [vx, vy - 2, vz]).add('wall', G.cyl(2, 2.6, 30, 18), [vx, vy - 17, vz]).add('glowWin', new THREE.CircleGeometry(2.2, 24), [vx, vy + 0.24, vz], [-PI / 2, 0, 0], 1, 0);
    b.flush({ cast: ['brick'] });
  }
  // 热气流：发光的上升柱
  const colOf = (color) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: set.windU.uT, uC: { value: new THREE.Color(...color) }, uA: { value: 1 } }, vertexShader: 'varying vec2 vUv; varying float vF; void main(){ vUv=uv; vec4 p=modelViewMatrix*vec4(position,1.); vF=smoothstep(150.,30.,-p.z); vec3 n=normalize(normalMatrix*normal); vF*=abs(n.z); gl_Position=projectionMatrix*p; }',
    fragmentShader: 'varying vec2 vUv; varying float vF; uniform float uT,uA; uniform vec3 uC; void main(){ float s=sin(vUv.x*37.7+vUv.y*9.-uT*3.)*.5+.5, b=fract(vUv.y*4.-uT*.9); float a=(.25+.5*s*smoothstep(0.,.3,b)*smoothstep(1.,.5,b))*smoothstep(1.,.45,vUv.y)*smoothstep(0.,.08,vUv.y); gl_FragColor=vec4(uC*a*vF*uA*.5,1.); }' });
  const colM = colOf([1, 0.62, 0.28]), blueM = colOf([0.45, 0.75, 1.9]);
  for (const v of vents) { const m = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 3, 26, 28, 1, true), colM); m.position.set(v.x, v.y + 13, v.z); m.userData.z = [v.z + 60, v.z - 5]; game.scene.add(m); set.sections.push(m); }

  // 关卡和擂台的热气口也用同一种光柱；返回的 mesh 可以开关
  F.column = (x, y, z, r, h) => { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.15, r * 0.8, h, 24, 1, true), colM); m.position.set(x, y + h / 2, z); g.add(m); g.userData.z = [z + 4, z - 4]; game.scene.add(g); set.sections.push(g); return m; };

  // ---------- 飞舞的纸片：沿着好走的线排开 ----------
  const papers = []; for (let z = Z0 - 28; z > Z1 + 26; z -= 7.5) { const v = vents.find((q) => Math.abs(q.z - z) < 10); let x = v ? v.x : cx(z) + Math.sin(z * 0.11) * 3.2; for (const t of towers) if (Math.abs(t.z - z) < 9 && Math.abs(t.x - x) < t.r + 2.4) x = t.x + (x > t.x ? 1 : -1) * (t.r + 3); papers.push({ x, y: cy(z) + (v ? 2.5 : 0.4), z, got: false, ph: rnd(0, 9) }); }
  const pim = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.7), new THREE.MeshStandardMaterial({ color: 0xfff2d0, emissive: 0xffd890, emissiveIntensity: 0.55, side: THREE.DoubleSide, roughness: 0.7 }), papers.length); pim.frustumCulled = false; pim.visible = false; game.scene.add(pim);
  // 被风卷来的大床单：铁铁按住风扇就能吹开
  const sheets = vents.slice(1).map((v, i) => { const z = v.z - chunk * 0.3, c = set.cloth(8, 6, i % 2 ? set.M.cloth : set.M.clothRed, { segs: 12 }); c.userData.z = [z, z]; game.scene.add(c); set.sections.push(c); return { c, z, x: cx(z), y: cy(z) + 3, k: 0, t: 0, hit: false }; });
  // 闪电：先亮一根光柱再劈
  const strikes = [], dome = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 60, 24, 1, true), blueM); dome.visible = false; game.scene.add(dome);
  const fanJet = game.fx.gust?.() ?? null; if (fanJet) fanJet.visible = false;

  const d = new THREE.Object3D(), cam = V(0, 20, Z0 + 12), look = V(), P = V(), h = V();
  function resetTo(z) { F.z = z; F.x = cx(z); F.y = cy(z) + 3; F.vx = F.vy = 0; F.sp = 13; F.stun = 0; F.grace = 1.8; F.hits = 0; strikes.length = 0; dome.visible = false; for (const s of sheets) if (s.z < z) { s.k = s.t = 0; s.hit = false; } }
  const rideB = (p) => { p.pos.set(F.x, F.y, F.z); p.yaw = PI - F.roll * 0.4; p.vel.set(F.vx, F.vy, -F.sp); };
  const rideT = (p) => { p.pos.set(F.x - F.roll * 0.9 + Math.sin(F.t * 2.1) * 0.12, F.y - 1.32, F.z + 0.12 + (p.input.abilityDown ? 0.22 : 0)); p.yaw = PI - F.roll * 0.3; p.vel.set(F.vx, F.vy, -F.sp); (p.aim ??= V()).set(F.x, F.y + 0.6, F.z); };
  function begin() {
    Object.assign(F, { on: true, t: 0, falls: 0, score: 0, told: 0 }); papers.forEach((p) => (p.got = false)); resetTo(Z0 - 2); F.y = 15; F.vy = 9;
    K.cps[6].killY = -999; for (const p of [bubu, tie]) { if (!p.alive) p.reset(game.spawnPoint(p.id)); p.stopTool(); p.gliding = null; } bubu.rider = rideB; tie.rider = rideT; bubu.pose('glide'); tie.pose('zip'); tools.forceOpen = 1; tools.muteFan = true; pim.visible = true;
    cam.set(F.x, F.y + 4, F.z + 11); K.storm?.volume?.(0.9); game.audio.intensity?.(0.9);
    game.shareView({ yaw: PI, update(c, dt) {
      const k = 1 - Math.exp(-dt * 5), boost = clamp((F.sp - 14) / 9, 0, 1);
      h.set(F.x * 0.86 + cx(F.z - 14) * 0.14, F.y + 3.2 - F.vy * 0.04, F.z + 9.6 - boost * 1.2); cam.x += (h.x - cam.x) * k; cam.y += (h.y - cam.y) * k; cam.z = h.z;
      look.set(F.x * 0.8 + cx(F.z - 20) * 0.2, F.y - 0.2, F.z - 14); c.position.copy(cam); c.up.set(Math.sin(-F.roll * 0.16), 1, 0); c.lookAt(look); c.fov += (52 + boost * 11 - c.fov) * Math.min(1, dt * 4); c.updateProjectionMatrix(); c.userData.focus = 11;
    } });
  }
  function end() {
    if (!F.on) return; F.on = false; pim.visible = dome.visible = false; if (fanJet) fanJet.visible = false; tools.forceOpen = undefined; tools.muteFan = false; tools.gust.warn = 0; tools.gust.dir.set(1, 0, 0); K.cps[6].killY = 8;
    for (const p of [bubu, tie]) { p.rider = null; p.pose(null); p.aim = null; p.vel.set(0, 0, 0); } K.storm?.volume?.(0.5);
  }
  F.stop = () => { end(); if (game.shared) game.shareView(null); };
  function fail() { // 不走核心的死亡流程，直接回到最近的热气流
    F.falls++; sfx('swing', V(F.x, F.y, F.z), 1, 0.6); game.shake(0.6); FX('poof', V(F.x, F.y, F.z)); const v = vents.filter((q) => q.z >= F.z - 2).at(-1);
    resetTo(v ? Math.min(v.z + 9, Z0 - 2) : Z0 - 2); FX('poof', V(F.x, F.y, F.z)); if (F.falls === 1) say('tietie', '已坠毁一次。重新起飞。'); else if (F.falls % 3 === 0) say('bubu', '按住“纸伞”，我们就掉得慢！');
  }
  function bump(k, line) { if (F.grace > 0) return false; F.stun = 0.7; F.hits++; F.grace = 1.1; game.shake(k); sfx('clang', V(F.x, F.y, F.z), 0.9, 0.8); game.vibrate(0, 180); game.vibrate(1, 180); if (F.hits === 1) say(...line); return true; }

  F.run = function* () {
    begin(); say('bubu', '飞——起——来——啦！'); let strikeIn = 5, tip = 0;
    while (F.z > Z1) {
      const dt = yield; F.t += dt; F.grace -= dt; F.stun -= dt; const open = bubu.input.abilityDown || F.t < 2.5 || F.grace > 0.6, boost = tie.input.abilityDown, a = bubu.input.x, b = tie.input.x;
      // 掌舵：两人同方向最快，反着推就互相抵消
      const ax = F.stun > 0 ? 0 : (a + b) * 5.4 + (boost ? b * 2.6 : 0); F.vx += (ax - F.vx) * Math.min(1, dt * 3.4); F.sp += ((boost ? 23 : 14.5) - F.sp) * Math.min(1, dt * (boost ? 2 : 1.4)); if (F.stun > 0) F.sp += (7 - F.sp) * Math.min(1, dt * 6);
      let vy = open ? -1.1 - bubu.input.y * 2.2 : -8.5;
      for (const v of vents) if (Math.hypot(v.x - F.x, (v.z - F.z) * 0.6) < 4.6 && F.y < v.y + 25) { vy = open ? 11 : 1; if (Math.random() < dt * 20) FX('steam', V(F.x + Math.random() * 4 - 2, F.y - 3, F.z - 3), 1); }
      const top = cy(F.z) + 8.5; if (F.y > top) vy = Math.min(vy, (top - F.y) * 2);
      F.vy += (vy - F.vy) * Math.min(1, dt * 3); F.x += F.vx * dt; F.y += F.vy * dt; F.z -= F.sp * dt;
      const c = cx(F.z), off = F.x - c; if (Math.abs(off) > 11) { F.x = c + Math.sign(off) * 11; F.vx *= 0.5; } F.roll += (clamp(F.vx / 11, -1, 1) - F.roll) * Math.min(1, dt * 5);
      // 撞烟囱：弹开、减速
      for (const t of towers) if (Math.abs(F.z - t.z) < t.r && Math.abs(F.x - t.x) < t.r && F.y - 1.6 < t.top) { const s = Math.sign(F.x - t.x) || 1; if (bump(0.8, ['tietie', '这是烟囱。实心的。'])) { F.vx = s * 11; FX('dust', V(F.x, F.y, F.z), 3); FX('sparks', V(F.x, F.y, F.z), null, 20); } F.x = t.x + s * (t.r + 0.2); }
      for (const s of sheets) {
        if (s.t <= 0 && boost && F.z - s.z < 17 && F.z - s.z > -1) { s.k += dt * 2.6; if (s.k > 0.6) { s.t = 1; sfx('swing', V(s.x, s.y, s.z), 1, 0.7); FX('paper', V(s.x, s.y, s.z), 10); } }
        if (s.t > 0) s.t += dt; if (!s.hit && s.t <= 0 && Math.abs(F.z - s.z) < 1 && Math.abs(F.x - s.x) < 4.2 && Math.abs(F.y - s.y + 2.8) < 3.8) { s.hit = true; s.t = 1; if (bump(0.5, ['bubu', '床单糊脸了！铁铁，吹开它！'])) F.vy = -9; }
      }
      if ((strikeIn -= dt) < 0 && F.z < Z0 - 70 && F.z > Z1 + 70) { strikeIn = 3.6 + Math.random() * 2; const z = F.z - F.sp * 1.25 - 4; strikes.push({ x: clamp(F.x + F.vx * 0.5, cx(z) - 8, cx(z) + 8), z, t: 1.25 }); if (!F.told) { F.told = 1; say('tietie', '蓝光的地方要打雷。绕开。'); } }
      for (const s of strikes) { s.t -= dt; dome.visible = s.t > 0; dome.position.set(s.x, cy(s.z), s.z); blueM.uniforms.uA.value = 0.8 + 1.6 * (1 - s.t / 1.25) + 0.4 * Math.sin(F.t * 40); if (s.t <= 0 && !s.dead) { s.dead = true; set.flash(1, V(s.x + 5, 75, s.z - 6), V(s.x, cy(s.z) - 24, s.z)); game.shake(0.4); if (Math.hypot(s.x - F.x, s.z - F.z) < 3.4) bump(1, ['bubu', '我尾巴着了！……哦，是湿的。']); } }
      for (let i = strikes.length; i--;) if (strikes[i].dead) strikes.splice(i, 1);
      for (const p of papers) if (!p.got && Math.abs(p.z - F.z) < 1.4 && Math.abs(p.x - F.x) < 2.4 && Math.abs(p.y - F.y + 0.3) < 2.8) { p.got = true; F.score++; sfx('paperUnfold', V(p.x, p.y, p.z), 0.8, 1 + (F.score % 8) * 0.08); FX('burst', V(p.x, p.y, p.z), '#ffe6a8', 8); }
      if (F.y < cy(F.z) - 11.5) fail();
      if (F.t > 6 && tip === 0) { tip = 1; say('tietie', '热气往上走。飞进去，撑着伞。'); } if (tip === 1 && F.z < 380) { tip = 2; say('bubu', '往右！不对，你的右！'); } if (tip === 2 && F.z < 170) { tip = 3; say('tietie', '前方：一只很大的公鸡。'); }
      tools.gust.dir.set(F.vx * 0.04, 0, 1).normalize(); tools.gust.warn = 0.9 + F.sp / 23 * 0.6; draw(); // 风的流线朝后拉
    }
    // 落到擂台上
    const a = V(F.x, F.y, F.z); sfx('dash', a, 1, 0.7);
    for (let t = 0; t < 1.9;) { t += yield; const k = Math.min(1, t / 1.9), e = ease(k); F.x = lerp(a.x, 0, e); F.z = lerp(a.z, 8.6, e); F.y = lerp(a.y, 1.5, e) + Math.sin(k * PI) * 3; F.roll *= 0.95; draw(); }
    end(); game.shareView(null); game.checkpointIndex = 7; bubu.teleport([-1.2, 0.6, 8.6]); tie.teleport([1.2, 0.4, 8.6]); FX('land', V(0, 0, 8.6), 1); game.shake(0.3); say('bubu', `接到 ${F.score} 张纸！没一张是我们的。`); for (const p of [bubu, tie]) p.lock(true); yield* K.wait(0.8); for (const p of [bubu, tie]) p.lock(false); // 手还推着摇杆，别一落地就冲出去
  };
  function draw() {
    let n = 0; for (const p of papers) { if (p.got || p.z > F.z + 14 || p.z < F.z - 130) continue; d.position.set(p.x, p.y + Math.sin(F.t * 2 + p.ph) * 0.3, p.z); d.rotation.set(Math.sin(F.t * 3 + p.ph) * 0.8, F.t * 2 + p.ph, Math.cos(F.t * 2.3 + p.ph) * 0.6); d.scale.setScalar(1.25); d.updateMatrix(); pim.setMatrixAt(n++, d.matrix); } pim.count = n; pim.instanceMatrix.needsUpdate = true;
    if (fanJet) { fanJet.visible = tie.input.abilityDown; if (fanJet.visible) fanJet.set(P.set(tie.pos.x, tie.pos.y + 0.6, tie.pos.z + 0.6), h.set(-F.roll * 0.3, -0.1, 1).normalize(), 7, 1); }
  }
  F.update = (dt, t) => { for (const s of sheets) if (s.c.visible) { const u = s.c.userData.u, g = s.t > 0 ? Math.min(1, (s.t - 1) * 1.6) : 0; u.uK.value = 0.5 + g * 1.2; s.c.position.set(s.x + Math.sin(t * 0.9 + s.z) * 1.2 + g * 14, s.y + Math.sin(t * 1.3 + s.z) * 0.5 + g * 9, s.z); s.c.rotation.set(0, Math.sin(t * 0.7) * 0.2, -g * 1.4); } };
  return Object.assign(F, { towers, vents, papers, sheets, cx, cy, Z0, Z1 });
}
