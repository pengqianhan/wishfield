// 第二夜扩展特效系统：水花、涟漪、泡泡破裂、蒸汽、彩纸、铁皮羽毛、闪电、水柱、风流、体积光锥与雨丝。
// 独立对象池（总粒子上限 <= 4000），全流程零 GC，兼容 three r187 分屏双相机、HDR 线性输出与雾。
import * as THREE from 'three';

// 粒子与实例池容量（700 + 900 + 500 + 96 + 252 + 1400 = 3848 <= 4000）
const MAX_SOFT = 700;       // 蒸汽、水冠、飞沫雾团
const MAX_DROP = 900;       // 抛物线水滴、水柱飞沫、泡泡彩虹细丝与水珠
const MAX_TUMBLE = 500;     // 厚彩纸片、铁皮羽毛、风中落叶
const MAX_RIPPLE = 96;      // 贴水面扩散涟漪环
const MAX_RAIN = 1400;      // 雨丝上限

// 连续特效与闪电池容量
const MAX_LIGHTNINGS = 6;
const BOLT_MAIN_SEGS = 18;
const BOLT_BRANCHES = 4;
const BOLT_BRANCH_SEGS = 6;
const BOLT_VERTS = (BOLT_MAIN_SEGS + 1) * 2 + BOLT_BRANCHES * (BOLT_BRANCH_SEGS + 1) * 2 + 8; // 102
const BOLT_INDICES = BOLT_MAIN_SEGS * 6 + BOLT_BRANCHES * BOLT_BRANCH_SEGS * 6 + 12;          // 264

const MAX_JETS = 6;
const JET_SEGS = 20;
const JET_RADIAL = 10;

const MAX_GUSTS = 8;
const GUST_RIBBONS = 16;
const GUST_SEGS = 18;

const MAX_LIGHT_CONES = 6;
const CONE_MOTES = 42;      // 6 * 42 = 252

// softAtlas 2x2 瓦片（flipY=true：0=左上, 1=右上, 2=左下, 3=右下）
const TILE_STEAM = 0;
const TILE_STEAM2 = 1;
const TILE_CROWN = 2;
const TILE_SPRAY = 3;

// dropAtlas 2x2 瓦片
const TILE_DROP = 0;
const TILE_DROP_STREAK = 1;
const TILE_FILM = 2;
const TILE_BEAD = 3;

// tumble 模式
const TUMBLE_PAPER = 0;
const TUMBLE_FEATHER = 1;
const TUMBLE_LEAF = 2;

// 模块级临时对象（同步瞬时复用，零分配）
const _v0 = new THREE.Vector3();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _turb = new THREE.Vector3();
const _wind2 = new THREE.Vector2();
const _c0 = new THREE.Color();
const _c1 = new THREE.Color();
const _q0 = new THREE.Quaternion();
const _zAxis = new THREE.Vector3(0, 0, 1);

// 手工彩纸（立体书绘本配色，正反双色）
const PAPER_FRONT = [0xf2ead7, 0xe85a44, 0xf0b840, 0x4caea0, 0x5d8fd6, 0xe8849a, 0x8db864, 0xd9b382];
const PAPER_BACK = [0xdccfb4, 0xf7cbbd, 0xfae4af, 0xbfe6df, 0xc7daf5, 0xf7cfd8, 0xd4e5c0, 0xc49c6e];

// 铁皮羽毛金属色（镀锌铁皮、烤蓝钢、微锈白铁、旧黄铜边）
const FEATHER_FRONT = [0x8f9aa4, 0x6c7c8c, 0xa8b0b8, 0x7a858e, 0x9b8c76, 0x5c6d7e];
const FEATHER_BACK = [0x4c545c, 0x3b4652, 0x5d656c, 0x454c54, 0x5c4f3e, 0x35404b];

// 风中落叶配色
const LEAF_FRONT = [0x7e8f48, 0xa86432, 0xc28a38, 0x5f7440, 0x8f4c2a];
const LEAF_BACK = [0x586634, 0x7c4a26, 0x946a2c, 0x44542e, 0x6b3a22];

// 泡泡彩虹色（薄膜干涉双色对）
const IRID_A = [0x6cf2ff, 0xff7ae8, 0xffe478, 0x78ffb8, 0x8aa8ff, 0xff94b8];
const IRID_B = [0xff88f0, 0x70e8ff, 0xb88cff, 0x78c8ff, 0xffd27a, 0x7effdf];

function readVec3(v, out, dx = 0, dy = 0, dz = 0) {
  if (!v) return out.set(dx, dy, dz);
  if (v.isVector3) return out.copy(v);
  if (Array.isArray(v) || ArrayBuffer.isView(v)) {
    return out.set(v[0] ?? dx, v[1] ?? dy, v[2] ?? dz);
  }
  if (typeof v.x === 'number') return out.set(v.x, v.y ?? dy, v.z ?? dz);
  return out.set(dx, dy, dz);
}

function readWind2(w, out) {
  if (!w) return out.set(0, 0);
  if (Array.isArray(w) || ArrayBuffer.isView(w)) {
    return out.set(w[0] ?? 0, w[1] ?? 0);
  }
  if (w.isVector3) return out.set(w.x, w.z);
  if (typeof w.x === 'number') {
    return out.set(w.x, typeof w.z === 'number' ? w.z : (w.y ?? 0));
  }
  return out.set(0, 0);
}

function rand(a, b) {
  return a + Math.random() * (b - a);
}

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function smoothstep01(x) {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
}

function evalSizeCurve(s0, sPeak, sEnd, peakT, u) {
  if (u <= peakT) {
    const f = peakT > 0.0001 ? smoothstep01(u / peakT) : 1;
    return s0 + (sPeak - s0) * f;
  }
  const f = peakT < 0.9999 ? smoothstep01((u - peakT) / (1 - peakT)) : 1;
  return sPeak + (sEnd - sPeak) * f;
}

function evalAlphaCurve(fadeInT, fadeOutT, u) {
  let a = 1;
  if (fadeInT > 0.0001 && u < fadeInT) {
    a = smoothstep01(u / fadeInT);
  }
  if (u > fadeOutT && fadeOutT < 0.9999) {
    const inv = 1 - clamp01((u - fadeOutT) / (1 - fadeOutT));
    a *= inv * inv;
  }
  return a;
}

function sampleTurb(x, y, z, t, out) {
  const tx = x * 0.7 + t * 0.85;
  const ty = y * 0.7 - t * 0.6;
  const tz = z * 0.7 + t * 0.75;
  out.x = Math.sin(ty * 1.9 + tz * 1.3) + 0.5 * Math.cos(tx * 2.5 - tz * 2.0);
  out.y = Math.sin(tz * 1.7 - tx * 1.4) + 0.4 * Math.cos(ty * 2.2 + tx * 1.8);
  out.z = Math.cos(tx * 1.8 + ty * 1.5) + 0.5 * Math.sin(tz * 2.4 - ty * 1.9);
  return out;
}

// 递归标记共享资源，避免换章 stage.clear() 误释放池化几何、材质与贴图
function markAllShared(obj) {
  obj.traverse((o) => {
    o.userData.shared = true;
    if (o.geometry) o.geometry.userData.shared = true;
    const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i];
      if (!m) continue;
      m.userData.shared = true;
      for (const val of Object.values(m)) {
        if (val?.isTexture) val.userData.shared = true;
      }
      if (m.uniforms) {
        for (const u of Object.values(m.uniforms)) {
          if (u?.value?.isTexture) u.value.userData.shared = true;
        }
      }
    }
  });
  return obj;
}

function setAttrRange(attr, count) {
  if (attr.clearUpdateRanges) {
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, count);
  }
  attr.needsUpdate = true;
}

function makeInstancedQuad(w = 1, h = 1, sx = 1, sy = 1) {
  const base = new THREE.PlaneGeometry(w, h, sx, sy);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute('position', base.attributes.position);
  geo.setAttribute('uv', base.attributes.uv);
  geo.instanceCount = 0;
  geo.userData.shared = true;
  return geo;
}

function mergeFogUniforms(extra) {
  return THREE.UniformsUtils.merge([THREE.UniformsLib.fog, extra]);
}

// ======================== 程序化纹理 ========================

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function drawSoftBlobs(ctx, ox, oy, size, blobs) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(ox, oy, size, size);
  ctx.clip();
  const cx = ox + size * 0.5;
  const cy = oy + size * 0.5;
  for (let i = 0; i < blobs.length; i++) {
    const b = blobs[i];
    const x = cx + b[0] * size;
    const y = cy + b[1] * size;
    const r = b[2] * size;
    const a = b[3];
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,255,255,${a.toFixed(3)})`);
    g.addColorStop(0.38, `rgba(255,255,255,${(a * 0.58).toFixed(3)})`);
    g.addColorStop(0.72, `rgba(255,255,255,${(a * 0.16).toFixed(3)})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// 512x512 柔雾图集：0/1 蒸汽卷团、2 水冠浪花、3 细水雾
function makeSoftAtlas() {
  const canvas = makeCanvas(512, 512);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);

  // Tile 0 (左上): 蓬松蒸汽云团（边缘严格归零，绝不露方框）
  drawSoftBlobs(ctx, 0, 0, 256, [
    [0.0, 0.0, 0.28, 0.42],
    [-0.11, -0.07, 0.22, 0.34],
    [0.12, -0.05, 0.21, 0.32],
    [0.07, 0.11, 0.21, 0.32],
    [-0.10, 0.10, 0.20, 0.30],
    [0.01, -0.14, 0.18, 0.26],
    [-0.15, 0.02, 0.16, 0.22],
    [0.15, 0.06, 0.15, 0.20],
    [-0.03, 0.15, 0.15, 0.20],
  ]);

  // Tile 1 (右上): 卷曲轻烟丝缕
  drawSoftBlobs(ctx, 256, 0, 256, [
    [-0.04, 0.05, 0.24, 0.38],
    [0.06, -0.04, 0.23, 0.36],
    [-0.11, -0.06, 0.19, 0.28],
    [0.13, 0.08, 0.18, 0.26],
    [0.02, -0.15, 0.16, 0.24],
    [-0.12, 0.12, 0.16, 0.22],
    [0.14, -0.10, 0.14, 0.18],
    [-0.02, 0.16, 0.14, 0.18],
  ]);

  // Tile 2 (左下): 水冠飞溅水膜（底部收拢，上部呈不规则浪尖与水珠）
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 256, 256, 256);
  ctx.clip();
  // 主体半透明水扇
  const gBase = ctx.createRadialGradient(128, 430, 8, 128, 395, 118);
  gBase.addColorStop(0, 'rgba(255,255,255,0.85)');
  gBase.addColorStop(0.48, 'rgba(245,252,255,0.58)');
  gBase.addColorStop(0.82, 'rgba(235,248,255,0.18)');
  gBase.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gBase;
  ctx.beginPath();
  ctx.moveTo(86, 474);
  ctx.quadraticCurveTo(46, 395, 62, 326);
  ctx.quadraticCurveTo(86, 355, 102, 302);
  ctx.quadraticCurveTo(122, 344, 134, 294);
  ctx.quadraticCurveTo(154, 346, 174, 310);
  ctx.quadraticCurveTo(192, 360, 206, 336);
  ctx.quadraticCurveTo(212, 404, 170, 474);
  ctx.closePath();
  ctx.fill();
  // 顶端细碎白沫水珠
  const crownTips = [
    [60, 316, 12, 0.78], [98, 292, 14, 0.85], [134, 284, 15, 0.88],
    [176, 300, 13, 0.82], [204, 326, 11, 0.74], [80, 342, 16, 0.55],
    [154, 336, 18, 0.52], [116, 352, 22, 0.45],
  ];
  for (let i = 0; i < crownTips.length; i++) {
    const t = crownTips[i];
    const gr = ctx.createRadialGradient(t[0], t[1], 0, t[0], t[1], t[2]);
    gr.addColorStop(0, `rgba(255,255,255,${t[3]})`);
    gr.addColorStop(0.55, `rgba(255,255,255,${(t[3] * 0.45).toFixed(3)})`);
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(t[0], t[1], t[2], 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Tile 3 (右下): 细碎喷雾与微沫
  drawSoftBlobs(ctx, 256, 256, 256, [
    [0.0, 0.0, 0.32, 0.46],
    [-0.14, -0.10, 0.12, 0.44],
    [0.15, -0.08, 0.11, 0.40],
    [0.09, 0.14, 0.13, 0.42],
    [-0.12, 0.13, 0.11, 0.38],
    [0.02, -0.18, 0.09, 0.36],
    [0.18, 0.06, 0.09, 0.34],
    [-0.19, 0.03, 0.09, 0.34],
  ]);

  const tex = new THREE.CanvasTexture(canvas);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.userData.shared = true;
  return tex;
}

// 256x256 水滴与彩虹膜图集：0 晶莹水珠、1 拉长水滴、2 泡泡彩虹细丝、3 高光微珠
function makeDropAtlas() {
  const canvas = makeCanvas(256, 256);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Tile 0 (左上): 晶莹水珠（外缘折射亮边 + 内部偏心高光）
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 128, 128);
  ctx.clip();
  const gDrop = ctx.createRadialGradient(64, 66, 6, 64, 64, 46);
  gDrop.addColorStop(0, 'rgba(215,242,255,0.52)');
  gDrop.addColorStop(0.62, 'rgba(235,248,255,0.72)');
  gDrop.addColorStop(0.84, 'rgba(255,255,255,0.96)');
  gDrop.addColorStop(0.96, 'rgba(255,255,255,0.28)');
  gDrop.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gDrop;
  ctx.beginPath();
  ctx.arc(64, 64, 46, 0, Math.PI * 2);
  ctx.fill();
  const gSpec = ctx.createRadialGradient(50, 48, 0, 50, 48, 18);
  gSpec.addColorStop(0, 'rgba(255,255,255,1)');
  gSpec.addColorStop(0.55, 'rgba(255,255,255,0.65)');
  gSpec.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gSpec;
  ctx.beginPath();
  ctx.arc(50, 48, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Tile 1 (右上): 速度拉伸水滴（头部饱满高亮、尾部柔细）
  ctx.save();
  ctx.beginPath();
  ctx.rect(128, 0, 128, 128);
  ctx.clip();
  ctx.translate(192, 58);
  ctx.scale(0.32, 1.0);
  const gStr = ctx.createRadialGradient(0, -10, 2, 0, 8, 54);
  gStr.addColorStop(0, 'rgba(255,255,255,1)');
  gStr.addColorStop(0.35, 'rgba(240,250,255,0.88)');
  gStr.addColorStop(0.72, 'rgba(220,242,255,0.34)');
  gStr.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gStr;
  ctx.beginPath();
  ctx.arc(0, 8, 54, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Tile 2 (左下): 泡泡破裂的弯月细丝（高光薄膜条）
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 128, 128, 128);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 7.5;
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(255,255,255,0.85)';
  ctx.shadowBlur = 9;
  ctx.beginPath();
  ctx.moveTo(48, 144);
  ctx.quadraticCurveTo(84, 192, 46, 240);
  ctx.stroke();
  ctx.lineWidth = 3.2;
  ctx.shadowBlur = 2;
  ctx.strokeStyle = 'rgba(255,255,255,1)';
  ctx.beginPath();
  ctx.moveTo(49, 148);
  ctx.quadraticCurveTo(81, 192, 47, 236);
  ctx.stroke();
  ctx.restore();

  // Tile 3 (右下): 晶亮小水珠
  ctx.save();
  const gBead = ctx.createRadialGradient(192, 192, 0, 192, 192, 42);
  gBead.addColorStop(0, 'rgba(255,255,255,1)');
  gBead.addColorStop(0.35, 'rgba(245,252,255,0.92)');
  gBead.addColorStop(0.72, 'rgba(220,244,255,0.32)');
  gBead.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gBead;
  ctx.fillRect(128, 128, 128, 128);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.userData.shared = true;
  return tex;
}

// ======================== 着色器材质 ========================

// 柔雾 / 蒸汽 / 水冠公告板材质（边缘柔和羽化 + 雾 + 分屏安全）
function createSoftMaterial(atlasTex) {
  return new THREE.ShaderMaterial({
    uniforms: mergeFogUniforms({
      uMap: { value: atlasTex },
    }),
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      attribute vec3 aPos;
      attribute vec4 aColor;
      attribute vec4 aMeta;  // x: size, y: rot, z: tile(0..3), w: aspectY(默认1, 水冠可拉高)
      attribute vec2 aExtra; // x: ageU(0..1), y: seed
      varying vec4 vColor;
      varying vec2 vUv;
      varying vec2 vLocalUv;
      varying float vTile;
      varying float vAgeU;
      varying float vSeed;

      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(aPos, 1.0);
        float c = cos(aMeta.y);
        float s = sin(aMeta.y);
        vec2 scaled = vec2(position.x, position.y * aMeta.w) * aMeta.x;
        vec2 offset = vec2(
          scaled.x * c - scaled.y * s,
          scaled.x * s + scaled.y * c
        );
        mvPosition.xy += offset;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>

        float tile = floor(aMeta.z + 0.5);
        float col = mod(tile, 2.0);
        float row = 1.0 - floor(tile * 0.5);
        vec2 insetUv = mix(vec2(0.015), vec2(0.985), uv);
        vUv = (vec2(col, row) + insetUv) * 0.5;
        vLocalUv = uv;
        vColor = aColor;
        vTile = tile;
        vAgeU = aExtra.x;
        vSeed = aExtra.y;
      }
    `,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform sampler2D uMap;
      varying vec4 vColor;
      varying vec2 vUv;
      varying vec2 vLocalUv;
      varying float vTile;
      varying float vAgeU;
      varying float vSeed;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        float alpha = tex.a * vColor.a;

        // 蒸汽与雾团额外叠加圆角羽化与消散扰动，彻底消除方块边角感
        if (vTile < 1.5 || vTile > 2.5) {
          float rad = length(vLocalUv - 0.5);
          float softCircle = smoothstep(0.50, 0.16, rad);
          float wisp = 0.80 + 0.20 * sin(vLocalUv.x * 8.5 + vSeed * 6.2831 + vAgeU * 2.4)
                     * cos(vLocalUv.y * 8.5 - vSeed * 4.7 + vAgeU * 1.9);
          alpha *= softCircle * mix(1.0, wisp, smoothstep(0.25, 0.95, vAgeU));
        }

        if (alpha < 0.004) discard;
        vec3 col = vColor.rgb * tex.rgb;
        gl_FragColor = vec4(col, alpha);
        #include <fog_fragment>
      }
    `,
    transparent: true,
    blending: THREE.NormalBlending,
    depthTest: true,
    depthWrite: false,
    fog: true,
    toneMapped: false,
  });
}

