import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Data, Hotel, Leg, Way } from '../lib/types.ts';
import { apply, cityRows, costs, delta, econ, feasible, fitBudget, foodRows, freshState, hotelKey, hotelOf, lux, mend, pairOk, spread, stayFor, stayOf, total, wayOf } from '../lib/calc.ts';
import { rank, toWay } from '../lib/road.ts';
import { forParty, num, plural, range, signed, via } from '../lib/format.ts';
import { pack, packedInc, unpack } from '../lib/link.ts';
import { readFood, tidySources } from '../lib/place.ts';
import { withMarks } from '../lib/gemini.ts';

const leg = (id: string, mode: Leg['mode'], dep: string, arr: string, prices: Record<string, number>): Leg => ({
  id, mode, name: id, dep: dep + ':00+03:00', arr: arr + ':00+03:00', dur: (Date.parse(arr + 'Z') - Date.parse(dep + 'Z')) / 6e4, from: 'A', to: 'B', cityFrom: 'A', cityTo: 'B', group: 'Вагон',
  hops: [{ dep, arr, from: 'A', to: 'B', name: id, dur: 1 }],
  choices: Object.entries(prices).map(([name, price]) => ({ id: name, name, price, svc: /плац|купе|СВ/i.test(name) ? ['bed'] : [], ref: {} })),
});
const way = (l: Leg, best = false): Way => ({ ...toWay([l]), best });
const hotel = (level: Hotel['level'], plain: number, breakfast?: number): Hotel => ({
  id: level, level, name: level, stars: 3, rating: 9, reviews: 100, place: '', address: '', url: '', checkIn: '14:00', checkOut: '12:00', pets: 'ask',
  plain: { price: plain, room: 'x', ref: {} }, breakfast: breakfast ? { price: breakfast, room: 'x', ref: {} } : undefined,
});
const make = (): Data => ({
  party: { adults: 2, kids: [] },
  there: [way(leg('поезд', 'train', '2027-01-14T19:16', '2027-01-15T07:50', { Сидячий: 3000, Плацкарт: 5000, Купе: 6400 }), true), way(leg('самолёт', 'plane', '2027-01-14T18:00', '2027-01-14T19:40', { Базовый: 10000, Максимум: 16000 }))],
  back: [way(leg('поезд2', 'train', '2027-01-17T22:24', '2027-01-18T09:38', { Плацкарт: 4800, Купе: 7000 }), true)],
  hotels: { '2027-01-15|2027-01-17|': { hotels: [hotel('mini', 3300, 4300), hotel('three', 7200, 8200), hotel('four', 13600, 15000)], city: 'B', in: '2027-01-15', out: '2027-01-17', nights: 2, at: '' } },
  food: { levels: { low: { b: 300, l: 300, d: 400 }, mid: { b: 400, l: 500, d: 700 }, high: { b: 700, l: 1100, d: 1500 } }, cafes: [], sources: [], at: '' },
  city: { transit: 'Метро и автобусы', fare: 45, taxi: 350, taxiArrival: 480, car: 310, parking: 150, sources: [], at: '' },
  fun: { items: [{ id: 'f0', name: 'Кремль', note: '', price: 1800 }, { id: 'f1', name: 'Колесо', note: '', price: 800 }], sources: [], at: '' },
});

test('числа совпадают с расчётом макета', () => {
  const d = make(), s = freshState(d);
  // Завтрак 15-го в кафе 2×400, обеды 6×500, ужины 6×700, завтраки 16 и 17 в отеле
  assert.deepEqual(foodRows(d, s).map(r => r[1] * r[2]), [800, 0, 3000, 4200]);
  assert.deepEqual(cityRows(d, s).map(r => [r[1], r[2]]), [[16, 45], [1, 480]]);
  assert.deepEqual(cityRows(d, s, 'taxi').map(r => r[1]), [10]);
  assert.deepEqual(cityRows(d, s, 'car').map(r => r[1]), [8, 3]);
  assert.deepEqual(costs(d, s), { tickets: 9800, hotel: 8200, food: 8000, city: 1200, fun: 0 });
});

test('подпись «+/−» равна разнице итогов', () => {
  const d = make(), s = freshState(d);
  for (const a of ['opt|there|' + s.there.way + '|0|Купе', 'hotel|four', 'breakfast|no', 'food|low', 'city|taxi', 'fun|f0', 'inc|food'])
    assert.equal(total(d, s) + delta(d, s, a), total(d, apply(d, s, a)), a);
  assert.equal(delta(d, s, 'opt|there|' + s.there.way + '|0|Купе'), 1400);
  assert.equal(delta(d, s, 'breakfast|no'), -1000 + 4 * 400);
});

