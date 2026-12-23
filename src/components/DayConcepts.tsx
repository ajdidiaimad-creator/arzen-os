'use client';
/**
 * «عطر اليوم» — four new looks for the owner to choose from (ADR-060, preview only via /?day=vitrine|board|seal|story).
 * Same real data as the live section: the day's perfume, its price, the owner's discount (if any), midnight countdown,
 * yesterday and tomorrow's hint. Nothing here is invented: no fake stock, no fake ratings.
 */
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { money, t, type Lang } from '@/lib/i18n';
import { tr } from '@/lib/en';
import { mediaUrl } from './ProductImage';
import { AddToCart } from './AddToCart';

function useLeft(endsAt: string, serverNow: string) {
  const [offset] = useState(() => new Date(serverNow).getTime() - Date.now());
  const [now, setNow] = useState(() => new Date(serverNow).getTime());
  useEffect(() => { setNow(Date.now() + offset); const i = setInterval(() => setNow(Date.now() + offset), 1000); return () => clearInterval(i); }, [offset]);
  const left = Math.max(0, new Date(endsAt).getTime() - now);
  return { left, h: Math.floor(left / 3600000), m: Math.floor((left % 3600000) / 60000), s: Math.floor((left % 60000) / 1000) };
}
const p2 = (x: number) => String(x).padStart(2, '0');

