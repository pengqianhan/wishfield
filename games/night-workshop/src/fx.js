// 写实微缩工坊特效系统：池化粒子、缝衣线、磁力光束、拖尾与浮尘。
// 全流程零 GC（update 与 set 不分配对象），着色器直接输出线性 HDR，公告板双相机自适应。
import * as THREE from 'three';

// 粒子池容量上限（总计 2974 <= 3000），绘制调用 5 个（远低于 12）
const MAX_ALPHA = 900;   // 尘土、烟雾、落地尘、棉絮、冲击波尘圈
const MAX_ADD = 900;     // 火花速度线、彩色爆发、金色螺旋收集、冲刺气流
const MAX_TUMBLE = 450;  // 彩纸翻转、线头飞散
const MAX_RINGS = 24;    // 贴地冲击波环
const MAX_MOTES = 700;   // 空气浮尘
const MAX_TRAILS = 10;   // 复用拖尾池
const TRAIL_PTS = 36;    // 每条拖尾最大采样点

// 缝衣线与磁力光束几何规格（预分配，每帧原地更新）
const THREAD_SEGS = 20;
const THREAD_RADIAL = 6;
const BEAM_ARCS = 5;
const BEAM_SEGS = 24;
const BEAM_BEADS = 28;

// 2x2 图集瓦片索引（flipY = true：0=左上, 1=右上, 2=左下, 3=右下）
const TILE_DUST = 0;
const TILE_SMOKE = 1;
const TILE_COTTON = 2;
const TILE_MIST = 3;

const TILE_SPARK = 0;
const TILE_ORB = 1;
const TILE_STAR = 2;
const TILE_STREAK = 3;

// 预计算悬链线形状表（两端为 0，中点为 1）
const CAT_TABLE = new Float32Array(THREAD_SEGS + 1);
{
  const k = 1.85;
  const chK = Math.cosh(k);
  const invDen = 1 / (1 - chK);
  for (let i = 0; i <= THREAD_SEGS; i++) {
    const t = i / THREAD_SEGS;
    CAT_TABLE[i] = (Math.cosh(k * (2 * t - 1)) - chK) * invDen;
  }
}

// 模块级临时变量（仅在同步调用中瞬时使用，零分配）
const _v0 = new THREE.Vector3();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _turb = new THREE.Vector3();
const _c0 = new THREE.Color();
const _c1 = new THREE.Color();

// 彩纸与线头配色表（线性空间转换前用十六进制定义）
const CONFETTI_FRONT = [0xe8483c, 0xf2b134, 0x38b3a0, 0x4b89dc, 0xe8739a, 0x8cc152, 0xf5efe0];
const CONFETTI_BACK = [0xf7c5bc, 0xfce6b3, 0xbfeae2, 0xc3d8f5, 0xf7cddb, 0xd8ecc1, 0xd9cbb8];
const YARN_COLORS = [0xe06d36, 0xc84336, 0xefe3cb, 0x3fa79b, 0xd99b38];

function readVec3(v, out, dx = 0, dy = 0, dz = 0) {
  if (!v) return out.set(dx, dy, dz);
  if (v.isVector3) return out.copy(v);
  if (Array.isArray(v) || ArrayBuffer.isView(v)) {
    return out.set(v[0] ?? dx, v[1] ?? dy, v[2] ?? dz);
  }
  if (typeof v.x === 'number') return out.set(v.x, v.y ?? dy, v.z ?? dz);
  return out.set(dx, dy, dz);
}

function readColor(c, out, fallbackHex) {
  if (c == null) return out.setHex(fallbackHex);
  if (c.isColor) return out.copy(c);
  if (Array.isArray(c) || ArrayBuffer.isView(c)) {
    return out.setRGB(c[0] ?? 1, c[1] ?? 1, c[2] ?? 1);
  }
  return out.set(c);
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

// 三段平滑曲线：start -> peak (at peakT) -> end
function evalSizeCurve(s0, sPeak, sEnd, peakT, u) {
  if (u <= peakT) {
    const f = peakT > 0.0001 ? smoothstep01(u / peakT) : 1;
    return s0 + (sPeak - s0) * f;
  }
  const f = peakT < 0.9999 ? smoothstep01((u - peakT) / (1 - peakT)) : 1;
  return sPeak + (sEnd - sPeak) * f;
}

// 透明度曲线：快速淡入、保持、柔和淡出
function evalAlphaCurve(fadeInT, fadeOutT, u) {
  let a = 1;
  if (fadeInT > 0.0001 && u < fadeInT) {
    a = smoothstep01(u / fadeInT);
  }
  if (u > fadeOutT && fadeOutT < 0.9999) {
    const f = (u - fadeOutT) / (1 - fadeOutT);
    const inv = 1 - clamp01(f);
    a *= inv * inv;
  }
  return a;
}

// 无分配伪旋度 3D 湍流场
function sampleTurb(x, y, z, t, out) {
  const tx = x * 0.72 + t * 0.9;
  const ty = y * 0.72 - t * 0.65;
  const tz = z * 0.72 + t * 0.8;
  out.x = Math.sin(ty * 1.9 + tz * 1.3) + 0.5 * Math.cos(tx * 2.7 - tz * 2.1);
  out.y = Math.sin(tz * 1.7 - tx * 1.4) + 0.4 * Math.cos(ty * 2.3 + tx * 1.9);
  out.z = Math.cos(tx * 1.8 + ty * 1.5) + 0.5 * Math.sin(tz * 2.5 - ty * 2.0);
  return out;
}

function markShared(obj) {
  obj.userData.shared = true;
  obj.traverse((child) => { child.userData.shared = true; });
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
  return geo;
}

// ======================== 程序化纹理生成 ========================

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function drawSoftPuff(ctx, ox, oy, size, blobs, alphaBoost = 1) {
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
    const a = Math.min(1, b[3] * alphaBoost);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,255,255,${a.toFixed(3)})`);
    g.addColorStop(0.45, `rgba(255,255,255,${(a * 0.52).toFixed(3)})`);
    g.addColorStop(0.8, `rgba(255,255,255,${(a * 0.14).toFixed(3)})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function makeAlphaAtlas() {
  const canvas = makeCanvas(256, 256);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Tile 0 (左上): 不规则柔软尘土团
  drawSoftPuff(ctx, 0, 0, 128, [
    [0.0, 0.0, 0.34, 0.65],
    [-0.14, -0.08, 0.27, 0.52],
    [0.15, -0.05, 0.25, 0.48],
    [0.08, 0.14, 0.26, 0.50],
    [-0.12, 0.13, 0.24, 0.45],
    [0.02, -0.17, 0.22, 0.40],
    [-0.20, 0.02, 0.19, 0.32],
    [0.21, 0.07, 0.18, 0.30],
  ]);

  // Tile 1 (右上): 卷曲柔和烟雾团
  drawSoftPuff(ctx, 128, 0, 128, [
    [0.02, 0.02, 0.36, 0.48],
    [-0.13, -0.10, 0.28, 0.42],
    [0.14, -0.12, 0.24, 0.36],
    [0.17, 0.08, 0.26, 0.38],
    [-0.08, 0.16, 0.25, 0.38],
    [-0.19, 0.05, 0.20, 0.28],
    [0.0, -0.20, 0.20, 0.26],
  ]);

  // Tile 2 (左下): 蓬松棉絮（中心柔和+四周绒毛感）
  drawSoftPuff(ctx, 0, 128, 128, [
    [0.0, 0.0, 0.31, 0.82],
    [-0.13, -0.10, 0.22, 0.62],
    [0.14, -0.09, 0.21, 0.60],
    [0.12, 0.13, 0.22, 0.60],
    [-0.13, 0.12, 0.20, 0.58],
    [0.0, -0.18, 0.18, 0.48],
    [0.02, 0.19, 0.17, 0.45],
  ]);
  // 细微棉絮绒毛短线
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 128, 128, 128);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2 + (i % 3) * 0.17;
    const r0 = 26 + (i % 4) * 4;
    const r1 = r0 + 10 + (i % 3) * 5;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(ang) * r0, 192 + Math.sin(ang) * r0);
    ctx.quadraticCurveTo(
      64 + Math.cos(ang + 0.18) * (r0 + r1) * 0.5,
      192 + Math.sin(ang + 0.18) * (r0 + r1) * 0.5,
      64 + Math.cos(ang + 0.08) * r1,
      192 + Math.sin(ang + 0.08) * r1
    );
    ctx.stroke();
  }
  ctx.restore();

  // Tile 3 (右下): 极柔和空气雾团
  drawSoftPuff(ctx, 128, 128, 128, [
    [0.0, 0.0, 0.44, 0.72],
    [0.06, -0.04, 0.30, 0.32],
    [-0.06, 0.05, 0.30, 0.30],
  ]);

  const tex = new THREE.CanvasTexture(canvas);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function makeAddAtlas() {
  const canvas = makeCanvas(256, 256);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Tile 0 (左上): 拉长火花速度线（顶部高亮头部，向下柔和拉尾）
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 128, 128);
  ctx.clip();
  ctx.translate(64, 52);
  ctx.scale(0.24, 1.0);
  const gSpark = ctx.createRadialGradient(0, -14, 1, 0, 10, 58);
  gSpark.addColorStop(0, 'rgba(255,255,255,1)');
  gSpark.addColorStop(0.22, 'rgba(255,255,255,0.92)');
  gSpark.addColorStop(0.55, 'rgba(255,255,255,0.35)');
  gSpark.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gSpark;
  ctx.beginPath();
  ctx.arc(0, 10, 58, 0, Math.PI * 2);
  ctx.fill();
  // 中心热核
  const gCore = ctx.createRadialGradient(0, -18, 0, 0, -18, 22);
  gCore.addColorStop(0, 'rgba(255,255,255,1)');
  gCore.addColorStop(0.6, 'rgba(255,255,255,0.55)');
  gCore.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gCore;
  ctx.beginPath();
  ctx.arc(0, -18, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Tile 1 (右上): 柔和 HDR 光球
  ctx.save();
  const gOrb = ctx.createRadialGradient(192, 64, 0, 192, 64, 56);
  gOrb.addColorStop(0, 'rgba(255,255,255,1)');
  gOrb.addColorStop(0.2, 'rgba(255,255,255,0.82)');
  gOrb.addColorStop(0.5, 'rgba(255,255,255,0.24)');
  gOrb.addColorStop(0.8, 'rgba(255,255,255,0.05)');
  gOrb.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gOrb;
  ctx.fillRect(128, 0, 128, 128);
  ctx.restore();

  // Tile 2 (左下): 四角星芒（收集金色闪光）
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 128, 128, 128);
  ctx.clip();
  ctx.translate(64, 192);
  const gHalo = ctx.createRadialGradient(0, 0, 0, 0, 0, 46);
  gHalo.addColorStop(0, 'rgba(255,255,255,0.95)');
  gHalo.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  gHalo.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gHalo;
  ctx.beginPath();
  ctx.arc(0, 0, 46, 0, Math.PI * 2);
  ctx.fill();
  for (let k = 0; k < 2; k++) {
    ctx.save();
    ctx.rotate(k * Math.PI * 0.5);
    ctx.scale(0.11, 1.0);
    const gRay = ctx.createRadialGradient(0, 0, 0, 0, 0, 56);
    gRay.addColorStop(0, 'rgba(255,255,255,1)');
    gRay.addColorStop(0.35, 'rgba(255,255,255,0.65)');
    gRay.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gRay;
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // Tile 3 (右下): 锐利气流/速度丝线
  ctx.save();
  ctx.beginPath();
  ctx.rect(128, 128, 128, 128);
  ctx.clip();
  ctx.translate(192, 192);
  ctx.scale(0.16, 1.0);
  const gStr = ctx.createRadialGradient(0, 0, 0, 0, 0, 58);
  gStr.addColorStop(0, 'rgba(255,255,255,0.95)');
  gStr.addColorStop(0.45, 'rgba(255,255,255,0.42)');
  gStr.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gStr;
  ctx.beginPath();
  ctx.arc(0, 0, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function makeMoteTexture() {
  const canvas = makeCanvas(64, 64);
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.68)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.16)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

// 棉线螺旋纹理（漫反射 + 凹凸）
function makeThreadTextures() {
  const size = 128;
  const colCanvas = makeCanvas(size, size);
  const bmpCanvas = makeCanvas(size, size);
  const cCtx = colCanvas.getContext('2d');
  const bCtx = bmpCanvas.getContext('2d');

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const cd = cImg.data;
  const bd = bImg.data;

  // 3 股斜向螺旋捻纹 + 细微棉纤维纹理
  const strands = 3;
  const pi2 = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const phase = (u * strands + v * 2.0) * pi2;
      const ridge = 0.5 + 0.5 * Math.sin(phase);
      const ply = Math.pow(ridge, 0.72);
      // 细微棉纤维斜纹噪声
      const fiber = 0.5 + 0.5 * Math.sin((u * 18 - v * 9) * pi2 + Math.sin(v * 24 * pi2) * 0.7);
      const grain = 0.88 + 0.12 * fiber;

      // 暖橙红手工缝衣线基调
      const shade = (0.58 + 0.42 * ply) * grain;
      const idx = (y * size + x) * 4;
      cd[idx] = Math.min(255, Math.round(238 * shade));
      cd[idx + 1] = Math.min(255, Math.round(112 * shade + 12 * ply));
      cd[idx + 2] = Math.min(255, Math.round(58 * shade + 8 * ply));
      cd[idx + 3] = 255;

      const bump = Math.min(255, Math.round((0.25 + 0.65 * ply + 0.1 * fiber) * 255));
      bd[idx] = bump;
      bd[idx + 1] = bump;
      bd[idx + 2] = bump;
      bd[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bmpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

// ======================== 着色器（线性 HDR，双相机安全） ========================

function createAlphaMaterial(atlasTex) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: atlasTex },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aPos;
      attribute vec4 aColor;
      attribute vec4 aMeta; // x: size, y: rot, z: tile(0..3), w: unused
      varying vec4 vColor;
      varying vec2 vUv;

      void main() {
        vec4 mvCenter = modelViewMatrix * vec4(aPos, 1.0);
        float c = cos(aMeta.y);
        float s = sin(aMeta.y);
        vec2 offset = vec2(
          position.x * c - position.y * s,
          position.x * s + position.y * c
        ) * aMeta.x;
        mvCenter.xy += offset;
        gl_Position = projectionMatrix * mvCenter;

        float tile = floor(aMeta.z + 0.5);
        float col = mod(tile, 2.0);
        float row = 1.0 - floor(tile * 0.5); // flipY=true: 瓦片 0/1 在上方(v=0.5..1)
        vec2 insetUv = mix(vec2(0.015), vec2(0.985), uv);
        vUv = (vec2(col, row) + insetUv) * 0.5;
        vColor = aColor;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying vec4 vColor;
      varying vec2 vUv;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        float alpha = tex.a * vColor.a;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(vColor.rgb * tex.rgb, alpha);
      }
    `,
    transparent: true,
    blending: THREE.NormalBlending,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
  });
}

function createAddMaterial(atlasTex) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: atlasTex },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aPos;
      attribute vec3 aVel;
      attribute vec4 aColor;
      attribute vec4 aMeta; // x: size, y: rot, z: tile(0..3), w: stretch(>1 时按速度拉长)
      varying vec4 vColor;
      varying vec2 vUv;

      void main() {
        vec4 mvCenter = modelViewMatrix * vec4(aPos, 1.0);
        float size = aMeta.x;
        float stretch = aMeta.w;
        vec2 offset;

        if (stretch > 1.001) {
          vec3 mvVel = (modelViewMatrix * vec4(aVel, 0.0)).xyz;
          float projLen = length(mvVel.xy);
          float spd = max(length(aVel), 0.0001);
          vec2 axis = projLen > 0.0005 ? (mvVel.xy / projLen) : vec2(0.0, 1.0);
          vec2 perp = vec2(-axis.y, axis.x);
          float foreshorten = clamp(projLen / spd, 0.0, 1.0);
          float dynStretch = clamp(1.0 + (stretch - 1.0) * clamp(spd * 0.22, 0.28, 1.55), 1.0, stretch * 1.6);
          float len = mix(size, size * dynStretch, foreshorten);
          offset = perp * (position.x * size) + axis * ((position.y - 0.18) * len);
        } else {
          float c = cos(aMeta.y);
          float s = sin(aMeta.y);
          offset = vec2(
            position.x * c - position.y * s,
            position.x * s + position.y * c
          ) * size;
        }

        mvCenter.xy += offset;
        gl_Position = projectionMatrix * mvCenter;

        float tile = floor(aMeta.z + 0.5);
        float col = mod(tile, 2.0);
        float row = 1.0 - floor(tile * 0.5);
        vec2 insetUv = mix(vec2(0.015), vec2(0.985), uv);
        vUv = (vec2(col, row) + insetUv) * 0.5;
        vColor = aColor;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying vec4 vColor;
      varying vec2 vUv;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        float m = tex.a * vColor.a;
        if (m < 0.002) discard;
        gl_FragColor = vec4(vColor.rgb * tex.rgb * m, m);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
  });
}

// 3D 翻滚彩纸与线头着色器（正反面双色翻转 + 柔和光泽）
function createTumbleMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      attribute vec3 aPos;
      attribute vec3 aRot;   // 欧拉角 rx, ry, rz
      attribute vec4 aShape; // x: sx, y: sy, z: bend, w: mode(0=彩纸, 1=线头)
      attribute vec4 aFront; // rgb + alpha
      attribute vec3 aBack;  // 背面颜色
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec4 vFront;
      varying vec3 vBack;
      varying vec2 vUv;
      varying float vMode;

      void main() {
        float cx = cos(aRot.x), sx = sin(aRot.x);
        float cy = cos(aRot.y), sy = sin(aRot.y);
        float cz = cos(aRot.z), sz = sin(aRot.z);

        mat3 rotMat = mat3(
          cy * cz, sx * sy * cz - cx * sz, cx * sy * cz + sx * sz,
          cy * sz, sx * sy * sz + cx * cz, cx * sy * sz - sx * cz,
          -sy,     sx * cy,                cx * cy
        );

        float dy = uv.y - 0.5;
        float bend = aShape.z;
        vec3 localPos = vec3(
          position.x * aShape.x,
          position.y * aShape.y,
          bend * (4.0 * dy * dy - 0.5) * aShape.y
        );
        vec3 localN = normalize(vec3(0.0, -bend * 8.0 * dy, 1.0));

        vec3 worldPos = aPos + rotMat * localPos;
        vNormal = normalize(rotMat * localN);
        vViewDir = normalize(cameraPosition - worldPos);
        vFront = aFront;
        vBack = aBack;
        vUv = uv;
        vMode = aShape.w;

        gl_Position = projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec4 vFront;
      varying vec3 vBack;
      varying vec2 vUv;
      varying float vMode;

      void main() {
        vec3 n = gl_FrontFacing ? normalize(vNormal) : -normalize(vNormal);
        vec3 baseCol = gl_FrontFacing ? vFront.rgb : vBack;
        float alpha = vFront.a;

        // 工坊暖主光 + 冷补光
        vec3 keyDir = normalize(vec3(0.45, 0.82, 0.35));
        float ndl = max(dot(n, keyDir), 0.0);
        vec3 halfVec = normalize(keyDir + normalize(vViewDir));
        float spec = pow(max(dot(n, halfVec), 0.0), 14.0);

        if (vMode > 0.5) {
          // 线头：两端微收尖 + 捻线明暗条纹
          float endFade = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
          float twist = 0.78 + 0.22 * sin(vUv.y * 28.0 + vUv.x * 6.0);
          alpha *= endFade;
          if (alpha < 0.01) discard;
          vec3 col = baseCol * twist * (0.48 + 0.72 * ndl);
          gl_FragColor = vec4(col, alpha);
        } else {
          // 彩纸：圆润边角 + 纸面翻转反光
          vec2 edge = abs(vUv - 0.5) * 2.0;
          float mask = smoothstep(1.0, 0.90, max(edge.x, edge.y));
          alpha *= mask;
          if (alpha < 0.01) discard;
          vec3 lit = baseCol * (0.44 + 0.78 * ndl) + vec3(0.38, 0.35, 0.30) * spec;
          gl_FragColor = vec4(lit, alpha);
        }
      }
    `,
    transparent: true,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
  });
}

