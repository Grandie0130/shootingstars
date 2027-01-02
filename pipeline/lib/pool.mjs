// Builds the card pool for the schedule from several gathered days (used by the check now and by the app in step 11).
// Rules: only items and museum objects that passed the content check (`check`), unless includeUnchecked;
// a newer day's "dropped" beats an older day's "kept" for the same link; today's word lists are applied again.
import { recheck } from './recheck.mjs';
import { dropReason } from './rules.mjs';
import { museumTopic } from './museum-topic.mjs';

export function buildPool(days, cfg, { includeUnchecked = false, log = () => {} } = {}) {
  const droppedOn = new Map();
  // Museum drops count per language (an object can be out of area for Thai and fine for English).
  const key = (url, sourceId, lang) => (String(sourceId ?? '').startsWith('museum/') || sourceId === 'museum' ? `${url}#${lang}` : url);
  for (const d of days) for (const x of d.filtered ?? []) {
    if (!x.url || String(x.reason).startsWith('held:')) continue;
    const k = key(x.url, x.sourceId, x.lang), date = String(d.date ?? '');
    if (date > (droppedOn.get(k) ?? '')) droppedOn.set(k, date);
  }
  const newerDrop = (url, date) => droppedOn.has(url) && droppedOn.get(url) >= String(date ?? '');
  const museumSrc = { id: 'museum', lang: 'en' };
  const pool = [];
  for (const d of days) {
    const { kept, dropped } = recheck((d.items ?? []).filter(x => (includeUnchecked || x.check) && !newerDrop(x.url, d.date)), cfg);
    for (const x of dropped) log(`rechecked out: ${x.reason} "${x.match}" | ${String(x.title).slice(0, 70)}`);
    for (const it of kept) pool.push({ id: it.id, lang: it.lang, topic: it.topic ?? it.topics?.[0] ?? 'art', region: it.region ?? 'unknown', obituary: !!it.obituary, title: it.title });
    for (const m of d.museums ?? []) {
      if (!(includeUnchecked || m.check) || newerDrop(`${m.source}#${m.lang}`, d.date)) continue;
      const r = dropReason(museumSrc, { title: m.title, summary: '', categories: [] }, cfg);
      if (r) { log(`rechecked out: ${r} | ${String(m.title).slice(0, 70)}`); continue; }
      pool.push({ museum: true, id: m.id, lang: m.lang, topic: museumTopic(m.title), region: m.region ?? 'unknown', title: m.title });
    }
  }
  const ids = new Set();
  return pool.filter(c => !ids.has(c.id) && ids.add(c.id));
}
