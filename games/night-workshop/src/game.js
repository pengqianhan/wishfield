// 关卡用的总接口：搭方块、放道具、能力目标、检查点、过场……实现 DESIGN.md 里的 game。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createWorld, toQuat } from './physics.js';

const vec = (a) => (a?.isVector3 ? a.clone() : new THREE.Vector3(...a));
const smooth = (t) => t * t * (3 - 2 * t);

// 缺模型时的占位尺寸 [宽, 高, 深]
const SIZES = {
  desk_lamp_arm_01: [12.3, 17.6, 8.2], adjustable_wrench: [1.4, 5.1, 0.6], combination_wrench: [1.1, 0.4, 6.7], screwdriver: [0.5, 4.2, 0.5],
  flathead_screwdriver: [0.6, 5.2, 0.6], pliers: [1.1, 3.6, 0.4], measuring_tape_01: [0.8, 1.5, 3.4], alarm_clock_01: [4.6, 3.5, 3.4],
  vintage_oil_lamp: [4.4, 16, 4.4], lightbulb_01: [1.2, 2, 1.2], book_encyclopedia_set_01: [11, 4.7, 3.3], can_rusted: [2.5, 3, 2.5],
  small_oil_can_01: [5.3, 4.7, 2.1], cross_pein_hammer: [2, 6, 0.5], wooden_hammer_01: [2.2, 5.6, 0.5], handsaw_wood: [0.8, 3.3, 12.7],
  rubber_duck_toy: [4.3, 5.7, 6], vintage_hand_drill: [2.5, 9.7, 2.8], mantel_clock_01: [9.7, 3.2, 5], vintage_pocket_watch: [1.2, 1.6, 0.3],
  metal_toolbox: [8, 6.9, 5.8], wooden_crate_01: [16.5, 7, 8.2], cardboard_box_01: [7.7, 6.8, 10.3], spray_paint_bottles: [3.2, 4.6, 1.3],
  russian_food_cans_01: [2.8, 1.7, 0.9], boombox: [14.5, 9.4, 3.7], vintage_video_camera: [1.4, 2.9, 2.7], Lantern_01: [2.4, 5.9, 1.9],
  drill_press_01: [7.3, 18, 12], potted_plant_04: [3.4, 5.4, 3.7], wooden_bookshelf_worn: [27.5, 41, 11.6],
  hanging_industrial_lamp: [11, 27, 11], vintage_grandfather_clock_01: [20, 44, 16],
};
const SIZE_MAT = (n) => (/book|cardboard/.test(n) ? 'cardboard' : /wood|crate|clock/.test(n) ? 'wood' : /can|toolbox|oil|spray/.test(n) ? 'paintRed' : 'steel');

