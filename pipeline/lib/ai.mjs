// Claude does two jobs: pick today's stories, then write each one in four languages.
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';

// Claude Haiku 5.5 keeps the daily cost to cents. Set CLAUDE_MODEL to use another model.
const MODEL = process.env.CLAUDE_MODEL || 'claude-haiku-5-5';
const client = new Anthropic();

const Picks = z.object({
  picks: z.array(z.object({
    id: z.string(),
    role: z.enum(['cover', 'plate', 'dispatch']),
    duplicates: z.array(z.string()),
    topics: z.array(z.string()),
  })),
});

const Four = z.object({ zh: z.string(), en: z.string(), ja: z.string(), ko: z.string() });
const Written = z.object({ title: Four, summary: Four, pull: Four });

const SELECT_SYSTEM = `You are the picture editor of SIDEREAL, a daily astronomy magazine read by curious beginners in Taiwan, Japan, Korea and English-speaking countries.
From the candidate items, build today's issue:
- Keep only astronomy and space: the sky, the Sun, planets, stars, galaxies, cosmology, telescopes, space missions and spaceflight. Drop everything else (AI, business, Earth-only science with no space angle, local politics).
- role "cover": exactly one item, the most beautiful or remarkable one. It must have hasImage true.
- role "plate": 2 to 5 further items with hasImage true, chosen for striking pictures.
- role "dispatch": 3 to 8 news items, with or without images. Prefer a mix of source languages when quality allows.
- If two or more candidates report the same story, pick the best one and list the others' ids in "duplicates".
- "topics": ids from the topic list that the item fits (may be empty). Items that fit a topic are worth preferring.
- Never invent ids. Use each id at most once across picks and duplicates.`;

const WRITE_SYSTEM = `You write for SIDEREAL, a daily astronomy magazine for curious beginners. Given one source item, write it in four languages.
Rules:
- Use only facts stated in the source text. Do not add numbers, dates, names or claims that are not there. If the source is thin, write less.
- zh is Traditional Chinese as written in Taiwan (繁體中文，台灣用語). ja is natural Japanese. ko is natural Korean. en is plain English.
- title: a magazine headline, at most 26 CJK characters or 12 English words. No clickbait, no emoji.
- summary: 2 or 3 short sentences that say what happened and why it is interesting. Explain one technical term in passing if needed.
- pull: one short, quotable sentence drawn from the summary's meaning (no new facts), at most 30 CJK characters or 16 English words.
- Keep proper names recognisable: give the common local form, e.g. 詹姆斯·韋伯太空望遠鏡 / ジェームズ・ウェッブ宇宙望遠鏡 / 제임스 웹 우주망원경.`;

function check(resp, what) {
  if (resp.stop_reason === 'refusal') throw new Error(`${what}: model declined`);
  if (resp.stop_reason === 'max_tokens') throw new Error(`${what}: output cut off`);
  if (!resp.parsed_output) throw new Error(`${what}: no parsed output`);
  return resp.parsed_output;
}

export async function selectItems(candidates, topics) {
  const list = candidates.map((c) => ({ id: c.id, source: c.source, lang: c.lang, title: c.title, text: c.text.slice(0, 400), hasImage: !!c.image || c.mayShowImage, published: c.published.slice(0, 10) }));
  const resp = await client.messages.parse({
    model: MODEL,
    max_tokens: 8000,
    output_config: { effort: 'medium', format: zodOutputFormat(Picks) },
    system: SELECT_SYSTEM,
    messages: [{ role: 'user', content: `Topics:\n${JSON.stringify(topics.map((t) => ({ id: t.id, name: t.name.en, keywords: t.keywords })))}\n\nCandidates:\n${JSON.stringify(list)}` }],
  });
  return check(resp, 'select').picks;
}

export async function writeItem(item) {
  const resp = await client.messages.parse({
    model: MODEL,
    max_tokens: 6000,
    output_config: { effort: 'medium', format: zodOutputFormat(Written) },
    system: WRITE_SYSTEM,
    messages: [{ role: 'user', content: `Source (${item.source}, language: ${item.lang}):\nTitle: ${item.title}\nText: ${item.text}` }],
  });
  return check(resp, `write ${item.id}`);
}

export const modelName = MODEL;
