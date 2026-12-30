// 油漆架的漆：会按"谁在看"变透明的漆面、漆盘、脚印、漆流、鞋套。逻辑在 x1b.js。
import { THREE, V, PI, TAU, clamp, lerp, damp, rnd, mtx, rbox, cyl, lathe, tube, ball, canvasTex, HAND } from './x1a-kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const PAINT = { Y: '#f2a008', B: '#1f6fe0', G: '#2fb14a', R: '#d8341f', W: '#f1ece0', P: '#7d3fb0', O: '#ef6a1a' };
export const NAME = { Y: '黄', B: '蓝', G: '绿' };
export const lin = (k) => new THREE.Color(PAINT[k]);

export function merge(list) {
  const out = list.map(([g, pos, rot, scl]) => { const q = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); q.clearGroups(); q.applyMatrix4(mtx(pos, rot, scl)); return q; });
  return mergeGeometries(out, false);
}
export const wet = (c, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.24, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.07, envMapIntensity: 1.1, ...o });

const drip = (len, r = 0.13) => lathe([[0, -len], [r * 0.7, -len + r * 0.3], [r, -len + r * 1.2], [r * 0.62, -len + r * 3.2], [r * 0.5, -len * 0.4], [r * 0.9, 0], [0, 0]].map(([x, y]) => [x, Math.min(0, y)]), 9);
// 一摊漆：边缘不规则，四周往下滴。顶面在 y=0
export function coatGeo(w, d, thick = 0.12) {
  const s = new THREE.Shape(), n = 44, a = rnd(0, 6), hw = w / 2 + 0.06, hd = d / 2 + 0.06;
  for (let i = 0; i <= n; i++) { const t = i / n * TAU, c = Math.cos(t), q = Math.sin(t), k = 1 / Math.pow(Math.pow(Math.abs(c), 7) + Math.pow(Math.abs(q), 7), 1 / 7), j = 1 + 0.018 * Math.sin(t * 9 + a) + 0.012 * Math.sin(t * 15 + a * 2); s[i ? 'lineTo' : 'moveTo'](c * k * hw * j, q * k * hd * j); }
  const top = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 6 }); top.rotateX(-PI / 2); top.translate(0, -thick - 0.05, 0);
  const L = [[top]], m = Math.round((w + d) * 1.5);
  for (let i = 0; i < m; i++) { const f = rnd() < 0.5, x = f ? rnd(-hw + 0.2, hw - 0.2) : (rnd() < 0.5 ? -hw : hw) * 0.985, z = f ? hd * 0.985 : rnd(-hd + 0.2, hd - 0.2); L.push([drip(rnd(0.25, 1.1), rnd(0.09, 0.16)), [x, -0.06, z]]); }
  return merge(L);
}

