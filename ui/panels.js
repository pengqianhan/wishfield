import { h, mount, icon, spin } from './dom.js';
import { app, t, tx, call, draw, button, square, setPanel, message, noticeBox, runningGame, theme, setTheme } from './main.js';
import { people, qr, current } from './library.js';
import { noteBook } from './notes.js';

export function drawPanel(el, kind) {
  const { S } = app, msg = message(), g = runningGame() || (kind === 'notes' ? current() : S.games.find(x => x.id === S.job?.game));
  mount(el, [
    ['head', S.lang, () => h('div', { class: 'head' }, h('h2', null, kind === 'phone' ? t().phoneTitle : kind === 'notes' ? t().notesTitle : t()[kind]),
      square('close', 'close', t().closePanel, () => setPanel(null)))],
    msg && ['msg', [msg, S.lang], () => noticeBox(msg)],
    ['body', 0, () => h('div', { class: 'body' })],
    kind === 'ask' && g && ['foot', S.lang, askForm],
  ]);
  const body = el.querySelector('.body');
  if (kind === 'phone') drawPhone(body, g || current());
  else if (kind === 'settings') drawSettings(body);
  else if (!g) mount(body, [['nogame', S.lang, () => h('p', { class: 'lead' }, t().noGame)]]);
  else if (kind === 'ask') drawAsk(body, g);
  else if (kind === 'notes') drawNotes(body, g);
  else drawFix(body, g);
}
export function enterPanel(kind) { if (kind === 'fix') detect(); }

// ---- 手机 ----
function drawPhone(el, g) {
  const { pads, lang } = app.S;
  mount(el, [
    ['qr', [lang, pads.qr, pads.url], () => h('div', { class: 'phone' }, qr(), h('h3', null, t().join), h('p', null, t().joinHint), h('b', { class: 'url' }, pads.url))],
    ['who', [lang, pads.players], () => h('div', { class: 'phone' }, h('h3', null, t().joined(pads.players.length)), people(pads.players, Math.min(8, Math.max(2, g?.players.max || 2))))],
  ]);
}

// ---- 设置 ----
const seg = (label, now, list, on) => h('section', null, h('h3', null, label), h('div', { class: 'seg', role: 'group', 'aria-label': label },
  list.map(([v, text]) => h('button', { type: 'button', k: 'set-' + v, 'aria-pressed': String(v === now), on: () => v !== now && on(v) }, text))));
function drawSettings(el) {
  const { ask, lang, version } = app.S, has = ask.state === 'ready' || ask.state === 'running';
  mount(el, [
    ['lang', lang, () => seg(t().language, lang, [['zh', '中文'], ['en', 'English']], v => call('set_lang', { lang: v }))],
    ['theme', [theme(), lang], () => seg(t().theme, theme(), [['auto', t().themeAuto], ['light', t().themeLight], ['dark', t().themeDark]], setTheme)],
    has ? ['model', [ask.modelName, ask.sizeMb, ask.state, lang], () => h('section', null, h('h3', null, t().model), h('div', { class: 'set' }, h('div', null, h('p', null, ask.modelName), h('p', { class: 'fine' }, t().modelSize(size(ask.sizeMb)))),
      button(t().removeModel, 'ask-remove', () => call('ask_uninstall'), 'danger', { disabled: ask.state === 'running' })))]
      : ['model-' + ask.state, [ask, lang], () => modelCard(ask)],
    ['about', [version, lang], () => h('section', null, h('h3', null, t().about), h('p', { class: 'fine' }, `Wishfield ${version || ''}`))],
  ]);
}
function modelCard(ask) {
  const pct = Math.round((ask.progress || 0) * 100);
  if (ask.state === 'downloading') return h('section', { class: 'card' }, h('h3', null, ask.modelName), h('p', { role: 'status' }, t().downloading(pct)),
    h('progress', { max: 100, value: pct, 'aria-label': t().downloading(pct) }), button(t().cancelDl, 'ask-cancel', () => call('ask_cancel')), app.S.panel === 'ask' && h('p', { class: 'fine' }, t().modelSkip));
  return h('section', { class: 'card' }, h('h3', null, t().modelTitle), h('p', null, t().modelBody(ask.modelName, size(ask.sizeMb))), h('p', null, t().modelLocal), h('p', { class: 'fine' }, t().license(ask.license)),
    ask.state === 'partial' && h('p', null, t().partial), button(ask.state === 'partial' ? t().resume : t().download, 'ask-install', () => call('ask_install'), 'primary'), app.S.panel === 'ask' && h('p', { class: 'fine' }, t().modelSkip));
}

