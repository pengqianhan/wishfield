// 夹子兵：将军手下的拼装小捕鼠夹兵。骨架是弹簧姿态参数，全部实例化，十几只也只有十几次绘制。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, V, clamp, damp, PI, TAU, turnTo } from './x3a-set.js';

const POSES = {
  idle: { lean: 0.04, roll: 0, hip: 0, headP: 0, headY: 0, headR: 0, jaw: 0.1, aL: 0.2, aR: -1.12, sL: 0.16, sR: 0.05, sit: 0, fall: 0, eye: 1 },
  sleep: { lean: 0.42, hip: -0.52, headP: 0.5, headR: 0.18, jaw: 0.12, aL: -0.35, aR: -0.5, sL: 0.1, sit: 1.45, eye: 0.08 },
  stir: { lean: 0.2, hip: -0.5, headP: 0.05, headR: -0.1, jaw: 0.25, aL: -0.3, aR: -0.5, sit: 1.45, eye: 0.45 },
  look: { lean: 0.16, headP: 0.05, jaw: 0.16, aL: -0.4, aR: -1.18 },
  alert: { lean: -0.22, headP: -0.25, jaw: 0.95, aL: -1.0, aR: -1.3, sL: 0.7, eye: 1.7 },
  chase: { lean: 0.42, headP: -0.35, jaw: 0.5, aL: -1.7, aR: -1.6, sL: 0.3, sR: 0.3, eye: 1.7 },
  blind: { lean: -0.05, headP: -0.1, jaw: 0.3, aL: -1.5, aR: -1.5, sL: 0.12, sR: 0.12, eye: 0.7 },
  down: { fall: 1.5, lean: 0.05, headP: -0.2, jaw: 0.5, aL: -2.6, aR: -2.4, sL: 0.6, sR: 0.6, eye: 0.35 },
  snap: { lean: 0.5, headP: 0.1, jaw: 0, aL: -1.4, aR: -1.4, eye: 1.7 },
  scared: { lean: -0.3, headP: -0.3, jaw: 1.0, aL: -2.7, aR: -2.7, sL: 0.5, sR: 0.5, eye: 1.4 },
  cheer: { lean: -0.05, headP: -0.2, jaw: 0.6, aL: -2.8, aR: -2.8, sL: 0.3, sR: 0.3, eye: 1.2 },
  salute: { lean: -0.06, headP: -0.05, jaw: 0.08, aL: 0.1, aR: -2.1, sR: -0.7, eye: 1.2 },
  shoot: { lean: 0.1, headP: 0, jaw: 0.3, aL: -1.5, aR: -1.5, sL: -0.25, sR: -0.1, eye: 1.4 },
};

