// 零件柜的外形：柜体、露台、夹层、抽屉的实例化几何、标签贴图、灯泡。逻辑在 x1a.js。
import { THREE, V, PI, TAU, rnd, mtx, rbox, cyl, lathe, tube, ball, ring, canvasTex, HAND, nutGeo, washerGeo, screwGeo, tackGeo, spool, book, note, pencil, cork, inst } from './x1a-kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const CW = 4.4, RH = 2.4, TOP = 2.1, OUT = 3.4;           // 列宽、行高、抽屉可站的高度、拉出多少
export const colX = (c) => (c - 2) * CW;
export const WALLS = [
  { id: 0, y: 0, z: -6, rows: 3 }, { id: 1, y: 7.2, z: -16, rows: 5 }, { id: 2, y: 19.2, z: -26, rows: 5 },
];
export const BACK = -38, HALF = 11.4, LEN = 5, LENC = 6.2;

export const LABELS = ['螺母', '螺丝', '垫圈', '弹簧', '图钉', '滚珠', '纽扣', '棉花', '线头', '备用眼睛', '说明书', '没用的', '更没用的', '别打开', '发条', '保险丝',
  '橡皮筋', '旧钥匙', '小灯座', '半把剪刀', '不知道', '先放这', '左边的', '右边的', '齿轮', '磁铁渣', '铅笔头', '空的', '真的空', '毛毡边', '木塞', '其他'];

function merge(list) {
  const out = list.map(([g, pos, rot, scl]) => { const q = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); q.clearGroups(); q.applyMatrix4(mtx(pos, rot, scl)); return q; });
  return mergeGeometries(out, false);
}

// 标签：一张图放 32 个，每个实例用自己的格子
export function labelMaterial() {
  const map = canvasTex(1024, 1024, (g) => {
    LABELS.forEach((s, i) => {
      const x = (i % 4) * 256, y = (i >> 2) * 128; g.fillStyle = ['#efe2bf', '#e8d6aa', '#f2e8cc', '#e6dcc4'][i % 4]; g.fillRect(x, y, 256, 128);
      for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(120,80,30,${rnd(0, 0.08)})`; g.beginPath(); g.arc(x + rnd(0, 256), y + rnd(0, 128), rnd(4, 26), 0, 7); g.fill(); }
      g.strokeStyle = /图钉|别打开/.test(s) ? '#b3301c' : 'rgba(70,50,30,.5)'; g.lineWidth = 5; g.strokeRect(x + 9, y + 9, 238, 110);
      g.fillStyle = /图钉|别打开/.test(s) ? '#a3240f' : '#2a2320'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${s.length > 3 ? 54 : s.length > 2 ? 66 : 84}px ${HAND}`; g.fillText(s, x + 128, y + 68);
    });
  });
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.8 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;').replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = vec2((aCell.x + uv.x) / 4.0, 1.0 - (aCell.y + 1.0 - uv.y) / 8.0);\n#endif');
  };
  m.customProgramCacheKey = () => 'x1a-label';
  return m;
}

