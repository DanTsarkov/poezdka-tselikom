/* Макет: все цены, рейсы и отели вымышлены.
   Сверху данные, ниже расчёт, в конце отрисовка. Все цены на двоих. */

// ---------- Услуги в транспорте ----------
const SERVICES = {
  paw:    ['Можно с животными', 'Небольшой питомец едет в переноске'],
  snow:   ['Кондиционер', 'В салоне или вагоне есть климат-контроль'],
  wifi:   ['Wi-Fi', 'Бесплатный интернет в пути'],
  plug:   ['Розетки', 'Можно зарядить телефон и ноутбук'],
  wc:     ['Туалет', 'Биотуалет работает и на стоянках'],
  bed:    ['Постельное бельё', 'Комплект входит в цену билета'],
  food:   ['Питание', 'Еда входит в цену билета'],
  bag:    ['Багаж', 'Одно место багажа входит в цену билета'],
  ticket: ['Электронный билет', 'Распечатывать не нужно, хватит паспорта'],
  refund: ['Возврат', 'Деньги за билет вернут, если планы изменятся'],
};

// ---------- Дорога ----------
const cars = (kupe, sv) => ({
  id: 'cls', title: 'Вагон', items: [
    { id: 'seat', name: 'Сидячий', add: -900, svc: ['snow', 'plug', 'wc', 'ticket'] },
    { id: 'plaz', name: 'Плацкарт', add: 0, svc: ['paw', 'snow', 'bed', 'wc', 'ticket'], def: true },
    { id: 'kupe', name: 'Купе', add: kupe, svc: ['paw', 'snow', 'plug', 'bed', 'wc', 'ticket'] },
    { id: 'sv', name: 'СВ', add: sv, svc: ['paw', 'snow', 'plug', 'wifi', 'bed', 'food', 'wc', 'ticket'] },
  ],
});
const lower = { id: 'add', title: 'Место', many: true, items: [{ id: 'low', name: 'Нижние места', add: 400, only: ['plaz', 'kupe'] }] };
const fares = {
  id: 'cls', title: 'Тариф', items: [
    { id: 'eco', name: 'Эконом', add: 0, svc: ['paw', 'snow', 'ticket'], def: true },
    { id: 'biz', name: 'Бизнес', add: 19000, svc: ['paw', 'snow', 'wifi', 'food', 'bag', 'refund', 'ticket'] },
  ],
};
const baggage = { id: 'add', title: 'Дополнительно', many: true, items: [{ id: 'bag', name: 'Багаж', add: 2400, only: ['eco'], svc: ['bag'] }] };
const legroom = { id: 'room', title: 'Место в автобусе', many: true, items: [{ id: 'xl', name: 'Больше места для ног', add: 600 }] };
const swift = {
  id: 'swift', title: '«Ласточка»', items: [
    { id: 'eco', name: 'Эконом', add: 0, svc: ['paw', 'snow', 'plug', 'wc', 'ticket'], def: true },
    { id: 'biz', name: 'Бизнес', add: 1800, svc: ['paw', 'snow', 'plug', 'wifi', 'food', 'wc', 'ticket'] },
  ],
};
const suburban = {
  id: 'sub', title: 'Электричка', items: [
    { id: 'std', name: 'Обычная', add: 0, svc: ['paw', 'ticket'], def: true },
    { id: 'exp', name: 'Экспресс', add: 500, svc: ['paw', 'snow', 'plug', 'wc', 'ticket'] },
  ],
};
const busSvc = ['snow', 'wifi', 'plug', 'bag', 'ticket'];

