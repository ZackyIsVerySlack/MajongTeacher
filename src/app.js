/* 界面层：不重复实现任何规则或决策，一律调用 rules/game/quiz */
(function () {
  'use strict';

  /* ===================== 牌面绘制 ===================== */
  const DOT_POS = [
    [[1, 1]],
    [[1, 0], [1, 2]],
    [[0, 0], [1, 1], [2, 2]],
    [[0, 0], [2, 0], [0, 2], [2, 2]],
    [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
    [[0, 0], [1, 0], [2, 0], [0, 2], [1, 2], [2, 2]],
    [[0, 0], [1, 0], [2, 0], [1, 1], [0, 2], [1, 2], [2, 2]],
    [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2]],
    [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]],
  ];
  const BAR_POS = {
    1: [[24, 32]],
    2: [[24, 22], [24, 42]],
    3: [[24, 15], [24, 32], [24, 49]],
    4: [[16, 22], [32, 22], [16, 42], [32, 42]],
    5: [[16, 18], [32, 18], [24, 32], [16, 46], [32, 46]],
    6: [[16, 13], [32, 13], [16, 32], [32, 32], [16, 51], [32, 51]],
    7: [[24, 10], [16, 25], [32, 25], [16, 42], [32, 42], [16, 56], [32, 56]],
    8: [[16, 10], [32, 10], [16, 25], [32, 25], [16, 40], [32, 40], [16, 55], [32, 55]],
    9: [[12, 14], [24, 14], [36, 14], [12, 32], [24, 32], [36, 32], [12, 50], [24, 50], [36, 50]],
  };
  const HONOR_GLYPH = ['東', '南', '西', '北', '中', '發', '白'];

  function dotsFace(n) {
    const color = n === 1 ? '#b9382f' : '#1b4f8f';
    const inner = n === 1 ? '#b9382f' : '#c04a3e';
    return DOT_POS[n - 1].map(([c, r]) => {
      const cx = 12 + c * 12;
      const cy = 14 + r * 18;
      if (n === 1) {
        return `<circle cx="24" cy="32" r="11" fill="none" stroke="${color}" stroke-width="2.2"/>`
          + `<circle cx="24" cy="32" r="6" fill="${color}"/>`
          + `<circle cx="24" cy="32" r="2.2" fill="#f7efdd"/>`;
      }
      return `<circle cx="${cx}" cy="${cy}" r="4.8" fill="none" stroke="${color}" stroke-width="1.5"/>`
        + `<circle cx="${cx}" cy="${cy}" r="2.4" fill="${inner}"/>`;
    }).join('');
  }

  function barsFace(n) {
    if (n === 1) {
      return `<path d="M24 13c5.6 0 9 4.4 9 9.6 0 6.4-5.6 12-9 15.4-3.4-3.4-9-9-9-15.4C15 17.4 18.4 13 24 13z" fill="#1f7a4d"/>`
        + `<circle cx="24" cy="20" r="3.4" fill="#c04a3e"/>`
        + `<path d="M24 38v12M24 50l-4 6M24 50l4 6" stroke="#1f7a4d" stroke-width="2" stroke-linecap="round" fill="none"/>`;
    }
    const color = (n === 5 || n === 7) ? '#c04a3e' : '#1f7a4d';
    const color2 = (n === 5 || n === 7) ? '#1f7a4d' : '#c04a3e';
    return BAR_POS[n].map(([cx, cy], i) => {
      const c = (n === 5 || n === 7) && i % 2 === 1 ? color2 : color;
      return `<rect x="${cx - 2.6}" y="${cy - 6.6}" width="5.2" height="13.2" rx="2.6" fill="${c}"/>`
        + `<line x1="${cx}" y1="${cy - 4.6}" x2="${cx}" y2="${cy + 4.6}" stroke="#f7efdd" stroke-width="0.9" opacity="0.55"/>`;
    }).join('');
  }

  function honorFace(n) {
    if (n === 7) {
      return `<rect x="7" y="9" width="34" height="46" rx="3" fill="none" stroke="#2e6ba8" stroke-width="2"/>`
        + `<rect x="11" y="13" width="26" height="38" rx="2" fill="none" stroke="#2e6ba8" stroke-width="0.9" opacity="0.65"/>`;
    }
    const color = n === 5 ? '#b9382f' : n === 6 ? '#1f7a4d' : '#1d2f28';
    return `<text x="24" y="45" text-anchor="middle" font-size="35" font-family="'Songti SC','SimSun',serif" font-weight="600" fill="${color}">${HONOR_GLYPH[n - 1]}</text>`;
  }

  function faceSVG(t) {
    const body = t < 9 ? dotsFace(t + 1) : t < 18 ? barsFace(t - 8) : honorFace(t - 17);
    return `<svg viewBox="0 0 48 64" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
  }

  function tileHTML(t, cls = '', extra = '') {
    return `<div class="tile ${cls}${t === JOKER ? ' joker' : ''}" data-t="${t}" ${extra}>${faceSVG(t)}</div>`;
  }

  const tileName = (t) => TILE_CN[t];

  /* ===================== 通用工具 ===================== */
  const $ = (sel, root = document) => root.querySelector(sel);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const WIND = ['东', '南', '西', '北'];
  const SEAT_NAME = ['你', '下家', '对家', '上家'];

  function expand(counts) {
    const out = [];
    for (let t = 0; t < NT; t++) for (let i = 0; i < counts[t]; i++) out.push(t);
    return out;
  }

  function meldTiles(m, hidden) {
    const n = m.kind === 'kong' ? 4 : 3;
    const arr = [];
    for (let i = 0; i < n; i++) arr.push(m.tile);
    if (hidden && m.concealed) return arr.map((t, i) => (i === 0 || i === 3 ? t : -1));
    return arr;
  }

  function meldHTML(m, size) {
    const arr = meldTiles(m, false);
    /* 最右一张转 90° 表示这张是别人打出来的（碰/明杠），暗杠整组背面 */
    const last = arr.length - 1;
    return `<div class="meld">${arr
      .map((t, i) => (m.concealed ? '<div class="tile t-xs" style="background:#1f5c47;border-color:#2c7a5f"></div>' : tileHTML(t, size + (i === last && !m.concealed ? ' rot' : ''))))
      .join('')}</div>`;
  }

  const windOf = (seat, dealer) => WIND[(seat - dealer + 4) % 4];

  /* ===================== 棋盘 ===================== */
  function boardHTML(model) {
    const { melds, discards, wallLeft, turnCount, dealer } = model;

    const river = (s) => {
      const last = model.lastDiscard && model.lastDiscard.from === s ? discards[s].length - 1 : -1;
      return `<div class="river">${discards[s].map(
        (t, i) => tileHTML(t, 't-xxs' + (i === last ? ' last' : '')),
      ).join('')}</div>`;
    };

    const seatHead = (s) => {
      const n = model.handCounts[s];
      return `<div class="seat-head">
        <span class="who${s === 0 ? ' you' : ''}">${SEAT_NAME[s]}</span>
        <span class="badge">${windOf(s, dealer)}</span>
        ${s !== 0 && model.showBacks && n > 0
        ? `<span class="hand-back">${'<i class="back"></i>'.repeat(Math.min(3, n))}<b>×${n}</b></span>`
        : ''}
      </div>`;
    };

    const opp = (s, cls) => `<div class="seat ${cls}">
        ${seatHead(s)}
        ${melds[s].length ? `<div class="meld-row">${melds[s].map((m) => meldHTML(m, 't-xxs')).join('')}</div>` : ''}
        ${river(s)}
      </div>`;

    const myMelds = melds[0].length
      ? `<div class="meld-row" style="justify-content:center;margin-bottom:6px">${melds[0].map((m) => meldHTML(m, 't-xs')).join('')}</div>`
      : '';

    const handTiles = model.handUI ? model.handUI() : '';

    return `<div class="board">
      ${opp(2, 'seat-top')}
      ${opp(3, 'seat-left')}
      <div class="center">
        <div class="wind">庄家 · ${windOf(dealer, dealer)}</div>
        <div class="big">${wallLeft}</div>
        <div class="sub">剩余牌 · 第 ${turnCount} 巡</div>
        ${model.showClaim && model.lastDiscard
        ? `<div class="claim">${tileHTML(model.lastDiscard.tile, 't-sm')}<span class="sub">${SEAT_NAME[model.lastDiscard.from]} ${model.claimWord || '打出'}</span></div>`
        : ''}
      </div>
      ${opp(1, 'seat-right')}
      <div class="seat seat-bottom">
        ${seatHead(0)}
        ${myMelds}
        ${handTiles}
      </div>
    </div>`;
  }

  /* ===================== 路由 ===================== */
  const S = {
    tab: 'teach',
    ch: 'basics',
    qi: 0,
    handOrder: [],
    answer: { tiles: [], choice: null },
    revealed: false,
    verdict: null,
    progress: {},
    resultShown: false,
    game: null,
    coach: false,
    played: 0,
    wins: 0,
  };

  function route() {
    const hash = (location.hash || '#teach').slice(1);
    S.tab = ['teach', 'play', 'rules'].includes(hash) ? hash : 'teach';
    /* 结算弹窗挂在 body 上，不随视图重建消失，切页时要手动摘掉 */
    const mask = document.getElementById('mask');
    if (mask) mask.remove();
    render();
  }

  function render() {
    const app = $('#view');
    document.querySelectorAll('.tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === S.tab));
    if (S.tab === 'teach') app.innerHTML = teachHTML();
    else if (S.tab === 'play') app.innerHTML = playHTML();
    else app.innerHTML = rulesHTML();
    bind();
  }

  /* ===================== 教学模式 ===================== */
  const chapterQuestions = (ch) => QUESTIONS.filter((q) => q.ch === ch);
  const currentQuestion = () => chapterQuestions(S.ch)[S.qi] || chapterQuestions(S.ch)[0];

  const ASK = {
    discard: '点一张你要打出的牌。手牌可以拖动重新排序，方便你比对着看。',
    waits: '选出所有能让你胡牌的牌（可多选）。',
    ukeire1: '选一张摸到之后能让向听数下降的牌（选一个即可）。',
    shanten: '这手牌现在是几向听？',
    pong: '别家打出这张牌，你碰不碰？',
    kong: '现在要不要杠？',
    rob: '上家亮出加杠的这张牌，你抢不抢杠？',
  };

  function teachHTML() {
    const q = currentQuestion();
    const ev = evaluateQuestion(q);
    const sc = scenarioView(q);
    const list = chapterQuestions(S.ch);
    const idx = QUESTIONS.indexOf(q) + 1;

    /* 只有「别家打出的牌」才放到桌子中央；自己的暗杠/加杠不显示 */
    const claimTile = q.claim || (q.kind === 'rob' ? q.kong : null);
    const model = {
      melds: sc.melds,
      discards: sc.discards,
      wallLeft: sc.wallLeft,
      turnCount: sc.turnCount,
      dealer: sc.dealer,
      handCounts: [0, 0, 0, 0],
      showBacks: false,
      lastDiscard: claimTile ? { tile: parseTile(claimTile), from: q.from || 1 } : null,
      showClaim: !!claimTile,
      claimWord: q.kind === 'rob' ? '加杠' : '打出',
      handUI: () => handUIHTML(q, ev),
    };

    let optionsHTML = '';
    if (q.kind === 'waits' || q.kind === 'ukeire1') {
      const multi = q.kind === 'waits';
      const tiles = [];
      for (let t = 0; t < NT; t++) tiles.push(t);
      optionsHTML = `<div class="row-label">${multi ? '可胡的牌 · 多选' : '摸到之后能让向听下降的牌 · 选一张'}</div>
      <div class="opt-grid" id="optgrid">${tiles.map((t) => {
        const on = S.answer.tiles.includes(t);
        let cls = 't-md click';
        if (on) cls += ' on';
        if (S.revealed && ev.answerTiles.includes(t)) cls += ' right';
        else if (S.revealed && on) cls += ' wrong';
        return tileHTML(t, cls, `data-opt="${t}"`);
      }).join('')}</div>
      <p class="hint">${multi ? '可多选，选完点「提交」。' : '选一张。'}</p>`;
    } else if (q.kind === 'shanten') {
      const opt = [[-1, '已经胡了'], [0, '听牌'], [1, '1 向听'], [2, '2 向听'], [3, '3 向听'], [4, '4 向听及以上']];
      optionsHTML = `<div class="opts-row">${opt.map(([v, label]) => {
        let cls = 'btn';
        if (S.answer.choice === v) cls += ' primary';
        if (S.revealed && ev.answerShanten === v) cls += ' ok';
        return `<button class="${cls}" data-choice="${v}">${label}</button>`;
      }).join('')}</div>`;
    } else if (q.kind === 'pong') {
      optionsHTML = `<div class="opts-row">
        <button class="btn ${S.answer.choice === 'pong' ? 'primary' : ''}${S.revealed && ev.answerChoice === 'pong' ? ' ok' : ''}" data-choice="pong">碰 ${tileName(ev.tile)}</button>
        <button class="btn ${S.answer.choice === 'pass' ? 'primary' : ''}${S.revealed && ev.answerChoice === 'pass' ? ' ok' : ''}" data-choice="pass">不碰</button>
      </div>`;
    } else if (q.kind === 'kong') {
      optionsHTML = `<div class="opts-row">
        <button class="btn ${S.answer.choice === 'kong' ? 'primary' : ''}${S.revealed && ev.answerChoice === 'kong' ? ' ok' : ''}" data-choice="kong">${ev.isAdd ? '加杠' : '暗杠'} ${tileName(ev.tile)}</button>
        <button class="btn ${S.answer.choice === 'pass' ? 'primary' : ''}${S.revealed && ev.answerChoice === 'pass' ? ' ok' : ''}" data-choice="pass">不杠</button>
      </div>`;
    } else if (q.kind === 'rob') {
      optionsHTML = `<div class="opts-row">
        <button class="btn ${S.answer.choice === 'rob' ? 'primary' : ''}${S.revealed && ev.answerChoice === 'rob' ? ' ok' : ''}" data-choice="rob">抢杠胡 ${tileName(ev.tile)}</button>
        <button class="btn ${S.answer.choice === 'pass' ? 'primary' : ''}${S.revealed && ev.answerChoice === 'pass' ? ' ok' : ''}" data-choice="pass">过</button>
      </div>`;
    } else {
      optionsHTML = `<p class="hint">在上面自己的手牌里点一张要打出的牌。</p>`;
    }

    return `<div class="teach">
      <aside class="chapters">
        <h3>章节</h3>
        ${CHAPTERS.map((c) => {
          const qs = chapterQuestions(c.id);
          const done = qs.filter((x) => S.progress[x.id]).length;
          return `<button class="ch ${c.id === S.ch ? 'on' : ''}" data-ch="${c.id}">
            <span class="num">${c.name.split(' · ')[0]}</span>${c.name.split(' · ')[1]}
            <span class="prog">${done} / ${qs.length} 答对</span>
          </button>`;
        }).join('')}
      </aside>
      <section class="quiz">
        <div class="qhead">
          <div class="qidx">第 ${idx} 题 · 共 ${QUESTIONS.length} 题 · ${CHAPTERS.find((c) => c.id === S.ch).name}</div>
          <h2>${q.title}</h2>
          <p class="ask">${ASK[q.kind]}</p>
        </div>
        ${boardHTML(model)}
        <div class="options">${optionsHTML}</div>
        <div class="qfoot">
          ${S.revealed
            ? `<span class="verdict ${S.verdict.ok ? 'ok' : 'bad'}">${S.verdict.ok ? '✓ 正确' : '✗ 不对'}${S.verdict.partial ? `（命中 ${S.verdict.hit} / ${S.verdict.total}）` : ''}</span>`
            : ''}
          <span class="spacer"></span>
          ${S.revealed ? '' : '<button class="btn primary big" id="submit">提交答案</button>'}
          <button class="btn" id="prev" ${S.qi === 0 && S.ch === CHAPTERS[0].id ? 'disabled' : ''}>上一题</button>
          <button class="btn" id="next">下一题</button>
        </div>
        ${S.revealed ? explainHTML(ev) : ''}
      </section>
    </div>`;
  }

  function handUIHTML(q, ev) {
    const order = S.handOrder;
    const sel = S.answer.tiles;
    const isDiscardQ = q.kind === 'discard';
    return `<div class="row-label">你的手牌 · ${order.length} 张</div>
    <div class="hand-row center-row" id="hand">
      ${order.map((t, i) => {
    let cls = 't-lg';
    if (isDiscardQ) cls += ' click';
    if (sel.includes(t)) cls += ' picked';
    return tileHTML(t, cls, `draggable="true" data-i="${i}"`);
  }).join('')}
    </div>
    <p class="hint">${isDiscardQ ? '拖动可调整顺序，点击选中要打出的牌。' : '拖动可调整手牌顺序。'}</p>`;
  }

  function explainHTML(ev) {
    const q = ev.q;
    let body = '';
    if (ev.kind === 'discard') {
      const rows = ev.options.slice(0, 8);
      const picked = S.answer.tiles[0];
      if (picked !== undefined && !rows.some((o) => o.tile === picked)) {
        const p = ev.options.find((o) => o.tile === picked);
        if (p) rows.push(p);
      }
      body = `<table class="grid">
        <tr><th>打这张</th><th>结果</th><th>听牌 / 进张</th><th>估算和牌率</th></tr>
        ${rows.map((o) => {
          const isBest = ev.answerTiles.includes(o.tile);
          const isPick = o.tile === picked;
          const res = o.shanten === 0
            ? `听 ${o.waitTypes} 种 ${o.waitCount} 张`
            : o.shanten < 0 ? '已经和了' : `${shName(o.shanten)} · 进张 ${o.ukeire} 张`;
          return `<tr class="${isBest ? 'best' : ''}${isPick ? ' pick' : ''}">
            <td class="name">${tileName(o.tile)}${isPick ? ' ←你选的' : ''}${o.isJoker ? '（鬼）' : ''}</td>
            <td>${shName(o.shanten)}</td>
            <td>${res}</td>
            <td>${(o.rate * 100).toFixed(1)}%</td>
          </tr>`;
        }).join('')}
      </table>`;
      if (rows.filter((o) => o.shanten >= 1).length >= 2) {
        body += `<p class="note">还没听牌的那几种打法，模型给的估算率几乎一样，这时比的是进张数：进张越多，摸到有效牌的机会越大。</p>`;
      }
      body += `<p class="why">${discardWhy(ev, picked)}</p>`;
    } else if (ev.kind === 'waits') {
      const vis = ev.view.visible;
      body = `<div class="chips">${ev.answerTiles.map((t) => {
        const left = remainingCopies(t, vis);
        return `<span class="chip">${tileName(t)} <b>${left}</b> 张</span>`;
      }).join('')}</div>
      <p class="why">共 ${ev.answerTiles.length} 种、${ev.answerTiles.reduce((a, t) => a + remainingCopies(t, vis), 0)} 张可胡。后面的数字是「牌河里还没出现的张数」，这才是真实的和牌机会。</p>`;
    } else if (ev.kind === 'ukeire1') {
      body = `<div class="chips">${ev.answerTiles.map((t) => `<span class="chip">${tileName(t)}</span>`).join('')}</div>
      <p class="why">摸到这些牌向听数都会下降，共 ${ev.answerTiles.length} 种 ${ev.summary.ukeire} 张。</p>`;
    } else if (ev.kind === 'shanten') {
      body = `<p class="why">这手牌是 <b>${shName(ev.answerShanten)}</b>${ev.answerShanten > 0 ? `，进张 ${ev.summary.ukeire} 张` : `，听 ${ev.answerTiles ? ev.answerTiles.length : ev.summary.waitTypes} 种`}。</p>`;
    } else if (ev.kind === 'pong') {
      const n = ev.now;
      const p = ev.pongBest;
      body = `<table class="grid">
        <tr><th>选择</th><th>之后的最好牌型</th><th>听牌 / 进张</th><th>估算和牌率</th></tr>
        <tr class="${ev.answerChoice === 'pass' ? 'best' : ''}"><td class="name">不碰</td><td>${shName(n.shanten)}</td>
          <td>${n.shanten === 0 ? `听 ${n.waitTypes} 种 ${n.waitCount} 张` : `进张 ${n.ukeire} 张`}</td>
          <td>${(estimateWinRate({ ...n, turn: ev.view.turnCount, meldCount: ev.meldCount, wallLeft: ev.view.wallLeft }) * 100).toFixed(1)}%</td></tr>
        <tr class="${ev.answerChoice === 'pong' ? 'best' : ''}"><td class="name">碰</td><td>${shName(p?.shanten ?? 9)}</td>
          <td>${p && p.shanten === 0 ? `听 ${p.waitTypes} 种 ${p.waitCount} 张` : `进张 ${p?.ukeire ?? 0} 张`}</td>
          <td>${p ? (p.rate * 100).toFixed(1) : '-'}%</td></tr>
      </table>
      <p class="why">${ev.answerChoice === 'pong'
        ? `碰完之后牌型明显更近，先手这一巡买得值。`
        : `碰完牌型反而更远或更窄，这一巡不值得买。`}副露 ${ev.meldCount} 组。</p>`;
    } else if (ev.kind === 'kong') {
      const n = ev.now;
      const k = ev.kongBest;
      const kongLabel = ev.isAdd ? '加杠' : '暗杠';
      const kongRes = k.pWin > 0.001
        ? `${(k.pWin * 100).toFixed(1)}% 杠上开花`
        : k.pTenpai > 0.001
          ? `${(k.pTenpai * 100).toFixed(0)}% 的补牌直接听牌（平均听 ${k.waitAvg.toFixed(1)} 张）`
          : `补牌后期望 ${k.expShanten.toFixed(1)} 向听`;
      body = `<table class="grid">
        <tr><th>选择</th><th>之后的最好牌型</th><th>听牌 / 进张</th><th>抢杠风险</th><th>估算和牌率</th></tr>
        <tr class="${ev.answerChoice === 'pass' ? 'best' : ''}"><td class="name">不杠</td><td>${shName(n.shanten)}</td>
          <td>${n.shanten === 0 ? `听 ${n.waitTypes} 种 ${n.waitCount} 张` : `进张 ${n.ukeire} 张`}</td><td>-</td>
          <td>${(estimateWinRate({ ...n, turn: ev.view.turnCount, meldCount: ev.meldCount, wallLeft: ev.view.wallLeft }) * 100).toFixed(1)}%</td></tr>
        <tr class="${ev.answerChoice === 'kong' ? 'best' : ''}"><td class="name">${kongLabel}</td><td>杠后补一张</td>
          <td>${kongRes}</td>
          <td>${ev.isAdd ? `${(ev.risk * 100).toFixed(1)}%` : '暗杠不会被抢'}</td>
          <td>${(k.rate * 100).toFixed(1)}%</td></tr>
      </table>
      <p class="why">${ev.answerChoice === 'kong'
        ? `杠完向听没倒退，还白赚一次补牌${ev.isAdd ? `，抢杠风险只有 ${(ev.risk * 100).toFixed(1)}%` : '（暗杠不会被抢，还能看牌型）'}。`
        : `杠会把成型的手拆掉：补牌后期待牌型比现在差${ev.isAdd && ev.risk >= 0.1 ? `，抢杠风险还有 ${(ev.risk * 100).toFixed(1)}%` : ''}，这一杠不值。`}</p>`;
    } else if (ev.kind === 'rob') {
      const n = ev.now;
      body = `<div class="chips">${ev.waits.map((t) => `<span class="chip${t === ev.tile ? ' best' : ''}">${tileName(t)}</span>`).join('')}</div>
      <p class="why">你现在听 ${ev.waits.length} 种牌，高亮那张就是 ${tileName(ev.tile)}。${ev.canRob
        ? '加杠的这张正好落在你的听牌里，直接抢杠胡——三家一起赔你，比自摸还赚。'
        : '加杠的这张不在你的听牌里，抢不了，只能过。'}</p>`;
    }
    return `<div class="explain">
      <h4>本题要点</h4>
      <p>${q.point}</p>
      ${body}
    </div>`;
  }

  function discardWhy(ev, picked) {
    const best = ev.options[0];
    const pick = ev.options.find((o) => o.tile === picked) || best;
    if (picked === undefined) return '';
    if (ev.answerTiles.includes(picked)) {
      const second = ev.options.find((o) => !ev.answerTiles.includes(o.tile));
      if (!second) return `这一手只有这一种打法。`;
      const d = best.shanten - second.shanten;
      if (d < 0) return `打 ${tileName(best.tile)} 直接${best.shanten === 0 ? '听牌' : `进入${shName(best.shanten)}`}，而打 ${tileName(second.tile)} 还在${shName(second.shanten)} —— 一巡的差距在 100 张里就是半局。`;
      if (best.shanten === 0) return `同样是听牌，打 ${tileName(best.tile)} 能摸 ${best.waitCount} 张，打 ${tileName(second.tile)} 只有 ${second.waitCount} 张。`;
      return `同样是${shName(best.shanten)}，打完 ${tileName(best.tile)} 有 ${best.ukeire} 张进张，打完 ${tileName(second.tile)} 只有 ${second.ukeire} 张。`;
    }
    if (pick.isJoker) return `白板是鬼牌，可以当任何一张牌用。打掉它等于把万能牌换成普通牌，是这类牌型里最亏的一张。`;
    if (pick.shanten > best.shanten) return `打 ${tileName(best.tile)} 能${best.shanten === 0 ? '直接听牌' : `把牌型推进到${shName(best.shanten)}`}；你选的 ${tileName(pick.tile)} 之后还是${shName(pick.shanten)}，白丢一巡。`;
    if (best.shanten === 0) return `都听牌了，但打 ${tileName(best.tile)} 能摸 ${best.waitCount} 张，打 ${tileName(pick.tile)} 只有 ${pick.waitCount} 张 —— 听牌宽度差 ${best.waitCount - pick.waitCount} 张。`;
    return `都在${shName(best.shanten)}，但打完 ${tileName(best.tile)} 有 ${best.ukeire} 张进张，打完 ${tileName(pick.tile)} 只有 ${pick.ukeire} 张。`;
  }

  function loadQuestion(q, keepAnswer) {
    if (!keepAnswer) {
      S.answer = { tiles: [], choice: null };
      S.revealed = false;
      S.verdict = null;
      S.handOrder = expand(parseHand(q.hand));
    }
    render();
  }

  function submitAnswer() {
    const q = currentQuestion();
    const ev = evaluateQuestion(q);
    const ans = S.answer;
    let res;
    if (ev.kind === 'shanten') res = { ok: ans.choice === ev.answerShanten };
    else if (ev.kind === 'pong' || ev.kind === 'kong' || ev.kind === 'rob') res = { ok: ans.choice === ev.answerChoice };
    else {
      if (!ans.tiles.length) return;
      res = judge(ev, ans.tiles);
      if (ev.kind === 'waits') res.partial = !res.ok && res.hit > 0;
    }
    S.revealed = true;
    S.verdict = res;
    if (res.ok) S.progress[q.id] = true;
    render();
  }

  /* ===================== 实战模式 ===================== */
  function playHTML() {
    const g = S.game;
    if (!g) return `<div class="panel"><h3>实战</h3><p style="color:var(--dim)">点「开始新一局」，四个人各摸各的牌，AI 和你看同一张桌子。</p>
      <div class="actions"><button class="btn primary big" id="newgame">开始新一局</button></div></div>`;

    const model = playModel(g);
    return `<div class="play">
      <div>
        <div class="errbar" id="err" hidden></div>
        ${boardHTML(model)}
        <div class="actions">${actionsHTML(g)}</div>
      </div>
      <aside>
        <div class="panel" style="margin-bottom:14px">
          <h3>局面</h3>
          <div class="coach-row"><span>第 <b>${g.turnCount}</b> 巡</span><span>牌墙 <b>${g.wallLeft()}</b> 张</span></div>
          <div class="coach-row"><span>你的座位</span><span><b>${windOf(0, g.dealer)}家</b></span></div>
          <div class="coach-row"><span>庄家</span><span>${SEAT_NAME[g.dealer] === '你' ? '你' : `P${g.dealer + 1}`}</span></div>
          <div style="margin-top:10px"><button class="btn" id="newgame">再来一局</button></div>
        </div>
        <div class="panel" style="margin-bottom:14px">
          <h3>教练面板 <span style="color:var(--dim);font-weight:400">（只看你自己的牌）</span></h3>
          <div class="switch ${S.coach ? 'on' : ''}" id="coachToggle"><span class="track"></span>${S.coach ? '已开启' : '已关闭'}</div>
          <div id="coachBody" style="margin-top:10px">${S.coach ? coachHTML(g) : '<p style="color:var(--dim);font-size:12.5px">关闭时和真实对局一样，只能靠自己想。</p>'}</div>
        </div>
        <div class="panel">
          <h3>牌谱</h3>
          <div class="log" id="log">${g.log.slice().reverse().map((l) => `<div>${l}</div>`).join('')}</div>
        </div>
      </aside>
    </div>`;
  }

  function playModel(g) {
    const me = g.players[0];
    const drawn = g.pending && g.pending.type === 'discard' ? g.pending.drawn : -1;
    const counts = me.hand.slice();
    const order = expand(counts);
    let display = order;
    if (drawn >= 0) {
      display = order.slice();
      const di = display.lastIndexOf(drawn);
      if (di >= 0) display.splice(di, 1);
      display.push(drawn);
    }
    return {
      melds: g.players.map((p) => p.melds),
      discards: g.players.map((p) => p.discards),
      wallLeft: g.wallLeft(),
      turnCount: g.turnCount,
      dealer: g.dealer,
      handCounts: g.players.map((p) => p.hand.reduce((a, b) => a + b, 0)),
      showBacks: true,
      lastDiscard: g.lastDiscard,
      handUI: () => {
        const canAct = g.pending && g.pending.type === 'discard' && !g.over;
        const sel = S.answer.tiles;
        const parts = display.map((t, i) => {
          const isDrawn = drawn >= 0 && i === display.length - 1;
          let cls = 't-lg' + (canAct ? ' click' : '') + (isDrawn ? ' drawn' : '');
          if (sel.includes(t)) cls += ' picked';
          return (isDrawn ? '<span class="drawn-gap"></span>' : '') + tileHTML(t, cls, `data-i="${i}" data-t="${t}"`);
        });
        return `<div class="row-label">你的手牌 · ${display.length} 张</div>
          <div class="hand-row center-row" id="hand">${parts.join('')}</div>
          <p class="hint">${canAct ? '点一张牌打出（蓝色框是刚摸到的）。' : '等待别家出牌…'}</p>`;
      },
    };
  }

  function actionsHTML(g) {
    if (g.over) return `<span class="tip">本局结束</span>`;
    const p = g.pending;
    if (!p) return '<span class="tip">…</span>';
    if (p.type === 'discard') {
      const btns = [];
      if (p.canTsumo) btns.push('<button class="btn primary big" data-act="tsumo">自摸胡</button>');
      for (const k of p.kongs) {
        btns.push(`<button class="btn warn" data-act="kong" data-kind="${k.kind}" data-tile="${k.tile}">${k.kind === 'ankong' ? '暗杠' : '加杠'} ${tileName(k.tile)}</button>`);
      }
      if (!btns.length) btns.push('<span class="tip">选一张牌打出</span>');
      return btns.join('');
    }
    if (p.type === 'claim') {
      const btns = [];
      if (p.canPong) btns.push(`<button class="btn primary big" data-act="pong" data-tile="${p.tile}">碰</button>`);
      if (p.canKong) btns.push(`<button class="btn warn" data-act="mingkong" data-tile="${p.tile}">杠</button>`);
      btns.push('<button class="btn" data-act="pass">过</button>');
      return btns.join('');
    }
    if (p.type === 'rob') {
      return `<button class="btn primary big" data-act="rob">抢杠胡 ${tileName(p.tile)}</button><button class="btn" data-act="robpass">过</button>`;
    }
    return '';
  }

  function coachHTML(g) {
    if (!g.pending || g.pending.type !== 'discard') {
      return '<p style="color:var(--dim);font-size:12.5px">等下一张摸上来时再算。</p>';
    }
    const view = makeView(g, 0);
    const me = view.melds[0].length;
    const a = analyze(view.hand, 0, me, view.visible);
    const ranked = rankDiscards(view);
    const rows = [
      `<div class="coach-row"><span>手牌</span><b>${shName(a.shanten)}</b></div>`,
      a.shanten === 0
        ? `<div class="coach-row"><span>听</span><b>${a.waitTypes} 种 / ${a.waitCount} 张</b></div>`
        : `<div class="coach-row"><span>进张</span><b>${a.ukeire} 张</b></div>`,
      a.jokers ? `<div class="coach-row"><span>手里鬼牌</span><b>${a.jokers} 张</b></div>` : '',
      `<div class="coach-row" style="margin-top:8px;color:var(--dim)"><span>推荐打法</span></div>`,
      ranked.slice(0, 3).map((o, i) => `<div class="coach-row"><span>${i + 1}. 打 ${tileName(o.tile)}</span><span class="g">${o.shanten === 0 ? `听 ${o.waitTypes}种${o.waitCount}张` : `进张 ${o.ukeire}`}</span></div>`).join(''),
    ];
    return rows.join('');
  }

  async function advance() {
    const g = S.game;
    /* 连点「再来一局」会留下上一局的循环在跑，它会一直 render 新局且不推进，界面就冻住 */
    const gen = S.gen;
    let guard = 0;
    try {
    while (!g.over && !g.pending && S.gen === gen) {
      if (++guard > 4000) break;
      if (g.phase === 'draw') {
        g.stepDraw();
        render();
        await sleep(70);
      } else if (g.phase === 'discard') {
        g.stepDiscardAI();
        render();
        await sleep(320);
      } else if (g.phase === 'claim') {
        g.stepClaim();
        render();
        await sleep(280);
      } else if (g.phase === 'rob') {
        g.stepRob();
        render();
        await sleep(280);
      } else break;
      if (g.over) break;
    }
    if (S.gen !== gen) return;
    } catch (e) {
      /* 单文件应用一旦静默崩在推进循环里，界面只会卡住不动，所以把错摊到页面上 */
      const el = $('#err');
      if (el) { el.hidden = false; el.textContent = '对局中断：' + (e && e.message ? e.message : e); }
      throw e;
    }
    render();
    if (g.over) showResult();
  }

  function injectHumanDiscardPending(g) {
    const pl = g.players[0];
    g.pending = {
      type: 'discard', seat: 0, canTsumo: isWin(pl.hand, 0, pl.melds.length),
      kongs: g.selfKongs(0), drawn: -1,
    };
  }

  function newGame() {
    const seed = (Math.random() * 0xffffffff) >>> 0;
    const dealer = Math.floor(Math.random() * 4);
    S.answer = { tiles: [], choice: null };
    S.gen = (S.gen || 0) + 1;
    S.game = new Game({ seed, dealer, humanSeat: 0 });
    S.resultShown = false;
    const old = document.getElementById('mask');
    if (old) old.remove();
    S.played++;
    render();
    advance();
  }

  function humanDiscard(t) {
    const g = S.game;
    if (!g.pending || g.pending.type !== 'discard') return;
    g.pending = null;
    S.answer = { tiles: [], choice: null };
    g.doDiscard(0, t);
    advance();
  }

  function doAction(el) {
    const g = S.game;
    const act = el.dataset.act;
    const p = g.pending;
    if (!p) return;
    if (act === 'tsumo') {
      g.pending = null;
      g.declareWin(0, { tsumo: true, kongFlower: g.kongFlower });
      render();
      showResult();
      return;
    }
    if (act === 'kong') {
      g.pending = null;
      const k = { kind: el.dataset.kind, tile: +el.dataset.tile };
      if (k.kind === 'add') g.declareAddKong(0, k.tile);
      else g.applySelfKong(0, k);
      advance();
      return;
    }
    if (act === 'pong') {
      const t = +el.dataset.tile;
      g.pending = null;
      g.takePong(0, t, g.claim.from);
      injectHumanDiscardPending(g);
      render();
      return;
    }
    if (act === 'mingkong') {
      const t = +el.dataset.tile;
      g.pending = null;
      g.takeMingKong(0, t, g.claim.from);
      advance();
      return;
    }
    if (act === 'pass') {
      g.pending = null;
      g.advanceFrom(g.claim.from);
      advance();
      return;
    }
    if (act === 'rob') {
      g.pending = null;
      const r = g.rob;
      g.rob = null;
      g.declareWin(0, { rob: true, from: r.kongger, winTile: r.tile });
      render();
      showResult();
      return;
    }
    if (act === 'robpass') {
      g.pending = null;
      g.rob.robbers.shift();
      g.phase = 'rob';
      advance();
    }
  }

  function showResult() {
    const g = S.game;
    const r = g.result;
    if (!r || S.resultShown) return;
    S.resultShown = true;
    let body = '';
    if (r.type === 'draw') {
      body = `<h2>流局</h2><p class="sub">牌墙摸完，没人成牌。</p>`;
    } else {
      const win = r.winner === 0;
      if (win) S.wins++;
      body = `<h2>${win ? '你' : `P${r.winner + 1}`} ${r.type === 'rob' ? '抢杠胡' : '自摸'}</h2>
        <p class="sub">${r.fanInfo.fan} 番 · 和牌张 ${tileName(r.winTile)}</p>
        <div class="fan">${r.fanInfo.list.map((f) => `<span>${f.name}${f.fan > 1 ? ' ' + f.fan + '番' : ''}</span>`).join('')}</div>`;
    }
    const rows = [0, 1, 2, 3].filter((s) => s === 0 || g.scores[s] !== 0)
      .map((s) => `<div class="row"><span>${SEAT_NAME[s]}</span><b class="${g.scores[s] > 0 ? 'up' : g.scores[s] < 0 ? 'down' : ''}">${g.scores[s] > 0 ? '+' : ''}${g.scores[s]}</b></div>`).join('');
    const modal = document.createElement('div');
    modal.className = 'mask';
    modal.id = 'mask';
    modal.innerHTML = `<div class="modal">${body}${rows}<div class="foot">
      <button class="btn primary" id="again">再来一局</button>
      <button class="btn" id="close">看看牌桌</button>
    </div></div>`;
    document.body.appendChild(modal);
    $('#again', modal).onclick = () => { modal.remove(); newGame(); };
    $('#close', modal).onclick = () => modal.remove();
    render();
  }

  /* ===================== 规则页 ===================== */
  function rulesHTML() {
    return `<div class="rules">
      <h2>规则口径</h2>
      <p>这套东西专门打「广东一百张」：<span class="key">只有筒、条两门加字牌，没有万、没有花</span>，一共 25 种 × 4 张 = 100 张。</p>
      <div class="box">
        <ul>
          <li><span class="key">白板是鬼牌</span>：可以当任何一张牌用，胡牌时通配；可以打出，但<span class="key">不能参与碰、杠</span>。</li>
          <li><span class="key">只能碰、杠、自摸胡、抢杠胡</span>：不能吃，也不能点炮胡。</li>
          <li>这意味着<span class="key">别人打出的牌永远打不死你</span>，对局是纯「谁先成牌」的竞速 —— 所以本软件的一切判断都围绕速度和牌型宽度，防守只剩「防碰」和「加杠被抢」两件事。</li>
          <li>抢杠胡<span class="key">全包</span>：被抢的人赔三家的份。</li>
          <li>本软件<span class="key">不做买马</span>，也不做十三幺（没有万，凑不出）、组合龙（只有两门）。</li>
        </ul>
      </div>

      <h3>番型</h3>
      <div class="box">
        <p>字一色 6 番 · 清一色 4 番 · 七小对 3 番 · 混一色 2 番 · 碰碰胡 2 番 · 自摸 1 番 · 杠上开花 1 番 · 抢杠胡 1 番，最低保底 1 番（鸡胡）。手里四张鬼牌成牌再翻一倍。</p>
        <p style="color:var(--dim);font-size:12.5px;margin-top:6px">结算：自摸时三家各付「番数」，抢杠时被抢的人付三倍。</p>
      </div>

      <h3>为什么这里的「胜率」不只是听牌张数</h3>
      <p>100 张只有两门花色，成牌比四门牌型快得多，所以<span class="key">速度本身就是胜率</span>。同样一手牌，「听 3 种但已经听牌」往往强过「进张 40 张但还要两向听」。软件里的判断同时看四件事：</p>
      <div class="box">
        <ul>
          <li><span class="key">向听数</span>：还差几步到听牌。</li>
          <li><span class="key">听牌张数</span>：听几种、共几张（要扣掉牌河和副露里已经现形的）。</li>
          <li><span class="key">有效进张</span>：没听牌时，摸到哪些牌能向听下降、一共多少张。</li>
          <li><span class="key">巡目</span>：越往后，同样的牌型价值越低。</li>
        </ul>
      </div>
      <p>教学模式的「正确答案」和实战模式的 AI 用的是同一套决策函数，所以你按题里的思路打，就是在按 AI 的思路打；反过来，AI 怎么打，题里的答案就是什么。</p>

      <h3>AI 是公平的</h3>
      <div class="box">
        <ul>
          <li>四个座位共用同一个策略函数，没有任何一个座位拿到额外信息。</li>
          <li>AI 唯一的信息入口是<span class="key">makeView()</span>：只有自己的手牌、四家的牌河与副露、剩余牌数、第几巡。</li>
          <li>它<span class="key">读不到牌墙顺序，也读不到你的手牌</span>——和你在同一张桌子上，看到的是同一批公开信息。</li>
          <li>教练面板用的也是你自己的视角，不开就是纯盲打。</li>
        </ul>
      </div>

      <h3>胜率数字怎么来的</h3>
      <p>界面上的「估算和牌率」是把 400 局 AI 自对局的每一个决策点拿来拟合出来的逻辑回归模型：输入是当时的向听、听牌张数、进张、巡目、副露数、鬼牌数，输出是「这手牌最后自摸成牌」的概率。<span class="key">它是教学用的参考值，不是承诺</span>，也没法预测某一局的真实结果。</p>
    </div>`;
  }

  /* ===================== 事件绑定 ===================== */
  let dragFrom = -1;

  /* 只同步选中态，避免整页重绘吞掉连续点击 */
  function syncSelection() {
    document.querySelectorAll('[data-opt]').forEach((el) => {
      el.classList.toggle('on', S.answer.tiles.includes(+el.dataset.opt));
    });
    document.querySelectorAll('[data-choice]').forEach((el) => {
      el.classList.toggle('primary', el.dataset.choice === String(S.answer.choice));
    });
  }

  function bind() {
    document.querySelectorAll('.tabs a').forEach((a) => {
      a.onclick = (e) => {
        e.preventDefault();
        location.hash = a.dataset.tab;
      };
    });

    const root = $('#view');

    /* 教学：章节切换 */
    root.querySelectorAll('[data-ch]').forEach((el) => {
      el.onclick = () => {
        S.ch = el.dataset.ch;
        S.qi = 0;
        loadQuestion(currentQuestion(), false);
      };
    });

    if (S.tab === 'teach') {
      const q = currentQuestion();
      const ev = evaluateQuestion(q);

      /* 选项网格 */
      root.querySelectorAll('[data-opt]').forEach((el) => {
        el.onclick = () => {
          if (S.revealed) return;
          const t = +el.dataset.opt;
          if (q.kind === 'waits') {
            const i = S.answer.tiles.indexOf(t);
            if (i >= 0) S.answer.tiles.splice(i, 1);
            else S.answer.tiles.push(t);
          } else {
            S.answer.tiles = S.answer.tiles[0] === t ? [] : [t];
          }
          syncSelection();
        };
      });

      /* 字符串选项 */
      root.querySelectorAll('[data-choice]').forEach((el) => {
        el.onclick = () => {
          if (S.revealed) return;
          const v = el.dataset.choice;
          S.answer.choice = /^(pass|pong|kong|rob)$/.test(v) ? v : +v;
          syncSelection();
        };
      });

      /* 手牌：点击选牌 + 拖动排序 */
      const hand = $('#hand', root);
      if (hand) {
        hand.querySelectorAll('.tile').forEach((el) => {
          el.ondragstart = (e) => {
            dragFrom = +el.dataset.i;
            el.classList.add('ghost');
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', String(dragFrom));
          };
          el.ondragend = () => {
            el.classList.remove('ghost');
            hand.querySelectorAll('.tile').forEach((x) => x.classList.remove('drag-over'));
            dragFrom = -1;
          };
          el.ondragover = (e) => {
            if (dragFrom < 0) return;
            e.preventDefault();
            hand.querySelectorAll('.tile').forEach((x) => x.classList.remove('drag-over'));
            el.classList.add('drag-over');
          };
          el.ondrop = (e) => {
            e.preventDefault();
            const to = +el.dataset.i;
            if (dragFrom >= 0 && to !== dragFrom) {
              const [moved] = S.handOrder.splice(dragFrom, 1);
              S.handOrder.splice(to, 0, moved);
            }
            dragFrom = -1;
            render();
          };
          el.onclick = () => {
            if (S.revealed) return;
            if (q.kind !== 'discard') return;
            const t = +el.dataset.t;
            S.answer.tiles = S.answer.tiles[0] === t ? [] : [t];
            hand.querySelectorAll('.tile').forEach((x) => x.classList.toggle('picked', x === el));
          };
        });
      }

      const sub = $('#submit', root);
      if (sub) sub.onclick = submitAnswer;

      const prev = $('#prev', root);
      if (prev) prev.onclick = () => {
        const list = chapterQuestions(S.ch);
        if (S.qi > 0) { S.qi--; loadQuestion(currentQuestion(), false); }
        else {
          const ci = CHAPTERS.findIndex((c) => c.id === S.ch);
          if (ci > 0) { S.ch = CHAPTERS[ci - 1].id; S.qi = chapterQuestions(S.ch).length - 1; loadQuestion(currentQuestion(), false); }
        }
      };

      const next = $('#next', root);
      if (next) next.onclick = () => {
        const list = chapterQuestions(S.ch);
        if (S.qi < list.length - 1) { S.qi++; loadQuestion(currentQuestion(), false); }
        else {
          const ci = CHAPTERS.findIndex((c) => c.id === S.ch);
          if (ci < CHAPTERS.length - 1) { S.ch = CHAPTERS[ci + 1].id; S.qi = 0; loadQuestion(currentQuestion(), false); }
        }
      };
    }

    /* 实战 */
    if (S.tab === 'play') {
      const ng = $('#newgame', root);
      if (ng) ng.onclick = newGame;
      const ct = $('#coachToggle', root);
      if (ct) ct.onclick = () => { S.coach = !S.coach; render(); };
      root.querySelectorAll('[data-act]').forEach((el) => { el.onclick = () => doAction(el); });

      const hand = $('#hand', root);
      if (hand) {
        hand.querySelectorAll('.tile').forEach((el) => {
          el.onclick = () => humanDiscard(+el.dataset.t);
        });
      }
    }
  }

  /* ===================== 启动 ===================== */
  window.addEventListener('hashchange', route);
  document.addEventListener('DOMContentLoaded', () => {
    S.handOrder = expand(parseHand(currentQuestion().hand));
    route();
  });
}());