// 水滴与泡泡彩虹细丝材质（支持速度拉长、薄膜虹彩、HDR、雾）
function createDropMaterial(atlasTex) {
  return new THREE.ShaderMaterial({
    uniforms: mergeFogUniforms({
      uMap: { value: atlasTex },
    }),
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      attribute vec3 aPos;
      attribute vec3 aVel;
      attribute vec4 aColor;
      attribute vec4 aMeta; // x: size, y: rot, z: tile(0..3), w: stretch(>1按速度拉长, <0彩虹色相偏移)
      varying vec4 vColor;
      varying vec2 vUv;
      varying vec2 vLocalUv;
      varying float vIrid;

      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(aPos, 1.0);
        float size = aMeta.x;
        float stretch = abs(aMeta.w);
        vec2 offset;

        if (stretch > 1.001) {
          vec3 mvVel = (modelViewMatrix * vec4(aVel, 0.0)).xyz;
          float projLen = length(mvVel.xy);
          float spd = max(length(aVel), 0.0001);
          vec2 axis = projLen > 0.0005 ? (mvVel.xy / projLen) : vec2(0.0, 1.0);
          vec2 perp = vec2(-axis.y, axis.x);
          float foreshorten = clamp(projLen / spd, 0.0, 1.0);
          float dynStretch = clamp(1.0 + (stretch - 1.0) * clamp(spd * 0.24, 0.35, 1.5), 1.0, stretch * 1.45);
          float len = mix(size, size * dynStretch, foreshorten);
          offset = perp * (position.x * size) + axis * (position.y * len);
        } else {
          float c = cos(aMeta.y);
          float s = sin(aMeta.y);
          offset = vec2(
            position.x * c - position.y * s,
            position.x * s + position.y * c
          ) * size;
        }

        mvPosition.xy += offset;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>

        float tile = floor(aMeta.z + 0.5);
        float col = mod(tile, 2.0);
        float row = 1.0 - floor(tile * 0.5);
        vec2 insetUv = mix(vec2(0.015), vec2(0.985), uv);
        vUv = (vec2(col, row) + insetUv) * 0.5;
        vLocalUv = uv;
        vColor = aColor;
        vIrid = aMeta.w < 0.0 ? 1.0 : 0.0;
      }
    `,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform sampler2D uMap;
      varying vec4 vColor;
      varying vec2 vUv;
      varying vec2 vLocalUv;
      varying float vIrid;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        float alpha = tex.a * vColor.a;
        if (alpha < 0.006) discard;
        vec3 col = vColor.rgb * tex.rgb;
        if (vIrid > 0.5) {
          // 肥皂薄膜沿长度虹彩色移
          float ph = vLocalUv.y * 6.2831 + vLocalUv.x * 2.5;
          vec3 rainbow = 0.62 + 0.38 * cos(ph + vec3(0.0, 2.094, 4.188));
          col *= mix(vec3(1.0), rainbow * 1.45, 0.72);
        }
        gl_FragColor = vec4(col, alpha);
        #include <fog_fragment>
      }
    `,
    transparent: true,
    blending: THREE.NormalBlending,
    depthTest: true,
    depthWrite: false,
    fog: true,
    toneMapped: false,
  });
}

// 3D 翻滚碎片着色器：0=带厚度感彩纸、1=金属光泽铁皮羽毛、2=风中落叶
function createTumbleMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: mergeFogUniforms({}),
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      attribute vec3 aPos;
      attribute vec3 aRot;
      attribute vec4 aShape; // x: sx, y: sy, z: bend, w: mode(0=彩纸, 1=铁皮羽毛, 2=叶子)
      attribute vec4 aFront;
      attribute vec3 aBack;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec4 vFront;
      varying vec3 vBack;
      varying vec2 vUv;
      varying float vMode;
      varying float vBend;

      void main() {
        float cx = cos(aRot.x), sx = sin(aRot.x);
        float cy = cos(aRot.y), sy = sin(aRot.y);
        float cz = cos(aRot.z), sz = sin(aRot.z);

        mat3 rotMat = mat3(
          cy * cz, sx * sy * cz - cx * sz, cx * sy * cz + sx * sz,
          cy * sz, sx * sy * sz + cx * cz, cx * sy * sz - sx * cz,
          -sy,     sx * cy,                cx * cy
        );

        float dx = uv.x - 0.5;
        float dy = uv.y - 0.5;
        float bend = aShape.z;
        float curveZ = bend * (4.0 * dy * dy - 0.45) * aShape.y + bend * 0.4 * (4.0 * dx * dx - 0.4) * aShape.x;
        vec3 localPos = vec3(position.x * aShape.x, position.y * aShape.y, curveZ);
        vec3 localN = normalize(vec3(-bend * 3.2 * dx, -bend * 8.0 * dy, 1.0));

        vec3 worldPos = aPos + rotMat * localPos;
        vNormal = normalize(rotMat * localN);
        vViewDir = normalize(cameraPosition - worldPos);
        vFront = aFront;
        vBack = aBack;
        vUv = uv;
        vMode = aShape.w;
        vBend = bend;

        vec4 mvPosition = modelViewMatrix * vec4(worldPos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec4 vFront;
      varying vec3 vBack;
      varying vec2 vUv;
      varying float vMode;
      varying float vBend;

      void main() {
        vec3 n = gl_FrontFacing ? normalize(vNormal) : -normalize(vNormal);
        vec3 v = normalize(vViewDir);
        vec3 baseCol = gl_FrontFacing ? vFront.rgb : vBack;
        float alpha = vFront.a;

        vec3 keyDir = normalize(vec3(0.42, 0.84, 0.34));
        vec3 rimDir = normalize(vec3(-0.65, 0.45, -0.60));

        if (vMode > 1.5) {
          // Mode 2: 落叶轮廓 + 叶脉
          float y = vUv.y;
          float width = sin(clamp(y, 0.0, 1.0) * 3.14159) * (0.48 - 0.14 * y);
          float distX = abs(vUv.x - 0.5);
          if (distX > width || y < 0.02 || y > 0.98) discard;
          float edgeSoft = smoothstep(width, max(0.0, width - 0.05), distX);
          float vein = exp(-distX * 38.0) * 0.22 + 0.08 * sin((y * 18.0 - distX * 22.0) * 3.14159);
          float ndl = max(dot(n, keyDir), 0.0);
          float backLit = max(dot(-n, keyDir), 0.0) * 0.28;
          vec3 col = baseCol * (0.42 + 0.78 * ndl + backLit + vein);
          gl_FragColor = vec4(col, alpha * edgeSoft);
        } else if (vMode > 0.5) {
          // Mode 1: 铁皮羽毛（金属剪口轮廓 + 中心凸脊 + 拉丝高光）
          float y = vUv.y;
          float sx = vUv.x - 0.5;
          float ax = abs(sx);
          // 羽杆底柄 + 尖叶状金属羽片
          float quill = y < 0.14 ? 0.065 : 0.0;
          float bodyT = clamp((y - 0.11) / 0.89, 0.0, 1.0);
          float vane = sin(pow(bodyT, 0.72) * 3.14159) * 0.48;
          // 剪铁皮的微缺口
          float notch = 0.055 * smoothstep(0.65, 1.0, sin(bodyT * 24.0 + sign(sx) * 1.4));
          float halfW = max(quill, vane - notch * step(0.18, bodyT) * step(bodyT, 0.88));
          if (ax > halfW) discard;

          // 中心压筋法线微扰 + 金属羽纹
          float ridge = sign(sx) * smoothstep(0.16, 0.0, ax) * 0.38;
          float barb = sin((y * 42.0 - ax * 28.0)) * 0.12;
          vec3 mn = normalize(n + vec3(ridge, barb, 0.0));

          float ndl = max(dot(mn, keyDir), 0.0);
          float ndv = max(dot(mn, v), 0.0);
          vec3 hKey = normalize(keyDir + v);
          vec3 hRim = normalize(rimDir + v);
          float specSharp = pow(max(dot(mn, hKey), 0.0), 38.0);
          float specBroad = pow(max(dot(mn, hKey), 0.0), 8.0);
          float specRim = pow(max(dot(mn, hRim), 0.0), 16.0);
          float fres = pow(1.0 - ndv, 3.0);

          // 伪环境反射（上冷月光、下暖工坊）
          vec3 refl = reflect(-v, mn);
          vec3 envCol = mix(vec3(0.32, 0.24, 0.18), vec3(0.55, 0.72, 0.96), smoothstep(-0.2, 0.65, refl.y));
          float edgeHighlight = smoothstep(halfW - 0.06, halfW, ax) * 0.55;

          vec3 col = baseCol * (0.26 + 0.55 * ndl)
                   + baseCol * envCol * (0.72 + 0.55 * fres)
                   + vec3(1.15, 1.08, 0.96) * (specBroad * 0.65 + specSharp * 2.35)
                   + vec3(0.62, 0.82, 1.15) * (specRim * 0.95 + edgeHighlight);
          float mask = smoothstep(halfW, max(0.0, halfW - 0.03), ax);
          gl_FragColor = vec4(col, alpha * mask);
        } else {
          // Mode 0: 带厚度感的厚彩纸碎片（圆润切边 + 白纸芯侧边高光 + 纸纤维颗粒）
          vec2 p = abs(vUv - 0.5) * 2.0;
          // 轻微手工剪纸不规则边
          float deckle = 0.03 * sin(vUv.y * 14.0 + vBend * 22.0);
          float dEdge = max(p.x + deckle, p.y);
          float mask = smoothstep(1.0, 0.91, dEdge);
          if (mask < 0.01) discard;

          // 模拟厚卡纸的亮色切边与纸张纤维纹理
          float thicknessRim = smoothstep(0.76, 0.94, dEdge) * (1.0 - smoothstep(0.94, 1.0, dEdge));
          float grain = 0.94 + 0.06 * sin(vUv.x * 46.0 + vUv.y * 31.0) * cos(vUv.y * 53.0 - vUv.x * 19.0);
          float ndl = max(dot(n, keyDir), 0.0);
          float fill = max(dot(n, rimDir), 0.0) * 0.35;
          vec3 hKey = normalize(keyDir + v);
          float sheen = pow(max(dot(n, hKey), 0.0), 10.0) * 0.24;

          vec3 paperEdgeCol = mix(baseCol, vec3(0.95, 0.91, 0.84), 0.62);
          vec3 col = baseCol * grain * (0.46 + 0.72 * ndl + fill)
                   + paperEdgeCol * thicknessRim * 0.65
                   + vec3(0.32, 0.30, 0.26) * sheen;
          gl_FragColor = vec4(col, alpha * mask);
        }

        #include <fog_fragment>
      }
    `,
    transparent: true,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: false,
    fog: true,
    toneMapped: false,
  });
}

// 贴水面涟漪环材质（双波峰高光 + 微光波纹 + 雾）
function createRippleMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: mergeFogUniforms({}),
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      attribute vec3 aPos;
      attribute vec4 aColor; // rgb + alpha
      attribute vec4 aRing;  // x: radius, y: progress(0..1), z: phase, w: thickness
      varying vec4 vColor;
      varying vec2 vUv;
      varying float vProg;
      varying float vPhase;
      varying float vThick;

      void main() {
        vec3 worldPos = aPos + vec3(position.x * aRing.x, 0.0, position.y * aRing.x);
        vec4 mvPosition = modelViewMatrix * vec4(worldPos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>

        vUv = uv;
        vColor = aColor;
        vProg = aRing.y;
        vPhase = aRing.z;
        vThick = aRing.w;
      }
    `,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      varying vec4 vColor;
      varying vec2 vUv;
      varying float vProg;
      varying float vPhase;
      varying float vThick;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;

        float ang = r > 0.001 ? atan(p.y, p.x) : 0.0;
        float wobble = 0.015 * sin(ang * 5.0 + vPhase) + 0.01 * cos(ang * 9.0 - vPhase * 1.4);

        // 主外波峰 + 次级内波峰
        float d1 = r - (0.86 + wobble);
        float d2 = r - (0.64 - wobble * 0.7);
        float w1 = max(0.032, vThick);
        float w2 = w1 * 1.35;
        float crest1 = exp(-(d1 * d1) / (w1 * w1));
        float crest2 = exp(-(d2 * d2) / (w2 * w2)) * 0.45 * (1.0 - vProg * 0.35);

        // 模拟台灯与月光在水波环上的明暗闪耀
        float glint = 0.72 + 0.28 * sin(ang * 2.0 + vPhase * 0.6) + 0.14 * cos(ang * 6.0 - vProg * 5.0);
        float edgeMask = smoothstep(1.0, 0.93, r);
        float alpha = clamp((crest1 * 0.88 + crest2 * 0.55) * edgeMask * vColor.a, 0.0, 1.0);
        if (alpha < 0.004) discard;

        vec3 col = vColor.rgb * glint * (1.0 + crest1 * 0.45);
        gl_FragColor = vec4(col, alpha);
        #include <fog_fragment>
      }
    `,
    transparent: true,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: false,
    fog: true,
    toneMapped: false,
  });
}

// 闪电折线与端点闪光材质（顶点按当前相机对齐，核心 HDR 约 8，加色混合 + 雾衰减）
function createLightningMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: mergeFogUniforms({}),
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      attribute vec3 aTangent;
      attribute float aSide;
      attribute vec4 aParams; // x: u(0..1), y: halfWidth, z: hdrIntensity, w: mode(>=0折线, <0端点光晕)
      varying float vU;
      varying float vSide;
      varying float vHdr;
      varying float vMode;

      void main() {
        vec4 mvPosition;
        if (aParams.w < 0.0) {
          // 端点闪光公告板（aTangent.xy 存局部角点偏移）
          mvPosition = modelViewMatrix * vec4(position, 1.0);
          mvPosition.xy += aTangent.xy * aParams.y;
          vU = aTangent.x;
          vSide = aTangent.y;
        } else {
          vec3 toCamVec = cameraPosition - position;
          vec3 toCam = length(toCamVec) > 0.0001 ? normalize(toCamVec) : vec3(0.0, 0.0, 1.0);
          vec3 tanDir = length(aTangent) > 0.0001 ? normalize(aTangent) : vec3(0.0, 1.0, 0.0);
          vec3 perp = cross(toCam, tanDir);
          float pLen = length(perp);
          if (pLen < 0.001) {
            vec3 fb = abs(tanDir.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
            perp = normalize(cross(fb, tanDir));
          } else {
            perp /= pLen;
          }
          vec3 worldPos = position + perp * (aSide * aParams.y);
          mvPosition = modelViewMatrix * vec4(worldPos, 1.0);
          vU = aParams.x;
          vSide = aSide;
        }
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
        vHdr = aParams.z;
        vMode = aParams.w;
      }
    `,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      varying float vU;
      varying float vSide;
      varying float vHdr;
      varying float vMode;

      void main() {
        if (vHdr <= 0.002) discard;
        vec3 col;
        float alpha;

        if (vMode < 0.0) {
          float r = length(vec2(vU, vSide));
          if (r > 1.0) discard;
          float core = exp(-r * r * 7.5);
          float halo = pow(1.0 - r, 2.2);
          col = mix(vec3(0.28, 0.60, 1.0), vec3(0.92, 0.97, 1.0), core) * vHdr * (core * 0.9 + halo * 0.45);
          alpha = clamp(core + halo * 0.5, 0.0, 1.0);
        } else {
          float d = abs(vSide);
          float core = exp(-d * d * 18.0);
          float glow = pow(max(0.0, 1.0 - d), 2.3);
          float ends = smoothstep(0.0, 0.03, vU) * smoothstep(1.0, 0.95, vU);
          vec3 innerCol = vec3(0.90, 0.96, 1.0);
          vec3 outerCol = vec3(0.24, 0.58, 1.0);
          col = (innerCol * core + outerCol * glow * 0.34) * vHdr * ends;
          alpha = clamp((core + glow * 0.55) * ends, 0.0, 1.0);
        }

        if (alpha < 0.004) discard;
        gl_FragColor = vec4(col, alpha);
        #ifdef USE_FOG
          #ifdef FOG_EXP2
            float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
          #else
            float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
          #endif
          gl_FragColor.rgb *= (1.0 - fogFactor);
        #endif
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: false,
    fog: true,
    toneMapped: false,
  });
}

