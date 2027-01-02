// Loads the source list and the filter rules as one object for the rules code.
import { readFileSync } from 'node:fs';
const read = f => JSON.parse(readFileSync(new URL(`../../config/${f}`, import.meta.url), 'utf8'));
export function loadConfig() {
  const sources = read('feed-sources.json');
  const filter = read('filter-rules.json');
  return { ...sources, politicsWords: filter.politicsWords, adWords: filter.adWords, adPhrases: filter.adPhrases, filter };
}
