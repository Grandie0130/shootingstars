// SIDEREAL app shell (step 10): two tabs, the day's feed, install support. Later steps fill the tabs in.
import { nextRound } from './lib/schedule.mjs';
const FEED = 'data/feed/latest.json';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const safeUrl = u => (/^https:\/\//.test(String(u ?? '')) ? String(u) : '');
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const LANG_NAME = { en: 'English', ja: '日本語', th: 'ไทย', fa: 'فارسی' };

// One broken entry must not blank the whole tab: render each on its own.
const each = (list, fn) => (Array.isArray(list) ? list : []).map(x => { try { return x && typeof x === 'object' ? fn(x) : ''; } catch { return ''; } }).join('');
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

const link = (url, text, attrs = '') => (safeUrl(url) ? `<a href="${esc(safeUrl(url))}" target="_blank" rel="noopener noreferrer"${attrs}><span>${text}</span></a>` : '');
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'];
const dayLabel = iso => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('zh-TW', { timeZone: 'Asia/Taipei', month: 'long', day: 'numeric', weekday: 'short' }); };

// ---- 最新消息: newest first; the newest story with a picture becomes the cover ----
function renderNews() {
  const el = $('panel-news');
  if (!feed) return;
  const list = (Array.isArray(feed.news) ? feed.news : []).filter(n => n && typeof n === 'object').sort((a, b) => (Date.parse(b.published) || 0) - (Date.parse(a.published) || 0));
  if (!list.length) { el.innerHTML = '<p class="state">目前沒有新消息，晚點再來看看。</p>'; return; }
  const coverAt = list.findIndex(n => safeUrl(n.image?.url));
  const cover = coverAt >= 0 ? list[coverAt] : null, rest = list.filter((_, i) => i !== coverAt);
  const tag = n => `<div class="tag"><b>${esc(TOPIC_NAME[n.topic] ?? n.topic ?? '')}</b><span>${esc(timeLabel(n.published))}</span><bdi>${esc(LANG_NAME[n.lang] ?? '')}</bdi></div>`;
  const src = n => `<div class="links">${link(n.source?.url, `原文：${esc(n.source?.name)}`)}</div>`;
  const credit = im => `<p class="credit">圖：<span lang="en">${esc(im.title)}</span> · <span lang="en">${esc(im.author)}</span> · ${esc(LICENCE[im.license] ?? im.license)}</p><div class="links">${link(im.source, `圖片來源 ${esc(host(im.source))}`)}</div>`;
  el.innerHTML = `
    ${cover ? `<article class="cover" data-id="${esc(cover.id)}"><img class="bd" src="${esc(safeUrl(cover.image.url))}" alt="" aria-hidden="true" decoding="async" referrerpolicy="no-referrer"><div class="scrim"></div>
      <figure class="work"><img src="${esc(safeUrl(cover.image.url))}" alt="${esc(cover.image.title)}" decoding="async" referrerpolicy="no-referrer"></figure>
      <div class="txt">${tag(cover)}<h2>${esc(cover.title?.zh)}</h2><p>${esc(cover.summary?.zh)}</p>${src(cover)}${credit(cover.image)}</div></article>` : ''}
    <div class="section-head"><span class="en">Dispatches</span><span class="date">${esc(dayLabel(feed.generatedAt ?? feed.date))}</span></div>
    <ul class="news">${each(rest, n => `
      <li data-id="${esc(n.id)}"><div class="txt">${tag(n)}<h2>${esc(n.title?.zh)}</h2><p>${esc(n.summary?.zh)}</p>${src(n)}${safeUrl(n.image?.url) ? credit(n.image) : ''}</div>${safeUrl(n.image?.url) ? `<img class="thumb" src="${esc(safeUrl(n.image.url))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''}</li>`)}</ul>
    <div class="end-news"><div class="en">Fin.</div><p>今天的消息看完了</p><a class="btn" href="#/play">去玩遊戲</a></div>`;
}

// ---- A card is a plate: the picture in a gold mat, or type on a coloured block when there is no picture ----
function cardHtml(c, i = 0) {
  const text = c.body?.[c.lang] ?? '';
  const rtl = c.dir === 'rtl' ? ' dir="rtl"' : '';
  const im = c.image && safeUrl(c.image.url) ? c.image : null;
  const head = `<div class="head"><span class="kicker">Pl. ${ROMAN[i % 20]} · ${esc(TOPIC_NAME[c.topic] ?? c.topic ?? '')}</span><span class="meta"><bdi>${esc(LANG_NAME[c.lang] ?? '')}</bdi></span></div>`;
  const body = `<p class="text${c.type === 'word' ? ' word' : ''}${im ? ' clamp' : ''}" lang="${esc(c.lang)}"${rtl}>${esc(text)}</p>`;
  const src = `<div class="links">${link(c.source?.url, `原文：${esc(c.source?.name)}`)}</div>`;
  if (!im) return `<article class="plate type" data-id="${esc(c.id)}"><div class="mat"${rtl}><span class="mark" aria-hidden="true">“</span>${body}</div>${head}${src}</article>`;
  return `<article class="plate" data-id="${esc(c.id)}"><div class="mat"><img src="${esc(safeUrl(im.url))}" alt="${esc(im.title)}" loading="lazy" decoding="async" referrerpolicy="no-referrer"></div>
    ${head}${body}
    <p class="credit">圖：<span lang="en">${esc(im.title)}</span> · <span lang="en">${esc(im.author)}</span> · ${esc(LICENCE[im.license] ?? im.license)}</p><div class="links"><button type="button" class="more" hidden><span>讀全文</span></button>${im.source === c.source?.url ? link(im.source, `來源：${esc(c.source?.name)}`) : link(im.source, `圖片來源 ${esc(host(im.source))}`) + link(c.source?.url, `原文：${esc(c.source?.name)}`)}</div></article>`;   // a museum card's page is both the text and the picture source: one link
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
  let mine = {}; try { mine = JSON.parse(localStorage.getItem('sidereal.app.settings')) ?? {}; } catch { /* keep defaults */ }
  return { ...base, ...mine };   // the owner's own settings (step 31) win; cleanSettings in the schedule checks every value
}

function daySeed(date, n) { let h = 2166136261; for (const ch of `${date}#${n}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }

