// 第四章的水面：在标准材质上注入。双层法线、菲涅尔（环境反射自带）、按水深透底、焦散、岸边和物体边的泡沫、涟漪、漩涡。
// 不做整屏反射；水深用 uniform 或顶点属性给，不采样场景深度。
import * as THREE from 'three';

const TAU = Math.PI * 2, SIZE = 256;
let shared = null; // 可平铺的数据贴图：RG 坡度，B 焦散，A 泡沫噪声
function dataTex() {
  if (shared) return shared;
  let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const waves = Array.from({ length: 34 }, () => { let a = 0, b = 0; while (!a && !b) { a = Math.round(r() * 18 - 9); b = Math.round(r() * 18 - 9); } return [a, b, r() * TAU, 1 / Math.pow(Math.hypot(a, b), 1.15)]; });
  const cells = (n) => { const p = Array.from({ length: n * n }, () => [r(), r()]); return (u, v) => {
    const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y); let d1 = 9, d2 = 9;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const c = p[((j + b + n) % n) * n + ((i + a + n) % n)], d = Math.hypot(i + a + c[0] - x, j + b + c[1] - y); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    return [d1, d2]; }; };
  const C1 = cells(7), F1 = cells(9), F2 = cells(21), o = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const u = x / SIZE, v = y / SIZE; let dx = 0, dy = 0;
    for (const [a, b, p, k] of waves) { const c = Math.cos(TAU * (a * u + b * v) + p) * k; dx += c * a; dy += c * b; }
    const [d1, d2] = C1((u + Math.sin(v * TAU * 2) * 0.02 + 1) % 1, (v + Math.sin(u * TAU * 2) * 0.02 + 1) % 1), f = F1(u, v)[0] * 0.62 + F2(u, v)[0] * 0.5, q = (y * SIZE + x) * 4;
    o[q] = 127.5 + Math.max(-1, Math.min(1, dx / 9)) * 127; o[q + 1] = 127.5 + Math.max(-1, Math.min(1, dy / 9)) * 127;
    o[q + 2] = Math.pow(Math.max(0, 1 - (d2 - d1) * 1.9), 3) * 255; o[q + 3] = Math.max(0, Math.min(1, f)) * 255;
  }
  shared = new THREE.DataTexture(o, SIZE, SIZE); shared.wrapS = shared.wrapT = THREE.RepeatWrapping; shared.magFilter = THREE.LinearFilter; shared.minFilter = THREE.LinearMipmapLinearFilter;
  shared.generateMipmaps = true; shared.anisotropy = 8; shared.needsUpdate = true; shared.userData.shared = true;
  return shared;
}

const NR = 10, NC = 16, NV = 2;
// 物理和画面共用的波浪高度
export const waveAt = (x, z, t, amp) => amp * (Math.sin(x * 0.9 + t * 1.7) * 0.35 + Math.sin(z * 0.7 + t * 2.1 + x * 0.3) * 0.4 + Math.sin((x + z) * 1.9 + t * 3.1) * 0.16);

