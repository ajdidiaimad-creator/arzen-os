'use client';
import { useState } from 'react';
import Link from 'next/link';
import { OtpLogin } from '@/components/AccountClient';
import { money, type Lang } from '@/lib/i18n';

export type ClubMe = { name: string | null; points: number | null; stamps: number; required: number; stampsOn: boolean; refLink: string } | null;
type Cfg = { live: boolean; pointsPerMad: number | null; pointValueMinor: number | null; stampsOn: boolean; required: number; stampMinMinor: number | null; refOn: boolean; refRewardMinor: number | null };

/**
 * Practical loyalty band concepts (owner picks one): join | member | calc.
 * Everything uses the real system: phone sign-in (OTP), the visitor's own points, stamps and referral link, and the
 * loyalty settings for the calculator. No figure is shown until the owner sets it.
 */
export function LoyaltyPractical({ v, cfg, me, lang, devVisible }: { v: 'join' | 'member' | 'calc'; cfg: Cfg; me: ClubMe; lang: Lang; devVisible: boolean }) {
  const ar = lang === 'ar';
  const soon = !cfg.live && <em className="lp-soon">{ar ? 'المكافآت كتتعلن قريبا' : 'Récompenses annoncées bientôt'}</em>;
  const k = <span className="lp-k">{ar ? 'نادي ARZEN · الولاء والإحالة' : 'Club ARZEN'}{soon}</span>;
  const perks = [
    ar ? (cfg.pointsPerMad ? `${cfg.pointsPerMad} نقطة على كل درهم` : 'نقاط على كل طلب') : (cfg.pointsPerMad ? `${cfg.pointsPerMad} pt / MAD` : 'Des points à chaque commande'),
    ar ? (cfg.stampsOn ? `هدية بعد ${cfg.required} طلبات` : 'بطاقة أختام وهدية') : (cfg.stampsOn ? `Cadeau après ${cfg.required} commandes` : 'Carte à tampons'),
    ar ? (cfg.refRewardMinor ? `${money(cfg.refRewardMinor, lang)} على كل صاحب` : 'رابط إحالة خاص بيك') : (cfg.refRewardMinor ? `${money(cfg.refRewardMinor, lang)} par parrainage` : 'Votre lien de parrainage'),
  ];

  if (v === 'join') return (
    <section className="lp lp-join"><div className="container lp-row">
      <div>{k}<h2>{ar ? 'دخل للنادي برقم تيليفونك، فثواني' : 'Rejoignez le club avec votre numéro'}</h2>
        <ul className="lp-perks">{perks.map((p) => <li key={p}>{p}</li>)}</ul>
        <p className="lp-note">{ar ? 'بلا كلمة سر: كنصيفطو ليك رمز، وكتولي عضو.' : 'Sans mot de passe : un code et c’est fait.'}</p></div>
      <div className="lp-box">{me ? <div className="lp-in"><b>{ar ? `مرحبا${me.name ? ` ${me.name}` : ''}، راك فالنادي` : 'Vous êtes membre'}</b><Link href="/account" className="lp-btn">{ar ? 'شوف حسابك' : 'Mon compte'}</Link></div> : <OtpLogin lang={lang} devVisible={devVisible} />}</div>
    </div></section>);

  if (v === 'member') return (
    <section className="lp lp-member"><div className="container">
      <div className="lp-head">{k}<h2>{me ? (ar ? `حسابك فالنادي${me.name ? ` · ${me.name}` : ''}` : 'Votre compte club') : (ar ? 'هادا هو حسابك فالنادي' : 'Votre espace club')}</h2></div>
      <div className="lp-tiles">
        <div className="lp-tile"><small>{ar ? 'نقاطك' : 'Vos points'}</small><b className="latin">{me && me.points != null ? me.points : '—'}</b><span>{cfg.pointsPerMad ? (ar ? `كل درهم = ${cfg.pointsPerMad} نقطة` : `1 MAD = ${cfg.pointsPerMad} pt`) : (ar ? 'كتبان هنا ملي تتفعّل النقاط' : 'Affichés dès l’activation')}</span></div>
        <div className="lp-tile"><small>{ar ? 'بطاقة الأختام' : 'Carte à tampons'}</small>
          <span className="lp-dots" aria-label={me ? `${me.stamps}/${me.required}` : undefined}>{Array.from({ length: me?.required ?? cfg.required }, (_, i) => <i key={i} className={me && i < me.stamps ? 'on' : ''} />)}</span>
          <span>{me ? (ar ? `${me.stamps} من ${me.required}` : `${me.stamps} / ${me.required}`) : (ar ? 'كل طلب كيزيد ختم' : '1 commande = 1 tampon')}</span></div>
        <div className="lp-tile lp-ref"><small>{ar ? 'رابط الإحالة ديالك' : 'Votre lien'}</small>
          {me ? <RefLink link={me.refLink} lang={lang} /> : <b className="lp-muted">{ar ? 'كيتصاوب ملي تدخل' : 'Créé à l’inscription'}</b>}
          <span>{cfg.refRewardMinor ? (ar ? `${money(cfg.refRewardMinor, lang)} على كل صاحب كيطلب` : `${money(cfg.refRewardMinor, lang)} par commande parrainée`) : (ar ? 'صيفطو لصحابك فواتساب' : 'Partagez-le sur WhatsApp')}</span></div>
      </div>
      {!me && <div className="lp-cta-row"><Link href="/account" className="lp-btn">{ar ? 'دخل برقمك باش تشوف حسابك' : 'Se connecter avec son numéro'}</Link></div>}
    </div></section>);

  return <Calc cfg={cfg} lang={lang} k={k} />;
}

