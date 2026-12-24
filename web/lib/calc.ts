import type { CityWay, Data, Dir, FoodLevel, Hotel, HotelResult, Level, Part, Party, Rate, State, Way } from './types.ts';
import { addDays, day, dayMonth, daysBetween, hour, minutesBetween, people, plural } from './format.ts';
import { defaultPicks, legPrice, overnight, score, transfers, wayPrice, wayTime } from './road.ts';

export const LEVELS: { id: Level; chip: string; short: string }[] = [
  { id: 'mini', chip: 'Мини-отель', short: 'мини-отель' }, { id: 'three', chip: 'Отель 3★', short: 'отель 3★' }, { id: 'four', chip: 'Отель 4–5★', short: 'отель 4–5★' },
];
export const FOODS: { id: FoodLevel; name: string }[] = [{ id: 'low', name: 'Скромно' }, { id: 'mid', name: 'Со вкусом' }, { id: 'high', name: 'Изысканно' }];
export const CITY_WAYS: { id: CityWay; name: string; note: string }[] = [
  { id: 'walk', name: 'Больше пешком', note: 'транспорт только до отеля и обратно' },
  { id: 'metro', name: 'Общественный транспорт', note: 'одно такси до отеля с вещами' },
  { id: 'taxi', name: 'Такси', note: 'на все поездки по городу' },
  { id: 'car', name: 'Каршеринг', note: 'поминутная аренда' },
];

export const wayOf = (d: Data, s: State, dir: Dir): Way | undefined => d[dir].find(w => w.id === s[dir].way) ?? d[dir][0];
export const picksOf = (s: State, dir: Dir, w: Way) => s[dir].picks[w.id] ?? defaultPicks(w, s.pet);
export const roadPrice = (d: Data, s: State, dir: Dir) => { const w = wayOf(d, s, dir); return w && s.inc.road ? wayPrice(w, picksOf(s, dir, w)) : 0; };

// ---------- Туда и обратно вместе ----------
const onSite = (there: Way, back: Way) => minutesBetween(there.legs.at(-1)!.arr, back.legs[0].dep);
/** Обратно выезжаем хотя бы через три часа после приезда. */
export const pairOk = (there: Way, back: Way) => onSite(there, back) >= 180;
/** Рейсы, к которым есть хоть одна подходящая пара. */
export const feasible = (there: Way[], back: Way[]) => ({ there: there.filter(a => back.some(b => pairOk(a, b))), back: back.filter(b => there.some(a => pairOk(a, b))) });
/** Выбор в направлении keep оставляем, второй рейс при нужде меняем. null, если пары нет. */
export function mend(d: Pick<Data, 'there' | 'back'>, state: State, keep: Dir): State | null {
  const other: Dir = keep === 'there' ? 'back' : 'there', of = (dir: Dir) => d[dir].find(w => w.id === state[dir].way) ?? d[dir][0];
  const mine = of(keep), fine = (w: Way) => (keep === 'there' ? pairOk(mine, w) : pairOk(w, mine));
  if (!mine || !of(other) || fine(of(other))) return state;
  const next = d[other].find(w => fine(w) && w.best) ?? d[other].find(fine);
  return next ? { ...state, [other]: { ...state[other], way: next.id } } : null;
}