function newRound() {
  const pool = [...byId.values()].map(c => ({ id: c.id, lang: c.lang, topic: c.topic, region: c.region, obituary: !!c.obituary, museum: c.type === 'art', title: c.image?.title }));
  let ids = nextRound(pool, settings, { rounds: play.rounds }, {}, daySeed(feed.date, (play.base ?? 0) + play.rounds.length)).map(c => c.id);
  if (!ids.length) { ids = nextRound(pool, settings, { rounds: [] }, {}, daySeed(feed.date, (play.base ?? 0) + play.rounds.length)).map(c => c.id); }   // everything was seen lately: start over rather than show an empty round
  const pic = ids.findIndex(id => safeUrl(byId.get(id)?.image?.url));   // a round opens with a picture
  if (pic > 0) ids.unshift(...ids.splice(pic, 1));
  play.rounds.push(ids);
  if (play.rounds.length > 12) { play.base = (play.base ?? 0) + play.rounds.length - 12; play.rounds = play.rounds.slice(-12); }   // enough history for "not again soon"; keeps storage small
  store.set(play);
  return ids;
}

function stopHtml(ids, last, n) {
  const seen = new Set(play.rounds.slice(0, n).flat()), again = n > 0 && ids.every(id => seen.has(id)), some = n > 0 && !again && ids.some(id => seen.has(id));   // the day's cards ran out, so this round repeats them
  const cards = ids.map(id => byId.get(id)).filter(Boolean);
  const count = (key, names) => { const m = cards.reduce((m, c) => (m[c[key]] = (m[c[key]] ?? 0) + 1, m), {}); const order = Object.keys(names); return Object.entries(m).sort(([a, x], [b, y]) => y - x || order.indexOf(a) - order.indexOf(b)).map(([k, n]) => `<bdi>${esc(names[k] ?? k)}</bdi> ${n}`).join('、'); };   // bdi: Persian names keep their own direction
  return `<section class="fin stop" aria-label="這一輪看完了">
    <div class="en">Fin.</div>
    <h2>這一輪看完了</h2>
    <p>${cards.length} 張卡。語言：${count('lang', LANG_NAME)}。題材：${count('topic', TOPIC_NAME)}。</p>
    ${again ? '<p>這一輪的卡今天都看過了，新的卡明天會來。</p>' : some ? '<p>這一輪有幾張今天看過了。</p>' : ''}
    ${last ? '<div class="stop-actions"><button type="button" class="btn gold" id="again">再來一輪</button><a class="btn" href="#/">看最新消息</a></div>' : ''}
  </section>`;
}

