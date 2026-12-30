// 主流程：标题 -> 按 parts.js 的播放表一节一节玩 -> 每夜结算；读取手机或键盘输入；分屏渲染。
import * as THREE from 'three';
import { connectPads } from '/sdk/pads.js';
import { platform } from '/sdk/platform.js';
import { reportTo } from './report.js';
import { createStage } from './stage.js';
import { createMaterials } from './materials.js';
import { createAssets } from './assets.js';
import { createFx } from './fx.js';
import { createUI } from './ui.js';
import { createGame } from './game.js';
import { createPlayer } from './player.js';
import { createFollowCamera } from './camera.js';
import title from './chapters/title.js';
import { CHAPTERS, jump, code, lastPart, where } from './parts.js';

const q = new URLSearchParams(location.search);
const KB = q.has('kb');
const kb = [KB, KB]; // 谁在用键盘。平台里没连手机的角色，按一下自己的键就能用键盘玩
const SKILLS = ['飞针', '磁力'];
const skill = [...SKILLS]; // 能力键现在叫什么，有的章节会换
const layoutOf = (i) => ({ stick: true, look: true, buttons: ['跳', '冲', skill[i], '喊'] });

const stage = createStage(document.getElementById('app'));
const mats = createMaterials(stage.renderer);
const assets = createAssets();
const fx = createFx(stage.scene);
await import('./fx2.js').then((m) => m.extendFx(fx, () => stage.scene)).catch((e) => console.error('第二幕特效加载失败', e));
// 声音出问题也不该让游戏打不开
const silent = { unlock() {}, setListener() {}, update() {}, music() {}, intensity() {}, sfx() {}, loop: () => ({ volume() {}, pitch() {}, stop() {} }) };
const audio = q.has('mute') ? silent : await import('./audio.js').then((m) => m.createAudio()).catch((e) => (console.error('声音加载失败', e), silent));
const ui = createUI(document.getElementById('ui'));

// ---------- 手机 ----------
const pads = connectPads(layoutOf(0));
const seats = [null, null]; // 每个角色由哪部手机控制
const seated = (i) => pads.players.find((p) => p.id === seats[i] && p.connected);
function assignSeats() {
  for (const i of [0, 1]) if (seats[i] !== null && !pads.players.some((p) => p.id === seats[i])) seats[i] = null;
  for (const p of pads.players) {
    if (seats.includes(p.id) || !p.connected) continue;
    // 空位，或者原来的手机已经掉线，就让新手机接手
    const i = seats.findIndex((s, k) => s === null || !seated(k));
    if (i < 0) { pads.message?.(p.id, '两个位置都有人了'); continue; }
    seats[i] = p.id;
  }
  for (const i of [0, 1]) if (seated(i)) {
    pads.setLayout(layoutOf(i), seats[i]);
    pads.message?.(seats[i], i === 0 ? '你是布布（左边）' : '你是铁铁（右边）');
  }
}
for (const e of ['join', 'leave', 'disconnect', 'reconnect', 'ready']) pads.on(e, assignSeats);

function relabel(i, text) {
  if (skill[i] === (text ?? SKILLS[i])) return;
  skill[i] = text ?? SKILLS[i];
  if (seated(i)) { pads.setLayout(layoutOf(i), seats[i]); pads.message?.(seats[i], text ? `新能力：${text}` : null); }
}
const game = createGame({ stage, fx, audio, ui, assets, mats, relabel, vibrate: (i, ms) => seated(i) && pads.vibrate?.(seats[i], Math.round(ms)) });
window.__game = game;
reportTo(game, () => mode);
game.players.push(createPlayer(game, 0), createPlayer(game, 1));
game.cameras.push(...game.players.map((p) => createFollowCamera(game, p)));
game.fastCut = q.has('nocut');

