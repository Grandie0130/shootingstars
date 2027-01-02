// Step 4: runs the 40-item test set through the same decision the gatherer uses.
// Pass: >= 19 of 20 drop items dropped and >= 18 of 20 keep items kept.
// Usage: node pipeline/test-filter.mjs            (model check if ANTHROPIC_API_KEY is set)
//        node pipeline/test-filter.mjs --no-model (what happens when the model is unavailable)
import { readFileSync } from 'node:fs';
import { loadConfig } from './lib/config.mjs';
import { dropReason, FLAG_REASONS } from './lib/rules.mjs';
import { classify } from './lib/classify.mjs';
import { decide } from './lib/decide.mjs';
const cfg = loadConfig();
const set = JSON.parse(readFileSync(new URL('../data/filter-testset.json', import.meta.url), 'utf8'));
const src = id => [...cfg.text, ...cfg.sky].find(s => s.id === id);
const items = [...set.drop.map(x => ({ ...x, want: 'drop' })), ...set.keep.map(x => ({ ...x, want: 'keep' }))];
// Section rules are left out: the test set is about content, not feed sections.
for (const it of items) {
  const s = { ...src(it.source), includeCategories: undefined, excludeCategories: undefined };
  const detail = {};
  it.sourceId = it.source; it.layer1 = dropReason(s, it, cfg, detail); it.match = detail.match;
}
const noModel = process.argv.includes('--no-model') || !(process.env.ANTHROPIC_API_KEY || process.env.MODEL_ANSWERS);
let verdicts = new Map(), calls = 0;
if (!noModel) ({ verdicts, calls } = await classify(items.filter(it => !it.layer1 || FLAG_REASONS.has(it.layer1)), cfg.filter));
let dropOk = 0, keepOk = 0;
const unchecked = noModel ? [] : [...verdicts.entries()].filter(([, v]) => v.reason === 'unchecked');
for (const [id, v] of unchecked) console.log(`UNCHECKED ${id}: ${v.note}`);
for (const it of items) {
  const d = decide(it, verdicts.get(it.id), cfg.filter);
  if (it.want === 'drop' && !d.keep) dropOk++;
  if (it.want === 'keep' && d.keep) keepOk++;
  console.log(`${(it.want === 'drop') === !d.keep ? 'ok  ' : 'MISS'} ${it.id} want ${it.want} → ${d.keep ? `kept (${d.check})` : `dropped [layer ${d.layer}] ${d.reason}`} | ${it.title}`);
}
console.log(`drop items dropped: ${dropOk}/20 (need 19); keep items kept: ${keepOk}/20 (need 18); model calls: ${calls}; items without a model verdict: ${unchecked.length}${noModel ? ' (model unavailable)' : ''}`);
// With the model available, every item sent must get a real verdict; otherwise the pass would not be the model's.
process.exitCode = dropOk >= 19 && keepOk >= 18 && unchecked.length === 0 ? 0 : 1;
