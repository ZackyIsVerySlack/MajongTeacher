/* A/B 对拍：同一套牌局里，一个座位用策略 A，另外三个用策略 B，看胜率差 */
import { Game, makeView, aiChooseDiscard, aiClaim, estimateWinRate } from '../src/game.mjs';
import { analyze, shanten, winningTiles, JOKER } from '../src/rules.mjs';

function randomPolicy(view) {
  const opts = [];
  for (let t = 0; t < 25; t++) if (t !== JOKER && view.hand[t]) opts.push(t);
  return opts[Math.floor(Math.random() * opts.length)];
}

function shantenOnlyPolicy(view) {
  const mc = view.melds[view.seat].length;
  let best = -1, bestS = 99, bestU = -1;
  for (let t = 0; t < 25; t++) {
    if (t === JOKER || !view.hand[t]) continue;
    const h = view.hand.slice(); h[t]--;
    const a = analyze(h, 0, mc, view.visible);
    const u = a.shanten === 0 ? a.waitCount : a.ukeire;
    if (a.shanten < bestS || (a.shanten === bestS && u > bestU)) {
      bestS = a.shanten; bestU = u; best = t;
    }
  }
  return best;
}

// 只要不亏就碰（宽松）
function loosePong(view, cl) {
  if (cl.canKong) return 'kong';
  if (!cl.canPong || view.hand[cl.tile] < 2) return 'pass';
  return 'pong';
}
function neverPong(view, cl) {
  if (cl.canKong) return 'kong';
  return 'pass';
}

function run(policyA, policyB, claimA, claimB, N) {
  const winsA = [0, 0, 0, 0];
  let games = 0, draws = 0;
  for (let g = 0; g < N; g++) {
    const aSeat = g % 4;
    const policies = [0, 1, 2, 3].map((s) => (s === aSeat ? policyA : policyB));
    const claimPolicies = [0, 1, 2, 3].map((s) => (s === aSeat ? claimA : claimB));
    const game = new Game({
      seed: 500000 + g * 104729, dealer: (g >> 2) % 4, humanSeat: -1, policies, claimPolicies,
    });
    game.run();
    games++;
    if (game.result.type === 'draw') draws++;
    else if (game.result.winner === aSeat) winsA[game.result.winner]++;
  }
  const w = winsA.reduce((a, b) => a + b, 0);
  // 每家应得 ~25%
  return { rate: (w / games) * 100, games, draws, seatWins: winsA };
}

const N = Number(process.argv[2] || 240);
console.log(`每组 ${N} 局，A 座位轮换\n`);

const a1 = run(aiChooseDiscard, aiChooseDiscard, aiClaim, aiClaim, N);
console.log(`基准（4 家同策略）: A 胜率 ${a1.rate.toFixed(1)}%  流局 ${a1.draws}`);

const a2 = run(aiChooseDiscard, randomPolicy, aiClaim, aiClaim, N);
console.log(`A=AI  vs  B=随机出牌: A 胜率 ${a2.rate.toFixed(1)}%  (应显著 >25%)`);

const a3 = run(aiChooseDiscard, shantenOnlyPolicy, aiClaim, aiClaim, N);
console.log(`A=AI  vs  B=只看向听: A 胜率 ${a3.rate.toFixed(1)}%`);

const a4 = run(aiChooseDiscard, aiChooseDiscard, loosePong, neverPong, N);
console.log(`A=宽松碰 vs B=从不碰: A 胜率 ${a4.rate.toFixed(1)}%`);

const a5 = run(aiChooseDiscard, aiChooseDiscard, neverPong, aiClaim, N);
console.log(`A=从不碰 vs B=AI 碰牌判断: A 胜率 ${a5.rate.toFixed(1)}%`);
