import { NT, JOKER, isWin, shanten, winningTiles } from '../src/rules.mjs';

function parse(s) {
  const c = new Uint8Array(NT);
  for (let i = 0; i < s.length; i++) c[i] = +s[i];
  return c;
}
const names = ['1筒', '2筒', '3筒', '4筒', '5筒', '6筒', '7筒', '8筒', '9筒', '1条', '2条', '3条', '4条', '5条', '6条', '7条', '8条', '9条', '东', '南', '西', '北', '中', '发', '白'];
function show(c) {
  const out = [];
  for (let i = 0; i < NT; i++) for (let k = 0; k < c[i]; k++) out.push(names[i]);
  return out.join(' ');
}

// 参照：无鬼标准判定
function refPlain(c, sets, pairs) {
  if (sets === 0 && pairs === 0) { for (let i = 0; i < NT; i++) if (c[i]) return false; return true; }
  let i = -1;
  for (let k = 0; k < NT; k++) if (c[k]) { i = k; break; }
  if (i < 0) return false;
  if (sets > 0) {
    if (c[i] >= 3) { c[i] -= 3; if (refPlain(c, sets - 1, pairs)) { c[i] += 3; return true; } c[i] += 3; }
    if (i < 18 && i % 9 <= 6 && c[i + 1] > 0 && c[i + 2] > 0) {
      c[i]--; c[i + 1]--; c[i + 2]--;
      const r = refPlain(c, sets - 1, pairs);
      c[i]++; c[i + 1]++; c[i + 2]++;
      if (r) return true;
    }
  }
  if (pairs > 0 && c[i] >= 2) { c[i] -= 2; if (refPlain(c, sets, pairs - 1)) { c[i] += 2; return true; } c[i] += 2; }
  return false;
}
function refWin(c) { return refPlain(c.slice(), 4, 1); }

const cases = [
  ['0002000030200000002000120', 2],
  ['0210002000000200000222000', 1],
  ['0000101110111000110000000', 2],
];

for (const [s, jw] of cases) {
  const c = parse(s);
  console.log('--- 手牌:', show(c), '鬼:', jw);
  console.log('    我的判定:', isWin(c, jw, 0), ' 参照:', bruteFind(c, jw));
}

function bruteFind(c, jw) {
  const base = c.slice();
  const arr = [];
  const rec = (k) => {
    if (k === jw) {
      const t = base.slice();
      for (const x of arr) { if (t[x] >= 4) return null; t[x]++; }
      if (refWin(t)) return arr.map((x) => names[x]).join('+');
      return null;
    }
    for (let x = 0; x < NT; x++) {
      if (x === JOKER) continue;
      arr.push(x);
      const r = rec(k + 1);
      arr.pop();
      if (r) return r;
    }
    return null;
  };
  return rec(0);
}
