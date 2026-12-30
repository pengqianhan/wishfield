// 程序材质：在显卡上画出颜色、法线、AO/粗糙/金属三张贴图，懒生成并缓存；有照片贴图时异步换上。
import * as THREE from 'three';
import { ASSET_BASE, loadManifest } from './assets.js';

const GEN = `precision highp float; precision highp int;
in vec2 vUv;
layout(location=0) out vec4 oColor; layout(location=1) out vec4 oNormal; layout(location=2) out vec4 oArm;
uniform int uKind; uniform float uSize; uniform uint uSeed; uniform vec3 uA, uB, uC;
vec2 rnd( ivec2 i, ivec2 per ){
  i = ( i % per + per ) % per; uvec2 v = uvec2( i ) + uSeed * 7919u;
  v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; return vec2( v ) / 4294967295.;
}
// 可平铺的值噪声，f 必须是整数频率
float vn( vec2 uv, vec2 f ){
  vec2 p = uv * f, w = fract( p ); ivec2 i = ivec2( floor( p ) ), n = ivec2( f );
  w = w * w * w * ( w * ( w * 6. - 15. ) + 10. );
  return mix( mix( rnd( i, n ).x, rnd( i + ivec2( 1, 0 ), n ).x, w.x ), mix( rnd( i + ivec2( 0, 1 ), n ).x, rnd( i + 1, n ).x, w.x ), w.y );
}
float fbm( vec2 uv, vec2 f, int oct ){
  float s = 0., a = .5, t = 0.;
  for ( int i = 0; i < oct; i ++ ) { s += a * vn( uv + float( i ) * .37, f ); t += a; a *= .5; f *= 2.; }
  return s / t;
}
float ridge( vec2 uv, vec2 f, int oct ){
  float s = 0., a = .5, t = 0.;
  for ( int i = 0; i < oct; i ++ ) { float n = 1. - abs( vn( uv + float( i ) * .29, f ) * 2. - 1. ); s += a * n * n * n; t += a; a *= .55; f *= 2.; }
  return s / t;
}
vec4 cell( vec2 uv, vec2 f ){ // F1、F2、两个随机数
  vec2 p = uv * f, w = fract( p ); ivec2 i = ivec2( floor( p ) ), n = ivec2( f ); vec4 r = vec4( 9., 9., 0., 0. );
  for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) {
    ivec2 g = ivec2( x, y ); vec2 o = rnd( i + g, n ), d = vec2( g ) + o - w; float l = length( d );
    if ( l < r.x ) r = vec4( l, r.x, o ); else if ( l < r.y ) r.y = l;
  }
  return r;
}
// 随机短划痕；align=1 时大多沿 v 方向
float scratch( vec2 uv, float f, float width, float align ){
  vec2 p = uv * f, w = fract( p ); ivec2 i = ivec2( floor( p ) ), n = ivec2( int( f ) ); float s = 0.;
  for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) {
    ivec2 g = ivec2( x, y ); vec2 a = rnd( i + g, n ), b = rnd( i + g + 91, n ), c = rnd( i + g + 37, n );
    float th = mix( b.x * 3.14159, 1.5708 + ( b.x - .5 ) * .5, align ); vec2 d = vec2( cos( th ), sin( th ) ), q = w - vec2( g ) - a;
    q += vec2( -d.y, d.x ) * dot( q, d ) * dot( q, d ) * ( c.x - .5 ) * .5;
    float len = .2 + .7 * b.y, t = dot( q, d ), e = abs( dot( q, vec2( -d.y, d.x ) ) );
    s = max( s, smoothstep( width * f, 0., e ) * smoothstep( len, len * .5, abs( t ) ) * step( .35, c.y ) * c.y );
  }
  return s;
}
void wood( vec2 uv, float planks, out vec3 col, out float r, out float ao, out float h ){
  float id = floor( uv.x * planks ); vec2 rn = rnd( ivec2( int( id ), 5 ), ivec2( 64 ) );
  vec2 q = uv + vec2( rn.x, rn.y );
  float w = vn( q, vec2( 3., 1. ) ) * .8 + vn( q + .4, vec2( 7., 2. ) ) * .2, w2 = vn( q, vec2( 26., 5. ) );
  float ph = q.x * 13. + w * 5.5 + w2 * .3, g = fract( ph ), str = .45 + .55 * rnd( ivec2( int( floor( ph ) ), 3 ), ivec2( 4096 ) ).x;
  float ring = smoothstep( 0., .85, g ) * smoothstep( 1., .93, g ) * str;
  float fib = vn( q, vec2( 380., 4. ) ) * .5 + vn( q, vec2( 160., 3. ) ) * .3 + vn( q, vec2( 47., 2. ) ) * .2;
  float pore = smoothstep( .68, .9, vn( q, vec2( 470., 34. ) ) ) * ( .3 + .7 * ring );
  col = mix( uA, uB, clamp( ring * .6 + ( fib - .5 ) * .8 + .14, 0., 1. ) );
  col *= .86 + .28 * rn.y; col = mix( col, uC, pore * .75 );
  float st = fbm( uv, vec2( 3. ), 5 ), sp = fbm( uv + .5, vec2( 14. ), 3 );
  col *= mix( 1., .6, smoothstep( .56, .72, st ) ); col *= mix( 1., .7, smoothstep( .68, .8, sp ) );
  r = .5 + .16 * ( 1. - ring ) + .16 * ( fib - .5 ) + pore * .2 - .14 * smoothstep( .5, .7, fbm( uv + .21, vec2( 4. ), 4 ) );
  h = - pore * .9 - ring * .5 + fib * .8 + w * 3.;
  float sc = scratch( uv, 3., .0014, .3 ), sf = scratch( uv + .4, 8., .0011, 0. );
  col = mix( col, uA * 1.35, sc * .5 + sf * .28 ); h -= sc * 1.8 + sf * .6; r += sc * .15;
  // 磕碰的小坑
  vec4 ce = cell( uv, vec2( 7. ) ); float dent = smoothstep( .11 * ce.z, .0, ce.x ) * step( .72, ce.w ); h -= dent * 5.; col *= 1. - dent * .3;
  ao = 1. - pore * .3;
  if ( planks > 1. ) {
    float e = abs( fract( uv.x * planks + .5 ) - .5 ) / planks * uSize / 512. * 512.;
    float gap = smoothstep( 2.6, .9, e ), be = smoothstep( 7., 1., e );
    col *= mix( 1., .1, gap ); col *= 1. - be * .25; h -= be * 2.5 + gap * 7.; ao *= 1. - gap * .8; r = mix( r, .95, gap );
  }
}
void surf( vec2 uv, out vec3 col, out vec3 arm, out float h ){
  float ao = 1., r = .5, m = 0.; h = 0.; col = uA;
  if ( uKind == 0 ) wood( uv, 2., col, r, ao, h );
  else if ( uKind == 1 ) wood( uv, 1., col, r, ao, h );
  else if ( uKind == 2 ) { // 拉丝钢
    float s = vn( uv, vec2( 430., 3. ) ) * .5 + vn( uv, vec2( 190., 2. ) ) * .3 + vn( uv, vec2( 70., 1. ) ) * .2;
    float sm = fbm( uv, vec2( 3. ), 5 ), sc = scratch( uv, 4., .0012, .2 ), sf = scratch( uv, 11., .001, 0. );
    col = uA * ( .74 + .42 * s ); col = mix( col, uB, smoothstep( .58, .8, sm ) * .55 );
    vec4 ce = cell( uv, vec2( 19. ) ); float pit = smoothstep( .16 * ce.z, 0., ce.x ) * step( .8, ce.w ); col = mix( col, uC, pit * .8 );
    r = .27 + .22 * s + .2 * smoothstep( .4, .75, sm ) - sc * .1 + pit * .3; m = 1. - pit * .5;
    h = s * 1.5 - sc * 1.6 - sf * .6 - pit * 1.5; col *= 1. + sc * .25;
  } else if ( uKind == 3 ) { // 发黑的钢，磨亮的边
    float n = fbm( uv, vec2( 4. ), 6 ), f = vn( uv, vec2( 260. ) ), wr = smoothstep( .56, .74, fbm( uv + .3, vec2( 3. ), 6 ) + ( f - .5 ) * .12 );
    float sc = scratch( uv, 5., .0013, 0. ), sf = scratch( uv, 12., .001, 0. ); wr = max( wr * .7, max( sc, sf * .5 ) );
    col = mix( uA * ( .7 + .7 * n ), uB, wr ); r = mix( .5 + .2 * f, .33, wr ); m = .95;
    float ru = smoothstep( .66, .76, fbm( uv + .7, vec2( 6. ), 5 ) ); col = mix( col, uC, ru * .7 ); r = mix( r, .85, ru ); m *= 1. - ru * .7;
    h = f * .8 + n * 3. - sc * 1.3;
  } else if ( uKind == 4 || uKind == 5 ) { // 黄铜、紫铜
    float n = fbm( uv, vec2( 3. ), 6 ), n2 = fbm( uv + .4, vec2( 9. ), 5 ), f = vn( uv, vec2( 300. ) );
    float sc = scratch( uv, 4., .0013, 0. ) * .7, sf = max( scratch( uv, 13., .0011, 0. ), scratch( uv + .3, 19., .001, 0. ) );
    float tar = smoothstep( .42, .74, n * .7 + n2 * .3 );
    col = mix( uA, uB, tar * .5 ); col *= .95 + .1 * f; col = mix( col, uA * 1.1, ( sc + sf * .5 ) * .6 );
    float lim = uKind == 5 ? .6 : .72, pat = smoothstep( lim, lim + .11, fbm( uv + .15, vec2( 5. ), 6 ) );
    vec3 g = mix( uC, uC * vec3( .55, .75, .8 ), n2 ); col = mix( col, g, pat * .88 );
    r = mix( .18 + .22 * tar + .05 * f + sf * .08, .85, pat ); m = 1. - pat * .92;
    h = - sc * .5 - sf * .2 + pat * ( 1.4 + 2. * n2 ); ao = 1. - pat * .15;
  } else if ( uKind == 6 ) { // 铁锈
    float n = fbm( uv, vec2( 4. ), 7 ), f = fbm( uv + .5, vec2( 40. ), 4 ), pt = fbm( uv + .2, vec2( 18. ), 4 );
    col = mix( uA, uB, smoothstep( .35, .65, n ) ); col = mix( col, uC, smoothstep( .54, .7, pt ) ); col *= .65 + .7 * f;
    float flake = smoothstep( .57, .6, fbm( uv + .8, vec2( 6. ), 6 ) ); col = mix( col, vec3( .13, .12, .12 ) * ( .7 + f ), flake * .75 );
    r = mix( .92, .55, flake ); m = flake * .75; h = f * 5. + n * 6. - smoothstep( .54, .7, pt ) * 3. + flake * 3.; ao = .72 + .28 * f;
  } else if ( uKind == 7 ) { // 掉漆：漆 -> 底漆 -> 锈边 -> 钢
    float n = fbm( uv, vec2( 3. ), 5 ), f = vn( uv, vec2( 280. ) ), k = fbm( uv + .35, vec2( 5. ), 7 ) * .66 + fbm( uv, vec2( 26. ), 4 ) * .34 - .018;
    float sc = scratch( uv, 4., .0012, 0. ), sf = scratch( uv, 12., .001, 0. ); k += sc * .13;
    float bare = smoothstep( .628, .636, k ), prim = smoothstep( .612, .618, k ) * ( 1. - bare ), rust = smoothstep( .604, .64, k ) * ( 1. - smoothstep( .645, .68, k ) );
    vec3 p = uA * ( .78 + .4 * n ); p = mix( p, uA * .45 + .02, smoothstep( .58, .8, fbm( uv + .6, vec2( 7., 3. ), 5 ) ) * .6 ); p = mix( p, p * 1.25 + .05, sf * .45 );
    col = mix( p, uB, prim ); vec3 st = mix( vec3( .3, .29, .28 ), vec3( .12, .1, .09 ), n ); col = mix( col, st, bare );
    col = mix( col, vec3( .2, .075, .03 ) * ( .7 + .6 * f ), rust * .8 );
    r = .3 + .22 * n + sf * .15; r = mix( r, .75, prim ); r = mix( r, .45, bare ); r = mix( r, .9, rust * .8 ); m = bare * ( 1. - rust ) * .95;
    h = ( 1. - max( bare, prim * .5 ) ) * 3.2 + vn( uv, vec2( 60. ) ) * .35 + bare * f * .8 - sf * .5; ao = 1. - rust * .2;
  } else if ( uKind == 8 ) { // 橡胶
    float n = fbm( uv, vec2( 4. ), 5 ), f = vn( uv, vec2( 200. ) ), sc = scratch( uv, 6., .0016, 0. );
    col = uA * ( .8 + .5 * n ) + sc * .035 + smoothstep( .6, .8, n ) * .03; r = .72 + .2 * f; h = f * .9 + n * 2. - sc;
  } else if ( uKind == 9 ) { // 软木
    vec2 q = uv + ( vec2( vn( uv, vec2( 30. ) ), vn( uv + .5, vec2( 30. ) ) ) - .5 ) * .02;
    vec4 a = cell( q, vec2( 44. ) ), b = cell( q + .13, vec2( 97. ) ); float gap = smoothstep( .13, .0, a.y - a.x ) * ( .35 + .65 * vn( uv + .3, vec2( 40. ) ) ), f = vn( uv, vec2( 240. ) );
    col = mix( uA, uB, a.z ); col = mix( col, uA * 1.25, step( .8, a.w ) * .6 ); col = mix( col, uB * .8, b.w * .35 );
    col = mix( col, uC, gap * .3 ); float dk = step( .88, b.z ) * smoothstep( .5, .3, b.x ); col = mix( col, uC * .5, dk * .85 ); col *= .8 + .4 * f;
    r = .9; h = - gap * 2.4 + a.w * 2. + f * 1.6 - dk * 3.; ao = 1. - gap * .35 - dk * .4;
  } else if ( uKind == 10 ) { // 毛毡：绞在一起的纤维
    vec2 q = uv + ( vec2( fbm( uv, vec2( 7. ), 3 ), fbm( uv + .5, vec2( 7. ), 3 ) ) - .5 ) * .16;
    vec2 q2 = uv + ( vec2( fbm( uv + .25, vec2( 11. ), 3 ), fbm( uv + .75, vec2( 11. ), 3 ) ) - .5 ) * .13;
    float a = ridge( q, vec2( 34. ), 3 ), b = ridge( q2 + .31, vec2( 52. ), 3 ), c = ridge( q + .6, vec2( 110. ), 2 ), pl = fbm( uv, vec2( 9. ), 4 );
    float t = max( a, b * .9 ) * .7 + c * .3; col = uA * ( .56 + .5 * t + .28 * ( pl - .5 ) ); r = 1.; h = t * 5. + pl * 5.; ao = .6 + .4 * t;
  } else if ( uKind == 11 ) { // 皮革
    vec2 q = uv + ( vec2( fbm( uv, vec2( 8. ), 3 ), fbm( uv + .5, vec2( 8. ), 3 ) ) - .5 ) * .06;
    vec4 a = cell( q, vec2( 58. ) ), b = cell( q + .2, vec2( 130. ) ); float g = smoothstep( .0, .3, a.y - a.x ), g2 = smoothstep( 0., .35, b.y - b.x );
    float cr = ridge( q, vec2( 4. ), 4 ), n = fbm( uv, vec2( 3. ), 5 ), wr = smoothstep( .5, .75, fbm( uv + .4, vec2( 4. ), 5 ) );
    col = mix( uB, uA, n ); col = mix( col, uC, wr * .45 ); col *= .55 + .3 * g + .2 * g2; col *= 1. - smoothstep( .55, .9, cr ) * .35;
    r = .62 - .2 * g + .15 * wr; h = g * 2.6 + g2 * .9 - smoothstep( .45, .9, cr ) * 5.; ao = .75 + .25 * g;
  } else if ( uKind == 12 ) { // 旧纸
    vec2 q = uv + ( vec2( fbm( uv, vec2( 6. ), 3 ), fbm( uv + .5, vec2( 6. ), 3 ) ) - .5 ) * .1; float fi = ridge( q, vec2( 60. ), 3 ), f = vn( uv, vec2( 250. ) );
    float n = fbm( uv, vec2( 3. ), 6 ), fo = smoothstep( .7, .8, fbm( uv + .3, vec2( 15. ), 4 ) );
    col = mix( uA, uB, smoothstep( .35, .8, n ) ); col *= .92 + .12 * fi; col = mix( col, uC, fo * .35 ); r = .93; h = fi * 1.1 + f * .5 + n * 5.;
  } else if ( uKind == 13 ) { // 瓦楞纸板
    float cor = sin( uv.x * 6.2831853 * 40. ) * .5 + .5, fi = ridge( uv + fbm( uv, vec2( 5. ), 3 ) * .08, vec2( 70., 30. ), 3 ), n = fbm( uv, vec2( 3. ), 6 ), f = vn( uv, vec2( 240., 120. ) );
    col = mix( uA, uB, smoothstep( .3, .8, n ) ); col *= .87 + .1 * cor + .12 * fi; vec4 fl = cell( uv, vec2( 60. ) ); col = mix( col, uC, step( .93, fl.z ) * smoothstep( .3, .1, fl.x ) * .6 );
    float cs = ridge( uv + .2, vec2( 3. ), 2 ); cs = smoothstep( .93, 1., cs ); col *= 1. - cs * .2; r = .93; h = cor * 2.2 + fi * 1.2 + f * .6 - cs * 2.;
  } else if ( uKind == 14 ) { // 平纹布
    vec2 q = uv + ( vec2( vn( uv, vec2( 12. ) ), vn( uv + .5, vec2( 12. ) ) ) - .5 ) * .006, p = q * 72., c = floor( p ), w = fract( p ) - .5; float ch = mod( c.x + c.y, 2. );
    vec2 th = sqrt( max( 1. - 4. * w * w * .92, 0. ) ); float over = cos( w.y * 3.14159 ), un = cos( w.x * 3.14159 );
    float warp = th.x * ( ch > .5 ? .55 + .45 * over : .5 * ( 1. - over ) + .1 ), weft = th.y * ( ch > .5 ? .5 * ( 1. - un ) + .1 : .55 + .45 * un );
    float t = max( warp, weft ), tw = vn( uv, warp > weft ? vec2( 72., 300. ) : vec2( 300., 72. ) ), id = warp > weft ? rnd( ivec2( int( c.x ), 3 ), ivec2( 72 ) ).x : rnd( ivec2( int( c.y ), 9 ), ivec2( 72 ) ).y;
    float n = fbm( uv, vec2( 4. ), 5 ); col = uA * ( .3 + .7 * t ) * ( .8 + .25 * tw ) * ( .82 + .3 * id ) * ( .8 + .4 * n ); r = .95; h = t * 3.6 + tw * .7 + n * 6.; ao = .5 + .5 * t;
  } else if ( uKind == 15 ) { // 灰泥
    float n = fbm( uv, vec2( 3. ), 7 ), t = fbm( uv + .4, vec2( 5., 12. ), 5 ), f = fbm( uv, vec2( 90. ), 3 ); vec2 q = uv + ( vec2( fbm( uv, vec2( 6. ), 4 ), fbm( uv + .5, vec2( 6. ), 4 ) ) - .5 ) * .22;
    vec4 a = cell( q, vec2( 3. ) ); float cr = smoothstep( .022, .004, a.y - a.x ) * smoothstep( .42, .6, fbm( uv + .1, vec2( 3. ), 3 ) );
    col = mix( uA, uB, smoothstep( .35, .7, n ) ); col *= .85 + .3 * f; col = mix( col, uC, smoothstep( .62, .78, t ) * .3 ); col *= 1. - cr * .65; r = .93; h = n * 7. + t * 6. + f * 2. - cr * 7.; ao = 1. - cr * .5;
  } else if ( uKind == 16 ) { // 刷过漆的旧木
    vec3 wc; float wr, wa, wh; wood( uv, 1., wc, wr, wa, wh );
    vec3 a = uA; vec3 body = vec3( .30, .17, .085 ); float lum = dot( wc, vec3( .333 ) ) / max( dot( a, vec3( .333 ) ), .01 ); wc = body * lum * 1.15;
    float gr = vn( uv, vec2( 90., 3. ) ), k = fbm( uv + .3, vec2( 5., 2. ), 6 ) * .72 + gr * .28; k += scratch( uv, 4., .0014, .5 ) * .14;
    float bare = smoothstep( .585, .6, k ), n = fbm( uv, vec2( 3. ), 5 ), br = vn( uv, vec2( 150., 3. ) );
    vec3 p = uA * ( .78 + .36 * n ) * ( .92 + .14 * br ); p = mix( p, uB, smoothstep( .55, .8, fbm( uv + .6, vec2( 5. ), 5 ) ) * .45 );
    float crk = smoothstep( .8, .95, ridge( uv + .2, vec2( 22., 3. ), 2 ) ) * smoothstep( .4, .55, k ); p *= 1. - crk * .5;
    col = mix( p, wc, bare ); r = mix( .42 + .2 * n, wr + .12, bare ); h = mix( 3.4 + br * .9 - crk * 2., wh * .5, bare ); ao = 1. - crk * .3;
  }
  arm = vec3( ao, clamp( r, .06, 1. ), clamp( m, 0., 1. ) );
}
void main(){
  vec3 col, arm, c2, a2; float h, hx, hy; float e = 1. / uSize;
  surf( vUv, col, arm, h ); surf( vUv + vec2( e, 0. ), c2, a2, hx ); surf( vUv + vec2( 0., e ), c2, a2, hy );
  float k = uSize / 512.; vec3 n = normalize( vec3( ( h - hx ) * k, ( h - hy ) * k, 1.6 ) );
  oColor = vec4( clamp( col, 0., 1. ), 1. ); oNormal = vec4( n * .5 + .5, 1. ); oArm = vec4( arm, 1. );
}`;

