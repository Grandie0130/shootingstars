// Per-source keep/drop rules from config/filter-rules.json (sourceRules and word lists), shared by the daily
// gatherer and the source checker so the numbers in the report are the ones the site gets.
// Returns null to keep an item, or the reason it is dropped.
//
// English and Persian word lists are matched as whole words: a match must not sit inside
// a longer word (Persian جنگ does not match جنگل, English "protest" does not match "Protestant").
// Persian words may carry the usual endings (ها، های، ی، ان، ات، ای), so تحریم‌ها and جنگی still match.
// Thai, Japanese and Chinese are written without spaces between words, so they are matched as
// plain text; their lists carry their own exceptions, e.g. ศาล(?!า|เจ้า).
const WHOLE_WORD = new Set(['en', 'fa']);
const FA_ENDINGS = '(?:\\u200c?(?:هایی|های|ها|ای|ی|ان|ات))?';
const cache = new Map();
const MAX_PATTERN = 4000;
function compile(src, whole, endings = '') {
  if (!src) return null;
  const k = `${whole}:${endings}:${src}`;
  if (!cache.has(k)) {
    if (src.length > MAX_PATTERN) throw new Error(`rule pattern longer than ${MAX_PATTERN} characters`);
    cache.set(k, new RegExp(whole ? `(?<![\\p{L}\\p{M}])(?:${src})${endings}(?![\\p{L}\\p{M}\\u200c])` : src, 'iu'));
  }
  return cache.get(k);
}
const MAX_TEXT = 5000; // long article bodies are cut so a rule can never scan megabytes
// Persian is often typed with Arabic ي and ك; the word lists use ی and ک.
const norm = s => String(s ?? '').replace(/ي/g, 'ی').replace(/ك/g, 'ک');

/** Compiles every rule once so a broken pattern in the config is reported at start, not mid-run. */
export function checkRules(cfg) {
  const errors = [];
  const tryIt = (what, src, whole) => { try { compile(src, whole); } catch (e) { errors.push(`${what}: ${e.message}`); } };
  for (const [lang, v] of Object.entries(cfg.politicsWords ?? {})) try { polRule(cfg, lang); } catch (e) { errors.push(`politicsWords.${lang}: ${e.message}`); }
  for (const lang of Object.keys(cfg.abuseWords ?? {})) try { abuseRule(cfg, lang); } catch (e) { errors.push(`abuseWords.${lang}: ${e.message}`); }
  for (const [lang, v] of Object.entries(cfg.adWords ?? {})) tryIt(`adWords.${lang}`, v, false);
  for (const s of cfg.text ?? []) tryIt(`${s.id}.adWords+excludeWords`, [cfg.adWords?.[s.lang], s.excludeWords].filter(Boolean).join('|'), false);
  tryIt('adPhrases', cfg.adPhrases, false);
  for (const s of [...(cfg.text ?? []), ...(cfg.sky ?? [])]) for (const k of ['includeCategories', 'excludeCategories', 'excludeWords']) tryIt(`${s.id}.${k}`, s[k], false);
  return errors;
}

const polRule = (cfg, lang) => compile(cfg.politicsWords?.[lang], WHOLE_WORD.has(lang), lang === 'fa' ? FA_ENDINGS : '');
const abuseRule = (cfg, lang) => compile(cfg.abuseWords?.[lang], WHOLE_WORD.has(lang), lang === 'fa' ? FA_ENDINGS : '');
// Reasons that layer 2 may overturn (the word only suggests the subject).
export const FLAG_REASONS = new Set(['politics or war words', 'abuse words']);

// detail.match receives the text that matched, so a wrong drop can be traced to its word.
export function dropReason(src, item, cfg, detail = {}) {
  const cats = (item.categories ?? []).map(c => norm(c).slice(0, 200));
  const title = norm(item.title).slice(0, 500);
  const body = norm(item.text ?? item.summary).slice(0, MAX_TEXT);
  const all = `${title} ${body} ${cats.join(' ')}`;
  const exc = compile(src.excludeCategories, false), inc = compile(src.includeCategories, false);
  const hit = (re, ...texts) => { for (const t of texts) { const m = re.exec(t); if (m) { detail.match = m[0]; return true; } } return false; };
  if (exc && hit(exc, ...cats)) return 'excluded category';
  if (inc && !cats.some(c => inc.test(c))) return 'not in wanted categories';
  // Advertising: short markers are checked in the title and categories only; phrases anywhere.
  const adTitle = compile([cfg.adWords?.[src.lang], src.excludeWords].filter(Boolean).join('|'), false);
  if (adTitle && hit(adTitle, title, ...cats)) return 'advertising or sponsored';
  const adText = compile(cfg.adPhrases, false);
  if (adText && hit(adText, body)) return 'advertising or sponsored';
  // Politics: the source's own language and English (feeds in any language often carry English tags).
  for (const lang of new Set([src.lang, 'en'])) {
    const pol = polRule(cfg, lang);
    if (pol && hit(pol, all)) return 'politics or war words';
  }
  for (const lang of new Set([src.lang, 'en'])) {
    const ab = abuseRule(cfg, lang);
    if (ab && hit(ab, all)) return 'abuse words';
  }
  return null;
}
