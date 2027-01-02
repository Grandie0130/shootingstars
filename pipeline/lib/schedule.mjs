// Diversity schedule (step 5): picks the next round of cards from a pool.
// No Node imports, so the web app can use the same file (step 11).
//
// pool item: { id, lang, topic, region, obituary? }
// settings:  config/schedule.json, possibly changed by the owner (read on every call,
//            so a change takes effect in the next round)
// history:   { rounds: [[id, ...], ...] }  earlier rounds, newest last
// taste:     { topic: weight }  from "more / less" taps; weight -1..1
// seed:      number, for repeatable tests

export function normRegion(raw) {
  const r = String(raw ?? '').toLowerCase().split(/[,(;/]/)[0].trim();
  const alias = { thai: 'thailand', siam: 'thailand', persian: 'iran', persia: 'iran', qajar: 'iran', safavid: 'iran', 'united states': 'usa', 'united states of america': 'usa', us: 'usa', american: 'usa', japanese: 'japan', french: 'france', 'united kingdom': 'uk', england: 'uk', british: 'uk', afghan: 'afghanistan' };
  if (Object.hasOwn(alias, r)) return alias[r];
  // Whole words only: "western iran" is Iran, "Tirana" is not.
  for (const [k, v] of [['iran', 'iran'], ['persia', 'iran'], ['thailand', 'thailand'], ['japan', 'japan']]) if (new RegExp(`(^|[^a-z])${k}($|[^a-z])`).test(r)) return v;
  return r.slice(0, 60) || 'unknown';
}

// Settings come from the owner's settings screen (step 11): keep every value a sane number.
const num = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
export function cleanSettings(s) {
  s = s && typeof s === 'object' ? s : {};
  const ratio = {};
  for (const [l, r] of Object.entries(s.langRatio ?? {})) if (/^[a-z]{2}$/.test(l)) ratio[l] = num(typeof r === 'string' && r.trim() !== '' ? Number(r) : r, 0, 1, 0);
  const strs = a => (Array.isArray(a) ? a.filter(x => typeof x === 'string').map(x => x.toLowerCase()) : []);
  return {
    roundSize: Math.round(num(s.roundSize, 1, 50, 15)), langRatio: ratio,
    minTopics: Math.round(num(s.minTopics, 1, 7, 3)), maxRun: Math.round(num(s.maxRun, 1, 5, 2)),
    boostCapPoints: num(s.boostCapPoints, 0, 1, 0.2), obituaryMax: Math.round(num(s.obituaryMax, 0, 50, 1)),
    museumMax: Math.round(num(s.museumMax, 0, 50, 4)), avoidRepeatRounds: Math.round(num(s.avoidRepeatRounds, 1, 100, 8)),
    homeRegions: strs(s.homeRegions), noRegion: strs(s.noRegion),
  };
}

function rng(seed) { let s = (seed >>> 0) || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

// Cards per language: largest remainder on the owner's ratio; languages with too few cards give their share to the others.
export function langQuota(settings, available, turn = 0) {
  const n = settings.roundSize;
  const ratio = { ...settings.langRatio };
  const total = Object.values(ratio).reduce((a, b) => a + b, 0);
  if (!(total > 0)) return Object.fromEntries(Object.keys(ratio).map(l => [l, 0]));   // every language at 0%: no cards
  const raw = Object.entries(ratio).map(([l, r]) => [l, (r / total) * n]);
  const q = Object.fromEntries(raw.map(([l, x]) => [l, Math.floor(x)]));
  let left = n - Object.values(q).reduce((a, b) => a + b, 0);
  // Equal remainders (English and Japanese at 30% each) take the extra card in turns.
  const order = raw.map(([l, x]) => ({ l, frac: Math.round((x % 1) * 1e6) / 1e6 }));
  order.sort((a, b) => b.frac - a.frac);
  // Rotate only among languages with the same remainder, so each gets the extra card in turn.
  const groups = []; for (const o of order) { const g = groups.at(-1); if (g && g[0].frac === o.frac) g.push(o); else groups.push([o]); }
  const ranked = groups.flatMap(g => g.map((_, i) => g[(i + turn) % g.length]));
  for (const { l } of ranked) { if (left <= 0) break; q[l]++; left--; }
  const haveN = {}; for (const c of available) haveN[c.lang] = (haveN[c.lang] ?? 0) + 1;
  const have = l => haveN[l] ?? 0;
  let spare = 0;
  for (const l of Object.keys(q)) if (q[l] > have(l)) { spare += q[l] - have(l); q[l] = have(l); }
  while (spare > 0) {
    const l = Object.keys(q).filter(k => (ratio[k] ?? 0) > 0 && have(k) > q[k]).sort((a, b) => (ratio[b] ?? 0) - (ratio[a] ?? 0))[0];
    if (!l) break;
    q[l]++; spare--;
  }
  return q;
}

function buildRound(pool, settings, history, taste, seed, allowShift = false) {
  const rand = rng(seed);
  // How many rounds ago each card was shown (Infinity = never). Cards from the last 2 rounds never come back;
  // cards seen within avoidRepeatRounds may come back, oldest first, when fresh cards cannot keep the
  // language ratio or the topic mix (a repeat is a review; the score below makes it a last resort).
  const ago = new Map();
  history.rounds.forEach((r, i) => r.forEach(id => ago.set(id, history.rounds.length - i)));
  // Only languages the owner has on (ratio > 0): a 0% language, or one not in the settings, never appears.
  const all = pool.filter(c => (settings.langRatio[c.lang] ?? 0) > 0).map(c => ({ ...c, region: normRegion(c.region), ago: ago.get(c.id) ?? Infinity }));
  let quota = langQuota(settings, all, history.rounds.length);
  // Half of the tries move one card between languages (still inside the ±10% the owner allows),
  // so a language with few topics does not force a topic over its cap.
  let shifted = 0;
  if (allowShift && rand() < 0.5) {
    // Never into a language the owner set to 0%.
    const ls = Object.keys(quota).filter(l => quota[l] > 0), to = Object.keys(quota).filter(l => (settings.langRatio[l] ?? 0) > 0);
    const from = ls[Math.floor(rand() * ls.length)], dest = to[Math.floor(rand() * to.length)];
    if (from && dest && from !== dest) { quota[from]--; quota[dest]++; shifted = 1; }
  }
  // Cards from the last 2 rounds are left out. If a language then has fewer cards than its quota,
  // its cards from 2 rounds ago come back (never the last round's). A language with fewer cards than
  // its quota over two rounds still falls short; the app warns about it (steps 10 and 25).
  const fresh = all.filter(c => c.ago > 2), freshN = {};
  for (const c of fresh) freshN[c.lang] = (freshN[c.lang] ?? 0) + 1;
  const short = new Set(Object.keys(quota).filter(l => (freshN[l] ?? 0) < quota[l]));
  const available = short.size ? all.filter(c => c.ago > 2 || (c.ago === 2 && short.has(c.lang))) : fresh;
  // Topic cap from every topic in the pool (not only the fresh ones), so it does not loosen as cards are used up.
  const topics = [...new Set(all.map(c => c.topic))];
  const cap = Math.max(1, Math.floor(settings.roundSize * (1 / Math.max(topics.length, 1) + settings.boostCapPoints)));
  const byId = new Map(all.map(c => [c.id, c]));
  const recentRegions = new Set(history.rounds.slice(-4).flat().map(id => byId.get(id)?.region).filter(Boolean));
  const home = new Set(settings.homeRegions), none = new Set(settings.noRegion);
  const prevTail = (history.rounds.at(-1) ?? []).slice(-settings.maxRun).map(id => byId.get(id)).filter(Boolean);   // no run of one topic across the stop point either
  const prevTitles = new Set((history.rounds.at(-1) ?? []).map(id => byId.get(id)?.title).filter(Boolean).map(t => String(t).toLowerCase()));
  const titles = new Set();
  let museumsIn = 0;
  // Disliked topics (taste < 0) get a lower cap: at -1 only one card per round.
  const capOf = t => (taste[t] ?? 0) < 0 ? Math.max(1, Math.floor(cap * (1 + taste[t]))) : cap;
  // Cards a topic will get anyway: a language whose other cards cannot fill its quota must use this topic.
  const reserved = {};
  const langN = {}, langTopicN = {};
  for (const c of available) { langN[c.lang] = (langN[c.lang] ?? 0) + 1; const k = `${c.lang}\u0000${c.topic}`; langTopicN[k] = (langTopicN[k] ?? 0) + 1; }
  for (const t of new Set(available.map(c => c.topic))) reserved[t] = Object.entries(quota).reduce((n, [l, q]) => n + Math.max(0, q - ((langN[l] ?? 0) - (langTopicN[`${l}\u0000${t}`] ?? 0))), 0);
  const round = [], count = {}, used = new Set();
  let obits = 0;
  for (let i = 0; i < settings.roundSize; i++) {
    const last2 = [...prevTail, ...round].slice(-settings.maxRun).map(c => c.topic);
    const blocked = last2.length === settings.maxRun && last2.every(t => t === last2[0]) ? last2[0] : null;
    const sameTitle = c => c.title && (titles.has(String(c.title).toLowerCase()) || prevTitles.has(String(c.title).toLowerCase()));
    const ok = c => !used.has(c.id) && (quota[c.lang] ?? 0) > 0 && (count[c.topic] ?? 0) < capOf(c.topic) && c.topic !== blocked && !(c.obituary && obits >= settings.obituaryMax) && !(c.museum && museumsIn >= (settings.museumMax ?? Infinity)) && !sameTitle(c);
    let cands = available.filter(ok);
    // When the rules cannot all be met, give way in this order: the topic cap (keeping the no-run rule), then the language quota.
    if (!cands.length) cands = available.filter(c => !used.has(c.id) && (quota[c.lang] ?? 0) > 0 && c.topic !== blocked && !(c.obituary && obits >= settings.obituaryMax) && !(c.museum && museumsIn >= (settings.museumMax ?? Infinity)) && !sameTitle(c));
    // Fallbacks never break the obituary or museum limits or repeat a title: a shorter round is better.
    const hard = c => !(c.obituary && obits >= settings.obituaryMax) && !(c.museum && museumsIn >= (settings.museumMax ?? Infinity)) && !sameTitle(c);
    if (!cands.length) cands = available.filter(c => !used.has(c.id) && c.topic !== blocked && (count[c.topic] ?? 0) < capOf(c.topic) && hard(c));
    if (!cands.length) cands = available.filter(c => !used.has(c.id) && c.topic !== blocked && hard(c));
    if (!cands.length) break;
    const roundRegions = new Set(round.map(c => c.region));
    const score = c => {
      let s = -1.5 * (count[c.topic] ?? 0);                       // spread topics
      const tv = Math.min(1, Math.max(-1, taste[c.topic] ?? 0));
      if (tv < 0 || (count[c.topic] ?? 0) + (reserved[c.topic] ?? 0) < cap) s += 2 * tv;     // liked topics earlier (only up to the cap), disliked later
      if (!none.has(c.region) && !home.has(c.region) && !recentRegions.has(c.region) && !roundRegions.has(c.region)) s += 2;  // a region not seen lately
      else if (!none.has(c.region) && !roundRegions.has(c.region)) s += 0.5;
      if (c.ago !== Infinity) s -= 8 - 4 * Math.min(1, c.ago / settings.avoidRepeatRounds);  // cards never shown first; repeats oldest first
      return s + rand();
    };
    // Score each candidate once (scoring inside the comparison gave later cards more random draws).
    let pick = null, best = -Infinity;
    for (const c of cands) { const v = score(c); if (v > best) { best = v; pick = c; } }
    round.push(pick); used.add(pick.id);
    count[pick.topic] = (count[pick.topic] ?? 0) + 1;
    quota[pick.lang] = (quota[pick.lang] ?? 0) - 1;
    if (pick.obituary) obits++;
    if (pick.museum) museumsIn++;
    if (pick.title) titles.add(String(pick.title).toLowerCase());
  }
  return { round, cap, all, prevTail, capOf, shifted };
}

// Rule breaks in a round (0 = all rules met). Used to choose the best of several tries.
export function roundProblems(round, settings, cap, prevTail = [], capOf = () => cap) {
  let p = 0;
  const n = round.length, count = {};
  for (const c of round) count[c.topic] = (count[c.topic] ?? 0) + 1;
  if (n < settings.roundSize) p += 10 * (settings.roundSize - n);
  if (Object.keys(count).length < settings.minTopics) p += 5;
  for (const [t, k] of Object.entries(count)) if (k > capOf(t)) p += 5 * (k - capOf(t));
  const seq = [...prevTail, ...round];
  for (let i = settings.maxRun; i < seq.length; i++) if (i >= prevTail.length && seq.slice(i - settings.maxRun, i + 1).every(c => c.topic === seq[i].topic)) p += 5;
  if (round.filter(c => c.museum).length > (settings.museumMax ?? Infinity)) p += 5;
  const total = Object.values(settings.langRatio).reduce((a, b) => a + b, 0) || 1;
  if (round.some(c => !((settings.langRatio[c.lang] ?? 0) > 0))) p += 100;   // never expected: a language that is off
  for (const [l, r] of Object.entries(settings.langRatio)) {
    const off = Math.abs(round.filter(c => c.lang === l).length / Math.max(n, 1) - r / total);
    if (off > 0.1 + 1e-9) p += 6 * Math.ceil((off - 0.1) * n);
  }
  if (round.filter(c => c.obituary).length > settings.obituaryMax) p += 5;
  return p;
}

// The owner's language ratio weighs more than the topic cap: it is their own setting (autonomy).
// Greedy picking can paint itself into a corner (for example when one language only has art left),
// so each round is built several times with different random choices and the one with fewest rule breaks is kept.
export function nextRound(pool, rawSettings, history = { rounds: [] }, taste = {}, seed = 1, tries = 30) {
  const settings = cleanSettings(rawSettings);
  const pickBest = (tasteNow, extra = () => 0) => {
    let best = null;
    for (let t = 0; t < tries; t++) {
      // The first try keeps the owner's ratio exactly; later tries may move one card (a small cost), so a move
      // is only chosen when the exact ratio cannot avoid breaking a rule.
      const { round, cap, prevTail, capOf, shifted } = buildRound(pool, settings, history, tasteNow, seed * 7919 + t, t > 0);
      const p = roundProblems(round, settings, cap, prevTail, capOf) + extra(round, cap) + shifted;
      if (!best || p < best.p) best = { round, p };
      if (p === 0) break;
    }
    return best.round;
  };
  const liked = Object.keys(taste).filter(t => taste[t] > 0);
  if (!liked.length) return pickBest(taste);
  // A like may bring a topic up to its cap, but never above what the same round would have without likes
  // (when the pool itself forces a topic over the cap, the like must not add to it).
  const plain = pickBest({});
  const base = {}; for (const c of plain) base[c.topic] = (base[c.topic] ?? 0) + 1;
  let capNow = Infinity;
  const over = (round, cap) => { capNow = cap; let p = 0; for (const t of liked) { const k = round.filter(c => c.topic === t).length; if (k > Math.max(cap, base[t] ?? 0)) p += k - Math.max(cap, base[t] ?? 0); } return p; };
  const withLikes = pickBest(taste, (round, cap) => 20 * over(round, cap));
  // If no try keeps the liked topics within bounds, this round ignores the likes.
  return over(withLikes, capNow) ? plain : withLikes;
}
