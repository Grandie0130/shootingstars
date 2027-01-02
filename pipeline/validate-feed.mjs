// Checks a daily feed file against docs/format.md.
// Usage: node pipeline/validate-feed.mjs <feed.json> [--selftest]
// Exits 1 and lists every problem when the file does not match.
import { readFileSync } from 'node:fs';

const LANGS = ['en', 'ja', 'th', 'fa'];
const LEVELS = { en: ['c1'], ja: ['c1'], th: ['start', 'phrase', 'sentence', 'short'], fa: ['start', 'phrase', 'sentence', 'short'] };
const TOPICS = ['art', 'interior', 'graphic', 'photo', 'architecture', 'film', 'sky'];
const CARD_TYPES = ['word', 'read', 'art', 'quiz', 'sky'];
const QUIZ_KINDS = ['pick-image', 'listen', 'cloze', 'look'];
const IMAGE_LICENSES = ['cc0', 'public-domain', 'cc-by', 'cc-by-sa'];
const TEXT_KINDS = ['original', 'summary-link'];
const TTS = { en: 'en-US', ja: 'ja-JP', th: 'th-TH', fa: 'fa-IR' };
const SECRET_KEY = /pass(word)?|secret|token|api[-_]?key/i;

export function validate(feed) {
  const errs = [];
  const bad = (where, msg) => errs.push(`${where}: ${msg}`);
  const str = v => typeof v === 'string' && v.trim() !== '';
  const url = v => str(v) && /^https:\/\//.test(v);

  // No secret-looking keys anywhere in the data.
  (function walk(v, path) {
    if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) {
      if (!Array.isArray(v) && SECRET_KEY.test(k)) bad(path + '.' + k, 'key name looks like a secret; data must not hold credentials');
      walk(x, path + (Array.isArray(v) ? `[${k}]` : '.' + k));
    }
  })(feed, 'feed');

  if (feed.version !== 1) bad('feed', 'version must be 1');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(feed.date ?? '')) bad('feed', 'date must be YYYY-MM-DD');
  if (isNaN(Date.parse(feed.generatedAt))) bad('feed', 'generatedAt must be a date-time');
  for (const k of ['words', 'news', 'cards']) if (!Array.isArray(feed[k])) bad('feed', `${k} must be a list`);
  if (errs.length) return errs;

  const words = new Map();
  feed.words.forEach((w, i) => {
    const at = `words[${i}] ${w.id ?? ''}`;
    if (!str(w.id)) bad(at, 'id missing');
    else if (words.has(w.id)) bad(at, 'duplicate id');
    else words.set(w.id, w);
    if (!LANGS.includes(w.lang)) bad(at, `lang must be one of ${LANGS}`);
    if (!str(w.text)) bad(at, 'text missing');
    if (w.tts !== TTS[w.lang]) bad(at, `tts must be ${TTS[w.lang]}`);
    if (!str(w.rom)) bad(at, 'rom (romanization, or IPA for English) missing');
    for (const g of ['en', 'ja', 'zh']) if (!str(w.gloss?.[g])) bad(at, `gloss.${g} missing`);
  });

  const ids = new Set();
  const common = (c, at, types) => {
    if (!str(c.id)) bad(at, 'id missing'); else if (ids.has(c.id)) bad(at, 'duplicate id'); else ids.add(c.id);
    if (!types.includes(c.type)) bad(at, `type must be one of ${types}`);
    if (!LANGS.includes(c.lang)) bad(at, `lang must be one of ${LANGS}`);
    else if (!LEVELS[c.lang].includes(c.level)) bad(at, `level for ${c.lang} must be one of ${LEVELS[c.lang]}`);
    if (!TOPICS.includes(c.topic)) bad(at, `topic must be one of ${TOPICS}`);
    if (!str(c.region)) bad(at, 'region missing');
    if (c.lang === 'fa' && c.dir !== 'rtl') bad(at, 'Persian items need dir: "rtl"');
    if (c.lang !== 'fa' && c.dir !== undefined) bad(at, 'dir is only for Persian');
    if (!str(c.source?.name) || !url(c.source?.url) || !url(c.source?.home)) bad(at, 'source needs name, url and home (https)');
    if (!TEXT_KINDS.includes(c.text?.kind)) bad(at, `text.kind must be one of ${TEXT_KINDS}`);
    if (!Array.isArray(c.words)) bad(at, 'words must be a list');
    else for (const id of c.words) {
      const w = words.get(id);
      if (!w) bad(at, `word ${id} is not in the word list`);
      else if (c.type !== 'quiz' && w.lang !== c.lang) bad(at, `word ${id} is ${w.lang}, item is ${c.lang}`);
    }
    if (c.image !== undefined) {
      const im = c.image;
      for (const k of ['title', 'author']) if (!str(im?.[k])) bad(at, `image.${k} missing (title, author, source, license all required)`);
      if (!url(im?.url)) bad(at, 'image.url must be https');
      if (!url(im?.source)) bad(at, 'image.source must be an https link to the original');
      if (!IMAGE_LICENSES.includes(im?.license)) bad(at, `image.license must be one of ${IMAGE_LICENSES}; other images are never shown`);
    }
    if (c.about !== undefined && !str(c.about?.zh)) bad(at, 'about needs zh');
    for (const k of ['bodyRom', 'titleRom', 'summaryRom']) if (c[k] !== undefined && !str(c[k])) bad(at, `${k} must be text`);
    // Numbers in the foreign text must appear in the Chinese translation too.
    for (const k of ['body', 'title', 'summary']) {
      const fx = c[k]?.[c.lang], zh = c[k]?.zh;
      if (!str(fx) || !str(zh)) continue;
      const nums = t => (t.match(/\d+(?:\.\d+)?/g) ?? []);
      for (const n of nums(fx)) if (!nums(zh).includes(n)) bad(at, `${k}: number ${n} is in the ${c.lang} text but not in the Chinese`);
    }
    if (['th', 'fa'].includes(c.lang) && Array.isArray(c.words) && c.type !== 'quiz') {
      const n = c.words.length, L = c.level;
      if (L === 'start' && n !== 1) bad(at, `start level has exactly 1 word (has ${n})`);
      if (L === 'phrase' && (n < 2 || n > 6)) bad(at, `phrase level has 2 to 4 words plus numbers (has ${n})`);
      if (L === 'sentence' && n > 8) bad(at, `sentence level has at most 8 words (has ${n})`);
      for (const k of Object.keys(c.body ?? {})) if (k === 'th' && /\S \S/.test(c.body.th)) bad(at, 'Thai text does not put spaces between words');
    }
    if (c.series !== undefined) {
      const s = c.series;
      if (!str(s?.id) || !Number.isInteger(s?.ep) || !Number.isInteger(s?.of) || s.ep < 1 || s.ep > s.of || s.of < 3 || s.of > 7) bad(at, 'series needs id, ep and of (3 to 7 episodes)');
    }
  };

  for (let i = 1; i < feed.news.length; i++) if (Date.parse(feed.news[i].published) > Date.parse(feed.news[i - 1].published)) bad(`news[${i}] ${feed.news[i].id}`, 'news must be sorted newest first');

  feed.news.forEach((n, i) => {
    const at = `news[${i}] ${n.id ?? ''}`;
    common(n, at, ['news']);
    if (isNaN(Date.parse(n.published))) bad(at, 'published must be a date-time');
    for (const k of ['title', 'summary']) {
      if (!str(n[k]?.zh)) bad(at, `${k}.zh missing (viewers read Chinese)`);
      if (!str(n[k]?.[n.lang])) bad(at, `${k}.${n.lang} missing`);
    }
  });

  for (let i = 2; i < feed.cards.length; i++) {
    const t = feed.cards[i].topic;
    if (t && t === feed.cards[i - 1].topic && t === feed.cards[i - 2].topic) bad(`cards[${i}] ${feed.cards[i].id}`, `three ${t} cards in a row`);
  }
  const seen = new Set();
  feed.cards.forEach((c, i) => {
    const at = `cards[${i}] ${c.id ?? ''}`;
    common(c, at, CARD_TYPES);
    if (c.type === 'word' && !c.image) bad(at, 'word (starter) cards need an open-licence image');
    if (Array.isArray(c.words) && ['th', 'fa'].includes(c.lang)) {
      const fresh = c.words.filter(id => !seen.has(id));
      if (c.type === 'quiz' && fresh.length) bad(at, `quiz uses words not shown yet: ${fresh}`);
      if (c.type !== 'quiz' && fresh.length > 1) bad(at, `at most 1 new word per card; new here: ${fresh}`);
      c.words.forEach(id => seen.add(id));
    }
    if (c.type === 'quiz') {
      const q = c.quiz;
      if (!QUIZ_KINDS.includes(q?.kind)) bad(at, `quiz.kind must be one of ${QUIZ_KINDS}`);
      if (!str(q?.prompt?.zh) || !str(q?.prompt?.en)) bad(at, 'quiz.prompt needs en and zh');
      if (!Array.isArray(q?.options) || q.options.length !== 3) bad(at, 'quiz needs exactly 3 options');
      else if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 2) bad(at, 'quiz.answer must be 0, 1 or 2');
      if (q?.kind === 'pick-image' && !c.image) bad(at, 'pick-image quiz needs an image');
      if (['pick-image', 'listen'].includes(q?.kind) && Array.isArray(q?.options)) for (const o of q.options) if (!words.has(o)) bad(at, `option ${o} is not in the word list`);
    } else {
      if (!str(c.body?.zh)) bad(at, 'body.zh missing (viewers read Chinese)');
      if (!str(c.body?.[c.lang])) bad(at, `body.${c.lang} missing`);
    }
    if (c.type === 'art' && !c.image) bad(at, 'art cards need an open-licence image');
    if (c.type === 'sky' && typeof c.sky?.kp !== 'number') bad(at, 'sky cards need sky.kp');
  });

  return errs;
}

