/* =========================================================================
 * 广东100张 · 规则内核
 * 牌张：筒1-9（0..8）、条1-9（9..17）、东(18)南(19)西(20)北(21)、中(22)发(23)白(24)
 * 白板 = 鬼牌（通配），不能参与碰/杠，只能留在手里顶替任意牌
 * 规则：可碰、可杠、只能自摸胡 + 抢杠胡；不能吃、不能点炮胡
 * ========================================================================= */

export const NT = 25;
export const JOKER = 24;

export const TILE_CN = [
  '一筒', '二筒', '三筒', '四筒', '五筒', '六筒', '七筒', '八筒', '九筒',
  '一条', '二条', '三条', '四条', '五条', '六条', '七条', '八条', '九条',
  '东风', '南风', '西风', '北风', '红中', '发财', '白板',
];
export const TILE_SHORT = [
  '1筒', '2筒', '3筒', '4筒', '5筒', '6筒', '7筒', '8筒', '9筒',
  '1条', '2条', '3条', '4条', '5条', '6条', '7条', '8条', '9条',
  '东', '南', '西', '北', '中', '发', '白',
];
const HONOR_CN = ['东', '南', '西', '北', '中', '发', '白'];

export const isHonor = (t) => t >= 18;
export const suitOf = (t) => (t < 9 ? 0 : t < 18 ? 1 : 2); // 0=筒 1=条 2=字
export const rankOf = (t) => (t < 18 ? (t % 9) + 1 : 0);
const canSeqStart = (i) => i < 18 && i % 9 <= 6;

export function tileName(t) {
  return TILE_CN[t] || '?';
}

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function fullDeck() {
  const d = [];
  for (let t = 0; t < NT; t++) for (let k = 0; k < 4; k++) d.push(t);
  return d;
}

export function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
  }
  return a;
}

export const newCounts = () => new Uint8Array(NT);

function firstNonZero(c) {
  for (let i = 0; i < NT; i++) if (c[i]) return i;
  return -1;
}

/* ---------------------------- 胡牌判定 ---------------------------- */
// c: 手牌计数（c[24] 必须为 0），jokers: 鬼牌张数
// 结构：4 组面子 + 1 对将；杠算 1 组面子（meldCount 已固定的面子数）

function winDFS(c, j, sets, pairs) {
  if (sets === 0 && pairs === 0) return j === 0 && firstNonZero(c) === -1;
  const i = firstNonZero(c);
  if (i === -1) return j === sets * 3 + pairs * 2;

  const ci = c[i];
  // 1) 刻子（真牌 + 鬼补）
  if (sets > 0) {
    for (let real = Math.min(ci, 3); real >= 1; real--) {
      const need = 3 - real;
      if (need > j) continue;
      c[i] -= real;
      const ok = winDFS(c, j - need, sets - 1, pairs);
      c[i] += real;
      if (ok) return true;
    }
  }
  // 2) 顺子：窗口必须覆盖最低真牌 i（鬼可以补在 i 的下方，如 8条9条+鬼=789条）
  if (sets > 0) {
    for (let w = Math.max(0, i - 2); w <= i; w++) {
      if (!canSeqStart(w)) continue;
      for (let mask = 0; mask < 8; mask++) {
        if (!((mask >> (i - w)) & 1)) continue;
        let need = 0, ok = true;
        for (let p = 0; p < 3; p++) {
          if ((mask >> p) & 1) { if (c[w + p] < 1) { ok = false; break; } }
          else need++;
        }
        if (!ok || need > j) continue;
        for (let p = 0; p < 3; p++) if ((mask >> p) & 1) c[w + p]--;
        const res = winDFS(c, j - need, sets - 1, pairs);
        for (let p = 0; p < 3; p++) if ((mask >> p) & 1) c[w + p]++;
        if (res) return true;
      }
    }
  }
  // 3) 将
  if (pairs > 0) {
    if (ci >= 2) {
      c[i] -= 2;
      const ok = winDFS(c, j, sets, pairs - 1);
      c[i] += 2;
      if (ok) return true;
    }
    if (ci >= 1 && j >= 1) {
      c[i] -= 1;
      const ok = winDFS(c, j - 1, sets, pairs - 1);
      c[i] += 1;
      if (ok) return true;
    }
    if (j >= 2) {
      if (winDFS(c, j - 2, sets, pairs - 1)) return true;
    }
  }
  return false;
}

