// 渲染管线：分屏画进同一个 HDR 缓冲，然后整屏做一次 AO、微缩景深、泛光、调色。
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { ASSET_BASE, loadManifest } from './assets.js';

// 阴影：采样数加到 9，边缘淡出，像台灯这种大面积光源的软影子
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(
  /shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample[\s\S]*?\) \* 0\.2;/,
  `shadow = 0.0;
  for ( int i = 0; i < 9; i ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 9, phi ) * radius, shadowCoord.z ) );
  vec2 edge = abs( shadowCoord.xy - 0.5 ) * 2.0;
  shadow = mix( shadow / 9.0, 1.0, smoothstep( 0.88, 1.0, max( edge.x, edge.y ) ) );`,
);

// 画质阶梯：先降分辨率，再关 AO，最后关景深
const LADDER = [
  { quality: 'high', scale: 1, ao: true, dof: 43, shadow: 2048 },
  { quality: 'high', scale: 0.85, ao: true, dof: 43, shadow: 2048 },
  { quality: 'medium', scale: 0.8, ao: false, dof: 22, shadow: 2048 },
  { quality: 'medium', scale: 0.67, ao: false, dof: 22, shadow: 2048 },
  { quality: 'low', scale: 0.6, ao: false, dof: 0, shadow: 1024 },
];
const MAX_PIXELS = 1920 * 1200; // 4K 电视也只按 1080p 左右渲染
const MAX_COC = 0.0125; // 最大模糊半径，占屏高的比例

const DEFAULT_MOOD = {
  background: '#0b0d14', fog: ['#0b0d14', 30, 130], hemi: ['#4a5c86', '#3a2415', 0.5],
  sun: { color: '#ffd0a0', intensity: 3.4, dir: [0.55, 1, 0.35] },
  exposure: 1.1, bloom: { strength: 0.6, threshold: 1 }, dof: { focusRange: 4, strength: 1 },
  vignette: 0.35, tint: '#ffffff', env: 0.5,
};

const col = (c) => (Array.isArray(c) ? new THREE.Color(...c) : new THREE.Color(c)).toArray();
function flatten(m) {
  const f = {};
  if (m.background != null) f.background = col(m.background);
  if (m.fog) { f.fogColor = col(m.fog[0]); f.fog = [m.fog[1], m.fog[2]]; }
  if (m.hemi) { f.sky = col(m.hemi[0]); f.ground = col(m.hemi[1]); f.hemi = [m.hemi[2]]; }
  if (m.sun?.color != null) f.sunColor = col(m.sun.color);
  if (m.sun?.intensity != null) f.sun = [m.sun.intensity];
  if (m.sun?.dir) f.sunDir = new THREE.Vector3(...m.sun.dir).normalize().toArray();
  if (m.exposure != null) f.exposure = [m.exposure];
  if (m.bloom?.strength != null) f.bloom = [m.bloom.strength];
  if (m.bloom?.threshold != null) f.threshold = [m.bloom.threshold];
  if (m.dof?.focusRange != null) f.range = [m.dof.focusRange];
  if (m.dof?.strength != null) f.dof = [m.dof.strength];
  if (m.vignette != null) f.vignette = [m.vignette];
  if (m.tint != null) f.tint = col(m.tint);
  if (m.env != null) f.env = [m.env];
  return f;
}

// ---------- 着色器 ----------
const VERT = `out vec2 vUv; in vec3 position; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4( position.xy, 0., 1. ); }`;
const HEAD = `precision highp float; precision highp int; precision highp sampler2D;
in vec2 vUv; layout(location=0) out vec4 o;
uniform bool uSplit; uniform vec4 uCam[2]; uniform vec4 uProj[2];
int sideOf( vec2 uv ){ return uSplit && uv.x > .5 ? 1 : 0; }
vec2 limOf( int s ){ return uSplit ? ( s == 0 ? vec2( 0., .5 ) : vec2( .5, 1. ) ) : vec2( 0., 1. ); }
float linZ( float d, int s ){ vec4 c = uCam[s]; return c.x * c.y / ( c.y - d * ( c.y - c.x ) ); }
float ign( vec2 p ){ return fract( 52.9829189 * fract( dot( p, vec2( .06711056, .00583715 ) ) ) ); }
`;
const COC = `uniform float uRange, uMaxCoc;
float cocOf( float z, int s ){
  float x = z - uCam[s].z;
  x = x > 0. ? max( x - uRange * 1.4, 0. ) : min( x + uRange * .85, 0. );
  return clamp( x / z * 1.5, -1., 1. ) * uMaxCoc;
}`;

