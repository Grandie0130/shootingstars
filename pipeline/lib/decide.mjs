// Combines layer 1 (word lists) and layer 2 (model verdict) into one decision.
// Used by the daily gatherer and by the step 4 test, so both follow the same rule.
import { FLAG_REASONS } from './rules.mjs';
export function decide({ sourceId, layer1, match }, verdict, filter) {
  const checked = verdict && verdict.reason !== 'unchecked';
  const hold = (filter.whenModelUnavailable?.holdSources ?? []).includes(sourceId);
  const word = match ? ` "${String(match).slice(0, 40)}"` : '';
  if (layer1 && !FLAG_REASONS.has(layer1)) return { keep: false, layer: 1, reason: `${layer1}${word}` };
  if (layer1) {
    if (!checked) return { keep: false, layer: 1, reason: `${layer1}${word} (model check not available${verdict?.note ? `: ${verdict.note}` : ''})` };
    return verdict.keep ? { keep: true, check: `model kept it after the word list flagged${word}` } : { keep: false, layer: '1+2', reason: `${verdict.reason}: ${verdict.note}` };
  }
  if (checked) return verdict.keep ? { keep: true, check: 'model' } : { keep: false, layer: 2, reason: `${verdict.reason}: ${verdict.note}` };
  if (hold) return { keep: false, held: true, layer: 2, reason: `held: news-type source and model check not available${verdict?.note ? ` (${verdict.note})` : ''}; tried again next run` };
  return { keep: true, check: 'word list only' };
}