// 半透明折射感水柱材质（表面噪声流动 + 菲涅尔折射边 + 白沫）
function createJetMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: mergeFogUniforms({
      uTime: { value: 0 },
      uPower: { value: 0 },
    }),
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      uniform float uTime;
      uniform float uPower;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec2 vUv;

      void main() {
        float ang = uv.x * 6.2831853;
        // 沿程高速流动的液面起伏
        float wave = sin(uv.y * 24.0 - uTime * 26.0 + ang * 2.0) * 0.012
                   + cos(uv.y * 42.0 - uTime * 38.0 - ang * 3.0) * 0.007;
        float env = smoothstep(0.0, 0.15, uv.y) * (0.65 + 0.75 * uv.y);
        vec3 displaced = position + normal * (wave * env * (0.4 + 0.6 * uPower));

        vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        vUv = uv;

        vec4 mvPosition = viewMatrix * worldPos;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform float uTime;
      uniform float uPower;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec2 vUv;

      void main() {
        if (uPower <= 0.005) discard;
        float ang = vUv.x * 6.2831853;
        float v = vUv.y;

        // 沿流向高速滚动的多频水面波纹噪声
        float n1 = sin(v * 22.0 - uTime * 24.0 + sin(ang * 2.0) * 1.4);
        float n2 = cos(v * 46.0 - uTime * 36.0 + ang * 3.0);
        float n3 = sin(v * 68.0 - uTime * 48.0 - ang * 4.0);
        float ripple = (n1 * 0.5 + n2 * 0.32 + n3 * 0.18);

        vec3 n = gl_FrontFacing ? normalize(vNormal) : -normalize(vNormal);
        vec3 viewD = normalize(vViewDir);
        vec3 pertN = normalize(n + vec3(n2 * 0.16, ripple * 0.22, n3 * 0.16));

        float ndv = abs(dot(pertN, viewD));
        float fresnel = pow(1.0 - ndv, 2.25);

        // 主灯高光与冷窗折射边
        vec3 keyDir = normalize(vec3(0.42, 0.85, 0.32));
        vec3 rimDir = normalize(vec3(-0.6, 0.5, -0.6));
        vec3 hKey = normalize(keyDir + viewD);
        vec3 hRim = normalize(rimDir + viewD);
        float spec1 = pow(max(dot(pertN, hKey), 0.0), 36.0);
        float spec2 = pow(max(dot(pertN, hRim), 0.0), 14.0);

        // 沿程卷入空气的白色水沫条纹
        float foamStreak = smoothstep(0.32, 0.92, ripple * 0.5 + 0.5) * smoothstep(0.12, 0.95, v);
        float endFade = smoothstep(0.0, 0.04, v) * smoothstep(1.0, 0.86, v);

        // 中心透亮水蓝，边缘折射亮青白
        vec3 deepWater = vec3(0.14, 0.44, 0.62);
        vec3 refracted = vec3(0.68, 0.92, 1.05);
        vec3 col = mix(deepWater, refracted, clamp(fresnel * 0.85 + foamStreak * 0.48, 0.0, 1.0));
        col += vec3(1.45, 1.55, 1.65) * spec1 * 1.15 + vec3(0.65, 0.90, 1.2) * spec2 * 0.55;

        float alpha = clamp((0.26 + fresnel * 0.58 + foamStreak * 0.28 + spec1 * 0.45) * endFade * clamp(uPower * 1.35, 0.0, 1.0), 0.0, 0.92);
        if (alpha < 0.008) discard;
        gl_FragColor = vec4(col, alpha);
        #include <fog_fragment>
      }
    `,
    transparent: true,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: false,
    fog: true,
    toneMapped: false,
  });
}

// 风流流线带材质（GPU 计算流线轨迹与双相机对齐，零 CPU 顶点拷贝）
function createGustMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: mergeFogUniforms({
      uTime: { value: 0 },
      uOrigin: { value: new THREE.Vector3() },
      uDir: { value: new THREE.Vector3(0, 0, -1) },
      uRight: { value: new THREE.Vector3(1, 0, 0) },
      uUp: { value: new THREE.Vector3(0, 1, 0) },
      uLength: { value: 8 },
      uPower: { value: 0 },
    }),
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      uniform float uTime;
      uniform vec3 uOrigin;
      uniform vec3 uDir;
      uniform vec3 uRight;
      uniform vec3 uUp;
      uniform float uLength;
      uniform float uPower;

      attribute float aSide;
      attribute vec4 aRibbon; // x: u(0..1), y: segLen, z: phase, w: halfWidth
      attribute vec4 aWave;   // x: baseR, y: baseAng, z: curlAmp, w: speed
      varying float vU;
      varying float vSide;
      varying float vZNorm;
      varying float vSeed;

      vec3 evalPoint(float zNorm, float phase, vec4 wave) {
        float spread = 0.22 + zNorm * (0.72 + 0.32 * uPower);
        float ang = wave.y + zNorm * 2.1 + sin(zNorm * 4.5 + phase) * 0.35;
        float rx = cos(ang) * wave.x * spread + sin(zNorm * 8.5 + phase * 6.2831) * wave.z * (0.4 + 0.6 * zNorm);
        float ry = sin(ang) * wave.x * spread + cos(zNorm * 7.2 - phase * 5.1) * wave.z * (0.4 + 0.6 * zNorm);
        return uOrigin + uDir * (zNorm * uLength) + uRight * rx + uUp * ry;
      }

      void main() {
        float u = aRibbon.x;
        float segLen = aRibbon.y;
        float phase = aRibbon.z;
        float halfW = aRibbon.w * (0.65 + 0.45 * clamp(uPower, 0.0, 1.4));
        float spd = aWave.w * (0.65 + 0.55 * clamp(uPower, 0.0, 1.5));

        // 每条流线按各自相位从起点快速流向终点并无缝循环
        float head = fract(uTime * spd + phase) * (1.0 + segLen) - segLen * 0.5;
        float zNorm = head + (u - 0.5) * segLen;
        float zClamped = clamp(zNorm, 0.0, 1.0);
        float zNext = clamp(zNorm + 0.015, 0.0, 1.0);

        vec3 p0 = evalPoint(zClamped, phase, aWave);
        vec3 p1 = evalPoint(zNext, phase, aWave);
        vec3 tanVec = p1 - p0;
        vec3 tanDir = length(tanVec) > 0.0001 ? normalize(tanVec) : uDir;

        vec3 toCamVec = cameraPosition - p0;
        vec3 toCam = length(toCamVec) > 0.0001 ? normalize(toCamVec) : vec3(0.0, 0.0, 1.0);
        vec3 perp = cross(toCam, tanDir);
        float pLen = length(perp);
        if (pLen < 0.001) perp = uRight;
        else perp /= pLen;

        // 流线两端收窄
        float taper = sin(u * 3.14159);
        vec3 worldPos = p0 + perp * (aSide * halfW * (0.25 + 0.75 * taper));
        vec4 mvPosition = viewMatrix * vec4(worldPos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>

        vU = u;
        vSide = aSide;
        vZNorm = zNorm;
        vSeed = phase;
      }
    `,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform float uPower;
      varying float vU;
      varying float vSide;
      varying float vZNorm;
      varying float vSeed;

      void main() {
        if (uPower <= 0.005 || vZNorm < 0.0 || vZNorm > 1.0) discard;
        // 流线自身两端渐隐 + 整股风起止两端渐隐
        float ribbonFade = smoothstep(0.0, 0.24, vU) * smoothstep(1.0, 0.76, vU);
        float gustFade = smoothstep(0.0, 0.14, vZNorm) * smoothstep(1.0, 0.78, vZNorm);
        float crossProf = pow(max(0.0, 1.0 - abs(vSide)), 1.75);
        float wisp = 0.78 + 0.22 * sin(vU * 14.0 + vSeed * 19.0);

        float alpha = ribbonFade * gustFade * crossProf * wisp * 0.44 * clamp(uPower, 0.0, 1.2);
        if (alpha < 0.004) discard;
        vec3 col = mix(vec3(0.76, 0.88, 0.98), vec3(1.12, 1.18, 1.24), crossProf);
        gl_FragColor = vec4(col, alpha);
        #include <fog_fragment>
      }
    `,
    transparent: true,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: false,
    fog: true,
    toneMapped: false,
  });
}

// 体积光锥材质（边缘菲涅尔渐隐 + 远端渐隐 + 靠近当前分屏相机淡出 + 雾衰减）
function createLightConeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: mergeFogUniforms({
      uTime: { value: 0 },
      uPower: { value: 0 },
    }),
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      varying vec3 vViewNormal;
      varying vec3 vViewPos;
      varying vec3 vWorldPos;
      varying float vAxial;
      varying float vAngle;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        // 支持非均匀缩放（radius vs length）的视图空间法线变换
        vViewNormal = normalize(normalMatrix * normal);
        vWorldPos = worldPos.xyz;
        vAxial = uv.y;
        vAngle = uv.x * 6.2831853;

        vec4 mvPosition = viewMatrix * worldPos;
        vViewPos = mvPosition.xyz;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform float uTime;
      uniform float uPower;
      varying vec3 vViewNormal;
      varying vec3 vViewPos;
      varying vec3 vWorldPos;
      varying float vAxial;
      varying float vAngle;

      void main() {
        if (uPower <= 0.004) discard;
        vec3 n = normalize(vViewNormal);
        vec3 viewDir = normalize(-vViewPos);

        // 侧边掠角渐隐：彻底消除光锥几何硬边
        float edge = pow(abs(dot(n, viewDir)), 1.9);
        // 起点柔和渐入、远端自然渐隐
        float axial = smoothstep(0.0, 0.06, vAxial) * pow(max(0.0, 1.0 - vAxial), 1.15);
        // 靠近相机时淡出（按当前分屏相机独立计算）
        float camDist = length(cameraPosition - vWorldPos);
        float nearFade = smoothstep(1.0, 3.6, min(camDist, max(0.0, -vViewPos.z)));
        // 柔和空气丁达尔微条纹
        float shaft = 0.88 + 0.12 * sin(vAngle * 5.0 + uTime * 0.35) * cos(vAngle * 9.0 - uTime * 0.22);

        float intensity = edge * axial * nearFade * shaft * 0.3 * clamp(uPower, 0.0, 1.5);
        if (intensity < 0.002) discard;

        vec3 col = mix(vec3(1.18, 1.04, 0.78), vec3(0.86, 0.76, 0.56), vAxial);
        gl_FragColor = vec4(col * intensity, 1.0); // 加法混合会再乘一次 alpha
        #ifdef USE_FOG
          #ifdef FOG_EXP2
            float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
          #else
            float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
          #endif
          gl_FragColor.rgb *= (1.0 - fogFactor);
        #endif
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: false,
    fog: true,
    toneMapped: false,
  });
}

// 光锥内闪烁浮尘材质（GPU 漂浮 + 靠近相机淡出 + 雾衰减）
function createConeMotesMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: mergeFogUniforms({
      uTime: { value: 0 },
      uLength: { value: 12 },
      uRadius: { value: 5 },
      uPower: { value: 0 },
    }),
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      uniform float uTime;
      uniform float uLength;
      uniform float uRadius;
      uniform float uPower;
      attribute vec4 aSeed; // x: zFrac(0..1), y: rFrac(0..1), z: theta, w: phase
      varying vec2 vUv;
      varying float vAlpha;

      void main() {
        float zF = clamp(aSeed.x + sin(uTime * 0.28 + aSeed.w) * 0.04, 0.06, 0.94);
        float rLocal = (0.04 + (uRadius - 0.04) * zF) * aSeed.y;
        float ang = aSeed.z + uTime * (0.18 + 0.14 * fract(aSeed.w));
        vec3 localCenter = vec3(
          cos(ang) * rLocal + sin(uTime * 0.45 + aSeed.w * 3.1) * 0.12,
          sin(ang) * rLocal + cos(uTime * 0.38 + aSeed.w * 2.3) * 0.12,
          zF * uLength
        );

        vec4 mvPosition = modelViewMatrix * vec4(localCenter, 1.0);
        float camDist = -mvPosition.z;
        float nearFade = smoothstep(0.9, 3.0, camDist);
        float axialFade = smoothstep(0.05, 0.18, zF) * (1.0 - smoothstep(0.68, 0.96, zF));
        float twinkle = 0.25 + 0.75 * pow(0.5 + 0.5 * sin(uTime * (2.2 + fract(aSeed.w * 3.7) * 2.8) + aSeed.w * 6.2831), 2.4);

        float sz = (0.032 + 0.042 * fract(aSeed.w * 7.13)) * (0.75 + 0.35 * twinkle);
        mvPosition.xy += position.xy * sz;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>

        vUv = uv;
        vAlpha = nearFade * axialFade * twinkle * clamp(uPower, 0.0, 1.4) * 0.85;
      }
    `,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      varying vec2 vUv;
      varying float vAlpha;

      void main() {
        if (vAlpha <= 0.004) discard;
        float r = length(vUv - 0.5) * 2.0;
        if (r > 1.0) discard;
        float glow = exp(-r * r * 5.0);
        float a = glow * vAlpha;
        if (a < 0.004) discard;
        vec3 col = vec3(1.55, 1.38, 0.96) * a;
        gl_FragColor = vec4(col, a);
        #ifdef USE_FOG
          #ifdef FOG_EXP2
            float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
          #else
            float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
          #endif
          gl_FragColor.rgb *= (1.0 - fogFactor);
        #endif
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: true,
    depthWrite: false,
    fog: true,
    toneMapped: false,
  });
}

// 雨丝材质（GPU 盒子内无缝循环、随 wind 倾斜、分屏双相机对齐 + 雾）
function createRainMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: mergeFogUniforms({
      uCenter: { value: new THREE.Vector3() },
      uSize: { value: new THREE.Vector3(36, 22, 36) },
      uDrift: { value: new THREE.Vector3() },
      uVel: { value: new THREE.Vector3(0, -24, 0) },
      uOpacity: { value: 0.72 },
    }),
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      uniform vec3 uCenter;
      uniform vec3 uSize;
      uniform vec3 uDrift;
      uniform vec3 uVel;
      attribute vec4 aSeed; // x,y,z: 0..1 初始槽位, w: 速度系数
      attribute vec3 aMeta; // x: length, y: width, z: bright
      varying vec2 vUv;
      varying float vAlpha;
      varying float vBright;

      void main() {
        vec3 halfBox = uSize * 0.5;
        vec3 boxMin = uCenter - halfBox;
        vec3 raw = aSeed.xyz * uSize + uDrift * aSeed.w;
        vec3 worldCenter = boxMin + mod(raw - boxMin, uSize);

        // 盒子边界柔和淡入淡出
        vec3 boxNorm = abs(worldCenter - uCenter) / max(halfBox, vec3(0.001));
        float edgeFade = 1.0 - smoothstep(0.82, 1.0, max(boxNorm.x, max(boxNorm.y, boxNorm.z)));

        vec3 fallDir = normalize(uVel);
        vec3 toCamVec = cameraPosition - worldCenter;
        float camDist = length(toCamVec);
        vec3 viewDir = camDist > 0.001 ? (toCamVec / camDist) : vec3(0.0, 0.0, 1.0);
        vec3 side = cross(viewDir, fallDir);
        float sLen = length(side);
        if (sLen < 0.001) side = vec3(1.0, 0.0, 0.0);
        else side /= sLen;

        float speedRatio = clamp(length(uVel) / 24.0, 0.85, 1.75);
        float len = aMeta.x * speedRatio;
        float wid = aMeta.y * clamp(camDist / 14.0, 0.35, 1.6); // 屏幕上粗细差不多

        // position.y=+0.5 朝向落点方向（雨丝头部）
        vec3 worldPos = worldCenter + side * (position.x * wid) + fallDir * (position.y * len);
        vec4 mvPosition = viewMatrix * vec4(worldPos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>

        float nearFade = smoothstep(3.0, 9.0, camDist); // 贴着镜头的雨丝会变成一根粗棍
        vUv = uv;
        vAlpha = edgeFade * nearFade;
        vBright = aMeta.z;
      }
    `,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform float uOpacity;
      varying vec2 vUv;
      varying float vAlpha;
      varying float vBright;

      void main() {
        float xProf = 1.0 - abs(vUv.x - 0.5) * 2.0;
        xProf = pow(max(0.0, xProf), 1.45);
        // 尾端渐隐、下端水珠微亮
        float yProf = smoothstep(0.0, 0.65, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
        float headGlint = smoothstep(0.65, 0.92, vUv.y) * 0.45;
        float a = xProf * yProf * vAlpha * uOpacity;
        if (a < 0.006) discard;

        vec3 col = vec3(0.76, 0.88, 1.02) * (vBright + headGlint);
        gl_FragColor = vec4(col, a);
        #include <fog_fragment>
      }
    `,
    transparent: true,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: false,
    fog: true,
    toneMapped: false,
  });
}

// ======================== 粒子池 ========================