const AO = HEAD + `uniform sampler2D tDepth; uniform vec2 uTexel;
vec3 posAt( vec2 uv, int s ){
  float z = linZ( textureLod( tDepth, uv, 0. ).r, s );
  vec2 l = limOf( s ); vec2 n = vec2( ( uv.x - l.x ) / ( l.y - l.x ), uv.y ) * 2. - 1.;
  return vec3( n * uProj[s].xy * z, z );
}
void main(){
  int s = sideOf( vUv ); vec2 lim = limOf( s ) + vec2( 1., -1. ) * uTexel.x;
  vec3 P = posAt( vUv, s );
  if ( P.z > 90. ) { o = vec4( 1., P.z, 0., 1. ); return; }
  vec2 dx = vec2( uTexel.x, 0. ), dy = vec2( 0., uTexel.y );
  vec3 r = posAt( vUv + dx, s ) - P, l = P - posAt( vUv - dx, s ), u = posAt( vUv + dy, s ) - P, d = P - posAt( vUv - dy, s );
  vec3 N = normalize( cross( abs( u.z ) < abs( d.z ) ? u : d, abs( r.z ) < abs( l.z ) ? r : l ) );
  float phi = ign( gl_FragCoord.xy ) * 6.2831853, sum = 0.;
  const float R = 1.5; const int CNT = 11;
  vec2 rad = R / P.z / uProj[s].xy * .5; rad.x *= lim.y - lim.x > .6 ? 1. : .5;
  rad *= min( 1., .16 / rad.y );
  for ( int i = 0; i < CNT; i ++ ) {
    float a = ( float( i ) + .5 ) / float( CNT ), th = a * 6.2831853 * 3. + phi;
    vec2 q = vUv + vec2( cos( th ), sin( th ) ) * a * rad; q.x = clamp( q.x, lim.x, lim.y );
    vec3 v = posAt( q, s ) - P; float vv = dot( v, v ), f = max( 1. - vv / ( R * R ), 0. );
    sum += f * f * max( dot( v, N ) - .012 * P.z * .15 - .015, 0. ) / ( sqrt( vv ) + .08 );
  }
  float ao = clamp( 1. - sum * 5.5 / float( CNT ), 0., 1. );
  o = vec4( mix( ao, 1., smoothstep( 45., 90., P.z ) ), P.z, 0., 1. );
}`;
const AO_BLUR = HEAD + `uniform sampler2D tMap; uniform vec2 uTexel;
void main(){
  vec2 c = texture( tMap, vUv ).rg; float a = 0., w = 0.; vec2 lim = limOf( sideOf( vUv ) );
  for ( int y = -2; y < 2; y ++ ) for ( int x = -2; x < 2; x ++ ) {
    vec2 q = vUv + ( vec2( x, y ) + .5 ) * uTexel; q.x = clamp( q.x, lim.x + uTexel.x, lim.y - uTexel.x );
    vec2 t = texture( tMap, q ).rg; float k = max( 0., 1. - abs( t.g - c.g ) / ( .04 * c.g + .05 ) ) + 1e-4;
    a += t.r * k; w += k;
  }
  o = vec4( a / w, c.g, 0., 1. );
}`;
// 半分辨率颜色 + 带符号的模糊半径
const PRE = HEAD + COC + `uniform sampler2D tScene, tDepth, tAo; uniform vec2 uTexel; uniform float uAo;
void main(){
  int s = sideOf( vUv ); vec3 sum = vec3( 0. ); float w = 0., lo = 1., hi = -1.;
  for ( int i = 0; i < 4; i ++ ) {
    vec2 q = vUv + ( vec2( i & 1, i >> 1 ) - .5 ) * uTexel;
    vec3 c = min( texture( tScene, q ).rgb, vec3( 60. ) );
    float k = cocOf( linZ( textureLod( tDepth, q, 0. ).r, s ), s );
    lo = min( lo, k ); hi = max( hi, k );
    float g = 1. / ( 1. + max( c.r, max( c.g, c.b ) ) * .35 );
    sum += c * g; w += g;
  }
  sum /= w; sum *= mix( 1., texture( tAo, vUv ).r, uAo );
  o = vec4( sum, -lo > hi ? lo : hi );
}`;
// 圆盘采样，前景和背景分开累加，焦内不会漏到背景里
const kernel = (n) => {
  const pts = [[0, 0]];
  const rings = n > 30 ? [7, 14, 21] : [7, 14];
  rings.forEach((k, r) => {
    const rad = (r + 1) / rings.length;
    for (let i = 0; i < k; i++) { const a = (i / k) * Math.PI * 2 + r * 0.35; pts.push([Math.cos(a) * rad, Math.sin(a) * rad]); }
  });
  return pts;
};
const gather = (n) => {
  const pts = kernel(n);
  return HEAD + `uniform sampler2D tMap; uniform vec2 uTexel; uniform float uMaxCoc, uAspect;
const vec2 K[${pts.length}] = vec2[]( ${pts.map((p) => `vec2(${p[0].toFixed(5)},${p[1].toFixed(5)})`).join(',')} );
void main(){
  vec4 c = texture( tMap, vUv ); vec4 bg = vec4( 0. ), fg = vec4( 0. );
  vec2 lim = limOf( sideOf( vUv ) ) + vec2( .5, -.5 ) * uTexel.x; float m = uTexel.y * 2.;
  for ( int i = 0; i < ${pts.length}; i ++ ) {
    vec2 d = K[i] * uMaxCoc; float dist = length( d ); d.x /= uAspect;
    vec2 q = vUv + d; q.x = clamp( q.x, lim.x, lim.y );
    vec4 t = texture( tMap, q );
    float b = max( min( c.a, t.a ), 0. );
    float wb = clamp( ( b - dist + m ) / m, 0., 1. ), wf = clamp( ( - t.a - dist + m ) / m, 0., 1. ) * step( uTexel.y, - t.a );
    bg += vec4( t.rgb, 1. ) * wb; fg += vec4( t.rgb, 1. ) * wf;
  }
  bg.rgb /= bg.a + float( bg.a == 0. ); fg.rgb /= fg.a + float( fg.a == 0. );
  float a = min( 1., fg.a * 3.14159 / ${pts.length}. );
  o = vec4( mix( bg.rgb, fg.rgb, a ), a );
}`;
};
const TENT = HEAD + `uniform sampler2D tMap; uniform vec2 uTexel;
void main(){ vec2 l = limOf( sideOf( vUv ) ) + vec2( .5, -.5 ) * uTexel.x; vec4 s = vec4( 0. );
  for ( int i = 0; i < 4; i ++ ) { vec2 q = vUv + ( vec2( i & 1, i >> 1 ) - .5 ) * uTexel; q.x = clamp( q.x, l.x, l.y ); s += texture( tMap, q ); }
  o = s * .25; }`;