// Self-test: removing any required field must produce an error.
function selftest(feed) {
  const required = {
    words: ['id', 'lang', 'text', 'tts', 'gloss'],
    news: ['id', 'type', 'lang', 'level', 'topic', 'region', 'source', 'text', 'words', 'published', 'title', 'summary'],
    cards: ['id', 'type', 'lang', 'level', 'topic', 'region', 'source', 'text', 'words'],
  };
  let fails = 0, runs = 0;
  for (const [list, keys] of Object.entries(required)) for (const k of keys) {
    const f = structuredClone(feed); delete f[list][0][k]; runs++;
    if (!validate(f).length) { fails++; console.log(`SELFTEST FAIL: removing ${list}[0].${k} was not caught`); }
  }
  const extra = [
    ['Persian without dir', f => { delete f.cards.find(c => c.lang === 'fa').dir; }],
    ['image without licence', f => { delete f.cards.find(c => c.image).image.license; }],
    ['image with unknown licence', f => { f.cards.find(c => c.image).image.license = 'all-rights-reserved'; }],
    ['image without author', f => { delete f.cards.find(c => c.image).image.author; }],
    ['Thai word without English gloss', f => { f.words.find(w => w.lang === 'th').gloss.en = ''; }],
    ['secret-looking key', f => { f.cards[0].apiToken = 'x'; }],
    ['unknown word id', f => { f.cards[0].words.push('nope'); }],
    ['quiz with 2 options', f => { f.cards.find(c => c.type === 'quiz').quiz.options.pop(); }],
    ['starter card without image', f => { delete f.cards.find(c => c.type === 'word').image; }],
    ['news out of order', f => { f.news.reverse(); }],
    ['two new words on one card', f => { const c = f.cards.find(c => c.lang === 'th' && c.type === 'word'); c.type = 'read'; c.level = 'phrase'; c.words = ['th-baan', 'th-song', 'th-gwaang']; }],
    ['start level with 2 words', f => { const c = f.cards.find(c => c.type === 'word' && c.lang === 'fa'); c.words.push('fa-abi'); }],
    ['quiz option not shown yet', f => { const q = f.cards.find(c => c.quiz?.kind === 'listen'); f.cards.splice(f.cards.indexOf(q), 1); f.cards.unshift(q); }],
    ['spaces in Thai text', f => { f.cards.find(c => c.id === 'c-th-phrase-baanglawng').body.th = 'บ้าน กล่อง'; }],
    ['number changed in Chinese', f => { f.news.find(n => /\d/.test(n.summary[n.lang])).summary.zh = '盒子屋寬 5.4 公尺'; }],
    ['three cards of one topic in a row', f => { f.cards[0].topic = f.cards[1].topic = f.cards[2].topic = 'art'; }],
    ['English word without IPA', f => { delete f.words.find(w => w.lang === 'en').rom; }],
  ];
  for (const [name, mut] of extra) { const f = structuredClone(feed); mut(f); runs++; if (!validate(f).length) { fails++; console.log(`SELFTEST FAIL: ${name} was not caught`); } }
  console.log(`selftest: ${runs - fails}/${runs} broken copies caught`);
  return fails;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const file = process.argv[2];
  if (!file) { console.error('usage: node pipeline/validate-feed.mjs <feed.json> [--selftest]'); process.exit(2); }
  const feed = JSON.parse(readFileSync(file, 'utf8'));
  const errs = validate(feed);
  const counts = `${feed.news?.length ?? 0} news, ${feed.cards?.length ?? 0} cards, ${feed.words?.length ?? 0} words`;
  if (errs.length) { console.log(`${file}: ${errs.length} problem(s) (${counts})`); errs.forEach(e => console.log('  ' + e)); }
  else console.log(`${file}: OK (${counts})`);
  const st = process.argv.includes('--selftest') ? selftest(feed) : 0;
  process.exit(errs.length || st ? 1 : 0);
}
