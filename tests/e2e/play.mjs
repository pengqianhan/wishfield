// 真实启动游戏，用模拟手机玩：node tests/e2e/play.mjs <装好 night-workshop 和 tests/fixtures/probe 的数据目录> <截图目录>
import { open, phone, sleep } from './driver.mjs';
const [data, shots] = process.argv.slice(2);
const a = await open(data); let bad = 0;
const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'PASS' : 'FAIL', n, x); };
try {
  const s = await a.call('state');
  ok('库里有两个游戏', s.games?.length === 2, s.games?.map((g) => g.title).join('、'));
  const p1 = phone(s.pads.url, 'e2e-1', '妈妈'), p2 = phone(s.pads.url, 'e2e-2', '爸爸'); await sleep(600);
  ok('两部手机加入', (await a.call('state')).pads.players.length === 2, p1.buttons.join('/'));
  await a.shot('ui', `${shots}/library.jpg`);
  // 《深夜工坊》
  // 先清掉上次测试留下的进度，从第一章开始
  await a.call('launch', { id: 'night-workshop' }); await a.until(() => a.eval('game', 'document.readyState==="complete"'), 20, '打开'); await a.eval('game', 'localStorage.clear()'); await a.call('close_game'); await sleep(500);
  let t = Date.now(); await a.call('launch', { id: 'night-workshop' });
  await a.until(async () => p2.buttons[2] === '磁力', 30, '手机键名变成磁力');
  await a.until(async () => (await a.eval('game', 'getComputedStyle(document.querySelector(".nw-title-main")??document.body).opacity')) === '1' && (await a.eval('game', '!!document.querySelector(".nw-title-main")')), 30, '标题页'); await sleep(2500);
  ok('《深夜工坊》到标题页', true, `${((Date.now() - t) / 1000).toFixed(1)} 秒，键名 ${p1.buttons.join('/')}｜${p2.buttons.join('/')}`);
  await a.shot('game', `${shots}/nw-title.jpg`);
  await p1.press(0); await sleep(300); await p2.press(0);
  await a.until(async () => (await a.eval('game', '__game.level')) === 'ch1' && !(await a.eval('game', '!!__game.cut')) && (await a.eval('game', '__game.objectiveText')), 40, '第一章').catch(async () => { for (let i = 0; i < 12; i++) { await p1.press(0); await sleep(700); } });
  const pos = () => a.eval('game', '__game.players.map(p=>[p.pos.x,p.pos.z])'); const from = await pos();
  p1.stick(0, -1); p2.stick(0.3, -1); await sleep(1500); p1.stick(0, 0); p2.stick(0, 0); const to = await pos();
  ok('两部手机各控制一个角色', [0, 1].every((i) => Math.hypot(to[i][0] - from[i][0], to[i][1] - from[i][1]) > 1), JSON.stringify([from, to]));
  await p1.press(0); await p2.press(2); await a.shot('game', `${shots}/nw-play.jpg`);
  await sleep(1500); const st = (await a.call('state')).running; ok('平台收到状态', st.phase === 'playing' && !!st.state.section, JSON.stringify(st.state).slice(0, 220));
  // 声音不放出来，只量电平：游戏确实在发声，而送到扬声器的是 0
  const level = await a.run('game', 'const c=__CTX__;const g=__MUTED__(c),m=(n)=>{const x=c.createAnalyser();n.connect(x);const b=new Float32Array(x.fftSize);return ()=>{x.getFloatTimeDomainData(b);return Math.max(...b.map(Math.abs))}};const e=c.createGain();__IN__.forEach(n=>n.connect(e));const i=m(e),o=m(g);let p=0,q=0;for(let k=0;k<40;k++){await new Promise(r=>setTimeout(r,50));p=Math.max(p,i());q=Math.max(q,o())}return [c.state,p,q]');
  ok('有声音，但测试时不放出来', level[0] === 'running' && level[1] > 0.001 && level[2] === 0, JSON.stringify(level));
  // 隔离
  ok('游戏页调不了平台命令', String(await a.run('game', 'if(!window.__TAURI__)return "没有接口";return await window.__TAURI__.core.invoke("state")')).match(/not allowed|没有接口|not found/i), await a.run('game', 'return window.__TAURI__?await window.__TAURI__.core.invoke("state"):"没有接口"'));
  ok('游戏页连不了外网', String(await a.run('game', 'await fetch("https://example.com/",{mode:"no-cors"});return "通了"')).startsWith('错误'));
  ok('游戏页读不到别的文件', (await a.run('game', 'return (await fetch("/%2e%2e/%2e%2e/settings.json")).status')) === 404);
  const lan = await Promise.all(['', 'game.json', 'state', 'games/night-workshop/game.json', 'sdk/platform.js', 'ask', 'mods'].map(async (x) => (await fetch(s.pads.url + x)).status));
  ok('局域网只有手柄页', lan[0] === 200 && lan.slice(1).every((c) => c === 404), lan.join(','));
  await a.eval('game', 'localStorage.setItem("probe","1")');
  await a.call('close_game'); await sleep(500); ok('返回后手机变回导航键', p1.buttons[0] === '确定' || p1.buttons[0] === 'OK', p1.buttons.join('/'));
  // 换一个游戏
  await a.call('launch', { id: 'probe' }); await a.until(async () => (await a.call('state')).running?.phase === 'playing', 20, '打开探针'); await sleep(500);
  ok('存储互相分开', (await a.eval('game', 'localStorage.getItem("probe")')) === null);
  // 标题栏也算进窗口内容的系统上，游戏画面曾经往上盖住顶栏
  const tall = (v) => a.eval(v, 'innerHeight'), gap = async () => (await tall('ui')) - (await tall('game'));
  ok('顶栏没被游戏盖住', (await gap()) === 48, `${await gap()} 像素`);
  // 存档还在
  await a.call('close_game'); await a.call('launch', { id: 'night-workshop' }); await sleep(2500);
  ok('重新打开后存档还在', (await a.eval('game', 'localStorage.getItem("probe")')) === '1');
  await a.call('close_game'); p1.close(); p2.close();
} catch (e) { bad++; console.log('FAIL', e.message); await a.shot('game', `${shots}/fail.jpg`); }
await a.close(); console.log(bad ? `${bad} 项没过` : '全部通过'); process.exit(bad ? 1 : 0);
