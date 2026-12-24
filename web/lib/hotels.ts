import type { Hotel, HotelResult, Level, Party, Rate } from './types.ts';
import { daysBetween } from './format.ts';
import { patient, soon } from './wait.ts';

type Call = (name: string, args: Record<string, unknown>) => Promise<any>;
export interface HotelQuery { city: string; in: string; out: string; party: Party; pet: boolean }

const FILTER: Record<Level, Record<string, unknown>> = {
  mini: { hotel_types: ['minihotel', 'guesthouse', 'hostel', 'bedandbreakfast'] },
  three: { stars: [3] },
  four: { stars: [4, 5] },
};
/** Койка в общем номере не считается номером на компанию. */
const SHARED = /общ[а-я]+ номер|койко|место в|капсул|dorm/i;

function bestRate(rooms: any[], breakfast: boolean): Rate | undefined {
  const all = rooms.filter(r => !SHARED.test(r.room_name ?? '')).flatMap(r => (r.rates ?? [])
    .filter((x: any) => !!x.breakfast_included === breakfast && x.price?.amount > 0 && !x.is_business_trip)
    .map((x: any) => ({ room: r.room_name as string, x })));
  const top = all.sort((a, b) => a.x.price.amount - b.x.price.amount)[0];
  return top && {
    price: Math.round(top.x.price.amount), room: top.room,
    freeUntil: top.x.free_cancellation ? top.x.free_cancellation_until ?? undefined : undefined,
    ref: { offer_pack_hash: top.x.offerpack_hash },
  };
}

function petsPolicy(d: any): Hotel['pets'] {
  const text = JSON.stringify([d.hotel?.amenity_groups, d.hotel?.policy]);
  if (/животны[а-я]* (?:не допуска|запрещ)|без животных|с животными (?:запрещ|нельзя|не)/i.test(text)) return 'no';
  return /животн|питом/i.test(text) ? 'yes' : 'ask';
}

const PAGE = 'https://hotel.tutu.ru/';
/** Страница отеля, а не оформление: на ней фото, отзывы и все номера. */
const pageOf = (row: any) => [row.checkout_url, row.checkout_ref?.fallback_url].find(u => typeof u === 'string' && u.startsWith(PAGE)) ?? PAGE;

const placeOf = (row: any) => (row.address ?? '').replace(/(\d)\.(\d)/, '$1,$2');

export function toHotel(level: Level, row: any, d: any): Hotel | null {
  const link = (r?: Rate): Rate | undefined => r && { ...r, ref: { ...row.checkout_ref, ...r.ref } };
  const plain = link(bestRate(d.rooms ?? [], false)), breakfast = link(bestRate(d.rooms ?? [], true));
  if (!plain && !breakfast) return null;
  return {
    id: String(row.hotel_id), level, name: row.name, stars: row.stars ?? 0, rating: row.rating ?? 0, reviews: row.review_count ?? 0,
    place: placeOf(row), address: (d.hotel?.address ?? '').replace(/^Россия,\s*/, ''),
    url: pageOf(row), photo: row.photos?.[0], checkIn: (d.hotel?.check_in_time ?? '14:00').slice(0, 5), checkOut: (d.hotel?.check_out_time ?? '12:00').slice(0, 5),
    plain, breakfast, pets: petsPolicy(d),
    earlyNote: /ранн[а-я]+ заезд/i.test(JSON.stringify(d.hotel?.policy ?? '')) ? 'У отеля есть правила раннего заезда с доплатой, они в описании на Туту.' : undefined,
  };
}

const lowest = (h: Hotel) => Math.min(h.plain?.price ?? Infinity, h.breakfast?.price ?? Infinity);
/** Дешевле и с лучшей оценкой. Лишний балл оценки стоит 12% цены. */
const value = (price: number, rating: number) => price * (1 - (Math.min(rating, 10) - 8) * 0.12);