export function createArmy(game, set, MAX = 12, { gun = false } = {}) {
  const { scene } = game, { M } = set;
  const wuv = (g, s = 0.5) => set.wuv(g, s);
  // ---------- 零件 ----------
  const list = new Map(); // 骨头|材质 -> 几何
  const add = (bone, mat, geo, pos = [0, 0, 0], rot = [0, 0, 0], scale = 1) => {
    const g = geo.index ? geo.toNonIndexed() : geo; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); g.clearGroups();
    const s = Array.isArray(scale) ? V(...scale) : V(scale, scale, scale); g.applyMatrix4(new THREE.Matrix4().compose(V(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), s));
    const k = bone + '|' + mat; if (!list.has(k)) list.set(k, []); list.get(k).push(g);
  };
  // 身子：小罐头 + 纽扣勋章 + 瓶盖肩章
  const can = [[0, 0.86], [0.36, 0.86], [0.42, 0.84], [0.42, 0.78]]; for (let i = 0; i <= 6; i++) can.push([i % 2 ? 0.4 : 0.375, 0.72 - i * 0.1]); can.push([0.42, 0.06], [0.42, 0], [0, 0]);
  add('body', 'canRust', wuv(G.lathe(can, 22)));
  add('body', 'steelDark', G.tor(0.4, 0.04, 5, 20), [0, 0.42, 0], [PI / 2, 0, 0]);
  for (const s of [-1, 1]) add('body', 'rag', G.lathe([[0, 0.12], [0.2, 0.11], [0.26, 0.05], [0.29, -0.04], [0.25, -0.04]], 14), [s * 0.44, 0.76, 0], [0, 0, -s * 0.7]);
  add('body', 'rag', G.box(0.12, 0.2, 0.03, 0.01), [-0.17, 0.62, 0.41], [-0.05, -0.35, 0]);
  add('body', 'brass', G.cyl(0.08, 0.08, 0.04, 12), [-0.17, 0.48, 0.43], [PI / 2, 0, 0.0]);
  { const h = G.helix(0.15, 0.035, 3, 0.36, 10, 5); h.rotateX(-PI / 2); add('body', 'steelDark', h, [0, 0.84, 0]); }
  { const k = G.tor(0.13, 0.045, 5, 12); add('body', 'brass', k, [-0.13, 0.45, -0.6], [0, PI / 2, 0]); add('body', 'brass', G.tor(0.13, 0.045, 5, 12), [0.13, 0.45, -0.6], [0, PI / 2, 0]); add('body', 'brass', G.cyl(0.05, 0.05, 0.3, 8), [0, 0.45, -0.46], [PI / 2, 0, 0]); } // 背后的发条钥匙
  // 头：迷你捕鼠夹（下板）+ 半圆铁皮脸 + 钢盔
  add('head', 'trapWood', wuv(G.box(1.0, 0.15, 1.24, 0.03)), [0, -0.02, 0.28]);
  add('head', 'steelDark', G.cyl(0.05, 0.05, 1.06, 8), [0, 0.1, -0.12], [0, 0, PI / 2]);
  for (let i = 0; i < 6; i++) add('head', 'steel', G.cone(0.05, 0.2, 6), [-0.4 + i * 0.16, 0.14, 0.84]);
  { const sk = new THREE.CylinderGeometry(0.4, 0.44, 0.62, 18, 1, false, PI / 2, PI); sk.rotateX(PI / 2); add('head', 'canRust', wuv(sk), [0, 0.1, 0.02], [0, 0, 0], [1, 0.82, 1]); }
  for (const s of [-1, 1]) add('head', 'brass', G.cyl(0.15, 0.13, 0.12, 14), [s * 0.2, 0.3, 0.34], [PI / 2 - 0.1, 0, 0]);
  add('head', 'olive', G.lathe([[0, 0.3], [0.2, 0.28], [0.36, 0.18], [0.42, 0.02], [0.54, -0.05], [0.55, -0.08], [0.4, -0.05], [0.36, 0]], 22), [0, 0.42, -0.02], [0.08, 0, 0]);
  add('head', 'brass', G.lathe([[0, 0.24], [0.02, 0.08], [0.1, 0.05], [0.12, 0]], 10), [0, 0.7, -0.02]);
  add('head', 'trapWood', G.box(0.26, 0.05, 0.05, 0.01), [0, 0.14, 0.42]);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const c = G.cone(0.016, 0.34, 4); c.translate(0, 0.17, 0); add('head', 'straw', c, [s * 0.04, 0.17, 0.42], [0.5, 0, -s * (1.1 + i * 0.22)]); }
  for (const s of [-1, 1]) add('eye', 'eye', G.lathe([[0, 0.12], [0.07, 0.1], [0.115, 0.04], [0.11, -0.03]], 12), [s * 0.2, 0, 0], [PI / 2 - 0.1, 0, 0]);
  // 上夹杆
  add('jaw', 'steelDark', G.tube([[-0.46, 0, 0], [-0.47, 0.03, 0.5], [-0.42, 0.02, 1.0], [0, 0.03, 1.04], [0.42, 0.02, 1.0], [0.47, 0.03, 0.5], [0.46, 0, 0]], 0.045, 36, 6));
  for (let i = 0; i < 5; i++) add('jaw', 'steelDark', G.cone(0.05, 0.22, 6), [-0.32 + i * 0.16, -0.09, 1.02], [PI, 0, 0]);
  // 手臂沿 -Y
  add('arm', 'steelDark', G.tube([[0, 0, 0], [0.05, -0.2, 0], [-0.04, -0.4, 0.02], [0, -0.62, 0]], 0.05, 14, 6)); add('arm', 'steelDark', G.sph(0.08, 8, 6)); add('arm', 'rubber', G.sph(0.11, 10, 8), [0, -0.68, 0]);
  if (gun) { add('torch', 'brass', G.cyl(0.12, 0.12, 0.7, 14), [0, -0.95, 0]); add('torch', 'steelDark', G.tor(0.12, 0.035, 5, 14), [0, -1.3, 0], [PI / 2, 0, 0]); add('torch', 'rag', G.cyl(0.14, 0.14, 0.12, 14), [0, -0.8, 0]); } else { // 小手电
    add('torch', 'brass', G.lathe([[0, -0.6], [0.075, -0.6], [0.08, -0.86], [0.09, -0.9], [0.16, -1.02], [0.17, -1.08], [0.14, -1.08]], 16)); add('torch', 'rag', G.cyl(0.085, 0.085, 0.1, 14), [0, -0.72, 0]); add('torch', 'lens', G.cyl(0.14, 0.14, 0.02, 16), [0, -1.075, 0]);
  }
  // 腿
  { const h = G.helix(0.08, 0.026, 6, 0.6, 9, 5); h.rotateX(PI / 2); add('leg', 'steel', h, [0, 0, 0]); add('leg', 'steel', G.cyl(0.04, 0.04, 0.62, 6), [0, -0.32, 0]); add('leg', 'rubber', G.lathe([[0, 0.14], [0.1, 0.13], [0.15, 0.07], [0.19, 0.03], [0.19, 0], [0, 0]], 14), [0, -0.76, 0.03]); }

  const eyeM = new THREE.MeshBasicMaterial({ color: 0xffffff }), lensM = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 5, 2.4) });
  const MAT = { rag: M('paintRed'), straw: M('paintYellow', { color: 0xb08d52 }), eye: eyeM, lens: lensM };
  const meshes = [...list].map(([k, gs]) => {
    const [bone, mat] = k.split('|'), two = bone === 'arm' || bone === 'leg', im = new THREE.InstancedMesh(mergeGeometries(gs, false), MAT[mat] ?? M(mat), MAX * (two ? 2 : 1));
    im.castShadow = ['canRust', 'trapWood', 'olive'].includes(mat) || (bone === 'leg' && mat === 'steel'); im.receiveShadow = mat !== 'eye' && mat !== 'lens'; im.frustumCulled = false; scene.add(im);
    if (mat === 'eye') im.setColorAt(0, new THREE.Color(1, 1, 1));
    return { im, bone, mat, n: 0 };
  });

  // ---------- 头顶的状态标记：Zzz、？（越来越满）、！、晕 ----------
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256; { const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = 'italic 900 120px Georgia, serif'; c.fillText('z', 78, 176); c.font = 'italic 900 150px Georgia, serif'; c.fillText('Z', 158, 108); // 0
    c.font = '900 210px Georgia, serif'; c.fillText('?', 384, 134); c.fillText('!', 640, 134); // 1、2
    c.lineWidth = 16; c.strokeStyle = '#fff'; c.lineCap = 'round'; c.beginPath(); for (let i = 0; i < 70; i++) { const a = i * 0.24, r = 6 + i * 1.25; c[i ? 'lineTo' : 'moveTo'](896 + Math.cos(a) * r, 128 + Math.sin(a) * r); } c.stroke(); } // 3
  const glyph = new THREE.CanvasTexture(cv); glyph.anisotropy = 4;
  const ig = new THREE.PlaneGeometry(1, 1), aI = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); ig.setAttribute('aI', aI);
  const icons = new THREE.InstancedMesh(ig, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { uG: { value: glyph }, uT: set.skyU.uT },
    vertexShader: 'attribute vec4 aI; varying vec2 vUv; varying vec4 vI; void main(){ vUv=uv; vI=aI; vec4 p=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.); float s=aI.w*(1.+clamp((-p.z-9.)*.05,0.,.9)); p.xy+=position.xy*s; gl_Position=projectionMatrix*p; }',
    fragmentShader: `uniform sampler2D uG; uniform float uT; varying vec2 vUv; varying vec4 vI; void main(){ vec2 p=(vUv-.5)*2.; float r=length(p); vec4 c=vec4(0.);
      float g=texture2D(uG,vec2((vUv.x*1.15-.075+vI.x)*.25,vUv.y*1.15-.075)).a; if(vUv.x<.07||vUv.x>.93) g=0.;
      if(vI.x>.5&&vI.x<2.5){ vec3 col=mix(vec3(1.5,.95,.2),vec3(2.4,.3,.12),smoothstep(.55,1.,vI.y)); float a=atan(p.x,p.y)/6.2832+.5; a=fract(a+.5);
        float disc=(1.-smoothstep(.94,.98,r)); float arc=(1.-smoothstep(.95,.98,r))*smoothstep(.74,.78,r)*step(a,vI.y); c=vec4(vec3(.05,.04,.08),disc*.88); c.rgb=mix(c.rgb,col,max(arc,g)); c.a=max(c.a,max(arc,g)*disc); }
      else c=vec4(vI.x<.5?vec3(.55,.75,1.5):vec3(1.4,1.1,.4),g*.9);
      c.a*=vI.z; if(c.a<.01) discard; gl_FragColor=c; }` }), MAX);
  icons.frustumCulled = false; icons.renderOrder = 20; scene.add(icons);

  // ---------- 手电光：体积光锥 + 地上的扇形（扇形就是真的会被看见的范围） ----------
  const cg = new THREE.CylinderGeometry(0.02, 1, 1, 24, 1, true); cg.rotateX(-PI / 2); cg.translate(0, 0, 0.5); // 尖在原点，沿 +Z
  const cones = new THREE.InstancedMesh(cg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying float vZ; varying float vF; void main(){ vZ=position.z; vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.); vec3 n=normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*normalize(vec3(position.xy,0.))); vF=pow(abs(dot(n,normalize(-p.xyz))),1.6); gl_Position=projectionMatrix*p; }',
    fragmentShader: 'varying float vZ; varying float vF; void main(){ float a=vF*pow(max(0.,1.-vZ),1.5)*.34; gl_FragColor=vec4(vec3(1.5,1.05,.45)*a,1.); }' }), MAX); cones.frustumCulled = false; cones.renderOrder = 4; scene.add(cones);
  const fg = new THREE.PlaneGeometry(2, 1); fg.rotateX(-PI / 2); fg.translate(0, 0, 0.5); const aF = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); fg.setAttribute('aF', aF);
  const fans = new THREE.InstancedMesh(fg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    vertexShader: 'attribute vec3 aF; varying vec2 vP; varying vec3 vF; void main(){ vP=position.xz; vF=aF; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 vP; varying vec3 vF; void main(){ float r=length(vP), a=abs(atan(vP.x,vP.y+1e-4)); float e=(1.-smoothstep(vF.x*.82,vF.x,a))*(1.-smoothstep(.86,1.,r))*smoothstep(.02,.16,r); float rim=(1.-smoothstep(0.,vF.x*.14,abs(a-vF.x*.9)))*.5+(1.-smoothstep(0.,.05,abs(r-.94)))*step(a,vF.x*.95)*.6; vec3 c=mix(vec3(1.,.68,.22),vec3(1.8,.22,.1),vF.y); gl_FragColor=vec4(max(vec3(0.),c*(e*.42+rim*.36*smoothstep(.08,.3,r))*vF.z*step(r,1.)),1.); }' }), MAX);
  fans.frustumCulled = false; fans.renderOrder = 3; scene.add(fans);
  const spots = gun ? [] : [0, 1].map(() => game.stage.addLight({ type: 'spot', pos: [0, -40, 0], target: [0, -40, 1], color: 0xffc870, intensity: 0, distance: 17, angle: 0.5 }));

  // ---------- 每只兵 ----------
  const men = [];
  function add1(o = {}) {
    const m = { pos: V(...(o.pos ?? [0, 0, 0])), yaw: o.yaw ?? 0, on: true, scale: o.scale ?? 1, speed: 0, phase: Math.random() * 6, P: { ...POSES.idle }, T: { ...POSES.idle }, W: {}, stiff: 90, pose: '', torch: o.torch ?? !gun, range: o.range ?? 10, fov: o.fov ?? 0.42, icon: -1, fill: 0, iconS: 1, light: 1, red: 0, snore: Math.random() * 6, y0: 0, hopV: 0, hop: 0, spin: 0, id: men.length,
      set(name, stiff = 90) { if (m.pose === name) return m; m.pose = name; Object.assign(m.T, POSES.idle, POSES[name]); m.stiff = stiff; return m; },
      jump(v = 5) { m.hopV = v; }, kick(p) { for (const k in p) m.W[k] = (m.W[k] ?? 0) + p[k]; } };
    for (const k in m.P) m.W[k] = 0; m.set(o.pose ?? 'idle'); Object.assign(m.P, m.T); men.push(m); return m;
  }
  const root = new THREE.Matrix4(), B = new THREE.Matrix4(), L = new THREE.Matrix4(), H = new THREE.Matrix4(), tmp = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = V(), s = V(), one = V(1, 1, 1), col = new THREE.Color();
  const mk = (out, x, y, z, rx, ry, rz, sx = 1, sy = sx, sz = sx) => out.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), s.set(sx, sy, sz));
  const hideM = new THREE.Matrix4().makeScale(0, 0, 0);
  function update(dt, near) { // near：看得到的人的位置
    for (const g of meshes) g.n = 0; let ic = 0, cn = 0; const lit = [];
    for (const m of men) {
      if (!m.on) continue; let d = 1e9; for (const v of near) d = Math.min(d, Math.hypot(m.pos.x - v.x, m.pos.z - v.z)); if (d > 50) continue;
      const P = m.P, h = Math.min(dt, 0.04) / 2; for (let k = 0; k < 2; k++) for (const n in P) { const kk = m.stiff * (n === 'jaw' ? 2 : 1); m.W[n] += ((m.T[n] - P[n]) * kk - m.W[n] * 1.35 * Math.sqrt(kk)) * h; P[n] += m.W[n] * h; }
      if (m.hopV || m.hop > 0) { m.hopV -= 30 * dt; m.hop += m.hopV * dt; if (m.hop <= 0) { m.hop = m.hopV = 0; m.W.hip -= 2; } }
      const run = clamp(m.speed / 5, 0, 1.4); m.phase += dt * (m.speed * 2.1 + (m.speed > 0.2 ? 2.5 : 0)); m.snore += dt; m.y0 += dt;
      const sw = Math.sin(m.phase) * Math.min(1, m.speed / 1.6) * 0.75, bob = Math.abs(Math.cos(m.phase)) * 0.1 * Math.min(1, m.speed / 1.6), br = Math.sin(m.y0 * 2 + m.id) * 0.02, zz = m.pose === 'sleep' ? Math.max(0, Math.sin(m.snore * 1.9)) : 0;
      mk(root, m.pos.x, m.pos.y + m.hop, m.pos.z, clamp(P.fall, 0, 1.62), m.yaw + m.spin, 0, m.scale); if (P.fall > 0.6) { root.elements[13] += 0.34 * m.scale; }
      mk(L, 0, 0.78 + P.hip + bob + br, 0, P.lean + run * 0.08, Math.sin(m.phase) * 0.06 * run, P.roll + Math.sin(m.phase) * 0.05 * run); B.multiplyMatrices(root, L);
      const put = (bone, M4, i = 0) => { for (const g of meshes) if (g.bone === bone) { if (bone === 'eye') { const v = Math.max(0.03, P.eye); g.im.setColorAt(g.n, col.setRGB(0.25 + 4.2 * v, 0.03 + 0.42 * v, 0.02 + 0.12 * v)); } g.im.setMatrixAt(g.n++, M4); } };
      put('body', B);
      mk(L, 0, 1.12 + zz * 0.04, 0.04, P.headP + zz * 0.12 - Math.sin(m.phase * 2) * 0.04 * run, P.headY, P.headR + Math.sin(m.y0 * 1.3 + m.id) * 0.03); H.multiplyMatrices(B, L); put('head', H);
      mk(L, 0, 0.3, 0.4, 0, 0, 0, 1, clamp(P.eye * 1.6, 0.12, 1.25), 1); tmp.multiplyMatrices(H, L); put('eye', tmp);
      mk(L, 0, 0.1, -0.12, -Math.max(0, P.jaw + zz * 0.28 + Math.abs(Math.sin(m.phase * 1.5)) * 0.22 * run), 0, 0); tmp.multiplyMatrices(H, L); put('jaw', tmp);
      mk(L, -0.5, 0.72, 0, P.aL + sw * 0.7 * (P.aL > -1 ? 1 : 0.2), 0, -P.sL); tmp.multiplyMatrices(B, L); put('arm', tmp);
      mk(L, 0.5, 0.72, 0, P.aR - (m.torch && !gun ? 0 : sw * 0.7 * (P.aR > -1 ? 1 : 0.2)), 0, P.sR); tmp.multiplyMatrices(B, L); put('arm', tmp); if (m.torch) { put('torch', tmp); m.muzzle ??= V(); m.muzzle.set(0, -1.12, 0).applyMatrix4(tmp); m.dir ??= V(); m.dir.set(0, -1, 0).transformDirection(tmp); }
      for (const k of [-1, 1]) { mk(L, k * 0.2, 0.78 + P.hip * (1 - clamp(P.sit, 0, 1)) + (P.sit > 0.2 ? P.hip : 0), 0, -P.sit + k * sw, k * P.sit * 0.12, 0, 1, clamp(1 + (P.sit > 0.2 ? 0 : P.hip), 0.4, 1.2), 1); tmp.multiplyMatrices(root, L); put('leg', tmp); }
      if (m.icon >= 0) { tmp.makeTranslation(m.pos.x, m.pos.y + (P.fall > 0.6 ? 1.3 : 3.0 + P.hip * 1.1) * m.scale + m.hop + Math.sin(m.y0 * 2.4) * 0.08, m.pos.z); icons.setMatrixAt(ic, tmp); aI.setXYZW(ic++, m.icon, m.fill, 1, m.icon === 0 ? 0.8 : m.icon === 3 ? 0.9 : 0.95 * m.iconS); m.iconS += (1 - m.iconS) * Math.min(1, dt * 8); }
      if (m.torch && !gun && m.light > 0.02) { // 光锥对准真正的可见范围
        const gx = m.pos.x + Math.sin(m.yaw + P.headY * 0.5) * m.range * 0.8, gz = m.pos.z + Math.cos(m.yaw + P.headY * 0.5) * m.range * 0.8; p.set(gx, m.pos.y + 0.1, gz).sub(m.muzzle); const len = p.length() * 1.12, R = Math.tan(m.fov * 0.72) * len; p.normalize(); q.setFromUnitVectors(s.set(0, 0, 1), p); tmp.compose(m.muzzle, q, s.set(R, R, len)); cones.setMatrixAt(cn, tmp);
        q.setFromEuler(e.set(0, m.yaw + P.headY * 0.5, 0)); tmp.compose(p.set(m.pos.x, m.pos.y + 0.035, m.pos.z), q, s.set(m.range, 1, m.range)); fans.setMatrixAt(cn, tmp); aF.setXYZ(cn++, m.fov, m.red, m.light); lit.push([d, m]);
      }
    }
    for (const g of meshes) { g.im.count = g.n; g.im.visible = g.n > 0; g.im.instanceMatrix.needsUpdate = true; if (g.im.instanceColor) g.im.instanceColor.needsUpdate = true; }
    icons.count = ic; icons.visible = ic > 0; icons.instanceMatrix.needsUpdate = aI.needsUpdate = true;
    cones.count = fans.count = cn; cones.visible = fans.visible = cn > 0; cones.instanceMatrix.needsUpdate = fans.instanceMatrix.needsUpdate = aF.needsUpdate = true;
    lit.sort((a, b) => a[0] - b[0]); spots.forEach((l, i) => { const m = lit[i]?.[1]; if (!m) { l.intensity = damp(l.intensity, 0, 8, dt); return; } l.position.copy(m.muzzle); l.target.position.set(m.pos.x + Math.sin(m.yaw + m.P.headY * 0.5) * m.range * 0.72, m.pos.y, m.pos.z + Math.cos(m.yaw + m.P.headY * 0.5) * m.range * 0.72); l.intensity = 150 * m.light; l.angle = m.fov; });
  }
  return { men, add: add1, update, POSES, spots };
}

// 会听、会看、会追的哨兵。S 需要 { hidden(p), lured }，动作都在 update 里推进
export const faceYaw = (m, x, z, dt, k = 7) => { m.yaw += turnTo(m.yaw, Math.atan2(x - m.pos.x, z - m.pos.z)) * (1 - Math.exp(-dt * k)); };
