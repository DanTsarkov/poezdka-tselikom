import type { Choice, Hop, Leg, Mode, Party, RoadPart, RoadResult, Svc, Way, Wishes } from './types.ts';
import { addDays, day, hour, minutesBetween, people, via } from './format.ts';
import { patient } from './wait.ts';

// ---------- Ответы Туту → наши типы ----------
const CATEGORY: Record<string, string> = {
  SEDENTARY: 'Сидячий', RESERVED_SEAT: 'Плацкарт', COMPARTMENT: 'Купе', LUX: 'СВ', SOFT: 'Люкс', SHARED: 'Общий',
};
const SVC_BY_LABEL: [RegExp, Svc][] = [
  [/питом|живот/i, 'paw'], [/кондиц/i, 'snow'], [/wi-?fi/i, 'wifi'], [/розетк/i, 'plug'], [/туалет/i, 'wc'],
  [/бель/i, 'bed'], [/^питание/i, 'food'], [/^багаж/i, 'bag'], [/e-?ticket|электронн/i, 'ticket'], [/^возврат/i, 'refund'],
];
export const svcOf = (labels: (string | null | undefined)[]): Svc[] =>
  [...new Set(labels.flatMap(l => SVC_BY_LABEL.filter(([re]) => l && re.test(l)).map(([, s]) => s)))];

/** «Москва — Казанский вокзал (2000003)» → город и вокзал без служебных кодов. */
export function parsePlace(raw: string, city: string): { city: string; place: string } {
  const clean = raw.replace(/\s*\(\d{5,}\)/g, '').replace(/ − .*$/, '').replace(/Пасс\.?(?=$|\s|,)/, 'Пассажирский').replace(/,\s*\d{5,}$/, '').trim();
  const [a, ...rest] = clean.split(' — ');
  const place = rest.join(' — ') || a;
  return { city: rest.length ? a : city, place: place.toLowerCase().includes(city.toLowerCase()) || !city ? place : `${city}, ${place}` };
}

const money = (n: number) => Math.round(n);
const safe = (s: string) => s.replace(/[|+\s]+/g, '-');

function trainChoices(offer: any, details: any, seats: number, pet: boolean): Choice[] {
  const packs: any[] = details?.train_vehicle?.service_packages ?? [];
  const perks = new Map<string, Svc[]>((details?.service_classes ?? []).map((s: any) =>
    [s.service_class, svcOf((s.amenities ?? []).map((a: any) => a.label))]));
  const eticket: Svc[] = details?.ticket?.format === 'eticket' ? ['ticket'] : [];
  const groups = new Map<string, any[]>();
  for (const v of offer.variants ?? []) {
    const name = packs.find(p => p.service_classes?.includes(v.service_class))?.name ?? CATEGORY[v.seat_category];
    if (name) groups.set(name, [...(groups.get(name) ?? []), v]);
  }
  return [...groups].flatMap(([name, rows]) => {
    const svc = (v: any): Svc[] => [...(perks.get(v.service_class) ?? []), ...eticket, ...(v.conditions?.refundable ? ['refund' as Svc] : [])];
    const sorted = [...rows].sort((a, b) => a.price.amount - b.price.amount);
    const roomy = sorted.filter(v => v.seats_left == null || v.seats_left >= seats);
    const left = rows.reduce((s, v) => s + (v.seats_left ?? 0), 0);
    if (!roomy.length && left < seats) return [];
    const pool = roomy.length ? roomy : sorted;
    const row = (pet && pool.find(v => svc(v).includes('paw'))) || pool[0];
    return [{ id: name, name, price: money(row.price.amount * seats), svc: svc(row), ref: offer.checkout_ref, scarce: !roomy.length }];
  }).sort((a, b) => a.price - b.price);
}

function planeChoices(offer: any, business: any): Choice[] {
  const one = (v: any, name: string): Choice => ({
    id: name, name, price: money(v.price.amount),
    svc: ['ticket', ...(v.conditions?.baggage?.pieces > 0 ? ['bag' as Svc] : []), ...(v.conditions?.refundable ? ['refund' as Svc] : [])],
    ref: { ...offer.checkout_ref, offer_hash: v.offer_hash, service_class: v.service_class },
  });
  const list = (offer.variants ?? []).map((v: any, i: number) => one(v, v.conditions?.fare_family || (i ? `Тариф ${i + 1}` : 'Эконом')));
  const biz = business?.variants?.[0];
  if (biz) list.push({ ...one(biz, 'Бизнес'), ref: { ...business.checkout_ref, offer_hash: biz.offer_hash, service_class: biz.service_class } });
  return list.filter((c: Choice, i: number) => list.findIndex((x: Choice) => x.id === c.id) === i);
}