export function isSevenPairs(c, jokers) {
  let pairs = 0, singles = 0;
  for (let i = 0; i < NT; i++) {
    pairs += c[i] >> 1;
    singles += c[i] & 1;
  }
  if (singles > jokers) return false;
  pairs += singles;                       // 每张单牌配一只鬼成对
  pairs += (jokers - singles) >> 1;       // 多余的鬼两两成对
  return pairs === 7;
}

// 14 张（或 3*(4-meldCount)+2 张）是否成胡
export function isWin(cIn, jokers, meldCount) {
  const c = cIn[24] ? (() => { const x = cIn.slice(); x[24] = 0; return x; })() : cIn;
  const jw = jokers + (cIn[24] || 0);
  if (meldCount === 0 && isSevenPairs(c, jw)) return true;
  return winDFS(c.slice(), jw, 4 - meldCount, 1);
}

/* ---------------------------- 听牌 ---------------------------- */
// 13 张手牌（3*(4-meldCount)+1）听哪些牌
export function winningTiles(cIn, jokers, meldCount) {
  const c = cIn.slice();
  let jw = jokers;
  if (c[24]) { jw += c[24]; c[24] = 0; }
  const out = [];
  for (let t = 0; t < NT; t++) {
    if (t === JOKER) {
      if (jw < 4 && isWin(c, jw + 1, meldCount)) out.push(t);
      continue;
    }
    if (c[t] >= 4) continue;
    c[t]++;
    const ok = isWin(c, jw, meldCount);
    c[t]--;
    if (ok) out.push(t);
  }
  return out;
}

/* ---------------------------- 向听数 ---------------------------- */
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
            if (!ok || need > j) continue;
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

/* ---------------------------- 可见张 / 残张 ---------------------------- */
// vis[t] = 已公开（牌河 + 副露 + 自己的手牌）的该牌张数
export function visibleCounts(seat, players) {
  const vis = new Uint8Array(NT);
  for (let s = 0; s < 4; s++) {
    const p = players[s];
    for (const t of p.discards) vis[t]++;
    for (const m of p.melds) vis[m.tile] += (m.kind === 'pung' ? 3 : 4);
  }
  const own = players[seat].hand;
  for (let t = 0; t < NT; t++) vis[t] += own[t];
  return vis;
}

export function remainingCopies(t, vis) {
  return Math.max(0, 4 - vis[t]);
}

/* ---------------------------- 手牌分析 ---------------------------- */
// 返回 13 张手牌的完整分析，教学面板和 AI 共用同一套口径
export function analyze(cIn, jokers, meldCount, vis, opts = {}) {
  const c = cIn.slice();
  let jw = jokers;
  if (c[24]) { jw += c[24]; c[24] = 0; }
  const sh = shanten(c, jw, meldCount);
  const out = { shanten: sh, waits: [], waitCount: 0, waitTypes: 0, ukeireTiles: [], ukeire: 0, jokers: jw };

  if (sh === 0) {
    const waits = winningTiles(c, jw, meldCount);
    let cnt = 0;
    for (const t of waits) cnt += vis ? remainingCopies(t, vis) : 4;
    out.waits = waits;
    out.waitCount = cnt;
    out.waitTypes = waits.length;
    return out;
  }
  if (sh > 0 && vis) {
    // 有效进张：摸到后向听数下降（含直接听牌/胡牌）
    const cands = [];
    const withJoker = jw > 0;
    for (let t = 0; t < NT; t++) {
      if (t === JOKER) { if (jw < 4) cands.push(t); continue; }
      if (c[t] >= 4) continue;
      if (!withJoker) {
        // 只有靠近现有牌的牌才可能有用（字牌只可能靠自己成对/成刻）
        if (isHonor(t)) {
          if (c[t] === 0) continue;
        } else {
          let near = false;
          for (let d = -2; d <= 2 && !near; d++) {
            const u = t + d;
            if (u < 0 || u >= NT) continue;
            if (suitOf(u) !== suitOf(t)) continue;
            if (c[u] > 0) near = true;
          }
          if (!near) continue;
        }
      }
      cands.push(t);
    }
    let total = 0;
    const tiles = [];
    for (const t of cands) {
      let s2;
      if (t === JOKER) s2 = shanten(c, jw + 1, meldCount);
      else { c[t]++; s2 = shanten(c, jw, meldCount); c[t]--; }
      if (s2 < sh) {
        const rem = vis ? remainingCopies(t, vis) : 4;
        if (rem > 0) { total += rem; tiles.push({ tile: t, rem }); }
      }
    }
    out.ukeire = total;
    out.ukeireTiles = tiles;
  }
  return out;
}