/** Отель по строке списка: показываем сразу, пока карточка с номерами ещё в пути. */
function toDraft(level: Level, row: any): Hotel {
  const best = row.best_offer, rate: Rate = { price: Math.round(best.price.amount), room: best.room_name ?? '', ref: { ...row.checkout_ref } };
  return {
    id: String(row.hotel_id), level, name: row.name, stars: row.stars ?? 0, rating: row.rating ?? 0, reviews: row.review_count ?? 0, place: placeOf(row), address: '',
    url: pageOf(row), photo: row.photos?.[0], checkIn: '14:00', checkOut: '12:00', pets: 'ask', draft: true, ...(best.breakfast_included ? { breakfast: rate } : { plain: rate }),
  };
}

/** Что показать, пока номера не проверены: лучшая строка списка, но не койка в общем номере. */
function pickDraft(level: Level, rows: any[]): Hotel | null {
  const row = rows.find(r => !SHARED.test(r.best_offer.room_name ?? ''));
  return row ? toDraft(level, row) : null;
}

const WAIT = { list: 20_000, card: 15_000, grace: 2500 };
/** Всё берём из Туту. Каждый отель отдаём в show дважды: сначала по списку, потом с проверенными номерами. quick — только список. */
export async function findHotels(call: Call, q: HotelQuery, show: (h: Hotel) => void = () => {}, quick = false, wait = WAIT): Promise<HotelResult> {
  const nights = daysBetween(q.in, q.out);
  const base = { city_name: q.city, check_in: q.in, check_out: q.out, adults: q.party.adults, ...(q.party.kids.length ? { children_ages: q.party.kids } : {}) };
  let city = q.city;
  const level = async (id: Level): Promise<Hotel | null> => {
    const pets = q.pet ? { hotel_amenities: ['pets'] } : {};
    const list = (more: object) => call('search_hotels', { ...base, ...FILTER[id], ...pets, ...more, page_size: 15 });
    const page = await patient(list({ min_rating: 8 }).then(p => (p.hotels?.length ? p : list({}))), wait.list, 'Список отелей');
    city = page.meta?.resolved_geo?.name ?? city;
    const rows = (page.hotels ?? []).filter((h: any) => h.best_offer?.price?.amount > 0);
    const known = rows.filter((h: any) => h.review_count >= 20);
    // Цена в списке бывает ниже реальных номеров, поэтому двух лучших проверяем по карточке отеля
    const top = [...(known.length ? known : rows)].sort((a: any, b: any) => value(a.best_offer.price.amount, a.rating) - value(b.best_offer.price.amount, b.rating)).slice(0, 2);
    const draft = pickDraft(id, top);
    if (draft) show(draft);
    if (quick) return draft;
    // Карточка: null — номеров нет, undefined — не ответила
    const cards = await soon<Hotel | null>(top.map((row: any) =>
      call('get_offer_details', { product_type: 'hotels', offer_id: String(row.hotel_id), check_in: q.in, check_out: q.out, adults: q.party.adults, ...(q.party.kids.length ? { children_ages: q.party.kids } : {}) })
        .then(d => toHotel(id, row, d))), wait.card, wait.grace);
    const best = cards.filter((h): h is Hotel => !!h).sort((a, b) => value(lowest(a), a.rating) - value(lowest(b), b.rating))[0];
    if (best) { show(best); return best; }
    return pickDraft(id, top.filter((_: any, i: number) => cards[i] === undefined));
  };
  const found = await Promise.allSettled((['mini', 'three', 'four'] as Level[]).map(level));
  const hotels = found.flatMap(f => (f.status === 'fulfilled' && f.value ? [f.value] : []));
  const failed = found.find(f => f.status === 'rejected');
  if (!hotels.length && failed) throw (failed as PromiseRejectedResult).reason;
  return { hotels, city, in: q.in, out: q.out, nights, at: new Date().toISOString(), ...(quick ? { partial: true } : {}) };
}