const WAYS = {
  there: [
    { id: 'train', title: 'Поезд', best: true, dep: '14 янв 19:16', arr: '15 янв 07:50',
      legs: [{ mode: 'train', dur: 754, base: 3600, groups: [cars(2300, 13000), lower] }] },
    { id: 'nn', title: 'Поезд и автобус через Нижний Новгород', dep: '14 янв 19:05', arr: '15 янв 06:30', end: ['06:30', 'Казань, автовокзал'],
      legs: [
        { mode: 'train', at: '19:05', from: 'Москва, Восточный вокзал', name: '«Ласточка»', dur: 235, base: 1700, groups: [swift] },
        { mode: 'gap', at: '23:00', from: 'Нижний Новгород, пересадка', name: 'До автостанции 5 минут пешком', dur: 80 },
        { mode: 'bus', at: '00:20', from: 'Нижний Новгород, автостанция', name: 'Автобус', dur: 370, base: 2600, svc: busSvc, groups: [legroom] },
      ] },
    { id: 'plane', title: 'Самолёт', dep: '15 янв 07:10', arr: '15 янв 08:45',
      legs: [{ mode: 'plane', dur: 95, base: 7400, groups: [fares, baggage] }] },
    { id: 'bus', title: 'Автобус', dep: '14 янв 20:00', arr: '15 янв 07:45',
      legs: [{ mode: 'bus', dur: 705, base: 5200, svc: busSvc, groups: [legroom] }] },
    { id: 'vlad', title: 'Электричка и поезд через Владимир', dep: '14 янв 18:10', arr: '15 янв 06:30', end: ['06:30', 'Казань, вокзал Казань-1'],
      legs: [
        { mode: 'etrain', at: '18:10', from: 'Москва, Курский вокзал', name: 'Электричка', dur: 190, base: 1000, groups: [suburban] },
        { mode: 'gap', at: '21:20', from: 'Владимир, пересадка', name: 'На том же вокзале', dur: 50 },
        { mode: 'train', at: '22:10', from: 'Владимир, вокзал', name: 'Поезд, сидячий вагон', dur: 500, base: 2000, svc: ['snow', 'plug', 'wc', 'ticket'] },
      ] },
  ],
  back: [
    { id: 'train', title: 'Поезд', best: true, dep: '17 янв 22:24', arr: '18 янв 09:38',
      legs: [{ mode: 'train', dur: 674, base: 3400, groups: [cars(2300, 12500), lower] }] },
    { id: 'nn', title: 'Автобус и поезд через Нижний Новгород', dep: '17 янв 16:30', arr: '18 янв 05:55', end: ['05:55', 'Москва, Восточный вокзал'],
      legs: [
        { mode: 'bus', at: '16:30', from: 'Казань, автовокзал', name: 'Автобус', dur: 370, base: 2600, svc: busSvc, groups: [legroom] },
        { mode: 'gap', at: '22:40', from: 'Нижний Новгород, пересадка', name: 'До вокзала 5 минут пешком', dur: 80 },
        { mode: 'train', at: '00:00', from: 'Нижний Новгород, вокзал', name: 'Поезд, сидячий вагон', dur: 355, base: 1800, svc: ['snow', 'plug', 'wc', 'ticket'] },
      ] },
    { id: 'plane', title: 'Самолёт', dep: '17 янв 20:15', arr: '17 янв 21:55',
      legs: [{ mode: 'plane', dur: 100, base: 7900, groups: [fares, baggage] }] },
    { id: 'bus', title: 'Автобус', dep: '17 янв 19:30', arr: '18 янв 07:30',
      legs: [{ mode: 'bus', dur: 720, base: 5000, svc: busSvc, groups: [legroom] }] },
    { id: 'vlad', title: 'Поезд и электричка через Владимир', dep: '17 янв 20:10', arr: '18 янв 08:50', end: ['08:50', 'Москва, Курский вокзал'],
      legs: [
        { mode: 'train', at: '20:10', from: 'Казань, вокзал Казань-1', name: 'Поезд, сидячий вагон', dur: 500, base: 1900, svc: ['snow', 'plug', 'wc', 'ticket'] },
        { mode: 'gap', at: '04:30', from: 'Владимир, пересадка', name: 'На том же вокзале', dur: 70 },
        { mode: 'etrain', at: '05:40', from: 'Владимир, вокзал', name: 'Электричка', dur: 190, base: 1000, groups: [suburban] },
      ] },
  ],
};
const MODES = { train: 'Поезд', plane: 'Самолёт', bus: 'Автобус', etrain: 'Электричка' };

// ---------- Отель, еда, город, досуг ----------
const BREAKFAST = 1000, PET = 1200;
const HOTELS = [
  { id: 'mini', chip: 'Мини-отель', short: 'мини-отель', name: 'Мини-отель «Дворик»', rate: '7,9', price: 3300, place: '25 минут пешком до Кремля' },
  { id: 'three', chip: 'Отель 3★', short: 'отель 3★', name: '«На Баумана», 3★', rate: '8,6', price: 7200, place: '10 минут пешком до Кремля' },
  { id: 'four', chip: 'Отель 4★', short: 'отель 4★', name: '«Набережная», 4★', rate: '9,2', price: 13600, place: '5 минут пешком до Кремля' },
];
const FOOD = [
  { id: 'low', name: 'Скромно', b: 300, l: 300, d: 400 },
  { id: 'mid', name: 'Со вкусом', b: 400, l: 500, d: 700 },
  { id: 'high', name: 'Изысканно', b: 700, l: 1100, d: 1500 },
];
const CITY = [
  { id: 'walk', name: 'Больше пешком', note: 'автобус только до отеля и обратно', rows: [['Автобус', 4, 45]] },
  { id: 'metro', name: 'Метро и автобусы', note: 'одно такси до отеля с вещами', rows: [['Метро и автобусы', 16, 45], ['Такси до отеля', 1, 480]] },
  { id: 'taxi', name: 'Такси', note: 'на все поездки по городу', rows: [['Поездки на такси', 10, 350]] },
  { id: 'car', name: 'Каршеринг', note: 'поминутная аренда', rows: [['Поездки на каршеринге', 8, 310], ['Парковка в центре', 3, 150]] },
];
const FUN = [
  { id: 'kremlin', name: 'Кремль и мечеть Кул-Шариф', note: 'Обзорная экскурсия, 2 часа', price: 1800 },
  { id: 'island', name: 'Остров-град Свияжск', note: 'Поездка с гидом, весь день', price: 4600 },
  { id: 'cook', name: 'Татарская кухня', note: 'Мастер-класс по эчпочмакам', price: 3200 },
  { id: 'museum', name: 'Музеи Кремля', note: 'Входные билеты на день', price: 1200 },
  { id: 'wheel', name: 'Колесо обозрения', note: 'Вид на город и Казанку', price: 800 },
  { id: 'aqua', name: 'Аквапарк', note: 'Билеты на 3 часа', price: 3800 },
];

