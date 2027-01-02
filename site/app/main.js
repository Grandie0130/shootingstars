// SIDEREAL app shell (step 10): two tabs, the day's feed, install support. Later steps fill the tabs in.
import { nextRound } from './lib/schedule.mjs';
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
  if (!feed.news?.length) { el.innerHTML = '<p class="state">目前沒有新消息，晚點再來看看。</p>'; return; }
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

// ---- 遊戲 tab (step 11): rounds picked by the diversity schedule, a stop card after each round ----
const TOPIC_NAME = { art: '美術', interior: '室內', graphic: '平面設計', photo: '攝影', architecture: '建築', film: '電影', sky: '星空' };
const KEY = 'sidereal.play';
const store = {
  get() { try { return JSON.parse(localStorage.getItem(KEY)) ?? null; } catch { return null; } },
  set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private mode: position is not kept */ } },
};
let settings = null, play = null, byId = new Map(), rendered = false;

async function loadSettings() {
  const base = await fetch('app/schedule.json').then(r => (r.ok ? r.json() : {})).catch(() => ({}));
  let mine = {}; try { mine = JSON.parse(localStorage.getItem('sidereal.settings')) ?? {}; } catch { /* keep defaults */ }
  return { ...base, ...mine };   // the owner's own settings (step 31) win; cleanSettings in the schedule checks every value
}

function daySeed(date, n) { let h = 2166136261; for (const ch of `${date}#${n}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }

function newRound() {
  const pool = feed.cards.map(c => ({ id: c.id, lang: c.lang, topic: c.topic, region: c.region, obituary: !!c.obituary, museum: c.type === 'art', title: c.image?.title }));
  const ids = nextRound(pool, settings, { rounds: play.rounds }, {}, daySeed(feed.date, play.rounds.length)).map(c => c.id);
  play.rounds.push(ids);
  play.rounds = play.rounds.slice(-12);   // enough history for "not again soon"; keeps storage small
  store.set(play);
  return ids;
}

function stopHtml(ids, last) {
  const cards = ids.map(id => byId.get(id)).filter(Boolean);
  const count = (key, names) => { const m = cards.reduce((m, c) => (m[c[key]] = (m[c[key]] ?? 0) + 1, m), {}); const order = Object.keys(names); return Object.entries(m).sort(([a, x], [b, y]) => y - x || order.indexOf(a) - order.indexOf(b)).map(([k, n]) => `<bdi>${esc(names[k] ?? k)}</bdi> ${n}`).join('、'); };   // bdi: Persian names keep their own direction
  return `<section class="stop" aria-label="這一輪看完了">
    <h2>這一輪看完了</h2>
    <p>${cards.length} 張卡。語言：${count('lang', LANG_NAME)}。題材：${count('topic', TOPIC_NAME)}。</p>
    ${last ? '<div class="stop-actions"><button type="button" class="btn" id="again">再來一輪</button><a class="btn ghost" href="#/">看最新消息</a></div>' : ''}
  </section>`;
}

function roundHtml(ids, n, last) {
  return `<div class="round" data-round="${n}">${ids.map(id => byId.get(id)).filter(Boolean).map(c => cardHtml(c).replace('<article ', `<article data-id="${esc(c.id)}" `)).join('')}${stopHtml(ids, last)}</div>`;
}

function renderPlay() {
  const el = $('panel-play');
  if (!feed || !settings) return;
  if (!feed.cards?.length) { el.innerHTML = '<p class="state">今天的卡片還在準備中。</p>'; return; }
  if (rendered) return;   // keep the stream (and where you were) when switching tabs
  byId = new Map(feed.cards.map(c => [c.id, c]));
  const saved = store.get();
  play = saved && saved.date === feed.date && Array.isArray(saved.rounds) ? saved : { date: feed.date, rounds: [], at: null };
  play.rounds = play.rounds.filter(r => Array.isArray(r) && r.some(id => byId.has(id)));
  if (!play.rounds.length) newRound();
  const shown = play.rounds.slice(-3);   // the last three rounds are enough to scroll back through
  el.innerHTML = shown.map((ids, i) => roundHtml(ids, play.rounds.length - shown.length + i, i === shown.length - 1)).join('');
  rendered = true;
  watchPosition();
  const at = play.at && el.querySelector(`[data-id="${CSS.escape(play.at)}"]`);
  if (at) requestAnimationFrame(() => at.scrollIntoView({ block: 'start' }));
}

// Remember the card at the top of the screen, so coming back opens at the same card.
let observer = null;
function watchPosition() {
  observer?.disconnect();
  observer = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting && e.target.dataset.id) { play.at = e.target.dataset.id; store.set(play); }
  }, { rootMargin: '-30% 0px -60% 0px' });
  $('panel-play').querySelectorAll('article[data-id]').forEach(a => observer.observe(a));
}

document.addEventListener('click', e => {
  if (e.target.id !== 'again') return;
  e.target.closest('.stop-actions')?.remove();
  const ids = newRound();
  const wrap = document.createElement('div');
  wrap.innerHTML = roundHtml(ids, play.rounds.length - 1, true);
  const round = wrap.firstElementChild;
  $('panel-play').append(round);
  const rounds = $('panel-play').querySelectorAll('.round');
  if (rounds.length > 3) rounds[0].remove();   // the page never grows without end
  watchPosition();
  round.querySelector('article')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
});

// Each tab keeps its own scroll position.
const scrollAt = { news: 0, play: null };
function route() {
  const isPlay = location.hash.startsWith('#/play');
  const leaving = $('panel-news').hidden ? 'play' : 'news';
  if ((leaving === 'play') !== isPlay) scrollAt[leaving] = window.scrollY;
  $('panel-news').hidden = isPlay; $('panel-play').hidden = !isPlay;
  $('tab-news').setAttribute('aria-selected', String(!isPlay));
  $('tab-play').setAttribute('aria-selected', String(isPlay));
  if (isPlay) { const first = !rendered; renderPlay(); if (!first && scrollAt.play !== null) window.scrollTo(0, scrollAt.play); }
  else { renderNews(); window.scrollTo(0, scrollAt.news); }
}

async function start() {
  route();
  window.addEventListener('hashchange', route);
  $('panel-news').innerHTML = $('panel-play').innerHTML = '<p class="state">載入中…</p>';
  try { [feed, settings] = await Promise.all([loadFeed(), loadSettings()]); }
  catch { const m = '<p class="state">今天的內容暫時拿不到，請稍後再試。</p>'; $('panel-news').innerHTML = $('panel-play').innerHTML = m; return; }
  route();
}
start();

if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
