// Tests for the step 7 beginner-card checks. node pipeline/test-beginner.mjs
import { norm, tokensSpellText, thaiSpacesOk, inSource, levelProblems, orderCards, reuseCounts } from './lib/beginner.mjs';
let bad = 0;
const ok = (cond, what) => { if (!cond) { bad++; console.log(`FAIL ${what}`); } else console.log(`ok   ${what}`); };

// Tokens spell the text
ok(tokensSpellText(['บ้าน', 'หลัง', 'นี้', 'ใหญ่'], 'บ้านหลังนี้ใหญ่', 'th'), 'Thai tokens spell the text');
ok(!tokensSpellText(['บ้าน', 'ใหญ่'], 'บ้านหลังนี้ใหญ่', 'th'), 'missing Thai token is caught');
ok(tokensSpellText(['این', 'خانه', 'بزرگ', 'است'], 'این خانه بزرگ است.', 'fa'), 'Persian tokens spell the text (spaces, full stop)');
ok(tokensSpellText(['پنجره‌ها'], 'پنجره ها', 'fa'), 'Persian ZWNJ and space variants are the same word');
ok(tokensSpellText(['كتاب'], 'کتاب', 'fa'), 'Arabic kaf equals Persian kaf');
ok(!tokensSpellText(['', 'บ้าน'], 'บ้าน', 'th'), 'empty token is caught');

// Thai spaces
ok(thaiSpacesOk('บ้านหลังนี้ใหญ่'), 'Thai without spaces passes');
ok(!thaiSpacesOk('บ้าน หลังนี้'), 'space between Thai words is caught');
ok(thaiSpacesOk('บ้าน 2 หลัง'), 'spaces next to a number pass');
ok(thaiSpacesOk('เล็กๆ น้อยๆ'), 'space after ๆ passes');

// In the source
ok(inSource('หน้าต่าง', 'บ้านนี้มีหน้าต่างบานใหญ่', 'th'), 'Thai word found in source');
ok(!inSource('ประตู', 'บ้านนี้มีหน้าต่างบานใหญ่', 'th'), 'Thai word not in source');
ok(inSource('نقاشی', 'این نقاشي در موزه است', 'fa'), 'Persian word found with Arabic yeh in source');

// Levels
const W = (pos) => ({ pos });
ok(levelProblems('start', [W('noun')]).length === 0, 'start: 1 noun');
ok(levelProblems('start', [W('verb')]).length === 1, 'start: a verb is caught');
ok(levelProblems('phrase', [W('noun'), W('adjective')]).length === 0, 'phrase: noun + adjective');
ok(levelProblems('phrase', [W('noun'), W('verb')]).length === 1, 'phrase: verb is caught');
ok(levelProblems('phrase', [W('noun'), W('number'), W('classifier')]).length === 0, 'phrase: numbers do not count');
ok(levelProblems('sentence', [W('noun'), W('noun')]).length === 1, 'sentence without predicate is caught');
ok(levelProblems('sentence', Array(9).fill(W('noun')).concat(W('verb'))).length === 1, 'sentence over 8 words is caught');

// Ordering: at most one new word per card
const cards = [
  { id: 's', keys: ['a', 'b', 'c'] },     // needs a and b first
  { id: 'a', keys: ['a'] },
  { id: 'ab', keys: ['a', 'b'] },
  { id: 'x', keys: ['x', 'y'] },           // two words nobody teaches
];
const { order, dropped } = orderCards(cards, new Set());
ok(order.map(c => c.id).join() === 'a,ab,s', `order puts each card after its words (${order.map(c => c.id)})`);
ok(dropped.length === 1 && dropped[0].id === 'x', 'card with two untaught words is dropped');
const seen = new Set(); let maxNew = 0;
for (const c of order) { maxNew = Math.max(maxNew, c.keys.filter(k => !seen.has(k)).length); c.keys.forEach(k => seen.add(k)); }
ok(maxNew <= 1, 'no ordered card has 2 new words');
ok(orderCards([{ keys: ['a', 'b'] }], new Set(['a'])).order.length === 1, 'known words count as seen');

// Reuse counts only content words
const words = new Map([['n', { pos: 'noun' }], ['p', { pos: 'particle' }]]);
const rc = reuseCounts([{ words: ['n', 'p'] }, { words: ['n', 'n'] }], words);
ok(rc.get('n') === 2 && !rc.has('p'), 'reuse counts cards, not repeats, and skips particles');

ok(norm('ก.ข', 'th') === 'กข', 'punctuation is dropped');
console.log(bad ? `${bad} failed` : 'all passed');
process.exit(bad ? 1 : 0);
