// 把玩家现在的情况告诉平台，“问 AI”靠它回答，也靠它发现流程卡住。
import { platform } from '/sdk/platform.js';

// 有明确分段的关卡：任务在哪一段、人在哪一段。names 按前进顺序排，ends 是每段结束的 z
const AREAS = {
  x3a: { names: ['禁闭笼', '哨兵走廊', '巡逻区', '营房', '探照灯广场', '狂奔走廊'], ends: [-24, -58, -91, -119.6, -167, -Infinity], now: (g) => g.x3a?.S.zone },
};

export function reportTo(game, mode) {
  if (!platform.inside) return;
  setInterval(() => {
    const [a, b] = game.players, area = AREAS[game.level], zone = mode() === 'play' ? area?.now(game) : undefined;
    const part = { section: game.section ?? '', task: mode() === 'play' ? game.objectiveText : '', expectedArea: '', actualArea: '' };
    if (zone !== undefined) {
      // 看走得慢的那个人。人在任务前面才算走过头，落在后面是正常的
      const at = Math.min(...game.players.map((p) => area.ends.findIndex((z) => p.pos.z > z)));
      part.expectedArea = area.names[zone];
      part.actualArea = area.names[Math.max(at, zone)];
    }
    if (mode() === 'play') part.position = Object.fromEntries([a, b].map((p) => [p.name, [p.pos.x, p.pos.y, p.pos.z].map((v) => Math.round(v / 5) * 5)]));
    platform.report(part);
  }, 1000);
}
