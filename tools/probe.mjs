/* 出牌探针：给定手牌，打印每张候选牌的完整数据，用来设计题库 */
import { rankDiscards } from '../src/game.mjs';
import { analyze, winningTiles, shanten, NT, JOKER, TILE_CN } from '../src/rules.mjs';

export function parseHand(str) {
  const c = new Uint8Array(NT);
  let digits = [];
  for (const ch of str.replace(/\s/g, '')) {
    if (ch >= '1' && ch <= '9') { digits.push(+ch); continue; }
    const base = ch === 'p' ? 0 : ch === 's' ? 9 : ch === 'z' ? 18 : -1;
    if (base < 0) throw new Error('bad tile char ' + ch);
    for (const d of digits) {
      if (ch === 'z' && (d < 1 || d > 7)) throw new Error('bad honor ' + d);
      c[base + d - 1]++;
    }
    digits = [];
  }
  return c;
}

const nm = (t) => TILE_CN[t];

function probe(handStr, melds = 0, visArr = null) {
  const c = parseHand(handStr);
  const total = Array.from(c).reduce((a, b) => a + b, 0);
  const vis = new Uint8Array(NT);
  if (visArr) for (let t = 0; t < NT; t++) vis[t] += visArr[t];
  for (let t = 0; t < NT; t++) vis[t] += c[t];

  const view = {
    seat: 0, dealer: 0,
    hand: c,
    melds: [[], [], [], []],
    discards: [[], [], [], []],
    visible: vis,
    turnCount: 5, wallLeft: 40, lastDiscard: null,
  };
  for (let i = 0; i < melds; i++) view.melds[0].push({ kind: 'pong', tile: 0 });

  const sh = shanten(c.slice(), 0, melds);
  const a = analyze(c, 0, melds, vis);
  console.log(`\n手牌(${total}张, 副露${melds}): ${handStr}  → 向听 ${sh}`);
  if (sh === 0) console.log(`  听: ${a.waits.map(nm).join(' ')}  共 ${a.waitCount} 张`);
  else console.log(`  进张 ${a.ukeire} 张: ${a.ukeireTiles.map((x) => nm(x.tile) + 'x' + x.rem).join(' ')}`);

  if (total % 3 === 2) {
    const r = rankDiscards(view);
    for (const o of r.slice(0, 8)) {
      const w = o.shanten === 0 ? `听${o.waitTypes}种/${o.waitCount}张` : `进张${o.ukeire}`;
      console.log(`  打 ${nm(o.tile).padEnd(3, ' ')} 向听${o.shanten} ${w.padEnd(14, ' ')} 率${(o.rate * 100).toFixed(1)}% 值${o.value.toFixed(3)}${o === r[0] ? '  ★' : ''}`);
    }
    const v0 = r[0].value;
    const ties = r.filter((o) => Math.abs(o.value - v0) < 1e-9).map((o) => nm(o.tile));
    if (ties.length > 1) console.log(`  ⚠ 并列最优: ${ties.join(' ')}`);
  }
}

const hands = process.argv.slice(2);
if (hands.length) {
  for (const h of hands) probe(h);
} else {
  for (const h of [
    '123p456p789p11s23s',
    '123p456p789p11s23s7z',
    '112233p456p789p5s',
    '123p456p789p1s9s7z',
  ]) probe(h);
}