// ---------- Отель ----------
export interface Stay { in: string; out: string; nights: number }
/** Приехали глубокой ночью: номер нужен с предыдущего дня. Уезжаем сразу после полуночи: съезжаем накануне. */
export function stayFor(there: Way, back: Way): Stay {
  const arr = there.legs.at(-1)!.arr, dep = back.legs[0].dep;
  const from = hour(arr) < 5 ? addDays(day(arr), -1) : day(arr), to = hour(dep) < 3 ? addDays(day(dep), -1) : day(dep);
  return { in: from, out: to, nights: Math.max(0, daysBetween(from, to)) };
}
/** Дорогу выключили, не нашли или ещё ищем: отель и дни на месте считаем по датам из формы. */
const byForm = (d: Data, s: State) => (!s.inc.road || !d.there.length || !d.back.length ? d.dates : undefined);
export const stayOf = (d: Data, s: State): Stay | null => {
  if (byForm(d, s) && d.dates) return { in: d.dates.out, out: d.dates.ret, nights: Math.max(0, daysBetween(d.dates.out, d.dates.ret)) };
  const a = wayOf(d, s, 'there'), b = wayOf(d, s, 'back');
  return a && b ? stayFor(a, b) : null;
};
/** Приезд и отъезд. Без дороги: от заселения до выезда из номера, а в поездке на день с утра до вечера. */
export function visitOf(d: Data, s: State): { from: string; to: string } | null {
  if (byForm(d, s) && d.dates) { const { out, ret } = d.dates; return out < ret ? { from: `${out}T14:00:00`, to: `${ret}T12:00:00` } : { from: `${out}T10:00:00`, to: `${ret}T20:00:00` }; }
  const a = wayOf(d, s, 'there'), b = wayOf(d, s, 'back');
  return a && b ? { from: a.legs.at(-1)!.arr, to: b.legs[0].dep } : null;
}
export const hotelKey = (st: Stay, pet: boolean) => `${st.in}|${st.out}|${pet ? 'pet' : ''}`;

export interface HotelPick { hotel: Hotel; rate: Rate; breakfast: boolean; price: number; exact: boolean }
const rateOf = (h: Hotel, breakfast: boolean): [Rate, boolean] => (breakfast && h.breakfast ? [h.breakfast, true] : h.plain ? [h.plain, false] : [h.breakfast!, true]);
export function hotelFor(d: Data, st: Stay | null, level: Level, breakfast: boolean, pet: boolean): HotelPick | null {
  if (!st?.nights) return null;
  const now = d.hotels[hotelKey(st, pet)], holds = (r?: HotelResult) => !!r?.hotels.some(h => h.level === level);
  const near = Object.values(d.hotels).filter(h => h !== now && h.hotels.length).sort((a, b) => Math.abs(a.nights - st.nights) - Math.abs(b.nights - st.nights));
  // Пока этот уровень ищем, другим его не подменяем: берём соседние даты или ждём
  const any = holds(now) || (now && !now.partial) ? now : near.find(holds) ?? near.find(r => !r.partial);
  const hotel = any?.hotels.find(h => h.level === level) ?? (any?.partial ? undefined : any?.hotels[0]);
  if (!any || !hotel) return null;
  const [rate, has] = rateOf(hotel, breakfast);
  // Цены на другие даты ещё не загружены: считаем по цене за ночь, потом уточним
  return { hotel, rate, breakfast: has, price: any === now ? rate.price : Math.round((rate.price / any.nights) * st.nights), exact: any === now && !hotel.draft };
}
/** Отели приходят по одному: проверенный заменяет взятый из списка, обратно не бывает. */
export function addHotel(r: HotelResult | undefined, h: Hotel, city: string, st: Stay): HotelResult {
  if (r && !r.partial && h.draft) return r;       // поиск закончен, запоздавший список не нужен
  const was = r?.hotels.find(x => x.level === h.level), base = r ?? { hotels: [], city, ...st, at: new Date().toISOString(), partial: true };
  return was && h.draft && !was.draft ? base : { ...base, hotels: [...base.hotels.filter(x => x !== was), h] };
}
export const hotelOf = (d: Data, s: State) => (s.inc.stay ? hotelFor(d, stayOf(d, s), s.hotel, s.breakfast, s.pet) : null);

