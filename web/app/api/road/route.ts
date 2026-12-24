import { call, placeProblem, refused } from '@/lib/mcp.ts';
import { findRoads } from '@/lib/road.ts';
import { readRoad } from '@/lib/input.ts';
import { Notice, stream } from '@/lib/server.ts';

export const POST = (req: Request) => {
  const asked = readRoad(req);
  return stream(async send => {
    const q = await asked;
    const { problems, ...road } = await findRoads(call, q, part => send({ part }));
    for (const p of problems) if (!refused(p.error)) console.warn(`Туту, ${p.mode}: ${p.error.message}`);
    const late = problems.filter(p => !refused(p.error)).map(p => p.mode);
    const known = !road.ways.length && !late.length && problems.map(p => placeProblem(p.error.message)).find(Boolean);
    if (known) throw new Notice(known);
    return { ...road, late };
  });
};
