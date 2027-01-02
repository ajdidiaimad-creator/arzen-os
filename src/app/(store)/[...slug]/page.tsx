import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getSql } from '@/server/core/db';
import { lang as getLang } from '@/server/http/context';
import { redirectIfMoved } from '@/server/seo/redirects';
import { categoryQuery, liveCategories } from '@/server/seo/categories';
import { listProducts } from '@/server/catalog/service';
import { publicDeliveryInfo } from '@/server/shipping/service';
import { categoryDescription } from '@/lib/categories';
import { pick } from '@/lib/home-sections';
import { pageMeta } from '@/lib/seo';
import { ShopView, type ShopParams } from '@/components/ShopView';

/**
 * Every store address without a page of its own: the category pages (/parfum-homme, …), then the owner's redirects and
 * renamed addresses, then 404.
 */
type Props = { params: Promise<{ slug: string[] }>; searchParams: Promise<ShopParams> };
async function resolve({ params }: Props) {
  const { slug } = await params;
  return slug.length === 1 ? (await liveCategories(getSql(), 1)).find((c) => c.slug === slug[0]) : undefined;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const cat = await resolve(props);
  if (!cat) return { robots: { index: false, follow: true } };
  const lang = await getLang(), sp = await props.searchParams, sql = getSql();
  const page = /^\d{1,3}$/.test(sp.page ?? '') && Number(sp.page) > 1 ? Number(sp.page) : null;
  const res = await listProducts(sql, categoryQuery(cat.filter));
  const title = pick(cat.title, lang) + (page ? ` — ${lang === 'ar' ? 'الصفحة' : 'page'} ${page}` : '');
  return pageMeta({ path: `/${cat.slug}${page ? `?page=${page}` : ''}`, lang, title, index: !sp.sort && res.total > 1,
    description: page ? undefined : categoryDescription(cat, { ...res, delivery: await publicDeliveryInfo(sql) }, lang) });
}

export default async function StorePath(props: Props) {
  const cat = await resolve(props);
  if (cat) return <ShopView sp={await props.searchParams} cat={cat} />;
  const { slug } = await props.params;
  await redirectIfMoved(getSql(), '/' + slug.map((s) => decodeURIComponent(s)).join('/'), await getLang());
  notFound();
}
