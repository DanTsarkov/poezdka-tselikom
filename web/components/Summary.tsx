'use client';
import { useEffect, useRef, useState } from 'react';
import type { Data, Part, State } from '@/lib/types.ts';
import { count, dayMonth, forParty, hhmm, day, lowerFirst, NB, num, people, range, rub } from '@/lib/format.ts';
import { apply, CITY_WAYS, costs, FOODS, hotelOf, LEVELS, picksOf, spread, stayOf, total, wayOf, type Costs } from '@/lib/calc.ts';
import { wayPrice } from '@/lib/road.ts';
import { wayTitle } from './RoadCard.tsx';
import { Diff, go, Ico, SumLoad, type Money } from './ui.tsx';
import { listed, type Load, type PlaceLoads, type Stage } from '@/lib/ready.ts';

type Props = Money & { data: Data; state: State };
const about = (n: number) => '≈' + NB + rub(n);

/** Пока цену не проверили по карточке отеля, она примерная. */
const stayPrice = (d: Data, s: State) => { const h = hotelOf(d, s)!; return h.exact ? rub(h.price) : about(h.price); };

/** Дорогу и отель выключаем по отдельности, но что-то одно остаётся всегда. */
export function Scope({ data, state, act, loads, hotelLoad, loading }: Props & { loads: PlaceLoads; hotelLoad: Load; loading: boolean }) {
  const c = costs(data, state), sum = total(data, state), nights = stayOf(data, state)?.nights ?? 0, [stuck, setStuck] = useState(false);
  const tickets = data.there.length > 0 && data.back.length > 0;
  const seller = [
    { key: 'road', icon: 'train', name: 'Дорога', on: state.inc.road, ready: tickets || !!data.seeking, note: tickets && state.inc.road ? rub(c.tickets) : tickets || (data.seeking && !state.inc.road) ? 'не считаем' : data.seeking ? 'ищем…' : 'нет билетов' },
    { key: 'stay', icon: 'hotel', name: 'Отель', on: state.inc.stay && nights > 0, ready: nights > 0, note: !nights ? 'не нужен' : !state.inc.stay ? 'не считаем' : c.hotel ? stayPrice(data, state) : hotelLoad === 'load' ? 'считаем…' : 'не нашли' },
  ] as const;
  const press = (key: 'road' | 'stay', on: boolean, el: HTMLElement) => {
    const last = on && apply(data, state, 'inc|' + key).inc[key];
    setStuck(last);
    if (!last) act('inc|' + key, el);
  };
  const parts: ['food' | 'city' | 'fun', string, string][] = [['food', 'food', 'Еда'], ['city', 'taxi', 'Транспорт'], ['fun', 'sights', 'Досуг']];
  return (
    <div className="scope">
      <p className="scope-t"><b id="scope-t">Что считаем</b><small role="status">{stuck ? 'Нужна дорога или отель' : 'Лишнее отключите'}</small></p>
      <div className="ticket" role="group" aria-labelledby="scope-t">
        {seller.map(p => <button key={p.key} type="button" className={'part half' + (p.on ? ' on' : '')} aria-pressed={p.on} disabled={!p.ready} onClick={e => press(p.key, p.on, e.currentTarget)}><Ico name={p.icon} /><span>{p.name}<small>{p.note}</small></span></button>)}
        {parts.map(([key, icon, name]) => { const on = c[key] > 0, ready = !!data[key]; return (
          <button key={key} type="button" className={'part' + (on ? ' on' : '')} aria-pressed={on} disabled={!ready} onClick={e => {
            setStuck(false);
            if (key === 'fun' && !state.fun.length && !state.funKept.length) document.getElementById('d-fun')?.scrollIntoView({ block: 'center' }); else act('inc|' + key, e.currentTarget);
          }}><Ico name={icon} /><span>{name}<small>{on ? about(c[key]) : loads[key] === 'load' ? 'считаем…' : key === 'fun' && ready && !state.funKept.length ? 'выбрать' : 'не считаем'}</small></span></button>
        ); })}
      </div>
      <p className="scope-sum"><span>Итого</span><b>{loading ? <SumLoad /> : rub(sum)}</b></p>
    </div>
  );
}

