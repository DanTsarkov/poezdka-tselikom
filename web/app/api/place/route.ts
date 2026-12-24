import * as place from '@/lib/place.ts';
import { AiError } from '@/lib/gemini.ts';
import { readStay } from '@/lib/input.ts';
import { handle, Notice } from '@/lib/server.ts';

const TOPICS = { food: place.food, city: place.city, fun: place.fun };

export const POST = (req: Request) => handle(async () => {
  const q = await readStay(req), work = TOPICS[q.topic as keyof typeof TOPICS];
  if (!work) throw new Notice('Неизвестный раздел.');
  return work(q).catch(e => {
    console.error(e);
    throw e instanceof AiError || e instanceof SyntaxError ? new Notice('ИИ сейчас не ответил. Попробуйте ещё раз.') : e;
  });
});