function roundHtml(ids, n, last) {
  return `<div class="round" data-round="${(play.base ?? 0) + n}"><div class="plates">${each(ids.map(id => byId.get(id)).filter(Boolean).map((c, i) => ({ c, i })), x => cardHtml(x.c, x.i))}</div>${stopHtml(ids, last, n)}</div>`;
}

function renderPlay() {
  const el = $('panel-play');
  if (!feed || !settings) return;
  if (!feed.cards?.some(c => c && c.type !== 'quiz')) { el.innerHTML = '<p class="state">今天的卡片還在準備中。</p>'; return; }
  if (rendered) return;   // keep the stream (and where you were) when switching tabs
  const playable = feed.cards.filter(c => c && typeof c === 'object' && c.type !== 'quiz');   // game cards arrive with step 20
  byId = new Map(playable.map(c => [c.id, c]));
  const saved = store.get();
  play = saved && saved.date === feed.date && Array.isArray(saved.rounds) ? saved : { date: feed.date, rounds: [], at: null };
  play.rounds = play.rounds.filter(r => Array.isArray(r) && r.some(id => byId.has(id)));
  if (!play.rounds.length) newRound();
  const shown = play.rounds.slice(-3);   // the last three rounds are enough to scroll back through
  el.innerHTML = shown.map((ids, i) => roundHtml(ids, play.rounds.length - shown.length + i, i === shown.length - 1)).join('');
  rendered = true;
  watchPosition(); markLong(el);
  const at = play.at && (el.querySelector(`.round[data-round="${Number(play.atRound)}"] [data-id="${CSS.escape(play.at)}"]`) || el.querySelector(`[data-id="${CSS.escape(play.at)}"]`));
  if (at) followTo(at);
}

// Pictures above the saved card load after the jump and push it down; keep it at the top until the
// reader touches the page or 3 seconds pass. Each pull-back saves the card again, so a shift in between does not stick.
let restoring = false;
function followTo(at) {
  restoring = true;
  const id = at.dataset.id, round = Number(at.closest('.round')?.dataset.round);
  const go = () => { if (restoring && at.isConnected && !$('panel-play').hidden) { play.at = id; play.atRound = round; store.set(play); at.scrollIntoView({ block: 'start' }); } };
  const stop = () => { restoring = false; for (const t of ['touchstart', 'wheel', 'keydown', 'pointerdown']) removeEventListener(t, stop, true); };
  for (const t of ['touchstart', 'wheel', 'keydown', 'pointerdown']) addEventListener(t, stop, { capture: true, passive: true });
  requestAnimationFrame(go);
  $('panel-play').querySelectorAll('img').forEach(im => { if (!im.complete && (im.compareDocumentPosition(at) & Node.DOCUMENT_POSITION_FOLLOWING)) im.addEventListener('load', go, { once: true }); });
  document.fonts?.ready.then(go);
  setTimeout(stop, 3000);
}

