import { shanten, winningTiles, analyze, mulberry32, fullDeck, shuffle, newCounts, visibleCounts, isWin } from '../src/rules.mjs';

const rng = mulberry32(5);
const deck = fullDeck();
const hands = [];
for (let i = 0; i < 200; i++) {
  const sh = shuffle(deck, rng);
  const c = newCounts();
  for (let k = 0; k < 13; k++) c[sh[k]]++;
  hands.push(c);
}
const vis = new Uint8Array(25);
for (let i = 0; i < 25; i++) vis[i] = 1;

function bench(name, fn, n = 2000) {
  const t0 = process.hrtime.bigint();
  let acc = 0;
  for (let i = 0; i < n; i++) acc += fn(hands[i % hands.length]);
  const t1 = process.hrtime.bigint();
  const us = Number(t1 - t0) / 1000 / n;
  console.log(`${name.padEnd(24)} ${us.toFixed(1)} µs/次  (acc ${acc})`);
}

bench('shanten', (c) => shanten(c, 0, 0), 3000);
bench('winningTiles', (c) => winningTiles(c, 0, 0).length, 3000);
bench('analyze(vis)', (c) => analyze(c, 0, 0, vis).ukeire, 2000);
bench('analyze(no vis)', (c) => analyze(c, 0, 0, null).shanten, 3000);

// 鬼牌场景
const jokers = hands.map((c) => { const x = c.slice(); x[24] = 2; x[0] = 0; return x; });
bench('shanten 2鬼', (c) => shanten(c, 0, 0), 3000);
