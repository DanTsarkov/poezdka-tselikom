import { NextResponse } from 'next/server';
import { call } from '@/lib/mcp.ts';

const ours = (url: unknown): url is string => {
  try { const u = new URL(String(url)); return u.protocol === 'https:' && /(^|\.)tutu\.ru$/.test(u.hostname); } catch { return false; }
};

/** Собирает ссылку на покупку в момент нажатия и отправляет на Туту. Заказ создаёт сам человек. */
export async function GET(req: Request) {
  const fallback = 'https://www.tutu.ru/';
  try {
    const ref = JSON.parse(Buffer.from(new URL(req.url).searchParams.get('r') ?? '', 'base64url').toString('utf8'));
    if (ours(ref.url)) return NextResponse.redirect(ref.url);
    const link = await call('create_checkout_link', ref).then(r => r.checkout_url).catch(() => null);
    const target = [link, ref.search_results_url, ref.fallback_url].find(ours);
    return NextResponse.redirect(target ?? fallback);
  } catch {
    return NextResponse.redirect(fallback);
  }
}
