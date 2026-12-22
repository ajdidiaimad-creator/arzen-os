import Link from 'next/link';
import { requireStaff } from '@/server/http/admin';
import { can } from '@/server/core/actor';
import { moroccoDay } from '@/server/core/clock';
import * as reports from '@/server/reports/service';
import * as ai from '@/server/ai/service';
import { pulse } from '@/server/backoffice/pulse';
import { AiChat } from '@/components/admin/AiChat';
import { AIcon } from '@/components/admin/Icons';
import { LiveTiles, Num, PointerLight } from '@/components/admin/DashFx';

const KPI_ICON: Record<string, string> = {
  net_sales: 'cash', orders: 'bag', aov: 'trend', gross_profit: 'trend', cod_outstanding: 'shipping', partner_commission_payable: 'partners',
  employee_commission_payable: 'staff', inventory_value: 'box', ad_spend: 'marketing', roas: 'reports', conversion: 'social',
};

function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Africa/Casablanca' }).format(new Date()));
  return h < 12 ? 'صباح الخير' : h < 18 ? 'مساء النور' : 'مساء الخير';
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ range?: string; denied?: string }> }) {
  const { actor, sql } = await requireStaff();
  const { range = 'today', denied } = await searchParams;
  const to = moroccoDay();
  const from = range === '7d' ? moroccoDay(new Date(Date.now() - 6 * 86400000)) : range === '30d' ? moroccoDay(new Date(Date.now() - 29 * 86400000)) : to;
  const dash = can(actor, 'reports.view') ? await reports.dashboard(sql, actor, { from, to }) : null;
  const brief = can(actor, 'reports.view') ? await ai.briefing(sql, actor) : null;
  const live = await pulse(sql, actor).catch(() => null);
  const today = new Intl.DateTimeFormat('ar-MA', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Casablanca' }).format(new Date());
  const actions = [
    { href: '/pos', icon: 'pos', label: 'بيع في المحل', perm: 'pos.sell' },
    { href: '/admin/catalog', icon: 'catalog', label: 'منتج جديد', perm: 'catalog.view' },
    { href: '/admin/promotions', icon: 'flash', label: 'عرض Flash', perm: 'promotions.manage' },
    { href: '/admin/marketing', icon: 'marketing', label: 'حملة رسائل', perm: 'marketing.view' },
    { href: '/admin/lab', icon: 'lab', label: 'تقسيم عطر', perm: 'lab.produce' },
    { href: '/admin/reports', icon: 'reports', label: 'التقارير', perm: 'reports.view' },
  ].filter((a) => can(actor, a.perm));
  return (
    <div className="dh">
      <PointerLight />
      <header className="dh-top">
        <div>
          <p className="dh-date">{today}</p>
          <h1>{greeting()}{actor.name ? `، ${actor.name}` : ''}</h1>
        </div>
        <nav className="chips dh-range" aria-label="الفترة">{[['today', 'اليوم'], ['7d', '7 أيام'], ['30d', '30 يوم']].map(([k, l]) => <Link key={k} href={`/admin?range=${k}`} className={`chip ${range === k ? 'on' : ''}`}>{l}</Link>)}</nav>
      </header>
      {denied && <div className="alert alert-warn">ليست لديك صلاحية: {denied}</div>}

      <LiveTiles initial={live} />

      {dash && <section className="dh-kpis" aria-label="الأرقام">
        {dash.kpis.map((k: any) => (
          <article key={k.key} className={`dk fx${k.available ? '' : ' off'}`}>
            <span className="dk-ic"><AIcon name={KPI_ICON[k.key] ?? 'reports'} size={22} /></span>
            <div className="dk-l">{k.label}</div>
            {k.available
              ? <div className="dk-v">{k.unit === 'mad' ? <Num v={Number(k.valueMinor ?? 0)} fmt="mad" /> : k.unit === 'pct' ? <Num v={Number(k.value ?? 0)} fmt="pct" /> : <Num v={Number(k.value ?? 0)} />}</div>
              : <div className="dk-off">غير متاح: {k.reason}</div>}
            {k.available && k.drill && <Link className="dk-a" href={`/admin/reports?kpi=${k.drill.kpi}&from=${from}&to=${to}`}>التفاصيل ←</Link>}
          </article>
        ))}
      </section>}

      {actions.length > 0 && <section className="dh-acts" aria-label="اختصارات">
        {actions.map((a) => <Link key={a.href} href={a.href} className="da fx"><span className="da-ic"><AIcon name={a.icon} size={26} /></span><span>{a.label}</span></Link>)}
      </section>}

      <div className="dh-two">
        {brief && <section className="dh-card stack">
          <h2><AIcon name="ai" size={20} /> أولويات اليوم</h2>
          {brief.tasks.length === 0 && <p className="muted">لا توجد مهام عاجلة.</p>}
          {brief.tasks.map((t: any, i: number) => (
            <Link key={i} href={t.link} className="dpr">
              <span className="dpr-n">{i + 1}</span><span><b>{t.title}</b><small>{t.reason} · {t.metric}</small></span>
            </Link>
          ))}
          <small className="muted">المصدر: {brief.source}</small>
        </section>}
        {can(actor, 'ai.use') && <AiChat suggestions={['شحال ربحنا اليوم بعد المصاريف؟', 'شنو أحسن عطر نحطو فـ Flash غدا؟', 'شنو المخزون اللي قرب يسالي؟', 'عطيني ملخص الأسبوع']} />}
      </div>
    </div>
  );
}
