import type { MetadataRoute } from 'next';
import { getSql } from '@/server/core/db';

export const dynamic = 'force-dynamic';
/** Regenerated on each request from published data (products, brands, pages, articles). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.APP_URL ?? 'http://localhost:3000';
  const sql = getSql();
  const [products, brands, pages, articles] = await Promise.all([
    sql`SELECT slug, updated_at FROM products WHERE status = 'published' AND NOT is_test_fixture`,
    sql`SELECT slug FROM brands WHERE published`,
    sql`SELECT p.slug, r.published_at FROM pages p JOIN content_revisions r ON r.entity = 'page' AND r.entity_id = p.id AND r.status = 'published' WHERE p.slug <> 'home'`,
    sql`SELECT slug, published_at FROM articles WHERE status = 'published'`,
  ]);
  const u = (path: string, lastModified?: Date | null, priority = 0.6): MetadataRoute.Sitemap[number] => ({ url: base + path, lastModified: lastModified ?? undefined, priority });
  return [
    u('/', null, 1), u('/shop', null, 0.9), u('/brands', null, 0.7), u('/flash', null, 0.8), u('/discovery', null, 0.7), u('/match', null, 0.6), u('/gift', null, 0.6), u('/build', null, 0.6), u('/blog', null, 0.5),
    ...brands.map((b) => u(`/brand/${b.slug}`, null, 0.7)),
    ...products.map((p) => u(`/p/${p.slug}`, p.updated_at, 0.8)),
    ...pages.map((p) => u(`/page/${p.slug}`, p.published_at, 0.4)),
    ...articles.map((a) => u(`/blog/${a.slug}`, a.published_at, 0.5)),
  ];
}