const HOP_NAME: Record<Mode, (s: any) => string> = {
  train: s => `Поезд ${(s.voyage_no ?? '').replace('*', '')}`.trim() + (s.vehicle_meta?.name ? ` «${s.vehicle_meta.name}»` : ''),
  plane: s => [s.carrier, s.voyage_no].filter(Boolean).join(', ') || 'Самолёт',
  bus: s => 'Автобус' + (s.carrier ? `, ${s.carrier}` : ''),
  etrain: s => 'Электричка' + (s.vehicle_meta?.name ? ` «${s.vehicle_meta.name}»` : ''),
};

export interface Extra { details?: any; business?: any }
export function toLeg(mode: Mode, offer: any, cities: [string, string], party: Party, pet = false, extra: Extra = {}): Leg | null {
  const segs: any[] = offer.legs?.[0]?.segments ?? [];
  if (!segs.length) return null;
  const seats = people(party), first = segs[0], last = segs.at(-1);
  const from = parsePlace(first.from, cities[0]), to = parsePlace(last.to, cities[1]);
  const perks = mode === 'bus' ? svcOf([...(extra.details?.amenities ?? []).filter((a: any) => a.enabled).map((a: any) => a.label), ...(extra.details?.presentation?.highlights ?? [])]) : [];
  const choices: Choice[] =
    mode === 'train' ? trainChoices(offer, extra.details, seats, pet)
    : mode === 'plane' ? planeChoices(offer, extra.business)
    : mode === 'bus' ? [{ id: 'std', name: 'Обычное место', price: money(offer.price.amount), svc: perks, ref: offer.checkout_ref }]
    : [{ id: 'std', name: 'Обычный билет', price: money(offer.price.amount * seats), svc: [], ref: { url: offer.checkout_url } }];
  if (!choices.length) return null;
  const hops: Hop[] = segs.map(s => ({
    dep: s.departure_at, arr: s.arrival_at, dur: s.duration_min, name: HOP_NAME[mode](s),
    from: parsePlace(s.from, '').place, to: parsePlace(s.to, '').place,
  }));
  return {
    id: safe(`${mode}-${segs.map(s => s.voyage_no ?? s.carrier ?? '').join('_')}-${offer.departure_at.slice(5, 16)}`),
    mode, name: HOP_NAME[mode](first), dep: offer.departure_at, arr: offer.arrival_at, dur: offer.duration_min,
    from: from.place, to: to.place, cityFrom: cities[0], cityTo: cities[1],
    group: mode === 'train' ? 'Вагон' : mode === 'plane' ? 'Тариф' : '', choices, hops,
    rating: offer.review_summary?.rating && offer.review_summary.review_count >= 10 ? String(offer.review_summary.rating.toFixed(1)).replace('.', ',') : undefined,
  };
}

const MODE_TITLE: Record<Mode, string> = { train: 'Поезд', plane: 'Самолёт', bus: 'Автобус', etrain: 'Электричка' };
export function toWay(legs: Leg[]): Way {
  const [l] = legs;
  const title = legs.length > 1
    ? `${[...new Set(legs.map(x => MODE_TITLE[x.mode]))].map((t, i) => (i ? t.toLowerCase() : t)).join(' и ')} через ${legs.slice(0, -1).map(x => via(x.cityTo)).join(' и ')}`
    : (l.mode === 'plane' ? `Самолёт, ${l.hops[0].name.split(',')[0]}` : l.name) + (l.hops.length > 1 ? ' с пересадкой' : '');
  return { id: legs.map(x => x.id).join('+'), title, legs };
}

