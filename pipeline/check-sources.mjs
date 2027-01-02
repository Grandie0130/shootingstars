// Fetches every source in config/feed-sources.json once and reports whether it works.
// Museums: samples objects and checks each one's licence field.
// Usage: node pipeline/check-sources.mjs [--museum-sample N]   (writes data/source-check.json)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const cfg = JSON.parse(readFileSync(new URL('../config/feed-sources.json', import.meta.url), 'utf8'));
const i = process.argv.indexOf('--museum-sample');
const N = (i > 0 && Number(process.argv[i + 1])) || 30;
const UA = { 'User-Agent': 'SiderealFeed/1.0 (+https://grandie0130.github.io/shootingstars/)' };
const get = async (url, as = 'text') => {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return as === 'json' ? r.json() : r.text();
};

const out = { checkedAt: new Date().toISOString(), text: [], museums: [] };
for (const s of [...cfg.text, ...(cfg.sky ?? [])]) {
  try {
    if (s.type === 'apod') { const h = await get('https://apod.nasa.gov/apod/astropix.html'); out.text.push({ id: s.id, ok: /<img /i.test(h), items: 1, newest: null }); continue; }
    if (s.type === 'kp') {
      const k = await get(s.url, 'json');
      const rows = Array.isArray(k) ? k.filter(r => Array.isArray(r) || typeof r === 'object') : [];
      const last = rows.at(-1);
      const kp = Array.isArray(last) ? Number(last[1]) : Number(last?.Kp ?? last?.kp_index);
      out.text.push({ id: s.id, ok: Number.isFinite(kp) && kp >= 0 && kp <= 9, items: rows.length, newest: String(Array.isArray(last) ? last[0] : last?.time_tag), kp });
      continue;
    }
    const x = await get(s.url);
    const items = (x.match(/<item[\s>]|<entry[\s>]/g) ?? []).length;
    const dates = [...x.matchAll(/<(?:pubDate|updated|published)>([^<]+)</g)].map(m => Date.parse(m[1])).filter(Boolean);
    const newest = dates.length ? new Date(Math.max(...dates)).toISOString() : null;
    const ads = s.exclude?.categories ? (x.match(new RegExp(`<category>(?:<!\\[CDATA\\[)?(?:${s.exclude.categories.join('|')})`, 'gi')) ?? []).length : 0;
    out.text.push({ id: s.id, ok: items > 0, items, newest, excludedCategoryHits: ads });
  } catch (e) { out.text.push({ id: s.id, ok: false, error: e.message }); }
}

async function met(m) {
  // The search filter is not reliable, so each object is fetched and kept only if its own record says public domain.
  const s = await get(`${m.search}?isPublicDomain=true&hasImages=true&q=Iran`, 'json');
  const rows = [];
  let looked = 0;
  for (const id of s.objectIDs ?? []) {
    if (rows.length >= N || looked >= N * 4) break;
    looked++;
    const o = await get(`${m.object}${id}`, 'json');
    if (o.isPublicDomain === true && o.primaryImageSmall) rows.push({ id, publicDomain: true, image: true });
  }
  rows.looked = looked;
  return rows;
}
async function cleveland(m) {
  const s = await get(`${m.search}?cc0=1&has_image=1&q=Japan&limit=${N}`, 'json');
  return s.data.map(o => ({ id: o.id, publicDomain: o.share_license_status === 'CC0', image: !!o.images?.web?.url }));
}
async function aic(m) {
  const s = await get(`${m.search}?q=Persian&query[term][is_public_domain]=true&fields=id,is_public_domain,image_id&limit=${N}`, 'json');
  return s.data.map(o => ({ id: o.id, publicDomain: o.is_public_domain === true, image: !!o.image_id }));
}
for (const m of cfg.museums) {
  try {
    const rows = await ({ met, cleveland, aic })[m.type](m);
    out.museums.push({ id: m.id, ok: rows.length >= N && rows.every(r => r.publicDomain), looked: rows.looked ?? rows.length, sampled: rows.length, publicDomain: rows.filter(r => r.publicDomain).length, notPublicDomain: rows.filter(r => !r.publicDomain).map(r => r.id) });
  } catch (e) { out.museums.push({ id: m.id, ok: false, error: e.message }); }
}

mkdirSync(new URL('../data/', import.meta.url), { recursive: true });
writeFileSync(new URL('../data/source-check.json', import.meta.url), JSON.stringify(out, null, 1));
for (const r of [...out.text, ...out.museums]) console.log(r.ok ? 'ok  ' : 'FAIL', r.id, r.error ?? (r.items !== undefined ? `${r.items} items, newest ${r.newest}${r.kp !== undefined ? `, Kp ${r.kp}` : ''}${r.excludedCategoryHits ? `, ${r.excludedCategoryHits} excluded-category items` : ''}` : `kept ${r.sampled} of ${r.looked} looked at; ${r.publicDomain}/${r.sampled} kept items public domain by their own record`));
