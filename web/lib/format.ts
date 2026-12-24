import type { Party } from './types.ts';

export const NB = '\u00a0';
export const num = (n: number) => String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+$)/g, NB);
export const rub = (n: number) => num(n) + NB + '₽';
export const signed = (n: number) => (Math.round(n) === 0 ? 'та же цена' : (n > 0 ? '+' : '−') + rub(n));
export const dur = (m: number) =>
  [Math.floor(m / 60) && Math.floor(m / 60) + NB + 'ч', m % 60 && Math.round(m % 60) + NB + 'мин'].filter(Boolean).join(' ') || '0' + NB + 'мин';
/** «через Москву», «через Старую Руссу», но «через Казань». */
export const via = (city: string) => city.replace(/ая(?=[\s-])/g, 'ую').replace(/а$/, 'у').replace(/я$/, 'ю');
export const lowerFirst = (t: string) => (/^[А-ЯЁA-Z]{2}|^[«A-Z]/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1));
export const plural = (n: number, one: string, few: string, many: string) => {
  const a = Math.abs(n) % 100, b = a % 10;
  return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many;
};
export const count = (n: number, one: string, few: string, many: string) => n + NB + plural(n, one, few, many);

// Время в ответах Туту местное, со смещением. Для показа берём его как есть, для разницы считаем по-честному.
export const hhmm = (iso: string) => iso.slice(11, 16);
export const day = (iso: string) => iso.slice(0, 10);
export const hour = (iso: string) => +iso.slice(11, 13) + +iso.slice(14, 16) / 60;
export const minutesBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 60000);
export const addDays = (d: string, n: number) => {
  const x = new Date(d + 'T00:00:00Z');
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);

const GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
export const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
export const dayMonth = (d: string) => +d.slice(8, 10) + NB + GEN[+d.slice(5, 7) - 1];
export const dayShort = (d: string) => +d.slice(8, 10) + NB + GEN[+d.slice(5, 7) - 1].slice(0, 3);
export const range = (a: string, b: string) =>
  a === b ? dayMonth(a) : a.slice(0, 7) === b.slice(0, 7) ? `${+a.slice(8, 10)}–${dayMonth(b)}` : `${dayMonth(a)} – ${dayMonth(b)}`;

const FOR = ['', 'на одного', 'на двоих', 'на троих', 'на четверых', 'на пятерых', 'на шестерых', 'на семерых', 'на восьмерых', 'на девятерых'];
export const people = (p: Party) => p.adults + p.kids.length;
export const forParty = (p: Party) => FOR[people(p)] ?? `на ${people(p)} человек`;
export const partyText = (p: Party) =>
  count(p.adults, 'взрослый', 'взрослых', 'взрослых') + (p.kids.length ? ', ' + count(p.kids.length, 'ребёнок', 'ребёнка', 'детей') : '');
