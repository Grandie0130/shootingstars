// Step 10 checks in a real browser: install manifest, first card on slow 4G, contrast and text size in light and dark,
// no sideways scrolling at 360 px, old journal links. node pipeline/test-app.mjs [--shots DIR]
import { spawn } from 'node:child_process';
import { readFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');   // the runner's copy (preinstalled here, npx playwright in CI)

const args = process.argv.slice(2);
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : '';
if (shots) mkdirSync(shots, { recursive: true });
const PORT = 8123, BASE = `http://localhost:${PORT}/`;
const sample = readFileSync('data/examples/feed.sample.json', 'utf8');
let bad = 0;
const ok = (cond, what) => { if (!cond) bad++; console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`); };

const server = spawn(process.execPath, ['pipeline/serve.mjs'], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 800));
const launch = process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost' } } : {};
const browser = await chromium.launch(launch);

async function page(opts = {}) {
  const { palette, ...ctxOpts } = opts;
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 1, ...ctxOpts });
  await ctx.route('**/data/feed/latest.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: sample }));
  // Museum pictures: the real ones when REAL_IMAGES=1 (CI), otherwise a stand-in of the same shape; fonts and everything else outside are cut.
  const stand = [readFileSync('pipeline/fixtures/tall.jpg'), readFileSync('pipeline/fixtures/wide.jpg')];
  await ctx.route(u => !u.hostname.includes('localhost'), (r, req) => {
    if (process.env.REAL_IMAGES && req.resourceType() !== 'fetch') return r.continue();
    if (req.resourceType() === 'image') return r.fulfill({ status: 200, contentType: 'image/jpeg', body: stand[req.url().length % 2] });
    return r.abort();
  });
  if (opts.palette) await ctx.addInitScript(p => localStorage.setItem('sidereal.palette', p), opts.palette);
  return [ctx, await ctx.newPage()];
}

try {
  // 1. Manifest and icons.
  const m = JSON.parse(readFileSync('site/manifest.webmanifest', 'utf8'));
  ok(m.name && m.short_name && m.start_url && m.display === 'standalone', `manifest: name, start_url, display standalone (${m.display})`);
  const size = f => { const b = readFileSync(`site/${f}`); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  for (const want of ['192x192', '512x512']) {
    const ic = m.icons.find(i => i.sizes === want);
    ok(ic && size(ic.src).join('x') === want, `icon ${want} exists and really is ${want}`);
  }
  {
    const [ctx, p] = await page();
    await p.goto(BASE);
    const cdp = await ctx.newCDPSession(p);
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
    ok(installabilityErrors.length === 0, `Chrome installability errors: ${JSON.stringify(installabilityErrors.map(e => e.errorId))}`);
    const { url, errors } = await cdp.send('Page.getAppManifest');
    ok(url.endsWith('manifest.webmanifest') && errors.length === 0, `Chrome reads the manifest without errors (${errors.length})`);
    await ctx.close();
  }

  // 2. First screen on slow 4G (Lighthouse mobile: 150 ms round trip, 1.6 Mbps down), cold cache.
  for (const [hash, sel, label] of [['#/', '.news li', 'first news item'], ['#/play', '.plate', 'first card']]) {
    const [ctx, p] = await page();
    const cdp = await ctx.newCDPSession(p);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const t0 = Date.now();
    await p.goto(BASE + hash, { waitUntil: 'commit' });   // time to the first card on screen, not until every picture has finished
    await p.locator(sel).first().waitFor({ state: 'visible', timeout: 10000 });
    const ms = Date.now() - t0;
    ok(ms < 3000, `${label} visible after ${ms} ms on slow 4G with 4x slower CPU (limit 3000)`);
    await ctx.close();
  }

  // 3. Contrast and size of every visible text, light and dark; no sideways scrolling at 360 px.
  const PALETTES = Object.keys(JSON.parse(readFileSync('site/app/palettes.json', 'utf8')));
  ok(PALETTES.length === 5, `5 palettes to choose from (${PALETTES.join(', ')})`);
  for (const palette of PALETTES) for (const scheme of ['light', 'dark']) {
    for (const hash of ['#/', '#/play', '#/palette']) {
      const [ctx, p] = await page({ colorScheme: scheme, palette });
      await p.goto(BASE + (hash === '#/palette' ? '#/' : hash));
      await p.waitForSelector(hash === '#/play' ? '.plate' : '.news li');
      if (hash === '#/palette') { await p.click('#pal-btn'); await p.waitForSelector('.pal-opt'); }
      ok(await p.evaluate(() => document.documentElement.dataset.palette) === palette, `${palette} ${scheme}: palette applied`);
      const res = await p.evaluate(() => {
        const rgb = s => (s.match(/[\d.]+/g) || []).map(Number);
        const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
        const bgOf = el => { for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length >= 3 && (c[3] ?? 1) > 0.9) return c; } return [255, 255, 255]; };
        const out = [];
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        const seen = new Set();
        while (walker.nextNode()) {
          const el = walker.currentNode.parentElement;
          if (!walker.currentNode.textContent.trim() || seen.has(el)) continue;
          seen.add(el);
          const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
          if (!r.width || !r.height || cs.visibility === 'hidden' || el.closest('[hidden]') || r.left < -100 || el.closest('.sw')) continue;
          const a = lum(rgb(cs.color)), b = lum(bgOf(el)), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          const px = parseFloat(cs.fontSize), large = px >= 24 || (px >= 18.66 && Number(cs.fontWeight) >= 700);
          out.push({ text: el.textContent.trim().slice(0, 30), ratio: Math.round(ratio * 100) / 100, px, need: large ? 3 : 4.5, body: el.matches('p, li > p, .text') && !el.closest('.credit, .meta') })   // credit lines and dates are secondary text (14 px);
        }
        return { out, wide: document.documentElement.scrollWidth > window.innerWidth };
      });
      const low = res.out.filter(x => x.ratio < x.need), small = res.out.filter(x => x.px < 14 || (x.body && x.px < 16));
      const tag = `${palette} ${scheme} ${hash}`;
      ok(!low.length, `${tag}: all ${res.out.length} texts reach their contrast (lowest ${Math.min(...res.out.map(x => x.ratio))})${low.length ? ' ' + JSON.stringify(low.slice(0, 3)) : ''}`);
      ok(!small.length, `${tag}: body text ≥ 16 px, other text ≥ 14 px${small.length ? ' ' + JSON.stringify(small.slice(0, 3)) : ''}`);
      ok(!res.wide, `${tag}: no sideways scrolling at 360 px`);
      const tapSmall = await p.evaluate(() => [...document.querySelectorAll('a, button')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height && !e.classList.contains('skip') && (r.height < 44 || r.width < 44); }).map(e => e.textContent.trim()));
      ok(!tapSmall.length, `${tag}: tabs and buttons at least 44 px${tapSmall.length ? ' ' + JSON.stringify(tapSmall) : ''}`);
      if (shots) await p.screenshot({ path: `${shots}/${palette}-${scheme}-${hash.slice(2) || 'news'}.png`, fullPage: false });
      await ctx.close();
    }
  }

  // 3a. Step 10B: pictures first, and the palette picker.
  {
    const [ctx, p] = await page({ colorScheme: 'dark' });
    await p.goto(BASE);
    await p.waitForSelector('.news li');
    const news = await p.evaluate(() => ({ cover: !!document.querySelector('.cover > img'), coverH: document.querySelector('.cover')?.getBoundingClientRect().height ?? 0, thumbs: document.querySelectorAll('.news .thumb').length, withImg: 0 }));
    const sampleNews = JSON.parse(sample).news.filter(n => n.image);
    ok(news.cover && news.coverH >= 740 * 0.6 && news.thumbs === sampleNews.length - 1, `最新消息 opens with a full-width cover picture (${Math.round(news.coverH)} px tall) and ${news.thumbs} thumbnails for the other news with pictures`);
    await p.click('#tab-play'); await p.waitForSelector('.plate');
    await p.evaluate(async () => { for (const i of document.querySelectorAll('.plate img')) { i.loading = 'eager'; if (!i.complete) await new Promise(r => { i.onload = i.onerror = r; }); } });
    const plates = await p.evaluate(() => [...document.querySelectorAll('.plate')].map(a => { const img = a.querySelector('.mat img'); const r = a.getBoundingClientRect(); return { img: !!img, share: img ? img.getBoundingClientRect().height / r.height : 0, wide: img ? img.getBoundingClientRect().width / a.querySelector('.mat').getBoundingClientRect().width : 0 }; }));
    ok(plates[0]?.img, 'a round opens with a picture card');
    const low = plates.filter(x => x.img && (x.share < 0.5 || x.wide < 0.9));
    ok(plates.some(x => x.img) && !low.length, `on every picture card the picture is at least half the card's height and fills its width (lowest ${Math.min(...plates.filter(x => x.img).map(x => x.share)).toFixed(2)})`);
    // Palette: change at once, kept on reload.
    await p.click('#pal-btn'); await p.waitForSelector('.pal-opt');
    ok(await p.locator('.pal-opt').count() === 5 && await p.locator('.pal-opt[aria-pressed="true"] .tick').evaluate(e => getComputedStyle(e, '::after').content.includes('使用中')), 'the picker lists 5 palettes and marks the current one with the word 使用中');
    const ms = await p.evaluate(() => new Promise(res => { const b = document.querySelector('[data-pal="indigo"]'), t0 = performance.now(); b.click(); requestAnimationFrame(() => res({ t: performance.now() - t0, bg: getComputedStyle(document.body).backgroundColor })); }));
    ok(ms.t < 100 && ms.bg === 'rgb(8, 19, 48)', `choosing 深靛與杏黃 repaints the page in ${Math.round(ms.t)} ms (${ms.bg})`);
    await p.reload(); await p.waitForSelector('.plate');
    ok(await p.evaluate(() => getComputedStyle(document.body).backgroundColor) === 'rgb(8, 19, 48)', 'the chosen palette is still there after reopening');
    await ctx.close();
  }
  {
    // No flash: the palette is on the page before the first paint (set by the inline script in <head>).
    const [ctx, p] = await page({ palette: 'ink' });
    await p.addInitScript(() => document.addEventListener('readystatechange', () => { if (!window.__first) window.__first = document.documentElement.dataset.palette || 'none'; }, { once: true }));
    await p.goto(BASE); await p.waitForSelector('.news li');
    ok(await p.evaluate(() => window.__first) === 'ink', `palette is set before the page first draws (${await p.evaluate(() => window.__first)})`);
    await ctx.close();
  }
  {
    // Offline, the home-screen address (start_url ./#/) and #/play still open from the saved copy.
    const [ctx, p] = await page();
    await p.goto(BASE); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForSelector('.news li');
    await ctx.setOffline(true);
    for (const h of ['#/', '#/play']) {
      const opened = await p.goto(BASE + h).then(() => p.waitForSelector('#tab-news', { timeout: 5000 }).then(() => true, () => false), () => false);
      ok(opened, `offline: ${BASE}${h} opens from the saved copy`);
    }
    await ctx.close();
  }

  // 3b. Phone text size at 125 %: still no sideways scrolling, and the text really got bigger.
  for (const hash of ['#/', '#/play']) {
    const [ctx, p] = await page();
    await p.goto(BASE + hash);
    await p.waitForSelector(hash === '#/' ? '.news li' : '.plate');
    const before = await p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.tag, .meta')).fontSize));
    await p.addStyleTag({ content: 'html { font-size: 125% !important; }' });
    const r = await p.evaluate(() => ({ wide: document.documentElement.scrollWidth > window.innerWidth, px: parseFloat(getComputedStyle(document.querySelector('.tag, .meta')).fontSize) }));
    ok(!r.wide && r.px >= before * 1.2, `${hash}: text at 125 % (${before} → ${r.px} px) without sideways scrolling`);
    if (shots) await p.screenshot({ path: `${shots}/zoom125-${hash === '#/' ? 'news' : 'play'}.png` });
    await ctx.close();
  }

  // 3c. Tapping a tab shows the change within 0.1 s.
  {
    const [ctx, p] = await page();
    await p.goto(BASE);
    await p.waitForSelector('.news li');
    for (const tab of ['#tab-play', '#tab-news']) {
      const ms = await p.evaluate(sel => new Promise(res => {
        const el = document.querySelector(sel), t0 = performance.now();
        const mo = new MutationObserver(() => { if (el.getAttribute('aria-selected') === 'true') { mo.disconnect(); requestAnimationFrame(() => res(performance.now() - t0)); } });
        mo.observe(el, { attributes: true });
        el.click();
      }), tab);
      ok(ms < 100, `tap ${tab}: visible change after ${Math.round(ms)} ms (limit 100)`);
    }
    await ctx.close();
  }

  // 3d. The service worker keeps only the app's files and today's feed (the cache cannot grow without end).
  {
    const [ctx, p] = await page();
    await p.goto(BASE);
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.reload(); await p.waitForSelector('.news li');
    await p.goto(BASE + 'journal/#/'); await p.waitForTimeout(1500);
    await p.goto(BASE); await p.waitForSelector('.news li');
    const keys = await p.evaluate(async () => { const out = []; for (const n of await caches.keys()) for (const r of await (await caches.open(n)).keys()) out.push(new URL(r.url).pathname); return out; });
    ok(keys.length > 0 && keys.length <= 10 && !keys.some(k => k.includes('/journal/') || k.includes('/data/issues/')), `cache holds ${keys.length} fixed entries, no journal pages: ${keys.join(' ')}`);
    await ctx.close();
  }

  // 3e. Text from the feed is shown as text, never run as HTML; one broken entry does not blank the tab.
  {
    const evil = '<img src=x onerror="window.__pwned=1">';
    const f = JSON.parse(sample);
    f.news[0].title.zh = evil; f.news[0].source.name = evil; f.news[1].summary.zh = evil; f.news.push(null);
    f.cards[0].body[f.cards[0].lang] = evil; f.cards[0].source.name = evil; if (f.cards[0].image) { f.cards[0].image.title = evil; f.cards[0].image.author = evil; }
    f.cards[1].source.url = 'javascript:alert(1)';
    const [ctx, p] = await page();
    await ctx.route('**/data/feed/latest.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(f) }));
    for (const hash of ['#/', '#/play']) {
      await p.goto(BASE + hash); await p.waitForSelector(hash === '#/' ? '.news li' : '.plate'); await p.waitForTimeout(300);
      const r = await p.evaluate(() => ({ pwned: !!window.__pwned, onerror: document.querySelectorAll('[onerror]').length, js: document.querySelectorAll('a[href^="javascript"]').length, shown: document.body.innerText.includes('<img src=x'), items: document.querySelectorAll('.news li, .cover, .plate').length }));
      ok(!r.pwned && !r.onerror && !r.js && r.shown && r.items > 1, `${hash}: feed text containing HTML is shown as text (${JSON.stringify(r)})`);
    }
    await ctx.close();
  }

  // 4. Tabs: logged-out visitors land on 最新消息; the tab switch works.
  {
    const [ctx, p] = await page();
    await p.goto(BASE);
    ok(await p.getAttribute('#tab-news', 'aria-selected') === 'true' && await p.isVisible('#panel-news') && !(await p.isVisible('#panel-play')), 'opening the site shows 最新消息');
    await p.click('#tab-play');
    await p.waitForSelector('.plate');
    ok(p.url().endsWith('#/play') && await p.getAttribute('#tab-play', 'aria-selected') === 'true', 'tapping 遊戲 switches tab');
    await ctx.close();
  }

  // 4b. The old journal too: text ≥ 14 px, links ≥ 44 px, no sideways scrolling (step 10 review, round 1).
  for (const h of ['#/', '#/issue/2027-01-01', '#/topics', '#/archive', '#/sky']) {
    const [ctx, p] = await page();
    await p.goto(BASE + 'journal/' + h); await p.waitForTimeout(1500);
    const r = await p.evaluate(() => {
      const small = [...document.querySelectorAll('a, button')].filter(e => { const b = e.getBoundingClientRect(); return b.width && b.height && !e.classList.contains('skip') && (b.height < 44 || b.width < 44); }).map(e => e.textContent.trim().slice(0, 20));
      const tiny = new Set(); const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) { const el = w.currentNode.parentElement; if (w.currentNode.textContent.trim() && el.getBoundingClientRect().width && parseFloat(getComputedStyle(el).fontSize) < 14) tiny.add(el.textContent.trim().slice(0, 15)); }
      return { small, tiny: [...tiny], wide: document.documentElement.scrollWidth > innerWidth };
    });
    ok(!r.small.length && !r.tiny.length && !r.wide, `journal ${h}: text ≥ 14 px, links ≥ 44 px, no sideways scrolling${r.small.length || r.tiny.length ? ' ' + JSON.stringify(r) : ''}`);
    await ctx.close();
  }

  // 5. Old journal links still open.
  for (const old of ['#/issue/2027-01-02', '#/archive', '#/sky', '#/topics']) {
    const [ctx, p] = await page();
    await p.goto(BASE + old);
    await p.waitForURL(u => u.pathname.endsWith('/journal/'), { timeout: 5000 }).catch(() => {});
    const url = new URL(p.url());
    const rendered = await p.waitForSelector('#main *', { timeout: 8000 }).then(() => true, () => false);
    ok(url.pathname.endsWith('/journal/') && url.hash === old && rendered, `old link ${old} opens the journal (${url.pathname}${url.hash})`);
    await ctx.close();
  }
  {
    const [ctx, p] = await page();
    const failed = [];
    p.on('response', r => { if (r.url().includes('/data/') && r.status() >= 400) failed.push(r.url()); });
    await p.goto(BASE + 'journal/#/');
    await p.waitForTimeout(1500);
    ok(!failed.length && (await p.locator('#main').innerText()).trim().length > 50, `journal front page loads its data from ../data${failed.length ? ' ' + failed : ''}`);
    await ctx.close();
  }
} finally {
  await browser.close();
  server.kill();
}
console.log(bad ? `${bad} failed` : 'all passed');
process.exit(bad ? 1 : 0);
