// 平台把关：node tests/e2e/gate.mjs <装好 tests/fixtures/probe 的数据目录>。用假 Agent，不花额度
import { execSync } from 'node:child_process';
import path from 'node:path';
import { open, sleep, ROOT } from './driver.mjs';
const data = process.argv[2], env = { SHELL: '/nonexistent', PATH: `${path.join(ROOT, 'tests/fixtures/fake-agent')}:${process.env.PATH}` }; let bad = 0;
const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'PASS' : 'FAIL', n, x); };
const slow = () => { try { return execSync('pgrep -f "sleep 987"').toString().trim().split('\n').length; } catch { return 0; } };
const a = await open(data, [], env);
try {
  const v = (await a.call('agents')).find((x) => x.id === 'claude'); if (v.version !== '9.9.9') throw new Error(`没有用上假 Agent：${v.version}`);
  await a.call('launch', { id: 'probe' }); await a.until(async () => (await a.call('state')).running?.phase === 'playing', 10, '打开');
  const go = async (request) => { await a.call('mod_start', { agent: 'claude', request }); await sleep(300); return a.until(async () => { const j = (await a.call('state')).job; return !['preparing', 'working', 'checking', 'testing'].includes(j.status) && j; }, 40, request); };
  for (const [r, want] of [['越界', 'rejected'], ['偷改测试', 'rejected'], ['删除', 'rejected'], ['什么也不做', 'empty'], ['改坏', 'failed'], ['报错', 'failed'], ['好改动', 'ready']]) {
    const j = await go(r); ok(`${r} → ${want}`, j.status === want, `${j.status} ${j.reason ?? ''}`);
    if (want !== 'ready') { const e = await a.call('mod_enable', { id: j.modId }); ok('　　不能启用', String(e).startsWith('错误'), e); }
    else {
      const better = () => a.until(async () => (await a.eval('game', 'typeof window.add')) === 'function' && { v: await a.eval('game', 'window.better===true') }, 10, '重新打开').then((x) => x.v);
      await sleep(500); ok('　　启用前是原版', !(await better())); await a.call('mod_enable', { id: j.modId }); await sleep(800); ok('　　启用后是改版', await better());
      await a.call('mod_restore', { game: 'probe' }); await sleep(800); ok('　　还原后是原版', !(await better()));
    }
  }
  await a.call('mod_start', { agent: 'claude', request: '很慢' }); await a.until(() => slow() >= 2, 10, '慢 Agent 起来'); await a.call('mod_cancel'); ok('取消后没有残留进程', slow() === 0 && (await a.call('state')).job.status === 'cancelled');
  await a.call('mod_start', { agent: 'claude', request: '很慢' }); await a.until(() => slow() >= 2, 10, '慢 Agent 起来');
} catch (e) { bad++; console.log('FAIL', e.message); }
await a.close(); await sleep(500); ok('直接退出客户端也没有残留进程', slow() === 0); process.exit(bad ? 1 : 0);
