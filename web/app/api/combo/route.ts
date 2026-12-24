import { call } from '@/lib/mcp.ts';
import { findCombos } from '@/lib/road.ts';
import { hubs } from '@/lib/place.ts';
import { readRoad } from '@/lib/input.ts';
import { handle } from '@/lib/server.ts';

export const POST = (req: Request) => handle(async () => {
  const { via, ...q } = await readRoad(req);
  return findCombos(call, q, via ? [via] : await hubs(q.from, q.to));
});