// ---------- Оценка вариантов ----------
export const wayTime = (w: Way) => minutesBetween(w.legs[0].dep, w.legs.at(-1)!.arr);
export const transfers = (w: Way) => w.legs.length - 1 + w.legs.reduce((s, l) => s + l.hops.length - 1, 0);
/** Ночь в дороге с возможностью поспать: выезд вечером, приезд утром. */
export const overnight = (l: Leg) => day(l.dep) < day(l.arr) && hour(l.dep) >= 17 && hour(l.arr) >= 5 && hour(l.arr) <= 12;

/** Что выбрать в билете сразу: ночью спальное место, с питомцем только разрешённое, иначе самое дешёвое. */
export function defaultChoice(l: Leg, pet = false): string {
  const ok = l.choices.filter(c => !c.scarce), pool = ok.length ? ok : l.choices;
  const paws = pet ? pool.filter(c => c.svc.includes('paw')) : [];
  const base = paws.length ? paws : pool;
  const asleep = l.mode === 'train' && overnight(l) && l.dur > 360 ? base.find(c => c.svc.includes('bed') || /плацкарт|купе/i.test(c.name)) : undefined;
  return (asleep ?? base[0]).id;
}
export const defaultPicks = (w: Way, pet = false) => w.legs.map(l => defaultChoice(l, pet));
export const legPrice = (l: Leg, pick?: string) => (l.choices.find(c => c.id === pick) ?? l.choices[0]).price;
export const wayPrice = (w: Way, picks: string[]) => w.legs.reduce((s, l, i) => s + legPrice(l, picks[i]), 0);

const nightAt = (iso: string) => hour(iso) < 5;
/** Цена плюс неудобства в рублях. Час в пути стоит 250 ₽ на человека, сон в поезде не считается. */
export function score(w: Way, party: Party, wishes: Wishes = {}, hourCost = 250): number {
  const n = people(party);
  const slept = w.legs.reduce((s, l) => s + (l.mode === 'train' && overnight(l) ? Math.min(l.dur, 480) : 0), 0);
  let s = wayPrice(w, defaultPicks(w, wishes.pet)) + ((wayTime(w) - slept) / 60) * hourCost * n;
  s += transfers(w) * 1000 * n;
  // Ждать пересадку больше десяти часов значит потерять день поездки
  for (const [i, l] of w.legs.slice(1).entries()) s += Math.max(0, minutesBetween(w.legs[i].arr, l.dep) - MAX_GAP) / 60 * hourCost * 2 * n;
  if (nightAt(w.legs.at(-1)!.arr)) s += 1500 * n;
  if (nightAt(w.legs[0].dep)) s += 800 * n;
  if (w.legs[0].mode === 'plane') s += 3 * hourCost * n;      // дорога в аэропорт и досмотр
  if (wishes.pet && !w.legs.every(l => l.mode !== 'train' || l.choices.some(c => c.svc.includes('paw')))) s += 1e5;
  return s;
}

const MIN_GAP = 45, MAX_GAP = 600;
export const gapOk = (a: Leg, b: Leg) => { const g = minutesBetween(a.arr, b.dep); return g >= MIN_GAP && g <= MAX_GAP; };
const gapAtNight = (a: string, b: string) => day(a) !== day(b) || hour(a) < 6 || hour(b) < 6;

export function fits(w: Way, wishes: Wishes): boolean {
  if (wishes.directOnly && transfers(w)) return false;
  if (wishes.avoid?.length && w.legs.some(l => wishes.avoid!.includes(l.mode))) return false;
  if (wishes.noNightTransfer) {
    const stops = [...w.legs.slice(1).map((l, i) => [w.legs[i].arr, l.dep]), ...w.legs.flatMap(l => l.hops.slice(1).map((h, i) => [l.hops[i].arr, h.dep]))];
    if (stops.some(([a, b]) => gapAtNight(a, b))) return false;
  }
  if (wishes.departAfter != null && hour(w.legs[0].dep) < wishes.departAfter) return false;
  if (wishes.arriveBefore != null && hour(w.legs.at(-1)!.arr) > wishes.arriveBefore) return false;
  return true;
}

