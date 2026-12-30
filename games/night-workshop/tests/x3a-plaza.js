await t.until(() => window.__game?.x3a && __game.objectiveText && !__game.cut, 45, '进入“嘘”');
const g = __game, x = g.x3a, ps = g.players, dir = (v) => Math.max(-1, Math.min(1, v));
const put = (z) => ps.forEach((p, i) => { p.rider = null; p.reset([i ? 1.3 : -1.3, 0.1, z]); });
await t.wait(0.5); x.goto(4); await t.wait(0.5);
t.check(x.S.zone === 4, '没有进入广场这一段');
// 不钻纸箱，直接往前冲
put(-160); g.auto = [0, 1].map((i) => (p) => ({ x: dir((i ? 1.3 : -1.3) - p.pos.x), y: -1, jump: Math.random() < 0.1, jumpDown: true }));
await t.wait(6);
t.check(Math.max(...ps.map((p) => p.pos.z)) > -172 || x.S.run, '不钻纸箱也能走过广场，后面的机关却用不了');
// 正常做法：钻进纸箱，推到头
g.auto = [() => ({}), () => ({})]; put(-122.5); await t.wait(0.6);
let n = 0; g.auto = [0, 1].map(() => () => ({ ability: n++ % 30 < 2 }));
await t.until(() => x.S.boxed, 6, '两人钻进纸箱');
g.auto = [() => ({}), () => ({})]; x.solve.box();
await t.until(() => x.S.run, 8, '触发狂奔');
const hold = [0, 0];
g.auto = [0, 1].map((i) => (p) => { const z = p.pos.z; if (z < -202) return i ? { abilityDown: true, ability: !hold[i]++ } : {}; return { x: dir((i ? 1.2 : -1.2) - p.pos.x), y: -1, jumpDown: true, jump: z < -177.8 && z > -180.2 && p.grounded }; });
await t.until(() => x.S.shut >= 1, 20, '跑到闸门，铁铁吸配重升起闸门');
