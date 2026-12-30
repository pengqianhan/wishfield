// 模型下载：开始、看进度、取消、删除。只下几 MB 就停。node tests/e2e/model.mjs <空数据目录>
import { open, sleep } from './driver.mjs';
const a = await open(process.argv[2]); let bad = 0; const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'PASS' : 'FAIL', n, x); };
const st = async () => (await a.call('state')).ask;
ok('一开始没装', (await st()).state === 'none'); await a.eval('ui', "window.__TAURI__.core.invoke('ask_install').catch(e=>window.__e=String(e));0");
try { const p = await a.until(async () => { const s = await st(); return s.state === 'downloading' && s.progress > 0 && s; }, 25, '有进度'); ok('下载有进度', true, p.progress.toFixed(4)); } catch (e) { ok(e.message, false, await a.eval('ui', 'window.__e')); }
await a.call('ask_cancel'); await a.until(async () => (await st()).state === 'partial', 10, '取消后停下').then(() => ok('取消后停下，留着下次接着下', true)).catch(async (e) => ok(e.message, false, JSON.stringify(await st())));
const r = await a.call('ask_uninstall'); ok('删干净', (await st()).state === 'none', r ?? ''); await a.close(); process.exit(bad ? 1 : 0);