// 抽屉各部分。原点：抽屉正面的底边中点，+Z 朝外，抽屉往 -Z 伸
export function drawerGeos() {
  const front = rbox(4.16, 2.16, 0.3, 0.09, 2); front.translate(0, 1.2, 0);
  const inset = rbox(3.5, 1.5, 0.05, 0.05); // 冲压出来的浅框
  const frontG = merge([[front], [inset, [0, 1.2, 0.155]]]);
  const body = merge([
    [rbox(0.13, 1.8, LEN, 0.03), [-1.95, 1.1, -LEN / 2]], [rbox(0.13, 1.8, LEN, 0.03), [1.95, 1.1, -LEN / 2]],
    [rbox(3.8, 0.12, LEN, 0.03), [0, 0.28, -LEN / 2]], [rbox(4.0, 1.8, 0.13, 0.03), [0, 1.1, -LEN + 0.07]],
  ]);
  const pull = merge([
    [tube([[-0.62, 0, 0], [-0.58, 0.0, 0.26], [0, -0.05, 0.4], [0.58, 0.0, 0.26], [0.62, 0, 0]], 0.085, 12, 7), [0, 0.72, 0.16]],
    [cyl(0.17, 0.08, 10), [-0.62, 0.72, 0.18], [PI / 2, 0, 0]], [cyl(0.17, 0.08, 10), [0.62, 0.72, 0.18], [PI / 2, 0, 0]],
    [new THREE.BoxGeometry(2.0, 0.1, 0.1), [0, 2.02, 0.19]], [new THREE.BoxGeometry(2.0, 0.1, 0.1), [0, 1.18, 0.19]], [new THREE.BoxGeometry(0.1, 0.94, 0.1), [-0.97, 1.6, 0.19]], [new THREE.BoxGeometry(0.1, 0.94, 0.1), [0.97, 1.6, 0.19]],
  ]);
  const label = new THREE.PlaneGeometry(1.86, 0.78); label.translate(0, 1.6, 0.19);
  // 背面（夹层里看到的）：木盖板 + 铁皮后板 + 拉环。原点：抽屉尾端底边中点，-Z 朝夹层
  const capTop = merge([[rbox(3.96, 0.14, 2.5, 0.04), [0, 2.03, 1.25]], [rbox(0.14, 1.85, 2.5, 0.03), [-1.92, 1.1, 1.25]], [rbox(0.14, 1.85, 2.5, 0.03), [1.92, 1.1, 1.25]]]);
  const capBack = merge([[rbox(4.0, 1.96, 0.12, 0.04), [0, 1.1, 0]]]);
  const capRing = merge([[ring(0.3, 0.06, 7, 20), [0, 0.62, -0.16], [0.3, 0, 0]], [cyl(0.1, 0.2, 10), [0, 0.92, -0.1], [PI / 2, 0, 0]], [new THREE.BoxGeometry(1.9, 0.06, 0.06), [0, 1.98, -0.08]], [new THREE.BoxGeometry(1.9, 0.06, 0.06), [0, 1.24, -0.08]]]);
  return { frontG, body, pull, label, capTop, capBack, capRing };
}

