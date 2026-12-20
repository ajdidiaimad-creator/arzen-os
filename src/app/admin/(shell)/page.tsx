import Link from 'next/link';
import { requireStaff } from '@/server/http/admin';
import { can } from '@/server/core/actor';
import { moroccoDay } from '@/server/core/clock';
import * as reports from '@/server/reports/service';
import * as ai from '@/server/ai/service';
import { AiChat } from '@/components/admin/AiChat';
import { mad } from '@/components/admin/ui';

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ range?: string; denied?: string }> }) {
  const { actor, sql } = await requireStaff();
  const { range = 'today', denied } = await searchParams;
  const to = moroccoDay();
  const from = range === '7d' ? moroccoDay(new Date(Date.now() - 6 * 86400000)) : range === '30d' ? moroccoDay(new Date(Date.now() - 29 * 86400000)) : to;
  const dash = can(actor, 'reports.view') ? await reports.dashboard(sql, actor, { from, to }) : null;
  const brief = can(actor, 'reports.view') ? await ai.briefing(sql, actor) : null;
  return (
    <>
      <div className="row between"><h1>صباح الخير {actor.name ?? ''}</h1>
        <nav className="chips">{[['today', 'اليوم'], ['7d', '7 أيام'], ['30d', '30 يوم']].map(([k, l]) => <Link key={k} href={`/admin?range=${k}`} className={`chip ${range === k ? 'on' : ''}`}>{l}</Link>)}</nav>
      </div>
      {denied && <div className="alert alert-warn" style={{ marginBottom: 12 }}>ليست لديك صلاحية: {denied}</div>}
      {dash && <div className="kpis" style={{ marginBottom: 16 }}>
        {dash.kpis.map((k: any) => (
          <div key={k.key} className="kpi">
            <div className="l">{k.label}</div>
            {k.available ? <div className="v">{k.unit === 'mad' ? mad(k.valueMinor) : k.unit === 'pct' ? `${k.value}%` : k.value}</div> : <div className="muted" style={{ fontSize: 13, marginTop: 6 }}>غير متاح: {k.reason}</div>}
            {k.available && k.drill && <Link className="u" href={`/admin/reports?kpi=${k.drill.kpi}&from=${from}&to=${to}`}>التفاصيل ←</Link>}
          </div>
        ))}
      </div>}
      <div className="two-col">
        {brief && <section className="panel stack">
          <h2 style={{ margin: 0, fontSize: 18 }}>أولويات اليوم</h2>
          {brief.tasks.length === 0 && <p className="muted">لا توجد مهام عاجلة.</p>}
          {brief.tasks.map((t: any, i: number) => (
            <Link key={i} href={t.link} className="alert" style={{ display: 'grid', gap: 2 }}>
              <b>{i + 1}. {t.title}</b><span className="muted" style={{ fontSize: 13 }}>{t.reason} · {t.metric}</span>
            </Link>
          ))}
          <small className="muted">المصدر: {brief.source}</small>
        </section>}
        {can(actor, 'ai.use') && <AiChat suggestions={['شحال ربحنا اليوم بعد المصاريف؟', 'شنو أحسن عطر نحطو فـ Flash غدا؟', 'شنو المخزون اللي قرب يسالي؟', 'عطيني ملخص الأسبوع']} />}
      </div>
    </>
  );
}