// o: { geo, pos, depth, deep, shallow, absorb, amp, flow:[u,v], rect:[x0,x1,z0,z1], caustic, foam, river:{ glsl } }
export function makeWater(o) {
  const u = {
    uT: { value: 0 }, uTex: { value: dataTex() }, uDepth: { value: o.depth ?? 3 }, uAbs: { value: o.absorb ?? 0.35 }, uAmp: { value: o.amp ?? 0.08 },
    uShallow: { value: new THREE.Color(o.shallow ?? '#4fb3b8') }, uDeep: { value: new THREE.Color(o.deep ?? '#0d3b4c') }, uFlow: { value: new THREE.Vector2(...(o.flow ?? [0.05, 0.12])) },
    uRect: { value: new THREE.Vector4(...(o.rect ?? [-1e4, 1e4, -1e4, 1e4])) }, uCaustic: { value: o.caustic ?? 0.9 }, uFoam: { value: o.foam ?? 1 }, uBump: { value: o.bump ?? 0.3 }, uCausCol: { value: new THREE.Color(o.causticColor ?? '#bfeaff') },
    uRip: { value: Array.from({ length: NR }, () => new THREE.Vector4(0, 0, -99, 0)) }, uCir: { value: Array.from({ length: NC }, () => new THREE.Vector4(0, 0, -1, 0)) }, uVor: { value: Array.from({ length: NV }, () => new THREE.Vector4(0, 0, -1, 0)) }, uBoat: { value: new THREE.Vector4() }, uDry: { value: 0 },
  };
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: o.rough ?? 0.07, metalness: 0, transparent: true, depthWrite: true, envMapIntensity: o.env ?? 1.7 });
  mat.blending = THREE.CustomBlending; mat.blendSrc = THREE.OneFactor; mat.blendDst = THREE.OneMinusSrcAlphaFactor; mat.blendSrcAlpha = THREE.OneFactor; mat.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  const HEAD = `
uniform float uT, uDepth, uAbs, uAmp, uCaustic, uFoam, uBump; uniform sampler2D uTex; uniform vec3 uShallow, uDeep, uCausCol; uniform vec2 uFlow; uniform vec4 uRect; uniform vec4 uRip[${NR}]; uniform vec4 uCir[${NC}]; uniform vec4 uVor[${NV}]; uniform vec4 uBoat; uniform float uDry;
varying vec3 vWp;
float waveH( vec2 p ){ return uAmp * ( sin( p.x*.9 + uT*1.7 )*.35 + sin( p.y*.7 + uT*2.1 + p.x*.3 )*.4 + sin( ( p.x + p.y )*1.9 + uT*3.1 )*.16 ); }
${o.river?.glsl ?? ''}`;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + HEAD).replace('#include <begin_vertex>', `#include <begin_vertex>
      vWp = ( modelMatrix * vec4( position, 1. ) ).xyz;
      ${o.river ? 'transformed.y += waveH( vWp.xz ) * ( 1. + 2.4 * rapid( vWp.z ) );' : 'transformed.y += waveH( vWp.xz );'}
      for( int i = 0; i < ${NV}; i++ ){ if( uVor[i].z > 0. ){ float d = length( vWp.xz - uVor[i].xy ) / uVor[i].z; transformed.y -= uVor[i].w * exp( -d*d*3.6 ); } }
      vWp.y += transformed.y - position.y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD)
      .replace('#include <normal_fragment_maps>', `
      ${o.river ? 'if( uDry > .5 ){ vec2 bq = vWp.xz - uBoat.xy; bq = abs( vec2( bq.x * uBoat.z - bq.y * uBoat.w, bq.x * uBoat.w + bq.y * uBoat.z ) ) - vec2( .72, 1.47 ); if( length( max( bq, 0. ) ) < .92 ) discard; }' : ''}
      vec2 wuv = ${o.river ? 'riverUv( vWp.xz )' : 'vWp.xz'}, fl = uFlow * uT; float swirl = 0.;
      for( int i = 0; i < ${NV}; i++ ){ if( uVor[i].z > 0. ){ vec2 q = vWp.xz - uVor[i].xy; float d = length( q ) / uVor[i].z; float k = smoothstep( 1.25, 0., d ); float a = k * 3.2; float c0 = cos( a ), s0 = sin( a ); vec2 rq = mat2( c0, -s0, s0, c0 ) * q; float ang = atan( rq.y, rq.x ), rr = length( rq ); wuv = mix( wuv, vec2( ang * 3.1831 * .8 - uT * 2.2, rr * 1.0 + uT * .8 ), smoothstep( 1.1, .8, d ) ); swirl = max( swirl, k ); } }
      vec4 t1 = texture2D( uTex, wuv * .11 + fl ), t2 = texture2D( uTex, wuv.yx * .19 + vec2( .3, .7 ) - fl.yx * 1.3 ), t3 = texture2D( uTex, wuv * .53 + fl * 3.1 + .17 );
      vec2 slope = ( t1.rg + t2.gr - 1. ) * 1.25 + ( t3.rg - .5 ) * .9; ${o.river ? 'float rap = rapid( vWp.z ); slope *= 1. + rap * 1.4;' : 'float rap = 0.;'}
      slope *= uBump; float ripF = 0.;
      for( int i = 0; i < ${NR}; i++ ){ float age = uT - uRip[i].z; if( age > 0. && age < 2.6 ){ vec2 q = vWp.xz - uRip[i].xy; float d = length( q ), R = age * 2.6, w = exp( -pow( ( d - R ) * 1.5, 2. ) ) * uRip[i].w * ( 1. - age / 2.6 ); slope += normalize( q + 1e-4 ) * sin( ( d - R ) * 7. ) * w * .75; ripF += w * .35; } }
      vec3 wn = normalize( vec3( -slope.x, 1., -slope.y ) );
      ${o.river ? 'wn = normalize( wn + vec3( 0., 0., -riverSlope( vWp.z ) ) );' : ''}
      normal = normalize( ( viewMatrix * vec4( wn, 0. ) ).xyz ) * ( gl_FrontFacing ? 1. : -1. );`)
      .replace('#include <opaque_fragment>', `
      vec3 Vw = normalize( cameraPosition - vWp ); float vy = max( .22, abs( Vw.y ) );
      float dep = ${o.river ? 'riverDepth( vWp.xz )' : 'uDepth'}; float path = dep / ( vy * .62 + .38 ); float a = 1. - exp( -path * uAbs );
      vec3 body = mix( uShallow, uDeep, smoothstep( 0., 1., 1. - exp( -path * uAbs * .8 ) ) );
      vec3 lit = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse; vec3 spec = totalSpecular;
      vec2 fp = vWp.xz - Vw.xz / vy * dep * .55 + wn.xz * dep * .9; vec2 cu = ${o.river ? 'riverUv( fp )' : 'fp'};
      float ca = min( texture2D( uTex, cu * .085 + vec2( uT * .021, uT * .013 ) + fl * .6 ).b, texture2D( uTex, cu * .101 + vec2( -uT * .017, uT * .024 ) + fl * .6 + .4 ).b );
      vec3 caus = uCausCol * ca * uCaustic * ( 1. - a ) * ( .25 + dot( lit, vec3( .33 ) ) );
      // 泡沫：岸边、物体边、急流条纹、漩涡
      float n1 = texture2D( uTex, wuv * .23 + fl * 1.6 ).a, n2 = texture2D( uTex, wuv * .61 + fl * 2.3 + .31 ).a, nn = n1 * .6 + n2 * .4;
      float ed = min( min( vWp.x - uRect.x, uRect.y - vWp.x ), min( vWp.z - uRect.z, uRect.w - vWp.z ) );
      ${o.river ? 'ed = min( ed, riverEdge( vWp.xz ) );' : ''}
      float fm = smoothstep( .95, .0, ed + nn * .9 - .15 );
      for( int i = 0; i < ${NC}; i++ ){ if( uCir[i].z > 0. ){ float d = length( vWp.xz - uCir[i].xy ) - uCir[i].z; fm = max( fm, uCir[i].w * smoothstep( .75, .0, abs( d ) + nn * .7 - .12 ) ); } }
      fm = max( fm, smoothstep( .5, .16, nn ) * rap ); fm = max( fm, smoothstep( .62, .2, nn + ( 1. - swirl ) * .5 ) * swirl * .9 ); fm = clamp( fm * uFoam + ripF * .5, 0., 1. );
      vec3 foamC = ( lit * .85 + .05 ) * vec3( .93, .97, 1. );
      vec3 colr = lit * body * a + spec * ( 1. - fm * .85 ) + caus; colr = mix( colr, foamC, fm * .82 ); a = max( a, fm * .82 );
      gl_FragColor = vec4( colr, a );`)
      .replace('#include <fog_fragment>', '#ifdef USE_FOG\n float ff = smoothstep( fogNear, fogFar, vFogDepth ); gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor * gl_FragColor.a, ff );\n#endif')
      .replace('#include <premultiplied_alpha_fragment>', '');
  };
  const key = 'ch4water' + (o.river ? 'R' : ''); mat.customProgramCacheKey = () => key;
  const mesh = new THREE.Mesh(o.geo, mat); mesh.position.set(...(o.pos ?? [0, 0, 0])); mesh.receiveShadow = true; mesh.renderOrder = 1;
  let ri = 0;
  return { mesh, u, mat, ripple(x, z, k = 1) { u.uRip.value[ri].set(x, z, u.uT.value, k); ri = (ri + 1) % NR; }, circle(i, x, z, r, k = 1) { u.uCir.value[i].set(x, z, r, k); }, vortex(i, x, z, r, d) { u.uVor.value[i].set(x, z, r, d); }, tick(t) { u.uT.value = t; } };
}
export function grid(w, d, sx, sz) { const g = new THREE.PlaneGeometry(w, d, sx, sz); g.rotateX(-Math.PI / 2); return g; }