export function DayConcepts({ v, p, lang }: { v: string; p: any; lang: Lang }) {
  const ar = lang === 'ar', en = lang === 'en';
  const L = (a: string, f: string, e: string) => (ar ? a : en ? e : f);
  const d = t(lang);
  const sku = p.primary;
  const imgs = (p.media ?? []).filter((m: any) => m?.key && !String(m.key).startsWith('public/test/'));
  const photo = imgs[0], scene = imgs[1] ?? imgs[0];
  const name = String(p.nameLatin ?? '').replace(new RegExp('^' + (p.brandLatin ?? '') + '\\s+', 'i'), '');
  const arName = ar && p.nameAr && /[\u0600-\u06FF]/.test(p.nameAr) ? p.nameAr : null;
  const notes = ['top', 'heart', 'base', 'key'].flatMap((k) => p.notes?.[k] ?? []).slice(0, 3).map((n: any) => (ar ? n.ar : tr(lang, n.fr)));
  const pct = p.discountPct as number | null;
  const price = pct ? p.dayPriceMinor : sku?.priceMinor;
  const { left, h, m, s } = useLeft(p.changesAt, p.serverNow);
  const dayShare = Math.min(1, left / 86400000);
  const now = new Date(p.serverNow);
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(ar ? 'ar-MA' : en ? 'en-GB' : 'fr-MA', { ...o, timeZone: 'Africa/Casablanca' }).format(now);
  const title = L('عطر اليوم', 'Parfum du jour', 'Perfume of the day');
  const buy = <AddToCart skuId={sku.id} label={`${d.addToCart}: ${p.nameLatin}`} addedLabel={d.added} text={pct ? L(`خوذو بـ ${money(price, lang)}`, `Je le prends à ${money(price, lang)}`, `Take it for ${money(price, lang)}`) : d.addToCart} />;
  const more = <Link href={`/p/${p.slug}`} className="dc-more">{L('التفاصيل والنوتات', 'Détails et notes', 'Details and notes')}</Link>;
  const priceBlock = <div className="dc-price">{pct ? <><b>{money(price, lang)}</b><s>{money(sku.priceMinor, lang)}</s><em dir="ltr">−{pct}%</em></> : <b>{money(price, lang)}</b>}</div>;
  const y = p.yesterday, tm = p.tomorrow;
  const hint = tm ? L(`غدا: من دار ${tm.brandAr ?? tm.brandLatin}${tm.note ? ` · فيه ريحة ${tm.note.ar}` : ''}`, `Demain : ${tm.brandLatin}${tm.note ? ` · ${tm.note.fr}` : ''}`, `Tomorrow: ${tm.brandLatin}${tm.note ? ` · ${tr(lang, tm.note.fr)}` : ''}`) : null;

  /* 0 · بسيط: what a visitor gets in one glance — the label, the bottle, the name, the price, one button */
  if (v === 'simple') return (
    <section className="container dc dc-simple" id="today" aria-labelledby="dc-h">
      <div className="dc-x-card">
        <Link href={`/p/${p.slug}`} className="dc-x-photo" aria-label={name}>{photo && <img src={mediaUrl(photo)!} alt={name} />}
          {pct ? <span className="dc-x-badge" dir="ltr">−{pct}%</span> : null}</Link>
        <div className="dc-x-info">
          <span className="dc-x-tag"><i aria-hidden />{title}</span>
          <p className="dc-x-what">{pct ? L('كل نهار عطر واحد بثمن خاص. هاد الثمن غير اليوم.', 'Chaque jour, un parfum à prix spécial. Ce prix est valable aujourd’hui seulement.', 'Every day, one perfume at a special price. This price is for today only.') : L('كل نهار كنختارو ليك عطر واحد.', 'Chaque jour, nous choisissons un parfum pour vous.', 'Every day, we pick one perfume for you.')}</p>
          <span className="dc-x-brand latin">{p.brandLatin}</span>
          <h2 id="dc-h" className="latin">{name}</h2>{arName && <p className="dc-sub">{arName}</p>}
          <div className="dc-x-price">{pct ? <><b>{money(price, lang)}</b><s>{money(sku.priceMinor, lang)}</s></> : <b>{money(price, lang)}</b>}</div>
          <div className="dc-x-buy">{buy}</div>
          <p className="dc-x-time">{pct ? L('العرض كيسالي من بعد', 'L’offre se termine dans', 'Offer ends in') : L('عطر جديد من بعد', 'Nouveau parfum dans', 'New perfume in')} <b dir="ltr">{p2(h)}:{p2(m)}:{p2(s)}</b></p>
          {more}
        </div>
      </div>
    </section>
  );

  /* 1 · الفيترينة: a lit museum case at night — one bottle under a beam of light */
  if (v === 'vitrine') return (
    <section className="dc dc-vitrine" id="today" aria-labelledby="dc-h">
      <div className="container dc-v-grid">
        <div className="dc-v-copy">
          <span className="dc-kick">{fmt({ weekday: 'long', day: 'numeric', month: 'long' })}</span>
          <h2 id="dc-h">{title}</h2>
          {p.brandLogo ? <img className="dc-v-logo" src={p.brandLogo} alt={p.brandLatin ?? ''} /> : <span className="dc-v-brand latin">{p.brandLatin}</span>}
          <h3 className="latin">{name}</h3>{arName && <p className="dc-sub">{arName}</p>}
          {notes.length > 0 && <ul className="dc-v-notes">{notes.map((n: string) => <li key={n}>{n}</li>)}</ul>}
          {priceBlock}
          <div className="dc-actions">{buy}{more}</div>
          <p className="dc-v-time" dir="ltr"><i style={{ width: `${dayShare * 100}%` }} /><span>{p2(h)}:{p2(m)}:{p2(s)}</span></p>
        </div>
        <Link href={`/p/${p.slug}`} className="dc-v-case" aria-label={name}>
          <span className="dc-v-beam" aria-hidden /><span className="dc-v-glass" aria-hidden />
          {photo && <img src={mediaUrl(photo)!} alt={name} />}
          <span className="dc-v-plinth" aria-hidden><b>N° {fmt({ day: 'numeric' })}</b></span>
        </Link>
      </div>
    </section>
  );

  /* 2 · لوحة المحطة: a split-flap departures board — the day's perfume «departs» at midnight */
  if (v === 'board') {
    const flap = (str: string) => <span className="dc-flaps" dir="ltr">{str.split(' ').map((w, k) => <span key={k} className="dc-fw">{w.split('').map((c, i) => <i key={i + c}>{c}</i>)}</span>)}</span>;
    return (
      <section className="container dc dc-board" id="today" aria-labelledby="dc-h">
        <div className="dc-b-frame">
          <header className="dc-b-head"><h2 id="dc-h">{title}</h2><span>{fmt({ weekday: 'long', day: 'numeric', month: 'long' })}</span></header>
          <div className="dc-b-body">
            <Link href={`/p/${p.slug}`} className="dc-b-photo" aria-label={name}>{photo && <img src={mediaUrl(photo)!} alt={name} />}</Link>
            <dl className="dc-b-rows">
              <div><dt>{L('الدار', 'Maison', 'House')}</dt><dd>{flap(String(p.brandLatin ?? '').toUpperCase().slice(0, 12))}</dd></div>
              <div><dt>{L('العطر', 'Parfum', 'Perfume')}</dt><dd className={name.length > 14 ? 'dc-b-long' : ''}>{flap(name.toUpperCase().slice(0, 24))}</dd></div>
              <div><dt>{L('الثمن', 'Prix', 'Price')}</dt><dd>{flap((price / 100).toFixed(price % 100 ? 2 : 0))}<small>{d.mad}</small>{pct ? <s className="dc-b-was">{money(sku.priceMinor, lang)}</s> : null}</dd></div>
              <div className="dc-b-dep"><dt>{L('كيمشي مع', 'Départ dans', 'Departs in')}</dt><dd>{flap(`${p2(h)}:${p2(m)}:${p2(s)}`)}</dd></div>
            </dl>
          </div>
          <footer className="dc-b-foot">
            <div className="dc-actions">{buy}{more}</div>
            {hint && <span className="dc-b-next"><b>{L('الرحلة الجاية', 'Prochain départ', 'Next departure')}</b> {hint}</span>}
          </footer>
        </div>
      </section>
    );
  }

  /* 3 · الظرف المختوم: a sealed envelope — break the wax seal to reveal today's perfume (opens by itself on second visit) */
  if (v === 'seal') return <SealCard {...{ p, lang, title, name, arName, photo, notes, priceBlock, buy, more, hint, h, m, fmt, L }} />;

  /* 4 · الستوري: a full-bleed story — the bars at the top are the hours of the day */
  const segs = 24, passed = 24 - left / 3600000;
  return (
    <section className="container dc dc-story" id="today" aria-labelledby="dc-h">
      <div className="dc-s-card">
        {scene && <img className="dc-s-bg" src={mediaUrl(scene)!} alt="" aria-hidden />}
        <div className="dc-s-bars" aria-hidden dir="ltr">{Array.from({ length: segs }, (_, i) => <i key={i}><b style={{ width: `${Math.max(0, Math.min(1, passed - i)) * 100}%` }} /></i>)}</div>
        <header className="dc-s-top">
          {p.brandLogo ? <span className="dc-s-av"><img src={p.brandLogo} alt="" /></span> : null}
          <span><b>{L('ARZEN', 'ARZEN', 'ARZEN')}</b><small>{fmt({ weekday: 'long', day: 'numeric', month: 'long' })}</small></span>
          <span className="dc-s-left" dir="ltr">{p2(h)}:{p2(m)}</span>
        </header>
        <div className="dc-s-foot">
          <span className="dc-s-brand latin">{p.brandLatin}</span>
          <h3 className="latin">{name}</h3>{arName && <p className="dc-sub">{arName}</p>}
          {notes.length > 0 && <p className="dc-s-notes">{notes.join(' · ')}</p>}
          {priceBlock}
          <div className="dc-actions">{buy}{more}</div>
        </div>
        <nav className="dc-s-nav">
          {y ? <Link href={`/p/${y.slug}`}>{L('البارح', 'Hier', 'Yesterday')}<small className="latin">{String(y.nameLatin).replace(/^\S+\s+/, '')}</small></Link> : <span />}
          {hint ? <span className="dc-s-tm">{hint}</span> : null}
        </nav>
      </div>
      <div className="dc-s-side">
        <span className="dc-kick">{fmt({ weekday: 'long', day: 'numeric', month: 'long' })}</span>
        <h2 id="dc-h">{title}</h2>
        <p>{L('كل نهار ستوري جديدة: عطر واحد، والخطوط الفوقانية هوما ساعات النهار. ملي كيتعمرو، كتجي ستوري غدا.', 'Une story par jour : un parfum, et les barres en haut sont les heures de la journée. Quand elles sont pleines, place à la story de demain.', 'One story a day: one perfume, and the bars at the top are the hours of the day. When they fill up, tomorrow’s story begins.')}</p>
        <p className="dc-s-big" dir="ltr">{p2(h)}<i>:</i>{p2(m)}<i>:</i>{p2(s)}</p>
      </div>
    </section>
  );
}

