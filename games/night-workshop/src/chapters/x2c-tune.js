// 午夜曲：原创旋律（D 大调五声），谱子和节拍判定都在这里，不碰画面。
// 时间全部用游戏里累加的 dt，暂停、慢动作都不会错拍。
export const BPM = 92, SPB = 60 / BPM;
// 六块琴板从左到右越来越高：左边三块归布布，右边三块归铁铁；铃是高音，锣是低音。数字是离 D5 的半音
export const PLATE = [-5, -3, 0, 2, 4, 7], BELL = 12, GONG = -12;
export const semi = (n) => Math.pow(2, n / 12);

// 谱子：一格一拍。0–5 踩板；b 布布敲铃；g 铁铁敲锣；写在一起就是同时；. 休止
export function parse(text) {
  const notes = [], toks = text.replace(/\|/g, ' ').trim().split(/\s+/);
  toks.forEach((k, b) => { for (const ch of k) { if (ch === '.') continue; if (ch === 'b') notes.push({ b, who: 0, kind: 'hit', n: BELL }); else if (ch === 'g') notes.push({ b, who: 1, kind: 'hit', n: GONG }); else { const i = +ch; notes.push({ b, who: i < 3 ? 0 : 1, kind: 'step', cell: [i, 1], n: PLATE[i] }); } } });
  return { notes, beats: toks.length };
}
export const PHRASES = ['2 . 4 . 1 . 3 .', '0 . 4 . 2 . g b', '2 4 1 3 0 5 b g'];
export const FINALE = `
 2 . 4 . | 1 . 3 . | 0 . 4 . | 2 . b .
 2 4 1 3 | 0 4 2 5 | 1 4 2 3 | 0 . b g
 2 5 2 4 | 1 5 1 4 | 2 3 1 3 | 0 . g b
 25 . 14 . | 03 . 25 . | 1 4 2 5 | b . g .
 23 . . . | bg . . .`;
// 低音和弦根音，一小节一个
export const BASS = [-24, -15, -19, -17, -24, -15, -19, -17, -24, -15, -20, -17, -24, -17, -19, -17, -24, -24];

// 跳房子：格子 [列, 行]，两拍一步。第一段左右对称，第二段两人交叉换边
const M = (list) => list.map(([c, r]) => [5 - c, r]), TURN = (list) => list.map(([c, r]) => [5 - c, 2 - r]);
const D1 = [[1, 1], [1, 0], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2], [0, 1], [0, 0], [1, 0], [1, 1], [2, 1]];
const D2 = [[2, 0], [3, 0], [4, 0], [5, 0], [5, 1], [4, 1], [5, 2], [4, 2], [3, 2], [2, 2], [1, 2], [1, 1], [2, 1], [2, 1]];
const TUNE1 = [0, 4, 2, -3, 0, -5, -3, 0, 2, 4, 2, 0], TUNE2 = [0, 2, 4, 7, 9, 7, 4, 2, 4, 2, 0, -3, -5, 0];
const dance = (B, T, tune) => { const notes = []; B.forEach((c, i) => { notes.push({ b: i * 2, who: 0, kind: 'step', cell: c, n: tune[i] }); notes.push({ b: i * 2, who: 1, kind: 'step', cell: T[i], n: tune[i] - 5 }); }); return { notes, beats: B.length * 2 }; };
export const DANCES = [dance(D1, M(D1), TUNE1), dance(D2, TURN(D2), TUNE2)];
// 互相报谱：一小节一个，两人同时踩
export const CALLS = (() => { const B = [0, 2, 1, 'b', 2, 0, 1, 2], T = [5, 3, 4, 5, 'g', 4, 3, 3], notes = []; B.forEach((x, i) => { for (const v of [x, T[i]]) notes.push(v === 'b' ? { b: i * 4, who: 0, kind: 'hit', n: BELL } : v === 'g' ? { b: i * 4, who: 1, kind: 'hit', n: GONG } : { b: i * 4, who: v < 3 ? 0 : 1, kind: 'step', cell: [v, 1], n: PLATE[v] }); }); return { notes, beats: 32 }; })();

export const EARLY = 0.26, LATE = 0.34; // 判定窗口（秒），再加上开场量出来的延迟

// 一段演奏。env：{ on(who, cell) 人在不在格子上, off [布布, 铁铁] 延迟, hit(note, late), miss(note), beat(i) }
export class Song {
  constructor({ notes, beats }, env, { lead = 4, count = 4, spb = SPB, early = 0.34 } = {}) {
    Object.assign(this, { env, beats, lead, count, spb, early, t: -count * spb, lastBeat: -count - 1, done: false, hits: 0, total: notes.length, combo: 0 });
    this.notes = notes.map((n) => ({ ...n, t: n.b * spb, state: 0, seen: -9 })); // state 0 等 1 中 2 漏
  }
  get beatF() { return this.t / this.spb; }
  get ratio() { return this.total ? this.hits / this.total : 1; }
  score(n, late) { n.state = 1; n.at = this.t; this.hits++; this.combo++; this.env.hit(n, late); }
  update(dt) {
    if (this.done) return; this.t += dt; const b = Math.floor(this.beatF + 1e-6);
    while (this.lastBeat < b) { this.lastBeat++; this.env.beat?.(this.lastBeat); }
    let left = false;
    for (const n of this.notes) {
      if (n.state) continue; left = true; const off = this.env.off[n.who];
      if (n.kind === 'step') {
        if (n.t - this.t < EARLY + 0.05 && this.env.on(n.who, n.cell)) n.seen = this.t;
        if (this.t >= n.t && this.t - n.seen <= EARLY) { this.score(n, this.t - n.t); continue; }
      } else if (n.press && this.t >= n.t) { this.score(n, 0); continue; } // 提前按的也等到正拍才响
      if (this.t > n.t + LATE + off) { n.state = 2; n.at = this.t; this.combo = 0; this.env.miss(n); }
    }
    if (!left && this.beatF >= this.beats) this.done = true;
  }
  // 能力键：找自己最近的一个音
  press(who) {
    const off = this.env.off[who]; let best = null, bd = 9;
    for (const n of this.notes) { if (n.state || n.press || n.who !== who || n.kind !== 'hit') continue; const d = this.t - off - n.t; if (d < -this.early || d > LATE) continue; if (Math.abs(d) < bd) { bd = Math.abs(d); best = n; } }
    if (!best) return false; best.press = true; if (this.t >= best.t) this.score(best, this.t - best.t); return true;
  }
}
