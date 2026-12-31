import fs from 'fs';

const p = 'D:/CustomTools/MJ/src/rules.mjs';
const lines = fs.readFileSync(p, 'utf8').split('\n');
const head = lines.slice(0, 165);   // 1..165（含分隔注释）
const tail = lines.slice(285);      // 从 line 286 起
const body = fs.readFileSync('D:/CustomTools/MJ/tools/shanten-block.js', 'utf8');
fs.writeFileSync(p, head.join('\n') + '\n' + body.replace(/\n+$/, '') + '\n\n' + tail.join('\n'));
console.log('replaced; head lines', head.length, 'tail lines', tail.length);
