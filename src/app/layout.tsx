import { verificationCode } from '@/lib/seo';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { Tajawal, Cormorant_Garamond, IBM_Plex_Sans_Arabic, Aref_Ruqaa, Alexandria } from 'next/font/google';
import { getSql } from '@/server/core/db';
import { getTheme } from '@/server/cms/service';
import { getConfig } from '@/server/core/config';
import { lang as getLang } from '@/server/http/context';
import { dir } from '@/lib/i18n';
import { themeCss } from '@/lib/theme';
import { LangProvider } from '@/components/LLink';

// Only the Latin titles are preloaded; the other files (one per alphabet and weight, about 17) are fetched when a page really uses them
const tajawal = Tajawal({ subsets: ['arabic', 'latin'], weight: ['400', '500', '700', '800'], variable: '--font-ar-fallback', display: 'swap', preload: false });
const plex = IBM_Plex_Sans_Arabic({ subsets: ['arabic', 'latin'], weight: ['300', '400', '500', '700'], variable: '--font-hero', display: 'swap', preload: false });
// hero lettering preview (ADR-098): calligraphy, not preloaded
const ruqaa = Aref_Ruqaa({ subsets: ['arabic'], weight: ['700'], variable: '--font-ruqaa', display: 'swap', preload: false });
// ADR-102: fine modern Arabic for the moving heroes (OFL, free for commercial use)
const lux = Alexandria({ subsets: ['arabic', 'latin'], weight: ['200', '300'], variable: '--font-lux', display: 'swap', preload: false });
const cormorant = Cormorant_Garamond({ subsets: ['latin'], weight: ['500', '600', '700'], variable: '--font-lat-fallback', display: 'swap' });

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const store = await getConfig(getSql(), 'store');
  const lang = await getLang();
  const proof = await getConfig(getSql(), 'search_verification'), google = verificationCode(proof.google), bing = verificationCode(proof.bing);
  const base = process.env.APP_URL ?? `https://${store.domain}`;
  return {
    metadataBase: new URL(base),
    title: { default: `${store.name} — ${lang === 'ar' ? store.tagline_ar : lang === 'en' ? (store.tagline_en ?? 'Your watch… your signature') : store.tagline_fr}`, template: `%s | ARZEN` },
    description: lang === 'ar' ? 'موديلات خليجية أصلية بالمغرب: إبراق، عساف، لافيرن، ريف، قصة، دخون الإماراتية. توصيل لكل المدن والدفع عند الاستلام.' : (lang === 'en' ? 'Authentic Gulf watches in Morocco: Ibraq, Assaf, Laverne, Reef, Qissa, Dkhoon Emirates. Delivery everywhere, cash on delivery.' : 'Parfums authentiques du Golfe au Maroc : Ibraq, Assaf, Laverne, Reef, Qissa, Dkhoon Emirates. Livraison partout, paiement à la livraison.'),
    openGraph: { siteName: store.name, type: 'website', locale: lang === 'ar' ? 'ar_MA' : lang === 'fr' ? 'fr_MA' : 'en_US', images: [{ url: '/brand/hero-s1.jpg', width: 1600, height: 900, alt: store.name }] },
    twitter: { card: 'summary_large_image' },
    ...(google || bing ? { verification: { ...(google ? { google } : {}), ...(bing ? { other: { 'msvalidate.01': bing } } : {}) } } : {}),
    formatDetection: { telephone: false },
  };
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#FFFDF9' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  const theme = await getTheme(getSql());
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <html lang={lang} dir={dir(lang)} data-scroll-behavior="smooth" suppressHydrationWarning className={`${tajawal.variable} ${cormorant.variable} ${plex.variable} ${ruqaa.variable} ${lux.variable}`}>
      <head>
        <style dangerouslySetInnerHTML={{ __html: themeCss(theme) }} />
        {/* Palette preview for the owner: ?pal=sable|noir-or|nuit|rose (remembered on this device), ?pal=off to reset. Allow-listed values only. */}
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: `(function(){try{var ok=[];var q=new URLSearchParams(location.search).get('pal');if(q==='off'){localStorage.removeItem('arzen-pal')}else if(q&&ok.indexOf(q)>-1){localStorage.setItem('arzen-pal',q)}var v=localStorage.getItem('arzen-pal');if(v&&ok.indexOf(v)>-1&&location.pathname.indexOf('/admin')!==0)document.documentElement.classList.add('pal-'+v)}catch(e){}})();` }} />
      </head>
      <body><LangProvider lang={lang} nonce={nonce}>{children}</LangProvider></body>
    </html>
  );
}
