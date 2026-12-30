// 游戏端接口。用法：
//   import { connectPads } from '/sdk/pads.js';
//   const pads = connectPads({ stick: true, buttons: ['跳', '冲刺'] });
//   每一帧读 pads.players 里的 p.x、p.y、p.isDown(0)、p.wasPressed(0)
//   布局里加 look: true，手机右半屏就能滑动看镜头，用 p.takeLook() 读

import { platform, link } from './platform.js';

class Player {
  #presses = [0, 0, 0, 0];
  #look = [0, 0]; // 滑动的累计像素
  #taken = [0, 0]; // 其中已经被 takeLook 读走的
  x = 0; // 左 -1，右 1
  y = 0; // 上 -1，下 1
  btn = [0, 0, 0, 0];

  constructor(info) {
    this.id = info.id; // 1-8
    this.update(info);
    this.syncLook(info);
  }

  // 和服务对齐滑动的起点。（重新）连上时用，免得镜头跳一下
  syncLook({ lx = 0, ly = 0 }) {
    this.#look = [lx, ly];
    this.#taken = [lx, ly];
  }

  update({ name, color, connected }) {
    if (name !== undefined) this.name = name;
    if (color !== undefined) this.color = color;
    if (connected !== undefined) this.connected = connected;
  }

  // 应用新状态，返回发生变化的按键
  input({ x, y, btn, lx = this.#look[0], ly = this.#look[1] }) {
    const changed = [];
    btn.forEach((v, i) => {
      if (v === this.btn[i]) return;
      if (v) this.#presses[i]++;
      changed.push([v ? 'down' : 'up', i]);
    });
    Object.assign(this, { x, y, btn });
    this.#look = [lx, ly];
    return changed;
  }

  // 现在是否按着
  isDown(i) {
    return !!this.btn[i];
  }

  // 每按一下返回一次 true。两帧之间的快速点按也不会漏。
  wasPressed(i) {
    if (!this.#presses[i]) return false;
    this.#presses[i]--;
    return true;
  }

  // 上次读取之后又滑动了多少像素：x 右为正，y 下为正
  takeLook() {
    const [x, y] = this.#look, [x0, y0] = this.#taken;
    this.#taken = [x, y];
    return { x: x - x0, y: y - y0 };
  }
}

export function connectPads({ stick = true, look = false, buttons = ['A', 'B'] } = {}) {
  const byId = new Map();
  const handlers = {};
  let layout = { stick, look, buttons };
  const ownLayouts = new Map(); // 玩家编号 -> 单独的布局，玩家离开后作废
  const { send } = link;

  const pads = {
    players: [], // 按编号排好序；掉线的玩家也在里面，connected 为 false
    joinUrl: platform.joinUrl,
    qrUrl: platform.qrUrl,

    // 事件：ready、join、leave、disconnect、reconnect、down、up
    on(type, fn) {
      (handlers[type] ??= []).push(fn);
      return pads;
    },

    // 随时换手柄布局，例如进入答题环节：setLayout({ stick: false, buttons: ['A','B','C','D'] })
    // 带上玩家编号就只换这个人的；不带则换全体的，并清掉所有单独布局
    setLayout(next, playerId) {
      const full = { stick: true, look: false, buttons: [], ...next };
      if (playerId === undefined) {
        layout = full;
        ownLayouts.clear();
        send({ t: 'layout', ...full });
      } else {
        ownLayouts.set(playerId, full);
        sendOwnLayout(playerId);
      }
    },

    // 让手机震动，最长 2 秒。iPhone 不支持，会自动忽略
    vibrate(playerId, ms) {
      send({ t: 'vibrate', id: playerId, ms });
    },

    // 在手机顶部显示一行提示，最多 24 字；传 null 清掉
    message(playerId, text) {
      send({ t: 'message', id: playerId, text });
    },
  };

  const sendOwnLayout = (id) => ownLayouts.has(id) && send({ t: 'layout', id, ...ownLayouts.get(id) });

  const emit = (type, ...args) => handlers[type]?.forEach((fn) => fn(...args));
  const refresh = () => (pads.players = [...byId.values()].sort((a, b) => a.id - b.id));

  function applyInput(player, msg) {
    for (const [type, i] of player.input(msg)) emit(type, player, i);
  }

  function add(info) {
    const player = new Player(info);
    byId.set(info.id, player);
    refresh();
    sendOwnLayout(info.id);
    emit('join', player);
    applyInput(player, info);
  }

  function remove(id) {
    const player = byId.get(id);
    if (!player) return;
    byId.delete(id);
    ownLayouts.delete(id);
    refresh();
    emit('leave', player);
  }

  function setStatus(player, info) {
    const was = player.connected;
    player.update(info);
    if (was !== player.connected) emit(player.connected ? 'reconnect' : 'disconnect', player);
  }

  function receive(msg) {
    const player = byId.get(msg.id);
    if (msg.t === 'input' && player) applyInput(player, msg);
    else if (msg.t === 'join') add(msg.player);
    else if (msg.t === 'leave') remove(msg.id);
    else if (msg.t === 'status' && player) setStatus(player, msg);
    else if (msg.t === 'hello') {
      const here = new Set(msg.players.map((p) => p.id));
      for (const id of [...byId.keys()]) if (!here.has(id)) remove(id);
      for (const info of msg.players) {
        const known = byId.get(info.id);
        if (!known) add(info);
        else {
          known.syncLook(info);
          sendOwnLayout(info.id);
          setStatus(known, info);
          applyInput(known, info);
        }
      }
      emit('ready');
    }
  }

  link.on((msg) => {
    if (msg.t === 'open') send({ t: 'layout', ...layout }); // 单独的布局等收到 hello 再补发
    // 断了：先松开所有人的按键，免得角色一直跑
    else if (msg.t === 'closed') for (const p of byId.values()) applyInput(p, { x: 0, y: 0, btn: [0, 0, 0, 0] });
    else receive(msg);
  });

  return pads;
}
