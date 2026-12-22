import Link from 'next/link';
import { money, type Lang } from '@/lib/i18n';

/**
 * «نادي ARZEN» band right after the hero (ADR-044). Every benefit shown comes from the loyalty and referral
 * settings in the system; while the owner has not set a value, the step says how it works without a number and
 * the band says the rewards are announced soon. Nothing here invents points, gifts or discounts.
 */
export function LoyaltyClub({ loyalty: L, referral: R, lang, v }: { loyalty: any; referral: any; lang: Lang; v?: 'invite' | 'stamps' | 'ribbon' }) {
  const ar = lang === 'ar';
  const pts = L?.enabled && L.points_per_mad ? Number(L.points_per_mad) : null;
  const ptVal = L?.enabled && L.point_value_minor ? Number(L.point_value_minor) : null;
  const stamps = L?.enabled && L.stamp_card?.enabled ? Number(L.stamp_card.stamps_required ?? 5) : null;
  const refReward = R?.enabled && R.referrer_reward_minor ? Number(R.referrer_reward_minor) : null;
  const live = !!(pts || stamps || refReward);
  const steps = [
    { n: '01', icon: <svg viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5v9M9.2 9.8c0-1.3 1.2-2 2.8-2s2.8.7 2.8 1.9c0 2.8-5.6 1.4-5.6 4.4 0 1.2 1.2 2 2.8 2s2.8-.7 2.8-2" /></svg>,
      t: ar ? 'نقاط مع كل طلب' : 'Des points à chaque commande',
      s: pts ? (ar ? `${pts} ${pts === 1 ? 'نقطة' : 'نقاط'} على كل درهم${ptVal ? ` · النقطة كتسوى ${money(ptVal, lang)}` : ''}` : `${pts} pt / MAD${ptVal ? ` · 1 pt = ${money(ptVal, lang)}` : ''}`)
        : (ar ? 'كل درهم كتشري بيه كيتحسب ليك نقاط فحسابك' : 'Chaque dirham dépensé crédite votre compte') },
    { n: '02', icon: <svg viewBox="0 0 24 24" aria-hidden><rect x="3" y="8" width="18" height="13" rx="1.5" /><path d="M12 8v13M3 12.5h18M12 8c-2-4-6.5-4-6.5-1.2S12 8 12 8Zm0 0c2-4 6.5-4 6.5-1.2S12 8 12 8Z" /></svg>,
      t: ar ? 'بطاقة الأختام' : 'La carte à tampons',
      s: stamps ? (ar ? `${stamps} طلبات = هدية فالطلب اللي من بعد` : `${stamps} commandes = un cadeau à la suivante`)
        : (ar ? 'كل طلب كيزيد ختم، وكتكمل البطاقة كتاخذ هدية' : 'Chaque commande ajoute un tampon, la carte pleine offre un cadeau') },
    { n: '03', icon: <svg viewBox="0 0 24 24" aria-hidden><circle cx="8" cy="8" r="3.2" /><circle cx="17" cy="9.5" r="2.6" /><path d="M2.5 20c.6-3.6 2.8-5.5 5.5-5.5s4.9 1.9 5.5 5.5M13.5 15.2c1-.8 2.1-1.2 3.5-1.2 2.4 0 4 1.6 4.5 4.6" /></svg>,
      t: ar ? 'شارك صاحبك' : 'Parrainez un proche',
      s: refReward ? (ar ? `كتربح ${money(refReward, lang)} على كل صاحب كيطلب برابطك` : `${money(refReward, lang)} pour chaque proche qui commande`)
        : (ar ? 'رابط خاص بيك، وكتربحو بجوج ملي صاحبك كيطلب' : 'Votre lien personnel, et vous gagnez tous les deux') },
  ];
  const soon = !live && <em className="lc-soon">{ar ? 'المكافآت كتتعلن قريبا' : 'Récompenses annoncées bientôt'}</em>;
  const cta = <Link href="/account" className="lc-cta">{ar ? 'دخل للنادي' : 'Rejoindre le club'}<span aria-hidden>←</span></Link>;
  const need = Number(L?.stamp_card?.stamps_required ?? 5);
  if (v === 'invite') return (
    <section className="lc-x lci" aria-label={ar ? 'نادي ARZEN للولاء' : 'Club fidélité ARZEN'}>
      <div className="container"><div className="lci-sheet" data-reveal>
        <span className="lci-seal" aria-hidden><span>A</span></span>
        <span className="lc-kicker">{ar ? 'دعوة خاصة · نادي ARZEN' : 'Invitation · Club ARZEN'}{soon}</span>
        <h2>{ar ? <>كل عطر كتشريه <b>كيرجع ليك</b></> : <>Chaque parfum vous <b>rapporte</b></>}</h2>
        <ol className="lci-steps">{steps.map((s) => <li key={s.n}><span className="lci-n latin">{s.n}</span><strong>{s.t}</strong><small>{s.s}</small></li>)}</ol>
        {cta}
      </div></div>
    </section>);
  if (v === 'stamps') return (
    <section className="lc-x lcs" aria-label={ar ? 'نادي ARZEN للولاء' : 'Club fidélité ARZEN'}>
      <div className="container lcs-in" data-reveal>
        <div className="lcs-copy">
          <span className="lc-kicker">{ar ? 'نادي ARZEN' : 'Club ARZEN'}{soon}</span>
          <h2>{ar ? <>جمع الأختام، <b>والهدية علينا</b></> : <>Collectionnez, <b>on vous gâte</b></>}</h2>
          <ul className="lcs-mini">{steps.map((s) => <li key={s.n}><span className="lc-ic">{s.icon}</span><span><strong>{s.t}</strong><small>{s.s}</small></span></li>)}</ul>
          {cta}
        </div>
        <div className="lcs-card" aria-hidden>
          <div className="lcs-top"><span className="latin">ARZEN</span><small>{ar ? 'بطاقة الأختام' : 'Carte à tampons'}</small></div>
          <div className="lcs-grid">{Array.from({ length: need + 1 }, (_, i) => <span key={i} className={i < 2 ? 'on' : i === need ? 'gift' : ''}>{i === need ? <svg viewBox="0 0 24 24"><rect x="3" y="8" width="18" height="13" rx="1.5" /><path d="M12 8v13M3 12.5h18M12 8c-2-4-6.5-4-6.5-1.2S12 8 12 8Zm0 0c2-4 6.5-4 6.5-1.2S12 8 12 8Z" /></svg> : i < 2 ? 'A' : <b className="latin">{i + 1}</b>}</span>)}</div>
          <small className="lcs-foot">{ar ? 'كل طلب = ختم' : '1 commande = 1 tampon'}</small>
        </div>
      </div>
    </section>);
  if (v === 'ribbon') return (
    <section className="lc-x lcr" aria-label={ar ? 'نادي ARZEN للولاء' : 'Club fidélité ARZEN'}>
      <div className="lcr-band" data-reveal><div className="container lcr-in">
        <div className="lcr-title"><span className="lcr-k">{ar ? 'نادي ARZEN' : 'Club ARZEN'}</span><h2>{ar ? 'كل عطر كتشريه كيرجع ليك' : 'Chaque parfum vous rapporte'}</h2>{soon}</div>
        <ul className="lcr-steps">{steps.map((s) => <li key={s.n}><span className="lcr-ic">{s.icon}</span><span><strong>{s.t}</strong><small>{s.s}</small></span></li>)}</ul>
        {cta}
      </div></div>
    </section>);
  return (
    <section className="lc" aria-label={ar ? 'نادي ARZEN للولاء' : 'Club fidélité ARZEN'}>
      <div className="container lc-in" data-reveal>
        <div className="lc-card" aria-hidden>
          <span className="lc-card-shine" />
          <span className="lc-card-chip" />
          <span className="lc-card-word">ARZEN</span>
          <span className="lc-card-sub">{ar ? 'نادي الولاء' : 'Club fidélité'}</span>
          <span className="lc-card-no latin">•••• •••• ARZN</span>
        </div>
        <div className="lc-copy">
          <span className="lc-kicker">{ar ? 'برنامج الولاء والإحالة' : 'Fidélité & parrainage'}{!live && <em className="lc-soon">{ar ? 'المكافآت كتتعلن قريبا' : 'Récompenses annoncées bientôt'}</em>}</span>
          <h2>{ar ? <>كل عطر كتشريه <b>كيرجع ليك</b></> : <>Chaque parfum vous <b>rapporte</b></>}</h2>
          <ol className="lc-steps">
            {steps.map((s) => <li key={s.n}><span className="lc-ic">{s.icon}</span><span><strong>{s.t}</strong><small>{s.s}</small></span></li>)}
          </ol>
          <Link href="/account" className="lc-cta">{ar ? 'دخل للنادي' : 'Rejoindre le club'}<span aria-hidden>←</span></Link>
        </div>
      </div>
    </section>
  );
}
