/* =========================================================================
 * 广东100张 · 对局引擎 + 决策 AI
 * 四个座位跑完全相同的策略函数，只拿得到「公开信息 + 自己的手牌」，
 * 不看牌墙顺序、不看别人手牌（makeView 是唯一的输入来源）。
 * ========================================================================= */

import {
  NT, JOKER, isWin, winningTiles, shanten, analyze, visibleCounts,
  remainingCopies, computeFan, tileName, mulberry32, fullDeck, shuffle, isHonor,
} from './rules.mjs';

/* ------------------------- 胜率估计模型 ------------------------- */
// 由 tools/fit.mjs 用 4 AI 自对局的真实结果标定（逻辑回归），
// 输入全部是任何人看得见的信息。
export const MODEL = {
  b0: -2.3191,
  tenpai: 0.27347,
  waitN: 0.02789,
  waitT: 0.06639,
  ukeire: 0.00285,
  shanten: -0.33754,
  turn: -0.13170,
  meld: 0.01736,
  joker: 0.67686,
  wall: 0.03349,
};

export function estimateWinRate(f, M = MODEL) {
  const x = M.b0
    + M.tenpai * (f.shanten === 0 ? 1 : 0)
    + M.waitN * Math.sqrt(Math.max(0, f.waitCount || 0))
    + M.waitT * (f.waitTypes || 0)
    + M.ukeire * Math.sqrt(Math.max(0, f.ukeire || 0))
    + M.shanten * Math.max(0, f.shanten || 0)
    + M.turn * (f.turn || 0)
    + M.meld * (f.meldCount || 0)
    + M.joker * (f.jokers || 0)
    + M.wall * (f.wallLeft || 0);
  return 1 / (1 + Math.exp(-x));
}

/* ------------------- 决策权重（锦标赛选出，见 tools/tourney.mjs） ------------------- */
export const POLICY = {
  tenpai: 1.90,
  waitN: 0.030,
  waitT: 0.070,
  ukeire: 0.100,
  shanten: -0.85,
  turn: 0,
  meld: 0,
  joker: 0,
  wall: 0,
};

export function decisionScore(f, W = POLICY) {
  return W.tenpai * (f.shanten === 0 ? 1 : 0)
    + W.waitN * (f.shanten === 0 ? Math.min(30, f.waitCount || 0) : 0)
    + W.waitT * (f.shanten === 0 ? (f.waitTypes || 0) : 0)
    + W.shanten * Math.max(0, f.shanten || 0)
    + W.ukeire * Math.sqrt(Math.max(0, f.ukeire || 0))
    + W.turn * (f.turn || 0)
    + W.meld * (f.meldCount || 0)
    + W.joker * (f.jokers || 0);
}

/* ------------------------- 视图（唯一信息入口） ------------------------- */
export function makeView(game, seat) {
  return {
    seat,
    dealer: game.dealer,
    hand: game.players[seat].hand.slice(),
    melds: game.players.map((p) => p.melds.map((m) => ({ ...m }))),
    discards: game.players.map((p) => p.discards.slice()),
    visible: visibleCounts(seat, game.players),
    turnCount: game.turnCount,
    wallLeft: game.wallLeft(),
    lastDiscard: game.lastDiscard ? { ...game.lastDiscard } : null,
  };
}

function ctxIgnore() {}

/* 被碰风险：别人打过的牌不会被碰，未见张越少越安全 */
function pongRisk(view, t, seat) {
  let risk = 0;
  for (let s = 0; s < 4; s++) {
    if (s === seat) continue;
    if (view.discards[s].includes(t)) continue;
    const unknown = 4 - view.visible[t];
    if (unknown >= 2) risk += unknown * 0.012;
  }
  return risk;
}

/* ------------------------- 打牌选择 ------------------------- */
export function rankDiscards(view, W = POLICY) {
  const seat = view.seat;
  const meldCount = view.melds[seat].length;
  const vis = view.visible;
  const out = [];
  for (let t = 0; t < NT; t++) {
    if (t === JOKER || view.hand[t] === 0) continue;
    const h = view.hand.slice();
    h[t]--;
    const a = analyze(h, 0, meldCount, vis);
    const feats = { ...a, turn: view.turnCount, meldCount, wallLeft: view.wallLeft };
    const score = decisionScore(feats, W);
    const rate = estimateWinRate(feats);
    const risk = pongRisk(view, t, seat);
    out.push({
      tile: t,
      shanten: a.shanten,
      waits: a.waits,
      waitCount: a.waitCount,
      waitTypes: a.waitTypes,
      ukeire: a.ukeire,
      ukeireTiles: a.ukeireTiles,
      jokers: a.jokers,
      rate,
      risk,
      score,
      value: score - risk * 0.6,
    });
  }
  out.sort((x, y) => (y.value - x.value) || x.tile - y.tile);
  return out;
}

