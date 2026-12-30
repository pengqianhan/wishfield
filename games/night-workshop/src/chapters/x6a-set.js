// x6a《烟囱里》的零件：黑砖井壁、砖沿、炉箅子、铁皮托盘、传声筒、炭火、烟。
import * as THREE from 'three';
import { G, Kit, V, PI, TAU, clamp, lerp, rng, heatColumn, embers, clock, canvasTex, HAND } from './x6a-kit.js';

export const W = 9, BACK = -7, FRONT = 1.6; // 半宽、后墙、玩家能走到的最前面

// 砖：只有看得见的正面、四条倒角和侧边
function brickGeo(w = 1.92, h = 0.72, d = 0.5, c = 0.07) {
  const P = [], q = (a, b, e, f) => P.push(...a, ...b, ...e, ...a, ...e, ...f), x = w / 2, y = h / 2, X = x - c, Y = y - c, z = d / 2, Z = z - c;
  q([-X, -Y, z], [X, -Y, z], [X, Y, z], [-X, Y, z]);
  q([-X, Y, z], [X, Y, z], [x, y, Z], [-x, y, Z]); q([X, -Y, z], [-X, -Y, z], [-x, -y, Z], [x, -y, Z]); q([X, Y, z], [X, -Y, z], [x, -y, Z], [x, y, Z]); q([-X, -Y, z], [-X, Y, z], [-x, y, Z], [-x, -y, Z]);
  q([-x, y, Z], [x, y, Z], [x, y, -z], [-x, y, -z]); q([x, -y, Z], [-x, -y, Z], [-x, -y, -z], [x, -y, -z]); q([x, y, Z], [x, -y, Z], [x, -y, -z], [x, y, -z]); q([-x, -y, Z], [-x, y, Z], [-x, y, -z], [-x, -y, -z]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); const uv = []; for (let i = 0; i < P.length; i += 3) uv.push(P[i] * 0.22 + P[i + 2] * 0.1, P[i + 1] * 0.22 + P[i + 2] * 0.1); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}
