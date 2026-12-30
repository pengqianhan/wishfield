// 《深夜工坊》UI 模块：标题页、HUD、能力准星、Boss 血条、对话字幕、章节卡、结算工单

const SVG_NS = 'http://www.w3.org/2000/svg';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  return node;
}

function addRivets(parent) {
  for (const pos of ['tl', 'tr', 'bl', 'br']) {
    parent.appendChild(el('span', `nw-rivet nw-rivet-${pos}`));
  }
}

function sanitizeColor(color, fallback) {
  if (typeof color !== 'string') return fallback;
  const trimmed = color.trim();
  if (!trimmed || trimmed.length > 32 || /[;{}()<>]/.test(trimmed)) return fallback;
  return trimmed;
}

function injectCss() {
  if (document.querySelector('link[data-nw-ui]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.dataset.nwUi = '1';
  link.href = new URL('../ui.css', import.meta.url).href;
  document.head.appendChild(link);
}

function formatTime(val) {
  if (typeof val === 'string') return val;
  const total = Math.max(0, Math.round(Number(val) || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function formatChapterIndex(index) {
  if (typeof index === 'string') return index;
  const n = Number(index);
  if (n === 0) return '序 章';
  const cn = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
  if (Number.isInteger(n) && n >= 1 && n <= 10) return `第 ${cn[n]} 章`;
  return `第 ${index ?? ''} 章`;
}

// ===== 内联 SVG 工坊图形 =====

function createFeltHeart() {
  const svg = svgEl('svg', { viewBox: '0 0 44 40', class: 'nw-heart' });
  const left = svgEl('g', { class: 'nw-heart-half-l' });
  left.appendChild(svgEl('path', {
    d: 'M22 36 C12 29 4 21 4 13 C4 7.5 8.5 3.5 14 3.5 C17.8 3.5 20.5 5.6 22 8.5 L21 15 L23 21 L21.2 28 Z',
    fill: '#e06b35',
    stroke: '#3a1d0d',
    'stroke-width': '2',
    'stroke-linejoin': 'round',
  }));
  left.appendChild(svgEl('path', {
    d: 'M20 9.5 C18.5 6.8 16 5.6 13.8 5.6 C9.6 5.6 6.4 8.7 6.4 13 C6.4 19.3 12.6 26.2 20.5 32.5',
    fill: 'none',
    stroke: '#f6dfbd',
    'stroke-width': '1.6',
    'stroke-dasharray': '2.6 2.2',
    'stroke-linecap': 'round',
  }));
  left.appendChild(svgEl('path', {
    d: 'M11 11 L15 15 M15 11 L11 15',
    stroke: '#f6dfbd',
    'stroke-width': '1.6',
    'stroke-linecap': 'round',
  }));

  const right = svgEl('g', { class: 'nw-heart-half-r' });
  right.appendChild(svgEl('path', {
    d: 'M22 36 L21.2 28 L23 21 L21 15 L22 8.5 C23.5 5.6 26.2 3.5 30 3.5 C35.5 3.5 40 7.5 40 13 C40 21 32 29 22 36 Z',
    fill: '#cc5826',
    stroke: '#3a1d0d',
    'stroke-width': '2',
    'stroke-linejoin': 'round',
  }));
  right.appendChild(svgEl('path', {
    d: 'M23.5 32.5 C31.4 26.2 37.6 19.3 37.6 13 C37.6 8.7 34.4 5.6 30.2 5.6 C28 5.6 25.5 6.8 24 9.5',
    fill: 'none',
    stroke: '#f6dfbd',
    'stroke-width': '1.6',
    'stroke-dasharray': '2.6 2.2',
    'stroke-linecap': 'round',
  }));

  // 完好时盖住中间的裂缝，掉血才露出来
  const whole = svgEl('g', { class: 'nw-heart-whole' });
  whole.append(
    svgEl('path', { d: 'M22 36 C12 29 4 21 4 13 C4 7.5 8.5 3.5 14 3.5 C17.8 3.5 20.5 5.6 22 8.5 C23.5 5.6 26.2 3.5 30 3.5 C35.5 3.5 40 7.5 40 13 C40 21 32 29 22 36 Z', fill: '#dd6630', stroke: '#3a1d0d', 'stroke-width': '2', 'stroke-linejoin': 'round' }),
    svgEl('path', { d: 'M22 32.6 C13 26 6.6 19.3 6.6 13 C6.6 8.8 9.8 5.8 14 5.8 C17.6 5.8 20.2 8 22 11.6 C23.8 8 26.4 5.8 30 5.8 C34.2 5.8 37.4 8.8 37.4 13 C37.4 19.3 31 26 22 32.6 Z', fill: 'none', stroke: '#f6dfbd', 'stroke-width': '1.6', 'stroke-dasharray': '2.6 2.2', 'stroke-linecap': 'round' }),
  );
  svg.append(left, right, whole);
  return svg;
}

function createIronHeart() {
  const svg = svgEl('svg', { viewBox: '0 0 44 40', class: 'nw-heart' });
  const left = svgEl('g', { class: 'nw-heart-half-l' });
  left.appendChild(svgEl('path', {
    d: 'M22 36 L11 27 L4 18 L5 9 L12 4 L19 5 L22 9 L21 16 L23 22 L21.2 29 Z',
    fill: '#459a90',
    stroke: '#162725',
    'stroke-width': '2',
    'stroke-linejoin': 'round',
  }));
  left.appendChild(svgEl('circle', { cx: '11.5', cy: '9.5', r: '1.7', fill: '#e0bc73', stroke: '#2c1e0c', 'stroke-width': '0.9' }));
  left.appendChild(svgEl('circle', { cx: '9.5', cy: '18.5', r: '1.7', fill: '#e0bc73', stroke: '#2c1e0c', 'stroke-width': '0.9' }));

  const right = svgEl('g', { class: 'nw-heart-half-r' });
  right.appendChild(svgEl('path', {
    d: 'M22 36 L21.2 29 L23 22 L21 16 L22 9 L25 5 L32 4 L39 9 L40 18 L33 27 Z',
    fill: '#347b73',
    stroke: '#162725',
    'stroke-width': '2',
    'stroke-linejoin': 'round',
  }));
  right.appendChild(svgEl('circle', { cx: '32.5', cy: '9.5', r: '1.7', fill: '#e0bc73', stroke: '#2c1e0c', 'stroke-width': '0.9' }));
  right.appendChild(svgEl('circle', { cx: '34.5', cy: '18.5', r: '1.7', fill: '#e0bc73', stroke: '#2c1e0c', 'stroke-width': '0.9' }));

  const whole = svgEl('g', { class: 'nw-heart-whole' });
  whole.append(svgEl('path', { d: 'M22 36 L11 27 L4 18 L5 9 L12 4 L19 5 L22 9 L25 5 L32 4 L39 9 L40 18 L33 27 Z', fill: '#3f8d84', stroke: '#162725', 'stroke-width': '2', 'stroke-linejoin': 'round' }));
  for (const [cx, cy] of [[11.5, 9.5], [9.5, 18.5], [32.5, 9.5], [34.5, 18.5], [22, 29]]) {
    whole.append(svgEl('circle', { cx: String(cx), cy: String(cy), r: '1.7', fill: '#e0bc73', stroke: '#2c1e0c', 'stroke-width': '0.9' }));
  }
  svg.append(left, right, whole);
  return svg;
}

function createButtonIcon() {
  const svg = svgEl('svg', { viewBox: '0 0 36 36', class: 'nw-btn-icon' });
  svg.appendChild(svgEl('circle', { cx: '18', cy: '18', r: '15', fill: '#c8713d', stroke: '#4d2610', 'stroke-width': '2' }));
  svg.appendChild(svgEl('circle', { cx: '18', cy: '18', r: '11', fill: '#de8b52', stroke: '#8c4920', 'stroke-width': '1.4' }));
  for (const [cx, cy] of [[14.5, 14.5], [21.5, 14.5], [14.5, 21.5], [21.5, 21.5]]) {
    svg.appendChild(svgEl('circle', { cx, cy, r: '1.8', fill: '#3b1d0b' }));
  }
  svg.appendChild(svgEl('path', {
    d: 'M14.5 14.5 L21.5 21.5 M21.5 14.5 L14.5 21.5',
    stroke: '#f5e1b8',
    'stroke-width': '1.9',
    'stroke-linecap': 'round',
  }));
  return svg;
}

function createNeedleReticleSvg() {
  const svg = svgEl('svg', { viewBox: '0 0 80 80', class: 'nw-reticle-svg' });
  svg.appendChild(svgEl('circle', {
    cx: '40', cy: '40', r: '27',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '3.2',
    'stroke-dasharray': '7 5',
    'stroke-linecap': 'round',
  }));
  svg.appendChild(svgEl('circle', {
    cx: '40', cy: '40', r: '18',
    fill: 'none',
    stroke: '#f8ebd0',
    'stroke-width': '1.4',
    opacity: '0.75',
  }));
  svg.appendChild(svgEl('path', {
    d: 'M40 6 L40 16 M40 64 L40 74 M6 40 L16 40 M64 40 L74 40',
    stroke: 'currentColor',
    'stroke-width': '2.6',
    'stroke-linecap': 'round',
  }));
  svg.appendChild(svgEl('ellipse', {
    cx: '40', cy: '40', rx: '3.5', ry: '6',
    fill: 'none',
    stroke: '#f8ebd0',
    'stroke-width': '2',
  }));
  return svg;
}

function createMagnetReticleSvg() {
  const svg = svgEl('svg', { viewBox: '0 0 80 80', class: 'nw-reticle-svg' });
  svg.appendChild(svgEl('path', {
    d: 'M24 18 A26 26 0 0 0 24 62',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '4.5',
    'stroke-linecap': 'round',
  }));
  svg.appendChild(svgEl('path', {
    d: 'M56 18 A26 26 0 0 1 56 62',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '4.5',
    'stroke-linecap': 'round',
  }));
  for (const [x, y] of [[22, 16], [22, 64], [58, 16], [58, 64]]) {
    svg.appendChild(svgEl('circle', { cx: x, cy: y, r: '3.5', fill: '#d64c37', stroke: '#f8ebd0', 'stroke-width': '1.4' }));
  }
  svg.appendChild(svgEl('circle', {
    cx: '40', cy: '40', r: '4.2',
    fill: '#f8ebd0',
  }));
  svg.appendChild(svgEl('path', {
    d: 'M30 40 L34 40 M46 40 L50 40',
    stroke: '#f8ebd0',
    'stroke-width': '2.2',
    'stroke-linecap': 'round',
  }));
  return svg;
}

function createGearSvg() {
  const svg = svgEl('svg', { viewBox: '0 0 40 40', class: 'nw-loading-gear' });
  const teeth = 8;
  const rOuter = 17.5;
  const rInner = 13.2;
  const cx = 20;
  const cy = 20;
  let d = '';
  for (let i = 0; i < teeth; i++) {
    const step = (Math.PI * 2) / teeth;
    const a0 = i * step;
    const a1 = a0 + step * 0.22;
    const a2 = a0 + step * 0.48;
    const a3 = a0 + step * 0.72;
    const pt = (r, a) => `${(cx + Math.cos(a) * r).toFixed(2)} ${(cy + Math.sin(a) * r).toFixed(2)}`;
    d += (i === 0 ? `M${pt(rInner, a0)}` : `L${pt(rInner, a0)}`);
    d += ` L${pt(rOuter, a1)} L${pt(rOuter, a2)} L${pt(rInner, a3)}`;
  }
  d += ' Z';
  svg.appendChild(svgEl('path', {
    d,
    fill: '#cfa557',
    stroke: '#4e3310',
    'stroke-width': '1.6',
    'stroke-linejoin': 'round',
  }));
  svg.appendChild(svgEl('circle', { cx: '20', cy: '20', r: '6.2', fill: '#23160f', stroke: '#4e3310', 'stroke-width': '1.8' }));
  return svg;
}

function createPortraitSvg(who) {
  const svg = svgEl('svg', { viewBox: '0 0 96 96', class: 'nw-portrait-svg' });

  if (who === 'bubu') {
    // 毛毡小狐狸布布：尖耳、缝衣针、纽扣眼、缝线嘴
    svg.appendChild(svgEl('rect', { x: '2', y: '2', width: '92', height: '92', rx: '6', fill: '#2e1d14' }));
    // 缝衣针斜插在耳后
    svg.appendChild(svgEl('path', { d: 'M64 10 L82 32', stroke: '#d8dde2', 'stroke-width': '3', 'stroke-linecap': 'round' }));
    svg.appendChild(svgEl('ellipse', { cx: '65', cy: '11', rx: '2.2', ry: '4', transform: 'rotate(-38 65 11)', fill: 'none', stroke: '#f2dda8', 'stroke-width': '1.5' }));
    // 耳朵
    svg.appendChild(svgEl('path', { d: 'M18 42 L14 14 L38 28 Z', fill: '#d9632c', stroke: '#23130a', 'stroke-width': '2.6', 'stroke-linejoin': 'round' }));
    svg.appendChild(svgEl('path', { d: 'M20 36 L18 20 L33 29 Z', fill: '#ebbfa0' }));
    svg.appendChild(svgEl('path', { d: 'M78 42 L82 14 L58 28 Z', fill: '#d9632c', stroke: '#23130a', 'stroke-width': '2.6', 'stroke-linejoin': 'round' }));
    svg.appendChild(svgEl('path', { d: 'M76 36 L78 20 L63 29 Z', fill: '#ebbfa0' }));
    // 狐狸脸
    svg.appendChild(svgEl('path', {
      d: 'M16 44 C16 27 32 24 48 24 C64 24 80 27 80 44 C82 62 66 80 48 83 C30 80 14 62 16 44 Z',
      fill: '#e36f37',
      stroke: '#23130a',
      'stroke-width': '2.8',
    }));
    // 浅色颊毛
    svg.appendChild(svgEl('path', {
      d: 'M18 54 C26 52 36 58 48 81 C60 58 70 52 78 54 C76 68 62 80 48 82 C34 80 20 68 18 54 Z',
      fill: '#f1dec0',
    }));
    // 额头中心缝线
    svg.appendChild(svgEl('path', {
      d: 'M48 26 L48 56',
      stroke: '#f7ead0',
      'stroke-width': '1.8',
      'stroke-dasharray': '3.5 3',
      'stroke-linecap': 'round',
    }));
    // 纽扣眼睛
    const eyes = svgEl('g', { class: 'nw-eye' });
    eyes.appendChild(svgEl('circle', { cx: '34', cy: '47', r: '7.5', fill: '#281810', stroke: '#f4dfbc', 'stroke-width': '1.6' }));
    eyes.appendChild(svgEl('path', { d: 'M31.5 44.5 L36.5 49.5 M36.5 44.5 L31.5 49.5', stroke: '#f4dfbc', 'stroke-width': '1.7', 'stroke-linecap': 'round' }));
    eyes.appendChild(svgEl('circle', { cx: '62', cy: '47', r: '7.5', fill: '#c89b4b', stroke: '#281810', 'stroke-width': '1.8' }));
    eyes.appendChild(svgEl('path', { d: 'M59.5 44.5 L64.5 49.5 M64.5 44.5 L59.5 49.5', stroke: '#281810', 'stroke-width': '1.7', 'stroke-linecap': 'round' }));
    svg.appendChild(eyes);
    // 鼻子
    svg.appendChild(svgEl('ellipse', { cx: '48', cy: '61', rx: '5.5', ry: '4', fill: '#25150c' }));
    // 嘴（说话动画）
    const mouth = svgEl('g', { class: 'nw-mouth' });
    mouth.appendChild(svgEl('path', {
      d: 'M40 70 Q48 76 56 70',
      fill: 'none',
      stroke: '#25150c',
      'stroke-width': '2.6',
      'stroke-linecap': 'round',
    }));
    svg.appendChild(mouth);
    return svg;
  }

  if (who === 'tietie') {
    // 发条铁皮机器人铁铁：青绿铁皮壳、铆钉、发光表盘眼、发条钥匙
    svg.appendChild(svgEl('rect', { x: '2', y: '2', width: '92', height: '92', rx: '6', fill: '#1a2725' }));
    // 顶部发条钥匙
    svg.appendChild(svgEl('rect', { x: '45', y: '14', width: '6', height: '10', fill: '#c89c49', stroke: '#23160c', 'stroke-width': '1.8' }));
    svg.appendChild(svgEl('circle', { cx: '39', cy: '11', r: '5.5', fill: 'none', stroke: '#e2bd70', 'stroke-width': '3.2' }));
    svg.appendChild(svgEl('circle', { cx: '57', cy: '11', r: '5.5', fill: 'none', stroke: '#e2bd70', 'stroke-width': '3.2' }));
    // 铁皮头部
    svg.appendChild(svgEl('rect', {
      x: '18', y: '23', width: '60', height: '58', rx: '12',
      fill: '#3c8d84',
      stroke: '#142321',
      'stroke-width': '2.8',
    }));
    // 斑驳补丁与铆钉
    svg.appendChild(svgEl('rect', { x: '22', y: '27', width: '52', height: '10', rx: '4', fill: '#4ca69c', opacity: '0.45' }));
    for (const [cx, cy] of [[24, 29], [72, 29], [24, 75], [72, 75]]) {
      svg.appendChild(svgEl('circle', { cx, cy, r: '2.2', fill: '#e0bc73', stroke: '#261a0a', 'stroke-width': '1' }));
    }
    // 琥珀玻璃仪表眼
    const eyes = svgEl('g', { class: 'nw-eye' });
    eyes.appendChild(svgEl('circle', { cx: '35', cy: '47', r: '8.5', fill: '#192221', stroke: '#d6ae60', 'stroke-width': '2.2' }));
    eyes.appendChild(svgEl('circle', { cx: '35', cy: '47', r: '5.2', fill: '#f3be59' }));
    eyes.appendChild(svgEl('circle', { cx: '33.5', cy: '45.5', r: '1.6', fill: '#fff7dd' }));
    eyes.appendChild(svgEl('circle', { cx: '61', cy: '47', r: '8.5', fill: '#192221', stroke: '#d6ae60', 'stroke-width': '2.2' }));
    eyes.appendChild(svgEl('circle', { cx: '61', cy: '47', r: '5.2', fill: '#f3be59' }));
    eyes.appendChild(svgEl('circle', { cx: '59.5', cy: '45.5', r: '1.6', fill: '#fff7dd' }));
    svg.appendChild(eyes);
    // 铰链金属嘴格栅
    const mouth = svgEl('g', { class: 'nw-mouth' });
    mouth.appendChild(svgEl('rect', { x: '31', y: '63', width: '34', height: '10', rx: '3', fill: '#1c2a28', stroke: '#b89146', 'stroke-width': '1.8' }));
    for (const x of [39, 48, 57]) {
      mouth.appendChild(svgEl('line', { x1: x, y1: '64', x2: x, y2: '72', stroke: '#b89146', 'stroke-width': '1.5' }));
    }
    svg.appendChild(mouth);
    return svg;
  }

  // 老座钟滴答爷爷 (clock)
  svg.appendChild(svgEl('rect', { x: '2', y: '2', width: '92', height: '92', rx: '6', fill: '#1f130c' }));
  // 钟顶木雕
  svg.appendChild(svgEl('path', {
    d: 'M18 82 L18 36 C18 16 32 10 48 10 C64 10 78 16 78 36 L78 82 Z',
    fill: '#4c2e1c',
    stroke: '#1b0f08',
    'stroke-width': '2.8',
  }));
  // 铜顶珠
  svg.appendChild(svgEl('circle', { cx: '48', cy: '10', r: '4.5', fill: '#d8b060', stroke: '#3d280c', 'stroke-width': '1.6' }));
  // 米白表盘
  svg.appendChild(svgEl('circle', { cx: '48', cy: '47', r: '24', fill: '#f2e3c2', stroke: '#b5883c', 'stroke-width': '3' }));
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    svg.appendChild(svgEl('line', {
      x1: (48 + Math.cos(a) * 19).toFixed(1),
      y1: (47 + Math.sin(a) * 19).toFixed(1),
      x2: (48 + Math.cos(a) * 22).toFixed(1),
      y2: (47 + Math.sin(a) * 22).toFixed(1),
      stroke: '#3a2414',
      'stroke-width': i % 3 === 0 ? '2.2' : '1.2',
    }));
  }
  // 眼镜与严厉眉眼
  const eyes = svgEl('g', { class: 'nw-eye' });
  eyes.appendChild(svgEl('circle', { cx: '39', cy: '42', r: '5.5', fill: 'rgba(255,250,235,0.45)', stroke: '#8c6122', 'stroke-width': '1.8' }));
  eyes.appendChild(svgEl('circle', { cx: '57', cy: '42', r: '5.5', fill: 'rgba(255,250,235,0.45)', stroke: '#8c6122', 'stroke-width': '1.8' }));
  eyes.appendChild(svgEl('line', { x1: '44.5', y1: '42', x2: '51.5', y2: '42', stroke: '#8c6122', 'stroke-width': '1.6' }));
  eyes.appendChild(svgEl('circle', { cx: '39', cy: '42.5', r: '1.8', fill: '#24160d' }));
  eyes.appendChild(svgEl('circle', { cx: '57', cy: '42.5', r: '1.8', fill: '#24160d' }));
  eyes.appendChild(svgEl('path', { d: 'M33 35 L44 37 M63 35 L52 37', stroke: '#2b1a0f', 'stroke-width': '2.2', 'stroke-linecap': 'round' }));
  svg.appendChild(eyes);
  // 指针八字胡 + 嘴巴
  const mouth = svgEl('g', { class: 'nw-mouth' });
  mouth.appendChild(svgEl('path', {
    d: 'M48 49 L35 55 M48 49 L61 55',
    stroke: '#2b1a0f',
    'stroke-width': '3',
    'stroke-linecap': 'round',
  }));
  mouth.appendChild(svgEl('ellipse', { cx: '48', cy: '59', rx: '4.5', ry: '2.5', fill: '#2b1a0f' }));
  svg.appendChild(mouth);
  // 钟摆小圆片
  svg.appendChild(svgEl('circle', { cx: '48', cy: '78', r: '4.2', fill: '#cfa24e', stroke: '#2d1c08', 'stroke-width': '1.5' }));
  return svg;
}

// ===== 主入口 createUI(root) =====

export function createUI(root = document.body) {
  injectCss();

  const host = root || document.body;
  const container = el('div', 'nw-ui-root');
  host.appendChild(container);

  const unlockCallbacks = new Set();
  let titleUnlockCb = null;

  // ---------- 1. 标题页 ----------
  const titleEl = el('section', 'nw-title');
  titleEl.setAttribute('aria-hidden', 'true');

  const titleHeader = el('div', 'nw-title-header');
  titleHeader.appendChild(el('div', 'nw-title-kicker', '老修理匠的深夜奇遇'));
  titleHeader.appendChild(el('h1', 'nw-title-main', '深夜工坊'));
  titleHeader.appendChild(el('div', 'nw-title-rule'));
  titleHeader.appendChild(el('p', 'nw-title-sub', '天亮之前，一起把八音盒重新上弦'));

  const chapterPick = el('div', 'nw-title-chapter nw-hidden');
  titleHeader.appendChild(chapterPick);

  const titleFooter = el('div', 'nw-title-footer');

  function makePlayerPlaque(roleTitle, defaultColor) {
    const card = el('div', 'nw-title-plaque');
    card.style.setProperty('--p-color', defaultColor);
    addRivets(card);
    const top = el('div', 'nw-plaque-top');
    const role = el('div', 'nw-plaque-role');
    const dot = el('span', 'nw-plaque-dot');
    role.append(dot, el('span', null, roleTitle));
    top.appendChild(role);
    const nameEl = el('div', 'nw-plaque-name', '等待接入');
    const statusEl = el('div', 'nw-plaque-status', '未加入');
    card.append(top, nameEl, statusEl);
    return { card, nameEl, statusEl };
  }

  const plaque0 = makePlayerPlaque('玩家一 · 布布', '#e06d36');
  const plaque1 = makePlayerPlaque('玩家二 · 铁铁', '#3c8d84');

  const titleCenter = el('div', 'nw-title-center');
  const qrCard = el('div', 'nw-paper-tag nw-qr-card');
  qrCard.appendChild(el('span', 'nw-tape'));
  const qrFrame = el('div', 'nw-qr-frame');
  const qrImg = el('img', 'nw-qr-img');
  qrImg.alt = '手机扫码加入';
  qrImg.classList.add('nw-hidden');
  const qrWait = el('span', 'nw-qr-wait', '等待地址');
  qrFrame.append(qrImg, qrWait);

  const qrMeta = el('div', 'nw-qr-meta');
  qrMeta.appendChild(el('div', 'nw-qr-label', '手机扫码当手柄'));
  const qrUrlEl = el('div', 'nw-qr-url', '准备中…');
  qrMeta.appendChild(qrUrlEl);
  qrCard.append(qrFrame, qrMeta);

  const unlockBtn = el('button', 'nw-unlock-btn', '打开声音和全屏');
  unlockBtn.type = 'button';
  unlockBtn.dataset.action = 'unlock';

  function syncFullscreenButton() {
    const isFs = Boolean(document.fullscreenElement);
    unlockBtn.classList.toggle('is-active', isFs);
    if (isFs) {
      unlockBtn.textContent = '声音已开 · 退出全屏';
    } else if (unlockBtn.dataset.unlocked === '1') {
      unlockBtn.textContent = '声音已开 · 进入全屏';
    } else {
      unlockBtn.textContent = '打开声音和全屏';
    }
  }

  unlockBtn.addEventListener('click', () => {
    unlockBtn.dataset.unlocked = '1';
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    } else {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
    syncFullscreenButton();
    if (typeof titleUnlockCb === 'function') titleUnlockCb();
    for (const fn of unlockCallbacks) fn();
    host.dispatchEvent(new CustomEvent('unlock', { bubbles: true }));
    host.dispatchEvent(new CustomEvent('ui-unlock', { bubbles: true }));
  });
  document.addEventListener('fullscreenchange', syncFullscreenButton);

  titleCenter.append(qrCard, unlockBtn);
  titleFooter.append(plaque0.card, titleCenter, plaque1.card);
  titleEl.append(titleHeader, titleFooter);
  container.appendChild(titleEl);

  // ---------- 2. HUD ----------
  const hudEl = el('section', 'nw-hud');
  hudEl.setAttribute('aria-hidden', 'true');

  function makeHudPlayer(idx, fallbackName, fallbackColor, heartFactory) {
    const box = el('div', `nw-hud-player nw-hud-p${idx}`);
    box.style.setProperty('--p-color', fallbackColor);
    const nameEl = el('div', 'nw-hud-pname', fallbackName);
    const heartsWrap = el('div', 'nw-hearts');
    const hearts = [heartFactory(), heartFactory(), heartFactory()];
    for (const h of hearts) {
      h.addEventListener('animationend', () => {
        h.classList.remove('is-cracking', 'is-healing');
      });
      heartsWrap.appendChild(h);
    }
    box.append(nameEl, heartsWrap);

    const promptEl = el('div', `nw-paper-tag nw-hud-prompt nw-hud-prompt-${idx}`);
    const downedEl = el('div', `nw-downed nw-downed-${idx}`);
    const downedCard = el('div', 'nw-walnut-board nw-downed-card');
    addRivets(downedCard);
    const downedTitle = el('div', 'nw-downed-title', idx === 0 ? '线头散了，正在缝合' : '发条松了，正在上弦');
    const downedTimer = el('div', 'nw-downed-timer', '3s');
    downedCard.append(downedTitle, downedTimer);
    downedEl.appendChild(downedCard);

    hudEl.append(box, promptEl, downedEl);
    return { box, nameEl, hearts, promptEl, downedEl, downedTimer };
  }

  const hudP0 = makeHudPlayer(0, '布布', '#e06d36', createFeltHeart);
  const hudP1 = makeHudPlayer(1, '铁铁', '#3c8d84', createIronHeart);

  const hudCenter = el('div', 'nw-hud-center');
  const buttonsBadge = el('div', 'nw-buttons-badge');
  const btnCountEl = el('span', 'nw-btn-count', '0');
  buttonsBadge.append(createButtonIcon(), btnCountEl);

  const objectiveEl = el('div', 'nw-paper-tag nw-objective-tag nw-hidden');
  objectiveEl.appendChild(el('span', 'nw-tape'));
  const objectiveText = el('span');
  objectiveEl.appendChild(objectiveText);

  hudCenter.append(buttonsBadge, objectiveEl);
  hudEl.appendChild(hudCenter);
  container.appendChild(hudEl);

  // ---------- 3. Reticles ----------
  const reticlesWrap = el('div', 'nw-reticles');
  function makeReticle(idx) {
    const wrap = el('div', `nw-reticle nw-reticle-${idx}`);
    const inner = el('div', 'nw-reticle-inner');
    const svg = idx === 0 ? createNeedleReticleSvg() : createMagnetReticleSvg();
    const labelEl = el('div', 'nw-reticle-label nw-hidden');
    inner.append(svg, labelEl);
    wrap.appendChild(inner);
    reticlesWrap.appendChild(wrap);
    return {
      wrap,
      labelEl,
      prev: { x: null, y: null, visible: false, label: '', active: false, color: '' },
    };
  }
  const reticles = [makeReticle(0), makeReticle(1)];
  container.appendChild(reticlesWrap);

  // ---------- 4. Boss 血条 ----------
  const bossEl = el('div', 'nw-boss');
  addRivets(bossEl);
  const bossHead = el('div', 'nw-boss-head');
  const bossNameEl = el('div', 'nw-boss-name');
  const bossPhaseEl = el('div', 'nw-boss-phase');
  bossHead.append(bossNameEl, bossPhaseEl);
  const bossTrack = el('div', 'nw-boss-track');
  const bossTrail = el('div', 'nw-boss-trail');
  const bossFill = el('div', 'nw-boss-fill');
  bossTrack.append(bossTrail, bossFill);
  bossEl.append(bossHead, bossTrack);
  container.appendChild(bossEl);

  // ---------- 5. 对话字幕 say ----------
  const sayEl = el('div', 'nw-walnut-board nw-say-wrap');
  addRivets(sayEl);
  const sayPortraitBox = el('div', 'nw-say-portrait');
  const portraits = {
    bubu: createPortraitSvg('bubu'),
    tietie: createPortraitSvg('tietie'),
    clock: createPortraitSvg('clock'),
  };
  for (const pSvg of Object.values(portraits)) {
    sayPortraitBox.appendChild(pSvg);
  }
  const sayBody = el('div', 'nw-say-body');
  const saySpeaker = el('div', 'nw-say-speaker');
  const sayText = el('p', 'nw-say-text');
  sayBody.append(saySpeaker, sayText);
  sayEl.append(sayPortraitBox, sayBody);
  container.appendChild(sayEl);

  // ---------- 6. 章节卡 ----------
  const chapterEl = el('div', 'nw-chapter');
  const chapterCardEl = el('div', 'nw-walnut-board nw-chapter-card');
  addRivets(chapterCardEl);
  const chapterIdxEl = el('div', 'nw-chapter-index');
  const chapterTitleEl = el('h2', 'nw-chapter-title');
  const chapterSubEl = el('p', 'nw-chapter-sub');
  chapterCardEl.append(chapterIdxEl, chapterTitleEl, el('div', 'nw-chapter-divider'), chapterSubEl);
  chapterEl.appendChild(chapterCardEl);
  container.appendChild(chapterEl);

  // ---------- 7. 结算工单 ----------
  const resultsEl = el('div', 'nw-results');
  const orderEl = el('div', 'nw-paper-tag nw-work-order');
  orderEl.append(el('span', 'nw-tape nw-tape-l'), el('span', 'nw-tape nw-tape-r'));

  const orderHead = el('div', 'nw-order-head');
  orderHead.append(el('h2', 'nw-order-title', '工坊修理工单'), el('span', 'nw-order-serial', '夜班完工验收'));

  const orderStats = el('div', 'nw-order-stats');
  const statTimeBox = el('div', 'nw-order-stat');
  const statTimeVal = el('span', 'nw-order-stat-val', '00:00');
  statTimeBox.append(el('span', 'nw-order-stat-label', '修理用时'), statTimeVal);

  const statBtnBox = el('div', 'nw-order-stat');
  const statBtnVal = el('span', 'nw-order-stat-val', '0 枚');
  statBtnBox.append(el('span', 'nw-order-stat-label', '铜纽扣'), statBtnVal);
  orderStats.append(statTimeBox, statBtnBox);

  const orderPlayers = el('div', 'nw-order-players');
  function makeOrderPlayer(name) {
    const box = el('div', 'nw-order-p');
    const head = el('div', 'nw-order-p-head');
    const nameEl = el('span', 'nw-order-p-name', name);
    const deathsEl = el('span', 'nw-order-p-deaths', '掉落 0 次');
    head.append(nameEl, deathsEl);
    const commentEl = el('p', 'nw-order-p-comment');
    box.append(head, commentEl);
    return { box, deathsEl, commentEl };
  }
  const orderP0 = makeOrderPlayer('布布');
  const orderP1 = makeOrderPlayer('铁铁');
  orderPlayers.append(orderP0.box, orderP1.box);

  const orderStamp = el('div', 'nw-stamp', '完工验收');
  const orderFoot = el('div', 'nw-order-foot');
  orderFoot.appendChild(el('div', 'nw-brass-plate nw-order-continue', '按「跳」继续'));

  orderEl.append(orderHead, orderStats, orderPlayers, orderStamp, orderFoot);
  resultsEl.appendChild(orderEl);
  container.appendChild(resultsEl);

  // ---------- 8. Toast / Pause / Loading / Fade ----------
  const toastEl = el('div', 'nw-paper-tag nw-toast');
  container.appendChild(toastEl);

  const pauseEl = el('div', 'nw-pause');
  const pauseBox = el('div', 'nw-walnut-board nw-pause-box');
  addRivets(pauseBox);
  const pauseSub = el('p', 'nw-pause-sub', '已暂停');
  pauseBox.append(el('h2', 'nw-pause-title', '工坊暂歇'), pauseSub);
  pauseEl.appendChild(pauseBox);
  container.appendChild(pauseEl);

  const loadingEl = el('div', 'nw-walnut-board nw-loading');
  addRivets(loadingEl);
  const loadingBody = el('div', 'nw-loading-body');
  const loadingText = el('div', 'nw-loading-text', '正在摆好工具…');
  const loadingTrack = el('div', 'nw-loading-track');
  const loadingBar = el('div', 'nw-loading-bar');
  loadingTrack.appendChild(loadingBar);
  loadingBody.append(loadingText, loadingTrack);
  loadingEl.append(createGearSvg(), loadingBody);
  container.appendChild(loadingEl);

  const fadeEl = el('div', 'nw-fade');
  container.appendChild(fadeEl);

  // ===== 状态管理 =====

  let titleToken = 0;
  let titleShown = false;

  const prevHud = {
    visible: false,
    split: null,
    buttons: null,
    objective: null,
    players: [
      { present: null, hp: null, name: null, color: null, prompt: null, dead: null, respawn: null },
      { present: null, hp: null, name: null, color: null, prompt: null, dead: null, respawn: null },
    ],
  };

  const prevBoss = {
    visible: false,
    name: null,
    hp: null,
    phase: null,
  };

  // say 队列状态
  const sayQueue = [];
  let sayPlaying = false;
  let sayToken = 0;
  let sayTypeTimer = 0;
  let sayHoldTimer = 0;
  let sayCurrentResolve = null;

  // chapter / fade / toast / results 状态
  let chapterToken = 0;
  let chapterTimer = 0;
  let chapterResolve = null;

  let fadeToken = 0;
  let fadeTimer = 0;
  let fadeResolve = null;

  let toastTimer = 0;

  let resultsState = null;

  const SPEAKER_META = {
    bubu: { name: '布布', portrait: 'bubu' },
    tietie: { name: '铁铁', portrait: 'tietie' },
    clock: { name: '滴答爷爷', portrait: 'clock' },
  };

  // ===== 对外接口实现 =====

  const ui = {
    onUnlock(fn) {
      if (typeof fn === 'function') unlockCallbacks.add(fn);
      return () => unlockCallbacks.delete(fn);
    },

    title(opts = {}) {
      container.classList.add('is-title');
      const { joinUrl, qrUrl, onUnlock } = opts || {};
      if (typeof onUnlock === 'function') titleUnlockCb = onUnlock;

      if (qrUrl) {
        if (qrImg.getAttribute('src') !== qrUrl) qrImg.src = qrUrl;
        qrImg.classList.remove('nw-hidden');
        qrWait.classList.add('nw-hidden');
      } else {
        qrImg.classList.add('nw-hidden');
        qrWait.classList.remove('nw-hidden');
      }

      if (joinUrl) {
        qrUrlEl.textContent = joinUrl.replace(/\/$/, '');
      } else {
        qrUrlEl.textContent = '等待连接…';
      }

      titleToken++;
      if (!titleShown) {
        titleShown = true;
        titleEl.setAttribute('aria-hidden', 'false');
        requestAnimationFrame(() => {
          titleEl.classList.add('is-visible');
        });
      }
      syncFullscreenButton();
    },

    // 新角色的名牌和头像；svg 是内联 SVG 字符串，嘴用 class="nw-mouth"，眼睛用 class="nw-eye" 就会跟着动
    addSpeaker(id, { name, svg }) {
      SPEAKER_META[id] = { name, portrait: svg ? id : 'clock' };
      if (!svg) return;
      portraits[id]?.remove();
      const box = document.createElement('div');
      box.innerHTML = svg;
      const node = box.querySelector('svg');
      node.classList.add(...portraits.clock.classList); node.classList.remove('is-active');
      portraits[id] = node; sayPortraitBox.appendChild(node);
    },

    // 过场：藏起血量，上下加黑边
    cinema(on) {
      if (container.classList.contains('is-cinema') !== !!on) container.classList.toggle('is-cinema', !!on);
    },

    // 有存档时才显示：推摇杆左右换章
    // 选章选节：chapter 一行，part 一行；canCh / canPart 表示能不能往两边推
    titleChapter(o) {
      chapterPick.classList.toggle('nw-hidden', !o);
      if (!o) return;
      const row = (cls, a, text, b, tip) => { const r = el('div', cls); r.append(el('span', 'nw-pick-arrow', a), el('span', 'nw-pick-text', text), el('span', 'nw-pick-arrow', b), el('span', 'nw-pick-tip', tip)); return r; };
      chapterPick.replaceChildren(row('nw-pick-row', '‹', o.chapter, '›', '左右推摇杆选章'), row('nw-pick-row nw-pick-part', '▴', o.part, '▾', '上下推摇杆选小节'));
    },

    setPlayers(players = []) {
      const slots = [plaque0, plaque1];
      const defaults = [
        { name: '等待接入', color: '#e06d36' },
        { name: '等待接入', color: '#3c8d84' },
      ];
      for (let i = 0; i < 2; i++) {
        const p = players[i];
        const slot = slots[i];
        slot.card.classList.remove('is-joined', 'is-ready', 'is-offline');

        if (!p) {
          slot.nameEl.textContent = defaults[i].name;
          slot.statusEl.textContent = '未加入';
          slot.card.style.setProperty('--p-color', defaults[i].color);
          continue;
        }

        slot.card.style.setProperty('--p-color', sanitizeColor(p.color, defaults[i].color));
        slot.nameEl.textContent = p.name || `玩家 ${i + 1}`;

        if (!p.connected) {
          slot.card.classList.add('is-offline');
          slot.statusEl.textContent = '信号断开';
        } else if (p.ready) {
          slot.card.classList.add('is-ready');
          slot.statusEl.textContent = '已准备 ✓';
        } else {
          slot.card.classList.add('is-joined');
          slot.statusEl.textContent = '已加入 · 按「跳」准备';
        }
      }
    },

    hideTitle() {
      container.classList.remove('is-title');
      const token = ++titleToken;
      titleShown = false;
      titleEl.classList.remove('is-visible');
      titleEl.setAttribute('aria-hidden', 'true');
      setTimeout(() => {
        if (token !== titleToken) return;
        // 清理临时状态时保留结构供重用
      }, 450);
    },

    chapterCard({ index = 1, title = '', subtitle = '', small = false } = {}) {
      if (chapterTimer) {
        clearTimeout(chapterTimer);
        chapterTimer = 0;
      }
      if (chapterResolve) {
        chapterResolve();
        chapterResolve = null;
      }

      const token = ++chapterToken;
      chapterEl.classList.toggle('is-small', small); // 小节卡：小一号，停得短
      chapterIdxEl.textContent = formatChapterIndex(index);
      chapterTitleEl.textContent = title;
      chapterSubEl.textContent = subtitle || '';
      chapterSubEl.classList.toggle('nw-hidden', !subtitle);

      chapterEl.classList.remove('is-visible');
      // 触发下一帧进入，保证每次翻出动画清晰可被打断
      requestAnimationFrame(() => {
        if (token !== chapterToken) return;
        chapterEl.classList.add('is-visible');
      });

      return new Promise((resolve) => {
        chapterResolve = resolve;
        chapterTimer = setTimeout(() => {
          if (token !== chapterToken) return;
          chapterEl.classList.remove('is-visible');
          chapterTimer = setTimeout(() => {
            if (token !== chapterToken) return;
            chapterTimer = 0;
            const r = chapterResolve;
            chapterResolve = null;
            r?.();
          }, 480);
        }, small ? 1500 : 2500);
      });
    },

    fade(to, seconds = 0.5) {
      if (fadeTimer) {
        clearTimeout(fadeTimer);
        fadeTimer = 0;
      }
      if (fadeResolve) {
        fadeResolve();
        fadeResolve = null;
      }

      const token = ++fadeToken;
      const target = Math.max(0, Math.min(1, Number(to) || 0));
      const ms = Math.max(0, Math.round((Number(seconds) || 0) * 1000));

      if (ms === 0) {
        fadeEl.style.transitionDuration = '0ms';
        fadeEl.style.opacity = String(target);
        return Promise.resolve();
      }

      // 读当前透明度以支持中途打断平滑过渡
      const current = getComputedStyle(fadeEl).opacity;
      fadeEl.style.transitionDuration = '0ms';
      fadeEl.style.opacity = current;
      void fadeEl.offsetHeight;

      return new Promise((resolve) => {
        fadeResolve = resolve;
        fadeEl.style.transitionDuration = `${ms}ms`;
        fadeEl.style.opacity = String(target);
        fadeTimer = setTimeout(() => {
          if (token !== fadeToken) return;
          fadeTimer = 0;
          const r = fadeResolve;
          fadeResolve = null;
          r?.();
        }, ms + 20);
      });
    },

    hud(state) {
      if (!state) {
        if (prevHud.visible) {
          prevHud.visible = false;
          hudEl.classList.remove('is-visible');
        }
        return;
      }

      if (!prevHud.visible) {
        prevHud.visible = true;
        hudEl.classList.add('is-visible');
      }

      const split = Boolean(state.split);
      if (prevHud.split !== split) {
        prevHud.split = split;
        hudEl.classList.toggle('nw-hud--split', split);
      }

      const btnNum = Number(state.buttons ?? 0);
      if (prevHud.buttons !== btnNum) {
        prevHud.buttons = btnNum;
        btnCountEl.textContent = String(btnNum);
      }

      const objStr = state.objective ? String(state.objective) : '';
      if (prevHud.objective !== objStr) {
        prevHud.objective = objStr;
        if (objStr) {
          objectiveText.textContent = objStr;
          objectiveEl.classList.remove('nw-hidden');
        } else {
          objectiveEl.classList.add('nw-hidden');
        }
      }

      const list = Array.isArray(state.players) ? state.players : [];
      const views = [hudP0, hudP1];
      const defColors = ['#e06d36', '#3c8d84'];
      const defNames = ['布布', '铁铁'];

      for (let i = 0; i < 2; i++) {
        const p = list[i];
        const view = views[i];
        const cache = prevHud.players[i];
        const present = Boolean(p);

        if (cache.present !== present) {
          cache.present = present;
          view.box.classList.toggle('nw-hidden', !present);
          if (!present) {
            view.promptEl.classList.remove('is-visible');
            view.downedEl.classList.remove('is-visible');
          }
        }
        if (!present) continue;

        const pName = p.name ? String(p.name) : defNames[i];
        if (cache.name !== pName) {
          cache.name = pName;
          view.nameEl.textContent = pName;
        }

        const pColor = sanitizeColor(p.color, defColors[i]);
        if (cache.color !== pColor) {
          cache.color = pColor;
          view.box.style.setProperty('--p-color', pColor);
        }

        const rawHp = p.hp === undefined || p.hp === null ? 3 : Number(p.hp);
        const hp = Math.max(0, Math.min(3, Math.ceil(rawHp)));
        if (cache.hp !== hp) {
          const oldHp = cache.hp;
          cache.hp = hp;
          for (let hIdx = 0; hIdx < 3; hIdx++) {
            const heart = view.hearts[hIdx];
            const filled = hIdx < hp;
            heart.classList.toggle('is-empty', !filled);
            if (oldHp !== null) {
              if (!filled && hIdx < oldHp) {
                heart.classList.remove('is-cracking', 'is-healing');
                // 通过切换类名触发裂开动画
                requestAnimationFrame(() => heart.classList.add('is-cracking'));
              } else if (filled && hIdx >= oldHp) {
                heart.classList.remove('is-cracking', 'is-healing');
                requestAnimationFrame(() => heart.classList.add('is-healing'));
              }
            }
          }
        }

        const promptStr = p.prompt ? String(p.prompt) : '';
        if (cache.prompt !== promptStr) {
          cache.prompt = promptStr;
          if (promptStr) {
            view.promptEl.textContent = promptStr;
            view.promptEl.classList.add('is-visible');
          } else {
            view.promptEl.classList.remove('is-visible');
          }
        }

        const dead = Boolean(p.dead);
        if (cache.dead !== dead) {
          cache.dead = dead;
          view.downedEl.classList.toggle('is-visible', dead);
        }

        if (dead) {
          const rVal = typeof p.respawn === 'number' && p.respawn > 0
            ? `${Math.ceil(p.respawn)}s`
            : '…';
          if (cache.respawn !== rVal) {
            cache.respawn = rVal;
            view.downedTimer.textContent = rVal;
          }
        } else if (cache.respawn !== null) {
          cache.respawn = null;
        }
      }
    },

    reticle(i, opts) {
      const slot = reticles[i];
      if (!slot) return;
      const cfg = opts || {};
      const visible = Boolean(cfg.visible);
      const prev = slot.prev;

      if (prev.visible !== visible) {
        prev.visible = visible;
        slot.wrap.classList.toggle('is-visible', visible);
      }
      if (!visible) return;

      const x = Math.max(0, Math.min(1, Number(cfg.x ?? 0.5)));
      const y = Math.max(0, Math.min(1, Number(cfg.y ?? 0.5)));
      if (prev.x === null || Math.abs(x - prev.x) > 0.0004 || Math.abs(y - prev.y) > 0.0004) {
        prev.x = x;
        prev.y = y;
        slot.wrap.style.transform = `translate3d(${(x * 100).toFixed(3)}vw, ${(y * 100).toFixed(3)}vh, 0)`;
      }

      const active = Boolean(cfg.active);
      if (prev.active !== active) {
        prev.active = active;
        slot.wrap.classList.toggle('is-active', active);
      }

      const color = sanitizeColor(cfg.color, i === 0 ? '#f09458' : '#5bc4b8');
      if (prev.color !== color) {
        prev.color = color;
        slot.wrap.style.setProperty('--reticle-color', color);
      }

      const label = cfg.label ? String(cfg.label) : '';
      if (prev.label !== label) {
        prev.label = label;
        if (label) {
          slot.labelEl.textContent = label;
          slot.labelEl.classList.remove('nw-hidden');
        } else {
          slot.labelEl.classList.add('nw-hidden');
        }
      }
    },

    say(who, text, seconds) {
      return new Promise((resolve) => {
        sayQueue.push({
          who: who || 'clock',
          text: String(text ?? ''),
          seconds,
          resolve,
        });
        if (!sayPlaying) pumpSayQueue();
      });
    },

    clearSay() {
      sayToken++;
      if (sayTypeTimer) {
        clearTimeout(sayTypeTimer);
        sayTypeTimer = 0;
      }
      if (sayHoldTimer) {
        clearTimeout(sayHoldTimer);
        sayHoldTimer = 0;
      }
      sayPlaying = false;
      sayEl.classList.remove('is-visible', 'is-speaking');

      if (sayCurrentResolve) {
        const r = sayCurrentResolve;
        sayCurrentResolve = null;
        r();
      }
      while (sayQueue.length > 0) {
        const item = sayQueue.shift();
        item.resolve();
      }
    },

    bossBar(info) {
      if (!info) {
        if (prevBoss.visible) {
          prevBoss.visible = false;
          prevBoss.hp = null;
          bossEl.classList.remove('is-visible');
        }
        return;
      }

      if (!prevBoss.visible) {
        prevBoss.visible = true;
        bossEl.classList.add('is-visible');
      }

      const name = info.name ? String(info.name) : '工坊首领';
      if (prevBoss.name !== name) {
        prevBoss.name = name;
        bossNameEl.textContent = name;
      }

      let phaseText = '';
      if (info.phase !== undefined && info.phase !== null && info.phase !== '') {
        phaseText = typeof info.phase === 'number' ? `第 ${info.phase} 阶段` : String(info.phase);
      }
      if (prevBoss.phase !== phaseText) {
        prevBoss.phase = phaseText;
        bossPhaseEl.textContent = phaseText;
      }

      const hp = Math.max(0, Math.min(1, Number(info.hp ?? 1)));
      if (prevBoss.hp !== hp) {
        const wasHp = prevBoss.hp;
        prevBoss.hp = hp;
        const scale = `scaleX(${hp.toFixed(4)})`;
        bossFill.style.transform = scale;
        if (wasHp === null || hp > wasHp) {
          // 首次显示或回血时白条直接同步
          bossTrail.classList.add('is-instant');
          bossTrail.style.transform = scale;
          requestAnimationFrame(() => bossTrail.classList.remove('is-instant'));
        } else {
          bossTrail.style.transform = scale;
        }
      }
    },

    toast(text) {
      if (!text) return;
      if (toastTimer) {
        clearTimeout(toastTimer);
        toastTimer = 0;
      }
      toastEl.textContent = String(text);
      toastEl.classList.remove('is-visible');
      requestAnimationFrame(() => {
        toastEl.classList.add('is-visible');
      });
      toastTimer = setTimeout(() => {
        toastTimer = 0;
        toastEl.classList.remove('is-visible');
      }, 2800);
    },

    pause(on, text = '已暂停') {
      if (on) pauseSub.textContent = text;
      pauseEl.classList.toggle('is-visible', Boolean(on));
    },

    loading(progress) {
      if (progress === null || progress === false || progress === undefined) {
        loadingEl.classList.remove('is-visible');
        return;
      }
      const p = Math.max(0, Math.min(1, Number(progress) || 0));
      loadingEl.classList.add('is-visible');
      loadingText.textContent = `正在摆好工具… ${Math.round(p * 100)}%`;
      loadingBar.style.transform = `scaleX(${p.toFixed(4)})`;
    },

    results({ time = 0, buttons = 0, deaths = [0, 0], comments = ['', ''], night } = {}) {
      container.querySelector('.nw-order-serial').textContent = night ? `第${'一二三'[night - 1]}夜 · 完工验收` : '夜班完工验收';
      if (resultsState) {
        if (resultsState.timer) clearTimeout(resultsState.timer);
        if (resultsState.stampTimer) clearTimeout(resultsState.stampTimer);
        if (resultsState.exitTimer) clearTimeout(resultsState.exitTimer);
        resultsState.resolve();
        resultsState = null;
      }

      statTimeVal.textContent = formatTime(time);
      statBtnVal.textContent = `${Number(buttons) || 0} 枚`;

      const d0 = Number(deaths?.[0] ?? 0);
      const d1 = Number(deaths?.[1] ?? 0);
      orderP0.deathsEl.textContent = `掉落 ${d0} 次`;
      orderP1.deathsEl.textContent = `掉落 ${d1} 次`;

      orderP0.commentEl.textContent = comments?.[0] || '手脚利索，线头没打结。';
      orderP1.commentEl.textContent = comments?.[1] || '发条稳当，磁力分毫不差。';

      resultsEl.classList.remove('is-stamped', 'is-visible');
      requestAnimationFrame(() => {
        resultsEl.classList.add('is-visible');
      });

      return new Promise((resolve) => {
        const state = {
          closing: false,
          resolve,
          stampTimer: setTimeout(() => {
            if (!state.closing) resultsEl.classList.add('is-stamped');
          }, 520),
          timer: setTimeout(() => {
            ui.confirm();
          }, 25000),
          exitTimer: 0,
        };
        resultsState = state;
      });
    },

    confirm() {
      if (!resultsState || resultsState.closing) return;
      const state = resultsState;
      state.closing = true;
      if (state.timer) clearTimeout(state.timer);
      if (state.stampTimer) clearTimeout(state.stampTimer);

      resultsEl.classList.remove('is-visible');
      state.exitTimer = setTimeout(() => {
        resultsEl.classList.remove('is-stamped');
        if (resultsState === state) resultsState = null;
        state.resolve();
      }, 360);
    },
  };

  function pumpSayQueue() {
    if (sayQueue.length === 0) {
      sayPlaying = false;
      sayEl.classList.remove('is-visible', 'is-speaking');
      return;
    }

    sayPlaying = true;
    const item = sayQueue.shift();
    sayCurrentResolve = item.resolve;
    const token = ++sayToken;

    ui.onSpeak?.(item.who);
    const meta = SPEAKER_META[item.who] || { name: String(item.who || '工坊'), portrait: 'clock' };
    saySpeaker.textContent = meta.name;
    for (const [key, svg] of Object.entries(portraits)) {
      svg.classList.toggle('is-active', key === meta.portrait);
    }

    const chars = Array.from(item.text);
    sayText.textContent = '';
    sayEl.classList.add('is-visible');
    sayEl.classList.toggle('is-speaking', chars.length > 0);

    // 根据指定 seconds 调整打字节奏，确保标点有停顿且能读完
    const hasSeconds = typeof item.seconds === 'number' && item.seconds > 0;
    const totalBudgetMs = hasSeconds ? item.seconds * 1000 : 0;
    const baseStep = hasSeconds && chars.length > 0
      ? Math.max(16, Math.min(42, (totalBudgetMs * 0.58) / chars.length))
      : 40;

    let idx = 0;
    const startedAt = performance.now();

    function finishLine() {
      if (token !== sayToken) return;
      sayEl.classList.remove('is-speaking');

      const elapsed = performance.now() - startedAt;
      const holdMs = hasSeconds
        ? Math.max(450, totalBudgetMs - elapsed)
        : Math.max(1500, Math.min(3400, chars.length * 50 + 900));

      sayHoldTimer = setTimeout(() => {
        if (token !== sayToken) return;
        sayHoldTimer = 0;
        const r = sayCurrentResolve;
        sayCurrentResolve = null;
        r?.();
        pumpSayQueue();
      }, holdMs);
    }

    function stepChar() {
      if (token !== sayToken) return;
      if (idx >= chars.length) {
        sayTypeTimer = 0;
        finishLine();
        return;
      }

      const ch = chars[idx++];
      sayText.textContent += ch;

      let delay = baseStep;
      if (/[。！？!?…]/.test(ch)) {
        delay += hasSeconds ? Math.min(200, baseStep * 4) : 260;
      } else if (/[，、；：,;:\-—]/.test(ch)) {
        delay += hasSeconds ? Math.min(100, baseStep * 2) : 130;
      }

      sayTypeTimer = setTimeout(stepChar, delay);
    }

    if (chars.length === 0) {
      finishLine();
    } else {
      sayTypeTimer = setTimeout(stepChar, 80);
    }
  }

  return ui;
}
