/* 把 src 下的多文件内联成一个单文件 HTML（单文件交付要求见 html skill） */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(join(root, p), 'utf8');

function stripModule(text) {
  return text
    .replace(/^export\s*\{[\s\S]*?\};?\s*$/gm, '')
    .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^export\s+/gm, '');
}

const parts = ['src/rules.mjs', 'src/game.mjs', 'src/quiz.mjs', 'src/questions.mjs', 'src/app.js'];
const js = parts.map((p) => `/* ===== ${p} ===== */\n${stripModule(read(p))}`).join('\n');
const css = read('src/style.css');
const tpl = read('src/template.html');

const out = tpl.replace('/*__CSS__*/', () => css).replace('/*__JS__*/', () => js);
writeFileSync(join(root, '麻将教学.html'), out, 'utf8');

const kb = (Buffer.byteLength(out, 'utf8') / 1024).toFixed(1);
console.log(`已生成 麻将教学.html  ${kb} KB`);

/* 粗查：内联后不该再有 import / export 残留 */
const leftovers = out.match(/^\s*(import|export)\s/gm);
if (leftovers) console.log('⚠ 仍有模块语句残留', leftovers.length);