// ---- 课堂笔记 ----
const NUM = '一二三四五六七八九';
function drawNotes(el, g) {
  if (!g.notes) return mount(el, [['none', app.S.lang, () => h('p', null, t().notesNone)]]);
  const { S, L } = app, books = L.books ||= {}, key = g.id + '@' + g.version, got = books[key];
  if (got === undefined) { books[key] = null; call('notes', { id: g.id }).then(b => { books[key] = b || false; draw(); }); }
  // 打开时翻到正在玩的那一关
  const m = /^第(.)关/.exec(S.running?.state?.section || ''), now = m ? NUM.indexOf(m[1]) : -1, at = (L.notesAt ||= {})[g.id];
  mount(el, [
    got ? ['book' + g.id, [key, S.lang], () => noteBook(got, { pick: t().pick, prev: t().prev, next: t().next2, show: t().showAnswer }, now >= 0 ? now : at ?? 0, i => { L.notesAt[g.id] = i; })]
      : got === false && ['fail', S.lang, () => h('p', null, t().notesFail)],
    got && ['tip', S.lang, () => h('p', { class: 'fine' }, t().notesPhone, ' ', t().notesZh)],
  ]);
}

// ---- 问 AI ----
const size = mb => mb >= 1000 ? (mb / 1000).toFixed(1) + ' GB' : Math.round(mb || 0) + ' MB';
const chat = () => app.L.qa[runningGame()?.id || ''] ||= [];
let live = null;
export function onToken(text) {
  if (!live) return;
  live.text += text;
  if (document.hidden || !live.node?.isConnected) return;
  live.node.textContent = live.text;
  live.node.classList.remove('wait');
  toEnd();
}
function toEnd() { const b = document.querySelector('.panel .body'); if (b) b.scrollTop = b.scrollHeight; }

async function sendQuestion() {
  const { L } = app, q = L.askDraft.trim();
  if (!q || live) return;
  const m = live = { q, text: '', done: false };
  chat().push(m);
  L.askDraft = '';
  const box = document.querySelector('.foot textarea');
  if (box) box.value = '';
  draw(); toEnd();
  const a = await call('ask', { question: q });
  live = null;
  Object.assign(m, { done: true, stopped: !a, text: a ? String(a.text || m.text || '') : m.text, sources: [a?.sources || []].flat(), suggestFix: !!a?.suggestFix, known: a?.known });
  draw(); if (app.S.panel === 'ask') toEnd();
}
function askForm() {
  return h('form', { class: 'foot', onsubmit: e => { e.preventDefault(); sendQuestion(); } },
    h('textarea', { k: 'q', rows: 2, placeholder: t().askPh, 'aria-label': t().askPh, value: app.L.askDraft, oninput: e => { app.L.askDraft = e.target.value; },
      onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); sendQuestion(); } } }),
    h('button', { class: 'btn primary', k: 'send', type: 'submit' }, t().send));
}
function answer(m) {
  if (!m.done) return m.node = h('p', { class: 'a' + (m.text ? '' : ' wait') }, m.text || t().thinking);
  const src = (m.sources || []).map(s => typeof s === 'object' && s ? tx(s.title || s.section || s) : String(s)).filter(Boolean);
  return h('div', null, h('p', { class: 'a' }, m.text || (m.stopped ? t().stopped : t().noAnswer)),
    m.text && m.known === false && h('p', { class: 'fine' }, t().unknown),
    src.length > 0 && h('p', { class: 'fine' }, t().source + (app.S.lang === 'en' ? ' ' : '') + src.join(app.S.lang === 'en' ? ', ' : '、')),
    m.suggestFix && h('div', { class: 'suggest' }, h('p', null, t().suggest),
      button(t().fix, 'suggest-' + chat().indexOf(m), () => { const { L } = app; L.draft = m.q; L.step = 'form'; if (L.doneJob !== app.S.job?.modId && !busy(app.S.job)) L.doneJob = app.S.job?.modId; setPanel('fix'); })));
}
function drawAsk(el) {
  const { ask, lang } = app.S, list = chat();
  mount(el, [
    ask.state !== 'ready' && ask.state !== 'running' && ['offer-' + ask.state, [ask, lang], () => modelCard(ask)],
    !list.length && ['hello', lang, () => h('div', { class: 'lead' }, h('h3', null, t().askHello), h('p', null, t().askHelloBody))],
    ...list.map((m, i) => ['m' + i, [m.done, lang], () => h('article', { class: 'qa' }, h('p', { class: 'q' }, m.q), answer(m))]),
    live && ask.state === 'running' && ['stop', lang, () => button(t().stop, 'ask-stop', () => call('ask_cancel'), 'small')],
    (ask.state === 'ready' || ask.state === 'running') && !live && ['model', [ask.modelName, lang], () => h('p', { class: 'fine' }, t().modelOn(ask.modelName))],
  ]);
}