/** Из всей выдачи оставляем самый удобный, самый дешёвый и самый быстрый рейс каждого вида. */
export function shortlist<T extends { way: Way }>(all: T[], party: Party, wishes: Wishes): T[] {
  const limit: Record<Mode, number> = { train: 3, plane: 3, bus: 2, etrain: 2 };
  return (Object.keys(limit) as Mode[]).flatMap(mode => {
    const list = all.filter(x => x.way.legs[0].mode === mode);
    const by = (f: (w: Way) => number) => [...list].sort((a, b) => f(a.way) - f(b.way))[0];
    const top = [by(w => score(w, party, wishes)), by(w => wayPrice(w, defaultPicks(w, wishes.pet))), by(wayTime)].filter(Boolean);
    return top.filter((x, i) => top.findIndex(y => y.way.id === x.way.id) === i).slice(0, limit[mode]);
  });
}

// ---------- Запросы ----------
type Call = (name: string, args: Record<string, unknown>) => Promise<any>;
type Raw = { mode: Mode; offer: any; way: Way };
export interface RoadQuery { from: string; to: string; date: string; party: Party; modes: Mode[]; wishes: Wishes; transfers: boolean; edge?: 'early' | 'late' }

const uniq = (offers: any[]) => offers.filter((o, i) => offers.findIndex(x => x.offer_id === o.offer_id) === i);

async function offersOf(call: Call, mode: Mode, q: RoadQuery, wide = false) {
  const base = { origin: q.from, destination: q.to, departure_date: q.date };
  const ages = q.party.kids.length ? { child_ages: q.party.kids } : {};
  const kinds: Record<Mode, [string, Record<string, unknown>[]]> = {
    train: ['search_rail', [{ ...base, passengers: people(q.party), view: 'full', page_size: wide ? 20 : 30 }]],
    plane: ['search_avia', [{ ...base, adults: q.party.adults, ...ages, page_size: 30 }]],
    bus: ['search_bus', [{ ...base, adults: q.party.adults, children: q.party.kids.length, page_size: 15 }]],
    etrain: ['search_etrain', [{ ...base, page_size: 15 }]],
  };
  const [tool, variants] = kinds[mode];
  const pages = await Promise.all(variants.map(a => call(tool, a)));
  return { offers: uniq(pages.flatMap(p => p.offers ?? [])), meta: pages[0].meta };
}

const detailsOf = (call: Call, mode: Mode, offer: any) =>
  (mode === 'train' || mode === 'bus') && offer.details_ref
    ? call('get_offer_details', { product_type: mode === 'train' ? 'rail' : 'bus', details_ref: offer.details_ref }).catch(() => undefined)
    : Promise.resolve(undefined);

/** Готовые пути с пересадкой, которые Туту отдаёт, когда прямого поезда нет. */
export function fromPlans(plans: any[], cities: [string, string], party: Party): Way[] {
  const MODE: Record<string, Mode> = { train: 'train', bus: 'bus', avia: 'plane' };
  return plans.flatMap(p => {
    const stops = [cities[0], ...p.legs.slice(1).map((_: any, i: number) => p.via?.[i] ?? ''), cities[1]];
    const legs = p.legs.map((l: any, i: number): Leg | null => {
      const mode = MODE[l.type], url = l.checkout_url ?? l.search_url;
      if (!mode || !url) return null;
      const from = parsePlace(l.from, stops[i]), to = parsePlace(l.to, stops[i + 1]);
      const cats = Object.entries<any>(l.seat_categories ?? {}).filter(([k, c]) => CATEGORY[k] && (c.seats_left ?? 99) >= people(party))
        .map(([k, c]) => ({ id: CATEGORY[k], name: CATEGORY[k], price: money(c.price_from.amount * people(party)), svc: [] as Svc[], ref: { url } }))
        .sort((a, b) => a.price - b.price);
      const name = HOP_NAME[mode]({ voyage_no: l.number, carrier: l.carrier });
      return {
        id: safe(`${mode}-${l.number ?? l.carrier}-${l.departure_at.slice(5, 16)}`), mode, name,
        dep: l.departure_at, arr: l.arrival_at, dur: l.duration_min, from: from.place, to: to.place, cityFrom: stops[i], cityTo: stops[i + 1],
        group: cats.length ? 'Вагон' : '', hops: [{ dep: l.departure_at, arr: l.arrival_at, dur: l.duration_min, from: from.place, to: to.place, name }],
        choices: cats.length ? cats : [{ id: 'std', name: 'Обычное место', price: money((l.price_party ?? l.price_from).amount), svc: [], ref: { url } }],
      };
    });
    return legs.every(Boolean) ? [toWay(legs)] : [];
  });
}

