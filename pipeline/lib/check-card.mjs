// Checks one written English/Japanese card against config/writing.json (step 6). Returns a list of problems.
const words = s => (s.match(/[A-Za-z0-9’'-]+/g) ?? []).length;
const chars = s => s.replace(/\s/g, '').length;
const MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];
// English month names count as their numbers ('May' is left out: it is also a verb) (a translation may write December as 12月).
const withMonths = s => s.replace(/\b(january|february|march|april|june|july|august|september|october|november|december)\b/gi, m => ` ${MONTHS.indexOf(m.toLowerCase()) + 1} `);
const nums = s => (withMonths(s).normalize('NFKC').replace(/(\d),(\d{3})/g, '$1$2').match(/\d+(?:\.\d+)?/g) ?? []);
const norm = s => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ');

// Longest run copied from the source: words for English, characters for Japanese.
export function longestCopy(text, source, lang) {
  const a = norm(text), b = norm(source);
  if (lang === 'en') {
    const t = a.split(/[^a-z0-9’'-]+/).filter(Boolean), s = ` ${b.split(/[^a-z0-9’'-]+/).filter(Boolean).join(' ')} `;
    let best = 0;
    for (let i = 0; i < t.length; i++) for (let j = i + best + 1; j <= t.length; j++) { if (s.includes(` ${t.slice(i, j).join(' ')} `)) best = j - i; else break; }
    return best;
  }
  let best = 0;
  for (let i = 0; i < a.length; i++) for (let j = i + best + 1; j <= a.length; j++) { if (b.includes(a.slice(i, j))) best = j - i; else break; }
  return best;
}

// A phrase is in the text if it appears as written, or (English) every content word appears with the same
// first 4 letters in order ('hide in plain sight' ~ 'hides in plain sight'), or (Japanese) without its last kana.
export function phraseInText(phrase, text, lang) {
  const t = norm(text), ph = norm(phrase).replace(/^to /, '').replace(/[〜~]/g, '');
  if (t.includes(ph)) return true;
  if (lang === 'ja') return ph.length > 2 && t.includes(ph.slice(0, -1));
  const tw = t.split(/[^a-z0-9’'-]+/).filter(Boolean), pw = ph.split(/[^a-z0-9’'-]+/).filter(w => w && !['a', 'b', 'sth', 'someone', 'something'].includes(w));
  for (let i = 0; i < tw.length; i++) {
    let k = 0;
    for (let j = i; j < tw.length && k < pw.length && j < i + pw.length + 2; j++) if (tw[j].slice(0, 3) === pw[k].slice(0, 3)) k++;   // 3 letters: keep/kept, take/taken
    if (k === pw.length) return true;
  }
  return false;
}

export function checkCard(card, source, w) {
  const out = [], lang = card.lang, text = card.body?.[lang] ?? '';
  const len = w.length[lang], n = len.unit === 'words' ? words(text) : chars(text);
  if (n < len.min || n > len.max) out.push(`length ${n} ${len.unit}, must be ${len.min}-${len.max}`);
  const ph = card.phrases ?? [];
  if (ph.length < w.phrases.min || ph.length > w.phrases.max) out.push(`${ph.length} phrases, must be ${w.phrases.min}-${w.phrases.max}`);
  for (const p of ph) {
    if (!phraseInText(p.text, text, lang)) out.push(`phrase "${p.text}" is not in the text`);
    if (p.example && !phraseInText(p.text, p.example, lang)) out.push(`phrase "${p.text}": the example does not use the phrase`);
    if (!p.example || norm(p.example) === norm(text) || norm(text).includes(norm(p.example))) out.push(`phrase "${p.text}" needs its own example sentence`);
    if (!p.note) out.push(`phrase "${p.text}" has no note`);
    // Pronunciation: romaji is Latin letters only; IPA is one complete /.../ with about as many parts as the phrase has words.
    if (p.rom !== undefined) {
      if (lang === 'ja' && !/^[a-zA-Zāīūēôōâ'’ \-]+$/.test(p.rom)) out.push(`phrase "${p.text}": romaji must be Latin letters only`);
      if (lang === 'en') {
        const ipa = String(p.rom).trim(), parts = ipa.replace(/^\/|\/$/g, '').trim().split(/\s+/).length, words = String(p.text).trim().split(/\s+/).length;
        if (!/^\/[^/]+\/$/.test(ipa)) out.push(`phrase "${p.text}": IPA must be one complete /.../`);
        else if (parts < words) out.push(`phrase "${p.text}": IPA covers ${parts} of ${words} words`);
      }
    }
    // The example is in the card's language (not Chinese), and the phrase is short enough to reuse.
    if (lang === 'en' && (/[\u3040-\u30ff\u4e00-\u9fff]/.test(p.example ?? '') || !/[a-z]{3}/i.test(p.example ?? ''))) out.push(`phrase "${p.text}": example must be in English`);
    if (lang === 'ja' && !/[\u3040-\u30ff]/.test(p.example ?? '')) out.push(`phrase "${p.text}": example must be in Japanese (with kana)`);
    // Explanations: English cards in Japanese, Japanese cards in English; never Chinese.
    if (lang === 'en' && !/[\u3040-\u30ff]/.test(`${p.note ?? ''}`)) out.push(`phrase "${p.text}": note must be in Japanese`);
    if (lang === 'en' && p.gloss !== undefined && !/[\u3040-\u30ff]/.test(p.gloss)) out.push(`phrase "${p.text}": gloss must be in Japanese`);
    if (lang === 'ja' && /[\u3040-\u30ff\u4e00-\u9fff]/.test(`${p.note ?? ''}${p.gloss ?? ''}`)) out.push(`phrase "${p.text}": note and gloss must be in English`);
    const size = lang === 'en' ? words(p.text) : chars(p.text), maxSize = lang === 'en' ? 5 : 12;
    if (size > maxSize) out.push(`phrase "${p.text}" is too long to reuse (${size} ${lang === 'en' ? 'words' : 'characters'}, at most ${maxSize})`);
  }
  for (const b of w.bannedSentences) if (norm(text).includes(norm(b))) out.push(`filler "${b}"`);
  // Stock frames that turn every card into the same shape (see writing.json stockFrames).
  for (const f of w.stockFrames?.[lang] ?? []) if (new RegExp(f, 'i').test(text)) out.push(`stock frame "${f}"`);
  // The licence and holding museum are shown under the picture; repeating them in the text is filler.
  if (/\bCC0\b|public domain|パブリックドメイン|(?:museum|美術館|博物館)[^.。]{0,20}(?:holds|所蔵)/i.test(text)) out.push('licence or holding museum in the text (the credit is shown under the picture)');
  if (/[!！]/.test(text)) out.push('exclamation mark');
  // Facts: every number in the card must be in the source material (years, counts, sizes).
  const srcNums = new Set(nums(source));
  for (const x of nums(text)) if (!srcNums.has(x)) out.push(`number ${x} is not in the source`);
  // Copying: at most one short phrase word for word.
  const copy = longestCopy(text, source, lang), limit = lang === 'en' ? 12 : 30;
  if (copy > limit) out.push(`copies ${copy} ${lang === 'en' ? 'words' : 'characters'} in a row from the source (limit ${limit})`);
  if (!/^https:\/\//.test(card.source?.url ?? '')) out.push('no https link to the original');
  return out;
}

// Sentences that appear on more than one card (filler that repeats every day).
export function repeatedSentences(cards) {
  const seen = new Map();
  for (const c of cards) for (const s of (c.body?.[c.lang] ?? '').split(/(?<=[.。!?！？])\s*/).map(norm).filter(s => s.length > 12)) seen.set(s, [...(seen.get(s) ?? []), c.id]);
  return [...seen].filter(([, ids]) => new Set(ids).size > 1);
}