function createSoftPool(atlasTex) {
  const cap = MAX_SOFT;
  const age = new Float32Array(cap);
  const life = new Float32Array(cap);
  const px = new Float32Array(cap), py = new Float32Array(cap), pz = new Float32Array(cap);
  const vx = new Float32Array(cap), vy = new Float32Array(cap), vz = new Float32Array(cap);
  const ax = new Float32Array(cap), ay = new Float32Array(cap), az = new Float32Array(cap);
  const drag = new Float32Array(cap);
  const turb = new Float32Array(cap);
  const rot = new Float32Array(cap), rotVel = new Float32Array(cap);
  const s0 = new Float32Array(cap), sPeak = new Float32Array(cap), sEnd = new Float32Array(cap), sPeakT = new Float32Array(cap);
  const aspectY = new Float32Array(cap);
  const aMax = new Float32Array(cap), fadeIn = new Float32Array(cap), fadeOut = new Float32Array(cap);
  const r0 = new Float32Array(cap), g0 = new Float32Array(cap), b0 = new Float32Array(cap);
  const r1 = new Float32Array(cap), g1 = new Float32Array(cap), b1 = new Float32Array(cap);
  const seed = new Float32Array(cap);
  const tile = new Uint8Array(cap);

  const gpuPos = new Float32Array(cap * 3);
  const gpuCol = new Float32Array(cap * 4);
  const gpuMeta = new Float32Array(cap * 4);
  const gpuExtra = new Float32Array(cap * 2);

  const posAttr = new THREE.InstancedBufferAttribute(gpuPos, 3);
  const colAttr = new THREE.InstancedBufferAttribute(gpuCol, 4);
  const metaAttr = new THREE.InstancedBufferAttribute(gpuMeta, 4);
  const extraAttr = new THREE.InstancedBufferAttribute(gpuExtra, 2);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  colAttr.setUsage(THREE.DynamicDrawUsage);
  metaAttr.setUsage(THREE.DynamicDrawUsage);
  extraAttr.setUsage(THREE.DynamicDrawUsage);

  const geo = makeInstancedQuad(1, 1);
  geo.setAttribute('aPos', posAttr);
  geo.setAttribute('aColor', colAttr);
  geo.setAttribute('aMeta', metaAttr);
  geo.setAttribute('aExtra', extraAttr);

  const mat = createSoftMaterial(atlasTex);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.visible = false;

  let count = 0;

  function swapRemove(i) {
    const last = --count;
    if (i === last) return;
    age[i] = age[last]; life[i] = life[last];
    px[i] = px[last]; py[i] = py[last]; pz[i] = pz[last];
    vx[i] = vx[last]; vy[i] = vy[last]; vz[i] = vz[last];
    ax[i] = ax[last]; ay[i] = ay[last]; az[i] = az[last];
    drag[i] = drag[last]; turb[i] = turb[last];
    rot[i] = rot[last]; rotVel[i] = rotVel[last];
    s0[i] = s0[last]; sPeak[i] = sPeak[last]; sEnd[i] = sEnd[last]; sPeakT[i] = sPeakT[last];
    aspectY[i] = aspectY[last];
    aMax[i] = aMax[last]; fadeIn[i] = fadeIn[last]; fadeOut[i] = fadeOut[last];
    r0[i] = r0[last]; g0[i] = g0[last]; b0[i] = b0[last];
    r1[i] = r1[last]; g1[i] = g1[last]; b1[i] = b1[last];
    seed[i] = seed[last]; tile[i] = tile[last];
  }

  function spawn(
    x, y, z, vxx, vyy, vzz, axx, ayy, azz,
    lifeSec, dragVal, turbVal,
    rotVal, rotVelVal,
    sz0, szPeak, szEnd, szPeakT, aspY,
    alphaVal, fIn, fOut,
    cr0, cg0, cb0, cr1, cg1, cb1,
    tileId
  ) {
    const i = count < cap ? count++ : Math.floor(Math.random() * cap);
    age[i] = 0; life[i] = lifeSec;
    px[i] = x; py[i] = y; pz[i] = z;
    vx[i] = vxx; vy[i] = vyy; vz[i] = vzz;
    ax[i] = axx; ay[i] = ayy; az[i] = azz;
    drag[i] = dragVal; turb[i] = turbVal;
    rot[i] = rotVal; rotVel[i] = rotVelVal;
    s0[i] = sz0; sPeak[i] = szPeak; sEnd[i] = szEnd; sPeakT[i] = szPeakT;
    aspectY[i] = aspY;
    aMax[i] = alphaVal; fadeIn[i] = fIn; fadeOut[i] = fOut;
    r0[i] = cr0; g0[i] = cg0; b0[i] = cb0;
    r1[i] = cr1; g1[i] = cg1; b1[i] = cb1;
    seed[i] = Math.random();
    tile[i] = tileId;
  }

  function update(dt, time) {
    let i = 0;
    while (i < count) {
      const a = age[i] + dt;
      const lf = life[i];
      if (a >= lf) {
        swapRemove(i);
        continue;
      }
      age[i] = a;
      const u = a / lf;

      if (turb[i] > 0) {
        sampleTurb(px[i], py[i], pz[i], time, _turb);
        const tb = turb[i] * dt;
        vx[i] += _turb.x * tb;
        vy[i] += _turb.y * tb * 0.6;
        vz[i] += _turb.z * tb;
      }

      vx[i] += ax[i] * dt;
      vy[i] += ay[i] * dt;
      vz[i] += az[i] * dt;

      if (drag[i] > 0) {
        const damp = Math.exp(-drag[i] * dt);
        vx[i] *= damp; vy[i] *= damp; vz[i] *= damp;
      }

      px[i] += vx[i] * dt;
      py[i] += vy[i] * dt;
      pz[i] += vz[i] * dt;
      rot[i] += rotVel[i] * dt;

      const sz = evalSizeCurve(s0[i], sPeak[i], sEnd[i], sPeakT[i], u);
      const al = aMax[i] * evalAlphaCurve(fadeIn[i], fadeOut[i], u);

      const i2 = i * 2;
      const i3 = i * 3;
      const i4 = i * 4;
      gpuPos[i3] = px[i]; gpuPos[i3 + 1] = py[i]; gpuPos[i3 + 2] = pz[i];
      gpuCol[i4] = r0[i] + (r1[i] - r0[i]) * u;
      gpuCol[i4 + 1] = g0[i] + (g1[i] - g0[i]) * u;
      gpuCol[i4 + 2] = b0[i] + (b1[i] - b0[i]) * u;
      gpuCol[i4 + 3] = al;
      gpuMeta[i4] = sz;
      gpuMeta[i4 + 1] = rot[i];
      gpuMeta[i4 + 2] = tile[i];
      gpuMeta[i4 + 3] = aspectY[i];
      gpuExtra[i2] = u;
      gpuExtra[i2 + 1] = seed[i];
      i++;
    }

    geo.instanceCount = count;
    mesh.visible = count > 0;
    if (count > 0) {
      setAttrRange(posAttr, count * 3);
      setAttrRange(colAttr, count * 4);
      setAttrRange(metaAttr, count * 4);
      setAttrRange(extraAttr, count * 2);
    }
  }

  function clear() {
    count = 0;
    geo.instanceCount = 0;
    mesh.visible = false;
  }

  return { mesh, spawn, update, clear };
}

function createDropPool(atlasTex, onWaterHit) {
  const cap = MAX_DROP;
  const age = new Float32Array(cap);
  const life = new Float32Array(cap);
  const px = new Float32Array(cap), py = new Float32Array(cap), pz = new Float32Array(cap);
  const vx = new Float32Array(cap), vy = new Float32Array(cap), vz = new Float32Array(cap);
  const ay = new Float32Array(cap);
  const drag = new Float32Array(cap);
  const rot = new Float32Array(cap), rotVel = new Float32Array(cap);
  const s0 = new Float32Array(cap), sPeak = new Float32Array(cap), sEnd = new Float32Array(cap), sPeakT = new Float32Array(cap);
  const aMax = new Float32Array(cap), fadeIn = new Float32Array(cap), fadeOut = new Float32Array(cap);
  const r0 = new Float32Array(cap), g0 = new Float32Array(cap), b0 = new Float32Array(cap);
  const r1 = new Float32Array(cap), g1 = new Float32Array(cap), b1 = new Float32Array(cap);
  const stretch = new Float32Array(cap); // 负值表示启用彩虹薄膜色移
  const waterY = new Float32Array(cap);  // 有效值触发落水涟漪
  const hasWaterY = new Uint8Array(cap);
  const tile = new Uint8Array(cap);

  const gpuPos = new Float32Array(cap * 3);
  const gpuVel = new Float32Array(cap * 3);
  const gpuCol = new Float32Array(cap * 4);
  const gpuMeta = new Float32Array(cap * 4);

  const posAttr = new THREE.InstancedBufferAttribute(gpuPos, 3);
  const velAttr = new THREE.InstancedBufferAttribute(gpuVel, 3);
  const colAttr = new THREE.InstancedBufferAttribute(gpuCol, 4);
  const metaAttr = new THREE.InstancedBufferAttribute(gpuMeta, 4);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  velAttr.setUsage(THREE.DynamicDrawUsage);
  colAttr.setUsage(THREE.DynamicDrawUsage);
  metaAttr.setUsage(THREE.DynamicDrawUsage);

  const geo = makeInstancedQuad(1, 1);
  geo.setAttribute('aPos', posAttr);
  geo.setAttribute('aVel', velAttr);
  geo.setAttribute('aColor', colAttr);
  geo.setAttribute('aMeta', metaAttr);

  const mat = createDropMaterial(atlasTex);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.visible = false;

  let count = 0;

  function swapRemove(i) {
    const last = --count;
    if (i === last) return;
    age[i] = age[last]; life[i] = life[last];
    px[i] = px[last]; py[i] = py[last]; pz[i] = pz[last];
    vx[i] = vx[last]; vy[i] = vy[last]; vz[i] = vz[last];
    ay[i] = ay[last]; drag[i] = drag[last];
    rot[i] = rot[last]; rotVel[i] = rotVel[last];
    s0[i] = s0[last]; sPeak[i] = sPeak[last]; sEnd[i] = sEnd[last]; sPeakT[i] = sPeakT[last];
    aMax[i] = aMax[last]; fadeIn[i] = fadeIn[last]; fadeOut[i] = fadeOut[last];
    r0[i] = r0[last]; g0[i] = g0[last]; b0[i] = b0[last];
    r1[i] = r1[last]; g1[i] = g1[last]; b1[i] = b1[last];
    stretch[i] = stretch[last]; waterY[i] = waterY[last]; hasWaterY[i] = hasWaterY[last];
    tile[i] = tile[last];
  }

  function spawn(
    x, y, z, vxx, vyy, vzz, gravY,
    lifeSec, dragVal,
    rotVal, rotVelVal,
    sz0, szPeak, szEnd, szPeakT,
    alphaVal, fIn, fOut,
    cr0, cg0, cb0, cr1, cg1, cb1,
    tileId, stretchVal,
    hitWaterY = NaN
  ) {
    const i = count < cap ? count++ : Math.floor(Math.random() * cap);
    age[i] = 0; life[i] = lifeSec;
    px[i] = x; py[i] = y; pz[i] = z;
    vx[i] = vxx; vy[i] = vyy; vz[i] = vzz;
    ay[i] = gravY; drag[i] = dragVal;
    rot[i] = rotVal; rotVel[i] = rotVelVal;
    s0[i] = sz0; sPeak[i] = szPeak; sEnd[i] = szEnd; sPeakT[i] = szPeakT;
    aMax[i] = alphaVal; fadeIn[i] = fIn; fadeOut[i] = fOut;
    r0[i] = cr0; g0[i] = cg0; b0[i] = cb0;
    r1[i] = cr1; g1[i] = cg1; b1[i] = cb1;
    tile[i] = tileId; stretch[i] = stretchVal;
    if (Number.isFinite(hitWaterY)) {
      hasWaterY[i] = 1;
      waterY[i] = hitWaterY;
    } else {
      hasWaterY[i] = 0;
      waterY[i] = 0;
    }
  }

  function update(dt) {
    let i = 0;
    while (i < count) {
      const a = age[i] + dt;
      const lf = life[i];
      if (a >= lf) {
        swapRemove(i);
        continue;
      }
      age[i] = a;
      const u = a / lf;

      vy[i] += ay[i] * dt;
      if (drag[i] > 0) {
        const damp = Math.exp(-drag[i] * dt);
        vx[i] *= damp; vy[i] *= damp; vz[i] *= damp;
      }

      px[i] += vx[i] * dt;
      py[i] += vy[i] * dt;
      pz[i] += vz[i] * dt;
      rot[i] += rotVel[i] * dt;

      // 抛物线水滴落回水面时触发小涟漪并销毁
      if (hasWaterY[i] && vy[i] < 0 && py[i] <= waterY[i]) {
        onWaterHit(px[i], waterY[i], pz[i]);
        swapRemove(i);
        continue;
      }

      const sz = evalSizeCurve(s0[i], sPeak[i], sEnd[i], sPeakT[i], u);
      const al = aMax[i] * evalAlphaCurve(fadeIn[i], fadeOut[i], u);

      const i3 = i * 3;
      const i4 = i * 4;
      gpuPos[i3] = px[i]; gpuPos[i3 + 1] = py[i]; gpuPos[i3 + 2] = pz[i];
      gpuVel[i3] = vx[i]; gpuVel[i3 + 1] = vy[i]; gpuVel[i3 + 2] = vz[i];
      gpuCol[i4] = r0[i] + (r1[i] - r0[i]) * u;
      gpuCol[i4 + 1] = g0[i] + (g1[i] - g0[i]) * u;
      gpuCol[i4 + 2] = b0[i] + (b1[i] - b0[i]) * u;
      gpuCol[i4 + 3] = al;
      gpuMeta[i4] = sz;
      gpuMeta[i4 + 1] = rot[i];
      gpuMeta[i4 + 2] = tile[i];
      gpuMeta[i4 + 3] = stretch[i];
      i++;
    }

    geo.instanceCount = count;
    mesh.visible = count > 0;
    if (count > 0) {
      setAttrRange(posAttr, count * 3);
      setAttrRange(velAttr, count * 3);
      setAttrRange(colAttr, count * 4);
      setAttrRange(metaAttr, count * 4);
    }
  }

  function clear() {
    count = 0;
    geo.instanceCount = 0;
    mesh.visible = false;
  }

  return { mesh, spawn, update, clear };
}

