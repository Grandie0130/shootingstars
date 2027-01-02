// Step 4: runs the 40-item test set through layer 1 (word rules) and, with an API key,
// layer 2 (model check). Pass: >= 19 of 20 drop items dropped and >= 18 of 20 keep items kept.
// Usage: node pipeline/test-filter.mjs [--rules-only]
import { readFileSync } from 'node:fs';
import { loadConfig } from './lib/config.mjs';
import { dropReason } from './lib/rules.mjs';
import { classify } from './lib/classify.mjs';
const cfg = loadConfig();
const set = JSON.parse(readFileSync(new URL('../data/filter-testset.json', import.meta.url), 'utf8'));
const src = id => [...cfg.text, ...cfg.sky].find(s => s.id === id);
const items = [...set.drop.map(x => ({ ...x, want: 'drop' })), ...set.keep.map(x => ({ ...x, want: 'keep' }))];
// Layer 1. Section rules are left out here: the test set is about content, not feed sections.
for (const it of items) { const s = { ...src(it.source), includeCategories: undefined, excludeCategories: undefined }; it.layer1 = dropReason(s, it, cfg); }
const rulesOnly = process.argv.includes('--rules-only') || !process.env.ANTHROPIC_API_KEY;
let calls = 0;
if (!rulesOnly) {
  // Items the word list flagged for politics go to the model too: it decides whether politics is
  // the main subject (a war memorial or a poster show is kept). Without a verdict they stay dropped.
  const ask = items.filter(it => !it.layer1 || it.layer1 === 'politics or war words');
  const r = await classify(ask, cfg.filter);
  calls = r.calls;
  for (const it of ask) { const v = r.verdicts.get(it.id); if (v && v.reason !== 'unchecked') { it.layer2 = v; if (it.layer1 === 'politics or war words' && v.keep) it.layer1 = null; } }
}
const dropped = it => !!it.layer1 || !!(it.layer2 && !it.layer2.keep);
let dropOk = 0, keepOk = 0;
for (const it of items) {
  const d = dropped(it);
  if (it.want === 'drop' && d) dropOk++;
  if (it.want === 'keep' && !d) keepOk++;
  const why = [it.layer1 ? `layer 1: ${it.layer1}` : 'layer 1: pass', it.layer2 ? `layer 2: ${it.layer2.keep ? 'keep' : 'drop'} ${it.layer2.reason} (${it.layer2.note})` : 'layer 2: not run'].join('; ');
  console.log(`${(it.want === 'drop') === d ? 'ok  ' : 'MISS'} ${it.id} want ${it.want} → ${d ? 'dropped' : 'kept'}; ${why} | ${it.title}`);
}
console.log(`drop items dropped: ${dropOk}/20 (need 19); keep items kept: ${keepOk}/20 (need 18); model calls: ${calls}${rulesOnly ? ' (rules only)' : ''}`);
process.exitCode = dropOk >= 19 && keepOk >= 18 ? 0 : 1;
