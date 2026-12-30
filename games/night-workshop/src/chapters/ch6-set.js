// 第六章布景：湿瓦片、铁皮、烟囱、天空和闪电、远处小镇、看得见的风。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G } from './ch3-boss.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const TAU = Math.PI * 2, PI = Math.PI;
export const { clamp, lerp, smoothstep } = THREE.MathUtils;
export const ease = (t) => t * t * (3 - 2 * t);
export const turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const pick = (a) => a[Math.floor(Math.random() * a.length)];
export const HAND = '"Kaiti SC","STKaiti","KaiTi","Songti SC",serif';

let seed = 11;
export const reseed = (n = 11) => { seed = n; };
export const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); };

export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// ---------- 天气共用的参数 ----------
export const U = { uT: { value: 0 }, uWet: { value: 1 }, uFlash: { value: 0 }, uDawn: { value: 0 } };

const NOISE = `
  float wH(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float wN(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(wH(i),wH(i+vec2(1,0)),f.x),mix(wH(i+vec2(0,1)),wH(i+vec2(1,1)),f.x),f.y); }
  float wF(vec2 p){ return wN(p)*.55+wN(p*2.1+3.)*.28+wN(p*4.3+7.)*.17; }`;

// 湿：水膜压低粗糙度、颜色变深；平的地方有积水和雨点涟漪，斜的地方有往下淌的水痕
function wet(m, { puddle = 0.6, streak = 0.5, dark = 0.72, min = 0.07 } = {}) {
  const prev = m.onBeforeCompile, key = `ch6wet${puddle}|${streak}|${dark}|${min}|${m.name}`;
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r);
    Object.assign(s.uniforms, { uT: U.uT, uWet: U.uWet });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 q=vec4(transformed,1.); vec3 nn=objectNormal;
        #ifdef USE_INSTANCING
          q=instanceMatrix*q; nn=mat3(instanceMatrix)*nn;
        #endif
        vWP=(modelMatrix*q).xyz; vWN=normalize(mat3(modelMatrix)*nn); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; varying vec3 vWN; uniform float uT,uWet; ${NOISE}
      vec2 wRip(vec2 p,float k){ vec2 c=floor(p),f=fract(p); float h=wH(c+k); vec2 o=vec2(.3+.4*wH(c+k+1.7),.3+.4*wH(c+k+4.1)); float t=fract(uT*(.8+.5*h)+h*9.); vec2 d=f-o; float l=length(d)+1e-4, r=t*.34; return d/l*sin((l-r)*46.)*smoothstep(.075,.0,abs(l-r))*(1.-t); }
      float wFilm=0., wPud=0.;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        { vec3 wn=normalize(vWN); float up=clamp(wn.y,0.,1.), n=wF(vWP.xz*.42+vWP.y*.1);
          wFilm=uWet*smoothstep(.0,.35,up+.15); wPud=uWet*smoothstep(.9,.985,up)*smoothstep(${(1 - puddle).toFixed(2)},${(1.18 - puddle).toFixed(2)},n);
          float side=abs(wn.x)>abs(wn.z)?vWP.z:vWP.x; float run=smoothstep(.62,.8,wN(vec2(side*3.2,vWP.y*.55+uT*1.1+wH(vec2(floor(side*3.2),2.))*7.)))*${streak.toFixed(2)}*uWet*smoothstep(.97,.7,up);
          diffuseColor.rgb*=mix(1.,${dark.toFixed(2)},max(wFilm,uWet*.7)*(.7+.5*n)); diffuseColor.rgb*=1.-.3*wPud;
          roughnessFactor=mix(roughnessFactor,max(${min.toFixed(2)},roughnessFactor*.42),wFilm*(.5+.5*n)); roughnessFactor=mix(roughnessFactor,.045,wPud); roughnessFactor=mix(roughnessFactor,.12,run); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if(uWet>.01){ vec3 wn=normalize(vWN); if(wn.y>.6){ vec2 r=wRip(vWP.xz*1.15,0.)+wRip(vWP.xz*1.9+5.,9.)*.7; float k=wPud*.5+.12*wFilm; vec3 flatN=normalize((viewMatrix*vec4(wn,0.)).xyz);
          normal=normalize(mix(normal,flatN,wPud*.92)); normal=normalize(normal+(viewMatrix*vec4(r.x,0.,r.y,0.)).xyz*k); } }`);
  };
  m.customProgramCacheKey = () => key;
  return m;
}

export function createSet(game) {
  const { scene, mats, stage } = game;
  reseed();
  const own = (name, over) => { const s = mats.get(name, over), m = s.clone(); m.userData = {}; m.name = name; m.onBeforeCompile = s.onBeforeCompile; for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) if (m[k]) m[k] = s[k]; follow.push([m, s]); return m; };
  const follow = []; // 照片贴图晚到时跟着换
  const M = {
    tile: own('roofTile', { color: 0xb9a3a0 }), tileB: own('roofTile', { color: 0x7f95b4 }), lead: own('plaster', { color: 0x8794a4, roughness: 0.8 }), brick: own('plaster', { color: 0xa66a54 }),
    tin: own('steel', { color: 0xaebac4, roughness: 0.75 }), iron: own('steelDark', { color: 0x9aa3ad }), rust: own('rust', { color: 0xd0a890 }), wood: own('woodLight', { color: 0xb9a48c }), beam: own('wood', { color: 0xb8a490 }),
    trim: own('woodPainted', { color: 0xd8dfe2 }), clay: own('cork', { color: 0xc77d5a }), brass: own('brass'), wall: own('plaster', { color: 0x9c9384 }),
  };
  wet(M.tile, { puddle: 0, streak: 0.7, dark: 0.85 }); wet(M.tileB, { puddle: 0, streak: 0.7, dark: 0.9 }); wet(M.lead, { puddle: 0.62, streak: 0.4, dark: 0.8 }); wet(M.brick, { puddle: 0.2, streak: 0.8, dark: 0.8, min: 0.25 });
  wet(M.tin, { puddle: 0.35, streak: 0.8, dark: 0.92, min: 0.12 }); wet(M.iron, { puddle: 0.3, dark: 0.9, min: 0.12 }); wet(M.rust, { puddle: 0.2, dark: 0.85, min: 0.2 }); wet(M.wood, { puddle: 0.35, dark: 0.78 }); wet(M.beam, { puddle: 0.35, dark: 0.8 });
  wet(M.trim, { puddle: 0.3, dark: 0.9, min: 0.15 }); wet(M.clay, { puddle: 0.1, dark: 0.85, min: 0.2 }); wet(M.brass, { puddle: 0.1, dark: 1, min: 0.1 }); wet(M.wall, { puddle: 0.2, streak: 0.8, dark: 0.85, min: 0.3 });
  M.glowWin = new THREE.MeshStandardMaterial({ color: 0x3a2412, emissive: 0xffa850, emissiveIntensity: 2.4, roughness: 0.4 });
  M.ventTin = M.tin.clone(); M.ventTin.side = THREE.DoubleSide; M.ventTin.onBeforeCompile = M.tin.onBeforeCompile; M.ventTin.customProgramCacheKey = M.tin.customProgramCacheKey; follow.push([M.ventTin, M.tin]);
  M.cloth = new THREE.MeshStandardMaterial({ color: 0xe9e4d6, roughness: 0.85, side: THREE.DoubleSide });
  M.clothRed = new THREE.MeshStandardMaterial({ color: 0xc5503c, roughness: 0.85, side: THREE.DoubleSide });
  M.dark = new THREE.MeshStandardMaterial({ color: 0x1c232d, roughness: 0.9 });
  const mat = (n) => (typeof n === 'string' ? M[n] ?? mats.get(n) : n);

  // ---------- 合并袋：同材质一次绘制 ----------
  class Bag {
    constructor(parent, base = new THREE.Matrix4(), store = new Map()) { this.parent = parent; this.base = base; this.store = store; }
    at(pos = [0, 0, 0], rot = [0, 0, 0], s = 1) { return new Bag(this.parent, this.base.clone().multiply(mtx(pos, rot, s)), this.store); }
    add(m, geo, pos, rot, s, uv = 0.25) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      g.clearGroups(); if (s !== undefined && s !== 1) g.applyMatrix4(mtx(undefined, undefined, s)); if (uv) mats.worldUV(g, uv); g.applyMatrix4(this.base.clone().multiply(mtx(pos, rot)));
      m = mat(m); if (!this.store.has(m)) this.store.set(m, []); this.store.get(m).push(g); return this;
    }
    flush({ cast = true, receive = true } = {}) {
      const out = [];
      for (const [m, list] of this.store) { const o = new THREE.Mesh(mergeGeometries(list, false), m); o.castShadow = Array.isArray(cast) ? cast.some((c) => mat(c) === m) : cast; o.receiveShadow = receive; this.parent.add(o); out.push(o); list.forEach((g) => g.dispose()); }
      this.store.clear(); return out;
    }
  }
  const mtx = (pos = [0, 0, 0], rot = [0, 0, 0], s = 1) => new THREE.Matrix4().compose(V(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), Array.isArray(s) ? V(...s) : V(s, s, s));

  // 分段：离得远就不画
  const sections = [];
  const section = (z0, z1) => { const g = new THREE.Group(); g.userData.z = [Math.max(z0, z1), Math.min(z0, z1)]; scene.add(g); sections.push(g); const b = new Bag(g); b.group = g; return b; };
  let focusZ = null; // 过场时镜头在哪
  function cull() {
    const ps = game.players, a = ps[0].pos.z, b = ps[1].pos.z, c = game.cut?.camera, far = 95;
    const near = (z, s) => z < s.userData.z[0] + far * 0.45 && z > s.userData.z[1] - 28 || (z >= s.userData.z[0] && z - s.userData.z[0] < far);
    const on = Math.abs(ps[0].pos.x) < 200;
    for (const s of sections) s.visible = c ? Math.abs(c.position.x) < 200 && near(c.position.z, s) : on && (near(a, s) || near(b, s) || (focusZ !== null && near(focusZ, s)));
  }

  // 筒瓦坡面：照片贴图一张 23 列，网格的起伏和照片里的瓦一列对一列
  function tileRoof(w, len, { cw = 1.5, rh = 2.05, amp = 0.24 } = {}) {
    const cols = Math.max(1, Math.round(w / cw)), rows = Math.max(1, Math.round(len / rh)), sx = 7, P = [], N = [], T = [], C = [], I = []; cw = w / cols; rh = len / rows;
    const u0 = Math.floor(rnd(0, 23)), v0 = rnd(); let n = 0;
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const col = rnd(0.8, 1.14), warm = rnd(0.95, 1.04), slip = rnd(-0.06, 0.06), z0 = r * rh - len / 2, z1 = z0 + rh + 0.1 + slip;
      for (let e = 0; e < 3; e++) for (let i = 0; i <= sx; i++) { // 上沿、下沿、下沿的厚度
        const t = i / sx, a = t * PI, z = e ? z1 : z0, y = Math.pow(Math.sin(a), 0.8) * amp + (e === 1 ? 0.09 : e === 2 ? -0.05 : 0);
        P.push((c + t) * cw - w / 2, y, z); if (e < 2) { const nx = -Math.cos(a) * 0.8, ny = 0.75 + Math.sin(a) * 0.4, l = Math.hypot(nx, ny); N.push(nx / l, ny / l, 0.04); } else N.push(0, 0.2, 0.98);
        T.push((u0 + c + 0.06 + t * 0.88) / 23, v0 - z / 34.5); const q = e === 2 ? col * 0.45 : col; C.push(q * warm, q, q / warm);
      }
      const a = n, W = sx + 1; for (let i = 0; i < sx; i++) { I.push(a + i, a + i + W, a + i + 1, a + i + 1, a + i + W, a + i + W + 1); I.push(a + i + W, a + i + 2 * W, a + i + W + 1, a + i + W + 1, a + i + 2 * W, a + i + 2 * W + 1); } n += W * 3;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
  }
  M.tile.vertexColors = M.tileB.vertexColors = true;
  // 瓦坡，下坡朝 +X。up：从檐口 (x,y) 往 -X 升；否则从 (x,y) 往 +X 降
  function slope(b, x, y, z, w, len, { th = 0.62, m = 'tile', up = true, solid = false } = {}) {
    const mesh = new THREE.Mesh(tileRoof(w, len), mat(m)), s = up ? -1 : 1; mesh.rotation.set(th, PI / 2, 0, 'YXZ'); mesh.position.set(x + s * Math.cos(th) * len / 2, y - s * Math.sin(th) * len / 2, z); mesh.receiveShadow = true; (b.group ?? b.parent).add(mesh);
    if (solid) { const q = mesh.quaternion.clone(); game.world.addBox({ pos: V(0, -0.4, 0).applyQuaternion(q).add(mesh.position), size: [w, 1.1, len], rot: q, data: { surface: 'metal', noCam: true, noRay: true } }); }
    return mesh;
  }
  // 铅皮平台：板缝、压条、檐口，下面是墙
  function deck(b, y, x0, x1, z0, z1, { h = 14, wall = 'wall', lip = true, m = 'lead', solid = true, seam = true } = {}) {
    const w = x1 - x0, d = z0 - z1, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, n = Math.max(1, Math.round(w / 3.6));
    for (let i = 0; i < n; i++) b.add(m, G.box(w / n - 0.04, 0.5, d, 0.05), [x0 + (i + 0.5) * w / n, y - 0.25, cz], undefined, 1, 0.12);
    if (seam) for (let i = 1; i < n; i++) b.add(m, G.box(0.16, 0.12, d - 0.3, 0.05), [x0 + i * w / n, y + 0.02, cz], undefined, 1, 0.12);
    b.add(wall, G.box(w - 0.9, h, d - 0.9, 0.05), [cx, y - 0.5 - h / 2, cz], undefined, 1, 0.1);
    if (lip) { b.add('trim', G.box(w + 0.3, 0.34, d + 0.3, 0.08), [cx, y - 0.62, cz], undefined, 1, 0.2); b.add('tin', G.box(w + 0.1, 0.1, d + 0.1, 0.04), [cx, y - 0.42, cz], undefined, 1, 0.2); }
    if (solid) game.world.addBox({ pos: [cx, y - h / 2, cz], size: [w, h, d], data: { surface: 'metal' } }); // 整面墙都要挡人
    return b;
  }
  // 砖烟囱：带陶土烟帽。cover 表示能挡风
  function chimney(b, x, y, z, { w = 2.6, d = 2.6, h = 4.6, pots = 2, solid = true, cap = true } = {}) {
    const k = b.at([x, y, z]), rows = Math.round(h / 0.62), bh = h / rows;
    k.add('dark', G.box(w - 0.16, h, d - 0.16, 0.02), [0, h / 2, 0], undefined, 1, 0);
    for (let r = 0; r < rows; r++) { const o = r % 2 ? 0.5 : 0, nx = Math.max(2, Math.round(w / 1.3)), nz = Math.max(2, Math.round(d / 1.3)); // 砖
      for (let i = 0; i < nx; i++) for (const s of [-1, 1]) k.add('brick', new THREE.BoxGeometry(w / nx - 0.09, bh - 0.09, 0.2), [-w / 2 + (i + 0.5) * w / nx + (o ? 0.12 * (i ? 1 : -1) * 0 : 0), (r + 0.5) * bh, s * (d / 2 - 0.08 + rnd(-0.02, 0.02))], undefined, 1, 0.3);
      for (let i = 0; i < nz; i++) for (const s of [-1, 1]) k.add('brick', new THREE.BoxGeometry(0.2, bh - 0.09, d / nz - 0.09), [s * (w / 2 - 0.08 + rnd(-0.02, 0.02)), (r + 0.5) * bh, -d / 2 + (i + 0.5) * d / nz], undefined, 1, 0.3); }
    if (cap) k.add('lead', G.box(w + 0.5, 0.35, d + 0.5, 0.08), [0, h + 0.17, 0], undefined, 1, 0.2).add('lead', G.box(w + 0.24, 0.2, d + 0.24, 0.05), [0, h - 0.1, 0], undefined, 1, 0.2);
    for (let i = 0; i < pots; i++) k.add('clay', G.lathe([[0.5, 0], [0.42, 0.3], [0.4, 1.1], [0.52, 1.2], [0.5, 1.36], [0.36, 1.36], [0.34, 0.1]], 18), [pots > 1 ? (i - (pots - 1) / 2) * (w / pots) : 0, h + 0.34, 0], undefined, 1, 0.3);
    if (solid) game.world.addBox({ pos: [x, y + (h + 0.4) / 2, z], size: [w + 0.1, h + 0.4, d + 0.1], data: { surface: 'wood', cover: true } });
    return k;
  }
  // 半圆排水沟，沿 Z
  function gutter(b, x, y, z0, z1, r = 1.5) {
    const s = new THREE.Shape(); s.absarc(0, 0, r, PI, TAU, false); s.lineTo(r - 0.12, 0); s.absarc(0, 0, r - 0.12, TAU, PI, true); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: z0 - z1, bevelEnabled: false, curveSegments: 14 }); b.add('tin', g, [x, y, z1], undefined, 1, 0.2);
    for (const e of [-1, 1]) b.add('tin', G.cyl(0.13, 0.13, z0 - z1, 10), [x + e * r, y, (z0 + z1) / 2], [PI / 2, 0, 0]);
    for (let z = z1 + 1.5; z < z0; z += 5) b.add('iron', G.tor(r + 0.06, 0.09, 6, 16, PI), [x, y, z], [0, 0, PI]).add('iron', G.box(0.18, 0.12, 0.3, 0.03), [x - r, y + 0.05, z]);
  }

  // ---------- 天空 ----------
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...U, uFDir: { value: V(0, 0.4, -1) } },
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform float uT,uFlash,uDawn; uniform vec3 uFDir; ${NOISE}
      void main(){ vec3 d=normalize(vD); float y=max(d.y,.0)+.12; vec2 p=d.xz/y;
        float c=wF(p*.55+uT*vec2(.03,.012)), c2=wF(p*1.5-uT*vec2(.05,.02)+c*2.); float cl=smoothstep(.22,.85,c*.6+c2*.4);
        vec3 lo=vec3(.085,.125,.20), hi=vec3(.018,.03,.06); vec3 ng=mix(lo,hi,smoothstep(-.05,.6,d.y)); ng+=vec3(.10,.13,.19)*cl*smoothstep(-.02,.35,d.y)*(1.-.6*c2);
        ng+=vec3(.30,.17,.07)*exp(-abs(d.y+.03)*9.)*.55; float m=max(0.,dot(d,normalize(vec3(-.45,.5,-1.)))); ng+=vec3(.22,.28,.40)*pow(m,14.)*(.3+cl);
        float f=max(0.,dot(d,normalize(uFDir))); ng+=uFlash*(vec3(.5,.6,.95)*pow(f,3.)*(.35+1.3*cl)+vec3(.10,.12,.2)*cl);
        vec3 dw=mix(vec3(1.25,.62,.30),vec3(.36,.50,.74),smoothstep(-.04,.42,d.y)); float s=max(0.,dot(d,normalize(vec3(.35,.13,-1.)))); dw+=vec3(3.6,2.2,1.)*pow(s,900.)*3.+vec3(1.,.5,.18)*pow(s,16.)*.7; dw=mix(dw,mix(vec3(1.1,.62,.5),vec3(1.25,.95,.75),c2),smoothstep(.45,.8,c)*.6*smoothstep(0.,.2,d.y));
        gl_FragColor=vec4(mix(ng,dw,uDawn),1.); }`,
  }));
  sky.frustumCulled = false; sky.renderOrder = -9e8; scene.add(sky);

  // ---------- 小镇：实例化的房子，窗户在着色器里点亮 ----------
  const houseGeo = (() => { const a = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(); a.translate(0, 0.5, 0); const s = new THREE.Shape(); s.moveTo(-0.56, 1); s.lineTo(0.56, 1); s.lineTo(0, 1.42); s.closePath(); const r = new THREE.ExtrudeGeometry(s, { depth: 1.08, bevelEnabled: false }).toNonIndexed(); r.translate(0, 0, -0.54); const c = new THREE.BoxGeometry(0.14, 0.4, 0.14).toNonIndexed(); c.translate(0.26, 1.32, 0.2); [a, r, c].forEach((g) => g.clearGroups()); return mergeGeometries([a, r, c]); })();
  const houseMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, metalness: 0 });
  houseMat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uDawn: U.uDawn });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL; varying vec3 vS; varying vec3 vLN; varying float vI;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vL=position; vLN=normal; vS=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); vI=fract(instanceMatrix[3].x*.137+instanceMatrix[3].z*.071);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vL; varying vec3 vS; varying vec3 vLN; varying float vI; uniform float uDawn; ${NOISE}`)
      .replace('#include <map_fragment>', '#include <map_fragment>\n bool roof=vL.y>1.0; diffuseColor.rgb*=roof?vec3(.55,.42,.40)*(.8+.3*step(.5,fract(vL.y*vS.y*.9))):vec3(.8,.76,.7);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if(!(vL.y>1.0)&&abs(vLN.y)<.5){ float u=(abs(vLN.x)>.5?vL.z*vS.z:vL.x*vS.x), v=vL.y*vS.y; vec2 g=vec2(u/3.4,v/4.6), c=floor(g), f=fract(g); float on=step(.62,wH(c+vI*37.+floor(vLN.xz*2.)*3.)); float w=smoothstep(.22,.26,f.x)*smoothstep(.78,.74,f.x)*smoothstep(.25,.29,f.y)*smoothstep(.8,.76,f.y); float bar=1.-.8*step(abs(f.x-.5),.03)-.8*step(abs(f.y-.55),.025);
          totalEmissiveRadiance+=w*bar*on*mix(vec3(2.1,1.05,.38),vec3(1.7,1.25,.7),wH(c+3.))*(1.-uDawn*.8); diffuseColor.rgb*=1.-.6*w; }`);
  };
  const houses = [], dummy = new THREE.Object3D(), tint = new THREE.Color();
  const house = (x, y, z, w, h, d, r) => houses.push([x, y, z, w, h, d, r]);
  for (let z = 870; z > -210; z -= 26) for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const x = s * (46 + k * 30 + rnd(-7, 7)), h = rnd(20, 38) + k * 3; house(x, -62 - k * 2, z + rnd(-9, 9), rnd(14, 24), h, rnd(16, 26), pick([0, PI / 2]) + rnd(-0.12, 0.12)); }
  for (let i = 0; i < 26; i++) house(-150 + i * 12 + rnd(-4, 4), -58, -150 - rnd(0, 70), rnd(14, 22), rnd(22, 42), rnd(14, 22), rnd(-0.2, 0.2));
  const town = new THREE.InstancedMesh(houseGeo, houseMat, houses.length); town.receiveShadow = false; town.frustumCulled = false;
  houses.forEach(([x, y, z, w, h, d, r], i) => { dummy.position.set(x, y, z); dummy.rotation.set(0, r, 0); dummy.scale.set(w, h, d); dummy.updateMatrix(); town.setMatrixAt(i, dummy.matrix); const c = rnd(0.5, 1); tint.setRGB(c * rnd(0.85, 1.1), c, c * rnd(0.9, 1.1)); town.setColorAt(i, tint); });
  scene.add(town);

  // ---------- 看得见的风：一片跟着镜头走的流线 ----------
  const WN = 110, wg = new THREE.InstancedBufferGeometry(); { const p = [], n = 10; for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n; p.push(a, -1, 0, b, -1, 0, b, 1, 0, a, -1, 0, b, 1, 0, a, 1, 0); } wg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const q = []; for (let i = 0; i < WN; i++) q.push(Math.random(), Math.random(), Math.random(), Math.random()); wg.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(q), 4)); wg.instanceCount = WN; }
  const windU = { uT: U.uT, uC: { value: V() }, uDir: { value: V(1, 0, 0) }, uP: { value: 0 }, uM: { value: 0 }, uBox: { value: V(34, 11, 34) }, uCol: { value: new THREE.Color(0.75, 0.88, 1.1) } };
  const wind = new THREE.Mesh(wg, new THREE.ShaderMaterial({
    uniforms: windU, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 aS; uniform vec3 uC,uDir,uBox; uniform float uM,uP; varying vec2 vU; varying float vF;
      void main(){ vec3 d=normalize(uDir), sd=normalize(cross(d,vec3(0.,1.,.001))), up=cross(sd,d); float L=4.+5.*aS.w;
        vec3 o=(aS.xyz-.5)*uBox; o+=d*uM*(.7+.6*aS.w); o=mod(o-uC+uBox*.5,uBox)-uBox*.5; // 在盒子里循环
        float s=position.x; vec3 c=uC+o+d*(s-.5)*L; float ph=aS.w*6.28+s*3.+uM*.08; c+=up*sin(ph)*.32+sd*cos(ph*.8)*.32;
        vec3 view=normalize(cameraPosition-c), w=normalize(cross(d,view))*(.022+.035*aS.y); c+=w*position.y; vec3 e=abs(o)/(uBox*.5); vF=(1.-smoothstep(.7,1.,max(e.x,e.z)))*smoothstep(1.5,5.,distance(cameraPosition,c)); vU=vec2(s,position.y);
        gl_Position=projectionMatrix*viewMatrix*vec4(c,1.); }`,
    fragmentShader: 'varying vec2 vU; varying float vF; uniform float uP; uniform vec3 uCol; void main(){ float a=sin(vU.x*3.1416); a=a*a*(1.-vU.y*vU.y)*vF*uP; gl_FragColor=vec4(uCol*a*.62,1.); }',
  }));
  wind.frustumCulled = false; wind.renderOrder = 5; scene.add(wind);

  // ---------- 布：床单、旗子。顶点在着色器里抖 ----------
  function cloth(w, h, m, { segs = 12, hang = true } = {}) {
    const g = new THREE.PlaneGeometry(w, h, segs, Math.round(segs * h / w) || 4); if (hang) g.translate(0, -h / 2, 0);
    const u = { uK: { value: 0.25 }, uSag: { value: 0 }, uT: U.uT, uH: { value: h }, uPh: { value: Math.random() * 9 } }, mm = m.clone();
    mm.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uK,uT,uH,uSag,uPh;').replace('#include <begin_vertex>', `vec3 transformed=position; { float k=clamp(-position.y/uH,0.,1.); float a=uT*(5.+uK*5.)+uPh; transformed.z+=k*(sin(a+position.x*1.1+position.y*1.4)*.28+sin(a*1.7+position.x*2.3)*.12)*(.35+uK*1.5)+k*k*uK*1.6; transformed.y+=k*k*uK*uH*.28; transformed.y-=uSag; }`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n{ float a=uT*(5.+uK*5.)+uPh; objectNormal=normalize(vec3(-cos(a+position.x*1.1+position.y*1.4)*.32*(.35+uK),.1,1.)); }'); }; mm.customProgramCacheKey = () => 'ch6cloth';
    const mesh = new THREE.Mesh(g, mm); mesh.castShadow = mesh.receiveShadow = true; mesh.userData.u = u; return mesh;
  }

  // 闪电照亮：只改已有的光，不加灯
  let flashT = 0, flashP = 0, thunder = -1, base = null;
  function flash(power = 1, from, to) {
    flashT = 0.55; flashP = power; sky.material.uniforms.uFDir.value.set(rnd(-1, 1), 0.35, -1); thunder = power > 0.8 ? 0.25 : 0.9;
    if (from) game.fx.lightning?.(from, to);
  }
  return {
    M, mat, Bag, mtx, section, sections, slope, deck, chimney, gutter, tileRoof, cloth, windU, town, sky, flash,
    set focusZ(v) { focusZ = v; },
    baseHemi: 1,
    // 场景里真正的半球光亮度每帧会被 stage 覆盖，所以闪电通过 setMood 的瞬时值来做
    mood(m, s) { base = { ...(base ?? {}), ...m }; stage.setMood(m, s); this.moodNow = base; },
    update(dt, t) {
      U.uT.value = t % 3000; cull();
      for (const [m, s] of follow) if (m.map !== s.map) { for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) m[k] = s[k]; m.needsUpdate = true; }
      windU.uM.value = (windU.uM.value + dt * (6 + windU.uP.value * 20)) % 34000;
      if (flashT > 0) { flashT -= dt; const k = Math.max(0, flashT / 0.55); U.uFlash.value = flashP * k * (Math.sin(t * 55) > -0.3 ? 1 : 0.35); } else U.uFlash.value = 0;
      if (thunder > 0 && (thunder -= dt) <= 0) game.audio.sfx('thunder', { volume: 0.45 + flashP * 0.5 });
    },
    get flashNow() { return U.uFlash.value; },
  };
}
