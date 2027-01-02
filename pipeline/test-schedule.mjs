// Step 5 check: builds 30 rounds from gathered data and checks the diversity rules.
// Usage: node pipeline/test-schedule.mjs <raw day file> [more day files...]
import { readFileSync } from 'node:fs';
import { nextRound, normRegion } from './lib/schedule.mjs';
import { museumTopic } from './lib/museum-topic.mjs';
import { loadConfig } from './lib/config.mjs';
import { recheck } from './lib/recheck.mjs';
import { dropReason } from './lib/rules.mjs';
const cfg = loadConfig();
const settings = JSON.parse(readFileSync(new URL('../config/schedule.json', import.meta.url), 'utf8'));
const files = process.argv.slice(2).filter(a => !a.startsWith('--'));
// Only items that passed the content check (they carry `check`); --include-unchecked for data gathered before the check existed.
const anyCheck = process.argv.includes('--include-unchecked');
if (!files.length) { console.error('give one or more raw day files'); process.exit(2); }
// A newer day's "dropped" overrides an older day's "kept" for the same link (newest judgement wins).
const droppedLater = new Map();
for (const f of files) { const d = JSON.parse(readFileSync(f, 'utf8')); for (const x of d.filtered ?? []) if (x.url && !String(x.reason).startsWith('held:')) { const prev = droppedLater.get(x.url) ?? ''; if (String(d.date ?? '') > prev) droppedLater.set(x.url, String(d.date ?? '')); } }
const newerDrop = (url, date) => droppedLater.has(url) && String(droppedLater.get(url)) >= String(date ?? '');
const pool = [];
for (const f of files) {
  const d = JSON.parse(readFileSync(f, 'utf8'));
  const { kept, dropped } = recheck((d.items ?? []).filter(x => (anyCheck || x.check) && !newerDrop(x.url, d.date)), cfg);
  for (const x of dropped) console.log(`rechecked out: ${x.reason} "${x.match}" | ${String(x.title).slice(0, 70)}`);
  for (const it of kept) pool.push({ id: it.id, lang: it.lang, topic: it.topic ?? it.topics?.[0] ?? 'art', region: it.region ?? 'unknown', obituary: !!it.obituary, title: it.title });
  const museumSrc = { id: 'museum', lang: 'en' };
  for (const m of (d.museums ?? []).filter(x => (anyCheck || x.check) && !newerDrop(x.source, d.date) && !dropReason(museumSrc, { title: x.title, summary: '', categories: [] }, cfg))) pool.push({ museum: true, id: m.id, lang: m.lang, topic: museumTopic(m.title), region: m.region ?? 'unknown', title: m.title });
}
const ids = new Set(); const uniq = pool.filter(c => !ids.has(c.id) && ids.add(c.id));
const count = (a, k) => a.reduce((m, c) => (m[c[k]] = (m[c[k]] ?? 0) + 1, m), {});
console.log(`pool: ${uniq.length} cards; languages ${JSON.stringify(count(uniq, 'lang'))}; topics ${JSON.stringify(count(uniq, 'topic'))}`);
console.log(`regions: ${JSON.stringify(Object.entries(count(uniq.map(c => ({ r: normRegion(c.region) })), 'r')).sort((a, b) => b[1] - a[1]).slice(0, 15))}`);

