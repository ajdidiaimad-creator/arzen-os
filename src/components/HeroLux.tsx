import Link from 'next/link';
import type { Lang } from '@/lib/i18n';

type House = { slug: string; nameAr: string; nameLatin: string; logo: string | null; count: number };
/**
 * Whole new hero concepts, no perfumes, the ARZEN logo as the hero itself (owner reviews: crown | houses | deco).
 * Figures are real: perfume and house counts come from the catalogue.
 */
export function HeroLux({ v, houses, total, freeOverMad, lang }: { v: 'crown' | 'houses' | 'deco'; houses: House[]; total: number; freeOverMad: number | null; lang: Lang }) {
  const ar = lang === 'ar';
  const ctas = <div className="hx-ctas">
    <Link href="/shop" className="hx-btn">{ar ? 'اكتشف المجموعة' : 'Découvrir la collection'}<span aria-hidden>←</span></Link>
    <Link href="/match" className="hx-btn2">{ar ? 'لقا عطرك ف60 ثانية' : 'Votre parfum en 60 s'}</Link>
  </div>;
  const facts = <ul className="hx-facts">
    <li><b className="latin">{total}+</b>{ar ? 'عطر أصلي' : 'parfums originaux'}</li>
    <li><b className="latin">{houses.length}</b>{ar ? 'دور خليجية' : 'maisons du Golfe'}</li>
    <li><b>{ar ? 'الدفع' : 'Paiement'}</b>{ar ? 'عند الاستلام' : 'à la livraison'}</li>
    {freeOverMad != null && <li><b className="latin">{freeOverMad}</b>{ar ? 'درهم وفوق: توصيل مجاني' : 'MAD : livraison offerte'}</li>}
  </ul>;
  const dust = <span className="hx-dust" aria-hidden>{Array.from({ length: 14 }, (_, k) => <i key={k} style={{ ['--k' as string]: k }} />)}</span>;

  if (v === 'houses') return (
    <section className="hx hx-houses">{dust}<div className="container">
      <span className="hx-logo hx-logo-sm" role="img" aria-label="ARZEN Parfums" />
      <h1>{ar ? <>{houses.length} دور خليجية،<br /><em>عنوان واحد فالمغرب.</em></> : <>{houses.length} maisons du Golfe,<br /><em>une seule adresse au Maroc.</em></>}</h1>
      <p className="hx-sub">{ar ? 'كنجيبو ليك العطور الأصلية من الدور اللي كتعرف، بلا وسيط.' : 'Les parfums originaux des grandes maisons, sans intermédiaire.'}</p>
      <div className="hx-house-row">{houses.map((h) => <Link key={h.slug} href={`/brand/${h.slug}`} className="hx-house" aria-label={ar ? h.nameAr : h.nameLatin}>
        {h.logo ? <img src={h.logo} alt="" loading="eager" /> : <b>{ar ? h.nameAr : h.nameLatin}</b>}<small>{ar ? `${h.count} عطر` : `${h.count} parfums`}</small></Link>)}</div>
      {ctas}
    </div></section>);

  if (v === 'deco') return (
    <section className="hx hx-deco">{dust}<div className="container"><div className="hx-frame">
      {[0, 1, 2, 3].map((k) => <svg key={k} className={`hx-corner c${k}`} viewBox="0 0 80 80" aria-hidden><path d="M2 78V30C2 14 14 2 30 2h48" /><path d="M10 78V34c0-13 11-24 24-24h44" /><circle cx="18" cy="18" r="3" /><path d="M30 2c0 10 4 16 10 20M2 30c10 0 16 4 20 10" /></svg>)}
      <span className="hx-kick">{ar ? '✦ دار العطور الخليجية ✦' : '✦ Maison de parfums du Golfe ✦'}</span>
      <span className="hx-logo" role="img" aria-label="ARZEN Parfums" />
      <h1>{ar ? 'عطرك هو توقيعك.' : 'Votre parfum, votre signature.'}</h1>
      <p className="hx-sub">{ar ? 'اختيارات أصلية من أرقى دور الخليج، كتوصلك لباب الدار.' : 'Les plus belles maisons du Golfe, livrées chez vous.'}</p>
      {ctas}
    </div>{facts}</div></section>);

  return (
    <section className="hx hx-crown">{dust}<span className="hx-spot" aria-hidden /><div className="container">
      <span className="hx-kick">{ar ? 'دار العطور الخليجية فالمغرب' : 'La maison des parfums du Golfe au Maroc'}</span>
      <span className="hx-logo hx-logo-xl" role="img" aria-label="ARZEN Parfums"><i className="hx-glint" /></span>
      <h1>{ar ? <>الفخامة ماشي ريحة… <em>هي حضور.</em></> : <>Le luxe n’est pas une odeur… <em>c’est une présence.</em></>}</h1>
      {ctas}
      {facts}
    </div></section>);
}