// ---- 帮我改 ----
const SITES = { codex: 'openai.com/codex', claude: 'claude.com/claude-code', antigravity: 'antigravity.google' };
const RUN = ['preparing', 'working', 'checking', 'testing'];
const busy = j => !!j && RUN.includes(j.status);
const agentName = id => app.S.agents.find(a => a.id === id)?.name || id;
const usable = a => a.installed && !a.needsAdapter;

async function detect() {
  const { L } = app;
  L.looking = true;
  const list = await call('agents', null, true); // 自动检测，别冲掉还没看的错误
  L.looking = false;
  if (Array.isArray(list)) app.S.agents = list;
  draw();
}
async function getAdapter(id) {
  app.L.adapter = id; draw();
  await call('adapter_install', { agent: id });
  app.L.adapter = null;
  await detect();
}
function setDraft(text) {
  app.L.draft = text;
  const box = document.querySelector('[data-k=want]');
  if (box) { box.value = text; box.focus(); }
  draw();
}
async function toggleDiff(id, path) {
  const { L } = app, key = id + '\n' + path;
  if (!L.open.delete(key)) L.open.add(key);
  if (!L.diffs[id]) {
    L.diffs[id] = 'loading'; draw();
    const d = await call('mod_diff', { id });
    if (d) L.diffs[id] = d; else { delete L.diffs[id]; L.open.delete(key); }
  }
  draw();
}

// 文件头不显示，@@ 换成“第几行”
const diffLines = text => text.replace(/\n$/, '').split('\n').filter(l => !/^(\+\+\+|---|diff |index )/.test(l)).map(l => {
  const at = /^@@ -\d+(?:,\d+)? \+(\d+)/.exec(l);
  return at ? h('span', { class: 'at' }, t().line(at[1])) : h('span', { class: l[0] === '+' ? 'plus' : l[0] === '-' ? 'minus' : '' }, (l || ' ') + '\n');
});
function fileList(id, files) {
  const { L } = app;
  return h('ul', { class: 'files' }, files.map((f, i) => {
    const open = L.open.has(id + '\n' + f.path), d = L.diffs[id];
    const text = Array.isArray(d) ? d.find(x => x.path === f.path)?.unified : null;
    return h('li', null, h('button', { type: 'button', k: `file-${id}-${i}`, 'aria-expanded': String(open), title: t().lines(f.added, f.removed), on: () => toggleDiff(id, f.path) },
      icon('next'), h('span', { class: 'path' }, f.path), h('span', { class: 'cnt p' }, '+' + f.added), h('span', { class: 'cnt m' }, '−' + f.removed)),
    open && (text ? h('pre', { class: 'diff' }, diffLines(text))
      : h('p', { class: 'fine' }, d === 'loading' ? t().diffLoading : t().diffNone)));
  }));
}
function testList(tests) {
  return h('ul', { class: 'tests' }, tests.map(x => h('li', { class: x.pass ? 'ok' : 'bad' }, icon(x.pass ? 'yes' : 'close'),
    h('div', null, h('b', null, tx(x.title) || x.id), h('span', { class: 'fine' }, x.pass ? t().pass : t().notPass), !x.pass && x.message && h('p', null, tx(x.message))))));
}
const openKeys = id => [[...app.L.open].filter(k => k.startsWith(id)), app.L.diffs[id] === 'loading' ? 1 : app.L.diffs[id] ? 2 : 0];