const DOWN = HEAD + `uniform sampler2D tMap; uniform vec2 uTexel; uniform float uThreshold;
vec3 S( vec2 q, vec2 l ){ q.x = clamp( q.x, l.x, l.y ); return texture( tMap, q ).rgb; }
void main(){ vec2 l = limOf( sideOf( vUv ) ) + vec2( .5, -.5 ) * uTexel.x, t = uTexel;
  vec3 c = S( vUv, l ) * .125;
  c += ( S( vUv + t * vec2( -1., -1. ), l ) + S( vUv + t * vec2( 1., -1. ), l ) + S( vUv + t * vec2( -1., 1. ), l ) + S( vUv + t, l ) ) * .125;
  c += ( S( vUv + t * vec2( -2., 0. ), l ) + S( vUv + t * vec2( 2., 0. ), l ) + S( vUv + t * vec2( 0., 2. ), l ) + S( vUv + t * vec2( 0., -2. ), l ) ) * .0625;
  c += ( S( vUv + t * vec2( -2., -2. ), l ) + S( vUv + t * vec2( 2., -2. ), l ) + S( vUv + t * vec2( -2., 2. ), l ) + S( vUv + t * 2., l ) ) * .03125;
  if ( uThreshold > 0. ) { // 软阈值：只有真正发亮的东西才泛光
    float b = max( c.r, max( c.g, c.b ) ), k = uThreshold * .4, s = clamp( b - uThreshold + k, 0., 2. * k );
    c *= max( b - uThreshold, s * s / ( 4. * k + 1e-4 ) ) / max( b, 1e-4 );
    c = min( c, vec3( 24. ) );
  }
  o = vec4( c, 1. ); }`;
const UP = HEAD + `uniform sampler2D tMap, tAdd; uniform vec2 uTexel; uniform float uMix;
vec3 S( vec2 q, vec2 l ){ q.x = clamp( q.x, l.x, l.y ); return texture( tMap, q ).rgb; }
void main(){ vec2 l = limOf( sideOf( vUv ) ) + vec2( .5, -.5 ) * uTexel.x, t = uTexel;
  vec3 c = S( vUv, l ) * 4.;
  c += ( S( vUv + vec2( t.x, 0. ), l ) + S( vUv - vec2( t.x, 0. ), l ) + S( vUv + vec2( 0., t.y ), l ) + S( vUv - vec2( 0., t.y ), l ) ) * 2.;
  c += S( vUv + t, l ) + S( vUv - t, l ) + S( vUv + vec2( t.x, -t.y ), l ) + S( vUv + vec2( -t.x, t.y ), l );
  o = vec4( texture( tAdd, vUv ).rgb + c / 16. * uMix, 1. ); }`;