export function createGame({ stage, fx, audio, ui, assets, mats, vibrate, relabel }) {
  const world = createWorld();
  const listeners = {};
  let entities = [], checkpoints = [], hints = [], collects = [], exits = [], path = null, pathLen = 0;
  let waters = [], winds = [];
  const ledger = new Map(), NEVER = new Promise(() => {}); // 铜纽扣账本；永远不会完成的承诺
  let cutQueue = Promise.resolve(), openGate = null, gate = null, epoch = 0;

  const game = {
    THREE, world, stage, fx, audio, ui, assets, mats, vibrate,
    get scene() { return stage.scene; },
    players: [], cameras: [], targets: [], time: 0, timescale: 1, respawnTime: 1.6, god: false, fastCut: false,
    stats: { time: 0, buttons: 0, totalButtons: 0, deaths: [0, 0] },
    cut: null, objectiveText: '', checkpointIndex: -1, finished: false, checkpoints,
    quiet: false, // 从中间开始时，前面攒下的台词和过场不再补播
    level: '',    // 正在玩哪个关卡文件，铜纽扣按它记账

    on(type, fn) { (listeners[type] ??= []).push(fn); return game; },
    emit(type, ...a) { listeners[type]?.forEach((fn) => fn(...a)); return !!listeners[type]?.length; },
    add(e) { entities.push(e); return e; },

    // ---------- 搭景 ----------
    block({ pos, size, rot, mat = 'wood', shape = 'box', moving = false, round = 0.06, visible = true, collide = true, data, oneWay, bounce }) {
      const m = typeof mat === 'string' ? mats.get(mat) : mat;
      let geo;
      if (shape === 'box') {
        const r = Math.min(round, Math.min(...size) * 0.3);
        geo = r > 0.005 ? new RoundedBoxGeometry(size[0], size[1], size[2], 2, r) : new THREE.BoxGeometry(...size);
      } else {
        const R = size[0] / 2, h = size[1] / 2, b = Math.min(round, R * 0.3, h * 0.5);
        const pts = [[0, -h], [R - b, -h], [R - b * 0.3, -h + b * 0.3], [R, -h + b], [R, h - b], [R - b * 0.3, h - b * 0.3], [R - b, h], [0, h]];
        geo = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), R > 3 ? 64 : 32);
        geo = geo.toNonIndexed(); geo.computeVertexNormals(); // 端面要平，不要被平均法线弄圆
      }
      mats.worldUV?.(geo);
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.copy(vec(pos)); mesh.quaternion.copy(toQuat(rot));
      mesh.castShadow = mesh.receiveShadow = true; mesh.visible = visible;
      game.scene.add(mesh);
      const o = { pos, rot, moving, oneWay, bounce, data: data ?? { surface: surfaceOf(mat) } };
      const col = !collide ? null : shape === 'box' ? world.addBox({ ...o, size }) : world.addCylinder({ ...o, radius: size[0] / 2, height: size[1] });
      return { mesh, col };
    },

    prop(name, { pos, rot, scale = 1, collider = 'box', fallback, moving = false } = {}) {
      let model;
      if (assets.has(name)) model = assets.make(name);
      else if (fallback) model = fallback();
      else {
        const s = SIZES[name] ?? [1, 1, 1];
        const g = new RoundedBoxGeometry(...s, 2, Math.min(...s) * 0.2); g.translate(0, s[1] / 2, 0); mats.worldUV?.(g);
        model = new THREE.Mesh(g, mats.get(SIZE_MAT(name))); model.castShadow = model.receiveShadow = true;
      }
      const mesh = new THREE.Group(); mesh.name = name;
      model.scale.multiplyScalar(scale); model.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(model), size = bb.getSize(new THREE.Vector3()), mid = bb.getCenter(new THREE.Vector3());
      const q = toQuat(rot);
      const rb = bb.clone().applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q));
      const shift = new THREE.Vector3(-(rb.min.x + rb.max.x) / 2, -rb.min.y, -(rb.min.z + rb.max.z) / 2);
      mesh.position.copy(vec(pos)).add(shift); mesh.quaternion.copy(q);
      mesh.add(model); game.scene.add(mesh); mesh.updateMatrixWorld(true);

      const surface = /can|wrench|plier|tool|drill|lamp|screw|spray|watch/.test(name) ? 'metal' : /book|cardboard/.test(name) ? 'paper' : 'wood';
      const list = collider === 'none' ? [] : Array.isArray(collider) ? collider
        : [collider === 'cylinder' ? { radius: Math.max(size.x, size.z) / 2, height: size.y, pos: mid } : { size, pos: mid }];
      const cols = list.map((c) => {
        const local = vec(c.pos ?? [0, 0, 0]);
        if (Array.isArray(collider)) local.multiplyScalar(scale);
        const cq = toQuat(c.rot), o = { pos: local.clone().applyQuaternion(q).add(mesh.position), rot: q.clone().multiply(cq), moving, data: { surface } };
        const k = Array.isArray(collider) ? scale : 1;
        const col = c.radius ? world.addCylinder({ ...o, radius: c.radius * k, height: c.height * k }) : world.addBox({ ...o, size: vec(c.size).multiplyScalar(k) });
        col.local = { pos: local, quat: cq };
        return col;
      });
      return { mesh, cols, col: cols[0], size };
    },

    move(o, pos, quat) {
      if (o.setPose) return o.setPose(pos, quat);
      if (pos) pos.isVector3 ? o.mesh.position.copy(pos) : o.mesh.position.set(...pos);
      if (quat) o.mesh.quaternion.copy(quat.isQuaternion ? quat : toQuat(quat));
      if (!o.cols) return o.col?.setPose(o.mesh.position, o.mesh.quaternion);
      for (const c of o.cols) {
        c.setPose(_v.copy(c.local.pos).applyQuaternion(o.mesh.quaternion).add(o.mesh.position), _q.copy(o.mesh.quaternion).multiply(c.local.quat));
      }
    },

    // ---------- 路线与镜头 ----------
    setPath(points) {
      path = new THREE.CatmullRomCurve3(points.map(vec), false, 'centripetal');
      pathLen = Math.max(60, points.length * 24);
      path.samples = path.getPoints(pathLen);
    },
    pathYaw(pos) {
      if (!path) return Math.PI;
      let best = 0, bd = Infinity;
      for (let i = 0; i < path.samples.length; i++) { const s = path.samples[i], d = (s.x - pos.x) ** 2 + (s.z - pos.z) ** 2 + ((s.y - pos.y) * 1.5) ** 2; if (d < bd) { bd = d; best = i; } }
      const n = path.samples.length - 1, a = path.samples[Math.max(0, Math.min(n, best) - 2)], b = path.samples[Math.min(n, best + 6)];
      if (Math.hypot(b.x - a.x, b.z - a.z) < 0.01) return Math.PI;
      return Math.atan2(b.x - a.x, b.z - a.z);
    },
    cameraHint(h) { const o = { radius: 5, ...h, pos: vec(h.pos) }; hints.push(o); return o; },
    hintAt(pos) {
      let best = null, bd = 1;
      for (const h of hints) { if (h.enabled === false) continue; const d = h.pos.distanceTo(pos) / h.radius; if (d < bd) { bd = d; best = h; } }
      return best;
    },
    cameraYaw: (id) => game.shared?.yaw ?? game.cameras[id]?.yaw ?? Math.PI,
    // 两人共用一个全屏镜头（划船、横版段落）：{ yaw, update(camera, dt) }；传 null 回到分屏
    shareView(view) {
      if (!view && game.shared) game.players.forEach((p) => (p.snapCamera = true));
      game.shared = view ? { camera: new THREE.PerspectiveCamera(46, 16 / 9, 0.1, 400), yaw: Math.PI, shake: 0, ...view } : null;
      game.shared?.update(game.shared.camera, 0);
    },

    // ---------- 本章的新能力 ----------
    // 没有瞄准到目标时，能力键就用工具。{ label:'泡泡', pose, model:Object3D, hideLine, onPress(p), onHold(p,dt), onRelease(p) }
    tool(id, def) {
      const p = game.players[id];
      p.stopTool(); p.tool = def;
      p.avatar.setTool?.(def?.model ?? null);
      relabel?.(id, def?.label ?? null);
    },
    // 一片水：人会浮起来、游得慢。level 可以随时改；heightAt(x,z,t) 返回波浪起伏；flow 是水流加速度
    water({ pos, size, level, flow = [0, 0, 0], heightAt }) {
      const c = vec(pos), w = { enabled: true, level: level ?? c.y + size[1] / 2, bottom: c.y - size[1] / 2, x0: c.x - size[0] / 2, x1: c.x + size[0] / 2, z0: c.z - size[2] / 2, z1: c.z + size[2] / 2, flow: vec(flow), heightAt, y: 0 };
      waters.push(w);
      return w;
    },
    waterAt(pos, dip = 0) {
      for (const w of waters) {
        if (!w.enabled || pos.x < w.x0 || pos.x > w.x1 || pos.z < w.z0 || pos.z > w.z1 || pos.y < w.bottom - 0.5) continue;
        const y = w.level + (w.heightAt?.(pos.x, pos.z, game.time) ?? 0);
        if (pos.y < y - dip) { w.y = y; return w; }
      }
      return null;
    },
    // 一股风：force 是加速度。撑伞滑翔时吃满，空中一半，站着三成
    wind({ pos, size, force, enabled = true }) {
      const c = vec(pos), h = vec(size).multiplyScalar(0.5), w = { enabled, pos: c, half: h, force: vec(force) };
      winds.push(w);
      return w;
    },

    // ---------- 玩法部件 ----------
    checkpoint({ pos, radius = 3, spawns, killY }) {
      const c = { pos: vec(pos), radius, spawns: spawns.map(vec), killY: killY ?? Math.min(...spawns.map((s) => vec(s).y)) - 12, index: checkpoints.length };
      checkpoints.push(c);
      if (checkpoints.length === 1) game.checkpointIndex = 0;
      return c;
    },
    hazard({ shape = 'sphere', pos, size, radius = 1, damage = 1, knock = 8, follow, rot }) {
      const h = { enabled: true, pos: vec(pos ?? [0, 0, 0]), dead: false };
      const half = size ? vec(size).multiplyScalar(0.5) : null, inv = toQuat(rot).invert();
      h.update = () => {
        if (!h.enabled) return;
        if (follow) follow.localToWorld(_c.copy(h.pos)); else _c.copy(h.pos);
        for (const p of game.players) {
          if (!p.alive) continue;
          _v.set(p.pos.x, p.pos.y + 0.6, p.pos.z).sub(_c);
          let hit;
          if (shape === 'box') { _v.applyQuaternion(inv); hit = Math.abs(_v.x) < half.x + 0.3 && Math.abs(_v.y) < half.y + 0.55 && Math.abs(_v.z) < half.z + 0.3; }
          else hit = Math.hypot(_v.x, Math.max(0, Math.abs(_v.y) - 0.3), _v.z) < radius + 0.3;
          if (hit) p.hurt(damage, _c);
        }
      };
      return game.add(h);
    },
    pad({ pos, radius = 1, onPress, onRelease, hold = true }) {
      const g = new THREE.Group(); g.position.copy(vec(pos));
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.14, radius * 1.22, 0.12, 40), mats.get('steelDark')); ring.position.y = 0.06;
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.96, radius, 0.16, 40), mats.get('brass')); plate.position.y = 0.16;
      const glow = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.05, 0.035, 8, 48), new THREE.MeshStandardMaterial({ color: '#331a08', emissive: '#ff9a3c', emissiveIntensity: 0.35 }));
      glow.rotation.x = Math.PI / 2; glow.position.y = 0.13;
      for (const m of [ring, plate]) m.castShadow = m.receiveShadow = true;
      g.add(ring, plate, glow); game.scene.add(g);
      const col = world.addCylinder({ pos: [g.position.x, g.position.y + 0.1, g.position.z], radius: radius * 1.1, height: 0.2, data: { surface: 'metal' } });
      const s = { pressed: false, count: 0, mesh: g, enabled: true, col };
      s.update = (dt) => {
        let n = 0, who = null;
        if (s.enabled) for (const p of game.players) {
          if (!p.alive) continue;
          const dx = p.pos.x - g.position.x, dz = p.pos.z - g.position.z, dy = p.pos.y - g.position.y;
          if (dx * dx + dz * dz < radius * radius * 1.2 && dy > -0.3 && dy < 0.6) { n++; who = p; }
        }
        s.count = n;
        if (n && !s.pressed) { s.pressed = true; audio.sfx('padDown', { pos: g.position }); onPress?.(who); }
        else if (!n && s.pressed && hold) { s.pressed = false; audio.sfx('padUp', { pos: g.position }); onRelease?.(); }
        plate.position.y = THREE.MathUtils.damp(plate.position.y, s.pressed ? 0.09 : 0.16, 14, dt);
        glow.material.emissiveIntensity = THREE.MathUtils.damp(glow.material.emissiveIntensity, s.pressed ? 3 : 0.35, 8, dt);
      };
      return game.add(s);
    },
    target(t) {
      const o = { kind: 'tap', range: 11, enabled: true, marker: true, label: '', ...t };
      if (typeof o.pos !== 'function') o.pos = vec(o.pos);
      game.targets.push(o);
      return o;
    },
    collect({ pos }) {
      // 同一章会分几次载入：总数只算一遍，捡过的不再出现
      const key = `${game.level}#${collects.length}`, known = ledger.get(key);
      if (known === undefined) { ledger.set(key, false); game.stats.totalButtons++; }
      if (known) { const e = { dead: true, update() {} }; collects.push(e); return e; }
      const m = new THREE.Mesh(buttonGeometry(), mats.get('brass'));
      m.position.copy(vec(pos)); m.castShadow = true; m.scale.setScalar(0.42);
      game.scene.add(m);
      const base = m.position.clone();
      const e = game.add({ update(dt, t) {
        m.rotation.y = t * 1.8 + base.x; m.position.y = base.y + Math.sin(t * 2 + base.z) * 0.12;
        for (const p of game.players) {
          if (!p.alive || _v.copy(p.pos).setY(p.pos.y + 0.6).distanceTo(m.position) > 1.05) continue;
          e.dead = true; m.removeFromParent(); game.stats.buttons++; ledger.set(key, true);
          audio.sfx('collect', { pos: base }); fx.collect(base); vibrate(p.id, 30);
          return;
        }
      } });
      collects.push(e);
      return e;
    },
    exit({ pos, radius = 3 }) {
      const c = vec(pos); let told = false;
      return game.add({ update() {
        const near = game.players.map((p) => p.alive && Math.abs(p.pos.y - c.y) < 4 && Math.hypot(p.pos.x - c.x, p.pos.z - c.z) < radius);
        if (near[0] && near[1]) { this.dead = true; game.finishChapter(); }
        else if ((near[0] || near[1]) && !told) { told = true; ui.toast(near[0] ? '等等铁铁' : '等等布布'); }
      } });
    },

    // ---------- 叙事与演出 ----------
    say(who, text, seconds) {
      if (game.quiet) return Promise.resolve();
      const mine = epoch;
      // 游戏中说话跟不上进度时，丢掉旧的，只说最新的
      if (!game.cut && talking.size >= 2) { talking.clear(); ui.clearSay?.(); }
      const line = {}; talking.add(line);
      return ui.say(who, text, seconds).then(() => { talking.delete(line); return mine === epoch ? undefined : NEVER; }); // 换关以后，上一关等着的后续不再执行
    },
    // 新的说话人：name 名牌，svg 头像（内联 SVG 字符串，viewBox 0 0 64 64），voice 借用谁的嗓音，pitch 音高
    speaker(id, { name, svg, voice = 'clock', pitch = 1 }) { ui.addSpeaker(id, { name, svg }); voices[id] = { voice, pitch }; },
    objective(text) { game.objectiveText = text ?? ''; },
    cutscene(shots) {
      const mine = epoch, quiet = game.quiet;
      cutQueue = cutQueue.then(() => gate).then(() => mine === epoch && playShots(shots, mine, quiet)).then(() => (mine === epoch ? undefined : NEVER));
      return cutQueue;
    },
    shake(amount, pos) {
      for (const p of game.players) {
        const k = pos ? Math.max(0, 1 - p.pos.distanceTo(pos.isVector3 ? pos : vec(pos)) / 26) : 1;
        if (k <= 0) continue;
        game.cameras[p.id]?.addShake(amount * k);
        if (amount * k > 0.25) vibrate(p.id, 40 + amount * k * 160);
      }
      if (game.cut) game.cut.shake = Math.max(game.cut.shake ?? 0, amount);
      if (game.shared) game.shared.shake = Math.min(1, game.shared.shake + amount);
    },
    slowmo(scale, seconds) { slow = { scale, left: seconds }; },
    finishChapter() { if (game.finished) return; game.finished = true; game.emit('finish'); },

    // ---------- 供主流程使用 ----------
    onDeath(p) {
      game.stats.deaths[p.id]++;
      if (game.players.every((q) => !q.alive)) game.emit('wipe');
    },
    spawnPoint(id) { const c = checkpoints[game.checkpointIndex]; return c ? c.spawns[id] : new THREE.Vector3(id * 1.5, 1, 0); },
    warp(i) { game.checkpointIndex = i; game.players.forEach((p) => p.reset(game.spawnPoint(p.id))); },
    begin() {
      epoch++;
      world.clear(); entities = []; hints = []; collects = []; exits = []; path = null;
      checkpoints.length = 0; game.targets.length = 0; game.checkpointIndex = -1;
      for (const k of Object.keys(listeners)) delete listeners[k];
      waters = []; winds = [];
      Object.assign(game, { shared: null, resultsAt: null, finished: false, objectiveText: '', cut: null, respawnTime: 1.6, timescale: 1 });
      slow = null;
      audio.stopLoops?.(); // 上一章忘了关的循环声
      ui.bossBar(null); ui.clearSay?.();
      cutQueue = Promise.resolve();
      gate = new Promise((r) => (openGate = r));
    },
    open() { openGate?.(); },
    freshLedger() { ledger.clear(); },

    update(real) {
      if (slow) { slow.left -= real; if (slow.left <= 0) slow = null; }
      const dt = real * (slow?.scale ?? 1);
      game.time += dt; game.dt = dt;
      const list = entities;
      for (const e of list) if (!e.dead) e.update(dt, game.time);
      if (list === entities && list.some((e) => e.dead)) entities = entities.filter((e) => !e.dead);
      world.step(dt);
      for (const w of winds) if (w.enabled) for (const p of game.players) {
        if (Math.abs(p.pos.x - w.pos.x) < w.half.x && Math.abs(p.pos.y + 0.6 - w.pos.y) < w.half.y && Math.abs(p.pos.z - w.pos.z) < w.half.z) p.push.add(w.force);
      }
      for (const p of game.players) p.update(dt, game.cameraYaw(p.id));
      separate();
      // 检查点与掉落
      const cp = checkpoints[game.checkpointIndex];
      for (const p of game.players) {
        if (!p.alive) { if (p.respawnIn <= 0) p.respawn(game.spawnPoint(p.id)); continue; }
        for (const c of checkpoints) {
          if (c.index <= game.checkpointIndex || c.pos.distanceTo(p.pos) > c.radius) continue;
          game.checkpointIndex = c.index;
          audio.sfx('checkpoint', { pos: c.pos }); fx.burst(_v.copy(c.pos).setY(c.pos.y + 1), '#ffd27a', 20);
        }
        if (cp && p.pos.y < cp.killY) p.die();
      }
      for (const c of game.cameras) c.update(real);
      const sv = game.shared;
      if (sv) {
        sv.update(sv.camera, real);
        if (sv.shake > 0) { const s = sv.shake * sv.shake; sv.camera.position.x += Math.sin(game.time * 37) * s * 0.4; sv.camera.position.y += Math.sin(game.time * 47 + 2) * s * 0.4; sv.shake = Math.max(0, sv.shake - real * 1.7); }
        sv.camera.updateMatrixWorld();
      }
      fx.update(dt);
    },
  };

  let slow = null;
  const talking = new Set();
  const voices = {};
  ui.onSpeak = (who) => audio.sfx('talk_' + (voices[who]?.voice ?? who), { pitch: voices[who]?.pitch ?? 1 });
  const _v = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion();

  function separate() {
    const [a, b] = game.players;
    if (!a?.alive || !b?.alive) return;
    const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz);
    if (d > 0.7 || d < 1e-4 || Math.abs(a.pos.y - b.pos.y) > 1) return;
    const k = (0.7 - d) / d * 0.25;
    a.pos.x -= dx * k; a.pos.z -= dz * k; b.pos.x += dx * k; b.pos.z += dz * k;
  }

  const surfaceOf = (m) => (typeof m !== 'string' ? 'wood' : /steel|brass|copper|rust|paint/.test(m) ? 'metal' : /paper|cardboard|fabric|felt|leather|cork|rubber/.test(m) ? 'paper' : 'wood');

  let buttonGeo = null;
  function buttonGeometry() {
    if (buttonGeo) return buttonGeo;
    const s = new THREE.Shape(); s.absarc(0, 0, 1, 0, Math.PI * 2);
    for (const [x, y] of [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28]]) { const h = new THREE.Path(); h.absarc(x, y, 0.14, 0, Math.PI * 2); s.holes.push(h); }
    buttonGeo = new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2, curveSegments: 14 });
    buttonGeo.center(); buttonGeo.userData = { shared: true };
    return buttonGeo;
  }

  // ---------- 过场 ----------
  const cutCam = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 400);
  async function playShots(shots, mine, quiet) {
    game.players.forEach((p) => p.lock(true));
    for (const s of shots) {
      if (mine !== epoch) return;
      if (game.fastCut || quiet) continue;
      const from = vec(s.from ?? s.pos), to = vec(s.to ?? s.from ?? s.pos), look = vec(s.look), lookTo = vec(s.lookTo ?? s.look);
      const lines = !s.say ? [] : Array.isArray(s.say[0]) ? s.say : [s.say];
      const total = Math.max(s.time ?? 3, 0.1);
      const cut = { t: 0, total, camera: cutCam, skip: false, update(dt) {
        cut.t += dt;
        const k = smooth(Math.min(1, cut.t / total));
        cutCam.position.lerpVectors(from, to, k); _c.lerpVectors(look, lookTo, k);
        cutCam.fov = s.fov ?? 42; cutCam.updateProjectionMatrix(); cutCam.lookAt(_c);
        cutCam.userData.focus = s.focus ?? cutCam.position.distanceTo(_c);
        if (cut.shake) { cutCam.position.y += Math.sin(game.time * 40) * cut.shake * 0.15; cut.shake = Math.max(0, cut.shake - dt * 1.5); }
        cutCam.updateMatrixWorld();
      } };
      cut.update(0); game.cut = cut;
      s.onStart?.();
      const said = (async () => { for (const l of lines) { if (cut.skip || mine !== epoch) return; await game.say(l[0], l[1], l[2]); } })(); // 跳过这一镜，剩下的台词也不说了
      await new Promise((done) => { cut.check = () => { if (mine !== epoch || cut.skip || (cut.t >= total && cut.saidDone)) done(); }; said.then(() => (cut.saidDone = true)); });
      if (cut.skip) ui.clearSay?.();
    }
    if (mine !== epoch) return;
    game.cut = null;
    game.players.forEach((p) => { p.lock(false); p.snapCamera = true; });
  }

  return game;
}
