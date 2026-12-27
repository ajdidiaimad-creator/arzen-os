import { cookies } from 'next/headers';
import { requireStaff, navFor } from '@/server/http/admin';
import { pulse } from '@/server/backoffice/pulse';
import { StaffProvider } from '@/components/admin/Act';
import { SideNav } from '@/components/admin/SideNav';
import '@/app/admin.css';

export const metadata = { title: 'ARZEN OS', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function AdminShell({ children }: { children: React.ReactNode }) {
  const { actor, csrf, sql } = await requireStaff();
  const live = await pulse(sql, actor).catch(() => null);
  const look = (await cookies()).get('arzen_admin_look')?.value === 'light' ? 'light' : 'ink';
  return (
    <StaffProvider csrf={csrf}>
      <div className="admin ad" data-look={look} dir="rtl">
        <SideNav nav={navFor(actor)} name={actor.name ?? ''} pulse={live} />
        <main id="main">{children}</main>
      </div>
    </StaffProvider>
  );
}
