/* 判题层：把题库场景变成引擎可算的 view，并算出标准答案与全部候选数据 */
import {
  NT, JOKER, TILE_CN, analyze, winningTiles, shanten, remainingCopies,
} from './rules.mjs';
import {
  rankDiscards, aiClaim, aiSelfKong, robRisk, decisionScore, estimateWinRate, kongOutlook, POLICY,
} from './game.mjs';

export function parseTile(s) {
  const d = +s[0];
  const base = s[1] === 'p' ? 0 : s[1] === 's' ? 9 : 18;
  return base + d - 1;
}

export function parseHand(str) {
  const c = new Uint8Array(NT);
  let digits = [];
  for (const ch of str.replace(/\s/g, '')) {
    if (ch >= '1' && ch <= '9') { digits.push(+ch); continue; }
    const base = ch === 'p' ? 0 : ch === 's' ? 9 : ch === 'z' ? 18 : -1;
    if (base < 0) throw new Error('bad tile char ' + ch);
    for (const d of digits) c[base + d - 1]++;
    digits = [];
  }
  return c;
}

export function tileCount(c) {
  let n = 0;
  for (let t = 0; t < NT; t++) n += c[t];
  return n;
}

export function scenarioView(q) {
  const hand = parseHand(q.hand);
  const melds = [[], [], [], []];
  for (const [kind, s] of q.melds || []) melds[0].push({ kind, tile: parseTile(s), from: 0 });
  const discards = q.discards
    ? q.discards.map((row) => row.slice())
    : [[], [], [], []];

  const visible = new Uint8Array(NT);
  for (let t = 0; t < NT; t++) visible[t] += hand[t];
  for (let s = 0; s < 4; s++) {
    for (const d of discards[s]) visible[d]++;
    for (const m of melds[s]) visible[m.tile] += m.kind === 'kong' ? 4 : 3;
  }
  return {
    seat: 0, dealer: 0, hand, melds, discards, visible,
    turnCount: q.turn || 5,
    wallLeft: q.wallLeft || Math.max(4, 100 - 13 * 4 - 14 - (q.discards ? q.discards.flat().length : 0)),
    lastDiscard: q.claim ? { tile: parseTile(q.claim), from: q.from } : null,
  };
}

export const shName = (n) => (n < 0 ? '已和' : n === 0 ? '听牌' : `${n} 向听`);

function handSummary(view) {
  const meldCount = view.melds[0].length;
  const a = analyze(view.hand, 0, meldCount, view.visible);
  return { ...a, meldCount };
}

/* 碰完之后还要打一张：找出最好的那张 */
function bestAfterMeld(view, hand, meldCount) {
  let best = null;
  for (let t = 0; t < NT; t++) {
    if (t === JOKER || hand[t] === 0) continue;
    const h = hand.slice();
    h[t]--;
    const a = analyze(h, 0, meldCount, view.visible);
    const f = { ...a, turn: view.turnCount, meldCount, wallLeft: view.wallLeft };
    const v = decisionScore(f, POLICY);
    if (!best || v > best.value) best = { ...a, tile: t, value: v, rate: estimateWinRate(f) };
  }
  return best;
}

