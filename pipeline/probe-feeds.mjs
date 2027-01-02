// Fetches candidate feeds once and prints what each one gives (status, items, full text, newest date, sample titles).
import { readFileSync } from 'node:fs';
const { urls } = JSON.parse(readFileSync(process.argv[2] ?? 'config/candidate-feeds.json', 'utf8'));
const strip = s => String(s).replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ').trim();
for (const u of urls) {
  try {
    const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; sidereal-feed/1.0)', accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' }, signal: AbortSignal.timeout(20000), redirect: 'follow' });
    const t = await r.text();
    const items = t.split(/<item[\s>]|<entry[\s>]/).slice(1);
    const enc = items.map(x => strip((x.match(/<content:encoded>([\s\S]*?)<\/content:encoded>/) ?? x.match(/<content[^>]*>([\s\S]*?)<\/content>/) ?? [])[1] ?? '').length);
    const desc = items.map(x => strip((x.match(/<description>([\s\S]*?)<\/description>/) ?? x.match(/<summary[^>]*>([\s\S]*?)<\/summary>/) ?? [])[1] ?? '').length);
    const dates = items.map(x => (x.match(/<(?:pubDate|dc:date|updated|published)>([^<]+)</) ?? [])[1]).filter(Boolean).map(d => new Date(d)).filter(d => !isNaN(d)).sort((a, b) => b - a);
    const titles = items.slice(0, 4).map(x => strip((x.match(/<title[^>]*>([\s\S]*?)<\/title>/) ?? [])[1] ?? '').slice(0, 50));
    const med = a => (a.length ? a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)] : 0);
    console.log(`${r.status} ${u}\n   final=${r.url} items=${items.length} fullTextMedian=${med(enc)} summaryMedian=${med(desc)} newest=${dates[0]?.toISOString().slice(0, 10) ?? '-'} perWeek=${dates.filter(d => Date.now() - d < 7 * 864e5).length}\n   ${titles.join(' | ')}`);
  } catch (e) { console.log(`ERR ${u} ${e.message}`); }
}
