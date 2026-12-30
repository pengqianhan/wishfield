import { h, mount, icon, spin } from './dom.js';
import { T } from './text.js';
import { drawLibrary, selectGame } from './library.js';
import { drawPanel, onToken, enterPanel } from './panels.js';

// S 是外壳给的快照，整份替换；L 是只属于界面的状态。
export const app = { S: null, L: {
  sel: null, covers: new Map(), err: null, seenNotice: null, qa: {}, askDraft: '',
  agent: null, draft: '', step: 'form', doneJob: null, diffs: {}, open: new Set(), looking: false, adapter: null,
} };
const root = document.getElementById('app');
const MAC = /Mac/.test(navigator.platform); // 红黄绿按钮浮在顶栏左边，要让开
let bridge, dirty = false, view = null, panel = null;

export const t = () => T[app.S?.lang === 'en' ? 'en' : 'zh'];
export const tx = v => v == null ? '' : typeof v === 'object' ? String(v[app.S.lang] || v.zh || v.en || '') : String(v);
export const invoke = (cmd, args) => bridge.core.invoke(cmd, args);
const pending = new Set();
// 发命令；失败的原因直接给玩家看。同一个命令没回来前不重复发。
export async function call(cmd, args, quiet) {
  const key = cmd + JSON.stringify(args || {});
  if (pending.has(key)) return;
  pending.add(key);
  if (app.L.err && !quiet) { app.L.err = null; draw(); }
  try { return await invoke(cmd, args); }
  catch (e) { app.L.err = String(e?.message || e); draw(); }
  finally { pending.delete(key); }
}
export const setPanel = p => call('set_panel', { panel: p });
export const runningGame = () => app.S.running && app.S.games.find(g => g.id === app.S.running.id);

export function button(label, k, on, cls = '', extra) {
  return h('button', { type: 'button', k, on, class: 'btn ' + cls, ...extra }, label);
}
export const square = (ic, k, label, on, extra) => h('button', { type: 'button', k, on, class: 'btn quiet square', 'aria-label': label, title: label, ...extra }, icon(ic));

// 外观：跟随系统，或固定深浅。只属于界面，记在本机
export const theme = () => localStorage.getItem('theme') || 'auto';
export function setTheme(v) {
  if (v === 'auto') localStorage.removeItem('theme'); else localStorage.setItem('theme', v);
  applyTheme(); draw();
}
function applyTheme() { const v = theme(), d = document.documentElement.dataset; if (v === 'auto') delete d.theme; else d.theme = v; }
function fit() { document.documentElement.style.setProperty('--k', Math.min(3, Math.max(1, Math.min(innerWidth / 1280, innerHeight / 800))).toFixed(3)); }

export function message() {
  const { S, L } = app;
  return L.err || (S.notice && S.notice !== L.seenNotice ? tx(S.notice) : '');
}
export function noticeBox(text) {
  return h('div', { class: 'notice', role: 'alert' }, icon('alert'), h('p', null, text),
    button(t().dismiss, 'dismiss', () => { app.L.err = null; app.L.seenNotice = app.S.notice; draw(); }, 'quiet small'));
}