function SealCard({ p, lang, title, name, arName, photo, notes, priceBlock, buy, more, hint, h, m, fmt, L }: any) {
  const [open, setOpen] = useState(false);
  const key = 'arzen_day_seal_' + String(p.changesAt).slice(0, 10);
  useEffect(() => { try { if (localStorage.getItem(key) || new URLSearchParams(location.search).get('open')) setOpen(true); } catch {} }, [key]);
  const reveal = () => { setOpen(true); try { localStorage.setItem(key, '1'); } catch {} };
  return (
    <section className={`container dc dc-seal${open ? ' is-open' : ''}`} id="today" aria-labelledby="dc-h">
      <div className="dc-e-head"><h2 id="dc-h">{title}</h2><span>{fmt({ weekday: 'long', day: 'numeric', month: 'long' })}</span></div>
      <div className="dc-e-wrap">
        <div className="dc-e-env">
          <span className="dc-e-flap" aria-hidden />
          <div className="dc-e-letter">
            <Link href={`/p/${p.slug}`} className="dc-e-photo" aria-label={name}>{photo && <img src={mediaUrl(photo)!} alt={name} />}</Link>
            <div className="dc-e-info">
              <span className="dc-kick latin">{p.brandLatin}</span>
              <h3 className="latin">{name}</h3>{arName && <p className="dc-sub">{arName}</p>}
              {notes.length > 0 && <p className="dc-e-notes">{notes.join(' · ')}</p>}
              {priceBlock}
              <div className="dc-actions">{buy}{more}</div>
            </div>
          </div>
          {!open && <button type="button" className="dc-e-seal" onClick={reveal} aria-label={L('حل الظرف وشوف عطر اليوم', 'Ouvrir l’enveloppe', 'Open the envelope')}>
            <span className="dc-e-wax"><b>A</b></span><small>{L('حل الظرف', 'Ouvrir', 'Open')}</small></button>}
        </div>
        <p className="dc-e-foot">{L(`ظرف جديد كل نهار · هادا كيتسد بعد ${h} ساعة و${m} دقيقة`, `Une enveloppe par jour · celle-ci se referme dans ${h} h ${m} min`, `A new envelope every day · this one closes in ${h} h ${m} min`)}{hint ? <> · {hint}</> : null}</p>
      </div>
    </section>
  );
}
