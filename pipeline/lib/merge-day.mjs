// Merges a rerun of the same day into the day's file (gather.mjs). For each article (by link) and each
// museum object per language (link#lang) the final verdict is, in this order:
//   1. a model verdict (kept with check "model...", or dropped at layer 2 / "1+2") beats a word-list verdict;
//   2. between verdicts of the same kind, the newer run wins; inside one run a drop wins over a keep
//      (drops are offered last), which is the safer side;
//   3. "held" (no model available for a held source) is not a verdict: anything else beats it.
// So a rerun without the key can neither bring back what the model dropped nor replace what it kept.
// Records without a link keep their own identity (id, or their position) instead of sharing one key.
let anon = 0;
const own = x => `#no-link:${x.id ?? x.title ?? ''}:${anon++}`;
export const itemKey = x => x.url || own(x);
export const museumKey = x => (x.source ? `${x.source}#${x.lang}` : own(x));
export const filteredKey = x => (!x.url ? own(x) : x.lang && String(x.sourceId).startsWith('museum/') ? `${x.url}#${x.lang}` : x.url);

const isHeld = f => String(f.reason).startsWith('held:');
const rankKept = x => (String(x?.check ?? '').startsWith('model') ? 2 : 1);
const rankDropped = f => (isHeld(f) ? 0 : f.layer === 2 || f.layer === '1+2' ? 2 : 1);

export function mergeDay(prev, out) {
  const best = new Map();   // key -> { rank, run, kind: 'item'|'museum'|'filtered', x }
  const offer = (key, rank, run, kind, x) => {
    const cur = best.get(key);
    if (!cur || rank > cur.rank || (rank === cur.rank && run >= cur.run)) best.set(key, { rank, run, kind, x });
  };
  [[prev, 0], [out, 1]].forEach(([d, run]) => {
    for (const x of d.items ?? []) offer(itemKey(x), rankKept(x), run, 'item', x);
    for (const x of d.museums ?? []) offer(museumKey(x), rankKept(x), run, 'museum', x);
    for (const f of d.filtered ?? []) offer(filteredKey(f), rankDropped(f), run, 'filtered', f);
  });
  const pick = kind => [...best.values()].filter(v => v.kind === kind).map(v => v.x);
  // Order: kept entries of this run first, then older ones; drop records oldest first.
  const order = (list, key, kind) => { const want = new Set(pick(kind)); const seen = new Set(); return list.filter(x => want.has(x) && !seen.has(key(x)) && seen.add(key(x))); };
  return {
    items: order([...(out.items ?? []), ...(prev.items ?? [])], itemKey, 'item'),
    museums: order([...(out.museums ?? []), ...(prev.museums ?? [])], museumKey, 'museum'),
    filtered: order([...(prev.filtered ?? []), ...(out.filtered ?? [])], filteredKey, 'filtered'),
  };
}