// 贴地冲击波环着色器
function createRingMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      attribute vec3 aPos;
      attribute vec4 aColor; // HDR rgb + alpha
      attribute vec4 aRing;  // x: radius, y: progress(0..1), z: phase, w: thickness
      varying vec4 vColor;
      varying vec2 vUv;
      varying float vProg;
      varying float vPhase;
      varying float vThick;

      void main() {
        vec3 worldPos = aPos + vec3(position.x * aRing.x, 0.0, position.y * aRing.x);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0);
        vUv = uv;
        vColor = aColor;
        vProg = aRing.y;
        vPhase = aRing.z;
        vThick = aRing.w;
      }
    `,
    fragmentShader: /* glsl */ `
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
        float wobble = 0.022 * sin(ang * 7.0 + vPhase) + 0.014 * cos(ang * 13.0 - vPhase * 1.6);
        float ringR = 0.84 + wobble * (1.0 - vProg * 0.4);
        float d = r - ringR;

        // 外沿锐利、内侧拖出光晕尾波
        float wOut = max(0.03, vThick * 0.45);
        float wIn = max(0.10, vThick * 1.9);
        float front = d >= 0.0 ? exp(-(d * d) / (wOut * wOut)) : exp(-(d * d) / (wIn * wIn));
        float rim = exp(-(d * d) / (wOut * wOut * 0.18));
        float edgeMask = smoothstep(1.0, 0.92, r);
        float intensity = (front * 0.85 + rim * 0.75) * edgeMask * vColor.a;
        if (intensity < 0.003) discard;

        vec3 col = vColor.rgb * intensity + vec3(0.35) * rim * vColor.a * edgeMask;
        gl_FragColor = vec4(col, intensity);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
  });
}

// 空气浮尘着色器（GPU 漂浮 + 靠近当前镜头时淡出）
function createMotesMaterial(moteTex) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: moteTex },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      attribute vec3 aOrigin;
      attribute vec3 aBoxHalf;
      attribute vec4 aSeed;  // x: phase, y: speed, z: baseSize, w: twinkleFreq
      attribute vec3 aColor; // HDR 暖光尘色
      varying vec3 vColor;
      varying float vAlpha;
      varying vec2 vUv;

      void main() {
        float ph = aSeed.x;
        float spd = aSeed.y;

        // 缓慢热流上升 + 三维柔和游走，并在包围盒内无缝循环
        vec3 baseOff = vec3(
          fract(ph * 0.15915 + sin(ph * 1.7) * 0.5) - 0.5,
          fract(ph * 0.3712 + uTime * spd * 0.032) - 0.5,
          fract(ph * 0.6180 + cos(ph * 2.3) * 0.5) - 0.5
        ) * 2.0 * aBoxHalf;

        vec3 wander = vec3(
          sin(uTime * spd * 0.55 + ph * 3.1) * 0.55 + cos(uTime * spd * 0.27 + ph) * 0.35,
          sin(uTime * spd * 0.42 + ph * 2.3) * 0.30,
          cos(uTime * spd * 0.51 + ph * 4.7) * 0.55 + sin(uTime * spd * 0.23 + ph * 1.9) * 0.35
        );

        vec3 rel = baseOff + wander;
        vec3 boxNorm = abs(rel) / max(aBoxHalf, vec3(0.001));
        float edgeFade = 1.0 - smoothstep(0.75, 1.02, max(boxNorm.x, max(boxNorm.y, boxNorm.z)));

        vec3 worldPos = aOrigin + rel;
        vec4 mvCenter = modelViewMatrix * vec4(worldPos, 1.0);

        // 靠近镜头淡出 + 远处淡出（每台分屏相机独立计算）
        float camDist = -mvCenter.z;
        float nearFade = smoothstep(0.85, 3.2, camDist);
        float farFade = 1.0 - smoothstep(26.0, 46.0, camDist);
        float twinkle = 0.45 + 0.55 * sin(uTime * aSeed.w + ph * 6.2831);

        float sz = aSeed.z * (0.85 + 0.25 * twinkle);
        mvCenter.xy += position.xy * sz;
        gl_Position = projectionMatrix * mvCenter;

        vUv = uv;
        vColor = aColor;
        vAlpha = nearFade * farFade * edgeFade * twinkle * 0.72;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying vec3 vColor;
      varying float vAlpha;
      varying vec2 vUv;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        float a = tex.a * vAlpha;
        if (a < 0.004) discard;
        gl_FragColor = vec4(vColor * a, a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
  });
}

