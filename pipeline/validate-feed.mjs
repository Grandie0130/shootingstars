// Checks a daily feed file against docs/format.md.
// Usage: node pipeline/validate-feed.mjs <feed.json> [--selftest]
// Prints every problem and exits 1 when the file does not match; exits 0 when it does.
import { readFileSync, statSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const LANGS = ['en', 'ja', 'th', 'fa'];
const LEVELS = { en: ['c1'], ja: ['c1'], th: ['start', 'phrase', 'sentence', 'short'], fa: ['start', 'phrase', 'sentence', 'short'] };
const TOPICS = ['art', 'interior', 'graphic', 'photo', 'architecture', 'film', 'sky'];
const CARD_TYPES = ['word', 'read', 'art', 'quiz', 'sky'];
const QUIZ_KINDS = ['pick-image', 'listen', 'cloze', 'look'];
const IMAGE_LICENSES = ['cc0', 'public-domain', 'cc-by', 'cc-by-sa'];
const TEXT_KINDS = ['original', 'summary-link'];
const TTS = { en: 'en-US', ja: 'ja-JP', th: 'th-TH', fa: 'fa-IR' };
// Explanation languages (owner's request 2027-01-02): English is explained in Japanese, Japanese in English, Thai and Persian in both.
const GLOSS_LANGS = l => l === 'en' ? ['ja'] : l === 'ja' ? ['en'] : ['en', 'ja'];
const POS = ['noun', 'verb', 'adjective', 'adverb', 'number', 'classifier', 'particle', 'pronoun', 'determiner', 'preposition', 'conjunction', 'phrase'];
const SECRET_KEY = /pass(word)?|secret|token|api[-_ ]?key/i;
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_DEPTH = 32;
const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = v => typeof v === 'string' && v.trim() !== '';
function httpsUrl(v) {
  if (!str(v) || !v.startsWith('https://') || /[\s"'<>`]/.test(v)) return false;
  try { const u = new URL(v); return u.protocol === 'https:' && u.hostname.includes('.') && !u.username && !u.password; } catch { return false; }
}
function realDate(y, m, d) { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d; }
function isoDateTime(v) {
  if (typeof v !== 'string' || !ISO_DATETIME.test(v)) return false;
  const [y, m, d] = v.slice(0, 10).split('-').map(Number);
  return realDate(y, m, d) && !isNaN(Date.parse(v));
}
// Digits in any script used here, as plain ASCII numbers; thousands separators removed.
function numbers(text) {
  const ascii = text.replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 0x06F0))
    .replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 0x0660))
    .replace(/[๐-๙]/g, c => String(c.charCodeAt(0) - 0x0E50))
    .replace(/[０-９]/g, c => String(c.charCodeAt(0) - 0xFF10))
    .replace(/[٫．]/g, '.')
    .replace(/(\d)[,٬，](?=\d{3}(?!\d))/g, '$1');
  return ascii.match(/\d+(?:\.\d+)?/g) ?? [];
}
// A space between two Thai letters, except after ๆ or ฯ and around Thai digits.
const THAI_SPACE = /[\u0E01-\u0E2E\u0E30-\u0E45\u0E47-\u0E4E] +[\u0E01-\u0E45\u0E47-\u0E4E]/;
const S = v => (typeof v === 'string' ? v : JSON.stringify(v) ?? String(v));

