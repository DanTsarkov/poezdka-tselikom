import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findRoads, toWay } from '../lib/road.ts';
import { arrive, mergeWays } from '../lib/arrive.ts';
import { apply, costs, econ, fitBudget, foodRows, freshState, lux, stayOf, total } from '../lib/calc.ts';
import { pack } from '../lib/link.ts';
import type { Data, Leg, Mode, Way } from '../lib/types.ts';

const party = { adults: 2, kids: [] };
const way = (id: string, mode: Mode, dep: string, arr: string, prices: Record<string, number>): Way => toWay([{
  id, mode, name: id, dep: dep + ':00+03:00', arr: arr + ':00+03:00', dur: (Date.parse(arr + 'Z') - Date.parse(dep + 'Z')) / 6e4, from: 'A', to: 'B', cityFrom: 'A', cityTo: 'B', group: '',
  hops: [{ dep, arr, from: 'A', to: 'B', name: id, dur: 1 }], choices: Object.entries(prices).map(([name, price]) => ({ id: name, name, price, svc: [], ref: {} })),
} as Leg]);
const plane = way('самолёт', 'plane', '2027-01-15T09:00', '2027-01-15T11:00', { Эконом: 16000 });
const train = way('поезд', 'train', '2027-01-14T20:00', '2027-01-15T08:00', { Плацкарт: 5000, Купе: 7000 });
const home = way('обратно', 'train', '2027-01-17T20:00', '2027-01-18T08:00', { Плацкарт: 5000 });
const none = { there: [], back: [] };

test('пока нет рейсов в обе стороны, пару не собираем', () => {
  assert.equal(arrive({ there: [plane], back: [] }, none, freshState(none), party, { locked: false }), null);
});

test('пришёл рейс лучше: совет меняется, остальной выбор человека остаётся', () => {
  const mine = { ...freshState(none), hotel: 'four' as const, food: 'low' as const };
  const a = arrive({ there: [plane], back: [home] }, none, mine, party, { locked: false })!;
  assert.equal(a.state.there.way, plane.id);
  const b = arrive({ there: [plane, train], back: [home] }, a.ways, a.state, party, { locked: false })!;
  assert.equal(b.state.there.way, train.id);
  assert.deepEqual(b.ways.there.map(w => w.best), [false, true]);
  assert.deepEqual([b.state.hotel, b.state.food], ['four', 'low']);
});

test('дорогу человек выбрал сам: новые рейсы только добавляются', () => {
  const a = arrive({ there: [plane], back: [home] }, none, freshState(none), party, { locked: false })!;
  const b = arrive({ there: [plane, train], back: [home] }, a.ways, a.state, party, { locked: true })!;
  assert.equal(b.state.there.way, plane.id);
  assert.equal(b.ways.there.length, 2);
});

test('подробности переименовали вагон: остаётся вагон с той же ценой', () => {
  const a = arrive({ there: [train], back: [home] }, none, freshState(none), party, { locked: false })!;
  const s = apply({ ...a.ways, party, hotels: {} }, a.state, `opt|there|${train.id}|0|Купе`);
  const full = way('поезд', 'train', '2027-01-14T20:00', '2027-01-15T08:00', { Плацкарт: 5000, 'Купе с услугами': 7000 });
  assert.deepEqual(arrive({ there: [full], back: [home] }, a.ways, s, party, { locked: true })!.state.there.picks[train.id], ['Купе с услугами']);
});

test('рейс из ссылки пришёл не первым: как придёт, он и будет выбран', () => {
  const d: Data = { there: [plane, train], back: [home], party, hotels: {} }, s = freshState(d);
  const chosen = pack(d, { ...s, there: { ...s.there, way: plane.id } });
  const a = arrive({ there: [train], back: [home] }, none, freshState(none), party, { locked: false, chosen })!;
  assert.equal(a.state.there.way, train.id);
  assert.equal(arrive({ there: [train, plane], back: [home] }, a.ways, a.state, party, { locked: false, chosen })!.state.there.way, plane.id);
});

test('новая версия рейса заменяет старую, свои пути человека не теряются', () => {
  const own = { ...plane, id: 'свой', custom: true };
  assert.deepEqual(mergeWays([plane, own], [{ ...plane, title: 'полный' }, train]).map(w => w.title), ['полный', plane.title, train.title]);
});

test('пока дорога ищется, отель и еда считаются по датам формы', () => {
  const hotels = {}, d: Data = { ...none, party, hotels, dates: { out: '2027-01-14', ret: '2027-01-17' }, seeking: true,
    food: { levels: { low: { b: 300, l: 300, d: 400 }, mid: { b: 400, l: 500, d: 700 }, high: { b: 700, l: 1100, d: 1500 } }, cafes: [], sources: [], at: '' } };
  const s = freshState(d);
  assert.deepEqual(stayOf(d, s), { in: '2027-01-14', out: '2027-01-17', nights: 3 });
  assert.ok(foodRows(d, s).length && costs(d, s).tickets === 0);
  for (const x of [econ(d, s), lux(d, s), fitBudget(d, s, 20000).state, fitBudget(d, s, 1).state]) assert.ok(total(d, x) > 0);
  const off = apply(d, s, 'inc|road');
  assert.equal(off.inc.road, false);
  assert.equal(apply(d, off, 'inc|road').inc.road, true);                         // ещё ищем: передумать можно
  assert.equal(apply({ ...d, seeking: false }, off, 'inc|road').inc.road, false); // билетов нет: включать нечего
});

// ---------- Поиск по частям ----------
const rail = JSON.parse(readFileSync(new URL('./fixtures/rail.json', import.meta.url), 'utf8'));
const never = new Promise<never>(() => {}), after = <T,>(ms: number, v: T) => new Promise<T>(ok => setTimeout(ok, ms, v));
const q = { from: 'Москва', to: 'Казань', date: rail.offers[0].departure_at.slice(0, 10), party, modes: ['train', 'plane', 'bus'] as Mode[], wishes: {}, transfers: true };
const wait = { line: 60, etrain: 30, details: 40, business: 20 };

test('поезда видны до подробностей, зависшие самолёты их не держат', async () => {
  const seen: { mode?: Mode; n: number; ms: number }[] = [], t = Date.now();
  const call = async (name: string) => (name === 'search_rail' ? rail : name === 'get_offer_details' ? after(25, {}) : name === 'search_avia' ? never : { offers: [] });
  const r = await findRoads(call, q, p => seen.push({ mode: p.mode, n: p.ways.length, ms: Date.now() - t }), wait);
  const trains = seen.filter(x => x.mode === 'train');
  assert.ok(trains.length === 2 && trains[0].n > 0 && trains[0].ms < 20, JSON.stringify(seen));
  assert.ok(r.ways.length > 0 && r.ways[0].best);
  assert.deepEqual(r.problems.map(p => p.mode), ['plane']);
});
