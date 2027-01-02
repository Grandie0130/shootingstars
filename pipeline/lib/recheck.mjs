// Applies today's word lists again to items gathered earlier (rules may have changed since).
// Items the current lists would drop are left out. A politics or abuse word only drops an item
// if that word was not already in view when the model judged it (the item's `flagged` field).
import { dropReason, FLAG_REASONS } from './rules.mjs';

export function recheck(items, cfg) {
  const srcs = new Map([...(cfg.text ?? []), ...(cfg.sky ?? [])].map(s => [s.id, s]));
  const kept = [], dropped = [];
  for (const it of items) {
    const src = srcs.get(it.sourceId);
    if (!src) { dropped.push({ title: it.title, reason: 'source no longer in the settings', match: it.sourceId }); continue; }   // removed sources do not come back unchecked
    const detail = {};
    const r = dropReason(src, it, cfg, detail);
    if (!r || (FLAG_REASONS.has(r) && it.flagged && detail.match && it.flagged.toLowerCase() === detail.match.toLowerCase())) kept.push(it);
    else dropped.push({ title: it.title, reason: r, match: detail.match });
  }
  return { kept, dropped };
}