// 抽屉里装的东西：每种一份几何，铺满 3.7 × 4.3，顶面约在 2.05
// 抽屉里成堆的小零件：省面数的版本（每件几十个三角形）
const ringShape = (sides, r, hole) => { const s = new THREE.Shape(), h = new THREE.Path(); for (let i = 0; i <= sides; i++) { const a = i / sides * TAU; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } for (let i = 0; i <= 8; i++) { const a = -i / 8 * TAU; h[i ? 'lineTo' : 'moveTo'](Math.cos(a) * hole, Math.sin(a) * hole); } s.holes.push(h); return s; };
const flat = (s, h) => { const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }); g.rotateX(-PI / 2); return g; };
const loNut = (r, h) => flat(ringShape(6, r, r * 0.52), h), loWasher = (r) => flat(ringShape(12, r, r * 0.45), 0.05);
const loScrew = (len) => lathe([[0, 0], [0.05, 0.08], [0.07, 0.12], [0.07, len - 0.1], [0.17, len - 0.02], [0.15, len + 0.04], [0, len + 0.05]], 7);
export function contentGeos(M) {
  const P = (n, y, f) => { const a = []; for (let i = 0; i < n; i++) a.push(f(rnd(-1.65, 1.65), rnd(-4.2, -0.35), y + rnd(-0.05, 0.05), i)); return a; };
  const bed = (y) => [rbox(3.72, 0.3, LEN - 0.3, 0.05), [0, y - 0.15, -LEN / 2]];
  const bump = (n, r, y) => P(n, y, (x, z, h) => [ball(1, 10, 6), [x, h, z], [0, rnd(0, 6), 0], [r * rnd(0.8, 1.3), r * 0.42, r * rnd(0.8, 1.3)]]);
  const spring = []; for (let i = 0; i <= 120; i++) { const a = i / 120 * TAU * 6; spring.push([Math.cos(a) * 1.15, i / 120 * 1.4, Math.sin(a) * 1.15]); }
  return {
    nut: { mat: M('brass'), geo: merge([bed(1.85), ...P(64, 1.86, (x, z, y) => [loNut(0.3, 0.2), [x, y, z], [rnd(-0.3, 0.3), rnd(0, 6), rnd(-0.3, 0.3)], rnd(0.8, 1.15)])]) },
    screw: { mat: M('steel'), geo: merge([bed(1.8), ...P(46, 1.92, (x, z, y) => [loScrew(0.9), [x, y, z], [PI / 2 + rnd(-0.15, 0.15), 0, rnd(0, 6)], rnd(0.9, 1.2)])]) },
    washer: { mat: M('copper'), geo: merge([bed(1.86), ...P(60, 1.88, (x, z, y) => [loWasher(0.34), [x, y, z], [rnd(-0.3, 0.3), 0, rnd(-0.3, 0.3)], rnd(0.8, 1.2)])]) },
    cotton: { mat: M('felt', { color: '#f3ede0' }), geo: merge([bed(1.7), ...bump(30, 0.62, 1.82)]) },
    button: { mat: M('paintYellow'), geo: merge([bed(1.82), ...P(52, 1.86, (x, z, y) => [cyl(0.32, 0.12, 14), [x, y, z], [rnd(-0.3, 0.3), 0, rnd(-0.3, 0.3)], rnd(0.8, 1.2)])]) },
    felt: { mat: M('felt', { color: '#e0705a' }), geo: merge([bed(1.8), ...P(12, 1.9, (x, z, y) => [rbox(1.6, 0.1, 1.1, 0.04), [x * 0.7, y, z], [0, rnd(0, 6), 0]])]) },
    card: { mat: M('paper'), geo: merge([bed(1.86), ...P(16, 1.92, (x, z, y) => [rbox(1.5, 0.04, 1, 0.01), [x * 0.7, y, z], [0, rnd(-0.5, 0.5), 0]])]) },
    bearing: { mat: new THREE.MeshStandardMaterial({ color: '#dfe5ea', metalness: 1, roughness: 0.16, envMapIntensity: 1.5 }), geo: merge([bed(1.62), ...P(70, 1.8, (x, z, y) => [ball(0.26, 9, 6), [x, y, z]])]) },
    tack: { mat: M('brass', { color: '#ffb09a' }), geo: merge([bed(1.6), ...P(90, 1.62, (x, z, y) => [tackGeo(), [x, y, z], [rnd(-0.3, 0.3), 0, rnd(-0.3, 0.3)], rnd(1.1, 1.6)])]) },
    spring: { mat: M('steel', { color: '#ffd9b8' }), geo: merge([bed(0.6), [tube(spring, 0.12, 180, 7), [0, 0.6, -2]], [cyl(1.45, 0.16, 28), [0, 2.0, -2]], [ring(1.45, 0.07, 6, 28), [0, 2.08, -2], [PI / 2, 0, 0]]]) },
  };
}