const hex = (c) => new THREE.Color(c);
// kind、三种颜色（线性工作空间由 Color 自动换算）、尺寸、材质参数
const DEF = {
  wood: { kind: 0, c: ['#74563f', '#3a281a', '#150d08'], dust: 0.1 },
  woodLight: { kind: 1, c: ['#c4a274', '#93704a', '#4a321d'], dust: 0.06 },
  woodPainted: { kind: 16, c: ['#7f9a96', '#55605a', '#241409'], dust: 0.1 },
  steel: { kind: 2, c: ['#c9cbcd', '#8f8a85', '#4a342a'], dust: 0.06, normal: 0.6 },
  steelDark: { kind: 3, c: ['#3c3e42', '#a3a3a2', '#5a3218'], dust: 0.12 },
  brass: { kind: 4, c: ['#efc97c', '#a87a42', '#5b8672'], dust: 0.05 },
  copper: { kind: 5, c: ['#f0a988', '#94553a', '#6a9f8e'], dust: 0.05 },
  rust: { kind: 6, c: ['#5f3a26', '#93603a', '#33201a'], dust: 0.05 },
  paint: { kind: 7, c: ['#e8e4da', '#8d8a82', '#000'], dust: 0.12 },
  paintRed: { kind: 7, c: ['#8c2219', '#8a7f74', '#000'], dust: 0.14 },
  paintTeal: { kind: 7, c: ['#2a7672', '#97907f', '#000'], dust: 0.14 },
  paintYellow: { kind: 7, c: ['#cf9a30', '#8c8375', '#000'], dust: 0.14 },
  rubber: { kind: 8, c: ['#26262a', '#000', '#000'], size: 512, dust: 0.16 },
  cork: { kind: 9, c: ['#bd9a6e', '#8c6a47', '#3f2a18'], size: 1024, dust: 0.04 },
  felt: { kind: 10, c: ['#ffffff', '#000', '#000'], size: 512, sheen: 0.5, tint: '#b5653a' },
  leather: { kind: 11, c: ['#7a4426', '#4b2614', '#a87447'], size: 1024, dust: 0.05 },
  paper: { kind: 12, c: ['#ece0c4', '#cdb68c', '#8a5a2c'], size: 512, dust: 0.03 },
  cardboard: { kind: 13, c: ['#b78f62', '#93693f', '#5a3b20'], size: 512, dust: 0.06 },
  fabric: { kind: 14, c: ['#ffffff', '#000', '#000'], size: 512, sheen: 0.25, tint: '#8c7a63' },
  plaster: { kind: 15, c: ['#c9bfae', '#a3967f', '#6d5a42'], size: 1024, dust: 0.04 },
  // 第二夜：有照片贴图，下面的颜色只是照片没到位时的底子
  roofTile: { kind: 15, c: ['#8a4a35', '#6b3626', '#3c2018'], size: 1024 },
  tileWhite: { kind: 15, c: ['#e4e2da', '#cfccc2', '#8d897d'], size: 1024 },
};
const PLAIN = {
  glass: { color: '#8fa8a2', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.07, depthWrite: false, envMapIntensity: 1.6 },
  glowWarm: { color: '#3a2412', emissive: '#ffa64d', emissiveIntensity: 4, roughness: 0.6 },
  glowCool: { color: '#122033', emissive: '#7db8ff', emissiveIntensity: 3.2, roughness: 0.6 },
  emissiveRed: { color: '#2a0a06', emissive: '#ff3418', emissiveIntensity: 4, roughness: 0.5 },
};

