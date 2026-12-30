import { h, mount, icon, svgUrl } from './dom.js';
import { app, t, tx, call, invoke, draw, button, square, setPanel, message, noticeBox } from './main.js';

export function selectGame(id) { if (app.L.sel !== id) { app.L.sel = id; draw(); } }
export function current() {
  const { S, L } = app;
  return S.games.find(g => g.id === L.sel) || S.games[0];
}

// 小图缩一份留着；原图只留正在看的这个游戏的，省内存
async function shrink(url) {
  const i = new Image(); i.src = url; await i.decode();
  const c = h('canvas', { width: 480, height: 270 }), k = Math.max(480 / i.width, 270 / i.height);
  c.getContext('2d').drawImage(i, (480 - i.width * k) / 2, (270 - i.height * k) / 2, i.width * k, i.height * k);
  const out = c.toDataURL('image/jpeg', .85); i.src = ''; c.width = 0;
  return out;
}
const keyOf = g => g.id + '@' + g.version;
let big = { key: '', url: '' }, turn = Promise.resolve();
function cover(g, small) {
  const { covers } = app.L, key = keyOf(g), got = covers.get(key);
  if (small && got === undefined) {
    covers.set(key, '');
    turn = turn.then(async () => { const u = await invoke('cover', { id: g.id }); if (u) covers.set(key, await shrink(u).catch(() => u)); draw(); }).catch(() => {});
  }
  if (!small && big.key !== key) {
    big = { key, url: '' };
    invoke('cover', { id: g.id }).then(u => { if (big.key === key) { big.url = u || ''; draw(); } }, () => {});
  }
  // 原图没到之前先用小图顶着
  const src = small ? got : big.url || got;
  return src ? h('img', { src, alt: '', draggable: 'false' }) : h('span', { class: 'nocover' }, tx(g.title));
}
const coverOf = g => app.L.covers.get(keyOf(g)) ? 1 : 0;
const artOf = g => big.key === keyOf(g) && big.url ? 2 : coverOf(g);

const safeColor = c => typeof c === 'string' && CSS.supports('color', c) && !/url|var/i.test(c) ? c : '#FFB52E';
function onDark(c) {
  const m = /^#([0-9a-f]{6})$/i.exec(c);
  if (!m) return false;
  const n = parseInt(m[1], 16);
  return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 < 135;
}
// 加入的人：圆点是他手柄的颜色，空位是虚线圈
export function people(players, seats) {
  const list = [...players], n = Math.max(seats, list.length);
  while (list.length < n) list.push(null);
  return h('ul', { class: 'people' + (n > 3 ? ' many' : ''), 'aria-label': t().players }, list.map(p => {
    if (!p) return h('li', { class: 'person free' }, h('i', { class: 'face', 'aria-hidden': 'true' }), h('span', null, t().seat));
    const c = safeColor(p.color), name = String(p.name || '');
    return h('li', { class: 'person' + (p.connected ? '' : ' away'), title: name },
      h('i', { class: 'face', 'aria-hidden': 'true', style: { background: c, color: onDark(c) ? '#fff' : '#2C1B35' } }, [...name][0] || ''),
      h('span', null, name), !p.connected && h('small', null, t().away));
  }));
}
export function qr() {
  const { pads } = app.S;
  return pads?.qr ? h('img', { class: 'qr', src: svgUrl(pads.qr), alt: 'QR ' + pads.url }) : h('div', { class: 'qr none' }, t().noPad);
}

function hero(g) {
  const { S } = app, here = S.pads.players.filter(p => p.connected).length, need = g.players.min - here;
  const foreign = g.languages?.length && !g.languages.includes(S.lang);
  return h('section', { class: 'hero' },
    h('h1', null, tx(g.title)),
    h('p', { class: 'summary' }, tx(g.summary)),
    h('p', { class: 'facts' }, h('span', null, t().people(g.players.min, g.players.max)), foreign && t().onlyLang && h('span', null, t().onlyLang)),
    g.active && h('div', { class: 'using' }, h('p', null, h('b', null, icon('yes'), t().using), h('span', null, tx(g.active.request))), button(t().restore, 'restore', () => call('mod_restore', { game: g.id }), 'small')),
    h('div', { class: 'go' }, button(t().start, 'start', () => call('launch', { id: g.id }), 'primary big'), g.notes && button(t().notesTitle, 'notes', () => setPanel('notes'), 'big')),
    need > 0 && h('p', { class: 'fine' }, t().need(need)));
}

export function drawLibrary(el) {
  const { S } = app, g = current(), msg = message(), seats = Math.min(8, Math.max(2, g?.players.max || 2));
  const install = () => call('install_pack');
  mount(el, [
    ['top', S.lang, () => h('header', { class: 'top', 'data-tauri-drag-region': 'deep' }, h('img', { src: 'logo.svg', alt: '' }), h('p', null, t().brand),
      square('full', 'full', t().full, () => call('toggle_fullscreen')), square('gear', 'tab-settings', t().settings, () => setPanel(app.S.panel === 'settings' ? null : 'settings')))],
    g ? ['hero', [g, S.lang, S.pads.players.filter(p => p.connected).length], () => hero(g)]
      : ['none', S.lang, () => h('section', { class: 'hero' }, h('h1', null, t().emptyTitle), h('p', { class: 'summary' }, t().emptyBody), h('div', { class: 'go' }, button(t().install, 'install', install, 'primary big')), h('p', { class: 'fine' }, t().installHint))],
    ['art', g ? [g.id, g.version, g.title, artOf(g)] : 0, () => h('div', { class: 'art' + (app.L.shown && app.L.shown !== g?.id ? ' swap' : ''), 'data-tauri-drag-region': 'deep' }, g ? cover(g) : h('img', { class: 'mark', src: 'logo.svg', alt: '' }))],
    ['dock', 0, () => h('section', { class: 'dock' })],
    msg && !S.panel && ['msg', [msg, S.lang], () => noticeBox(msg)],
  ]);
  mount(el.querySelector('.dock'), [
    ['row', [S.lang, S.games.map(x => [x.id, x.version, x.title, coverOf(x)])], () => h('div', { class: 'row', role: 'group', 'aria-label': t().shelf },
      S.games.map(x => h('button', { type: 'button', class: 'tile', k: 'game-' + x.id, 'data-game': x.id, title: tx(x.title),
        on: () => { selectGame(x.id); el.querySelector('[data-k=start]')?.focus(); } }, h('span', { class: 'pic' }, cover(x, true)), h('span', { class: 'name' }, tx(x.title)))),
      g && h('button', { type: 'button', class: 'tile add', k: 'install', title: t().installHint, on: install }, h('span', { class: 'pic' }, icon('plus')), h('span', { class: 'name' }, t().install)))],
    ['join', [S.lang, S.pads, seats], () => h('section', { class: 'join' },
      S.pads?.qr ? h('button', { type: 'button', class: 'qrbtn', k: 'tab-phone', 'aria-label': t().bigQr, title: t().bigQr, on: () => setPanel(app.S.panel === 'phone' ? null : 'phone') }, qr()) : qr(),
      h('div', null, h('h3', null, t().join), h('p', { class: 'fine' }, t().joinShort), h('b', { class: 'url' }, S.pads.url.replace(/^http:\/\/|\/$/g, '')), people(S.pads.players, seats)))],
  ]);
  app.L.shown = g?.id;
  for (const b of el.querySelectorAll('[data-game]')) b.setAttribute('aria-pressed', String(b.dataset.game === g?.id));
}
