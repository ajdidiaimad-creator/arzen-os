/**
 * Puts the first six blog articles (French + Arabic) in the admin as drafts: «الموقع › المقالات». Nothing is published;
 * the owner reads, changes and publishes each one. An article whose address already exists is left as it is, so the
 * script can run again. Usage: DATABASE_URL=… npx tsx scripts/blog-drafts.ts
 */
import { getSql } from '../src/server/core/db';
import { systemActor } from '../src/server/core/actor';
import { createArticle } from '../src/server/cms/service';
import { ARTICLES } from './articles';

async function main() {
  const sql = getSql();
  for (const a of ARTICLES) {
    const [there] = await sql`SELECT 1 FROM articles WHERE slug = ${a.slug}`;
    if (there) { console.log(`= ${a.slug} (already there)`); continue; }
    // the perfumes shown under the article: for that audience by the house's own word; one per house first
    const related = a.gender ? (await sql`SELECT id FROM (SELECT p.id, p.published_at, row_number() OVER (PARTITION BY p.brand_id ORDER BY p.published_at DESC, p.id) AS n FROM products p
      WHERE p.status = 'published' AND NOT p.is_test_fixture AND p.gender = ${a.gender}) x ORDER BY n, published_at DESC, id LIMIT 4`).map((r) => Number(r.id)) : [];
    const { version } = await createArticle(sql, systemActor(), { slug: a.slug, relatedProductIds: related, data: { title: a.title, excerpt: a.excerpt, body: a.body, seo: a.seo } });
    console.log(`+ ${a.slug} (draft v${version}, ${related.length} perfumes)`);
  }
  await sql.end();
}
main().catch((e) => { console.error(e.message); process.exit(1); });
