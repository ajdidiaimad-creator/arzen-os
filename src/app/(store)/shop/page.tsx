import { metaFor } from '@/lib/titles';
import { ShopView, type ShopParams } from '@/components/ShopView';
import { shopHref } from '@/lib/old-urls';

const FACETS = ['brand', 'mood', 'note', 'gender', 'type', 'bag', 'min', 'q', 'stock', 'max', 'sort'] as const;
type Props = { searchParams: Promise<ShopParams> };

/** One indexable address per listing: the plain shop and its pages. Filters, sorting and searches stay out of the index (links followed); a brand filter points to the brand page. */
export async function generateMetadata({ searchParams }: Props) {
  const sp = await searchParams;
  const used = FACETS.filter((k) => sp[k]);
  const page = /^\d{1,3}$/.test(sp.page ?? '') && Number(sp.page) > 1 ? sp.page : undefined;
  if (!used.length) return metaFor('shop', { path: shopHref({ page }), page: page ? Number(page) : undefined });
  if (used.length === 1 && used[0] === 'brand' && !page && /^[a-z0-9-]{1,60}$/.test(sp.brand!)) return metaFor('shop', { path: `/brand/${sp.brand}` });
  return metaFor('shop', { path: shopHref({ ...Object.fromEntries(used.map((k) => [k, sp[k]])), page }), index: false });
}
export default async function Shop({ searchParams }: Props) { return <ShopView sp={await searchParams} />; }