// ---------- 键盘（调试） ----------
const keys = new Set(), pressed = new Set();
const KEYMAP = [
  { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', dash: 'ShiftLeft', ability: 'KeyE', shout: 'KeyQ' },
  { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', jump: 'Enter', dash: 'ShiftRight', ability: 'Period', shout: 'Slash' },
];
if (KB || platform.inside) {
  addEventListener('keydown', (e) => { for (const i of [0, 1]) if (!seated(i) && Object.values(KEYMAP[i]).includes(e.code)) kb[i] = true; if (!e.repeat) { keys.add(e.code); pressed.add(e.code); } if (/Arrow|Space|Slash/.test(e.code)) e.preventDefault(); });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
}

function readInput(i) {
  const inp = game.players[i].input;
  inp.x = inp.y = 0; inp.jump = inp.dash = inp.ability = inp.shout = inp.jumpDown = inp.abilityDown = false;
  const pad = seated(i);
  if (pad) {
    inp.x = pad.x; inp.y = pad.y;
    inp.jump = pad.wasPressed(0); inp.dash = pad.wasPressed(1); inp.ability = pad.wasPressed(2); inp.shout = pad.wasPressed(3);
    inp.jumpDown = pad.isDown(0); inp.abilityDown = pad.isDown(2);
    const l = pad.takeLook?.();
    if (l) game.cameras[i].look(l.x, l.y);
  }
  if (kb[i]) {
    const k = KEYMAP[i], on = (c) => (keys.has(k[c]) ? 1 : 0), hit = (c) => pressed.has(k[c]);
    inp.x ||= on('right') - on('left'); inp.y ||= on('down') - on('up');
    inp.jump ||= hit('jump'); inp.dash ||= hit('dash'); inp.ability ||= hit('ability'); inp.shout ||= hit('shout');
    inp.jumpDown ||= !!on('jump'); inp.abilityDown ||= !!on('ability');
  }
  if (game.auto?.[i]) Object.assign(inp, game.auto[i](game.players[i], inp) ?? {}); // 自动测试用
}

// ---------- 流程 ----------
let mode = 'loading', ready = [false, false], chapter = null;
const titleCam = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 400);

async function load(ch, part = {}) {
  mode = 'loading';
  game.begin();
  game.level = part.file ?? ch.id ?? ''; game.quiet = !!part.from;
  ui.cinema(false);
  ui.loading(0);
  await assets.load(ch.assets ?? [], (v) => ui.loading(v * 0.8));
  stage.clear();
  fx.setScene(stage.scene);
  game.players.forEach((p) => { p.newScene(); stage.scene.add(p.avatar.root); });
  chapter = ch;
  SKILLS.forEach((_, i) => relabel(i, null));
  ch.build(game);
  game.players.forEach((p) => p.reset(game.spawnPoint(p.id)));
  if (part.from) jump(game, part.file, part.from);
  game.cameras.forEach((c) => c.update(0.016));
  stage.focus(game.players[0].pos, game.players[1].pos);
  ui.loading(0.95);
  await stage.warm((game.shared ?? game.cameras[0]).camera);
  ui.loading(null);
  audio.music(ch.music);
}

async function runTitle() {
  game.section = '标题页';
  await load(title);
  game.onTitle();
  ready = [false, false];
  mode = 'title';
  far = furthest();
  [pick, pickPart] = completed ? [1, 0] : [Math.floor(far / 100), lastPart(far, Math.floor(far / 100))]; // 刚通关就从头开始，否则接着上次的小节
  showTitle();
  await ui.fade(0, 0.8);
  await new Promise((done) => { startGame = done; });
  audio.sfx('uiSelect'); audio.sfx('musicbox');
  game.titleWind?.();
  game.players.forEach((p) => p.pose('celebrate'));
  await wait(1.4);
  await ui.fade(1, 0.6);
  ui.hideTitle();
}
let startGame = null, pick = 1, pickPart = 0, far = 100, stickHeld = false, completed = false;
const CN = ['', '一', '二', '三', '四', '五', '六'];
// 最远玩到哪一节。旧存档只记了章：之前的章全部解锁，这一章从头开始；旧版只有三章时存的 3 算解锁第二夜
function furthest() {
  const old = Number(localStorage.nightWorkshop) || 1, now = Number(localStorage.nightWorkshopPart) || 0;
  return Math.max(now, code(!now && old === 3 ? 4 : Math.min(old, CHAPTERS.length - 1), 0));
}
function showTitle() {
  ui.title({ joinUrl: pads.joinUrl, qrUrl: pads.qrUrl });
  const c = CHAPTERS[pick], part = c.parts[pickPart];
  ui.titleChapter(far > 100 ? { chapter: `第${CN[pick]}章　${c.title}`, part: `${pickPart + 1}/${c.parts.length}　${part.name}` } : null);
}
pads.on('ready', () => mode === 'title' && showTitle());
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));

