// Finds an open-licence picture on Wikimedia Commons for a word card (step 7).
// Only CC0, public domain, CC BY and CC BY-SA files; anything else (NC, ND, GFDL only, "fair use") is skipped.
const API = 'https://commons.wikimedia.org/w/api.php';
const UA = 'Mozilla/5.0 (compatible; SiderealFeed/1.0; +https://grandie0130.github.io/shootingstars/)';

const strip = s => String(s ?? '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ').trim();

export function licenceOf(meta) {
  const name = strip(meta?.LicenseShortName?.value).toLowerCase();
  const url = String(meta?.LicenseUrl?.value ?? '').toLowerCase();
  if (/\bnc\b|non-?commercial|\bnd\b|no-?deriv/.test(`${name} ${url}`)) return null;
  if (/^cc0|publicdomain\/zero/.test(name) || url.includes('publicdomain/zero')) return 'cc0';
  if (/public domain|^pd\b|^pd-/.test(name) || url.includes('publicdomain/mark')) return 'public-domain';
  if (/^cc[ -]by[ -]sa\b/.test(name) || url.includes('/by-sa/')) return 'cc-by-sa';
  if (/^cc[ -]by\b/.test(name) || url.includes('/by/')) return 'cc-by';
  return null;
}

// query: a short English noun phrase for something you can see ("window", "temple roof").
export async function findImage(query, { timeout = 20000 } = {}) {
  const params = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', generator: 'search', gsrnamespace: '6', gsrlimit: '12',
    gsrsearch: `${query} filetype:bitmap`, prop: 'imageinfo', iiprop: 'url|extmetadata|mime|size', iiurlwidth: '640',
  });
  let j;
  for (let attempt = 0; attempt < 4; attempt++) {   // Commons search answers "too busy" at times; wait and ask again
    const r = await fetch(`${API}?${params}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(timeout) });
    if (!r.ok) throw new Error(`Commons HTTP ${r.status}`);
    j = await r.json();
    if (!j.error) break;
    if (attempt === 3) throw new Error(`Commons: ${j.error.code}`);
    await new Promise(res => setTimeout(res, 3000 * (attempt + 1)));
  }
  const pages = (j.query?.pages ?? []).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const words = query.toLowerCase().split(/\s+/).filter(w => w.length > 2);
  for (const p of pages) {
    const ii = p.imageinfo?.[0]; if (!ii) continue;
    if (!/^image\/(jpeg|png|webp)$/.test(ii.mime ?? '') || (ii.width ?? 0) < 400) continue;
    const license = licenceOf(ii.extmetadata); if (!license) continue;
    const title = strip(p.title).replace(/^File:/, '').replace(/\.[a-z0-9]+$/i, '');
    // The file name must mention the thing, so the picture shows the word and not something near it.
    if (words.length && !words.some(w => title.toLowerCase().includes(w.replace(/s$/, '')))) continue;
    const author = strip(ii.extmetadata?.Artist?.value).slice(0, 120) || 'Unknown';
    const url = ii.thumburl ?? ii.url;
    if (!/^https:\/\//.test(url) || !/^https:\/\//.test(ii.descriptionurl ?? '')) continue;
    return { url, title: title.slice(0, 160), author, source: ii.descriptionurl, license };
  }
  return null;
}
