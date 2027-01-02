// Step 7: checks and ordering for Thai and Persian beginner cards. Pure functions, tested by pipeline/test-beginner.mjs.

// Text as it is compared: Arabic letter forms unified, vowel marks, tatweel and joiners removed, punctuation and spaces dropped.
export function norm(s, lang) {
  let t = String(s ?? '').normalize('NFC');
  if (lang === 'fa') t = t.replace(/ي/g, 'ی').replace(/ى/g, 'ی').replace(/ك/g, 'ک').replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[\u200C\u200D]/g, '');
  return t.replace(/[\s\p{P}\p{S}]/gu, '').toLowerCase();
}

// The tokens must spell the card text exactly (apart from spaces and punctuation): this is what lets the app underline each word.
export function tokensSpellText(tokens, text, lang) {
  return norm(tokens.join(''), lang) === norm(text, lang) && tokens.every(t => norm(t, lang) !== '');
}

// Thai is written without spaces between words; spaces are fine next to numbers and ๆ.
export function thaiSpacesOk(text) {
  return !/[\u0E00-\u0E7F](?<![๐-๙ๆ]) (?![๐-๙ๆ\d])[\u0E00-\u0E7F]/u.test(String(text));
}

// A word is "in the source" when its written form appears in the article's text (after the same normalising).
export function inSource(word, material, lang) {
  const w = norm(word, lang);
  return w.length > 0 && norm(material, lang).includes(w);
}

const CONTENT = new Set(['noun', 'verb', 'adjective', 'adverb']);
export const isContent = pos => CONTENT.has(pos);

// Level rules (same as validate-feed): numbers do not count.
export function levelProblems(level, ws) {
  const n = ws.filter(w => w.pos !== 'number').length;
  const verb = ws.some(w => w.pos === 'verb'), pred = ws.some(w => w.pos === 'verb' || w.pos === 'adjective');
  if (level === 'start') return ws.length === 1 && ws[0].pos === 'noun' ? [] : ['a start card is exactly 1 noun'];
  if (level === 'phrase') return [...(n < 2 || n > 4 ? [`a phrase has 2 to 4 words besides numbers (has ${n})`] : []), ...(verb ? ['a phrase has no verb'] : [])];
  if (level === 'sentence') return [...(n > 8 ? [`a sentence has at most 8 words besides numbers (has ${n})`] : []), ...(!pred ? ['a sentence needs a verb or an adjective as predicate'] : [])];
  return [`unknown level ${level}`];
}

// Orders cards so each introduces at most one word the reader has not seen, keeping the writer's order where it works.
// known: Set of word keys already taught. cards: [{ key list in .keys }]. Returns { order, dropped }.
export function orderCards(cards, known) {
  const seen = new Set(known), left = cards.map((c, i) => ({ c, i })), order = [];
  while (left.length) {
    const at = left.findIndex(({ c }) => c.keys.filter(k => !seen.has(k)).length <= 1);
    if (at < 0) break;
    const [{ c }] = left.splice(at, 1);
    c.keys.forEach(k => seen.add(k));
    order.push(c);
  }
  return { order, dropped: left.map(x => x.c) };
}

// How many different cards each content word appears on (criterion 3: at least 3 within a week).
export function reuseCounts(cards, wordsById) {
  const n = new Map();
  for (const c of cards) for (const id of new Set(c.words)) if (isContent(wordsById.get(id)?.pos)) n.set(id, (n.get(id) ?? 0) + 1);
  return n;
}