// 面板关着时，改动要玩家拿主意或者有了结果，就在顶栏提一句
function jobHint() {
  const { S: { job: j, panel }, L } = app;
  if (!j || panel === 'fix') return null;
  if (j.permission) return t().hintAsk;
  return ['ready', 'rejected', 'failed', 'empty'].includes(j.status) && L.seenJob !== j.modId && L.doneJob !== j.modId && (j.status === 'ready' ? t().hintReady : t().hintDone);
}
function drawBar(el) {
  const { S } = app, r = S.running, g = runningGame(), st = r.state || {};
  const hint = jobHint() || (r.phase === 'playing' && st.alerts?.[0]), msg = !S.panel && message();
  const now = r.phase === 'loading' ? t().loading : r.phase === 'testing' ? t().testing : [st.section, st.task].map(tx).filter(Boolean).join(S.lang === 'en' ? ': ' : '：');
  const tab = (id, ic) => h('button', { type: 'button', class: 'btn quiet tab', k: 'tab-' + id, 'aria-pressed': String(S.panel === id), on: () => setPanel(S.panel === id ? null : id) }, icon(ic), h('span', null, t()[id]));
  mount(el, [
    ['back', S.lang, () => h('button', { type: 'button', class: 'btn quiet', k: 'back', on: () => call('close_game') }, icon('back'), t().back)],
    msg ? ['msg', [msg, S.lang], () => noticeBox(msg)]
      : ['now', [g?.title, now, r.phase, S.lang], () => h('div', { class: 'now' }, h('b', null, tx(g?.title) || r.id), h('span', { role: 'status', title: now }, now))],
    ['tabs', [S.lang, S.panel, hint, g?.notes], () => h('nav', null,
      hint && h('button', { type: 'button', class: 'btn small hint', k: 'hint', title: tx(hint), 'aria-label': t().alertAria(tx(hint)), on: () => setPanel('fix') }, h('span', null, hint.kind ? t().alertShort(hint.kind) : tx(hint))),
      tab('phone', 'phone'), tab('ask', 'ask'),
      g?.notes && tab('notes', 'notes'),
      tab('fix', 'fix'), square('full', 'full', t().full, () => call('toggle_fullscreen')), square('gear', 'tab-settings', t().settings, () => setPanel(S.panel === 'settings' ? null : 'settings'), { 'aria-pressed': String(S.panel === 'settings') }))],
  ]);
}

export function draw() {
  if (!app.S) return;
  if (document.hidden) { dirty = true; return; }
  dirty = false;
  const { S } = app, nextView = S.running ? 'game' : 'library';
  document.documentElement.lang = t().locale;
  document.body.className = `view-${nextView}${MAC ? ' mac' : ''}${S.full ? ' full' : ''}`;
  if (view !== nextView) { root.replaceChildren(); root._regions = null; }
  const items = S.running
    ? [['bar', 0, () => h('header', { class: 'bar', 'data-tauri-drag-region': 'deep' })], ['stage', [S.running.phase, S.lang], () => h('main', { class: 'stage' }, S.running.phase === 'loading' && [spin(), h('p', { role: 'status' }, t().loading)])]]
    : [['library', 0, () => h('main', { class: 'library' })]];
  if (S.panel) items.push(['panel-' + S.panel, 0, () => h('aside', { class: 'panel' })]);
  mount(root, items);
  if (S.running) drawBar(root.querySelector('.bar')); else drawLibrary(root.querySelector('.library'));
  const p = root.querySelector('.panel');
  // 只在面板真的打开或关上的那一刻做一次性的事
  const was = panel; panel = S.panel;
  if (p) { p.classList.toggle('roomy', panel === 'notes' && !S.running); drawPanel(p, panel); }
  if (p && was !== panel) (p.querySelector('.foot textarea') || p.querySelector('.body section:not(.perm, .consent) button, .body textarea, .consent [data-k=edit]') || p.querySelector('button'))?.focus({ preventScroll: true });
  else if (view !== nextView) focusFirst();
  else if (was && !panel) root.querySelector(`[data-k="tab-${was}"]`)?.focus();
  else if (document.activeElement === document.body && document.documentElement.dataset.nav === 'keys') focusFirst();
  view = nextView;
  if (p && was !== panel) enterPanel(panel);
}

// 游戏里不默认停在「返回」上，免得多按一下确认就退出
function focusFirst() {
  root.querySelector('.panel [data-k=close], [data-k=start], [data-k=install], [data-k=tab-phone]')?.focus({ preventScroll: true });
}

