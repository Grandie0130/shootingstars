// Step 10 checks in a real browser: install manifest, first card on slow 4G, contrast and text size in light and dark,
// no sideways scrolling at 360 px, old journal links. node pipeline/test-app.mjs [--shots DIR]
import { spawn } from 'node:child_process';
import { readFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');   // the runner's copy (preinstalled here, npx playwright in CI)

const args = process.argv.slice(2);
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : '';
if (shots) mkdirSync(shots, { recursive: true });
const PORT = 20000 + Math.floor(Math.random() * 20000), BASE = `http://localhost:${PORT}/`;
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
  const PAL = JSON.parse(readFileSync('site/app/palettes.json', 'utf8')), PALETTES = Object.keys(PAL);
  ok(PALETTES.length === 5, `5 palettes to choose from (${PALETTES.join(', ')})`);
  const hue = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return 0; const x = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (x * 60 + 360) % 360; };
  for (const k of PALETTES) { const a = hue(PAL[k].night.gold), b = hue(PAL[k].day.gold), diff = Math.min(Math.abs(a - b), 360 - Math.abs(a - b)); ok(diff <= 12 && PAL[k].source, `${k}: day and night accents are the same hue (${Math.round(a)}° / ${Math.round(b)}°) and the colours say where they come from`); }
  const inline = JSON.parse(readFileSync('site/index.html', 'utf8').match(/const THEME = (\{.*?\});/)[1]);
  ok(PALETTES.every(k => inline[k]?.[0] === PAL[k].day.bg && inline[k]?.[1] === PAL[k].night.bg), 'the early theme colours in index.html match palettes.json');
  for (const palette of PALETTES) for (const scheme of ['light', 'dark']) {
    for (const hash of ['#/', '#/play', '#/palette']) {
      const [ctx, p] = await page({ colorScheme: scheme, palette });
      await p.goto(BASE + (hash === '#/palette' ? '#/' : hash));
      await p.waitForSelector(hash === '#/play' ? '.plate' : '.news li');
      if (hash === '#/palette') { await p.click('#pal-btn'); await p.waitForSelector('.pal-opt'); }
      const want = JSON.parse(readFileSync('site/app/palettes.json', 'utf8'))[palette][scheme === 'dark' ? 'night' : 'day'];
      const got = await p.evaluate(() => { const s = getComputedStyle(document.documentElement); return ['bg', 'card', 'fg', 'muted', 'gold'].map(k => s.getPropertyValue('--' + k).trim().toUpperCase()); });
      ok(await p.evaluate(() => document.documentElement.dataset.palette) === palette && got.join() === [want.bg, want.card, want.fg, want.muted, want.gold].join(), `${palette} ${scheme}: palette applied, colours match palettes.json`);
      // Outlines that carry meaning (picture frames, option borders, the current-tab line) reach 3:1 against what is behind them.
      const lines = await p.evaluate(() => {
        const rgb = s => (s.match(/[\d.]+/g) || []).map(Number);
        const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
        const bgOf = el => { for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length >= 3 && (c[3] ?? 1) > 0.9) return c; } return [255, 255, 255]; };
        const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
        const out = [];
        for (const el of document.querySelectorAll('.plate .mat, .pal-opt, .btn')) { const c = rgb(getComputedStyle(el).borderTopColor), w = parseFloat(getComputedStyle(el).borderTopWidth); if (w > 0 && (c[3] ?? 1) > 0) out.push({ what: el.className, r: cr(c, bgOf(el.parentElement)) }); }
        const tab = document.querySelector('.tabs a[aria-selected="true"]'); if (tab) out.push({ what: 'current tab line', r: cr(rgb(getComputedStyle(tab, '::before').backgroundColor), bgOf(tab)) });
        return out;
      });
      const weak = lines.filter(x => x.r < 3);
      ok(lines.length && !weak.length, `${palette} ${scheme} ${hash}: ${lines.length} outlines reach 3:1${weak.length ? ' ' + JSON.stringify(weak.slice(0, 3)) : ''}`);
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
          if (!r.width || !r.height || cs.visibility === 'hidden' || el.closest('[hidden]') || r.left < -100) continue;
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
    const long = JSON.parse(sample); const pc = long.cards.find(c => c.image && c.type !== 'quiz');
    for (const c of long.cards) if (c?.image && c.type !== 'quiz') { c.body[c.lang] = 'A long museum text. '.repeat(22); c.image.title += ' (Sudden Shower over Shin-Ōhashi Bridge and Atake), from the series One Hundred Famous Views of Edo'; c.image.author += ' (Japanese, 1797–1858)'; }   // every picture card: long text and a long credit
    await ctx.route('**/data/feed/latest.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(long) }));
    await ctx.route(u => !u.hostname.includes('localhost'), (r, req) => req.resourceType() === 'image' ? r.fulfill({ status: 200, contentType: 'image/jpeg', body: readFileSync('pipeline/fixtures/wide.jpg') }) : r.abort());   // wide pictures with long text: the hardest case
    await p.goto(BASE);
    await p.waitForSelector('.news li');
    await p.evaluate(async () => { for (const i of document.querySelectorAll('.cover img, .thumb')) if (!i.complete) await new Promise(r => { i.onload = i.onerror = r; }); });
    const news = await p.evaluate(() => { const c = document.querySelector('.cover'), w = document.querySelector('.cover .work img'); const r = w?.getBoundingClientRect(); return { cover: !!w, full: c ? c.getBoundingClientRect().width >= innerWidth - 1 : false, whole: w ? Math.abs(r.width / r.height - w.naturalWidth / w.naturalHeight) < 0.03 : false, big: r ? r.width >= innerWidth * 0.8 || r.height >= innerHeight * 0.45 : false, thumbs: document.querySelectorAll('.news .thumb').length, fits: [...document.querySelectorAll('.thumb, .plate .mat img, .cover .work img')].map(i => getComputedStyle(i).objectFit) }; });
    const sampleNews = JSON.parse(sample).news.filter(n => n.image);
    ok(news.cover && news.full && news.whole && news.big && news.thumbs === sampleNews.length - 1, `最新消息 opens with a full-width cover: the work shown whole and large (${JSON.stringify(news).slice(0, 120)}), ${news.thumbs} thumbnails for the other news with pictures`);
    ok(news.fits.every(f => f === 'contain'), `pictures of works are never cropped or stretched (object-fit: ${[...new Set(news.fits)].join(', ')})`);
    await p.click('#tab-play'); await p.waitForSelector('.plate');
    await p.evaluate(async () => { for (const i of document.querySelectorAll('.plate img')) { i.loading = 'eager'; if (!i.complete) await new Promise(r => { i.onload = i.onerror = r; }); } });
    const plates = await p.evaluate(() => [...document.querySelectorAll('.plate')].map(a => { const img = a.querySelector('.mat img'); const r = a.getBoundingClientRect(); return { img: !!img, share: img ? img.getBoundingClientRect().height / r.height : 0, wide: img ? img.getBoundingClientRect().width / a.querySelector('.mat').getBoundingClientRect().width : 0 }; }));
    ok(plates[0]?.img, 'a round opens with a picture card');
    const count = () => p.evaluate(() => document.querySelectorAll('.plate .more:not([hidden])').length);
    const before = await count();
    await p.goto(BASE + '#/'); await p.setViewportSize({ width: 740, height: 360 }); await p.waitForTimeout(300); await p.setViewportSize({ width: 360, height: 740 }); await p.waitForTimeout(300);
    await p.goto(BASE + '#/play'); await p.waitForTimeout(300);
    ok(before > 0 && await count() === before, `讀全文 survives turning the phone while on 最新消息 (${before} → ${await count()})`);
    const more = await p.evaluate(() => { const a = [...document.querySelectorAll('.plate')].find(x => x.querySelector('.more:not([hidden])')); if (!a) return null; const t = a.querySelector('.text.clamp'), h = t.clientHeight; a.querySelector('.more').click(); return { h, after: t.clientHeight }; });
    const low = plates.filter(x => x.img && (x.share < 0.5 || x.wide < 0.9));
    ok(plates.some(x => x.img) && !low.length, `on every picture card the picture is at least half the card's height and fills its width (lowest ${Math.min(...plates.filter(x => x.img).map(x => x.share)).toFixed(2)})`);
    const rounds = [];
    for (let i = 0; i < 4; i++) { await p.locator('#again').scrollIntoViewIfNeeded(); await p.click('#again'); await p.waitForTimeout(150); rounds.push(await p.locator('.round').last().locator('article').count()); }
    ok(rounds.every(n => n > 0), `再來一輪 never gives an empty round, even when the day's cards run out (${rounds.join(', ')})`);
    ok(/今天都看過了/.test(await p.locator('.round').last().locator('.stop').innerText()), 'a round that repeats today\'s cards says so');
    // Reopening lands in the same round, even when the same card is in two rounds.
    const target = p.locator('.round').last().locator('article').nth(3);
    await target.scrollIntoViewIfNeeded(); await target.evaluate(a => a.scrollIntoView({ block: 'start' })); await p.waitForTimeout(500);
    const want = await target.evaluate(a => [a.closest('.round').dataset.round, a.dataset.id]);
    await p.reload(); await p.waitForSelector('.plate'); await p.waitForTimeout(600);
    const got = await p.evaluate(() => { const a = [...document.querySelectorAll('.plate')].find(x => { const r = x.getBoundingClientRect(); return r.bottom > 70; }); return [a.closest('.round').dataset.round, a.dataset.id]; });
    ok(got.join() === want.join(), `reopening 遊戲 after several rounds lands on the same round and card (${want} → ${got})`);
    // The same when the pictures arrive late (a slow phone), at several depths: the card must not be pushed away.
    const slow = readFileSync('pipeline/fixtures/wide.jpg');
    await p.route(u => !u.hostname.includes('localhost'), async (r, req) => { if (req.resourceType() !== 'image') return r.abort(); await new Promise(z => setTimeout(z, 300 + (req.url().length % 7) * 100)); r.fulfill({ status: 200, contentType: 'image/jpeg', body: slow }); });
    const topCard = () => p.evaluate(() => { const a = [...document.querySelectorAll(".plate")].find(x => x.getBoundingClientRect().bottom > 150);   /* the card the app saves: the one across the band under the header */ return a.closest('.round').dataset.round + ':' + a.dataset.id; });
    const jumps = [];
    for (const y of [9000, 7000, 12000, 3000]) {
      await p.evaluate(y => scrollTo(0, y), y); await p.waitForTimeout(1200);
      const w = await topCard(); await p.reload(); await p.waitForSelector('.plate'); await p.waitForTimeout(3200);
      const g = await topCard(); if (g !== w) jumps.push(`${y}: ${w} → ${g}`);
    }
    ok(!jumps.length, `…and when the pictures load late, at 3000–12000 px (${jumps.join('; ') || 'all kept'})`);
    await p.unroute(u => true).catch(() => {});
    ok(more && more.after > more.h * 1.5, `long text under a picture shows its first lines and 讀全文 opens the rest (${more ? more.h + ' → ' + more.after + ' px' : 'no long card'})`);
    // Every link is really tappable over 44 px: scan it with elementFromPoint, so a neighbour drawn on top counts against it.
    for (const tab of ['#/', '#/play']) {
      await p.goto(BASE + tab); await p.waitForSelector(tab === '#/' ? '.news li' : '.plate'); await p.waitForTimeout(300);
      const thin = await p.evaluate(async () => { const out = []; for (const a of document.querySelectorAll('main a')) { a.scrollIntoView({ block: 'center' }); await new Promise(r => requestAnimationFrame(r)); const b = a.getBoundingClientRect(); if (!b.height) continue; let hit = 0; for (let y = Math.floor(b.top); y < b.bottom; y++) { const e = document.elementFromPoint(b.left + Math.min(b.width / 2, 20), y); if (e && a.contains(e)) hit++; } if (hit < 44) out.push(a.textContent.trim().slice(0, 18) + ':' + hit); } return out; });
      ok(!thin.length, `${tab}: every link is tappable over at least 44 px${thin.length ? ' ' + JSON.stringify(thin.slice(0, 4)) : ''}`);
    }
    await p.goto(BASE + '#/play'); await p.waitForSelector('.plate');
    // Palette: change at once, kept on reload.
    await p.click('#pal-btn'); await p.waitForSelector('.pal-opt');
    ok(await p.locator('.pal-opt').count() === 5 && await p.locator('.pal-opt[aria-pressed="true"] .tick').evaluate(e => getComputedStyle(e, '::after').content.includes('使用中')), 'the picker lists 5 palettes and marks the current one with the word 使用中');
    const ms = await p.evaluate(() => new Promise(res => { const b = document.querySelector('[data-pal="indigo"]'), t0 = performance.now(); b.click(); requestAnimationFrame(() => res({ t: performance.now() - t0, bg: getComputedStyle(document.body).backgroundColor })); }));
    ok(ms.t < 100 && ms.bg === 'rgb(8, 19, 48)', `choosing 深靛與杏黃 repaints the page in ${Math.round(ms.t)} ms (${ms.bg})`);
    await p.reload(); await p.waitForSelector('.plate');
    ok(await p.evaluate(() => getComputedStyle(document.body).backgroundColor) === 'rgb(8, 19, 48)', 'the chosen palette is still there after reopening');
    await p.waitForTimeout(300);
    const theme = await p.evaluate(() => [...document.querySelectorAll('meta[name="theme-color"]')].map(m => m.media + '=' + m.content).join(' '));
    ok(theme.includes(`light)=${PAL.indigo.day.bg}`) && theme.includes(`dark)=${PAL.indigo.night.bg}`), `the phone's top bar takes the chosen palette, day and night (${theme})`);
    await ctx.close();
  }
  {
    // The cover's text stays readable over a white photo, in every palette: measure real pixels behind each line.
    for (const palette of PALETTES) {
    const [ctx, p] = await page({ colorScheme: 'dark', palette });
    await ctx.route(u => !u.hostname.includes('localhost'), (r, req) => req.resourceType() === 'image' ? r.fulfill({ status: 200, contentType: 'image/png', body: readFileSync('pipeline/fixtures/white.png') }) : r.abort());
    await p.goto(BASE); await p.waitForSelector('.cover img'); await p.waitForTimeout(400);
    const boxes = await p.evaluate(() => [...document.querySelectorAll('.cover .txt *')].filter(e => e.childNodes.length && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())).map(e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y + scrollY, w: r.width, h: r.height, color: getComputedStyle(e).color, t: e.textContent.trim().slice(0, 12) }; }));
    await p.addStyleTag({ content: '.cover .txt * { color: transparent !important; border-color: transparent !important; } .tabs, .top { visibility: hidden !important; }' });   // the fixed bars would sit over the lower lines
    const shot = (await p.screenshot({ fullPage: true })).toString('base64');
    const worst = await p.evaluate(async ({ shot, boxes }) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + shot; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const lum = ([r, gg, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(gg) + 0.0722 * f(b); };
      let min = 99, at = '';
      for (const b of boxes) { if (b.w < 1) continue; const d = g.getImageData(b.x, b.y, b.w, b.h).data; let L = 0; for (let i = 0; i < d.length; i += 4) L = Math.max(L, lum([d[i], d[i + 1], d[i + 2]])); const fg = lum(b.color.match(/[\d.]+/g).map(Number)); const r = (Math.max(fg, L) + 0.05) / (Math.min(fg, L) + 0.05); if (r < min) { min = r; at = b.t; } }
      return { min: Math.round(min * 100) / 100, at };
    }, { shot, boxes });
    ok(worst.min >= 4.5, `${palette}: cover text over a white photo: lowest contrast ${worst.min} (${worst.at})`);
    await ctx.close();
    }
  }
  {
    // 最新消息 also reopens where you were reading.
    const [ctx, p] = await page();
    await p.goto(BASE); await p.waitForSelector('.news li');
    await p.evaluate(() => scrollTo(0, 600)); await p.waitForTimeout(500);
    const before = await p.evaluate(() => { const e = [...document.querySelectorAll('#panel-news [data-id]')].find(x => x.getBoundingClientRect().bottom > 60); return [e.dataset.id, Math.round(e.getBoundingClientRect().top)]; });
    await p.reload(); await p.waitForSelector('.news li'); await p.waitForTimeout(800);
    const after = await p.evaluate(id => Math.round(document.querySelector(`[data-id="${id}"]`).getBoundingClientRect().top), before[0]);
    ok(Math.abs(after - before[1]) < 30, `最新消息 reopens at the same story (${before[0]} at ${before[1]} px → ${after} px)`);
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
    for (const n of f.news) if (n?.image) { n.image.title = evil; n.image.author = evil; n.image.license = evil; }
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
