await t.until(() => window.__game?.level === 'ch1' && !__game.cut && __game.players[0].grounded, 45, '进入第一章');
const [a, b] = __game.players, from = a.pos.clone();
__game.auto = [() => ({ x: 0, y: -1 }), () => ({ x: 0, y: -1 })];
await t.wait(2);
t.check(a.pos.distanceTo(from) > 1.5, '推摇杆，布布没有走动');
const y = a.pos.y;
__game.auto = [() => ({ jump: true, jumpDown: true }), null];
await t.until(() => a.pos.y > y + 0.8, 4, '布布跳起来');
t.check(b.alive, '铁铁不见了');
