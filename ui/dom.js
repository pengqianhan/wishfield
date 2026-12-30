// 小工具：建元素、按键复用区域、图标。外来文字一律走 textContent。
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'on') el.addEventListener('click', v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k === 'k') el.dataset.k = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter(x => x != null && x !== false && x !== ''));
  return el;
}

// items: [key, 依赖, 构建函数]。依赖没变就保留原节点，这样打字和输入法不会被快照打断。
export function mount(parent, items) {
  const old = parent._regions || new Map(), next = new Map();
  const act = document.activeElement;
  const fk = act && act !== parent && parent.contains(act) ? act.dataset.k : null;
  for (const it of items) {
    if (!it) continue;
    const [key, dep, build] = it, sig = JSON.stringify(dep), o = old.get(key);
    next.set(key, o && o.sig === sig ? o : { sig, node: build() });
  }
  const keep = new Set([...next.values()].map(x => x.node));
  for (const { node } of old.values()) if (!keep.has(node)) node.remove();
  let cur = parent.firstChild;
  for (const { node } of next.values()) {
    if (node === cur) cur = cur.nextSibling;
    else parent.insertBefore(node, cur);
  }
  parent._regions = next;
  if (fk && !parent.contains(document.activeElement))
    parent.querySelector(`[data-k="${CSS.escape(fk)}"]`)?.focus({ preventScroll: true });
  return parent;
}

const PATHS = {
  back: 'M15 5l-7 7 7 7',
  phone: 'M8 3h8a1 1 0 011 1v16a1 1 0 01-1 1H8a1 1 0 01-1-1V4a1 1 0 011-1zM11 18h2',
  ask: 'M4 5h16v11h-9l-4 4v-4H4zM9.500 9a2.500 2 0 115 0c0 1.300-2.500 1.300-2.500 2.600M12 13.500v.100',
  fix: 'M14.500 5.500a4 4 0 014.900-.900l-2.700 2.700 2 2 2.700-2.700a4 4 0 01-5.400 5L9 18.500a2.100 2.100 0 01-3-3l6.900-7a4 4 0 011.600-3z',
  notes: 'M5 4h10a3 3 0 013 3v13H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h10M9 8h5',
  full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  close: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  yes: 'M5 13l4.500 4.500L19 7',
  next: 'M9 5l7 7-7 7',
  alert: 'M12 8v5M12 16.500v.100M12 3a9 9 0 100 18 9 9 0 000-18z',
  gear: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5zM8 14.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5z',
};
export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'icon');
  s.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', PATHS[name]);
  s.append(p);
  return s;
}

export const spin = () => h('i', { class: 'spin', 'aria-hidden': 'true' });
export const svgUrl = svg => 'data:image/svg+xml,' + encodeURIComponent(svg);
