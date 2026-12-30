// 改名前后的数据：node tests/e2e/rename.mjs <数据目录> before|after。用打包好的客户端（APP_BIN），网页存储跟着应用标识走，光测命令行程序不算
import path from 'node:path';
import { open, phone, sleep, ROOT } from './driver.mjs';
const [, , data, step] = process.argv, env = { SHELL: '/nonexistent', PATH: `${path.join(ROOT, 'tests/fixtures/fake-agent')}:${process.env.PATH}` }; let bad = 0;
const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'PASS' : 'FAIL', n, x); };
const idb = (js) => `const d=await new Promise((r,x)=>{const o=indexedDB.open('save',1);o.onupgradeneeded=()=>o.result.createObjectStore('s');o.onsuccess=()=>r(o.result);o.onerror=()=>x(o.error)});const q=(m,f)=>new Promise(r=>{const t=d.transaction('s',m).objectStore('s');const k=f(t);k.onsuccess=()=>r(k.result)});${js}`;
const a = await open(data, [], env);
try {
  await a.call('launch', { id: 'probe' }); await a.until(async () => (await a.call('state')).running?.phase === 'playing', 10, '打开'); await sleep(600);
  if (step === 'before') {
    await a.eval('game', 'localStorage.setItem("save","第三关");0'); await a.run('game', idb(`await q('readwrite',t=>t.put('进度','k'));return 1`));
    await a.call('mod_start', { agent: 'claude', request: '好改动' }); const j = await a.until(async () => { const j = (await a.call('state')).job; return j?.status === 'ready' && j; }, 40, '改好'); await a.call('mod_enable', { id: j.modId }); await sleep(2500);
    ok('旧客户端里存好了进度和改版', await a.eval('game', 'window.better===true'));
  } else {
    const s = await a.call('state'); ok('语言设置还在', s.lang === 'en');
    ok('localStorage 还在', await a.eval('game', 'localStorage.getItem("save")') === '第三关'); ok('IndexedDB 还在', await a.run('game', idb(`return await q('readonly',t=>t.get('k'))`)) === '进度');
    const g = s.games.find((x) => x.id === 'probe'); ok('改版还在用', !!g.active && await a.eval('game', 'window.better===true'), JSON.stringify(g.active));
    await a.call('mod_restore', { game: 'probe' }); await sleep(1500); ok('还能还原成原版', await a.eval('game', 'typeof window.add==="function"&&window.better!==true')); ok('改版记录还在', (await a.call('state')).games.find((x) => x.id === 'probe').mods.length > 0);
    ok('模型还在', s.ask.state === 'ready', s.ask.modelName); ok('游戏还在', s.games.some((x) => x.id === 'night-workshop'), s.games.map((x) => x.id).join());
    const page = await (await fetch(s.pads.url)).text(); ok('手机页是新名字', page.includes('<title>Wishfield</title>') && !page.includes('LOGO_SRC') && !page.includes('AI Game Platform'));
    await a.eval('game', 'localStorage.clear();indexedDB.deleteDatabase("save");0'); await sleep(500);
  }
} catch (e) { bad++; console.log('FAIL', e.message); }
await a.close(); process.exit(bad ? 1 : 0);
