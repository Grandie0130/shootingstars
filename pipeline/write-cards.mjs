// Step 6: writes English and Japanese reading cards from gathered day files.
// node pipeline/write-cards.mjs --out out/cards.json [--per-lang 10] <day files...>
// Needs ANTHROPIC_API_KEY. Only items that passed the content check (check field) are used.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { makeClient, writeCard, reviewCard } from './lib/write.mjs';
import { checkCard, repeatedSentences } from './lib/check-card.mjs';
import { loadConfig } from './lib/config.mjs';
import { recheck } from './lib/recheck.mjs';
import { articleText } from './lib/article-text.mjs';
import { normRegion } from './lib/schedule.mjs';
const cfg = loadConfig();

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : d; };
const out = opt('--out', 'out/cards.json'), perLang = Number(opt('--per-lang', 10));
const files = args;
const w = JSON.parse(readFileSync('config/writing.json', 'utf8'));
const safe = s => String(s).replace(/[\r\n]+/g, ' ').replace(/::/g, ': :');
if (!process.env.ANTHROPIC_API_KEY && !process.env.MODEL_ANSWERS) { console.log('::error::no ANTHROPIC_API_KEY, cannot write cards'); process.exit(1); }

const pool = [];
for (const f of files) {
  const d = JSON.parse(readFileSync(f, 'utf8'));
  for (const it of recheck(d.items ?? [], cfg).kept) if (it.check && (it.lang === 'en' || it.lang === 'ja')) pool.push({ kind: 'article', ...it, sourceName: it.source });
  for (const m of d.museums ?? []) if (m.check && (m.lang === 'en' || m.lang === 'ja')) pool.push({ kind: 'museum', ...m, museumName: { met: 'The Metropolitan Museum of Art', aic: 'Art Institute of Chicago', cleveland: 'Cleveland Museum of Art' }[m.museum] ?? m.museum });
}
const seenUrl = new Set();
const uniq = pool.filter(p => { const k = p.kind === 'museum' ? p.source : p.url, t = `${p.lang}:${String(p.title).toLowerCase().trim()}`; if (seenUrl.has(k) || seenUrl.has(t)) return false; seenUrl.add(k); seenUrl.add(t); return true; });   // one card per title (a pair of screens is one work)

