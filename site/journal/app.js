// SIDEREAL — static front end. Reads site/data/*.json written by the daily pipeline.
(function () {
  const $ = (s) => document.querySelector(s);
  const main = $('#main');
  const store = {
    get: (k, d) => { try { return JSON.parse(localStorage.getItem('sidereal.' + k)) ?? d; } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem('sidereal.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
  };
  const S = Object.assign({ p: guessLang(), q: null, mode: 'night' }, store.get('settings', {}));
  let saved = store.get('saved', {});
  let readDays = store.get('read', {});
  let loc = store.get('location', null);
  const cache = { index: null, issues: {}, topics: null, latest: null };
  let timers = [];

  function guessLang() {
    const l = (navigator.language || 'zh').toLowerCase();
    return l.startsWith('ja') ? 'ja' : l.startsWith('ko') ? 'ko' : l.startsWith('en') ? 'en' : 'zh';
  }
  const u = (k, vars) => window.ui(k, S.p, vars);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tx = (o, l) => (o && o[l]) || '';
  const prim = (o, it) => tx(o, S.p) || tx(o, it && it.source.lang) || Object.values(o || {}).find(Boolean) || '';
  const sec = (o, it) => { if (!S.q) return ''; const a = tx(o, S.q), b = prim(o, it); return a && a !== b ? a : ''; };
  const isUntranslated = (it) => !tx(it.title, S.p);
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'];
  const fontVar = (l) => `var(--f-${l})`;
  // Sources often hand us full-resolution originals (one NASA cover was 34,188 px wide).
  // Serve every picture through a resizing CDN at the size it is shown, as WebP.
  const img = (url, w) => esc(`https://wsrv.nl/?url=${encodeURIComponent(url)}&w=${w}&we&q=78&output=webp`);

  async function getJson(path, fresh) {
    const res = await fetch(path + (fresh ? '?t=' + Date.now() : ''), { cache: fresh ? 'no-store' : 'default' });
    if (!res.ok) throw new Error(path + ' ' + res.status);
    return res.json();
  }
  async function loadIndex(fresh) { if (!cache.index || fresh) cache.index = await getJson('../data/index.json', true).catch(() => ({ issues: [] })); return cache.index; }
  async function loadIssue(date) { if (!cache.issues[date]) cache.issues[date] = await getJson(`../data/issues/${date}.json`); return cache.issues[date]; }
  async function loadTopics() { if (!cache.topics) cache.topics = await getJson('../data/topics.json').catch(() => ({ topics: [] })); return cache.topics; }

  // ---------- settings / chrome ----------
  function applySettings() {
    document.body.dataset.mode = S.mode;
    document.documentElement.lang = window.HTML_LANG[S.p];
    const r = document.documentElement.style;
    r.setProperty('--fp', fontVar(S.p));
    r.setProperty('--fq', fontVar(S.q || S.p));
    r.setProperty('--fdp', S.p === 'en' ? 'var(--display)' : fontVar(S.p));
    $('#langPair').textContent = window.LANG_SHORT[S.p] + (S.q ? ' / ' + window.LANG_SHORT[S.q] : '');
    $('#settingsBtn').setAttribute('aria-label', u('settings'));
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.body).getPropertyValue('--bg').trim() || '#0B1026';
    store.set('settings', S);
  }
  function renderSettings() {
    const opt = (label, on, attrs, dis) => `<button class="opt" aria-pressed="${on}" ${attrs} ${dis ? 'disabled' : ''}>${esc(label)}</button>`;
    $('#settings').innerHTML = `
      <h2>${esc(u('settings'))}</h2>
      <div class="row"><div class="label">${esc(u('primary'))}</div><div class="opts" style="grid-template-columns:repeat(4,1fr)">
        ${window.LANGS.map((l) => opt(window.LANG_NAMES[l], l === S.p, `data-p="${l}"`)).join('')}</div></div>
      <div class="row"><div class="label">${esc(u('secondary'))}</div><div class="opts" style="grid-template-columns:repeat(5,1fr)">
        ${opt(u('none'), !S.q, 'data-q=""')}${window.LANGS.map((l) => opt(window.LANG_SHORT[l], l === S.q, `data-q="${l}"`, l === S.p)).join('')}</div></div>
      <div class="row"><div class="label">${esc(u('mode'))}</div><div class="opts" style="grid-template-columns:repeat(3,1fr)">
        ${['night', 'day', 'observe'].map((m) => opt(u(m), m === S.mode, `data-mode="${m}"`)).join('')}</div></div>
      <button class="btn close" data-close>${esc(u('close'))}</button>`;
  }
  function toggleSettings(open) {
    const el = $('#settings');
    const show = open ?? el.hidden;
    el.hidden = !show;
    $('#settingsBtn').setAttribute('aria-expanded', String(show));
    if (show) { renderSettings(); el.querySelector('.opt[aria-pressed="true"]')?.focus(); }
  }
  $('#settingsBtn').addEventListener('click', () => toggleSettings());
  $('#settings').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.close !== undefined) return toggleSettings(false);
    if (b.dataset.p) { const l = b.dataset.p; if (S.q === l) S.q = S.p; S.p = l; }
    if (b.dataset.q !== undefined) S.q = b.dataset.q || null;
    if (b.dataset.mode) S.mode = b.dataset.mode;
    applySettings(); renderSettings(); renderNav(); route();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#settings').hidden) toggleSettings(false); });

  const ICONS = { today: 'M5 3h11l3 3v15H5zM8 9h8M8 13h8M8 17h5', sky: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z', topics: 'M12 3l2.2 6.3L21 9.5l-5.4 4 2 6.5L12 16.2 6.4 20l2-6.5L3 9.5l6.8-.2z', archive: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z' };
  function renderNav() {
    const cur = currentSection();
    const links = [['today', '#/'], ['sky', '#/sky'], ['topics', '#/topics'], ['archive', '#/archive']];
    $('#topnav').innerHTML = links.map(([k, h]) => `<a href="${h}" ${cur === k ? 'aria-current="page"' : ''}>${esc(u(k))}</a>`).join('');
    $('#bottomnav').innerHTML = links.map(([k, h]) => `<a href="${h}" ${cur === k ? 'aria-current="page"' : ''}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><path d="${ICONS[k]}"/></svg>${esc(u(k))}</a>`).join('');
  }
  function currentSection() {
    const h = location.hash;
    return h.startsWith('#/sky') ? 'sky' : h.startsWith('#/topics') ? 'topics' : h.startsWith('#/archive') ? 'archive' : 'today';
  }
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2200); }

  // ---------- issue page ----------
  function moonIcon(date) {
    const age = (((Date.parse(date) - Date.UTC(2000, 0, 6, 18, 14)) / 864e5) % 29.5306 + 29.5306) % 29.5306;
    const f = age / 29.5306; const k = Math.cos(f * 2 * Math.PI) * 7; const waxing = f < .5;
    const d = `M8 1 A7 7 0 0 ${waxing ? 1 : 0} 8 15 A${Math.abs(k).toFixed(2)} 7 0 0 ${(k > 0) === waxing ? 0 : 1} 8 1Z`;
    return `<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="none" stroke="currentColor"/><path d="${d}" fill="currentColor"/></svg>`;
  }
  const VERTICAL = { zh: (n) => `第${n}期`, en: (n) => `No. ${n}`, ja: (n) => `第${n}号`, ko: (n) => `제${n}호` };
  const dateLabel = (d) => d.slice(5).replace('-', '.');
  function itemUrl(issue, it) { return `${location.origin}${location.pathname}#/issue/${esc(issue.date)}/${esc(it.id)}`; }

  const safeUrl = (x) => (/^https?:\/\//i.test(String(x || '')) ? String(x) : '#');
  function sourceLine(it) {
    const also = (it.also || []).map((a) => `<a href="${esc(safeUrl(a.url))}" target="_blank" rel="noopener">${esc(window.LANG_NAMES[a.lang])} · ${esc(a.name)} ↗</a>`).join('，');
    return `<div class="src">${esc(u('original'))}：${esc(window.LANG_NAMES[it.source.lang])} · <a href="${esc(safeUrl(it.url))}" target="_blank" rel="noopener">${esc(it.source.name)} ↗</a>${also ? `<br>${esc(u('alsoSee'))}：${also}` : ''}</div>`;
  }
  function actions(it) {
    const on = !!saved[it.id];
    return `<div class="actions"><button class="btn gold" data-save="${esc(it.id)}" aria-pressed="${on}">✦ ${esc(on ? u('saved') : u('save'))}</button><button class="btn" data-share="${esc(it.id)}">${esc(u('share'))}</button></div>`;
  }
  const secLine = (o, it, cls = '') => { const s = sec(o, it); return s ? `<div class="second ${cls}">${esc(s)}</div>` : ''; };
  const untr = (it) => (isUntranslated(it) ? ` <span class="label">${esc(u('untranslated'))}</span>` : '');

  function renderIssue(issue, focusId) {
    const items = issue.items;
    const cover = items.find((i) => i.role === 'cover') || items.find((i) => i.image) || items[0];
    const plates = items.filter((i) => i.role === 'plate' && i !== cover);
    const news = items.filter((i) => i.role === 'dispatch' && i !== cover);
    const kp = issue.kp && issue.kp.kp >= 5 ? u('auroraAlert', { kp: issue.kp.kp.toFixed(1) }) : u('seeTonight');
    const toc = [
      { n: 1, it: cover, cat: u('feature'), href: 'feature' },
      ...plates.map((it, i) => ({ n: i + 2, it, cat: u('plates'), href: 'i-' + it.id })),
      ...news.slice(0, 3).map((it, i) => ({ n: plates.length + i + 2, it, cat: u('dispatches'), href: 'i-' + it.id })),
    ];
    const plateNo = (i) => ROMAN[(i + 2) % ROMAN.length] || String(i + 2);
    main.innerHTML = `
      <section class="cover" aria-label="${esc(u('coverStory'))}">
        ${cover.image ? `<img class="pic" src="${img(cover.image.url, 1800)}" alt="${esc(prim(cover.title, cover))}" fetchpriority="high" referrerpolicy="no-referrer">` : ''}
        <div class="scrim"></div>
        <div class="masthead"><div class="name">SIDEREAL</div>
          <div class="issue"><span>VOL. ${issue.vol} · NO. ${esc(issue.no)} · ${dateLabel(issue.date)}</span>${moonIcon(issue.date)}</div></div>
        <div class="vertical">${esc(VERTICAL[S.p](issue.no))}</div>
        <div class="headline"><div>
          <div class="kicker">${esc(u('coverStory'))} · PL. I</div>
          <h1>${esc(prim(cover.title, cover))}</h1>${secLine(cover.title, cover)}</div>
          <a class="alert" href="#/sky"><span>✦</span>${esc(kp)}</a></div>
        ${cover.image ? `<div class="credit">${esc(u('credit'))}: ${esc(cover.image.credit || cover.source.name)}</div>` : ''}
        <div class="scroll-line"></div>
      </section>
      <div class="wrap">
        <section class="contents" aria-label="${esc(u('contents'))}">
          <div class="intro"><div class="en">Contents</div><div class="kicker" style="margin-top:16px">${esc(u('contents'))}</div><p>${esc(u('intro'))}</p></div>
          <nav class="toc">${toc.map((r) => `<a href="#" data-jump="${r.href}"><span class="n">${String(r.n).padStart(2, '0')}</span><span class="tw"><span class="t">${esc(prim(r.it.title, r.it))}</span>${sec(r.it.title, r.it) ? `<span class="second">${esc(sec(r.it.title, r.it))}</span>` : ''}</span><span class="cat">${esc(r.cat)}</span>${r.it.image ? `<img class="thumb pic" src="${img(r.it.image.url, 240)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}</a>`).join('')}</nav>
        </section>

        <section class="feature" id="feature" aria-label="${esc(u('feature'))}">
          ${cover.image ? `<div class="frame focus"><img class="pic" src="${img(cover.image.url, 1400)}" alt="" loading="lazy" referrerpolicy="no-referrer"></div>` : ''}
          <div class="body">
            <div class="kicker">Feature · ${esc(u('feature'))}</div>
            <h2 class="p-title">${esc(prim(cover.title, cover))}${untr(cover)}</h2>
            <p class="sum">${esc(prim(cover.summary, cover))}</p>
            ${sec(cover.summary, cover) ? `<p class="sum2">${esc(sec(cover.summary, cover))}</p>` : ''}
            ${prim(cover.pull, cover) ? `<div class="pull"><div class="q" aria-hidden="true">“</div><p>${esc(prim(cover.pull, cover))}</p></div>` : ''}
            ${actions(cover)}${sourceLine(cover)}
          </div>
        </section>

        ${plates.length ? `<section class="plates" aria-label="${esc(u('plates'))}">
          <div class="section-head"><span class="en">Plates</span><span class="loc">${esc(u('plates'))}</span><span class="aside">${plateNo(0)} – ${plateNo(plates.length - 1)}</span></div>
          <div class="plate-grid">${plates.map((it, i) => `
            <figure class="plate" id="i-${esc(it.id)}">
              <div class="mat focus"><img class="pic" src="${img(it.image.url, 900)}" alt="${esc(prim(it.title, it))}" loading="lazy" referrerpolicy="no-referrer"></div>
              <figcaption><div class="meta"><span>PL. ${plateNo(i)}</span><span>${esc(dateLabel(it.published.slice(0, 10)))}</span></div>
                <h3 class="p-title">${esc(prim(it.title, it))}${untr(it)}</h3>${secLine(it.title, it)}
                <p>${esc(prim(it.summary, it))}</p>
                <div class="label" style="margin-top:10px">${esc(u('credit'))}: ${esc(it.image.credit || it.source.name)}</div>
                ${actions(it)}${sourceLine(it)}</figcaption>
            </figure>`).join('')}</div>
        </section>` : ''}

        ${news.length ? `<section class="dispatches" aria-label="${esc(u('dispatches'))}">
          <div class="section-head"><span class="en">Dispatches</span><span class="loc">${esc(u('dispatches'))}</span></div>
          <div class="news">${news.map((it) => `
            <article id="i-${esc(it.id)}"><div class="txt">
              <div class="tag"><b>${it.source.lang.toUpperCase()}</b><span>${esc(it.source.name)}</span></div>
              <h3 class="p-title">${esc(prim(it.title, it))}${untr(it)}</h3>${secLine(it.title, it)}
              <p>${esc(prim(it.summary, it))}</p>
              ${actions(it)}${sourceLine(it)}</div>
              ${it.image ? `<img class="pic" src="${img(it.image.url, 300)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}
            </article>`).join('')}</div>
        </section>` : ''}

        <section class="fin" id="fin">
          <div class="en">Fin.</div><div class="kicker" style="margin-top:14px">${esc(u('fin'))}</div>
          <div class="label" style="margin-top:56px">${esc(u('next'))} · NO. ${issue.no + 1}</div>
          <div class="count">${esc(u('nextWhen'))}</div>
          <div class="note">${esc(u('aiNote'))}${issue.model ? ` (${esc(issue.model)})` : ''}<br>${esc(u('sourcesNote'))}：${esc([...new Set(items.map((i) => i.source.name))].join(' · '))}</div>
        </section>
      </div>`;

    main.dataset.issue = issue.date;
    watchFocus();
    const fin = $('#fin');
    if (fin && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { readDays[issue.date] = true; store.set('read', readDays); io.disconnect(); } }, { threshold: .4 });
      io.observe(fin);
    }
    if (focusId) requestAnimationFrame(() => document.getElementById('i-' + focusId)?.scrollIntoView({ block: 'start' }));
  }

  function watchFocus() {
    const els = main.querySelectorAll('.focus');
    if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('seen')); return; }
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('seen'); io.unobserve(e.target); } }), { threshold: .15 });
    els.forEach((e) => io.observe(e));
  }

  function findItem(id) {
    for (const iss of Object.values(cache.issues)) { const it = iss.items.find((i) => i.id === id); if (it) return { issue: iss, it }; }
    return null;
  }
  main.addEventListener('click', async (e) => {
    const jump = e.target.closest('[data-jump]');
    if (jump) {
      e.preventDefault();
      const el = document.getElementById(jump.dataset.jump); if (!el) return;
      // Glide only for short hops; long ones go straight there.
      const far = Math.abs(el.getBoundingClientRect().top) > innerHeight * 1.5;
      el.scrollIntoView({ behavior: far ? 'instant' : 'smooth', block: 'start' });
      return;
    }
    const sv = e.target.closest('[data-save]');
    if (sv) {
      const f = findItem(sv.dataset.save); if (!f) return;
      const { issue, it } = f;
      if (saved[it.id]) { delete saved[it.id]; toast(u('removedToast')); }
      else { saved[it.id] = { id: it.id, date: issue.date, no: issue.no, title: it.title, lang: it.source.lang, image: it.image ? it.image.url : null, url: it.url, savedAt: Date.now() }; toast(u('savedToast')); }
      store.set('saved', saved);
      main.querySelectorAll(`[data-save="${esc(it.id)}"]`).forEach((b) => { b.setAttribute('aria-pressed', String(!!saved[it.id])); b.textContent = '✦ ' + (saved[it.id] ? u('saved') : u('save')); });
      if (currentSection() === 'archive') route();
      return;
    }
    const sh = e.target.closest('[data-share]');
    if (sh) {
      const f = findItem(sh.dataset.share); if (!f) return;
      const url = itemUrl(f.issue, f.it), title = prim(f.it.title, f.it);
      if (navigator.share) { try { await navigator.share({ title: `${title} · SIDEREAL`, text: title, url }); } catch { /* cancelled */ } }
      else { try { await navigator.clipboard.writeText(`${title}\n${url}`); toast(u('copied')); } catch { prompt('URL', url); } }
      return;
    }
    const rm = e.target.closest('[data-unsave]');
    if (rm) { delete saved[rm.dataset.unsave]; store.set('saved', saved); route(); }
    if (e.target.closest('[data-geo]')) useMyLocation();
  });

  // ---------- sky page ----------
  function useMyLocation() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((p) => {
      loc = { lat: +p.coords.latitude.toFixed(2), lon: +p.coords.longitude.toFixed(2), mine: true };
      store.set('location', loc); route();
    }, () => toast('—'), { timeout: 10000 });
  }
  async function renderSky() {
    if (!window.Astronomy) main.innerHTML = `<div class="wrap page"><p class="empty">${esc(u('loading'))}</p></div>`;   // something on screen while the star library loads
    const ok = await waitFor(() => window.Astronomy, 6000);
    if (!ok) { main.innerHTML = `<div class="wrap page"><p class="empty">${esc(u('skyNeedsLib'))}</p></div>`; return; }
    const L = loc || { lat: 25.03, lon: 121.56 };
    const s = window.Sky.compute(L.lat, L.lon);
    const latest = cache.index && cache.index.issues[0] ? await loadIssue(cache.index.issues[0].date).catch(() => null) : null;
    const rows = window.Sky.rows(s, S.p, (k, l, v) => window.ui(k, l, v));
    if (latest && latest.kp) rows.push({ g: '≋', t: `${u('kpNow')} ${latest.kp.kp.toFixed(1)}`, d: latest.kp.kp >= 5 ? u('auroraAlert', { kp: latest.kp.kp.toFixed(1) }) : 'NOAA SWPC', hi: latest.kp.kp >= 5 });
    const rowsQ = S.q ? window.Sky.rows(s, S.q, (k, l, v) => window.ui(k, l, v)) : null;
    main.innerHTML = `<div class="wrap page">
      <div class="section-head"><span class="en">Tonight</span><span class="loc">${esc(u('tonight'))}</span><span class="aside">${esc(u('skyAt', { time: window.Sky.fmt(s.at) }))}</span></div>
      <div class="sky">
        <div class="chart">${window.Sky.chartSvg(s)}<div class="label" style="text-align:center;margin-top:16px;font-family:var(--display)">CHARTA CAELI · ${esc(window.Sky.fmt(s.at))}</div></div>
        <div class="list">
          <div class="loc-row"><span>${esc(u('location'))}：${esc(L.mine ? u('myLocation') : u('taipei'))} · ${L.lat.toFixed(2)}°, ${L.lon.toFixed(2)}°</span>
            <button class="btn" data-geo>${esc(u('useMyLocation'))}</button></div>
          <ul>${rows.map((r, i) => `<li class="${r.hi ? 'hi' : ''}"><span class="g">${esc(r.g)}</span><span>${esc(r.t)}<span class="d">${esc(r.d)}</span>${rowsQ && rowsQ[i] && rowsQ[i].t !== r.t ? `<span class="d" style="font-family:var(--fq)">${esc(rowsQ[i].t)}</span>` : ''}</span></li>`).join('')}</ul>
          <button class="btn gold" style="margin-top:28px;min-height:50px" id="obsToggle" aria-pressed="${S.mode === 'observe'}">◉ ${esc(u('observe'))}</button>
        </div>
      </div></div>`;
    $('#obsToggle').onclick = () => { S.mode = S.mode === 'observe' ? 'night' : 'observe'; applySettings(); renderSky(); };
  }
  function waitFor(fn, ms) { return new Promise((res) => { const t0 = Date.now(); (function poll() { if (fn()) return res(true); if (Date.now() - t0 > ms) return res(false); setTimeout(poll, 100); })(); }); }

  // ---------- topics page ----------
  async function renderTopics() {
    const [{ topics }, idx] = await Promise.all([loadTopics(), loadIndex()]);
    const recent = await Promise.all(idx.issues.slice(0, 7).map((i) => loadIssue(i.date).catch(() => null)));
    const count = (id) => recent.filter(Boolean).reduce((n, iss) => n + iss.items.filter((it) => (it.topics || []).includes(id)).length, 0);
    main.innerHTML = `<div class="wrap page">
      <div class="section-head"><span class="en">Topics</span><span class="loc">${esc(u('topicsTitle'))}</span></div>
      <div class="chips">${topics.map((t) => `<div class="chip"><div><div class="n">${esc(tx(t.name, S.p) || t.name.en)}</div>${S.q && tx(t.name, S.q) ? `<div class="second" style="font-size:13px">${esc(tx(t.name, S.q))}</div>` : ''}<div class="by">${esc(u('addedBy'))} ${esc(t.by)}</div></div><div class="c">${esc(u('recentCount', { n: count(t.id) }))}</div></div>`).join('')}</div>
      <p class="notice">✦ ${esc(u('topicsSoon'))}</p></div>`;
  }

  // ---------- archive page ----------
  function constellationSvg(year, month, lit) {
    const days = new Date(year, month, 0).getDate();
    let seed = year * 100 + month; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const pts = []; let x = 20, y = 90;
    for (let d = 1; d <= days; d++) { x = 20 + (d - 1) * (320 / (days - 1)); y = Math.max(16, Math.min(164, y + (rnd() - .5) * 70)); pts.push([x, y + (rnd() - .5) * 20]); }
    const litPts = pts.filter((_, i) => lit.has(i + 1));
    return `<svg viewBox="0 0 360 180" role="img" aria-label="${lit.size}"><polyline points="${litPts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="currentColor" stroke-width=".7"/>
      ${pts.map((p, i) => lit.has(i + 1) ? `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.4" fill="currentColor" style="filter:drop-shadow(0 0 4px currentColor)"/>` : `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="1.6" fill="currentColor" opacity=".3"/>`).join('')}</svg>`;
  }
  async function renderArchive() {
    const idx = await loadIndex();
    const now = new Date(); const y = now.getFullYear(), m = now.getMonth() + 1;
    const prefix = `${y}-${String(m).padStart(2, '0')}-`;
    const lit = new Set(Object.keys(readDays).filter((d) => d.startsWith(prefix)).map((d) => Number(d.slice(8))));
    const specs = Object.values(saved).sort((a, b) => b.savedAt - a.savedAt);
    main.innerHTML = `<div class="wrap page">
      <div class="section-head"><span class="en">Archive</span><span class="loc">${esc(u('archive'))}</span></div>
      <div class="constel">${constellationSvg(y, m, lit)}<div style="margin-top:12px">${esc(u('constellation', { m, n: lit.size }))}</div><div class="label" style="letter-spacing:.04em;margin-top:4px">${esc(u('constellationHint'))}</div></div>
      <h2 class="kicker" style="margin-top:56px;font-weight:400">${esc(u('backIssues'))}</h2>
      <div class="issues">${idx.issues.map((i) => `<a class="issue-card" href="#/issue/${esc(i.date)}"><div class="ph">${i.cover ? `<img class="pic" src="${img(i.cover, 600)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<div class="m">SIDEREAL</div></div><div class="no">NO. ${esc(i.no)} · ${esc(dateLabel(i.date))}</div><div class="tt">${esc(tx(i.title, S.p) || Object.values(i.title || {}).find(Boolean) || '')}</div></a>`).join('') || `<p class="empty">${esc(u('noIssue'))}</p>`}</div>
      <h2 class="kicker" style="margin-top:56px;font-weight:400">${esc(u('specimen'))} · ${specs.length}</h2>
      ${specs.length ? `<div class="specimens">${specs.map((s, i) => `<div class="specimen">${s.image ? `<img class="pic" src="${img(s.image, 500)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<div class="k">PL. ${ROMAN[(i % 20) + 1]} · NO. ${esc(s.no)}</div><div class="tt">${esc(tx(s.title, S.p) || tx(s.title, s.lang))}</div><div class="row"><a href="#/issue/${esc(s.date)}/${esc(s.id)}">${esc(u('readIssue'))}</a><button data-unsave="${esc(s.id)}">${esc(u('remove'))}</button></div></div>`).join('')}</div>` : `<p class="empty">${esc(u('specimenEmpty'))}</p>`}
    </div>`;
  }

  // ---------- router ----------
  async function route() {
    timers.forEach(clearInterval); timers = [];
    renderNav();
    const h = location.hash || '#/';
    const sect = currentSection();
    document.title = 'SIDEREAL · ' + u(sect === 'today' ? 'today' : sect);
    try {
      if (sect === 'sky') return await renderSky();
      if (sect === 'topics') return await renderTopics();
      if (sect === 'archive') return await renderArchive();
      const m = h.match(/^#\/issue\/(\d{4}-\d{2}-\d{2})(?:\/([\w-]+))?/);
      const idx = await loadIndex();
      const date = m ? m[1] : idx.issues[0] && idx.issues[0].date;
      if (!date) { main.innerHTML = `<div class="wrap page"><p class="empty">${esc(u('noIssue'))}</p></div>`; return; }
      const issue = await loadIssue(date);
      if (main.dataset.issue !== date || !m || !m[2]) { if (!m || !m[2]) window.scrollTo(0, 0); }
      renderIssue(issue, m && m[2]);
      maybeIntro(issue);
    } catch (err) {
      const missing = /404/.test(String(err?.message || err)) && /^#\/issue\//.test(location.hash);
      main.innerHTML = `<div class="wrap page"><p class="empty">${esc(u(missing ? 'issueMissing' : 'loadFailed'))}</p>${missing ? `<p><a class="btn" href="#/">${esc(u('backToLatest'))}</a></p>` : ''}</div>`;   // never show a raw file error
    }
  }
  window.addEventListener('hashchange', () => { toggleSettings(false); route(); });

  function maybeIntro(issue) {
    if (store.get('intro', '') === issue.date || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    store.set('intro', issue.date);
    const el = document.createElement('div'); el.className = 'intro-anim'; el.setAttribute('aria-hidden', 'true');
    let stars = ''; for (let i = 0; i < 60; i++) stars += `<i style="left:${Math.random() * 100}%;top:${Math.random() * 100}%;animation-delay:${(Math.random() * .9).toFixed(2)}s"></i>`;
    el.innerHTML = stars + `<div class="no">NO. ${esc(issue.no)}</div>`;
    document.body.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; }, 1900);
    setTimeout(() => el.remove(), 2800);
  }

  // New issue check every 5 minutes, so friends see updates without refreshing.
  async function checkLatest() {
    try {
      const l = await getJson('../data/latest.json', true);
      if (cache.latest && l.generatedAt !== cache.latest.generatedAt) {
        const b = $('#banner'); b.hidden = false;
        b.innerHTML = `<button class="banner" style="cursor:pointer">✦ ${esc(u('newIssue'))}</button>`;
        b.querySelector('button').onclick = async () => { b.hidden = true; cache.issues = {}; await loadIndex(true); cache.latest = l; location.hash = '#/'; route(); };
      } else cache.latest = l;
    } catch { /* offline */ }
  }

  // If the resizer is unreachable, leave an empty frame rather than a broken-image icon.
  document.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.style.visibility = 'hidden'; }, true);

  applySettings();
  route();
  checkLatest();
  setInterval(checkLatest, 5 * 60 * 1000);
})();
