await t.until(() => window.__game?.x3a && __game.objectiveText && !__game.cut, 45, '进入“嘘”');
const g = __game, x = g.x3a, ps = g.players, dir = (v) => Math.max(-1, Math.min(1, v));
const put = (z) => ps.forEach((p, i) => { p.rider = null; p.reset([i ? 1.3 : -1.3, 0.1, z]); });
const walk = (jump) => (g.auto = [0, 1].map((i) => (p) => ({ x: dir((i ? 1.3 : -1.3) - p.pos.x), y: -1, jump: jump && Math.random() < 0.1, jumpDown: true })));
const slowest = () => Math.max(...ps.map((p) => p.pos.z));
await t.wait(0.5); x.goto(3); await t.wait(0.5);
t.check(x.S.zone === 3, '没有进入营房这一段');
// 不抖地毯，两人直接往前冲
put(-116); walk(true); await t.wait(6);
t.check(slowest() > -124 || x.S.zone >= 4, '不抖开地毯也能走过营房，任务却停在原地');
// 正常做法：布布抖开地毯
if (x.S.zone === 3) {
  g.auto = [() => ({}), () => ({})]; put(-114.4); await t.wait(0.8);
  let n = 0;
  g.auto = [() => ({ ability: n++ % 20 === 0 }), () => ({})];
  await t.until(() => x.S.carpetOn, 6, '布布抖开地毯');
  g.auto = [() => ({}), () => ({})]; put(-116);
  await t.until(() => x.S.zone === 4, 8, '抖开地毯后进入下一段');
}
put(-116.5); walk(false);
await t.until(() => slowest() < -121.5, 8, '两人走出营房');
