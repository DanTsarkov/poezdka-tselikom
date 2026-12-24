// Клиент MCP Туту. Сервер без авторизации и сессий: каждый вызов отдельный POST.
import { hedge } from './wait.ts';

const URL_MCP = 'https://mcp.tutu.ru/mcp';
const TTL = 10 * 60_000, STALE = 20_000;
/** Отели обычно приходят за 1–5 секунд, самолёты за 2–4. Если Туту молчит дольше, спрашиваем ещё раз и берём первый ответ. */
const HEDGE: Record<string, number> = { search_hotels: 6000, search_avia: 9000 };

export class McpError extends Error {}
const BUSY = /did not answer|timeout|temporar|upstream/i, LOST = /could not resolve/i;
/** Туту ответил отказом по делу: туда не ездят или такого города нет. Молчание и сбой сети сюда не входят. */
export const refused = (e: unknown) => e instanceof McpError && !BUSY.test(e.message);

type Entry = { at: number; value: Promise<unknown>; ready?: boolean };
const store = globalThis as unknown as { __mcp?: Map<string, Entry> };
const cache = (store.__mcp ??= new Map<string, Entry>());

/** Ответ бывает обычным JSON или потоком событий с JSON внутри. */
export function parseRpc(text: string): any {
  const body = text.trimStart().startsWith('{') ? text
    : text.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5)).pop();
  if (!body) throw new McpError('Туту прислал пустой ответ');
  const rpc = JSON.parse(body);
  if (rpc.error) throw new McpError(rpc.error.message);
  const out = (rpc.result?.content ?? []).map((c: any) => c.text ?? '').join('');
  if (rpc.result?.isError) throw new McpError(out);
  return rpc.result?.structuredContent ?? JSON.parse(out);
}

async function request(name: string, args: Record<string, unknown>) {
  const res = await fetch(URL_MCP, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
    signal: AbortSignal.timeout(30_000),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Туту ответил кодом ${res.status}`);
  return parseRpc(await res.text());
}

export function call<T = any>(name: string, args: Record<string, unknown>): Promise<T> {
  const key = name + JSON.stringify(args), hit = cache.get(key);
  // К зависшему запросу новый не присоединяем, иначе «Повторить» ничего не меняет
  if (hit && Date.now() - hit.at < (hit.ready ? TTL : STALE)) return hit.value as Promise<T>;
  const ask = async () => {
    for (let n = 1; ; n++) {
      try { return await request(name, args); } catch (e) {
        // Отказ по делу повторять незачем, сбой повторяем один раз. А «не нашли город» Туту иногда отвечает случайно
        const tries = !refused(e) ? 2 : LOST.test((e as Error).message) ? 4 : 1;
        if (n >= tries) throw e;
        await new Promise(r => setTimeout(r, 400));
      }
    }
  };
  const value = HEDGE[name] ? hedge(ask, HEDGE[name]) : ask(), entry: Entry = { at: Date.now(), value };
  cache.set(key, entry);
  value.then(() => { entry.ready = true; }, () => { if (cache.get(key) === entry) cache.delete(key); });
  if (cache.size > 400) cache.delete(cache.keys().next().value!);
  return value as Promise<T>;
}

/** Ошибка разбора города понятными словами. null, если ошибка о другом. */
export function placeProblem(message: string): string | null {
  const city = message.match(/(?:origin|destination|city_name)='([^']+)'/)?.[1];
  if (!city) return null;
  if (/places share this name/.test(message)) return `Городов с названием «${city}» несколько. Допишите область, например «${city}, Тульская область».`;
  if (/no place with this name|could not resolve/.test(message)) return `Не нашли город «${city}». Проверьте название.`;
  return null;
}
