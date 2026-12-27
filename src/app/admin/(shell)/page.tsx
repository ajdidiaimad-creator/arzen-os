import Link from 'next/link';
import { requireStaff } from '@/server/http/admin';
import { can } from '@/server/core/actor';
import { moroccoDay } from '@/server/core/clock';
import * as reports from '@/server/reports/service';
import * as ai from '@/server/ai/service';
import * as orders from '@/server/orders/service';
import { CHANNEL, ORDER_STATUS } from '@/lib/admin-labels';
import { mad } from '@/components/admin/ui';
import { pulse } from '@/server/backoffice/pulse';
import { AiChat } from '@/components/admin/AiChat';
import { Num } from '@/components/admin/DashFx';
import { Priorities } from '@/components/admin/Priorities';

function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Africa/Casablanca' }).format(new Date()));
  return h < 12 ? 'صباح الخير' : h < 18 ? 'مساء النور' : 'مساء الخير';
}
const kv = (d: any, key: string) => d?.kpis.find((k: any) => k.key === key && k.available) ?? null;

/** Back-office home (ADR-131): today in four figures, what needs doing now, the latest orders, then the ledger and ARZEN AI. */
export default async function Dashboard({ searchParams }: { searchParams: Promise<{ range?: string; denied?: string }> }) {
  const { actor, sql } = await requireStaff();
  const { range = 'today', denied } = await searchParams;
  const to = moroccoDay();
  const d30 = moroccoDay(new Date(Date.now() - 29 * 86400000));
  const from = range === '7d' ? moroccoDay(new Date(Date.now() - 6 * 86400000)) : range === '30d' ? d30 : to;
  const canSee = can(actor, 'reports.view');
  const [today, month, brief, live, recent] = await Promise.all([
    canSee ? reports.dashboard(sql, actor, { from: to, to }) : null,
    canSee ? reports.dashboard(sql, actor, { from: d30, to }) : null,
    canSee ? ai.briefing(sql, actor) : null,
    pulse(sql, actor).catch(() => null),
    can(actor, 'orders.view') ? orders.listOrders(sql, actor, { limit: 6 }) : null,
  ]);
  const dash = !canSee ? null : range === 'today' ? today : range === '30d' ? month : await reports.dashboard(sql, actor, { from, to });
  const netToday = kv(today, 'net_sales'), net30 = kv(month, 'net_sales');
  // daily average over the 29 days before today (today does not set its own benchmark)
  const avg = net30 && netToday ? Math.round((Number(net30.valueMinor) - Number(netToday.valueMinor)) / 29) : null;
  const todayMinor = netToday ? Number(netToday.valueMinor) : null;
  const ratio = todayMinor != null && avg && avg > 0 ? Math.round((todayMinor / avg) * 100) : null;
  const nOrders = kv(today, 'orders')?.value ?? null, basket = kv(today, 'aov') ? Number(kv(today, 'aov').valueMinor) : null;
  const dayName = new Intl.DateTimeFormat('ar-MA', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Casablanca' }).format(new Date());
  const ledger = (dash?.kpis ?? []).filter((k: any) => range !== 'today' || !['net_sales', 'orders', 'aov'].includes(k.key));
  const q = (extra: string) => `/admin?${extra}`;

  const dh = (m: number) => `${(m / 100).toLocaleString('en-US', { maximumFractionDigits: 0 })} د`;
  const top: { k: string; l: string; v: React.ReactNode; sub: string; href: string; hot?: boolean }[] = [
    ...(canSee ? [{ k: 'sales', l: 'مبيعات اليوم', v: todayMinor == null ? '—' : <Num v={todayMinor} fmt="mad" />, sub: ratio != null ? `${ratio}% من متوسطك اليومي (${dh(avg!)})` : `${nOrders ?? 0} طلب${basket ? ` · معدل السلة ${dh(basket)}` : ''}`, href: `/admin/reports?kpi=net_sales&from=${to}&to=${to}` }] : []),
    ...(live?.ordersNew != null ? [{ k: 'new', l: 'طلبات خاصها تأكيد', v: live.ordersNew, sub: live.ordersNew ? 'اتصل بالزبون وأكد' : 'ما كاين حتى طلب كيتسنى', href: '/admin/orders?status=awaiting_confirmation', hot: live.ordersNew > 0 }] : []),
    ...(live?.toShip != null ? [{ k: 'ship', l: 'طلبات خاصها تخرج', v: live.toShip, sub: live.toShip ? 'مؤكدة وكتسنى الشحن' : 'كلشي خرج', href: '/admin/orders', hot: live.toShip > 0 }] : []),
    ...(live?.lowStock != null ? [{ k: 'low', l: 'عطور قربات تسالي', v: live.lowStock, sub: live.lowStock ? 'سالات ولا بقا منها شوية' : 'المخزون مزيان', href: '/admin/inventory?low=1' }] : []),
  ];

  return (
    <div className="ah">
      <header className="ah-h"><div><h1>{greeting()}{actor.name ? `، ${actor.name}` : ''}</h1><p>{dayName}</p></div>
        <div className="row">{can(actor, 'catalog.edit') && <Link href="/admin/catalog?tab=new" className="btn btn-outline">زيد عطر</Link>}{can(actor, 'pos.sell') && <Link href="/pos" className="btn btn-gold">افتح نقطة البيع</Link>}</div></header>
      {top.length > 0 && <section className="ah-top" aria-label="اليوم">{top.map((x) => <Link key={x.k} href={x.href} className={x.hot ? 'hot' : ''}><span>{x.l}</span><strong>{x.v}</strong><small>{x.sub}</small></Link>)}</section>}
      {denied && <div className="alert alert-warn">ليست لديك صلاحية: {denied}</div>}

      <div className="ah-two"><div className="ah-col">
        {brief && <Priorities tasks={brief.tasks} total={brief.total} />}
        {recent && <section className="hx-card"><div className="hx-card-h"><h2>آخر الطلبات</h2><Link href="/admin/orders" className="ah-all">كل الطلبات</Link></div>
          {recent.length ? <ul className="ah-orders">{recent.map((o: any) => <li key={o.id}><Link href={`/admin/orders?id=${o.id}`}><span><b>{o.name ?? 'زبون المتجر'}</b><small>{o.number} · {o.city ?? CHANNEL[o.channel] ?? o.channel}</small></span><span className="status">{ORDER_STATUS[o.status] ?? o.status}</span><b className="ah-m">{mad(o.total_minor)}</b></Link></li>)}</ul> : <p className="muted">مازال ما وصل حتى طلب.</p>}
        </section>}
        </div><div className="ah-col">
        {dash && <section className="hx-card hx-ledger">
          <div className="hx-card-h"><h2>الأرقام</h2>
            <nav className="chips" aria-label="الفترة">{[['today', 'اليوم'], ['7d', '7 أيام'], ['30d', '30 يوم']].map(([k, l]) => <Link key={k} href={q(`range=${k}`)} className={`chip ${range === k ? 'on' : ''}`}>{l}</Link>)}</nav>
          </div>
          <dl>
            {ledger.map((k: any) => {
              const val = k.unit === 'mad' ? <Num v={Number(k.valueMinor ?? 0)} fmt="mad" /> : k.unit === 'pct' ? <Num v={Number(k.value ?? 0)} fmt="pct" /> : <Num v={Number(k.value ?? 0)} />;
              return (
                <div key={k.key} className={`hx-row${k.available ? '' : ' off'}`}>
                  <dt>{k.label}</dt>
                  <dd>{k.available ? (k.drill ? <Link href={`/admin/reports?kpi=${k.drill.kpi}&from=${from}&to=${to}`}>{val}</Link> : val) : <small>غير متاح: {k.reason}</small>}</dd>
                </div>
              );
            })}
          </dl>
        </section>}
      {can(actor, 'ai.use') && <div className="hx-card hx-ai"><AiChat suggestions={['شحال ربحنا اليوم بعد المصاريف؟', 'شنو أحسن عطر نحطو فـ Flash غدا؟', 'شنو المخزون اللي قرب يسالي؟', 'عطيني ملخص الأسبوع']} /></div>}
      </div></div>
    </div>
  );
}
