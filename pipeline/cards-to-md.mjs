// Turns written cards (the JSON printed by write-cards.mjs) into a Markdown page for reviewers.
// node pipeline/cards-to-md.mjs cards.json > cards.md   (--no-source leaves out the source material)
import { readFileSync } from 'node:fs';
const [file, ...flags] = process.argv.slice(2);
const { cards, words } = JSON.parse(readFileSync(file, 'utf8'));
const byId = new Map(words.map(w => [w.id, w]));
const out = [`# ${cards.length} 張卡（英 ${cards.filter(c => c.lang === 'en').length}、日 ${cards.filter(c => c.lang === 'ja').length}）`, ''];
cards.forEach((c, i) => {
  out.push(`## ${i + 1}. ${c.id}（${c.lang}，${c.type}，${c.topic}，${c.region}）`);
  out.push(`原文：${c.source.name} ${c.source.url}`);
  if (c.image) out.push(`圖：${c.image.title} / ${c.image.author} / ${c.image.license} ${c.image.url}`);
  out.push('', c.body[c.lang], '');
  for (const [k, p] of (c.phrases ?? []).entries()) {
    const w = byId.get(c.words[k]);
    out.push(`- **${p.text}**${w?.rom ? ` [${w.rom}]` : ''}`, `  - 說明：${p.note}`, `  - 例句：${p.example}`, `  - 解釋：${Object.entries(w?.gloss ?? {}).map(([l, g]) => `${l}: ${g}`).join(' / ')}`);
  }
  if (!flags.includes('--no-source') && c._source) out.push('', '<details><summary>寫卡時用的原文材料（節錄）</summary>', '', '```', String(c._source.material).slice(0, 2500), '```', '</details>');
  out.push('');
});
console.log(out.join('\n'));
