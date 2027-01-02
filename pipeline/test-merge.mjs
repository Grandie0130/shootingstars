// Tests mergeDay for every order of model / no-model runs, for an article and a museum object.
import { mergeDay } from './lib/merge-day.mjs';
const A = { url: 'https://x/a', title: 'a' };
const M = { source: 'https://m/1', lang: 'ja', title: 'm' };
const keptModel = { items: [{ ...A, check: 'model', topic: 'film' }], museums: [{ ...M, check: 'model' }], filtered: [] };
const keptWords = { items: [{ ...A, check: 'word list only', topic: 'art' }], museums: [{ ...M, check: 'word list only' }], filtered: [] };
const dropModel = { items: [], museums: [], filtered: [{ sourceId: 'dezeen', url: A.url, layer: 2, reason: 'war' }, { sourceId: 'museum/cleveland', lang: 'ja', url: M.source, layer: 2, reason: 'war' }] };
const dropHeld = { items: [], museums: [], filtered: [{ sourceId: 'dezeen', url: A.url, layer: 1, reason: 'held: no model' }, { sourceId: 'museum/cleveland', lang: 'ja', url: M.source, layer: 1, reason: 'held: no model' }] };
const dropModelOtherLang = { items: [], museums: [], filtered: [{ sourceId: 'museum/cleveland', lang: 'th', url: M.source, layer: 2, reason: 'war' }] };
const cases = [
  ['no key kept, then model dropped', keptWords, dropModel, 'dropped'],
  ['model dropped, then no key kept', dropModel, keptWords, 'dropped'],
  ['model kept, then no key kept', keptModel, keptWords, 'kept-model'],
  ['no key kept, then model kept', keptWords, keptModel, 'kept-model'],
  ['model kept, then model dropped', keptModel, dropModel, 'dropped'],
  ['model dropped, then model kept', dropModel, keptModel, 'kept-model'],
  ['model kept, then held', keptModel, dropHeld, 'kept-model'],
  ['held, then no key kept', dropHeld, keptWords, 'kept-words'],
  ['model dropped, then held', dropModel, dropHeld, 'dropped'],
];
let bad = 0;
for (const [name, first, second, want] of cases) {
  const r = mergeDay(first, second);
  for (const [what, list, key] of [['article', r.items, A.url], ['museum', r.museums, M.source]]) {
    const kept = list.find(x => (x.url ?? x.source) === key);
    const dropRec = r.filtered.find(f => f.url === key && !String(f.reason).startsWith('held:'));
    const got = kept ? (String(kept.check).startsWith('model') ? 'kept-model' : 'kept-words') : dropRec ? 'dropped' : 'missing';
    const ok = got === want && !(kept && dropRec) && (got !== 'dropped' || !!dropRec);
    if (!ok) bad++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} (${what}): ${got}${kept && dropRec ? ' + drop record' : ''}`);
  }
}
// A museum object dropped for Thai stays kept for Japanese.
const r = mergeDay(keptModel, dropModelOtherLang);
const ok = r.museums.length === 1 && r.filtered.length === 1;
if (!ok) bad++;
console.log(`${ok ? 'ok  ' : 'FAIL'} museum dropped for th, kept for ja: ${r.museums.length} kept, ${r.filtered.length} drop records`);
console.log(bad ? `${bad} merge case(s) failed` : 'all merge cases pass');
process.exit(bad ? 1 : 0);
