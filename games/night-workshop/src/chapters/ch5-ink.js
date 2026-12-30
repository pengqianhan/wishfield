// 第五章的活物：会追人的墨水、墨触手、折纸鹤、折纸船
import * as THREE from 'three';
import { Kit, rnd, shade } from './ch5-paper.js';

const { damp, lerp } = THREE.MathUtils;

export const inkMaterial = () => new THREE.MeshPhysicalMaterial({ color: '#0b1030', roughness: 0.16, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.7, emissive: '#0a1450', emissiveIntensity: 0.35 });

// 会慢慢起伏的墨海（平面躺平：局部 xy，z 朝上）
export function seaMaterial() {
  const m = inkMaterial(), t = { value: 0 }; m.userData.t = t; m.color.set('#0c1238');
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = t;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      uniform float uT;
      vec3 swell( vec2 p ){ // 高度和两个方向的斜率
        float a = p.x * .11 + p.y * .07 + uT * .9, b = p.x * -.05 + p.y * .16 - uT * .7, c = p.x * .31 + p.y * .23 + uT * 1.7;
        return vec3( sin( a ) * .55 + sin( b ) * .5 + sin( c ) * .16, cos( a ) * .0605 - cos( b ) * .025 + cos( c ) * .0496, cos( a ) * .0385 + cos( b ) * .08 + cos( c ) * .0368 ); }`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 sw = swell( position.xy ); objectNormal = normalize( vec3( - sw.y * 1.6, - sw.z * 1.6, 1. ) );')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += sw.x + .75;');
  };
  m.customProgramCacheKey = () => 'ch5sea';
  return m;
}

// 一道往 -Z 涌的墨浪。z 是浪尖位置，宽 w，后面拖着一大片
export function createFlood(parent, mat, w = 34) {
  const NX = 96, prof = [[0.1, -0.02], [-0.3, 0.12], [-0.58, 0.45], [-0.62, 0.85], [-0.42, 1.18], [0, 1.4], [0.55, 1.45], [1.2, 1.3], [2.1, 0.98], [3.4, 0.64], [6, 0.38], [12, 0.24], [60, 0.2]], NP = prof.length;
  const geo = new THREE.BufferGeometry(), pos = new Float32Array((NX + 1) * NP * 3), idx = [];
  for (let i = 0; i < NX; i++) for (let j = 0; j < NP - 1; j++) { const a = i * NP + j, b = a + NP; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; parent.add(mesh);
  // 浪前甩出来的墨珠
  const N = 26, drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9), mat, N), st = Array.from({ length: N }, () => ({ x: rnd(-w / 2, w / 2), t: rnd(0, 1), v: rnd(0.7, 1.4), s: rnd(0.1, 0.34) })), m4 = new THREE.Matrix4();
  drops.castShadow = true; drops.frustumCulled = false; parent.add(drops);
  const f = { mesh, drops, z: 0, flinch: 0, lightX: 0, h: 1, get visible() { return mesh.visible; }, set visible(v) { mesh.visible = drops.visible = v; } };
  // t 时间；y 地面高
  f.update = (dt, t, y = 0) => {
    if (!mesh.visible) return;
    for (let i = 0; i <= NX; i++) {
      const x = (i / NX - 0.5) * w, n1 = Math.sin(x * 0.55 + t * 1.5) * 0.75 + Math.sin(x * 1.35 - t * 2.2) * 0.42 + Math.sin(x * 2.6 + t * 3) * 0.14, burn = f.flinch * Math.exp(-((x - f.lightX) ** 2) / 26);
      const hh = f.h * (1 + 0.24 * Math.sin(x * 0.9 + t * 2.1) + 0.1 * Math.sin(x * 2.1 - t * 2.8)) * (1 - burn * 0.62);
      for (let j = 0; j < NP; j++) { const k = (i * NP + j) * 3, q = prof[j], near = Math.exp(-q[0] * 0.35); pos[k] = x + Math.sin(t * 2 + j + x) * 0.06; pos[k + 1] = y + q[1] * (j > 0 && j < NP - 2 ? hh : 1); pos[k + 2] = f.z + q[0] - n1 * near + burn * 3 * near; }
    }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
    st.forEach((d, i) => { d.t += dt * d.v; if (d.t > 1) { d.t = 0; d.x = rnd(-w / 2, w / 2); d.s = rnd(0.1, 0.34); } const s = d.s * (1 - d.t * 0.5) * (1 - f.flinch * 0.6); m4.makeScale(s, s * (1.3 - d.t * 0.6), s); m4.setPosition(d.x, y + 0.1 + Math.sin(d.t * Math.PI) * 1.8 * d.v * f.h, f.z - 0.4 - d.t * 2.6 * d.v); drops.setMatrixAt(i, m4); });
    drops.instanceMatrix.needsUpdate = true;
  };
  return f;
}

// 墨触手：从墨里冒出来往上够，被光照或剪断就缩回去
export function createTentacle(parent, mat, { x, z, h = 7, y = 0 }) {
  const N = 11, R = 9, geo = new THREE.CylinderGeometry(1, 1, 1, R, N, true), P = geo.attributes.position, base = P.array.slice(), mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; mesh.frustumCulled = false; parent.add(mesh);
  const o = { x, z, y, h, up: 0, want: 0, mesh, tip: new THREE.Vector3(x, y, z), reach: new THREE.Vector3(0, 0, 0), hurt: 0, seed: rnd(0, 9) };
  o.update = (dt, t) => {
    o.hurt = Math.max(0, o.hurt - dt); o.up = damp(o.up, o.hurt > 0 ? 0 : o.want, o.hurt > 0 ? 6 : 2.6, dt); mesh.visible = o.up > 0.02; if (!mesh.visible) { o.tip.set(o.x, o.y - 1, o.z); return; }
    const H = o.h * o.up;
    for (let i = 0; i < P.count; i++) {
      const v = base[i * 3 + 1] + 0.5, r = lerp(0.75, 0.1, v ** 0.8) * (0.7 + 0.3 * o.up) * (1 + 0.12 * Math.sin(v * 14 - t * 5)), sx = Math.sin(v * 3.2 + t * 1.8 + o.seed) * 0.9 * v + o.reach.x * v * v, sz = Math.cos(v * 2.6 + t * 1.5 + o.seed) * 0.6 * v + o.reach.z * v * v;
      P.setXYZ(i, o.x + base[i * 3] * r + sx, o.y + v * H, o.z + base[i * 3 + 2] * r + sz);
    }
    P.needsUpdate = true; geo.computeVertexNormals();
    o.tip.set(o.x + Math.sin(3.2 + t * 1.8 + o.seed) * 0.9 + o.reach.x, o.y + H, o.z + Math.cos(2.6 + t * 1.5 + o.seed) * 0.6 + o.reach.z);
  };
  o.update(0, 0);
  return o;
}

// 折纸鹤：头朝 +Z；wing(a) 扇翅膀；seat(i) 两个座位
export function createCrane(paper) {
  const g = new THREE.Group(), A = '#f2ead8', B = '#e2742c', D = '#1f8c84', E = '#d8cbb0';
  const body = new Kit(paper);
  body.fold([ // 背、肚子、脖子、尾巴
    [[0, 0.55, 2.0], [-0.95, 0.35, 0], [0.95, 0.35, 0], A], [[0, 0.55, -2.0], [0.95, 0.35, 0], [-0.95, 0.35, 0], A],
    [[0, -1.1, 0], [-0.95, 0.35, 0], [0, 0.55, 2.0], E], [[0, -1.1, 0], [0, 0.55, 2.0], [0.95, 0.35, 0], shade(E, -0.08)],
    [[0, -1.1, 0], [0, 0.55, -2.0], [-0.95, 0.35, 0], E], [[0, -1.1, 0], [0.95, 0.35, 0], [0, 0.55, -2.0], shade(E, -0.08)],
    [[-0.3, 0.3, 1.5], [0.3, 0.3, 1.5], [0, 3.1, 3.3], B], [[0, -0.2, 2.1], [0.3, 0.3, 1.5], [0, 3.1, 3.3], shade(B, -0.12)], [[0, -0.2, 2.1], [0, 3.1, 3.3], [-0.3, 0.3, 1.5], shade(B, 0.1)],
    [[0, 3.1, 3.3], [-0.16, 2.6, 3.05], [0, 2.35, 4.5], A], [[0, 3.1, 3.3], [0, 2.35, 4.5], [0.16, 2.6, 3.05], E],
    [[-0.3, 0.3, -1.5], [0, 2.7, -4.0], [0.3, 0.3, -1.5], D], [[0, -0.2, -2.1], [0, 2.7, -4.0], [-0.3, 0.3, -1.5], shade(D, 0.12)],
  ]);
  g.add(body.mesh());
  const wings = [-1, 1].map((e) => {
    const k = new Kit(paper), r = (a, b, c) => (e > 0 ? [a, b, c] : [a, c, b]);
    k.fold([
      [...r([0, 0, 1.5], [e * 2.8, 0.25, 0.9], [e * 2.6, 0.2, -0.5]), A], [...r([0, 0, 1.5], [e * 2.6, 0.2, -0.5], [0, 0, -1.6]), E],
      [...r([e * 2.8, 0.25, 0.9], [e * 5.8, 0.1, -0.3], [e * 2.6, 0.2, -0.5]), e < 0 ? B : D],
      [...r([0, 0.02, 1.5], [e * 1.5, 0.16, 1.2], [e * 1.4, 0.14, -1.05]), e < 0 ? '#f3c98f' : '#9fd0c4'],
    ]);
    const w = new THREE.Group(); w.position.set(e * 0.55, 0.42, 0); w.add(k.mesh()); g.add(w); return w;
  });
  g.wing = (a) => { wings[0].rotation.z = -a; wings[1].rotation.z = a; };
  g.seat = (i, out) => g.localToWorld(out.set(i ? 0.5 : -0.5, 0.52, i ? -0.75 : 0.45));
  return g;
}

// 折纸船：甲板平的，能站人
export function boatKit(k, c = '#f2ead8', stripe = '#c8402e') {
  const y = 0, b = -0.95, L = 2.5, W = 1.35, d = shade(c, -0.1);
  k.fold([
    [[-L - 0.7, y + 0.35, 0], [-L * 0.62, b, 0], [-L * 0.6, y, W], c], [[-L * 0.6, y, W], [-L * 0.62, b, 0], [L * 0.62, b, 0], c], [[-L * 0.6, y, W], [L * 0.62, b, 0], [L * 0.6, y, W], c], [[L * 0.6, y, W], [L * 0.62, b, 0], [L + 0.7, y + 0.35, 0], c],
    [[-L - 0.7, y + 0.35, 0], [-L * 0.6, y, -W], [-L * 0.62, b, 0], d], [[-L * 0.6, y, -W], [L * 0.62, b, 0], [-L * 0.62, b, 0], d], [[-L * 0.6, y, -W], [L * 0.6, y, -W], [L * 0.62, b, 0], d], [[L * 0.6, y, -W], [L + 0.7, y + 0.35, 0], [L * 0.62, b, 0], d],
    [[-L * 0.6, y + 0.01, W + 0.02], [L * 0.6, y + 0.01, W + 0.02], [L * 0.6, y - 0.26, W * 0.82], stripe], [[-L * 0.6, y + 0.01, W + 0.02], [L * 0.6, y - 0.26, W * 0.82], [-L * 0.6, y - 0.26, W * 0.82], stripe],
    [[-L - 0.7, y + 0.35, 0], [-L * 0.6, y, W], [-L * 0.6, y, -W], shade(c, -0.05)], [[L + 0.7, y + 0.35, 0], [L * 0.6, y, -W], [L * 0.6, y, W], shade(c, -0.05)],
  ]);
  k.box(L * 1.24, 0.08, W * 1.98, shade(c, 0.1), [0, y - 0.03, 0]);
  for (const e of [-1, 1]) k.box(L * 1.26, 0.16, 0.1, stripe, [0, y + 0.06, e * W], [0, 0, 0], { wax: 0.5 }); // 船帮、甲板线、小旗
  for (const x of [-0.75, 0, 0.75]) k.box(0.05, 0.02, W * 1.9, shade(stripe, 0.35), [x, y + 0.015, 0], [0, 0, 0], { wax: 0 });
  k.box(0.08, 1.7, 0.08, '#8a5a32', [-L * 0.86, y + 0.9, 0]); k.shape([[0, 0], [0.8, 0.28], [0, 0.56]], stripe, [-L * 0.85, y + 1.15, 0], [0, -0.35, 0], { d: 0.04 });
  return k;
}