export function aiChooseDiscard(view, W = POLICY) {
  const ranked = rankDiscards(view, W);
  if (!ranked.length) return -1;
  return ranked[0].tile;
}

export function makeAiDiscard(W) {
  return (view) => aiChooseDiscard(view, W);
}

/* 评估「手牌 = hand，副露 = meldCount」时的最好成绩（用于碰/不碰比较） */
function bestRateAfter(view, hand, meldCount, W) {
  const vis = view.visible;
  let best = -1e9;
  for (let t = 0; t < NT; t++) {
    if (t === JOKER || hand[t] === 0) continue;
    const h = hand.slice();
    h[t]--;
    const a = analyze(h, 0, meldCount, vis);
    const r = decisionScore(
      { ...a, turn: view.turnCount, meldCount, wallLeft: view.wallLeft }, W,
    );
    if (r > best) best = r;
  }
  return best;
}

/* ------------------------- 碰 / 杠 决策 ------------------------- */
export function aiClaim(view, cl, W = POLICY) {
  const seat = view.seat;
  const meldCount = view.melds[seat].length;
  const t = cl.tile;

  if (cl.canKong) return 'kong';   // 明杠不吃亏（无点炮、也不会被抢），一律杠

  const hand = view.hand;
  if (!cl.canPong || hand[t] < 2) return 'pass';

  const nowScore = (() => {
    const a = analyze(hand, 0, meldCount, view.visible);
    return decisionScore({ ...a, turn: view.turnCount, meldCount, wallLeft: view.wallLeft }, W);
  })();

  const after = hand.slice();
  after[t] -= 2;
  // 碰完还要打一张：手上 11 张 + 1 副露
  const pongScore = bestRateAfter(view, after, meldCount + 1, W);
  const tempo = 0.05;   // 碰了能立刻上手，多一个巡目优势
  return pongScore + tempo > nowScore + 0.01 ? 'pong' : 'pass';
}

export function makeAiClaim(W) {
  return (view, cl) => aiClaim(view, cl, W);
}

/* ------------------------- 杠的选择 ------------------------- */
export function estOppTenpai(view, seat) {
  let p = 0;
  for (let s = 0; s < 4; s++) {
    if (s === seat) continue;
    const m = view.melds[s].length;
    let q = 0.02 * Math.min(view.turnCount, 16) + 0.11 * m;
    if (m >= 2) q += 0.12;
    if (q > 0.8) q = 0.8;
    if (q > p) p = q;
  }
  return p;
}

export function robRisk(view, seat, tile) {
  // 加杠被抢的粗估：对手听牌概率 × 这张正好是他要的牌的概率
  const p = estOppTenpai(view, seat);
  const unseen = Math.max(1, 4 - view.visible[tile]);
  return p * Math.min(0.55, 0.12 + unseen * 0.06);
}

export function aiSelfKong(view, kongs) {
  const seat = view.seat;
  const meldCount = view.melds[seat].length;
  const before = shanten(view.hand, 0, meldCount);
  for (const k of kongs) {
    // 杠完必然补一张，补牌未知：按牌墙剩余张数取期望，期望向听倒退就是不杠
    const o = kongOutlook(view.hand, meldCount, view.visible, k);
    if (o.expShanten > before + 0.5) continue;
    if (k.kind === 'add' && robRisk(view, seat, k.tile) >= 0.1) continue;
    return k;
  }
  return null;
}

/* 杠的期望：手里杠牌移出后从牌墙随机补一张。
   加杠 -1 张、暗杠 -4 张，副露数分别为 +0 / +1，所以补牌后的张数正好对上 13/14 张口径。 */
