// Step 3 QA helper: lists items the rules keep from the given sources, ignoring dates,
// so a person can check a sample (e.g. 30 Thai items for advertising, 30 Persian items for politics).
// Usage: node pipeline/sample-kept.mjs <n> <source-id>...
import { readFileSync } from 'node:fs';
import { get, parseFeed } from './lib/feeds.mjs';
import { dropReason } from './lib/rules.mjs';
import { loadConfig } from './lib/config.mjs';
const cfg = loadConfig();
const [n, ...ids] = process.argv.slice(2);
const kept = [];
for (const id of ids) {
  const s = [...cfg.text, ...cfg.sky].find(x => x.id === id);
  if (!s) { console.log(`unknown source ${id}`); continue; }
  try {
    for (const it of parseFeed(await get(s.url))) if (!dropReason(s, it, cfg)) kept.push({ id, title: it.title.replace(/[\r\n]+/g, ' ').slice(0, 160), url: it.url, categories: (it.categories ?? []).slice(0, 4).join(', '), date: it.published });
  } catch (e) { console.log(`${id} failed: ${e.message}`); }
}
console.log(`${kept.length} kept from ${ids.join(', ')}; first ${Math.min(Number(n), kept.length)}:`);
kept.slice(0, Number(n)).forEach((k, i) => console.log(`${String(i + 1).padStart(2)}. [${k.id}] ${k.title} | ${k.categories} | ${k.url}`));
