// SIDEREAL app shell (step 10): two tabs, the day's feed, install support. Later steps fill the tabs in.
const FEED = 'data/feed/latest.json';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const safeUrl = u => (/^https:\/\//.test(String(u ?? '')) ? String(u) : '');
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const LANG_NAME = { en: 'English', ja: '日本語', th: 'ไทย', fa: 'فارسی' };

const LICENCE = { cc0: 'CC0', 'public-domain': '公有領域', 'cc-by': 'CC BY', 'cc-by-sa': 'CC BY-SA' };

let feed = null;

async function loadFeed() {
  const r = await fetch(FEED, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

function timeLabel(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
}

function renderNews() {
  const el = $('panel-news');
  if (!feed) return;
  if (!feed.news?.length) { el.innerHTML = '<p class="state">今天還沒有新消息。</p>'; return; }
  el.innerHTML = `<ul class="news">${feed.news.map(n => `
    <li>
      <h2>${esc(n.title?.zh)}</h2>
      <p>${esc(n.summary?.zh)}</p>
      <div class="meta"><span>${esc(timeLabel(n.published))}</span><span>${esc(LANG_NAME[n.lang] ?? '')}</span>${safeUrl(n.source?.url) ? `<a href="${esc(safeUrl(n.source.url))}" target="_blank" rel="noopener noreferrer">原文：${esc(n.source.name)}</a>` : ''}</div>
    </li>`).join('')}</ul>`;
}

function cardHtml(c) {
  const text = c.body?.[c.lang] ?? '';
  const img = c.image && safeUrl(c.image.url) ? `<img src="${esc(safeUrl(c.image.url))}" alt="${esc(c.image.title)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : '';
  return `<article class="card" lang="${esc(c.lang)}">${img}<div class="in">
    <p class="text"${c.dir === 'rtl' ? ' dir="rtl"' : ''}>${esc(text)}</p>
    ${img ? `<p class="credit">圖：<span lang="en">${esc(c.image.title)}</span> · <span lang="en">${esc(c.image.author)}</span> · ${safeUrl(c.image.source) ? `<a href="${esc(safeUrl(c.image.source))}" target="_blank" rel="noopener noreferrer">來源 ${esc(host(c.image.source))}</a> · ` : ''}${esc(LICENCE[c.image.license] ?? c.image.license)}</p>` : ''}
    <div class="meta"><span>${esc(LANG_NAME[c.lang] ?? '')}</span>${safeUrl(c.source?.url) ? `<a href="${esc(safeUrl(c.source.url))}" target="_blank" rel="noopener noreferrer">${esc(c.source.name)}</a>` : ''}</div>
  </div></article>`;
}

function renderPlay() {
  const el = $('panel-play');
  if (!feed) return;
  el.innerHTML = feed.cards?.length ? feed.cards.map(cardHtml).join('') : '<p class="state">今天的卡片還在準備中。</p>';
}

function route() {
  const play = location.hash.startsWith('#/play');
  $('panel-news').hidden = play; $('panel-play').hidden = !play;
  $('tab-news').setAttribute('aria-selected', String(!play));
  $('tab-play').setAttribute('aria-selected', String(play));
  (play ? renderPlay : renderNews)();
}

async function start() {
  route();
  window.addEventListener('hashchange', route);
  $('panel-news').innerHTML = $('panel-play').innerHTML = '<p class="state">載入中…</p>';
  try { feed = await loadFeed(); }
  catch { const m = '<p class="state">今天的內容暫時拿不到，請稍後再試。</p>'; $('panel-news').innerHTML = $('panel-play').innerHTML = m; return; }
  route();
}
start();

if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
