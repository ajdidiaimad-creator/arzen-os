import { requireStaff, navFor } from '@/server/http/admin';
import { pulse } from '@/server/backoffice/pulse';
import { StaffProvider } from '@/components/admin/Act';
import { AdminNav } from '@/components/admin/AdminNav';

export const metadata = { title: 'ARZEN OS', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function AdminShell({ children }: { children: React.ReactNode }) {
  const { actor, csrf, sql } = await requireStaff();
  const live = await pulse(sql, actor).catch(() => null);
  return (
    <StaffProvider csrf={csrf}>
      <div className="admin" dir="rtl">
        <AdminNav nav={navFor(actor)} name={actor.name ?? ''} pulse={live} />
        <main id="main">{children}</main>
      </div>
    </StaffProvider>
  );
}