async function runPart(ch, i, part) {
  const c = CHAPTERS[ch], m = (await import(`./chapters/${part.file}.js`)).default;
  game.section = `第${CN[ch]}章「${c.title}」第 ${i + 1} 节「${part.name}」`;
  await load(m, part);
  const done = new Promise((r) => game.on('finish', r)); // 要在章节卡之前登记
  if (part.to) game.add({ update() { // 旧关卡切成几段：两人都到了下一段的起点就收
    if (game.checkpointIndex < part.to || game.finished) return;
    const at = game.checkpoints[part.to].pos;
    if (part.now || (!game.cut && game.players.every((p) => p.alive && !p.rider && (p.grounded || p.water) && p.pos.distanceTo(at) < 14))) game.finishChapter();
  } });
  mode = 'play';
  const card = i === 0 ? ui.chapterCard({ index: ch, title: c.title, subtitle: m.subtitle })
    : ui.chapterCard({ index: `第${CN[ch]}章 · ${i + 1}/${c.parts.length}`, title: part.name, subtitle: part.from ? '' : m.subtitle, small: true });
  await ui.fade(0, 0.5);
  await card;
  game.open(); // 放行开场过场
  if (game.quiet) setTimeout(() => { game.quiet = false; if (part.goal) game.objective(part.goal); }, 700); // 前面攒下的触发在这段时间里悄悄跑完
  await done;
  if (part.now) return ui.fade(1, 0.7);
  audio.sfx(part.to ? 'checkpoint' : 'win');
  await wait(part.to ? 0.3 : 0.8);
  await ui.fade(1, part.to ? 0.6 : 0.9);
}

function comments({ deaths, buttons, totalButtons }) {
  const [a, b] = deaths;
  return [
    a === 0 ? '一次都没掉下去，针脚比师傅还稳' : a < 5 ? '急是急了点，线倒没断过' : a < 12 ? '补丁快比本体多了' : '建议随身带降落伞',
    b === 0 ? '零件齐全，出厂设置级别的稳重' : b < 5 ? '有几处凹痕，不影响使用' : b < 12 ? '地板已经记住你的形状' : '保修期到此结束',
  ];
}

async function main() {
  await ui.fade(1, 0);
  requestAnimationFrame(frame);
  const nightEnds = [3, 6]; // 第一夜三章，第二夜三章
  // 调试：?ch=章&part=第几节；?lv=文件名；加 whole=1 就整个文件不切开地玩
  const whole = q.has('whole'), lv = q.get('lv');
  let first = lv ? where(lv) : Number(q.get('ch')) ? [Number(q.get('ch')), Math.max(0, (Number(q.get('part')) || 1) - 1)] : null;
  const fresh = () => { Object.assign(game.stats, { time: 0, buttons: 0, totalButtons: 0, deaths: [0, 0] }); game.freshLedger(); };
  for (;;) {
    if (!first) { await runTitle(); first = [pick, pickPart]; }
    fresh();
    for (let ch = first[0], i = first[1]; ch < CHAPTERS.length; ch++, i = 0) {
      let parts = CHAPTERS[ch].parts;
      if (whole) parts = parts.filter((p, k) => !lv || p.file === lv).filter((p, k, a) => a.findIndex((x) => x.file === p.file) === k).map((p) => ({ file: p.file, name: p.name }));
      if (whole && lv) i = 0;
      for (; i < parts.length; i++) {
        localStorage.nightWorkshopPart = Math.max(furthest(), code(ch, i));
        if (ch > (Number(localStorage.nightWorkshop) || 1)) localStorage.nightWorkshop = ch;
        await runPart(ch, i, parts[i]).catch((e) => console.error('这一节载入失败，先跳过', parts[i].file, e));
      }
      if (nightEnds.includes(ch)) { await showResults(ch === CHAPTERS.length - 1); fresh(); }
    }
    first = null;
    completed = true;
  }
}

async function showResults(last) {
  mode = 'results'; game.god = true;
  game.shareView(null); ui.bossBar(null); ui.clearSay(); ui.cinema(true);
  await ui.fade(0, 0.5);
  await ui.results({ ...game.stats, comments: comments(game.stats), night: last ? 2 : 1 });
  await ui.fade(1, 0.5);
  game.god = false;
}

