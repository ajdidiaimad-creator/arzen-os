'use client';
/**
 * «شحال تكفيك؟» redesigns (ADR-086), previews ?dec=last-ivory | last-dial | last-cal. Same idea as ADR-085:
 * pick a decant size and sprays a day, see ≈ days (the hero number) and ≈ sprays. Estimates only: one spray ≈ 0.1 ml.
 *  ivory — light ivory panel, the real vials stand in a row (to scale), one huge days number, a − / + stepper
 *  dial  — black, the chosen vial beside a gold ring that fills with the days
 *  cal   — emerald, the days fill a calendar of small squares, month by month
 */
import { useState } from 'react';
import Link from './LLink';

const ML_PER_SPRAY = 0.1;
export type LastLook = 'ivory' | 'dial' | 'cal'; // page.tsx lists the ?dec= values (a client module's constants can't be read on the server)

/** A decant atomiser drawn in SVG: gold sprayer, glass body, liquid. `h` is the glass height in px. */
export function Vial({ h, tint, ml, dim, id }: { h: number; tint: string; ml?: number; dim?: boolean; id: string }) {
  const W = 46, top = 34, H = top + h;
  return (
    <svg className={`lv-vial${dim ? ' dim' : ''}`} viewBox={`0 0 ${W} ${H + 2}`} width={W} height={H + 2} aria-hidden>
      <defs>
        <linearGradient id={`g${id}`} x1="0" x2="1"><stop offset="0" stopColor="#7a5a2e" /><stop offset=".35" stopColor="#f6e3b0" /><stop offset=".6" stopColor="#c9a15a" /><stop offset="1" stopColor="#6e4f25" /></linearGradient>
        <linearGradient id={`l${id}`} x1="0" x2="1"><stop offset="0" stopColor={tint} stopOpacity=".95" /><stop offset=".45" stopColor={tint} stopOpacity=".7" /><stop offset="1" stopColor={tint} /></linearGradient>
        <linearGradient id={`s${id}`} x1="0" x2="1"><stop offset="0" stopColor="#fff" stopOpacity=".05" /><stop offset=".18" stopColor="#fff" stopOpacity=".55" /><stop offset=".3" stopColor="#fff" stopOpacity=".08" /><stop offset=".85" stopColor="#fff" stopOpacity=".05" /><stop offset="1" stopColor="#fff" stopOpacity=".3" /></linearGradient>
      </defs>
      <rect x="17" y="0" width="12" height="9" rx="2.5" fill={`url(#g${id})`} />
      <rect x="21.5" y="3.5" width="3" height="2" rx="1" fill="#3a2a14" opacity=".6" />
      <rect x="14" y="9" width="18" height="16" rx="3" fill={`url(#g${id})`} />
      <rect x="16" y="25" width="14" height="9" fill={`url(#g${id})`} opacity=".85" />
      <rect x="8" y={top} width="30" height={h} rx="9" fill="rgba(255,255,255,.14)" stroke="rgba(120,100,70,.45)" />
      <rect x="11" y={top + h * 0.22} width="24" height={h * 0.78 - 3} rx="7" fill={`url(#l${id})`} />
      <rect x="8" y={top} width="30" height={h} rx="9" fill={`url(#s${id})`} />
      {ml != null && h > 50 && <text x="23" y={top + h * 0.62} textAnchor="middle" fontSize="9" fontWeight="700" fill="#fff8e8" opacity=".9">{ml} ml</text>}
    </svg>
  );
}