export function kongOutlook(cIn, meldCount, vis, k, ctx = null) {
  const h = cIn.slice();
  h[k.tile] -= k.kind === 'ankong' ? 4 : 1;
  const mc = meldCount + (k.kind === 'ankong' ? 1 : 0);
  let tot = 0;
  let shSum = 0;
  let pWin = 0;
  let pTen = 0;
  let waitSum = 0;
  let rateSum = 0;
  for (let t = 0; t < NT; t++) {
    const rem = vis ? remainingCopies(t, vis) : 4;
    if (rem <= 0) continue;
    const c = h.slice();
    c[t]++;
    const sh = shanten(c, 0, mc);
    tot += rem;
    shSum += rem * sh;
    if (sh < 0) { pWin += rem; continue; }
    if (sh === 0) {
      const waits = winningTiles(c, 0, mc);
      let wc = 0;
      for (const w of waits) wc += vis ? remainingCopies(w, vis) : 4;
      pTen += rem;
      waitSum += rem * wc;
      if (ctx) rateSum += rem * estimateWinRate({ ...ctx, shanten: 0, waitTypes: waits.length, waitCount: wc, meldCount: mc });
    } else if (ctx) {
      const a = analyze(c, 0, mc, vis);
      rateSum += rem * estimateWinRate({ ...a, ...ctx, meldCount: mc });
    }
  }
  return {
    total: tot,
    expShanten: tot ? shSum / tot : 9,
    pWin: tot ? pWin / tot : 0,
    pTenpai: tot ? pTen / tot : 0,
    waitAvg: pTen ? waitSum / pTen : 0,
    rate: tot && ctx ? rateSum / tot : 0,
  };
}

export function aiRob(view) {
  return true;   // 抢杠就是一把胡，必抢
}

/* =========================================================================
 * 对局
 * ========================================================================= */
export class Game {
  constructor({ seed = 1, dealer = 0, humanSeat = 0, kongScore = true, policies = null, claimPolicies = null } = {}) {
    this.seed = seed >>> 0;
    this.rng = mulberry32(this.seed);
    this.humanSeat = humanSeat;
    this.dealer = dealer;
    this.scores = [0, 0, 0, 0];
    this.kongScore = kongScore;
    this.policies = policies;
    this.claimPolicies = claimPolicies;
    this.log = [];
    this.startRound();
  }

  startRound() {
    const deck = shuffle(fullDeck(), this.rng);
    this.players = [0, 1, 2, 3].map((s) => ({
      seat: s, hand: new Uint8Array(NT), melds: [], discards: [],
    }));
    let k = 0;
    for (let r = 0; r < 13; r++) {
      for (let n = 0; n < 4; n++) {
        this.players[(this.dealer + n) % 4].hand[deck[k++]]++;
      }
    }
    this.wall = deck.slice(k);
    this.top = 0;
    this.bottom = this.wall.length - 1;
    this.turn = this.dealer;
    this.phase = 'draw';
    this.pending = null;
    this.over = false;
    this.turnCount = 1;
    this.discardCount = 0;
    this.lastDiscard = null;
    this.kongFlower = false;
    this.replacement = false;
    this.claim = null;
    this.rob = null;
    this.result = null;
    this.lastDraw = -1;
    this.log = [];
    this.pushLog(`开局 · ${['东', '南', '西', '北'][this.dealer]}家坐庄`);
  }

  wallLeft() { return this.bottom - this.top + 1; }

  pushLog(text) { this.log.push(text); }

  /* ---------------- 主循环 ---------------- */
  run() {
    let guard = 0;
    while (!this.over && !this.pending) {
      if (++guard > 5000) throw new Error('loop guard');
      if (this.phase === 'draw') this.stepDraw();
      else if (this.phase === 'discard') this.stepDiscardAI();
      else if (this.phase === 'claim') this.stepClaim();
      else if (this.phase === 'rob') this.stepRob();
      else throw new Error('phase ' + this.phase);
    }
    return this.pending;
  }

  stepDraw() {
    if (this.wallLeft() <= 0) { this.finishDraw(); return; }
    const p = this.turn;
    const pl = this.players[p];
    const tile = this.replacement ? this.drawFromBottom() : this.drawFromTop();
    this.replacement = false;
    pl.hand[tile]++;
    this.lastDraw = tile;

    const canTsumo = isWin(pl.hand, 0, pl.melds.length);
    const kongs = this.selfKongs(p);

    if (p === this.humanSeat) {
      this.phase = 'discard';
      this.pending = { type: 'discard', seat: p, canTsumo, kongs, drawn: tile };
      return;
    }

    const view = makeView(this, p);
    if (canTsumo) { this.declareWin(p, { tsumo: true, kongFlower: this.kongFlower }); return; }
    const k = kongs.length ? aiSelfKong(view, kongs) : null;
    /* 加杠必须先过抢杠检查，不能直接落杠 */
    if (k && k.kind === 'add') { this.declareAddKong(p, k.tile); return; }
    if (k) { this.applySelfKong(p, k); return; }
    this.phase = 'discard';
  }

