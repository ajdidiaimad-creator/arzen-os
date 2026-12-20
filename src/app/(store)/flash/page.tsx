import type { Metadata } from 'next';
import { getSql } from '@/server/core/db';
import * as flash from '@/server/flash/service';
import { lang as getLang } from '@/server/http/context';
import { t } from '@/lib/i18n';
import { FlashCard } from '@/components/FlashCard';
import { FlashExtras } from '@/components/FlashExtras';

export const metadata: Metadata = { title: 'ARZEN FLASH — عرض اليوم' };
export default async function FlashPage() {
  const lang = await getLang();
  const d = t(lang);
  const data = await flash.publicToday(getSql(), lang);
  return (
    <div className="container page" style={{ maxWidth: 720 }}>
      <h1>{d.flash}</h1>
      <p className="muted">{lang === 'ar' ? 'عرض واحد كل يوم بكمية محدودة وسعر حقيقي. الوقت والكمية يحسبان على الخادم.' : 'Une offre par jour, quantité limitée, prix réel. Le temps et le stock sont calculés côté serveur.'}</p>
      <FlashCard data={data} lang={lang} />
      <FlashExtras lang={lang} tomorrow={data.tomorrow} />
    </div>
  );
}