// На сколько может измениться каждая статья: доли вниз и вверх
const SPREAD = {
  tickets: ['Билеты', 0, .10, 'Пока не куплены, могут подорожать на 10%'],
  hotel:   ['Отель', 0, .05, 'Пока не забронирован, может подорожать на 5%'],
  food:    ['Еда', .25, .25, 'Зависит от чеков, ±25%'],
  city:    ['Транспорт по городу', .30, .30, 'Зависит от числа поездок, ±30%'],
  fun:     ['Досуг', .10, .10, 'Билеты меняются в цене, ±10%'],
};

// ---------- Состояние ----------
const defaults = way => Object.fromEntries(way.legs.flatMap(l => l.groups || [])
  .map(g => [g.id, g.many ? [] : g.items.find(i => i.def).id]));
const freshRoad = dir => ({ way: 'train', opt: Object.fromEntries(WAYS[dir].map(w => [w.id, defaults(w)])) });

let state = { there: freshRoad('there'), back: freshRoad('back'), hotel: 'three', breakfast: true, pet: false, food: 'mid', city: 'metro', fun: [],
  inc: { food: true, city: true },     // что входит в расчёт; досуг входит, когда в нём что-то выбрано
  funKept: ['kremlin', 'wheel'] };     // что вернуть, когда досуг снова включат
let mine = structuredClone(state);  // последний вариант, который человек собрал сам
let active = 'mine';                // какой из трёх вариантов на экране
const opened = { 'alt-there': false, 'alt-back': false, food: true, city: false, fun: true };

const PRESETS = {
  econ(s) {
    s.there = freshRoad('there'); s.back = freshRoad('back');
    s.there.opt.train.cls = s.back.opt.train.cls = 'seat';
    Object.assign(s, { hotel: 'mini', breakfast: true, food: 'low', city: 'walk', fun: [] });
  },
  lux(s) {
    s.there = freshRoad('there'); s.back = freshRoad('back');
    s.there.opt.train.cls = s.back.opt.train.cls = 'kupe';
    Object.assign(s, { hotel: 'four', breakfast: true, food: 'high', city: 'taxi', fun: ['island'] });
  },
};

// Одно действие меняет состояние. Им же считаются подписи «+/−»: разница итогов до и после.
const flip = (list, id) => list.includes(id) ? list.filter(x => x !== id) : [...list, id];
function apply(s, action) {
  const [what, a, b, c, d] = action.split('|');
  if (what === 'way') s[a].way = b;
  if (what === 'opt') {
    const g = WAYS[a].find(w => w.id === b).legs.flatMap(l => l.groups || []).find(g => g.id === c);
    const o = s[a].opt[b];
    o[c] = g.many ? flip(o[c], d) : d;
  }
  if (what === 'hotel' || what === 'food' || what === 'city') s[what] = a;
  if (what === 'breakfast') s.breakfast = a === 'yes';
  if (what === 'pet') s.pet = !s.pet;
  if (what === 'fun') s.fun = flip(s.fun, a);
  if (what === 'inc') { if (a === 'fun') s.fun = s.fun.length ? [] : [...s.funKept]; else s.inc[a] = !s.inc[a]; }
  if (s.fun.length && what !== 'tier') s.funKept = [...s.fun];
  if (what === 'tier') { if (a === 'mine') Object.assign(s, structuredClone(mine)); else PRESETS[a](s); }
  return s;
}

// ---------- Расчёт ----------
const byId = (list, id) => list.find(x => x.id === id);
const allowed = (item, opt) => !item.only || item.only.includes(opt.cls);
const picked = (g, opt) => g.many ? g.items.filter(i => opt[g.id].includes(i.id) && allowed(i, opt)) : [byId(g.items, opt[g.id])];
const legPrice = (leg, opt) => (leg.base || 0) + (leg.groups || []).flatMap(g => picked(g, opt)).reduce((s, i) => s + i.add, 0);
const legServices = (leg, opt) => {
  const found = [...(leg.svc || []), ...(leg.groups || []).flatMap(g => picked(g, opt)).flatMap(i => i.svc || [])];
  return Object.keys(SERVICES).filter(k => found.includes(k));
};
const wayPrice = (way, opt) => way.legs.reduce((s, l) => s + legPrice(l, opt), 0);
const wayTime = way => way.legs.reduce((s, l) => s + l.dur, 0);
const rides = way => way.legs.filter(l => l.mode !== 'gap');
const current = (s, dir) => byId(WAYS[dir], s[dir].way);
const roadPrice = (s, dir) => wayPrice(current(s, dir), s[dir].opt[s[dir].way]);

