// 边玩边问 AI：node tests/e2e/ask.mjs <装好《深夜工坊》和模型的数据目录> <截图目录>
import { open, sleep } from './driver.mjs';
const [data, shots] = process.argv.slice(2); const a = await open(data);
await a.call('launch', { id: 'night-workshop' }); await sleep(2500); await a.eval('game', `location.href='/index.html?lv=x3a&kb&mute&nocut&quality=high'`);
await a.until(() => a.eval('game', '!!window.__game?.x3a&&!!__game.objectiveText'), 30, '进入关卡'); await a.eval('game', '__game.x3a.goto(3)'); await sleep(4000);
await a.eval('game', 'window.__f=[];(()=>{let l=performance.now();const t=(n)=>{__f.push(n-l);l=n;requestAnimationFrame(t)};requestAnimationFrame(t)})()');
const frames = async (n) => { const f = (await a.eval('game', '__f.splice(0)')).sort((x, y) => x - y), sum = f.reduce((x, y) => x + y, 0); console.log(n, `${(f.length / sum * 1000).toFixed(1)} 帧/秒，p99 ${f[Math.floor(f.length * .99)]?.toFixed(0)} ms，最慢 ${f.at(-1)?.toFixed(0)} ms`); };
await a.call('set_panel', { panel: 'ask' }); await sleep(9000); await a.eval('game', '__f.splice(0);0'); await sleep(8000); await frames('不问时');
for (const q of ['压钉子怎么压？', '地毯怎么打开？', '怎么存档？', 'How do we get past the searchlight?', '这个游戏的作者喜欢吃什么？']) { const t = Date.now(); const r = await a.call('ask', { question: q }); console.log(`${q} ${((Date.now() - t) / 1000).toFixed(1)}s known=${r.known} fix=${r.suggestFix}\n   ${String(r.text ?? r).replaceAll('\n', ' ')}`); }
await frames('回答时');
await a.eval('game', '__game.players.forEach((p,i)=>p.reset([i?1.3:-1.3,.1,-140]));0'); 
await a.until(async () => (await a.call('state')).running.state.alerts.length, 25, '异常提醒').then(() => console.log('提醒冒出来了')).catch((e) => console.log(e.message)); await a.call('set_panel', { panel: null }); await sleep(10500);
await a.shot('ui', `${shots}/alert.jpg`); await a.close(); process.exit(0);
