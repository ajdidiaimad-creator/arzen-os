import { imgSet } from '@/lib/img';
import Link from '@/components/LLink';
import { money, t, type Lang } from '@/lib/i18n';
import { mediaUrl } from './ProductImage';
import { tr } from '@/lib/en';
import { AddToCart } from './AddToCart';
import { Countdown } from './Countdown';
import { DayBar } from './DayBar';
import { DayCountdown } from './DayCountdown';
import { picturedNotes, pictureNameFr } from '@/lib/note-photos';
import '@/app/day-perfume.css';

/**
 * «موديل اليوم»: one watch per day, shown by what is in it (ADR-118, owner's pick), at the owner's daily discount when one is set.
 * When an ARZEN FLASH is live on /flash it shows that offer.
 */
export function DayPerfume({ title, p, flash, lang, page = false }: { /** the owner's own title */ title?: string; p: any; flash?: any; lang: Lang; /** on its own page the title is the page's main heading */ page?: boolean }) {
  if (!p) return null;
  const live = flash && flash.status === 'live' && flash.slug === p.slug ? flash : null;
  if (live) return <FlashDay p={p} live={live} lang={lang} />;
  return <DayInside title={title} p={p} lang={lang} page={page} />;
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
          <Link href={`/p/${p.slug}`} className="dd-stage" aria-label={name}><div className="dd"><div className="dd-in">{photo && <img {...imgSet(mediaUrl(photo)!, '(max-width: 700px) 90vw, 520px', 1200)} alt={name} loading="lazy" />}</div></div></Link>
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

/** No white background to melt into the page on these photos: their own cut-out is used instead. */
const CUTOUT: Record<string, string> = { 'ibraq-emerald-soul-diamond-150ml': '/cutouts/ibraq-emerald-soul-diamond.webp', 'ibraq-ocean-whisper': '/cutouts/ibraq-ocean-whisper.webp' };

/** «شنو فيه اليوم؟» (ADR-118): the day's watch with its declared notes as photos round the bottle, and the owner's one-day price. */
function DayInside({ title, p, lang, page }: { title?: string; p: any; lang: Lang; page: boolean }) {
  const Title = page ? 'h1' : 'h2';
  const d = t(lang);
  const say = (ar: string, fr: string, en: string) => (lang === 'ar' ? ar : lang === 'en' ? en : fr);
  const ar = lang === 'ar';
  const sku = p.primary;
  const photo = (p.media ?? []).find((m: any) => m?.key && !String(m.key).startsWith('public/test/'));
  const cut = CUTOUT[p.slug];
  const name = String(p.nameLatin ?? p.nameAr ?? '').replace(new RegExp('^' + (p.brandLatin ?? '') + '\\s+', 'i'), '');
  const date = new Intl.DateTimeFormat(ar ? 'ar-MA' : lang === 'en' ? 'en-GB' : 'fr-MA', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Casablanca' }).format(new Date(p.serverNow));
  const { shown, rest } = picturedNotes(p.notes);
  const inside = shown.length >= 3; // fewer pictures than that do not make a circle: the bottle stands alone
  const label = (n: any) => (ar ? n.ar : tr(lang, pictureNameFr(n)));
  // a note kept as the supplier wrote it in Arabic has no translation: it is left out of the other languages
  const words = (inside ? rest : [...shown, ...rest]).filter((n) => ar || !/[\u0600-\u06FF]/.test(pictureNameFr(n)));
  const pct = p.discountPct as number | null;
  const price = money(p.dayPriceMinor, lang);
  const y = p.yesterday, tm = p.tomorrow;
  const strip = (x: string) => String(x ?? '').replace(/^\S+\s+/, '');
  return (
    <section className="container a-sec di" id="today" aria-labelledby="dd-h">
      <div className="a-head"><Title id="dd-h">{title ? title : inside ? say('شنو فيه اليوم؟', 'Que contient-il aujourd’hui ?', 'What’s inside today?') : say('موديل اليوم', 'Modèle du jour', 'Watch of the day')}</Title>
        <p>{inside ? `${say('موديل اليوم', 'Modèle du jour', 'Watch of the day')} · ${date}` : date}</p></div>
      {pct ? <p className="di-ribbon"><b>{say('فرصة اليوم فقط', 'Aujourd’hui seulement', 'Today only')}</b><span>{say('الثمن كيرجع عادي مع نص الليل', 'Le prix redevient normal à minuit', 'Back to the regular price at midnight')}</span></p> : null}
      <div className="di-body" data-reveal>
        <div className={`di-stage${inside ? ` n${shown.length}` : ' alone'}`}>
          <span className="di-ring" aria-hidden /><span className="di-disc" aria-hidden />
          <Link href={`/p/${p.slug}`} className={`di-bottle${cut ? ' cut' : ''}`} aria-label={name}>{(cut || photo) && <img {...imgSet(cut ?? mediaUrl(photo)!, '(max-width: 700px) 80vw, 460px', 828)} alt={name} loading="lazy" />}</Link>
          {pct ? <span className="di-seal"><b dir="ltr">−{pct}%</b><small>{say('غير اليوم', 'aujourd’hui', 'today')}</small></span> : null}
          {inside && <ul className="di-notes" aria-label={d.notes}>{shown.map((n) => <li key={n.key}><img src={n.photo} alt="" loading="lazy" /><span>{label(n)}</span></li>)}</ul>}
        </div>
        <div className="di-info">
          {p.brandLogo ? <span className="di-brand"><img {...imgSet(p.brandLogo, '160px', 384)} loading="lazy" alt={p.brandLatin ?? ''} /></span> : <span className="di-brand-t latin">{p.brandLatin}</span>}
          <h3 className="di-name latin">{name}</h3>
          <p className="di-sub">{[ar && /[\u0600-\u06FF]/.test(p.nameAr ?? '') ? p.nameAr : null, sku?.sizeMl ? `${sku.sizeMl}ml` : null].filter(Boolean).join(' · ')}</p>
          {words.length > 0 && <p className="di-more">{inside ? say('وفيه حتى: ', 'Et aussi : ', 'Also inside: ') : ''}{words.map(label).join(ar ? '، ' : ', ')}</p>}
          {pct ? <div className="di-offer">
            <div className="di-prices">
              <span className="di-was"><small>{say('الثمن العادي', 'Prix habituel', 'Regular price')}</small><s>{money(sku?.priceMinor, lang)}</s></span>
              <span className="di-now"><small>{say('ثمن اليوم', 'Prix du jour', 'Today’s price')}</small><b>{price}</b></span>
              <span className="di-saved">{say('كتوفّر', 'Économie', 'You save')}<b>{money(sku.priceMinor - p.dayPriceMinor, lang)}</b></span>
            </div>
            <DayCountdown endsAt={p.changesAt} serverNow={p.serverNow} labels={{ title: say('باقي على نهاية العرض', 'Fin de l’offre dans', 'Offer ends in'), h: d.hours, m: d.minutes, s: d.seconds }} />
          </div> : <p className="di-price"><b>{money(sku?.priceMinor, lang)}</b></p>}
          <div className="di-actions"><AddToCart skuId={sku.id} label={`${d.addToCart}: ${p.nameLatin}`} addedLabel={d.added} text={pct ? say(`خوذو بـ ${price}`, `Je le prends à ${price}`, `I’ll take it for ${price}`) : d.addToCart} />
            <Link href={`/p/${p.slug}`} className="a-link">{say('التفاصيل والنوتات', 'Détails et notes', 'Details and notes')}</Link></div>
          {!pct && <DayBar endsAt={p.changesAt} serverNow={p.serverNow} label={say('موديل جديد مع نص الليل', 'Un nouveau modèle à minuit', 'A new watch at midnight')} />}
        </div>
      </div>
      {(y || tm) && <p className="di-next">
        {y && <Link href={`/p/${y.slug}`}>{say('موديل البارح: ', 'Hier : ', 'Yesterday: ')}<b className="latin">{strip(y.nameLatin)}</b>{pct ? say(` · رجع لثمنو ${money(y.priceMinor, lang)}`, ` · retour au prix ${money(y.priceMinor, lang)}`, ` · back to ${money(y.priceMinor, lang)}`) : ''}</Link>}
        {tm && <span>{say('موديل غدا: ', 'Demain : ', 'Tomorrow: ')}<b>{say(`من دار ${tm.brandAr ?? tm.brandLatin}`, `par ${tm.brandLatin}`, `by ${tm.brandLatin}`)}</b>{tm.note ? say(` · فيه ريحة ${tm.note.ar}`, ` · une note de ${tm.note.fr}`, ` · a note of ${tr(lang, tm.note.fr)}`) : ''}</span>}
      </p>}
    </section>
  );
}
