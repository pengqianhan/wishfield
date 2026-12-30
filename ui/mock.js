// 只在没有外壳时加载的假数据，看界面用。?scene=…&lang=en&theme=dark
const q = new URLSearchParams(location.search), scene = q.get('scene') || 'library';
if (q.get('theme')) document.documentElement.dataset.theme = q.get('theme');
const hs = {}, emit = (n, p) => (hs[n] || []).forEach(f => f({ payload: p }));
let qr = '', seed = 7;
for (let y = 0; y < 29; y++) for (let x = 0; x < 29; x++) {
  const f = (a, b) => { const i = x - a, j = y - b; return i >= 0 && j >= 0 && i < 7 && j < 7 ? (i % 6 === 0 || j % 6 === 0 || (i > 1 && i < 5 && j > 1 && j < 5) ? 1 : 0) : -1; };
  const m = Math.max(f(0, 0), f(22, 0), f(0, 22)); seed = seed * 16807 % 2147483647;
  if (m === 1 || (m < 0 && seed % 2)) qr += `M${x} ${y}h1v1h-1z`;
}
const files = [{ path: 'src/monster/patrol.js', kind: 'modified', added: 6, removed: 4 }, { path: 'src/config.js', kind: 'modified', added: 1, removed: 1 }];
const tests = [{ id: 'boot', title: { zh: '能打开，能走动', en: 'Opens and moves' }, pass: true, message: '' }, { id: 'ch1', title: { zh: '第一章能通关', en: 'Chapter one can be finished' }, pass: true, message: '' }];
const mod = (id, request, status, day) => ({ id, agent: 'codex', request, status, summary: '', createdAt: `2026-12-${day}T20:00:00Z`, files, tests });
const zh = q.get('lang') !== 'en';
const S = {
  lang: zh ? 'zh' : 'en',
  games: scene === 'empty' ? [] : [
    { id: 'night-workshop', version: '1.0.0', title: zh ? '深夜工坊' : 'Night Workshop', summary: zh ? '两个玩具趁天亮前，把停下的八音盒重新上好弦。一个会飞针，一个有磁力，谁也离不开谁。' : 'Two toys have until dawn to wind a silent music box. One throws a needle, one pulls with a magnet, and neither gets far alone.', players: { min: 2, max: 2 }, languages: ['zh'],
      active: { id: 'm2', request: zh ? '字幕再大一点，坐远了看不清' : 'Bigger subtitles, we sit far from the TV' }, mods: [mod('m2', zh ? '字幕再大一点，坐远了看不清' : 'Bigger subtitles, we sit far from the TV', 'enabled', 24), mod('m1', zh ? '跳得再高一些' : 'Jump a little higher', 'ready', 22), mod('m0', zh ? '换成下雪天' : 'Make it snow', 'rejected', 21)] },
    { id: 'sample', version: '1.0.0', title: zh ? '示例游戏' : 'Sample Game', summary: zh ? '看界面用的假数据，带笔记。' : 'Made-up data for checking the interface. It has notes.', players: { min: 2, max: 2 }, languages: ['zh'], notes: true, active: null, mods: [] },
  ],
  pads: { url: 'http://192.168.1.5:4330/', qr: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 29 29" shape-rendering="crispEdges"><path d="${qr}"/></svg>`, players: scene === 'empty' ? [] : [{ id: 'a', name: zh ? '小满' : 'Maya', color: '#E4572E', connected: true }, { id: 'b', name: zh ? '爸爸' : 'Dad', color: '#7FC8F8', connected: scene !== 'phone' }] },
  running: null, panel: null, full: q.has('full'), version: '0.1.0',
  agents: [{ id: 'codex', name: 'Codex', installed: true, version: '0.98.0', needsAdapter: false, vendor: 'OpenAI' }, { id: 'claude', name: 'Claude Code', installed: true, version: '2.4.1', needsAdapter: true, vendor: 'Anthropic' }, { id: 'antigravity', name: 'Antigravity', installed: false, version: '', needsAdapter: false, vendor: 'Google' }],
  ask: { state: scene === 'ask-install' ? 'none' : scene === 'ask-downloading' ? 'downloading' : 'ready', progress: .42, modelName: 'Qwen3 1.7B', sizeMb: 1280, license: 'Apache 2.0' }, job: null, notice: null,
};
const run = phase => ({ id: 'night-workshop', phase, state: { section: zh ? '第一章' : 'Chapter one', task: zh ? '把发条钥匙推到八音盒旁边' : 'Push the wind-up key to the music box', stuckSeconds: 0, alerts: [] } });
const job = (status, x) => ({ modId: 'm3', game: 'night-workshop', agent: 'codex', request: zh ? '让巡逻的怪物走慢一点，别一出门就被抓' : 'Slow the patrol down so we don’t get caught right at the door', status, log: [], permission: null, reason: '', failKind: null, summary: '', files: [], tests: [], ...x });
const log = zh ? [['text', '我先看看怪物是怎么巡逻的。'], ['tool', '读取 src/monster/patrol.js'], ['text', '速度写在 src/config.js 里，我把它调低，再让它在门口多停一会儿。'], ['tool', '编辑 src/config.js']] : [['text', 'Let me look at how the patrol works.'], ['tool', 'Read src/monster/patrol.js'], ['text', 'Speed is set in src/config.js. I’ll lower it and add a longer pause near the door.'], ['tool', 'Edit src/config.js']];
const logs = log.map(([kind, text]) => ({ kind, text }));
const done = { log: logs, files, tests, summary: zh ? '怪物的巡逻速度降到原来的七成，走到门口会多停两秒。' : 'The patrol now moves at 70% speed and waits two more seconds by the door.' };
if (!['library', 'empty', 'settings', 'notes'].includes(scene)) S.running = run(q.get('phase') || 'playing');
if (scene === 'playing' && !q.get('phase')) S.running.state.alerts = [{ kind: 'stuck', zh: '在这里停了 6 分钟', en: 'Stuck here for 6 minutes' }];
if (scene.startsWith('ask')) S.panel = 'ask';
if (scene.startsWith('fix')) S.panel = 'fix';
if (['phone', 'settings', 'notes'].includes(scene)) S.panel = scene;
if (scene === 'notes') window.__UI_SEED__ = { sel: 'sample' };
const want = zh ? '让巡逻的怪物走慢一点' : 'Slow the patrol down';
if (scene === 'ask') window.__UI_SEED__ = { qa: { 'night-workshop': [{ q: zh ? '发条钥匙太重推不动怎么办？' : 'The key is too heavy to push. What now?', done: true, known: true, text: zh ? '要两个人一起推。布布先用飞针缝住钥匙的一头，铁铁再从另一边用磁力吸过来。' : 'It takes both of you. Bubu pins one end with the needle, then Tietie pulls from the other side with the magnet.', sources: [zh ? '第一章 第二节 发条钥匙' : 'Chapter one, part two: the key'] }, { q: zh ? '怪物走得太快了，每次一出门就被抓' : 'The monster is too fast, it gets us at the door every time', done: true, known: false, suggestFix: true, text: zh ? '可以等它转身以后再出门。' : 'Try waiting until it turns around before you leave.', sources: [] }] } };
if (scene === 'fix-consent') window.__UI_SEED__ = { step: 'consent', agent: 'codex', draft: want };
if (scene === 'fix-permission') S.job = job('working', { log: logs, permission: { id: 'p1', title: zh ? '运行一条命令' : 'Run a command', detail: 'node --check src/monster/patrol.js && node --check src/config.js', options: [{ id: 'y', name: zh ? '允许这一次' : 'Allow once', kind: 'allow_once' }, { id: 'a', name: zh ? '这次修改里都允许' : 'Allow for this change', kind: 'allow_always' }, { id: 'n', name: zh ? '不允许' : 'Don’t allow', kind: 'reject_once' }] } });
if (scene === 'fix-working') S.job = job('working', { log: logs });
if (scene === 'fix-enabled') { S.job = job('enabled', done); S.games[0].active = { id: 'm3', request: S.job.request }; }
if (scene === 'fix-ready') S.job = job('ready', done);
if (scene === 'fix-rejected') S.job = job('rejected', { log: logs, files: [], reason: zh ? '它改了不允许改的文件：tests/boot.js' : 'It edited a file that is off limits: tests/boot.js' });

const push = () => emit('state', structuredClone(S)), wait = ms => new Promise(r => setTimeout(r, ms));
const g0 = () => S.games.find(g => g.id === S.running?.id) || S.games[0];
const cmds = {
  state: () => structuredClone(S), cover: a => `covers/${a.id}.jpg`, notes: async () => (await fetch('notes.json')).json(),
  launch: async a => { S.running = { ...run('loading'), id: a.id }; push(); await wait(600); if (S.running) { S.running.phase = 'playing'; push(); } },
  close_game: () => { S.running = null; S.panel = null; push(); }, set_lang: a => { S.lang = a.lang; push(); }, set_panel: a => { S.panel = a.panel; push(); },
  install_pack: () => { throw S.lang === 'en' ? 'This file isn’t a game package.' : '这个文件不是游戏包。'; },
  ask: async a => { S.ask.state = 'running'; push(); const s = S.lang === 'en' ? 'Wait behind the crate until the light passes, then run together.' : '先躲在箱子后面，等灯照过去，再一起跑。'; for (const c of s.match(/.{1,4}/g)) { await wait(40); emit('ask-token', { text: c }); } S.ask.state = 'ready'; push(); return { text: s, sources: ['1-3'], suggestFix: /快|fast/.test(a.question), known: true }; },
  ask_install: async () => { S.ask.state = 'downloading'; for (let p = 0; p <= 10 && S.ask.state === 'downloading'; p++) { S.ask.progress = p / 10; push(); await wait(200); } if (S.ask.state === 'downloading') { S.ask.state = 'ready'; push(); } },
  ask_cancel: () => { S.ask.state = 'partial'; push(); }, ask_uninstall: () => { S.ask.state = 'none'; push(); },
  agents: () => { push(); return S.agents; }, adapter_install: async a => { await wait(500); S.agents.find(x => x.id === a.agent).needsAdapter = false; push(); },
  mod_start: async a => { S.job = job('preparing', { ...a, game: S.running.id }); push(); for (const s of ['working', 'checking', 'testing']) { await wait(400); if (S.job.status === 'cancelled') return; S.job = { ...S.job, status: s, log: logs }; push(); } await wait(400); S.job = { ...S.job, ...done, status: 'ready' }; push(); },
  mod_answer: () => { S.job.permission = null; push(); }, mod_cancel: () => { S.job.status = 'cancelled'; S.job.permission = null; push(); },
  mod_enable: a => { g0().active = { id: a.id, request: S.job?.request || want }; push(); }, mod_restore: () => { g0().active = null; push(); },
  mod_diff: () => files.map(f => ({ ...f, unified: `--- a/${f.path}\n+++ b/${f.path}\n@@ -12,3 +12,3 @@\n export const PATROL = {\n-  speed: 1.6,\n+  speed: 1.1, // <b>慢一点</b>\n   pause: 2,` })),
  toggle_fullscreen: () => {},
};
window.__MOCK__ = { S, push, emit };
window.__TAURI__ = { core: { invoke: async (c, a) => { if (q.get('fail') === c) { await wait(30); throw `${c} 出错了`; } return cmds[c](a || {}); } }, event: { listen: async (n, f) => { (hs[n] ||= []).push(f); return () => {}; } } };