function createTumblePool() {
  const cap = MAX_TUMBLE;
  const age = new Float32Array(cap);
  const life = new Float32Array(cap);
  const px = new Float32Array(cap), py = new Float32Array(cap), pz = new Float32Array(cap);
  const vx = new Float32Array(cap), vy = new Float32Array(cap), vz = new Float32Array(cap);
  const grav = new Float32Array(cap);
  const drag = new Float32Array(cap);
  const turb = new Float32Array(cap);
  const flutter = new Float32Array(cap); // 飘落横摆强度
  const phase = new Float32Array(cap);
  const rx = new Float32Array(cap), ry = new Float32Array(cap), rz = new Float32Array(cap);
  const vrx = new Float32Array(cap), vry = new Float32Array(cap), vrz = new Float32Array(cap);
  const sx = new Float32Array(cap), sy = new Float32Array(cap), bend = new Float32Array(cap);
  const fr = new Float32Array(cap), fg = new Float32Array(cap), fb = new Float32Array(cap);
  const br = new Float32Array(cap), bg = new Float32Array(cap), bb = new Float32Array(cap);
  const mode = new Uint8Array(cap);

  const gpuPos = new Float32Array(cap * 3);
  const gpuRot = new Float32Array(cap * 3);
  const gpuShape = new Float32Array(cap * 4);
  const gpuFront = new Float32Array(cap * 4);
  const gpuBack = new Float32Array(cap * 3);

  const posAttr = new THREE.InstancedBufferAttribute(gpuPos, 3);
  const rotAttr = new THREE.InstancedBufferAttribute(gpuRot, 3);
  const shapeAttr = new THREE.InstancedBufferAttribute(gpuShape, 4);
  const frontAttr = new THREE.InstancedBufferAttribute(gpuFront, 4);
  const backAttr = new THREE.InstancedBufferAttribute(gpuBack, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  rotAttr.setUsage(THREE.DynamicDrawUsage);
  shapeAttr.setUsage(THREE.DynamicDrawUsage);
  frontAttr.setUsage(THREE.DynamicDrawUsage);
  backAttr.setUsage(THREE.DynamicDrawUsage);

  // 2x5 分段曲面片，呈现彩纸卷曲、铁皮羽毛弯度与落叶弧度
  const geo = makeInstancedQuad(1, 1, 2, 5);
  geo.setAttribute('aPos', posAttr);
  geo.setAttribute('aRot', rotAttr);
  geo.setAttribute('aShape', shapeAttr);
  geo.setAttribute('aFront', frontAttr);
  geo.setAttribute('aBack', backAttr);

  const mat = createTumbleMaterial();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.visible = false;

  let count = 0;

  function swapRemove(i) {
    const last = --count;
    if (i === last) return;
    age[i] = age[last]; life[i] = life[last];
    px[i] = px[last]; py[i] = py[last]; pz[i] = pz[last];
    vx[i] = vx[last]; vy[i] = vy[last]; vz[i] = vz[last];
    grav[i] = grav[last]; drag[i] = drag[last]; turb[i] = turb[last];
    flutter[i] = flutter[last]; phase[i] = phase[last];
    rx[i] = rx[last]; ry[i] = ry[last]; rz[i] = rz[last];
    vrx[i] = vrx[last]; vry[i] = vry[last]; vrz[i] = vrz[last];
    sx[i] = sx[last]; sy[i] = sy[last]; bend[i] = bend[last];
    fr[i] = fr[last]; fg[i] = fg[last]; fb[i] = fb[last];
    br[i] = br[last]; bg[i] = bg[last]; bb[i] = bb[last];
    mode[i] = mode[last];
  }

  function spawn(
    x, y, z, vxx, vyy, vzz,
    lifeSec, gravVal, dragVal, turbVal, flutterVal,
    irx, iry, irz, avx, avy, avz,
    w, h, bendVal,
    rF, gF, bF, rB, gB, bB,
    modeVal
  ) {
    const i = count < cap ? count++ : Math.floor(Math.random() * cap);
    age[i] = 0; life[i] = lifeSec;
    px[i] = x; py[i] = y; pz[i] = z;
    vx[i] = vxx; vy[i] = vyy; vz[i] = vzz;
    grav[i] = gravVal; drag[i] = dragVal; turb[i] = turbVal;
    flutter[i] = flutterVal; phase[i] = Math.random() * 6.2831;
    rx[i] = irx; ry[i] = iry; rz[i] = irz;
    vrx[i] = avx; vry[i] = avy; vrz[i] = avz;
    sx[i] = w; sy[i] = h; bend[i] = bendVal;
    fr[i] = rF; fg[i] = gF; fb[i] = bF;
    br[i] = rB; bg[i] = gB; bb[i] = bB;
    mode[i] = modeVal;
  }

  function update(dt, time) {
    let i = 0;
    while (i < count) {
      const a = age[i] + dt;
      const lf = life[i];
      if (a >= lf) {
        swapRemove(i);
        continue;
      }
      age[i] = a;
      const u = a / lf;

      if (turb[i] > 0) {
        sampleTurb(px[i], py[i], pz[i], time, _turb);
        const tb = turb[i] * dt;
        vx[i] += _turb.x * tb;
        vy[i] += _turb.y * tb * 0.42;
        vz[i] += _turb.z * tb;
      }

      if (flutter[i] > 0) {
        const sw = time * 4.2 + phase[i];
        vx[i] += Math.sin(sw) * flutter[i] * dt;
        vz[i] += Math.cos(sw * 0.83 + 1.1) * flutter[i] * dt;
      }

      vy[i] += grav[i] * dt;
      if (drag[i] > 0) {
        const damp = Math.exp(-drag[i] * dt);
        vx[i] *= damp; vy[i] *= damp; vz[i] *= damp;
      }

      px[i] += vx[i] * dt;
      py[i] += vy[i] * dt;
      pz[i] += vz[i] * dt;
      rx[i] += vrx[i] * dt;
      ry[i] += vry[i] * dt;
      rz[i] += vrz[i] * dt;

      const al = evalAlphaCurve(0.05, 0.72, u);
      const scaleFade = u > 0.82 ? 1 - (u - 0.82) * 1.5 : 1;

      const i3 = i * 3;
      const i4 = i * 4;
      gpuPos[i3] = px[i]; gpuPos[i3 + 1] = py[i]; gpuPos[i3 + 2] = pz[i];
      gpuRot[i3] = rx[i]; gpuRot[i3 + 1] = ry[i]; gpuRot[i3 + 2] = rz[i];
      gpuShape[i4] = sx[i] * scaleFade;
      gpuShape[i4 + 1] = sy[i] * scaleFade;
      gpuShape[i4 + 2] = bend[i];
      gpuShape[i4 + 3] = mode[i];
      gpuFront[i4] = fr[i]; gpuFront[i4 + 1] = fg[i]; gpuFront[i4 + 2] = fb[i]; gpuFront[i4 + 3] = al;
      gpuBack[i3] = br[i]; gpuBack[i3 + 1] = bg[i]; gpuBack[i3 + 2] = bb[i];
      i++;
    }

    geo.instanceCount = count;
    mesh.visible = count > 0;
    if (count > 0) {
      setAttrRange(posAttr, count * 3);
      setAttrRange(rotAttr, count * 3);
      setAttrRange(shapeAttr, count * 4);
      setAttrRange(frontAttr, count * 4);
      setAttrRange(backAttr, count * 3);
    }
  }

  function clear() {
    count = 0;
    geo.instanceCount = 0;
    mesh.visible = false;
  }

  return { mesh, spawn, update, clear };
}

function createRipplePool() {
  const cap = MAX_RIPPLE;
  const age = new Float32Array(cap);
  const life = new Float32Array(cap);
  const px = new Float32Array(cap), py = new Float32Array(cap), pz = new Float32Array(cap);
  const rStart = new Float32Array(cap), rEnd = new Float32Array(cap);
  const cr = new Float32Array(cap), cg = new Float32Array(cap), cb = new Float32Array(cap);
  const aMax = new Float32Array(cap);
  const phase = new Float32Array(cap);
  const thick = new Float32Array(cap);

  const gpuPos = new Float32Array(cap * 3);
  const gpuCol = new Float32Array(cap * 4);
  const gpuRing = new Float32Array(cap * 4);

  const posAttr = new THREE.InstancedBufferAttribute(gpuPos, 3);
  const colAttr = new THREE.InstancedBufferAttribute(gpuCol, 4);
  const ringAttr = new THREE.InstancedBufferAttribute(gpuRing, 4);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  colAttr.setUsage(THREE.DynamicDrawUsage);
  ringAttr.setUsage(THREE.DynamicDrawUsage);

  const geo = makeInstancedQuad(2, 2);
  geo.setAttribute('aPos', posAttr);
  geo.setAttribute('aColor', colAttr);
  geo.setAttribute('aRing', ringAttr);

  const mat = createRippleMaterial();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.visible = false;

  let count = 0;

  function swapRemove(i) {
    const last = --count;
    if (i === last) return;
    age[i] = age[last]; life[i] = life[last];
    px[i] = px[last]; py[i] = py[last]; pz[i] = pz[last];
    rStart[i] = rStart[last]; rEnd[i] = rEnd[last];
    cr[i] = cr[last]; cg[i] = cg[last]; cb[i] = cb[last];
    aMax[i] = aMax[last]; phase[i] = phase[last]; thick[i] = thick[last];
  }

  function spawn(x, y, z, rad0, rad1, lifeSec, r, g, b, alphaVal, thickVal) {
    const i = count < cap ? count++ : Math.floor(Math.random() * cap);
    age[i] = 0; life[i] = lifeSec;
    px[i] = x; py[i] = y; pz[i] = z;
    rStart[i] = rad0; rEnd[i] = rad1;
    cr[i] = r; cg[i] = g; cb[i] = b;
    aMax[i] = alphaVal;
    phase[i] = Math.random() * 6.2831;
    thick[i] = thickVal;
  }

  function update(dt) {
    let i = 0;
    while (i < count) {
      const a = age[i] + dt;
      const lf = life[i];
      if (a >= lf) {
        swapRemove(i);
        continue;
      }
      age[i] = a;
      const u = a / lf;
      const easeOut = 1 - Math.pow(1 - u, 2.4);
      const rad = rStart[i] + (rEnd[i] - rStart[i]) * easeOut;
      const al = aMax[i] * smoothstep01(u / 0.1) * (1 - u) * (1 - u * 0.45);

      const i3 = i * 3;
      const i4 = i * 4;
      gpuPos[i3] = px[i]; gpuPos[i3 + 1] = py[i]; gpuPos[i3 + 2] = pz[i];
      gpuCol[i4] = cr[i]; gpuCol[i4 + 1] = cg[i]; gpuCol[i4 + 2] = cb[i]; gpuCol[i4 + 3] = al;
      gpuRing[i4] = rad;
      gpuRing[i4 + 1] = u;
      gpuRing[i4 + 2] = phase[i];
      gpuRing[i4 + 3] = thick[i] * (1 - u * 0.35);
      i++;
    }

    geo.instanceCount = count;
    mesh.visible = count > 0;
    if (count > 0) {
      setAttrRange(posAttr, count * 3);
      setAttrRange(colAttr, count * 4);
      setAttrRange(ringAttr, count * 4);
    }
  }

  function clear() {
    count = 0;
    geo.instanceCount = 0;
    mesh.visible = false;
  }

  return { mesh, spawn, update, clear };
}

// ======================== 闪电池（1 次绘制调用） ========================

function createLightningPool() {
  const totalVerts = MAX_LIGHTNINGS * BOLT_VERTS;
  const totalIndices = MAX_LIGHTNINGS * BOLT_INDICES;

  const posArr = new Float32Array(totalVerts * 3);
  const tanArr = new Float32Array(totalVerts * 3);
  const sideArr = new Float32Array(totalVerts);
  const paramArr = new Float32Array(totalVerts * 4);
  const idxArr = new Uint16Array(totalIndices);

  // 预填静态拓扑索引与边标志
  const flashCorners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let b = 0; b < MAX_LIGHTNINGS; b++) {
    let vCur = b * BOLT_VERTS;
    let iCur = b * BOLT_INDICES;

    // 主干
    for (let s = 0; s <= BOLT_MAIN_SEGS; s++) {
      sideArr[vCur] = -1;
      sideArr[vCur + 1] = 1;
      vCur += 2;
    }
    const mainBase = b * BOLT_VERTS;
    for (let s = 0; s < BOLT_MAIN_SEGS; s++) {
      const v = mainBase + s * 2;
      idxArr[iCur++] = v; idxArr[iCur++] = v + 1; idxArr[iCur++] = v + 2;
      idxArr[iCur++] = v + 1; idxArr[iCur++] = v + 3; idxArr[iCur++] = v + 2;
    }

    // 分叉
    for (let f = 0; f < BOLT_BRANCHES; f++) {
      const fBase = vCur;
      for (let s = 0; s <= BOLT_BRANCH_SEGS; s++) {
        sideArr[vCur] = -1;
        sideArr[vCur + 1] = 1;
        vCur += 2;
      }
      for (let s = 0; s < BOLT_BRANCH_SEGS; s++) {
        const v = fBase + s * 2;
        idxArr[iCur++] = v; idxArr[iCur++] = v + 1; idxArr[iCur++] = v + 2;
        idxArr[iCur++] = v + 1; idxArr[iCur++] = v + 3; idxArr[iCur++] = v + 2;
      }
    }

    // 首尾两个闪光公告板（不加灯，借 HDR 泛光打出闪光感）
    for (let q = 0; q < 2; q++) {
      const qBase = vCur;
      for (let k = 0; k < 4; k++) {
        const t3 = (qBase + k) * 3;
        tanArr[t3] = flashCorners[k][0];
        tanArr[t3 + 1] = flashCorners[k][1];
        tanArr[t3 + 2] = 0;
        paramArr[(qBase + k) * 4 + 3] = -1;
      }
      idxArr[iCur++] = qBase; idxArr[iCur++] = qBase + 1; idxArr[iCur++] = qBase + 2;
      idxArr[iCur++] = qBase; idxArr[iCur++] = qBase + 2; idxArr[iCur++] = qBase + 3;
      vCur += 4;
    }
  }

  const posAttr = new THREE.BufferAttribute(posArr, 3);
  const tanAttr = new THREE.BufferAttribute(tanArr, 3);
  const sideAttr = new THREE.BufferAttribute(sideArr, 1);
  const paramAttr = new THREE.BufferAttribute(paramArr, 4);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  tanAttr.setUsage(THREE.DynamicDrawUsage);
  paramAttr.setUsage(THREE.DynamicDrawUsage);

  const geo = new THREE.BufferGeometry();
  geo.setIndex(new THREE.BufferAttribute(idxArr, 1));
  geo.setAttribute('position', posAttr);
  geo.setAttribute('aTangent', tanAttr);
  geo.setAttribute('aSide', sideAttr);
  geo.setAttribute('aParams', paramAttr);
  geo.setDrawRange(0, 0);

  const mat = createLightningMaterial();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.visible = false;

  // 预分配每道闪电的状态与路径缓存
  const bolts = [];
  for (let i = 0; i < MAX_LIGHTNINGS; i++) {
    bolts.push({
      active: false,
      age: 0,
      life: 0.34,
      strikes: 3,
      rejittered: 0,
      from: new THREE.Vector3(),
      to: new THREE.Vector3(),
      mainX: new Float32Array(BOLT_MAIN_SEGS + 1),
      mainY: new Float32Array(BOLT_MAIN_SEGS + 1),
      mainZ: new Float32Array(BOLT_MAIN_SEGS + 1),
      brX: new Float32Array(BOLT_BRANCHES * (BOLT_BRANCH_SEGS + 1)),
      brY: new Float32Array(BOLT_BRANCHES * (BOLT_BRANCH_SEGS + 1)),
      brZ: new Float32Array(BOLT_BRANCHES * (BOLT_BRANCH_SEGS + 1)),
      brScale: new Float32Array(BOLT_BRANCHES),
    });
  }

  function buildBoltPath(b) {
    const dx = b.to.x - b.from.x;
    const dy = b.to.y - b.from.y;
    const dz = b.to.z - b.from.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.01) return;

    const invD = 1 / dist;
    const ux = dx * invD, uy = dy * invD, uz = dz * invD;
    let rx, ry, rz;
    if (Math.abs(uy) < 0.94) { rx = -uz; ry = 0; rz = ux; }
    else { rx = 0; ry = uz; rz = -uy; }
    const rl = Math.hypot(rx, ry, rz) || 1;
    rx /= rl; ry /= rl; rz /= rl;
    const bx = uy * rz - uz * ry;
    const by = uz * rx - ux * rz;
    const bz = ux * ry - uy * rx;

    const jitterAmp = Math.min(dist * 0.16, 2.2);
    let offR = 0, offB = 0;
    for (let s = 0; s <= BOLT_MAIN_SEGS; s++) {
      const t = s / BOLT_MAIN_SEGS;
      const env = Math.sin(t * Math.PI);
      if (s === 0 || s === BOLT_MAIN_SEGS) {
        offR = 0; offB = 0;
      } else {
        offR = offR * 0.45 + rand(-1, 1) * jitterAmp * env;
        offB = offB * 0.45 + rand(-1, 1) * jitterAmp * env;
      }
      b.mainX[s] = b.from.x + dx * t + rx * offR + bx * offB;
      b.mainY[s] = b.from.y + dy * t + ry * offR + by * offB;
      b.mainZ[s] = b.from.z + dz * t + rz * offR + bz * offB;
    }

    // 4 条从主干中部劈出的分叉折线
    const brStride = BOLT_BRANCH_SEGS + 1;
    for (let f = 0; f < BOLT_BRANCHES; f++) {
      const startIdx = Math.min(BOLT_MAIN_SEGS - 3, Math.max(2, Math.floor((0.18 + f * 0.18 + rand(-0.04, 0.05)) * BOLT_MAIN_SEGS)));
      const sx = b.mainX[startIdx], sy = b.mainY[startIdx], sz = b.mainZ[startIdx];
      const ang = (f * 1.65 + rand(-0.4, 0.4));
      const sideBias = rand(0.45, 0.92);
      let fdx = ux * 0.72 + (rx * Math.cos(ang) + bx * Math.sin(ang)) * sideBias;
      let fdy = uy * 0.72 + (ry * Math.cos(ang) + by * Math.sin(ang)) * sideBias;
      let fdz = uz * 0.72 + (rz * Math.cos(ang) + bz * Math.sin(ang)) * sideBias;
      const fl = Math.hypot(fdx, fdy, fdz) || 1;
      const brLen = dist * rand(0.18, 0.34);
      fdx = (fdx / fl) * brLen;
      fdy = (fdy / fl) * brLen;
      fdz = (fdz / fl) * brLen;
      const brJit = brLen * 0.22;
      b.brScale[f] = rand(0.48, 0.72);

      const base = f * brStride;
      for (let s = 0; s <= BOLT_BRANCH_SEGS; s++) {
        const t = s / BOLT_BRANCH_SEGS;
        const e = s === 0 ? 0 : Math.sin(t * Math.PI * 0.85);
        const jr = rand(-1, 1) * brJit * e;
        const jb = rand(-1, 1) * brJit * e;
        b.brX[base + s] = sx + fdx * t + rx * jr + bx * jb;
        b.brY[base + s] = sy + fdy * t + ry * jr + by * jb;
        b.brZ[base + s] = sz + fdz * t + rz * jr + bz * jb;
      }
    }
  }

  function writeStrip(xs, ys, zs, offset, countPts, vStart, halfW, hdr) {
    const invN = 1 / Math.max(1, countPts - 1);
    for (let s = 0; s < countPts; s++) {
      const i0 = s > 0 ? s - 1 : 0;
      const i1 = s < countPts - 1 ? s + 1 : countPts - 1;
      let tx = xs[offset + i1] - xs[offset + i0];
      let ty = ys[offset + i1] - ys[offset + i0];
      let tz = zs[offset + i1] - zs[offset + i0];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;

      const u = s * invN;
      const x = xs[offset + s], y = ys[offset + s], z = zs[offset + s];
      const w = halfW * (1 - u * 0.38);
      const v0 = vStart + s * 2;
      const p0 = v0 * 3, p1 = (v0 + 1) * 3;
      const a0 = v0 * 4, a1 = (v0 + 1) * 4;

      posArr[p0] = x; posArr[p0 + 1] = y; posArr[p0 + 2] = z;
      posArr[p1] = x; posArr[p1 + 1] = y; posArr[p1 + 2] = z;
      tanArr[p0] = tx; tanArr[p0 + 1] = ty; tanArr[p0 + 2] = tz;
      tanArr[p1] = tx; tanArr[p1 + 1] = ty; tanArr[p1 + 2] = tz;
      paramArr[a0] = u; paramArr[a0 + 1] = w; paramArr[a0 + 2] = hdr; paramArr[a0 + 3] = 0;
      paramArr[a1] = u; paramArr[a1 + 1] = w; paramArr[a1 + 2] = hdr; paramArr[a1 + 3] = 0;
    }
  }

  function writeFlashQuad(vStart, pt, rad, hdr) {
    for (let k = 0; k < 4; k++) {
      const p3 = (vStart + k) * 3;
      const a4 = (vStart + k) * 4;
      posArr[p3] = pt.x; posArr[p3 + 1] = pt.y; posArr[p3 + 2] = pt.z;
      paramArr[a4] = 0; paramArr[a4 + 1] = rad; paramArr[a4 + 2] = hdr; paramArr[a4 + 3] = -1;
    }
  }

  // 2-3 次快速闪烁包络（峰值 1.0，对应核心 HDR 8.0）
  function evalFlicker(u, strikes) {
    if (u < 0.17) {
      const k = u / 0.17;
      return k < 0.15 ? (k / 0.15) : (1.0 - (k - 0.15) * 0.82);
    }
    if (u < 0.27) return 0.05;
    if (u < 0.47) {
      const k = (u - 0.27) / 0.20;
      return (k < 0.12 ? (k / 0.12) : (1.0 - (k - 0.12) * 0.85)) * 0.94;
    }
    if (strikes <= 2) {
      return Math.max(0, 1.0 - (u - 0.47) / 0.53) * 0.32;
    }
    if (u < 0.59) return 0.04;
    const k = (u - 0.59) / 0.41;
    const peak = k < 0.10 ? (k / 0.10) : Math.pow(Math.max(0, 1.0 - (k - 0.10) / 0.90), 1.8);
    return peak * 0.82;
  }

  function spawn(from, to) {
    let pick = bolts[0];
    for (let i = 0; i < MAX_LIGHTNINGS; i++) {
      if (!bolts[i].active) { pick = bolts[i]; break; }
      if (bolts[i].age > pick.age) pick = bolts[i];
    }
    pick.active = true;
    pick.age = 0;
    pick.life = rand(0.30, 0.38);
    pick.strikes = Math.random() < 0.35 ? 2 : 3;
    pick.rejittered = 0;
    pick.from.copy(from);
    pick.to.copy(to);
    buildBoltPath(pick);
  }

  function update(dt) {
    let activeCount = 0;
    const brStride = BOLT_BRANCH_SEGS + 1;

    for (let i = 0; i < MAX_LIGHTNINGS; i++) {
      const b = bolts[i];
      if (!b.active) continue;
      b.age += dt;
      if (b.age >= b.life) {
        b.active = false;
        continue;
      }

      const u = b.age / b.life;
      // 第 2/3 次重闪瞬间轻微跳变折线，增强高压电击真实感
      if (u >= 0.27 && b.rejittered < 1) {
        b.rejittered = 1;
        buildBoltPath(b);
      } else if (b.strikes >= 3 && u >= 0.59 && b.rejittered < 2) {
        b.rejittered = 2;
        buildBoltPath(b);
      }

      const flk = evalFlicker(u, b.strikes);
      const coreHdr = 8.2 * flk;
      const baseV = activeCount * BOLT_VERTS;

      writeStrip(b.mainX, b.mainY, b.mainZ, 0, BOLT_MAIN_SEGS + 1, baseV, 0.22 * (0.7 + 0.3 * flk), coreHdr);
      let vCursor = baseV + (BOLT_MAIN_SEGS + 1) * 2;

      for (let f = 0; f < BOLT_BRANCHES; f++) {
        writeStrip(
          b.brX, b.brY, b.brZ,
          f * brStride, brStride,
          vCursor,
          0.12 * b.brScale[f],
          coreHdr * b.brScale[f]
        );
        vCursor += brStride * 2;
      }

      writeFlashQuad(vCursor, b.from, 0.9 + 0.7 * flk, 4.2 * flk);
      writeFlashQuad(vCursor + 4, b.to, 1.2 + 1.0 * flk, 6.0 * flk);
      activeCount++;
    }

    mesh.visible = activeCount > 0;
    if (activeCount > 0) {
      geo.setDrawRange(0, activeCount * BOLT_INDICES);
      setAttrRange(posAttr, activeCount * BOLT_VERTS * 3);
      setAttrRange(tanAttr, activeCount * BOLT_VERTS * 3);
      setAttrRange(paramAttr, activeCount * BOLT_VERTS * 4);
    } else {
      geo.setDrawRange(0, 0);
    }
  }

  function clear() {
    for (let i = 0; i < MAX_LIGHTNINGS; i++) bolts[i].active = false;
    mesh.visible = false;
    geo.setDrawRange(0, 0);
  }

  return { mesh, spawn, update, clear };
}

