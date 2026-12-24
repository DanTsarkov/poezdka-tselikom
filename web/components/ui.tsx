'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import type { Svc } from '@/lib/types.ts';
import { dur, NB, rub, signed } from '@/lib/format.ts';
import type { Row } from '@/lib/calc.ts';

export const Ico = ({ name }: { name: string }) => <svg className="ico" aria-hidden="true"><use href={`/icons.svg#k-${name}`} /></svg>;
export const Line = ({ name }: { name: string }) => <svg aria-hidden="true"><use href={`/icons.svg#i-${name}`} /></svg>;

export const SERVICES: Record<Svc, [string, string]> = {
  paw: ['Можно с животными', 'Небольшой питомец едет в переноске'],
  snow: ['Кондиционер', 'В салоне или вагоне есть климат-контроль'],
  wifi: ['Wi-Fi', 'Интернет в пути'],
  plug: ['Розетки', 'Можно зарядить телефон и ноутбук'],
  wc: ['Туалет', 'Есть туалет'],
  bed: ['Постельное бельё', 'Комплект входит в цену билета'],
  food: ['Питание', 'Еда входит в цену билета'],
  bag: ['Багаж', 'Место багажа входит в цену билета'],
  ticket: ['Электронный билет', 'Распечатывать не нужно, хватит паспорта'],
  refund: ['Возврат', 'Билет можно вернуть, условия на странице покупки'],
};
export const Services = ({ keys }: { keys: Svc[] }) => keys.length ? (
  <div className="svcs">{(Object.keys(SERVICES) as Svc[]).filter(k => keys.includes(k)).map(k => (
    <span key={k} className="svc" tabIndex={0} role="img" aria-label={SERVICES[k].join('. ')} data-svc={k}><Line name={k} /></span>
  ))}</div>
) : null;

/** Подсказка у значков услуг: одна на страницу, хвостик смотрит на значок. */
export function SvcTip() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tip = ref.current!;
    const hide = () => { tip.hidden = true; };
    const show = (el: HTMLElement) => {
      const [name, text] = SERVICES[el.dataset.svc as Svc];
      tip.replaceChildren(Object.assign(document.createElement('b'), { textContent: name }), text);
      tip.hidden = false;
      const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, below = r.top - h - 10 < 8;
      tip.style.left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, document.documentElement.clientWidth - w - 8)) + 'px';
      tip.style.top = (below ? r.bottom + 10 : r.top - h - 10) + 'px';
      tip.classList.toggle('below', below);
      tip.style.setProperty('--ax', r.left + r.width / 2 - tip.offsetLeft + 'px');
    };
    const over = (e: Event) => {
      const el = (e.target as Element).closest?.<HTMLElement>('[data-svc]');
      if (el) show(el); else if (e.type !== 'focusin') hide();
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') hide(); };
    const kinds = ['pointerover', 'focusin', 'click'];
    kinds.forEach(k => document.addEventListener(k, over));
    document.addEventListener('focusout', hide);
    document.addEventListener('keydown', esc);
    addEventListener('scroll', hide, { passive: true });
    return () => {
      kinds.forEach(k => document.removeEventListener(k, over));
      document.removeEventListener('focusout', hide);
      document.removeEventListener('keydown', esc);
      removeEventListener('scroll', hide);
    };
  }, []);
  return <div className="tip-svc" ref={ref} role="tooltip" hidden />;
}

export const Diff = ({ n, small }: { n: number; small?: boolean }) => {
  const Tag = small ? 'small' : 'b';
  return <Tag className={n < 0 ? 'minus' : undefined}>{signed(n)}</Tag>;
};

export type Act = (action: string, el?: HTMLElement) => void;
export interface Money { act: Act; delta: (action: string) => number }

/** Кнопка-опция: у выбранной из нескольких цены нет, у остальных разница итогов. */
export const Opt = ({ action, name, on, act, delta, plain }: Money & { action: string; name: string; on: boolean; plain?: boolean }) => (
  <button type="button" className={'opt' + (on ? ' on' : '')} aria-pressed={on} onClick={e => { if (!on || plain) act(action, e.currentTarget); }}>
    {name}{!on && !plain && <> <Diff n={delta(action)} /></>}
  </button>
);

export const Table = ({ rows }: { rows: Row[] }) => (
  <table><tbody>{rows.map(([name, n, price, text]) => (
    <tr key={name}><td>{name}</td><td>{text ?? `${n} × ${rub(price)}`}</td><td>{rub(n * price)}</td></tr>
  ))}</tbody></table>
);

export const Skeleton = ({ lines = 3, text }: { lines?: number; text: string }) => (
  <div className="skel" role="status"><p>{text}</p>{Array.from({ length: lines }, (_, i) => <i key={i} style={{ width: `${100 - i * 14}%` }} />)}</div>
);
/** Полоска на месте суммы, пока считаем. Размер берёт у текста вокруг. */
export const SumLoad = () => <i className="sum-load"><span className="vh">Считаем</span></i>;
export const Trouble = ({ children, retry }: { children: ReactNode; retry?: () => void }) => (
  <div className="trouble" role="alert"><p>{children}</p>{retry && <button type="button" className="btn btn-soft sm" onClick={retry}>Повторить</button>}</div>
);
export const Sources = ({ list }: { list: { title: string; url: string }[] }) => list.length ? (
  <p className="srcs">Оценка ИИ по источникам: {list.map((s, i) => <span key={s.url}>{i ? ', ' : ''}<a href={s.url} target="_blank" rel="noopener noreferrer nofollow">{s.title}</a></span>)}</p>
) : <p className="srcs">Оценка ИИ без источников, проверьте цены перед поездкой.</p>;

export const go = (ref: Record<string, unknown>) => {
  const bytes = new TextEncoder().encode(JSON.stringify(ref));
  return '/api/go?r=' + btoa(Array.from(bytes, b => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export { dur, NB };
