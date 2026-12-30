// 平台 SDK。游戏里写：import { platform } from '/sdk/platform.js';
// 手柄用 /sdk/pads.js。不在平台里打开时（比如普通浏览器），这些函数照样能调用，只是不起作用。
const host = window.__PLATFORM__ ?? {};
const listeners = new Set();
let ws = null, state = {}, errors = [], queued = 0;

const send = (msg) => { if (ws?.readyState === 1) ws.send(JSON.stringify(msg)); };

export const platform = {
  inside: !!host.ws,
  lang: host.lang ?? (navigator.language.startsWith('zh') ? 'zh' : 'en'), // 'zh' 或 'en'
  joinUrl: host.joinUrl ?? '', // 手机加入的网址
  qrUrl: host.qrUrl ?? 'data:,', // 二维码图片
  testing: !!host.test, // 正在自动测试

  // 告诉平台玩家现在的情况，“问 AI”靠它回答。只传变了的几项就行：
  //   section 第几章第几节；task 当前任务提示；expectedArea 任务该在的地方；actualArea 人实际在的地方；position、note 随意
  report(part) {
    const next = { ...state, ...part };
    if (JSON.stringify(next) === JSON.stringify(state)) return;
    state = next;
    flush();
  },

  // 存档。每个游戏各存各的，换成改版或还原也不会丢
  save(key, value) { try { localStorage.setItem(`save:${key}`, JSON.stringify(value)); } catch { /* 存不下就算了 */ } },
  load(key, fallback = null) { try { return JSON.parse(localStorage.getItem(`save:${key}`)) ?? fallback; } catch { return fallback; } },
};

// 最多每 0.5 秒发一次，没变化不发
function flush() {
  if (queued) return;
  queued = setTimeout(() => { queued = 0; send({ t: 'state', state: { ...state, errors } }); }, 500);
}
function failed(message) {
  errors = [...errors, { message: String(message).slice(0, 300), at: Date.now() }].slice(-5);
  flush();
}
addEventListener('error', (e) => e.message && failed(`${e.message} (${(e.filename ?? '').split('/').slice(3).join('/')}:${e.lineno})`));
addEventListener('unhandledrejection', (e) => failed(e.reason?.stack ?? e.reason));

// ---------- 以下给 pads.js 和自动测试用 ----------
export const link = {
  send,
  // 游戏可能加载到一半才接手柄，那时连接早就好了：补一个 open，并请平台重发玩家名单
  on(fn) { listeners.add(fn); if (ws?.readyState === 1) { fn({ t: 'open' }); send({ t: 'hello' }); } },
  errors: () => errors,
};
function connect() {
  ws = new WebSocket(host.ws);
  ws.onopen = () => { listeners.forEach((fn) => fn({ t: 'open' })); flush(); };
  ws.onmessage = (e) => { const msg = JSON.parse(e.data); listeners.forEach((fn) => fn(msg)); };
  ws.onclose = () => { listeners.forEach((fn) => fn({ t: 'closed' })); setTimeout(connect, 1000); };
}
addEventListener('platform-shell', (e) => send({ t: 'shell', action: e.detail }));
if (host.ws) queueMicrotask(connect);