let fails = 0;
const fail = m => { fails++; console.log(`FAIL ${m}`); };
function run(n, s, taste = {}, change) {
  const history = { rounds: [] }, rounds = [];
  for (let i = 0; i < n; i++) {
    const cur = change && i >= change.at ? { ...s, ...change.settings } : s;
    const r = nextRound(uniq, cur, history, taste, 1000 + i);
    // The same round without likes (same history), to see what a like added.
    const plain = Object.keys(taste).length ? nextRound(uniq, cur, history, {}, 1000 + i) : r;
    history.rounds.push(r.map(c => c.id)); rounds.push({ r, s: cur, plain });
  }
  return rounds;
}
const home = new Set(settings.homeRegions), none = new Set(settings.noRegion);
const rounds = run(30, settings);
rounds.forEach(({ r, s }, i) => {
  if (r.length !== s.roundSize) fail(`round ${i + 1}: ${r.length} cards, want ${s.roundSize}`);
  const topics = new Set(r.map(c => c.topic));
  if (topics.size < s.minTopics) fail(`round ${i + 1}: only ${topics.size} topics`);
  for (let k = s.maxRun; k < r.length; k++) if (r.slice(k - s.maxRun, k + 1).every(c => c.topic === r[k].topic)) fail(`round ${i + 1}: topic ${r[k].topic} more than ${s.maxRun} in a row at card ${k + 1}`);
  const langs = count(r, 'lang');
  for (const [l, want] of Object.entries(s.langRatio)) { const got = (langs[l] ?? 0) / r.length; if (Math.abs(got - want) > 0.1 + 1e-9) fail(`round ${i + 1}: ${l} ${(got * 100).toFixed(0)}%, want ${want * 100}% ±10`); }
  if (r.filter(c => c.obituary).length > s.obituaryMax) fail(`round ${i + 1}: too many obituaries`);
  if (r.filter(c => c.museum).length > s.museumMax) fail(`round ${i + 1}: ${r.filter(c => c.museum).length} museum objects, at most ${s.museumMax}`);
  const tl = r.map(c => String(c.title).toLowerCase()); if (new Set(tl).size < tl.length) fail(`round ${i + 1}: two cards with the same title`);
  if (i > 0) { const seq = [...rounds[i - 1].r.slice(-s.maxRun), ...r.slice(0, s.maxRun)]; for (let k = s.maxRun; k < seq.length; k++) if (seq.slice(k - s.maxRun, k + 1).every(c => c.topic === seq[k].topic)) fail(`rounds ${i}→${i + 1}: topic ${seq[k].topic} more than ${s.maxRun} in a row across the stop point`); }
});
for (let i = 0; i + 5 <= rounds.length; i++) {
  const other = new Set(rounds.slice(i, i + 5).flatMap(x => x.r).map(c => normRegion(c.region)).filter(g => !home.has(g) && !none.has(g)));
  if (other.size < 3) fail(`rounds ${i + 1}-${i + 5}: only ${other.size} regions outside ${[...home].join('/')}: ${[...other].join(', ')}`);
}
// Liked topics may gain at most boostCapPoints over the same rounds without likes.
for (const t of Object.keys(count(uniq, 'topic'))) {
  const share = rs => rs.flatMap(x => x.r).filter(c => c.topic === t).length / rs.flatMap(x => x.r).length;
  const base = share(rounds), liked = share(run(30, settings, { [t]: 1 }));
  const likedRuns = run(30, settings, { [t]: 1 });
  const k = (r) => r.filter(c => c.topic === t).length;
  const perRoundMax = Math.max(...likedRuns.map(x => k(x.r) / x.r.length));
  const even = 1 / Object.keys(count(uniq, 'topic')).length;
  // A like may fill a topic up to even share + boostCapPoints; beyond that only if the same round without likes already had that many.
  const over = likedRuns.filter(x => k(x.r) / x.r.length > even + settings.boostCapPoints + 1e-9 && k(x.r) > k(x.plain));
  const baseRoundMax = Math.max(...rounds.map(x => k(x.r) / x.r.length));
  console.log(`like ${t}: share ${(base * 100).toFixed(0)}% → ${(liked * 100).toFixed(0)}%; most in one round ${(baseRoundMax * 100).toFixed(0)}% → ${(perRoundMax * 100).toFixed(0)}% (even share ${(even * 100).toFixed(0)}%); rounds where the like went over the cap: ${over.length}`);
  if (liked - base > settings.boostCapPoints + 1e-9) fail(`liking ${t} raised its share by ${((liked - base) * 100).toFixed(0)} points`);
  if (over.length) fail(`liking ${t}: ${over.length} round(s) went over the cap because of the like`);
}
// A language set to 0% never appears.
for (const l of Object.keys(settings.langRatio)) {
  const zero = { ...settings, langRatio: { ...settings.langRatio, [l]: 0 } };
  const n = run(30, zero).flatMap(x => x.r).filter(c => c.lang === l).length;
  console.log(`${l} set to 0%: ${n} card(s) in 30 rounds`);
  if (n) fail(`${l} set to 0% still shows ${n} card(s)`);
}
// "Less of this" (taste -1) must lower a topic's share.
for (const t of Object.keys(count(uniq, 'topic'))) {
  const share = rs => rs.flatMap(x => x.r).filter(c => c.topic === t).length / rs.flatMap(x => x.r).length;
  const base = share(rounds), less = share(run(30, settings, { [t]: -1 }));
  console.log(`less ${t}: share ${(base * 100).toFixed(0)}% → ${(less * 100).toFixed(0)}%`);
  if (base > 0.05 && less >= base) fail(`"less" of ${t} did not lower its share`);
}
// The owner changes the language ratio after round 10: round 11 must follow it.
const changed = { en: 0.1, ja: 0.1, th: 0.4, fa: 0.4 };
const after = run(12, settings, {}, { at: 10, settings: { langRatio: changed } });
const l11 = count(after[10].r, 'lang');
console.log(`after the owner changes the ratio to ${JSON.stringify(changed)}: round 10 ${JSON.stringify(count(after[9].r, 'lang'))}, round 11 ${JSON.stringify(l11)}`);
for (const [l, want] of Object.entries(changed)) if (Math.abs((l11[l] ?? 0) / after[10].r.length - want) > 0.1 + 1e-9) fail(`round 11 after the change: ${l} not at ${want * 100}% ±10`);
{ const seen = new Set(); let rep = 0; for (const { r } of rounds) { for (const c of r) { if (seen.has(c.id)) rep++; seen.add(c.id); } }
  const never = uniq.filter(c => !seen.has(c.id) && Object.keys(settings.langRatio).includes(c.lang)).length;
  console.log(`repeats: ${rep} of ${rounds.length * settings.roundSize} cards over 30 rounds were shown before (pool ${uniq.length} cards); cards in the pool never shown: ${never}`);
  if (never > 0 && rep > 0) fail(`${never} cards were never shown while ${rep} repeats were used`); }
console.log('sample round 1:'); for (const c of rounds[0].r) console.log(`  ${c.lang} ${c.topic.padEnd(12)} ${normRegion(c.region).padEnd(12)} ${String(c.title).slice(0, 60)}`);
console.log(`${fails ? 'FAILED' : 'ok'}: 30 rounds checked, ${fails} problem(s)`);
process.exitCode = fails ? 1 : 0;
