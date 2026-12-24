import { NextResponse } from 'next/server';

/** Ошибка, текст которой можно показать человеку. */
export class Notice extends Error {}

const say = (e: unknown) => {
  const notice = e instanceof Notice;
  if (!notice) console.error(e);
  return { error: notice ? e.message : 'Не получилось загрузить. Попробуйте ещё раз.', status: notice ? 422 : 502 };
};

export const handle = async (work: () => Promise<unknown>) => {
  try {
    return NextResponse.json(await work());
  } catch (e) {
    const { error, status } = say(e);
    return NextResponse.json({ error }, { status });
  }
};

/** Ответ строками JSON: каждую часть отправляем, как только она готова. Последняя строка — итог (done) или ошибка (error). */
export const stream = (work: (send: (part: object) => void) => Promise<unknown>) => {
  const text = new TextEncoder();
  const body = new ReadableStream({
    async start(out) {
      const send = (part: object) => { try { out.enqueue(text.encode(JSON.stringify(part) + '\n')); } catch { /* страницу уже закрыли */ } };
      try { send({ done: await work(send) }); } catch (e) { send({ error: say(e).error }); }
      try { out.close(); } catch { /* страницу уже закрыли */ }
    },
  });
  // no-transform: сжатие копило бы строки и отдавало их разом
  return new Response(body, { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store, no-transform' } });
};