function foodRows(s) {
  const f = byId(FOOD, s.food);
  return [
    ['Завтрак 15 января', 2, f.b],
    s.breakfast ? ['Завтраки 16 и 17 января', 0, 0, 'входят в отель'] : ['Завтраки 16 и 17 января', 4, f.b],
    ['Обеды, 3 дня', 6, f.l],
    ['Ужины, 3 дня', 6, f.d],
  ];
}
const sumRows = rows => rows.reduce((s, r) => s + r[1] * r[2], 0);
function costs(s) {
  return {
    tickets: roadPrice(s, 'there') + roadPrice(s, 'back'),
    hotel: byId(HOTELS, s.hotel).price + (s.breakfast ? BREAKFAST : 0) + (s.pet ? PET : 0),
    food: s.inc.food ? sumRows(foodRows(s)) : 0,
    city: s.inc.city ? sumRows(byId(CITY, s.city).rows) : 0,
    fun: s.fun.reduce((sum, id) => sum + byId(FUN, id).price, 0),
  };
}
const total = s => Object.values(costs(s)).reduce((a, b) => a + b, 0);
const delta = action => total(apply(structuredClone(state), action)) - total(state);
const to100 = n => Math.round(n / 100) * 100;
function spread(c) {
  const rows = Object.entries(SPREAD).filter(([k]) => c[k]).map(([k, [name, down, up, why]]) =>
    ({ name, why, down: to100(c[k] * down), up: to100(c[k] * up) }));
  const sum = Object.values(c).reduce((a, b) => a + b, 0);
  return { rows, sum, min: sum - rows.reduce((s, r) => s + r.down, 0), max: sum + rows.reduce((s, r) => s + r.up, 0) };
}

// ---------- Отрисовка ----------
const $ = sel => document.querySelector(sel);
const NB = '\u00a0';
const CITIES = { there: ['Москва', 'Казань'], back: ['Казань', 'Москва'] };
const ico = name => `<svg class="ico" aria-hidden="true"><use href="#k-${name}"/></svg>`;
const num = n => String(Math.abs(n)).replace(/\B(?=(\d{3})+$)/g, NB);
const rub = n => num(n) + NB + '₽';
const signed = n => n === 0 ? 'та же цена' : (n > 0 ? '+' : '−') + rub(n);
const time = m => [Math.floor(m / 60) && Math.floor(m / 60) + NB + 'ч', m % 60 && m % 60 + NB + 'мин'].filter(Boolean).join(' ');
const diff = (n, tag = 'b') => `<${tag} data-d="${n}"${n < 0 ? ' class="minus"' : ''}>${signed(n)}</${tag}>`;
const lowerFirst = t => /^[А-ЯЁ]{2}/.test(t) ? t : t[0].toLowerCase() + t.slice(1);

// Кнопка-опция: у выбранной из нескольких цены нет, у включённой надбавки остаётся её цена
function option(action, name, on, many) {
  const d = delta(action);
  const price = on ? (many ? `<b data-on="${-d}">${signed(-d)}</b>` : '') : diff(d);
  return `<button type="button" class="opt${on ? ' on' : ''}" aria-pressed="${on}" data-a="${action}">${name}${price && ' ' + price}</button>`;
}
const table = rows => `<table>${rows.map(([name, n, price, text]) =>
  `<tr><td>${name}</td><td>${text || `${n} × ${rub(price)}`}</td><td>${rub(n * price)}</td></tr>`).join('')}</table>`;
const services = keys => keys.length ? `<div class="svcs">${keys.map(k =>
  `<span class="svc" tabindex="0" role="img" aria-label="${SERVICES[k].join('. ')}" data-svc="${k}"><svg aria-hidden="true"><use href="#i-${k}"/></svg></span>`).join('')}</div>` : '';