export function Total({ data, state, act, at, loading, left, missing, nights, onBuy, onShare, onSave, onWatch, saved, watched, shared, trend, sumRef, onFun }: Props & {
  at?: string; loading: boolean; left: Stage[]; missing: Stage[]; nights: number; onBuy: () => void; onShare: () => void; onSave: () => void; onWatch: () => void; saved: boolean; watched: boolean; shared: boolean; trend: string; sumRef: React.RefObject<HTMLParagraphElement | null>; onFun: () => void;
}) {
  const c = costs(data, state), r = spread(c), [show, setShow] = useState(false), box = useRef<HTMLDivElement>(null), who = forParty(data.party), n = people(data.party);
  useEffect(() => {
    const click = (e: Event) => setShow(v => (box.current?.contains(e.target as Node) ? !v || !(e.target as Element).closest('.pill') : false));
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setShow(false); };
    document.addEventListener('click', click); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('click', click); document.removeEventListener('keydown', esc); };
  }, []);
  const waiting = !!data.seeking && state.inc.road && !data.there.length, buys = waiting ? 0 : buySteps(data, state).length;
  const add = (key: Part) => <button type="button" className="lnk" onClick={e => act('inc|' + key, e.currentTarget)}>Добавить</button>;
  const line = (key: 'food' | 'city', name: string) => <div><dt><i className="dot s3" />{name}</dt><dd>{c[key] ? about(c[key]) : data[key] ? add(key) : left.includes(key) ? 'считаем…' : '—'}</dd></div>;
  const { road, stay } = state.inc, extras = c.food + c.city + c.fun > 0 || left.includes('food') || left.includes('city');
  const label = extras ? (!road ? 'Поездка без дороги' : !stay && nights ? 'Поездка без отеля' : 'Вся поездка') : !road ? 'Отель' : stay && nights ? 'Дорога и отель' : 'Дорога';
  return (
    <aside className="total" aria-label="Стоимость поездки">
      <p className="t-label">{label} {who}</p>
      <p className="t-sum" ref={sumRef} aria-live="polite">{loading ? <SumLoad /> : rub(r.sum)}</p>
      <p className="t-sub">{loading ? (left.length ? `Загружаем ${listed(left)}` : 'Подбираем под бюджет') : missing.length ? `Не посчитали ${listed(missing)}, сумма неполная` : n > 1 ? `${rub(r.sum / n)} на человека` : 'На все дни поездки'}</p>
      {trend && <p className="trend">{trend}</p>}
      {loading ? <div className="range"><span>Скорее всего, выйдет</span><SumLoad /></div> : <div className={'range' + (show ? ' show' : '')} ref={box}>
        <span>Скорее всего, выйдет</span>
        <button type="button" className="pill" aria-describedby="range-pop"><span>от {num(r.min)} до {rub(r.max)}</span><i aria-hidden="true">?</i></button>
        <div className="pop" id="range-pop" role="tooltip"><b>Откуда такой разброс</b>
          <table><tbody><tr><th>Статья</th><th>Меньше</th><th>Больше</th></tr>
            {r.rows.map(x => <tr key={x.name}><td>{x.name}<small>{x.why}</small></td><td>{x.down ? '−' + num(x.down) : '0'}</td><td>+{num(x.up)}</td></tr>)}
            <tr className="sum"><td>Итого от {rub(r.sum)}</td><td>{num(r.min)}</td><td>{num(r.max)}</td></tr></tbody></table></div>
      </div>}
      <div className="stack" aria-hidden="true">{loading ? <SumLoad /> : ([[c.tickets, 1], [c.hotel, 2], [c.food + c.city + c.fun, 3]] as const).filter(([v]) => v).map(([v, i]) => <i key={i} className={'s' + i} style={{ flex: v }} />)}</div>
      <dl>
        <div className="grp">Цены Туту <small>{at ? `обновлены в ${new Date(at).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })}` : ''}</small></div>
        <div><dt><i className="dot s1" />Билеты туда и обратно</dt><dd>{road ? (c.tickets ? rub(c.tickets) : data.seeking ? 'ищем…' : '—') : data.there.length && data.back.length ? add('road') : '—'}</dd></div>
        <div><dt><i className="dot s2" />Отель{nights ? `, ${count(nights, 'ночь', 'ночи', 'ночей')}` : ''}</dt><dd>{c.hotel ? stayPrice(data, state) : !nights ? 'не нужен' : !stay ? add('stay') : left.includes('stay') ? 'считаем…' : '—'}</dd></div>
        <div className="grp">Оценка ИИ</div>
        {line('food', 'Еда')}{line('city', 'Транспорт по городу')}
        <div><dt><i className="dot s3" />Досуг</dt><dd>{c.fun ? about(c.fun) : state.fun.length ? 'Бесплатно' : data.fun ? <button type="button" className="lnk" onClick={onFun}>Добавить</button> : left.includes('fun') ? 'считаем…' : '—'}</dd></div>
      </dl>
      <button type="button" className="btn btn-main wide" onClick={onBuy} disabled={!buys}>{buyLabel(c)}</button>
      <p className="t-note">{buys > 1 ? `${count(buys, 'покупка', 'покупки', 'покупок')} на Туту по очереди, оплата там же` : buys ? 'Оплата на Туту' : waiting ? 'Билеты ещё ищем' : 'Пока нечего покупать'}</p>
      <div className="t-actions">
        <button type="button" className="btn btn-soft sm" onClick={onShare} disabled={loading}>{shared ? 'Ссылка скопирована' : 'Поделиться'}</button>
        <button type="button" className="btn btn-soft sm" onClick={onSave} disabled={loading} aria-pressed={saved}>{saved ? 'Сохранено' : 'Сохранить'}</button>
        <button type="button" className="btn btn-soft sm" onClick={onWatch} disabled={loading} aria-pressed={watched}>{watched ? 'Следим за ценой' : 'Следить за ценой'}</button>
      </div>
    </aside>
  );
}

