import Link from 'next/link';
import { money, t, type Lang } from '@/lib/i18n';
import { mediaUrl } from './ProductImage';
import { AddToCart } from './AddToCart';
import { Countdown } from './Countdown';
import { DayDial } from './DayDial';
import { DayBar } from './DayBar';
import { NoteArt, noteArtKey } from './NoteArt';

/**
 * «عطر اليوم» (ADR-031): one perfume per day at the owner's daily discount, inside a dial that empties until midnight,
 * with yesterday (back to its price) and a sealed hint for tomorrow. When an ARZEN FLASH is live on /flash it shows that offer.
 */
export function DayPerfume({ p, flash, lang, v }: { p: any; flash?: any; lang: Lang; v?: string }) {
  const d = t(lang);
  const ar = lang === 'ar';
  if (!p) return null;
  const live = flash && flash.status === 'live' && flash.slug === p.slug ? flash : null;
  if (live) return <FlashDay p={p} live={live} lang={lang} />;
  if (v === 'edit' || v === 'cal' || v === 'trio') return <DayAlt p={p} lang={lang} v={v} />;
  const sku = p.primary;
  const photo = (p.media ?? []).find((m: any) => m?.key && !String(m.key).startsWith('public/test/'));
  const name = String(p.nameLatin ?? p.nameAr ?? '').replace(new RegExp('^' + (p.brandLatin ?? '') + '\\s+', 'i'), '');
  const dateLabel = new Intl.DateTimeFormat(ar ? 'ar-MA' : 'fr-MA', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Casablanca' }).format(new Date(p.serverNow));
  const notes = ['top', 'heart', 'base', 'key'].flatMap((k) => p.notes?.[k] ?? []).slice(0, 5);
  const pct = p.discountPct as number | null;
  const save = pct && sku ? sku.priceMinor - p.dayPriceMinor : 0;
  const y = p.yesterday, tm = p.tomorrow;
  const strip = (x: string) => String(x ?? '').replace(/^\S+\s+/, '');
  return (
    <section className="container a-sec dd-wrap" id="today" aria-labelledby="dd-h">
      <div className="dd-card" data-reveal>
        <div className="dd-head">
          <span className="dd-kick">{ar ? 'عطر اليوم' : 'Parfum du jour'}</span>
          <span className="dd-date">{dateLabel}</span>
        </div>
        <div className="dd-main">
          <Link href={`/p/${p.slug}`} className="dd-stage" aria-label={name}>
            <DayDial endsAt={p.changesAt} serverNow={p.serverNow} labels={{ left: ar ? 'باقي على نص الليل' : 'Jusqu’à minuit', h: d.hours, m: d.minutes, s: d.seconds }}>
              {photo && <img src={mediaUrl(photo)!} alt={name} width={600} height={600} />}
            </DayDial>
            {pct && <span className="dd-badge"><b dir="ltr">−{pct}%</b><small>{ar ? 'غير اليوم' : 'aujourd’hui'}</small></span>}
          </Link>
          <div className="dd-info">
            {p.brandLogo ? <span className="dd-brand"><img src={p.brandLogo} alt={p.brandLatin ?? ''} /></span> : <span className="dd-brand-t">{p.brandLatin}</span>}
            <h2 id="dd-h" className="dd-name latin">{name}</h2>
            {ar && p.nameAr && /[\u0600-\u06FF]/.test(p.nameAr) && <div className="dd-sub">{p.nameAr}{sku?.sizeMl ? ` · ${sku.sizeMl}ml` : ''}</div>}
            {notes.length > 0 && <div className="dd-notes">{notes.map((n: any) => <span key={n.key}>{ar ? n.ar : n.fr}</span>)}</div>}
            <div className="dd-price">
              {pct ? <><b>{money(p.dayPriceMinor, lang)}</b><s>{money(sku?.priceMinor, lang)}</s></> : <b>{money(sku?.priceMinor, lang)}</b>}
            </div>
            {pct ? <p className="dd-save">{ar ? `كتوفّر ${money(save, lang)} · الثمن كيرجع عادي مع نص الليل` : `Vous économisez ${money(save, lang)} · prix normal à minuit`}</p>
              : <p className="dd-save">{ar ? 'كيتبدّل مع نص الليل' : 'Change à minuit'}</p>}
            <div className="dd-actions">
              <AddToCart skuId={sku.id} label={`${d.addToCart}: ${p.nameLatin}`} addedLabel={d.added} text={pct ? (ar ? `خوذو بـ ${money(p.dayPriceMinor, lang)}` : `Je le prends à ${money(p.dayPriceMinor, lang)}`) : d.addToCart} />
              <Link href={`/p/${p.slug}`} className="dd-more">{ar ? 'التفاصيل والنوتات' : 'Détails et notes'}</Link>
            </div>
          </div>
        </div>
        {(y || tm) && <ol className="dd-days" aria-label={ar ? 'الأيام' : 'Les jours'}>
          {y ? <li className="dd-day dd-past"><Link href={`/p/${y.slug}`}>
            <span className="dd-thumb">{y.photo && <img src={mediaUrl(y.photo)!} alt="" loading="lazy" />}</span>
            <span><small>{ar ? 'البارح' : 'Hier'}</small><b className="latin">{strip(y.nameLatin)}</b><em>{ar ? `رجع لثمنو · ${money(y.priceMinor, lang)}` : `Retour au prix · ${money(y.priceMinor, lang)}`}</em></span></Link></li>
            : <li className="dd-day dd-past dd-empty"><span><small>{ar ? 'البارح' : 'Hier'}</small><em>{ar ? 'أول يوم' : 'Premier jour'}</em></span></li>}
          <li className="dd-day dd-now"><span className="dd-thumb">{photo && <img src={mediaUrl(photo)!} alt="" />}</span>
            <span><small>{ar ? 'اليوم' : 'Aujourd’hui'}</small><b className="latin">{name}</b><em>{pct ? (ar ? `خصم ${pct}%` : `−${pct}%`) : (ar ? 'دابا' : 'Maintenant')}</em></span></li>
          {tm ? <li className="dd-day dd-next">
            <span className="dd-thumb dd-seal" style={tm.family ? { ['--fc' as any]: tm.family.color } : undefined}>{tm.photo && <img src={mediaUrl(tm.photo)!} alt="" loading="lazy" />}<i aria-hidden>?</i></span>
            <span><small>{ar ? 'غدا · سرّ' : 'Demain · secret'}</small>
              <b>{ar ? `من دار ${tm.brandAr ?? tm.brandLatin}` : `Par ${tm.brandLatin}`}</b>
              <em>{tm.note ? (ar ? `فيه ريحة ${tm.note.ar}` : `Une note de ${tm.note.fr}`) : (ar ? 'كيتكشف مع نص الليل' : 'Révélé à minuit')}</em></span></li> : null}
        </ol>}
        {p.demoDiscount && <p className="dd-demo">{ar ? 'نسبة التخفيض هنا تجريبية فنسخة العرض؛ المالك كيحددها من لوحة التحكم.' : 'Remise de démonstration ; fixée par le propriétaire.'}</p>}
      </div>
    </section>
  );
}

/** Live ARZEN FLASH on the same spot (/flash): real reference price, flash price, server countdown, quota. */
function FlashDay({ p, live, lang }: { p: any; live: any; lang: Lang }) {
  const d = t(lang);
  const ar = lang === 'ar';
  const photo = (p.media ?? []).find((m: any) => m?.key && !String(m.key).startsWith('public/test/'));
  const name = String(p.nameLatin ?? '').replace(new RegExp('^' + (p.brandLatin ?? '') + '\\s+', 'i'), '');
  return (
    <section className="container a-sec dd-wrap" id="today" aria-labelledby="dd-h">
      <div className="dd-card">
        <div className="dd-head"><span className="dd-kick">ARZEN FLASH</span></div>
        <div className="dd-main">
          <Link href={`/p/${p.slug}`} className="dd-stage" aria-label={name}><div className="dd"><div className="dd-in">{photo && <img src={mediaUrl(photo)!} alt={name} />}</div></div></Link>
          <div className="dd-info">
            <h2 id="dd-h" className="dd-name latin">{name}</h2>
            <div className="dd-price"><b>{money(live.flashPriceMinor, lang)}</b><s>{money(live.referencePriceMinor, lang)}</s></div>
            <Countdown endsAt={live.endsAt} serverNow={p.serverNow} labels={{ h: d.hours, m: d.minutes, s: d.seconds }} />
            <p className="dd-save">{d.remaining}: <b>{live.remaining}</b> {d.units}</p>
            <div className="dd-actions"><AddToCart skuId={live.skuId} flashCampaignId={live.id} label={d.grab} addedLabel={d.added} disabled={live.remaining <= 0} />
              <Link href={`/p/${p.slug}`} className="dd-more">{ar ? 'التفاصيل' : 'Détails'}</Link></div>
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * «عطر اليوم» concepts under review (?day=edit | cal | trio), in the site's ivory, onyx and gold:
 * edit = magazine page with drawn notes; cal = a tear-off day sheet; trio = yesterday · today · tomorrow on one plinth.
 * Same real data as the dial: the day's perfume, the owner's discount (or none), midnight change, yesterday, tomorrow's hint.
 */
function DayAlt({ p, lang, v }: { p: any; lang: Lang; v: string }) {
  const d = t(lang);
  const ar = lang === 'ar';
  const sku = p.primary;
  const photo = (p.media ?? []).find((m: any) => m?.key && !String(m.key).startsWith('public/test/'));
  const name = String(p.nameLatin ?? p.nameAr ?? '').replace(new RegExp('^' + (p.brandLatin ?? '') + '\\s+', 'i'), '');
  const now = new Date(p.serverNow);
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(ar ? 'ar-MA' : 'fr-MA', { ...o, timeZone: 'Africa/Casablanca' }).format(now);
  const notes = ['top', 'heart', 'base', 'key'].flatMap((k) => p.notes?.[k] ?? []).slice(0, 4);
  const pct = p.discountPct as number | null;
  const y = p.yesterday, tm = p.tomorrow;
  const strip = (x: string) => String(x ?? '').replace(/^\S+\s+/, '');
  const price = <div className="dx-price">{pct ? <><b>{money(p.dayPriceMinor, lang)}</b><s>{money(sku?.priceMinor, lang)}</s>{v === 'cal' && <em dir="ltr">−{pct}%</em>}</> : <b>{money(sku?.priceMinor, lang)}</b>}</div>;
  const actions = <div className="dx-actions"><AddToCart skuId={sku.id} label={`${d.addToCart}: ${p.nameLatin}`} addedLabel={d.added} text={pct ? (ar ? `خوذو بـ ${money(p.dayPriceMinor, lang)}` : `Je le prends à ${money(p.dayPriceMinor, lang)}`) : d.addToCart} /><Link href={`/p/${p.slug}`} className="a-link">{ar ? 'التفاصيل والنوتات' : 'Détails et notes'}</Link></div>;
  const bar = <DayBar endsAt={p.changesAt} serverNow={p.serverNow} label={ar ? 'كيتبدّل مع نص الليل' : 'Change à minuit'} />;
  const brand = p.brandLogo ? <span className="dx-brand"><img src={p.brandLogo} alt={p.brandLatin ?? ''} /></span> : <span className="dx-brand-t latin">{p.brandLatin}</span>;
  const demo = p.demoDiscount && <p className="dd-demo dx-demo">{ar ? 'نسبة التخفيض هنا تجريبية فنسخة العرض؛ المالك كيحددها من لوحة التحكم.' : 'Remise de démonstration ; fixée par le propriétaire.'}</p>;
  const head = <div className="a-head dx-head"><span className="a-idx">✦</span><h2 id="dd-h">{ar ? 'عطر اليوم' : 'Parfum du jour'}</h2><p>{fmt({ weekday: 'long', day: 'numeric', month: 'long' })}</p></div>;

  if (v === 'edit') return (
    <section className="container a-sec dd-wrap dx dx-edit" id="today" aria-labelledby="dd-h">
      {head}
      <div className="dx-card" data-reveal>
        <Link href={`/p/${p.slug}`} className="dx-arch" aria-label={name}>{photo && <img src={mediaUrl(photo)!} alt={name} width={600} height={750} />}{pct && <span className="dx-seal"><b dir="ltr">−{pct}%</b><small>{ar ? 'غير اليوم' : 'aujourd’hui'}</small></span>}</Link>
        <div className="dx-info">
          {brand}
          <h3 className="dx-name latin">{name}</h3>
          {ar && p.nameAr && /[\u0600-\u06FF]/.test(p.nameAr) && <div className="dx-sub">{p.nameAr}{sku?.sizeMl ? ` · ${sku.sizeMl}ml` : ''}</div>}
          {notes.some((n: any) => noteArtKey(n.ar) || noteArtKey(n.fr)) && <ul className="dx-notes">{notes.filter((n: any) => noteArtKey(n.ar) || noteArtKey(n.fr)).slice(0, 3).map((n: any) => <li key={n.key}><NoteArt word={noteArtKey(n.ar) ? n.ar : n.fr} className="dx-note-art" /><span>{ar ? n.ar : n.fr}</span></li>)}</ul>}
          {notes.length > 0 && <p className="dx-notes-line">{notes.map((n: any) => ar ? n.ar : n.fr).join(' · ')}</p>}
          {price}
          {actions}
          {bar}
        </div>
      </div>
      {(y || tm) && <div className="dx-strip">
        {y && <Link href={`/p/${y.slug}`} className="dx-mini"><small>{ar ? 'البارح' : 'Hier'}</small><b className="latin">{strip(y.nameLatin)}</b><em>{ar ? `رجع لثمنو · ${money(y.priceMinor, lang)}` : `Retour au prix · ${money(y.priceMinor, lang)}`}</em></Link>}
        {tm && <span className="dx-mini"><small>{ar ? 'غدا · سرّ' : 'Demain · secret'}</small><b>{ar ? `من دار ${tm.brandAr ?? tm.brandLatin}` : `Par ${tm.brandLatin}`}</b><em>{tm.note ? (ar ? `فيه ريحة ${tm.note.ar}` : `Une note de ${tm.note.fr}`) : (ar ? 'كيتكشف مع نص الليل' : 'Révélé à minuit')}</em></span>}
      </div>}
      {demo}
    </section>
  );

  if (v === 'cal') return (
    <section className="container a-sec dd-wrap dx dx-cal" id="today" aria-labelledby="dd-h">
      {head}
      <div className="dx-pad" data-reveal>
        <span className="dx-sheet dx-sheet-back" aria-hidden />
        <span className="dx-sheet dx-sheet-mid" aria-hidden />
        <div className="dx-sheet dx-sheet-top">
          <span className="dx-rings" aria-hidden>{Array.from({ length: 8 }, (_, i) => <i key={i} />)}</span>
          <div className="dx-date">
            <b className="latin" dir="ltr">{new Intl.DateTimeFormat('en-GB', { day: '2-digit', timeZone: 'Africa/Casablanca' }).format(now)}</b>
            <span>{fmt({ month: 'long' })}</span><small>{fmt({ weekday: 'long' })}</small>
          </div>
          <Link href={`/p/${p.slug}`} className="dx-cal-photo" aria-label={name}>{photo && <img src={mediaUrl(photo)!} alt={name} width={600} height={600} />}</Link>
          <div className="dx-info">
            {brand}
            <h3 className="dx-name latin">{name}</h3>
            {notes.length > 0 && <p className="dx-notes-line">{notes.map((n: any) => ar ? n.ar : n.fr).join(' · ')}</p>}
            {price}
            {actions}
          </div>
          <div className="dx-tear">{bar}</div>
        </div>
      </div>
      {tm && <p className="dx-next">{ar ? 'الورقة ديال غدا: ' : 'La page de demain : '}<b>{ar ? `من دار ${tm.brandAr ?? tm.brandLatin}` : `par ${tm.brandLatin}`}</b>{tm.note ? (ar ? ` · فيه ريحة ${tm.note.ar}` : ` · une note de ${tm.note.fr}`) : ''}</p>}
      {demo}
    </section>
  );

  // trio
  return (
    <section className="container a-sec dd-wrap dx dx-trio" id="today" aria-labelledby="dd-h">
      {head}
      <div className="dx-stage" data-reveal>
        <div className="dx-side dx-y">
          {y ? <Link href={`/p/${y.slug}`}><span className="dx-ph">{y.photo && <img src={mediaUrl(y.photo)!} alt="" loading="lazy" />}</span><small>{ar ? 'البارح' : 'Hier'}</small><b className="latin">{strip(y.nameLatin)}</b><em>{ar ? `رجع لثمنو · ${money(y.priceMinor, lang)}` : `Retour au prix`}</em></Link>
            : <span><span className="dx-ph dx-ph-empty" /><small>{ar ? 'البارح' : 'Hier'}</small><em>{ar ? 'أول يوم' : 'Premier jour'}</em></span>}
        </div>
        <div className="dx-today">
          <Link href={`/p/${p.slug}`} className="dx-hero-ph" aria-label={name}>{photo && <img src={mediaUrl(photo)!} alt={name} width={600} height={600} />}{pct && <span className="dx-seal"><b dir="ltr">−{pct}%</b><small>{ar ? 'غير اليوم' : 'aujourd’hui'}</small></span>}</Link>
          <span className="dx-floor" aria-hidden />
          <div className="dx-info">
            {brand}
            <h3 className="dx-name latin">{name}</h3>
            {price}
            {actions}
            {bar}
          </div>
        </div>
        <div className="dx-side dx-t">
          {tm ? <span><span className="dx-ph dx-ph-seal">{tm.photo && <img src={mediaUrl(tm.photo)!} alt="" loading="lazy" />}<i aria-hidden>?</i></span><small>{ar ? 'غدا · سرّ' : 'Demain · secret'}</small><b>{ar ? `من دار ${tm.brandAr ?? tm.brandLatin}` : `Par ${tm.brandLatin}`}</b><em>{tm.note ? (ar ? `فيه ريحة ${tm.note.ar}` : `Une note de ${tm.note.fr}`) : (ar ? 'كيتكشف مع نص الليل' : 'Révélé à minuit')}</em></span> : null}
        </div>
      </div>
      {demo}
    </section>
  );
}