const UVI = (s) => { s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
  #ifdef USE_INSTANCING
  { vec2 io=vec2(instanceMatrix[3].x+instanceMatrix[3].z,instanceMatrix[3].y)*.173;
  #ifdef USE_MAP
  vMapUv+=io;
  #endif
  #ifdef USE_NORMALMAP
  vNormalMapUv+=io;
  #endif
  #ifdef USE_ROUGHNESSMAP
  vRoughnessMapUv+=io;
  #endif
  }
  #endif`); };

export function createShaft(K) {
  const { game, scene, mat, world } = K, H = 16;
  const M = {
    brick: K.own('plaster', { color: 0xffffff, roughness: 0.92, metalness: 0 }, UVI, 'x6brick'),
    soot: K.own('plaster', { color: 0x4a3f3a, roughness: 0.95, metalness: 0 }),
    ash: K.own('plaster', { color: 0xe2d2bb, roughness: 0.85, metalness: 0 }),
    iron: mat('steelDark', { color: 0xa9adb2 }), rail: mat('steel', { color: 0xc9b6a0 }), tin: mat('steel', { color: 0xd8d4cc }), brass: mat('brass'), copper: mat('copper'), rust: mat('rust', { color: 0xd8a080 }), wood: mat('wood'),
    throat: (() => { const s = mat('brass'), m = s.clone(); m.userData = {}; m.side = THREE.DoubleSide; m.color.set(0x8a6a38); m.onBeforeCompile = s.onBeforeCompile; m.customProgramCacheKey = s.customProgramCacheKey; return m; })(),
    mortar: new THREE.MeshStandardMaterial({ color: 0x14100e, roughness: 1 }),
  };
  const bg = brickGeo(), dummy = new THREE.Object3D(), tint = new THREE.Color(), chunks = [];

  // ---------- 井壁：16 高一段，几段共用同一份摆法 ----------
  const lay = []; { const r = rng(31), rows = 20, rh = H / rows;
    for (let k = 0; k < rows; k++) { const y = (k + 0.5) * rh, o = k % 2 ? 0.5 : 0;
      for (let i = 0; i < 10; i++) { const x = -W + (i + o) * 2 + 0.98 - 1; if (x > W + 0.6 || x < -W - 0.6) continue; lay.push([x, y, BACK - 0.05 + r(-0.09, 0.09) + (r() < 0.04 ? 0.22 : 0), 0, r]); }
      for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const z = BACK + (i + o) * 2 + 0.1; lay.push([s * (W + 0.05 + r(-0.09, 0.09)), y, z, -s * PI / 2, r]); } }
  }
  const tone = rng(77), cols = lay.map(() => { const k = tone(0.10, 0.23), red = tone(); return red < 0.09 ? [k * 1.75, k * 0.95, k * 0.72] : red > 0.93 ? [k * 1.7, k * 1.65, k * 1.65] : [k * 0.98, k, k * 1.06]; });
  function chunk(y0) {
    const g = new THREE.Group(); g.position.y = y0; scene.add(g);
    const m = new THREE.InstancedMesh(bg, M.brick, lay.length); lay.forEach(([x, y, z, ry], i) => { dummy.position.set(x, y, z); dummy.rotation.set(0, ry, 0); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); m.setColorAt(i, tint.setRGB(...cols[i])); }); m.receiveShadow = true; m.computeBoundingSphere(); g.add(m);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(2 * W + 0.4, H), M.mortar); back.position.set(0, H / 2, BACK - 0.05); g.add(back);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(18, H), M.mortar); p.position.set(s * (W + 0.12), H / 2, BACK + 9); p.rotation.y = -s * PI / 2; g.add(p); }
    g.userData.y = y0; chunks.push(g); return g;
  }
  const nearY = (y0, y1, a = 16, b = 26) => (e) => Math.abs(e.x) < 60 && e.z > -40 && e.y > y0 - b && e.y < y1 + a;

  // ---------- 砖沿：上面一排浅色耐火砖，下面两级黑砖托着 ----------
  function ledge(b, x0, x1, y, { z0 = BACK, z1 = 0.6, solid = true, corbel = true } = {}) {
    const w = x1 - x0, d = z1 - z0, n = Math.max(1, Math.round(w / 1.7)), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    for (let i = 0; i < n; i++) { b.add(M.ash, G.box(w / n - 0.06, 0.5, d * 0.5 - 0.04, 0.07), [x0 + (i + 0.5) * w / n, y - 0.25, z0 + d * 0.75], undefined, 1, 0.2); b.add(M.ash, G.box(w / n - 0.06, 0.5, d * 0.5 - 0.04, 0.07), [x0 + (i + 0.5) * w / n, y - 0.27, z0 + d * 0.25], undefined, 1, 0.2); }
    if (corbel) { const L = x0 <= -W + 0.1, R = x1 >= W - 0.1; for (let r = 0; r < 2; r++) { const s = 0.6 + r * 0.7, a = L ? x0 : x0 + s, e = R ? x1 : x1 - s; if (e - a > 0.8) b.add(M.soot, G.box(e - a, 0.46, d - 0.5 - r * 0.8, 0.06), [(a + e) / 2, y - 0.76 - r * 0.48, z0 + (d - 0.5 - r * 0.8) / 2], undefined, 1, 0.2); } }
    return solid ? K.solid([cx, y - 0.3, cz], [w, 0.6, d], { s: 'wood' }) : null;
  }
  // 炉箅子地面：铁条之间漏出下面的火光
  function grate(b, x0, x1, y, { z0 = BACK, z1 = FRONT + 0.3, solid = true } = {}) {
    const w = x1 - x0, d = z1 - z0, n = Math.max(2, Math.round(w / 0.62)), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    for (let i = 0; i < n; i++) b.add(M.rail, G.box(w / n * 0.62, 0.3, d, 0.05), [x0 + (i + 0.5) * w / n, y - 0.15, cz], undefined, 1, 0.3);
    for (const z of [z1 - 0.12, cz, z0 + 0.2]) b.add(M.iron, new THREE.BoxGeometry(w, 0.44, 0.26), [cx, y - 0.42, z], undefined, 1, 0.3);
    if (solid) return K.solid([cx, y - 0.3, cz], [w, 0.6, d]);
  }
  // 洞口的两扇翻板：平时垂着，人都上来以后“哐”地合上，变成新地面
  function hatch(x0, x1, y) {
    const h = { shut: false, k: 0 }, w = (x1 - x0) / 2, col = K.solid([(x0 + x1) / 2, y - 0.3, (BACK + FRONT + 0.3) / 2], [x1 - x0, 0.6, FRONT + 0.3 - BACK]); col.enabled = false;
    const L = [0, 1].map((i) => { const g = new THREE.Group(), b = new K.set.Bag(g); grate(b.at([i ? -w : 0, 0, 0]), 0, w, 0, { solid: false }); b.flush({ cast: false }); g.position.set(i ? x1 : x0, y, 0); scene.add(g); K.show(g, nearY(y, y)); return g; });
    const pose = () => { const a = (1 - h.k) * 1.5; L[0].rotation.z = -a; L[1].rotation.z = a; };
    pose();
    h.close = (instant) => { if (h.shut) return; h.shut = true; col.enabled = true; if (instant) { h.k = 1; pose(); return; } K.tween(0.45, (k) => { h.k = k * k; pose(); }, () => { h.k = 1; pose(); K.sfx('gateClang', V((x0 + x1) / 2, y, -2)); K.sfx('clang', V((x0 + x1) / 2, y, -2), 0.7, 0.6); K.FX('dust', V((x0 + x1) / 2, y + 0.1, -1), 2); game.shake(0.25); }); };
    h.open = () => { h.shut = false; col.enabled = false; h.k = 0; pose(); };
    return h;
  }

  // ---------- 铁皮托盘：下面有热气就往上浮 ----------
  function plate({ x, z = -2.6, y0, y1, rest = y0, heat, up = 3.7, down = 3.0, rider = false }) {
    const g = new THREE.Group(), k = new Kit(mat); scene.add(g);
    k.add(G.lathe([[0, 0.02], [1.62, 0.02], [1.8, 0.26], [1.9, 0.28], [1.9, 0.34], [1.74, 0.32], [1.58, 0.12], [0, 0.12]], 40), M.tin).add(G.tor(1.25, 0.03, 5, 40), M.tin, [0, 0.125, 0], [PI / 2, 0, 0]).add(G.tor(0.6, 0.03, 5, 30), M.tin, [0, 0.125, 0], [PI / 2, 0, 0]);
    for (const s of [-1, 1]) k.add(G.tor(0.3, 0.06, 7, 16, PI), M.brass, [s * 1.88, 0.3, 0], [PI / 2, 0, s < 0 ? PI / 2 : -PI / 2]);
    k.build(g); const col = world.addCylinder({ pos: [x, y0 + 0.02, z], radius: 1.8, height: 0.28, moving: true, oneWay: true, data: { surface: 'metal', noCam: true, noRay: true } });
    const chain = new THREE.InstancedMesh(G.tor(0.11, 0.032, 5, 10), M.iron, 40); chain.frustumCulled = false; scene.add(chain); // 挂在上面的保险链
    const P = { g, col, y: rest, v: 0, y0, y1, x, z, hot: 0, on: false };
    P.has = (p) => p.alive && p.ground === col; g.visible = chain.visible = false; col.setPose([x, rest, z]);
    P.reset = (y = rest) => { P.y = y; P.v = 0; g.visible = chain.visible = false; col.setPose([x, y + 0.02, z]); };
    P.update = (dt, t) => {
      P.hot = heat(); P.on = K.players.some(P.has); P.idle = P.on ? 0 : (P.idle ?? 9) + dt; const go = P.hot > 0.4 && (!rider || P.idle < 1.4), top = typeof y1 === 'function' ? y1() : P.y1, want = go ? up * clamp((P.hot - 0.4) / 0.35, 0.25, 1) : -down;
      P.v += (want - P.v) * Math.min(1, dt * 5); P.y += P.v * dt; if (P.y > top) { P.y = top; P.v = Math.min(0, P.v); } if (P.y < P.y0) { P.y = P.y0; P.v = Math.max(0, P.v); }
      const w = P.hot > 0.4 ? 1 : 0.2, y = P.y + 0.02; g.position.set(x, P.y - 0.12, z); g.rotation.set(Math.sin(t * 2.1 + x) * 0.02 * w, 0, Math.sin(t * 2.7) * 0.025 * w); col.setPose([x, y, z]);
      g.visible = chain.visible = K.eyes().some(nearY(P.y, P.y, 14, 14)); if (chain.visible) { let n = 0; for (const s of [-1, 1]) for (let i = 0; i < 20; i++) { dummy.position.set(x + s * 1.88, P.y + 0.45 + i * 0.26, z); dummy.rotation.set(0, i % 2 ? PI / 2 : 0, 0); dummy.scale.set(1, 1.35, 1); dummy.updateMatrix(); chain.setMatrixAt(n++, dummy.matrix); } dummy.scale.setScalar(1); chain.instanceMatrix.needsUpdate = true; }
    };
    return P;
  }

  // ---------- 传声筒：对着喊一声，另一头的风门就翻过去 ----------
  const signTex = canvasTex(160, 160, (c) => { c.fillStyle = '#e9d9b4'; c.fillRect(0, 0, 160, 160); c.strokeStyle = '#6a4520'; c.lineWidth = 9; c.strokeRect(9, 9, 142, 142); c.fillStyle = '#8c2f1c'; c.font = `bold 104px ${HAND}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('喊', 80, 86); });
  const signM = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.7, emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 0.1, color: 0xc9bfae });
  const horns = [];
  function horn(x, y, z, onShout, { yaw = 0, sign = true, r = 3.6, tube } = {}) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw; scene.add(g); const k = new Kit(mat), bell = new THREE.Group(); g.add(bell); bell.position.set(0, 1.42, 0); bell.rotation.set(0.62, 0, x > 0 ? 0.62 : -0.62);
    k.add(G.cyl(0.09, 0.12, 1.5, 12), M.brass, [0, 0.75, 0]).add(G.cyl(0.32, 0.4, 0.14, 20), M.brass, [0, 0.07, 0]).add(G.tor(0.13, 0.04, 6, 16), M.brass, [0, 0.4, 0], [PI / 2, 0, 0]);
    if (sign) k.add(G.box(0.9, 0.9, 0.08, 0.03), M.wood, [0, 2.95, -0.1]).add(G.cyl(0.03, 0.03, 0.8, 6), M.iron, [0, 2.2, -0.12]); k.build(g);
    const kb = new Kit(mat); kb.add(G.lathe([[0.1, 0], [0.11, 0.35], [0.17, 0.62], [0.34, 0.86], [0.62, 0.98], [0.66, 1.02], [0.62, 1.05]], 30), M.brass).add(G.lathe([[0.62, 1.04], [0.34, 0.92], [0.15, 0.66], [0.02, 0.5]], 30), M.throat).add(G.tor(0.12, 0.035, 6, 16), M.brass, [0, 0.3, 0], [PI / 2, 0, 0]); kb.build(bell);
    if (sign) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.84), signM); p.position.set(0, 2.95, -0.05); g.add(p); }
    if (tube) { const t = new Kit(mat); t.add(G.tube(tube, 0.085, 60, 7), M.brass); const o = t.build(scene, { cast: false }); o.forEach((m) => K.show(m, nearY(Math.min(...tube.map((q) => q[1])), Math.max(...tube.map((q) => q[1]))))); }
    K.show(g, nearY(y, y)); const h = { g, bell, k: 0, pos: V(x, y + 1.4, z), onShout, r, idle: true }; horns.push(h); return h;
  }
  game.on('shout', (p) => { let best = null, bd = 1e9; for (const h of horns) { const d = Math.hypot(p.pos.x - h.pos.x, (p.pos.y + 1 - h.pos.y) * 1.2, (p.pos.z - h.pos.z) * 0.7); if (d < h.r && d < bd) { bd = d; best = h; } } if (!best) return; best.k = 1; K.FX('shockwave', best.pos, 1.6, '#ffcf7a'); best.onShout(p); });

  // ---------- 火 ----------
  function flames(w, h, n = 7) { // 一丛火苗：几片朝着镜头的面片
    const u = { uT: clock(), uP: { value: 0 } }, list = []; const r = rng(n * 13 + Math.round(w * 9)), P = [], U = [], S = [];
    for (let i = 0; i < n; i++) { const x = (n > 1 ? i / (n - 1) - 0.5 : 0) * w, z = r(-0.5, 0.5), hh = h * r(0.65, 1.1) * (1 - Math.abs(x) / w * 0.7), ww = r(0.8, 1.25) * Math.max(0.7, w / n * 1.5), s = r(0, 9); for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { P.push(x + a * ww / 2, b * hh, z); U.push(a * 0.5 + 0.5, b); S.push(s); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 1)); void list;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: u,
      vertexShader: 'attribute float aS; varying vec2 vU; varying float vS; uniform float uP,uT; void main(){ vU=uv; vS=aS; vec3 p=position; p.y*=.15+.95*uP; p.x+=sin(uT*6.+aS*5.+uv.y*3.)*.14*uv.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }',
      fragmentShader: `varying vec2 vU; varying float vS; uniform float uT,uP; float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ vec2 p=vU; float d=n(vec2(p.x*3.+vS,p.y*2.6-uT*2.6))*.6+n(vec2(p.x*7.,p.y*5.-uT*4.5+vS))*.4; float x=abs(p.x-.5+ (d-.5)*.5*p.y)*2.; float body=smoothstep(1.-p.y*.85,.1-p.y*.1,x)*smoothstep(1.,.55,p.y+d*.45); vec3 c=mix(vec3(1.6,.28,.04),vec3(3.6,2.1,.7),smoothstep(.35,.95,body)); gl_FragColor=vec4(c*body*smoothstep(0.,.25,uP)*smoothstep(0.,.06,p.y),1.); }` }));
    m.userData.u = u; m.renderOrder = 5; return m;
  }
  // 炭：黑壳里透着红，heat 越高越亮
  const coalG = new THREE.IcosahedronGeometry(0.42, 0);
  function coals(n, rx, rz, seed = 5) {
    const u = { uT: clock(), uH: { value: 0.3 } }, m = new THREE.MeshStandardMaterial({ color: 0x1b1614, roughness: 0.9, flatShading: true });
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP; varying float vSd;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLP=position*4.; vSd=fract(instanceMatrix[3].x*3.7+instanceMatrix[3].z*5.1);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP; varying float vSd; uniform float uT,uH;').replace('#include <emissivemap_fragment>', `float cr=sin(vLP.x*2.3+vSd*20.)*sin(vLP.y*2.9+vSd*9.)*sin(vLP.z*2.6); float k=smoothstep(.0,.55,abs(cr))*.75+.25; float pu=.75+.25*sin(uT*(1.5+vSd*2.)+vSd*40.); totalEmissiveRadiance+=mix(vec3(.75,.07,.01),vec3(4.2,1.35,.25),uH*uH)*(1.-k*.75)*pu*(.25+uH*1.1);`); };
    m.customProgramCacheKey = () => 'x6coal'; const o = new THREE.InstancedMesh(coalG, m, n), r = rng(seed); for (let i = 0; i < n; i++) { const a = r(0, TAU), d = Math.sqrt(r()); dummy.position.set(Math.cos(a) * d * rx, (1 - d) * 0.5 + r(-0.1, 0.1), Math.sin(a) * d * rz); dummy.rotation.set(r(0, 6), r(0, 6), r(0, 6)); dummy.scale.setScalar(r(0.7, 1.25)); dummy.updateMatrix(); o.setMatrixAt(i, dummy.matrix); } dummy.scale.setScalar(1); o.userData.u = u; return o;
  }
  // 一处火源：炭 + 火苗 + 火星。heat 由关卡每帧写
  function fire(x, y, z, { r = 2, n = 46, h = 2.6, bowl = false } = {}) {
    const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g); K.show(g, nearY(y, y, 14, 18)); const c = coals(n, r * (bowl ? 0.62 : 0.9), r * (bowl ? 0.55 : 0.72), Math.round(x * 3 + y) + 40); c.position.y = bowl ? 0.82 : 0.3; const f = flames(r * 1.7, h, 7); f.position.y = c.position.y + 0.1; g.add(c, f);
    if (bowl) { const k = new Kit(mat); k.add(G.lathe([[0, 0], [0.5, 0], [0.55, 0.14], [r * 0.7, 0.3], [r, 0.85], [r * 1.04, 0.9], [r * 0.95, 0.95], [r * 0.6, 0.45], [0, 0.4]], 30), M.iron); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5; k.add(G.cyl(0.07, 0.09, 0.5, 8), M.iron, [Math.cos(a) * 0.6, 0.1, Math.sin(a) * 0.6]); } k.build(g); }
    return { g, x, y, z, set(v) { c.userData.u.uH.value = clamp(v, 0, 1.2); f.userData.u.uP.value = clamp(v * 1.1 - 0.12, 0, 1.25); f.visible = v > 0.08; } };
  }

  // ---------- 风门：带轴的铁板，朝哪边斜，热气就去另一边 ----------
  function flap(x, y, z, { w = 2.6, h = 4.6, tilt = 0.62 } = {}) {
    const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g); K.show(g, nearY(y, y)); const k = new Kit(mat);
    k.add(G.box(w, 0.2, h, 0.05), M.rust).add(G.cyl(0.17, 0.17, h + 0.7, 14), M.brass, [0, 0, 0], [PI / 2, 0, 0]); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.add(G.sph(0.09, 8, 6), M.brass, [s * (w / 2 - 0.2), 0.11, (i - 1.5) * h / 4.2]); for (const s of [-1, 1]) k.add(G.box(w * 0.92, 0.1, 0.24, 0.03), M.iron, [0, 0.13, s * h * 0.33]); k.build(g);
    return { g, a: 0, tilt, set(side) { this.want = side * tilt; }, snap() { this.a = this.want; g.rotation.z = this.a; }, update(dt) { this.a += (this.want - this.a) * Math.min(1, dt * 11); g.rotation.z = this.a; } };
  }
  // 炉膛盖：铰链在右边，竖着是开，盖下来热气就拐去左边
  function lid(x, y, z, w = 5.4, d = 4.6) {
    const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g); K.show(g, nearY(y, y)); const k = new Kit(mat); k.add(G.box(w, 0.2, d, 0.05), M.rust, [-w / 2, 0, 0]).add(G.cyl(0.19, 0.19, d + 0.6, 14), M.brass, [0, 0, 0], [PI / 2, 0, 0]).add(G.cyl(0.1, 0.1, 1.2, 10), M.iron, [0, 0, 0]); for (const s of [-1, 1]) k.add(G.box(w * 0.94, 0.12, 0.26, 0.03), M.iron, [-w / 2, 0.14, s * d * 0.33]); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) k.add(G.sph(0.09, 8, 6), M.brass, [-0.5 - i * (w - 1) / 4, 0.12, s * (d / 2 - 0.2)]); k.build(g);
    return { g, a: 0, want: 0, update(dt) { this.a += (this.want - this.a) * Math.min(1, dt * 9); g.rotation.z = this.a; } };
  }
  // 一段看得见的热气：柱子 + 火星。power 平滑过渡
  function flue(x, y0, y1, r, { z = -2.6, power, top, color } = {}) {
    const m = heatColumn(r, y1 - y0, color); m.position.set(x, (y0 + y1) / 2, z); const e = embers(r * 0.75, y1 - y0, r * 0.6, 46, { speed: 6 }); e.position.set(x, y0, z); scene.add(m, e);
    const F = { x, y0, y1, r, k: 0, m, e, vis: nearY(y0, y1, 6, 14), update(dt) { const p = power(), h = top?.() ?? y1; F.k += (p - F.k) * Math.min(1, dt * 4); const on = F.k > 0.03 && K.eyes().some(F.vis); m.visible = e.visible = on; if (!on) return; m.userData.u.uP.value = F.k * 1.15; e.userData.u.uP.value = F.k; const q = clamp((h - y0) / (y1 - y0), 0.02, 1); m.userData.u.uTop.value += (q - m.userData.u.uTop.value) * Math.min(1, dt * 3); e.userData.u.uTop.value = m.userData.u.uTop.value; } };
    return F;
  }
  // 发光的热气槽：沿着地面或墙的暗红到橙的缝，告诉人热气去哪了
  function slot(pts, power, w = 0.34) {
    const m = new THREE.MeshStandardMaterial({ color: 0x120a06, emissive: 0xff5a1c, emissiveIntensity: 0, roughness: 1 }), g = new Kit(mat); for (let i = 0; i + 1 < pts.length; i++) { const a = V(...pts[i]), b = V(...pts[i + 1]), d = a.distanceTo(b), mid = a.clone().add(b).multiplyScalar(0.5), hor = Math.abs(a.y - b.y) < 0.01; g.add(new THREE.BoxGeometry(hor ? d + w : w, hor ? w : d + w, 0.08), m, [mid.x, mid.y, mid.z]); }
    const o = g.build(scene, { cast: false, receive: false }); o.forEach((q) => K.show(q, nearY(Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1])))));
    let k = 0; return { update(dt, t) { k += (power() - k) * Math.min(1, dt * 5); m.emissiveIntensity = k * (3.2 + Math.sin(t * 9 + pts[0][0]) * 0.5) + 0.05; } };
  }
  const upd = (dt) => { for (const h of horns) { if (h.k > 0) h.k = Math.max(0, h.k - dt * 2.2); const s = 1 + Math.sin(h.k * 16) * h.k * 0.2; h.bell.scale.set(s, 1 + h.k * 0.25, s); } };
  return { M, H, chunk, chunks, brickG: bg, ledge, grate, hatch, plate, horn, horns, fire, flames, coals, flap, lid, flue, slot, nearY, update: upd };
}