// ---------- Еда ----------
export type Row = [name: string, n: number, price: number, text?: string];
const at = (d: string, h: number) => Date.parse(`${d}T${String(Math.floor(h)).padStart(2, '0')}:${h % 1 ? '30' : '00'}:00Z`);
const local = (iso: string) => Date.parse(iso.slice(0, 19) + 'Z');
type Visit = { from: string; to: string };
export function daysOnSite(v: Visit): string[] {
  const a = day(v.from), n = Math.max(0, daysBetween(a, day(v.to)));
  return Array.from({ length: n + 1 }, (_, i) => addDays(a, i));
}
export function meals(v: Visit) {
  const from = local(v.from), to = local(v.to), days = daysOnSite(v);
  const here = (d: string, latestArr: number, earliestDep: number) => from <= at(d, latestArr) && to >= at(d, earliestDep);
  return { b: days.filter(d => here(d, 10, 9.5)), l: days.filter(d => here(d, 14.5, 14)), d: days.filter(d => here(d, 20, 19.5)) };
}
const some = (days: string[]) => days.length === 1 ? dayMonth(days[0]) : `${days.length} ${plural(days.length, 'день', 'дня', 'дней')}`;
export function foodRows(d: Data, s: State, level = s.food): Row[] {
  const v = visitOf(d, s), st = stayOf(d, s);
  if (!d.food || !v || !st) return [];
  const n = people(d.party), p = d.food.levels[level], m = meals(v);
  const inHotel = hotelOf(d, s)?.breakfast ? m.b.filter(x => x > st.in && x <= st.out) : [];
  const cafe = m.b.filter(x => !inHotel.includes(x));
  return ([
    cafe.length && [`Завтрак, ${some(cafe)}`, n * cafe.length, p.b],
    inHotel.length && [`Завтрак, ${some(inHotel)}`, 0, 0, 'входит в отель'],
    m.l.length && [`Обед, ${some(m.l)}`, n * m.l.length, p.l],
    m.d.length && [`Ужин, ${some(m.d)}`, n * m.d.length, p.d],
  ] as (Row | 0)[]).filter((r): r is Row => !!r);
}

// ---------- Город ----------
export function cityRows(d: Data, s: State, way = s.city): Row[] {
  const v = visitOf(d, s), c = d.city;
  if (!c || !v) return [];
  const n = people(d.party), cars = Math.ceil(n / 4), days = daysOnSite(v).length, hotel = s.inc.stay && !!stayOf(d, s)?.nights;
  if (way === 'walk') return [[hotel ? 'Транспорт до отеля и обратно' : 'Дорога в город и обратно', 2 * n, c.fare]];
  if (way === 'taxi') return [['Поездки на такси', (3 * days + 1) * cars, c.taxi]];
  if (way === 'car' && c.car) return [['Поездки на каршеринге', (3 * days - 1) * cars, c.car], ...(c.parking ? [['Парковка в центре', days * cars, c.parking] as Row] : [])];
  return [[c.transit, (3 * days - 1) * n, c.fare], [hotel ? 'Такси до отеля' : 'Такси с вещами', cars, c.taxiArrival]];
}
/** Пояснение к способу ездить: про отель говорим, только если он есть. */
export const cityNote = (d: Data, s: State, id = s.city) => {
  const w = CITY_WAYS.find(x => x.id === id)!;
  return s.inc.stay && stayOf(d, s)?.nights ? w.note : w.note.replace('до отеля и обратно', 'по приезде и на обратном пути').replace(' до отеля', '');
};
export const cityWays = (d: Data) => CITY_WAYS.filter(w => w.id !== 'car' || d.city?.car);

// ---------- Итог ----------
const sumRows = (rows: Row[]) => rows.reduce((s, r) => s + r[1] * r[2], 0);
export interface Costs { tickets: number; hotel: number; food: number; city: number; fun: number }
export function costs(d: Data, s: State): Costs {
  return {
    tickets: roadPrice(d, s, 'there') + roadPrice(d, s, 'back'),
    hotel: hotelOf(d, s)?.price ?? 0,
    food: s.inc.food ? sumRows(foodRows(d, s)) : 0,
    city: s.inc.city ? sumRows(cityRows(d, s)) : 0,
    fun: s.fun.reduce((sum, id) => sum + (d.fun?.items.find(x => x.id === id)?.price ?? 0), 0),
  };
}
export const total = (d: Data, s: State) => Object.values(costs(d, s)).reduce((a, b) => a + b, 0);