function wayTitle(way, opt) {
  const cls = way.legs.length === 1 && (way.legs[0].groups || []).find(g => g.id === 'cls');
  return way.title + (cls ? ', ' + lowerFirst(byId(cls.items, opt.cls).name) : '');
}
function wayHead(dir, way, right) {
  const opt = state[dir].opt[way.id], legs = rides(way);
  const common = Object.keys(SERVICES).filter(k => legs.every(l => legServices(l, opt).includes(k)));
  const [dep, arr] = [way.dep, way.arr].map(x => [x.slice(0, -6), x.slice(-5)]), [from, to] = CITIES[dir];
  return `
    <div class="w-top">
      <div class="w-ico">${legs.map(l => `<i role="img" aria-label="${MODES[l.mode]}">${ico(l.mode)}</i>`).join('')}</div>
      <h4>${wayTitle(way, opt)}${way.best ? ' <span class="badge">Советуем</span>' : ''}</h4>
      <div class="w-price">${rub(wayPrice(way, opt))}${right}</div>
    </div>
    <div class="w-times"><b>${dep[1]}</b><span>${time(wayTime(way))} в${NB}пути, ${legs.length > 1 ? `1${NB}пересадка` : `без${NB}пересадок`}</span><b>${arr[1]}</b></div>
    <div class="bar">${way.legs.map(l => `<i class="c-${l.mode}" style="flex:${l.dur}"></i>`).join('')}</div>
    <div class="w-places"><p>${dep[0]}<span>${from}</span></p><p>${arr[0]}<span>${to}</span></p></div>
    ${services(common)}`;
}
function route(way, opt) {
  if (way.legs.length === 1) return '';
  return `<ol class="legs">${way.legs.map(l => l.mode === 'gap'
    ? `<li class="l-gap"><time>${l.at}</time><div><b>${l.from} ${time(l.dur)}</b><p>${l.name}</p></div><span></span><a href="#">Остаться на день</a></li>`
    : `<li class="l-${l.mode}"><time>${l.at}</time><div><b>${l.from}</b><p>${l.name}, ${time(l.dur)}</p>${services(legServices(l, opt))}</div><span>${rub(legPrice(l, opt))}</span><a href="#">Заменить</a></li>`).join('')}
    <li class="l-end"><time>${way.end[0]}</time><div><b>${way.end[1]}</b></div></li></ol>
    <p class="warn">${ico('warning')}<span>Это два отдельных билета. Если опоздаете на пересадку, деньги за второй могут не вернуть.</span></p>`;
}
// Почему стоит этот вариант. Доводы проверяются по текущим ценам, а не написаны заранее
function reasons(dir, way) {
  const opt = state[dir].opt[way.id], price = w => wayPrice(w, state[dir].opt[w.id]);
  if (way.best) {
    const direct = WAYS[dir].filter(w => w.legs.length === 1);
    return [
      [true, price(way) <= Math.min(...direct.map(price)) ? 'Самый дешёвый путь без пересадок' : 'Без пересадок'],
      [true, dir === 'there' ? 'Едете ночью, день в Казани не теряется' : 'Последний день в Казани свободен до вечера'],
      ...(legServices(way.legs[0], opt).includes('bed') ? [[true, 'Можно выспаться, бельё входит в цену']] : []),
    ];
  }
  const best = WAYS[dir].find(w => w.best), money = price(way) - price(best), mins = wayTime(way) - wayTime(best);
  return [
    money ? [money < 0, `На ${rub(money)} ${money < 0 ? 'дешевле' : 'дороже'}`] : [true, 'Цена такая же'],
    ...(mins ? [[mins < 0, `На ${time(Math.abs(mins))} ${mins < 0 ? 'быстрее' : 'дольше'}`]] : []),
    [way.legs.length === 1, way.legs.length === 1 ? 'Тоже без пересадок' : 'Одна пересадка, а поезд идёт напрямую'],
  ];
}
const whyBlock = (dir, way) => `<div class="why"><b>${way.best ? 'Почему советуем' : 'Ваш выбор по сравнению с поездом'}</b>
  <ul>${reasons(dir, way).map(([good, text]) => `<li class="${good ? 'good' : 'bad'}">${text}</li>`).join('')}</ul></div>`;

function selectedWay(dir) {
  const way = current(state, dir), opt = state[dir].opt[way.id];
  const groups = way.legs.flatMap(l => l.groups || []).map(g => {
    const items = g.items.filter(i => allowed(i, opt));
    return items.length ? `<div class="grp-o"><p class="opt-t">${g.title}</p><div class="opts">${items.map(i =>
      option(`opt|${dir}|${way.id}|${g.id}|${i.id}`, i.name, g.many ? opt[g.id].includes(i.id) : opt[g.id] === i.id, g.many)).join('')}</div></div>` : '';
  }).join('');
  return `<article class="way sel">${wayHead(dir, way, '<small>в поездке</small>')}
    <div class="w-more">${whyBlock(dir, way)}${route(way, opt)}<div class="grps">${groups}</div>
    <a href="#" class="ext">${way.legs.length > 1 ? 'Открыть эти рейсы на Туту' : 'Открыть этот рейс на Туту'} ↗</a></div></article>`;
}
function otherWay(dir, way) {
  const opt = state[dir].opt[way.id], action = `way|${dir}|${way.id}`;
  const extras = way.legs.flatMap(l => l.groups || []).flatMap(g => {
    const base = g.many ? 0 : picked(g, opt)[0].add;
    return g.items.filter(i => allowed(i, opt) && !picked(g, opt).includes(i)).map(i => `${lowerFirst(i.name)} ${signed(i.add - base)}`);
  }).join(', ');
  return `<article class="way">${wayHead(dir, way, diff(delta(action), 'small'))}
    <div class="w-act">${way.best ? whyBlock(dir, way) : ''}${extras ? `<p class="extra">Можно изменить: ${extras}</p>` : ''}
    <button type="button" class="btn btn-second sm" data-a="${action}" data-way aria-label="Выбрать: ${way.title}">Выбрать</button>
    ${way.legs.length > 1 ? `<details class="mini" data-o="route-${dir}-${way.id}"${opened[`route-${dir}-${way.id}`] ? ' open' : ''}><summary>Маршрут по шагам</summary>${route(way, opt)}</details>` : ''}</div></article>`;
}
function road(dir) {
  const others = WAYS[dir].filter(w => w.id !== state[dir].way);
  const prices = others.map(w => wayPrice(w, state[dir].opt[w.id])), fast = Math.min(...others.map(wayTime)), key = 'alt-' + dir;
  const used = [...new Set(WAYS[dir].flatMap(w => rides(w).map(l => l.mode)))];
  $(`#road-${dir}`).innerHTML = selectedWay(dir) + `
    <details class="alts" data-o="${key}"${opened[key] ? ' open' : ''}>
      <summary><span>Ещё ${others.length} варианта<small>От ${rub(Math.min(...prices))}, самый быстрый ${time(fast)}</small></span></summary>
      ${others.map(w => otherWay(dir, w)).join('')}
      <div class="alts-end"><div class="legend">${used.map(m => `<span><i class="c-${m}"></i>${lowerFirst(MODES[m])}</span>`).join('')}<span><i class="c-gap"></i>пересадка</span></div>
      <button type="button" class="btn btn-soft sm">Собрать путь с пересадкой</button></div>
    </details>`;
}

