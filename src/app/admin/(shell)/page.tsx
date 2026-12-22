import Link from 'next/link';
import { requireStaff, navFor } from '@/server/http/admin';
import { can } from '@/server/core/actor';
import { moroccoDay } from '@/server/core/clock';
import * as reports from '@/server/reports/service';
import * as ai from '@/server/ai/service';
import { pulse } from '@/server/backoffice/pulse';
import { AiChat } from '@/components/admin/AiChat';
import { AIcon } from '@/components/admin/Icons';
import { Num } from '@/components/admin/DashFx';
import { Salon } from '@/components/admin/Salon';
import { Palace, Launcher, type Tile } from '@/components/admin/HomeViews';

function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Africa/Casablanca' }).format(new Date()));
  return h < 12 ? 'صباح الخير' : h < 18 ? 'مساء النور' : 'مساء الخير';
}
const kv = (d: any, key: string) => d?.kpis.find((k: any) => k.key === key && k.available) ?? null;

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ range?: string; denied?: string; home?: string }> }) {
  const { actor, sql } = await requireStaff();
  const { range = 'today', denied, home: h } = await searchParams;
  const home = h === 'palace' || h === 'launcher' ? h : 'salon'; // ideas under review; the owner picks one
  const to = moroccoDay();
  const d30 = moroccoDay(new Date(Date.now() - 29 * 86400000));
  const from = range === '7d' ? moroccoDay(new Date(Date.now() - 6 * 86400000)) : range === '30d' ? d30 : to;
  const canSee = can(actor, 'reports.view');
  const [today, month, brief, live] = await Promise.all([
    canSee ? reports.dashboard(sql, actor, { from: to, to }) : null,
    canSee ? reports.dashboard(sql, actor, { from: d30, to }) : null,
    canSee ? ai.briefing(sql, actor) : null,
    pulse(sql, actor).catch(() => null),
  ]);
  const dash = !canSee ? null : range === 'today' ? today : range === '30d' ? month : await reports.dashboard(sql, actor, { from, to });
  const netToday = kv(today, 'net_sales'), net30 = kv(month, 'net_sales');
  // average over the days before today, so today does not pull its own benchmark
  const avg = net30 && netToday ? Math.round((Number(net30.valueMinor) - Number(netToday.valueMinor)) / 29) : null;
  const dayName = new Intl.DateTimeFormat('ar-MA', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Casablanca' }).format(new Date());
  const shelf = [
    { href: '/pos', img: 'register', label: 'بيع في المحل', perm: 'pos.sell' },
    { href: '/admin/catalog', img: 'bottle', label: 'منتج جديد', perm: 'catalog.view' },
    { href: '/admin/promotions', img: 'bolt', label: 'عرض Flash', perm: 'promotions.manage' },
    { href: '/admin/marketing', img: 'megaphone', label: 'حملة رسائل', perm: 'marketing.view' },
    { href: '/admin/lab', img: 'flask', label: 'تقسيم عطر', perm: 'lab.produce' },
    { href: '/admin/finance', img: 'coins', label: 'المالية', perm: 'finance.view' },
    { href: '/admin/reports', img: 'chart', label: 'التقارير', perm: 'reports.view' },
  ].filter((a) => can(actor, a.perm));
  const ledger = (dash?.kpis ?? []).filter((k: any) => !['net_sales', 'orders', 'aov'].includes(k.key) || range !== 'today');
  const sales = { todayMinor: netToday ? Number(netToday.valueMinor) : canSee ? 0 : null, avgMinor: avg && avg > 0 ? avg : null, ordersToday: kv(today, 'orders')?.value ?? null };
  const nav = navFor(actor);
  const allowed = new Set(nav.flatMap((g) => g.items.map((i) => i.href)));
  const tiles: Tile[] = ([
    { href: '/admin/orders', img: 'parcel', label: 'الطلبات', n: 'ordersNew' }, { href: '/admin/shipping', img: 'van', label: 'الشحن', n: 'toShip' },
    { href: '/admin/support', img: 'bell', label: 'خدمة العملاء', n: 'tickets' }, { href: '/admin/inventory', img: 'lowstock', label: 'المخزون', n: 'lowStock', warn: true },
    { href: '/pos', img: 'register', label: 'نقطة البيع' }, { href: '/admin/catalog', img: 'bottle', label: 'الكتالوج' },
    { href: '/admin/promotions', img: 'bolt', label: 'Flash والعروض' }, { href: '/admin/marketing', img: 'megaphone', label: 'الحملات' },
    { href: '/admin/lab', img: 'flask', label: 'مختبر التقسيمات' }, { href: '/admin/finance', img: 'coins', label: 'المالية' }, { href: '/admin/reports', img: 'chart', label: 'التقارير' },
  ] as Tile[]).filter((t) => allowed.has(t.href));
  return (
    <div className={`sl sl-home-${home}`}>
      <nav className="sl-ideas" aria-label="أفكار الصفحة الرئيسية">{[['salon', '1 · الصالون'], ['palace', '2 · القصر'], ['launcher', '3 · المنصة']].map(([k, l]) => <Link key={k} href={`/admin?home=${k}`} className={`chip ${home === k ? 'on' : ''}`}>{l}</Link>)}</nav>
      {home !== 'launcher' && <header className="sl-top">
        <div><p className="sl-date">{dayName}</p><h1>{greeting()}{actor.name ? `، ${actor.name}` : ''}</h1></div>
      </header>}
      {denied && <div className="alert alert-warn">ليست لديك صلاحية: {denied}</div>}

      {home === 'salon' && <Salon pulse={live} todayMinor={sales.todayMinor} avgMinor={sales.avgMinor}
        ordersToday={sales.ordersToday} basketMinor={kv(today, 'aov') ? Number(kv(today, 'aov').valueMinor) : null} />}
      {home === 'palace' && <Palace pulse={live} sales={sales} />}
      {home === 'launcher' && <Launcher pulse={live} sales={sales} tiles={tiles} nav={nav} name={actor.name ?? ''} />}

      {home !== 'launcher' && shelf.length > 0 && <nav className={`sl-shelf${home === 'palace' ? ' sl-shelf-line' : ''}`} aria-label="اختصارات">
        {shelf.map((a) => <Link key={a.href} href={a.href} className="sl-item"><span className="sl-item-img"><img src={`/admin3d/${a.img}.webp`} alt="" width={120} height={120} /></span><span>{a.label}</span></Link>)}
      </nav>}

      <div className="sl-two">
        {dash && <section className="sl-card sl-ledger">
          <div className="sl-card-h"><h2>دفتر الأرقام</h2>
            <nav className="chips" aria-label="الفترة">{[['today', 'اليوم'], ['7d', '7 أيام'], ['30d', '30 يوم']].map(([k, l]) => <Link key={k} href={`/admin?range=${k}${home !== 'salon' ? `&home=${home}` : ''}`} className={`chip ${range === k ? 'on' : ''}`}>{l}</Link>)}</nav>
          </div>
          <dl>
            {ledger.map((k: any) => (
              <div key={k.key} className={`sl-row${k.available ? '' : ' off'}`}>
                <dt>{k.label}</dt>
                <dd>{k.available
                  ? (k.drill ? <Link href={`/admin/reports?kpi=${k.drill.kpi}&from=${from}&to=${to}`}>{k.unit === 'mad' ? <Num v={Number(k.valueMinor ?? 0)} fmt="mad" /> : k.unit === 'pct' ? <Num v={Number(k.value ?? 0)} fmt="pct" /> : <Num v={Number(k.value ?? 0)} />}</Link>
                    : (k.unit === 'mad' ? <Num v={Number(k.valueMinor ?? 0)} fmt="mad" /> : <Num v={Number(k.value ?? 0)} />))
                  : <small>غير متاح: {k.reason}</small>}</dd>
              </div>
            ))}
          </dl>
        </section>}
        {brief && <section className="sl-card stack">
          <div className="sl-card-h"><h2><AIcon name="ai" size={20} /> أولويات اليوم</h2></div>
          {brief.tasks.length === 0 && <p className="muted">لا توجد مهام عاجلة.</p>}
          {brief.tasks.map((t: any, i: number) => (
            <Link key={i} href={t.link} className="dpr"><span className="dpr-n">{i + 1}</span><span><b>{t.title}</b><small>{t.reason} · {t.metric}</small></span></Link>
          ))}
          <small className="muted">المصدر: {brief.source}</small>
        </section>}
      </div>
      {can(actor, 'ai.use') && <AiChat suggestions={['شحال ربحنا اليوم بعد المصاريف؟', 'شنو أحسن عطر نحطو فـ Flash غدا؟', 'شنو المخزون اللي قرب يسالي؟', 'عطيني ملخص الأسبوع']} />}
    </div>
  );
}