export interface Problem { mode: Mode; error: Error }
// Рейсы показываем по мере ответа, поэтому медленных можно ждать дольше: они никого не держат
const WAIT = { line: 45_000, etrain: 8000, details: 6000, business: 5000 };
/** show получает каждый вид транспорта дважды: сначала рейсы с ценами, потом они же с услугами и бизнес-классом. */
export async function findRoads(call: Call, q: RoadQuery, show: (p: RoadPart) => void = () => {}, wait = WAIT): Promise<RoadResult & { problems: Problem[] }> {
  const modes = q.modes.filter(m => !q.wishes.avoid?.includes(m));
  const problems: Problem[] = [], notes: string[] = [];
  let place: [string, string] = [q.from, q.to], plans: any[] = [];

  // Каждый вид транспорта идёт своей линией: поиск, отбор, подробности
  const lines = await Promise.allSettled(modes.map(async mode => {
    const business: Promise<any[]> = mode === 'plane'
      ? call('search_avia', { origin: q.from, destination: q.to, departure_date: q.date, adults: q.party.adults, ...(q.party.kids.length ? { child_ages: q.party.kids } : {}), service_class: 'C', page_size: 30 }).then(r => r.offers ?? [], () => [])
      : Promise.resolve([]);
    // Электрички на дальних маршрутах почти всегда пустые, а отвечают долго: ждём их недолго
    const { offers, meta } = await patient(offersOf(call, mode, q), mode === 'etrain' ? wait.etrain : wait.line, mode);
    const cities: [string, string] = [meta?.from?.name ?? q.from, meta?.to?.name ?? q.to];
    const part = (ways: Way[]) => show({ mode, ways, from: cities[0], to: cities[1] });
    const raw: Raw[] = offers.flatMap(offer => { const leg = toLeg(mode, offer, cities, q.party, q.wishes.pet); return leg ? [{ mode, offer, way: toWay([leg]) }] : []; });
    const enrich = async (list: Raw[]) => {
      const short = shortlist(list, q.party, q.wishes);
      if (!short.length) return [];
      part(short.map(c => c.way));
      const late = patient(business, wait.business, 'бизнес-класс').catch(() => []);
      const full = await Promise.all(short.map(async c => {
        const [details, biz] = await Promise.all([patient(detailsOf(call, mode, c.offer), wait.details, 'подробности').catch(() => undefined), late]);
        const flight = (o: any) => o.departure_at + o.legs[0].segments.map((s: any) => s.voyage_no).join();
        const leg = toLeg(mode, c.offer, cities, q.party, q.wishes.pet, { details, business: biz.find((b: any) => flight(b) === flight(c.offer)) });
        return leg ? toWay([leg]) : c.way;
      }));
      part(full);
      return full;
    };
    const wanted = raw.filter(r => (q.transfers || !transfers(r.way)) && fits(r.way, q.wishes));
    // Туда и обратно одним днём: приехать нужно днём, уехать вечером. Нет таких рейсов, показываем остальные
    const edge = wanted.filter(({ way: w }) => (q.edge === 'early' ? day(w.legs.at(-1)!.arr) === q.date && hour(w.legs.at(-1)!.arr) <= 15 : !q.edge || hour(w.legs[0].dep) >= 14));
    return { cities, plans: meta?.interchange_routes ?? [], ways: await enrich(edge.length ? edge : wanted), all: () => enrich(raw), some: raw.length > 0 };
  }));

  const done = lines.flatMap((l, i) => { if (l.status === 'rejected') { problems.push({ mode: modes[i], error: l.reason }); return []; } return [l.value]; });
  if (done.length) place = done[0].cities;
  for (const d of done) plans = plans.concat(d.plans);
  let ways = done.flatMap(d => d.ways);
  if (!ways.length && done.some(d => d.some)) {
    notes.push('По вашим пожеланиям рейсов не нашлось, показываем все.');
    ways = (await Promise.all(done.map(d => d.all()))).flat();
  }
  if (!ways.length && q.transfers && plans.length) {
    ways.push(...fromPlans(plans, place, q.party).filter(w => fits(w, q.wishes)).sort((a, b) => score(a, q.party, q.wishes) - score(b, q.party, q.wishes)).slice(0, 4));
    // Туту иногда предлагает ждать пересадку сутки, хотя нужный поезд есть раньше: проверяем стыковку сами
    const gap = (w: Way) => Math.max(...w.legs.slice(1).map((l, i) => minutesBetween(w.legs[i].arr, l.dep)));
    if (ways.length && ways.every(w => gap(w) > MAX_GAP)) {
      show({ ways: [...ways], from: place[0], to: place[1] });
      const hubs = [...new Set(ways.flatMap(w => w.legs.slice(0, -1).map(l => l.cityTo)))].slice(0, 2);
      const own = await patient(findCombos(call, q, hubs), 12_000, 'пересадка').catch(() => null);
      ways.push(...(own?.ways ?? []).filter(w => !ways.some(x => x.id === w.id)));
    }
  }
  return { ways: rank(ways, q.party, q.wishes), from: place[0], to: place[1], at: new Date().toISOString(), notes, problems };
}

