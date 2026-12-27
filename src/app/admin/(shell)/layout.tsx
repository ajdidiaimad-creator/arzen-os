import { Alexandria } from 'next/font/google';
import { requireStaff, navFor } from '@/server/http/admin';
import { pulse } from '@/server/backoffice/pulse';
import { shellLooks } from '@/server/backoffice/live';
import { StaffProvider } from '@/components/admin/Act';
import { LiveShell } from '@/components/admin/live/LiveShell';
import '@/app/admin.css';
import '@/app/live.css';

const alexandria = Alexandria({ subsets: ['arabic', 'latin'], weight: ['400', '500', '600', '700'], variable: '--font-live', display: 'swap', preload: false });
export const metadata = { title: 'ARZEN OS', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function AdminShell({ children }: { children: React.ReactNode }) {
  const { actor, csrf, sql } = await requireStaff();
  const [live, looks] = await Promise.all([pulse(sql, actor).catch(() => null), shellLooks(sql)]);
  return (
    <StaffProvider csrf={csrf}>
      <div className={alexandria.variable}><LiveShell nav={navFor(actor)} name={actor.name ?? ''} pulse={live} looks={looks}>{children}</LiveShell></div>
    </StaffProvider>
  );
}
