'use client';
import { useState } from 'react';
import type { Data, Dir, Leg, State, Way } from '@/lib/types.ts';
import { count, day, dayMonth, dayShort, dur, hhmm, hour, lowerFirst, minutesBetween, plural, rub, signed } from '@/lib/format.ts';
import { gapOk, legPrice, overnight, toWay, transfers, wayPrice, wayTime } from '@/lib/road.ts';
import { picksOf, stayFor, wayOf } from '@/lib/calc.ts';
import { Diff, go, Ico, NB, Opt, Services, type Money } from './ui.tsx';

const MODES = { train: 'Поезд', plane: 'Самолёт', bus: 'Автобус', etrain: 'Электричка' };
type Props = Money & { dir: Dir; data: Data; state: State; onNewWay: (dir: Dir, old: Way, next: Way) => void; onVia: (dir: Dir, city: string) => void; comboBusy: boolean; notes: string[] };

const choiceOf = (l: Leg, pick?: string) => l.choices.find(c => c.id === pick) ?? l.choices[0];
/** Отрезки пути с ожиданием между ними, для полоски и списка. */
function parts(w: Way) {
  const hops = w.legs.flatMap((l, leg) => l.hops.map((h, i) => ({ ...h, leg, l, i })));
  return hops.flatMap((h, i) => {
    const prev = hops[i - 1];
    return prev ? [{ gap: true as const, dep: prev.arr, dur: minutesBetween(prev.arr, h.dep), prev, next: h }, { gap: false as const, ...h }] : [{ gap: false as const, ...h }];
  });
}
export function wayTitle(w: Way, picks: string[]) {
  const l = w.legs[0], c = choiceOf(l, picks[0]);
  return w.title + (w.legs.length === 1 && l.group ? ', ' + (l.mode === 'plane' ? `тариф «${c.name}»` : lowerFirst(c.name)) : '');
}

function Head({ way, picks, right }: { way: Way; picks: string[]; right: React.ReactNode }) {
  const first = way.legs[0], last = way.legs.at(-1)!, n = transfers(way);
  const common = choiceOf(first, picks[0]).svc.filter(s => way.legs.every((l, i) => choiceOf(l, picks[i]).svc.includes(s)));
  return <>
    <div className="w-top">
      <div className="w-ico">{way.legs.map(l => <i key={l.id} role="img" aria-label={MODES[l.mode]}><Ico name={l.mode} /></i>)}</div>
      <h4>{wayTitle(way, picks)}{way.best && <> <span className="badge">Советуем</span></>}</h4>
      <div className="w-price">{rub(wayPrice(way, picks))}{right}</div>
    </div>
    <div className="w-times"><b>{hhmm(first.dep)}</b><span>{dur(wayTime(way))} в{NB}пути, {n ? count(n, 'пересадка', 'пересадки', 'пересадок') : `без${NB}пересадок`}</span><b>{hhmm(last.arr)}</b></div>
    <div className="bar">{parts(way).map((p, i) => <i key={i} className={p.gap ? 'c-gap' : `c-${p.l.mode}`} style={{ flex: Math.max(p.gap ? p.dur : minutesBetween(p.dep, p.arr), 5) }} />)}</div>
    <div className="w-places"><p>{dayShort(day(first.dep))}<span>{first.from}</span></p><p>{dayShort(day(last.arr))}<span>{last.to}</span></p></div>
    <Services keys={common} />
  </>;
}