const SPREAD: Record<keyof Costs, [string, number, number, string]> = {
  tickets: ['Билеты', 0, .10, 'Пока не куплены, могут подорожать на 10%'],
  hotel: ['Отель', 0, .05, 'Пока не забронирован, может подорожать на 5%'],
  food: ['Еда', .25, .25, 'Зависит от чеков, ±25%'],
  city: ['Транспорт по городу', .30, .30, 'Зависит от числа поездок, ±30%'],
  fun: ['Досуг', .10, .10, 'Билеты меняются в цене, ±10%'],
};
const to100 = (n: number) => Math.round(n / 100) * 100;
export function spread(c: Costs) {
  const rows = (Object.keys(SPREAD) as (keyof Costs)[]).filter(k => c[k]).map(k => {
    const [name, down, up, why] = SPREAD[k];
    return { name, why, down: to100(c[k] * down), up: to100(c[k] * up) };
  });
  const sum = Object.values(c).reduce((a, b) => a + b, 0);
  return { rows, sum, min: sum - rows.reduce((s, r) => s + r.down, 0), max: sum + rows.reduce((s, r) => s + r.up, 0) };
}

// ---------- Действия ----------
const flip = (list: string[], id: string) => (list.includes(id) ? list.filter(x => x !== id) : [...list, id]);
/** Одно действие даёт новое состояние. Им же считаются подписи «+/−»: разница итогов до и после. */
export function apply(d: Data, state: State, action: string): State {
  const s = structuredClone(state), [what, a, b, c, e] = action.split('|');
  if (what === 'way') { s[a as Dir].way = b; return mend(d, s, a as Dir) ?? s; }
  if (what === 'opt') {
    const w = d[a as Dir].find(x => x.id === b)!;
    const picks = [...picksOf(s, a as Dir, w)];
    picks[+c] = e;
    s[a as Dir].picks[b] = picks;
  }
  if (what === 'hotel') s.hotel = a as Level;
  if (what === 'food') s.food = a as FoodLevel;
  if (what === 'city') s.city = a as CityWay;
  if (what === 'breakfast') s.breakfast = a === 'yes';
  if (what === 'pet') s.pet = !s.pet;
  if (what === 'fun') s.fun = flip(s.fun, a);
  if (what === 'inc') {
    if (a === 'fun') s.fun = s.fun.length ? [] : [...s.funKept];
    else s.inc[a as Part] = !s.inc[a as Part];
    if (a === 'road' && s.inc.road && !d.seeking && !(d.there.length && d.back.length)) return state;   // билетов нет, считать нечего
    // Поездка без дороги и без отеля не имеет смысла: последнее не выключаем
    if (!s.inc.road && !(s.inc.stay && stayOf(d, s)?.nights)) return state;
  }
  if (what === 'tier') return a === 'econ' ? econ(d, s) : lux(d, s);
  if (s.fun.length) s.funKept = [...s.fun];
  return s;
}
export const delta = (d: Data, s: State, action: string) => total(d, apply(d, s, action)) - total(d, s);

