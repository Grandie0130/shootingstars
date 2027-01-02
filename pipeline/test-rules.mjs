// Examples that reviewers found: each must be kept or dropped as listed.
// Usage: node pipeline/test-rules.mjs   (exit 1 on any mismatch)
import { readFileSync } from 'node:fs';
import { dropReason, checkRules } from './lib/rules.mjs';
const cfg = JSON.parse(readFileSync(new URL('../config/feed-sources.json', import.meta.url), 'utf8'));
const src = id => [...cfg.text, ...cfg.sky].find(s => s.id === id);
const KEEP = null;
const cases = [
  ['farda-culture', 'جنگل‌های هیرکانی در فهرست میراث جهانی', KEEP],
  ['farda-culture', 'نمایشگاه نگاره‌های خمسه نظامی گنجوی', KEEP],
  ['farda-culture', 'معماری شیخ بهایی در اصفهان', KEEP],
  ['farda-culture', 'رهبر ارکستر سمفونیک تهران درگذشت', KEEP],
  ['farda-culture', 'اسپانیا در اعتراض به حضور اسرائیل یورو ویژن را تحریم می‌کند', 'politics'],
  ['farda-culture', '«دانشگاه ممنوعه»؛ مستندی درباره محرومیت آموزشی بهائیان ایران', 'politics'],
  ['farda-culture', 'دیدار پوتین و زلنسکی', 'politics'],
  ['farda-culture', 'رئیس‌جمهور فرانسه از موزه بازدید کرد', 'politics'],
  ['baanlaesuan', 'ศาลาไทยริมน้ำ', KEEP],
  ['baanlaesuan', 'ศาลเจ้าเก่าในตลาดน้อย', KEEP],
  ['baanlaesuan', 'ฤกษ์ขึ้นบ้านใหม่ ปี 2570', 'advertising'],
  ['art4d', 'ศาลตัดสินคดี', 'politics'],
  ['art4d', 'ประธานาธิบดีเยือนนิทรรศการ', 'politics'],
  ['art4d', 'ZOOTOPIA', 'politics', 'Htein Lin paintings about life as a political prisoner under the military junta', ['Art', 'political']],
  ['dezeen', 'A selection of eight calm interiors', KEEP],
  ['dezeen', 'The Protestant chapel restored in Delft', KEEP],
  ['dezeen', 'The 10 best architecture and design exhibitions of 2026', KEEP, 'See more in the Dezeen Events Guide.'],
  ['dezeen', 'Celsius Ovens by Asko among 12 new products on Dezeen Showroom', 'advertising'],
  ['dezeen', 'Marantz on listening', 'advertising', '', ['Design', 'Promotions']],
  ['dezeen', 'A new lamp', 'advertising', 'This lamp was made in partnership with Foo.'],
  ['dezeen', 'Architects respond to the Russian invasion', 'politics'],
  ['dezeen', 'A post-war apartment in Milan gets a new kitchen', KEEP],
  ['dezeen', 'Former military barracks become housing', KEEP],
  ['dezeen', 'Drones and modern warfare exhibition', 'politics'],
  ['farda-culture', 'باغ دولت‌آباد یزد', KEEP],
  ['farda-culture', 'جنگ در اوكراين', 'politics'],
  ['casabrutus', '新しい美術館の展示（画像提供：美術館）', KEEP],
  ['casabrutus', '新作バッグ 提供：ブランド', 'advertising'],
  ['baanlaesuan', 'Toast bar ในบ้านไม้', KEEP],
  ['baanlaesuan', 'TOA เปิดตัวสีใหม่', 'advertising'],
  ['pansci', '咖啡的化學', 'not in wanted', '', ['生活']],
  ['pansci', '黑洞合併的新觀測', KEEP, '', ['天文']],
];
let bad = 0;
const ruleErrors = checkRules(cfg);
for (const e of ruleErrors) { bad++; console.log(`BAD RULE ${e}`); }
for (const [id, title, want, text = '', categories] of cases) {
  const s = src(id);
  const cats = categories ?? (s.includeCategories ? [s.includeCategories.split('|')[0]] : []);
  const got = dropReason(s, { title, text, categories: cats }, cfg);
  const ok = want === null ? got === null : (got ?? '').startsWith(want);
  if (!ok) { bad++; console.log(`FAIL ${id}: "${title}" expected ${want ?? 'keep'}, got ${got ?? 'keep'}`); }
}
console.log(`${cases.length - bad}/${cases.length} rule examples behave as expected`);
process.exitCode = bad ? 1 : 0;