// ======================== 连续特效池：水柱 ========================

function createJetPool(dropPool, softPool, getElapsed) {
  const rings = JET_SEGS + 1;
  const cols = JET_RADIAL + 1;
  const vCount = rings * cols;
  const idxCount = JET_SEGS * JET_RADIAL * 6;

  const sharedIdx = new Uint16Array(idxCount);
  let ptr = 0;
  for (let i = 0; i < JET_SEGS; i++) {
    for (let j = 0; j < JET_RADIAL; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      sharedIdx[ptr++] = a; sharedIdx[ptr++] = b; sharedIdx[ptr++] = d;
      sharedIdx[ptr++] = b; sharedIdx[ptr++] = c; sharedIdx[ptr++] = d;
    }
  }
  const idxAttr = new THREE.BufferAttribute(sharedIdx, 1);

  const cosR = new Float32Array(cols);
  const sinR = new Float32Array(cols);
  for (let j = 0; j < cols; j++) {
    const ang = (j / JET_RADIAL) * Math.PI * 2;
    cosR[j] = j === JET_RADIAL ? 1 : Math.cos(ang);
    sinR[j] = j === JET_RADIAL ? 0 : Math.sin(ang);
  }

  const slots = [];
  let nextSerial = 1;

  for (let s = 0; s < MAX_JETS; s++) {
    const posArr = new Float32Array(vCount * 3);
    const normArr = new Float32Array(vCount * 3);
    const uvArr = new Float32Array(vCount * 2);
    for (let i = 0; i < rings; i++) {
      const v = i / JET_SEGS;
      for (let j = 0; j < cols; j++) {
        const o = (i * cols + j) * 2;
        uvArr[o] = j / JET_RADIAL;
        uvArr[o + 1] = v;
      }
    }

    const posAttr = new THREE.BufferAttribute(posArr, 3);
    const normAttr = new THREE.BufferAttribute(normArr, 3);
    const uvAttr = new THREE.BufferAttribute(uvArr, 2);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    normAttr.setUsage(THREE.DynamicDrawUsage);

    const geo = new THREE.BufferGeometry();
    geo.setIndex(idxAttr);
    geo.setAttribute('position', posAttr);
    geo.setAttribute('normal', normAttr);
    geo.setAttribute('uv', uvAttr);
    geo.setDrawRange(0, 0);

    const mat = createJetMaterial();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    mesh.visible = false;

    slots.push({
      mesh, geo, mat,
      posArr, normArr, posAttr, normAttr,
      spineX: new Float32Array(rings),
      spineY: new Float32Array(rings),
      spineZ: new Float32Array(rings),
      from: new THREE.Vector3(),
      to: new THREE.Vector3(),
      tip: new THREE.Vector3(),
      tipDir: new THREE.Vector3(0, 0, -1),
      power: 0,
      dist: 0,
      sprayAcc: 0,
      mistAcc: 0,
      inUse: false,
      visible: false,
      hasParams: false,
      dirty: false,
      builtOnce: false,
      serial: 0,
    });
  }

  function rebuildSlot(slot, time) {
    const p = clamp01(slot.power);
    slot.mat.uniforms.uTime.value = time;
    slot.mat.uniforms.uPower.value = p;

    const dxFull = slot.to.x - slot.from.x;
    const dyFull = slot.to.y - slot.from.y;
    const dzFull = slot.to.z - slot.from.z;
    const fullDist = Math.hypot(dxFull, dyFull, dzFull);
    slot.dist = fullDist;

    if (fullDist < 0.02 || p <= 0.01) {
      slot.geo.setDrawRange(0, 0);
      return;
    }

    // power 控制射程感（低功率略缩短并更下垂）与粗细
    const reach = p < 0.35 ? (0.28 + (p / 0.35) * 0.62) : (0.90 + ((p - 0.35) / 0.65) * 0.10);
    const dx = dxFull * reach;
    const dy = dyFull * reach;
    const dz = dzFull * reach;
    const dist = fullDist * reach;

    slot.tip.set(slot.from.x + dx, slot.from.y + dy, slot.from.z + dz);

    // 抛物线弧度：喷口微抬，中段拱起，落向末端
    const arch = Math.min(dist * 0.15, 1.35) * (0.45 + 0.55 * p);
    const sx = slot.spineX, sy = slot.spineY, sz = slot.spineZ;
    for (let i = 0; i < rings; i++) {
      const t = i / JET_SEGS;
      sx[i] = slot.from.x + dx * t;
      sy[i] = slot.from.y + dy * t + 4.0 * t * (1.0 - t) * arch;
      sz[i] = slot.from.z + dz * t;
    }

    // 末端切向用于飞沫反弹方向
    let tdx = sx[JET_SEGS] - sx[JET_SEGS - 1];
    let tdy = sy[JET_SEGS] - sy[JET_SEGS - 1];
    let tdz = sz[JET_SEGS] - sz[JET_SEGS - 1];
    const tdl = Math.hypot(tdx, tdy, tdz) || 1;
    slot.tipDir.set(tdx / tdl, tdy / tdl, tdz / tdl);

    // 初始正交参考法线
    const invD = 1 / dist;
    const cdx = dx * invD, cdy = dy * invD, cdz = dz * invD;
    let nx, ny, nz;
    if (Math.abs(cdy) < 0.94) { nx = -cdz; ny = 0; nz = cdx; }
    else { nx = 0; ny = cdz; nz = -cdy; }
    const nl0 = Math.hypot(nx, ny, nz) || 1;
    nx /= nl0; ny /= nl0; nz /= nl0;

    const rBase = 0.032 + 0.044 * p;
    const posArr = slot.posArr;
    const normArr = slot.normArr;

    // 平行传输标架扫掠水柱管壁（沿程自然变粗 + 动态脉动）
    for (let i = 0; i < rings; i++) {
      const i0 = i > 0 ? i - 1 : 0;
      const i1 = i < JET_SEGS ? i + 1 : JET_SEGS;
      let tx = sx[i1] - sx[i0];
      let ty = sy[i1] - sy[i0];
      let tz = sz[i1] - sz[i0];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;

      const dotTN = tx * nx + ty * ny + tz * nz;
      nx -= tx * dotTN; ny -= ty * dotTN; nz -= tz * dotTN;
      const nl = Math.hypot(nx, ny, nz);
      if (nl > 0.0001) { nx /= nl; ny /= nl; nz /= nl; }
      else { nx = 1; ny = 0; nz = 0; }

      const bx = ty * nz - tz * ny;
      const by = tz * nx - tx * nz;
      const bz = tx * ny - ty * nx;

      const t = i / JET_SEGS;
      const pulse = 1.0 + 0.075 * Math.sin(t * 15.0 - time * 22.0);
      const rad = rBase * (1.0 + t * (1.45 + 0.95 * p)) * pulse;
      const cx = sx[i], cy = sy[i], cz = sz[i];

      for (let j = 0; j < cols; j++) {
        const c = cosR[j], sn = sinR[j];
        const vxN = nx * c + bx * sn;
        const vyN = ny * c + by * sn;
        const vzN = nz * c + bz * sn;
        const o3 = (i * cols + j) * 3;
        posArr[o3] = cx + vxN * rad;
        posArr[o3 + 1] = cy + vyN * rad;
        posArr[o3 + 2] = cz + vzN * rad;
        normArr[o3] = vxN;
        normArr[o3 + 1] = vyN;
        normArr[o3 + 2] = vzN;
      }
    }

    slot.geo.setDrawRange(0, idxCount);
    slot.posAttr.needsUpdate = true;
    slot.normAttr.needsUpdate = true;
    slot.dirty = false;
    slot.builtOnce = true;
  }

  function acquire() {
    let pick = null;
    for (let i = 0; i < slots.length; i++) {
      if (!slots[i].inUse) { pick = slots[i]; break; }
    }
    if (!pick) {
      pick = slots[0];
      for (let i = 1; i < slots.length; i++) {
        if (slots[i].serial < pick.serial) pick = slots[i];
      }
    }
    pick.inUse = true;
    pick.visible = false;
    pick.hasParams = false;
    pick.dirty = false;
    pick.builtOnce = false;
    pick.power = 0;
    pick.sprayAcc = 0;
    pick.mistAcc = 0;
    pick.mesh.visible = false;
    pick.geo.setDrawRange(0, 0);
    pick.mat.uniforms.uPower.value = 0;
    const mySerial = ++nextSerial;
    pick.serial = mySerial;

    return {
      set(from, to, power = 1) {
        if (pick.serial !== mySerial) return;
        readVec3(from, pick.from);
        readVec3(to, pick.to);
        pick.power = clamp01(power);
        pick.hasParams = true;
        pick.dirty = true;
        if (pick.visible && !pick.builtOnce) {
          rebuildSlot(pick, getElapsed());
        }
      },
      get visible() {
        return pick.serial === mySerial ? pick.visible : false;
      },
      set visible(v) {
        if (pick.serial !== mySerial) return;
        const show = !!v;
        pick.visible = show;
        pick.mesh.visible = show;
        if (!show) {
          pick.builtOnce = false;
          pick.mat.uniforms.uPower.value = 0;
        } else if (pick.hasParams && pick.dirty) {
          rebuildSlot(pick, getElapsed());
        }
      },
      dispose() {
        if (pick.serial !== mySerial) return;
        pick.serial = ++nextSerial;
        pick.inUse = false;
        pick.visible = false;
        pick.hasParams = false;
        pick.mesh.visible = false;
        pick.geo.setDrawRange(0, 0);
        pick.mat.uniforms.uPower.value = 0;
      },
    };
  }

  function update(dt, time) {
    for (let s = 0; s < slots.length; s++) {
      const slot = slots[s];
      if (!slot.inUse || !slot.visible || !slot.hasParams) continue;

      rebuildSlot(slot, time);
      const p = slot.power;
      if (p <= 0.04 || slot.dist < 0.08) continue;

      // 末端持续飞沫水滴
      slot.sprayAcc += dt * (28 + 42 * p);
      let emitDrops = Math.min(5, Math.floor(slot.sprayAcc));
      slot.sprayAcc -= emitDrops;
      const tip = slot.tip;
      const td = slot.tipDir;
      for (let k = 0; k < emitDrops; k++) {
        const ang = Math.random() * 6.2831;
        const spread = rand(0.9, 3.2) * (0.6 + 0.5 * p);
        const back = rand(0.6, 2.2) * (0.5 + 0.6 * p);
        dropPool.spawn(
          tip.x + rand(-0.08, 0.08),
          tip.y + rand(-0.08, 0.08),
          tip.z + rand(-0.08, 0.08),
          -td.x * back + Math.cos(ang) * spread,
          -td.y * back * 0.5 + rand(1.4, 4.0) * (0.55 + 0.5 * p),
          -td.z * back + Math.sin(ang) * spread,
          -16.5,
          rand(0.24, 0.46), 1.4,
          0, 0,
          rand(0.032, 0.056), rand(0.042, 0.068), 0.014, 0.25,
          rand(0.72, 0.96), 0.06, 0.45,
          0.86, 0.96, 1.08,
          0.65, 0.85, 0.98,
          k % 2 === 0 ? TILE_DROP_STREAK : TILE_DROP,
          k % 2 === 0 ? rand(2.2, 3.8) : 0
        );
      }

      // 末端柔和飞沫水雾
      slot.mistAcc += dt * (11 + 14 * p);
      let emitMist = Math.min(2, Math.floor(slot.mistAcc));
      slot.mistAcc -= emitMist;
      for (let k = 0; k < emitMist; k++) {
        const ang = Math.random() * 6.2831;
        softPool.spawn(
          tip.x + rand(-0.1, 0.1),
          tip.y + rand(-0.08, 0.1),
          tip.z + rand(-0.1, 0.1),
          Math.cos(ang) * rand(0.5, 1.5),
          rand(0.4, 1.4),
          Math.sin(ang) * rand(0.5, 1.5),
          0, -0.8, 0,
          rand(0.28, 0.52), 3.6, 1.1,
          rand(0, 6.28), rand(-2.2, 2.2),
          0.14 * (0.6 + 0.5 * p), 0.36 * (0.6 + 0.6 * p), 0.52 * (0.6 + 0.6 * p), 0.4, 1.0,
          rand(0.22, 0.38) * (0.5 + 0.5 * p), 0.1, 0.35,
          0.88, 0.95, 1.02,
          0.76, 0.86, 0.94,
          TILE_SPRAY
        );
      }
    }
  }

  function clear() {
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      s.serial = ++nextSerial;
      s.inUse = false;
      s.visible = false;
      s.hasParams = false;
      s.builtOnce = false;
      s.mesh.visible = false;
      s.geo.setDrawRange(0, 0);
      s.mat.uniforms.uPower.value = 0;
    }
  }

  return { slots, acquire, update, clear };
}

// ======================== 连续特效池：风流 ========================

