import Link from '@/components/LLink';
import { money, t, type Lang } from '@/lib/i18n';
import { mediaUrl } from './ProductImage';
import { tr } from '@/lib/en';
import { AddToCart } from './AddToCart';
import { Countdown } from './Countdown';
import { DayBar } from './DayBar';
import { DayCountdown } from './DayCountdown';

/**
 * «عطر اليوم» (ADR-031): one perfume per day at the owner's daily discount, inside a dial that empties until midnight,
 * with yesterday (back to its price) and a sealed hint for tomorrow. When an ARZEN FLASH is live on /flash it shows that offer.
 */
/**
 * «عطر اليوم» (ADR-041, owner's pick): a tear-off day sheet — big date, the day's perfume, the owner's discount (or none),
 * a gold line counting down to midnight on the tear line, and tomorrow's hint. When an ARZEN FLASH is live it shows that offer.
 */
export function DayPerfume({ p, flash, lang, page = false }: { p: any; flash?: any; lang: Lang; /** on its own page the title is the page's main heading */ page?: boolean }) {
  if (!p) return null;
  const live = flash && flash.status === 'live' && flash.slug === p.slug ? flash : null;
  if (live) return <FlashDay p={p} live={live} lang={lang} />;
  return <DaySheet p={p} lang={lang} page={page} />;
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
              <Link href={`/p/${p.slug}`} className="dd-more">{ar ? 'التفاصيل' : (lang === 'en' ? 'Details' : 'Détails')}</Link></div>
          </div>
        </div>
      </div>
    </section>
  );
}