// 脚下的漆布：米白底，泼得到处都是
export function clothTex(seed = 1) {
  const t = canvasTex(1024, 1024, (g, W, H) => {
    g.fillStyle = '#cfc6b2'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '90,74,50' : '255,250,235'},${rnd(0, 0.09)})`; g.fillRect(rnd(0, W), rnd(0, H), rnd(1, 3), rnd(4, 26)); }
    const C = Object.values(PAINT).filter((c) => c !== PAINT.W);
    for (let i = 0; i < 30; i++) { g.fillStyle = C[Math.floor(rnd(0, C.length))]; g.globalAlpha = rnd(0.35, 0.8); const x = rnd(0, W), y = rnd(0, H), r = rnd(5, 26); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); for (let k = 0; k < 12; k++) { const a = rnd(0, 6.3), q = r * rnd(1.1, 2.8); g.beginPath(); g.arc(x + Math.cos(a) * q, y + Math.sin(a) * q, rnd(0.8, r * 0.22), 0, 7); g.fill(); } }
    for (let i = 0; i < 7; i++) { g.strokeStyle = C[Math.floor(rnd(0, C.length))]; g.globalAlpha = 0.4; g.lineWidth = rnd(3, 9); let x = rnd(0, W), y = rnd(0, H); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 8; k++) g.lineTo(x += rnd(-60, 60), y += rnd(-60, 60)); g.stroke(); }
    g.globalAlpha = 1;
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// 搅拌缸里的漆：几种颜色搅成漩涡
export const swirlTex = () => canvasTex(1024, 1024, (g, W) => {
  g.fillStyle = '#c23a22'; g.fillRect(0, 0, W, W); const C = [PAINT.Y, PAINT.B, PAINT.R, PAINT.G, PAINT.W, PAINT.P, PAINT.O];
  g.translate(W / 2, W / 2); g.lineCap = 'round';
  for (let i = 0; i < 90; i++) { g.strokeStyle = C[i % C.length]; g.globalAlpha = rnd(0.5, 0.95); g.lineWidth = rnd(8, 46); const a0 = rnd(0, TAU), r0 = rnd(10, 90); g.beginPath(); for (let k = 0; k <= 60; k++) { const q = k / 60, r = r0 + q * 460, a = a0 + q * 5.2 + Math.sin(q * 9 + i) * 0.06; g[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); }
  g.globalAlpha = 0.25; for (let i = 0; i < 160; i++) { g.strokeStyle = i % 2 ? '#fff' : '#000'; g.lineWidth = rnd(1, 3); const a0 = rnd(0, TAU); g.beginPath(); for (let k = 0; k <= 40; k++) { const q = k / 40, r = 20 + q * 480, a = a0 + q * 5.2; g[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); }
});

// 油漆桶：原点在桶底中心，口朝上
export function canParts(r = 1.5, h = 3.2, lo = false) { // lo：远处货架上的省面版
  const body = lathe([[0, 0], [r * 0.97, 0], [r, 0.05], [r * 0.97, 0.14], [r * 0.97, h - 0.16], [r, h - 0.08], [r * 1.01, h], [r * 0.9, h + 0.03], [r * 0.86, h - 0.08], [0, h - 0.1]], lo ? 14 : 32);
  const label = new THREE.CylinderGeometry(r * 0.982, r * 0.982, h * 0.62, lo ? 14 : 32, 1, true); label.translate(0, h * 0.48, 0);
  if (lo) return { body: lathe([[r * 0.97, 0], [r * 0.97, h - 0.16], [r * 1.01, h], [r * 0.86, h - 0.06], [0, h - 0.07]], 14), label, lid: merge([[lathe([[r * 0.88, 0.04], [0, 0.04]], 12), [0, h - 0.06, 0]], ...[0, 1, 2].map((i) => [new THREE.BoxGeometry(0.3, h * (0.3 + i * 0.12), 0.1), [Math.cos(i * 2.2) * r * 0.99, h - h * (0.15 + i * 0.06), Math.sin(i * 2.2) * r * 0.99], [0, PI / 2 - i * 2.2, 0]])]) };
  const lid = merge([[lathe([[0, 0.02], [r * 0.84, 0.02], [r * 0.86, 0.06], [r * 0.9, 0.07], [0, 0.07]], lo ? 12 : 28), [0, h - 0.06, 0]], ...Array.from({ length: 6 }, (_, i) => { const a = i * 1.05 + rnd(0, 0.4); return [drip(rnd(0.5, h * 0.7), 0.16), [Math.cos(a) * r * 0.99, h - 0.02, Math.sin(a) * r * 0.99]]; })]);
  const wire = tube([[-r, h * 0.8, 0], [-r * 1.15, h * 0.75, r * 0.6], [-r * 0.6, h * 0.62, r * 1.25], [r * 0.6, h * 0.62, r * 1.25], [r * 1.15, h * 0.75, r * 0.6], [r, h * 0.8, 0]], 0.045, 24, 5);
  return { body, label, lid, wire };
}
export const canLabel = () => { // 灰度标签，用实例颜色染色
  const t = canvasTex(1024, 256, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#efe6cf'; g.fillRect(0, 46, w, 120); for (const x of [0, 512]) { g.fillStyle = '#2a2320'; g.font = `700 84px ${HAND}`; g.textAlign = 'center'; g.fillText('工坊牌油漆', x + 256, 134); g.font = `30px ${HAND}`; g.fillStyle = '#fff'; g.fillText('未干勿碰 · 干了也别碰', x + 256, 214); } });
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 });
};

// 漆流：从 a 到 b 的一股，带下坠弧线
export function stream(scene) {
  const N = 10, m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10, N, true), wet('#fff', { roughness: 0.16 })); m.frustumCulled = false; m.visible = false; m.castShadow = true; scene.add(m);
  const p = m.geometry.attributes.position, base = p.array.slice(); let k = 0;
  return { mesh: m, get k() { return k; }, set(a, b, on, color, r, dt, t) {
    k = clamp(k + (on ? dt * 3.4 : -dt * 4.2), 0, 1); m.visible = k > 0.01; if (!m.visible) return; m.material.color.lerp(lin(color ?? 'W'), on ? 0.4 : 0);
    for (let i = 0; i < p.count; i++) { const q0 = 0.5 - base[i * 3 + 1], q = on ? Math.min(q0, k) : Math.max(q0, 1 - k), rr = r * (1 - q * 0.45) * (1 + 0.12 * Math.sin(q * 22 - t * 18)); const y = lerp(a.y, b.y, q * q * 0.75 + q * 0.25); p.setXYZ(i, lerp(a.x, b.x, Math.sqrt(q)) + base[i * 3] * rr, y, lerp(a.z, b.z, Math.sqrt(q)) + base[i * 3 + 2] * rr); }
    p.needsUpdate = true; m.geometry.computeVertexNormals();
  } };
}

// 地上的脚印和漆点
export function decals(scene) {
  const alpha = (draw) => { const t = canvasTex(64, 128, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; draw(g, w, h); }, false); return t; };
  const mk = (tex, n, s) => { const g = new THREE.PlaneGeometry(s[0], s[1]); g.rotateX(-PI / 2); const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ alphaMap: tex, transparent: true, roughness: 0.25, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), n); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; m.setColorAt(0, new THREE.Color()); scene.add(m); let i = 0; const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0); return (x, y, z, yaw, c, k = 1) => { M.compose(V(x, y + 0.02, z), q.setFromAxisAngle(up, yaw), V(k, 1, k)); m.setMatrixAt(i, M); m.setColorAt(i, lin(c)); m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; i = (i + 1) % n; m.count = Math.max(m.count, i || n); }; };
  const foot = mk(alpha((g) => { g.beginPath(); g.ellipse(32, 44, 21, 32, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(32, 96, 15, 20, 0, 0, 7); g.fill(); }), 260, [0.26, 0.42]);
  const splat = mk(alpha((g) => { g.scale(1, 2); g.beginPath(); g.arc(32, 32, 15, 0, 7); g.fill(); for (let i = 0; i < 26; i++) { const a = rnd(0, 6.3), r = rnd(13, 28); g.beginPath(); g.arc(32 + Math.cos(a) * r, 32 + Math.sin(a) * r, rnd(1, 5), 0, 7); g.fill(); } }), 90, [1.5, 1.5]);
  return { foot, splat };
}

// 鞋套：把漆裹在脚和小腿上，腰上再溅几点。离开时必须 dispose
export function socks(player) {
  const m = wet('#fff'), bones = {}; player.avatar.root.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  const tt = player.id === 1, r = tt ? 0.105 : 0.098, mine = [], c = new THREE.Color('#fff');
  const foot = merge([[ball(1, 16, 12), [0, -0.012, 0.035], [0, 0, 0], [r, 0.082, r * 1.5]], [ball(1, 14, 10), [0, 0.055, -0.005], [0, 0, 0], [r * 0.86, 0.07, r * 0.9]]]);
  const shin = merge([[lathe([[r * 0.7, -0.13], [r * 0.78, -0.02], [r * 0.7, 0.03], [r * 0.45, 0.045]], 14)], ...[0, 1, 2, 3].map((i) => [ball(0.02, 8, 6), [Math.cos(i * 1.7) * r * 0.74, 0.045 + (i % 2) * 0.02, Math.sin(i * 1.7) * r * 0.74], [0, 0, 0], [1, 1.7, 1]])]);
  const dots = merge(Array.from({ length: 9 }, (_, i) => { const a = i * 2.3; return [ball(rnd(0.018, 0.042), 8, 6), [Math.cos(a) * (tt ? 0.2 : 0.15), rnd(-0.07, 0.16), Math.sin(a) * (tt ? 0.16 : 0.15)], [0, 0, 0], [1, 1.1, 0.6]]; }));
  for (const [n, g] of [['foL', foot], ['foR', foot], ['shL', shin], ['shR', shin], ['hips', dots]]) { const o = new THREE.Mesh(g, m); o.visible = false; o.castShadow = false; o.receiveShadow = true; o.frustumCulled = false; bones[n]?.add(o); mine.push(o); }
  return { set(k) { mine.forEach((o) => (o.visible = !!k)); if (k) c.copy(lin(k)); }, update(dt) { m.color.lerp(c, 1 - Math.exp(-dt * 9)); }, dispose() { mine.forEach((o) => { o.removeFromParent(); o.geometry.dispose(); }); m.dispose(); } };
}