function RefLink({ link, lang }: { link: string; lang: Lang }) {
  const [ok, setOk] = useState(false);
  const ar = lang === 'ar';
  return <span className="lp-link"><code dir="ltr">{link.replace(/^https?:\/\//, '')}</code>
    <button type="button" onClick={() => { navigator.clipboard?.writeText(link); setOk(true); setTimeout(() => setOk(false), 1600); }}>{ok ? (ar ? 'تنسخ ✓' : 'Copié ✓') : (ar ? 'نسخ' : 'Copier')}</button>
    <a href={`https://wa.me/?text=${encodeURIComponent(link)}`} target="_blank" rel="noopener">WhatsApp</a></span>;
}

function Calc({ cfg, lang, k }: { cfg: Cfg; lang: Lang; k: React.ReactNode }) {
  const ar = lang === 'ar';
  const [mad, setMad] = useState(600);
  const pts = cfg.pointsPerMad ? Math.floor(mad * cfg.pointsPerMad) : null;
  const worth = pts != null && cfg.pointValueMinor ? pts * cfg.pointValueMinor : null;
  const stamp = cfg.stampsOn ? (cfg.stampMinMinor == null || mad * 100 >= cfg.stampMinMinor) : null;
  return (
    <section className="lp lp-calc"><div className="container lp-row">
      <div>{k}<h2>{ar ? 'شحال كيرجع ليك من طلبك؟' : 'Combien vous rapporte votre commande ?'}</h2>
        <label className="lp-amt"><span>{ar ? 'ثمن الطلب' : 'Montant'}</span><input type="range" min={100} max={3000} step={50} value={mad} onChange={(e) => setMad(Number(e.target.value))} /><b className="latin">{money(mad * 100, lang)}</b></label>
        <div className="lp-chips">{[300, 600, 900, 1500].map((x) => <button key={x} type="button" className={x === mad ? 'on' : ''} onClick={() => setMad(x)}>{money(x * 100, lang)}</button>)}</div></div>
      <div className="lp-res">
        <div><small>{ar ? 'النقاط' : 'Points'}</small><b className="latin">{pts ?? '—'}</b><span>{worth != null ? (ar ? `كتسوى ${money(worth, lang)}` : `soit ${money(worth, lang)}`) : ''}</span></div>
        <div><small>{ar ? 'ختم فالبطاقة' : 'Tampon'}</small><b>{stamp == null ? '—' : stamp ? '✓' : '✕'}</b><span>{cfg.stampsOn ? (ar ? `هدية بعد ${cfg.required} أختام` : `Cadeau après ${cfg.required}`) : ''}</span></div>
        {!cfg.live && <p className="lp-wait">{ar ? 'الحاسبة كتخدم بالأرقام الحقيقية ملي تتحدد المكافآت فالإعدادات. دابا ما كنعرضو حتى رقم مخترع.' : 'Le calcul s’active dès que les récompenses sont fixées.'}</p>}
      </div>
    </div></section>);
}
