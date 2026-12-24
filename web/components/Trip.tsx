'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { CityInfo, Data, Dir, FoodInfo, FunInfo, Hotel, HotelResult, Mode, Query, RoadPart, RoadResult, State, Way, Wishes } from '@/lib/types.ts';
import { addHotel, apply, costs, econ, fitBudget, freshState, hotelKey, hotelOf, lux, mend, pairOk, picksOf, stayOf, total, wayOf } from '@/lib/calc.ts';
import { defaultPicks, wayPrice, wayTime } from '@/lib/road.ts';
import { day, dayMonth, daysBetween, forParty, hhmm, minutesBetween, range, rub } from '@/lib/format.ts';
import { example, fromParams, localToday, nearestWeekend, pack, packedInc, toParams, unpack } from '@/lib/link.ts';
import { arrive, mergeWays } from '@/lib/arrive.ts';
import { progress, type Load, type PlaceLoads } from '@/lib/ready.ts';
import { SearchForm } from './SearchForm.tsx';
import { RoadCard } from './RoadCard.tsx';
import { HotelCard, PlaceCard } from './PlaceCards.tsx';
import { Budget, buyLabel, BuyDialog, buySteps, Scope, Tiers, Total } from './Summary.tsx';
import { Diff, Ico, NB, Skeleton, SumLoad, SvcTip, Trouble } from './ui.tsx';

type Topic = 'food' | 'city' | 'fun';
type Place = { food?: FoodInfo; city?: CityInfo; fun?: FunInfo };
type Watch = { key: string; pack: string; sum: number; at: string; url: string };
const FAIL = 'Не получилось загрузить. Попробуйте ещё раз.';
const ask = (url: string, body: object, signal?: AbortSignal) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal })
  .catch(() => { throw new Error('Нет связи с сервером. Проверьте, что он запущен.'); });
const post = async (url: string, body: object, signal?: AbortSignal) => {
  const res = await ask(url, body, signal);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? FAIL);
  return json;
};
/** Рейсы и отели приходят строками по мере готовности: got получает каждую часть, в конце возвращается итог. */
const lines = async <Part, Total>(url: string, body: object, got: (part: Part) => void, signal?: AbortSignal): Promise<Total> => {
  const res = await ask(url, body, signal);
  if (!res.ok || !res.body) throw new Error(FAIL);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  for (let rest = ''; ;) {
    const { value, done } = await reader.read().catch(() => { throw new Error(FAIL); });
    if (done) throw new Error(FAIL);               // оборвалось без итога
    const rows = (rest + value).split('\n');
    rest = rows.pop()!;
    for (const row of rows) {
      const x = JSON.parse(row);
      if (x.error) throw new Error(x.error);
      if (x.done) return x.done;
      got(x.hotel ?? x.part);
    }
  }
};
const askHotels = (body: object, got: (h: Hotel) => void, signal?: AbortSignal) => lines<Hotel, HotelResult>('/api/hotels', body, got, signal);
const BY: Record<Mode, string> = { train: 'поезда', plane: 'самолёты', bus: 'автобусы', etrain: 'электрички' };
const NOWHERE = { there: [] as Way[], back: [] as Way[], at: '' };
const store = {
  get: <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } },
  set: (k: string, v: unknown) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* хранилище закрыто, живём без него */ } },
};
const tripKey = (q: Query) => [q.from, q.to, q.out, q.ret, q.party.adults, q.party.kids].join('|');
const norm = (x: string) => x.trim().toLowerCase().replaceAll('ё', 'е');
const WAIT: PlaceLoads = { food: 'load', city: 'load', fun: 'load' };

