// 皮影戏的核心：灯、道具、幕布上的影子。画面和碰撞用同一个投影：以灯为中心把道具放大到幕布平面（z=0）
// 影子碰撞体自己算位移（带缩放），站在上面的人跟着影子表面走；被影子从旁边或上面盖住时，从影子里冒到顶上
import * as THREE from 'three';

const { clamp, damp } = THREE.MathUtils;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ONE = V(1, 1, 1), ZAX = V(0, 0, 1);

// 只取最暗：影子叠在一起不会越叠越黑，也没有接缝
export const inkOf = (color) => new THREE.MeshBasicMaterial({ color, fog: false, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, side: THREE.DoubleSide });

export function createShadows(game, { LZ = 11.6, maxV = 11 } = {}) {
  const { scene, world, audio, fx } = game, _a = V(), _b = V(), _c = V(), _m = new THREE.Matrix4(), _n = new THREE.Matrix4(), _q = new THREE.Quaternion();
  const W = { lamps: [], props: [], LZ, walker: null, merge: 0 };
  const core = inkOf('#1b0c07'), soft = inkOf('#8a4f22'); W.core = core; W.soft = soft;

  // 点光源投到 z=0：可以直接当 modelMatrix 用（带透视除法）
  const proj = (L, out) => out.set(L.z, 0, -L.x, 0, 0, L.z, -L.y, 0, 0, 0, -0.06, 0.06 * L.z, 0, 0, -1, L.z);
  W.proj = proj; W.k = (z) => LZ / (LZ - z);
  W.at = (L, x, y, z, out) => { const k = L.z / (L.z - z); return out.set(L.x + (x - L.x) * k, L.y + (y - L.y) * k, 0); };

  W.lamp = (x, y, o = {}) => { const l = { pos: V(x, y, LZ), on: 1, core: o.core ? inkOf(o.core) : core, soft: o.soft ? inkOf(o.soft) : soft }; W.lamps.push(l); return l; };

  // 一件道具：shape 是轮廓（局部坐标），rects 是能踩的方块 [cx, cy, w, h]
  W.prop = ({ name, mesh, rects, step = Math.PI / 4, spin = 0, z = 4 }) => {
    const g = new THREE.Group(); g.add(mesh); scene.add(g);
    const P = { name, g, rects, step, pos: V(0, -1, z), ang: spin, want: V(0, -1, z), wantA: spin, held: null, casts: [], solid: true, visible: true, home: spin };
    P.cast = (lamp) => { // 这件道具在这盏灯下的影子：一团深的、三团错开的浅边、一组碰撞体
      const vis = [0, 1, 2].map((i) => { const m = new THREE.Mesh(mesh.geometry, i ? lamp.soft : lamp.core); m.matrixAutoUpdate = false; m.frustumCulled = false; m.renderOrder = i ? 5 : 6; m.visible = false; scene.add(m); return m; });
      const cols = rects.map(([, , w, h]) => { const c = world.addBox({ pos: [0, -60, 0], size: [w, h, 2.4], data: { surface: 'paper', shadow: P, noCam: true } }); c.moving = false; c.enabled = false; return c; });
      const c = { lamp, vis, cols, live: false, s: 0, x: 0, y: 0, a: 0 }; P.casts.push(c); return c;
    };
    W.props.push(P); return P;
  };

  const put = (P, c, dt, on) => {
    const L = c.lamp.pos, k = L.z / (L.z - P.pos.z), x = L.x + (P.pos.x - L.x) * k, y = L.y + (P.pos.y - L.y) * k, a = P.ang, was = c.live && on;
    // 旧影子 → 新影子的变换（平移、旋转、缩放），站着的人用它搬
    _m.compose(_a.set(c.x, c.y, 0), _q.setFromAxisAngle(ZAX, c.a), _b.set(c.s, c.s, 1)); _n.compose(_a.set(x, y, 0), _q.setFromAxisAngle(ZAX, a), _b.set(k, k, 1)); const D = _n.multiply(_m.invert());
    const wk = W.walker, ca = Math.cos(a), sa = Math.sin(a);
    P.rects.forEach(([cx, cy, w, h], i) => {
      const col = c.cols[i]; col.pos.set(x + (cx * ca - cy * sa) * k, y + (cx * sa + cy * ca) * k, 0); col.quat.setFromAxisAngle(ZAX, a); col.inv.copy(col.quat).invert(); col.half.set(w * k / 2, h * k / 2, 1.2); col.cur.compose(col.pos, col.quat, ONE); col.updateBounds();
      if (was) { col.delta.copy(D); col.moved = true; if (wk) { _a.copy(wk.pos).applyMatrix4(D).sub(wk.pos).divideScalar(Math.max(dt, 1e-3)); const l = _a.length(); if (l > maxV) _a.multiplyScalar(maxV / l); col.velocity.set(_a.x, clamp(_a.y, -9, 9), 0); } } else { col.delta.identity(); col.moved = false; col.velocity.set(0, 0, 0); }
      col.enabled = on && P.solid && W.merge <= 0;
    });
    Object.assign(c, { x, y, a, s: k, live: on });
    c.vis.forEach((m, i) => { m.visible = on && P.visible; if (!m.visible) return; _a.copy(L); if (i) _a.x += (i - 1.5) * 0.36; if (i) _a.y += (i - 1.5) * 0.1; proj(_a, m.matrix); m.matrix.multiply(P.g.children[0].matrixWorld); m.matrixWorldNeedsUpdate = true; });
  };

  // 人身体中心陷在影子里多深（>0 为在里面）
  const inside = (p) => { _c.copy(p.pos); if (p.ground?.data?.shadow && p.ground.moved) _c.applyMatrix4(p.ground.delta); for (const P of W.props) if (P.solid && !P.fixed) for (const c of P.casts) if (c.live) for (const q of c.cols) { _a.set(_c.x, _c.y + 0.55, 0).sub(q.pos).applyQuaternion(q.inv); if (Math.abs(_a.x) < q.half.x - 0.02 && Math.abs(_a.y) < q.half.y + 0.12) return q; } return null; };
  W.inside = inside;
  const headIn = (p) => { for (const P of W.props) if (P.solid && !P.fixed) for (const c of P.casts) if (c.live) for (const q of c.cols) { _a.set(p.pos.x, p.pos.y + 1.12, 0).sub(q.pos).applyQuaternion(q.inv); if (Math.abs(_a.x) < q.half.x + 0.1 && Math.abs(_a.y) < q.half.y + 0.05) return true; } return false; };
  // 站在地上时影子从头顶压下来：别把人压进地里
  const pressed = (p) => { if (W.stood > 0.3 || p.vel.y > 1) return false; for (const P of W.props) if (P.solid && !P.fixed) for (const c of P.casts) if (c.live) for (const q of c.cols) { if (q.velocity.y > -0.3) continue; _a.set(p.pos.x, p.pos.y + 1.27, 0).sub(q.pos).applyQuaternion(q.inv); if (Math.abs(_a.x) < q.half.x + 0.1 && Math.abs(_a.y) < q.half.y) return true; } return false; };

  W.update = (dt) => {
    for (const P of W.props) {
      // 道具跟手，限速：影子最快 maxV
      const k = LZ / (LZ - P.pos.z), f = 1 - Math.exp(-dt * 13); _b.copy(P.want).sub(P.pos).multiplyScalar(f); const lim = maxV / k * dt, l = _b.length(); if (P.held && !P.snap && l > lim) _b.multiplyScalar(lim / l); P.pos.add(_b); P.snap = false;
      const da = Math.atan2(Math.sin(P.wantA - P.ang), Math.cos(P.wantA - P.ang)); P.ang += clamp(da * (1 - Math.exp(-dt * 10)), -3.2 * dt, 3.2 * dt);
      P.g.position.copy(P.pos); P.g.rotation.z = P.ang; P.g.updateMatrixWorld(true);
      for (const c of P.casts) put(P, c, dt, !!(P.held || P.fixed) && c.lamp.on > 0.5 && P.pos.z > 0.6);
    }
    // 冒出来：影子盖住了人，就关掉碰撞，把人往上送，直到脚露出影子
    const p = W.walker; if (!p?.alive || p.rider) { W.merge = 0; return; }
    W.stood = p.grounded && !p.ground?.data?.shadow ? 0 : (W.stood ?? 9) + dt; // 离上次踩在实地上多久了
    const q = p.active ? null : inside(p);
    if (W.merge > 0) { if (!q && !headIn(p)) { W.merge = 0; p.vel.y = Math.max(p.vel.y, 5.5); for (const P of W.props) for (const c of P.casts) for (const o of c.cols) o.enabled = c.live && P.solid; } else { W.merge += dt; p.pos.y += Math.min(13 * dt, 0.5); p.vel.y = 1.5; p.grounded = false; p.ground = null; } }
    else if (!p.active && pressed(p) || q && (W.deep = (W.deep ?? 0) + dt) > 0.03) { W.merge = 0.001; W.deep = 0; for (const P of W.props) for (const c of P.casts) for (const o of c.cols) o.enabled = false; audio.sfx('shadowPop', { pos: p.pos }); fx.burst(_b.copy(p.pos).setY(p.pos.y + 0.6), '#ffcf7a', 10); }
    else if (!q) W.deep = 0;
  };

  // 人的影子：把角色的蒙皮网格再投影一遍（真的影子，手里的东西也在里面）
  W.bodyCast = (p, lamp) => {
    const list = []; p.avatar.root.traverse((o) => { if (o.isMesh) list.push(o); });
    const tw = list.map((o) => { let m; if (o.isSkinnedMesh) { m = new THREE.SkinnedMesh(o.geometry, lamp.core); m.bindMode = 'detached'; m.bind(o.skeleton, o.bindMatrix); m.onBeforeRender = () => m.bindMatrixInverse.copy(o.bindMatrixInverse); } else m = new THREE.Mesh(o.geometry, lamp.core); m.userData.shared = true; m.matrixAutoUpdate = false; m.frustumCulled = false; m.renderOrder = 6; m.visible = false; m.castShadow = false; scene.add(m); return [m, o]; });
    const b = { on: false, tw, lamp, update() { const lamp = b.lamp, on = b.on && p.alive && lamp.on > 0.5; for (const [m, o] of tw) { m.visible = on && o.visible; if (!m.visible) continue; proj(lamp.pos, m.matrix).multiply(o.matrixWorld); m.matrixWorldNeedsUpdate = true; } } }; return b;
  };
  return W;
}

// 把角色变成剪影：换成黑材质、压扁贴在幕布上。restore 还原得一干二净
export function silhouette(game, p, { z = 0.12, keep = () => false } = {}) {
  const g = new THREE.Group(); g.scale.z = 0.03; g.position.z = z; game.scene.add(g);
  const black = new THREE.MeshBasicMaterial({ color: '#160a06', fog: false }), hole = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd48a').multiplyScalar(1.15), fog: false }), saved = [];
  black.userData.shared = hole.userData.shared = true;
  g.add(p.avatar.root); p.avatar.root.traverse((o) => { if (!o.isMesh) return; saved.push([o, o.material, o.castShadow, o.receiveShadow]); o.material = keep(o) ? hole : black; o.castShadow = o.receiveShadow = false; });
  let on = true; return { g, black, restore() { if (!on) return; on = false; for (const [o, m, c, r] of saved) { o.material = m; o.castShadow = c; o.receiveShadow = r; } game.scene.add(p.avatar.root); g.removeFromParent(); black.dispose(); hole.dispose(); } };
}
export { damp };
