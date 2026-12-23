'use client';
/**
 * «شحال تكفيك؟» (ADR-085), preview with ?dec=last. The visitor taps a decant size (from the decants settings) and how many
 * sprays they use a day, and sees with icons roughly how many sprays the vial holds and how many days it lasts.
 * Every number is an estimate and says so: one spray ≈ 0.1 ml (a common atomiser figure; real sprayers vary).
 */
import { useState } from 'react';
import Link from './LLink';

const ML_PER_SPRAY = 0.1;

const Spray = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden><path d="M9 3h4v3H9zM8 6h6l1 3H7zM6 9h10v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z" fill="currentColor" opacity=".9" /><path d="M16 4h2M17.5 2.5l1-1M17.5 5.5l1 1" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
);
const Cal = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" strokeLinecap="round" /><circle cx="8.5" cy="14.5" r="1.2" fill="currentColor" /></svg>
);
const Drop = () => (<svg viewBox="0 0 12 16" width="10" height="13" aria-hidden><path d="M6 1C6 1 1 7 1 10.5a5 5 0 0 0 10 0C11 7 6 1 6 1z" fill="currentColor" /></svg>);

export function DecantLast({ sizes, tint, lang }: { sizes: number[]; tint: string; lang: 'ar' | 'fr' | 'en' }) {
  const L = (a: string, f: string, e: string) => (lang === 'ar' ? a : lang === 'fr' ? f : e);
  const list = sizes.length ? sizes : [5, 10];
  const hi = list[list.length - 1];
  const [ml, setMl] = useState(list[Math.min(1, list.length - 1)]);
  const [perDay, setPerDay] = useState(3);
  const sprays = Math.round(ml / ML_PER_SPRAY);
  const days = Math.max(1, Math.round(sprays / perDay));
  const use = days <= 14 ? L('كافية باش تجربو وتعرف واش عجبك', 'De quoi l’essayer et savoir s’il vous plaît', 'Enough to try it and know if you like it')
    : days <= 45 ? L('كافية لسفر ولا لشهر ديال الاستعمال', 'De quoi tenir un voyage ou un mois', 'Enough for a trip or a month of wear')
    : L('عطرك ديال كل نهار لمدة طويلة', 'Votre parfum de tous les jours, longtemps', 'Your everyday scent for a long while');
  const dots = Math.round(sprays / 10);
  return (
    <section className="container a-sec" aria-label={L('التقسيمات', 'Décants', 'Decants')}>
      <div className="dz dz-last">
        <div className="dl-panel">
          <div className="dl-step"><span className="dl-n">1</span>{L('اختار الحجم', 'Choisissez la taille', 'Pick a size')}</div>
          <div className="dl-sizes" role="radiogroup" aria-label={L('الحجم', 'Taille', 'Size')}>
            {list.map((s) => (
              <button key={s} type="button" role="radio" aria-checked={s === ml} className={`dl-size${s === ml ? ' on' : ''}`} onClick={() => setMl(s)}>
                <span className="dl-vial" style={{ ['--h' as any]: `${22 + (s / hi) * 40}px`, ['--tint' as any]: tint }}><i /></span>
                <b className="latin">{s}<small>ml</small></b>
              </button>
            ))}
          </div>
          <div className="dl-step"><span className="dl-n">2</span>{L('شحال من رشة كدير فالنهار؟', 'Combien de pulvérisations par jour ?', 'How many sprays a day?')}</div>
          <div className="dl-per" role="radiogroup" aria-label={L('رشات فالنهار', 'Pulvérisations par jour', 'Sprays a day')}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={n === perDay} className={`dl-pd${n === perDay ? ' on' : ''}`} onClick={() => setPerDay(n)}>
                <span className="dl-pd-ic">{Array.from({ length: n }, (_, i) => <Drop key={i} />)}</span><b className="latin">{n}</b>
              </button>
            ))}
          </div>
          <div className="dl-result" aria-live="polite">
            <div className="dl-big"><Spray /><span><b className="latin">≈ {sprays}</b>{L(' رشة', ' pulvérisations', ' sprays')}</span></div>
            <div className="dl-big"><Cal /><span><b className="latin">≈ {days}</b>{L(' يوم', days > 1 ? ' jours' : ' jour', days > 1 ? ' days' : ' day')}</span></div>
          </div>
          <div className="dl-dots" aria-hidden key={ml}>{Array.from({ length: dots }, (_, i) => <i key={i} style={{ ['--i' as any]: i }}><Drop /></i>)}</div>
          <p className="dl-use">{use}</p>
          <p className="dl-note">{L('أرقام تقريبية: الرشة ≈ ', 'Chiffres approximatifs : une pulvérisation ≈ ', 'Approximate: one spray ≈ ')}<bdi className="latin">0.1 ml</bdi>{L('، وكتختلف شوية من بخاخة لبخاخة. كل قطرة = 10 رشات.', ', cela varie selon le vaporisateur. Chaque goutte = 10 pulvérisations.', ', and sprayers vary a little. Each drop = 10 sprays.')}</p>
        </div>
        <div className="dz-text">
          <span className="dz-kick">{L('التقسيمات', 'Décants', 'Decants')}</span>
          <h2>{L('شحال تكفيك؟', 'Combien de temps il vous dure ?', 'How long will it last you?')}</h2>
          <p>{L('قبل ما تشري القنينة الكبيرة، جرب العطر بحجم صغير. اختار الحجم وشحال كترش، وشوف شحال غادي يكفيك.', 'Avant le grand flacon, essayez le parfum en petit format. Choisissez la taille et votre usage, et voyez combien de temps il dure.', 'Before the full bottle, try the perfume in a small size. Pick a size and how much you spray, and see how long it lasts.')}</p>
          <Link href="/discovery" className="dz-cta">{L('اختار عطر وجربو', 'Choisir et essayer', 'Pick one and try it')}</Link>
        </div>
      </div>
    </section>
  );
}