// 磁力弯曲弧线着色器（顶点按当前相机对齐，HDR 强度 1.5..4）
function createBeamArcMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uStrength: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aTangent;
      attribute float aSide;
      attribute vec4 aParams; // x: u(0..1), y: halfWidth, z: intensity, w: seed
      varying float vU;
      varying float vSide;
      varying float vIntensity;
      varying float vSeed;

      void main() {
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
        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);

        vU = aParams.x;
        vSide = aSide;
        vIntensity = aParams.z;
        vSeed = aParams.w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uStrength;
      varying float vU;
      varying float vSide;
      varying float vIntensity;
      varying float vSeed;

      void main() {
        float d = abs(vSide);
        float core = exp(-d * d * 9.5);
        float glow = pow(max(0.0, 1.0 - d), 2.1);

        // 沿线流动的磁脉冲
        float flow = 0.72 + 0.34 * sin(vU * 20.0 - uTime * 15.0 + vSeed * 6.2831)
                   + 0.18 * sin(vU * 38.0 - uTime * 24.0 + vSeed * 12.0);
        float ends = smoothstep(0.0, 0.06, vU) * smoothstep(1.0, 0.94, vU);

        // 青蓝色调，中心偏白青、外沿深青蓝
        vec3 outerCol = vec3(0.06, 0.62, 1.0);
        vec3 innerCol = vec3(0.55, 0.96, 1.0);
        vec3 col = mix(outerCol, innerCol, core);

        float hdr = vIntensity * (0.45 + 0.55 * clamp(uStrength, 0.0, 1.5)) * flow;
        float alpha = (core * 0.95 + glow * 0.55) * ends * clamp(uStrength * 1.25, 0.0, 1.0);
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(col * hdr * alpha, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
  });
}

