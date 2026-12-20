import { requireStaff } from '@/server/http/admin';
import { PosApp } from '@/components/pos/PosApp';

export const metadata = { title: 'ARZEN POS', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

/** Point of sale. Registers are limited to the branches where this user may sell; one open shift per user. */
export default async function Pos() {
  const { actor, csrf, sql } = await requireStaff('pos.sell');
  const scope = actor.branchScope.get('pos.sell') ?? actor.branchScope.get('*') ?? null;
  const [open] = await sql`SELECT s.id, s.opened_at, r.name AS register, b.name_ar AS branch FROM shifts s JOIN registers r ON r.id = s.register_id JOIN branches b ON b.id = s.branch_id
    WHERE s.user_id = ${actor.userId ?? 0} AND s.status = 'open' ORDER BY s.id DESC LIMIT 1`;
  const registers = await sql`SELECT r.id, r.name, b.name_ar AS branch FROM registers r JOIN branches b ON b.id = r.branch_id
    WHERE r.active AND b.active AND b.kind = 'store' ${scope ? sql`AND b.id = ANY(${scope})` : sql``}
      AND NOT EXISTS (SELECT 1 FROM shifts s WHERE s.register_id = r.id AND s.status = 'open') ORDER BY b.id, r.id`;
  return (
    <div dir="rtl">
      <PosApp csrf={csrf} me={actor.name ?? ''} shift={open ? { id: Number(open.id), branch: open.branch, register: open.register, openedAt: String(open.opened_at) } : null}
        registers={registers.map((r: any) => ({ id: Number(r.id), name: r.name, branch: r.branch }))} />
    </div>
  );
}
