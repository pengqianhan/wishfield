// 课堂笔记的翻页界面。平台面板和手机页共用：编译时这份代码会原样放进 sdk/pad.html。
// 文字一律走 textContent；配图是游戏包里的 SVG，只当图片显示，里面的脚本不会运行。
export function noteBook(book, words, start = 0, onTurn = () => {}) {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const root = el('div', 'nb'), pick = el('select', 'nb-pick'), src = el('p', 'nb-src'), title = el('h3', 'nb-title'), tabs = el('div', 'nb-tabs'), main = el('div', 'nb-main'), foot = el('div', 'nb-foot');
  const btn = (text, fn, cls = '') => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const all = book.chapters.flatMap((c, i) => c.pages.map((p, k) => [i, k]));
  let at = Math.max(0, all.findIndex(([i]) => i === start));
  book.chapters.forEach((c, i) => { const o = el('option', '', c.name); o.value = i; pick.append(o); });
  pick.setAttribute('aria-label', words.pick);
  pick.addEventListener('change', () => go(all.findIndex(([i]) => i === +pick.value)));
  const prev = btn(words.prev, () => go(at - 1), 'nb-btn'), next = btn(words.next, () => go(at + 1), 'nb-btn');
  foot.append(prev, next);
  function part(p) {
    const box = el('div', 'nb-part');
    if (p.h) box.append(el('h4', '', p.h));
    if (p.p) box.append(el('p', '', p.p));
    if (p.url) { const a = el(words.links ? 'a' : 'span', 'nb-url', p.url); if (words.links) { a.href = p.url; a.target = '_blank'; a.rel = 'noreferrer'; } box.append(a); }
    if (p.formula) box.append(el('div', 'nb-formula', p.formula));
    if (p.fig) {
      const f = el('div', 'nb-fig'), img = el('img'), [, w] = /viewBox="0 0 (\d+)/.exec(p.fig) ?? [];
      img.src = 'data:image/svg+xml,' + encodeURIComponent(p.fig); img.alt = /aria-label="([^"]*)"/.exec(p.fig)?.[1] ?? '';
      if (w > 600) { f.classList.add('nb-wide'); f.tabIndex = 0; } // 宽图在小屏幕上可以左右滑
      f.append(img); box.append(f);
    }
    return box;
  }
  function go(to) {
    if (!all[to]) return;
    at = to;
    const [i, k] = all[at], c = book.chapters[i], hide = c.pages[k].parts.filter((p) => p.hidden);
    pick.value = i; src.textContent = c.source; title.textContent = c.title;
    tabs.replaceChildren(...c.pages.map((p, n) => { const b = btn(p.tag, () => go(at - k + n)); b.setAttribute('aria-pressed', String(n === k)); return b; }));
    main.replaceChildren(...c.pages[k].parts.filter((p) => !p.hidden).map(part));
    if (hide.length) { const b = btn(words.show, () => b.replaceWith(...hide.map(part)), 'nb-btn nb-show'); main.append(b); }
    prev.disabled = !all[at - 1]; next.disabled = !all[at + 1];
    root.scrollTop = 0; root.parentElement?.scrollTo?.(0, 0);
    onTurn(i, k);
  }
  root.append(pick, title, src, tabs, main, foot);
  go(at);
  return Object.assign(root, { open: (i) => go(all.findIndex(([n]) => n === i)) });
}