function createGustPool(tumblePool, getElapsed) {
  const ptsPerRibbon = GUST_SEGS + 1;
  const vertsPerRibbon = ptsPerRibbon * 2;
  const totalVerts = GUST_RIBBONS * vertsPerRibbon;
  const totalIndices = GUST_RIBBONS * GUST_SEGS * 6;

  // 所有 gust 槽位共用一份静态流线带拓扑几何，动画全在顶点着色器完成
  const posArr = new Float32Array(totalVerts * 3);
  const sideArr = new Float32Array(totalVerts);
  const ribArr = new Float32Array(totalVerts * 4);
  const waveArr = new Float32Array(totalVerts * 4);
  const idxArr = new Uint16Array(totalIndices);

  let iPtr = 0;
  for (let r = 0; r < GUST_RIBBONS; r++) {
    const baseV = r * vertsPerRibbon;
    const segLen = rand(0.26, 0.46);
    const phase = (r / GUST_RIBBONS + rand(-0.04, 0.04) + 1) % 1;
    const halfW = rand(0.032, 0.072);
    const baseR = rand(0.22, 1.05);
    const baseAng = (r / GUST_RIBBONS) * Math.PI * 2 + rand(-0.3, 0.3);
    const curlAmp = rand(0.14, 0.38);
    const speed = rand(1.15, 1.95);

    for (let s = 0; s < ptsPerRibbon; s++) {
      const u = s / GUST_SEGS;
      const v0 = baseV + s * 2;
      const v1 = v0 + 1;
      sideArr[v0] = -1;
      sideArr[v1] = 1;
      const r0 = v0 * 4, r1 = v1 * 4;
      ribArr[r0] = u; ribArr[r0 + 1] = segLen; ribArr[r0 + 2] = phase; ribArr[r0 + 3] = halfW;
      ribArr[r1] = u; ribArr[r1 + 1] = segLen; ribArr[r1 + 2] = phase; ribArr[r1 + 3] = halfW;
      waveArr[r0] = baseR; waveArr[r0 + 1] = baseAng; waveArr[r0 + 2] = curlAmp; waveArr[r0 + 3] = speed;
      waveArr[r1] = baseR; waveArr[r1 + 1] = baseAng; waveArr[r1 + 2] = curlAmp; waveArr[r1 + 3] = speed;
    }
    for (let s = 0; s < GUST_SEGS; s++) {
      const v = baseV + s * 2;
      idxArr[iPtr++] = v; idxArr[iPtr++] = v + 1; idxArr[iPtr++] = v + 2;
      idxArr[iPtr++] = v + 1; idxArr[iPtr++] = v + 3; idxArr[iPtr++] = v + 2;
    }
  }

  const sharedGeo = new THREE.BufferGeometry();
  sharedGeo.setIndex(new THREE.BufferAttribute(idxArr, 1));
  sharedGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  sharedGeo.setAttribute('aSide', new THREE.BufferAttribute(sideArr, 1));
  sharedGeo.setAttribute('aRibbon', new THREE.BufferAttribute(ribArr, 4));
  sharedGeo.setAttribute('aWave', new THREE.BufferAttribute(waveArr, 4));
  sharedGeo.userData.shared = true;

  const slots = [];
  let nextSerial = 1;

  for (let s = 0; s < MAX_GUSTS; s++) {
    const mat = createGustMaterial();
    const mesh = new THREE.Mesh(sharedGeo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    mesh.visible = false;

    slots.push({
      mesh, mat,
      from: new THREE.Vector3(),
      dir: new THREE.Vector3(0, 0, -1),
      right: new THREE.Vector3(1, 0, 0),
      up: new THREE.Vector3(0, 1, 0),
      length: 8,
      power: 0,
      debrisAcc: 0,
      inUse: false,
      visible: false,
      hasParams: false,
      dirty: false,
      serial: 0,
    });
  }

  function syncUniforms(slot, time) {
    const u = slot.mat.uniforms;
    u.uTime.value = time;
    u.uOrigin.value.copy(slot.from);
    u.uDir.value.copy(slot.dir);
    u.uRight.value.copy(slot.right);
    u.uUp.value.copy(slot.up);
    u.uLength.value = slot.length;
    u.uPower.value = slot.power;
    slot.dirty = false;
  }

  function buildBasis(slot) {
    const d = slot.dir;
    const len = d.length();
    if (len > 0.0001) d.divideScalar(len);
    else d.set(0, 0, -1);

    if (Math.abs(d.y) < 0.94) slot.right.set(-d.z, 0, d.x).normalize();
    else slot.right.set(0, d.z, -d.y).normalize();
    slot.up.crossVectors(d, slot.right).normalize();
  }

  function acquire() {
    let pick = null;
    for (let i = 0; i < slots.length; i++) {
      if (!slots[i].inUse) { pick = slots[i]; break; }
    }
    if (!pick) {
      pick = slots[0];
      for (let i = 1; i < slots.length; i++) {
        if (slots[i].serial < pick.serial) pick = slots[i];
      }
    }
    pick.inUse = true;
    pick.visible = false;
    pick.hasParams = false;
    pick.dirty = false;
    pick.power = 0;
    pick.debrisAcc = 0;
    pick.mesh.visible = false;
    pick.mat.uniforms.uPower.value = 0;
    const mySerial = ++nextSerial;
    pick.serial = mySerial;

    return {
      set(from, dir, length = 8, power = 1) {
        if (pick.serial !== mySerial) return;
        readVec3(from, pick.from);
        readVec3(dir, pick.dir, 0, 0, -1);
        buildBasis(pick);
        pick.length = Math.max(0.2, length ?? 8);
        pick.power = Math.max(0, power ?? 1);
        pick.hasParams = true;
        pick.dirty = true;
        if (pick.visible) syncUniforms(pick, getElapsed());
      },
      get visible() {
        return pick.serial === mySerial ? pick.visible : false;
      },
      set visible(v) {
        if (pick.serial !== mySerial) return;
        const show = !!v;
        pick.visible = show;
        pick.mesh.visible = show;
        if (!show) {
          pick.mat.uniforms.uPower.value = 0;
        } else if (pick.hasParams && pick.dirty) {
          syncUniforms(pick, getElapsed());
        }
      },
      dispose() {
        if (pick.serial !== mySerial) return;
        pick.serial = ++nextSerial;
        pick.inUse = false;
        pick.visible = false;
        pick.hasParams = false;
        pick.mesh.visible = false;
        pick.mat.uniforms.uPower.value = 0;
      },
    };
  }

  function update(dt, time) {
    for (let s = 0; s < slots.length; s++) {
      const slot = slots[s];
      if (!slot.inUse || !slot.visible || !slot.hasParams) continue;

      syncUniforms(slot, time);
      const p = slot.power;
      if (p <= 0.05 || slot.length < 0.5) continue;

      // 夹杂几片被风卷走的叶子和纸屑
      slot.debrisAcc += dt * (3.2 + 4.8 * Math.min(1.5, p));
      let emit = Math.min(2, Math.floor(slot.debrisAcc));
      slot.debrisAcc -= emit;
      for (let k = 0; k < emit; k++) {
        const isLeaf = Math.random() < 0.62;
        const rOff = rand(0.15, 0.95);
        const ang = Math.random() * 6.2831;
        const fwdOff = rand(0, slot.length * 0.2);
        const rx = slot.right.x * Math.cos(ang) * rOff + slot.up.x * Math.sin(ang) * rOff;
        const ry = slot.right.y * Math.cos(ang) * rOff + slot.up.y * Math.sin(ang) * rOff;
        const rz = slot.right.z * Math.cos(ang) * rOff + slot.up.z * Math.sin(ang) * rOff;

        const life = rand(0.55, 0.95);
        const spd = (slot.length / life) * rand(0.72, 1.05) * (0.7 + 0.35 * Math.min(1.4, p));

        if (isLeaf) {
          const ci = Math.floor(Math.random() * LEAF_FRONT.length);
          _c0.setHex(LEAF_FRONT[ci]);
          _c1.setHex(LEAF_BACK[ci]);
        } else {
          const ci = Math.floor(Math.random() * PAPER_FRONT.length);
          _c0.setHex(PAPER_FRONT[ci]);
          _c1.setHex(PAPER_BACK[ci]);
        }

        tumblePool.spawn(
          slot.from.x + slot.dir.x * fwdOff + rx,
          slot.from.y + slot.dir.y * fwdOff + ry,
          slot.from.z + slot.dir.z * fwdOff + rz,
          slot.dir.x * spd + rand(-0.6, 0.6),
          slot.dir.y * spd + rand(-0.4, 0.7),
          slot.dir.z * spd + rand(-0.6, 0.6),
          life, -1.2, 0.65, 2.8, 1.4,
          rand(0, 6.28), rand(0, 6.28), rand(0, 6.28),
          rand(-10, 10), rand(-12, 12), rand(-10, 10),
          isLeaf ? rand(0.14, 0.22) : rand(0.10, 0.16),
          isLeaf ? rand(0.20, 0.30) : rand(0.08, 0.13),
          rand(0.12, 0.26),
          _c0.r, _c0.g, _c0.b,
          _c1.r, _c1.g, _c1.b,
          isLeaf ? TUMBLE_LEAF : TUMBLE_PAPER
        );
      }
    }
  }

  function clear() {
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      s.serial = ++nextSerial;
      s.inUse = false;
      s.visible = false;
      s.hasParams = false;
      s.mesh.visible = false;
      s.mat.uniforms.uPower.value = 0;
    }
  }

  return { slots, acquire, update, clear };
}

// ======================== 连续特效池：体积光锥 ========================

function createLightConePool(getElapsed) {
  // 共享单位圆锥侧壁几何（顶点在原点，轴沿 +Z 延伸 0..1，末端半径 1）
  const coneGeo = new THREE.CylinderGeometry(0.04, 1.0, 1.0, 32, 6, true);
  // CylinderGeometry 默认轴沿 Y，y=+0.5 为顶圆(r=0.04)，y=-0.5 为底圆(r=1.0)
  // 翻转使顶点在 z=0，底圆在 z=1，且 uv.y 从 0(顶点) 到 1(远端)
  coneGeo.rotateX(-Math.PI / 2);
  coneGeo.translate(0, 0, 0.5);
  const uv = coneGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setY(i, 1.0 - uv.getY(i));
  }
  uv.needsUpdate = true;
  coneGeo.userData.shared = true;

  // 共享光锥浮尘实例几何（42 颗，全 GPU 驱动）
  const motesGeo = makeInstancedQuad(1, 1);
  const seedArr = new Float32Array(CONE_MOTES * 4);
  for (let i = 0; i < CONE_MOTES; i++) {
    const o = i * 4;
    seedArr[o] = 0.08 + (i / CONE_MOTES) * 0.84 + rand(-0.02, 0.02);
    seedArr[o + 1] = Math.sqrt(Math.random()) * 0.86;
    seedArr[o + 2] = Math.random() * Math.PI * 2;
    seedArr[o + 3] = Math.random() * 100.0;
  }
  motesGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seedArr, 4));
  motesGeo.instanceCount = CONE_MOTES;

  const slots = [];
  let nextSerial = 1;

  for (let s = 0; s < MAX_LIGHT_CONES; s++) {
    const group = new THREE.Group();
    group.visible = false;

    const coneMat = createLightConeMaterial();
    const coneMesh = new THREE.Mesh(coneGeo, coneMat);
    coneMesh.frustumCulled = false;
    coneMesh.renderOrder = 3;

    const motesMat = createConeMotesMaterial();
    const motesMesh = new THREE.Mesh(motesGeo, motesMat);
    motesMesh.frustumCulled = false;
    motesMesh.renderOrder = 4;

    group.add(coneMesh, motesMesh);

    slots.push({
      group, coneMesh, coneMat, motesMesh, motesMat,
      from: new THREE.Vector3(),
      dir: new THREE.Vector3(0, 0, -1),
      length: 12,
      angle: 0.45,
      power: 0,
      inUse: false,
      visible: false,
      hasParams: false,
      dirty: false,
      serial: 0,
    });
  }

  function syncSlot(slot, time) {
    const len = Math.max(0.2, slot.length);
    const ang = Math.min(1.25, Math.max(0.05, slot.angle));
    const rad = Math.tan(ang) * len;

    _v2.copy(slot.dir);
    const dl = _v2.length();
    if (dl > 0.0001) _v2.divideScalar(dl);
    else _v2.set(0, 0, -1);

    slot.group.position.copy(slot.from);
    if (_v2.z < -0.9999) {
      slot.group.quaternion.set(0, 1, 0, 0);
    } else {
      _q0.setFromUnitVectors(_zAxis, _v2);
      slot.group.quaternion.copy(_q0);
    }
    slot.coneMesh.scale.set(rad, rad, len);

    slot.coneMat.uniforms.uTime.value = time;
    slot.coneMat.uniforms.uPower.value = slot.power;
    slot.motesMat.uniforms.uTime.value = time;
    slot.motesMat.uniforms.uLength.value = len;
    slot.motesMat.uniforms.uRadius.value = rad;
    slot.motesMat.uniforms.uPower.value = slot.power;
    slot.dirty = false;
  }

  function acquire() {
    let pick = null;
    for (let i = 0; i < slots.length; i++) {
      if (!slots[i].inUse) { pick = slots[i]; break; }
    }
    if (!pick) {
      pick = slots[0];
      for (let i = 1; i < slots.length; i++) {
        if (slots[i].serial < pick.serial) pick = slots[i];
      }
    }
    pick.inUse = true;
    pick.visible = false;
    pick.hasParams = false;
    pick.dirty = false;
    pick.power = 0;
    pick.group.visible = false;
    pick.coneMat.uniforms.uPower.value = 0;
    pick.motesMat.uniforms.uPower.value = 0;
    const mySerial = ++nextSerial;
    pick.serial = mySerial;

    return {
      set(from, dir, length = 12, angle = 0.45, power = 1) {
        if (pick.serial !== mySerial) return;
        readVec3(from, pick.from);
        readVec3(dir, pick.dir, 0, 0, -1);
        pick.length = Math.max(0.2, length ?? 12);
        pick.angle = angle ?? 0.45;
        pick.power = Math.max(0, power ?? 1);
        pick.hasParams = true;
        pick.dirty = true;
        if (pick.visible) syncSlot(pick, getElapsed());
      },
      get visible() {
        return pick.serial === mySerial ? pick.visible : false;
      },
      set visible(v) {
        if (pick.serial !== mySerial) return;
        const show = !!v;
        pick.visible = show;
        pick.group.visible = show;
        if (!show) {
          pick.coneMat.uniforms.uPower.value = 0;
          pick.motesMat.uniforms.uPower.value = 0;
        } else if (pick.hasParams && pick.dirty) {
          syncSlot(pick, getElapsed());
        }
      },
      dispose() {
        if (pick.serial !== mySerial) return;
        pick.serial = ++nextSerial;
        pick.inUse = false;
        pick.visible = false;
        pick.hasParams = false;
        pick.group.visible = false;
        pick.coneMat.uniforms.uPower.value = 0;
        pick.motesMat.uniforms.uPower.value = 0;
      },
    };
  }

  function update(time) {
    for (let s = 0; s < slots.length; s++) {
      const slot = slots[s];
      if (!slot.inUse || !slot.visible || !slot.hasParams) continue;
      if (slot.dirty) {
        syncSlot(slot, time);
      } else {
        slot.coneMat.uniforms.uTime.value = time;
        slot.motesMat.uniforms.uTime.value = time;
      }
    }
  }

  function clear() {
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      s.serial = ++nextSerial;
      s.inUse = false;
      s.visible = false;
      s.hasParams = false;
      s.group.visible = false;
      s.coneMat.uniforms.uPower.value = 0;
      s.motesMat.uniforms.uPower.value = 0;
    }
  }

  return { slots, acquire, update, clear };
}

// ======================== 雨丝系统（最多 1400 根，GPU 循环） ========================

function createRainSystem() {
  const geo = makeInstancedQuad(1, 1);
  const seedArr = new Float32Array(MAX_RAIN * 4);
  const metaArr = new Float32Array(MAX_RAIN * 3);

  for (let i = 0; i < MAX_RAIN; i++) {
    const o4 = i * 4;
    const o3 = i * 3;
    seedArr[o4] = Math.random();
    seedArr[o4 + 1] = Math.random();
    seedArr[o4 + 2] = Math.random();
    seedArr[o4 + 3] = rand(0.84, 1.22);
    metaArr[o3] = rand(0.65, 1.25);     // 雨丝长度
    metaArr[o3 + 1] = rand(0.018, 0.030); // 雨丝细度
    metaArr[o3 + 2] = rand(0.85, 1.32); // 亮度差异
  }

  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seedArr, 4));
  geo.setAttribute('aMeta', new THREE.InstancedBufferAttribute(metaArr, 3));
  geo.instanceCount = 0;

  const mat = createRainMaterial();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.visible = false;

  const drift = new THREE.Vector3();
  const boxSize = new THREE.Vector3(36, 22, 36);
  let activeHandle = null;
  let nextSerial = 1;

  function start(opts = {}) {
    const mySerial = ++nextSerial;
    const centerVal = opts.center?.isVector3
      ? opts.center
      : readVec3(opts.center, new THREE.Vector3(0, 8, 0));

    if (typeof opts.size === 'number') {
      boxSize.set(opts.size, opts.size, opts.size);
    } else {
      readVec3(opts.size, boxSize, 36, 22, 36);
    }
    boxSize.x = Math.max(2, boxSize.x);
    boxSize.y = Math.max(2, boxSize.y);
    boxSize.z = Math.max(2, boxSize.z);

    const windVal = opts.wind != null ? opts.wind : [0, 0];

    const handle = {
      center: centerVal,
      amount: opts.amount ?? 1,
      wind: windVal,
      stop() {
        if (activeHandle && activeHandle._serial === mySerial) {
          activeHandle = null;
          geo.instanceCount = 0;
          mesh.visible = false;
        }
      },
      _serial: mySerial,
    };

    activeHandle = handle;
    mat.uniforms.uSize.value.copy(boxSize);
    update(0);
    return handle;
  }

  function update(dt) {
    const h = activeHandle;
    if (!h) {
      mesh.visible = false;
      return;
    }

    const amt = clamp01(h.amount ?? 0);
    const cnt = Math.round(amt * MAX_RAIN);
    if (cnt <= 0) {
      geo.instanceCount = 0;
      mesh.visible = false;
      return;
    }

    readVec3(h.center, _v0, 0, 8, 0);
    readWind2(h.wind, _wind2);

    const fallSpeed = -24.5;
    if (dt > 0) {
      drift.x += _wind2.x * dt;
      drift.y += fallSpeed * dt;
      drift.z += _wind2.y * dt;
    }

    const u = mat.uniforms;
    u.uCenter.value.copy(_v0);
    u.uDrift.value.copy(drift);
    u.uVel.value.set(_wind2.x, fallSpeed, _wind2.y);
    u.uOpacity.value = 0.45 + 0.34 * amt;

    geo.instanceCount = cnt;
    mesh.visible = true;
  }

  function clear() {
    activeHandle = null;
    drift.set(0, 0, 0);
    geo.instanceCount = 0;
    mesh.visible = false;
  }

  return { mesh, start, update, clear };
}

