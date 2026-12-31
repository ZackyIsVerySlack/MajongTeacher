/* 规则内核验证：用暴力枚举（把鬼牌替换成所有可能的牌）作为独立参照 */
import {
  NT, JOKER, isWin, isSevenPairs, winningTiles, shanten, mulberry32,
  fullDeck, shuffle, newCounts, visibleCounts, analyze,
} from '../src/rules.mjs';

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) pass++;
  else { fail++; console.log('  ✗ ' + msg); }
}

/* ---- 参照实现：无鬼牌的标准胡牌判定（只靠“最小牌必须被使用”） ---- */
function refPlain(c, sets, pairs) {
  if (sets === 0 && pairs === 0) {
    for (let i = 0; i < NT; i++) if (c[i]) return false;
    return true;
  }
  let i = -1;
  for (let k = 0; k < NT; k++) if (c[k]) { i = k; break; }
  if (i < 0) return false;
  if (sets > 0) {
    if (c[i] >= 3) {
      c[i] -= 3;
      if (refPlain(c, sets - 1, pairs)) { c[i] += 3; return true; }
      c[i] += 3;
    }
    if (i < 18 && i % 9 <= 6 && c[i + 1] > 0 && c[i + 2] > 0) {
      c[i]--; c[i + 1]--; c[i + 2]--;
      const r = refPlain(c, sets - 1, pairs);
      c[i]++; c[i + 1]++; c[i + 2]++;
      if (r) return true;
    }
  }
  if (pairs > 0 && c[i] >= 2) {
    c[i] -= 2;
    if (refPlain(c, sets, pairs - 1)) { c[i] += 2; return true; }
    c[i] += 2;
  }
  return false;
}

function refWin(c, meldCount) {
  const cc = c.slice();
  if (meldCount === 0) {
    let pairs = 0, singles = 0;
    for (let i = 0; i < NT; i++) { pairs += cc[i] >> 1; singles += cc[i] & 1; }
    if (singles === 0 && pairs === 7) return true;
  }
  return refPlain(cc, 4 - meldCount, 1);
}

// 把 jw 张鬼牌的所有替换可能(cost 25^jw)枚举出来做参照
function bruteWin(c, jw, meldCount) {
  if (jw === 0) return refWin(c, meldCount);
  const base = c.slice();
  const rec = (k, arr) => {
    if (k === jw) {
      const t = base.slice();
      for (const x of arr) { if (t[x] >= 4) return false; t[x]++; }
      return refWin(t, meldCount);
    }
    for (let x = 0; x < NT; x++) {
      if (x === JOKER) continue;
      arr.push(x);
      if (rec(k + 1, arr)) { arr.pop(); return true; }
      arr.pop();
    }
    return false;
  };
  return rec(0, []);
}

function countsOf(tiles) {
  const c = newCounts();
  for (const t of tiles) c[t]++;
  return c;
}

/* ---- 1. 基本牌张 ---- */
{
  const d = fullDeck();
  ok(d.length === 100, '总牌数应为 100，实际 ' + d.length);
  const cnt = new Array(NT).fill(0);
  for (const t of d) cnt[t]++;
  ok(cnt.every((x) => x === 4), '每种 4 张');
  ok(cnt[24] === 4, '白板 4 张');
}

/* ---- 2. 手写牌型 ---- */
{
  const P = (s) => s;
  // 123筒 456筒 789筒 123条 东东
  let c = countsOf([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 18, 18]);
  ok(isWin(c, 0, 0), '平胡牌型应成胡');

  // 缺将
  c = countsOf([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 18, 19]);
  ok(!isWin(c, 0, 0), '无将不成胡');

  // 鬼牌补将
  c = countsOf([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 18]);
  ok(isWin(c, 1, 0), '1 鬼补将应成胡');

  // 七小对
  c = countsOf([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 18, 18]);
  ok(isWin(c, 0, 0), '七小对成胡');

  // 七小对 + 鬼
  c = countsOf([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 18]);
  ok(isWin(c, 1, 0), '六对半 + 鬼成胡');

  // 一碰副露 + 11 张手牌
  c = countsOf([0, 1, 2, 3, 4, 5, 6, 7, 8, 18, 18]);
  ok(isWin(c, 0, 1), '1 副露 + 11 张手牌成胡');

  // 四鬼牌自身不当牌用（4 张鬼 + 10 张手牌，需 3 面子+将）
  c = countsOf([0, 1, 2, 3, 4, 5, 6, 7, 18, 19]);
  ok(isWin(c, 4, 0), '4 鬼 + 10 张真牌可成胡');

  // 全鬼 13 张 + 1 张真牌：4 鬼做 1 面子 + 1 将，其余真牌不够
  c = countsOf([0]);
  ok(!isWin(c, 4, 0), '4 鬼 + 单张真牌不成胡（牌数不足）');
}

