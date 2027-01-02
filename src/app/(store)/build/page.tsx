import { metaFor } from '@/lib/titles';
import { getSql } from '@/server/core/db';
import { quizOptions } from '@/server/match/service';
import { lang as getLang } from '@/server/http/context';
import { BuilderClient } from '@/components/BuilderClient';
import { bundleOffers } from '@/server/pricing/service';
import { translateMessage } from '@/lib/server-messages';

export async function generateMetadata() { return metaFor('build'); }
export default async function BuildPage() {
  const lang = await getLang();
  const o = await quizOptions(getSql());
  const offers = await bundleOffers(getSql());
  return (
    <div className="container page stack">
      <h1 style={{ marginBottom: 0 }}>{lang === 'ar' ? 'صاوب الكوفري ديالك' : (lang === 'en' ? 'Build your set' : 'Composez votre coffret')}</h1>
      <p className="muted" style={{ marginTop: 0 }}>{lang === 'ar' ? 'ختار من 2 حتى 4 منتجات متوفرة دابا: ساعة وحقيبة، جوج ساعات، كيف بغيتي. الثمن كيتحسب مباشرة مع أي عرض خدام.' : (lang === 'en' ? 'Choose 2 to 4 products in stock: a watch and a bag, two watches, as you like. The price includes current offers.' : 'Choisissez 2 à 4 produits disponibles : une montre et un sac, deux montres, comme vous voulez. Le prix inclut les offres en cours.')}</p>
      {offers.map((x) => <div key={x.id} className="build-offer"><b>{translateMessage(x.name, lang) ?? x.name}</b><span>{x.tiers.map((t) => lang === 'ar' ? `${t.minQty} منتجات: خصم ${t.pct}%` : (lang === 'en' ? `${t.minQty} products: −${t.pct}%` : `${t.minQty} produits : −${t.pct}%`)).join(' · ')}</span><small>{lang === 'ar' ? 'التخفيض كيتحسب أوتوماتيكيًا فالسلة' : (lang === 'en' ? 'Discount applied automatically in the cart' : 'Remise appliquée automatiquement au panier')}</small></div>)}
      <BuilderClient lang={lang} occasions={o.occasions} />
    </div>
  );
}
