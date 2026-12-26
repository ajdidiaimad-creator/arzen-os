import { requireStaff } from '@/server/http/admin';
import { giftEditorState } from '@/server/cms/gift';
import { GiftEditor } from '@/components/admin/GiftEditor';

/** «قسم الهدية»: the home page's gift section — words, look, visibility and the real rewards, with a live preview (ADR-122). */
export default async function Gift() {
  const { actor, sql } = await requireStaff('cms.edit');
  return <GiftEditor state={await giftEditorState(sql, actor)} />;
}
