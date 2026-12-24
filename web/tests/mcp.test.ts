import test from 'node:test';
import assert from 'node:assert/strict';
import { call, refused } from '../lib/mcp.ts';

const lost = "could not resolve destination='Казань' for railway: no place with this name";
const reply = (x: object) => new Response(JSON.stringify({ result: x }));
const fail = (text: string) => reply({ isError: true, content: [{ text }] });
const good = reply.bind(null, { content: [{ text: '{"offers":[1]}' }] });
const withFetch = async <T,>(answers: (() => Response)[], work: () => Promise<T>) => {
  const real = globalThis.fetch; let n = 0;
  globalThis.fetch = (async () => answers[Math.min(n++, answers.length - 1)]()) as typeof fetch;
  try { return [await work().catch(e => e), n] as const; } finally { globalThis.fetch = real; }
};

test('Туту случайно не узнал город: спрашиваем ещё раз', async () => {
  const [r, n] = await withFetch([() => fail(lost), () => fail(lost), good], () => call('search_rail', { t: 1 }));
  assert.deepEqual([r.offers, n], [[1], 3]);
});

test('города правда нет: после нескольких попыток отказ', async () => {
  const [e, n] = await withFetch([() => fail(lost)], () => call('search_rail', { t: 2 }));
  assert.match(e.message, /could not resolve/);
  assert.equal(n, 4);
  assert.equal(refused(e), true);
});

test('отказ по делу не повторяем, а молчание Туту отказом не считаем', async () => {
  const [e, n] = await withFetch([() => fail("railway cannot search destination='Суздаль'")], () => call('search_rail', { t: 3 }));
  assert.deepEqual([refused(e), n], [true, 1]);
  assert.equal(refused(new Error('plane: долго не отвечает')), false);
});
