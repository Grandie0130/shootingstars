// Per-source keep/drop rules from config/feed-sources.json, shared by the daily
// gatherer and the source checker so the numbers in the report are the ones the site gets.
// Returns null to keep an item, or the reason it is dropped.
const cache = new Map();
const rx = s => { if (!s) return null; if (!cache.has(s)) cache.set(s, new RegExp(s, 'iu')); return cache.get(s); };

export function dropReason(src, item, cfg) {
  const cats = item.categories ?? [];
  const text = `${item.title ?? ''} ${item.text ?? item.summary ?? ''}`;
  const exc = rx(src.excludeCategories), inc = rx(src.includeCategories);
  if (exc && cats.some(c => exc.test(c))) return 'excluded category';
  if (inc && !cats.some(c => inc.test(c))) return 'not in wanted categories';
  const ads = rx([cfg.adWords?.[src.lang], src.excludeWords].filter(Boolean).join('|'));
  if (ads && (ads.test(text) || cats.some(c => ads.test(c)))) return 'advertising or sponsored';
  const pol = rx(cfg.politicsWords?.[src.lang]);
  if (pol && (pol.test(text) || cats.some(c => pol.test(c)))) return 'politics or war words';
  return null;
}
