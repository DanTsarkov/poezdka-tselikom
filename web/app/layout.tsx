import type { Metadata, Viewport } from 'next';
import './globals.css';
import './extra.css';

export const metadata: Metadata = { title: 'Поездка целиком', description: 'Дорога, отель и траты на месте одной суммой', robots: { index: false } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="ru"><body>{children}</body></html>;
}