// Remember the card at the top of the screen, so coming back opens at the same card.
let observer = null;
function watchPosition() {
  observer?.disconnect();
  observer = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting && e.target.dataset.id) { play.at = e.target.dataset.id; play.atRound = Number(e.target.closest('.round')?.dataset.round); store.set(play); }
  }, { rootMargin: '-64px 0px -80% 0px' });   // the card at the top of the screen, just under the header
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
  watchPosition(); markLong(round);
  round.querySelector('article')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
});

// Each tab keeps its own scroll position.
const NEWS_AT = 'sidereal.newsAt';
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';   // the app puts each tab back itself
let savedNews = null; try { savedNews = JSON.parse(localStorage.getItem(NEWS_AT)); } catch { /* none */ }
const scrollAt = { news: 0, play: null };
let saveTimer = 0, newsShown = false;
addEventListener('scroll', () => { if (!$('panel-news').hidden && feed) { clearTimeout(saveTimer); saveTimer = setTimeout(() => { if ($('panel-news').hidden) return; const top = [...$('panel-news').querySelectorAll('[data-id]')].find(e => e.getBoundingClientRect().bottom > 60); try { localStorage.setItem(NEWS_AT, JSON.stringify({ date: feed.date, id: top?.dataset.id, off: top ? Math.round(top.getBoundingClientRect().top) : 0 })); } catch { /* private mode */ } }, 200); } }, { passive: true });
function route() {
  if (location.hash && !location.hash.startsWith('#/')) return;   // 跳到內容 (#main) is not a tab change
  if (!$('pal-sheet').hidden) { $('pal-sheet').hidden = true; $('pal-btn').setAttribute('aria-expanded', 'false'); }
  const isPlay = location.hash.startsWith('#/play');
  const leaving = $('panel-news').hidden ? 'play' : 'news';
  if ((leaving === 'play') !== isPlay) scrollAt[leaving] = window.scrollY;
  $('panel-news').hidden = isPlay; $('panel-play').hidden = !isPlay;
  $('tab-news').setAttribute('aria-selected', String(!isPlay));
  $('tab-play').setAttribute('aria-selected', String(isPlay));
  if (isPlay) { const first = !rendered; renderPlay(); markLong(); if (!first && scrollAt.play !== null) window.scrollTo(0, scrollAt.play); }
  else {
    const firstNews = feed && !newsShown; renderNews(); if (feed) newsShown = true;
    // Reopening: go back to the story that was at the top (by story, not by pixels, so pictures loading later do not move it).
    const back = firstNews && savedNews?.date === feed.date && savedNews.id && $('panel-news').querySelector(`[data-id="${CSS.escape(savedNews.id)}"]`);
    if (back) {
      let live = true; const stop = () => { live = false; };
      ['touchstart', 'wheel', 'keydown', 'pointerdown'].forEach(ev => addEventListener(ev, stop, { once: true, passive: true })); setTimeout(stop, 3000);
      const go = () => { if (live && back.isConnected && !$('panel-news').hidden) scrollTo(0, back.getBoundingClientRect().top + scrollY - savedNews.off); };
      go();
      $('panel-news').querySelectorAll('img').forEach(i => { if (!i.complete && (i.compareDocumentPosition(back) & (Node.DOCUMENT_POSITION_FOLLOWING | Node.DOCUMENT_POSITION_CONTAINS))) i.addEventListener('load', go, { once: true }); });   // only pictures above the story, or in it, move it
    }
    else window.scrollTo(0, scrollAt.news);
  }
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

// Landscape pictures run edge to edge, so they stay large on a narrow phone.
document.addEventListener('load', e => {
  const img = e.target;
  if (img.tagName === 'IMG' && img.parentElement?.classList.contains('mat') && img.naturalWidth > img.naturalHeight * 1.15) { img.parentElement.classList.add('wide'); markLong(img.closest('.plate')?.parentElement ?? undefined); }
}, true);


// 讀全文: shown only when the text is really cut off.
function markLong(root = $('panel-play')) { root.querySelectorAll('.plate').forEach(a => { const b = a.querySelector('.more'), cut = [...a.querySelectorAll('.clamp')].filter(x => x.clientHeight); if (b && cut.length) b.hidden = !cut.some(x => x.scrollHeight > x.clientHeight + 2); }); }
// Web fonts arrive later and the phone can turn: measure again then.
document.fonts?.ready.then(() => markLong()); document.fonts?.addEventListener?.('loadingdone', () => markLong());
let resizeTimer = 0; addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => markLong(), 150); });
document.addEventListener('click', e => {
  const b = e.target.closest('.more'); if (!b) return;
  b.closest('.plate').querySelectorAll('.clamp').forEach(x => x.classList.remove('clamp')); b.remove();
});

