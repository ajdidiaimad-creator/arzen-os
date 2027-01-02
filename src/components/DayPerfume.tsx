import { imgSet } from '@/lib/img';
import Link from '@/components/LLink';
import { money, t, type Lang } from '@/lib/i18n';
import { specRows } from '@/lib/specs';
import { kindLabel } from '@/lib/product-text';
import { mediaUrl } from './ProductImage';
import { AddToCart } from './AddToCart';
import { DayRing } from './watch/Dial';
import { WatchArt } from './watch/WatchArt';

/**
 * «ساعة اليوم»: one watch per day, at the owner's daily discount when one is set. Sixty marks round the photo go out as the day passes.
 * When an ARZEN FLASH is live on the same watch, its own price, end and quantity are shown instead.
 */
export function DayPerfume({ title, p, flash, lang, page = false }: { /** the owner's own title */ title?: string; p: any; flash?: any; lang: Lang; /** on its own page the title is the page's main heading */ page?: boolean }) {
  if (!p) return null;
  const d = t(lang), ar = lang === 'ar', say = (a: string, f: string, e: string) => (ar ? a : lang === 'en' ? e : f);
  const live = flash && flash.status === 'live' && flash.slug === p.slug ? flash : null;
  const sku = p.primary, pct = live ? null : (p.discountPct as number | null);
  const photo = (p.media ?? []).find((m: any) => m?.key && !String(m.key).startsWith('public/test/'));
  const latin = String(p.nameLatin ?? p.nameAr ?? '').replace(new RegExp('^' + (p.brandLatin ?? '') + '\\s+', 'i'), '');
  const name = ar && /[\u0600-\u06FF]/.test(p.nameAr ?? '') ? p.nameAr : latin;
  const now = live ? live.flashPriceMinor : pct ? p.dayPriceMinor : sku?.priceMinor, was = live ? live.referencePriceMinor : pct ? sku?.priceMinor : null;
  const date = new Intl.DateTimeFormat(ar ? 'ar-MA' : lang === 'en' ? 'en-GB' : 'fr-MA', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Casablanca' }).format(new Date(p.serverNow));
  const Title = page ? 'h1' : 'h2', Name = page ? 'h2' : 'h3';
  const specs = specRows(p.specs, lang).slice(0, 4);
  const y = p.yesterday, tm = p.tomorrow;
  return (
    <section className="wt-sec wt-day" id="today" aria-labelledby="dd-h">
      <div className="container">
        <div className="wt-head"><Title id="dd-h">{title || say('ساعة اليوم', 'La montre du jour', 'Watch of the day')}</Title><p>{date}</p></div>
        <div className="wt-day-b">
          <DayRing endsAt={live ? live.endsAt : p.changesAt} now={p.serverNow} units={[d.hours, d.minutes, d.seconds]} label={pct || live ? say('باقي على نهاية الثمن', 'Fin du prix dans', 'Price ends in') : say('كتبدل من هنا', 'Change dans', 'Changes in')}>
            <Link href={`/p/${p.slug}`} className="wt-day-i" aria-label={name}>{photo ? <img {...imgSet(mediaUrl(photo)!, '(max-width: 700px) 70vw, 420px', 828)} alt="" loading="lazy" /> : <WatchArt label={name} />}</Link>
          </DayRing>
          <div className="wt-day-t">
            <p className="wt-brand latin">{p.brandLatin}</p>
            <Name>{name}</Name>
            <p className="wt-sub">{kindLabel(p, lang)}{name !== latin && <> · <bdi className="latin">{latin}</bdi></>}</p>
            {specs.length > 0 && <dl className="wt-specs">{specs.map((x) => <div key={x.k}><dt>{x.label}</dt><dd>{x.value}</dd></div>)}</dl>}
            <p className="wt-price"><b>{money(now, lang)}</b>{was ? <s>{money(was, lang)}</s> : null}{pct ? <em dir="ltr">−{pct}%</em> : null}</p>
            {live && <p className="wt-sub">{d.remaining}: <b>{live.remaining}</b> {d.units}</p>}
            <div className="wt-acts">
              {live ? <AddToCart skuId={live.skuId} flashCampaignId={live.id} label={d.grab} addedLabel={d.added} disabled={live.remaining <= 0} /> : <AddToCart skuId={sku.id} label={`${d.addToCart}: ${p.nameLatin}`} addedLabel={d.added} text={d.addToCart} />}
              <Link href={`/p/${p.slug}`} className="wt-link">{say('شوف التفاصيل', 'Voir les détails', 'See the details')}</Link>
            </div>
            {(y || tm) && <p className="wt-next">
              {y && <Link href={`/p/${y.slug}`}>{say('البارح: ', 'Hier : ', 'Yesterday: ')}<bdi className="latin">{y.nameLatin}</bdi></Link>}
              {tm && <span>{say(`غدا: ساعة من ${tm.brandAr ?? tm.brandLatin}`, `Demain : une ${tm.brandLatin}`, `Tomorrow: a ${tm.brandLatin}`)}</span>}
            </p>}
          </div>
        </div>
      </div>
    </section>
  );
}
