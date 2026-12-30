// 自动测试：平台把游戏包里的测试脚本（永远取自原版）包进来，在真实游戏页面里跑，把结果报给平台。
// 测试脚本是一个函数体，能用 t：
//   await t.until(() => 条件, 秒, '等什么')；await t.wait(秒)；t.check(条件, '说明')；t.game() 取 window 上的东西自己写
import { platform, link } from '/sdk/platform.js';

const fail = (m) => { throw new Error(m); };
const t = {
  wait: (s) => new Promise((r) => setTimeout(r, s * 1000)),
  check: (ok, message) => ok || fail(message),
  async until(test, seconds, what = '条件') {
    const end = performance.now() + seconds * 1000;
    for (;;) {
      let ok = false;
      try { ok = await test(); } catch { /* 还没准备好 */ }
      if (ok) return ok;
      if (performance.now() > end) fail(`等了 ${seconds} 秒还没有：${what}`);
      await t.wait(0.05);
    }
  },
};
export async function run(id, body) {
  const started = performance.now();
  let pass = true, message = '';
  try {
    await body(t);
    const bad = link.errors();
    if (bad.length) fail(`游戏报错：${bad[0].message}`);
  } catch (e) { pass = false; message = String(e?.message ?? e).slice(0, 300); }
  const result = { id, pass, message, seconds: Math.round((performance.now() - started) / 100) / 10 };
  link.on((m) => m.t === 'open' && link.send({ t: 'test', result }));
  link.send({ t: 'test', result });
}
if (!platform.testing) console.warn('harness 只在平台测试时使用');