export function validate(feed, { batch = false } = {}) {
  const errs = [];
  const bad = (where, msg) => errs.push(`${where}: ${msg}`);

  if (!isObj(feed)) return ['feed: the file must hold one JSON object'];

  // Secret-looking keys and over-deep nesting, walked without recursion.
  const stack = [[feed, 'feed', 0]];
  while (stack.length) {
    const [v, path, depth] = stack.pop();
    if (depth > MAX_DEPTH) { bad(path, `nested deeper than ${MAX_DEPTH} levels`); continue; }
    if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) {
      if (!Array.isArray(v) && SECRET_KEY.test(k)) bad(`${path}.${k}`, 'key name looks like a secret; data must not hold credentials');
      stack.push([x, Array.isArray(v) ? `${path}[${k}]` : `${path}.${k}`, depth + 1]);
    }
  }

  if (feed.version !== 1) bad('feed', 'version must be 1');
  if (typeof feed.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(feed.date) || !realDate(...feed.date.split('-').map(Number))) bad('feed', 'date must be a real date, YYYY-MM-DD');
  if (!isoDateTime(feed.generatedAt)) bad('feed', 'generatedAt must be an ISO 8601 date-time with a time zone');
  let fatal = false;
  for (const k of ['words', 'news', 'cards']) if (!Array.isArray(feed[k])) { bad('feed', `${k} must be a list`); fatal = true; }
  if (fatal) return errs;
  if (!feed.cards.length) bad('feed', 'cards must not be empty');
  if (!feed.words.length) bad('feed', 'words must not be empty');
  for (const k of ['words', 'news', 'cards']) feed[k].forEach((x, i) => { if (!isObj(x)) { bad(`${k}[${i}]`, 'must be an object'); fatal = true; } });
  if (fatal) return errs;

  const words = new Map();
  feed.words.forEach((w, i) => {
    const at = `words[${i}] ${str(w.id) ? w.id : ''}`;
    if (!str(w.id)) bad(at, 'id missing');
    else if (words.has(w.id)) bad(at, 'duplicate id');
    else words.set(w.id, w);
    if (!LANGS.includes(w.lang)) bad(at, `lang must be one of ${LANGS}`);
    if (!str(w.text)) bad(at, 'text missing');
    if (LANGS.includes(w.lang) && w.tts !== TTS[w.lang]) bad(at, `tts must be ${TTS[w.lang]}`);
    if (!str(w.rom)) bad(at, 'rom (romanization, or IPA for English) missing');
    if (['th', 'fa'].includes(w.lang) && !POS.includes(w.pos)) bad(at, `pos is required for Thai and Persian and must be one of ${POS}`);
    else if (w.pos !== undefined && !POS.includes(w.pos)) bad(at, `pos must be one of ${POS}`);
    // English words get a Japanese gloss, Japanese words an English one, Thai and Persian both side by side; no Chinese (2027-01-02).
    for (const g of GLOSS_LANGS(w.lang)) if (!str(w.gloss?.[g])) bad(at, `gloss.${g} missing`);
    if (w.gloss?.zh !== undefined) bad(at, 'gloss.zh: no Chinese glosses (English and Japanese only)');
  });

  const ids = new Set();
  const common = (c, at, types) => {
    if (!str(c.id)) bad(at, 'id missing'); else if (ids.has(c.id)) bad(at, 'duplicate id'); else ids.add(c.id);
    if (!types.includes(c.type)) bad(at, `type must be one of ${types}`);
    if (!LANGS.includes(c.lang)) bad(at, `lang must be one of ${LANGS}`);
    else if (!LEVELS[c.lang].includes(c.level)) bad(at, `level for ${c.lang} must be one of ${LEVELS[c.lang]}`);
    if (!TOPICS.includes(c.topic)) bad(at, `topic must be one of ${TOPICS}`);
    if (!str(c.region)) bad(at, 'region missing');
    if (c.era !== undefined && !str(c.era)) bad(at, 'era must be text');
    if (c.lang === 'fa' && c.dir !== 'rtl') bad(at, 'Persian items need dir: "rtl"');
    if (c.lang !== 'fa' && c.dir !== undefined) bad(at, 'dir is only for Persian');
    if (!isObj(c.source) || !str(c.source.name) || !httpsUrl(c.source.url) || !httpsUrl(c.source.home)) bad(at, 'source needs name, url and home (valid https links)');
    if (!TEXT_KINDS.includes(c.text?.kind)) bad(at, `text.kind must be one of ${TEXT_KINDS}`);
    if (!Array.isArray(c.words) || !c.words.every(str)) bad(at, 'words must be a list of word ids');
    else {
      if (new Set(c.words).size !== c.words.length) bad(at, 'words lists the same id twice');
      for (const id of c.words) {
        const w = words.get(id);
        if (!w) bad(at, `word ${id} is not in the word list`);
        else if (w.lang !== c.lang) bad(at, `word ${id} is ${S(w.lang)}, item is ${S(c.lang)}`);
      }
      // Levels for Thai and Persian, counted from the word list (numbers do not count).
      if (['th', 'fa'].includes(c.lang) && c.type !== 'quiz') {
        const ws = c.words.map(id => words.get(id)).filter(Boolean);
        const n = ws.filter(w => w.pos !== 'number').length;
        const hasVerb = ws.some(w => w.pos === 'verb');
        const hasPredicate = ws.some(w => w.pos === 'verb' || w.pos === 'adjective');
        if (c.level === 'start' && c.words.length !== 1) bad(at, `start level has exactly 1 word (has ${c.words.length})`);
        if (c.level === 'phrase' && (n < 2 || n > 4)) bad(at, `phrase level has 2 to 4 words besides numbers (has ${n})`);
        if (c.level === 'phrase' && hasVerb) bad(at, 'phrase level has no verb; use sentence');
        if (c.level === 'sentence' && (n > 8 || !hasPredicate)) bad(at, 'sentence level has a verb or predicate adjective and at most 8 words');
      }
    }
    // Thai and Persian cards may carry the whole card's meaning in English and Japanese, side by side (2027-01-02).
    if (c.meaning !== undefined) {
      if (!['th', 'fa'].includes(c.lang)) bad(at, 'meaning is only for Thai and Persian cards');
      else for (const g of ['en', 'ja']) if (!str(c.meaning?.[g])) bad(at, `meaning.${g} missing`);
      if (c.meaning?.zh !== undefined) bad(at, 'meaning.zh: no Chinese on cards');
    }
    if (c.type === 'word' && Array.isArray(c.words) && c.words.length !== 1) bad(at, 'word cards teach exactly 1 word');
    if ((c.level === 'start' || c.type === 'word') && c.type !== 'quiz' && !c.image) bad(at, 'start level and word cards need an open-licence image');
    if (c.image !== undefined) {
      const im = c.image;
      if (!isObj(im)) bad(at, 'image must be an object');
      else {
        for (const k of ['title', 'author']) if (!str(im[k])) bad(at, `image.${k} missing (title, author, source, license all required)`);
        if (!httpsUrl(im.url)) bad(at, 'image.url must be a valid https link');
        if (!httpsUrl(im.source)) bad(at, 'image.source must be a valid https link to the original');
        if (!IMAGE_LICENSES.includes(im.license)) bad(at, `image.license must be one of ${IMAGE_LICENSES}; other images are never shown`);
      }
    }
    if (c.about !== undefined) {
      if (c.type === 'news') { if (!str(c.about?.zh)) bad(at, 'about needs zh'); }
      else for (const g of GLOSS_LANGS(c.lang)) if (!str(c.about?.[g])) bad(at, `about.${g} missing (cards use the card's language)`);
    }
    for (const k of ['bodyRom', 'titleRom', 'summaryRom']) if (c[k] !== undefined && !str(c[k])) bad(at, `${k} must be text`);
    if (c.phrases !== undefined && (!Array.isArray(c.phrases) || !c.phrases.every(p => isObj(p) && str(p.text) && str(p.note) && (p.example === undefined || str(p.example))))) bad(at, 'phrases must be a list of {text, note, example?}');
    // English and Japanese reading cards teach 1 to 3 idiomatic phrases, each with an example sentence (step 6).
    if (c.type === 'read' && (c.lang === 'en' || c.lang === 'ja') && (!Array.isArray(c.phrases) || c.phrases.length < 1 || c.phrases.length > 3 || !c.phrases.every(p => str(p?.example)))) bad(at, 'English and Japanese reading cards need 1 to 3 phrases, each with an example');
    if (c.series !== undefined) {
      const s = c.series;
      if (!isObj(s) || !str(s.id) || !Number.isInteger(s.ep) || !Number.isInteger(s.of) || s.ep < 1 || s.ep > s.of || s.of < 3 || s.of > 7) bad(at, 'series needs id, ep and of (3 to 7 episodes)');
    }
    for (const k of ['body', 'title', 'summary']) {
      const fx = c[k]?.[c.lang], zh = c.type === 'news' ? c[k]?.zh : undefined;
      if (c.lang === 'th' && c.level !== 'short' && typeof fx === 'string' && THAI_SPACE.test(fx)) bad(at, `${k}.th: Thai text does not put spaces between words (spaces next to numbers are fine)`);
      if (!str(fx) || !str(zh)) continue;
      const zhNums = numbers(zh);
      for (const n of numbers(fx)) if (!zhNums.includes(n)) bad(at, `${k}: number ${n} is in the ${c.lang} text but not in the Chinese`);
    }
  };

  feed.news.forEach((n, i) => {
    const at = `news[${i}] ${str(n.id) ? n.id : ''}`;
    common(n, at, ['news']);
    if (!isoDateTime(n.published)) bad(at, 'published must be an ISO 8601 date-time with a time zone');
    for (const k of ['title', 'summary']) {
      if (!str(n[k]?.zh)) bad(at, `${k}.zh missing (viewers read Chinese)`);
      if (!str(n[k]?.[n.lang])) bad(at, `${k}.${n.lang} missing`);
    }
  });
  for (let i = 1; i < feed.news.length; i++) {
    const a = Date.parse(feed.news[i - 1].published), b = Date.parse(feed.news[i].published);
    if (b > a) bad(`news[${i}]`, 'news must be sorted newest first');
  }

  // A writer's batch (--batch) is not yet arranged for reading; the schedule (step 5) spreads topics out.
  for (let i = 2; !batch && i < feed.cards.length; i++) {
    const t = feed.cards[i].topic;
    if (t && t === feed.cards[i - 1].topic && t === feed.cards[i - 2].topic) bad(`cards[${i}]`, `three ${S(t)} cards in a row`);
  }

  const seen = new Set();
  feed.cards.forEach((c, i) => {
    const at = `cards[${i}] ${str(c.id) ? c.id : ''}`;
    common(c, at, CARD_TYPES);
    if (c.type === 'quiz') {
      const q = c.quiz;
      if (!isObj(q)) { bad(at, 'quiz missing'); return; }
      if (!QUIZ_KINDS.includes(q.kind)) bad(at, `quiz.kind must be one of ${QUIZ_KINDS}`);
      if (!str(q.prompt?.en) || !str(q.prompt?.ja)) bad(at, 'quiz.prompt needs en and ja');
      if (!Array.isArray(q.options) || q.options.length !== 3 || !q.options.every(str)) bad(at, 'quiz needs exactly 3 non-empty options');
      else {
        if (new Set(q.options).size !== 3) bad(at, 'quiz options must all differ');
        if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 2) bad(at, 'quiz.answer must be 0, 1 or 2');
        if (['pick-image', 'listen'].includes(q.kind)) for (const o of q.options) {
          if (!words.has(o)) bad(at, `option ${o} is not in the word list`);
          else if (!(Array.isArray(c.words) && c.words.includes(o))) bad(at, `option ${o} must also be listed in words`);
        }
      }
      if (q.kind === 'pick-image' && !c.image) bad(at, 'pick-image quiz needs an image');
      if (q.kind === 'look' && (!str(q.after?.en) || !str(q.after?.ja))) bad(at, 'look quiz needs quiz.after (shown after answering) with en and ja');
    } else {
      if (!str(c.body?.[c.lang])) bad(at, `body.${c.lang} missing`);
    }
    if (c.type === 'art' && !c.image) bad(at, 'art cards need an open-licence image');
    // Cards carry no Chinese: only the news tab and share cards do (owner's request, 2027-01-02).
    for (const k of ['body', 'title', 'summary', 'about']) if (c[k]?.zh !== undefined) bad(at, `${k}.zh: cards carry no Chinese`);
    if (c.quiz && (c.quiz.prompt?.zh !== undefined || c.quiz.after?.zh !== undefined)) bad(at, 'quiz: cards carry no Chinese');
    if (Array.isArray(c.phrases)) for (const ph of c.phrases) {
      // Notes: English cards explain in Japanese, Japanese cards in English. Examples stay in the card's language.
      if (c.lang === 'en' && (!/[\u3040-\u30ff]/.test(ph?.note ?? '') || /[\u3040-\u30ff\u4e00-\u9fff]/.test(ph?.example ?? ''))) bad(at, `phrase "${ph?.text}": English cards explain in Japanese (example in English)`);
      if (c.lang === 'ja' && (/[\u3040-\u30ff\u4e00-\u9fff]/.test(ph?.note ?? '') || !/[a-z]{3}/i.test(ph?.note ?? '') || !/[\u3040-\u30ff]/.test(ph?.example ?? ''))) bad(at, `phrase "${ph?.text}": Japanese cards explain in English (example in Japanese)`);
    }
    if (c.type === 'sky' && !(Number.isFinite(c.sky?.kp) && c.sky.kp >= 0 && c.sky.kp <= 9)) bad(at, 'sky cards need sky.kp between 0 and 9');
    if (c.type === 'sky' && c.sky?.kpSource !== undefined && !httpsUrl(c.sky.kpSource)) bad(at, 'sky.kpSource must be a valid https link');
    // Thai and Persian cards introduce at most one new word each; quizzes only use words already shown.
    if (Array.isArray(c.words) && ['th', 'fa'].includes(c.lang)) {
      const fresh = c.words.filter(id => !seen.has(id));
      if (c.type === 'quiz' && fresh.length) bad(at, `quiz uses words not shown yet: ${fresh}`);
      if (c.type !== 'quiz' && fresh.length > 1) bad(at, `at most 1 new word per card; new here: ${fresh}`);
      if (c.type !== 'quiz') c.words.forEach(id => seen.add(id));
    }
  });

  return errs;
}