  stepDiscardAI() {
    const p = this.turn;
    const view = makeView(this, p);
    const fn = (this.policies && this.policies[p]) || aiChooseDiscard;
    const t = fn(view);
    this.doDiscard(p, t);
  }

  doDiscard(p, t) {
    const pl = this.players[p];
    pl.hand[t]--;
    pl.discards.push(t);
    this.lastDiscard = { tile: t, from: p };
    this.kongFlower = false;
    this.discardCount++;
    this.turnCount = Math.floor(this.discardCount / 4) + 1;
    this.pushLog(`${sideName(p, this.humanSeat)} 打出 ${tileName(t)}`);

    if (t === JOKER) { this.advanceFrom(p); return; }   // 鬼牌不能碰杠

    let claimant = -1, canKong = false;
    for (let n = 1; n < 4; n++) {
      const s = (p + n) % 4;
      const h = this.players[s].hand;
      if (h[t] >= 2) { claimant = s; canKong = h[t] >= 3; break; }
    }
    if (claimant < 0) { this.advanceFrom(p); return; }
    this.claim = { seat: claimant, tile: t, from: p, canPong: true, canKong };
    this.phase = 'claim';
  }

  stepClaim() {
    const cl = this.claim;
    if (cl.seat === this.humanSeat) {
      this.pending = { type: 'claim', seat: cl.seat, tile: cl.tile, from: cl.from, canPong: cl.canPong, canKong: cl.canKong };
      return;
    }
    const view = makeView(this, cl.seat);
    const fn = (this.claimPolicies && this.claimPolicies[cl.seat]) || aiClaim;
    const d = fn(view, cl);
    if (d === 'kong') this.takeMingKong(cl.seat, cl.tile, cl.from);
    else if (d === 'pong') this.takePong(cl.seat, cl.tile, cl.from);
    else this.advanceFrom(cl.from);
  }

  stepRob() {
    const r = this.rob;
    while (r.robbers.length) {
      const s = r.robbers[0];
      if (s === this.humanSeat) {
        this.pending = { type: 'rob', seat: s, tile: r.tile, from: r.kongger };
        return;
      }
      r.robbers.shift();
      if (aiRob(makeView(this, s))) {
        const went = this.rob;
        this.rob = null;
        this.declareWin(s, { rob: true, from: went.kongger, winTile: went.tile });
        return;
      }
    }
    const done = this.rob;
    this.rob = null;
    this.applySelfKong(done.kongger, done.k);
  }

  advanceFrom(from) {
    this.claim = null;
    this.lastDiscard = null;
    this.turn = (from + 1) % 4;
    this.phase = 'draw';
  }

  /* ---------------- 副露 ---------------- */
  takePong(seat, tile, from) {
    const pl = this.players[seat];
    pl.hand[tile] -= 2;
    pl.melds.push({ kind: 'pung', tile, from });
    this.players[from].discards.pop();
    this.claim = null;
    this.lastDiscard = null;
    this.turn = seat;
    this.phase = 'discard';
    this.pushLog(`${sideName(seat, this.humanSeat)} 碰 ${tileName(tile)}`);
  }

  takeMingKong(seat, tile, from) {
    const pl = this.players[seat];
    pl.hand[tile] -= 3;
    pl.melds.push({ kind: 'kong', tile, from, ming: true });
    this.players[from].discards.pop();
    this.claim = null;
    this.lastDiscard = null;
    if (this.kongScore) { this.scores[from] -= 2; this.scores[seat] += 2; }
    this.pushLog(`${sideName(seat, this.humanSeat)} 明杠 ${tileName(tile)}`);
    this.turn = seat;
    this.phase = 'draw';
    this.replacement = true;
    this.kongFlower = true;
  }

  selfKongs(p) {
    const pl = this.players[p];
    const out = [];
    for (let t = 0; t < NT; t++) {
      if (t === JOKER) continue;
      if (pl.hand[t] === 4) out.push({ kind: 'ankong', tile: t });
      if (pl.hand[t] === 1 && pl.melds.some((m) => m.kind === 'pung' && m.tile === t)) {
        out.push({ kind: 'add', tile: t });
      }
    }
    return out;
  }

