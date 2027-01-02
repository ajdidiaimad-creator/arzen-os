import { verificationCode } from '@/lib/seo';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { Alexandria, IBM_Plex_Sans_Arabic, Jost } from 'next/font/google';
import { getSql } from '@/server/core/db';
import { getTheme } from '@/server/cms/service';
import { getConfig } from '@/server/core/config';
import { lang as getLang } from '@/server/http/context';
import { dir } from '@/lib/i18n';
import { themeCss } from '@/lib/theme';
import { LangProvider } from '@/components/LLink';

// Jost has the plain geometry of dial numerals; Alexandria is its Arabic counterpart for titles, Plex carries the text. Only Jost is preloaded.
const plex = IBM_Plex_Sans_Arabic({ subsets: ['arabic', 'latin'], weight: ['400', '500', '700'], variable: '--font-ar-fallback', display: 'swap', preload: false });
const alexandria = Alexandria({ subsets: ['arabic', 'latin'], weight: ['300', '400', '500'], variable: '--font-title', display: 'swap', preload: false });
const jost = Jost({ subsets: ['latin'], weight: ['300', '400', '500', '600'], variable: '--font-lat-fallback', display: 'swap' });

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const store = await getConfig(getSql(), 'store');
  const lang = await getLang();
  const proof = await getConfig(getSql(), 'search_verification'), google = verificationCode(proof.google), bing = verificationCode(proof.bing);
  const base = process.env.APP_URL ?? (store.domain ? `https://${store.domain}` : 'http://localhost:3000');
  return {
    metadataBase: new URL(base),
    title: { default: `${store.name} — ${lang === 'ar' ? store.tagline_ar : lang === 'en' ? (store.tagline_en ?? 'Your time, your style') : store.tagline_fr}`, template: `%s | ARZEN WATCH` },
    description: lang === 'ar' ? 'ساعات رجالية ونسائية بالمغرب. الأثمنة بالدرهم والتوصيل لباب دارك.' : lang === 'en' ? 'Men’s and women’s watches in Morocco. Prices in MAD, delivered to your door.' : 'Montres homme et femme au Maroc. Prix en MAD, livraison à domicile.',
    openGraph: { siteName: store.name, type: 'website', locale: lang === 'ar' ? 'ar_MA' : lang === 'fr' ? 'fr_MA' : 'en_US', images: [{ url: '/brand/share.png', width: 1200, height: 630, alt: store.name }] },
    twitter: { card: 'summary_large_image' },
    ...(google || bing ? { verification: { ...(google ? { google } : {}), ...(bing ? { other: { 'msvalidate.01': bing } } : {}) } } : {}),
    formatDetection: { telephone: false },
  };
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0B1220' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  const theme = await getTheme(getSql());
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <html lang={lang} dir={dir(lang)} data-scroll-behavior="smooth" suppressHydrationWarning className={`${plex.variable} ${alexandria.variable} ${jost.variable}`}>
      <head>
        <style dangerouslySetInnerHTML={{ __html: themeCss(theme) }} />
      </head>
      <body><LangProvider lang={lang} nonce={nonce}>{children}</LangProvider></body>
    </html>
  );
}
