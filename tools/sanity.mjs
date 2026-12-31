/* 改完 AI 后跑一批自查：流程能否走完、四家是否公平、杠/抢杠是否还出现 */
import { Game } from '../src/game.mjs';

const N = Number(process.argv[2] || 200);
const tally = {
  win: [0, 0, 0, 0], fan: {}, turns: 0, draw: 0,
  pong: 0, kong: 0, rob: 0,
};

for (let g = 0; g < N; g++) {
  const seed = (g * 2654435761 + 12345) >>> 0;
  const game = new Game({ seed, humanSeat: -1 });
  game.run();
  const r = game.result;
  if (!r) throw new Error('空结果 seed=' + seed);
  for (const line of game.log) {
    if (line.includes('碰')) tally.pong++;
    if (line.includes('杠') && !line.includes('抢杠')) tally.kong++;
    if (line.includes('抢杠胡')) tally.rob++;
  }
  if (r.type === 'draw') tally.draw++;
  else {
    tally.win[r.winner]++;
    const f = r.fanInfo.fan;
    tally.fan[f] = (tally.fan[f] || 0) + 1;
    tally.turns += game.turnCount;
  }
}

console.log(`局数 ${N}`);
console.log(`四家胜率 ${tally.win.map((w) => ((w / N) * 100).toFixed(1)).join(' / ')}  流局 ${tally.draw}`);
console.log(`平均和牌巡目 ${(tally.turns / Math.max(1, N - tally.draw)).toFixed(2)}`);
console.log(`行为 碰${tally.pong} 杠${tally.kong} 抢杠${tally.rob}`);
console.log(`番数 ${JSON.stringify(tally.fan)}`);