  applySelfKong(p, k) {
    const pl = this.players[p];
    if (k.kind === 'ankong') {
      pl.hand[k.tile] -= 4;
      pl.melds.push({ kind: 'kong', tile: k.tile, from: p, concealed: true });
      if (this.kongScore) {
        for (let s = 0; s < 4; s++) if (s !== p) { this.scores[s] -= 1; this.scores[p] += 1; }
      }
      this.pushLog(`${sideName(p, this.humanSeat)} 暗杠`);
    } else {
      pl.hand[k.tile] -= 1;
      const m = pl.melds.find((x) => x.kind === 'pung' && x.tile === k.tile);
      m.kind = 'kong';
      m.added = true;
      if (this.kongScore) {
        for (let s = 0; s < 4; s++) if (s !== p) { this.scores[s] -= 1; this.scores[p] += 1; }
      }
      this.pushLog(`${sideName(p, this.humanSeat)} 加杠 ${tileName(k.tile)}`);
    }
    this.turn = p;
    this.phase = 'draw';
    this.replacement = true;
    this.kongFlower = true;
  }

  /* 玩家宣布加杠：先查抢杠 */
  declareAddKong(p, tile) {
    const robbers = [];
    for (let n = 1; n < 4; n++) {
      const s = (p + n) % 4;
      const h = this.players[s].hand.slice();
      h[tile]++;
      if (isWin(h, 0, this.players[s].melds.length)) robbers.push(s);
    }
    const k = { kind: 'add', tile };
    if (robbers.length) {
      this.rob = { kongger: p, tile, k, robbers };
      this.phase = 'rob';
      return;
    }
    this.applySelfKong(p, k);
  }

  /* ---------------- 结算 ---------------- */
  declareWin(p, flags) {
    const pl = this.players[p];
    const hand = pl.hand.slice();
    if (flags.winTile !== undefined) hand[flags.winTile]++;
    pl.hand = hand;

    const fanInfo = computeFan(hand, 0, pl.melds, flags);
    const base = fanInfo.score;
    if (flags.tsumo) {
      for (let s = 0; s < 4; s++) if (s !== p) { this.scores[s] -= base; this.scores[p] += base; }
    } else if (flags.rob) {
      this.scores[flags.from] -= base * 3;
      this.scores[p] += base * 3;
    }
    this.over = true;
    this.pending = null;
    this.result = {
      type: flags.rob ? 'rob' : 'tsumo',
      winner: p,
      fanInfo,
      flags,
      winTile: flags.winTile !== undefined ? flags.winTile : this.lastDraw,
    };
    this.pushLog(`${sideName(p, this.humanSeat)} ${flags.rob ? '抢杠胡' : '自摸'} · ${fanInfo.fan}番 ${fanInfo.list.map((x) => x.name).join(' ')}`);
  }

  finishDraw() {
    this.over = true;
    this.pending = null;
    this.result = { type: 'draw' };
    this.pushLog('牌墙摸完 · 流局');
  }

  drawFromTop() { return this.wall[this.top++]; }
  drawFromBottom() { return this.wall[this.bottom--]; }

  /* ---------------- 玩家操作 ---------------- */
  humanDiscard(t) {
    if (!this.pending || this.pending.type !== 'discard') return;
    this.pending = null;
    this.doDiscard(this.turn, t);
    this.run();
  }

  humanTsumo() {
    if (!this.pending || this.pending.type !== 'discard' || !this.pending.canTsumo) return;
    this.pending = null;
    this.declareWin(this.turn, { tsumo: true, kongFlower: this.kongFlower });
  }

  humanSelfKong(k) {
    if (!this.pending || this.pending.type !== 'discard') return;
    this.pending = null;
    if (k.kind === 'add') this.declareAddKong(this.turn, k.tile);
    else this.applySelfKong(this.turn, k);
    this.run();
  }

  humanClaim(action) {
    if (!this.pending || this.pending.type !== 'claim') return;
    const cl = this.claim;
    this.pending = null;
    if (action === 'kong') this.takeMingKong(cl.seat, cl.tile, cl.from);
    else if (action === 'pong') this.takePong(cl.seat, cl.tile, cl.from);
    else this.advanceFrom(cl.from);
    this.run();
  }

  humanRob(take) {
    if (!this.pending || this.pending.type !== 'rob') return;
    const r = this.rob;
    this.pending = null;
    if (take) {
      this.rob = null;
      this.declareWin(this.humanSeat, { rob: true, from: r.kongger, winTile: r.tile });
      return;
    }
    r.robbers.shift();
    this.phase = 'rob';
    this.run();
  }
}

export function sideName(seat, humanSeat) {
  const winds = ['东', '南', '西', '北'];
  if (seat === humanSeat) return '你';
  return 'P' + (seat + 1);
}

export { isWin, winningTiles, shanten, analyze };
