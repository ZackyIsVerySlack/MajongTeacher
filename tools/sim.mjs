import { Game, makeView, rankDiscards } from '../src/game.mjs';
import { analyze, NT, JOKER } from '../src/rules.mjs';
import fs from 'fs';

const N = Number(process.argv[2] || 200);
const collect = process.argv[3] !== 'nostat';
const CHECK = process.argv.includes('check');

const wins = [0, 0, 0, 0];
const robWins = [0, 0, 0, 0];
let draws = 0;
let turnsSum = 0, winsCount = 0;
const fanHist = {};
const act = { pong: 0, mingkong: 0, ankong: 0, addkong: 0, rob: 0 };
let decisions = 0;
const t0 = Date.now();
const rows = [];
let bad = 0;

function invariant(game, tag) {
  if (!CHECK) return;
  let total = 0;
  for (const p of game.players) {
    let n = 0;
    for (let t = 0; t < NT; t++) n += p.hand[t];
    total += n + p.discards.length;
    for (const m of p.melds) total += (m.kind === 'pung' ? 3 : 4);
    if (p.hand[JOKER] < 0) { bad++; console.log('鬼牌负数', tag); }
    for (const m of p.melds) if (m.tile === JOKER) { bad++; console.log('鬼牌进了副露', tag); }
    if (n > 14) { bad++; console.log('手牌过多', n, tag); }
  }
  total += game.wallLeft();
  if (total !== 100) { bad++; console.log('总牌数不对', total, tag); }
}

for (let g = 0; g < N; g++) {
  const dealer = (g * 3 + 1) % 4;
  const seed = (g * 2654435761 + 12345) >>> 0;
  const game = new Game({ seed, dealer, humanSeat: -1 });
  const bench = [];
  const origDoDiscard = game.doDiscard.bind(game);
  game.doDiscard = (p, t) => {
    if (collect) {
      const view = makeView(game, p);
      const v2 = view.hand.slice(); v2[t]--;
      const a = analyze(v2, 0, view.melds[p].length, view.visible);
      bench.push({
        seat: p,
        tenpai: a.shanten === 0 ? 1 : 0,
        waitN: a.waitCount,
        waitT: a.waitTypes,
        ukeire: a.ukeire,
        shanten: a.shanten,
        jokers: a.jokers,
        meld: view.melds[p].length,
        turn: game.turnCount,
        wall: game.wallLeft(),
        dealer: p === game.dealer ? 1 : 0,
      });
      decisions++;
    }
    origDoDiscard(p, t);
    invariant(game, 'discard');
  };
  const origPong = game.takePong.bind(game);
  game.takePong = (...a) => { act.pong++; return origPong(...a); };
  const origMK = game.takeMingKong.bind(game);
  game.takeMingKong = (...a) => { act.mingkong++; return origMK(...a); };
  const origSK = game.applySelfKong.bind(game);
  game.applySelfKong = (p, k) => { act[k.kind === 'ankong' ? 'ankong' : 'addkong']++; return origSK(p, k); };
  const origDW = game.declareWin.bind(game);
  game.declareWin = (p, f) => { if (f.rob) act.rob++; return origDW(p, f); };

  game.run();
  invariant(game, 'end');
  if (game.result.type === 'draw') draws++;
  else {
    const w = game.result.winner;
    wins[w]++;
    if (game.result.type === 'rob') robWins[w]++;
    turnsSum += game.turnCount;
    winsCount++;
    const f = game.result.fanInfo.fan;
    fanHist[f] = (fanHist[f] || 0) + 1;
    for (const b of bench) b.won = b.seat === w ? 1 : 0;
  }
  if (game.result.type === 'draw') for (const b of bench) b.won = 0;
  if (collect) for (const b of bench) rows.push(b);
}

const ms = Date.now() - t0;
console.log(`对局 ${N} 局，用时 ${(ms / 1000).toFixed(1)}s（${(ms / N).toFixed(0)}ms/局），决策 ${decisions} 次`);
console.log('各家自摸次数:', wins.join(' / '), ' 流局', draws, `(${((draws / N) * 100).toFixed(1)}%)`);
console.log('各家胜率:', wins.map((w) => ((w / N) * 100).toFixed(1) + '%').join(' / '));
console.log('行为统计:', JSON.stringify(act));
console.log('平均和牌巡目:', (turnsSum / Math.max(1, winsCount)).toFixed(1));
console.log('番数分布:', JSON.stringify(fanHist));
if (CHECK) console.log('不变量异常:', bad);

if (collect) {
  const feats = ['tenpai', 'waitN', 'waitT', 'ukeire', 'shanten', 'turn', 'meld', 'jokers', 'wall'];
  let w = [0, ...feats.map(() => 0)];
  const lr = 0.03;
  const norm = {};
  for (const f of feats) {
    const vals = rows.map((r) => r[f]);
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const sd = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length) || 1;
    norm[f] = { mean, sd };
  }
  const X = rows.map((r) => [1, ...feats.map((f) => (r[f] - norm[f].mean) / norm[f].sd)]);
  const y = rows.map((r) => r.won);
  for (let epoch = 0; epoch < 600; epoch++) {
    const grad = new Array(w.length).fill(0);
    for (let i = 0; i < X.length; i++) {
      let z = 0;
      for (let k = 0; k < w.length; k++) z += w[k] * X[i][k];
      const p = 1 / (1 + Math.exp(-z));
      const e = p - y[i];
      for (let k = 0; k < w.length; k++) grad[k] += e * X[i][k];
    }
    for (let k = 0; k < w.length; k++) w[k] -= (lr * grad[k]) / X.length;
  }
  const base = y.reduce((a, b) => a + b, 0) / y.length;
  const intercept = w[0] - feats.reduce((acc, f, i) => acc + (w[i + 1] * norm[f].mean) / norm[f].sd, 0);
  const coef = feats.map((f, i) => w[i + 1] / norm[f].sd);
  console.log(`\n样本 ${rows.length}，基础和牌率 ${(base * 100).toFixed(2)}%`);
  console.log('模型: b0=' + intercept.toFixed(4));
  feats.forEach((f, i) => console.log('  ' + f.padEnd(8), coef[i].toFixed(5)));

  const bins = Array.from({ length: 10 }, () => ({ p: 0, n: 0, w: 0 }));
  rows.forEach((r) => {
    let z = intercept;
    feats.forEach((f, k) => { z += coef[k] * r[f]; });
    const p = 1 / (1 + Math.exp(-z));
    const b = Math.min(9, Math.max(0, Math.floor(p * 10)));
    bins[b].p += p; bins[b].n++; bins[b].w += r.won;
  });
  console.log('分位校准（预测 vs 实际）:');
  bins.forEach((b, i) => { if (b.n) console.log(`  ${i * 10}-${i * 10 + 10}%: 预测 ${((b.p / b.n) * 100).toFixed(1)}% 实际 ${((b.w / b.n) * 100).toFixed(1)}% (n=${b.n})`); });
  fs.writeFileSync('D:/CustomTools/MJ/tools/fit-result.json', JSON.stringify({ feats, intercept, coef, base }, null, 2));
  console.log('已写入 tools/fit-result.json');
}
