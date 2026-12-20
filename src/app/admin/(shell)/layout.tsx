import { requireStaff, navFor } from '@/server/http/admin';
import { StaffProvider } from '@/components/admin/Act';
import { AdminNav } from '@/components/admin/AdminNav';

export const metadata = { title: 'ARZEN OS', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function AdminShell({ children }: { children: React.ReactNode }) {
  const { actor, csrf } = await requireStaff();
  return (
    <StaffProvider csrf={csrf}>
      <div className="admin" dir="rtl">
        <AdminNav nav={navFor(actor)} name={actor.name ?? ''} />
        <main id="main">{children}</main>
      </div>
    </StaffProvider>
  );
}
