import { requireStaff, navFor } from '@/server/http/admin';
import { pulse } from '@/server/backoffice/pulse';
import { StaffProvider } from '@/components/admin/Act';
import { TopNav } from '@/components/admin/TopNav';
import { Desk } from '@/components/admin/boards/Desk';
import '@/app/admin.css';
import '@/app/boards.css';

export const metadata = { title: 'ARZEN OS', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function AdminShell({ children }: { children: React.ReactNode }) {
  const { actor, csrf, sql } = await requireStaff();
  const live = await pulse(sql, actor).catch(() => null);
  return (
    <StaffProvider csrf={csrf}>
      <div className="admin admin-rw" dir="rtl">
        <TopNav nav={navFor(actor)} name={actor.name ?? ''} pulse={live} />
        <Desk><main id="main">{children}</main></Desk>
      </div>
    </StaffProvider>
  );
}