export function rank(ways: Way[], party: Party, wishes: Wishes = {}): Way[] {
  const sorted = [...ways].sort((a, b) => score(a, party, wishes) - score(b, party, wishes));
  return sorted.map((w, i) => ({ ...w, best: i === 0 }));
}

/** Путь из двух отдельных билетов через один из городов. */
export async function findCombos(call: Call, q: RoadQuery, hubs: string[], limit = 2): Promise<RoadResult> {
  const modes = q.modes.filter(m => m !== 'plane' && !q.wishes.avoid?.includes(m));
  const notes: string[] = [];
  let ends: [string, string] = [q.from, q.to];
  const legsOf = async (from: string, to: string, date: string, extraModes = modes) => {
    const all = await Promise.allSettled(extraModes.map(async m => ({ m, ...(await offersOf(call, m, { ...q, from, to, date }, true)) })));
    return all.flatMap(a => a.status === 'rejected' ? [] : a.value.offers.flatMap((offer: any) => {
      const c: [string, string] = [a.value.meta?.from?.name ?? from, a.value.meta?.to?.name ?? to];
      const leg = toLeg(a.value.m, offer, c, q.party, q.wishes.pet);
      return leg && leg.hops.length === 1 ? [{ leg, offer, mode: a.value.m }] : [];
    }));
  };
  const found = await Promise.all(hubs.map(async hub => {
    const [first, same, next] = await Promise.all([legsOf(q.from, hub, q.date), legsOf(hub, q.to, q.date), legsOf(hub, q.to, addDays(q.date, 1))]);
    const second = [...same, ...next];
    const pairs = first.flatMap(a => second.filter(b => gapOk(a.leg, b.leg)).map(b => ({ a, b, way: toWay([a.leg, b.leg]) }))).filter(p => fits(p.way, q.wishes));
    pairs.sort((x, y) => score(x.way, q.party, q.wishes) - score(y.way, q.party, q.wishes));
    const top = pairs[0];
    if (!top) return void notes.push(`Через ${hub} удобной стыковки в этот день нет.`);
    const rich = async (x: typeof top.a) => toLeg(x.mode, x.offer, [x.leg.cityFrom, x.leg.cityTo], q.party, q.wishes.pet, { details: await detailsOf(call, x.mode, x.offer) }) ?? x.leg;
    const [la, lb] = await Promise.all([rich(top.a), rich(top.b)]);
    const cheap = (list: typeof first, not: string) => list.filter(x => x.leg.id !== not).sort((x, y) => x.leg.choices[0].price - y.leg.choices[0].price).slice(0, 8).map(x => x.leg);
    la.alts = cheap(first, la.id);
    lb.alts = cheap(second, lb.id);
    lb.stay = second.map(x => x.leg).filter(l => { const g = minutesBetween(la.arr, l.dep); return g >= 960 && g <= 2160; }).sort((x, y) => x.choices[0].price - y.choices[0].price)[0];
    ends = [la.cityFrom, lb.cityTo];
    return toWay([la, lb]);
  }));
  const ways = found.filter((w): w is Way => !!w).sort((a, b) => score(a, q.party, q.wishes) - score(b, q.party, q.wishes)).slice(0, limit);
  return { ways, from: ends[0], to: ends[1], at: new Date().toISOString(), notes };
}