// ---- 方向键和手机导航 ----
const FOCUS = 'button:not([disabled]), textarea';
export function move(dir) {
  const cur = document.activeElement, vert = dir === 'up' || dir === 'down', fwd = dir === 'down' || dir === 'right';
  if (!cur || cur === document.body || !cur.matches(FOCUS)) return focusFirst();
  const a = cur.getBoundingClientRect(), scroller = cur.closest('.body');
  let best = null, score = Infinity;
  for (const el of root.querySelectorAll(FOCUS)) {
    if (el === cur) continue;
    const b = el.getBoundingClientRect();
    if (!b.width) continue;
    const dist = vert ? (fwd ? b.top - a.bottom : a.top - b.bottom) : (fwd ? b.left - a.right : a.left - b.right);
    if (dist < -4) continue;
    const [a0, a1, b0, b1] = vert ? [a.left, a.right, b.left, b.right] : [a.top, a.bottom, b.top, b.bottom];
    const gap = Math.max(0, b0 - a1, a0 - b1), mid = Math.abs(a0 + a1 - b0 - b1) / 2;
    const s = dist + gap * 3 + mid * .2 + (scroller && !scroller.contains(el) ? 400 : 0);
    if (s < score) { score = s; best = el; }
  }
  // 面板里有长内容时先滚动，别一下跳过去
  if (vert && scroller) {
    const box = scroller.getBoundingClientRect(), more = fwd ? scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop > 2 : scroller.scrollTop > 2;
    const b = best?.getBoundingClientRect(), far = !b || !scroller.contains(best) || (fwd ? b.top > box.bottom + 40 : b.bottom < box.top - 40);
    if (more && far) return scroller.scrollBy(0, (fwd ? 1 : -1) * box.height * .5);
  }
  if (!best) return;
  best.focus({ preventScroll: true });
  best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  if (best.dataset.game) selectGame(best.dataset.game);
}
function back() {
  const { S } = app, el = document.activeElement;
  if (S.panel) return setPanel(null);
  if (!S.running) return;
  // 先停在「返回」上，再按一次才离开，免得误触丢了进度
  if (el?.dataset.k === 'back') el.click(); else root.querySelector('[data-k=back]')?.focus();
}
const keysMode = on => { document.documentElement.dataset.nav = on ? 'keys' : 'mouse'; };
const ARROWS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
addEventListener('keydown', e => {
  if (e.isComposing || e.keyCode === 229 || !app.S) return;
  const el = e.target, typing = el.tagName === 'TEXTAREA';
  if (e.key === 'Tab') return keysMode(true);
  if (e.key === 'Escape') {
    e.preventDefault(); keysMode(true);
    if (typing && el.value) { const c = root.querySelector('[data-k=close]'); if (c) return c.focus(); }
    return back();
  }
  const dir = ARROWS[e.key];
  if (!dir || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
  if (typing) {
    const at = el.selectionStart === el.selectionEnd ? el.selectionStart : -1;
    if (!(dir === 'up' && at === 0) && !(dir === 'down' && at === el.value.length)) return;
  }
  e.preventDefault(); keysMode(true); move(dir);
});
addEventListener('pointerdown', () => keysMode(false), true);
addEventListener('resize', fit);
document.addEventListener('visibilitychange', () => { if (!document.hidden && dirty) draw(); });

async function boot() {
  fit(); applyTheme();
  if (!window.__TAURI__) {
    if (window.__TAURI_INTERNALS__) { root.append(h('p', { class: 'fatal' }, `${T.zh.noBridge} ${T.en.noBridge}`)); return; }
    await import('./mock.js');
  }
  bridge = window.__TAURI__;
  Object.assign(app.L, window.__UI_SEED__);
  const take = s => { app.S = s; if (!s.notice) app.L.seenNotice = null; draw(); };
  let fresh = false;
  await bridge.event.listen('state', e => { fresh = true; take(e.payload); });
  await bridge.event.listen('ask-token', e => onToken(e.payload.text));
  await bridge.event.listen('nav', e => {
    if (!app.S) return;
    keysMode(true);
    const k = e.payload.key;
    if (k === 'back') back();
    else if (k === 'ok') { const el = document.activeElement; if (el?.matches('button')) el.click(); else if (el === document.body) focusFirst(); }
    else move(k);
  });
  const first = await invoke('state');
  if (!fresh) take(first);
}
boot().catch(e => root.replaceChildren(h('p', { class: 'fatal' }, String(e?.message || e))));
