import { metaFor } from '@/lib/titles';
import { getSql } from '@/server/core/db';
import { quizOptions } from '@/server/match/service';
import { lang as getLang } from '@/server/http/context';
import { BuilderClient } from '@/components/BuilderClient';
import { availableFormats } from '@/server/storefront/builder';
import { bundleOffers } from '@/server/pricing/service';
import { translateMessage } from '@/lib/server-messages';

export async function generateMetadata() { return metaFor('build'); }
export default async function BuildPage() {
  const lang = await getLang();
  const o = await quizOptions(getSql());
  const formats = await availableFormats(getSql());
  const offers = await bundleOffers(getSql());
  return (
    <div className="container page stack">
      <h1 style={{ marginBottom: 0 }}>{lang === 'ar' ? 'صمّم مجموعتك' : (lang === 'en' ? 'Build your set' : 'Composez votre coffret')}</h1>
      <p className="muted" style={{ marginTop: 0 }}>{lang === 'ar' ? 'اختر من 2 إلى 4 موديلات متوفرة الآن، بالحجم الذي يناسبك. السعر يُحسب مباشرة مع أي عرض فعّال.' : (lang === 'en' ? 'Choose 2 to 4 available watches in the size you like. The price includes current offers.' : 'Choisissez 2 à 4 modèles disponibles, au format qui vous convient. Le prix inclut les offres en cours.')}</p>
      {offers.map((x) => <div key={x.id} className="build-offer"><b>{translateMessage(x.name, lang) ?? x.name}</b><span>{x.tiers.map((t) => lang === 'ar' ? `${t.minQty} موديلات: خصم ${t.pct}%` : (lang === 'en' ? `${t.minQty} watches: −${t.pct}%` : `${t.minQty} modèles : −${t.pct}%`)).join(' · ')}</span><small>{lang === 'ar' ? 'التخفيض كيتحسب أوتوماتيكيًا فالسلة' : (lang === 'en' ? 'Discount applied automatically in the cart' : 'Remise appliquée automatiquement au panier')}</small></div>)}
      <BuilderClient lang={lang} occasions={o.occasions} formats={formats} />
    </div>
  );
}
