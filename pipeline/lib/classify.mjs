// Layer 2 of the content filter: a model reads items that passed the word rules and
// says keep or drop, with a reason. Policy and limits come from config/filter-rules.json.
// Without ANTHROPIC_API_KEY, or past the daily cap, items are returned as "unchecked".
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';

const Verdicts = z.object({
  verdicts: z.array(z.object({
    id: z.string(),
    keep: z.boolean(),
    reason: z.enum(['ok', 'war', 'politics', 'abuse', 'advertising', 'off-topic']),
    note: z.string(),
  })),
});

function system(policy) {
  return `You screen items for an aesthetics and language-learning feed (art, design, architecture, interiors, photography, film as art, astronomy).
Drop an item if its main subject is any of:
${policy.block.map(b => `- ${b}`).join('\n')}
Keep items whose main subject is:
${policy.keep.map(k => `- ${k}`).join('\n')}
${policy.mentionsAreFine}
Judge the main subject, not single words: a war memorial designed as architecture, a poster exhibition, or a film about history is kept; a news story about a war, a vote or an arrest is dropped even if it happens at a museum.
Items may be in English, Japanese, Thai or Persian. Return one verdict per id, reason "ok" when kept, and a short English note.`;
}

export async function classify(items, filter, { apiKey = process.env.ANTHROPIC_API_KEY } = {}) {
  const lim = filter.limits;
  const out = new Map();
  if (!apiKey) { for (const it of items) out.set(it.id, { keep: true, reason: 'unchecked', note: 'no API key' }); return { verdicts: out, calls: 0 }; }
  const client = new Anthropic({ apiKey });
  const todo = items.slice(0, lim.maxItemsPerDay);
  for (const it of items.slice(lim.maxItemsPerDay)) out.set(it.id, { keep: true, reason: 'unchecked', note: 'daily cap reached' });
  let calls = 0;
  for (let i = 0; i < todo.length; i += lim.itemsPerCall) {
    const batch = todo.slice(i, i + lim.itemsPerCall);
    if (calls >= lim.maxCallsPerDay) { for (const it of batch) out.set(it.id, { keep: true, reason: 'unchecked', note: 'call cap reached' }); continue; }
    calls++;
    try {
      const resp = await client.messages.parse({
        model: lim.model,
        max_tokens: 4000,
        output_config: { format: zodOutputFormat(Verdicts) },
        system: system(filter.policy),
        messages: [{ role: 'user', content: JSON.stringify(batch.map(it => ({ id: it.id, lang: it.lang, title: String(it.title).slice(0, 300), summary: String(it.summary ?? it.text ?? '').slice(0, 600), categories: (it.categories ?? []).slice(0, 6) }))) }],
      });
      const got = new Map((resp.parsed_output?.verdicts ?? []).map(v => [v.id, v]));
      for (const it of batch) {
        const v = got.get(it.id);
        out.set(it.id, v ? { keep: v.keep, reason: v.reason, note: String(v.note).slice(0, 200) } : { keep: true, reason: 'unchecked', note: 'no verdict returned' });
      }
    } catch (e) {
      for (const it of batch) out.set(it.id, { keep: true, reason: 'unchecked', note: `model call failed: ${String(e.message).slice(0, 120)}` });
    }
  }
  return { verdicts: out, calls };
}