// ---------- Готовые варианты ----------
interface Option { way: string; picks: string[]; price: number; comfort: number }
const CLASS: [RegExp, number][] = [[/^СВ$|первый|бизнес/i, 6000], [/люкс/i, 7000], [/купе/i, 3000], [/плацкарт/i, 800], [/комфорт|эконом\+|максимум|оптимум/i, 1200], [/выгодн|стандарт/i, 600]];
function options(d: Data, s: State, dir: Dir): Option[] {
  const n = people(d.party);
  return d[dir].filter(w => !w.custom || w.id === s[dir].way).flatMap(w => {
    const base = defaultPicks(w, s.pet);
    const sets = w.legs.length === 1 ? w.legs[0].choices.filter(c => !s.pet || w.legs[0].mode !== 'train' || c.svc.includes('paw') || !w.legs[0].choices.some(x => x.svc.includes('paw'))).map(c => [c.id]) : [base];
    return sets.map(picks => {
      const klass = w.legs.reduce((sum, l, i) => sum + (CLASS.find(([re]) => re.test(picks[i]))?.[1] ?? 0) - (l.mode === 'train' && overnight(l) && /сидяч/i.test(picks[i]) ? 2500 : 0), 0) / w.legs.length;
      const slept = w.legs.reduce((x, l, i) => x + (l.mode === 'train' && overnight(l) && !/сидяч/i.test(picks[i]) ? Math.min(l.dur, 480) : 0), 0);
      const bad = (hour(w.legs.at(-1)!.arr) < 5 ? 1500 : 0) + (hour(w.legs[0].dep) < 5 ? 800 : 0) + transfers(w) * 1000;
      return { way: w.id, picks, price: wayPrice(w, picks), comfort: n * (klass - ((wayTime(w) - slept) / 60) * 350 - bad) };
    });
  });
}
const use = (s: State, dir: Dir, o?: Option) => { if (o?.way) { s[dir].way = o.way; s[dir].picks[o.way] = o.picks; } };
const top = <T,>(list: T[], f: (x: T) => number): T | undefined => list.reduce<[T | undefined, number]>(([b, v], x) => { const y = f(x); return y > v ? [x, y] : [b, v]; }, [undefined, -Infinity])[0];

/** Пары рейсов, которые складываются. */
function pairs(d: Data, s: State): [Option, Option][] {
  if (!s.inc.road || !d.there.length || !d.back.length) {   // дорогу не считаем: рейсы не трогаем, в цену и удобство не входят
    const same = (dir: Dir): Option[] => { const w = wayOf(d, s, dir); return [{ way: w?.id ?? '', picks: w ? picksOf(s, dir, w) : [], price: 0, comfort: 0 }]; };
    return same('there').flatMap(a => same('back').map((b): [Option, Option] => [a, b]));
  }
  const way = (dir: Dir, o: Option) => d[dir].find(w => w.id === o.way)!, backs = options(d, s, 'back');
  return options(d, s, 'there').flatMap(a => backs.filter(b => pairOk(way('there', a), way('back', b))).map((b): [Option, Option] => [a, b]));
}
const usePair = (d: Data, s: State, f: (o: Option) => number) => { const p = top(pairs(d, s), ([a, b]) => f(a) + f(b)); use(s, 'there', p?.[0]); use(s, 'back', p?.[1]); };

export function econ(d: Data, state: State): State {
  const s = structuredClone(state);
  usePair(d, s, o => -o.price + o.comfort * 0.1);   // небольшая доплата за удобство
  const st = stayOf(d, s);
  const cheap = !s.inc.stay ? undefined : top(LEVELS.flatMap(l => [true, false].map(b => ({ l: l.id, b, h: hotelFor(d, st, l.id, b, s.pet) }))).filter(x => x.h && x.h.hotel.level === x.l), x => -x.h!.price);
  const soft: State = { ...s, hotel: cheap?.l ?? s.hotel, breakfast: cheap?.b ?? s.breakfast, food: 'low', city: 'walk', fun: [] };
  return total(d, soft) <= total(d, state) ? soft : fitBudget(d, { ...state, fun: [] }, -Infinity).state;
}
export function lux(d: Data, state: State): State {
  const fair = luxBy(d, state, 1);      // «с размахом» не бывает дешевле того, что человек уже выбрал
  return total(d, fair) >= total(d, state) ? fair : luxBy(d, state, 0);
}
function luxBy(d: Data, state: State, thrift: number): State {
  const s = structuredClone(state);
  usePair(d, s, o => o.comfort * 3 - o.price * thrift - (/^бизнес$/i.test(o.picks[0]) ? 1e6 : 0));
  const fun = [...(d.fun?.items ?? [])].sort((a, b) => b.price - a.price).slice(0, 2).map(x => x.id);
  return { ...s, ...(s.inc.stay ? { hotel: 'four', breakfast: true } : {}), food: 'high', city: 'taxi', fun };
}