function hotel() {
  const h = byId(HOTELS, state.hotel), cafe = 4 * byId(FOOD, state.food).b;
  const tip = cafe > BREAKFAST ? ['Завтрак в отеле выгоднее.', `Он стоит ${rub(BREAKFAST)}, а в кафе вы потратите около ${rub(cafe)}.`]
    : cafe < BREAKFAST ? ['Завтракать в кафе дешевле.', `Там выйдет около ${rub(cafe)}, а в отеле ${rub(BREAKFAST)}.`]
    : ['Завтрак стоит одинаково.', `И в отеле, и в кафе выйдет около ${rub(cafe)}.`];
  $('#hotel').innerHTML = `
    <div class="hotel"><i class="r-ico">${ico('hotel')}</i>
      <div><h4>${h.name} <span class="rate"><span class="vh">Оценка </span>${h.rate}<span class="vh"> из 10</span></span></h4>
      <p>${h.place}. ${state.breakfast ? 'Завтрак включён' : 'Без завтрака'}, отмена бесплатная до 13 января.</p>
      <a href="#" class="ext">Открыть отель на Туту ↗</a></div>
      <strong>${rub(costs(state).hotel)}</strong></div>
    <div class="grps">
      <div class="grp-o"><p class="opt-t">Уровень</p><div class="opts">${HOTELS.map(x => option('hotel|' + x.id, x.chip, x.id === state.hotel)).join('')}</div></div>
      <div class="grp-o"><p class="opt-t">Завтрак</p><div class="opts">${option('breakfast|yes', 'В отеле', state.breakfast)}${option('breakfast|no', 'В кафе', !state.breakfast)}</div></div>
      <div class="grp-o"><p class="opt-t">Питомец</p><div class="opts">${option('pet', 'Едет с нами', state.pet, true)}</div></div>
    </div>
    ${state.inc.food ? `<p class="tip">${ico('coffee')}<span><b>${tip[0]}</b> ${tip[1]}</span></p>` : ''}`;
}

const spoiler = (key, icon, name, note, sum, body) => `
  <details data-o="${key}" id="d-${key}"${opened[key] ? ' open' : ''}>
    <summary><i class="r-ico">${ico(icon)}</i><span>${name}<small>${note}</small></span><strong>${sum}</strong></summary>
    <div class="d-body">${body}</div></details>`;
function place() {
  const c = costs(state), f = byId(FOOD, state.food), city = byId(CITY, state.city), n = state.fun.length;
  const onSite = c.food + c.city + c.fun;
  const addBack = (key, what) => `<button type="button" class="btn btn-soft sm" data-a="inc|${key}">Считать ${what} ${diff(delta('inc|' + key))}</button>`;
  $('#per-day').textContent = onSite ? `Оценка: около ${rub(Math.round(onSite / 60) * 10)} в день на человека` : 'В сумму не входит';
  const skipped = [!c.food && 'еду на месте', !c.city && 'транспорт по городу', !n && 'досуг', 'еду в дороге', 'сувениры'].filter(Boolean);
  $('#out').textContent = `Не посчитали: ${skipped.join(', ')} и ранний заезд в отель.`;
  $('#place').innerHTML =
    spoiler('food', 'food', 'Еда', state.inc.food ? `Уровень «${f.name}»` : 'Не входит в сумму', c.food ? '≈' + NB + rub(c.food) : '', !c.food ? addBack('food', 'еду') : `
      <div class="seg">${FOOD.map(x => { const on = x.id === f.id; return `<button type="button" class="${on ? 'on' : ''}" aria-pressed="${on}" data-a="food|${x.id}">
        <span>${x.name}</span><small>обед около ${rub(x.l)}</small>${on ? '<i>Выбрано</i>' : diff(delta('food|' + x.id))}</button>`; }).join('')}</div>
      ${table(foodRows(state))}`) +
    spoiler('city', 'taxi', 'Транспорт по городу', state.inc.city ? `${city.name}, ${city.note}` : 'Не входит в сумму', c.city ? '≈' + NB + rub(c.city) : '', !c.city ? addBack('city', 'транспорт') : `
      <p class="opt-t">Как удобнее ездить</p>
      <div class="opts">${CITY.map(x => option('city|' + x.id, x.name, x.id === city.id)).join('')}</div>${table(city.rows)}`) +
    spoiler('fun', 'sights', 'Досуг', n ? state.fun.map(id => byId(FUN, id).name).join(', ') : 'Не входит в сумму, пока ничего не выбрано', n ? '≈' + NB + rub(c.fun) : '', `
      <p class="opt-t">Добавьте впечатлений, цены на двоих</p>
      <div class="fun">${FUN.map(x => { const on = state.fun.includes(x.id); return `<button type="button" class="${on ? 'on' : ''}" aria-pressed="${on}" data-a="fun|${x.id}">
        <span>${x.name}</span><small>${x.note}</small><b ${on ? 'data-on' : 'data-d'}="${x.price}">+${rub(x.price)}</b><i>${on ? 'Добавлено' : 'Добавить'}</i></button>`; }).join('')}</div>`);
}