// ---------- 每帧 ----------
const hint = (i, t) => {
  const verb = t.kind === 'tap' ? '按' : '按住';
  if (!t.label) return `${verb}“${skill[i]}”`;
  return t.label.includes('按') ? t.label : `${verb}：${t.label}`;
};
const _t = new THREE.Vector3(), _ndc = new THREE.Vector3();
let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(1 / 25, (now - last) / 1000 || 0.016);
  last = now;
  if (mode === 'loading') { pressed.clear(); return; }
  readInput(0); readInput(1);
  pressed.clear();
  const inputs = game.players.map((p) => ({ ...p.input }));

  if (mode === 'title') {
    const px = inputs.map((i) => i.x).find((x) => Math.abs(x) > 0.6) ?? 0, py = inputs.map((i) => i.y).find((y) => Math.abs(y) > 0.6) ?? 0;
    if ((px || py) && !stickHeld && far > 100) { // 左右选章，上下选小节
      const c0 = pick, p0 = pickPart;
      if (px) { pick = Math.max(1, Math.min(Math.floor(far / 100), pick + Math.sign(px))); if (pick !== c0) pickPart = 0; }
      else pickPart = Math.max(0, Math.min(lastPart(far, pick), pickPart + Math.sign(py)));
      if (pick !== c0 || pickPart !== p0) { audio.sfx('uiMove'); showTitle(); }
    }
    stickHeld = !!(px || py);
    game.players.forEach((p) => { p.input.x = p.input.y = 0; p.input.jump = p.input.dash = p.input.ability = p.input.shout = false; });
    inputs.forEach((inp, i) => {
      if (inp.jump && (seated(i) || kb[i])) { ready[i] = !ready[i]; audio.sfx('uiSelect'); game.players[i].pose(ready[i] ? 'wave' : 'sit'); }
      if (!seated(i) && !kb[i]) ready[i] = false;
    });
    ui.setPlayers([0, 1].map((i) => ({ name: seated(i)?.name ?? '', color: game.players[i].color, connected: !!seated(i) || kb[i], ready: ready[i] })));
    if (ready[0] && ready[1]) { startGame?.(); startGame = null; }
  }
  if (mode === 'results' && inputs.some((i) => i.jump)) ui.confirm?.();

  // 有人掉线就暂停，等他回来
  const gone = mode === 'play' && !game.auto ? [0, 1].filter((i) => !seated(i) && !kb[i]) : [];
  const missing = gone.length > 0, who = gone.map((i) => game.players[i].name).join('和');
  if (who !== frame.gone) { frame.gone = who; ui.pause(missing, `等${who}的手机连回来，重新扫码也可以接着玩`); }
  if (!missing) {
    if (game.cut) {
      if (inputs.some((i) => i.jump) && game.cut.t > 0.4) game.cut.skip = true;
      game.cut.update(dt); game.cut.check?.();
    }
    game.update(dt);
    if (mode === 'play' && !game.finished) game.stats.time += dt;
  }

  const [a, b] = game.players;
  stage.focus(a.pos, b.pos);
  audio.setListener([a.pos, b.pos]); audio.update(dt);
  if (mode === 'title') { game.titleCamera(now / 1000, titleCam); stage.render([titleCam], dt); return; }
  if (mode === 'results') {
    const t = now / 1000 * 0.08, c = _t.copy(game.resultsAt ?? _t.addVectors(a.pos, b.pos).multiplyScalar(0.5));
    titleCam.position.set(c.x + Math.sin(t) * 9, c.y + 4, c.z + Math.cos(t) * 9); titleCam.lookAt(c.x, c.y + 1, c.z);
    titleCam.userData.focus = 9; titleCam.updateMatrixWorld();
    stage.render([titleCam], dt); return;
  }
  const shared = game.shared?.camera, split = !game.cut;
  ui.cinema(!split);
  stage.render(!split ? [game.cut.camera] : shared ? [shared] : game.cameras.map((c) => c.camera), dt);

  ui.hud({
    split: split && !shared, objective: split ? game.objectiveText : '', buttons: game.stats.buttons,
    players: game.players.map((p) => ({ hp: p.hp, name: p.name, color: p.color, prompt: '', dead: !p.alive, respawn: Math.max(0, p.respawnIn) })),
  });
  game.players.forEach((p, i) => {
    const t = p.active ?? p.candidate;
    let r = { visible: false, x: 0, y: 0, label: '', active: false, color: p.color };
    if (split && p.alive && t?.marker) {
      _ndc.copy(typeof t.pos === 'function' ? t.pos() : t.pos).project(shared ?? game.cameras[i].camera);
      const on = _ndc.z < 1 && Math.abs(_ndc.x) < 1 && Math.abs(_ndc.y) < 1;
      r = { visible: on, x: shared ? _ndc.x * 0.5 + 0.5 : (_ndc.x * 0.5 + 0.5) * 0.5 + i * 0.5, y: 0.5 - _ndc.y * 0.5, label: p.active ? '' : hint(i, t), active: !!p.active, color: p.color };
    }
    ui.reticle(i, r);
  });
}

// 浏览器要求在电脑上真的点一下才能出声
addEventListener('pointerup', (e) => { if (e.isTrusted) { audio.unlock(); if (mode === 'title') document.documentElement.requestFullscreen?.().catch(() => {}); } });
addEventListener('keydown', (e) => e.isTrusted && audio.unlock());
// 平台里不用点击就能出声，全屏按钮在平台的顶栏
if (platform.inside) { audio.unlock(); document.querySelector('.nw-unlock-btn')?.remove(); }

main();
