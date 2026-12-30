// 跟随镜头：默认顺着关卡路线看，右手滑动可以转，停手后慢慢回正。
import * as THREE from 'three';

const { damp, clamp, lerp } = THREE.MathUtils;
const angleTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const _dir = new THREE.Vector3(), _from = new THREE.Vector3(), _want = new THREE.Vector3(), _look = new THREE.Vector3(), _side = new THREE.Vector3();
const noCam = (c) => c.data.noCam;

export function createFollowCamera(game, player) {
  const camera = new THREE.PerspectiveCamera(58, 0.89, 0.1, 400);
  const center = new THREE.Vector3();
  let yaw = Math.PI, pitch = 0.36, dist = 6.6, offYaw = 0, offPitch = 0, idle = 9, y = 0, lead = new THREE.Vector3(), shake = 0, shown = dist;

  return {
    camera,
    get yaw() { return yaw + offYaw; },
    addShake(v) { shake = Math.min(1, shake + v); },
    look(dx, dy) {
      if (!dx && !dy) return;
      offYaw -= dx * 0.0062; offPitch = clamp(offPitch + dy * 0.004, -0.55, 0.75); idle = 0;
    },
    update(dt) {
      const p = player;
      const hint = game.hintAt(p.pos);
      const wantYaw = hint?.yaw ?? game.pathYaw(p.pos), wantPitch = hint?.pitch ?? 0.36, wantDist = hint?.dist ?? 6.6;
      const snap = p.snapCamera;
      idle += dt;
      const speed = Math.hypot(p.vel.x, p.vel.z);
      if (idle > 1.6 && speed > 1) { offYaw = damp(offYaw, 0, 1.3, dt); offPitch = damp(offPitch, 0, 1.3, dt); }
      if (offYaw > Math.PI) offYaw -= 2 * Math.PI; if (offYaw < -Math.PI) offYaw += 2 * Math.PI;
      yaw += angleTo(yaw, wantYaw) * (snap ? 1 : 1 - Math.exp(-dt * (hint ? 2.6 : 1.7)));
      pitch = snap ? wantPitch : damp(pitch, wantPitch, 2.2, dt);
      dist = snap ? wantDist : damp(dist, wantDist + Math.min(1.2, Math.max(0, speed - 7) * 0.12), 2.2, dt);

      // 跳跃时镜头高度不乱晃，落地或差得多了才跟上
      const dy = p.pos.y - y;
      if (snap || Math.abs(dy) > 14) y = p.pos.y;
      else y = damp(y, p.pos.y, p.grounded || p.active ? 9 : Math.abs(dy) > 2.4 || dy < -0.6 ? 7 : 1.5, dt);
      lead.x = damp(lead.x, p.vel.x * 0.12, 3, dt); lead.z = damp(lead.z, p.vel.z * 0.12, 3, dt);
      center.set(p.pos.x + lead.x, y + 1.15, p.pos.z + lead.z);

      const a = yaw + offYaw, e = clamp(pitch + offPitch, -0.25, 1.25);
      _dir.set(-Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
      _from.set(p.pos.x, y + 1.15, p.pos.z);
      // 三条线一起看，免得镜头半个身子插进墙角
      let room = dist;
      for (const side of [0, 0.4, -0.4]) {
        _side.set(_from.x + Math.cos(a) * side, _from.y, _from.z - Math.sin(a) * side);
        const hit = game.world.raycast(_side, _dir, dist + 0.3, noCam);
        if (hit) room = Math.min(room, Math.max(1.6, hit.dist - 0.35));
      }
      shown = snap ? room : room < shown ? damp(shown, room, 22, dt) : damp(shown, room, 3, dt); // 遇墙快收，离墙慢放
      _want.copy(center).addScaledVector(_dir, shown);
      camera.position.copy(_want);
      camera.position.y += clamp((3.4 - shown) / 1.8, 0, 1) * 0.8; // 被挤近时抬高一点，从头顶看过去
      _look.copy(center).addScaledVector(_dir, -2); _look.y += lerp(0.15, 0.5, clamp(e, 0, 1));
      camera.lookAt(_look);

      if (shake > 0) {
        const s = shake * shake, t = game.time * 34 + player.id * 50;
        camera.position.x += Math.sin(t * 1.1) * s * 0.35; camera.position.y += Math.sin(t * 1.37 + 2) * s * 0.35;
        camera.rotation.z += Math.sin(t * 0.9 + 1) * s * 0.05;
        shake = Math.max(0, shake - dt * 1.7);
      }
      camera.updateMatrixWorld();
      p.snapCamera = false;
    },
  };
}
