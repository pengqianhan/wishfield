// 玩家：移动手感、能力瞄准、摆荡与吸附、受伤与复活。
import * as THREE from 'three';
import { createAvatar } from './characters.js';

const R = 0.35, H = 1.2;
const RUN = 6.5, ACC = 62, DEC = 55, AIR = 24;
const G_UP = 26, G_DOWN = 38, MAX_FALL = 26;
const JUMP = 9.95, JUMP2 = 8.5;
const DASH_V = 15, DASH_T = 0.2, DASH_CD = 0.55;
const COYOTE = 0.13, BUFFER = 0.15;

const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _w = new THREE.Vector3(), _t = new THREE.Vector3();
const damp = THREE.MathUtils.damp;
const angleTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

const STEPS = { wood: 'wood', metal: 'metal', paper: 'paper', cloth: 'paper' }; // 地面材质 -> 脚步声
export function createPlayer(game, id) {
  const kind = id === 0 ? 'bubu' : 'tietie';
  const by = id === 0 ? 'needle' : 'magnet';
  const avatar = createAvatar(kind, { mats: game.mats });
  avatar.root.traverse((o) => { o.userData.shared = true; });

  const p = {
    id, kind, by, avatar,
    name: id === 0 ? '布布' : '铁铁',
    color: id === 0 ? '#E08A3C' : '#3FA79B',
    pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: Math.PI, yawRate: 0,
    grounded: false, ground: null, alive: true, hp: 3, deaths: 0,
    active: null, candidate: null, locked: false, respawnIn: 0,
    tool: null, toolOn: false, // 本章的新能力，见 game.tool()
    aim: null, // 工具瞄准的世界坐标，给动画用
    gliding: null, // { fall, speed }：滑翔中
    water: null, rider: null, // 泡在哪片水里；坐在什么上面（函数，每帧摆放自己）
    push: new THREE.Vector3(), // 风等外力，这一帧的加速度，用完清零
    input: { x: 0, y: 0, jump: false, jumpDown: false, dash: false, ability: false, abilityDown: false, shout: false },
  };
  const contact = { ground: null, groundN: new THREE.Vector3(0, 1, 0), wallN: new THREE.Vector3(), wall: null, ceiling: null, impact: 0, squash: 0, stuck: false };
  let coyote = 0, buffer = 0, jumps = 0, airDash = true, dash = 0, dashCd = 0, invuln = 0, regen = 0, stepDist = 0;
  let pose = null, castT = 0, hurtT = 0, stuckT = 0, rope = 0, zipped = false, shoutCd = 0, pulseCd = 0, jumpHeld = false;
  let line = null, beam = null, zipLoop = null, airTime = 0, armed = Infinity;
  const dashDir = new THREE.Vector3();
  const castAt = new THREE.Vector3();

  const chest = (out) => out.set(p.pos.x, p.pos.y + 0.75, p.pos.z);
  const hand = (out) => { const s = avatar.socket('hand'); return s ? s.getWorldPosition(out) : chest(out); };
  const targetPos = (t, out) => out.copy(typeof t.pos === 'function' ? t.pos() : t.pos);

  // ---------- 能力 ----------
  function findTarget(camYaw) {
    let best = null, bestScore = Infinity;
    chest(_a);
    const fx = Math.sin(camYaw), fz = Math.cos(camYaw), px = Math.sin(p.yaw), pz = Math.cos(p.yaw);
    for (const t of game.targets) {
      if (t.by !== by || !t.enabled || t === p.active || (t.canUse && !t.canUse(p))) continue;
      targetPos(t, _b).sub(_a);
      const d = _b.length();
      if (d > t.range) continue;
      const flat = Math.hypot(_b.x, _b.z) || 1;
      const cam = (_b.x * fx + _b.z * fz) / flat, face = (_b.x * px + _b.z * pz) / flat;
      if (flat > 1.5 && cam < -0.2 && face < 0.3) continue; // 在镜头背后且没朝着它
      let score = d * (1.6 - 0.35 * cam - 0.45 * face);
      if (d > 2) {
        const hit = game.world.raycast(_a, _b.divideScalar(d), d - 1.3);
        if (hit) score += 12;
      }
      if (t === p.candidate) score *= 0.8; // 避免在两个目标间来回跳
      if (score < bestScore) { bestScore = score; best = t; }
    }
    return best;
  }

  function startTarget(t) {
    endTarget();
    targetPos(t, _t);
    castAt.copy(_t); castT = 0.4;
    p.yaw = Math.atan2(_t.x - p.pos.x, _t.z - p.pos.z);
    const own = !p.tool; // 换了工具的章节：不再出现针和磁铁的声音
    game.audio.sfx(!own ? 'padDown' : by === 'needle' ? 'needle' : 'magnetOn', { pos: p.pos, volume: own ? 1 : 0.5 });
    if (t.kind === 'tap') {
      flash(_t);
      t.onStart?.(p);
      return;
    }
    p.active = t;
    if (t.kind === 'swing') {
      rope = Math.max(2, Math.min(t.range, _t.distanceTo(chest(_a))) * 0.94);
      dash = 0; airDash = true; jumps = 1;
      if (own) game.audio.sfx('threadTight', { pos: p.pos });
    } else if (t.kind === 'zip') {
      zipped = false; dash = 0;
      if (own) zipLoop = game.audio.loop?.('magnet', { pos: p.pos });
    } else if (own && by === 'magnet') zipLoop = game.audio.loop?.('magnet', { pos: p.pos });
    t.onStart?.(p);
  }

  function endTarget() {
    const t = p.active;
    if (!t) return;
    p.active = null;
    zipped = false;
    zipLoop?.stop(); zipLoop = null;
    if (by === 'magnet' && !p.tool) game.audio.sfx('magnetOff', { pos: p.pos });
    t.onEnd?.(p);
  }

  function startTool() { stopTool(); p.toolOn = true; p.tool.onPress?.(p); }
  function stopTool() { if (!p.toolOn) return; p.toolOn = false; p.tool?.onRelease?.(p); }
  p.stopTool = stopTool;

  let flashT = 0, waveT = 0, headHops = 0;
  function flash(pos) { castAt.copy(pos); flashT = 0.28; }

  function emptyCast() {
    if (pulseCd > 0) return;
    pulseCd = 0.45; castT = 0.35;
    _t.set(p.pos.x + Math.sin(p.yaw) * 3.2, p.pos.y + 0.9, p.pos.z + Math.cos(p.yaw) * 3.2);
    flash(_t);
    game.audio.sfx(by === 'needle' ? 'needle' : 'magnetOn', { pos: p.pos, volume: 0.6 });
    const mate = game.players[1 - id];
    if (mate?.alive && mate.pos.distanceTo(p.pos) < 3.4 && !mate.locked) {
      // 对着搭档空放：铁铁把人顶开，布布轻轻戳一下
      _a.copy(mate.pos).sub(p.pos).setY(0).normalize();
      if (_a.x * Math.sin(p.yaw) + _a.z * Math.cos(p.yaw) > 0.4) {
        by === 'magnet' ? mate.launch([_a.x * 6, 7, _a.z * 6]) : mate.launch([_a.x * 2, 4, _a.z * 2]);
        game.fx.burst(_b.copy(mate.pos).setY(mate.pos.y + 0.7), p.color, 10);
      }
    }
  }

  // ---------- 对外 ----------
  p.launch = (v) => {
    endTarget();
    p.vel.set(...(v.isVector3 ? v.toArray() : v));
    p.grounded = false; p.ground = null; coyote = 0; dash = 0; jumps = 1; airDash = true; jumpHeld = false;
    avatar.jump(false);
    game.audio.sfx('launch', { pos: p.pos });
  };
  p.teleport = (v) => {
    endTarget();
    v.isVector3 ? p.pos.copy(v) : p.pos.set(...v);
    p.vel.set(0, 0, 0); p.ground = null; p.grounded = false; dash = 0; stuckT = 0;
    p.snapCamera = true;
    sync(0);
  };
  p.lock = (on) => { p.locked = !!on; if (on) { endTarget(); stopTool(); p.vel.x = p.vel.z = 0; dash = 0; } };
  p.pose = (name) => { pose = name ?? null; };
  p.hurt = (damage = 1, from) => {
    if (!p.alive || invuln > 0 || p.locked || game.god) return false;
    p.hp -= damage; invuln = 1.3; regen = 6; hurtT = 0.4; dash = 0;
    endTarget();
    game.audio.sfx('hurt', { pos: p.pos });
    game.shake(0.35, p.pos); game.vibrate(id, 120);
    game.fx.burst(chest(_a), p.color, 14);
    if (p.hp <= 0) { p.die(); return true; }
    if (from) {
      const f = from.isVector3 ? from : _b.set(...from);
      _a.copy(p.pos).sub(f).setY(0);
      if (_a.lengthSq() < 0.01) _a.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)).negate();
      _a.normalize();
      p.vel.set(_a.x * 7, 6.5, _a.z * 7);
      p.grounded = false; p.ground = null;
    }
    return true;
  };
  p.die = () => {
    if (!p.alive) return;
    p.alive = false; p.hp = 0; p.deaths++;
    endTarget(); stopTool(); p.gliding = p.water = p.rider = null;
    p.vel.set(0, 0, 0);
    p.respawnIn = game.respawnTime;
    game.audio.sfx('die', { pos: p.pos }); game.fx.poof(chest(_a)); game.vibrate(id, 250);
    game.onDeath(p);
  };
  p.respawn = (at) => {
    p.alive = true; p.hp = 3; p.respawnIn = 0; invuln = 2; hurtT = 0; pose = null;
    p.teleport(at);
    p.yaw = game.pathYaw(p.pos);
    avatar.root.visible = true;
    game.fx.poof(chest(_a)); game.audio.sfx('respawn', { pos: p.pos });
  };
  p.reset = (at) => { p.rider = p.gliding = p.water = null; p.alive = true; p.hp = 3; p.respawnIn = 0; invuln = 1; pose = null; p.locked = false; p.teleport(at); p.yaw = game.pathYaw(p.pos); avatar.root.visible = true; };

  // ---------- 每帧 ----------
  p.update = (dt, camYaw) => {
    const inp = p.input;
    invuln -= dt; dashCd -= dt; castT -= dt; hurtT -= dt; shoutCd -= dt; waveT -= dt; pulseCd -= dt;
    if (!p.alive) {
      p.respawnIn -= dt;
      if (p.respawnIn < game.respawnTime - 0.35) avatar.root.visible = false;
      sync(dt);
      return;
    }
    if (p.hp < 3 && (regen -= dt) <= 0) { p.hp++; regen = 3; }
    if (p.locked) { inp.x = inp.y = 0; inp.jump = inp.dash = inp.ability = inp.abilityDown = inp.shout = false; }

    // 被脚下的平台带着走
    if (p.ground?.moved && p.ground.enabled) {
      p.pos.applyMatrix4(p.ground.delta);
      const e = p.ground.delta.elements;
      p.yaw += Math.atan2(e[8], e[10]);
    }

    // 摇杆方向换算到世界
    const f = _w.set(Math.sin(camYaw), 0, Math.cos(camYaw));
    let mx = -f.z * inp.x - f.x * inp.y, mz = f.x * inp.x - f.z * inp.y;
    const amount = Math.min(1, Math.hypot(mx, mz));

    if (inp.jump) buffer = BUFFER; else buffer -= dt;
    coyote = p.grounded ? COYOTE : coyote - dt;
    if (p.grounded) { jumps = 0; airDash = true; }

    // ---------- 能力 ----------
    p.candidate = p.locked ? null : findTarget(camYaw);
    // 提前按住也算：先按住，等目标进入范围就抓住；"按一下"的目标只宽限 0.25 秒
    armed = inp.abilityDown ? armed + dt : Infinity;
    if (inp.ability) {
      armed = Infinity;
      if (p.candidate) startTarget(p.candidate);
      else if (!p.active) { p.tool ? startTool() : emptyCast(); armed = 0; }
    } else if (armed < Infinity && !p.active && p.candidate && (p.candidate.kind !== 'tap' || armed < 0.25)) {
      armed = Infinity;
      stopTool();
      startTarget(p.candidate);
    }
    if (p.toolOn) {
      if (!inp.abilityDown || p.active) stopTool();
      else p.tool.onHold?.(p, dt);
    }
    const t = p.active;
    if (t) {
      const d = targetPos(t, _t).distanceTo(chest(_a));
      const letGo = t.kind !== 'zip' && !inp.abilityDown;
      if (!t.enabled || letGo || (t.kind === 'hold' && d > t.range * 1.5)) {
        if (t.kind === 'swing') { p.vel.multiplyScalar(1.12); p.vel.y = Math.max(p.vel.y + 2.5, 4); jumps = 1; }
        endTarget();
      } else if (t.kind === 'hold') t.onHold?.(p, dt);
    }

    if (p.rider || p.active?.kind === 'zip' || p.active?.kind === 'swing') p.water = null;
    if (p.rider) {
      p.vel.set(0, 0, 0); p.grounded = true; p.ground = null; coyote = 0; buffer = 0; dash = 0;
      p.rider(p, dt);
    } else if (p.active?.kind === 'zip') zip(dt);
    else if (p.active?.kind === 'swing') swing(dt, mx, mz);
    else walk(dt, mx, mz, amount);

    if (inp.shout && shoutCd <= 0) {
      shoutCd = 0.8;
      game.audio.sfx('shout_' + kind, { pos: p.pos });
      game.fx.burst(_a.set(p.pos.x, p.pos.y + 1.5, p.pos.z), p.color, 8);
      waveT = 0.7; // 喊完回到原来的姿势
      game.emit('shout', p);
    }
    p.push.set(0, 0, 0);
    sync(dt);
  };

  function walk(dt, mx, mz, amount) {
    const inp = p.input;
    // 冲刺
    if (inp.dash && dashCd <= 0 && (p.grounded || airDash) && !p.active) {
      dash = DASH_T; dashCd = DASH_CD;
      if (!p.grounded) airDash = false;
      if (amount > 0.2) dashDir.set(mx, 0, mz).normalize(); else dashDir.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
      p.yaw = Math.atan2(dashDir.x, dashDir.z);
      game.audio.sfx('dash', { pos: p.pos }); game.fx.dash(p.pos, dashDir); game.vibrate(id, 25);
    }

    // 泡在水里：浮到水面，游得慢一点，贴着水面能跳出去
    const w = game.waterAt(p.pos, p.water ? 0.25 : 0.55);
    if (w && !p.water) {
      game.fx.splash?.(_a.set(p.pos.x, w.y, p.pos.z), Math.min(1, -p.vel.y / 14 + 0.25));
      game.audio.sfx('splash', { pos: p.pos, volume: Math.min(1, 0.3 - p.vel.y / 16) });
      p.vel.y *= 0.4; dash = 0;
    }
    p.water = w;
    if (w) { coyote = p.pos.y > w.y - 1.05 ? COYOTE : 0; jumps = 1; airDash = true; p.grounded = false; }

    // 跳
    if (buffer > 0 && (coyote > 0 || jumps < 2)) {
      const second = coyote <= 0;
      buffer = 0; coyote = 0; dash = 0;
      jumps = second ? 2 : 1;
      const carry = p.ground?.velocity;
      p.vel.y = (second ? JUMP2 : JUMP) + Math.max(0, carry?.y ?? 0);
      if (!second && carry) { p.vel.x += carry.x * 0.8; p.vel.z += carry.z * 0.8; }
      p.grounded = false; p.ground = null; jumpHeld = true;
      avatar.jump(second);
      game.audio.sfx(second ? 'doubleJump' : 'jump', { pos: p.pos });
      game.fx.dust(p.pos, second ? 0.6 : 0.8);
    }

    if (dash > 0) {
      dash -= dt;
      p.vel.set(dashDir.x * DASH_V, Math.max(0, p.grounded ? -1 : 0), dashDir.z * DASH_V);
      if (dash <= 0) { p.vel.x *= 0.55; p.vel.z *= 0.55; }
    } else {
      const slow = (p.active ? 0.45 : 1) * (p.slow ?? 1) * (w ? 0.66 : p.gliding && !p.grounded ? (p.gliding.speed ?? 8) / RUN : 1);
      const tx = mx * RUN * slow, tz = mz * RUN * slow;
      const over = Math.hypot(p.vel.x, p.vel.z) > RUN * 1.05 && !p.grounded;
      if (w) p.vel.addScaledVector(w.flow, dt * 3); // 水流
      const rate = w ? 22 * dt : (p.grounded ? (amount > 0.05 ? ACC : DEC) : amount > 0.05 ? (over ? AIR * 0.6 : AIR) : over ? 3 : 9) * dt;
      const dx = tx - p.vel.x, dz = tz - p.vel.z, dl = Math.hypot(dx, dz);
      if (dl > 0) { const k = Math.min(1, rate / dl); p.vel.x += dx * k; p.vel.z += dz * k; }
      if (amount > 0.08) {
        const want = Math.atan2(mx, mz), turn = angleTo(p.yaw, want);
        p.yaw += turn * (1 - Math.exp(-dt * (p.grounded ? 16 : 8)));
      }
      if (jumpHeld && !inp.jumpDown && p.vel.y > 3) { p.vel.y *= 0.55; jumpHeld = false; }
      if (p.vel.y <= 0) jumpHeld = false;
      if (w) {
        p.vel.y += ((w.y - 0.78 - p.pos.y) * 34 - p.vel.y * 6.5) * dt; // 浮力
      } else if (p.gliding && !p.grounded) {
        p.vel.y -= (p.vel.y > 0 ? 16 : 9) * dt;
        const fall = p.gliding.fall ?? 2.4;
        if (p.vel.y < -fall) p.vel.y = damp(p.vel.y, -fall, 26, dt);
      } else if (!p.grounded) p.vel.y -= (p.vel.y > 0 ? (p.vel.y < 1.6 ? G_UP * 0.62 : G_UP) : G_DOWN) * dt; // 顶点稍微飘一下
      else p.vel.y = Math.min(p.vel.y, 0) - 2 * dt;
      p.vel.y = Math.max(p.vel.y, -MAX_FALL);
    }
    if (p.push.lengthSq() > 0) {
      const k = p.gliding && !p.grounded ? 1 : p.grounded ? 0.3 : 0.55;
      p.vel.addScaledVector(p.push, dt * k);
      if (p.grounded && p.vel.y > 3) { p.grounded = false; p.ground = null; }
    }
    collide(dt);
  }

  function swing(dt, mx, mz) {
    const t = p.active;
    targetPos(t, _t);
    p.vel.y -= 22 * dt;
    p.vel.x += mx * 11 * dt; p.vel.z += mz * 11 * dt;
    p.vel.multiplyScalar(1 - 0.12 * dt);
    if (buffer > 0) { // 跳着离开
      buffer = 0;
      p.vel.multiplyScalar(1.1); p.vel.y = Math.max(p.vel.y + 4, 7); jumps = 1;
      endTarget(); avatar.jump(false); game.audio.sfx('jump', { pos: p.pos });
      collide(dt); return;
    }
    collide(dt);
    chest(_a).sub(_t);
    const l = _a.length();
    if (l > rope) {
      _a.divideScalar(l);
      p.pos.addScaledVector(_a, rope - l);
      const out = p.vel.dot(_a);
      if (out > 0) p.vel.addScaledVector(_a, -out);
    }
    if (p.grounded && l < rope * 0.98) rope = Math.max(2, l * 0.96); // 在地上时收线，方便荡起来
    const sp = Math.hypot(p.vel.x, p.vel.z);
    if (sp > 1) p.yaw += angleTo(p.yaw, Math.atan2(p.vel.x, p.vel.z)) * (1 - Math.exp(-dt * 6));
  }

  function zip(dt) {
    const t = p.active;
    targetPos(t, _t);
    _t.y -= 1.0;
    _a.copy(_t).sub(p.pos);
    const d = _a.length();
    if (buffer > 0 && (zipped || d < 1.5)) {
      buffer = 0; coyote = 0; jumps = 1; airDash = true;
      const { x, y } = p.input;
      const cy = game.cameraYaw(id), fx = Math.sin(cy), fz = Math.cos(cy);
      p.vel.set((-fz * x - fx * y) * 7, JUMP * 0.95, (fx * x - fz * y) * 7);
      endTarget(); avatar.jump(false); jumpHeld = true;
      game.audio.sfx('jump', { pos: p.pos });
      collide(dt); return;
    }
    if (zipped || d < 0.35) {
      if (!zipped) { zipped = true; game.audio.sfx('clang', { pos: p.pos }); game.fx.sparks(targetPos(t, _b), null, 12); game.shake(0.12, p.pos); game.vibrate(id, 40); }
      p.pos.copy(_t); p.vel.set(0, 0, 0);
      p.grounded = false; p.ground = null;
      return;
    }
    const v = Math.min(18, 6 + (18 - 6) * Math.min(1, (0.4 - castT) * 5 + 0.2));
    p.vel.copy(_a).multiplyScalar(v / d);
    if (v * dt >= d) p.pos.copy(_t); else p.pos.addScaledVector(p.vel, dt); // 吸附途中不撞墙，避免卡住
    p.grounded = false; p.ground = null;
  }

  function collide(dt) {
    const wasGrounded = p.grounded, wasGround = p.ground;
    const vy = p.vel.y;
    contact.ground = contact.wall = contact.ceiling = null;
    contact.impact = contact.squash = 0; contact.stuck = false;
    const steps = Math.max(1, Math.ceil((p.vel.length() * dt) / 0.16));
    for (let i = 0; i < steps; i++) {
      p.pos.addScaledVector(p.vel, dt / steps);
      game.world.resolve(p.pos, p.vel, R, H, contact);
    }
    // 下坡和下行平台：贴着地走，不要一颠一颠
    if (!contact.ground && wasGrounded && p.vel.y <= 0.5 && dash <= 0) {
      const hit = game.world.raycast(_a.set(p.pos.x, p.pos.y + 0.4, p.pos.z), _b.set(0, -1, 0), 0.75);
      if (hit && hit.normal.y > 0.62) { p.pos.y = hit.point.y; contact.ground = hit.col; p.vel.y = 0; }
    }
    // 踩搭档的头：弹起来
    const mate = game.players[1 - id];
    if (mate?.alive && p.vel.y < -1) {
      const dx = p.pos.x - mate.pos.x, dz = p.pos.z - mate.pos.z, dy = p.pos.y - mate.pos.y;
      if (dx * dx + dz * dz < 0.4 && dy > 0.8 && dy < 1.35) {
        p.vel.y = 11; jumps = 1; airDash = true; contact.ground = null;
        if (++headHops > 3) { const l = Math.hypot(dx, dz); p.vel.x += (l > 0.05 ? dx / l : Math.sin(p.yaw)) * 4; p.vel.z += (l > 0.05 ? dz / l : Math.cos(p.yaw)) * 4; } // 都不动时别没完没了地弹
        avatar.jump(false); mate.avatar.land(1);
        game.audio.sfx('launch', { pos: p.pos, pitch: 1.3 }); game.fx.land(mate.pos, 0.5);
      }
    }
    const g = contact.ground;
    if (g?.bounce) {
      p.vel.y = g.bounce; p.grounded = false; p.ground = null; jumps = 1; airDash = true;
      avatar.jump(false); game.audio.sfx('launch', { pos: p.pos }); game.fx.land(p.pos, 1);
      return;
    }
    p.ground = g; p.grounded = !!g;
    if (g) headHops = 0;
    airTime = g ? 0 : airTime + dt;
    if (g && !wasGrounded) {
      const s = Math.min(1, Math.max(0, -vy - 3) / 16);
      avatar.land(s);
      if (s > 0.05) { game.fx.land(p.pos, s); game.audio.sfx('land', { pos: p.pos, volume: 0.35 + s * 0.65 }); }
      if (s > 0.75) game.shake(0.15, p.pos);
      g.data.onLand?.(p, s);
    }
    if (wasGround !== g) { wasGround?.data.onLeave?.(p); }
    // 被挤住太久：当作受伤，回到检查点，不会卡死
    stuckT = contact.stuck && contact.squash > 0.12 ? stuckT + dt : 0;
    if (stuckT > 0.45) { stuckT = 0; p.die(); }

    if (g) {
      stepDist += Math.hypot(p.vel.x, p.vel.z) * dt;
      if (stepDist > 1.25) { stepDist = 0; game.audio.sfx('step_' + (STEPS[g.data.surface] ?? 'wood'), { pos: p.pos, volume: 0.35 }); if (Math.random() < 0.5) game.fx.dust(p.pos, 0.25); }
    }
  }

  let lastYaw = p.yaw;
  function sync(dt) {
    avatar.root.position.copy(p.pos);
    avatar.root.rotation.y = p.yaw;
    if (dt > 0) { p.yawRate = damp(p.yawRate, angleTo(lastYaw, p.yaw) / dt, 12, dt); lastYaw = p.yaw; }
    const t = p.active;
    const aim = t ? targetPos(t, _t) : castT > 0 ? castAt : p.aim;
    const action = !p.alive ? 'dead' : t ? (t.kind === 'tap' ? 'cast' : t.kind) : castT > 0 ? 'cast' : waveT > 0 ? 'wave' : pose ?? (p.water ? 'swim' : p.gliding && !p.grounded ? 'glide' : p.toolOn ? p.tool.pose ?? 'aim' : 'none');
    const gv = p.ground?.velocity;
    avatar.update(dt, {
      speed: Math.hypot(p.vel.x - 0 * (gv?.x ?? 0), p.vel.z) / RUN,
      grounded: p.grounded || airTime < 0.06, vy: p.vel.y, yawRate: p.yawRate, action, aim, dash: dash > 0, hurt: hurtT > 0,
    });
    if (p.alive && invuln > 0 && hurtT <= 0 && !p.locked) avatar.root.visible = Math.sin(invuln * 40) > -0.4;
    else if (p.alive) avatar.root.visible = true;

    // 线和磁力光束
    flashT -= dt;
    const show = p.alive && (t || flashT > 0) && !p.tool?.hideLine;
    if (by === 'needle') {
      line ??= game.fx.thread();
      line.visible = !!show;
      if (show) {
        hand(_a); _b.copy(t ? aim : castAt);
        if (!t) _b.lerpVectors(_a, castAt, Math.min(1, (0.28 - flashT) / 0.09)); // 飞出去
        line.set(_a, _b, t?.kind === 'swing' ? 0 : 0.12);
      }
    } else {
      beam ??= game.fx.magnetBeam();
      beam.visible = !!show;
      if (show) beam.set(hand(_a), t ? aim : castAt, t ? (zipped ? 0.4 : 1) : Math.max(0, flashT / 0.28));
    }
  }
  p.newScene = () => { p.toolOn = false; p.tool = p.aim = p.gliding = p.water = p.rider = null; p.push.set(0, 0, 0); avatar.setTool?.(null); pose = null; line?.dispose?.(); beam?.dispose?.(); line = beam = null; p.active = p.candidate = null; p.slow = 1; p.ground = null; };

  return p;
}
