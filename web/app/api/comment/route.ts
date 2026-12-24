import { comment } from '@/lib/place.ts';
import { handle } from '@/lib/server.ts';

export const POST = (req: Request) => handle(async () => {
  const text = String((await req.json()).text ?? '').trim();
  return text ? comment(text) : {};
});