// 大尺度明暗变化打散平铺感，朝上的面落一层薄灰
function weather(shader, dust) {
  shader.uniforms.uDust = dust;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vLoc; varying float vUpN;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vLoc = position; mat3 nwM = mat3( modelMatrix );
      #ifdef USE_INSTANCING
        nwM = nwM * mat3( instanceMatrix ); vLoc += instanceMatrix[3].xyz;
      #endif
      vUpN = normalize( nwM * normal ).y;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      varying vec3 vLoc; varying float vUpN; uniform float uDust;
      float nwH( vec3 p ){ p = fract( p * .3183099 + .1 ); p *= 17.; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
      float nwN( vec3 x ){ vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3. - 2. * f );
        return mix( mix( mix( nwH( i ), nwH( i + vec3( 1, 0, 0 ) ), f.x ), mix( nwH( i + vec3( 0, 1, 0 ) ), nwH( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
          mix( mix( nwH( i + vec3( 0, 0, 1 ) ), nwH( i + vec3( 1, 0, 1 ) ), f.x ), mix( nwH( i + vec3( 0, 1, 1 ) ), nwH( i + vec3( 1 ) ), f.x ), f.y ), f.z ); }
      float nwMacro, nwDust;`)
    .replace('#include <map_fragment>', `#include <map_fragment>
      nwMacro = nwN( vLoc * .31 + 3.7 ) * .65 + nwN( vLoc * 1.13 ) * .35;
      nwDust = uDust * smoothstep( .55, .95, vUpN ) * smoothstep( .25, .8, nwMacro );
      diffuseColor.rgb *= .74 + .5 * nwMacro;
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .34, .30, .25 ), nwDust );`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp( roughnessFactor * ( 1.18 - .36 * nwMacro ) + nwDust * 1.2, .05, 1. );')
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - nwDust;');
}
// 玻璃：高光不跟着透明度变淡
function glassy(shader) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
    float nwS = max( totalSpecular.r, max( totalSpecular.g, totalSpecular.b ) ), nwA = clamp( diffuseColor.a + nwS, 0., 1. );
    outgoingLight = ( totalDiffuse * diffuseColor.a + totalSpecular ) / max( nwA, 1e-3 ); diffuseColor.a = nwA;
    #include <opaque_fragment>`);
}

