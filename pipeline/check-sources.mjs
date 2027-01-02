// Fetches every source in config/feed-sources.json once and reports whether it works.
// Museums: looks at objects one by one and keeps only those whose own record says CC0 / public domain.
// Usage: node pipeline/check-sources.mjs [--museum-sample N]   (writes data/source-check.json; exit 1 if any source fails)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const cfg = JSON.parse(readFileSync(new URL('../config/feed-sources.json', import.meta.url), 'utf8'));
const ai = process.argv.indexOf('--museum-sample');
const N = ai > 0 ? Number(process.argv[ai + 1]) : 30;
if (!Number.isInteger(N) || N < 1 || N > 60) { console.error('--museum-sample must be a whole number from 1 to 60'); process.exit(2); }
const UA = { 'User-Agent': 'SiderealFeed/1.0 (+https://grandie0130.github.io/shootingstars/)' };
const MAX_BYTES = 10 * 1024 * 1024;
const STALE_DAYS = 45;
const DEADLINE = Date.now() + 8 * 60 * 1000; // stop starting new work after 8 minutes so results are always written
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clean = s => String(s ?? '').replace(/[\r\n]+/g, ' ').replace(/::/g, ': :').slice(0, 300);

async function get(url, as = 'text') {
  if (Date.now() > DEADLINE) throw new Error('skipped: time budget used up');
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30000) });
  if (r.status === 429) { const e = new Error('HTTP 429'); e.retryAfter = Number(r.headers.get('retry-after')) || 5; throw e; }
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  if (Number(r.headers.get('content-length')) > MAX_BYTES) throw new Error('response too large');
  const reader = r.body.getReader(); const chunks = []; let size = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > MAX_BYTES) { await reader.cancel(); throw new Error('response too large'); } chunks.push(value); }
  const text = Buffer.concat(chunks).toString('utf8');
  return as === 'json' ? JSON.parse(text) : text;
}

const out = { checkedAt: new Date().toISOString(), text: [], museums: [] };
const save = () => { mkdirSync(new URL('../data/', import.meta.url), { recursive: true }); writeFileSync(new URL('../data/source-check.json', import.meta.url), JSON.stringify(out, null, 1)); };