test('даты отеля следуют из дороги', () => {
  const d = make(), night = way(leg('б', 'bus', '2027-01-14T14:30', '2027-01-15T02:55', { std: 1 }));
  assert.deepEqual(stayFor(night, d.back[0]), { in: '2027-01-14', out: '2027-01-17', nights: 3 });
  assert.deepEqual(stayFor(d.there[0], way(leg('п', 'train', '2027-01-17T00:20', '2027-01-17T12:00', { std: 1 }))).nights, 1);
});

test('другие даты отеля: считаем по цене за ночь, пока не загрузили точную', () => {
  const d = make(), s = apply(d, freshState(d), 'way|there|самолёт');
  assert.equal(stayOf(d, s)!.nights, 3);
  assert.deepEqual([hotelOf(d, s)!.exact, hotelOf(d, s)!.price], [false, 12300]);
  assert.equal(d.hotels[hotelKey(stayOf(d, s)!, false)], undefined);
});

test('поездка на день: отель не нужен, расчёт не ломается', () => {
  const d = make();
  d.there = [way(leg('у', 'train', '2027-01-14T07:00', '2027-01-14T10:00', { Сидячий: 1000 }), true)];
  d.back = [way(leg('в', 'train', '2027-01-14T20:00', '2027-01-14T23:00', { Сидячий: 1000 }), true)];
  const s = freshState(d);
  assert.equal(stayOf(d, s)!.nights, 0);
  assert.equal(costs(d, s).hotel, 0);
  assert.deepEqual(foodRows(d, s).map(r => r[1]), [2, 2, 2]);
});

test('нет билетов, отелей и ИИ: сумма ноль, без падения', () => {
  const d: Data = { party: { adults: 1, kids: [] }, there: [], back: [], hotels: {} }, s = freshState(d);
  assert.equal(total(d, s), 0);
  assert.deepEqual(spread(costs(d, s)).rows, []);
  assert.equal(total(d, econ(d, s)), 0);
  assert.equal(fitBudget(d, s, 1000).short, 0);
});

test('экономно дешевле, с размахом дороже', () => {
  const d = make(), s = freshState(d);
  assert.ok(total(d, econ(d, s)) < total(d, s));
  assert.ok(total(d, lux(d, s)) > total(d, s));
});

test('бюджет: укладываемся, а если нельзя, говорим сколько не хватает', () => {
  const d = make(), s = freshState(d);
  for (const b of [17080, 22000, 30000, 60000]) {
    const r = fitBudget(d, s, b);
    assert.equal(r.short, 0);
    assert.ok(total(d, r.state) <= b, `${b}: ${total(d, r.state)}`);
  }
  assert.equal(fitBudget(d, s, 17000).short, 80);
  const low = fitBudget(d, s, 5000);
  assert.equal(low.short, total(d, low.state) - 5000);
  assert.ok(low.short > 0);
});

test('семья: места, такси на пятерых, подписи', () => {
  const d = make();
  d.party = { adults: 3, kids: [5, 9] };
  assert.equal(cityRows(d, freshState(d), 'taxi')[0][1], 20);
  assert.equal(forParty(d.party), 'на пятерых');
  assert.equal(forParty({ adults: 1, kids: [] }), 'на одного');
});

test('русские подписи', () => {
  assert.equal(range('2027-01-14', '2027-01-18'), '14–18\u00a0января');
  assert.equal(range('2027-01-30', '2027-02-02'), '30\u00a0января – 2\u00a0февраля');
  assert.equal(signed(-1200), '−1\u00a0200\u00a0₽');
  assert.equal(num(1234567), '1\u00a0234\u00a0567');
  assert.deepEqual([1, 3, 5, 11, 21].map(n => plural(n, 'ночь', 'ночи', 'ночей')), ['ночь', 'ночи', 'ночей', 'ночей', 'ночь']);
});

test('ответ ИИ: странные цены отсекаем, уровни по возрастанию, источники по делу', () => {
  const r = { low: { breakfast: 300, lunch: 900, dinner: 500 }, mid: { breakfast: 400, lunch: 500, dinner: 800 }, high: { breakfast: 900, lunch: 1500, dinner: 2500 }, cafes: [{ name: 'А', level: 'low', check: 5, note: '' }, { name: 'Б', level: 'mid', check: 900, note: 'ок', src: 2 }] };
  const f = readFood(r, [{ title: 'a', url: 'u1' }, { title: 'b', url: 'u2' }], '');
  assert.deepEqual([f.levels.low.l, f.levels.mid.l], [500, 900]);
  assert.deepEqual(f.cafes.map(c => [c.name, c.src]), [['Б', 1]]);
  assert.deepEqual(f.sources, [{ title: 'b', url: 'u2' }]);
  assert.throws(() => readFood({ low: {} }, [], ''), /не нашёл/);
  assert.equal(tidySources([{ src: 9 }], []).items[0].src, undefined);
  assert.equal(withMarks('Метро 46 ₽. Такси', [{ segment: { endIndex: Buffer.byteLength('Метро 46 ₽.') }, groundingChunkIndices: [0] }]), 'Метро 46 ₽. [1] Такси');
});

