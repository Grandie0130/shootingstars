// Step 6: writes English and Japanese reading cards from gathered day files.
// node pipeline/write-cards.mjs --out out/cards.json [--per-lang 10] <day files...>
// Needs ANTHROPIC_API_KEY. Only items that passed the content check (check field) are used.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { makeClient, writeCard } from './lib/write.mjs';
import { checkCard, repeatedSentences } from './lib/check-card.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : d; };
const out = opt('--out', 'out/cards.json'), perLang = Number(opt('--per-lang', 10));
const files = args;
const w = JSON.parse(readFileSync('config/writing.json', 'utf8'));
const safe = s => String(s).replace(/[\r\n]+/g, ' ').replace(/::/g, ': :');
if (!process.env.ANTHROPIC_API_KEY) { console.log('::error::no ANTHROPIC_API_KEY, cannot write cards'); process.exit(1); }

// Article text: the page's paragraphs (only as material; the card never copies more than a short phrase).
async function articleText(url) {
  try {
    const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; sidereal-feed/1.0)' }, signal: AbortSignal.timeout(20_000), redirect: 'follow' });
    if (!r.ok) return '';
    const html = (await r.text()).slice(0, 800_000).replace(/<(script|style|nav|footer|header|aside)[\s\S]*?<\/\1>/gi, ' ');
    const paras = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)].map(m => m[1].replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#8217;|&rsquo;/g, '’').replace(/&#8220;|&#8221;|&[lr]dquo;/g, '"').replace(/&#\d+;|&\w+;/g, ' ').replace(/\s+/g, ' ').trim()).filter(p => p.length > 40);
    return paras.join('\n').slice(0, 5000);
  } catch { return ''; }
}

const pool = [];
for (const f of files) {
  const d = JSON.parse(readFileSync(f, 'utf8'));
  for (const it of d.items ?? []) if (it.check && (it.lang === 'en' || it.lang === 'ja')) pool.push({ kind: 'article', ...it, sourceName: it.source });
  for (const m of d.museums ?? []) if (m.check && (m.lang === 'en' || m.lang === 'ja')) pool.push({ kind: 'museum', ...m, museumName: { met: 'The Metropolitan Museum of Art', aic: 'Art Institute of Chicago', cleveland: 'Cleveland Museum of Art' }[m.museum] ?? m.museum });
}
const seenUrl = new Set();
const uniq = pool.filter(p => { const k = p.kind === 'museum' ? p.source : p.url; if (seenUrl.has(k)) return false; seenUrl.add(k); return true; });

const client = makeClient();
const cards = [], words = [], skipped = [], failed = [];
let calls = 0;
for (const lang of ['en', 'ja']) {
  // Mix topics: round-robin over topics so one busy source does not fill the batch.
  const byTopic = new Map();
  for (const p of uniq.filter(p => p.lang === lang)) byTopic.set(p.topic ?? 'art', [...(byTopic.get(p.topic ?? 'art') ?? []), p]);
  const order = []; for (let i = 0; order.length < uniq.length && [...byTopic.values()].some(v => v.length > i); i++) for (const v of byTopic.values()) if (v[i]) order.push(v[i]);
  let made = 0;
  for (const src of order) {
    if (made >= perLang || calls >= w.maxCardsPerRun[lang] * 2) break;
    let material = '';
    if (src.kind === 'article') {
      const body = await articleText(src.url);
      src.summary = [src.summary, body].filter(Boolean).join('\n');
      material = `${src.title}\n${src.summary}`;
      if (material.length < 200) { skipped.push({ id: src.id, title: src.title, why: 'source text too short to write 60 words without guessing' }); continue; }
    } else material = `${src.title} ${src.author ?? ''} ${src.era ?? ''} ${src.region ?? ''} ${src.museumName} ${src.license}`;
    let card = null, problems = [], extra = '';
    for (let attempt = 1; attempt <= 2; attempt++) {
      calls++;
      let r;
      try { r = await writeCard(client, w, lang, src, extra); } catch (e) { problems = [`model call failed: ${e.message}`]; break; }
      if (!r) { problems = ['the model gave no usable answer']; extra = ''; continue; }
      if (r.skip) { skipped.push({ id: src.id, title: src.title, why: r.skipReason }); card = null; problems = []; break; }
      const id = `c-${lang}-${String(src.id).replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}`;
      card = {
        id, type: src.kind === 'museum' ? 'art' : 'read', lang, level: 'c1', topic: src.topic ?? 'art', region: src.region ?? 'unknown',
        body: { [lang]: r.text, zh: r.zh },
        words: r.phrases.map((p, i) => `${id}-p${i + 1}`),
        phrases: r.phrases.map(p => ({ text: p.text, note: p.note, example: p.example })),
        source: src.kind === 'museum' ? { name: src.museumName, url: src.source, home: new URL(src.source).origin + '/' } : { name: src.sourceName, url: src.url, home: src.home },
        text: { kind: src.kind === 'museum' ? 'original' : 'summary-link' },
        ...(src.kind === 'museum' && src.url ? { image: { url: src.url, title: src.title, author: src.author ?? 'Unknown', source: src.source, license: src.license } } : {}),
        _words: r.phrases.map((p, i) => ({ id: `${id}-p${i + 1}`, lang, text: p.text, rom: p.rom, pos: p.pos, tts: lang === 'en' ? 'en-US' : 'ja-JP', gloss: p.gloss })),
      };
      problems = checkCard(card, material, w);
      if (!problems.length) break;
      extra = `Your previous card had these problems, fix all of them:\n- ${problems.join('\n- ')}`;
    }
    if (card && !problems.length) { words.push(...card._words); delete card._words; cards.push({ ...card, _source: { title: src.title, material: material.slice(0, 3000) } }); made++; }
    else if (problems.length) failed.push({ id: src.id, title: src.title, problems });
  }
}
const rep = repeatedSentences(cards);
mkdirSync(dirname(out), { recursive: true });
// Same cards in the daily feed format, so validate-feed.mjs can check them.
const feed = { version: 1, date: new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' }), generatedAt: new Date().toISOString(), words, news: [], cards: cards.map(({ _source, ...c }) => c) };
writeFileSync(out.replace(/\.json$/, '') + '.feed.json', JSON.stringify(feed, null, 1));
writeFileSync(out, JSON.stringify({ cards, words, skipped, failed, repeated: rep, calls }, null, 1));
console.log(`wrote ${cards.length} cards (${cards.filter(c => c.lang === 'en').length} en, ${cards.filter(c => c.lang === 'ja').length} ja), ${words.length} phrases; skipped ${skipped.length}; failed checks ${failed.length}; model calls ${calls}; repeated sentences ${rep.length}`);
for (const s of skipped) console.log(`  skipped ${safe(s.title).slice(0, 80)}: ${safe(s.why)}`);
for (const f of failed) console.log(`  FAILED ${safe(f.title).slice(0, 80)}: ${safe(f.problems.join('; '))}`);
for (const c of cards) console.log(`\n[${c.id}] ${c.topic} | ${c.source.url}\n${safe(c.body[c.lang])}\n  zh: ${safe(c.body.zh)}\n  phrases: ${c.phrases.map(p => `${safe(p.text)} — ${safe(p.note)} | e.g. ${safe(p.example)}`).join(' / ')}`);
if (rep.length) { console.log('::error::the same sentence appears on more than one card'); process.exitCode = 1; }
if (cards.length < perLang) console.log(`::warning::only ${cards.length} cards written`);
