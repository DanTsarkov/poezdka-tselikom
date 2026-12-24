import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findHotels } from '../lib/hotels.ts';
import { addHotel, hotelFor, hotelKey } from '../lib/calc.ts';
import { hedge } from '../lib/wait.ts';
import type { Data, Hotel } from '../lib/types.ts';

const card = JSON.parse(readFileSync(new URL('./fixtures/hotel.json', import.meta.url), 'utf8'));
const never = new Promise<never>(() => {}), after = <T,>(ms: number, v: T) => new Promise<T>(ok => setTimeout(ok, ms, v));
const ask = { city: 'Казань', in: '2027-01-15', out: '2027-01-17', party: { adults: 2, kids: [] }, pet: false };
const wait = { list: 120, card: 80, grace: 20 };
const row = (id: string, price: number, room = 'Стандарт') => ({ hotel_id: id, name: id, rating: 8.5, review_count: 90, stars: 3, address: '1 км от центра', checkout_ref: { hotel_alias: id }, best_offer: { price: { amount: price }, room_name: room } });
const levelOf = (a: any) => (a.hotel_types ? 'mini' : a.stars.length === 1 ? 'three' : 'four');
type Reply = (level: string, id?: string) => unknown;
const fake = (list: Reply, details: Reply) => {
  const names: string[] = [];
  return { names, call: async (name: string, args: any) => { names.push(name); return name === 'search_hotels' ? { hotels: await list(levelOf(args)) } : details('', args.offer_id); } };
};
const rows = (l: string) => [row(l + '1', 5000), row(l + '2', 5500)];

test('отель виден сразу по списку Туту, карточка потом уточняет цену', async () => {
  const seen: Hotel[] = [], { call, names } = fake(rows, () => after(15, card));
  const r = await findHotels(call, ask, h => seen.push(h), false, wait);
  const three = seen.filter(h => h.level === 'three');
  assert.deepEqual(three.map(h => [h.draft, h.plain!.price]), [[true, 5000], [undefined, 4327]]);
  assert.equal(r.hotels.length, 3);
  assert.ok(r.hotels.every(h => !h.draft));
  assert.deepEqual([...new Set(names)].sort(), ['get_offer_details', 'search_hotels']);   // только Туту
});

test('быстрый запрос берёт только список', async () => {
  const { call, names } = fake(rows, () => card);
  const r = await findHotels(call, ask, undefined, true, wait);
  assert.ok(r.partial && r.hotels.length === 3 && r.hotels.every(h => h.draft));
  assert.ok(names.every(n => n === 'search_hotels'));
});

test('зависшая карточка не держит отели: ждём вторую недолго, без обеих остаётся цена из списка', async () => {
  const t = Date.now(), one = await findHotels(fake(rows, (_, id) => (id!.endsWith('1') ? never : card)).call, ask, undefined, false, wait);
  assert.ok(Date.now() - t < 70);
  assert.ok(one.hotels.every(h => !h.draft && h.name.endsWith('2')));
  const none = await findHotels(fake(rows, () => never).call, ask, undefined, false, wait);
  assert.deepEqual(none.hotels.map(h => [h.level, h.draft, h.plain!.price]), [['mini', true, 5000], ['three', true, 5000], ['four', true, 5000]]);
});

test('зависший уровень не мешает остальным, а если молчат все, это ошибка', async () => {
  const seen: string[] = [], r = await findHotels(fake(l => (l === 'mini' ? never : rows(l)), () => card).call, ask, h => seen.push(h.level), false, wait);
  assert.deepEqual(r.hotels.map(h => h.level), ['three', 'four']);
  assert.ok(!seen.includes('mini') && seen.includes('four'));
  await assert.rejects(findHotels(fake(() => never, () => card).call, ask, undefined, false, wait), /долго не отвечает/);
});

test('номеров нет ни в одной карточке: отель из списка не предлагаем', async () => {
  const r = await findHotels(fake(rows, () => ({ rooms: [] })).call, ask, undefined, false, wait);
  assert.equal(r.hotels.length, 0);
});

test('койка в общем номере не попадает в черновик', async () => {
  const r = await findHotels(fake(l => [row(l + '1', 900, 'Койко-место в общем номере'), row(l + '2', 4000)], () => card).call, ask, undefined, true, wait);
  assert.ok(r.hotels.every(h => h.plain!.price === 4000));
});

test('если запрос завис, спрашиваем ещё раз и берём первый ответ', async () => {
  let n = 0;
  assert.equal(await hedge(() => (n++ ? after(5, 'второй') : never), 10), 'второй');
  n = 0;
  assert.equal(await hedge(() => { n++; return after(5, 'первый'); }, 30), 'первый');
  assert.equal(n, 1);
  await assert.rejects(hedge(() => Promise.reject(new Error('нет города')), 10), /нет города/);
});

test('пока уровень не пришёл, другим его не подменяем; черновик не затирает проверенный отель', () => {
  const h = (level: Hotel['level'], price: number, draft?: boolean): Hotel => ({ id: level, level, name: level, stars: 3, rating: 8, reviews: 50, place: '', address: '', url: '', checkIn: '14:00', checkOut: '12:00', pets: 'ask', plain: { price, room: '', ref: {} }, draft });
  const st = { in: '2027-01-15', out: '2027-01-17', nights: 2 }, key = hotelKey(st, false);
  const d = (r: Data['hotels'][string]): Data => ({ party: ask.party, there: [], back: [], hotels: { [key]: r } });
  let r = addHotel(undefined, h('mini', 3000, true), 'Казань', st);
  assert.equal(r.partial, true);
  assert.equal(hotelFor(d(r), st, 'three', false, false), null);
  assert.equal(hotelFor(d(r), st, 'mini', false, false)!.exact, false);
  assert.equal(hotelFor(d(r), st, 'mini', false, false)!.price, 3000);
  r = addHotel(addHotel(r, h('mini', 2800), 'Казань', st), h('mini', 3000, true), 'Казань', st);
  assert.equal(hotelFor(d(r), st, 'mini', false, false)!.price, 2800);
  assert.equal(hotelFor(d(r), st, 'mini', false, false)!.exact, true);
  assert.equal(hotelFor(d({ ...r, partial: undefined }), st, 'three', false, false)!.price, 2800);   // поиск закончен, такого уровня нет
  assert.equal(addHotel({ ...r, partial: undefined }, h('three', 1, true), 'Казань', st).hotels.length, 1);
  // Список заранее взят по датам формы, а поезд приходит на день позже: цена примерная
  const late = { in: '2027-01-16', out: '2027-01-17', nights: 1 };
  assert.deepEqual([hotelFor(d(r), late, 'mini', false, false)!.price, hotelFor(d(r), late, 'mini', false, false)!.exact], [1400, false]);
});
