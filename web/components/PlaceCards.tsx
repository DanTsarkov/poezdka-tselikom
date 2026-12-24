'use client';
import { useState, type ReactNode } from 'react';
import type { Data, State } from '@/lib/types.ts';
import { count, dayMonth, lowerFirst, NB, people, range, rub } from '@/lib/format.ts';
import { cityNote, cityRows, cityWays, costs, daysOnSite, foodRows, FOODS, hotelKey, hotelOf, LEVELS, stayOf, visitOf } from '@/lib/calc.ts';
import type { Load, PlaceLoads } from '@/lib/ready.ts';
import { Diff, Ico, Opt, Skeleton, Sources, Table, Trouble, type Money } from './ui.tsx';

type Props = Money & { data: Data; state: State };

/** Цена пока с других дат, но открыть страницу нужно на нужные. */
const onDates = (url: string, st: { in: string; out: string }) => { const u = new URL(url); u.searchParams.set('check_in', st.in); u.searchParams.set('check_out', st.out); return u.href; };

export function HotelCard({ data, state, act, delta, load, retry }: Props & { load: Load; retry: () => void }) {
  const st = stayOf(data, state), money = { act, delta }, pick = hotelOf(data, state), n = people(data.party);
  const extra = state.inc.stay ? 0 : delta('inc|stay');
  const head = <div className="card-h"><h3>Отель</h3><p>{st?.nights ? `${range(st.in, st.out)}, ${count(st.nights, 'ночь', 'ночи', 'ночей')}` : 'Без ночёвки'}</p></div>;
  if (st && !st.nights) return <>{head}<p className="out0">Вы возвращаетесь в тот же день, отель не нужен.</p></>;
  if (!state.inc.stay) return <><div className="card-h"><h3>Отель</h3><p>Не входит в сумму</p></div>
    <button type="button" className="btn btn-soft sm" onClick={e => act('inc|stay', e.currentTarget)}>Считать отель{extra !== 0 && <> <Diff n={extra} /></>}</button></>;
  if (!pick) return <>{head}{load === 'load' ? <Skeleton text="Проверяем номера и цены на Туту" /> : <Trouble retry={retry}>{load === 'ok' ? `На эти даты отелей ${state.pet ? 'для поездки с питомцем ' : ''}на Туту не нашлось.` : load}</Trouble>}
    {state.pet && <div className="opts"><Opt action="pet" name="Едет с нами" on plain {...money} /></div>}</>;
  const { hotel: h, rate, breakfast, price, exact } = pick;
  const quote = data.hotels[hotelKey(st!, state.pet)], here = LEVELS.filter(l => (quote?.hotels ?? Object.values(data.hotels).at(-1)!.hotels).some(x => x.level === l.id));
  const mornings = data.food && h.plain && h.breakfast ? foodRows(data, { ...state, breakfast: true, inc: { ...state.inc, food: true } }).filter(r => r[3]).length : 0;
  const cafe = mornings ? n * st!.nights * data.food!.levels[state.food].b : 0, inHotel = h.plain && h.breakfast ? h.breakfast.price - h.plain.price : 0;
  return <>{head}
    <a className="hotel" href={exact ? h.url : onDates(h.url, st!)} target="_blank" rel="noopener"><i className="r-ico"><Ico name="hotel" /></i>
      <div><h4>{h.name}{h.stars > 0 && !/★/.test(h.name) ? `, ${h.stars}★` : ''} {h.rating > 0 && <span className="rate"><span className="vh">Оценка </span>{h.rating.toFixed(1).replace('.', ',')}<span className="vh"> из 10</span></span>}</h4>
        <p>{h.place}{h.place && '. '}{h.draft ? (load === 'load' ? 'Уточняем завтрак и отмену' : 'Завтрак и отмену смотрите на странице отеля') : <>{breakfast ? 'Завтрак включён' : 'Без завтрака'}, {rate.freeUntil ? `отмена бесплатная до ${dayMonth(rate.freeUntil)}` : 'без бесплатной отмены'}</>}.<br />{rate.room}</p>
        <span className="ext">Страница отеля на Туту ↗<span className="vh"> откроется в новой вкладке</span></span></div>
      <strong>{exact ? '' : '≈' + NB}{rub(price)}</strong></a>
    {!exact && <p className="srcs">{load === 'load' ? 'Уточняем цену на Туту…' : h.draft ? 'Цена из списка Туту, проверить номера не удалось. Точная цена на странице отеля.' : 'Цена посчитана по другим датам, точную смотрите на Туту.'}</p>}
    <div className="grps">
      <div className="grp-o"><p className="opt-t">Уровень</p><div className="opts">{here.map(x => <Opt key={x.id} action={'hotel|' + x.id} name={x.chip} on={x.id === h.level} {...money} />)}</div></div>
      {h.breakfast && <div className="grp-o"><p className="opt-t">Завтрак</p><div className="opts"><Opt action="breakfast|yes" name="В отеле" on={breakfast} {...money} />{h.plain && <Opt action="breakfast|no" name="В кафе" on={!breakfast} {...money} />}</div></div>}
      <div className="grp-o"><p className="opt-t">Питомец</p><div className="opts"><Opt action="pet" name="Едет с нами" on={state.pet} plain {...money} /></div></div>
    </div>
    {state.pet && h.pets !== 'yes' && <p className="warn"><Ico name="warning" /><span>{h.pets === 'no' ? 'В правилах отеля есть запрет на животных. Уточните до брони.' : 'Условия для питомца уточните у отеля до брони, доплата в сумму не входит.'}</span></p>}
    {state.inc.food && cafe > 0 && inHotel > 0 && <p className="tip"><Ico name="coffee" /><span>{cafe > inHotel ? <><b>Завтрак в отеле выгоднее.</b> Он стоит {rub(inHotel)}, а в кафе вы потратите около {rub(cafe)}.</> : <><b>Завтракать в кафе дешевле.</b> Там выйдет около {rub(cafe)}, а в отеле {rub(inHotel)}.</>}</span></p>}
  </>;
}