// 磁力沿线流动光点着色器（双相机公告板）
function createBeamBeadMaterial(atlasTex) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: atlasTex },
      uStrength: { value: 1 },
    },
    vertexShader: /* glsl */ `
      uniform float uStrength;
      attribute vec3 aPos;
      attribute vec4 aMeta; // x: size, y: hdrIntensity, z: alpha, w: unused
      varying float vHdr;
      varying float vAlpha;
      varying vec2 vUv;

      void main() {
        vec4 mvCenter = modelViewMatrix * vec4(aPos, 1.0);
        mvCenter.xy += position.xy * aMeta.x;
        gl_Position = projectionMatrix * mvCenter;

        // 采样 addAtlas 的 Tile 1 (右上：柔和光球)
        vec2 insetUv = mix(vec2(0.02), vec2(0.98), uv);
        vUv = (vec2(1.0, 1.0) + insetUv) * 0.5;
        vHdr = aMeta.y;
        vAlpha = aMeta.z * clamp(uStrength * 1.2, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying float vHdr;
      varying float vAlpha;
      varying vec2 vUv;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        float a = tex.a * vAlpha;
        if (a < 0.004) discard;
        vec3 col = mix(vec3(0.12, 0.80, 1.0), vec3(0.78, 0.98, 1.0), tex.a);
        gl_FragColor = vec4(col * vHdr * a, a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
  });
}

// 渐隐带状拖尾着色器（顶点按当前相机对齐）
function createTrailMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(1, 0.75, 0.4) },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aTangent;
      attribute float aSide;
      attribute vec2 aData; // x: lifeRatio(0=最新, 1=消失), y: halfWidth
      varying float vSide;
      varying float vLife;

      void main() {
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

        vec3 worldPos = position + perp * (aSide * aData.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
        vSide = aSide;
        vLife = aData.x;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vSide;
      varying float vLife;

      void main() {
        float fade = 1.0 - clamp(vLife, 0.0, 1.0);
        fade = fade * fade;
        float d = abs(vSide);
        float crossProfile = pow(max(0.0, 1.0 - d), 1.65);
        float core = exp(-d * d * 7.5) * 0.45;
        float a = (crossProfile + core) * fade;
        if (a < 0.004) discard;
        vec3 col = uColor * (0.85 + core * 0.85);
        gl_FragColor = vec4(col * a, a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
  });
}

// ======================== 池化粒子系统构造 ========================

function createAlphaPool(atlasTex) {
  const cap = MAX_ALPHA;
  const age = new Float32Array(cap);
  const life = new Float32Array(cap);
  const px = new Float32Array(cap), py = new Float32Array(cap), pz = new Float32Array(cap);
  const vx = new Float32Array(cap), vy = new Float32Array(cap), vz = new Float32Array(cap);
  const ax = new Float32Array(cap), ay = new Float32Array(cap), az = new Float32Array(cap);
  const drag = new Float32Array(cap);
  const turb = new Float32Array(cap);
  const rot = new Float32Array(cap), rotVel = new Float32Array(cap);
  const s0 = new Float32Array(cap), sPeak = new Float32Array(cap), sEnd = new Float32Array(cap), sPeakT = new Float32Array(cap);
  const aMax = new Float32Array(cap), fadeIn = new Float32Array(cap), fadeOut = new Float32Array(cap);
  const r0 = new Float32Array(cap), g0 = new Float32Array(cap), b0 = new Float32Array(cap);
  const r1 = new Float32Array(cap), g1 = new Float32Array(cap), b1 = new Float32Array(cap);
  const tile = new Uint8Array(cap);

  const gpuPos = new Float32Array(cap * 3);
  const gpuCol = new Float32Array(cap * 4);
  const gpuMeta = new Float32Array(cap * 4);

  const posAttr = new THREE.InstancedBufferAttribute(gpuPos, 3);
  const colAttr = new THREE.InstancedBufferAttribute(gpuCol, 4);
  const metaAttr = new THREE.InstancedBufferAttribute(gpuMeta, 4);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  colAttr.setUsage(THREE.DynamicDrawUsage);
  metaAttr.setUsage(THREE.DynamicDrawUsage);

  const geo = makeInstancedQuad(1, 1);
  geo.setAttribute('aPos', posAttr);
  geo.setAttribute('aColor', colAttr);
  geo.setAttribute('aMeta', metaAttr);

  const mat = createAlphaMaterial(atlasTex);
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
    aMax[i] = aMax[last]; fadeIn[i] = fadeIn[last]; fadeOut[i] = fadeOut[last];
    r0[i] = r0[last]; g0[i] = g0[last]; b0[i] = b0[last];
    r1[i] = r1[last]; g1[i] = g1[last]; b1[i] = b1[last];
    tile[i] = tile[last];
  }

  function spawn(
    x, y, z, vxx, vyy, vzz, axx, ayy, azz,
    lifeSec, dragVal, turbVal,
    rotVal, rotVelVal,
    sz0, szPeak, szEnd, szPeakT,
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
    aMax[i] = alphaVal; fadeIn[i] = fIn; fadeOut[i] = fOut;
    r0[i] = cr0; g0[i] = cg0; b0[i] = cb0;
    r1[i] = cr1; g1[i] = cg1; b1[i] = cb1;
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
        vy[i] += _turb.y * tb;
        vz[i] += _turb.z * tb;
      }

      vx[i] += ax[i] * dt;
      vy[i] += ay[i] * dt;
      vz[i] += az[i] * dt;

      if (drag[i] > 0) {
        const damp = Math.exp(-drag[i] * dt);
        vx[i] *= damp;
        vy[i] *= damp;
        vz[i] *= damp;
      }

      px[i] += vx[i] * dt;
      py[i] += vy[i] * dt;
      pz[i] += vz[i] * dt;
      rot[i] += rotVel[i] * dt;

      const sz = evalSizeCurve(s0[i], sPeak[i], sEnd[i], sPeakT[i], u);
      const al = aMax[i] * evalAlphaCurve(fadeIn[i], fadeOut[i], u);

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
      gpuMeta[i4 + 3] = 0;

      i++;
    }

    geo.instanceCount = count;
    mesh.visible = count > 0;
    if (count > 0) {
      setAttrRange(posAttr, count * 3);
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

function createAddPool(atlasTex) {
  const cap = MAX_ADD;
  const age = new Float32Array(cap);
  const life = new Float32Array(cap);
  const px = new Float32Array(cap), py = new Float32Array(cap), pz = new Float32Array(cap);
  const vx = new Float32Array(cap), vy = new Float32Array(cap), vz = new Float32Array(cap);
  const ax = new Float32Array(cap), ay = new Float32Array(cap), az = new Float32Array(cap);
  const drag = new Float32Array(cap);
  const turb = new Float32Array(cap);
  const bounce = new Float32Array(cap);
  const floorY = new Float32Array(cap);
  // 螺旋轨迹（用于 collect 金色光点螺旋上升）
  const spiralOmega = new Float32Array(cap);
  const spiralRad = new Float32Array(cap);
  const spiralAng = new Float32Array(cap);
  const spiralCx = new Float32Array(cap);
  const spiralCz = new Float32Array(cap);
  const rot = new Float32Array(cap), rotVel = new Float32Array(cap);
  const s0 = new Float32Array(cap), sPeak = new Float32Array(cap), sEnd = new Float32Array(cap), sPeakT = new Float32Array(cap);
  const aMax = new Float32Array(cap), fadeIn = new Float32Array(cap), fadeOut = new Float32Array(cap);
  const r0 = new Float32Array(cap), g0 = new Float32Array(cap), b0 = new Float32Array(cap);
  const r1 = new Float32Array(cap), g1 = new Float32Array(cap), b1 = new Float32Array(cap);
  const stretch = new Float32Array(cap);
  const twinkle = new Float32Array(cap);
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

  const mat = createAddMaterial(atlasTex);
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
    ax[i] = ax[last]; ay[i] = ay[last]; az[i] = az[last];
    drag[i] = drag[last]; turb[i] = turb[last];
    bounce[i] = bounce[last]; floorY[i] = floorY[last];
    spiralOmega[i] = spiralOmega[last]; spiralRad[i] = spiralRad[last];
    spiralAng[i] = spiralAng[last]; spiralCx[i] = spiralCx[last]; spiralCz[i] = spiralCz[last];
    rot[i] = rot[last]; rotVel[i] = rotVel[last];
    s0[i] = s0[last]; sPeak[i] = sPeak[last]; sEnd[i] = sEnd[last]; sPeakT[i] = sPeakT[last];
    aMax[i] = aMax[last]; fadeIn[i] = fadeIn[last]; fadeOut[i] = fadeOut[last];
    r0[i] = r0[last]; g0[i] = g0[last]; b0[i] = b0[last];
    r1[i] = r1[last]; g1[i] = g1[last]; b1[i] = b1[last];
    stretch[i] = stretch[last]; twinkle[i] = twinkle[last]; tile[i] = tile[last];
  }

  function spawn(
    x, y, z, vxx, vyy, vzz, axx, ayy, azz,
    lifeSec, dragVal, turbVal,
    bounceVal, floorVal,
    rotVal, rotVelVal,
    sz0, szPeak, szEnd, szPeakT,
    alphaVal, fIn, fOut,
    cr0, cg0, cb0, cr1, cg1, cb1,
    tileId, stretchVal, twinkleVal,
    spOmega = 0, spRad = 0, spAng = 0, spCx = 0, spCz = 0
  ) {
    const i = count < cap ? count++ : Math.floor(Math.random() * cap);
    age[i] = 0; life[i] = lifeSec;
    px[i] = x; py[i] = y; pz[i] = z;
    vx[i] = vxx; vy[i] = vyy; vz[i] = vzz;
    ax[i] = axx; ay[i] = ayy; az[i] = azz;
    drag[i] = dragVal; turb[i] = turbVal;
    bounce[i] = bounceVal; floorY[i] = floorVal;
    spiralOmega[i] = spOmega; spiralRad[i] = spRad;
    spiralAng[i] = spAng; spiralCx[i] = spCx; spiralCz[i] = spCz;
    rot[i] = rotVal; rotVel[i] = rotVelVal;
    s0[i] = sz0; sPeak[i] = szPeak; sEnd[i] = szEnd; sPeakT[i] = szPeakT;
    aMax[i] = alphaVal; fadeIn[i] = fIn; fadeOut[i] = fOut;
    r0[i] = cr0; g0[i] = cg0; b0[i] = cb0;
    r1[i] = cr1; g1[i] = cg1; b1[i] = cb1;
    tile[i] = tileId; stretch[i] = stretchVal; twinkle[i] = twinkleVal;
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

      if (spiralOmega[i] !== 0) {
        // 金色光点沿螺旋线上升，半径先微扩再轻收
        const ang = spiralAng[i] + spiralOmega[i] * dt;
        spiralAng[i] = ang;
        const radEnv = spiralRad[i] * (0.35 + 0.85 * Math.sin(u * Math.PI * 0.85));
        const nx = spiralCx[i] + Math.cos(ang) * radEnv;
        const nz = spiralCz[i] + Math.sin(ang) * radEnv;
        const ny = py[i] + vy[i] * dt;
        vx[i] = (nx - px[i]) / dt;
        vz[i] = (nz - pz[i]) / dt;
        px[i] = nx; py[i] = ny; pz[i] = nz;
        vy[i] += ay[i] * dt;
      } else {
        if (turb[i] > 0) {
          sampleTurb(px[i], py[i], pz[i], time, _turb);
          const tb = turb[i] * dt;
          vx[i] += _turb.x * tb;
          vy[i] += _turb.y * tb;
          vz[i] += _turb.z * tb;
        }

        vx[i] += ax[i] * dt;
        vy[i] += ay[i] * dt;
        vz[i] += az[i] * dt;

        if (drag[i] > 0) {
          const damp = Math.exp(-drag[i] * dt);
          vx[i] *= damp;
          vy[i] *= damp;
          vz[i] *= damp;
        }

        px[i] += vx[i] * dt;
        py[i] += vy[i] * dt;
        pz[i] += vz[i] * dt;

        // 火花地面弹跳
        if (bounce[i] > 0 && py[i] < floorY[i] && vy[i] < 0) {
          py[i] = floorY[i];
          vy[i] = -vy[i] * bounce[i];
          vx[i] = vx[i] * 0.74 + (Math.random() - 0.5) * 1.4;
          vz[i] = vz[i] * 0.74 + (Math.random() - 0.5) * 1.4;
        }
      }

      rot[i] += rotVel[i] * dt;

      const sz = evalSizeCurve(s0[i], sPeak[i], sEnd[i], sPeakT[i], u);
      let al = aMax[i] * evalAlphaCurve(fadeIn[i], fadeOut[i], u);
      if (twinkle[i] > 0) {
        al *= 0.58 + 0.42 * Math.sin(time * twinkle[i] + life[i] * 47.0);
      }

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
  const rx = new Float32Array(cap), ry = new Float32Array(cap), rz = new Float32Array(cap);
  const vrx = new Float32Array(cap), vry = new Float32Array(cap), vrz = new Float32Array(cap);
  const sx = new Float32Array(cap), sy = new Float32Array(cap), bend = new Float32Array(cap);
  const fr = new Float32Array(cap), fg = new Float32Array(cap), fb = new Float32Array(cap);
  const br = new Float32Array(cap), bg = new Float32Array(cap), bb = new Float32Array(cap);
  const mode = new Uint8Array(cap); // 0=彩纸, 1=线头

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

  // 1x4 分段条片，使彩纸与线头带有自然弯曲弧度
  const geo = makeInstancedQuad(1, 1, 1, 4);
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
    rx[i] = rx[last]; ry[i] = ry[last]; rz[i] = rz[last];
    vrx[i] = vrx[last]; vry[i] = vry[last]; vrz[i] = vrz[last];
    sx[i] = sx[last]; sy[i] = sy[last]; bend[i] = bend[last];
    fr[i] = fr[last]; fg[i] = fg[last]; fb[i] = fb[last];
    br[i] = br[last]; bg[i] = bg[last]; bb[i] = bb[last];
    mode[i] = mode[last];
  }

  function spawn(
    x, y, z, vxx, vyy, vzz,
    lifeSec, gravVal, dragVal, turbVal,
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
        vy[i] += _turb.y * tb * 0.45;
        vz[i] += _turb.z * tb;
      }

      vy[i] += grav[i] * dt;
      if (drag[i] > 0) {
        const damp = Math.exp(-drag[i] * dt);
        vx[i] *= damp;
        vy[i] *= damp;
        vz[i] *= damp;
      }

      px[i] += vx[i] * dt;
      py[i] += vy[i] * dt;
      pz[i] += vz[i] * dt;

      rx[i] += vrx[i] * dt;
      ry[i] += vry[i] * dt;
      rz[i] += vrz[i] * dt;

      const al = evalAlphaCurve(0.05, 0.72, u);
      const scaleFade = u > 0.8 ? 1 - (u - 0.8) * 1.8 : 1;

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

function createRingPool() {
  const cap = MAX_RINGS;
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

  // PlaneGeometry(2, 2) 使顶点范围在 [-1, 1]，着色器按半径缩放铺在 XZ 平面
  const geo = makeInstancedQuad(2, 2);
  geo.setAttribute('aPos', posAttr);
  geo.setAttribute('aColor', colAttr);
  geo.setAttribute('aRing', ringAttr);

  const mat = createRingMaterial();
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
    const i = count < cap ? count++ : 0;
    age[i] = 0; life[i] = lifeSec;
    px[i] = x; py[i] = y; pz[i] = z;
    rStart[i] = rad0; rEnd[i] = rad1;
    cr[i] = r; cg[i] = g; cb[i] = b;
    aMax[i] = alphaVal;
    phase[i] = Math.random() * Math.PI * 2;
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
      // 快速爆发再缓减速扩散
      const easeOut = 1 - Math.pow(1 - u, 3);
      const rad = rStart[i] + (rEnd[i] - rStart[i]) * easeOut;
      const al = aMax[i] * (1 - u) * (1 - u * 0.5) * smoothstep01(u / 0.08);

      const i3 = i * 3;
      const i4 = i * 4;
      gpuPos[i3] = px[i]; gpuPos[i3 + 1] = py[i]; gpuPos[i3 + 2] = pz[i];
      gpuCol[i4] = cr[i]; gpuCol[i4 + 1] = cg[i]; gpuCol[i4 + 2] = cb[i]; gpuCol[i4 + 3] = al;
      gpuRing[i4] = rad;
      gpuRing[i4 + 1] = u;
      gpuRing[i4 + 2] = phase[i];
      gpuRing[i4 + 3] = thick[i] * (1 - u * 0.45);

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

function createMotesPool(moteTex) {
  const cap = MAX_MOTES;
  const gpuOrigin = new Float32Array(cap * 3);
  const gpuBox = new Float32Array(cap * 3);
  const gpuSeed = new Float32Array(cap * 4);
  const gpuCol = new Float32Array(cap * 3);

  const originAttr = new THREE.InstancedBufferAttribute(gpuOrigin, 3);
  const boxAttr = new THREE.InstancedBufferAttribute(gpuBox, 3);
  const seedAttr = new THREE.InstancedBufferAttribute(gpuSeed, 4);
  const colAttr = new THREE.InstancedBufferAttribute(gpuCol, 3);

  const geo = makeInstancedQuad(1, 1);
  geo.setAttribute('aOrigin', originAttr);
  geo.setAttribute('aBoxHalf', boxAttr);
  geo.setAttribute('aSeed', seedAttr);
  geo.setAttribute('aColor', colAttr);

  const mat = createMotesMaterial(moteTex);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.visible = false;

  let count = 0;

  function addZone(center, size, n, color) {
    const cx = center.x, cy = center.y, cz = center.z;
    const hx = Math.max(0.5, size.x * 0.5);
    const hy = Math.max(0.5, size.y * 0.5);
    const hz = Math.max(0.5, size.z * 0.5);
    const target = Math.min(cap, count + Math.max(0, Math.floor(n)));
    if (target <= count) return;

    const start = count;
    for (let i = start; i < target; i++) {
      const i3 = i * 3;
      const i4 = i * 4;
      gpuOrigin[i3] = cx; gpuOrigin[i3 + 1] = cy; gpuOrigin[i3 + 2] = cz;
      gpuBox[i3] = hx; gpuBox[i3 + 1] = hy; gpuBox[i3 + 2] = hz;
      gpuSeed[i4] = Math.random() * 100.0;
      gpuSeed[i4 + 1] = rand(0.35, 0.95);
      gpuSeed[i4 + 2] = rand(0.035, 0.088);
      gpuSeed[i4 + 3] = rand(1.1, 2.8);
      const lum = rand(0.85, 1.45);
      gpuCol[i3] = color.r * lum;
      gpuCol[i3 + 1] = color.g * lum;
      gpuCol[i3 + 2] = color.b * lum;
    }
    count = target;
    geo.instanceCount = count;
    mesh.visible = count > 0;
    originAttr.needsUpdate = true;
    boxAttr.needsUpdate = true;
    seedAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  }

  function update(time) {
    if (count > 0) mat.uniforms.uTime.value = time;
  }

  function clear() {
    count = 0;
    geo.instanceCount = 0;
    mesh.visible = false;
  }

  return { mesh, addZone, update, clear };
}

// ======================== 池化带状拖尾 ========================

function createTrailPool() {
  const slots = [];
  const vertCount = TRAIL_PTS * 2;
  const idxCount = (TRAIL_PTS - 1) * 6;
  const sharedIndices = new Uint16Array(idxCount);
  for (let i = 0; i < TRAIL_PTS - 1; i++) {
    const o = i * 6;
    const v = i * 2;
    sharedIndices[o] = v;
    sharedIndices[o + 1] = v + 1;
    sharedIndices[o + 2] = v + 2;
    sharedIndices[o + 3] = v + 1;
    sharedIndices[o + 4] = v + 3;
    sharedIndices[o + 5] = v + 2;
  }

  for (let s = 0; s < MAX_TRAILS; s++) {
    const posArr = new Float32Array(vertCount * 3);
    const tanArr = new Float32Array(vertCount * 3);
    const sideArr = new Float32Array(vertCount);
    const dataArr = new Float32Array(vertCount * 2);
    for (let i = 0; i < TRAIL_PTS; i++) {
      sideArr[i * 2] = -1;
      sideArr[i * 2 + 1] = 1;
    }

    const posAttr = new THREE.BufferAttribute(posArr, 3);
    const tanAttr = new THREE.BufferAttribute(tanArr, 3);
    const sideAttr = new THREE.BufferAttribute(sideArr, 1);
    const dataAttr = new THREE.BufferAttribute(dataArr, 2);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    tanAttr.setUsage(THREE.DynamicDrawUsage);
    dataAttr.setUsage(THREE.DynamicDrawUsage);

    const geo = new THREE.BufferGeometry();
    geo.setIndex(new THREE.BufferAttribute(sharedIndices, 1));
    geo.setAttribute('position', posAttr);
    geo.setAttribute('aTangent', tanAttr);
    geo.setAttribute('aSide', sideAttr);
    geo.setAttribute('aData', dataAttr);
    geo.setDrawRange(0, 0);

    const mat = createTrailMaterial();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    mesh.visible = false;

    slots.push({
      mesh, geo, mat,
      posAttr, tanAttr, dataAttr,
      posArr, tanArr, dataArr,
      px: new Float32Array(TRAIL_PTS),
      py: new Float32Array(TRAIL_PTS),
      pz: new Float32Array(TRAIL_PTS),
      age: new Float32Array(TRAIL_PTS),
      count: 0,
      active: false,
      stopped: false,
      target: null,
      width: 0.16,
      life: 0.32,
      sampleAcc: 0,
      serial: 0,
    });
  }

  let nextSerial = 1;

  function acquire(object3d, color, width, life) {
    let pick = null;
    for (let i = 0; i < slots.length; i++) {
      if (!slots[i].active) { pick = slots[i]; break; }
    }
    if (!pick) {
      // 若池满，优先复用已停止的最旧拖尾，否则复用最旧的
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i];
        if (!pick || (s.stopped && !pick.stopped) || (s.stopped === pick.stopped && s.serial < pick.serial)) {
          pick = s;
        }
      }
    }

    pick.active = true;
    pick.stopped = false;
    pick.target = object3d;
    pick.width = Math.max(0.02, width);
    pick.life = Math.max(0.05, life);
    pick.count = 0;
    pick.sampleAcc = 0;
    pick.serial = nextSerial++;
    pick.mat.uniforms.uColor.value.copy(color);
    pick.mesh.visible = false;
    pick.geo.setDrawRange(0, 0);

    object3d.getWorldPosition(_v0);
    pick.px[0] = _v0.x; pick.py[0] = _v0.y; pick.pz[0] = _v0.z; pick.age[0] = 0;
    pick.count = 1;

    const mySerial = pick.serial;
    return {
      stop() {
        if (pick.serial === mySerial) {
          pick.stopped = true;
          pick.target = null;
        }
      },
    };
  }

  function update(dt) {
    for (let s = 0; s < slots.length; s++) {
      const tr = slots[s];
      if (!tr.active) continue;

      // 推进所有节点寿命，丢弃尾部过期点
      let n = tr.count;
      for (let i = 0; i < n; i++) tr.age[i] += dt;
      while (n > 0 && tr.age[n - 1] >= tr.life) n--;
      tr.count = n;

      // 跟随目标采样新点
      if (!tr.stopped && tr.target) {
        tr.target.getWorldPosition(_v0);
        tr.sampleAcc += dt;
        if (tr.count === 0) {
          tr.px[0] = _v0.x; tr.py[0] = _v0.y; tr.pz[0] = _v0.z; tr.age[0] = 0;
          tr.count = 1;
        } else {
          const dx = _v0.x - tr.px[0];
          const dy = _v0.y - tr.py[0];
          const dz = _v0.z - tr.pz[0];
          const distSq = dx * dx + dy * dy + dz * dz;
          if (distSq >= 0.0036 || (distSq >= 0.0001 && tr.sampleAcc >= 0.022)) {
            tr.sampleAcc = 0;
            const newCount = Math.min(TRAIL_PTS, tr.count + 1);
            for (let i = newCount - 1; i >= 1; i--) {
              tr.px[i] = tr.px[i - 1];
              tr.py[i] = tr.py[i - 1];
              tr.pz[i] = tr.pz[i - 1];
              tr.age[i] = tr.age[i - 1];
            }
            tr.px[0] = _v0.x; tr.py[0] = _v0.y; tr.pz[0] = _v0.z; tr.age[0] = 0;
            tr.count = newCount;
          } else {
            // 头部始终紧贴目标位置
            tr.px[0] = _v0.x; tr.py[0] = _v0.y; tr.pz[0] = _v0.z; tr.age[0] = 0;
          }
        }
      }

      if (tr.count < 2) {
        tr.mesh.visible = false;
        if (tr.stopped && tr.count === 0) tr.active = false;
        continue;
      }

      // 原地写入顶点与切线缓冲区
      const cnt = tr.count;
      const invLife = 1 / tr.life;
      const halfW = tr.width * 0.5;
      const posArr = tr.posArr;
      const tanArr = tr.tanArr;
      const dataArr = tr.dataArr;

      for (let i = 0; i < cnt; i++) {
        const prev = i > 0 ? i - 1 : 0;
        const next = i < cnt - 1 ? i + 1 : cnt - 1;
        let tx = tr.px[next] - tr.px[prev];
        let ty = tr.py[next] - tr.py[prev];
        let tz = tr.pz[next] - tr.pz[prev];
        const tl = Math.hypot(tx, ty, tz);
        if (tl > 0.0001) {
          tx /= tl; ty /= tl; tz /= tl;
        } else {
          tx = 0; ty = 1; tz = 0;
        }

        const ratio = clamp01(tr.age[i] * invLife);
        const w = halfW * (1 - ratio * 0.85);
        const v0 = i * 2;
        const p0 = v0 * 3;
        const p1 = (v0 + 1) * 3;
        const d0 = v0 * 2;
        const d1 = (v0 + 1) * 2;

        posArr[p0] = tr.px[i]; posArr[p0 + 1] = tr.py[i]; posArr[p0 + 2] = tr.pz[i];
        posArr[p1] = tr.px[i]; posArr[p1 + 1] = tr.py[i]; posArr[p1 + 2] = tr.pz[i];
        tanArr[p0] = tx; tanArr[p0 + 1] = ty; tanArr[p0 + 2] = tz;
        tanArr[p1] = tx; tanArr[p1 + 1] = ty; tanArr[p1 + 2] = tz;
        dataArr[d0] = ratio; dataArr[d0 + 1] = w;
        dataArr[d1] = ratio; dataArr[d1 + 1] = w;
      }

      tr.geo.setDrawRange(0, (cnt - 1) * 6);
      setAttrRange(tr.posAttr, cnt * 6);
      setAttrRange(tr.tanAttr, cnt * 6);
      setAttrRange(tr.dataAttr, cnt * 4);
      tr.mesh.visible = true;
    }
  }

  function clear() {
    for (let i = 0; i < slots.length; i++) {
      const tr = slots[i];
      tr.active = false;
      tr.stopped = true;
      tr.target = null;
      tr.count = 0;
      tr.mesh.visible = false;
      tr.geo.setDrawRange(0, 0);
    }
  }

  return { slots, acquire, update, clear };
}

// ======================== 主入口 createFx ========================

export function createFx(scene) {
  let currentScene = scene || null;
  let elapsed = 0;

  // 共享程序化纹理与材质（跨章节复用，userData.shared = true）
  const alphaAtlas = makeAlphaAtlas();
  const addAtlas = makeAddAtlas();
  const moteTex = makeMoteTexture();
  const threadTex = makeThreadTextures();

  const threadMat = new THREE.MeshStandardMaterial({
    map: threadTex.map,
    bumpMap: threadTex.bumpMap,
    bumpScale: 0.018,
    roughness: 0.86,
    metalness: 0.0,
    emissive: new THREE.Color(0x2e1106),
    emissiveIntensity: 0.65,
  });

  // 池化渲染节点统一挂在 fxRoot 下
  const fxRoot = new THREE.Group();
  fxRoot.name = 'fx_pooled_root';

  const alphaPool = createAlphaPool(alphaAtlas);
  const addPool = createAddPool(addAtlas);
  const tumblePool = createTumblePool();
  const ringPool = createRingPool();
  const motesPool = createMotesPool(moteTex);
  const trailPool = createTrailPool();

  fxRoot.add(alphaPool.mesh, addPool.mesh, tumblePool.mesh, ringPool.mesh, motesPool.mesh);
  for (let i = 0; i < trailPool.slots.length; i++) {
    fxRoot.add(trailPool.slots[i].mesh);
  }
  markShared(fxRoot);
  if (currentScene) currentScene.add(fxRoot);

  // 动态创建的缝衣线与磁力光束列表（每帧更新振动/脉冲，换场景自动清理）
  const activeThreads = [];
  const activeBeams = [];

  // ---------------- 缝衣线（悬链线细管 + 棉线螺旋纹理 + 绷紧抖动） ----------------

  function createThreadHandle() {
    const rings = THREAD_SEGS + 1;
    const cols = THREAD_RADIAL + 1;
    const vCount = rings * cols;
    const posArr = new Float32Array(vCount * 3);
    const normArr = new Float32Array(vCount * 3);
    const uvArr = new Float32Array(vCount * 2);
    const idxArr = new Uint16Array(THREAD_SEGS * THREAD_RADIAL * 6);

    let ptr = 0;
    for (let i = 0; i < THREAD_SEGS; i++) {
      for (let j = 0; j < THREAD_RADIAL; j++) {
        const a = i * cols + j;
        const b = (i + 1) * cols + j;
        const c = (i + 1) * cols + (j + 1);
        const d = i * cols + (j + 1);
        idxArr[ptr++] = a; idxArr[ptr++] = b; idxArr[ptr++] = d;
        idxArr[ptr++] = b; idxArr[ptr++] = c; idxArr[ptr++] = d;
      }
    }

    // 预填静态 U 与初始 V
    for (let i = 0; i < rings; i++) {
      const v = i / THREAD_SEGS;
      for (let j = 0; j < cols; j++) {
        const u = j / THREAD_RADIAL;
        const o = (i * cols + j) * 2;
        uvArr[o] = u;
        uvArr[o + 1] = v;
      }
    }

    const posAttr = new THREE.BufferAttribute(posArr, 3);
    const normAttr = new THREE.BufferAttribute(normArr, 3);
    const uvAttr = new THREE.BufferAttribute(uvArr, 2);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    normAttr.setUsage(THREE.DynamicDrawUsage);
    uvAttr.setUsage(THREE.DynamicDrawUsage);

    const geo = new THREE.BufferGeometry();
    geo.setIndex(new THREE.BufferAttribute(idxArr, 1));
    geo.setAttribute('position', posAttr);
    geo.setAttribute('normal', normAttr);
    geo.setAttribute('uv', uvAttr);

    const mesh = new THREE.Mesh(geo, threadMat);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.visible = false;
    mesh.userData.shared = true; // 防止 stage.clear 误释放共享材质

    if (currentScene) currentScene.add(mesh);

    // 预分配每根线的状态与脊柱缓存（零 GC）
    const endA = new THREE.Vector3();
    const endB = new THREE.Vector3();
    const spineX = new Float32Array(rings);
    const spineY = new Float32Array(rings);
    const spineZ = new Float32Array(rings);
    const cosR = new Float32Array(cols);
    const sinR = new Float32Array(cols);
    for (let j = 0; j < cols; j++) {
      const ang = (j / THREAD_RADIAL) * Math.PI * 2;
      cosR[j] = Math.cos(ang);
      sinR[j] = Math.sin(ang);
    }

    let slackVal = 0;
    let prevSlack = 0.2;
    let prevDist = 0;
    let vibAmp = 0;
    let vibPhase = Math.random() * 6.28;
    let hasEndpoints = false;
    let disposed = false;

    const RADIUS = 0.024;

    function rebuild() {
      if (disposed || !hasEndpoints) return;
      const dx = endB.x - endA.x;
      const dy = endB.y - endA.y;
      const dz = endB.z - endA.z;
      const dist = Math.hypot(dx, dy, dz);

      if (dist < 0.002) {
        posArr.fill(0);
        for (let k = 0; k < vCount; k++) {
          posArr[k * 3] = endA.x;
          posArr[k * 3 + 1] = endA.y;
          posArr[k * 3 + 2] = endA.z;
        }
        posAttr.needsUpdate = true;
        return;
      }

      // 弦方向与横向振动轴
      const invD = 1 / dist;
      const cdx = dx * invD, cdy = dy * invD, cdz = dz * invD;
      // 找一根与弦垂直的参考轴
      let rx, ry, rz;
      if (Math.abs(cdy) < 0.94) {
        // cross(chord, up)
        rx = -cdz; ry = 0; rz = cdx;
      } else {
        rx = 0; ry = cdz; rz = -cdy;
      }
      const rl = Math.hypot(rx, ry, rz) || 1;
      rx /= rl; ry /= rl; rz /= rl;
      // 第二垂直轴 bx = cross(chord, r)
      const bx = cdy * rz - cdz * ry;
      const by = cdz * rx - cdx * rz;
      const bz = cdx * ry - cdy * rx;

      const sagAmp = slackVal > 0.0005 ? slackVal * Math.min(dist * 0.55, 3.2) : 0;
      const vib = vibAmp;
      const w1 = Math.sin(elapsed * 54 + vibPhase);
      const w2 = Math.sin(elapsed * 92 + vibPhase * 1.7) * 0.35;
      const w3 = Math.cos(elapsed * 43 + vibPhase * 0.8) * 0.45;

      // 1. 生成悬链线 + 绷紧琴弦抖动脊柱
      for (let i = 0; i < rings; i++) {
        const t = i / THREAD_SEGS;
        const cat = CAT_TABLE[i];
        let x = endA.x + dx * t;
        let y = endA.y + dy * t - sagAmp * cat;
        let z = endA.z + dz * t;

        if (vib > 0.0004) {
          const s1 = Math.sin(Math.PI * t);
          const s2 = Math.sin(Math.PI * 2 * t);
          const off1 = vib * (s1 * w1 + s2 * w2);
          const off2 = vib * s1 * w3;
          x += rx * off1 + bx * off2;
          y += ry * off1 + by * off2;
          z += rz * off1 + bz * off2;
        }
        spineX[i] = x; spineY[i] = y; spineZ[i] = z;
      }

      // 2. 平行传输标架扫掠圆管（避免垂直悬垂时扭结）
      let nx = rx, ny = ry, nz = rz;
      const vScale = Math.max(2.0, dist * 5.2);

      for (let i = 0; i < rings; i++) {
        const i0 = i > 0 ? i - 1 : 0;
        const i1 = i < THREAD_SEGS ? i + 1 : THREAD_SEGS;
        let tx = spineX[i1] - spineX[i0];
        let ty = spineY[i1] - spineY[i0];
        let tz = spineZ[i1] - spineZ[i0];
        const tl = Math.hypot(tx, ty, tz) || 1;
        tx /= tl; ty /= tl; tz /= tl;

        // 将上一节法线正交投影到当前切平面
        const dotTN = tx * nx + ty * ny + tz * nz;
        nx -= tx * dotTN; ny -= ty * dotTN; nz -= tz * dotTN;
        const nl = Math.hypot(nx, ny, nz);
        if (nl > 0.0001) {
          nx /= nl; ny /= nl; nz /= nl;
        } else {
          nx = rx; ny = ry; nz = rz;
        }

        // 副法线 cross(T, N)
        const bnx = ty * nz - tz * ny;
        const bny = tz * nx - tx * nz;
        const bnz = tx * ny - ty * nx;

        const sx = spineX[i], sy = spineY[i], sz = spineZ[i];
        const vCoord = (i / THREAD_SEGS) * vScale;

        for (let j = 0; j < cols; j++) {
          const c = cosR[j];
          const s = sinR[j];
          const vxN = nx * c + bnx * s;
          const vyN = ny * c + bny * s;
          const vzN = nz * c + bnz * s;

          const idx = i * cols + j;
          const o3 = idx * 3;
          const o2 = idx * 2;
          posArr[o3] = sx + vxN * RADIUS;
          posArr[o3 + 1] = sy + vyN * RADIUS;
          posArr[o3 + 2] = sz + vzN * RADIUS;
          normArr[o3] = vxN;
          normArr[o3 + 1] = vyN;
          normArr[o3 + 2] = vzN;
          uvArr[o2 + 1] = vCoord;
        }
      }

      posAttr.needsUpdate = true;
      normAttr.needsUpdate = true;
      uvAttr.needsUpdate = true;
    }

    const entry = {
      mesh,
      update(dt) {
        if (disposed || !mesh.visible || !hasEndpoints) return;
        if (vibAmp > 0.0005) {
          vibAmp *= Math.exp(-7.2 * dt);
          if (vibAmp < 0.0005) vibAmp = 0;
          rebuild();
        }
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        mesh.visible = false;
        if (mesh.parent) mesh.parent.remove(mesh);
        geo.dispose();
        const idx = activeThreads.indexOf(entry);
        if (idx >= 0) activeThreads.splice(idx, 1);
      },
    };
    activeThreads.push(entry);

    return {
      set(a, b, slack = 0) {
        if (disposed) return;
        readVec3(a, endA);
        readVec3(b, endB);
        const s = Math.max(0, slack);
        const dist = endA.distanceTo(endB);

        // 从松弛骤然绷紧或距离突增时激发琴弦抖动
        if (s < 0.02 && prevSlack >= 0.02) {
          vibAmp = Math.min(0.11, vibAmp + 0.085);
        } else if (s < 0.02 && hasEndpoints && Math.abs(dist - prevDist) > 0.08) {
          vibAmp = Math.min(0.09, vibAmp + 0.035);
        } else if (s < 0.015 && vibAmp < 0.009) {
          vibAmp = 0.009; // 绷紧时的细微张力微颤
        }

        slackVal = s;
        prevSlack = s;
        prevDist = dist;
        hasEndpoints = true;
        rebuild();
      },
      get visible() {
        return mesh.visible;
      },
      set visible(v) {
        if (!disposed) mesh.visible = !!v;
      },
      dispose: entry.dispose,
    };
  }

  // ---------------- 磁力光束（5 条带噪声弯曲弧线 + 沿线流动光点） ----------------

  function createMagnetBeamHandle() {
    const group = new THREE.Group();
    group.visible = false;
    group.userData.shared = true;

    // 1. 弧线几何（5 条 × 24 段，顶点双相机对齐）
    const ptsPerArc = BEAM_SEGS + 1;
    const vertsPerArc = ptsPerArc * 2;
    const totalVerts = BEAM_ARCS * vertsPerArc;
    const totalIndices = BEAM_ARCS * BEAM_SEGS * 6;

    const posArr = new Float32Array(totalVerts * 3);
    const tanArr = new Float32Array(totalVerts * 3);
    const sideArr = new Float32Array(totalVerts);
    const paramArr = new Float32Array(totalVerts * 4);
    const idxArr = new Uint16Array(totalIndices);

    let iPtr = 0;
    for (let a = 0; a < BEAM_ARCS; a++) {
      const baseV = a * vertsPerArc;
      const seed = (a * 0.37 + 0.13) % 1;
      const intensity = a === 0 ? 3.8 : (a % 2 === 1 ? 2.4 : 1.75); // HDR 1.5 - 4
      for (let s = 0; s < ptsPerArc; s++) {
        const u = s / BEAM_SEGS;
        const v0 = baseV + s * 2;
        const v1 = v0 + 1;
        sideArr[v0] = -1;
        sideArr[v1] = 1;
        const p0 = v0 * 4;
        const p1 = v1 * 4;
        paramArr[p0] = u; paramArr[p0 + 1] = 0.03; paramArr[p0 + 2] = intensity; paramArr[p0 + 3] = seed;
        paramArr[p1] = u; paramArr[p1 + 1] = 0.03; paramArr[p1 + 2] = intensity; paramArr[p1 + 3] = seed;
      }
      for (let s = 0; s < BEAM_SEGS; s++) {
        const v = baseV + s * 2;
        idxArr[iPtr++] = v; idxArr[iPtr++] = v + 1; idxArr[iPtr++] = v + 2;
        idxArr[iPtr++] = v + 1; idxArr[iPtr++] = v + 3; idxArr[iPtr++] = v + 2;
      }
    }

    const posAttr = new THREE.BufferAttribute(posArr, 3);
    const tanAttr = new THREE.BufferAttribute(tanArr, 3);
    const sideAttr = new THREE.BufferAttribute(sideArr, 1);
    const paramAttr = new THREE.BufferAttribute(paramArr, 4);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    tanAttr.setUsage(THREE.DynamicDrawUsage);
    paramAttr.setUsage(THREE.DynamicDrawUsage);

    const arcGeo = new THREE.BufferGeometry();
    arcGeo.setIndex(new THREE.BufferAttribute(idxArr, 1));
    arcGeo.setAttribute('position', posAttr);
    arcGeo.setAttribute('aTangent', tanAttr);
    arcGeo.setAttribute('aSide', sideAttr);
    arcGeo.setAttribute('aParams', paramAttr);

    const arcMat = createBeamArcMaterial();
    const arcMesh = new THREE.Mesh(arcGeo, arcMat);
    arcMesh.frustumCulled = false;
    arcMesh.renderOrder = 3;
    arcMesh.userData.shared = true;
    group.add(arcMesh);

    // 2. 沿弧线流动的高亮光点（InstancedBufferGeometry，1 次绘制调用）
    const beadPosArr = new Float32Array(BEAM_BEADS * 3);
    const beadMetaArr = new Float32Array(BEAM_BEADS * 4);
    const beadPosAttr = new THREE.InstancedBufferAttribute(beadPosArr, 3);
    const beadMetaAttr = new THREE.InstancedBufferAttribute(beadMetaArr, 4);
    beadPosAttr.setUsage(THREE.DynamicDrawUsage);
    beadMetaAttr.setUsage(THREE.DynamicDrawUsage);

    const beadGeo = makeInstancedQuad(1, 1);
    beadGeo.setAttribute('aPos', beadPosAttr);
    beadGeo.setAttribute('aMeta', beadMetaAttr);
    beadGeo.instanceCount = BEAM_BEADS;

    const beadMat = createBeamBeadMaterial(addAtlas);
    const beadMesh = new THREE.Mesh(beadGeo, beadMat);
    beadMesh.frustumCulled = false;
    beadMesh.renderOrder = 4;
    beadMesh.userData.shared = true;
    group.add(beadMesh);

    if (currentScene) currentScene.add(group);

    // 预分配每条弧线的脊柱坐标缓存，供流动光点精确插值
    const arcX = new Float32Array(BEAM_ARCS * ptsPerArc);
    const arcY = new Float32Array(BEAM_ARCS * ptsPerArc);
    const arcZ = new Float32Array(BEAM_ARCS * ptsPerArc);
    const beadArc = new Uint8Array(BEAM_BEADS);
    const beadPhase = new Float32Array(BEAM_BEADS);
    const beadSpeed = new Float32Array(BEAM_BEADS);
    const beadSize = new Float32Array(BEAM_BEADS);
    for (let k = 0; k < BEAM_BEADS; k++) {
      beadArc[k] = k % BEAM_ARCS;
      beadPhase[k] = (k / BEAM_BEADS + Math.random() * 0.08) % 1;
      beadSpeed[k] = rand(0.9, 1.85);
      beadSize[k] = k % BEAM_ARCS === 0 ? rand(0.11, 0.17) : rand(0.075, 0.13);
    }

    const fromP = new THREE.Vector3();
    const toP = new THREE.Vector3();
    let strengthVal = 1;
    let hasEndpoints = false;
    let disposed = false;

    function rebuild() {
      if (disposed || !hasEndpoints) return;
      const dx = toP.x - fromP.x;
      const dy = toP.y - fromP.y;
      const dz = toP.z - fromP.z;
      const dist = Math.hypot(dx, dy, dz);

      arcMat.uniforms.uTime.value = elapsed;
      arcMat.uniforms.uStrength.value = strengthVal;
      beadMat.uniforms.uStrength.value = strengthVal;

      if (dist < 0.005 || strengthVal <= 0.001) {
        arcMesh.visible = false;
        beadMesh.visible = false;
        return;
      }
      arcMesh.visible = true;
      beadMesh.visible = true;

      const invD = 1 / dist;
      const dirX = dx * invD, dirY = dy * invD, dirZ = dz * invD;

      // 构造稳定正交基底 (dir, right, up)
      let rx, ry, rz;
      if (Math.abs(dirY) < 0.94) {
        rx = -dirZ; ry = 0; rz = dirX;
      } else {
        rx = 0; ry = dirZ; rz = -dirY;
      }
      const rl = Math.hypot(rx, ry, rz) || 1;
      rx /= rl; ry /= rl; rz /= rl;
      const ux = dirY * rz - dirZ * ry;
      const uy = dirZ * rx - dirX * rz;
      const uz = dirX * ry - dirY * rx;

      const strClamp = Math.min(1.4, Math.max(0.15, strengthVal));
      const spanBow = Math.min(dist * 0.17, 1.05) * (0.48 + 0.52 * strClamp);

      // 计算 5 条磁力弧线脊柱与顶点
      for (let a = 0; a < BEAM_ARCS; a++) {
        const isCore = a === 0;
        const arcOff = a * ptsPerArc;
        const baseV = a * vertsPerArc;
        const spinDir = a % 2 === 0 ? 1 : -1;
        const theta0 = a * 1.256637 + elapsed * (isCore ? 1.6 : 2.1 * spinDir);
        const bowScale = isCore ? 0.14 : (0.55 + (a % 3) * 0.24);
        const noiseAmp = (isCore ? 0.08 : 0.16) * Math.min(1.0, dist * 0.22);
        const baseHalfW = (isCore ? 0.056 : 0.030) * (0.65 + 0.45 * strClamp);

        for (let s = 0; s < ptsPerArc; s++) {
          const t = s / BEAM_SEGS;
          const env = Math.sin(t * Math.PI);
          // 磁力偶极纺锤拱起 + 螺旋扭转
          const ang = theta0 + t * (isCore ? 2.2 : 3.4 * spinDir);
          const bow = spanBow * bowScale * env;
          // 多频有机电弧噪声
          const n1 = Math.sin(t * 11.5 - elapsed * 13.5 + a * 2.1);
          const n2 = Math.cos(t * 23.0 - elapsed * 21.0 + a * 3.7) * 0.48;
          const n3 = Math.sin(t * 17.0 + elapsed * 15.0 + a * 4.3) * 0.6;
          const offR = Math.cos(ang) * bow + (n1 + n2) * noiseAmp * env;
          const offU = Math.sin(ang) * bow + (n3 - n2 * 0.7) * noiseAmp * env;

          const px = fromP.x + dx * t + rx * offR + ux * offU;
          const py = fromP.y + dy * t + ry * offR + uy * offU;
          const pz = fromP.z + dz * t + rz * offR + uz * offU;

          arcX[arcOff + s] = px;
          arcY[arcOff + s] = py;
          arcZ[arcOff + s] = pz;

          const v0 = baseV + s * 2;
          const p0 = v0 * 3;
          const p1 = (v0 + 1) * 3;
          posArr[p0] = px; posArr[p0 + 1] = py; posArr[p0 + 2] = pz;
          posArr[p1] = px; posArr[p1 + 1] = py; posArr[p1 + 2] = pz;

          const w = baseHalfW * (0.45 + 0.65 * env);
          paramArr[v0 * 4 + 1] = w;
          paramArr[(v0 + 1) * 4 + 1] = w;
        }

        // 计算平滑切线
        for (let s = 0; s < ptsPerArc; s++) {
          const s0 = s > 0 ? s - 1 : 0;
          const s1 = s < BEAM_SEGS ? s + 1 : BEAM_SEGS;
          let tx = arcX[arcOff + s1] - arcX[arcOff + s0];
          let ty = arcY[arcOff + s1] - arcY[arcOff + s0];
          let tz = arcZ[arcOff + s1] - arcZ[arcOff + s0];
          const tl = Math.hypot(tx, ty, tz) || 1;
          tx /= tl; ty /= tl; tz /= tl;

          const v0 = baseV + s * 2;
          const p0 = v0 * 3;
          const p1 = (v0 + 1) * 3;
          tanArr[p0] = tx; tanArr[p0 + 1] = ty; tanArr[p0 + 2] = tz;
          tanArr[p1] = tx; tanArr[p1 + 1] = ty; tanArr[p1 + 2] = tz;
        }
      }

      posAttr.needsUpdate = true;
      tanAttr.needsUpdate = true;
      paramAttr.needsUpdate = true;

      // 更新沿弧线流动的青蓝 HDR 光点
      for (let k = 0; k < BEAM_BEADS; k++) {
        const a = beadArc[k];
        const u = (beadPhase[k] + elapsed * beadSpeed[k]) % 1;
        const fIdx = u * BEAM_SEGS;
        const i0 = Math.floor(fIdx);
        const i1 = i0 < BEAM_SEGS ? i0 + 1 : BEAM_SEGS;
        const frac = fIdx - i0;
        const arcOff = a * ptsPerArc;

        const bx = arcX[arcOff + i0] + (arcX[arcOff + i1] - arcX[arcOff + i0]) * frac;
        const by = arcY[arcOff + i0] + (arcY[arcOff + i1] - arcY[arcOff + i0]) * frac;
        const bz = arcZ[arcOff + i0] + (arcZ[arcOff + i1] - arcZ[arcOff + i0]) * frac;

        const endFade = Math.sin(u * Math.PI);
        const pulse = 0.78 + 0.28 * Math.sin(elapsed * 14 + k * 2.3);
        const k3 = k * 3;
        const k4 = k * 4;
        beadPosArr[k3] = bx; beadPosArr[k3 + 1] = by; beadPosArr[k3 + 2] = bz;
        beadMetaArr[k4] = beadSize[k] * (0.55 + 0.55 * endFade) * (0.7 + 0.35 * strClamp);
        beadMetaArr[k4 + 1] = (a === 0 ? 3.8 : 2.7) * pulse; // HDR 强度 2..4
        beadMetaArr[k4 + 2] = endFade * 0.95;
        beadMetaArr[k4 + 3] = 0;
      }

      beadPosAttr.needsUpdate = true;
      beadMetaAttr.needsUpdate = true;
    }

    const entry = {
      group,
      update() {
        if (disposed || !group.visible || !hasEndpoints) return;
        rebuild();
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        group.visible = false;
        if (group.parent) group.parent.remove(group);
        arcGeo.dispose();
        arcMat.dispose();
        beadGeo.dispose();
        beadMat.dispose();
        const idx = activeBeams.indexOf(entry);
        if (idx >= 0) activeBeams.splice(idx, 1);
      },
    };
    activeBeams.push(entry);

    return {
      set(from, to, strength = 1) {
        if (disposed) return;
        readVec3(from, fromP);
        readVec3(to, toP);
        strengthVal = Math.max(0, strength);
        hasEndpoints = true;
        rebuild();
      },
      get visible() {
        return group.visible;
      },
      set visible(v) {
        if (!disposed) group.visible = !!v;
      },
      dispose: entry.dispose,
    };
  }

  // ---------------- 对外特效方法 ----------------

  // 柔软灰棕色尘土团
  function dust(pos, amount = 1) {
    readVec3(pos, _v0);
    const n = Math.min(24, Math.max(2, Math.round(6 * amount)));
    const scale = 0.75 + Math.min(1.2, amount) * 0.35;
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = rand(0.35, 1.35) * scale;
      const shade = rand(0.84, 1.12);
      alphaPool.spawn(
        _v0.x + Math.cos(ang) * rand(0.02, 0.16),
        _v0.y + rand(0.04, 0.18),
        _v0.z + Math.sin(ang) * rand(0.02, 0.16),
        Math.cos(ang) * spd, rand(0.28, 0.95) * scale, Math.sin(ang) * spd,
        0, 0.15, 0,
        rand(0.45, 0.85), 3.1, 0.8,
        rand(0, 6.28), rand(-1.8, 1.8),
        rand(0.14, 0.24) * scale, rand(0.38, 0.56) * scale, rand(0.52, 0.74) * scale, 0.45,
        rand(0.34, 0.52), 0.12, 0.38,
        0.24 * shade, 0.19 * shade, 0.14 * shade,
        0.38 * shade, 0.33 * shade, 0.26 * shade,
        TILE_DUST
      );
    }
  }

  // 落地尘土圈（按落地力度扩展）
  function land(pos, strength = 0.5) {
    readVec3(pos, _v0);
    const s = clamp01(strength);
    const n = 7 + Math.round(s * 14);
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + rand(-0.22, 0.22);
      const spd = rand(1.1, 2.5 + s * 2.6);
      const shade = rand(0.82, 1.12);
      const sz = 0.7 + s * 0.65;
      alphaPool.spawn(
        _v0.x + Math.cos(ang) * 0.15,
        _v0.y + rand(0.05, 0.14),
        _v0.z + Math.sin(ang) * 0.15,
        Math.cos(ang) * spd, rand(0.22, 0.75 + s * 0.7), Math.sin(ang) * spd,
        0, -0.35, 0,
        rand(0.42, 0.78 + s * 0.25), 3.9, 1.0,
        rand(0, 6.28), rand(-2.4, 2.4),
        0.16 * sz, 0.42 * sz, 0.62 * sz, 0.35,
        rand(0.36, 0.56) * (0.65 + s * 0.45), 0.08, 0.32,
        0.25 * shade, 0.20 * shade, 0.15 * shade,
        0.40 * shade, 0.34 * shade, 0.27 * shade,
        i % 3 === 0 ? TILE_MIST : TILE_DUST
      );
    }
    if (s > 0.55) {
      // 重落地补一圈柔和地面气浪与细小碎屑火花
      ringPool.spawn(_v0.x, _v0.y + 0.04, _v0.z, 0.2, 1.1 + s * 0.9, 0.32, 0.85, 0.74, 0.58, 0.42, 0.22);
    }
  }

  // 冲刺气流与尘烟
  function dash(pos, dir) {
    readVec3(pos, _v0);
    readVec3(dir, _v1, 0, 0, -1);
    const len = _v1.length();
    if (len > 0.001) _v1.divideScalar(len);
    else _v1.set(0, 0, -1);

    // 垂直参考轴
    _v2.set(-_v1.z, 0, _v1.x);
    if (_v2.lengthSq() < 0.001) _v2.set(1, 0, 0);
    else _v2.normalize();

    // 反向喷射灰尘雾团
    for (let i = 0; i < 8; i++) {
      const side = rand(-0.32, 0.32);
      const up = rand(0.08, 0.62);
      const backSpd = rand(1.6, 3.8);
      const shade = rand(0.85, 1.12);
      alphaPool.spawn(
        _v0.x + _v2.x * side - _v1.x * 0.2,
        _v0.y + up,
        _v0.z + _v2.z * side - _v1.z * 0.2,
        -_v1.x * backSpd + _v2.x * rand(-0.8, 0.8),
        rand(0.15, 0.7),
        -_v1.z * backSpd + _v2.z * rand(-0.8, 0.8),
        0, 0.2, 0,
        rand(0.28, 0.52), 4.2, 0.9,
        rand(0, 6.28), rand(-3, 3),
        0.16, 0.36, 0.52, 0.35,
        rand(0.32, 0.48), 0.08, 0.35,
        0.29 * shade, 0.25 * shade, 0.20 * shade,
        0.44 * shade, 0.40 * shade, 0.35 * shade,
        i % 2 === 0 ? TILE_MIST : TILE_DUST
      );
    }

    // 亮气流速度线
    for (let i = 0; i < 9; i++) {
      const side = rand(-0.38, 0.38);
      const up = rand(0.18, 0.95);
      const backSpd = rand(5.5, 10.5);
      addPool.spawn(
        _v0.x + _v2.x * side - _v1.x * 0.1,
        _v0.y + up,
        _v0.z + _v2.z * side - _v1.z * 0.1,
        -_v1.x * backSpd + _v2.x * rand(-0.5, 0.5),
        rand(-0.3, 0.4),
        -_v1.z * backSpd + _v2.z * rand(-0.5, 0.5),
        0, 0, 0,
        rand(0.14, 0.26), 5.0, 0,
        0, 0,
        0, 0,
        0.08, 0.12, 0.04, 0.2,
        rand(0.6, 0.95), 0.08, 0.35,
        1.55, 1.48, 1.32,
        0.85, 0.78, 0.65,
        TILE_STREAK, 5.2, 0
      );
    }
  }

  // 拉长速度线火花（受重力并会弹跳，HDR 高亮）
  function sparks(pos, dir = null, n = 20) {
    readVec3(pos, _v0);
    const hasDir = dir != null;
    if (hasDir) {
      readVec3(dir, _v1, 0, 1, 0);
      const dl = _v1.length();
      if (dl > 0.001) _v1.divideScalar(dl);
      else _v1.set(0, 1, 0);
    }

    const count = Math.min(80, Math.max(1, Math.round(n)));
    // 撞击瞬时高光核
    addPool.spawn(
      _v0.x, _v0.y, _v0.z, 0, 0, 0, 0, 0, 0,
      0.09, 0, 0, 0, 0, 0, 0,
      0.16, 0.52, 0.06, 0.25,
      0.95, 0.05, 0.25,
      3.8, 2.7, 1.4, 1.8, 0.75, 0.15,
      TILE_ORB, 0, 0
    );

    for (let i = 0; i < count; i++) {
      // 随机球面方向
      const u = Math.random() * 2 - 1;
      const phi = Math.random() * Math.PI * 2;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      let vx = s * Math.cos(phi);
      let vy = u;
      let vz = s * Math.sin(phi);

      if (hasDir) {
        // 偏向 dir 方向锥形喷出，保留少量大角度跳弹
        const bias = i % 5 === 0 ? 0.5 : 1.6;
        vx += _v1.x * bias;
        vy += _v1.y * bias + 0.25;
        vz += _v1.z * bias;
        const l = Math.hypot(vx, vy, vz) || 1;
        vx /= l; vy /= l; vz /= l;
      } else {
        // 无方向时向上半球偏向迸发
        vy = Math.abs(vy) * 0.85 + 0.22;
        const l = Math.hypot(vx, vy, vz) || 1;
        vx /= l; vy /= l; vz /= l;
      }

      const spd = rand(3.2, 9.8);
      const hot = rand(0.85, 1.25);
      // 弹跳地面高度分布在接触面附近
      const flY = _v0.y - rand(0.06, 0.52);

      addPool.spawn(
        _v0.x + rand(-0.04, 0.04),
        _v0.y + rand(-0.04, 0.04),
        _v0.z + rand(-0.04, 0.04),
        vx * spd, vy * spd, vz * spd,
        0, -18.5, 0,
        rand(0.32, 0.78), 1.15, 1.4,
        rand(0.46, 0.68), flY,
        0, 0,
        rand(0.055, 0.095), rand(0.07, 0.11), 0.02, 0.18,
        1.0, 0.04, 0.5,
        4.2 * hot, 3.2 * hot, 1.5 * hot,
        2.2 * hot, 0.55 * hot, 0.06,
        TILE_SPARK, rand(3.8, 6.8), 26
      );
    }
  }

  // 彩色 HDR 爆发粒子
  function burst(pos, color = 0xffaa44, n = 24) {
    readVec3(pos, _v0);
    readColor(color, _c0, 0xffaa44);
    const count = Math.min(90, Math.max(1, Math.round(n)));

    // 提亮到 HDR 空间便于触发泛光
    const cr = _c0.r * 2.4;
    const cg = _c0.g * 2.4;
    const cb = _c0.b * 2.4;
    const hotR = cr * 0.7 + 1.1;
    const hotG = cg * 0.7 + 1.1;
    const hotB = cb * 0.7 + 1.1;

    addPool.spawn(
      _v0.x, _v0.y, _v0.z, 0, 0, 0, 0, 0, 0,
      0.13, 0, 0, 0, 0, 0, 0,
      0.18, 0.68, 0.05, 0.25,
      0.9, 0.05, 0.25,
      hotR, hotG, hotB, cr * 0.4, cg * 0.4, cb * 0.4,
      TILE_ORB, 0, 0
    );

    for (let i = 0; i < count; i++) {
      const u = Math.random() * 2 - 1;
      const phi = Math.random() * Math.PI * 2;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      const isStreak = i < count * 0.68;
      const spd = isStreak ? rand(2.6, 7.6) : rand(1.1, 3.8);
      const jitter = rand(0.82, 1.22);

      addPool.spawn(
        _v0.x + rand(-0.06, 0.06),
        _v0.y + rand(-0.06, 0.06),
        _v0.z + rand(-0.06, 0.06),
        s * Math.cos(phi) * spd,
        (u + 0.28) * spd,
        s * Math.sin(phi) * spd,
        0, isStreak ? -11.5 : -2.2, 0,
        isStreak ? rand(0.26, 0.58) : rand(0.38, 0.76),
        isStreak ? 2.4 : 3.2,
        isStreak ? 1.1 : 2.0,
        0, 0,
        rand(0, 6.28), rand(-4, 4),
        isStreak ? 0.07 : 0.09,
        isStreak ? 0.11 : 0.20,
        0.02, 0.22,
        1.0, 0.06, 0.42,
        hotR * jitter, hotG * jitter, hotB * jitter,
        cr * 0.55 * jitter, cg * 0.55 * jitter, cb * 0.55 * jitter,
        isStreak ? TILE_SPARK : (i % 3 === 0 ? TILE_STAR : TILE_ORB),
        isStreak ? rand(3.2, 5.4) : 0,
        isStreak ? 0 : 18
      );
    }
  }

  // 贴地冲击波环 + 扩散尘圈
  function shockwave(pos, radius = 4, color = 0xffaa44) {
    readVec3(pos, _v0);
    readColor(color, _c0, 0xffaa44);
    const rad = Math.max(0.6, radius);
    const yRing = _v0.y + 0.05;

    // 主 HDR 冲击波环 + 次级内回波环
    ringPool.spawn(_v0.x, yRing, _v0.z, 0.25, rad, 0.48, _c0.r * 2.5, _c0.g * 2.5, _c0.b * 2.5, 1.0, 0.18);
    ringPool.spawn(_v0.x, yRing + 0.01, _v0.z, 0.15, rad * 0.78, 0.56, _c0.r * 1.4 + 0.4, _c0.g * 1.4 + 0.4, _c0.b * 1.4 + 0.4, 0.65, 0.28);

    // 贴地向外卷起的尘土圈
    const dustN = Math.min(36, Math.max(14, Math.round(rad * 6)));
    for (let i = 0; i < dustN; i++) {
      const ang = (i / dustN) * Math.PI * 2 + rand(-0.12, 0.12);
      const spd = rad * rand(1.45, 2.25);
      const shade = rand(0.82, 1.15);
      alphaPool.spawn(
        _v0.x + Math.cos(ang) * 0.3,
        _v0.y + rand(0.06, 0.2),
        _v0.z + Math.sin(ang) * 0.3,
        Math.cos(ang) * spd, rand(0.35, 1.25), Math.sin(ang) * spd,
        0, -0.4, 0,
        rand(0.55, 1.05), 3.4, 1.3,
        rand(0, 6.28), rand(-3.0, 3.0),
        0.22, rand(0.52, 0.84), rand(0.75, 1.15), 0.38,
        rand(0.38, 0.58), 0.08, 0.35,
        0.26 * shade, 0.21 * shade, 0.16 * shade,
        0.42 * shade, 0.36 * shade, 0.29 * shade,
        i % 4 === 0 ? TILE_SMOKE : TILE_DUST
      );
    }
  }

  // 棉絮加线头（毛毡玩具风格炸散）
  function poof(pos) {
    readVec3(pos, _v0);

    // 1. 蓬松暖白棉絮团
    for (let i = 0; i < 18; i++) {
      const u = Math.random() * 2 - 1;
      const phi = Math.random() * Math.PI * 2;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      const spd = rand(1.4, 4.4);
      const warm = rand(0.92, 1.05);
      alphaPool.spawn(
        _v0.x + rand(-0.12, 0.12),
        _v0.y + rand(-0.12, 0.12),
        _v0.z + rand(-0.12, 0.12),
        s * Math.cos(phi) * spd,
        (u * 0.7 + 0.45) * spd,
        s * Math.sin(phi) * spd,
        0, -0.65, 0,
        rand(0.55, 1.05), 4.5, 1.5,
        rand(0, 6.28), rand(-2.8, 2.8),
        0.18, rand(0.42, 0.68), rand(0.58, 0.85), 0.35,
        rand(0.68, 0.88), 0.07, 0.35,
        0.88 * warm, 0.83 * warm, 0.74 * warm,
        0.72 * warm, 0.67 * warm, 0.58 * warm,
        TILE_COTTON
      );
    }

    // 2. 3D 翻飞的彩色缝衣线头
    for (let i = 0; i < 14; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = rand(1.8, 4.8);
      _c0.setHex(YARN_COLORS[i % YARN_COLORS.length]);
      tumblePool.spawn(
        _v0.x + rand(-0.1, 0.1),
        _v0.y + rand(-0.08, 0.12),
        _v0.z + rand(-0.1, 0.1),
        Math.cos(ang) * spd, rand(1.6, 4.6), Math.sin(ang) * spd,
        rand(0.75, 1.35), -4.2, 2.5, 2.1,
        rand(0, 6.28), rand(0, 6.28), rand(0, 6.28),
        rand(-8, 8), rand(-8, 8), rand(-8, 8),
        rand(0.024, 0.036), rand(0.22, 0.38), rand(0.18, 0.36),
        _c0.r, _c0.g, _c0.b,
        _c0.r * 0.82, _c0.g * 0.82, _c0.b * 0.82,
        1
      );
    }
  }

  // 金色小光点螺旋上升
  function collect(pos) {
    readVec3(pos, _v0);

    // 底部柔和金色光圈
    ringPool.spawn(_v0.x, _v0.y + 0.06, _v0.z, 0.12, 1.25, 0.36, 2.8, 2.0, 0.45, 0.85, 0.24);

    // 瞬时金光闪耀
    addPool.spawn(
      _v0.x, _v0.y + 0.15, _v0.z, 0, 0.5, 0, 0, 0, 0,
      0.22, 2.0, 0, 0, 0, 0, 3.0,
      0.16, 0.72, 0.08, 0.3,
      0.95, 0.08, 0.35,
      3.8, 3.0, 1.2, 2.0, 1.2, 0.2,
      TILE_STAR, 0, 0
    );

    // 螺旋上升的金色星点
    const n = 22;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + rand(-0.15, 0.15);
      const rad = rand(0.28, 0.78);
      const isStar = i % 2 === 0;
      const warm = rand(0.88, 1.2);
      addPool.spawn(
        _v0.x + Math.cos(ang) * rad * 0.35,
        _v0.y + rand(0.0, 0.28),
        _v0.z + Math.sin(ang) * rad * 0.35,
        0, rand(1.6, 3.2), 0,
        0, -0.45, 0,
        rand(0.62, 1.08), 0, 0,
        0, 0,
        rand(0, 6.28), rand(-3.5, 3.5),
        0.04, isStar ? rand(0.16, 0.26) : rand(0.09, 0.16), 0.02, 0.28,
        1.0, 0.08, 0.45,
        3.6 * warm, 2.75 * warm, 0.9 * warm,
        2.3 * warm, 1.35 * warm, 0.18 * warm,
        isStar ? TILE_STAR : TILE_ORB,
        0, rand(14, 24),
        rand(5.8, 9.6), rad, ang, _v0.x, _v0.z
      );
    }
  }

  // 有正反面翻转的 3D 彩纸
  function confetti(pos) {
    readVec3(pos, _v0);
    const n = 42;
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rSpd = rand(1.4, 5.2);
      const ci = i % CONFETTI_FRONT.length;
      _c0.setHex(CONFETTI_FRONT[ci]);
      _c1.setHex(CONFETTI_BACK[ci]);

      tumblePool.spawn(
        _v0.x + rand(-0.18, 0.18),
        _v0.y + rand(0.0, 0.25),
        _v0.z + rand(-0.18, 0.18),
        Math.cos(ang) * rSpd, rand(4.2, 8.6), Math.sin(ang) * rSpd,
        rand(1.6, 2.7), -3.5, 2.4, 3.0,
        rand(0, 6.28), rand(0, 6.28), rand(0, 6.28),
        rand(-11, 11), rand(-10, 10), rand(-11, 11),
        rand(0.09, 0.15), rand(0.06, 0.10), rand(0.08, 0.22),
        _c0.r * 1.15, _c0.g * 1.15, _c0.b * 1.15,
        _c1.r * 1.05, _c1.g * 1.05, _c1.b * 1.05,
        0
      );
    }
  }

  // 缓慢上升的柔和烟雾
  function smoke(pos) {
    readVec3(pos, _v0);
    const n = 6;
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const shade = rand(0.82, 1.15);
      alphaPool.spawn(
        _v0.x + Math.cos(ang) * rand(0.02, 0.18),
        _v0.y + rand(0.0, 0.16),
        _v0.z + Math.sin(ang) * rand(0.02, 0.18),
        Math.cos(ang) * rand(0.08, 0.32),
        rand(0.65, 1.25),
        Math.sin(ang) * rand(0.08, 0.32),
        0, 0.22, 0,
        rand(1.65, 2.55), 0.85, 1.35,
        rand(0, 6.28), rand(-0.9, 0.9),
        rand(0.22, 0.32), rand(0.68, 0.94), rand(1.05, 1.45), 0.55,
        rand(0.32, 0.48), 0.16, 0.42,
        0.13 * shade, 0.12 * shade, 0.11 * shade,
        0.28 * shade, 0.26 * shade, 0.24 * shade,
        TILE_SMOKE
      );
    }
  }

  function trail(object3d, opts = {}) {
    if (!object3d || typeof object3d.getWorldPosition !== 'function') {
      return { stop() {} };
    }
    readColor(opts.color, _c0, 0xffaa55);
    // 适当提升到轻 HDR，增强带状光感
    if (!Array.isArray(opts.color) && !ArrayBuffer.isView(opts.color)) _c0.multiplyScalar(1.45);
    const width = opts.width ?? 0.16;
    const life = opts.life ?? 0.32;
    return trailPool.acquire(object3d, _c0, width, life);
  }

  function motes(opts = {}) {
    readVec3(opts.center, _v0, 0, 3, 0);
    if (typeof opts.size === 'number') {
      _v1.set(opts.size, opts.size, opts.size);
    } else {
      readVec3(opts.size, _v1, 20, 10, 20);
    }
    const count = opts.count ?? 120;
    readColor(opts.color, _c0, 0xffe4b8);
    if (!Array.isArray(opts.color) && !ArrayBuffer.isView(opts.color)) _c0.multiplyScalar(1.35);
    motesPool.addZone(_v0, _v1, count, _c0);
  }

  function update(dt) {
    if (!(dt > 0)) return;
    const step = dt > 0.05 ? 0.05 : dt;
    elapsed += step;

    alphaPool.update(step, elapsed);
    addPool.update(step, elapsed);
    tumblePool.update(step, elapsed);
    ringPool.update(step);
    motesPool.update(elapsed);
    trailPool.update(step);

    for (let i = 0; i < activeThreads.length; i++) {
      activeThreads[i].update(step);
    }
    for (let i = 0; i < activeBeams.length; i++) {
      activeBeams[i].update();
    }
  }

  function setScene(newScene) {
    // 清理旧场景残留粒子与动态线束
    alphaPool.clear();
    addPool.clear();
    tumblePool.clear();
    ringPool.clear();
    motesPool.clear();
    trailPool.clear();

    for (let i = activeThreads.length - 1; i >= 0; i--) {
      activeThreads[i].dispose();
    }
    for (let i = activeBeams.length - 1; i >= 0; i--) {
      activeBeams[i].dispose();
    }

    currentScene = newScene || null;
    if (fxRoot.parent && fxRoot.parent !== currentScene) {
      fxRoot.parent.remove(fxRoot);
    }
    if (currentScene && fxRoot.parent !== currentScene) {
      currentScene.add(fxRoot);
    }
  }

  return {
    update,
    setScene,
    dust,
    land,
    dash,
    sparks,
    burst,
    shockwave,
    poof,
    collect,
    confetti,
    smoke,
    thread: createThreadHandle,
    magnetBeam: createMagnetBeamHandle,
    trail,
    motes,
  };
}
