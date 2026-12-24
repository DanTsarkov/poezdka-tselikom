'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Mode, Query } from '@/lib/types.ts';
import { addDays, MONTHS, num, partyText, range } from '@/lib/format.ts';
import { Ico, Line } from './ui.tsx';

const CITIES = 'Москва,Санкт-Петербург,Казань,Нижний Новгород,Сочи,Адлер,Екатеринбург,Калининград,Краснодар,Самара,Ростов-на-Дону,Уфа,Пермь,Волгоград,Воронеж,Ярославль,Владимир,Суздаль,Тула,Тверь,Рязань,Кострома,Псков,Великий Новгород,Выборг,Петрозаводск,Мурманск,Архангельск,Вологда,Смоленск,Калуга,Иваново,Саратов,Ульяновск,Ижевск,Чебоксары,Йошкар-Ола,Саранск,Пенза,Тольятти,Астрахань,Ставрополь,Минеральные Воды,Кисловодск,Пятигорск,Владикавказ,Махачкала,Анапа,Геленджик,Новороссийск,Челябинск,Тюмень,Омск,Новосибирск,Томск,Барнаул,Горно-Алтайск,Красноярск,Иркутск,Улан-Удэ,Хабаровск,Владивосток,Белгород,Курск,Брянск,Минск'.split(',');
const CHIPS: [Mode, string][] = [['train', 'Поезд'], ['plane', 'Самолёт'], ['bus', 'Автобус'], ['etrain', 'Электричка']];

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/** Поле с окошком: открывается нажатием, закрывается по Escape и нажатию мимо. */
function PopField({ label, value, hint, wide, children }: { label: string; value: string; hint?: boolean; wide?: boolean; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); box.current?.querySelector('button')?.focus(); } };
    document.addEventListener('pointerdown', out);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div className="f pf" ref={box}>
      <button type="button" className="pf-b" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(!open)}><span>{label}</span><b className={hint ? 'hint' : undefined}>{value}</b></button>
      {open && <div className={'pf-pop' + (wide ? ' wide-pop' : '')} role="dialog" aria-label={label}>{children(() => setOpen(false))}</div>}
    </div>
  );
}