export const buyLabel = (c: Costs) => (c.tickets && c.hotel ? 'Купить билеты и отель' : c.hotel ? 'Забронировать отель' : 'Купить билеты');
export interface BuyStep { title: string; note: string; price: number; ref: Record<string, unknown>; icon: string }
export function buySteps(d: Data, s: State): BuyStep[] {
  const roads = (s.inc.road ? ['there', 'back'] as const : []).flatMap(dir => {
    const w = wayOf(d, s, dir);
    return w ? w.legs.map((l, i) => { const c = l.choices.find(x => x.id === picksOf(s, dir, w)[i]) ?? l.choices[0]; return {
      icon: l.mode, title: `${dir === 'there' ? 'Туда' : 'Обратно'}: ${lowerFirst(l.name)}`, price: c.price, ref: c.ref,
      note: `${l.cityFrom} → ${l.cityTo}, ${dayMonth(day(l.dep))} в ${hhmm(l.dep)}${l.group ? `, ${lowerFirst(c.name)}` : ''}`,
    }; }) : [];
  });
  const h = hotelOf(d, s), st = stayOf(d, s);
  return h && st ? [...roads, { icon: 'hotel', title: `Отель: ${h.hotel.name}`, note: `${range(st.in, st.out)}, ${h.breakfast ? 'с завтраком' : 'без завтрака'}`, price: h.price, ref: h.rate.ref }] : roads;
}
export function BuyDialog({ data, state, open, close }: { data: Data; state: State; open: boolean; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), [done, setDone] = useState<string[]>([]), steps = buySteps(data, state), c = costs(data, state);
  useEffect(() => { const d = ref.current!; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  return (
    <dialog className="buy" ref={ref} onClose={close} onClick={e => { if (e.target === ref.current) close(); }} aria-labelledby="buy-t">
      <div className="buy-in">
        <div className="buy-h"><h3 id="buy-t">Покупка на Туту</h3><button type="button" aria-label="Закрыть" onClick={close}>×</button></div>
        <p>{steps.length > 1 ? 'Откройте каждую ссылку и оплатите на Туту.' : 'Откройте ссылку и оплатите на Туту.'}{c.tickets > 0 && c.hotel > 0 && ' Начните с дороги: места заканчиваются быстрее.'}</p>
        <ol>{steps.map((s, i) => <li key={s.title + i}><i className="r-ico"><Ico name={s.icon} /></i><div><b>{s.title}</b><small>{s.note}</small></div><strong>{rub(s.price)}</strong>
          <a className={'btn sm ' + (done.includes(s.title) ? 'btn-soft' : 'btn-main')} href={go(s.ref)} target="_blank" rel="noopener" onClick={() => setDone(d => [...new Set([...d, s.title])])}>{done.includes(s.title) ? 'Открыто ✓' : 'Открыть'}</a></li>)}</ol>
        <p className="buy-sum"><span>{c.tickets && c.hotel ? 'Билеты и отель' : c.hotel ? 'Отель' : 'Билеты'}</span><b>{rub(steps.reduce((a, s) => a + s.price, 0))}</b></p>
        <p className="srcs">Если при переходе в корзину возникнет ошибка, проверьте параметры поиска в форме на странице выдачи. Итоговая цена будет на странице оплаты.</p>
      </div>
    </dialog>
  );
}

const shortWay = (d: Data, s: State, dir: 'there' | 'back') => { const w = wayOf(d, s, dir); return w ? wayTitle(w, picksOf(s, dir, w)) : ''; };
function describe(d: Data, s: State) {
  const h = hotelOf(d, s), c = costs(d, s), a = shortWay(d, s, 'there'), b = shortWay(d, s, 'back');
  return [s.inc.road ? `Туда ${lowerFirst(a)}, обратно ${lowerFirst(b)}. ` : 'Без дороги. ', h ? LEVELS.find(l => l.id === h.hotel.level)!.chip : s.inc.stay && stayOf(d, s)?.nights ? 'Отель ещё не посчитан' : 'Без отеля', c.food ? `, еда «${FOODS.find(x => x.id === s.food)!.name}»` : '',
    c.city ? `, ${lowerFirst(CITY_WAYS.find(x => x.id === s.city)!.name)}` : '', c.fun ? `, досуг на ${rub(c.fun)}` : ''].join('');
}
export function Tiers({ data, state, variants, active, act, loading }: Props & { loading: boolean; variants: Record<'econ' | 'mine' | 'lux', State>; active: string }) {
  return <section className="tiers"><h2>Дешевле или комфортнее</h2><div className="t-grid">
    {([['econ', 'Экономно'], ['mine', 'Ваш вариант'], ['lux', 'С размахом']] as const).map(([id, name]) => {
      const on = id === active, s = on ? state : variants[id];
      return <article key={id} className={'tier' + (on ? ' cur' : '')}><h3>{name}{on && <> <span className="badge">Сейчас на экране</span></>}</h3><p className="p">{loading ? <SumLoad /> : rub(total(data, s))}</p><p>{describe(data, s)}</p>
        {!on && <button type="button" className="btn btn-second wide" onClick={e => act('tier|' + id, e.currentTarget)}>{id === 'mine' ? 'Вернуть' : 'Показать'}</button>}</article>;
    })}</div></section>;
}

export function Budget({ who, onFit, message, ready }: { who: string; onFit: (n: number) => void; message: string; ready: boolean }) {
  const [text, setText] = useState('');
  return <section className="budget"><div><h2>Есть свой бюджет?</h2><p>Назовите сумму, и мы подберём поездку под неё.</p>
    <form onSubmit={e => { e.preventDefault(); const n = +text.replace(/\D/g, ''); if (n) onFit(n); }}><label><span className="vh">Бюджет {who}</span><input inputMode="numeric" value={text} onChange={e => setText(e.target.value)} placeholder={`Например, 25 000 ₽ ${who}`} /></label><button className="btn btn-main" disabled={!ready}>Подобрать</button></form>
    <p className="budget-msg" role="status">{message}</p></div>
    <div className="budget-pic"><img src="/assets/suitcase-3d.png" alt="" /></div></section>;
}
export { Diff, wayPrice, type Costs, type Load };
