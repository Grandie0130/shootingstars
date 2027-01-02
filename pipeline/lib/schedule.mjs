// Diversity schedule (step 5): picks the next round of cards from a pool.
// No Node imports, so the web app can use the same file (step 11).
//
// pool item: { id, lang, topic, region, obituary? }
// settings:  config/schedule.json, possibly changed by the owner (read on every call,
//            so a change takes effect in the next round)
// history:   { rounds: [[id, ...], ...] }  earlier rounds, newest last
// taste:     { topic: weight }  from "more / less" taps; weight 0..1
// seed:      number, for repeatable tests

export function normRegion(raw) {
  const r = String(raw ?? '').toLowerCase().split(/[,(;/]/)[0].trim();
  const alias = { thai: 'thailand', siam: 'thailand', persian: 'iran', persia: 'iran', qajar: 'iran', safavid: 'iran', 'united states': 'usa', 'united states of america': 'usa', us: 'usa', american: 'usa', japanese: 'japan', french: 'france', 'united kingdom': 'uk', england: 'uk', british: 'uk', afghan: 'afghanistan' };
  return alias[r] ?? (r || 'unknown');
}

function rng(seed) { let s = (seed >>> 0) || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

// Cards per language: largest remainder on the owner's ratio; languages with too few cards give their share to the others.
export function langQuota(settings, available) {
  const n = settings.roundSize;
  const ratio = { ...settings.langRatio };
  const total = Object.values(ratio).reduce((a, b) => a + b, 0) || 1;
  const raw = Object.entries(ratio).map(([l, r]) => [l, (r / total) * n]);
  const q = Object.fromEntries(raw.map(([l, x]) => [l, Math.floor(x)]));
  let left = n - Object.values(q).reduce((a, b) => a + b, 0);
  for (const [l] of raw.sort((a, b) => (b[1] % 1) - (a[1] % 1))) { if (left <= 0) break; q[l]++; left--; }
  const have = l => available.filter(c => c.lang === l).length;
  let spare = 0;
  for (const l of Object.keys(q)) if (q[l] > have(l)) { spare += q[l] - have(l); q[l] = have(l); }
  while (spare > 0) {
    const l = Object.keys(q).filter(k => have(k) > q[k]).sort((a, b) => (ratio[b] ?? 0) - (ratio[a] ?? 0))[0];
    if (!l) break;
    q[l]++; spare--;
  }
  return q;
}

function buildRound(pool, settings, history, taste, seed) {
  const rand = rng(seed);
  // How many rounds ago each card was shown (Infinity = never). Cards shown in the last
  // avoidRepeatRounds rounds come back only when their language has run out of fresh cards,
  // oldest first: a repeat is a review, better than breaking the owner's language ratio.
  const ago = new Map();
  history.rounds.forEach((r, i) => r.forEach(id => ago.set(id, history.rounds.length - i)));
  const all = pool.map(c => ({ ...c, region: normRegion(c.region), ago: ago.get(c.id) ?? Infinity }));
  const fresh = all.filter(c => c.ago > settings.avoidRepeatRounds);
  const quota = langQuota(settings, all);
  const freshCount = l => fresh.filter(c => c.lang === l).length;
  const available = all.filter(c => c.ago > settings.avoidRepeatRounds || freshCount(c.lang) < (quota[c.lang] ?? 0));
  // Topic cap from every topic in the pool (not only the fresh ones), so it does not loosen as cards are used up.
  const topics = [...new Set(all.map(c => c.topic))];
  const cap = Math.max(1, Math.floor(settings.roundSize * (1 / Math.max(topics.length, 1) + settings.boostCapPoints)));
  const recentRegions = new Set(history.rounds.slice(-4).flat().map(id => pool.find(c => c.id === id)?.region).filter(Boolean).map(normRegion));
  const home = new Set(settings.homeRegions), none = new Set(settings.noRegion);
  const round = [], count = {}, used = new Set();
  let obits = 0;
  for (let i = 0; i < settings.roundSize; i++) {
    const last2 = round.slice(-settings.maxRun).map(c => c.topic);
    const blocked = last2.length === settings.maxRun && last2.every(t => t === last2[0]) ? last2[0] : null;
    const ok = c => !used.has(c.id) && (quota[c.lang] ?? 0) > 0 && (count[c.topic] ?? 0) < cap && c.topic !== blocked && !(c.obituary && obits >= settings.obituaryMax);
    let cands = available.filter(ok);
    // When the rules cannot all be met, give way in this order: the topic cap (keeping the no-run rule), then the language quota.
    if (!cands.length) cands = available.filter(c => !used.has(c.id) && (quota[c.lang] ?? 0) > 0 && c.topic !== blocked && !(c.obituary && obits >= settings.obituaryMax));
    if (!cands.length) cands = available.filter(c => !used.has(c.id) && c.topic !== blocked && (count[c.topic] ?? 0) < cap);
    if (!cands.length) cands = all.filter(c => !used.has(c.id) && c.topic !== blocked);
    if (!cands.length) break;
    const roundRegions = new Set(round.map(c => c.region));
    const score = c => {
      let s = -1.5 * (count[c.topic] ?? 0);                       // spread topics
      s += 1.2 * Math.min(1, Math.max(0, taste[c.topic] ?? 0));   // liked topics come a little earlier
      if (!none.has(c.region) && !home.has(c.region) && !recentRegions.has(c.region) && !roundRegions.has(c.region)) s += 2;  // a region not seen lately
      else if (!none.has(c.region) && !roundRegions.has(c.region)) s += 0.5;
      if (c.ago <= settings.avoidRepeatRounds) s -= 3 - Math.min(2, c.ago / settings.avoidRepeatRounds * 2);  // repeats last, oldest first
      return s + rand();
    };
    const pick = cands.reduce((a, b) => (score(b) > score(a) ? b : a));
    round.push(pick); used.add(pick.id);
    count[pick.topic] = (count[pick.topic] ?? 0) + 1;
    quota[pick.lang] = (quota[pick.lang] ?? 0) - 1;
    if (pick.obituary) obits++;
  }
  return { round, cap, all };
}

// Rule breaks in a round (0 = all rules met). Used to choose the best of several tries.
export function roundProblems(round, settings, cap) {
  let p = 0;
  const n = round.length, count = {};
  for (const c of round) count[c.topic] = (count[c.topic] ?? 0) + 1;
  if (n < settings.roundSize) p += 10 * (settings.roundSize - n);
  if (Object.keys(count).length < settings.minTopics) p += 5;
  for (const k of Object.values(count)) if (k > cap) p += 3 * (k - cap);
  for (let i = settings.maxRun; i < n; i++) if (round.slice(i - settings.maxRun, i + 1).every(c => c.topic === round[i].topic)) p += 5;
  const total = Object.values(settings.langRatio).reduce((a, b) => a + b, 0) || 1;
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
export function nextRound(pool, settings, history = { rounds: [] }, taste = {}, seed = 1, tries = 30) {
  let best = null;
  for (let t = 0; t < tries; t++) {
    const { round, cap } = buildRound(pool, settings, history, taste, seed * 7919 + t);
    const p = roundProblems(round, settings, cap);
    if (!best || p < best.p) best = { round, p };
    if (p === 0) break;
  }
  return best.round;
}