export function DecantLast2({ look, sizes, tint, lang }: { look: LastLook; sizes: number[]; tint: string; lang: 'ar' | 'fr' | 'en' }) {
  const L = (a: string, f: string, e: string) => (lang === 'ar' ? a : lang === 'fr' ? f : e);
  const list = sizes.length ? sizes : [5, 10];
  const hi = list[list.length - 1];
  const [ml, setMl] = useState(list[Math.min(1, list.length - 1)]);
  const [perDay, setPerDay] = useState(3);
  const sprays = Math.round(ml / ML_PER_SPRAY);
  const days = Math.max(1, Math.round(sprays / perDay));
  const maxDays = Math.round(hi / ML_PER_SPRAY); // the biggest size at 1 spray a day
  const vh = (s: number, big = 1) => Math.round((60 + (s / hi) * 110) * big);
  const title = L('شحال تكفيك؟', 'Combien de temps il vous dure ?', 'How long will it last you?');
  const daysWord = L('يوم', days > 1 ? 'jours' : 'jour', days > 1 ? 'days' : 'day');
  const approx = <p className="lv-approx">{L('تقريبًا · الرشة ≈ ', 'Environ · 1 pulvérisation ≈ ', 'Approx. · 1 spray ≈ ')}<bdi className="latin">0.1 ml</bdi></p>;
  const stepper = (
    <div className="lv-step">
      <button type="button" aria-label="−" onClick={() => setPerDay((n) => Math.max(1, n - 1))} disabled={perDay <= 1}>−</button>
      <span><b className="latin">{perDay}</b> {L(perDay > 1 ? 'رشات فالنهار' : 'رشة فالنهار', 'pulv. / jour', perDay > 1 ? 'sprays a day' : 'spray a day')}</span>
      <button type="button" aria-label="+" onClick={() => setPerDay((n) => Math.min(6, n + 1))} disabled={perDay >= 6}>+</button>
    </div>
  );
  const chips = (
    <div className="lv-chips" role="radiogroup" aria-label={L('الحجم', 'Taille', 'Size')}>
      {list.map((s) => <button key={s} type="button" role="radio" aria-checked={s === ml} className={s === ml ? 'on' : ''} onClick={() => setMl(s)}><bdi className="latin"><b>{s}</b><small> ml</small></bdi></button>)}
    </div>
  );
  const cta = <Link href="/discovery" className="lv-cta">{L('اختار عطر وجربو', 'Choisir et essayer', 'Pick one and try it')}</Link>;
  const big = (
    <div className="lv-hero" aria-live="polite">
      <b className="latin">{days}</b><span>{daysWord}</span>
      <small>≈ <bdi className="latin">{sprays}</bdi> {L('رشة', 'pulvérisations', 'sprays')}</small>
    </div>
  );
  return (
    <section className="container a-sec" aria-label={L('التقسيمات', 'Décants', 'Decants')}>
      <div className={`lv lv-${look}`}>
        {look === 'ivory' && <>
          <div className="lv-head"><span className="lv-kick">{L('التقسيمات', 'Décants', 'Decants')}</span><h2>{title}</h2></div>
          <div className="lv-row" role="radiogroup" aria-label={L('الحجم', 'Taille', 'Size')}>
            {list.map((s) => (
              <button key={s} type="button" role="radio" aria-checked={s === ml} className={`lv-pick${s === ml ? ' on' : ''}`} onClick={() => setMl(s)}>
                <Vial id={`iv${s}`} h={vh(s)} tint={tint} dim={s !== ml} /><b className="latin" dir="ltr">{s} ml</b><span className="lv-sp">≈ <bdi className="latin">{Math.round(s / ML_PER_SPRAY)}</bdi> {L('رشة', 'pulv.', 'sprays')}</span>
              </button>
            ))}
          </div>
          <div className="lv-side lv-noSp">{big}{stepper}{approx}{cta}</div>
        </>}
        {look === 'dial' && <>
          <div className="lv-head"><span className="lv-kick">{L('التقسيمات', 'Décants', 'Decants')}</span><h2>{title}</h2>{chips}{stepper}{cta}</div>
          <div className="lv-gauge">
            <svg viewBox="0 0 200 200" className="lv-ring" aria-hidden>
              <circle cx="100" cy="100" r="88" fill="none" stroke="rgba(233,213,166,.14)" strokeWidth="10" />
              <circle cx="100" cy="100" r="88" fill="none" stroke="url(#lvgold)" strokeWidth="10" strokeLinecap="round" pathLength="100" strokeDasharray={`${Math.max(2, (days / maxDays) * 100)} 100`} transform="rotate(-90 100 100)" />
              <defs><linearGradient id="lvgold" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#f6e3b0" /><stop offset="1" stopColor="#b48b4c" /></linearGradient></defs>
            </svg>
            <div className="lv-in"><Vial id="dial" h={vh(ml, .75)} tint={tint} />{big}</div>
          </div>
          {approx}
        </>}
        {look === 'cal' && <>
          <div className="lv-head"><span className="lv-kick">{L('التقسيمات', 'Décants', 'Decants')}</span><h2>{title}</h2>{chips}{stepper}</div>
          <div className="lv-calwrap">
            <div className="lv-calv"><Vial id="cal" h={vh(ml, .9)} tint={tint} ml={ml} />{big}</div>
            <div className="lv-days" aria-hidden key={`${ml}-${perDay}`}>
              {Array.from({ length: Math.ceil(Math.min(days, 180) / 30) }, (_, m) => (
                <div key={m} className="lv-month"><span>{L(`الشهر ${m + 1}`, `Mois ${m + 1}`, `Month ${m + 1}`)}</span><div>{Array.from({ length: 30 }, (_, d) => <i key={d} className={m * 30 + d < days ? 'on' : ''} style={{ ['--d' as any]: m * 30 + d }} />)}</div></div>
              ))}
            </div>
          </div>
          <div className="lv-foot">{approx}{cta}</div>
        </>}
      </div>
    </section>
  );
}
