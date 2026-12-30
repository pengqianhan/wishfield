// 真实的“帮我改”：node tests/e2e/fix.mjs <数据目录> <agent> <截图目录>。数据目录里要装好带“压钉子”bug 的《深夜工坊》
import { open, sleep } from './driver.mjs';
const [data, agent, shots] = process.argv.slice(2), T = Date.now(), sec = () => ((Date.now() - T) / 1000).toFixed(0) + 's';
const a = await open(data); let bad = 0; const ok = (n, v, x = '') => { if (!v) bad++; console.log(sec(), v ? 'PASS' : 'FAIL', n, x); };
try {
  let list = await a.call('agents'); let me = list.find((x) => x.id === agent); console.log(sec(), JSON.stringify(me));
  if (me.needsAdapter) { console.log(sec(), '装转接程序', await a.call('adapter_install', { agent })); }
  await a.call('launch', { id: 'night-workshop' }); await sleep(2500);
  await a.eval('game', `location.href='/index.html?lv=x3a&kb&mute&nocut'`); await a.until(() => a.eval('game', '!!window.__game?.x3a&&!!__game.objectiveText'), 30, '进入营房关');
  await a.eval('game', '(()=>{const g=__game;g.x3a.goto(3);setTimeout(()=>{g.players.forEach((p,i)=>p.reset([i?1.3:-1.3,.1,-175]));g.auto=[()=>({}),()=>({})]},500)})()');
  const st = await a.until(async () => { const s = (await a.call('state')).running.state; return s.alerts.find((x) => x.kind === 'area-mismatch') && s; }, 20, '发现位置和任务对不上').catch(async (e) => { console.log(JSON.stringify((await a.call('state')).running)); throw e; });
  ok('平台自己发现异常', true, st.alerts[0].zh);
  const request = '营房那一段，我们没有压钉子就直接走过去了。走到后面，地毯和纸箱都用不了，任务还停在“压钉子”，游戏没法继续。请修好，让人不会走过头卡住。';
  const start = Date.now(); console.log('mod_start', await a.call('mod_start', { agent, request }));
  let last = '', shot = false, j; const asked = [];
  for (;;) {
    j = (await a.call('state')).job; if (!j) { await sleep(500); continue; }
    if (j.status !== last) { last = j.status; console.log(sec(), '状态', last); }
    if (j.permission) {
      if (!shot) { shot = true; await a.call('set_panel', { panel: 'fix' }); await sleep(500); await a.shot('ui', `${shots}/fix-${agent}-perm.jpg`); }
      const p = j.permission, o = p.options.find((x) => x.kind === 'allow_once') ?? p.options[0]; asked.push(p.title); console.log(sec(), '权限', p.title.slice(0, 90)); await a.call('mod_answer', { permission: p.id, option: o.id }); await sleep(300); }
    if (!['preparing', 'working', 'checking', 'testing'].includes(j.status)) break;
    if ((Date.now() - start) / 1000 > 1000) { await a.call('mod_cancel'); break; } await sleep(700);
  }
  console.log(JSON.stringify({ agent, 用时: Math.round((Date.now() - start) / 1000), status: j.status, reason: j.reason, failKind: j.failKind, files: j.files?.map((f) => [f.path, f.added, f.removed]), tests: j.tests, asked: asked.length, summary: j.summary }, null, 1));
  await sleep(1500); await a.shot('ui', `${shots}/fix-${agent}.jpg`);
  ok('修好并通过测试', j.status === 'ready');
  if (j.status === 'ready') {
    for (const d of await a.call('mod_diff', { id: j.modId })) console.log(d.unified);
    const src = () => a.run('game', 'return (await (await fetch("/src/chapters/x3a.js")).text()).length');
    await a.until(() => a.eval('game', 'window.__game?.level'), 30, '重新打开'); const before = await src();
    await a.call('mod_enable', { id: j.modId }); await sleep(2500); await a.until(() => a.eval('game', 'window.__game?.level'), 30, '启用后打开'); const on = await src(), s = await a.call('state');
    ok('启用后用的是改版', on !== before && s.games[0].active?.id === j.modId, `${before} → ${on}`);
    await a.call('mod_restore', { game: 'night-workshop' }); await sleep(2500); await a.until(() => a.eval('game', 'window.__game?.level'), 30, '还原后打开');
    ok('一键还原', (await src()) === before && !(await a.call('state')).games[0].active);
  }
} catch (e) { bad++; console.log('FAIL', e.message); }
await a.close(); process.exit(bad ? 1 : 0);
