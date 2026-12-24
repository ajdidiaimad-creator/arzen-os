import Link from '@/components/LLink';
import { money, type Lang } from '@/lib/i18n';

/**
 * «كيفاش تربح هديتك» (ADR-044): three big steps right after the hero — sign up with your number, order,
 * get your gift — so a visitor sees at once how to earn the reward. The reward line comes from the loyalty and
 * referral settings; until the owner sets the rule it says the gift is announced soon. No invented reward.
 */
export function LoyaltyClub({ loyalty: L, referral: R, lang }: { loyalty: any; referral: any; lang: Lang }) {
  const ar = lang === 'ar';
  const stamps = L?.enabled && L.stamp_card?.enabled ? Number(L.stamp_card.stamps_required ?? 5) : null;
  const giftMl = stamps && L.stamp_card?.gift_decant_ml ? Number(L.stamp_card.gift_decant_ml) : null;
  const pts = L?.enabled && L.points_per_mad ? Number(L.points_per_mad) : null;
  const redeem = pts && L.min_redeem_points && L.point_value_minor ? { p: Number(L.min_redeem_points), v: Math.round(Number(L.min_redeem_points) * Number(L.point_value_minor)) } : null;
  const nth = L?.nth_order?.enabled && L.nth_order.bps ? { n: Number(L.nth_order.order_number), pct: Number(L.nth_order.bps) / 100 } : null;
  const ref = R?.enabled && R.referrer_reward_minor ? Number(R.referrer_reward_minor) : null;
  const friend = R?.enabled && R.friend_discount?.amount_minor ? Number(R.friend_discount.amount_minor) : null;
  const ord = (k: number) => (ar ? ['', 'الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس'][k] ?? `رقم ${k}` : (lang === 'en' ? `no. ${k}` : `n°${k}`));
  // each line comes from the rewards set in the admin panel; nothing shows until it is set
  const order = [stamps && (ar ? 'ختم' : (lang === 'en' ? '1 stamp' : '1 tampon')), pts && (ar ? `${pts === 1 ? 'نقطة' : `${pts} نقاط`} على كل درهم` : (lang === 'en' ? `${pts} pt / MAD` : `${pts} pt / MAD`))].filter(Boolean).join(ar ? ' + ' : ' + ');
  const gifts = [
    stamps && (ar ? `${stamps} أختام = ${giftMl ? `تقسيمة ${giftMl} ملي` : 'هدية'} مجانا` : (lang === 'en' ? `${stamps} stamps = ${giftMl ? `${giftMl} ml free` : 'a gift'}` : `${stamps} tampons = ${giftMl ? `${giftMl} ml offerts` : 'un cadeau'}`)),
    redeem && (ar ? `${redeem.p} نقطة = ${money(redeem.v, lang)}` : (lang === 'en' ? `${redeem.p} pts = ${money(redeem.v, lang)}` : `${redeem.p} pts = ${money(redeem.v, lang)}`)),
    nth && (ar ? `طلبك ${ord(nth.n)} −${nth.pct}%` : (lang === 'en' ? `−${nth.pct}% on your ${ord(nth.n)} order` : `−${nth.pct}% sur la commande ${ord(nth.n)}`)),
  ].filter(Boolean) as string[];
  const steps = [
    { t: ar ? 'سجّل برقمك' : (lang === 'en' ? 'Sign up' : 'Inscrivez-vous'), s: ar ? 'رقم التيليفون كافي' : (lang === 'en' ? 'Your phone number is enough' : 'Votre numéro suffit'),
      i: <svg viewBox="0 0 48 48" aria-hidden><rect x="14" y="4" width="20" height="40" rx="4" /><path d="M21 9h6M22 38h4" /><path d="m19 24 4 4 7-8" /></svg> },
    { t: ar ? 'طلب عطورك' : (lang === 'en' ? 'Order' : 'Commandez'), s: order ? (ar ? `كل طلب = ${order}` : (lang === 'en' ? `Every order = ${order}` : `Chaque commande = ${order}`)) : null,
      i: <svg viewBox="0 0 48 48" aria-hidden><path d="M9 15h30l-2.5 27h-25Z" /><path d="M17 19v-6a7 7 0 0 1 14 0v6" /></svg> },
    { t: ar ? 'خوذ هديتك' : (lang === 'en' ? 'Get your gift' : 'Recevez votre cadeau'), s: null, lines: gifts, gift: true,
      i: <svg viewBox="0 0 48 48" aria-hidden><rect x="7" y="18" width="34" height="9" rx="2" /><path d="M10 27v15h28V27M24 18v24M24 18c-3-8-12-9-12-3 0 4 12 3 12 3Zm0 0c3-8 12-9 12-3 0 4-12 3-12 3Z" /></svg> },
  ];
  return (
    <section className="lw" aria-label={ar ? 'كيفاش تربح هديتك' : (lang === 'en' ? 'How to earn your gift' : 'Comment gagner votre cadeau')}>
      <div className="container">
        <h2 className="lw-h">{ar ? <>كيفاش تربح <b>هديتك</b></> : lang === 'en' ? <>How to earn your <b>gift</b></> : <>Comment gagner votre <b>cadeau</b></>}</h2>
        <ol className="lw-steps">
          {steps.map((s, k) => <li key={k} className={s.gift ? 'lw-gift' : ''}>
            <span className="lw-n latin">{k + 1}</span>
            <span className="lw-ic">{s.i}</span>
            <strong>{s.t}</strong>
            {s.lines ? (s.lines.length ? <ul className="lw-gifts">{s.lines.map((g) => <li key={g}>{g}</li>)}</ul> : <small className="lw-soon">{ar ? 'الهدية كتتعلن قريبا' : (lang === 'en' ? 'Gift announced soon' : 'Cadeau annoncé bientôt')}</small>) : s.s ? <small>{s.s}</small> : null}
          </li>)}
        </ol>
        {(ref || friend) && <p className="lw-ref"><b>{ar ? 'شارك رابطك:' : (lang === 'en' ? 'Refer:' : 'Parrainez :')}</b> {ar ? [ref && `${money(ref, lang)} ليك`, friend && `${money(friend, lang)} لصاحبك`].filter(Boolean).join(' و') : lang === 'en' ? [ref && `${money(ref, lang)} for you`, friend && `${money(friend, lang)} for your friend`].filter(Boolean).join(' and ') : [ref && `${money(ref, lang)} pour vous`, friend && `${money(friend, lang)} pour votre proche`].filter(Boolean).join(' et ')}</p>}
        <div className="lw-go"><Link href="/account" className="lw-cta">{ar ? 'بدا دابا' : (lang === 'en' ? 'Start' : 'Commencer')}<span aria-hidden>←</span></Link></div>
      </div>
    </section>
  );
}
