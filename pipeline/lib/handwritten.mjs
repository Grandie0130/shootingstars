// Stand-in for the model while building and testing: no API call, ever.
// Each request is keyed by a hash of its instructions and material. If MODEL_ANSWERS/answers/<key>.json exists
// (written by hand, by Claude in the working conversation), it is returned as the model's answer; otherwise the
// request is saved to MODEL_ANSWERS/todo/<key>.json for someone to answer, and the call fails like a model error.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const handwrittenDir = () => process.env.MODEL_ANSWERS || '';

export function handwrittenClient(dir = handwrittenDir()) {
  const answer = (req) => {
    const user = req.messages.map(m => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join('\n');
    const key = createHash('sha256').update(`${req.system}\n\n${user}`).digest('hex').slice(0, 16);
    const file = join(dir, 'answers', `${key}.json`);
    if (!existsSync(file)) {
      mkdirSync(join(dir, 'todo'), { recursive: true });
      writeFileSync(join(dir, 'todo', `${key}.json`), JSON.stringify({ key, system: req.system, user, schema: req.output_config?.format?.schema ?? null }, null, 1) + '\n');
      throw new Error(`no hand-written answer yet (${key})`);
    }
    const text = readFileSync(file, 'utf8');
    return { content: [{ type: 'text', text }], parsed_output: JSON.parse(text), stop_reason: 'end_turn', usage: { input_tokens: 0, output_tokens: 0 } };
  };
  return { messages: { create: async (req) => answer(req), parse: async (req) => answer(req) } };
}