async function checkFeed(s) {
  try {
    if (s.type === 'apod') {
      const d = await get('https://api.nasa.gov/planetary/apod?api_key=DEMO_KEY', 'json');
      const ok = typeof d?.date === 'string' && (d.media_type === 'video' || /^https:\/\//.test(d?.url ?? ''));
      return { id: s.id, ok, items: ok ? 1 : 0, newest: d?.date ?? null };
    }
    if (s.type === 'kp') {
      const k = await get(s.url, 'json');
      const rows = Array.isArray(k) ? k : [];
      const last = rows.at(-1);
      const raw = Array.isArray(last) ? last[1] : (last?.Kp ?? last?.kp_index);
      const kp = raw === null || raw === '' || raw === undefined ? NaN : Number(raw);
      const time = Array.isArray(last) ? last[0] : last?.time_tag;
      const fresh = Date.now() - Date.parse(`${String(time).replace(' ', 'T')}Z`.replace(/Z+$/, 'Z')) < 2 * 864e5;
      return { id: s.id, ok: Number.isFinite(kp) && kp >= 0 && kp <= 9 && fresh, items: rows.length, newest: clean(time), kp: Number.isFinite(kp) ? kp : null };
    }
    const x = await get(s.url);
    const items = (x.match(/<item[\s>]|<entry[\s>]/g) ?? []).length;
    const dates = [...x.matchAll(/<(?:pubDate|updated|published|dc:date)>([^<]+)</g)].map(m => Date.parse(m[1])).filter(Number.isFinite);
    const newestMs = dates.length ? Math.max(...dates) : NaN;
    const stale = !(Date.now() - newestMs < STALE_DAYS * 864e5);
    const ads = s.excludeCategories ? (x.match(/<category>(?:<!\[CDATA\[)?([^<\]]*)/g) ?? []).filter(c => new RegExp(s.excludeCategories, 'i').test(c)).length : 0;
    return { id: s.id, ok: items > 0 && !stale, items, newest: Number.isFinite(newestMs) ? new Date(newestMs).toISOString() : null, ...(stale ? { error: `newest item older than ${STALE_DAYS} days or undated` } : {}), excludedCategoryHits: ads };
  } catch (e) { return { id: s.id, ok: false, error: clean(e.message) }; }
}

async function met(m) {
  const s = await get(`${m.search}?isPublicDomain=true&hasImages=true&q=Iran`, 'json');
  const rows = []; let looked = 0, errors = 0;
  for (const id of s.objectIDs ?? []) {
    if (rows.length >= N || looked >= N * 4 || Date.now() > DEADLINE) break;
    looked++;
    try {
      const o = await get(`${m.object}${id}`, 'json');
      if (o.isPublicDomain === true && o.primaryImageSmall) rows.push({ id, publicDomain: true, image: true });
    } catch (e) {
      errors++;
      if (e.retryAfter) { await sleep(Math.min(e.retryAfter, 30) * 1000); }
      if (errors > 5) break;
    }
    await sleep(100); // be gentle with the Met's API
  }
  return Object.assign(rows, { looked, errors });
}
async function cleveland(m) {
  const s = await get(`${m.search}?cc0=1&has_image=1&q=Japan&limit=${N}`, 'json');
  return (s.data ?? []).map(o => ({ id: o.id, publicDomain: o.share_license_status === 'CC0', image: !!o.images?.web?.url }));
}
async function aic(m) {
  const s = await get(`${m.search}?q=Persian&query[term][is_public_domain]=true&fields=id,is_public_domain,image_id&limit=${N}`, 'json');
  return (s.data ?? []).map(o => ({ id: o.id, publicDomain: o.is_public_domain === true, image: !!o.image_id }));
}

const feeds = [...cfg.text, ...(cfg.sky ?? [])];
for (let i = 0; i < feeds.length; i += 6) { out.text.push(...await Promise.all(feeds.slice(i, i + 6).map(checkFeed))); save(); }
// Candidates are tried and reported but do not fail the run.
out.candidates = [];
for (const s of cfg.candidates ?? []) {
  if (s.url.includes('wikipedia.org/w/api.php')) {
    try { const j = await get(s.url, 'json'); const n = j?.query?.categorymembers?.length ?? 0; out.candidates.push({ id: s.id, ok: n > 0, items: n, newest: null }); } catch (e) { out.candidates.push({ id: s.id, ok: false, error: clean(e.message) }); }
  } else out.candidates.push(await checkFeed(s));
}
save();
for (const m of cfg.museums) {
  try {
    const rows = await ({ met, cleveland, aic })[m.type](m);
    const kept = rows.filter(r => r.publicDomain && r.image);
    out.museums.push({ id: m.id, ok: kept.length >= N && rows.every(r => r.publicDomain), looked: rows.looked ?? rows.length, sampled: rows.length, kept: kept.length, publicDomain: rows.filter(r => r.publicDomain).length, withImage: rows.filter(r => r.image).length, errors: rows.errors ?? 0, notPublicDomain: rows.filter(r => !r.publicDomain).map(r => r.id) });
  } catch (e) { out.museums.push({ id: m.id, ok: false, error: clean(e.message) }); }
  save();
}

for (const r of out.text) console.log(r.ok ? 'ok  ' : 'FAIL', r.id, r.error ? clean(r.error) + (r.items ? ` (${r.items} items, newest ${r.newest})` : '') : `${r.items} items, newest ${r.newest}${r.kp != null ? `, Kp ${r.kp}` : ''}${r.excludedCategoryHits ? `, ${r.excludedCategoryHits} excluded-category items` : ''}`);
for (const r of out.candidates) console.log(r.ok ? 'cand-ok  ' : 'cand-FAIL', r.id, r.error ?? `${r.items} items, newest ${r.newest}`);
for (const r of out.museums) console.log(r.ok ? 'ok  ' : 'FAIL', r.id, r.error ?? `looked at ${r.looked}; ${r.kept} kept with image; ${r.publicDomain}/${r.sampled} public domain by their own record${r.errors ? `; ${r.errors} request errors` : ''}`);
const failed = [...out.text, ...out.museums].filter(r => !r.ok);
if (failed.length) { console.log(`${failed.length} source(s) failed: ${failed.map(r => r.id).join(', ')}`); process.exitCode = 1; }
