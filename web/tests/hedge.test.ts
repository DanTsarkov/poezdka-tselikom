import test from 'node:test';
import assert from 'node:assert/strict';
import { call } from '../lib/mcp.ts';

test('самолёты молчат дольше обычного: спрашиваем второй раз и берём первый ответ', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const real = globalThis.fetch; let n = 0;
  globalThis.fetch = (() => ++n === 1 ? new Promise(() => {}) : Promise.resolve(new Response(JSON.stringify({ result: { content: [{ text: '{"offers":[2]}' }] } })))) as typeof fetch;
  try {
    const r = call('search_avia', { t: 'hedge' });
    await new Promise(ok => setImmediate(ok));
    t.mock.timers.tick(8900);
    assert.equal(n, 1);
    t.mock.timers.tick(200);
    assert.deepEqual((await r).offers, [2]);
    assert.equal(n, 2);
  } finally { globalThis.fetch = real; }
});
