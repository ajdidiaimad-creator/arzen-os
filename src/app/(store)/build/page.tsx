import { getSql } from '@/server/core/db';
import { quizOptions } from '@/server/match/service';
import { lang as getLang } from '@/server/http/context';
import { BuilderClient } from '@/components/BuilderClient';

export const metadata = { title: 'صمّم مجموعتك — ARZEN', alternates: { canonical: '/build' } };
export default async function BuildPage() {
  const lang = await getLang();
  const o = await quizOptions(getSql());
  return (
    <div className="container page stack">
      <h1 style={{ marginBottom: 0 }}>{lang === 'ar' ? 'صمّم مجموعتك' : 'Composez votre coffret'}</h1>
      <p className="muted" style={{ marginTop: 0 }}>{lang === 'ar' ? 'اختر من 2 إلى 4 عطور متوفرة الآن، بالحجم الذي يناسبك. السعر يُحسب مباشرة مع أي عرض فعّال.' : 'Choisissez 2 à 4 parfums disponibles, au format qui vous convient. Le prix inclut les offres en cours.'}</p>
      <BuilderClient lang={lang} occasions={o.occasions} />
    </div>
  );
}
