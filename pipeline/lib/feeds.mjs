// Fetches and normalises items from RSS 2.0, RSS 1.0 (RDF), Atom, NASA APOD and NOAA Kp.
import { XMLParser } from 'fast-xml-parser';

// Standard crawler form ("Mozilla/5.0 (compatible; name; +url)"): some sites (sorae) refuse agents without it.
const UA = 'Mozilla/5.0 (compatible; SiderealFeed/1.0; +https://grandie0130.github.io/shootingstars/)';
const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', textNodeName: '#text', cdataPropName: false, processEntities: { enabled: true, maxTotalExpansions: 20000 }, htmlEntities: true });

const MAX_BYTES = 10 * 1024 * 1024;

// Feeds are asked for as feeds (sorae answered the probe with this Accept and refused '*/*' some runs).
const ACCEPT = 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.9, application/json;q=0.8, */*;q=0.5';

export async function get(url, opts = {}) {
  try { return await getOnce(url, opts); }
  catch (e) {
    // One more try after a pause for refusals that are often temporary (rate limits, busy servers).
    if (!/HTTP (403|429|5\d\d)/.test(e.message)) throw e;
    await new Promise(r => setTimeout(r, 5000));
    return getOnce(url, opts);
  }
}

async function getOnce(url, { timeout = 25000, as = 'text' } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: ACCEPT }, signal: ctrl.signal, redirect: 'follow' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    if (Number(res.headers.get('content-length')) > MAX_BYTES) throw new Error('response too large');
    const reader = res.body.getReader(); const chunks = []; let size = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > MAX_BYTES) { await reader.cancel(); throw new Error('response too large'); } chunks.push(value); }
    const body = Buffer.concat(chunks).toString('utf8');
    return as === 'json' ? JSON.parse(body) : body;
  } finally {
    clearTimeout(timer);
  }
}

const arr = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);
const text = (x) => {
  if (x == null) return '';
  if (typeof x === 'string' || typeof x === 'number') return String(x);
  if (Array.isArray(x)) return text(x[0]);
  return text(x['#text'] ?? '');
};
export function stripHtml(html) {
  return String(html || '').slice(0, 20000)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&#8217;/g, '’').replace(/&#8230;|\[&#8230;\]|\[…\]/g, '…')
    .replace(/The post .* appeared first on .*$/s, '')
    .replace(/\s+/g, ' ')
    .trim();
}
const firstImg = (html) => (String(html || '').match(/<img[^>]+src=["']([^"']+)["']/i) || [])[1] || null;
const isImg = (u) => /\.(jpe?g|png|webp|gif)(\?|$)/i.test(u || '');

function pickImage(it) {
  for (const e of arr(it.enclosure)) if (e['@url'] && (/image/.test(e['@type'] || '') || isImg(e['@url']))) return e['@url'];
  for (const m of arr(it['media:content'])) if (m['@url'] && (m['@medium'] === 'image' || /image/.test(m['@type'] || '') || isImg(m['@url']))) return m['@url'];
  for (const m of arr(it['media:group'])) { const c = arr(m['media:content'])[0]; if (c && c['@url']) return c['@url']; }
  const th = arr(it['media:thumbnail'])[0]; if (th && th['@url']) return th['@url'];
  return firstImg(text(it['content:encoded'])) || firstImg(text(it.content)) || firstImg(text(it.description)) || null;
}

function atomLink(entry) {
  const links = arr(entry.link);
  const alt = links.find((l) => !l['@rel'] || l['@rel'] === 'alternate') || links[0];
  return alt ? alt['@href'] || text(alt) : '';
}

export function parseFeed(xml) {
  const doc = parser.parse(xml);
  const cap = (list) => list.slice(0, 100);
  if (doc.rss) {
    return cap(arr(doc.rss.channel?.item)).map((it) => ({
      title: stripHtml(text(it.title)),
      url: text(it.link) || text(it.guid),
      text: stripHtml(text(it.description) || text(it['content:encoded'])),
      full: stripHtml(text(it['content:encoded']) || ''),
      published: text(it.pubDate) || text(it['dc:date']),
      image: pickImage(it),
      categories: arr(it.category).map((c) => text(c).trim()).filter(Boolean),
    }));
  }
  if (doc['rdf:RDF']) {
    return cap(arr(doc['rdf:RDF'].item)).map((it) => ({
      title: stripHtml(text(it.title)),
      url: text(it.link) || it['@rdf:about'],
      text: stripHtml(text(it.description)),
      published: text(it['dc:date']),
      image: pickImage(it),
      categories: arr(it['dc:subject']).map((c) => text(c).trim()).filter(Boolean),
    }));
  }
  if (doc.feed) {
    return cap(arr(doc.feed.entry)).map((e) => ({
      title: stripHtml(text(e.title)),
      url: atomLink(e),
      text: stripHtml(text(e.summary) || text(e.content)),
      published: text(e.published) || text(e.updated),
      image: pickImage(e),
      categories: arr(e.category).map((c) => c['@term'] || text(c)).filter(Boolean),
    }));
  }
  return [];
}

async function fetchApod(source) {
  const key = process.env.NASA_API_KEY || 'DEMO_KEY';
  const d = await get(`https://api.nasa.gov/planetary/apod?api_key=${encodeURIComponent(key)}&thumbs=true`, { as: 'json', timeout: 30000 });
  const [y, m, dd] = d.date.split('-');
  const image = d.media_type === 'image' ? d.url : d.thumbnail_url || null;
  return [{
    title: d.title,
    url: `https://apod.nasa.gov/apod/ap${y.slice(2)}${m}${dd}.html`,
    text: d.explanation,
    published: d.date + 'T12:00:00Z',
    image,
    // APOD images that carry a copyright line are not public domain: link only, never show.
    imageAllowed: !d.copyright,
    credit: d.copyright ? d.copyright.trim() : 'NASA APOD',
  }];
}

export async function fetchKp(source) {
  const rows = await get(source.url, { as: 'json' });
  const last = rows[rows.length - 1];
  const raw = Array.isArray(last) ? last[1] : last?.Kp;
  const kp = raw === null || raw === undefined || raw === '' ? NaN : Number(raw);
  if (!Number.isFinite(kp) || kp < 0 || kp > 9) throw new Error('Kp value missing or out of range');
  return { kp, time: Array.isArray(last) ? last[0] : last.time_tag, source: source.home };
}

/** Returns normalised candidate items for one source. Never throws: errors come back in `error`. */
export async function fetchSource(source, { maxAgeDays = 4, perSource = 8 } = {}) {
  try {
    let items;
    if (source.type === 'apod') items = await fetchApod(source);
    else items = parseFeed(await get(source.url));
    const cutoff = Date.now() - maxAgeDays * 864e5;
    items = items
      .filter((it) => it.title && /^https:\/\//.test(it.url || '') && Number.isFinite(Date.parse(it.published)))
      .map((it) => ({ ...it, ts: Date.parse(it.published) }))
      .filter((it) => it.ts >= cutoff)
      .sort((a, b) => b.ts - a.ts)
      .slice(0, perSource)
      .map((it) => ({
        sourceId: source.id,
        source: source.name,
        lang: source.lang,
        home: source.home,
        title: it.title,
        url: it.url.trim(),
        text: (it.text || '').slice(0, 900),
        published: new Date(it.ts).toISOString(),
        categories: it.categories ?? [],
        image: source.images === 'show' && it.imageAllowed !== false ? it.image || null : null,
        imageCredit: source.images === 'show' ? it.credit || source.credit || source.name : null,
        mayShowImage: source.images === 'show' && it.imageAllowed !== false,
      }));
    return { items };
  } catch (err) {
    return { items: [], error: String(err.message || err) };
  }
}

/** Looks up og:image on an article page, used only for sources whose images may be shown. */
export async function findOgImage(url) {
  try {
    const html = await get(url, { timeout: 15000 });
    const m = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
    return m ? new URL(m[1], url).href : null;
  } catch {
    return null;
  }
}

// The site shows every picture through the wsrv.nl resizer (see site/app.js).
// Some sources link full-resolution originals that it cannot process (one NASA
// cover was a 93 MB, 34,188 px JPEG), so check each picture the same way the
// browser will load it, and fall back to a smaller size listed in the article's
// srcset. Returns a URL that works, or null when none does.
export const resized = (url, w) => `https://wsrv.nl/?url=${encodeURIComponent(url)}&w=${w}&we&q=78&output=webp`;

async function resizes(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45000);
  try {
    const res = await fetch(resized(url, 64), { headers: { 'User-Agent': UA }, signal: ctrl.signal });
    return res.ok && (res.headers.get('content-type') || '').startsWith('image/');
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function usableImage(imageUrl, pageUrl) {
  if (!imageUrl) return null;
  if (await resizes(imageUrl)) return imageUrl;
  let candidates = [];
  try {
    const html = await get(pageUrl, { timeout: 15000 });
    const base = imageUrl.split('?')[0];
    for (const set of html.match(/srcset=["'][^"']+["']/gi) || []) {
      for (const part of set.slice(8, -1).split(',')) {
        const [u, w] = part.trim().split(/\s+/);
        const abs = new URL(u.replace(/&amp;/g, '&'), pageUrl).href;
        const width = parseInt(w, 10);
        if (abs.split('?')[0] === base && width && width <= 2400) candidates.push({ abs, width });
      }
    }
  } catch { /* page unavailable */ }
  candidates = [...new Map(candidates.map((c) => [c.abs, c])).values()].sort((a, b) => b.width - a.width);
  for (const c of candidates.slice(0, 3)) if (await resizes(c.abs)) return c.abs;
  return null;
}