function Steps({ way, picks, dir, onNewWay }: { way: Way; picks: string[]; dir: Dir; onNewWay?: Props['onNewWay'] }) {
  const [swap, setSwap] = useState<number | null>(null);
  const list = parts(way);
  if (list.length === 1) return null;
  const replace = (i: number, leg: Leg) => {
    const old = way.legs[i], legs = way.legs.map((l, j) => (j === i ? { ...leg, alts: [old, ...(old.alts ?? [])].filter(a => a.id !== leg.id).slice(0, 8), stay: old.stay } : l));
    setSwap(null);
    onNewWay!(dir, way, { ...toWay(legs), custom: true });
  };
  const stay = (i: number) => { const next = way.legs[i].stay!; onNewWay!(dir, way, { ...toWay(way.legs.map((l, j) => (j === i ? { ...next, alts: undefined } : l))), custom: true }); };
  return <>
    <ol className="legs">
      {list.map((p, k) => {
        if (p.gap) {
          const split = p.prev.leg !== p.next.leg, city = split ? p.prev.l.cityTo : p.prev.to, long = p.dur > 900;
          return <li key={k} className="l-gap"><time>{hhmm(p.dep)}</time><div><b>{city}, {long ? 'остановка' : 'пересадка'} {dur(p.dur)}</b>
            <p>{p.prev.to === p.next.from ? 'Там же, где приехали' : `Дальше отсюда: ${p.next.from}`}</p></div><span />
            {split && onNewWay && p.next.l.stay ? <button type="button" className="lnk" onClick={() => stay(p.next.leg)}>Остаться на день</button> : <span />}</li>;
        }
        const alts = p.i === 0 && onNewWay ? (p.l.alts ?? []).filter(a => (p.leg === 0 || gapOk(way.legs[p.leg - 1], a)) && (!way.legs[p.leg + 1] || gapOk(a, way.legs[p.leg + 1]))).slice(0, 5) : [];
        const ride = minutesBetween(p.dep, p.arr);
        return <li key={k} className={`l-${p.l.mode}`}><time>{hhmm(p.dep)}</time><div><b>{p.from}</b><p>{p.name}{p.l.group && way.legs.length > 1 ? `, ${lowerFirst(choiceOf(p.l, picks[p.leg]).name)}` : ''}, {dur(ride)}</p>
          {way.legs.length > 1 && <Services keys={choiceOf(p.l, picks[p.leg]).svc} />}
          {swap === p.leg && p.i === 0 && <div className="opts swap-o">{alts.map(a => <button key={a.id} type="button" className="opt" onClick={() => replace(p.leg, a)}>
            {hhmm(a.dep)} – {hhmm(a.arr)}, {lowerFirst(MODES[a.mode])} <b className={a.choices[0].price < legPrice(p.l, picks[p.leg]) ? 'minus' : undefined}>{signed(a.choices[0].price - legPrice(p.l, picks[p.leg]))}</b></button>)}</div>}</div>
          <span>{way.legs.length > 1 && p.i === 0 ? rub(legPrice(p.l, picks[p.leg])) : ''}</span>
          {alts.length ? <button type="button" className="lnk" aria-expanded={swap === p.leg} onClick={() => setSwap(swap === p.leg ? null : p.leg)}>{swap === p.leg ? 'Свернуть' : 'Заменить'}</button> : <span />}</li>;
      })}
      <li className="l-end"><time>{hhmm(way.legs.at(-1)!.arr)}</time><div><b>{way.legs.at(-1)!.to}</b></div></li>
    </ol>
    {way.legs.length > 1 && <p className="warn"><Ico name="warning" /><span>{way.legs.length > 2 ? 'Это отдельные билеты' : 'Это два отдельных билета'}. Если опоздаете на пересадку, деньги за следующий могут не вернуть.</span></p>}
  </>;
}

/** Доводы считаются по текущим ценам и времени, а не написаны заранее. */
function reasons(d: Data, s: State, dir: Dir, w: Way): [boolean, string][] {
  const price = (x: Way) => wayPrice(x, picksOf(s, dir, x)), all = d[dir], best = all.find(x => x.best) ?? all[0], l = w.legs[0];
  if (w.id === best.id) {
    const direct = all.filter(x => !transfers(x)), out: [boolean, string][] = [];
    if (!transfers(w)) out.push([true, direct.length > 1 && price(w) <= Math.min(...direct.map(price)) ? 'Самый дешёвый путь без пересадок' : 'Без пересадок']);
    if (all.length > 1 && wayTime(w) <= Math.min(...all.map(wayTime))) out.push([true, 'Самый быстрый']);
    if (w.legs.length === 1 && overnight(l)) out.push([true, dir === 'there' ? 'Едете ночью, день на месте не теряется' : 'Ночь в дороге, день дома не теряется']);
    if (dir === 'back' && hour(l.dep) >= 17) out.push([true, 'Последний день свободен до вечера']);
    if (choiceOf(l, picksOf(s, dir, w)[0]).svc.includes('bed') && overnight(l)) out.push([true, 'Можно выспаться, бельё входит в цену']);
    if (out.length < 2) out.push([true, 'Лучшее сочетание цены и времени']);
    return out;
  }
  const money = price(w) - price(best), mins = wayTime(w) - wayTime(best), out: [boolean, string][] = [];
  out.push(money ? [money < 0, `На ${rub(money)} ${money < 0 ? 'дешевле' : 'дороже'}`] : [true, 'Цена такая же']);
  if (mins) out.push([mins < 0, `На ${dur(Math.abs(mins))} ${mins < 0 ? 'быстрее' : 'дольше'}`]);
  const n = transfers(w);
  out.push([!n, n ? count(n, 'пересадка', 'пересадки', 'пересадок') : 'Без пересадок']);
  const other = wayOf(d, s, dir === 'there' ? 'back' : 'there');
  if (other) {
    const nights = (x: Way) => (dir === 'there' ? stayFor(x, other) : stayFor(other, x)).nights, more = nights(w) - nights(best);
    if (more && s.inc.stay) out.push([more < 0, `${more > 0 ? 'Больше' : 'Меньше'} на ${Math.abs(more)}${NB}${plural(more, 'ночь', 'ночи', 'ночей')} в отеле`]);
  }
  return out;
}
const Why = ({ way, list }: { way: Way; list: [boolean, string][] }) => (
  <div className="why"><b>{way.best ? 'Почему советуем' : 'Ваш выбор по сравнению с тем, что советуем'}</b><ul>{list.map(([good, text]) => <li key={text} className={good ? 'good' : 'bad'}>{text}</li>)}</ul></div>
);

