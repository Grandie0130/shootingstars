// Per-source keep/drop rules from config/feed-sources.json, shared by the daily
// gatherer and the source checker so the numbers in the report are the ones the site gets.
// Returns null to keep an item, or the reason it is dropped.
//
// Word lists are matched as whole words: a match must not sit inside a longer word
// (Persian جنگ does not match جنگل, English "protest" does not match "Protestant").
// Thai is written without spaces, so Thai entries carry their own exceptions, e.g. ศาล(?!า|เจ้า).
const cache = new Map();
const MAX_PATTERN = 4000;
function compile(src, whole) {
  if (!src) return null;
  const k = `${whole}:${src}`;
  if (!cache.has(k)) {
    if (src.length > MAX_PATTERN) throw new Error(`rule pattern longer than ${MAX_PATTERN} characters`);
    cache.set(k, new RegExp(whole ? `(?<![\\p{L}\\p{M}])(?:${src})(?![\\p{L}\\p{M}\\u200c])` : src, 'iu'));
  }
  return cache.get(k);
}
const MAX_TEXT = 5000; // long article bodies are cut so a rule can never scan megabytes

export function dropReason(src, item, cfg) {
  const cats = (item.categories ?? []).map(c => String(c).slice(0, 200));
  const title = String(item.title ?? '').slice(0, 500);
  const body = String(item.text ?? item.summary ?? '').slice(0, MAX_TEXT);
  const all = `${title} ${body} ${cats.join(' ')}`;
  const exc = compile(src.excludeCategories, false), inc = compile(src.includeCategories, false);
  if (exc && cats.some(c => exc.test(c))) return 'excluded category';
  if (inc && !cats.some(c => inc.test(c))) return 'not in wanted categories';
  // Advertising: short markers are checked in the title and categories only; phrases anywhere.
  const adTitle = compile([cfg.adWords?.[src.lang], src.excludeWords].filter(Boolean).join('|'), false);
  if (adTitle && (adTitle.test(title) || cats.some(c => adTitle.test(c)))) return 'advertising or sponsored';
  const adText = compile(cfg.adPhrases, false);
  if (adText && adText.test(body)) return 'advertising or sponsored';
  // Politics: the source's own language and English (feeds in any language often carry English tags).
  for (const lang of new Set([src.lang, 'en'])) {
    const pol = compile(cfg.politicsWords?.[lang], lang !== 'th');
    if (pol && pol.test(all)) return 'politics or war words';
  }
  return null;
}
