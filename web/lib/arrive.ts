// Рейсы приходят частями. Здесь решаем, что из пришедшего показать и что выбрать.
import type { Dir, Party, State, Way } from './types.ts';
import { feasible, freshState, mend } from './calc.ts';
import { unpack } from './link.ts';

type Ways = { there: Way[]; back: Way[] };

/** Новая версия рейса (с услугами) встаёт на место прежней, остальные добавляются. */
export const mergeWays = (was: Way[], next: Way[]): Way[] =>
  [...was.map(w => next.find(x => x.id === w.id) ?? w), ...next.filter(x => !was.some(w => w.id === x.id))];

/** Подробности могут переименовать вагон или тариф: держимся того же названия, а если его нет, ближайшей цены. */
function keepPicks(old: Way | undefined, now: Way, picks: string[]): string[] {
  return now.legs.map((l, i) => {
    if (l.choices.some(c => c.id === picks[i])) return picks[i];
    const price = old?.legs[i]?.choices.find(c => c.id === picks[i])?.price ?? 0;
    return [...l.choices].sort((a, b) => Math.abs(a.price - price) - Math.abs(b.price - price))[0].id;
  });
}

/**
 * found — всё найденное, was — что сейчас на экране. null, если пары «туда и обратно» ещё нет.
 * Пока человек сам не выбирал дорогу (locked), советуем лучшую пару, выбранное не трогаем. chosen — выбор из ссылки.
 */
export function arrive(found: Ways, was: Ways, state: State, party: Party, { locked, chosen }: { locked: boolean; chosen?: string }): { ways: Ways; state: State } | null {
  const pair = feasible(found.there, found.back);
  if (!pair.there.length) return null;
  const fresh = freshState({ ...pair, party }, state.pet), next: State = { ...state, there: fresh.there, back: fresh.back };
  const ways = { there: mark(pair.there, fresh.there.way), back: mark(pair.back, fresh.back.way) };
  if (!locked) {
    const own = chosen ? unpack(chosen, next, pair)?.state : undefined, road = own && mend(ways, { ...next, there: own.there, back: own.back }, 'there');
    return { ways, state: road ?? next };
  }
  for (const dir of ['there', 'back'] as Dir[]) {
    const picks = { ...fresh[dir].picks };
    for (const w of pair[dir]) if (state[dir].picks[w.id]) picks[w.id] = keepPicks(was[dir].find(x => x.id === w.id), w, state[dir].picks[w.id]);
    next[dir] = { way: pair[dir].some(w => w.id === state[dir].way) ? state[dir].way : fresh[dir].way, picks };
  }
  return { ways, state: mend(ways, next, 'there') ?? next };
}
const mark = (ways: Way[], best: string) => ways.map(w => ({ ...w, best: w.id === best }));