export function createMaterials(renderer) {
  const texCache = new Map(); // 名称 -> { map, normalMap, armMap }
  const matCache = new Map();
  const users = new Map(); // 名称 -> 用到它的材质，照片到了要一起换
  const jobs = [];
  let gen = null, seed = 1;

  function painter() {
    if (gen) return gen;
    const scene = new THREE.Scene();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const material = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, fragmentShader: GEN, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      vertexShader: 'in vec3 position; out vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4( position.xy, 0., 1. ); }',
      uniforms: { uKind: { value: 0 }, uSize: { value: 1024 }, uSeed: { value: 1 }, uA: { value: hex('#fff') }, uB: { value: hex('#fff') }, uC: { value: hex('#fff') } },
    });
    const mesh = new THREE.Mesh(geo, material);
    mesh.frustumCulled = false;
    scene.add(mesh);
    gen = { scene, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), u: material.uniforms, material };
    return gen;
  }

  function textures(name) {
    if (texCache.has(name)) return texCache.get(name);
    const d = DEF[name], g = painter(), size = d.size ?? 1024;
    const rt = new THREE.WebGLRenderTarget(size, size, {
      count: 3, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8,
    });
    rt.textures[0].colorSpace = THREE.SRGBColorSpace;
    for (const t of rt.textures) t.userData.shared = true;
    g.u.uKind.value = d.kind; g.u.uSize.value = size; g.u.uSeed.value = seed++;
    g.u.uA.value.set(d.c[0]); g.u.uB.value.set(d.c[1]); g.u.uC.value.set(d.c[2]);
    g.material.uniformsNeedUpdate = true;
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(rt);
    renderer.render(g.scene, g.cam);
    renderer.setRenderTarget(prev);
    const set = { map: rt.textures[0], normalMap: rt.textures[1], armMap: rt.textures[2] };
    texCache.set(name, set);
    jobs.push(loadPhoto(name));
    return set;
  }

  // assets/tex/<名>/ 有照片时换上，材质对象不变
  async function loadPhoto(name) {
    const man = await loadManifest();
    if (!man.tex.includes(name)) return;
    try {
      const loader = new THREE.TextureLoader();
      const [map, normalMap, armMap] = await Promise.all(['diff', 'nor', 'arm'].map((f) => loader.loadAsync(`${ASSET_BASE}tex/${name}/${f}.webp`)));
      map.colorSpace = THREE.SRGBColorSpace;
      for (const t of [map, normalMap, armMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.userData.shared = true; renderer.initTexture(t); }
      const set = { map, normalMap, armMap };
      texCache.set(name, set);
      for (const m of users.get(name) ?? []) apply(m, set);
    } catch { /* 继续用程序贴图 */ }
  }
  function apply(m, set) {
    m.map = set.map; m.normalMap = set.normalMap;
    m.aoMap = m.roughnessMap = m.metalnessMap = set.armMap;
  }

  function get(name, overrides) {
    if (!DEF[name] && !PLAIN[name]) { console.warn(`没有材质「${name}」，先用 steel`); name = 'steel'; }
    const key = name + Object.entries(overrides ?? {}).map(([k, v]) => `|${k}=${v?.isColor ? v.getHexString() : v?.uuid ?? JSON.stringify(v)}`).join('');
    if (matCache.has(key)) return matCache.get(key);
    const d = DEF[name];
    let m;
    if (d) {
      const Type = d.sheen ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
      m = new Type({ color: d.tint ?? '#ffffff', roughness: 1, metalness: 1 });
      apply(m, textures(name));
      m.normalScale.setScalar(d.normal ?? 1);
      if (d.sheen) { m.sheen = d.sheen; m.sheenRoughness = 0.6; m.sheenColor.set('#ffffff'); }
      const dust = { value: overrides?.dust ?? d.dust ?? 0 };
      m.onBeforeCompile = (s) => weather(s, dust);
      m.customProgramCacheKey = () => 'nw-weather';
      if (!users.has(name)) users.set(name, []);
      users.get(name).push(m);
    } else {
      m = new THREE.MeshStandardMaterial(PLAIN[name]);
      if (name === 'glass') { m.onBeforeCompile = glassy; m.customProgramCacheKey = () => 'nw-glass'; }
    }
    if (overrides) {
      const { dust, normalScale, ...rest } = overrides;
      m.setValues(rest);
      if (normalScale != null) typeof normalScale === 'number' ? m.normalScale.setScalar(normalScale) : m.normalScale.copy(normalScale);
    }
    if (d?.sheen) m.sheenColor.copy(m.color).lerp(new THREE.Color(1, 1, 1), 0.35);
    m.name = name;
    m.userData.shared = true;
    matCache.set(key, m);
    return m;
  }

  // 按世界尺寸重算 UV：每个三角形按朝向投影，纹路（v 方向）顺着最长的边
  let shift = 0;
  function worldUV(geometry, scale = 0.25) {
    shift = (shift + 0.381966) % 1; // 每块错开一点，免得一排方块长得一样
    const type = geometry.type, par = geometry.parameters ?? {};
    let pos = geometry.attributes.position, nor = geometry.attributes.normal;
    if (type === 'CylinderGeometry' && par.radialSegments) {
      const uv = geometry.attributes.uv, circ = Math.max(1, Math.round(Math.PI * (par.radiusTop + par.radiusBottom) * scale)); // 整数圈，接缝看不出来
      for (let i = 0; i < pos.count; i++) {
        if (Math.abs(nor.getY(i)) > 0.98) uv.setXY(i, pos.getX(i) * scale + shift, pos.getZ(i) * scale + shift);
        else uv.setXY(i, uv.getX(i) * circ + shift, pos.getY(i) * scale + shift);
      }
      uv.needsUpdate = true;
      return geometry;
    }
    if (type === 'SphereGeometry') {
      const uv = geometry.attributes.uv, c = Math.max(1, Math.round(2 * Math.PI * par.radius * scale)), h = Math.max(1, Math.round(Math.PI * par.radius * scale));
      for (let i = 0; i < pos.count; i++) uv.setXY(i, uv.getX(i) * c + shift, uv.getY(i) * h + shift);
      uv.needsUpdate = true;
      return geometry;
    }
    if (geometry.index && type !== 'BoxGeometry') {
      // 共享顶点会拉花，先拆开
      const flat = geometry.toNonIndexed();
      geometry.setIndex(null);
      for (const k of Object.keys(flat.attributes)) geometry.setAttribute(k, flat.attributes[k]);
      geometry.clearGroups();
      for (const g of flat.groups) geometry.addGroup(g.start, g.count, g.materialIndex);
      pos = geometry.attributes.position; nor = geometry.attributes.normal;
    }
    geometry.computeBoundingBox();
    const s = geometry.boundingBox.getSize(new THREE.Vector3()).toArray();
    const long = s.indexOf(Math.max(...s));
    const uv = new Float32Array(pos.count * 2), p = [0, 0, 0], n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const put = (i, axis) => {
      p[0] = pos.getX(i); p[1] = pos.getY(i); p[2] = pos.getZ(i);
      const rest = [0, 1, 2].filter((k) => k !== axis);
      const vAxis = rest.includes(long) ? long : rest[1], uAxis = rest.find((k) => k !== vAxis);
      uv[i * 2] = p[uAxis] * scale + shift; uv[i * 2 + 1] = p[vAxis] * scale + shift * 1.7;
    };
    const axisOf = (v) => { const x = Math.abs(v.x), y = Math.abs(v.y), z = Math.abs(v.z); return y >= x && y >= z ? 1 : x >= z ? 0 : 2; };
    if (geometry.index) for (let i = 0; i < pos.count; i++) put(i, axisOf(n.fromBufferAttribute(nor, i)));
    else for (let i = 0; i < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
      const ax = axisOf(n.crossVectors(b.sub(a), c.sub(a)));
      put(i, ax); put(i + 1, ax); put(i + 2, ax);
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return geometry;
  }

  return {
    get, worldUV,
    names: [...Object.keys(DEF), ...Object.keys(PLAIN)],
    ready: () => Promise.all(jobs), // 照片贴图全部换好
  };
}
