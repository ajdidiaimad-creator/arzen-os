import { requireStaff } from '@/server/http/admin';
import { can } from '@/server/core/actor';
import { moroccoDay } from '@/server/core/clock';
import * as reports from '@/server/reports/service';
import * as live from '@/server/backoffice/live';
import { Today } from '@/components/admin/live/Today';

/** «اليوم» (ADR-132): what needs a person now, one job at a time. The figures are one press away, on /admin/numbers. */
export default async function Home({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const { actor, sql } = await requireStaff();
  const { denied } = await searchParams;
  const day = moroccoDay();
  const [jobs, sales, helpers, looks] = await Promise.all([
    live.jobs(sql, actor),
    can(actor, 'reports.view') ? reports.dashboard(sql, actor, { from: day, to: day }) : null,
    live.helpers(sql, actor),
    live.shellLooks(sql),
  ]);
  const net = sales?.kpis.find((k: any) => k.key === 'net_sales' && k.available) as { valueMinor?: number | string } | undefined;
  return <>
    {denied && <p className="lp-denied" role="alert">ما عندكش الصلاحية: {denied}</p>}
    <Today jobs={jobs} salesMinor={net ? Number(net.valueMinor ?? 0) : null} idle={looks[0]} helpers={helpers} />
  </>;
}
