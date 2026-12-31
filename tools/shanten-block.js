export function shanten(cIn, jokers, meldCount = 0) {
  const c = cIn.slice();
  let jw = jokers;
  if (c[24]) { jw += c[24]; c[24] = 0; }
  const maxSets = 4 - meldCount;
  let best = -99;

  const scoreOf = (sets, blocks, hasPair) => {
    const t = sets + meldCount + blocks;
    if (t > 5) return -99;
    let s = 2 * (sets + meldCount) + blocks;
    if (t >= 5 && !hasPair) s -= 1;
    return s;
  };

  let rem0 = 0;
  for (let i = 0; i < NT; i++) rem0 += c[i];
  rem0 += jw;

  function rec(i, sets, blocks, hasPair, j, rem) {
    const sc = scoreOf(sets, blocks, hasPair);
    if (sc > best) best = sc;
    if (best >= 9) return;
    const blocksLeft = 5 - (sets + meldCount + blocks);
    if (blocksLeft <= 0) return;

    // 上界剪枝：剩余牌最多还能凑出多少分
    let ub = 0;
    const maxS = Math.min(blocksLeft, maxSets - sets, (rem / 3) | 0);
    for (let s = 0; s <= maxS; s++) {
      const left = rem - 3 * s;
      const b = Math.min(blocksLeft - s, (left / 2) | 0);
      const v = 2 * s + b;
      if (v > ub) ub = v;
    }
    if (sc + ub <= best) return;

    while (i < NT && c[i] === 0) i++;
    if (i >= NT) {
      for (let s2 = 0; s2 <= 1; s2++) {
        if (sets + s2 > maxSets) continue;
        for (let b2 = 0; b2 <= 2; b2++) {
          if (3 * s2 + 2 * b2 > j) continue;
          if (!s2 && !b2) continue;
          const v2 = scoreOf(sets + s2, blocks + b2, hasPair || b2 > 0);
          if (v2 > best) best = v2;
        }
      }
      return;
    }

    const ci = c[i];

    // 刻子
    if (sets + 1 <= maxSets) {
      for (let real = Math.min(ci, 3); real >= 1; real--) {
        const need = 3 - real;
        if (need > j) continue;
        c[i] -= real;
        rec(i, sets + 1, blocks, hasPair, j - need, rem - 3);
        c[i] += real;
      }
    }

    // 顺子：窗口必须覆盖最低真牌，缺的张由鬼补
    if (sets + 1 <= maxSets) {
      if (j === 0) {
        if (canSeqStart(i) && c[i + 1] > 0 && c[i + 2] > 0) {
          c[i]--; c[i + 1]--; c[i + 2]--;
          rec(i, sets + 1, blocks, hasPair, 0, rem - 3);
          c[i]++; c[i + 1]++; c[i + 2]++;
        }
      } else {
        for (let w = Math.max(0, i - 2); w <= i; w++) {
          if (!canSeqStart(w)) continue;
          for (let mask = 0; mask < 8; mask++) {
            if (!((mask >> (i - w)) & 1)) continue;
            let need = 0, ok = true;
            for (let p = 0; p < 3; p++) {
              if ((mask >> p) & 1) { if (c[w + p] < 1) { ok = false; break; } }
              else need++;
            }
            if (!ok || need > j || need === 0) continue;
            for (let p = 0; p < 3; p++) if ((mask >> p) & 1) c[w + p]--;
            rec(i, sets + 1, blocks, hasPair, j - need, rem - 3);
            for (let p = 0; p < 3; p++) if ((mask >> p) & 1) c[w + p]++;
          }
        }
      }
    }

    // 对子：可作将，也可作等第三张的搭子
    if (ci >= 2) {
      c[i] -= 2;
      rec(i, sets, blocks + 1, true, j, rem - 2);
      if (!hasPair) rec(i, sets, blocks + 1, false, j, rem - 2);
      c[i] += 2;
    }
    if (j >= 1) {
      c[i] -= 1;
      rec(i, sets, blocks + 1, true, j - 1, rem - 2);
      if (!hasPair) rec(i, sets, blocks + 1, false, j - 1, rem - 2);
      c[i] += 1;
    }

    // 两面 / 坎张 / 边张
    if (canSeqStart(i)) {
      for (let d = 1; d <= 2; d++) {
        const nx = i + d;
        if (c[nx] > 0) {
          c[i]--; c[nx]--;
          rec(i, sets, blocks + 1, hasPair, j, rem - 2);
          c[i]++; c[nx]++;
        }
        if (j >= 1) {
          c[i]--;
          rec(i, sets, blocks + 1, hasPair, j - 1, rem - 2);
          c[i]++;
        }
      }
    }

    // 剩下的同种牌不可能再被用（含 i 的面子都以 i 为最低张，上面已穷举）
    const keep = c[i];
    c[i] = 0;
    rec(i, sets, blocks, hasPair, j, rem - keep);
    c[i] = keep;
  }

  rec(0, 0, 0, false, jw, rem0);
  let s = 8 - best;

  if (meldCount === 0) {
    let pairs = 0, singles = 0;
    for (let i = 0; i < NT; i++) { pairs += c[i] >> 1; singles += c[i] & 1; }
    const useJ = Math.min(singles, jw);
    let p7 = pairs + useJ + ((jw - useJ) >> 1);
    const s7 = 6 - p7;
    if (s7 < s) s = s7;
  }
  return s < -1 ? -1 : s;
}