function Calendar({ out, ret, onChange, close }: { out: string; ret: string; onChange: (out: string, ret: string) => void; close: () => void }) {
  const now = today(), [start, setStart] = useState<string | null>(null), [first, setFirst] = useState((out || now).slice(0, 7));
  const shift = (ym: string, n: number) => addDays(ym + '-15', n * 30.4).slice(0, 7);
  const pick = (d: string) => {
    if (!start) { setStart(d); onChange(d, d); return; }
    onChange(d < start ? d : start, d < start ? start : d);
    setStart(null);
    close();
  };
  const month = (ym: string) => {
    const lead = (new Date(ym + '-01T00:00:00Z').getUTCDay() + 6) % 7, days = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
    return (
      <div className="cal" key={ym}>
        <b>{MONTHS[+ym.slice(5, 7) - 1]} {ym.slice(0, 4)}</b>
        <div className="cal-g">{['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(x => <small key={x}>{x}</small>)}
          {Array.from({ length: days }, (_, i) => {
            const d = `${ym}-${String(i + 1).padStart(2, '0')}`, edge = d === out || d === ret;
            return <button key={d} type="button" disabled={d < now} style={i ? undefined : { gridColumnStart: lead + 1 }} aria-pressed={edge}
              className={edge ? 'edge' : d > out && d < ret ? 'mid' : undefined} aria-label={range(d, d)} onClick={() => pick(d)}>{i + 1}</button>;
          })}</div>
      </div>
    );
  };
  return (
    <>
      <div className="cal-nav"><button type="button" aria-label="Предыдущий месяц" disabled={first <= now.slice(0, 7)} onClick={() => setFirst(shift(first, -1))}>‹</button>
        <p>{start ? 'Теперь выберите дату обратной дороги' : 'Выберите дату выезда'}</p>
        <button type="button" aria-label="Следующий месяц" onClick={() => setFirst(shift(first, 1))}>›</button></div>
      <div className="cals">{month(first)}{month(shift(first, 1))}</div>
      <button type="button" className="btn btn-soft sm" onClick={() => { onChange('', ''); close(); }}>Даты не важны</button>
    </>
  );
}

const Step = ({ name, note, n, min, max, set }: { name: string; note: string; n: number; min: number; max: number; set: (n: number) => void }) => (
  <div className="step"><p>{name}<small>{note}</small></p>
    <button type="button" aria-label={`${name}: меньше`} disabled={n <= min} onClick={() => set(n - 1)}>−</button><b aria-live="polite">{n}</b>
    <button type="button" aria-label={`${name}: больше`} disabled={n >= max} onClick={() => set(n + 1)}>+</button></div>
);

export function SearchForm({ value: q, onChange: set, onSubmit, busy }: { value: Query; onChange: (q: Query) => void; onSubmit: () => void; busy: boolean }) {
  const kids = q.party.kids, party = (p: Partial<Query['party']>) => set({ ...q, party: { ...q.party, ...p } });
  const flip = (m: Mode) => { const modes = q.modes.includes(m) ? q.modes.filter(x => x !== m) : [...q.modes, m]; if (modes.length) set({ ...q, modes }); };
  return (
    <form className="search" onSubmit={e => { e.preventDefault(); onSubmit(); }}>
      <datalist id="cities">{CITIES.map(c => <option key={c} value={c} />)}</datalist>
      <div className="fields">
        <label className="f"><span>Откуда</span><input list="cities" required maxLength={80} autoComplete="off" value={q.from} onChange={e => set({ ...q, from: e.target.value })} /></label>
        <button type="button" className="swap" aria-label="Поменять города местами" onClick={() => set({ ...q, from: q.to, to: q.from })}><Line name="swap" /></button>
        <label className="f"><span>Куда</span><input list="cities" required maxLength={80} autoComplete="off" value={q.to} onChange={e => set({ ...q, to: e.target.value })} /></label>
        <PopField label="Когда, по желанию" value={q.out ? range(q.out, q.ret) : 'Любые даты'} hint={!q.out} wide>
          {close => <Calendar out={q.out} ret={q.ret} onChange={(out, ret) => set({ ...q, out, ret })} close={close} />}
        </PopField>
        <PopField label="Кто едет" value={partyText(q.party)}>
          {() => <>
            <Step name="Взрослые" note="от 18 лет" n={q.party.adults} min={1} max={6} set={adults => party({ adults })} />
            <Step name="Дети" note="до 17 лет" n={kids.length} min={0} max={4} set={n => party({ kids: n > kids.length ? [...kids, 7] : kids.slice(0, n) })} />
            {kids.map((age, i) => <label className="age" key={i}>Возраст {i + 1}-го ребёнка
              <select value={age} onChange={e => party({ kids: kids.map((k, j) => (j === i ? +e.target.value : k)) })}>{Array.from({ length: 18 }, (_, a) => <option key={a} value={a}>{a || 'до года'}</option>)}</select></label>)}
          </>}
        </PopField>
        <label className="f"><span>Бюджет, по желанию</span><input inputMode="numeric" placeholder="Любой" value={q.budget ? num(q.budget) + ' ₽' : ''}
          onChange={e => {
            const typed = e.target.value, digits = typed.replace(/\D/g, '').slice(0, 7), before = String(q.budget ?? '');
            // Стёрли знак рубля вместо цифры: убираем последнюю цифру
            set({ ...q, budget: +(digits === before && !typed.includes('₽') && before ? before.slice(0, -1) : digits) || undefined });
          }} /></label>
        <button className="btn btn-main" disabled={busy}>{busy ? 'Собираем…' : 'Собрать поездку'}</button>
      </div>
      <label className="f comment"><span>Комментарий</span><textarea rows={1} maxLength={600} placeholder="Укажите, если едете с собакой или не хотите ночных пересадок" value={q.comment ?? ''} onChange={e => set({ ...q, comment: e.target.value })} /></label>
      <div className="chips" role="group" aria-labelledby="chips-t">
        <b id="chips-t">На чём ехать</b>
        {CHIPS.map(([m, name]) => <button key={m} type="button" className="chip" aria-pressed={q.modes.includes(m)} onClick={() => flip(m)}><Ico name={m} />{name}</button>)}
        <button type="button" className="chip" aria-pressed={q.transfers} onClick={() => set({ ...q, transfers: !q.transfers })}><Ico name="route" />С пересадками</button>
      </div>
    </form>
  );
}
