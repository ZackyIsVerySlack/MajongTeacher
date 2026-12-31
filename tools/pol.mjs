/* 决策权重对拍：两套 POLICY 各占两个座位，轮换座位消除座次偏差 */
import { Game, POLICY, makeAiDiscard } from '../src/game.mjs';

const V = {
  W1: { ...POLICY },
  W2: { ...POLICY, ukeire: 0.060 },
  W3: { ...POLICY, ukeire: 0.060, waitN: 0.030, waitT: 0.070 },
  W5: { ...POLICY, ukeire: 0.120, waitN: 0.030, waitT: 0.070 },
  W6: { ...POLICY, ukeire: 0.060, waitN: 0.040, waitT: 0.090 },
  W7: { ...POLICY, ukeire: 0.200, waitN: 0.040, waitT: 0.090 },
};

function duel(aName, bName, N, seedBase) {
  const A = V[aName];
  const B = V[bName];
  let a = 0; let b = 0; let draw = 0;
  for (let g = 0; g < N; g++) {
    const aSeats = g % 2 === 0 ? [0, 2] : [1, 3];
    const policies = [0, 1, 2, 3].map((s) => makeAiDiscard(aSeats.includes(s) ? A : B));
    const game = new Game({
      seed: (g * 2654435761 + seedBase) >>> 0, dealer: (g * 3 + 1) % 4, humanSeat: -1, policies,
    });
    game.run();
    if (game.result.type === 'draw') draw++;
    else if (aSeats.includes(game.result.winner)) a++;
    else b++;
  }
  const decided = a + b;
  const ra = (a / decided * 100).toFixed(1);
  console.log(`${aName} vs ${bName}  ${aName} ${ra}%  (${a}-${b}, 流局 ${(draw / N * 100).toFixed(1)}%)`);
  return a / decided;
}

const N = Number(process.argv[2] || 200);
duel('W2', 'W3', N, 777);
duel('W3', 'W5', N, 777);
duel('W3', 'W6', N, 777);
duel('W3', 'W7', N, 777);
