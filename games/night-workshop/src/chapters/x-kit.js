// 新关卡共用的流程小工具：触发、补间、提示、分段显隐、开场和收尾。换关后全部自动失效，不用清理。
import * as THREE from 'three';

export function createFlow(game) {
  const { players, scene, audio, fx } = game;
  let tasks = [], waits = [], hints = [], ending = false;
  const sections = [];
  const f = {
    both: (fn) => players.every((p) => p.alive && fn(p)),
    some: (fn) => players.some((p) => p.alive && fn(p)),
    // 条件第一次成立时执行一次
    once(test, fn) { waits.push({ test, fn }); },
    // 补间：sec 秒内 fn(k)，k 从 0 到 1；返回的承诺在结束时完成（换关后永远不会完成，后续代码自然不执行）
    tween: (sec, fn = () => {}) => new Promise((done) => tasks.push({ t: 0, sec: Math.max(sec, 1e-4), fn, done })),
    wait: (sec) => f.tween(sec),
    // 同一步卡住 after 秒就提醒一句，之后每 after 秒再提醒
    hint(cond, who, text, after = 40) { hints.push({ cond, who, text, after, t: 0 }); },
    // 激活检查点（谜题解开后调用）；不会往回退
    reach(i) {
      if (game.checkpointIndex >= i) return; game.checkpointIndex = i;
      const c = game.checkpoints[i].pos; audio.sfx('checkpoint', { pos: c }); fx.burst(new THREE.Vector3(c.x, c.y + 1, c.z), '#ffd27a', 20);
    },
    // 沿 Z 分段：把这一段的静态东西放进返回的 Group，两人都离得远时整段不画（z0 > z1）
    section(z0, z1, far = 70) { const g = new THREE.Group(); g.userData = { z: [z0, z1], far }; scene.add(g); sections.push(g); return g; },
    // 开场：镜头结束后 play() 才为真
    ready: false,
    start(shots, after) { return game.cutscene(shots).then(() => { f.ready = true; after?.(); }); },
    // 收尾：放完镜头就过关；没有镜头传 []
    async end(shots, before) { if (ending) return; ending = true; hints = []; before?.(); if (shots?.length) await game.cutscene(shots); game.finishChapter(); },
    get ending() { return ending; },
  };
  game.add({ update(dt) {
    for (const k of tasks.slice()) { k.t += dt; const q = Math.min(1, k.t / k.sec); k.fn(q); if (q >= 1) { tasks.splice(tasks.indexOf(k), 1); k.done(); } }
    for (const w of waits.slice()) if (w.test()) { waits.splice(waits.indexOf(w), 1); w.fn(); }
    if (!game.cut) for (const h of hints) { if (!h.cond()) { h.t = 0; continue; } if ((h.t += dt) > h.after) { h.t = 0; game.say(h.who, h.text, 3.4); } }
    const zs = game.cut ? [game.cut.camera.position.z] : players.map((p) => p.pos.z);
    for (const g of sections) { const [a, b] = g.userData.z, on = zs.some((z) => z > b - g.userData.far * 0.4 && z < a + g.userData.far); if (g.visible !== on) g.visible = on; }
  } });
  return f;
}