export function RoadCard({ dir, data, state, act, delta, onNewWay, onVia, comboBusy, notes }: Props) {
  const [open, setOpen] = useState(false), [routes, setRoutes] = useState<string[]>([]), [via, setVia] = useState<string | null>(null);
  const way = wayOf(data, state, dir)!, picks = picksOf(state, dir, way), money = { act, delta };
  const others = data[dir].filter(w => w.id !== way.id);
  const used = [...new Set(data[dir].flatMap(w => w.legs.map(l => l.mode)))];
  const choose = (w: Way, el: HTMLElement) => { setOpen(false); act(`way|${dir}|${w.id}`, el); };
  return <div id={`road-${dir}`}>
    <article className="way sel"><Head way={way} picks={picks} right={<small>в поездке</small>} />
      <div className="w-more"><Why way={way} list={reasons(data, state, dir, way)} /><Steps key={way.id} way={way} picks={picks} dir={dir} onNewWay={onNewWay} />
        <div className="grps">{way.legs.map((l, i) => l.group && l.choices.length > 1 ? (
          <div className="grp-o" key={l.id}><p className="opt-t">{way.legs.length > 1 ? `${l.group}, ${lowerFirst(l.name)}` : l.group}</p>
            <div className="opts">{l.choices.map(c => <Opt key={c.id} action={`opt|${dir}|${way.id}|${i}|${c.id}`} name={c.name} on={choiceOf(l, picks[i]).id === c.id} {...money} />)}</div></div>
        ) : null)}</div>
        {way.legs.some((l, i) => choiceOf(l, picks[i]).scarce) && <p className="warn"><Ico name="warning" /><span>По этой цене мест может не хватить на всех, итог проверьте на странице покупки.</span></p>}
        {way.legs.map((l, i) => <a key={l.id} href={go(choiceOf(l, picks[i]).ref)} target="_blank" rel="noopener" className="ext">{way.legs.length > 1 ? `Открыть на Туту: ${lowerFirst(l.name)}` : 'Открыть этот рейс на Туту'} ↗</a>)}</div></article>
    {(others.length > 0 || comboBusy || data.seeking) && <details className="alts" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
      <summary><span>{others.length ? `Ещё ${count(others.length, 'вариант', 'варианта', 'вариантов')}${data.seeking ? ', ищем другие…' : ''}` : 'Ищем другие варианты…'}
        {others.length > 0 && <small>От {rub(Math.min(...others.map(w => wayPrice(w, picksOf(state, dir, w)))))}, самый быстрый {dur(Math.min(...others.map(wayTime)))}</small>}</span></summary>
      {others.map(w => {
        const p = picksOf(state, dir, w), l = w.legs[0], base = choiceOf(l, p[0]);
        const extras = w.legs.length === 1 ? l.choices.filter(c => c.id !== base.id).map(c => `${lowerFirst(c.name)} ${signed(c.price - base.price)}`).join(', ') : '';
        return <article className="way" key={w.id}><Head way={w} picks={p} right={<Diff n={delta(`way|${dir}|${w.id}`)} small />} />
          <div className="w-act">{w.best && <Why way={w} list={reasons(data, state, dir, w)} />}{extras && <p className="extra">Можно изменить: {extras}</p>}
            <button type="button" className="btn btn-second sm" aria-label={`Выбрать: ${w.title}`} onClick={e => choose(w, e.currentTarget)}>Выбрать</button>
            {parts(w).length > 1 && <details className="mini" open={routes.includes(w.id)} onToggle={e => { const on = e.currentTarget.open; setRoutes(r => (on ? [...new Set([...r, w.id])] : r.filter(x => x !== w.id))); }}><summary>Маршрут по шагам</summary><Steps way={w} picks={p} dir={dir} /></details>}</div></article>;
      })}
      {notes.map(n => <p className="srcs" key={n}>{n}</p>)}
      <div className="alts-end"><div className="legend">{used.map(m => <span key={m}><i className={`c-${m}`} />{lowerFirst(MODES[m])}</span>)}<span><i className="c-gap" />пересадка</span></div>
        {via === null ? <button type="button" className="btn btn-soft sm" onClick={() => setVia('')} disabled={comboBusy || data.seeking}>{data.seeking ? 'Ищем рейсы…' : comboBusy ? 'Ищем пересадки…' : 'Собрать путь с пересадкой'}</button>
          : <form className="via" onSubmit={e => { e.preventDefault(); if (via.trim()) { onVia(dir, via.trim()); setVia(null); } }}><label><span className="vh">Город пересадки</span><input autoFocus list="cities" placeholder="Через какой город" value={via} onChange={e => setVia(e.target.value)} /></label><button className="btn btn-second sm">Найти</button></form>}</div>
    </details>}
  </div>;
}
export { dayMonth };
