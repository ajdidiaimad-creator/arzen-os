import Link from 'next/link';
import type { Lang } from '@/lib/i18n';

type B = { slug: string; name: string; url: string };
/**
 * Loyalty band concepts built on the real perfume cutouts and movement (owner picks one): journey | gift | orbit.
 * Copy is the same honest text as the club band: how it works, no invented figures; the «قريبا» pill stays until
 * the owner sets the rewards in the settings.
 */
export function LoyaltyStage({ v, bottles, live, need, lang }: { v: 'journey' | 'gift' | 'orbit'; bottles: B[]; live: boolean; need: number; lang: Lang }) {
  const ar = lang === 'ar';
  const soon = !live && <em className="ls-soon">{ar ? 'المكافآت كتتعلن قريبا' : 'Récompenses annoncées bientôt'}</em>;
  const cta = <Link href="/account" className="ls-cta">{ar ? 'دخل للنادي' : 'Rejoindre le club'}<span aria-hidden>←</span></Link>;
  const ways = ar ? ['نقاط مع كل طلب', 'بطاقة الأختام', 'شارك صاحبك'] : ['Des points à chaque commande', 'La carte à tampons', 'Parrainez un proche'];
  const head = (h: React.ReactNode) => <div className="ls-copy">
    <span className="ls-k">{ar ? 'نادي ARZEN · الولاء والإحالة' : 'Club ARZEN'}{soon}</span>
    <h2>{h}</h2>
    <p className="ls-ways">{ways.map((w, i) => <span key={w}>{i > 0 && <i aria-hidden>✦</i>}{w}</span>)}</p>
    {cta}
  </div>;
  const gift = <svg className="ls-giftsvg" viewBox="0 0 120 110" aria-hidden><defs><linearGradient id="lsg" x1="0" x2="1"><stop offset="0" stopColor="#8C6A3A" /><stop offset=".4" stopColor="#F3E4BE" /><stop offset=".7" stopColor="#C3A16A" /><stop offset="1" stopColor="#7A5A2E" /></linearGradient></defs>
    <rect x="12" y="44" width="96" height="62" rx="5" fill="#121110" /><rect x="6" y="30" width="108" height="18" rx="4" fill="#1d1b18" />
    <rect x="53" y="30" width="14" height="76" fill="url(#lsg)" /><rect x="6" y="36" width="108" height="6" fill="url(#lsg)" opacity=".0" />
    <path d="M60 30c-10-22-34-20-30-6 3 9 22 6 30 6Zm0 0c10-22 34-20 30-6-3 9-22 6-30 6Z" fill="none" stroke="url(#lsg)" strokeWidth="5" strokeLinejoin="round" /></svg>;

  if (v === 'journey') {
    const stops = bottles.slice(0, need);
    return <section className="ls ls-journey" aria-label={ar ? 'نادي ARZEN' : 'Club ARZEN'}><div className="container">
      {head(ar ? <>كل طلب <b>خطوة</b> نحو هديتك</> : <>Chaque commande vous <b>rapproche</b> d’un cadeau</>)}
      <ol className="lsj-track" style={{ ['--n' as string]: stops.length + 1 }} aria-hidden>
        <span className="lsj-line"><span className="lsj-fill" /></span>
        {stops.map((b, i) => <li key={b.slug} style={{ ['--i' as string]: i }}><img src={b.url} alt="" loading="lazy" draggable={false} /><span className="lsj-dot latin">{i + 1}</span><small>{ar ? `الطلب ${i + 1}` : `Commande ${i + 1}`}</small></li>)}
        <li className="lsj-gift" style={{ ['--i' as string]: stops.length }}>{gift}<span className="lsj-dot">✦</span><small>{ar ? 'الهدية' : 'Cadeau'}</small></li>
      </ol>
    </div></section>;
  }
  if (v === 'gift') {
    const [a, b2, c] = bottles;
    return <section className="ls ls-gift" aria-label={ar ? 'نادي ARZEN' : 'Club ARZEN'}><div className="container lsg-in">
      {head(ar ? <>عطرك الجاي <b>ممكن يكون هدية</b></> : <>Votre prochain parfum <b>peut être offert</b></>)}
      <div className="lsg-stage" aria-hidden>
        <span className="lsg-glow" />
        {[...Array(9)].map((_, i) => <span key={i} className="lsg-spark" style={{ ['--i' as string]: i }} />)}
        {b2 && <img className="lsg-side l" src={b2.url} alt="" loading="lazy" />}
        {c && <img className="lsg-side r" src={c.url} alt="" loading="lazy" />}
        {a && <img className="lsg-hero" src={a.url} alt="" loading="lazy" />}
        <span className="lsg-box">{gift}</span>
      </div>
    </div></section>;
  }
  const ring = bottles.slice(0, 7);
  return <section className="ls ls-orbit" aria-label={ar ? 'نادي ARZEN' : 'Club ARZEN'}><div className="container lso-in">
    {head(ar ? <>كل عطر فالدار <b>كيدور حولك</b></> : <>Toute la maison <b>tourne autour de vous</b></>)}
    <div className="lso-stage" aria-hidden>
      <span className="lso-ell" />
      <span className="lso-medal"><b className="latin">ARZEN</b><small>{ar ? 'النادي' : 'CLUB'}</small></span>
      <div className="lso-spin">{ring.map((b, i) => <span key={b.slug} className="lso-sat" style={{ ['--k' as string]: i, ['--m' as string]: ring.length }}><img src={b.url} alt="" loading="lazy" draggable={false} /></span>)}</div>
    </div>
  </div></section>;
}
