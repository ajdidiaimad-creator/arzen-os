import Link from 'next/link';
import { money, t, type Lang } from '@/lib/i18n';
import { mediaUrl } from './ProductImage';
import { AddToCart } from './AddToCart';
import { Countdown } from './Countdown';
import { floralFor, floralStyle } from '@/lib/floral';

/**
 * «عطر اليوم» spotlight on the home page. When the owner has an approved ARZEN FLASH running today it shows that offer
 * (real reference price, flash price, server countdown, quota). Otherwise it shows the perfume of the day at its normal price.
 */
export function DayPerfume({ p, flash, lang }: { p: any; flash?: any; lang: Lang }) {
  const d = t(lang);
  const ar = lang === 'ar';
  const live = flash && flash.status === 'live' && flash.slug === p?.slug ? flash : null;
  if (!p) return null;
  const sku = p.primary;
  const photo = (p.media ?? []).find((m: any) => m?.key && !String(m.key).startsWith('public/test/'));
  const name = String(p.nameLatin ?? p.nameAr ?? '').replace(new RegExp('^' + (p.brandLatin ?? '') + '\\s+', 'i'), '');
  const desc = (ar ? p.descriptionAr ?? p.descriptionFr : p.descriptionFr ?? p.descriptionAr) as string | null;
  const dateLabel = new Intl.DateTimeFormat(ar ? 'ar-MA' : 'fr-MA', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Casablanca' }).format(new Date(p.serverNow));
  return (
    <section className="container a-sec dp-wrap" id="today" aria-labelledby="dp-h">
      <div className="dp" data-reveal>
        <Link href={`/p/${p.slug}`} className="dp-media floral" style={floralStyle(floralFor(p.theme?.accent, Number(p.id)))} aria-label={name}>
          <span className="fl-petals" aria-hidden />
          {photo && <img className="dp-img" src={mediaUrl(photo)!} alt={name} width={700} height={700} />}
          <span className="dp-stamp"><b>{ar ? 'عطر' : 'Parfum'}</b><b>{ar ? 'اليوم' : 'du jour'}</b></span>
        </Link>
        <div className="dp-info">
          <div className="dp-kicker"><span className="dp-dot" aria-hidden />{live ? 'ARZEN FLASH' : (ar ? 'عطر اليوم' : 'Parfum du jour')} · {dateLabel}</div>
          <Link href={`/brand/${p.brandSlug}`} className="dp-brand">{p.brandLogo ? <img className="dp-brand-logo" src={p.brandLogo} alt={p.brandLatin ?? ''} /> : <>{p.brandLatin}{ar && p.brandAr ? ` · ${p.brandAr}` : ''}</>}</Link>
          <h2 id="dp-h" className="dp-name latin">{name}</h2>
          {ar && p.nameAr && /[\u0600-\u06FF]/.test(p.nameAr) && <div className="dp-sub">{p.nameAr}{sku?.sizeMl ? ` · ${sku.sizeMl}ml` : ''}</div>}
          {desc && <p className="dp-desc">{desc}</p>}
          <div className="dp-price">
            {live ? <><span className="price-old">{money(live.referencePriceMinor, lang)}</span><b>{money(live.flashPriceMinor, lang)}</b></>
              : <>{sku?.compareAtMinor && <span className="price-old">{money(sku.compareAtMinor, lang)}</span>}<b>{money(sku?.priceMinor, lang)}</b></>}
          </div>
          <div className="dp-timer">
            <span>{live ? d.endsIn : (ar ? 'كيتبدّل عطر اليوم بعد' : 'Prochain parfum dans')}</span>
            <Countdown endsAt={live ? live.endsAt : p.changesAt} serverNow={p.serverNow} labels={{ h: d.hours, m: d.minutes, s: d.seconds }} />
          </div>
          {live && <div className="dp-left">{d.remaining}: <b>{live.remaining}</b> {d.units}</div>}
          <div className="dp-actions">
            {live ? <AddToCart skuId={live.skuId} flashCampaignId={live.id} label={d.grab} addedLabel={d.added} disabled={live.remaining <= 0} />
              : <AddToCart skuId={sku.id} label={`${d.addToCart}: ${p.nameLatin}`} addedLabel={d.added} text={d.addToCart} />}
            <Link href={`/p/${p.slug}`} className="a-link">{ar ? 'شوف التفاصيل' : 'Voir le détail'}</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
