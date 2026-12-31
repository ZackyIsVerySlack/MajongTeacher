/* 决策权重锦标赛：4 个候选权重两两对拍，选胜率最高的那套 */
import { Game, makeAiDiscard, makeAiClaim, POLICY } from '../src/game.mjs';

const CAND = {
  A: { ...POLICY },
  B: { tenpai: 2.2, waitN: 0.022, waitT: 0.04, ukeire: 0.012, shanten: -0.5, turn: 0, meld: 0, joker: 0, wall: 0 },
  C: { tenpai: 2.6, waitN: 0.030, waitT: 0.06, ukeire: 0.008, shanten: -0.6, turn: 0, meld: 0, joker: 0, wall: 0 },
  D: { tenpai: 1.2, waitN: 0.014, waitT: 0.02, ukeire: 0.040, shanten: -1.2, turn: 0, meld: 0, joker: 0, wall: 0 },
  E: { tenpai: 1.9, waitN: 0.018, waitT: 0.05, ukeire: 0.030, shanten: -1.0, turn: 0, meld: 0, joker: 0, wall: 0 },
};

function duel(nameA, nameB, N) {
  const pa = makeAiDiscard(CAND[nameA]);
  const ca = makeAiClaim(CAND[nameA]);
  const pb = makeAiDiscard(CAND[nameB]);
  const cb = makeAiClaim(CAND[nameB]);
  let winA = 0, draws = 0, games = 0, turns = 0;
  for (let g = 0; g < N; g++) {
    const aSeat = g % 4;
    const policies = [0, 1, 2, 3].map((s) => (s === aSeat ? pa : pb));
    const claimPolicies = [0, 1, 2, 3].map((s) => (s === aSeat ? ca : cb));
    const game = new Game({
      seed: 900000 + g * 15485863, dealer: (g >> 2) % 4, humanSeat: -1, policies, claimPolicies,
    });
    game.run();
    games++;
    if (game.result.type === 'draw') draws++;
    else { if (game.result.winner === aSeat) winA++; turns += game.turnCount; }
  }
  return { rate: (winA / games) * 100, draws: (draws / games) * 100, games };
}

const N = Number(process.argv[2] || 200);
const names = Object.keys(CAND);
console.log(`每组 ${N} 局\n`);
const score = {};
for (const n of names) score[n] = { w: 0, n: 0, draws: 0 };
for (let i = 0; i < names.length; i++) {
  for (let j = i + 1; j < names.length; j++) {
    const a = names[i], b = names[j];
    const r1 = duel(a, b, N);
    const r2 = duel(b, a, N);
    const aRate = (r1.rate + (100 - r2.rate)) / 2;
    console.log(`${a} vs ${b}: ${a} ${r1.rate.toFixed(1)}% / 换座后 ${(100 - r2.rate).toFixed(1)}% → ${aRate.toFixed(1)}%  流局 ${r1.draws.toFixed(1)}%`);
    score[a].w += aRate; score[a].n++;
    score[b].w += (100 - aRate); score[b].n++;
    score[a].draws += r1.draws; score[b].draws += r2.draws;
  }
}
console.log('\n平均胜率排名:');
Object.entries(score).sort((x, y) => y[1].w / y[1].n - x[1].w / x[1].n)
  .forEach(([k, v]) => console.log(`  ${k}: ${(v.w / v.n).toFixed(1)}%  平均流局 ${(v.draws / v.n).toFixed(1)}%`));
