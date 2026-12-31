/* 题库自检：张数合法性、可见张数上限、答案与区分度 */
import { QUESTIONS } from '../src/questions.mjs';
import { evaluateQuestion, scenarioView, tileCount, shName } from '../src/quiz.mjs';
import { TILE_CN, NT } from '../src/rules.mjs';

const nm = (t) => TILE_CN[t];
const name = (arr) => arr.map(nm).join(' ');

let bad = 0;
for (const q of QUESTIONS) {
  const ev = evaluateQuestion(q);
  const view = scenarioView(q);
  const meldCount = view.melds[0].length;
  const n = tileCount(view.hand);
  const isKong = q.kind === 'kong';
  const addKong = isKong && (q.melds || []).some(([k, s]) => k === 'pung' && s === q.kong);
  const expect = (q.kind === 'discard' || (isKong && !addKong) ? 14 : 13) - 3 * meldCount;
  const flags = [];

  if (n !== expect) flags.push(`张数${n}≠${expect}`);
  for (let t = 0; t < NT; t++) {
    let c = view.hand[t];
    for (let s = 0; s < 4; s++) c += view.discards[s].filter((d) => d === t).length;
    for (const m of view.melds[0]) if (m.tile === t) c += 3;
    if (c > 4) flags.push(`${nm(t)}共${c}张>4`);
  }

  let body = '';
  if (ev.kind === 'discard') {
    const best = ev.options[0];
    const rival = ev.options.find((o) => !ev.answerTiles.includes(o.tile)) || ev.options[1];
    const gap = best.value - rival.value;
    body = `答案[${name(ev.answerTiles)}] 最优 ${nm(best.tile)} ${shName(best.shanten)}`
      + (best.shanten === 0 ? ` 听${best.waitTypes}种${best.waitCount}张` : ` 进张${best.ukeire}`)
      + ` 率${(best.rate * 100).toFixed(1)}% | 次优 ${nm(rival.tile)} 差${(gap * 100).toFixed(1)}`;
    if (gap < 0.02) flags.push('区分度低');
  } else if (ev.kind === 'waits') {
    body = `听[${name(ev.answerTiles)}] ${ev.answerTiles.length}种`;
  } else if (ev.kind === 'ukeire1') {
    body = `进张[${name(ev.answerTiles)}] ${ev.answerTiles.length}种`;
  } else if (ev.kind === 'shanten') {
    body = `向听 ${ev.answerShanten}`;
  } else if (ev.kind === 'pong') {
    body = `判:${ev.decision} 不碰 ${shName(ev.now.shanten)}/${ev.now.waitCount || ev.now.ukeire}`
      + ` 碰后 ${shName(ev.pongBest.shanten)}/${ev.pongBest.waitCount || ev.pongBest.ukeire}`;
  } else if (ev.kind === 'rob') {
    body = `判:${ev.answerChoice} 听${ev.waits.length}种 含杠牌:${ev.canRob}`;
  } else if (ev.kind === 'kong') {
    body = `判:${ev.answerChoice} 风险${(ev.risk * 100).toFixed(1)}% 现在 ${shName(ev.now.shanten)}`
      + ` 杠后 期望${ev.kongBest?.expShanten.toFixed(2)}向听 听牌率${((ev.kongBest?.pTenpai || 0) * 100).toFixed(0)}%`;
  }
  if (flags.length) bad++;
  console.log(`${q.id.padEnd(3)} ${String(q.kind).padEnd(9)} ${body}${flags.length ? ' ⚠ ' + flags.join(' / ') : ''}`);
}
console.log(`\n共 ${QUESTIONS.length} 题，异常 ${bad} 题`);
