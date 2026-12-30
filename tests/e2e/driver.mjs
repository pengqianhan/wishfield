// 驱动测试版客户端（cargo build --release --features remote --target-dir target/remote）和模拟手机。只依赖 Node 自带的东西
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
export const ROOT = path.resolve(import.meta.dirname, '../..');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function open(data, args = [], env = {}) {
  const p = spawn(process.env.APP_BIN ?? path.join(ROOT, 'target/remote/release/ai-game-platform'), ['--data', data, ...args], { stdio: ['pipe', 'pipe', 'inherit'], env: { ...process.env, ...env } });
  p.stdout.setEncoding('utf8'); // 不然汉字可能被切成两半
  let buf = '', waiting = [];
  p.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); waiting.shift()?.(l); } });
  const ask = (line) => new Promise((r) => { waiting.push(r); p.stdin.write(line.replaceAll('\n', ' ') + '\n'); setTimeout(() => { const i = waiting.indexOf(r); if (i >= 0) { waiting.splice(i, 1); r('超时'); } }, 3000); });
  const app = {
    p,
    async eval(label, js) { const l = await ask(`eval ${label} ${js}`); if (!l.startsWith('= ') || l === '= ') return undefined; try { return JSON.parse(l.slice(2)); } catch { return l.slice(2); } },
    // 异步脚本：结果放到 window.__r 再取
    async run(label, js) { await app.eval(label, `window.__r='';(async()=>{${js}})().then(v=>window.__r=JSON.stringify(v??null),e=>window.__r=JSON.stringify('错误：'+(e?.message??e)));0`); for (let i = 0; i < 300; i++) { const v = await app.eval(label, 'window.__r'); if (typeof v === 'string' && v) { try { return JSON.parse(v); } catch { return v; } } if (v && typeof v === 'object') return v; await sleep(100); } return '超时'; },
    call: (cmd, args = {}) => app.run('ui', `return await window.__TAURI__.core.invoke('${cmd}',${JSON.stringify(args)})`),
    async shot(label, file) { mkdirSync(path.dirname(file), { recursive: true }); const t = file.replace(/\.\w+$/, '.tiff'); const r = await ask(`shot ${label} ${t}`); if (r.startsWith('shot')) { execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '80', '-Z', '1600', t, '--out', file], { stdio: 'ignore' }); execFileSync('rm', [t]); } return r; },
    async until(fn, sec, what) { for (let i = 0; i < sec * 5; i++) { const v = await fn(); if (v) return v; await sleep(200); } throw new Error(`等了 ${sec} 秒：${what}`); },
    async close() { p.stdin.write('quit\n'); await Promise.race([new Promise((r) => p.on('exit', r)), sleep(4000).then(() => p.kill('SIGKILL'))]); },
  };
  await sleep(1500);
  // 测试窗口待在最底层，常被盖住；界面这时会停止绘制，所以告诉它自己看得见
  await app.eval('ui', `Object.defineProperty(document,'hidden',{get:()=>false});document.dispatchEvent(new Event('visibilitychange'));0`);
  return app;
}

export function phone(url, token, name) {
  const u = new URL(url), o = { btn: [0, 0, 0, 0], x: 0, y: 0, lx: 0, buttons: [], message: '', id: 0 };
  o.ws = new WebSocket(`ws://${u.host}/pad`);
  o.ws.onopen = () => o.ws.send(JSON.stringify({ t: 'join', token, name }));
  o.ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === 'layout') { o.buttons = m.buttons; o.note = m.note; } if (m.t === 'message') o.message = m.text; if (m.t === 'you') o.id = m.id; };
  o.send = () => o.ws.readyState === 1 && o.ws.send(JSON.stringify({ t: 'input', x: o.x, y: o.y, btn: o.btn, lx: o.lx, ly: 0 }));
  const timer = setInterval(o.send, 400);
  o.press = async (i, ms = 120) => { o.btn[i] = 1; o.send(); await sleep(ms); o.btn[i] = 0; o.send(); };
  o.stick = (x, y) => { o.x = x; o.y = y; o.send(); };
  o.close = () => { clearInterval(timer); o.ws.close(); };
  return o;
}
