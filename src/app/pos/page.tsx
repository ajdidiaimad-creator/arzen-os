import { requireStaff } from '@/server/http/admin';
import { cookies } from 'next/headers';
import { TONE_COOKIE, toneOf } from '@/lib/tones';
import { ToneRoot } from '@/components/admin/Tone';
import '@/app/tones.generated.css';
import '@/app/tone.css';
import { can } from '@/server/core/actor';
import { PosApp } from '@/components/pos/PosApp';

export const metadata = { title: 'ARZEN POS', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

/** Point of sale. A register may belong to a shop or to the online branch (one stock sold both ways, as after ADR-114). Registers are limited to the branches where this user may sell; one open shift per user. */
export default async function Pos() {
  const { actor, csrf, sql } = await requireStaff('pos.sell');
  const scope = actor.branchScope.get('pos.sell') ?? actor.branchScope.get('*') ?? null;
  const [open] = await sql`SELECT s.id, s.opened_at, s.branch_id, r.name AS register, b.name_ar AS branch FROM shifts s JOIN registers r ON r.id = s.register_id JOIN branches b ON b.id = s.branch_id
    WHERE s.user_id = ${actor.userId ?? 0} AND s.status = 'open' ORDER BY s.id DESC LIMIT 1`;
  const registers = await sql`SELECT r.id, r.name, b.name_ar AS branch FROM registers r JOIN branches b ON b.id = r.branch_id
    WHERE r.active AND b.active AND b.kind IN ('store', 'online') ${scope ? sql`AND b.id = ANY(${scope})` : sql``}
      AND NOT EXISTS (SELECT 1 FROM shifts s WHERE s.register_id = r.id AND s.status = 'open') ORDER BY b.id, r.id`;
  const brands = await sql`SELECT b.slug, b.name_ar, b.name_latin, m.storage_key AS logo FROM brands b LEFT JOIN media m ON m.id = b.logo_media_id
    WHERE b.published AND EXISTS (SELECT 1 FROM products p JOIN skus s ON s.product_id = p.id WHERE p.brand_id = b.id AND p.status = 'published' AND s.status = 'active' AND s.channel_pos) ORDER BY b.sort, b.id`;
  const [dec] = await sql`SELECT EXISTS (SELECT 1 FROM skus s JOIN products p ON p.id = s.product_id WHERE s.kind = 'decant' AND s.status = 'active' AND s.channel_pos AND s.price_minor IS NOT NULL AND p.status = 'published') AS ok`;
  const tone = toneOf((await cookies()).get(TONE_COOKIE)?.value);
  return (
    <div dir="rtl"><ToneRoot tone={tone}>
      <PosApp wholesale={!!open && can(actor, 'pos.discount.override', Number(open.branch_id))} decants={!!dec.ok} csrf={csrf} me={actor.name ?? ''} brands={brands.map((b: any) => ({ slug: b.slug, nameAr: b.name_ar, nameLatin: b.name_latin, logo: b.logo ? '/media/' + String(b.logo).replace(/^public\//, '') : null }))} shift={open ? { id: Number(open.id), branch: open.branch, register: open.register, openedAt: String(open.opened_at) } : null}
        registers={registers.map((r: any) => ({ id: Number(r.id), name: r.name, branch: r.branch }))} />
    </ToneRoot></div>
  );
}
