import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Source } from './types.ts';

const API = 'https://generativelanguage.googleapis.com/v1beta/models/';
const SEARCH_MODELS = ['gemini-3.8-flash', 'gemini-3.7-flash'];   // ищут в Google
const SORT_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash']; // раскладывают по полям
const DAY = 24 * 3600_000;
const CACHE = path.join(process.cwd(), '.cache');

export class AiError extends Error {}

let key: Promise<string> | undefined;
/** Ключ из окружения или из файла .vars рядом с проектом. В браузер не уходит. */
const apiKey = () => (key ??= (async () => {
  const env = process.env.GEMINI_API_KEY?.trim();
  if (env) return env;
  for (const dir of ['.', '..']) {
    const text = await readFile(path.resolve(dir, '.vars'), 'utf8').catch(() => '');
    const found = text.match(/^\s*gemini_key\s*=\s*["']?([^"'\s]+)/im)?.[1];
    if (found) return found;
  }
  key = undefined;
  throw new AiError('Нет ключа Gemini: добавьте gemini_key в файл .vars');
})());

async function generate(models: string[], body: object, timeout: number): Promise<any> {
  const secret = await apiKey();
  let last = 'нет ответа';
  for (const model of models) {
    try {
      const res = await fetch(`${API}${model}:generateContent`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': secret },
        body: JSON.stringify(body), signal: AbortSignal.timeout(timeout), cache: 'no-store',
      });
      const json = await res.json();
      if (res.ok && json.candidates?.[0]?.content?.parts) return json.candidates[0];
      last = `${model}: ${json.error?.message ?? json.candidates?.[0]?.finishReason ?? res.status}`;
    } catch (e) {
      last = `${model}: ${(e as Error).message}`;
    }
  }
  throw new AiError(last.replaceAll(secret, '***')); // текст ошибки уходит в журнал, ключа в нём быть не должно
}
const textOf = (c: any): string => c.content.parts.filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('');

/** Ставит в текст номера источников [1], [2]. Google отдаёт позиции в байтах UTF-8. */
export function withMarks(text: string, supports: any[] = []): string {
  let buf = Buffer.from(text, 'utf8');
  for (const s of [...supports].sort((a, b) => (b.segment?.endIndex ?? 0) - (a.segment?.endIndex ?? 0))) {
    const at = s.segment?.endIndex, refs = s.groundingChunkIndices ?? [];
    if (at == null || !refs.length) continue;
    buf = Buffer.concat([buf.subarray(0, at), Buffer.from(` [${refs.slice(0, 2).map((n: number) => n + 1).join('][')}]`), buf.subarray(at)]);
  }
  return buf.toString('utf8');
}

/** Свободный вопрос с поиском Google. Формат JSON здесь не просим: с ним модель поиск не включает. */
export async function research(question: string): Promise<{ text: string; sources: Source[] }> {
  const ask = (models: string[]) => generate(models, {
    contents: [{ role: 'user', parts: [{ text: question }] }],
    tools: [{ google_search: {} }],
    generationConfig: { thinkingConfig: { thinkingLevel: 'low' } },
  }, 40_000);
  let c = await ask(SEARCH_MODELS);
  if (!c.groundingMetadata?.groundingChunks?.length) c = await ask([...SEARCH_MODELS].reverse()).catch(() => c);
  const g = c.groundingMetadata ?? {};
  return {
    text: withMarks(textOf(c), g.groundingSupports),
    sources: (g.groundingChunks ?? []).map((x: any) => ({ title: x.web?.title ?? 'источник', url: x.web?.uri ?? '' })),
  };
}

export async function structured<T>(prompt: string, schema: object): Promise<T> {
  const c = await generate(SORT_MODELS, {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema, temperature: 0 },
  }, 25_000);
  return JSON.parse(textOf(c)) as T;
}

const running = new Map<string, Promise<unknown>>();
/** Ответы ИИ держим сутки на диске: повторный поиск мгновенный и не тратит квоту. */
export async function cached<T>(name: string, make: () => Promise<T>): Promise<T> {
  const id = createHash('sha256').update(name).digest('hex').slice(0, 24), file = path.join(CACHE, id + '.json');
  const active = running.get(id);
  if (active) return active as Promise<T>;
  const work = (async () => {
    const saved = await readFile(file, 'utf8').then(JSON.parse).catch(() => null);
    if (saved && Date.now() - saved.at < DAY) return saved.value as T;
    const value = await make();
    await mkdir(CACHE, { recursive: true }).then(() => writeFile(file, JSON.stringify({ at: Date.now(), value }))).catch(() => {});
    return value;
  })();
  running.set(id, work);
  try { return await work; } finally { running.delete(id); }
}
