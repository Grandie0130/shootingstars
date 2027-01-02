// Examples that reviewers found: each must be kept or dropped as listed.
// Usage: node pipeline/test-rules.mjs   (exit 1 on any mismatch)
import { readFileSync } from 'node:fs';
import { dropReason, checkRules } from './lib/rules.mjs';
import { loadConfig } from './lib/config.mjs';
const cfg = loadConfig();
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
  ['art4d', 'คำพิพากษาศาลฎีกาคดีทุจริต', 'politics'],
  ['baanlaesuan', 'ศาลท้าวมหาพรหมกลางเมือง', KEEP],
  ['baanlaesuan', 'ศาลปู่ตาในหมู่บ้าน', KEEP],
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
  ['casabrutus', '【蟹座｜2027年上半期の運勢】全体/仕事/恋愛', 'advertising'],
  ['sorae', 'アポロ8号の乗組員が中国の核実験を偶然撮影していた？', 'politics'],
  ['sorae', '皆既日食の撮影ガイド', KEEP],
  ['casabrutus', '中世の占星術写本に描かれた星座', KEEP],
  ['dezeen', 'How ancient astronomers drew horoscopes', KEEP],
  ['dezeen', 'The 1610 horoscopes Galileo cast', KEEP],
  ['dezeen', 'Your weekly horoscope', 'advertising'],
  ['dezeen', '2027 horoscope for every sign', 'advertising'],
  ['farda-culture', 'شب یلدا و فال حافظ در خانه‌های تبریز', KEEP],
  ['casabrutus', '新作バッグ 提供：ブランド', 'advertising'],
  ['baanlaesuan', 'Toast bar ในบ้านไม้', KEEP],
  ['baanlaesuan', 'TOA เปิดตัวสีใหม่', 'advertising'],
  ['casabrutus', 'ロシアの戦争で失われた建築', 'politics'],
  ['casabrutus', '選挙ポスターのデザイン展', 'politics'],
  ['casabrutus', '米大統領が訪れた美術館', 'politics'],
  ['casabrutus', '宇宙の軍事利用が進む', 'politics'],
  ['casabrutus', '京都の庭園をめぐる', KEEP],
  ['pansci', '俄烏戰爭中的衛星', 'politics', '', ['天文']],
  ['pansci', '美國總統簽署太空法案', 'politics', '', ['太空']],
  ['farda-culture', 'تحریم‌ها و بازار هنر', 'politics'],
  ['farda-culture', 'اعتراضات دانشجویان', 'politics'],
  ['farda-culture', 'موزه‌های دولتی', 'politics'],
  ['farda-culture', 'فیلم جنگی تازه', 'politics'],
  ['farda-culture', 'زندانیان سیاسی', 'politics'],
  ['farda-culture', 'اوکراین زیر آتش روسیه', 'politics'],
  ['farda-culture', 'جنگل‌های شمال ایران در نقاشی', KEEP],
  ['baanlaesuan', 'ศาลพระภูมิแบบโมเดิร์น', KEEP],
  ['baanlaesuan', 'ศาลหลักเมืองเก่า', KEEP],
  ['dezeen', 'Former president of the RIBA designs a calm house', KEEP],
  ['dezeen', 'Russian attack destroys Kyiv theatre', 'politics'],
  ['pansci', '明星的居家生活', 'not in wanted', '', ['明星']],
  ['farda-culture', 'مسجد وزیر خان در لاهور', KEEP],
  ['farda-culture', 'آوازهای قمرالملوک وزیری', KEEP],
  ['farda-culture', 'باله و ادبیات روسیه', KEEP],
  ['farda-culture', 'وزیر امور خارجه در نمایشگاه', 'politics'],
  ['farda-culture', 'سیاستمداران در افتتاحیه جشنواره', 'politics'],
  ['farda-culture', 'شهر جنگ‌زده و معماری', 'politics'],
  ['dezeen', 'Russian-born designer unveils lamp', KEEP],
  ['casabrutus', '戦争と美術', 'politics'],
  ['euronews-fa', 'حمله موشکی به شهر', 'politics'],
  ['euronews-fa', 'موزه تازه در اصفهان', KEEP],
  ['art4d', 'ศาลสั่งจำคุกนักกิจกรรม', 'politics'],
  ['art4d', 'รัฐสภาเปิดประชุม', 'politics'],
  ['euronews-fa', 'وزارت ارشاد مجوز کنسرت را لغو کرد', 'politics'],
  ['euronews-fa', 'پناهندگان در مرز', 'politics'],
  ['casabrutus', 'シリア内戦の記憶と建築', 'politics'],
  ['dezeen', 'A white house in Portugal', KEEP],
  ['dezeen', 'Star Wars concept art exhibition', KEEP],
  ['dezeen', 'Scottish Parliament building restored', KEEP],
  ['baanlaesuan', 'บ้านริมคลองในสมุทรสงคราม', KEEP],
  ['baanlaesuan', 'บ้านสวนใต้ต้นราชพฤกษ์', KEEP],
  ['farda-culture', 'باغ دولت آباد یزد', KEEP],
  ['farda-culture', 'جنبش ضدجنگ و هنر', 'politics'],
  ['casabrutus', '首相が国会で答弁、野党は反発', 'politics'],
  ['baanlaesuan', 'ม็อบชุมนุมหน้าทำเนียบ', 'politics'],
  ['euronews-fa', 'آتش‌بس شکست خورد؛ درگیری‌ها از سر گرفته شد', 'politics'],
  ['casabrutus', 'SNSで建築家への誹謗中傷が炎上', 'abuse'],
  ['dezeen', 'Critic slams architect in furious rant', 'abuse'],
  ['readthecloud', 'เทศกาลผีตาโขนที่ด่านซ้าย', KEEP],
  ['baanlaesuan', 'ไม้ด่างยอดนิยมปลูกในบ้าน', KEEP],
  ['casabrutus', '首里城炎上から復元へ', KEEP],
  ['dezeen', 'Thomas Dambo builds giant wooden trolls in a forest', KEEP],
  ['casabrutus', '国会議事堂の建築を読む', KEEP],
  ['baanlaesuan', 'ม็อบถูพื้นแบบไหนดี', KEEP],
  ['baanlaesuan', 'ไม้ม็อบถูพื้น 5 แบบ', KEEP],
  ['pansci', '咖啡的化學', 'not in wanted', '', ['生活']],
  ['pansci', '黑洞合併的新觀測', KEEP, '', ['天文']],
];
let bad = 0;
// Every source must be in one of the four learning languages (astronomy may also use zh as background).
for (const s of cfg.text) if (!['en', 'ja', 'th', 'fa'].includes(s.lang)) { bad++; console.log(`BAD LANG ${s.id}: ${s.lang}`); }
for (const s of cfg.sky) if (!['en', 'ja', 'th', 'fa', 'zh'].includes(s.lang)) { bad++; console.log(`BAD LANG ${s.id}: ${s.lang}`); }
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