// ---------- Туда и обратно должны складываться ----------
const day1 = (): Data => ({
  party: { adults: 1, kids: [] }, hotels: {},
  there: [
    way(leg('ночной', 'train', '2027-01-16T21:00', '2027-01-17T09:00', { Плацкарт: 1500 }), true),
    way(leg('утренний', 'plane', '2027-01-16T07:00', '2027-01-16T08:30', { Базовый: 6000 })),
    way(leg('дневной', 'plane', '2027-01-16T13:00', '2027-01-16T14:30', { Базовый: 5500 })),
  ],
  back: [
    way(leg('ранний', 'train', '2027-01-16T00:32', '2027-01-16T13:00', { Плацкарт: 1500, СВ: 17000 }), true),
    way(leg('вечерний', 'train', '2027-01-16T21:00', '2027-01-17T10:00', { Плацкарт: 2000, Купе: 3500, СВ: 17000 })),
    way(leg('дневной2', 'bus', '2027-01-16T17:00', '2027-01-17T04:00', { Место: 1200 })),
  ],
});
const ok = (d: Data, s: ReturnType<typeof freshState>) => pairOk(wayOf(d, s, 'there')!, wayOf(d, s, 'back')!);

test('обратный рейс не раньше приезда: старт, бюджет, готовые варианты', () => {
  const d = day1(), f = feasible(d.there, d.back);
  assert.deepEqual(f.there.map(w => w.legs[0].id), ['утренний', 'дневной']);
  assert.deepEqual(f.back.map(w => w.legs[0].id), ['вечерний', 'дневной2']);
  const s = freshState(d);
  assert.equal(wayOf(d, s, 'there')!.legs[0].id, 'утренний');   // больше времени на месте
  assert.ok(ok(d, s));
  for (const x of [econ(d, s), lux(d, s), ...[1, 5000, 9000, 40000].map(b => fitBudget(d, s, b).state)]) assert.ok(ok(d, x));
});

test('выбрали рейс, который не складывается: второй меняется сам', () => {
  const d = day1(); d.there.push(way(leg('поздний', 'plane', '2027-01-16T16:00', '2027-01-16T17:30', { Базовый: 3000 })));
  const s = freshState({ ...d, back: [d.back[1], d.back[2]] });
  const first = apply(d, s, 'way|back|' + d.back[2].id);
  assert.ok(ok(d, first));
  const next = apply(d, first, 'way|there|' + d.there[3].id);
  assert.equal(wayOf(d, next, 'there')!.legs[0].id, 'поздний');
  assert.equal(wayOf(d, next, 'back')!.legs[0].id, 'вечерний');
  assert.equal(mend(d, { ...next, there: { ...next.there, way: d.there[0].id } }, 'there'), null);   // пары нет совсем
});

test('бюджет не тратим впустую, а порядок цен готовых вариантов не нарушаем', () => {
  const d = day1(), r = fitBudget(d, freshState(d), 30000);
  assert.notEqual(r.state.back.picks[r.state.back.way][0], 'СВ');   // +13 500 ₽ за одну ночь не оправданы
  const rich = apply(d, freshState(d), 'opt|back|' + d.back[1].id + '|0|СВ');
  assert.ok(total(d, lux(d, rich)) >= total(d, rich));
  const m = make(), least = fitBudget(m, freshState(m), 1).state;
  assert.ok(total(m, econ(m, least)) <= total(m, least));
});

test('город пересадки в винительном падеже', () => {
  assert.deepEqual(['Москва', 'Казань', 'Владимир', 'Кострома', 'Старая Русса', 'Нижний Новгород', 'Набережные Челны'].map(via), ['Москву', 'Казань', 'Владимир', 'Кострому', 'Старую Руссу', 'Нижний Новгород', 'Набережные Челны']);
});