export default function Trip({ children }: { children: React.ReactNode }) {
  const [form, setForm] = useState<Query>(() => example('2027-01-01'));
  const [q, setQ] = useState<Query | null>(null);
  const [phase, setPhase] = useState<Load>('load');
  const [roads, setRoads] = useState<{ there: Way[]; back: Way[]; at: string } | null>(null);
  const [hotels, setHotels] = useState<Record<string, HotelResult>>({});
  const [place, setPlace] = useState<Place>({});
  const [state, setState] = useState<State | null>(null), [mine, setMine] = useState<State | null>(null);
  const [active, setActive] = useState('mine');
  const [loads, setLoads] = useState<PlaceLoads>(WAIT), [hotelLoad, setHotelLoad] = useState<Load>('load'), [tries, setTries] = useState(0);
  const [combo, setCombo] = useState({ there: false, back: false });
  const [notes, setNotes] = useState<{ there: string[]; back: string[]; all: string[] }>({ there: [], back: [], all: [] });
  const [wishes, setWishes] = useState<Wishes>({});
  const [budget, setBudget] = useState<number | null>(null);
  const [moved, setMoved] = useState<{ dir: Dir; way: string } | null>(null);
  const [buy, setBuy] = useState(false), [funOpen, setFunOpen] = useState(true), [barOn, setBar] = useState(false);
  const [kept, setKept] = useState<string | null>(null), [shared, setShared] = useState(false), [watch, setWatch] = useState<Watch | null>(null);
  const run = useRef(0), sumRef = useRef<HTMLParagraphElement>(null), wantFun = useRef<string[]>([]), fitted = useRef(false), opened = useRef(false);
  const scope = useRef<State['inc'] | null>(null);                             // что считать, помним между поисками
  const [seeking, setSeeking] = useState(false), [noRoad, setNoRoad] = useState('');   // дорогу ещё ищем; почему её нет
  const stop = useRef(new AbortController()), locked = useRef(false);          // locked: дорогу человек выбрал сам
  // Рейсы могут прийти раньше, чем страница перерисуется, поэтому самое свежее держим здесь
  const now = useRef({ roads, state, mine });
  now.current = { roads, state, mine };

  const data = useMemo<Data | null>(() => (roads && q ? { party: q.party, dates: { out: q.out, ret: q.ret }, seeking, there: roads.there, back: roads.back, hotels, ...place } : null), [roads, q, hotels, place, seeking]);

  const loadPlace = useCallback(async (topic: Topic, query: Query, id: number) => {
    setLoads(l => ({ ...l, [topic]: 'load' }));
    try {
      const info = await post('/api/place', { topic, city: query.to, in: query.out, out: query.ret, party: query.party }, stop.current.signal);
      if (id !== run.current) return;
      setPlace(p => ({ ...p, [topic]: info }));
      setLoads(l => ({ ...l, [topic]: 'ok' }));
      if (topic === 'fun' && wantFun.current.length) {
        const ids = (info as FunInfo).items.filter(x => wantFun.current.includes(x.name)).map(x => x.id);
        const add = (s: State | null) => s && { ...s, fun: ids, funKept: ids };
        setState(add); setMine(add);
      }
    } catch (e) { if (id === run.current) setLoads(l => ({ ...l, [topic]: (e as Error).message })); }
  }, []);

  const search = useCallback(async (raw: Query, chosen?: string, renamed: string[] = []) => {
    const id = ++run.current, live = () => id === run.current;
    const auto = !raw.out, query = auto ? { ...raw, ...nearestWeekend(localToday()) } : raw;
    setQ(query); setForm(query); setPhase('load'); setRoads(null); setHotels({}); setPlace({}); setState(null); setMine(null); setActive('mine');
    setLoads(WAIT); setNotes({ there: [], back: [], all: [] }); setWishes({}); setBudget(null); setBuy(false); setMoved(null); setSeeking(false); setNoRoad('');
    stop.current.abort(); stop.current = new AbortController(); locked.current = false;   // прежний поиск не должен занимать соединения
    const { signal } = stop.current;
    setCombo({ there: false, back: false }); wantFun.current = []; fitted.current = false;
    history.replaceState(null, '', toParams(query));
    for (const t of ['food', 'city', 'fun'] as Topic[]) loadPlace(t, query, id);
    const all: string[] = [...renamed, ...(auto ? [`Даты вы не указали, взяли ближайшие выходные: ${range(query.out, query.ret)}.`] : [])];
    try {
      let w: Wishes = {};
      if (query.comment?.trim()) w = await post('/api/comment', { text: query.comment }, signal).catch(() => { all.push('Комментарий не удалось разобрать, поэтому он не учтён.'); return {}; });
      if (!live()) return;
      setWishes(w);
      // Список отелей берём сразу по датам из формы, пока ищется дорога
      if (query.out < query.ret) {
        const st = { in: query.out, out: query.ret, nights: daysBetween(query.out, query.ret) }, k = hotelKey(st, !!w.pet);
        askHotels({ city: query.to, in: st.in, out: st.out, party: query.party, pet: !!w.pet, quick: true }, h => { if (live()) setHotels(all => ({ ...all, [k]: addHotel(all[k], h, query.to, st) })); }, signal).catch(() => {});
      }
      const leg = (dir: Dir) => ({
        from: dir === 'there' ? query.from : query.to, to: dir === 'there' ? query.to : query.from, date: dir === 'there' ? query.out : query.ret,
        party: query.party, modes: query.modes, transfers: query.transfers && !w.directOnly, wishes: dir === 'there' ? w : { ...w, departAfter: w.backAfter, arriveBefore: w.backBefore },
        edge: query.out !== query.ret ? undefined : dir === 'there' ? 'early' : 'late',
      });
      const joint = query.transfers && !w.directOnly, stays = query.out < query.ret;
      // Страницу показываем сразу: отель, еда и досуг не ждут билетов
      let first = freshState(NOWHERE, !!w.pet, true);
      const wanted = chosen ? unpack(chosen, first, NOWHERE) : null;
      if (scope.current) first.inc = { ...scope.current };
      if (wanted) { first = { ...wanted.state, there: first.there, back: first.back }; wantFun.current = wanted.fun; fitted.current = true; }   // чужой выбор важнее подбора под бюджет
      if (!stays) first.inc.road = true;                           // поездка на день без дороги пустая
      scope.current = first.inc;
      const put = (r: typeof roads, s: State, m: State) => { now.current = { roads: r, state: s, mine: m }; setRoads(r); setState(s); setMine(m); };
      put(NOWHERE, first, first); setNotes({ there: [], back: [], all }); setSeeking(true); setPhase('ok');

      const found: Record<Dir, Way[]> = { there: [], back: [] };
      const seat = (at = new Date().toISOString()) => {
        const { roads: r, state: s, mine: m } = now.current;
        if (!r || !s || !m) return false;
        const known = { there: mergeWays(r.there, found.there), back: mergeWays(r.back, found.back) }, how = { locked: locked.current, chosen };
        const next = arrive(known, r, s, query.party, how);
        if (next) put({ ...next.ways, at }, next.state, s === m ? next.state : arrive(known, r, m, query.party, how)!.state);
        return !!next;
      };
      // Туту угадывает город по созвучию: показываем, что он понял, и дальше ищем уже по этому названию
      const guessed = (names: { from: string; to: string }) => {
        const typed = (['from', 'to'] as const).filter(k => names[k] && !norm(query[k]).startsWith(norm(names[k])));
        if (!typed.length || renamed.length) return false;
        search({ ...raw, ...Object.fromEntries(typed.map(k => [k, names[k]])) }, chosen, typed.map(k => `Вы написали «${query[k]}», Туту понял это как ${names[k]}. Если нужен другой город, исправьте его в форме.`));
        return true;
      };
      const find = async (dir: Dir): Promise<RoadResult> => {
        const add = (ways: Way[]) => { found[dir] = mergeWays(found[dir], ways); seat(); };
        const r = await lines<RoadPart, RoadResult>('/api/road', leg(dir), p => { if (live()) add(p.ways); }, signal);
        if (!live()) return r;
        if (r.ways.length || !joint) { add(r.ways); return r; }
        const c: RoadResult = await post('/api/combo', leg(dir), signal).catch(() => r);
        if (live()) add(c.ways);
        return { ...r, ways: c.ways, notes: [...r.notes, ...c.notes] };
      };
      const [there, back] = await Promise.all([find('there'), find('back')]);
      if (!live() || guessed(there)) return;
      const silent = (r: RoadResult) => (r.late ?? []).filter(m => m !== 'etrain' || !r.ways.length).map(m => BY[m]);
      const said = (r: RoadResult) => [...r.notes, ...(r.ways.length && silent(r).length ? [`Туту не успел показать ${silent(r).join(' и ')}. Повторите поиск, чтобы их увидеть.`] : [])];
      if (!seat(there.at)) {
        const none = ([['there', there], ['back', back]] as const).find(([, r]) => !r.ways.length), a = leg(none?.[0] ?? 'there'), slow = none ? silent(none[1]) : [];
        const why = !none ? `На ${range(query.out, query.ret)} дорога туда и обратно не складывается: обратный рейс уходит раньше, чем вы приедете. Добавьте ещё день.`
          : slow.length ? `Туту не успел ответить про ${slow.join(' и ')} ${a.from} → ${a.to}. Попробуйте ещё раз, обычно со второго раза быстрее.`
          : `Не нашли билетов ${a.from} → ${a.to} на ${dayMonth(a.date)}. Попробуйте другие даты${query.modes.length < 4 || !query.transfers ? ' или включите больше видов транспорта и пересадки' : ''}.`;
        if (!stays) { setPhase([...all, why].join(' ')); return; }
        // Без билетов остаётся поездка из отеля и трат на месте
        const bare = (s: State): State => ({ ...s, inc: { ...s.inc, road: false, stay: true } });
        put(NOWHERE, bare(now.current.state!), bare(now.current.mine!)); setNoRoad(why); setSeeking(false);
        return;
      }
      setNotes({ there: said(there), back: said(back), all }); setSeeking(false);
      if (joint) for (const dir of ['there', 'back'] as Dir[]) {
        const known = now.current.roads![dir], other = now.current.roads![dir === 'there' ? 'back' : 'there'];
        if (known.some(x => x.legs.length > 1)) continue;
        setCombo(c => ({ ...c, [dir]: true }));
        post('/api/combo', leg(dir), signal).then((c: RoadResult) => {
          if (!live()) return;
          const best = known.find(x => x.best) ?? known[0], cost = (x: Way) => wayPrice(x, defaultPicks(x, !!w.pet));
          addWays(dir, c.ways.filter((x, i) => (!i || cost(x) < cost(best) || wayTime(x) < wayTime(best)) && other.some(o => (dir === 'there' ? pairOk(x, o) : pairOk(o, x)))));
          if (!c.ways.length) setNotes(n => ({ ...n, [dir]: [...n[dir], ...c.notes] }));
        }).catch(() => {}).finally(() => { if (live()) setCombo(c => ({ ...c, [dir]: false })); });
      }
    } catch (e) { if (live()) { setSeeking(false); setPhase((e as Error).message); } }
  }, [loadPlace]);

  const addWays = (dir: Dir, list: Way[]) => setRoads(r => r && { ...r, [dir]: [...r[dir], ...list.filter(w => !r[dir].some(x => x.id === w.id))] });

  // Первое открытие: ссылка, сохранённая поездка или пример из макета
  useEffect(() => {
    if (opened.current) return;   // в режиме разработки React запускает эффекты дважды
    opened.current = true;
    const t = localToday(), spy = store.get<Watch>('trip:watch'), kept = store.get<string>('trip:saved');
    setWatch(spy); setKept(kept);
    const start = fromParams(location.search, t) ?? fromParams(kept ?? spy?.url ?? '', t);
    scope.current = packedInc(start?.pack);
    search(start?.q ?? example(t), start?.pack);
  }, [search]);

  // Отель: даты следуют из выбранной дороги
  const st = data && state ? stayOf(data, state) : null, key = st?.nights && state ? hotelKey(st, state.pet) : null;
  useEffect(() => {
    if (!key || !q || !st) return;
    if (hotels[key] && !hotels[key].partial) { setHotelLoad('ok'); return; }
    const stop = new AbortController(), on = () => !stop.signal.aborted;
    setHotelLoad('load');
    // Пока рейсы приходят, даты отеля ещё меняются: номера проверяем, когда выбор полторы секунды не меняется
    const timer = setTimeout(() => askHotels({ city: q.to, in: st.in, out: st.out, party: q.party, pet: state!.pet }, h => { if (on()) setHotels(all => ({ ...all, [key]: addHotel(all[key], h, q.to, st) })); }, stop.signal)
      .then(r => { if (on()) { setHotels(all => ({ ...all, [key]: r })); setHotelLoad('ok'); } })
      .catch(e => { if (on()) setHotelLoad((e as Error).message); }), seeking ? 1500 : 0);
    return () => { clearTimeout(timer); stop.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, q, tries]);

  const { left, missing } = data && state ? progress(data, state, loads, hotelLoad) : { left: [], missing: [] }, pending = phase === 'load' || left.length > 0;
  const fit = useCallback((n: number, d: Data, s: State) => { const r = fitBudget(d, s, n); setState(r.state); setMine(r.state); setActive('mine'); setBudget(n); fitted.current = true; locked.current = true; }, []);
  // Бюджет из формы применяем, когда всё посчитано; точная цена отеля пришла позже — подбираем ещё раз. До отрисовки, чтобы прежняя сумма не мелькала
  useLayoutEffect(() => {
    if (!data || !state || pending || !q) return;
    if (budget === null ? q.budget && !fitted.current : fitted.current && total(data, state) > budget) fit(budget ?? q.budget!, data, state);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, hotels, combo.there, combo.back]);

  useEffect(() => {
    const el = sumRef.current;
    if (!el) { setBar(false); return; }
    const io = new IntersectionObserver(([x]) => setBar(!x.isIntersecting && x.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, [phase]);

  const variants = useMemo(() => (data && mine ? { mine, econ: econ(data, mine), lux: lux(data, mine) } : null), [data, mine]);
  const act = (action: string, el?: HTMLElement) => {
    if (!data || !state || !mine) return;
    if (/^(way|opt|tier)\|/.test(action)) locked.current = true;
    const [what, arg] = action.split('|'), top = el?.getBoundingClientRect().top ?? 0;
    flushSync(() => {
      if (what === 'tier') { setState(arg === 'mine' ? mine : apply(data, mine, action)); setActive(arg); }
      else {
        const next = apply(data, state, action); setState(next); setMine(next); setActive('mine');
        if (what === 'way') swapped(arg as Dir, state, next);
        if (what === 'inc') scope.current = next.inc;
      }
      setBudget(null);
      if (q?.budget) fitted.current = true;
    });
    if (what === 'way') return toCard(arg as Dir);
    if (el?.isConnected) scrollBy(0, el.getBoundingClientRect().top - top);   // кнопка остаётся под курсором
  };
  const toCard = (dir: Dir) => {
    const card = document.getElementById(`road-${dir}`)?.closest<HTMLElement>('.card');
    card?.focus({ preventScroll: true });
    if (card && card.getBoundingClientRect().top < 0) card.scrollIntoView();
  };
  const delta = (action: string) => (data && state ? total(data, apply(data, state, action)) - total(data, state) : 0);
  const swapped = (dir: Dir, was: State, now: State) => { const o = dir === 'there' ? 'back' : 'there'; setMoved(was[o].way !== now[o].way ? { dir: o, way: now[o].way } : null); };
  /** Ставит новый путь в поездку. false, если к нему нет подходящей пары. */
  const useWay = (dir: Dir, w: Way, replace?: Way) => {
    if (!roads || !state) return false;
    const list = replace ? roads[dir].filter(x => x.id !== w.id || x.id === replace.id).map(x => (x.id === replace.id ? { ...w, best: replace.best } : x)) : [...roads[dir].filter(x => x.id !== w.id), w];
    const next = { ...roads, [dir]: list }, s = mend(next, { ...state, [dir]: { way: w.id, picks: { ...state[dir].picks, [w.id]: defaultPicks(w, state.pet) } } }, dir);
    if (!s) { setNotes(n => ({ ...n, [dir]: ['Такой путь не складывается со второй дорогой: приедете позже, чем нужно выезжать. Добавьте день к поездке.'] })); return false; }
    locked.current = true;
    setRoads(next); setState(s); setMine(s); setActive('mine'); setBudget(null); swapped(dir, state, s);
    return true;
  };
  const onNewWay = (dir: Dir, old: Way, next: Way) => { useWay(dir, next, old); };
  // Пока искали пересадку, человек мог поменять выбор: берём свежее состояние, а не то, что было при нажатии
  const viaDone = useRef<(dir: Dir, w: Way) => void>(() => {});
  viaDone.current = (dir, w) => { if (useWay(dir, w)) setTimeout(() => toCard(dir)); };
  const onVia = async (dir: Dir, city: string) => {
    const id = run.current;
    setCombo(c => ({ ...c, [dir]: true }));
    try {
      const r: RoadResult = await post('/api/combo', { from: dir === 'there' ? q!.from : q!.to, to: dir === 'there' ? q!.to : q!.from, date: dir === 'there' ? q!.out : q!.ret, party: q!.party, modes: q!.modes, wishes, via: city });
      if (id !== run.current) return;
      setNotes(n => ({ ...n, [dir]: r.notes }));
      if (r.ways[0]) viaDone.current(dir, { ...r.ways[0], custom: true });
    } catch (e) { setNotes(n => ({ ...n, [dir]: [(e as Error).message] })); }
    finally { if (id === run.current) setCombo(c => ({ ...c, [dir]: false })); }
  };

  const link = () => toParams(q!, pack(data!, state!));
  const share = async () => {
    const url = location.origin + location.pathname + link();
    try { await navigator.clipboard.writeText(url); setShared(true); setTimeout(() => setShared(false), 2500); } catch { prompt('Скопируйте ссылку', url); }
  };
  const saved = !!kept && !!data && !!state && kept === link();
  const save = () => { const next = saved ? null : link(); store.set('trip:saved', next); setKept(next); };
  const c = data && state ? costs(data, state) : null, chosen = data && state ? hotelOf(data, state) : null;
  const waiting = seeking && !!state?.inc.road && !roads?.there.length;                 // билетов ещё нет ни одного
  const seller = c ? c.tickets + c.hotel : 0, packed = data && state ? pack(data, state) : '';
  // Выбор живёт в адресе: обновление страницы его не сбрасывает
  const loading = pending || (!!q?.budget && !fitted.current), settled = !loading && !seeking;   // loading: вместо сумм показываем загрузку
  useEffect(() => { if (settled && packed && q) history.replaceState(null, '', toParams(q, packed)); }, [settled, packed, q]);
  const watched = !!watch && !!q && watch.key === tripKey(q) && watch.pack === packed;
  const toggleWatch = () => { const next = watched ? null : { key: tripKey(q!), pack: packed, sum: seller, at: localToday(), url: link() }; store.set('trip:watch', next); setWatch(next); };
  const change = watched && !loading && chosen?.exact !== false && watch.at < localToday() ? seller - watch.sum : null;
  const trend = change === null ? '' : `${c!.tickets && c!.hotel ? 'Билеты и отель' : c!.hotel ? 'Отель' : 'Билеты'}: с ${dayMonth(watch!.at)} ${change ? `${change < 0 ? 'дешевле' : 'дороже'} на ${rub(Math.abs(change))}` : 'цена не изменилась'}`;

  const who = q ? forParty(q.party) : '', sum = data && state ? total(data, state) : 0;
  const there = data && state ? wayOf(data, state, 'there') : undefined, back = data && state ? wayOf(data, state, 'back') : undefined;
  const hints: [string, string, string][] = [];
  const road = !!state?.inc.road, stops = (road ? [there, back] : []).flatMap(w => (w ? w.legs.slice(1).flatMap((l, i) => (minutesBetween(w.legs[i].arr, l.dep) > 900 ? [l.cityFrom] : [])) : []));
  if (state && q && st && !road) hints.push(['route', 'Дорогу не считаем', `Отель и траты на месте посчитали на ваши даты, ${range(st.in, st.out)}. Если приедете позже, поменяйте даты в форме.`]);
  if (state && q) {
    if (wishes.summary?.length) hints.push(['route', 'Учли ваш комментарий', wishes.summary.join('. ') + '.']);
    if (wishes.missed?.length) hints.push(['warning', 'Проверьте сами', `Из комментария не смогли учесть: ${wishes.missed.map(x => x[0].toLowerCase() + x.slice(1)).join(', ')}.`]);
  }
  if (there && back && state && q && road) {
    const arr = there.legs.at(-1)!.arr, dep = back.legs[0].dep, h = chosen?.hotel.draft ? undefined : chosen?.hotel;   // время заселения знаем только из карточки
    if (h && st) {
      if (day(arr) > st.in) hints.push(['clock', `Приедете в${NB}${hhmm(arr)}, номер уже ждёт`, `Посчитали номер с ${dayMonth(st.in)}, чтобы не ждать заселения до утра. Предупредите отель о позднем приезде.`]);
      else if (hhmm(arr) < h.checkIn) hints.push(['clock', `Приедете в${NB}${hhmm(arr)}, а заселение с${NB}${h.checkIn}`, h.earlyNote ?? 'Вещи обычно можно оставить на стойке. Ранний заезд уточните у отеля, он бывает платным.']);
      if (day(dep) > st.out) hints.push(['bag', `Номер до${NB}${h.checkOut} ${dayMonth(st.out)}, а дорога ночью`, `Обратно выезжаете ${dayMonth(day(dep))} в${NB}${hhmm(dep)}. Вещи можно оставить на стойке отеля.`]);
      else if (hhmm(dep) > h.checkOut) hints.push(['bag', `${dayMonth(st.out)} освободить номер до${NB}${h.checkOut}`, `Обратная дорога в${NB}${hhmm(dep)}. Вещи можно оставить на стойке отеля.`]);
      else hints.push(['clock', `Обратная дорога в${NB}${hhmm(dep)}`, `Номер нужно освободить до выезда, крайний срок ${h.checkOut}.`]);
    }
    const noPets = state.pet && ([['there', there], ['back', back]] as const).some(([dir, w]) => w.legs.some((l, i) => l.mode === 'train' && !(l.choices.find(x => x.id === picksOf(state, dir, w)[i]) ?? l.choices[0]).svc.includes('paw')));
    if (noPets && !seeking) hints.push(['warning', 'Проверьте, можно ли с питомцем в вагоне', 'Для выбранного класса Туту не подтверждает перевозку животных. Посмотрите другой вагон.']);
    if (q.party.kids.length && [there, back].some(w => w.legs.some(l => l.mode === 'train' || l.mode === 'etrain'))) hints.push(['train', 'Детские билеты на поезд дешевле', 'Мы посчитали их по взрослой цене, точная скидка появится на странице покупки.']);
    for (const t of new Set([...notes.there, ...notes.back].filter(x => x.startsWith('По вашим')))) hints.push(['clock', 'Обратите внимание', t]);
  }
  const skipped = c && [!road && 'дорогу', !state?.inc.stay && !!st?.nights && 'отель', !c.food && 'еду на месте', !c.city && 'транспорт по городу', !c.fun && 'досуг', ...stops.map(x => `ночь в городе ${x}`), state?.pet && 'доплату за питомца', road && 'еду в дороге', 'сувениры'].filter(Boolean);

  return <>
    <header className="hero"><div className="wrap">{children}<SearchForm value={form} onChange={setForm} onSubmit={() => search(form)} busy={phase === 'load'} /></div></header>
    <main className="wrap page">
      {phase !== 'load' && phase !== 'ok' && <section className="empty" role="alert"><h2>Поездка не собралась</h2><p>{phase}</p><button type="button" className="btn btn-main" onClick={() => search(form)}>Попробовать ещё раз</button>
      </section>}
      {phase === 'load' && <>
        <div className="content"><section className="card"><div className="card-h"><h3>Дорога туда</h3></div><Skeleton lines={4} text="Ищем поезда, самолёты и автобусы на Туту" /></section>
          <section className="card"><div className="card-h"><h3>Дорога обратно</h3></div><Skeleton lines={4} text="Подбираем обратные билеты" /></section>
          <section className="card"><div className="card-h"><h3>Отель</h3></div><Skeleton text="Даты отеля узнаем, когда выберем дорогу" /></section>
          <section className="card"><div className="card-h"><h3>На месте</h3></div><Skeleton text="ИИ собирает цены на еду, транспорт и досуг" /></section></div>
        <div className="rail"><aside className="total"><Skeleton lines={6} text="Считаем поездку" /></aside></div></>}
      {phase === 'ok' && data && state && q && variants && <>
        <h2 className="vh">Поездка {q.from} — {q.to}, {range(q.out, q.ret)}</h2>
        {notes.all.length > 0 && <p className="heads-up" role="status">{notes.all.join(' ')}</p>}
        <Scope {...{ data, state, act, delta, loads, hotelLoad, loading }} />
        <div className="rail"><Total {...{ data, state, act, delta, loading, left, missing, saved, watched, shared, trend, sumRef }} at={roads?.at} nights={st?.nights ?? 0} onBuy={() => setBuy(true)} onShare={share} onSave={save} onWatch={toggleWatch}
          onFun={() => { setFunOpen(true); setTimeout(() => document.getElementById('d-fun')?.scrollIntoView({ block: 'start' })); }} /></div>
        <div className="content">
          {road && !(there && back) && (['there', 'back'] as Dir[]).map(dir => <section className="card" key={dir}><div className="card-h"><h3>{dir === 'there' ? 'Дорога туда' : 'Дорога обратно'}</h3></div>
            <Skeleton lines={4} text={dir === 'there' ? 'Ищем билеты на Туту. Дальние рейсы он ищет до полуминуты' : 'Подбираем обратные билеты'} /></section>)}
          {!road && <section className="card"><div className="card-h"><h3>Дорога</h3><p>Не входит в сумму</p></div>
            {noRoad ? <Trouble retry={() => search(q)}>{noRoad}</Trouble> : seeking ? <button type="button" className="btn btn-soft sm" onClick={e => act('inc|road', e.currentTarget)}>Считать дорогу</button> : there && back ? <button type="button" className="btn btn-soft sm" onClick={e => act('inc|road', e.currentTarget)}>Считать дорогу <Diff n={delta('inc|road')} /></button> : null}</section>}
          {road && there && back && (['there', 'back'] as Dir[]).map(dir => <section className="card" tabIndex={-1} key={dir}>
            <div className="card-h"><h3>{dir === 'there' ? 'Дорога туда' : 'Дорога обратно'}</h3><p>{dir === 'there' ? `${q.from} → ${q.to}` : `${q.to} → ${q.from}`}, цены {who}</p></div>
            {moved?.dir === dir && moved.way === state[dir].way && <p className="heads-up" role="status">Поменяли и этот рейс: прежний не складывался с вашим новым выбором.</p>}
            <RoadCard {...{ dir, data, state, act, delta, onNewWay, onVia }} comboBusy={combo[dir]} notes={notes[dir]} /></section>)}
          <section className="card" id="hotel"><HotelCard {...{ data, state, act, delta }} load={hotelLoad} retry={() => setTries(n => n + 1)} /></section>
          <section className="card"><PlaceCard {...{ data, state, act, delta, loads, funOpen, setFunOpen }} retry={t => loadPlace(t, q, run.current)}
            out={`Не посчитали: ${skipped!.slice(0, -1).join(', ')} и ${skipped!.at(-1)}.`} /></section>
          {hints.length > 0 && <section className="card notes"><div className="card-h"><h3>Что учесть</h3></div><ul>{hints.map(([icon, title, text], i) => <li key={i}><i className="r-ico"><Ico name={icon} /></i><div><b>{title}</b><p>{text}</p></div></li>)}</ul></section>}
        </div>
        {!waiting && <Tiers {...{ data, state, act, delta, variants, active, loading }} />}
        <Budget who={who} ready={!loading} onFit={n => fit(n, data, state)} message={!budget ? '' : loading ? 'Подбираем поездку…' : sum <= budget ? `Подобрали поездку за ${rub(sum)}, останется ${rub(budget - sum)}.` : `Самый экономный вариант стоит ${rub(sum)}, не хватает ${rub(sum - budget)}.`} />
        <BuyDialog data={data} state={state} open={buy} close={() => setBuy(false)} />
      </>}
    </main>
    <div className={'bar-sum' + (barOn && phase === 'ok' ? ' show' : '')}><p><b>{loading ? <SumLoad /> : rub(sum)}</b> <span>{who}</span></p><button type="button" className="btn btn-main" onClick={() => setBuy(true)} disabled={!data || !state || waiting || !buySteps(data, state).length}>{c ? buyLabel(c) : 'Купить билеты'}</button></div>
    <SvcTip />
  </>;
}
