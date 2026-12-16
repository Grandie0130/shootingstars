// Builds today's issue: fetch sources → pick stories → write them in 4 languages → save JSON for the site.
// Usage: node pipeline/build-issue.mjs [--no-ai] [--date=YYYY-MM-DD]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchSource, fetchKp, findOgImage, usableImage } from './lib/feeds.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'site', 'data');
const LANGS = ['zh', 'en', 'ja', 'ko'];
const args = process.argv.slice(2);
const NO_AI = args.includes('--no-ai');
const readJson = (p, fallback) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return fallback; } };
const writeJson = (p, v) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(v, null, 2) + '\n'); };

// Issue date in Taiwan time; scheduled runs start around 06:00 Taipei.
const today = (args.find((a) => a.startsWith('--date=')) || '').slice(7) ||
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const dayOfYear = (d) => { const t = new Date(d + 'T00:00:00Z'); return Math.round((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5) + 1; };

async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } }));
  return out;
}

async function main() {
  // A second run on the same day would only find leftovers (today's stories are already in seen.json).
  if (fs.existsSync(path.join(DATA, 'issues', `${today}.json`)) && !args.includes('--force')) {
    console.log(`Issue ${today} already exists; nothing to build (use --force to rebuild).`);
    return;
  }
  const { sources } = readJson(path.join(ROOT, 'config', 'sources.json'));
  const { topics } = readJson(path.join(ROOT, 'config', 'topics.json'));
  const seenPath = path.join(DATA, 'seen.json');
  const seen = readJson(seenPath, {});
  const cutoff = Date.parse(today) - 30 * 864e5;
  for (const [u, d] of Object.entries(seen)) if (Date.parse(d) < cutoff) delete seen[u];

  // 1. Fetch
  const feedSources = sources.filter((s) => s.type !== 'kp');
  const results = await Promise.all(feedSources.map((s) => fetchSource(s, { maxAgeDays: 7 })));
  const report = feedSources.map((s, i) => ({ id: s.id, items: results[i].items.length, error: results[i].error || null }));
  let candidates = results.flatMap((r) => r.items).filter((c) => !seen[c.url] || seen[c.url] === today);
  candidates.forEach((c, i) => { c.id = 'c' + i; });
  console.log(`Fetched ${candidates.length} new candidates from ${report.filter((r) => r.items).length}/${report.length} sources.`);
  for (const r of report) if (r.error) console.log(`  ! ${r.id}: ${r.error}`);
  if (!candidates.length) throw new Error('No candidates fetched; keeping yesterday’s issue.');

  let kp = null;
  const kpSource = sources.find((s) => s.type === 'kp');
  if (kpSource) kp = await fetchKp(kpSource).catch(() => null);

  // 2. Pick
  const byId = Object.fromEntries(candidates.map((c) => [c.id, c]));
  let picks;
  let ai = null;
  if (NO_AI) {
    picks = heuristicPicks(candidates);
  } else {
    ai = await import('./lib/ai.mjs');
    picks = (await ai.selectItems(candidates, topics)).filter((p) => byId[p.id]);
    if (!picks.some((p) => p.role === 'cover')) {
      const firstImg = picks.find((p) => byId[p.id].image || byId[p.id].mayShowImage);
      if (firstImg) firstImg.role = 'cover';
    }
  }

  // 3. Images: look up og:image only where the source allows showing pictures.
  await pool(picks, 4, async (p) => {
    const c = byId[p.id];
    if (!c.image && c.mayShowImage) c.image = await findOgImage(c.url);
  });
  for (const p of picks) if (p.role !== 'dispatch' && !byId[p.id].image) p.role = 'dispatch';
  if (!picks.some((p) => p.role === 'cover')) { const pl = picks.find((p) => p.role === 'plate'); if (pl) pl.role = 'cover'; }

  // 4. Write in four languages
  const items = (await pool(picks, 4, async (p) => {
    const c = byId[p.id];
    let written;
    if (ai) {
      try { written = await ai.writeItem(c); } catch (e) { console.log(`  ! skipped ${c.url}: ${e.message}`); return null; }
    } else {
      const same = Object.fromEntries(LANGS.map((l) => [l, '']));
      written = { title: { ...same, [c.lang]: c.title }, summary: { ...same, [c.lang]: c.text.slice(0, 280) }, pull: { ...same }, untranslated: true };
    }
    return {
      id: slug(c.url),
      role: p.role,
      url: c.url,
      source: { name: c.source, lang: c.lang, home: c.home },
      also: (p.duplicates || []).map((d) => byId[d]).filter(Boolean).map((d) => ({ name: d.source, lang: d.lang, url: d.url })),
      image: c.image ? { url: c.image, credit: c.imageCredit } : null,
      published: c.published,
      topics: p.topics || [],
      ...written,
    };
  })).filter(Boolean);

  const order = { cover: 0, plate: 1, dispatch: 2 };
  items.sort((a, b) => order[a.role] - order[b.role]);
  if (!items.length) throw new Error('Nothing written; keeping yesterday’s issue.');

  const issue = {
    date: today,
    vol: Number(today.slice(0, 4)),
    no: dayOfYear(today),
    generatedAt: new Date().toISOString(),
    model: ai ? ai.modelName : null,
    translated: !!ai,
    kp,
    items,
    sources: report,
  };
  writeJson(path.join(DATA, 'issues', `${today}.json`), issue);

  const index = readJson(path.join(DATA, 'index.json'), { issues: [] });
  const cover = items.find((i) => i.role === 'cover') || items[0];
  index.issues = [{ date: today, vol: issue.vol, no: issue.no, cover: cover.image ? cover.image.url : null, title: cover.title }, ...index.issues.filter((i) => i.date !== today)]
    .sort((a, b) => b.date.localeCompare(a.date));
  writeJson(path.join(DATA, 'index.json'), index);
  writeJson(path.join(DATA, 'topics.json'), { topics: topics.map(({ id, by, name }) => ({ id, by, name })) });
  writeJson(path.join(DATA, 'latest.json'), { date: today, generatedAt: issue.generatedAt });
  for (const it of items) seen[it.url] = today;
  writeJson(seenPath, seen);
  console.log(`Issue ${today} (No. ${issue.no}): ${items.length} stories, ${ai ? 'written by ' + ai.modelName : 'untranslated (--no-ai)'}.`);
}

function slug(url) {
  let h = 0; for (const ch of url) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h.toString(36);
}

// Used only with --no-ai, to test the site without an API key.
function heuristicPicks(cands) {
  const withImg = cands.filter((c) => c.image || c.mayShowImage);
  const picks = [];
  const used = new Set();
  const add = (c, role) => { if (c && !used.has(c.id)) { used.add(c.id); picks.push({ id: c.id, role, duplicates: [], topics: [] }); } };
  add(withImg.find((c) => c.sourceId === 'apod') || withImg[0], 'cover');
  withImg.filter((c) => !used.has(c.id)).slice(0, 4).forEach((c) => add(c, 'plate'));
  for (const lang of ['zh', 'ja', 'ko', 'en', 'en']) add(cands.find((c) => c.lang === lang && !used.has(c.id)), 'dispatch');
  return picks;
}

main().catch((e) => { console.error(e.message || e); process.exit(1); });