const client = makeClient();
const cards = [], words = [], skipped = [], failed = [];
let calls = 0, reviews = 0, reviewFound = 0;
for (const lang of ['en', 'ja']) {
  // Mix topics: round-robin over topics so one busy source does not fill the batch.
  const byTopic = new Map();
  for (const p of uniq.filter(p => p.lang === lang)) byTopic.set(p.topic ?? 'art', [...(byTopic.get(p.topic ?? 'art') ?? []), p]);
  const order = []; for (let i = 0; order.length < uniq.length && [...byTopic.values()].some(v => v.length > i); i++) for (const v of byTopic.values()) if (v[i]) order.push(v[i]);
  let made = 0, langCalls = 0;
  const callLimit = w.maxCardsPerRun[lang] * 5;   // up to 3 writes and their reviews per card, capped per language
  // Four cards are written at the same time (one at a time took close to the 30-minute limit once the review pass was added).
  const queue = [...order];
  const one = async src => {
    let material = '';
    if (src.kind === 'article') {
      const body = await articleText(src.url);
      console.log(`  material ${safe(src.title).slice(0, 60)}: page text ${body.length} chars`);
      src.summary = [src.summary, src.body, body].filter(Boolean).join('\n').slice(0, 6000);
      material = `${src.title}\n${src.summary}`;
      if (material.length < 200) { skipped.push({ id: src.id, title: src.title, why: 'source text too short to write 60 words without guessing' }); return; }
    } else {
      // A reading card needs something true to say: only objects with the museum's own description.
      if (!src.about || src.about.length < 150) { skipped.push({ id: src.id, title: src.title, why: 'museum record has no description (kept for image games in step 8)' }); return; }
      material = `${src.title} ${src.author ?? ''} ${src.era ?? ''} ${src.region ?? ''} ${src.museumName} ${src.license}\n${src.about}`;
    }
    let card = null, problems = [], extra = '';
    for (let attempt = 1; attempt <= 3; attempt++) {
      calls++; langCalls++;
      let r;
      try { r = await writeCard(client, w, lang, src, extra); } catch (e) { problems = [`model call failed: ${e.message}`]; break; }
      if (!r) { problems = ['the model gave no usable answer']; extra = ''; continue; }
      if (r.skip) { skipped.push({ id: src.id, title: src.title, why: r.skipReason }); card = null; problems = []; break; }
      const id = `c-${lang}-${String(src.id).replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}`;
      card = {
        id, type: src.kind === 'museum' ? 'art' : 'read', lang, level: 'c1',
        // The writer read the whole text, so its topic and place beat the source's default (a design magazine also covers book covers).
        topic: r.topic ?? src.topic ?? 'art', region: (r.region && r.region !== 'world' ? normRegion(r.region) : '') || src.region || 'unknown',
        body: { [lang]: r.text },
        words: r.phrases.map((p, i) => `${id}-p${i + 1}`),
        phrases: r.phrases.map(p => ({ text: p.text, note: p.note, example: p.example, gloss: p.gloss, rom: p.rom })),
        source: src.kind === 'museum' ? { name: src.museumName, url: src.source, home: new URL(src.source).origin + '/' } : { name: src.sourceName, url: src.url, home: src.home },
        text: { kind: src.kind === 'museum' ? 'original' : 'summary-link' },
        ...(src.kind === 'museum' && src.url ? { image: { url: src.url, title: src.title, author: src.author ?? 'Unknown', source: src.source, license: src.license } } : {}),
        _words: r.phrases.map((p, i) => ({ id: `${id}-p${i + 1}`, lang, text: p.text, rom: p.rom, pos: p.pos, tts: lang === 'en' ? 'en-US' : 'ja-JP', gloss: { [lang === 'en' ? 'ja' : 'en']: p.gloss } })),
      };
      problems = checkCard(card, material, w);
      if (!problems.length && langCalls < callLimit) {
        calls++; langCalls++; reviews++;
        try { const found = await reviewCard(client, w, lang, material, card); if (found.length) { reviewFound++; problems = found.map(x => `reviewer: ${x}`); console.log(`  review found in ${safe(src.title).slice(0, 50)}: ${safe(found.join(" / ")).slice(0, 300)}`); } }
        catch (e) { console.log(`  review call failed (card kept on the program checks): ${safe(e.message).slice(0, 100)}`); }
      }
      for (const ph of card.phrases) { delete ph.gloss; delete ph.rom; }   // gloss and pronunciation live in words
      if (!problems.length) break;
      extra = `Your previous card had these problems, fix all of them:\n- ${problems.join('\n- ')}`;
    }
    if (card && !problems.length) {
      if (made >= perLang) return;   // another worker filled the batch meanwhile
      words.push(...card._words); delete card._words; cards.push({ ...card, _source: { title: src.title, material: material.slice(0, 3000) } }); made++;
    }
    else if (problems.length) failed.push({ id: src.id, title: src.title, problems });
  };
  const worker = async () => { while (queue.length && made < perLang && langCalls < callLimit) await one(queue.shift()); };
  await Promise.all(Array.from({ length: 4 }, worker));
}
const rep = repeatedSentences(cards);
mkdirSync(dirname(out), { recursive: true });
// Same cards in the daily feed format, so validate-feed.mjs can check them.
// Deliver order: no topic three times in a row (the real order comes from the step 5 schedule).
const ordered = []; const rest = [...cards];
while (rest.length) {
  const l2 = ordered.slice(-2).map(c => c.topic), bad = c => l2.length === 2 && l2[0] === l2[1] && l2[0] === c.topic;
  // Take the most common remaining topic that is allowed, so one topic is not left for the end.
  const n = t => rest.filter(c => c.topic === t).length;
  const ok = rest.filter(c => !bad(c)).sort((a, b) => n(b.topic) - n(a.topic));
  const pick = ok[0] ?? rest[0];
  if (!ok.length) { console.log(`::warning::${rest.length} ${pick.topic} card(s) left that would make three in a row; left out of the test feed`); break; }
  ordered.push(rest.splice(rest.indexOf(pick), 1)[0]);
}
cards.splice(0, cards.length, ...ordered);
const feed = { version: 1, date: new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' }), generatedAt: new Date().toISOString(), words, news: [], cards: cards.map(({ _source, ...c }) => c) };
writeFileSync(out.replace(/\.json$/, '') + '.feed.json', JSON.stringify(feed, null, 1));
writeFileSync(out, JSON.stringify({ cards, words, skipped, failed, repeated: rep, calls }, null, 1));
console.log(`wrote ${cards.length} cards (${cards.filter(c => c.lang === 'en').length} en, ${cards.filter(c => c.lang === 'ja').length} ja), ${words.length} phrases; skipped ${skipped.length}; failed checks ${failed.length}; model calls ${calls} (reviews ${reviews}, problems found by review ${reviewFound}); repeated sentences ${rep.length}`);
for (const s of skipped) console.log(`  skipped ${safe(s.title).slice(0, 80)}: ${safe(s.why)}`);
for (const f of failed) console.log(`  FAILED ${safe(f.title).slice(0, 80)}: ${safe(f.problems.join('; '))}`);
for (const c of cards) console.log(`\n[${c.id}] ${c.topic} | ${c.source.url}\n${safe(c.body[c.lang])}\n  phrases: ${c.phrases.map(p => `${safe(p.text)} — ${safe(p.note)} | e.g. ${safe(p.example)}`).join(' / ')}`);
if (rep.length) { console.log('::error::the same sentence appears on more than one card'); process.exitCode = 1; }
if (cards.length < perLang) console.log(`::warning::only ${cards.length} cards written`);

// Full cards with their source material, for reviewers (the run's files cannot always be downloaded).
// GitHub drops very long log lines: print the JSON in 4000-character pieces (join the lines between the markers).
console.log('BEGIN-CARDS-JSON');
{ const all = JSON.stringify({ cards, words }); for (let i = 0; i < all.length; i += 4000) console.log(all.slice(i, i + 4000)); }
console.log('END-CARDS-JSON');