/* ---------------------------- 番型 ---------------------------- */
function handTiles(cnt, melds) {
  const arr = [];
  for (let t = 0; t < NT; t++) for (let k = 0; k < cnt[t]; k++) arr.push(t);
  for (const m of melds) for (let k = 0; k < (m.kind === 'pung' ? 3 : 4); k++) arr.push(m.tile);
  return arr;
}

function allTriplets(c, jokers, meldCount) {
  const cc = c.slice();
  function rec(sets, pairs, j) {
    if (sets === 0 && pairs === 0) return j === 0 && firstNonZero(cc) === -1;
    const i = firstNonZero(cc);
    if (i === -1) return j === sets * 3 + pairs * 2;
    const ci = cc[i];
    if (sets > 0) {
      for (let real = Math.min(ci, 3); real >= 1; real--) {
        const need = 3 - real;
        if (need > j) continue;
        cc[i] -= real;
        const ok = rec(sets - 1, pairs, j - need);
        cc[i] += real;
        if (ok) return true;
      }
    }
    if (pairs > 0) {
      if (ci >= 2) { cc[i] -= 2; const ok = rec(sets, pairs - 1, j); cc[i] += 2; if (ok) return true; }
      if (ci >= 1 && j >= 1) { cc[i] -= 1; const ok = rec(sets, pairs - 1, j - 1); cc[i] += 1; if (ok) return true; }
      if (j >= 2) { if (rec(sets, pairs - 1, j - 2)) return true; }
    }
    return false;
  }
  return rec(4 - meldCount, 1, jokers);
}

export function computeFan(cIn, jokers, melds, flags = {}) {
  const c = cIn.slice();
  let jw = jokers;
  if (c[24]) { jw += c[24]; c[24] = 0; }
  const tiles = handTiles(c, melds);
  const list = [];
  let fan = 0;

  const suits = new Set();
  let hasHonor = false, hasSuit = false;
  for (const t of tiles) {
    if (isHonor(t)) hasHonor = true; else { hasSuit = true; suits.add(suitOf(t)); }
  }
  const seven = melds.length === 0 && isSevenPairs(c, jw);

  if (!hasSuit && hasHonor) { list.push({ name: '字一色', fan: 6 }); fan += 6; }
  else if (hasSuit && !hasHonor && suits.size === 1) { list.push({ name: '清一色', fan: 4 }); fan += 4; }
  else if (hasSuit && hasHonor && suits.size === 1) { list.push({ name: '混一色', fan: 2 }); fan += 2; }

  if (seven) { list.push({ name: '七小对', fan: 3 }); fan += 3; }
  else if (!list.some((x) => x.name === '字一色') && allTriplets(c, jw, melds.length)) {
    list.push({ name: '碰碰胡', fan: 2 }); fan += 2;
  }

  if (flags.tsumo) { list.push({ name: '自摸', fan: 1 }); fan += 1; }
  if (flags.kongFlower) { list.push({ name: '杠上开花', fan: 1 }); fan += 1; }
  if (flags.rob) { list.push({ name: '抢杠胡', fan: 1 }); fan += 1; }
  if (jw >= 4) { list.push({ name: '四鬼加倍', fan: 0, mult: 2 }); }

  if (fan === 0) { list.push({ name: '鸡胡', fan: 1 }); fan = 1; }

  let mult = 1;
  for (const x of list) if (x.mult) mult *= x.mult;
  return { fan, list, mult, score: fan * mult };
}
