// Что ещё грузится. Пока грузится хоть что-то из включённого, итоговую сумму не показываем.
import type { Data, State } from './types.ts';
import { hotelKey, hotelOf, stayOf } from './calc.ts';

export type Load = 'load' | 'ok' | string;     // строка — текст ошибки
export type PlaceLoads = Record<'food' | 'city' | 'fun', Load>;
export type Stage = 'road' | 'stay' | 'food' | 'city' | 'fun';
const NAMES: Record<Stage, string> = { road: 'рейсы', stay: 'отель', food: 'еду', city: 'транспорт', fun: 'досуг' };

/** left — этапы, которых ждём; missing — закончились без результата, в сумму не вошли. */
export function progress(d: Data, s: State, loads: PlaceLoads, hotelLoad: Load): { left: Stage[]; missing: Stage[] } {
  const left: Stage[] = [], missing: Stage[] = [], st = stayOf(d, s);
  if (s.inc.road && d.seeking) left.push('road');
  if (s.inc.stay && st?.nights) {
    // Смотрим на сами данные: после смены дат hotelLoad ещё мгновение говорит про прежние
    const quote = d.hotels[hotelKey(st, s.pet)], done = quote && !quote.partial;
    if (!done && (hotelLoad === 'load' || hotelLoad === 'ok')) left.push('stay');
    else if (!hotelOf(d, s)) missing.push('stay');
  }
  for (const t of ['food', 'city', 'fun'] as const) {
    if (t !== 'fun' && !s.inc[t]) continue;
    if (loads[t] === 'load') left.push(t);
    else if (!d[t]) missing.push(t);
  }
  return { left, missing };
}
export const listed = (stages: Stage[]) => stages.map(x => NAMES[x]).join(', ').replace(/, ([^,]*)$/, ' и $1');