const FINAL = HEAD + COC + `uniform sampler2D tScene, tDepth, tAo, tDof, tBloom;
uniform vec2 uTexel, uOut; uniform float uAo, uDof, uBloom, uExposure, uVignette, uTime, uSharp; uniform vec3 uTint;
#include <tonemapping_pars_fragment>
float hash( vec2 p ){ vec3 q = fract( vec3( p.xyx ) * .1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
void main(){
  int s = sideOf( vUv ); vec2 l = limOf( s );
  vec3 c = texture( tScene, vUv ).rgb;
  if ( uSharp > 0. ) {
    vec3 n = texture( tScene, vUv + vec2( uTexel.x, 0. ) ).rgb + texture( tScene, vUv - vec2( uTexel.x, 0. ) ).rgb
      + texture( tScene, vUv + vec2( 0., uTexel.y ) ).rgb + texture( tScene, vUv - vec2( 0., uTexel.y ) ).rgb;
    c = max( c + clamp( ( c - n * .25 ) * uSharp, - c * .25, c * .25 ), 0. );
  }
  c *= mix( 1., texture( tAo, vUv ).r, uAo );
  if ( uDof > 0. ) {
    float k = cocOf( linZ( texture( tDepth, vUv ).r, s ), s ), px = 1. / uOut.y;
    vec4 d = texture( tDof, vUv ); float f = smoothstep( px * .8, px * 3., k );
    c = mix( c, d.rgb, f + d.a - f * d.a );
  }
  c += texture( tBloom, vUv ).rgb * uBloom;
  vec2 p = vec2( ( vUv.x - l.x ) / ( l.y - l.x ), vUv.y ) - .5;
  c *= mix( 1., smoothstep( .95, .25, length( p * vec2( .95, 1.05 ) ) ), uVignette );
  // AgX：高光自然褪色，饱和的漆不会糊成一块；再补一点反差和饱和度
  c = AgXToneMapping( c * uTint * uExposure * 1.5 );
  c = mix( vec3( dot( c, vec3( .2126, .7152, .0722 ) ) ), c, 1.2 );
  c = pow( max( c, 0. ), vec3( 1.42 ) ) * 1.24;
  // 轻度调色：暗部偏冷、亮部偏暖
  float y = dot( c, vec3( .2126, .7152, .0722 ) );
  c += ( vec3( -.006, .0, .012 ) * ( 1. - y ) + vec3( .012, .003, -.012 ) * y ) * smoothstep( 0., .1, y );
  c = clamp( c, 0., 1. );
  c = mix( c * 12.92, 1.055 * pow( max( c, 1e-5 ), vec3( 1. / 2.4 ) ) - .055, step( .0031308, c ) );
  c += ( hash( gl_FragCoord.xy + fract( uTime ) * 517. ) - .5 ) * mix( .014, .007, y );
  if ( uSplit ) c *= smoothstep( .8, 1.8, abs( gl_FragCoord.x - uOut.x * .5 ) );
  o = vec4( c, 1. );
}`;

