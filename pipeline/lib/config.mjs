// Loads the source list and the filter rules as one object. Per-source section rules
// live in config/filter-rules.json (sourceRules) and are merged onto each source here.
import { readFileSync } from 'node:fs';
const read = f => JSON.parse(readFileSync(new URL(`../../config/${f}`, import.meta.url), 'utf8'));
export function loadConfig() {
  const sources = read('feed-sources.json');
  const filter = read('filter-rules.json');
  const withRules = list => (list ?? []).map(s => ({ ...s, ...(filter.sourceRules?.[s.id] ?? {}) }));
  return { ...sources, text: withRules(sources.text), sky: withRules(sources.sky),
    politicsWords: filter.politicsWords, abuseWords: filter.abuseWords, adWords: filter.adWords, adPhrases: filter.adPhrases, filter };
}
