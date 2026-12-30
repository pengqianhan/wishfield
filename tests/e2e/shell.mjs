// 外壳的其他行为：node tests/e2e/shell.mjs <装好 night-workshop 的数据目录> <截图目录>
import { execFileSync } from 'node:child_process';
import { open, phone, sleep } from './driver.mjs';
const [data, shots] = process.argv.slice(2); const a = await open(data); let bad = 0;
const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'PASS' : 'FAIL', n, x); };
const size = () => a.eval('game', '[innerWidth,innerHeight]');
try {
  // 标题栏是我们自己画的，要能拖动窗口、双击放大。只看权限有没有放行，不真的去拖
  for (const c of ['start_dragging', 'internal_toggle_maximize']) { const r = String(await a.call('plugin:window|' + c, { label: '没有这个窗口' })); ok(`界面可以 ${c}`, !/not allowed/i.test(r), r); }
  // 英文
  await a.call('set_lang', { lang: 'en' }); await sleep(500); await a.shot('ui', `${shots}/en.jpg`);
  const s = await a.call('state'); ok('英文名字和简介', s.games.some((g) => g.title === 'Night Workshop'));
  const p = phone(s.pads.url, 'shell-1', 'Mom'); await sleep(500); ok('手机键名跟着换', p.buttons.join() === 'OK,Back', p.buttons.join());
  // 手机在库里导航并启动
  await p.press(0); await a.until(async () => (await a.call('state')).running, 10, '手机按确定启动').then((r) => ok('用手机选游戏并启动', true, r.id));
  await a.call('set_lang', { lang: 'zh' }); await a.call('launch', { id: 'night-workshop' }); await a.until(() => a.eval('game', '!!window.__game?.level'), 30, '载入');
  // 面板让出右边，不盖住游戏
  const w0 = await size(); await a.call('set_panel', { panel: 'ask' }); await sleep(400); const w1 = await size(); ok('开面板时游戏让出 400', w0[0] - w1[0] === 400, `${w0} → ${w1}`); await a.shot('ui', `${shots}/ask.jpg`); await a.call('set_panel', { panel: null });
  // 全屏会占满屏幕，打扰正在用电脑的人，要跑就加 FULLSCREEN=1
  if (process.env.FULLSCREEN) {
  await a.call('toggle_fullscreen'); await sleep(2500); const f = await size(); ok('全屏时游戏占满', f[1] > w0[1] + 48, `${w0} → ${f}`); await a.shot('game', `${shots}/full.jpg`);
  await a.eval('game', 'document.body.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))'); await sleep(2500); const g = await size(); ok('按 Esc 退出全屏，顶栏回来', g[1] === w0[1], `${g}`);
  await a.eval('game', 'document.documentElement.requestFullscreen()'); await sleep(2500); ok('游戏自己要全屏也行', (await size())[1] === f[1]); await a.call('toggle_fullscreen'); await sleep(2000);
  }
  // 防休眠：玩的时候有，退出就没有
  const awake = () => { try { return execFileSync('pgrep', ['-P', String(a.p.pid), 'caffeinate']).toString().trim() !== ''; } catch { return false; } };
  ok('玩的时候不熄屏', awake()); await a.call('close_game'); await sleep(400); ok('退出游戏后恢复', !awake());
  p.close();
} catch (e) { bad++; console.log('FAIL', e.message); }
await a.close(); ok('关掉后进程退出', a.p.exitCode !== null || a.p.signalCode === null, `${a.p.exitCode}`); process.exit(bad ? 1 : 0);
