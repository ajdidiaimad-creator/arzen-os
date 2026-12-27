import { requireStaff } from '@/server/http/admin';
import { editorState } from '@/server/loyalty/tombola';
import { TombolaEditor } from '@/components/admin/TombolaEditor';

/** «الطومبولا»: who earns a pick, and the three gifts in the boxes (ADR-135). */
export default async function Tombola() {
  const { actor, sql } = await requireStaff('loyalty.manage');
  return <TombolaEditor state={await editorState(sql, actor)} />;
}
