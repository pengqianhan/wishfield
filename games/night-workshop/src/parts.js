// 播放表：每章由若干小节组成。file 是 chapters/ 下的文件；
// 旧关卡用 from / to（检查点编号）切成几段：从 from 开始，两人都到了 to 就收；now 表示一到就收，不等人；goal 是从中间开始时的任务提示。
export const CHAPTERS = [null,
  { title: '工作台', parts: [
    { file: 'ch1', name: '醒来', to: 4 },
    { file: 'x1a', name: '零件抽屉' },
    { file: 'ch1', name: '点亮台灯', from: 4, to: 5, goal: '装电池、穿三个接线柱，再一起踩踏板' },
    { file: 'x1b', name: '油漆架' },
    { file: 'x1c', name: '玩具火车' },
    { file: 'ch1', name: '电缆盘滚过来了', from: 5, goal: '继续往前走' },
  ] },
  { title: '滴答爷爷的肚子', parts: [
    { file: 'ch2', name: '书架', to: 3 },
    { file: 'x2a', name: '半夜的棋盘' },
    { file: 'ch2', name: '齿轮', from: 3, to: 5, goal: '踩着齿轮往里走' },
    { file: 'x2b', name: '发条盒' },
    { file: 'ch2', name: '摆锤大厅', from: 5, to: 7, goal: '搭摆锤的便车，两人换边' },
    { file: 'x2c', name: '报时鸟剧场' },
    { file: 'ch2', name: '钟锤电梯', from: 7, goal: '站上大钟锤' },
  ] },
  { title: '捕鼠夹将军', parts: [
    { file: 'x3a', name: '嘘' },
    { file: 'x3b', name: '老弹珠台' },
    { file: 'x3c', name: '发条坦克' },
    { file: 'ch3', name: '将军' },
  ] },
  { title: '漏水的厨房', parts: [
    { file: 'ch4', name: '滴水板', to: 1 },
    { file: 'x4a', name: '蚂蚁搬家' },
    { file: 'ch4', name: '灶台', from: 1, to: 3, goal: '铁铁喷灭炉火，趁灭着赶紧过' },
    { file: 'x4b', name: '冰箱里' },
    { file: 'ch4', name: '水槽', from: 3, to: 5 },
    { file: 'x4c', name: '洗碗机' },
    { file: 'ch4', name: '急流', from: 5, goal: '一起跳上饭盒' },
  ] },
  { title: '立体书', parts: [
    { file: 'ch5', name: '森林', to: 2, now: true },
    { file: 'x5a', name: '折纸动物园' },
    { file: 'ch5', name: '大海', from: 2, to: 4, now: true },
    { file: 'x5b', name: '皮影戏' },
    { file: 'ch5', name: '城堡', from: 4, to: 6, now: true },
    { file: 'x5c', name: '漫画格' },
    { file: 'ch5', name: '墨水', from: 6 },
  ] },
  { title: '风向标', parts: [
    { file: 'ch6', name: '天窗', to: 2 },
    { file: 'x6a', name: '烟囱里' },
    { file: 'ch6', name: '排水沟', from: 2, to: 5 },
    { file: 'x6b', name: '避雷针' },
    { file: 'ch6', name: '电视天线', from: 5, to: 6 },
    { file: 'x6c', name: '雨水滑道' },
    { file: 'ch6', name: '司晨', from: 6 },
  ] },
];

// 从中间开始：默认传送到检查点；有的章节自己有跳转，能把前面的机关补成解开的样子
const JUMP = { ch4: (g, i) => g.ch4.goto(i), ch5: (g, i) => { g.warp(i); g.quiet = false; g.ch5.begin(i); }, ch6: (g, i) => g.ch6.goto(i) };
export const jump = (game, file, i) => (JUMP[file] ?? ((g, n) => g.warp(n)))(game, i);

// 存档：玩到最远的地方，记成 章 × 100 + 小节
export const code = (ch, part) => ch * 100 + part;
export const lastPart = (far, ch) => (ch < Math.floor(far / 100) ? CHAPTERS[ch].parts.length - 1 : ch === Math.floor(far / 100) ? Math.min(far % 100, CHAPTERS[ch].parts.length - 1) : -1);
export const where = (file) => { for (let c = 1; c < CHAPTERS.length; c++) { const p = CHAPTERS[c].parts.findIndex((x) => x.file === file); if (p >= 0) return [c, p]; } return null; };