export function lampBody(b, m) { // ch1 里那盏台灯，这时候灯座还空着
  const q = [V(-10.6, 1, 3.4), V(-12.2, 8.6, 3.8), V(-4.4, 14.2, 5.4)];
  b.add(m, lathe([[0, 0], [2.5, 0], [2.6, 0.12], [2.5, 0.5], [1.2, 0.85], [0.5, 1.0], [0, 1.0]], 48), [-10.6, 0, 3.4]);
  const rod = (a, c, r, mat, off = 0) => { const d = c.clone().sub(a), l = d.length(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())), o = a.clone().add(c).multiplyScalar(0.5); b.add(mat, cyl(r, l, 14), [o.x, o.y, o.z + off], [e.x, e.y, e.z]); };
  for (const o of [-0.32, 0.32]) { rod(q[0], q[1], 0.13, 'steel', o); rod(q[1], q[2], 0.13, 'steel', o); }
  for (const [i, a] of [[0, 0.12], [1, 0.1]]) { const p = [], d = q[i + 1].clone().sub(q[i]); for (let k = 0; k <= 90; k++) { const c = q[i].clone().addScaledVector(d, a + k / 90 * 0.4); p.push([c.x + Math.cos(k * 1.1) * 0.2, c.y, c.z + Math.sin(k * 1.1) * 0.2]); } b.add('steelDark', tube(p, 0.04, 300, 5)); }
  for (const p of q) b.add('brass', cyl(0.42, 1.1, 24), p.toArray(), [PI / 2, 0, 0]);
  const h = b.at([-3.8, 13.2, 5.5], [0, 0, 0.32]);
  h.add(m, lathe([[2.75, -1.7], [2.8, -1.62], [1.5, 0.5], [0.9, 1.1], [0.75, 1.9], [0.5, 2.1], [0, 2.15]], 48)).add('paper', lathe([[0, 0.9], [0.8, 0.9], [1.42, 0.42], [2.72, -1.68]], 48));
  h.add('brass', cyl(0.34, 0.8, 20), [0, 0.5, 0]).add('steelDark', cyl(0.24, 0.06, 20), [0, 0.08, 0]);                 // 空灯座
  b.add('rubber', tube([[-12.4, 0.2, 2.2], [-13.4, 0.1, 1], [-14.6, -0.6, 0.6], [-14.9, -6, 1], [-14.9, -15, 1]], 0.11, 40, 8));
  return V(-3.55, 12.45, 5.5);                                                                                              // 灯泡拧上后的位置
}

export function makeBulb(M) { // 灯泡：原点在螺口底，玻璃朝上，高约 2
  const g = new THREE.Group();
  const cap = new THREE.Mesh(merge([[lathe([[0, 0], [0.12, 0], [0.28, 0.1], [0.32, 0.18], [0.28, 0.26], [0.32, 0.34], [0.28, 0.42], [0.32, 0.5], [0.28, 0.6]], 22)]]), M('brass'));
  const glassM = new THREE.MeshPhysicalMaterial({ color: '#fff1d6', roughness: 0.06, transparent: true, opacity: 0.34, emissive: '#ffb45a', emissiveIntensity: 0.12, depthWrite: false, envMapIntensity: 2 });
  const glass = new THREE.Mesh(lathe([[0.28, 0.6], [0.36, 0.82], [0.62, 1.22], [0.66, 1.55], [0.5, 1.9], [0.24, 2.08], [0, 2.12]], 32), glassM);
  const wireM = new THREE.MeshStandardMaterial({ color: '#7a4a20', emissive: '#ff9a3c', emissiveIntensity: 1.5 });
  const wire = new THREE.Mesh(merge([[tube([[-0.1, 0.6, 0], [-0.22, 1.2, 0], [-0.12, 1.5, 0], [-0.04, 1.32, 0], [0.04, 1.5, 0], [0.12, 1.32, 0], [0.22, 1.2, 0], [0.1, 0.6, 0]], 0.022, 60, 6)]]), wireM);
  cap.castShadow = true; g.add(cap, glass, wire);
  return { group: g, glow(k) { wireM.emissiveIntensity = 0.6 + k * 7; glassM.emissiveIntensity = 0.06 + k * 0.7; } };
}

