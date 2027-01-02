// Fetches an article page and returns its text (only as material: cards never copy more than a short phrase).
const safe = s => String(s).replace(/[\r\n]+/g, ' ').replace(/::/g, ': :');
// Article text: the page's paragraphs (only as material; the card never copies more than a short phrase).
export async function articleText(url) {
  try {
    const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; sidereal-feed/1.0)' }, signal: AbortSignal.timeout(20_000), redirect: 'follow' });
    if (!r.ok) { console.log(`  page ${safe(url).slice(0, 80)}: HTTP ${r.status}`); return ''; }
    const raw = (await r.text()).slice(0, 1_500_000);
    const clean = t => t.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#8217;|&rsquo;/g, '’').replace(/&#8220;|&#8221;|&[lr]dquo;|&quot;/g, '"').replace(/&#\d+;|&\w+;/g, ' ').replace(/\s+/g, ' ').trim();
    // 1. The article body that many sites put in JSON-LD.
    for (const m of raw.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
      try { const find = o => !o || typeof o !== 'object' ? '' : (typeof o.articleBody === 'string' && o.articleBody) || Object.values(o).map(find).find(Boolean) || ''; const b = find(JSON.parse(m[1])); if (b.length > 300) return clean(b).slice(0, 5000); } catch {}
    }
    // 2. Paragraphs inside <article> (or the whole page), without navigation, newsletter and cookie text.
    const html = (raw.match(/<article[\s\S]*?<\/article>/i)?.[0] ?? raw).replace(/<(script|style|nav|footer|header|aside|form|figure)[\s\S]*?<\/\1>/gi, ' ');
    const junk = /newsletter|subscribe|sign up|sign-up|cookie|advertis|privacy|terms of|all rights reserved|©|follow us|share this|related:|read more|get the|in your inbox|log ?in|メルマガ|会員登録|広告|สมัครสมาชิก|คุกกี้/i;
    const paras = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)].map(m => clean(m[1])).filter(p => p.length > 40 && !junk.test(p));
    return paras.join('\n').slice(0, 5000);
  } catch (e) { console.log(`  page ${safe(url).slice(0, 80)}: ${safe(e.message)}`); return ''; }
}