/* ---- 3. 与暴力参照对拍 ---- */
{
  const rng = mulberry32(20261231);
  const deck = fullDeck();
  let cases = 0, mismatch = 0;
  for (let iter = 0; iter < 4000; iter++) {
    const sh = shuffle(deck, rng);
    const meldCount = iter % 5 === 0 ? 1 : 0;
    const need = 3 * (4 - meldCount) + 2;
    const c = newCounts();
    let jw = 0;
    for (let k = 0; k < need; k++) {
      const t = sh[k];
      if (t === JOKER) jw++; else c[t]++;
    }
    if (jw > 2) continue;              // 暴力枚举 25^jw，限制在 2 张以内
    cases++;
    const a = isWin(c, jw, meldCount);
    const b = bruteWin(c, jw, meldCount);
    if (a !== b) {
      mismatch++;
      if (mismatch <= 3) console.log('    胡牌判定不一致', c.join(''), '鬼', jw, 'meld', meldCount, '我的', a, '参照', b);
    }
  }
  ok(mismatch === 0, `胡牌判定与暴力参照不一致 ${mismatch}/${cases}`);
  console.log(`  · 对拍样本 ${cases}`);
}

/* ---- 4. 听牌 ---- */
{
  // 123筒 456筒 789筒 + 1条1条2条3条 → 听 1条 / 4条（单吊改两面）
  const c = countsOf([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 9, 10, 11]);
  const w = winningTiles(c, 0, 0);
  ok(w.includes(12), '123.456.789筒 + 11条23条 应听 4条，实际 ' + w.join(','));
  ok(w.includes(9), '同时应听 1条（单吊）');
  ok(isWin(countsOf([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 9, 10, 11, 12]), 0, 0), '补 4条 成胡');
}

/* ---- 5. 向听数合理性 ---- */
{
  const mk = (tiles) => countsOf(tiles);
  ok(shanten(mk([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 9, 10, 11]), 0, 0) === 0, '听牌手应为 0 向听');
  ok(shanten(mk([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]), 0, 0) === 0, '四面子+单张 = 听牌');
  const s1 = shanten(mk([0, 2, 4, 6, 8, 9, 11, 13, 15, 17, 18, 20, 22]), 0, 0);
  ok(s1 >= 3, '散牌应向听偏大，实际 ' + s1);
  ok(shanten(mk([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]), 1, 0) === 0 || shanten(mk([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]), 1, 0) === 0, '12 张 + 1 鬼应听牌或更好');
}

/* ---- 6. 向听数：与“距离听牌”暴力法抽查（只查 0/1/2 向听区间） ---- */
{
  const rng = mulberry32(7);
  const deck = fullDeck();
  function isTenpai(c, jw, meldCount) {
    return winningTiles(c, jw, meldCount).length > 0;
  }
  // 距离 0/1/2 的暴力：替换 k 张牌后能否听牌
  function bruteShanten(c, jw, meldCount, maxK = 2) {
    if (isTenpai(c, jw, meldCount)) return 0;
    const types = [];
    for (let t = 0; t < NT; t++) if (c[t] > 0 && t !== JOKER) types.push(t);
    for (let k = 1; k <= maxK; k++) {
      // 依次删 k 张（组合），再补 k 张（可重复）
      const recDel = (idx, removed, cur) => {
        if (removed === k) {
          // 枚举补充
          const recAdd = (n, cc) => {
            if (n === 0) return isTenpai(cc, jw, meldCount);
            for (let t = 0; t < NT; t++) {
              if (t === JOKER) continue;
              if (cc[t] >= 4) continue;
              cc[t]++;
              const r = recAdd(n - 1, cc);
              cc[t]--;
              if (r) return true;
            }
            return false;
          };
          return recAdd(k, cur.slice());
        }
        for (let i = idx; i < types.length; i++) {
          const t = types[i];
          if (cur[t] <= 0) continue;
          cur[t]--;
          if (recDel(i, removed + 1, cur)) { cur[t]++; return true; }
          cur[t]++;
        }
        return false;
      };
      if (recDel(0, 0, c.slice())) return k;
    }
    return 99;
  }

  let checked = 0, bad = 0;
  for (let iter = 0; iter < 400; iter++) {
    const meldCount = iter % 4 === 0 ? 1 : 0;
    const need = 3 * (4 - meldCount) + 1;
    const sh = shuffle(deck, rng);
    const c = newCounts();
    for (let k = 0; k < need; k++) {
      const t = sh[k];
      if (c[t] >= 4) continue;
      c[t]++;
    }
    const total = Array.from(c).reduce((a, b) => a + b, 0);
    if (total !== need) continue;
    const s = shanten(c, 0, meldCount);
    if (s > 2) continue;
    checked++;
    const b = bruteShanten(c, 0, meldCount, s + 1);
    if (b !== s) {
      bad++;
      if (bad <= 3) console.log('    向听不一致', c.join(''), 'meld', meldCount, 'calc', s, 'brute', b);
    }
  }
  ok(bad === 0, `向听数与暴力距离不一致 ${bad}/${checked}`);
  console.log(`  · 向听抽查 ${checked} 手`);
}

/* ---- 7. 性能 ---- */
{
  const rng = mulberry32(99);
  const deck = fullDeck();
  const t0 = Date.now();
  let n = 0;
  for (let i = 0; i < 300; i++) {
    const sh = shuffle(deck, rng);
    const c = newCounts();
    for (let k = 0; k < 13; k++) c[sh[k]]++;
    winningTiles(c, 0, 0);
    shanten(c, 0, 0);
    analyze(c, 0, 0, null);
    n++;
  }
  const ms = Date.now() - t0;
  console.log(`  · ${n} 手牌 全量分析 ${ms}ms（平均 ${(ms / n).toFixed(2)}ms/手）`);
  ok(ms / n < 40, '单手分析耗时可接受');
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