// 静态柜体：全部放进 cab 组，跟着一起倾斜
export function buildShell(K, cab, C) {
  const green = K.M('paint', { color: '#4f7f64' }), greenD = K.M('paint', { color: '#27463a' }), M = K.M;
  const b = K.bag(cab), [A, B, D] = WALLS;
  const body = (y0, y1, z0, z1) => { b.add(greenD, rbox(HALF * 2, y1 - y0, z0 - z1, 0.12), [0, (y0 + y1) / 2, (z0 + z1) / 2], [0, 0, 0], 1, 0.16); };
  body(-15, 7.0, A.z, BACK); body(7.0, 19.0, B.z, BACK);
  // C 段只有前框是实的，后面是夹层
  b.add(greenD, rbox(HALF * 2, 11.7, 3.9, 0.1), [0, 25.05, -28], [0, 0, 0], 1, 0.16);
  // 露台：浅木台面 + 压条，和墨绿柜体拉开明度
  const deck = (y, z0, z1, x0 = -HALF, x1 = HALF) => { const W = x1 - x0, n = Math.max(1, Math.round(W / 3.8)); for (let i = 0; i < n; i++) b.add('woodLight', rbox(W / n - 0.05, 0.3, z0 - z1 - 0.02, 0.05), [x0 + (i + 0.5) * W / n, y - 0.15, (z0 + z1) / 2], [0, 0, 0], 1, 0.2); };
  const trim = (y, z) => { b.add(green, rbox(HALF * 2 + 0.5, 0.42, 0.5, 0.12, 2), [0, y - 0.34, z + 0.12], [0, 0, 0], 1, 0.2); b.add('brass', rbox(HALF * 2 + 0.54, 0.08, 0.1, 0.03), [0, y - 0.5, z + 0.38]); };
  deck(7.2, A.z + 0.1, B.z); deck(19.2, B.z + 0.1, D.z); trim(7.2, A.z); trim(19.2, B.z);
  // 柜顶：留一个天窗通夹层
  const [hx0, hx1, hz0, hz1] = C.hatch;
  deck(31.2, D.z + 0.1, hz0); deck(31.2, hz1, BACK); deck(31.2, hz0, hz1, -HALF, hx0); deck(31.2, hz0, hz1, hx1, HALF); trim(31.2, D.z);
  for (const [x, z, w, d] of [[(hx0 + hx1) / 2, hz0 + 0.08, hx1 - hx0 + 0.4, 0.18], [(hx0 + hx1) / 2, hz1 - 0.08, hx1 - hx0 + 0.4, 0.18], [hx0 - 0.08, (hz0 + hz1) / 2, 0.18, hz0 - hz1], [hx1 + 0.08, (hz0 + hz1) / 2, 0.18, hz0 - hz1]]) b.add('brass', rbox(w, 0.14, d, 0.04), [x, 31.25, z]);
  // 立柱、铆钉、横档
  const rivets = [];
  for (const w of WALLS) {
    const h = w.rows * RH;
    for (let c = 0; c <= 5; c++) b.add(green, rbox(0.22, h, 0.16, 0.05), [(c - 2.5) * CW, w.y + h / 2, w.z + 0.04], [0, 0, 0], 1, 0.2);
    for (let r = 0; r <= w.rows; r++) { b.add(green, rbox(HALF * 2, 0.2, 0.14, 0.05), [0, w.y + r * RH, w.z + 0.03], [0, 0, 0], 1, 0.2, true); for (const x of [-11.15, 11.15]) rivets.push([[x, w.y + r * RH + 0.6, w.z + 0.1], [PI / 2, 0, 0], 1], [[x, w.y + r * RH + 1.6, w.z + 0.1], [PI / 2, 0, 0], 1]); }
    for (const x of [-11.2, 11.2]) b.add(green, rbox(0.5, h, 0.3, 0.08), [x, w.y + h / 2, w.z + 0.04], [0, 0, 0], 1, 0.2);
  }
  inst(cab, lathe([[0.09, 0], [0.08, 0.05], [0, 0.07]], 8), M('brass'), rivets.filter(([p]) => p[1] < 31), false);
  // 夹层：后板和侧板只有朝里的一面，镜头在外面也看得进来
  const inner = M('wood', { color: '#a08a76' });
  b.add(inner, new THREE.PlaneGeometry(HALF * 2, 11.6), [0, 25, BACK], [0, 0, 0], 1, 0.12);
  b.add(inner, new THREE.PlaneGeometry(8, 11.6), [-HALF, 25, -34], [0, PI / 2, 0], 1, 0.12); b.add(inner, new THREE.PlaneGeometry(8, 11.6), [HALF, 25, -34], [0, -PI / 2, 0], 1, 0.12);
  for (let c = 0; c <= 5; c++) b.add('steelDark', rbox(0.3, 11.4, 0.24, 0.05), [(c - 2.5) * CW, 24.9, -30.05]);
  for (let r = 0; r <= 5; r++) b.add('steelDark', rbox(HALF * 2, 0.22, 0.22, 0.05), [0, 19.2 + r * RH, -30.05]);
  for (const y of C.cats) { // 两条窄栈道
    for (let i = 0; i < 6; i++) b.add('woodLight', rbox(3.7, 0.2, 2.36, 0.05), [-9.4 + i * 3.76, y - 0.1, -34.8], [0, 0, 0], 1, 0.2, true);
    for (const x of [-9, -3, 3, 9]) { b.add('steelDark', rbox(0.16, 0.16, 3.4, 0.03), [x, y - 0.28, -36.4]); b.add('steelDark', rbox(0.12, 1.6, 0.12, 0.03), [x, y - 0.9, -37.6], [0.6, 0, 0]); }
  }
  book(b.at([7, C.cats[1], -34.8], [0, PI / 2, 0]), 2.2, 0.52, 3.2, 'paintTeal');
  for (const x of [-7.5, 1.5, 6]) b.add('rubber', tube([[x, 30.6, -37.4], [x + 0.6, 27.5, -37.2], [x - 0.3, 24, -37.5], [x + 0.8, 20.5, -37.2], [x + 2.4, 19.3, -36.6]], 0.09, 40, 6));
  // 左侧的木箱台阶，通高走廊
  for (const [y, z] of [[9.6, -13.5], [12.0, -10.4]]) {
    const g = b.at([-13.3, 0, z]); g.add('woodPainted', rbox(3.6, y + 15, 3.0, 0.1), [0, (y - 15) / 2, 0], [0, 0, 0], 1, 0.2); g.add('woodLight', rbox(3.7, 0.24, 3.08, 0.07), [0, y - 0.12, 0], [0, 0, 0], 1, 0.2);
    for (let i = 0; i < 4; i++) { g.add('wood', rbox(2.9, 1.9, 0.12, 0.05), [0, y - 1.5 - i * 2.2, 1.52]); g.add('brass', cyl(0.16, 0.2, 14), [0, y - 1.5 - i * 2.2, 1.66], [PI / 2, 0, 0]); }
  }
  b.add('steelDark', rbox(0.5, 7.2, 0.5, 0.08), [9.6, 10.8, -7.5]); b.add('steelDark', rbox(1.6, 0.24, 2.4, 0.06), [9.4, 13.9, -7.5]);  // 走廊右端的支柱
  // 露台上的小摆设：靠两侧，不挡路
  spool(b.at([10, 7.2, -8]), 0.8, 1.4, M('felt', { color: '#e0525e' })); pencil(b.at([5.2, 7.2, -7.2], [0, 0.2, 0]), 3.2, 0.09, 'paintRed');
  note(b, [-6.6, 7.21, -8.2], 0.2, '零件柜\n轻拉轻放', '#a9cfa4'); note(b, [6.8, 19.21, -18], -0.15, '谁又把\n把手换成\n铜的？', '#e9b7a2');
  book(b.at([9.4, 19.2, -18.4], [0, 0.3, 0]), 2.6, 0.7, 3.4, 'paintYellow'); cork(b.at([-10, 19.2, -17.6]), 0.42, 0.9);
  spool(b.at([-9.6, 31.2, -36]), 1.0, 1.7, M('felt', { color: '#6fb8c9' })); book(b.at([-6.2, 31.2, -36.2], [0, -0.2, 0]), 4, 0.9, 2.8, 'paintRed'); book(b.at([-6.0, 32.1, -36.2], [0, 0.1, 0]), 3.4, 0.7, 2.6, 'leather');
  note(b, [-3.4, 31.21, -28.6], 0.1, '易碎\n说你呢', '#f3d77a');
  b.flush();
  cab.children.forEach((m) => { if (m.isMesh) m.receiveShadow = true; });
  return b.group;
}