// Self-test: each broken copy must be caught for the expected reason.
function selftest(feed) {
  if (validate(feed).length) { console.log('selftest skipped: the file itself has problems, so broken copies prove nothing'); return 1; }
  const cases = [];
  const need = (name, list, pred, mut, expect) => {
    let i = -1;
    try { i = feed[list].findIndex(pred); } catch { i = -1; }
    if (i < 0) { console.log(`selftest: no sample for "${name}", skipped`); return; }
    cases.push([name, f => mut(f[list][i], f), expect]);
  };
  const all = () => true;
  for (const [k, e] of [['id', 'id missing'], ['lang', 'lang must be'], ['text', 'text missing'], ['tts', 'tts must be'], ['gloss', 'gloss.en missing'], ['rom', 'rom (']]) need(`word without ${k}`, 'words', all, w => { delete w[k]; }, e);
  const E = { id: 'id missing', type: 'type must be', lang: 'lang must be', level: 'level for', topic: 'topic must be', region: 'region missing', source: 'source needs', text: 'text.kind', words: 'words must be', published: 'published must be', title: 'title.zh missing', summary: 'summary.zh missing' };
  for (const k of ['id', 'type', 'lang', 'level', 'topic', 'region', 'source', 'text', 'words', 'published', 'title', 'summary']) need(`news without ${k}`, 'news', all, n => { delete n[k]; }, E[k]);
  for (const k of ['id', 'type', 'lang', 'level', 'topic', 'region', 'source', 'text', 'words']) need(`card without ${k}`, 'cards', c => c.type !== 'quiz', c => { delete c[k]; }, E[k]);
  need('Persian without dir', 'cards', c => c.lang === 'fa', c => { delete c.dir; }, 'dir');
  need('card with Chinese body', 'cards', c => c.body, c => { c.body.zh = '中文'; }, 'cards carry no Chinese');
  need('word with Chinese gloss', 'words', w => w.lang === 'th', w => { w.gloss.zh = '中文'; }, 'no Chinese glosses');
  need('Thai word without Japanese gloss', 'words', w => w.lang === 'th', w => { delete w.gloss.ja; }, 'gloss.ja missing');
  need('English phrase explained in Chinese', 'cards', c => c.lang === 'en' && c.phrases?.length, c => { c.phrases[0].note = '中文說明'; }, 'explain in Japanese');
  need('Japanese phrase explained in Chinese only', 'cards', c => c.lang === 'ja' && c.phrases?.length, c => { c.phrases[0].note = '中文說明'; }, 'explain in English');
  need('English word with only an English gloss', 'words', w => w.lang === 'en', w => { w.gloss = { en: 'x' }; }, 'gloss.ja missing');
  need('look quiz without Japanese note', 'cards', c => c.quiz?.kind === 'look', c => { delete c.quiz.after.ja; }, 'with en and ja');
  need('English reading card phrase without example', 'cards', c => c.type === 'read' && c.lang === 'en' && c.phrases?.length, c => { delete c.phrases[0].example; }, 'each with an example');
  need('Japanese reading card without phrases', 'cards', c => c.type === 'read' && c.lang === 'ja', c => { delete c.phrases; }, 'each with an example');
  need('image without licence', 'cards', c => c.image, c => { delete c.image.license; }, 'image.license');
  need('image with unknown licence', 'cards', c => c.image, c => { c.image.license = 'all-rights-reserved'; }, 'image.license');
  need('image without author', 'cards', c => c.image, c => { delete c.image.author; }, 'image.author');
  need('Thai word without English gloss', 'words', w => w.lang === 'th', w => { w.gloss.en = ''; }, 'gloss.en');
  need('secret-looking key', 'cards', all, c => { c['api key'] = 'x'; }, 'secret');
  need('unknown word id', 'cards', c => Array.isArray(c.words), c => { c.words.push('nope'); }, 'not in the word list');
  need('quiz with 2 options', 'cards', c => c.type === 'quiz', c => { c.quiz.options.pop(); }, 'exactly 3');
  need('quiz with repeated options', 'cards', c => c.quiz?.kind === 'look', c => { c.quiz.options = ['a', 'a', 'b']; }, 'must all differ');
  need('starter card without image', 'cards', c => c.type === 'word', c => { delete c.image; }, 'image');
  need('news out of order', 'news', (n, i, a) => a.length > 1, (n, f) => { f.news.reverse(); }, 'sorted');
  need('two new words on one card', 'cards', c => c.lang === 'th' && c.level === 'phrase', (c, f) => { f.cards.splice(f.cards.indexOf(c), 1); f.cards.unshift(c); }, 'at most 1 new word');
  need('phrase with 5 words', 'cards', c => c.lang === 'th' && c.level === 'phrase' && feed.words.filter(w => w.lang === 'th' && w.pos !== 'number' && w.pos !== 'verb').length >= 5, (c, f) => { c.words = f.words.filter(w => w.lang === 'th' && w.pos !== 'number' && w.pos !== 'verb').slice(0, 5).map(w => w.id); }, 'phrase level has 2 to 4');
  need('start level with 2 words', 'cards', (c, i, a) => c.type === 'word' && c.lang === 'fa' && feed.words.filter(w => w.lang === 'fa').length > 1, (c, f) => { c.words.push(f.words.find(w => w.lang === 'fa' && w.id !== c.words[0]).id); }, 'start level has exactly 1');
  need('quiz option not shown yet', 'cards', c => c.quiz?.kind === 'listen' && ['th', 'fa'].includes(c.lang), (c, f) => { f.cards.splice(f.cards.indexOf(c), 1); f.cards.unshift(c); }, 'not shown yet');
  need('spaces in Thai text', 'cards', c => c.lang === 'th' && c.type === 'read', c => { c.body.th = 'บ้าน กล่อง'; }, 'spaces between words');
  need('English word without IPA', 'words', w => w.lang === 'en', w => { delete w.rom; }, 'rom');
  need('number changed in Chinese', 'news', n => /\d/.test(n.summary?.[n.lang] ?? ''), n => { n.summary.zh = n.summary.zh.replace(/\d/g, d => String((+d + 1) % 10)); }, 'number');
  need('three cards of one topic in a row', 'cards', (c, i, a) => a.length >= 3, (c, f) => { f.cards[0].topic = f.cards[1].topic = f.cards[2].topic = 'art'; }, 'in a row');
  need('impossible date', 'news', all, n => { n.published = '2027-02-30T00:00:00Z'; }, 'published');
  need('bad https link', 'cards', all, c => { c.source.url = 'https://a" onclick="x'; }, 'source needs');
  need('http link', 'cards', c => c.image, c => { c.image.url = c.image.url.replace('https:', 'http:'); }, 'image.url must be');
  need('link with password', 'cards', all, c => { c.source.home = 'https://user:pw@example.com/'; }, 'source needs');
  need('infinite Kp', 'cards', c => c.type === 'sky', c => { c.sky.kp = Infinity; }, 'sky.kp');
  cases.push(['weird id', f => { f.cards[0].id = { toString: 1 }; }, 'id missing']);
  cases.push(['null card', f => { f.cards.push(null); }, 'must be an object']);
  cases.push(['root is null', () => null, 'one JSON object']);
  let fails = 0;
  console.log('selftest: run it on data/examples/feed.sample.json; a daily file may lack the samples some cases need');
  for (const [name, mut, expect] of cases) {
    let f = structuredClone(feed);
    if (mut(f) === null) f = null;
    const errs = validate(f);
    if (!errs.some(e => e.toLowerCase().includes(expect.toLowerCase()))) { fails++; console.log(`SELFTEST FAIL: ${name}: expected an error about "${expect}", got: ${errs.slice(0, 2).join(' | ') || 'nothing'}`); }
  }
  console.log(`selftest: ${cases.length - fails}/${cases.length} broken copies caught for the right reason`);
  return fails;
}

function main(argv) {
  const file = argv[2];
  if (!file) { console.error('usage: node pipeline/validate-feed.mjs <feed.json> [--selftest] [--batch]'); return 2; }
  let feed;
  try {
    if (statSync(file).size > MAX_BYTES) { console.log(`${file}: larger than ${MAX_BYTES} bytes, refused`); return 1; }
    feed = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) { console.log(`${file}: cannot read as JSON (${e.message})`); return 1; }
  let errs;
  try { errs = validate(feed, { batch: argv.includes('--batch') }); } catch (e) { console.log(`${file}: validator crashed on this data (${e.message}); treat as invalid`); return 1; }
  const n = k => (Array.isArray(feed?.[k]) ? feed[k].length : 0);
  const counts = `${n('news')} news, ${n('cards')} cards, ${n('words')} words`;
  if (errs.length) { console.log(`${file}: ${errs.length} problem(s) (${counts})`); errs.forEach(e => console.log('  ' + e)); }
  else console.log(`${file}: OK (${counts})`);
  const st = argv.includes('--selftest') ? selftest(feed) : 0;
  return errs.length || st ? 1 : 0;
}

let isMain = false;
try { isMain = !!process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href; } catch { isMain = false; }
if (isMain) process.exitCode = main(process.argv);
