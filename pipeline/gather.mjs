// Daily gathering: fetches every source in config/feed-sources.json, applies each
// source's category and word rules, drops anything already gathered on an earlier
// day, and writes data/raw/<date>.json for the card builder.
// A failing source never stops the run; its error is recorded in the output.
// Usage: node pipeline/gather.mjs [--date YYYY-MM-DD] [--out DIR] [--broken-source-test] [--museums N]
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { get, parseFeed, fetchKp } from './lib/feeds.mjs';
import { dropReason, checkRules, FLAG_REASONS } from './lib/rules.mjs';
import { decide } from './lib/decide.mjs';
import { classify } from './lib/classify.mjs';
import { museumTopic } from './lib/museum-topic.mjs';
import { loadConfig } from './lib/config.mjs';

const arg = (name, dflt) => { const i = process.argv.indexOf(name); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : dflt; };
// Date in Taiwan time: the daily run at 06:23 Taiwan time is 22:23 UTC of the day before.
const date = arg('--date', new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' }));
const OUT = arg('--out', new URL('../data/', import.meta.url).pathname);
const MUSEUM_N = Number(arg('--museums', 12));
const cfg = loadConfig();
// Text from feeds, sources and the model is printed on one line without '::' so it cannot become an Actions command.
const safe = s => String(s).replace(/[\r\n\u2028\u2029]+/g, ' ').replace(/::/g, ': :');
const filtered = [];   // every item dropped for its content, with layer and reason (step 4)
const ruleErrors = checkRules(cfg);
if (ruleErrors.length) { for (const e of ruleErrors) console.error(`bad rule: ${e}`); process.exit(2); }
if (process.argv.includes('--broken-source-test')) cfg.text.push({ id: 'broken-test', name: 'Broken test source', lang: 'en', topics: ['art'], type: 'rss', url: 'https://broken.invalid/feed', home: 'https://broken.invalid/' });

// ---- already-seen list, so the same article never appears twice ----
const SEEN = `${OUT}/seen.json`;
const KEEP_DAYS = 90;
const seen = existsSync(SEEN) ? JSON.parse(readFileSync(SEEN, 'utf8')) : {};
export function normUrl(u) {
  try {
    const x = new URL(u.trim());
    x.hash = '';
    for (const k of [...x.searchParams.keys()]) if (/^(utm_|fbclid|gclid|ref$|source$)/i.test(k)) x.searchParams.delete(k);
    x.hostname = x.hostname.replace(/^www\./, '');
    x.protocol = 'https:';
    return x.href.replace(/\/$/, '');
  } catch { return u.trim(); }
}
const key = u => createHash('sha256').update(normUrl(u)).digest('hex').slice(0, 20);

function applyRules(src, items) {
  const maxAge = (src.maxAgeDays ?? 4) * 864e5;
  // The age window counts from the moment of the run; with --date, from the end of that day in Taiwan.
  const now = process.argv.includes('--date') ? Date.parse(`${date}T23:59:59+08:00`) : Date.now();
  const dropped = {};
  const drop = r => { dropped[r] = (dropped[r] ?? 0) + 1; return false; };
  const flagged = [];   // caught by the politics word list: the model check decides whether politics is the main subject
  const kept = items.filter(it => {
    const ts = Date.parse(it.published);
    if (!it.title || !/^https:\/\//.test(normUrl(it.url || ''))) return drop('no title or link');
    if (!Number.isFinite(ts)) return drop('no date');
    if (now - ts > maxAge || ts - now > 864e5) return drop('too old');
    if (seen[key(it.url)] && seen[key(it.url)] !== date) return drop('already gathered earlier');
    const detail = {};
    const r = dropReason(src, it, cfg, detail);
    if (FLAG_REASONS.has(r)) { flagged.push({ ...it, layer1: r, match: detail.match }); return drop(r); }
    if (r) { const d = decide({ sourceId: src.id, layer1: r, match: detail.match }, null, cfg.filter); filtered.push({ sourceId: src.id, title: String(it.title).slice(0, 300), url: normUrl(it.url), layer: d.layer, reason: d.reason }); return drop(r); }
    return true;
  });
  return { kept, dropped, flagged };
}

async function gatherFeed(src) {
  const started = Date.now();
  try {
    const items = parseFeed(await get(src.url, { timeout: 25000 }));
    const { kept, dropped, flagged } = applyRules(src, items);
    return {
      log: { id: src.id, ok: true, fetched: items.length, kept: kept.length, dropped, ms: Date.now() - started },
      items: [...kept, ...flagged].map(it => ({
        layer1: it.layer1 ?? null, match: it.match ?? null,
        id: `${src.id}:${key(it.url)}`, sourceId: src.id, source: src.name, home: src.home, lang: src.lang, topics: src.topics, region: src.region,
        title: it.title, url: normUrl(it.url), summary: (it.text || '').slice(0, 900), ...(it.full && it.full.length > (it.text || '').length + 200 ? { body: it.full.slice(0, 5000) } : {}), published: new Date(Date.parse(it.published)).toISOString(),
        categories: it.categories ?? [],
        image: src.images === 'show' ? it.image ?? null : null,
      })),
    };
  } catch (e) {
    return { log: { id: src.id, ok: false, error: String(e.message || e), ms: Date.now() - started }, items: [] };
  }
}

// ---- museums: only objects whose own record says CC0 / public domain ----
const MUSEUM_QUERIES = { fa: ['Iran', 'Persian', 'Afghanistan'], th: ['Thailand', 'Thai'], ja: ['Japan'], en: ['design', 'interior', 'poster'] };
const pick = (list, n, salt) => [...list].sort((a, b) => key(`${salt}${a}`).localeCompare(key(`${salt}${b}`))).slice(0, n);
// Museum's own description (Cleveland, Chicago); the Met's API has none.
const stripTags = s => String(s ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#\d+;|&\w+;/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 2500);
async function museumObjects(m, lang, q, n) {
  const out = [];
  if (m.type === 'met') {
    const s = await get(`${m.search}?isPublicDomain=true&hasImages=true&q=${encodeURIComponent(q)}`, { as: 'json' });
    for (const id of pick(s.objectIDs ?? [], n * 3, date)) {
      if (out.length >= n) break;
      const o = await get(`${m.object}${id}`, { as: 'json' }).catch(() => null);
      if (o?.isPublicDomain === true && o.primaryImageSmall) out.push({ title: o.title, author: o.artistDisplayName || `Unknown (${o.culture || o.country || 'unknown'})`, era: o.objectDate, region: o.country || o.culture, url: o.primaryImageSmall, source: o.objectURL, license: 'public-domain' });
    }
  } else if (m.type === 'cleveland') {
    const s = await get(`${m.search}?cc0=1&has_image=1&q=${encodeURIComponent(q)}&limit=${n * 3}`, { as: 'json' });
    for (const o of pick(s.data ?? [], n, date)) if (o.share_license_status === 'CC0' && o.images?.web?.url) out.push({ about: stripTags([o.wall_description, o.description, o.did_you_know].filter(Boolean).join(' ')), title: o.title, author: o.creators?.[0]?.description || `Unknown (${o.culture?.[0] || 'unknown'})`, era: o.creation_date, region: o.culture?.[0], url: o.images.web.url, source: o.url, license: 'cc0' });
  } else if (m.type === 'aic') {
    const s = await get(`${m.search}?q=${encodeURIComponent(q)}&query[term][is_public_domain]=true&fields=id,title,artist_display,date_display,place_of_origin,image_id,is_public_domain,description,short_description&limit=${n * 3}`, { as: 'json' });
    const iiif = s.config?.iiif_url || 'https://www.artic.edu/iiif/2';
    for (const o of pick(s.data ?? [], n, date)) if (o.is_public_domain === true && o.image_id) out.push({ about: stripTags([o.short_description, o.description].filter(Boolean).join(' ')), title: o.title, author: o.artist_display || 'Unknown', era: o.date_display, region: o.place_of_origin, url: `${iiif}/${o.image_id}/full/843,/0/default.jpg`, source: `https://www.artic.edu/artworks/${o.id}`, license: 'cc0' });
  }
  return out.map(x => ({ ...x, museum: m.id, lang, query: q, topic: museumTopic(x.title), id: `${m.id}:${key(x.source)}` }));
}

const started = Date.now();
const logs = [];
let items = [];
const held = new Set();
const feedResults = await Promise.all([...cfg.text, ...(cfg.sky ?? []).filter(s => s.type === 'rss')].map(gatherFeed));
for (const r of feedResults) { logs.push(r.log); items.push(...r.items); }

const museums = [];
for (const m of cfg.museums) {
  for (const [lang, qs] of Object.entries(MUSEUM_QUERIES)) {
    const q = pick(qs, 1, date + m.id)[0];
    try {
      const got = await museumObjects(m, lang, q, Math.ceil(MUSEUM_N / cfg.museums.length));
      const fresh = got.filter(o => !(seen[key(o.source)] && seen[key(o.source)] !== date));
      museums.push(...fresh);
      logs.push({ id: `${m.id}/${lang}`, ok: true, fetched: got.length, kept: fresh.length, dropped: got.length - fresh.length ? { 'already gathered earlier': got.length - fresh.length } : {} });
    } catch (e) { logs.push({ id: `${m.id}/${lang}`, ok: false, error: String(e.message || e) }); }
  }
}

let kp = null;
const kpSrc = (cfg.sky ?? []).find(s => s.type === 'kp');
if (kpSrc) { try { kp = await fetchKp(kpSrc); logs.push({ id: kpSrc.id, ok: true }); } catch (e) { logs.push({ id: kpSrc.id, ok: false, error: String(e.message || e) }); } }

// Same article listed by two feeds (e.g. Dezeen and Dezeen interiors): keep the first.
const byUrl = new Map();
for (const it of items) if (!byUrl.has(it.url)) byUrl.set(it.url, it);
items = [...byUrl.values()].sort((a, b) => b.published.localeCompare(a.published));

// ---- museum objects: only from the language's own area (English takes any), then the same content check ----
const inArea = (o) => { const want = cfg.filter.museumRegions?.[o.lang]; if (!want) return true; const place = `${o.region ?? ''} ${o.author ?? ''}`.toLowerCase(); return want.some(w => new RegExp(`(^|[^\\p{L}])${w}($|[^\\p{L}])`, 'u').test(place)); };   // whole words: 'edo' must not match 'Edouard'
const museumSrc = { id: 'museum', lang: 'en' };
const museumChecks = [];
for (const o of museums.splice(0)) {
  if (!inArea(o)) { filtered.push({ sourceId: `museum/${o.museum}`, lang: o.lang, title: o.title, url: o.source, layer: 1, reason: `museum object not from a ${o.lang} area (${o.region ?? 'no place'})` }); continue; }
  const detail = {};
  const r = dropReason(museumSrc, { title: o.title, summary: '', categories: [] }, cfg, detail);
  museumChecks.push({ o, check: { id: o.id, sourceId: 'museum', lang: 'en', title: o.title, summary: `Museum object. Maker: ${o.author ?? 'unknown'}. Date: ${o.era ?? 'unknown'}. Place: ${o.region ?? 'unknown'}.`, categories: [], layer1: r, match: detail.match } });
}

// ---- content filter layer 2: the model judges the main subject (config/filter-rules.json) ----
const toCheck = [...items, ...museumChecks.filter(m => !m.check.layer1 || FLAG_REASONS.has(m.check.layer1)).map(m => m.check)];
const { verdicts, calls: modelCalls } = await classify(toCheck, cfg.filter);
for (const { o, check } of museumChecks) {
  const d = decide(check, verdicts.get(o.id), cfg.filter);
  if (!d.keep) { filtered.push({ sourceId: `museum/${o.museum}`, lang: o.lang, title: o.title, url: o.source, layer: d.layer, reason: d.reason }); if (d.held) held.add(o.source); continue; }
  const v = verdicts.get(o.id) ?? {};
  o.check = d.check; o.placeRegion = o.region;
  if (v.region && v.region !== 'unknown') o.region = v.region;
  museums.push(o);
}
items = items.filter(it => {
  const d = decide(it, verdicts.get(it.id), cfg.filter);
  // Keep the word that flagged it: recheck.mjs later knows the model judged the item with that word in view.
  if (d.keep && it.layer1 && it.match) it.flagged = it.match;
  delete it.layer1; delete it.match;
  if (d.keep) {
    it.check = d.check;
    const v = verdicts.get(it.id) ?? {};
    // One topic and region per item for the schedule: the model's if it gave one, else the source's first topic and region.
    it.topic = v.topic ?? (it.topics ?? [])[0] ?? 'art';
    it.region = v.region && v.region !== 'unknown' ? v.region : it.region ?? 'unknown';
    it.obituary = v.obituary === true;
    return true;
  }
  filtered.push({ sourceId: it.sourceId, title: it.title, url: it.url, layer: d.layer, reason: d.reason });
  if (d.held) held.add(it.url);
  return false;
});

for (const it of items) seen[key(it.url)] ??= date;
for (const f of filtered) if (f.layer !== 1 && !held.has(f.url)) seen[key(f.url)] ??= date;   // judged by the model: do not judge again
for (const o of museums) seen[key(o.source)] ??= date;
const cutoff = new Date(Date.parse(date) - KEEP_DAYS * 864e5).toISOString().slice(0, 10);
for (const [k, d] of Object.entries(seen)) if (d < cutoff) delete seen[k];

const count = {};
for (const it of items) count[it.lang] = (count[it.lang] ?? 0) + 1;
const mcount = {};
for (const o of museums) mcount[o.lang] = (mcount[o.lang] ?? 0) + 1;
const out = { date, generatedAt: new Date().toISOString(), counts: { articles: count, museumObjects: mcount, filteredOut: filtered.length, modelCalls }, sources: logs, kp, items, museums, filtered };

mkdirSync(`${OUT}/raw`, { recursive: true });
// A second run on the same day adds to that day's file instead of replacing it, so a rerun
// without the model check cannot shrink what an earlier, checked run kept.
const dayFile = `${OUT}/raw/${date}.json`;
if (existsSync(dayFile)) {
  try {
    const prev = JSON.parse(readFileSync(dayFile, 'utf8'));
    const add = (a, b, k) => { const have = new Set(a.map(k)); return [...a, ...b.filter(x => !have.has(k(x)))]; };
    // Same item in both runs: keep the model-checked version (a rerun without the key must not replace
    // the model's topic, region and obituary flag); otherwise this run's version, which may carry newer fields.
    const byModel = x => String(x?.check ?? '').startsWith('model');
    const better = (cur, old) => (byModel(old) && !byModel(cur) ? old : cur);
    const mKey = x => `${x.source}#${x.lang}`;   // a museum object can be kept for one language and not another
    const fKey = x => (x.lang && String(x.sourceId).startsWith('museum/') ? `${x.url}#${x.lang}` : x.url);
    // What the model dropped in THIS run (not held) also removes an older, unchecked "kept" copy.
    const modelDropped = new Set(out.filtered.filter(x => (x.layer === 2 || x.layer === '1+2') && !String(x.reason).startsWith('held:')).map(fKey));
    const merge = (now, before, k) => { const old = new Map(before.map(x => [k(x), x])); const have = new Set(now.map(k)); return [...now.map(x => better(x, old.get(k(x)))), ...before.filter(x => !have.has(k(x)) && !modelDropped.has(k(x)))]; };
    out.items = merge(out.items, prev.items ?? [], x => x.url);
    out.museums = merge(out.museums, prev.museums ?? [], mKey);
    const kept = new Set([...out.items.map(x => x.url), ...out.museums.map(mKey)]);
    out.filtered = add(prev.filtered ?? [], out.filtered, fKey).filter(x => !kept.has(fKey(x)));
    out.runs = [...(prev.runs ?? [{ generatedAt: prev.generatedAt, counts: prev.counts }]), { generatedAt: out.generatedAt, counts: out.counts }];
    const byLang = list => list.reduce((m, x) => (m[x.lang] = (m[x.lang] ?? 0) + 1, m), {});
    out.counts = { ...out.counts, filteredOut: out.filtered.length, articles: byLang(out.items), museumObjects: byLang(out.museums), modelCalls: (prev.runs ?? [{ counts: prev.counts }]).reduce((n, r) => n + (r.counts?.modelCalls ?? 0), 0) + modelCalls };
  } catch (e) { console.log(`::error::could not merge with ${dayFile}, not overwriting it: ${safe(e.message)}`); process.exit(1); }
}
const write = (f, data) => { writeFileSync(`${f}.tmp`, JSON.stringify(data, null, 1)); renameSync(`${f}.tmp`, f); };
write(`${OUT}/raw/${date}.json`, out);
write(SEEN, seen);

const failed = logs.filter(l => !l.ok);
const unchecked = items.filter(it => it.check === 'word list only').length;
console.log(`gathered ${items.length} articles and ${museums.length} museum objects in ${((Date.now() - started) / 1000).toFixed(0)}s; filtered out ${filtered.length}; model calls ${modelCalls}; kept on the word lists alone (no model verdict): ${unchecked}`);
for (const f of filtered) console.log(`  filtered [layer ${f.layer}] ${f.sourceId}: ${safe(f.reason)} | ${safe(f.title).slice(0, 90)}`);
const heldCount = filtered.filter(f => String(f.reason).startsWith('held:')).length;
if (!process.env.ANTHROPIC_API_KEY) console.log('::warning::no ANTHROPIC_API_KEY: content was checked by the word lists only');
else if (unchecked || heldCount || filtered.some(f => /model check not available/.test(f.reason)))
  console.log(`::warning::model check missing for some items (kept on word lists ${unchecked}, held ${heldCount}); check the API key and the log`);
for (const l of ['en', 'ja', 'th', 'fa']) console.log(`  ${l}: ${count[l] ?? 0} articles, ${mcount[l] ?? 0} museum objects`);
console.log(`Kp: ${kp ? kp.kp : 'unavailable'}`);
for (const l of logs) console.log(`  ${l.ok ? 'ok  ' : 'FAIL'} ${l.id}${l.ok ? ` fetched ${l.fetched ?? '-'} kept ${l.kept ?? '-'} ${Object.entries(l.dropped ?? {}).map(([k, v]) => `${k}: ${v}`).join(', ')}` : ` ${safe(l.error)}`}`);
if (failed.length) console.log(`::warning::${failed.length} source(s) failed: ${failed.map(l => l.id).join(', ')}`);
// Nothing gathered is a failure, unless items were held back to retry next run (model not available).
process.exitCode = items.length + museums.length || heldCount ? 0 : 1;
