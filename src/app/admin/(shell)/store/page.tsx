import { requireStaff } from '@/server/http/admin';
import { can } from '@/server/core/actor';
import { editorState, HOME_SECTIONS } from '@/server/cms/storefront';
import { winterChoices } from '@/server/storefront/home-sections';
import { StoreBuilder } from '@/components/admin/StoreBuilder';

/** «المتجر الإلكتروني»: open the live store and arrange its home page (sections, order, announcement), draft → preview → publish. */
export default async function Store() {
  const { actor, sql, csrf } = await requireStaff('cms.edit');
  const st = await editorState(sql);
  const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM products WHERE status = 'published'`;
  const media = (await sql`SELECT storage_key, COALESCE(alt_ar, filename) AS alt FROM media WHERE is_private = false AND is_test_fixture = false AND mime LIKE 'image/%' AND COALESCE(width, 0) >= 900 ORDER BY id DESC LIMIT 60`)
    .map((m: any) => ({ url: '/media/' + String(m.storage_key).replace(/^public\//, ''), alt: m.alt ?? '' }));
  return <StoreBuilder bottles={await winterChoices(sql)} media={media} csrf={csrf} state={st} sections={HOME_SECTIONS.map((s) => ({ ...s }))} canPublish={can(actor, 'cms.publish')} published={n} />;
}