export function createStage(container = document.body) {
  const renderer = new THREE.WebGLRenderer({ antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.autoClear = false;
  renderer.info.autoReset = false;
  const canvas = renderer.domElement;
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  container.appendChild(canvas);
  const gl = renderer.getContext();

  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  scene.fog = new THREE.Fog(0, 1, 100);
  const hemi = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.radius = 2.6;
  sun.shadow.bias = -0.00012;
  sun.shadow.normalBias = 0.035;
  // 哨兵：每屏最后画。第一屏画完先不解析多重采样（three 解析后会丢弃缓冲）；第二屏画完关掉裁剪，一次解析整屏
  const sentinel = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ transparent: true, colorWrite: false, depthWrite: false, depthTest: false }));
  sentinel.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  sentinel.frustumCulled = false;
  sentinel.renderOrder = 1e9;
  // 背景：失焦的昏暗房间，台灯方向一团暖光、窗户方向一片冷光，不是一块纯黑
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uBg: { value: new THREE.Color() }, uSun: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uDir: { value: new THREE.Vector3(0, 1, 0) } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1. ); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform vec3 uBg, uSun, uSky, uDir;
      float blob( vec3 d, vec3 c, float k ){ return exp( ( dot( d, normalize( c ) ) - 1. ) * k ); }
      void main(){ vec3 d = normalize( vD );
        vec3 c = uBg * ( .75 + 1.1 * smoothstep( .5, -.1, d.y ) );
        float shelf = .55 + .45 * smoothstep( -.3, .3, sin( atan( d.x, d.z ) * 9. ) ) * smoothstep( .45, .1, abs( fract( d.y * 3.3 ) - .5 ) );
        c += uSun * ( blob( d, vec3( uDir.x, .28, uDir.z ), 7. ) * .02 + blob( d, vec3( .5, .16, -1. ), 26. ) * .014 ) * shelf;
        c += uSky * ( blob( d, vec3( -1., .34, -.75 ), 16. ) * .11 + blob( d, vec3( -.2, .1, -1. ), 5. ) * .02 ) * shelf;
        gl_FragColor = vec4( c, 1. ); }`,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -1e9;
  let holdResolve = false;
  sentinel.onAfterRender = () => { if (holdResolve) rt.scene.samples = 0; else renderer.state.setScissorTest(false); };
  const base = [hemi, sun, sun.target, sky, sentinel];
  for (const o of base) { o.userData.keep = true; scene.add(o); }

  // ---------- 氛围 ----------
  const mood = flatten(DEFAULT_MOOD);
  let from = null, to = null, moodT = 0, moodDur = 0;
  function setMood(m = {}, seconds = 0) {
    const f = flatten(m);
    if (seconds > 0) {
      from = {}; to = { ...(to ?? {}), ...f };
      for (const k in to) from[k] = mood[k].slice();
      moodT = 0; moodDur = seconds;
    } else {
      Object.assign(mood, structuredClone(f));
      if (to) for (const k in f) { delete to[k]; delete from[k]; }
    }
  }
  function stepMood(dt) {
    if (to) {
      moodT = Math.min(1, moodT + dt / moodDur);
      const e = moodT * moodT * (3 - 2 * moodT);
      for (const k in to) mood[k] = to[k].map((v, i) => from[k][i] + (v - from[k][i]) * e);
      if (moodT >= 1) from = to = null;
    }
    scene.background.fromArray(mood.background);
    scene.fog.color.fromArray(mood.fogColor);
    [scene.fog.near, scene.fog.far] = mood.fog;
    hemi.color.fromArray(mood.sky);
    hemi.groundColor.fromArray(mood.ground);
    hemi.intensity = mood.hemi[0];
    sun.color.fromArray(mood.sunColor);
    sun.intensity = mood.sun[0];
    scene.environmentIntensity = mood.env[0] * envGain;
    const su = sky.material.uniforms;
    su.uBg.value.fromArray(mood.background);
    su.uSun.value.copy(sun.color).multiplyScalar(sun.intensity);
    su.uSky.value.copy(hemi.color).multiplyScalar(hemi.intensity);
    su.uDir.value.fromArray(mood.sunDir);
  }

  // ---------- 环境反射：漆黑工坊里一盏台灯、一扇月光窗 ----------
  let envGain = 1, envTarget = null;
  function buildEnv(hdr) {
    const env = new THREE.Scene();
    const add = (geo, color, k, pos, look) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
      m.position.set(...pos);
      if (look) m.lookAt(0, 0, 0);
      env.add(m);
    };
    if (hdr) {
      // 照片当底，压暗后再叠台灯和窗光，保持夜里的气氛
      const d = hdr.image.data, half = hdr.type === THREE.HalfFloatType;
      let sum = 0, n = 0;
      for (let i = 0; i < d.length; i += 4 * 97) { const v = half ? THREE.DataUtils.fromHalfFloat(d[i + 1]) : d[i + 1]; sum += Math.min(v, 20); n++; }
      const k = 0.16 / Math.max(sum / n, 1e-3);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(20, 48, 24), new THREE.MeshBasicMaterial({ map: hdr, side: THREE.BackSide, color: new THREE.Color(1, 0.86, 0.72).multiplyScalar(k) }));
      env.add(ball);
    } else {
      const room = new THREE.Mesh(new THREE.BoxGeometry(24, 12, 24), ['#4a3a30', '#26303f', '#33291f', '#9a6a40', '#3a2d24', '#2b2f3c']
        .map((c) => new THREE.MeshBasicMaterial({ color: c, side: THREE.BackSide })));
      env.add(room);
      for (let i = 0; i < 11; i++) add(new THREE.BoxGeometry(1 + (i % 3), 1.5 + (i % 4) * 1.4, 1), ['#0c0a09', '#5a3c26', '#1b2636'][i % 3], 1, [Math.cos(i * 0.62) * 9.5, -3 + (i % 3), Math.sin(i * 0.62) * 9.5]);
    }
    add(new THREE.CircleGeometry(1.7, 32), '#ffc489', 30, [5, 5, 3.5], true); // 台灯
    add(new THREE.PlaneGeometry(9, 6), '#c98a55', 1.1, [7, 2.5, 8], true); // 被台灯照亮的墙
    add(new THREE.PlaneGeometry(7, 0.5), '#ffd7a8', 7, [-2, 5.4, -6], true); // 长条高光
    add(new THREE.PlaneGeometry(6, 0.8), '#d9a272', 1.6, [3, 0.6, -10], true); // 远处的架子
    for (const x of [-1.15, 1.15]) for (const y of [0, 2.3]) add(new THREE.PlaneGeometry(2, 2), '#86abff', 3.6, [-9, 0.6 + y, x + 1], true); // 窗格
    const pm = new THREE.PMREMGenerator(renderer);
    const t = pm.fromScene(env, 0.012);
    pm.dispose();
    env.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) m?.dispose?.(); });
    envTarget?.dispose();
    envTarget = t;
    t.texture.userData.shared = true;
    scene.environment = t.texture;
  }
  buildEnv(null);
  loadManifest().then(async (m) => {
    if (!m.hdri) return;
    try {
      const hdr = await new HDRLoader().loadAsync(`${ASSET_BASE}hdri/workshop_1k.hdr`);
      buildEnv(hdr);
      hdr.dispose();
    } catch { /* 用代码搭的环境 */ }
  });

  // ---------- 渲染目标 ----------
  const rt = { scene: null, half: null, dofA: null, dofB: null, ao: null, aoB: null, down: [], up: [] };
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  white.needsUpdate = true;
  let level = 0, W = 0, H = 0, outW = 0, outH = 0, dirty = true;
  const hdrTarget = (w, h) => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type: THREE.HalfFloatType, depthBuffer: false });

  function resize() {
    dirty = false;
    const cw = container.clientWidth || innerWidth, ch = container.clientHeight || innerHeight;
    const pr = Math.min(devicePixelRatio || 1, Math.sqrt(MAX_PIXELS / (cw * ch)));
    outW = Math.round(cw * pr); outH = Math.round(ch * pr);
    if (canvas.width !== outW || canvas.height !== outH) renderer.setSize(outW, outH, false);
    const k = LADDER[level].scale;
    const w = Math.round((outW * k) / 4) * 4, h = Math.round((outH * k) / 2) * 2;
    if (w === W && h === H) return;
    W = w; H = h;
    for (const t of [rt.scene, rt.half, rt.dofA, rt.dofB, rt.ao, rt.aoB, ...rt.down, ...rt.up]) { t?.depthTexture?.dispose(); t?.dispose(); }
    rt.scene = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) });
    const hw = W / 2, hh = H / 2;
    rt.half = hdrTarget(hw, hh); rt.dofA = hdrTarget(hw, hh); rt.dofB = hdrTarget(hw, hh);
    rt.ao = hdrTarget(hw, hh); rt.aoB = hdrTarget(hw, hh);
    rt.down = []; rt.up = [];
    for (let i = 1; i <= 6; i++) { rt.down.push(hdrTarget(hw >> i, hh >> i)); if (i < 6) rt.up.push(hdrTarget(hw >> i, hh >> i)); }
  }
  new ResizeObserver(() => { dirty = true; }).observe(container);

  // ---------- 后期 ----------
  const quadScene = new THREE.Scene(), quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const quad = new THREE.Mesh(tri);
  quad.frustumCulled = false;
  quadScene.add(quad);
  const shared = {
    uSplit: { value: false }, uCam: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uProj: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    uRange: { value: 4 }, uMaxCoc: { value: MAX_COC }, uAspect: { value: 1.7 },
  };
  const mat = (fragmentShader, uniforms) => new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    uniforms: { ...shared, uTexel: { value: new THREE.Vector2() }, ...Object.fromEntries(Object.entries(uniforms).map(([k, v]) => [k, { value: v }])) },
  });
  const m = {
    ao: mat(AO, { tDepth: null }),
    aoBlur: mat(AO_BLUR, { tMap: null }),
    pre: mat(PRE, { tScene: null, tDepth: null, tAo: null, uAo: 0 }),
    dof43: mat(gather(43), { tMap: null }),
    dof22: mat(gather(22), { tMap: null }),
    tent: mat(TENT, { tMap: null }),
    down: mat(DOWN, { tMap: null, uThreshold: 0 }),
    up: mat(UP, { tMap: null, tAdd: null, uMix: 1 }),
    final: mat(FINAL, { tScene: null, tDepth: null, tAo: null, tDof: null, tBloom: null, uOut: new THREE.Vector2(), uAo: 0, uDof: 0, uBloom: 0, uExposure: 1, uVignette: 0, uTime: 0, uSharp: 0.22, toneMappingExposure: 1, uTint: new THREE.Color() }),
  };
  function pass(material, target, src, set) {
    const u = material.uniforms;
    if (src) { u.tMap && (u.tMap.value = src.texture); u.uTexel.value.set(1 / src.width, 1 / src.height); }
    for (const k in set) u[k].value = set[k];
    material.uniformsNeedUpdate = true;
    quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCam);
  }

  // ---------- 阴影和对焦 ----------
  const players = [new THREE.Vector3(), new THREE.Vector3()];
  let hasPlayers = false, shadowR = 0;
  const focusDist = [0, 0];
  const v = new THREE.Vector3(), v2 = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), dir = new THREE.Vector3(), center = new THREE.Vector3();

  function updateSun(views) {
    dir.fromArray(mood.sunDir);
    // 中心往镜头前方推一点，影子铺到看得见的地方
    v.set(0, 0, 0);
    for (const c of views) v.add(c.getWorldDirection(v2));
    v.setY(0).multiplyScalar(1 / views.length);
    let spread = 0;
    if (hasPlayers) {
      center.addVectors(players[0], players[1]).multiplyScalar(0.5);
      spread = players[0].distanceTo(players[1]) / 2;
    } else {
      center.copy(views[0].getWorldPosition(v2)).addScaledVector(views[0].getWorldDirection(right), 14);
    }
    const want = Math.min(60, 22 + spread);
    // 范围按档位变化，免得阴影边缘一直抖
    if (want > shadowR || want < shadowR - 9) shadowR = Math.ceil(want / 6) * 6;
    center.addScaledVector(v, shadowR * 0.4);
    right.set(0, 1, 0).cross(dir);
    if (right.lengthSq() < 1e-4) right.set(1, 0, 0);
    right.normalize();
    up.crossVectors(dir, right);
    const size = sun.shadow.mapSize.x, texel = (shadowR * 2) / size;
    const a = center.dot(right), b = center.dot(up);
    center.addScaledVector(right, Math.round(a / texel) * texel - a).addScaledVector(up, Math.round(b / texel) * texel - b);
    sun.target.position.copy(center);
    sun.position.copy(center).addScaledVector(dir, 80);
    const c = sun.shadow.camera;
    c.up.copy(up);
    if (c.right !== shadowR) { c.left = c.bottom = -shadowR; c.right = c.top = shadowR; c.near = 1; c.far = 170; c.updateProjectionMatrix(); }
    const s = LADDER[level].shadow;
    if (size !== s) { sun.shadow.mapSize.set(s, s); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  }

  // 相机可以用 userData.focus 指定对焦：数字（距离）或 Vector3
  function focusFor(cam, i, split) {
    const f = cam.userData.focus;
    if (typeof f === 'number') return f;
    cam.getWorldDirection(v);
    cam.getWorldPosition(v2);
    const depth = (p) => (p.x - v2.x) * v.x + (p.y + 0.6 - v2.y) * v.y + (p.z - v2.z) * v.z;
    if (f?.isVector3) return Math.max(0.5, depth(f) - 0.6 * v.y);
    if (!hasPlayers) return 14;
    if (split) return Math.max(0.8, depth(players[i]));
    const seen = players.map(depth).filter((d) => d > 1 && d < 70);
    return seen.length ? seen.reduce((x, y) => x + y) / seen.length : 14;
  }

  // ---------- 自动画质 ----------
  const timerExt = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  let query = null, queryPending = false, gpuMs = 0, frame = 0;
  const locked = new URLSearchParams(location.search).get('quality');
  let auto = !locked;
  if (locked) level = Math.max(0, LADDER.findIndex((l) => l.quality === locked));
  let last = 0, acc = 0, cnt = 0, slow = 0, good = 0, cooldown = 3, retryAt = 20, sinceRaise = Infinity;
  const resetStats = () => { last = 0; acc = cnt = 0; };
  document.addEventListener('visibilitychange', resetStats);
  function setLevel(n) { level = n; dirty = true; resetStats(); slow = good = 0; cooldown = 2.5; }
  function autoQuality() {
    const now = performance.now(), d = now - last;
    const first = !last;
    last = now;
    if (!auto || document.hidden || first || d > 250) return;
    sinceRaise += d / 1000;
    if (cooldown > 0) { cooldown -= d / 1000; return; }
    acc += d; cnt++;
    if (acc < 1000) return;
    const avg = acc / cnt;
    acc = cnt = 0;
    const gpuBound = !timerExt || !gpuMs || gpuMs > 11; // 卡在脚本上时降画质没用
    slow = avg > 19.5 && gpuBound ? slow + 1 : 0;
    good = avg < 17.4 && (!gpuMs || gpuMs < 15) ? good + 1 : 0;
    if (slow >= 2 && level < LADDER.length - 1) {
      if (sinceRaise < 30) retryAt = Math.min(retryAt * 3, 600); // 刚升上去就掉回来，下次等更久
      setLevel(level + 1);
    } else if (good >= retryAt && level > 0) { setLevel(level - 1); sinceRaise = 0; }
  }

  // 预编译要按 HDR 目标的输出格式来，否则第一帧会全部重新编译
  const compile = renderer.compile.bind(renderer);
  renderer.compile = (...args) => {
    if (dirty) resize();
    stepMood(0);
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(rt.scene);
    try { return compile(...args); } finally { renderer.setRenderTarget(prev); }
  };

  const stage = {
    scene, renderer, sun, hemi,
    setMood,
    get quality() { return LADDER[level].quality; },
    get info() { return { level, width: W, height: H, gpuMs, calls: stage.calls, triangles: stage.triangles }; },
    calls: 0, triangles: 0,
    // 手动指定画质：'high'|'medium'|'low'，传 null 恢复自动
    setQuality(q) { auto = !q; if (q) setLevel(LADDER.findIndex((l) => l.quality === q)); },
    addLight({ type = 'point', pos = [0, 5, 0], color = '#ffb070', intensity = 80, distance = 0, target, angle = 0.6 } = {}) {
      const light = type === 'spot' ? new THREE.SpotLight(color, intensity, distance, angle, 0.7, 2) : new THREE.PointLight(color, intensity, distance, 2);
      light.position.set(...pos);
      scene.add(light);
      if (type === 'spot') { light.target.position.set(...(target ?? [pos[0], 0, pos[2]])); scene.add(light.target); }
      return light;
    },
    focus(a, b) { players[0].copy(a); players[1].copy(b ?? a); hasPlayers = true; },
    render(views, dt = 1 / 60) {
      autoQuality();
      if (dirty) resize();
      stepMood(dt);
      const q = LADDER[level], split = views.length > 1;
      renderer.info.reset();
      scene.updateMatrixWorld();
      views.forEach((cam, i) => {
        cam.aspect = (split ? outW / 2 : outW) / outH;
        cam.updateProjectionMatrix();
        cam.updateMatrixWorld();
        const want = focusFor(cam, i, split), cur = focusDist[i];
        focusDist[i] = !cur || Math.abs(want - cur) > 25 ? want : cur + (want - cur) * (1 - Math.exp(-dt * 9));
        shared.uCam.value[i].set(cam.near, cam.far, focusDist[i], 0);
        const t = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) / cam.zoom;
        shared.uProj.value[i].set(t * cam.aspect, t, 0, 0);
      });
      updateSun(views);
      sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
      const timing = timerExt && !queryPending && frame++ % 3 === 0;
      if (timing) { query ??= gl.createQuery(); gl.beginQuery(timerExt.TIME_ELAPSED_EXT, query); }

      // 场景
      scene.matrixWorldAutoUpdate = false;
      renderer.shadowMap.needsUpdate = true;
      const target = rt.scene;
      target.scissorTest = split;
      views.forEach((cam, i) => {
        const x = split ? (i * W) / 2 : 0, w = split ? W / 2 : W;
        target.viewport.set(x, 0, w, H);
        target.scissor.set(x, 0, w, H);
        holdResolve = i < views.length - 1;
        renderer.setRenderTarget(target);
        renderer.render(scene, cam);
        target.samples = 4;
      });
      holdResolve = false;
      scene.matrixWorldAutoUpdate = true;
      stage.calls = renderer.info.render.calls;
      stage.triangles = renderer.info.render.triangles;

      // 后期
      shared.uSplit.value = split;
      shared.uRange.value = mood.range[0];
      shared.uMaxCoc.value = MAX_COC * Math.max(0.01, mood.dof[0]);
      shared.uAspect.value = W / H;
      const depth = target.depthTexture, useDof = q.dof > 0 && mood.dof[0] > 0.01;
      const halfTexel = [1 / rt.half.width, 1 / rt.half.height];
      if (q.ao) {
        m.ao.uniforms.uTexel.value.set(...halfTexel);
        pass(m.ao, rt.ao, null, { tDepth: depth });
        pass(m.aoBlur, rt.aoB, rt.ao);
      }
      const aoTex = q.ao ? rt.aoB.texture : white, uAo = q.ao ? 0.9 : 0;
      m.pre.uniforms.uTexel.value.set(1 / W, 1 / H);
      pass(m.pre, rt.half, null, { tScene: target.texture, tDepth: depth, tAo: aoTex, uAo });
      if (useDof) {
        pass(q.dof > 30 ? m.dof43 : m.dof22, rt.dofA, rt.half);
        pass(m.tent, rt.dofB, rt.dofA);
      }
      const n = rt.down.length;
      for (let i = 0; i < n; i++) pass(m.down, rt.down[i], i ? rt.down[i - 1] : rt.half, { uThreshold: i ? 0 : Math.max(0.01, mood.threshold[0]) });
      for (let i = n - 2; i >= 0; i--) pass(m.up, rt.up[i], i === n - 2 ? rt.down[n - 1] : rt.up[i + 1], { tAdd: rt.down[i].texture, uMix: 0.85 });
      const f = m.final.uniforms;
      f.uTexel.value.set(1 / W, 1 / H);
      f.uOut.value.set(outW, outH);
      f.uTint.value.fromArray(mood.tint);
      pass(m.final, null, null, {
        tScene: target.texture, tDepth: depth, tAo: aoTex, tDof: useDof ? rt.dofB.texture : white, tBloom: rt.up[0].texture,
        uAo, uDof: useDof ? 1 : 0, uBloom: mood.bloom[0] * 0.3, uExposure: mood.exposure[0], uVignette: mood.vignette[0], uTime: performance.now() / 1000,
      });

      if (timing) { gl.endQuery(timerExt.TIME_ELAPSED_EXT); queryPending = true; } else if (queryPending && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
        const ms = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
        if (!gl.getParameter(timerExt.GPU_DISJOINT_EXT) && ms < 200) gpuMs = gpuMs ? gpuMs * 0.9 + ms * 0.1 : ms;
        queryPending = false;
      }
    },
    // 提前编译着色器、上传贴图，避免进章节第一帧卡顿
    // 在加载画面后面把着色器、贴图、几何体都送进显卡，免得走到新区域时卡一下
    async warm(camera) {
      try { await renderer.compileAsync(scene, camera); } catch { /* 首帧再编译 */ }
      const undo = [];
      scene.traverse((o) => {
        for (const m of [o.material].flat()) for (const t of m ? Object.values(m) : []) if (t?.isTexture && t.image) renderer.initTexture(t);
        if (o.frustumCulled && (o.isMesh || o.isPoints)) { o.frustumCulled = false; undo.push(() => { o.frustumCulled = true; }); }
        if (!o.visible && !o.isLight) {
          let lit = false; o.traverse((c) => { lit ||= c.isLight; }); // 灯的数量变了会触发重新编译，不能碰
          if (!lit) { o.visible = true; undo.push(() => { o.visible = false; }); }
        }
      });
      try { this.render([camera], 0.016); } finally { undo.forEach((f) => f()); }
    },
    clear() {
      const drop = (t) => { if (t?.isTexture && !t.userData.shared) t.dispose(); };
      for (const child of [...scene.children]) {
        if (child.userData.keep) continue;
        child.traverse((o) => {
          if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
          if (o.isInstancedMesh || o.isBatchedMesh || o.isLight) o.dispose?.();
          for (const mt of [o.material].flat()) {
            if (!mt || mt.userData.shared) continue;
            for (const val of Object.values(mt)) drop(val);
            for (const u of Object.values(mt.uniforms ?? {})) drop(u?.value);
            mt.dispose();
          }
        });
        scene.remove(child);
      }
      renderer.renderLists.dispose();
      resetStats(); slow = 0; cooldown = 5; // 换章时的卡顿不算
      from = to = null;
      Object.assign(mood, flatten(DEFAULT_MOOD));
      hasPlayers = false; shadowR = 0; focusDist[0] = focusDist[1] = 0;
    },
  };
  return stage;
}
