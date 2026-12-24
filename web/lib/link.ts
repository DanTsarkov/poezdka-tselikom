import type { Data, Mode, Query, State } from './types.ts';
import { addDays } from './format.ts';

const MODES: Record<string, Mode> = { t: 'train', p: 'plane', b: 'bus', e: 'etrain' };
export const localToday = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const nextWeekday = (from: string, day: number) => { let d = from; while (new Date(d + 'T00:00:00Z').getUTCDay() !== day) d = addDays(d, 1); return d; };
/** Ближайшие выходные, до которых хотя бы три дня. */
export const nearestWeekend = (today: string) => { const out = nextWeekday(addDays(today, 3), 5); return { out, ret: addDays(out, 2) }; };

export const example = (today: string): Query => {
  const out = nextWeekday(addDays(today, 18), 4);
  return { from: 'Москва', to: 'Казань', out, ret: addDays(out, 4), party: { adults: 2, kids: [] }, modes: ['train', 'plane', 'bus', 'etrain'], transfers: true };
};

/** Комментарий в ссылку не кладём: в нём бывает личное. */
export function toParams(q: Query, pack?: string): string {
  const p = new URLSearchParams({ from: q.from, to: q.to });
  if (q.out) { p.set('out', q.out); p.set('ret', q.ret); }
  p.set('a', String(q.party.adults));
  if (q.party.kids.length) p.set('k', q.party.kids.join(','));
  if (q.modes.length < 4) p.set('m', Object.keys(MODES).filter(k => q.modes.includes(MODES[k])).join(''));
  if (!q.transfers) p.set('x', '0');
  if (q.budget) p.set('b', String(q.budget));
  if (pack) p.set('s', pack);
  return '?' + p;
}
export function fromParams(search: string, today: string): { q: Query; pack?: string } | null {
  const p = new URLSearchParams(search), from = p.get('from')?.slice(0, 80), to = p.get('to')?.slice(0, 80);
  if (!from || !to) return null;
  const date = (k: string) => { const v = p.get(k) ?? ''; return /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= today ? v : ''; };
  const out = date('out'), ret = date('ret'), modes = [...(p.get('m') ?? '')].map(k => MODES[k]).filter(Boolean);
  const kids = (p.get('k') ?? '').split(',').filter(Boolean).map(Number).filter(n => n >= 0 && n < 18).slice(0, 4);
  return {
    q: { from, to, out: out && ret >= out ? out : '', ret: out && ret >= out ? ret : '', party: { adults: Math.min(6, Math.max(1, Number(p.get('a')) || 2)), kids },
      modes: modes.length ? modes : Object.values(MODES), transfers: p.get('x') !== '0', budget: Number(p.get('b')) || undefined },
    pack: p.get('s') ?? undefined,
  };
}

/** Выбор человека одной строкой: для ссылки, сохранения и слежения за ценой. */
export function pack(d: Data, s: State): string {
  const body = [s.there.way, s.there.picks[s.there.way], s.back.way, s.back.picks[s.back.way], s.hotel, +s.breakfast, +s.pet, s.food, s.city, +s.inc.food, +s.inc.city, s.fun.map(id => d.fun?.items.find(x => x.id === id)?.name).filter(Boolean), ...(s.inc.road && s.inc.stay ? [] : [+s.inc.road, +s.inc.stay])];
  return btoa(Array.from(new TextEncoder().encode(JSON.stringify(body)), b => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function decode(text: string) {
  const bytes = Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const [tw, tp, bw, bp, hotel, br, pet, food, city, incF, incC, fun, incR = 1, incS = 1] = JSON.parse(new TextDecoder().decode(bytes));
  return { tw, tp, bw, bp, hotel, br, pet, food, city, fun, inc: { road: !!incR || !incS, stay: !!incS, food: !!incF, city: !!incC } };
}
/** Что считать в поездке по ссылке: это нужно знать ещё до поиска билетов. */
export function packedInc(text?: string): State['inc'] | null { try { return text ? decode(text).inc : null; } catch { return null; } }
export function unpack(text: string, base: State, d: Pick<Data, 'there' | 'back'>): { state: State; fun: string[] } | null {
  try {
    const { tw, tp, bw, bp, hotel, br, pet, food, city, fun, inc } = decode(text);
    const s = structuredClone(base);
    for (const [dir, way, picks] of [['there', tw, tp], ['back', bw, bp]] as const) {
      const w = d[dir].find(x => x.id === way);   // рейса может уже не быть, тогда остаётся наш совет
      if (w) { s[dir].way = way; if (Array.isArray(picks) && picks.length === w.legs.length && picks.every((c: string, i: number) => w.legs[i].choices.some(x => x.id === c))) s[dir].picks[way] = picks; }
    }
    if (['mini', 'three', 'four'].includes(hotel)) s.hotel = hotel;
    if (['low', 'mid', 'high'].includes(food)) s.food = food;
    if (['walk', 'metro', 'taxi', 'car'].includes(city)) s.city = city;
    return { state: { ...s, breakfast: !!br, pet: !!pet, inc }, fun: Array.isArray(fun) ? fun.map(String) : [] };
  } catch { return null; }
}
