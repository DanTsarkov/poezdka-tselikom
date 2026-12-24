import type { Mode, Party, Wishes } from './types.ts';
import { Notice } from './server.ts';

const MODES: Mode[] = ['train', 'plane', 'bus', 'etrain'];
const text = (v: unknown, what: string) => {
  const s = typeof v === 'string' ? v.trim().slice(0, 80) : '';
  if (!s) throw new Notice(`Укажите ${what}.`);
  return s;
};
const date = (v: unknown) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) throw new Notice('Проверьте даты поездки.');
  return v;
};
export const readParty = (v: any): Party => ({
  adults: Math.min(6, Math.max(1, Math.trunc(Number(v?.adults)) || 1)),
  kids: (Array.isArray(v?.kids) ? v.kids : []).slice(0, 4).map((a: unknown) => Math.min(17, Math.max(0, Math.trunc(Number(a)) || 0))),
});
export async function readRoad(req: Request) {
  const b = await req.json();
  const from = text(b.from, 'город отправления'), to = text(b.to, 'город назначения');
  if (from.toLowerCase() === to.toLowerCase()) throw new Notice('Город отправления и назначения совпадают.');
  const w = b.wishes ?? {};
  const wishes: Wishes = {
    pet: !!w.pet, noNightTransfer: !!w.noNightTransfer, directOnly: !!w.directOnly,
    avoid: MODES.filter(m => w.avoid?.includes?.(m)), departAfter: Number(w.departAfter) || undefined, arriveBefore: Number(w.arriveBefore) || undefined,
  };
  const modes = MODES.filter(m => b.modes?.includes?.(m));
  return { from, to, date: date(b.date), party: readParty(b.party), modes: modes.length ? modes : MODES, wishes, transfers: b.transfers !== false, edge: b.edge === 'early' || b.edge === 'late' ? b.edge as 'early' | 'late' : undefined, via: typeof b.via === 'string' ? b.via.trim().slice(0, 80) : '' };
}
export async function readStay(req: Request) {
  const b = await req.json();
  return { topic: String(b.topic ?? ''), city: text(b.city, 'город'), in: date(b.in), out: date(b.out), party: readParty(b.party), pet: !!b.pet, quick: !!b.quick };
}
