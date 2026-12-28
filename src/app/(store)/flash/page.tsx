import { metaFor } from '@/lib/titles';
import type { Metadata } from 'next';
import { getSql } from '@/server/core/db';
import * as flash from '@/server/flash/service';
import { lang as getLang } from '@/server/http/context';
import { t } from '@/lib/i18n';
import { FlashCard } from '@/components/FlashCard';
import { FlashExtras } from '@/components/FlashExtras';
import { DayPerfume } from '@/components/DayPerfume';
import { perfumeOfTheDay } from '@/server/catalog/service';
import { dayOffer } from '@/server/catalog/day';
import { signInReady } from '@/server/customers/service';

export async function generateMetadata() { return metaFor('flash'); }
export default async function FlashPage() {
  const lang = await getLang();
  const d = t(lang);
  const data = await flash.publicToday(getSql(), lang);
  const live = data.today?.status === 'live' ? data.today : null;
  const pick = live?.status === 'live' ? await perfumeOfTheDay(getSql(), undefined, live?.slug) : await dayOffer(getSql());
  const canSubscribe = await signInReady(getSql());
  const showFlash = !!(data.today || data.tomorrow || !pick);
  return (
    <>
    <DayPerfume p={pick} flash={live} lang={lang} page />
    {/* the flash block only when there is an offer to show: without one it repeated the title above an empty card */}
    {showFlash && <div className="container page" style={{ maxWidth: 720 }}>
      {pick && !live ? <h2>ARZEN FLASH</h2> : <h1>{d.flash}</h1>}
      <p className="muted">{lang === 'ar' ? 'عرض واحد كل يوم بكمية محدودة وسعر حقيقي. الوقت والكمية يحسبان على الخادم.' : (lang === 'en' ? 'One offer a day, limited quantity, real price. Time and stock are calculated on our server.' : 'Une offre par jour, quantité limitée, prix réel. Le temps et le stock sont calculés côté serveur.')}</p>
      <FlashCard data={data} lang={lang} />
      <FlashExtras lang={lang} tomorrow={data.tomorrow} canSubscribe={canSubscribe} />
    </div>}
    </>
  );
}
