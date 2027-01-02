// Step 11 checks in a real browser: rounds of 10–15 cards with a stop card, footer reachable after it,
// coming back opens at the same card, smooth scrolling over 50 cards, no nagging messages.
// node pipeline/test-play.mjs [--shots DIR]
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const args = process.argv.slice(2);
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : '';
if (shots) mkdirSync(shots, { recursive: true });
const PORT = 8124, BASE = `http://localhost:${PORT}/`;
let bad = 0;
const ok = (cond, what) => { if (!cond) bad++; console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`); };

// A day with 80 cards over four languages and seven topics (more than several rounds need).
const sample = JSON.parse(readFileSync('data/examples/feed.sample.json', 'utf8'));
const LANGS = ['en', 'ja', 'th', 'fa'], TOPICS = ['art', 'interior', 'graphic', 'photo', 'architecture', 'film', 'sky'];
const TEXT = { en: 'A wide deck turns the crossing into a place to stay, with seating set along its length.', ja: '余白の多い店内は、展示や小さな公演にも使える。', th: 'บ้านหลังนี้มีหน้าต่างบานใหญ่', fa: 'این خانه پنجره‌های بزرگی دارد.' };
const cards = Array.from({ length: 80 }, (_, i) => {
  const lang = LANGS[i % 4], topic = TOPICS[(i * 3) % 7];
  return { id: `t-${i}`, type: 'read', lang, level: lang === 'en' || lang === 'ja' ? 'c1' : 'sentence', topic, region: ['japan', 'iran', 'thailand', 'france', 'usa'][i % 5], ...(lang === 'fa' ? { dir: 'rtl' } : {}), body: { [lang]: `${TEXT[lang]} (${i})` }, words: [], source: { name: 'Test', url: `https://example.org/${i}`, home: 'https://example.org/' }, text: { kind: 'original' } };
});
const feed = JSON.stringify({ ...sample, cards });

const server = spawn(process.execPath, ['pipeline/serve.mjs'], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 800));
const browser = await chromium.launch();
async function page(settings) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 1 });
  await ctx.route('**/data/feed/latest.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: feed }));
  await ctx.route(u => !u.hostname.includes('localhost'), r => r.abort());
  if (settings) await ctx.addInitScript(s => localStorage.setItem('sidereal.app.settings', s), JSON.stringify(settings));
  return [ctx, await ctx.newPage()];
}

try {
  // 1. A round of 10–15 cards, then a stop card; nothing more until 再來一輪.
  {
    const [ctx, p] = await page();
    await p.goto(BASE + '#/play');
    await p.waitForSelector('.stop');
    const n = await p.locator('.round').first().locator('article').count();
    ok(n >= 10 && n <= 15, `first round has ${n} cards (10–15)`);
    const afterStop = await p.evaluate(() => { const s = document.querySelector('.stop'); let k = 0; for (let e = s.nextElementSibling; e; e = e.nextElementSibling) k++; return k + document.querySelectorAll('.round').length - 1; });
    ok(afterStop === 0, 'nothing comes after the stop card until 再來一輪 is tapped');
    const stopText = await p.locator('.stop').innerText();
    ok(/張卡/.test(stopText) && /語言/.test(stopText) && /題材/.test(stopText), `stop card says what this round had: ${stopText.replace(/\s+/g, ' ').slice(0, 80)}`);
    // Footer reachable after the stop card.
    await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await p.waitForTimeout(300);
    const foot = p.locator('.foot a');
    ok(await foot.isVisible() && await foot.evaluate(a => { const r = a.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0 && a.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }), 'footer link is on screen and tappable after the stop card');
    if (shots) await p.screenshot({ path: `${shots}/stop.png` });
    // 再來一輪 adds one more round.
    await p.click('#again');
    await p.waitForFunction(() => document.querySelectorAll('.round').length === 2);
    const n2 = await p.locator('.round').nth(1).locator('article').count();
    const ids1 = await p.locator('.round').nth(0).locator('article').evaluateAll(a => a.map(x => x.dataset.id));
    const ids2 = await p.locator('.round').nth(1).locator('article').evaluateAll(a => a.map(x => x.dataset.id));
    ok(n2 >= 10 && n2 <= 15 && !ids2.some(id => ids1.includes(id)), `再來一輪 adds ${n2} new cards, none from the round before`);
    ok(await p.locator('#again').count() === 1, 'only the newest stop card has the 再來一輪 button');
    // Leave and come back: same card.
    const target = p.locator('.round').nth(1).locator('article').nth(4);
    const tid = await target.getAttribute('data-id');
    await target.scrollIntoViewIfNeeded(); await target.evaluate(a => window.scrollTo(0, a.getBoundingClientRect().top + scrollY - 120));
    await p.waitForTimeout(500);
    await p.reload();
    await p.waitForSelector(`article[data-id="${tid}"]`);
    await p.waitForTimeout(500);
    const top = await p.locator(`article[data-id="${tid}"]`).evaluate(a => a.getBoundingClientRect().top);
    ok(top > -200 && top < 740 * 0.5, `after reload the same card (${tid}) is on screen (top ${Math.round(top)} px)`);
    // Switching to 最新消息 and back keeps the place.
    const y = await p.evaluate(() => scrollY);
    await p.click('#tab-news'); await p.waitForSelector('.news li');
    await p.click('#tab-play'); await p.waitForTimeout(200);
    const y2 = await p.evaluate(() => scrollY);
    ok(Math.abs(y2 - y) < 5, `tab switch keeps the 遊戲 position (${Math.round(y)} → ${Math.round(y2)})`);
    await ctx.close();
  }

  // 2. Smooth scrolling over 50 cards (one long round), 4x slower CPU.
  {
    const [ctx, p] = await page({ roundSize: 50 });
    const cdp = await ctx.newCDPSession(p);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await p.goto(BASE + '#/play');
    await p.waitForSelector('.stop');
    const n = await p.locator('article').count();
    await p.evaluate(() => { window.__f = []; let last = performance.now(); const tick = t => { window.__f.push(t - last); last = t; if (window.__run) requestAnimationFrame(tick); }; window.__run = true; requestAnimationFrame(tick); });
    const end = await p.evaluate(() => document.querySelector('.stop').getBoundingClientRect().top + scrollY);
    for (let y = 0; y < end; y += 120) { await p.mouse.wheel(0, 120); await p.waitForTimeout(16); }
    const f = await p.evaluate(() => { window.__run = false; return window.__f.slice(2); });
    const sorted = [...f].sort((a, b) => a - b), p95 = sorted[Math.floor(sorted.length * 0.95)], long = f.filter(x => x > 50).length;
    ok(n >= 50 && long <= 2 && p95 <= 34, `scrolling ${n} cards: ${f.length} frames, 95% within ${Math.round(p95)} ms, ${long} frames over 50 ms (limit 2)`);
    await ctx.close();
  }
} finally { await browser.close(); server.kill(); }

// 3. No nagging messages anywhere in the app.
const NAG = /今天還沒|還沒學|連續\s*\d*\s*天|快斷|要斷了|別忘了|streak|don'?t forget|you haven'?t/i;
const files = []; const walk = d => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) { if (!['data', 'journal'].includes(f)) walk(p); } else if (/\.(html|js|mjs|json|css)$/.test(f)) files.push(p); } };
walk('site');
const hits = files.filter(f => NAG.test(readFileSync(f, 'utf8')));
ok(!hits.length, `no nagging text in ${files.length} app files${hits.length ? ': ' + hits : ''}`);

console.log(bad ? `${bad} failed` : 'all passed');
process.exit(bad ? 1 : 0);