test('не советуем путь, где пересадка съедает день, ради небольшой экономии', () => {
  const first = leg('ночь1', 'train', '2027-01-15T19:23', '2027-01-16T06:47', { Плацкарт: 4450 });
  const long = toWay([first, leg('ночь2', 'train', '2027-01-16T23:20', '2027-01-17T05:25', { Плацкарт: 3576 })]);
  const short = toWay([first, leg('день', 'train', '2027-01-16T14:50', '2027-01-16T19:02', { Сидячий: 5459 })]);
  assert.equal(rank([long, short], { adults: 2, kids: [] })[0].id, short.id);
});

// ---------- Дорогу и отель можно считать по отдельности ----------
const dated = (): Data => ({ ...make(), dates: { out: '2027-01-14', ret: '2027-01-17' } });

test('можно оставить только дорогу или только отель, но не ничего', () => {
  const d = dated(), s = freshState(d), all = costs(d, s);
  const road = apply(d, s, 'inc|stay');
  assert.deepEqual([costs(d, road).tickets, costs(d, road).hotel], [all.tickets, 0]);
  assert.equal(foodRows(d, road).some(r => r[3]), false);          // завтрак в отеле пропал, считаем в кафе
  assert.deepEqual(apply(d, road, 'inc|road').inc, road.inc);        // последнее не выключается
  const stay = apply(d, s, 'inc|road');
  assert.equal(costs(d, stay).tickets, 0);
  assert.ok(costs(d, stay).hotel > 0);
  assert.deepEqual(apply(d, stay, 'inc|stay').inc, stay.inc);
  assert.deepEqual(apply(d, stay, 'inc|road'), s);                   // включили обратно, всё как было
  for (const [x, a] of [[s, 'inc|road'], [s, 'inc|stay'], [road, 'inc|stay'], [stay, 'inc|road']] as const) assert.equal(total(d, x) + delta(d, x, a), total(d, apply(d, x, a)));
});

test('без дороги даты отеля и дни на месте берём из формы', () => {
  const d = dated(), stay = apply(d, freshState(d), 'inc|road');
  assert.deepEqual(stayOf(d, stay), { in: '2027-01-14', out: '2027-01-17', nights: 3 });
  // Заселение днём 14-го, выезд до полудня 17-го: завтраки 15, 16, 17 в отеле, обеды 14–16, ужины 14–16
  assert.deepEqual(foodRows(d, stay).map(r => [r[1], r[3]]), [[0, 'входит в отель'], [6, undefined], [6, undefined]]);
});

test('поездка на день: дорогу выключить нельзя, отеля всё равно нет', () => {
  const d = { ...day1(), dates: { out: '2027-01-16', ret: '2027-01-16' } }, s = freshState(d);
  assert.equal(apply(d, s, 'inc|road').inc.road, true);
});

test('бюджет и готовые варианты не возвращают то, что выключили', () => {
  const d = dated(), s = freshState(d), road = apply(d, s, 'inc|stay'), stay = apply(d, s, 'inc|road');
  for (const f of [(x: typeof s) => econ(d, x), (x: typeof s) => lux(d, x), (x: typeof s) => fitBudget(d, x, 30000).state, (x: typeof s) => fitBudget(d, x, 1).state]) {
    assert.equal(costs(d, f(road)).hotel, 0); assert.equal(f(road).hotel, road.hotel);
    assert.equal(costs(d, f(stay)).tickets, 0); assert.equal(f(stay).there.way, stay.there.way);
  }
  assert.ok(total(d, econ(d, stay)) <= total(d, stay));
  assert.ok(total(d, lux(d, stay)) >= total(d, stay));
});

test('ссылка помнит, что выключено, а старые ссылки открываются как раньше', () => {
  const d = dated(), s = freshState(d);
  for (const a of ['inc|road', 'inc|stay']) { const x = apply(d, s, a); assert.deepEqual(unpack(pack(d, x), s, d)!.state.inc, x.inc); }
  assert.deepEqual(unpack(pack(d, s), s, d)!.state.inc, { road: true, stay: true, food: true, city: true });
  assert.equal(JSON.parse(Buffer.from(pack(d, s), 'base64url').toString()).length, 12);
});

test('ссылка на поездку без билетов помнит отель и что дорога выключена', () => {
  const d: Data = { ...dated(), there: [], back: [] }, base = freshState({ ...d, there: [], back: [] });
  const s = { ...base, hotel: 'four' as const, inc: { ...base.inc, road: false } }, text = pack(d, s);
  assert.deepEqual(packedInc(text), { road: false, stay: true, food: true, city: true });
  assert.equal(unpack(text, base, d)!.state.hotel, 'four');
  assert.equal(packedInc('мусор'), null);
  assert.equal(packedInc(undefined), null);
});
