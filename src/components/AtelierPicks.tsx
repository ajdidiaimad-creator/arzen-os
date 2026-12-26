import { imgSet } from '@/lib/img';
import Link from '@/components/LLink';
import { money, t, type Lang } from '@/lib/i18n';
import { mediaUrl } from './ProductImage';
import { AddToCart } from './AddToCart';
import { nowPrice, wasPrice } from '@/lib/price';

/**
 * «اختيارات الأتولييه» as gold frames (ADR-043, owner's pick): eight perfumes with real photos, alternating houses,
 * each in a cream frame with a gold hairline; real prices and stock; a light round add button.
 */
type P = any;
function photoOf(p: P) { const m = (p.media ?? []).find((x: any) => x?.key && !String(x.key).startsWith('public/test/')); return m ? mediaUrl(m) : null; }
function nameOf(p: P) { return String(p.nameLatin ?? '').replace(new RegExp('^' + (p.brandLatin ?? '') + '\\s+', 'i'), ''); }

function Pick({ p, lang }: { p: P; lang: Lang }) {
  const d = t(lang);
  const sku = p.primary;
  const img = photoOf(p);
  // same rule as every other card: the Arabic store leads with the Arabic name
  const arName = lang === 'ar' && p.nameAr && /[\u0600-\u06FF]/.test(p.nameAr) ? p.nameAr : null;
  const soldOut = !(sku && sku.available > 0);
  return (
    <article className="ap">
      <Link href={`/p/${p.slug}`} className="ap-media" aria-label={nameOf(p)}>
        {img ? <img {...imgSet(img, '(max-width: 700px) 62vw, 320px', 640)} alt={nameOf(p)} loading="lazy" width={500} height={500} /> : <span className="ap-ph" />}
      </Link>
      <div className="ap-body">
        <div className="ap-txt">
          {p.brandLatin && <small className="ap-brand">{p.brandLatin}</small>}
          <Link href={`/p/${p.slug}`} className={`ap-name${arName ? '' : ' latin'}`}>{arName ?? nameOf(p)}</Link>
          <span className="ap-price">{sku && wasPrice(sku) && <s>{money(wasPrice(sku), lang)}</s>}{money(sku && nowPrice(sku), lang)}</span>
        </div>
        {!soldOut ? <span className="ap-add"><AddToCart icon skuId={sku.id} label={`${d.addToCart}: ${p.nameLatin}`} addedLabel={d.added} /></span> : <small className="ap-out">{d.outOfStock}</small>}
      </div>
    </article>
  );
}

export function AtelierPicks({ items: all, lang }: { items: P[]; lang: Lang }) {
  // the shelf shows perfumes with a real photo first (no empty placeholders on the home page)
  const withPhoto = all.filter((p) => photoOf(p));
  const groups = new Map<string, P[]>();
  for (const p of withPhoto) { const b = p.brandLatin ?? ''; if (!groups.has(b)) groups.set(b, []); groups.get(b)!.push(p); }
  const mixed: P[] = [];
  // real best-seller order once there are sales; until then alternate the houses so the shelf shows all of them
  if (withPhoto.some((p) => p.sold > 0)) mixed.push(...withPhoto);
  else for (let i = 0; mixed.length < withPhoto.length; i++) for (const g of groups.values()) if (g[i]) mixed.push(g[i]);
  const items = [...mixed, ...all.filter((p) => !photoOf(p))].slice(0, 8);
  return <div className="container ap-frames">{items.map((p) => <Pick key={p.id} p={p} lang={lang} />)}</div>;
}