function DaySheet({ p, lang, page }: { p: any; lang: Lang; page: boolean }) {
  const Title = page ? 'h1' : 'h2';
  const d = t(lang);
  const ar = lang === 'ar';
  const sku = p.primary;
  const photo = (p.media ?? []).find((m: any) => m?.key && !String(m.key).startsWith('public/test/'));
  const name = String(p.nameLatin ?? p.nameAr ?? '').replace(new RegExp('^' + (p.brandLatin ?? '') + '\\s+', 'i'), '');
  const now = new Date(p.serverNow);
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(ar ? 'ar-MA' : (lang === 'en' ? 'en-GB' : 'fr-MA'), { ...o, timeZone: 'Africa/Casablanca' }).format(now);
  const notes = ['top', 'heart', 'base', 'key'].flatMap((k) => p.notes?.[k] ?? []).slice(0, 4);
  const pct = p.discountPct as number | null;
  const y = p.yesterday, tm = p.tomorrow;
  const strip = (x: string) => String(x ?? '').replace(/^\S+\s+/, '');
  return (
    <section className="container a-sec dd-wrap dx dx-cal" id="today" aria-labelledby="dd-h">
      <div className="a-head dx-head"><Title id="dd-h">{ar ? 'عطر اليوم' : (lang === 'en' ? 'Perfume of the day' : 'Parfum du jour')}</Title><p>{fmt({ weekday: 'long', day: 'numeric', month: 'long' })}</p></div>
      <div className="dx-pad" data-reveal>
        <span className="dx-sheet dx-sheet-back" aria-hidden />
        <span className="dx-sheet dx-sheet-mid" aria-hidden />
        <div className={`dx-sheet dx-sheet-top${pct ? ' has-offer' : ''}`}>
          <span className="dx-rings" aria-hidden>{Array.from({ length: 8 }, (_, i) => <i key={i} />)}</span>
          {pct ? <div className="dx-ribbon"><span className="dx-ribbon-in">{ar ? <>عرض ديال <b>نهار واحد</b> · كيسالي مع نص الليل · الثمن كيرجع عادي غدا</> : lang === 'en' ? <>A <b>one-day</b> offer · ends at midnight · regular price tomorrow</> : <>Offre d’<b>un seul jour</b> · se termine à minuit · prix normal demain</>}</span></div> : null}
          <div className="dx-date">
            <b className="latin" dir="ltr">{new Intl.DateTimeFormat('en-GB', { day: '2-digit', timeZone: 'Africa/Casablanca' }).format(now)}</b>
            <span>{fmt({ month: 'long' })}</span><small>{fmt({ weekday: 'long' })}</small>
          </div>
          <Link href={`/p/${p.slug}`} className="dx-cal-photo" aria-label={name}>{photo && <img src={mediaUrl(photo)!} alt={name} width={600} height={600} />}<span className="dx-sheen" aria-hidden />
            {pct ? <span className="dx-gseal"><b dir="ltr">−{pct}%</b><small>{ar ? 'غير اليوم' : (lang === 'en' ? 'today' : 'aujourd’hui')}</small></span> : null}</Link>
          <div className="dx-info">
            {p.brandLogo ? <span className="dx-brand"><img src={p.brandLogo} alt={p.brandLatin ?? ''} /></span> : <span className="dx-brand-t latin">{p.brandLatin}</span>}
            <h3 className="dx-name latin">{name}</h3>
            {ar && p.nameAr && /[\u0600-\u06FF]/.test(p.nameAr) && <div className="dx-sub">{p.nameAr}{sku?.sizeMl ? ` · ${sku.sizeMl}ml` : ''}</div>}
            {notes.length > 0 && <p className="dx-notes-line">{notes.map((n: any) => ar ? n.ar : tr(lang, n.fr)).join(' · ')}</p>}
            {pct ? <div className="dx-offer">
              <div className="dx-offer-prices">
                <span className="dx-was"><small>{ar ? 'الثمن العادي' : (lang === 'en' ? 'Regular price' : 'Prix habituel')}</small><s>{money(sku?.priceMinor, lang)}</s></span>
                <span className="dx-now"><small>{ar ? 'ثمن اليوم' : (lang === 'en' ? 'Today’s price' : 'Prix du jour')}</small><b>{money(p.dayPriceMinor, lang)}</b></span>
                <span className="dx-saved">{ar ? 'كتوفّر' : (lang === 'en' ? 'You save' : 'Économie')}<b>{money(sku.priceMinor - p.dayPriceMinor, lang)}</b></span>
              </div>
              <DayCountdown endsAt={p.changesAt} serverNow={p.serverNow} labels={{ title: ar ? 'باقي على نهاية العرض' : (lang === 'en' ? 'Offer ends in' : 'Fin de l’offre dans'), h: d.hours, m: d.minutes, s: d.seconds }} />
            </div> : <div className="dx-price"><b>{money(sku?.priceMinor, lang)}</b></div>}
            <div className="dx-actions"><AddToCart skuId={sku.id} label={`${d.addToCart}: ${p.nameLatin}`} addedLabel={d.added} text={pct ? (ar ? `خوذو بـ ${money(p.dayPriceMinor, lang)}` : (lang === 'en' ? `I’ll take it for ${money(p.dayPriceMinor, lang)}` : `Je le prends à ${money(p.dayPriceMinor, lang)}`)) : d.addToCart} /><Link href={`/p/${p.slug}`} className="a-link">{ar ? 'التفاصيل والنوتات' : (lang === 'en' ? 'Details and notes' : 'Détails et notes')}</Link></div>
          </div>
          {!pct && <div className="dx-tear"><DayBar endsAt={p.changesAt} serverNow={p.serverNow} label={ar ? 'الورقة كتتبدّل مع نص الليل' : (lang === 'en' ? 'The page turns at midnight' : 'La page tourne à minuit')} /></div>}
        </div>
      </div>
      {(y || tm) && <p className="dx-next">
        {y && <Link href={`/p/${y.slug}`}>{ar ? 'ورقة البارح: ' : (lang === 'en' ? 'Yesterday: ' : 'Hier : ')}<b className="latin">{strip(y.nameLatin)}</b>{ar ? ` · رجع لثمنو ${money(y.priceMinor, lang)}` : (lang === 'en' ? ` · back to ${money(y.priceMinor, lang)}` : ` · retour au prix ${money(y.priceMinor, lang)}`)}</Link>}
        {y && tm && <span aria-hidden> — </span>}
        {tm && <span>{ar ? 'ورقة غدا: ' : (lang === 'en' ? 'Tomorrow: ' : 'Demain : ')}<b>{ar ? `من دار ${tm.brandAr ?? tm.brandLatin}` : (lang === 'en' ? `by ${tm.brandLatin}` : `par ${tm.brandLatin}`)}</b>{tm.note ? (ar ? ` · فيه ريحة ${tm.note.ar}` : (lang === 'en' ? ` · a note of ${tm.note.fr}` : ` · une note de ${tm.note.fr}`)) : ''}</span>}
      </p>}
    </section>
  );
}