function notes() {
  const arrive = current(state, 'there').arr.slice(-5), leave = current(state, 'back').dep.slice(-5);
  $('#notes').innerHTML = `
    <li><i class="r-ico">${ico('clock')}</i><div><b>Приедете в${NB}${arrive}, а заселение с${NB}14:00</b><p>Ранний заезд стоит около ${rub(2000)}, если номер свободен.</p></div></li>
    <li><i class="r-ico">${ico('bag')}</i><div><b>17 января освободить номер до${NB}12:00</b><p>Обратная дорога в${NB}${leave}. Вещи можно оставить на стойке отеля.</p></div></li>`;
}

function describe(s) {
  const roads = ['there', 'back'].map(dir => wayTitle(current(s, dir), s[dir].opt[s[dir].way]));
  const road = roads[0] === roads[1] ? roads[0] : `Туда ${lowerFirst(roads[0])}, обратно ${lowerFirst(roads[1])}`;
  return `${road}. ${byId(HOTELS, s.hotel).chip}${s.inc.food ? `, еда «${byId(FOOD, s.food).name}»` : ''}${s.inc.city ? ', ' + lowerFirst(byId(CITY, s.city).name) : ''}${s.fun.length ? `, досуг на ${rub(costs(s).fun)}` : ''}`;
}
function tiers() {
  $('#tiers').innerHTML = [['econ', 'Экономно'], ['mine', 'Ваш вариант'], ['lux', 'С размахом']].map(([id, name]) => {
    const s = id === active ? state : apply(structuredClone(state), 'tier|' + id), on = id === active;
    return `<article class="tier${on ? ' cur' : ''}"><h3>${name}${on ? ' <span class="badge">Сейчас на экране</span>' : ''}</h3><p class="p" data-total="${id}">${rub(total(s))}</p><p>${describe(s)}</p>
      ${on ? '' : `<button type="button" class="btn btn-second wide" data-a="tier|${id}">${id === 'mine' ? 'Вернуть' : 'Показать'}</button>`}</article>`;
  }).join('');
}

// Что входит в сумму: дорога и отель всегда, остальное включается и выключается
function ticket() {
  const c = costs(state);
  $('#ticket').innerHTML = `
    <div class="part on fixed">${ico('train')}${ico('hotel')}<span>Дорога и отель<small>${rub(c.tickets + c.hotel)}</small></span></div>
    ${[['food', 'food', 'Еда'], ['city', 'taxi', 'Транспорт'], ['fun', 'sights', 'Досуг']].map(([key, icon, name]) => {
      const action = 'inc|' + key, on = c[key] > 0;
      return `<button type="button" class="part${on ? ' on' : ''}" aria-pressed="${on}" data-a="${action}">
        ${ico(icon)}<span>${name}${on ? `<small data-on="${c[key]}">≈${NB}${rub(c[key])}</small>` : `<small data-d="${delta(action)}">не считаем</small>`}</span></button>`;
    }).join('')}`;
}

