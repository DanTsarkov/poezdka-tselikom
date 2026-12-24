import test from 'node:test';
import assert from 'node:assert/strict';
import { progress, listed } from '../lib/ready.ts';
import { apply, freshState, hotelKey, stayOf } from '../lib/calc.ts';
import { toWay } from '../lib/road.ts';
import type { Data, HotelResult, Leg, Way } from '../lib/types.ts';

const way = (id: string, dep: string, arr: string): Way => toWay([{
  id, mode: 'train', name: id, dep: dep + ':00+03:00', arr: arr + ':00+03:00', dur: 600, from: 'A', to: 'B', cityFrom: 'A', cityTo: 'B', group: '',
  hops: [{ dep, arr, from: 'A', to: 'B', name: id, dur: 1 }], choices: [{ id: 'x', name: 'x', price: 1000, svc: [], ref: {} }],
} as Leg]);
const roads = { there: [way('туда', '2027-01-14T20:00', '2027-01-15T08:00')], back: [way('обратно', '2027-01-17T20:00', '2027-01-18T08:00')] };
const base: Data = { ...roads, party: { adults: 2, kids: [] }, hotels: {}, dates: { out: '2027-01-14', ret: '2027-01-17' },
  food: { levels: { low: { b: 1, l: 1, d: 1 }, mid: { b: 1, l: 1, d: 1 }, high: { b: 1, l: 1, d: 1 } }, cafes: [], sources: [], at: '' },
  city: { transit: '', fare: 45, taxi: 350, taxiArrival: 480, car: 310, parking: 150, sources: [], at: '' }, fun: { items: [], sources: [], at: '' } };
const s = freshState(base), key = hotelKey(stayOf(base, s)!, false);
const rooms = (partial?: boolean): HotelResult => ({ city: 'B', in: '', out: '', nights: 2, at: '', partial, hotels: [{ id: 'h', level: s.hotel, name: 'h', stars: 3, rating: 9, reviews: 1, place: '', address: '', url: '', checkIn: '14:00', checkOut: '12:00', pets: 'ask', plain: { price: 5000, room: '', ref: {} } }] } as HotelResult);
const full: Data = { ...base, hotels: { [key]: rooms() } }, ok = { food: 'ok', city: 'ok', fun: 'ok' };

test('всё загружено: ждать нечего, всё посчитано', () => {
  assert.deepEqual(progress(full, s, ok, 'ok'), { left: [], missing: [] });
});

test('каждый этап по отдельности держит сумму', () => {
  assert.deepEqual(progress({ ...full, seeking: true }, s, ok, 'ok').left, ['road']);
  assert.deepEqual(progress({ ...full, hotels: { [key]: rooms(true) } }, s, ok, 'load').left, ['stay']);
  for (const t of ['food', 'city', 'fun'] as const) assert.deepEqual(progress({ ...full, [t]: undefined }, s, { ...ok, [t]: 'load' }, 'ok').left, [t]);
});

test('сменились даты: прежнее «готово» про отель уже не считается', () => {
  assert.deepEqual(progress(base, s, ok, 'ok').left, ['stay']);
});

test('выключенное не держит сумму', () => {
  const off = apply({ ...full, seeking: true }, s, 'inc|road');
  assert.deepEqual(progress({ ...full, seeking: true }, off, ok, 'ok').left.includes('road'), false);
  assert.deepEqual(progress(base, apply(base, s, 'inc|stay'), ok, 'load').left, []);
});

test('этап сорвался: не ждём его вечно, а говорим, чего в сумме нет', () => {
  assert.deepEqual(progress({ ...base, food: undefined }, s, { ...ok, food: 'Ошибка' }, 'Туту не ответил'), { left: [], missing: ['stay', 'food'] });
  assert.deepEqual(progress({ ...base, hotels: { [key]: { ...rooms(), hotels: [] } } }, s, ok, 'ok'), { left: [], missing: ['stay'] });
});

test('перечисление словами', () => {
  assert.equal(listed(['road']), 'рейсы');
  assert.equal(listed(['road', 'stay', 'food']), 'рейсы, отель и еду');
});
