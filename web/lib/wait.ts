// Сколько ждать Туту: один зависший запрос не должен держать всё остальное.

export const patient = <T,>(work: Promise<T>, ms: number, name: string): Promise<T> => {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([work, new Promise<T>((_, no) => { timer = setTimeout(() => no(new Error(`${name}: долго не отвечает`)), ms); })]).finally(() => clearTimeout(timer));
};

/** Ждём все ответы, но после первого удачного остальные недолго. Кто не успел или сломался, тот undefined. */
export const soon = <T,>(work: Promise<T>[], limit: number, grace: number) => new Promise<(T | undefined)[]>(done => {
  const got: (T | undefined)[] = work.map(() => undefined);
  let left = work.length;
  const end = () => { clearTimeout(timer); done([...got]); };
  let timer = setTimeout(end, limit);
  work.forEach((w, i) => w.then(v => { got[i] = v; if (v) { clearTimeout(timer); timer = setTimeout(end, grace); } }, () => {}).then(() => { if (!--left) end(); }));
});

/** Если ответа нет дольше обычного, спрашиваем ещё раз и берём первый удачный. */
export const hedge = <T,>(ask: () => Promise<T>, after: number) => new Promise<T>((ok, no) => {
  let live = 1;
  const run = () => ask().then(v => { clearTimeout(timer); ok(v); }, e => { if (!--live) { clearTimeout(timer); no(e); } });
  const timer = setTimeout(() => { live++; run(); }, after);
  run();
});