function agentPick() {
  const { S, L } = app;
  if (!S.agents.length) return h('section', null, h('h3', null, t().who), h('p', { class: 'fine' }, L.looking ? t().looking : t().noAgents), !L.looking && button(t().recheck, 'recheck', detect, 'small'));
  return h('section', null, h('h3', { id: 'who' }, t().who), h('div', { class: 'agents', role: 'group', 'aria-labelledby': 'who' }, S.agents.map(a => a.installed
    ? h('button', { type: 'button', class: 'agent', k: 'agent-' + a.id, 'aria-pressed': String(L.agent === a.id), on: () => { L.agent = a.id; draw(); } }, h('b', null, a.name), h('span', { class: 'fine' }, a.needsAdapter ? t().adapterShort : [a.vendor, a.version].filter(Boolean).join(' ')))
    : h('div', { class: 'agent off' }, h('b', null, a.name), h('span', { class: 'fine' }, t().notInstalled), h('p', { class: 'fine' }, SITES[a.id] ? t().howTo(SITES[a.id]) : t().howToAny)))),
  S.agents.some(a => !a.installed) && button(L.looking ? t().looking : t().recheck, 'recheck', detect, 'small'));
}
function drawForm(el, g) {
  const { S, L } = app, a = S.agents.find(x => x.id === L.agent && x.installed), alert = S.running?.state?.alerts?.[0];
  if (!a) L.agent = (S.agents.find(usable) || S.agents.find(x => x.installed))?.id || null;
  const pick = a || S.agents.find(x => x.id === L.agent), ok = pick && usable(pick);
  if (L.step === 'consent' && ok && L.draft.trim()) {
    const req = L.draft.trim();
    return [['consent', [pick, req, S.lang], () => h('section', { class: 'card consent' }, h('h3', null, t().agreeTitle),
      h('p', { class: 'to' }, t().sendTo(pick.vendor || pick.name)), h('p', null, t().sendWhat), h('blockquote', null, req),
      h('p', null, t().quota(pick.name)), h('p', null, t().safe),
      h('div', { class: 'acts' }, button(t().agree, 'agree', async () => { L.doneJob = S.job?.modId || null; await call('mod_start', { agent: pick.id, request: req }); if (!L.err) { L.step = 'form'; L.draft = ''; draw(); } }, 'primary'),
        button(t().edit, 'edit', () => { L.step = 'form'; draw(); document.querySelector('[data-k=want]')?.focus(); })))]];
  }
  return [
    ['agents', [S.agents, L.agent, L.looking, S.lang], agentPick],
    pick?.needsAdapter && ['adapter', [pick, L.adapter, S.lang], () => h('section', { class: 'card' }, h('p', null, t().adapter(pick.name)), L.adapter ? h('p', { class: 'fine', role: 'status' }, t().adapterBusy) : button(t().adapterOk, 'adapter', () => getAdapter(pick.id), 'primary'))],
    ['want', S.lang, () => h('section', null, h('h3', null, t().want), h('textarea', { k: 'want', rows: 2, placeholder: t().wantPh, 'aria-label': t().want, value: L.draft, oninput: e => { L.draft = e.target.value; draw(); } }))],
    ['ideas', [alert, S.lang], () => h('section', { class: 'ideas' },
      alert && h('div', { class: 'card alert' }, h('p', null, tx(alert)), button(t().alertUse, 'use-alert', () => setDraft(tx(alert)), 'small')),
      h('p', { class: 'fine' }, t().tryThese), t().ex.map((x, i) => button(x, 'ex-' + i, () => setDraft(x), 'small idea')))],
    ['next', [!!(ok && L.draft.trim()), S.lang], () => button(t().next, 'next', () => { L.step = 'consent'; draw(); document.querySelector('[data-k=edit]')?.focus(); }, 'primary wide', { disabled: !(ok && L.draft.trim()) })],
  ];
}
function drawWorking(j) {
  const { S } = app, at = RUN.indexOf(j.status), p = j.permission, log = (j.log || []).slice(-7);
  return [
    p && ['perm-' + p.id, [p, S.lang], () => h('section', { class: 'card perm', role: 'alert' }, h('h3', null, t().perm(agentName(j.agent))), h('p', null, tx(p.title)), p.detail && h('pre', null, tx(p.detail)),
      h('div', { class: 'acts' }, (p.options || []).map(o => button(tx(o.name), 'perm-' + o.id, () => call('mod_answer', { permission: p.id, option: o.id })))))],
    ['steps', [j.status, !!p, S.lang], () => h('section', null, h('h3', { role: 'status' }, t().doing[j.status]),
      h('ol', { class: 'steps' }, RUN.map((s, i) => h('li', { class: i < at ? 'past' : i === at ? 'now' : '', 'aria-current': i === at && 'step' }, i < at ? icon('yes') : i === at && !p ? spin() : h('i'), t().steps[s]))), j.status !== 'testing' && h('p', { class: 'fine' }, t().canPlay))],
    ['req', [j.request, S.lang], () => request(j)],
    log.length > 0 && ['log', log, () => h('ul', { class: 'log' }, log.map(x => h('li', { class: x.kind === 'tool' ? 'tool' : '' }, tx(x.text))))],
    ['cancel', S.lang, () => button(t().cancel, 'cancel', () => call('mod_cancel'))],
  ];
}
const request = j => h('section', null, h('h3', null, t().yourAsk), h('blockquote', null, tx(j.request)));

