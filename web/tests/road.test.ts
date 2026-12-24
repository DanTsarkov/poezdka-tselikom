import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defaultChoice, findCombos, findRoads, fits, fromPlans, overnight, parsePlace, toLeg, toWay, transfers, wayPrice, wayTime } from '../lib/road.ts';
import { toHotel } from '../lib/hotels.ts';
import { parseRpc, placeProblem } from '../lib/mcp.ts';

const load = (n: string) => JSON.parse(readFileSync(new URL(`./fixtures/${n}.json`, import.meta.url), 'utf8'));
const two = { adults: 2, kids: [] }, MK: [string, string] = ['Москва', 'Казань'];
const rail = load('rail'), details = load('rail-details');
const find = (n: string) => rail.offers.find((o: any) => o.legs[0].segments[0].voyage_no === n);

test('поезд: цена за одно место умножается на компанию', () => {
  const leg = toLeg('train', find('128М'), MK, two, false, { details })!;
  const by = Object.fromEntries(leg.choices.map(c => [c.name, c.price]));
  assert.equal(by['Сидячий'], 3172);
  assert.equal(by['Плацкарт'], 5038);
  assert.equal(by['Купе'], 6336);
  assert.equal(by['СВ'], 20229);
  assert.equal(leg.from, 'Москва, Казанский вокзал');
  assert.equal(leg.to, 'Казань Пассажирский');
});

test('поезд: места в вагоне не хватает на всех, берём ряд, где хватает', () => {
  const offer = find('026Г');   // купе 3590 осталось 2 места
  const four = toLeg('train', offer, MK, { adults: 4, kids: [] })!;
  const coupe = four.choices.find(c => c.name === 'Купе');
  assert.ok(!coupe || coupe.scarce || coupe.price > 3590.38 * 4 - 1);
});

test('поезд с питомцем: сидячий только там, где животных пускают', () => {
  const leg = toLeg('train', find('128М'), MK, two, true, { details })!;
  assert.ok(leg.choices.find(c => c.name === 'Сидячий')!.svc.includes('paw'));
  assert.ok(leg.choices.find(c => c.name === defaultChoice(leg, true))!.svc.includes('paw'));
});

test('ночной поезд сразу со спальным местом', () => {
  const leg = toLeg('train', find('128М'), MK, two, false, { details })!;
  assert.ok(overnight(leg));
  assert.equal(defaultChoice(leg), 'Плацкарт');
});

test('самолёт: цена уже за всех, багаж и возврат по тарифу', () => {
  const offer = load('avia').offers[0];
  const leg = toLeg('plane', offer, MK, two)!;
  assert.deepEqual(leg.choices.map(c => [c.name, c.price]), [['Базовый', 7321], ['Выгодный', 11464], ['Максимум', 19407]]);
  assert.ok(!leg.choices[0].svc.includes('bag'));
  assert.ok(leg.choices[2].svc.includes('refund'));
  assert.notEqual(leg.choices[0].ref.offer_hash, leg.choices[2].ref.offer_hash);
});

test('автобус: выключенные услуги не показываем', () => {
  const leg = toLeg('bus', load('bus').offers[0], MK, two, false, { details: load('bus-details') })!;
  assert.equal(leg.choices[0].price, 5980);
  assert.ok(!leg.choices[0].svc.includes('wifi'));
  assert.ok(leg.choices[0].svc.includes('ticket'));
  assert.equal(leg.from, 'Москва, Автовокзал Центральный (Щёлковский)');
});

test('названия вокзалов без служебных кодов', () => {
  assert.deepEqual(parsePlace('Москва — Шереметьево (SVO), терм. D', 'Москва'), { city: 'Москва', place: 'Москва, Шереметьево (SVO), терм. D' });
  assert.equal(parsePlace('Владимир, 2060340', 'Владимир').place, 'Владимир');
});

test('готовые пути с пересадкой, когда прямых нет', () => {
  const ways = fromPlans(load('rail-plans').meta.interchange_routes, ['Псков', 'Казань'], two);
  assert.ok(ways.length > 0);
  for (const w of ways) {
    assert.ok(transfers(w) >= 1);
    assert.ok(w.legs.every(l => String(l.choices[0].ref.url).startsWith('https://')));
    assert.ok(wayPrice(w, []) > 0 && wayTime(w) > 0);
  }
});

const fake = (map: Record<string, any>) => async (name: string) => {
  const v = map[name];
  if (v instanceof Error) throw v;
  if (v === undefined) throw new Error('нет данных');
  return v;
};
const q = { from: 'Москва', to: 'Казань', date: '2027-01-14', party: two, modes: ['train', 'plane', 'bus', 'etrain'] as any, wishes: {}, transfers: true };