function summary() {
  const c = costs(state), r = spread(c);
  document.querySelectorAll('[data-sum]').forEach(e => { e.textContent = rub(r.sum); });
  $('#half').textContent = rub(r.sum / 2);
  $('#range').textContent = `от ${num(r.min)} до ${rub(r.max)}`;
  $('#range-table').innerHTML = `<tr><th>Статья</th><th>Меньше</th><th>Больше</th></tr>` +
    r.rows.map(x => `<tr><td>${x.name}<small>${x.why}</small></td><td>${x.down ? '−' + num(x.down) : '0'}</td><td>+${num(x.up)}</td></tr>`).join('') +
    `<tr class="sum"><td>Итого от ${rub(r.sum)}</td><td>${num(r.min)}</td><td>${num(r.max)}</td></tr>`;
  for (const k of ['tickets', 'hotel']) $(`#c-${k}`).textContent = rub(c[k]);
  for (const k of ['food', 'city']) $(`#c-${k}`).innerHTML = c[k] ? '≈' + NB + rub(c[k]) : `<button type="button" class="lnk" data-a="inc|${k}">Добавить</button>`;
  $('#t-label').textContent = c.food + c.city + c.fun ? 'Вся поездка на двоих' : 'Дорога и отель на двоих';
  $('#c-fun').innerHTML = c.fun ? '≈' + NB + rub(c.fun) : '<a href="#d-fun">Добавить</a>';
  $('#stack').innerHTML = [[c.tickets, 1], [c.hotel, 2], [c.food + c.city + c.fun, 3]].filter(([v]) => v).map(([v, i]) => `<i class="s${i}" style="flex:${v}"></i>`).join('');
  const t = rides(current(state, 'there')).length, b = rides(current(state, 'back')).length;
  const part = (n, where) => n > 1 ? `два билета ${where}` : `билеты ${where}`;
  $('#steps').textContent = `${{ 3: 'Три покупки', 4: 'Четыре покупки', 5: 'Пять покупок' }[t + b + 1]} по очереди: ${part(t, 'туда')}, ${part(b, 'обратно')}, отель`;
}

function render() { road('there'); road('back'); hotel(); place(); notes(); tiers(); ticket(); summary(); }

// ---------- События ----------
document.addEventListener('click', e => {
  const link = e.target.closest('a[href="#"]');
  if (link) e.preventDefault();
  if (e.target.closest('a[href="#d-fun"]')) { opened.fun = true; $('#d-fun').open = true; }

  const btn = e.target.closest('[data-a]');
  if (!btn) return;
  const action = btn.dataset.a, [what, dir] = action.split('|'), top = btn.getBoundingClientRect().top;
  const host = btn.closest('[id]').id, hostTop = $('#' + host).getBoundingClientRect().top;
  apply(state, action);
  if (what === 'tier') active = dir; else { active = 'mine'; mine = structuredClone(state); }
  if (what === 'way') opened['alt-' + dir] = false;
  hideTip();
  render();

  if (what === 'way') {              // вариант выбран: спойлер закрыт, показываем его карточку
    const card = $(`#road-${dir}`).closest('.card');
    card.focus({ preventScroll: true });
    if (card.getBoundingClientRect().top < 0) card.scrollIntoView();
    return;
  }
  // Та же кнопка (или её блок, если кнопки больше нет) остаётся на месте, страница не прыгает
  const block = $('#' + host), same = block.querySelector(`[data-a="${action}"]`);
  same?.focus({ preventScroll: true });
  scrollBy(0, same ? same.getBoundingClientRect().top - top : block.getBoundingClientRect().top - hostTop);
});
document.addEventListener('toggle', e => { if (e.target.dataset?.o) opened[e.target.dataset.o] = e.target.open; }, true);

// Форма поиска: выбор транспорта и обмен городов
document.addEventListener('click', e => {
  const chip = e.target.closest('[data-chip]');
  if (chip) chip.setAttribute('aria-pressed', chip.getAttribute('aria-pressed') !== 'true');
  if (e.target.closest('#swap')) [$('#from').value, $('#to').value] = [$('#to').value, $('#from').value];
});

// Подсказка у значков услуг
const tip = $('#tip');
function showTip(el) {
  const [name, text] = SERVICES[el.dataset.svc];
  tip.innerHTML = `<b>${name}</b>${text}`;
  tip.hidden = false;
  const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, document.documentElement.clientWidth - w - 8)) + 'px';
  const below = r.top - h - 10 < 8;
  tip.style.top = (below ? r.bottom + 10 : r.top - h - 10) + 'px';
  tip.classList.toggle('below', below);
  tip.style.setProperty('--ax', r.left + r.width / 2 - tip.offsetLeft + 'px');  // хвостик смотрит на значок
}
function hideTip() { tip.hidden = true; }
for (const type of ['pointerover', 'focusin', 'click']) document.addEventListener(type, e => {
  const el = e.target.closest?.('[data-svc]');
  if (el) showTip(el); else if (type !== 'focusin') hideTip();
});
document.addEventListener('focusout', hideTip);
addEventListener('scroll', hideTip, { passive: true });

// Окошко с расчётом разброса: наведение и фокус в CSS, здесь касание и Escape
const pill = $('.range');
document.addEventListener('click', e => pill.classList.toggle('show', !!e.target.closest('.range')));
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  hideTip(); pill.classList.remove('show');
  if (pill.contains(document.activeElement)) document.activeElement.blur();
});

// Плашка с суммой внизу, когда главная сумма ушла за верх экрана
new IntersectionObserver(([x]) => {
  $('#bar').classList.toggle('show', !x.isIntersecting && x.boundingClientRect.top < 0);
}).observe($('.t-sum'));

render();