/** Сколько удобства должен дать лишний рубль: иначе деньги лучше оставить человеку. */
const THRIFT = 0.25;
/** Самая удобная поездка не дороже бюджета. Если не укладываемся, самая дешёвая и сколько не хватает. */
export function fitBudget(d: Data, state: State, budget: number): { state: State; short: number } {
  const search = (base: State) => {
    const n = people(d.party), fun = costs(d, base).fun;
    let best: { v: number; s: State } | null = null, least: { v: number; s: State } | null = null;
    for (const [a, b] of pairs(d, base)) {
      const s = structuredClone(base);
      use(s, 'there', a); use(s, 'back', b);
      const st = stayOf(d, s), v = visitOf(d, s), days = v ? daysOnSite(v).length : 0;
      const cities = cityWays(d).map(c => ({ id: c.id, price: s.inc.city ? sumRows(cityRows(d, s, c.id)) : 0, v: { walk: 0, metro: 250, taxi: 450, car: 400 }[c.id] * n * days }));
      const rooms = s.inc.stay && st?.nights ? LEVELS.flatMap(l => [true, false].map(b => [l.id, b] as const)) : [[s.hotel, s.breakfast] as const];
      for (const [level, breakfast] of rooms) {
        const h = s.inc.stay ? hotelFor(d, st, level, breakfast, s.pet) : null;
        if (h && (h.hotel.level !== level || h.breakfast !== breakfast)) continue;
        const hv = h ? { mini: 0, three: 2500, four: 5500 }[level] * st!.nights + (breakfast ? 300 * n * st!.nights : 0) : 0;
        for (const f of FOODS) {
          const t = { ...s, hotel: level, breakfast, food: f.id };
          const food = s.inc.food ? sumRows(foodRows(d, t)) : 0, fv = { low: 0, mid: 1800, high: 3000 }[f.id] * n * days;
          for (const c of cities) {
            const price = a.price + b.price + (h?.price ?? 0) + food + c.price + fun, v = a.comfort + b.comfort + hv + fv + c.v - price * THRIFT;
            if (price <= budget && (!best || v > best.v)) best = { v, s: { ...t, city: c.id } };
            if (!least || price < least.v) least = { v: price, s: { ...t, city: c.id } };
          }
        }
      }
    }
    return { best, least };
  };
  let r = search(state);
  if (!r.best && state.fun.length) r = search({ ...state, fun: [] });
  if (r.best) return { state: r.best.s, short: 0 };
  return r.least ? { state: r.least.s, short: r.least.v - budget } : { state, short: 0 };
}

/** Начальный выбор: лучшая пара рейсов, которая складывается. На короткую поездку важнее время на месте. */
export const freshState = (d: Pick<Data, 'there' | 'back'> & { party?: Party }, pet = false, breakfast = true): State => {
  const party = d.party ?? { adults: 1, kids: [] }, n = people(party);
  const cost = (w: Way) => score(w, party, { pet });
  const pair = top(d.there.flatMap(a => d.back.filter(b => pairOk(a, b)).map((b): [Way, Way] => [a, b])),
    ([a, b]) => -cost(a) - cost(b) - 500 * n * Math.max(0, 8 - onSite(a, b) / 60));
  const road = (ways: Way[], w?: Way) => ({ way: (w ?? ways.find(x => x.best) ?? ways[0])?.id ?? '', picks: Object.fromEntries(ways.map(x => [x.id, defaultPicks(x, pet)])) });
  return { there: road(d.there, pair?.[0]), back: road(d.back, pair?.[1]), hotel: 'three', breakfast, pet, food: 'mid', city: 'metro', fun: [], funKept: [], inc: { road: true, stay: true, food: true, city: true } };
};
export { legPrice, type HotelResult };
