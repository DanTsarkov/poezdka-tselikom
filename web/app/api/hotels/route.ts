import { call, placeProblem } from '@/lib/mcp.ts';
import { findHotels } from '@/lib/hotels.ts';
import { readStay } from '@/lib/input.ts';
import { Notice, stream } from '@/lib/server.ts';

export const POST = (req: Request) => {
  const asked = readStay(req);
  return stream(async send => {
    const { quick, ...q } = await asked;
    return findHotels(call, q, hotel => send({ hotel }), quick).catch(e => {
      const known = placeProblem(e.message);
      throw known ? new Notice(known) : e;
    });
  });
};