const Spoiler = ({ id, open, set, icon, name, note, sum, children }: { id: string; open: boolean; set: (v: boolean) => void; icon: string; name: string; note: string; sum: string; children: ReactNode }) => (
  <details id={'d-' + id} open={open} onToggle={e => set(e.currentTarget.open)}>
    <summary><i className="r-ico"><Ico name={icon} /></i><span>{name}<small>{note}</small></span><strong>{sum}</strong></summary>
    <div className="d-body">{children}</div></details>
);

export function PlaceCard({ data, state, act, delta, loads, retry, funOpen, setFunOpen, out }: Props & { loads: PlaceLoads; retry: (t: 'food' | 'city' | 'fun') => void; funOpen: boolean; setFunOpen: (v: boolean) => void; out: string }) {
  const [foodOpen, setFood] = useState(true), [cityOpen, setCity] = useState(false);
  const c = costs(data, state), money = { act, delta }, f = FOODS.find(x => x.id === state.food)!, ways = cityWays(data), city = ways.find(x => x.id === state.city) ?? ways[1];
  const visit = visitOf(data, state), days = visit ? daysOnSite(visit).length : 1;
  const onSite = c.food + c.city + c.fun, about = (n: number) => (n ? '≈' + NB + rub(n) : '');
  const wait = (t: 'food' | 'city' | 'fun', text: string) => loads[t] === 'load' ? <Skeleton text={text} /> : <Trouble retry={() => retry(t)}>{loads[t]}</Trouble>;
  const noteOf = (t: 'food' | 'city' | 'fun', text: string) => (loads[t] === 'load' ? 'ИИ собирает цены' : loads[t] === 'ok' ? text : 'Не загрузилось, в сумму не входит');
  const addBack = (key: 'food' | 'city', what: string) => <button type="button" className="btn btn-soft sm" onClick={e => act('inc|' + key, e.currentTarget)}>Считать {what} <Diff n={delta('inc|' + key)} /></button>;
  return <>
    <div className="card-h"><h3>На месте</h3><p>{onSite ? `Оценка: около ${rub(Math.round(onSite / days / people(data.party) / 10) * 10)} в день на человека` : 'В сумму не входит'}</p></div>
    <div id="place">
      <Spoiler id="food" open={foodOpen} set={setFood} icon="food" name="Еда" note={noteOf('food', state.inc.food ? `Уровень «${f.name}»` : 'Не входит в сумму')} sum={about(c.food)}>
        {!data.food ? wait('food', 'ИИ ищет, сколько стоит поесть в городе') : !state.inc.food ? addBack('food', 'еду') : <>
          <div className="seg">{FOODS.map(x => { const on = x.id === f.id; return <button key={x.id} type="button" className={on ? 'on' : ''} aria-pressed={on} onClick={e => act('food|' + x.id, e.currentTarget)}>
            <span>{x.name}</span><small>обед около {rub(data.food!.levels[x.id].l)}</small>{on ? <i>Выбрано</i> : <Diff n={delta('food|' + x.id)} />}</button>; })}</div>
          <Table rows={foodRows(data, state)} />
          {data.food.cafes.some(x => x.level === f.id) && <><p className="opt-t cafes-t">Где поесть, средний чек на человека</p><ul className="cafes">{data.food.cafes.filter(x => x.level === f.id).map(x => {
            const s = x.src ? data.food!.sources[x.src - 1] : undefined;
            return <li key={x.name}><span>{x.name}<small>{x.note}{s && <>. <a href={s.url} target="_blank" rel="noopener noreferrer nofollow">{s.title}</a></>}</small></span><b>≈{NB}{rub(x.check)}</b></li>;
          })}</ul></>}
          <Sources list={data.food.sources} /></>}
      </Spoiler>
      <Spoiler id="city" open={cityOpen} set={setCity} icon="taxi" name="Транспорт по городу" note={noteOf('city', state.inc.city ? `${city.name}, ${cityNote(data, state, city.id)}` : 'Не входит в сумму')} sum={about(c.city)}>
        {!data.city ? wait('city', 'ИИ узнаёт цены на проезд и такси') : !state.inc.city ? addBack('city', 'транспорт') : <>
          <p className="opt-t">Как удобнее ездить</p>
          <div className="opts">{ways.map(x => <Opt key={x.id} action={'city|' + x.id} name={x.name} on={x.id === city.id} {...money} />)}</div><Table rows={cityRows(data, state)} />
          {data.city.tip && <p className="srcs">Совет: {lowerFirst(data.city.tip)}</p>}<Sources list={data.city.sources} /></>}
      </Spoiler>
      <Spoiler id="fun" open={funOpen} set={setFunOpen} icon="sights" name="Досуг" note={noteOf('fun', state.fun.length && data.fun ? data.fun.items.filter(x => state.fun.includes(x.id)).map(x => x.name).join(', ') : 'Не входит в сумму, пока ничего не выбрано')} sum={about(c.fun)}>
        {!data.fun ? wait('fun', 'ИИ подбирает, чем заняться в эти даты') : <>
          <p className="opt-t">Добавьте впечатлений, цены на всех</p>
          <div className="fun">{data.fun.items.map(x => { const on = state.fun.includes(x.id); return <button key={x.id} type="button" className={on ? 'on' : ''} aria-pressed={on} onClick={e => act('fun|' + x.id, e.currentTarget)}>
            <span>{x.name}</span><small>{x.note}</small><b>{x.price ? '+' + rub(x.price) : 'Бесплатно'}</b><i>{on ? 'Добавлено' : 'Добавить'}</i></button>; })}</div>
          <Sources list={data.fun.sources} /></>}
      </Spoiler>
    </div>
    <p className="out">{out}</p>
  </>;
}