test('один вид транспорта не ответил, остальные на месте', async () => {
  const r = await findRoads(fake({ search_rail: rail, search_avia: load('avia'), search_bus: new Error('502') }), q);
  assert.ok(r.ways.some(w => w.legs[0].mode === 'train') && r.ways.some(w => w.legs[0].mode === 'plane'));
  assert.equal(r.ways.filter(w => w.best).length, 1);
  assert.equal(r.problems.length, 2);
});

test('пожелания: без пересадок и без самолёта', async () => {
  const r = await findRoads(fake({ search_rail: rail, search_avia: load('avia'), search_bus: load('bus') }), { ...q, wishes: { avoid: ['plane'], directOnly: true } });
  assert.ok(r.ways.length && r.ways.every(w => w.legs[0].mode !== 'plane' && !transfers(w)));
});

test('ничего не нашлось: пустой список, а не падение', async () => {
  const empty = { offers: [], meta: {} };
  const r = await findRoads(fake({ search_rail: empty, search_avia: empty, search_bus: empty, search_etrain: empty }), q);
  assert.deepEqual(r.ways, []);
});

const leg = (mode: any, dep: string, arr: string, price: number, a: string, b: string) => ({
  offer_id: dep + mode, departure_at: dep, arrival_at: arr, duration_min: (Date.parse(arr) - Date.parse(dep)) / 6e4, price: { amount: price }, checkout_ref: { transport: mode },
  variants: [{ price: { amount: price }, seat_category: 'SEDENTARY', service_class: '2С', seats_left: 50 }],
  legs: [{ segments: [{ from: a, to: b, departure_at: dep, arrival_at: arr, duration_min: 1, carrier: 'X', voyage_no: '1' + dep.slice(11, 13) }] }],
});
test('стыковка: успеваем пересесть, предлагаем замену и остаться на день', async () => {
  const call = async (name: string, a: any) => {
    if (name === 'search_rail' && a.origin === 'Москва') return { offers: [leg('train', '2027-01-14T06:30:00+03:00', '2027-01-14T10:20:00+03:00', 1500, 'A', 'B')], meta: {} };
    if (name === 'search_bus' && a.origin !== 'Москва') return { meta: {}, offers: a.departure_date === '2027-01-14'
      ? [leg('bus', '2027-01-14T10:30:00+03:00', '2027-01-14T16:00:00+03:00', 2000, 'B', 'C'), leg('bus', '2027-01-14T12:00:00+03:00', '2027-01-14T18:00:00+03:00', 2600, 'B', 'C')]
      : [leg('bus', '2027-01-15T12:00:00+03:00', '2027-01-15T18:00:00+03:00', 2500, 'B', 'C')] };
    return { offers: [], meta: {} };
  };
  const r = await findCombos(call, q, ['Нижний Новгород']);
  assert.equal(r.ways.length, 1);
  assert.equal(r.ways[0].legs[1].dep, '2027-01-14T12:00:00+03:00');       // 10 минут на пересадку мало
  assert.equal(r.ways[0].legs[1].stay!.dep, '2027-01-15T12:00:00+03:00');
  assert.equal(r.ways[0].title, 'Поезд и автобус через Нижний Новгород');
  assert.ok(!fits(toWay([r.ways[0].legs[0], r.ways[0].legs[1].stay!]), { noNightTransfer: true }));
});

test('отель: цена из карточки, завтрак отдельно', () => {
  const h = toHotel('three', { hotel_id: 1, name: 'Султан', rating: 8.3, address: '1.9 км от центра', checkout_ref: { hotel_alias: 'x' } }, load('hotel'))!;
  assert.equal(h.plain!.price, 4327);
  assert.equal(h.breakfast!.price, 6535);
  assert.equal(h.place, '1,9 км от центра');
  assert.equal(h.checkIn, '15:00');
  const row = { hotel_id: 1, name: 'x' }, page = 'https://hotel.tutu.ru/offers/details?geo_id=1';
  assert.equal(toHotel('three', { ...row, checkout_url: page }, load('hotel'))!.url, page);
  assert.equal(toHotel('three', { ...row, checkout_url: 'https://evil.example/', checkout_ref: { fallback_url: page } }, load('hotel'))!.url, page);
  assert.equal(h.url, 'https://hotel.tutu.ru/');
  assert.ok(h.breakfast!.ref.offer_pack_hash && h.breakfast!.ref.hotel_alias);
});

test('ответы сервера и ошибки города', () => {
  assert.deepEqual(parseRpc('event: message\ndata: {"result":{"content":[{"text":"{\\"a\\":1}"}]}}\n'), { a: 1 });
  assert.throws(() => parseRpc('{"result":{"isError":true,"content":[{"text":"плохо"}]}}'), /плохо/);
  assert.match(placeProblem("could not resolve origin='Ывапро' for railway: no place with this name")!, /Не нашли город «Ывапро»/);
  assert.equal(placeProblem("railway cannot search origin='Советск': has no railway_id"), null);
});