// ---- Palette picker: five palettes, each with a night and a day version that follows the phone's setting ----
const PALETTES = [
  { id: 'sidereal', name: '星夜金', note: '原本天文日誌的深藍和金' },
  { id: 'olive', name: '橄欖與肉桂', note: '和田三造《配色事典》第 310 組' },
  { id: 'indigo', name: '深靛與杏黃', note: '和田三造《配色事典》第 344 組' },
  { id: 'verdigris', name: '銅綠與珊瑚', note: '和田三造《配色事典》第 166 組' },
  { id: 'ink', name: '墨與朱', note: '和田三造《配色事典》第 190 組' },
];
let swatches = {};
// The phone's top bar takes the palette's background: night colour for dark mode, day colour for light mode.
function setThemeColour() {
  const s = swatches[currentPalette()]; if (!s) return;
  document.querySelector('meta[name="theme-color"][media*="light"]')?.setAttribute('content', s.day.bg);
  document.querySelector('meta[name="theme-color"][media*="dark"]')?.setAttribute('content', s.night.bg);
}
fetch('app/palettes.json').then(r => (r.ok ? r.json() : {})).then(j => { swatches = j; setThemeColour(); }).catch(() => {});
function currentPalette() { return document.documentElement.dataset.palette || 'sidereal'; }
function renderPalettes() {
  const cur = currentPalette();
  $('pal-sheet').innerHTML = `<div class="pal-head"><h2>Palette · 配色</h2><button type="button" class="btn" id="pal-close">關閉</button></div><p>每組都有白天和夜間兩種，跟著手機的深淺色設定自動換。</p>${PALETTES.map(p => {
    const s = swatches[p.id], sw = m => (s ? `<span style="background:${esc(s[m].bg)};color:${esc(s[m].fg)};border-color:${esc(s[m].gold)}">${m === 'night' ? '夜' : '日'}<b style="color:${esc(s[m].gold)}">✦</b></span>` : '');
    return `<button type="button" class="pal-opt" data-pal="${p.id}" aria-pressed="${p.id === cur}"><span class="sw">${sw('night')}${sw('day')}</span><span>${esc(p.name)}<small>${esc(p.note)}</small></span><span class="tick"></span></button>`;
  }).join('')}`;
}
function togglePalettes(open) {
  const sheet = $('pal-sheet');
  sheet.hidden = !open; $('pal-btn').setAttribute('aria-expanded', String(open));
  if (open) { renderPalettes(); sheet.querySelector('[aria-pressed="true"]')?.focus(); } else $('pal-btn').focus();
}
document.addEventListener('click', e => {
  if (e.target.closest('#pal-btn')) return togglePalettes($('pal-sheet').hidden);
  if (e.target.closest('#pal-close') || (!$('pal-sheet').hidden && !e.target.closest('#pal-sheet'))) return togglePalettes(false);   // tapping outside closes it too
  const opt = e.target.closest('.pal-opt');
  if (!opt) return;
  document.documentElement.dataset.palette = opt.dataset.pal;   // changes at once; kept for next time
  try { localStorage.setItem('sidereal.palette', opt.dataset.pal); } catch { /* private mode: kept for this visit only */ }
  setThemeColour();
  renderPalettes(); $('pal-sheet').querySelector(`[data-pal="${CSS.escape(opt.dataset.pal)}"]`)?.focus();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('pal-sheet').hidden) togglePalettes(false); });

if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