function drawResult(j, g) {
  const { S, L } = app, on = g.active?.id === j.modId, good = j.status === 'ready' || j.status === 'enabled';
  const failKind = String(j.failKind || '').toLowerCase().replace(/[^a-z]/g, ''), broke = (j.tests || []).some(x => !x.pass);
  const title = on ? t().enabled : j.status === 'failed' && broke ? t().testFailed : t()[j.status] || t().failed;
  return [
    ['result', [j.status, on, j.summary, j.reason, failKind, broke, S.lang], () => h('section', { class: 'card result ' + (good ? 'good' : 'sorry'), role: 'status' }, h('h3', null, icon(good ? 'yes' : 'alert'), title),
      j.summary && h('p', null, tx(j.summary)), !good && t().fail[failKind] && h('p', null, t().fail[failKind]), !good && j.reason && h('p', { class: 'reason' }, tx(j.reason)),
      j.status === 'empty' && h('p', null, t().emptyBody2), j.status === 'cancelled' && h('p', null, t().cancelledBody), (j.status === 'rejected' || j.status === 'failed') && h('p', { class: 'fine' }, t().keep),
      h('div', { class: 'acts' }, good && !on && button(t().enable, 'enable', () => call('mod_enable', { id: j.modId }), 'primary'), on && button(t().restoreAll, 'undo', () => call('mod_restore', { game: g.id })),
        button(t().again, 'again', () => { L.doneJob = j.modId; if (!good) L.draft ||= tx(j.request); L.step = 'form'; draw(); })))],
    ['req', [j.request, S.lang], () => request(j)],
    j.tests?.length > 0 && ['tests', [j.tests, S.lang], () => h('section', null, h('h3', null, t().tests), testList(j.tests))],
    j.files?.length > 0 && ['files', [j.files, openKeys(j.modId), S.lang], () => h('section', null, h('h3', null, t().files), fileList(j.modId, j.files))],
  ];
}
function history(g) {
  return h('section', { class: 'history' }, h('h3', null, t().history),
    g.active && button(t().restoreAll, 'restore', () => call('mod_restore', { game: g.id }), 'wide'),
    h('ul', null, g.mods.map(m => {
      const on = g.active?.id === m.id, can = m.status === 'ready' || m.status === 'enabled';
      const n = Number(m.createdAt), when = new Date(Number.isFinite(n) ? (n < 1e12 ? n * 1000 : n) : m.createdAt);
      return h('li', null, h('div', null, h('b', null, tx(m.request)), h('span', { class: 'fine' }, [agentName(m.agent), isNaN(when) ? '' : when.toLocaleDateString(t().locale, { month: 'short', day: 'numeric' })].filter(Boolean).join(app.S.lang === 'en' ? ', ' : '，'))),
        on ? h('span', { class: 'tag' }, icon('yes'), t().inUse) : can ? button(t().enable, 'use-' + m.id, () => call('mod_enable', { id: m.id }), 'small') : h('span', { class: 'fine' }, t().st[m.status] || ''));
    })));
}
function drawFix(el, g) {
  const { S, L } = app, j = S.job && (S.job.game === g.id || busy(S.job)) ? S.job : null;
  if (j && !busy(j)) L.seenJob = j.modId;
  const work = busy(j), result = j && !work && j.modId !== L.doneJob, consent = !work && !result && L.step === 'consent';
  const at = work ? 2 : result ? 3 : consent ? 1 : 0;
  mount(el, [
    ['flow', [at, S.lang], () => h('ol', { class: 'flow', 'aria-label': t().fix }, t().flow.map((x, i) => h('li', { class: i < at ? 'past' : i === at ? 'now' : '', 'aria-current': i === at && 'step' }, x)))],
    ...(work ? drawWorking(j) : result ? drawResult(j, g) : drawForm(el, g)),
    !work && !consent && g.mods?.length > 0 && ['history', [g.mods, g.active, S.agents.map(a => a.name), S.lang], () => history(g)],
  ]);
}
