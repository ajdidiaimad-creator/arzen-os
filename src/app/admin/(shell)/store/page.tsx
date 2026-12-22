import { requireStaff } from '@/server/http/admin';
import { can } from '@/server/core/actor';
import { editorState, HOME_SECTIONS } from '@/server/cms/storefront';
import { StoreBuilder } from '@/components/admin/StoreBuilder';

/** «المتجر الإلكتروني»: open the live store and arrange its home page (sections, order, announcement), draft → preview → publish. */
export default async function Store() {
  const { actor, sql } = await requireStaff('cms.edit');
  const st = await editorState(sql);
  const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM products WHERE status = 'published'`;
  return <StoreBuilder state={st} sections={HOME_SECTIONS.map((s) => ({ ...s }))} canPublish={can(actor, 'cms.publish')} published={n} />;
}