// ======================== 主扩展入口 extendFx ========================

export function extendFx(fx, getScene) {
  let currentScene = typeof getScene === 'function' ? getScene() : null;
  let elapsed = 0;

  // 共享程序化纹理
  const softAtlas = makeSoftAtlas();
  const dropAtlas = makeDropAtlas();

  // 池化渲染节点统一挂在 fx2Root 下
  const fx2Root = new THREE.Group();
  fx2Root.name = 'fx2_pooled_root';

  const ripplePool = createRipplePool();
  const softPool = createSoftPool(softAtlas);
  const dropPool = createDropPool(dropAtlas, (x, y, z) => {
    // 抛物线水滴落回水面时触发柔和微涟漪
    ripplePool.spawn(
      x, y + 0.022, z,
      0.05, rand(0.28, 0.54),
      rand(0.36, 0.56),
      1.15, 1.38, 1.56,
      0.58, 0.14
    );
  });
  const getElapsed = () => elapsed;
  const tumblePool = createTumblePool();
  const lightningPool = createLightningPool();
  const jetPool = createJetPool(dropPool, softPool, getElapsed);
  const gustPool = createGustPool(tumblePool, getElapsed);
  const lightConePool = createLightConePool(getElapsed);
  const rainSystem = createRainSystem();

  fx2Root.add(
    softPool.mesh,
    dropPool.mesh,
    tumblePool.mesh,
    ripplePool.mesh,
    lightningPool.mesh,
    rainSystem.mesh
  );
  for (let i = 0; i < jetPool.slots.length; i++) fx2Root.add(jetPool.slots[i].mesh);
  for (let i = 0; i < gustPool.slots.length; i++) fx2Root.add(gustPool.slots[i].mesh);
  for (let i = 0; i < lightConePool.slots.length; i++) fx2Root.add(lightConePool.slots[i].group);

  markAllShared(fx2Root);
  if (currentScene) currentScene.add(fx2Root);

  // ---------------- 对外新特效方法 ----------------

  // 1. 水花：水冠 + 水滴抛物线 + 落水小涟漪
  function splash(pos, strength = 0.6) {
    readVec3(pos, _v0);
    const s = Math.max(0.12, Math.min(1.25, strength ?? 0.6));
    const scale = 0.62 + s * 0.68;
    const waterY = _v0.y;

    // 落水主涟漪 + 次级内波环
    ripplePool.spawn(
      _v0.x, waterY + 0.025, _v0.z,
      0.16 * scale, 0.85 + s * 1.35,
      0.58 + s * 0.25,
      1.28, 1.48, 1.68,
      0.78, 0.11
    );
    if (s > 0.35) {
      ripplePool.spawn(
        _v0.x, waterY + 0.027, _v0.z,
        0.08 * scale, 0.55 + s * 0.9,
        0.68 + s * 0.25,
        1.15, 1.38, 1.58,
        0.55, 0.14
      );
    }

    // 环形升起的水冠浪花片
    const crownN = 6 + Math.round(s * 5);
    for (let i = 0; i < crownN; i++) {
      const ang = (i / crownN) * Math.PI * 2 + rand(-0.22, 0.22);
      const rOff = rand(0.08, 0.22) * scale;
      const outSpd = rand(0.8, 2.0) * scale;
      softPool.spawn(
        _v0.x + Math.cos(ang) * rOff,
        waterY + 0.10 * scale,
        _v0.z + Math.sin(ang) * rOff,
        Math.cos(ang) * outSpd,
        rand(2.3, 4.4) * scale,
        Math.sin(ang) * outSpd,
        0, -13.5, 0,
        rand(0.24, 0.38), 2.2, 0.4,
        rand(-0.28, 0.28), rand(-0.6, 0.6),
        0.24 * scale, 0.54 * scale, 0.66 * scale, 0.42, rand(1.15, 1.45),
        rand(0.56, 0.78), 0.08, 0.42,
        1.08, 1.20, 1.30,
        0.82, 0.96, 1.08,
        TILE_CROWN
      );
    }

    // 中央喷起的水雾细沫
    const mistN = 3 + Math.round(s * 4);
    for (let i = 0; i < mistN; i++) {
      const ang = Math.random() * 6.2831;
      const spd = rand(0.5, 1.8) * scale;
      softPool.spawn(
        _v0.x + Math.cos(ang) * 0.1,
        waterY + 0.14,
        _v0.z + Math.sin(ang) * 0.1,
        Math.cos(ang) * spd, rand(1.5, 3.2) * scale, Math.sin(ang) * spd,
        0, -3.5, 0,
        rand(0.32, 0.56), 2.8, 0.9,
        rand(0, 6.28), rand(-1.8, 1.8),
        0.18 * scale, 0.48 * scale, 0.70 * scale, 0.45, 1.0,
        rand(0.28, 0.46), 0.1, 0.38,
        0.94, 1.04, 1.12,
        0.78, 0.90, 1.00,
        TILE_SPRAY
      );
    }

    // 抛物线飞溅水滴（部分落回水面时自动触发小涟漪）
    const dropN = 12 + Math.round(s * 26);
    const rippleCap = Math.min(8, 3 + Math.round(s * 5));
    for (let i = 0; i < dropN; i++) {
      const ang = Math.random() * 6.2831;
      const rSpd = rand(0.9, 3.6) * scale;
      const vUp = rand(2.8, 6.8) * scale;
      const isStreak = i % 2 === 0;
      const makeLandingRipple = i < rippleCap;

      dropPool.spawn(
        _v0.x + Math.cos(ang) * rand(0.05, 0.22) * scale,
        waterY + rand(0.08, 0.24) * scale,
        _v0.z + Math.sin(ang) * rand(0.05, 0.22) * scale,
        Math.cos(ang) * rSpd, vUp, Math.sin(ang) * rSpd,
        -18.0,
        rand(0.42, 0.85), 0.65,
        0, 0,
        rand(0.04, 0.07) * scale, rand(0.05, 0.085) * scale, 0.018, 0.2,
        rand(0.76, 0.96), 0.05, 0.65,
        1.05, 1.18, 1.32,
        0.78, 0.94, 1.08,
        isStreak ? TILE_DROP_STREAK : TILE_DROP,
        isStreak ? rand(2.1, 3.6) : 0,
        makeLandingRipple ? waterY : NaN
      );
    }
  }

  // 2. 贴水面涟漪环
  function ripple(pos, radius = 1.6) {
    readVec3(pos, _v0);
    const rad = Math.max(0.25, radius ?? 1.6);
    const life = 0.62 + Math.min(0.65, rad * 0.16);
    ripplePool.spawn(
      _v0.x, _v0.y + 0.025, _v0.z,
      rad * 0.14, rad,
      life,
      1.22, 1.44, 1.64,
      0.74, 0.095
    );
    ripplePool.spawn(
      _v0.x, _v0.y + 0.027, _v0.z,
      rad * 0.07, rad * 0.72,
      life * 1.14,
      1.08, 1.30, 1.50,
      0.46, 0.13
    );
  }

  // 3. 泡泡破裂：薄膜碎成彩虹色细丝和小水珠
  function bubblePop(pos, radius = 0.6) {
    readVec3(pos, _v0);
    const r = Math.max(0.15, radius ?? 0.6);

    // 瞬时柔和膜爆微光雾
    softPool.spawn(
      _v0.x, _v0.y, _v0.z, 0, 0.15, 0, 0, 0, 0,
      0.14, 2.0, 0, rand(0, 6.28), 0,
      r * 1.4, r * 2.1, r * 2.4, 0.35, 1.0,
      0.34, 0.08, 0.25,
      1.15, 1.22, 1.38,
      0.85, 1.10, 1.30,
      TILE_SPRAY
    );

    // 沿球壳裂开的彩虹色薄膜细丝
    const filmN = Math.min(34, 14 + Math.round(r * 14));
    for (let i = 0; i < filmN; i++) {
      const u = Math.random() * 2 - 1;
      const phi = Math.random() * 6.2831;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      const nx = s * Math.cos(phi);
      const ny = u;
      const nz = s * Math.sin(phi);

      // 沿球面切向弹裂 + 轻微向外散开
      const tx = -Math.sin(phi);
      const tz = Math.cos(phi);
      const outSpd = rand(1.1, 3.0) * (0.7 + r * 0.45);
      const tanSpd = rand(-2.2, 2.2);

      const ci = i % IRID_A.length;
      _c0.setHex(IRID_A[ci]);
      _c1.setHex(IRID_B[ci]);
      const lum = rand(1.35, 1.85);

      dropPool.spawn(
        _v0.x + nx * r * 0.95,
        _v0.y + ny * r * 0.95,
        _v0.z + nz * r * 0.95,
        nx * outSpd + tx * tanSpd,
        ny * outSpd + rand(-0.5, 0.9),
        nz * outSpd + tz * tanSpd,
        -4.2,
        rand(0.20, 0.42), 4.6,
        rand(0, 6.28), rand(-8, 8),
        rand(0.07, 0.13) * (0.7 + r * 0.4),
        rand(0.08, 0.15) * (0.7 + r * 0.4),
        0.015, 0.22,
        rand(0.82, 1.0), 0.05, 0.4,
        _c0.r * lum, _c0.g * lum, _c0.b * lum,
        _c1.r * lum, _c1.g * lum, _c1.b * lum,
        TILE_FILM,
        -rand(2.4, 4.4) // 负拉伸触发着色器虹彩色移 + 沿速度拉长
      );
    }

    // 壳体雾化散出的晶亮小水珠
    const beadN = Math.min(42, 16 + Math.round(r * 18));
    for (let i = 0; i < beadN; i++) {
      const u = Math.random() * 2 - 1;
      const phi = Math.random() * 6.2831;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      const nx = s * Math.cos(phi);
      const ny = u;
      const nz = s * Math.sin(phi);
      const spd = rand(1.4, 4.2) * (0.7 + r * 0.4);
      const ci = (i + 2) % IRID_A.length;
      _c0.setHex(IRID_A[ci]);

      dropPool.spawn(
        _v0.x + nx * r * 0.92,
        _v0.y + ny * r * 0.92,
        _v0.z + nz * r * 0.92,
        nx * spd, ny * spd + rand(0.3, 1.2), nz * spd,
        -11.5,
        rand(0.28, 0.56), 2.1,
        0, 0,
        rand(0.026, 0.048), rand(0.032, 0.056), 0.010, 0.2,
        rand(0.78, 0.98), 0.05, 0.52,
        0.85 + _c0.r * 0.55, 0.95 + _c0.g * 0.55, 1.08 + _c0.b * 0.55,
        0.75, 0.92, 1.06,
        i % 3 === 0 ? TILE_DROP : TILE_BEAD,
        0
      );
    }
  }

  // 4. 蒸汽：柔和上升的白汽，边缘彻底羽化无方片感
  function steam(pos, amount = 1) {
    readVec3(pos, _v0);
    const amt = Math.max(0.2, Math.min(3.0, amount ?? 1));
    const n = Math.min(18, Math.max(3, Math.round(5 * amt)));
    const scale = 0.78 + Math.min(1.2, amt) * 0.34;

    for (let i = 0; i < n; i++) {
      const ang = Math.random() * 6.2831;
      const rOff = rand(0.02, 0.24) * scale;
      const warm = rand(0.92, 1.04);
      softPool.spawn(
        _v0.x + Math.cos(ang) * rOff,
        _v0.y + rand(0.0, 0.16),
        _v0.z + Math.sin(ang) * rOff,
        Math.cos(ang) * rand(0.10, 0.42) * scale,
        rand(0.85, 1.75) * scale,
        Math.sin(ang) * rand(0.10, 0.42) * scale,
        0, 0.48, 0,
        rand(1.45, 2.45), 1.05, 1.55,
        rand(0, 6.28), rand(-0.75, 0.75),
        rand(0.22, 0.34) * scale, rand(0.76, 1.12) * scale, rand(1.18, 1.68) * scale, 0.54, rand(0.92, 1.12),
        rand(0.18, 0.30), 0.22, 0.36,
        0.92 * warm, 0.94 * warm, 0.97 * warm,
        0.84 * warm, 0.88 * warm, 0.93 * warm,
        i % 2 === 0 ? TILE_STEAM : TILE_STEAM2
      );
    }
  }

  // 5. 碎纸片：带厚度感与切边高光的彩纸翻转飘落
  function paper(pos, n = 18) {
    readVec3(pos, _v0);
    const count = Math.min(90, Math.max(1, Math.round(n ?? 18)));
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * 6.2831;
      const rSpd = rand(0.9, 3.8);
      const ci = i % PAPER_FRONT.length;
      _c0.setHex(PAPER_FRONT[ci]);
      _c1.setHex(PAPER_BACK[ci]);

      tumblePool.spawn(
        _v0.x + rand(-0.22, 0.22),
        _v0.y + rand(-0.08, 0.26),
        _v0.z + rand(-0.22, 0.22),
        Math.cos(ang) * rSpd, rand(1.8, 5.2), Math.sin(ang) * rSpd,
        rand(1.8, 3.2), -2.55, 2.45, 2.8, rand(1.2, 2.6),
        rand(0, 6.28), rand(0, 6.28), rand(0, 6.28),
        rand(-8.5, 8.5), rand(-7.5, 7.5), rand(-8.5, 8.5),
        rand(0.12, 0.22), rand(0.09, 0.17), rand(0.10, 0.26),
        _c0.r * 1.08, _c0.g * 1.08, _c0.b * 1.08,
        _c1.r * 1.02, _c1.g * 1.02, _c1.b * 1.02,
        TUMBLE_PAPER
      );
    }
  }

  // 6. 铁皮羽毛：金属光泽的铁皮羽毛旋转落下
  function feathers(pos, n = 14) {
    readVec3(pos, _v0);
    const count = Math.min(70, Math.max(1, Math.round(n ?? 14)));
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * 6.2831;
      const rSpd = rand(1.1, 4.2);
      const ci = i % FEATHER_FRONT.length;
      _c0.setHex(FEATHER_FRONT[ci]);
      _c1.setHex(FEATHER_BACK[ci]);

      tumblePool.spawn(
        _v0.x + rand(-0.25, 0.25),
        _v0.y + rand(-0.1, 0.3),
        _v0.z + rand(-0.25, 0.25),
        Math.cos(ang) * rSpd, rand(2.0, 5.4), Math.sin(ang) * rSpd,
        rand(1.6, 2.8), -4.1, 1.55, 1.7, rand(0.9, 1.9),
        rand(0, 6.28), rand(0, 6.28), rand(0, 6.28),
        rand(-7.0, 7.0), rand(-10.5, 10.5), rand(-6.5, 6.5),
        rand(0.14, 0.22), rand(0.40, 0.66), rand(0.14, 0.28),
        _c0.r, _c0.g, _c0.b,
        _c1.r, _c1.g, _c1.b,
        TUMBLE_FEATHER
      );
    }
  }

  // 7. 闪电：分叉折线 + 2-3 次快速闪烁 + 核心 HDR 强度约 8（不加灯）
  function lightning(from, to) {
    readVec3(from, _v0);
    readVec3(to, _v1);
    lightningPool.spawn(_v0, _v1);
  }

  // ---------------- 包装 fx.update 与 fx.setScene ----------------

  const origUpdate = fx.update;
  const origSetScene = fx.setScene;

  fx.update = function updateWithFx2(dt) {
    origUpdate(dt);
    if (!(dt > 0)) return;
    const step = dt > 0.05 ? 0.05 : dt;
    elapsed += step;

    softPool.update(step, elapsed);
    dropPool.update(step);
    tumblePool.update(step, elapsed);
    ripplePool.update(step);
    lightningPool.update(step);
    jetPool.update(step, elapsed);
    gustPool.update(step, elapsed);
    lightConePool.update(elapsed);
    rainSystem.update(step);
  };

  fx.setScene = function setSceneWithFx2(newScene) {
    origSetScene(newScene);

    softPool.clear();
    dropPool.clear();
    tumblePool.clear();
    ripplePool.clear();
    lightningPool.clear();
    jetPool.clear();
    gustPool.clear();
    lightConePool.clear();
    rainSystem.clear();

    currentScene = newScene || (typeof getScene === 'function' ? getScene() : null);
    if (fx2Root.parent && fx2Root.parent !== currentScene) {
      fx2Root.parent.remove(fx2Root);
    }
    if (currentScene && fx2Root.parent !== currentScene) {
      currentScene.add(fx2Root);
    }
  };

  // 挂载第二夜全部新特效方法
  fx.splash = splash;
  fx.ripple = ripple;
  fx.bubblePop = bubblePop;
  fx.steam = steam;
  fx.paper = paper;
  fx.feathers = feathers;
  fx.lightning = lightning;
  fx.jet = jetPool.acquire;
  fx.gust = gustPool.acquire;
  fx.lightCone = lightConePool.acquire;
  fx.rain = rainSystem.start;

  return fx;
}
