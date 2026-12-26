import type { MetadataRoute } from 'next';
import { getSql } from '@/server/core/db';
import { decantsOnSale } from '@/server/discovery/service';
import { liveCategories } from '@/server/seo/categories';
import { hreflangs, withoutEnglish, type SeoLang } from '@/lib/seo';

export const dynamic = 'force-dynamic';
/** Regenerated on each request from published data (categories, products with their photos, brands, pages, articles). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.APP_URL ?? 'http://localhost:3000';
  const sql = getSql();
  const [products, brands, pages, articles, cats] = await Promise.all([
    sql`SELECT p.slug, p.updated_at, (SELECT array_agg(m.storage_key ORDER BY pm.sort) FROM product_media pm JOIN media m ON m.id = pm.media_id WHERE pm.product_id = p.id AND NOT m.is_private AND m.mime LIKE 'image/%') AS photos
      FROM products p JOIN brands b ON b.id = p.brand_id WHERE p.status = 'published' AND b.published AND NOT p.is_test_fixture ORDER BY p.id`,
    sql`SELECT slug FROM brands b WHERE published AND EXISTS (SELECT 1 FROM products p WHERE p.brand_id = b.id AND p.status = 'published') ORDER BY sort, id`,
    sql`SELECT p.slug, r.published_at FROM pages p JOIN content_revisions r ON r.entity = 'page' AND r.entity_id = p.id AND r.status = 'published' WHERE p.slug <> 'home'`,
    sql`SELECT slug, published_at FROM articles WHERE status = 'published'`,
    liveCategories(sql),
  ]);
  const decants = await decantsOnSale(sql);
  // every page in its three addresses (French at the root, /ar, /en), each listing the others as hreflang alternates
  const u = (path: string, lastModified?: Date | null, images?: string[]): MetadataRoute.Sitemap => {
    const languages = hreflangs(path, base);
    return ([['fr', 'fr-MA'], ['ar', 'ar-MA'], ['en', 'en']] as [SeoLang, string][]).map(([, code]) => ({ url: languages[code], lastModified: lastModified ?? undefined, alternates: { languages }, ...(images?.length ? { images } : {}) }));
  };
  const photo = (k: string) => `${base}/media/${k.replace(/^public\//, '')}`;
  return [
    ...u('/'), ...u('/shop'), ...cats.flatMap((c) => u(`/${c.slug}`)), ...u('/brands'), ...u('/flash'), ...(decants ? u('/discovery') : []), ...u('/match'), ...u('/gift'), ...u('/build'), ...u('/twin'),
    ...brands.flatMap((b) => u(`/brand/${b.slug}`)),
    ...products.flatMap((p) => u(`/p/${p.slug}`, p.updated_at, ((p.photos ?? []) as string[]).filter((k) => !k.startsWith('public/test/')).slice(0, 5).map(photo))),
    ...(articles.length ? u('/blog') : []), ...articles.flatMap((a) => u(`/blog/${a.slug}`, a.published_at).filter((x) => x.url !== `${base}/en/blog/${a.slug}`).map((x) => ({ ...x, alternates: { languages: withoutEnglish(hreflangs(`/blog/${a.slug}`, base)) } }))),
    ...pages.flatMap((p) => u(`/page/${p.slug}`, p.published_at)), ...u('/wholesale'), ...u('/partners/apply'),
  ];
}
