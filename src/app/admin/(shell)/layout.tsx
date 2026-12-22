import { cookies } from 'next/headers';
import { requireStaff, navFor } from '@/server/http/admin';
import { pulse } from '@/server/backoffice/pulse';
import { StaffProvider } from '@/components/admin/Act';
import { AdminNav } from '@/components/admin/AdminNav';
import { LOOKS, type Look } from '@/components/admin/look';

export const metadata = { title: 'ARZEN OS', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function AdminShell({ children }: { children: React.ReactNode }) {
  const { actor, csrf, sql } = await requireStaff();
  const c = (await cookies()).get('arzen_admin_look')?.value;
  const look: Look = (LOOKS as readonly string[]).includes(c ?? '') ? (c as Look) : 'atelier';
  const live = await pulse(sql, actor).catch(() => null);
  return (
    <StaffProvider csrf={csrf}>
      <div className="admin" dir="rtl" data-look={look}>
        <AdminNav nav={navFor(actor)} name={actor.name ?? ''} pulse={live} look={look} />
        <main id="main">{children}</main>
      </div>
    </StaffProvider>
  );
}