export function evaluateQuestion(q) {
  const view = scenarioView(q);
  const meldCount = view.melds[0].length;
  const base = { q, view, meldCount };

  if (q.kind === 'discard') {
    const ranked = rankDiscards(view);
    const opts = ranked.map((o) => ({
      tile: o.tile, shanten: o.shanten, waitTypes: o.waitTypes,
      waitCount: o.waitCount, ukeire: o.ukeire, rate: o.rate, value: o.value,
    }));
    if (view.hand[JOKER] > 0) {
      const h = view.hand.slice();
      h[JOKER]--;
      const a = analyze(h, 0, meldCount, view.visible);
      const f = { ...a, turn: view.turnCount, meldCount, wallLeft: view.wallLeft };
      opts.push({
        tile: JOKER, shanten: a.shanten, waitTypes: a.waitTypes, waitCount: a.waitCount,
        ukeire: a.ukeire, rate: estimateWinRate(f), value: decisionScore(f, POLICY), isJoker: true,
      });
    }
    opts.sort((x, y) => (y.value - x.value) || x.tile - y.tile);
    const best = opts[0].value;
    const answerTiles = opts
      .filter((o) => !o.isJoker && Math.abs(o.value - best) < 1e-6)
      .map((o) => o.tile);
    return { ...base, kind: 'discard', options: opts, answerTiles };
  }

  if (q.kind === 'waits') {
    const c = view.hand.slice();
    let jw = 0;
    if (c[JOKER]) { jw += c[JOKER]; c[JOKER] = 0; }
    const tiles = winningTiles(c, jw, meldCount);
    return { ...base, kind: 'waits', answerTiles: tiles };
  }

  if (q.kind === 'ukeire1') {
    const a = handSummary(view);
    const tiles = a.ukeireTiles.map((x) => x.tile);
    return { ...base, kind: 'ukeire1', answerTiles: tiles, summary: a };
  }

  if (q.kind === 'shanten') {
    const a = handSummary(view);
    return { ...base, kind: 'shanten', answerShanten: a.shanten, summary: a };
  }

  if (q.kind === 'rob') {
    const tile = parseTile(q.kong);
    const c = view.hand.slice();
    let jw = 0;
    if (c[JOKER]) { jw += c[JOKER]; c[JOKER] = 0; }
    const waits = winningTiles(c, jw, meldCount);
    const canRob = waits.includes(tile);
    return {
      ...base, kind: 'rob', tile, canRob, waits, from: q.from || 1,
      answerChoice: canRob ? 'rob' : 'pass',
      now: handSummary(view),
    };
  }

  if (q.kind === 'pong') {
    const tile = parseTile(q.claim);
    const cl = { tile, from: q.from || 1, canPong: true, canKong: false };
    const decision = aiClaim(view, cl);
    const now = handSummary(view);
    const after = view.hand.slice();
    after[tile] -= 2;
    const pongBest = bestAfterMeld(view, after, meldCount + 1);
    return {
      ...base, kind: 'pong', tile, decision,
      answerChoice: decision === 'pong' ? 'pong' : 'pass',
      now, pongBest,
    };
  }

  if (q.kind === 'kong') {
    const tile = parseTile(q.kong);
    const isAdd = (q.melds || []).some(([k, s]) => k === 'pung' && s === q.kong);
    const kongs = [{ kind: isAdd ? 'add' : 'ankong', tile }];
    const picked = aiSelfKong(view, kongs);
    const risk = isAdd ? robRisk(view, 0, tile) : 0;
    return {
      ...base, kind: 'kong', tile, isAdd, risk,
      answerChoice: picked ? 'kong' : 'pass',
      now: handSummary(view),
      kongBest: kongOutlook(view.hand, meldCount, view.visible, kongs[0], {
        turn: view.turnCount, wallLeft: view.wallLeft,
      }),
    };
  }

  throw new Error('unknown kind ' + q.kind);
}

/* 判分：userAnswer 为牌索引数组 / 选项字符串 */
export function judge(ev, userAnswer) {
  const k = ev.kind;
  if (k === 'discard') {
    return {
      ok: userAnswer.length === 1 && ev.answerTiles.includes(userAnswer[0]),
      partial: 0,
    };
  }
  if (k === 'waits') {
    const want = new Set(ev.answerTiles);
    const got = new Set(userAnswer);
    let hit = 0;
    let wrong = 0;
    for (const t of got) (want.has(t) ? hit++ : wrong++);
    return { ok: hit === want.size && wrong === 0, hit, total: want.size, wrong };
  }
  if (k === 'ukeire1') {
    return { ok: userAnswer.length === 1 && ev.answerTiles.includes(userAnswer[0]) };
  }
  if (k === 'shanten') {
    return { ok: userAnswer === ev.answerShanten };
  }
  return { ok: userAnswer === ev.answerChoice };
}
