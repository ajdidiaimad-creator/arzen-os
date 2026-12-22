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
import { Attention } from '@/components/admin/Attention';
import { TopNav } from '@/components/admin/TopNav';

function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Africa/Casablanca' }).format(new Date()));
  return h < 12 ? 'صباح الخير' : h < 18 ? 'مساء النور' : 'مساء الخير';
}
const kv = (d: any, key: string) => d?.kpis.find((k: any) => k.key === key && k.available) ?? null;

/**
 * Back-office home. Two directions under review (the owner picks one):
 *  ?home=glass (default) — their palace photo behind the whole panel, frosted-glass menu and panels, big quiet numbers;
 *  ?home=gallery — the menu across the top, the palace photo as a wide band with today's figures on its empty wall.
 */
export default async function Dashboard({ searchParams }: { searchParams: Promise<{ range?: string; denied?: string; home?: string }> }) {
  const { actor, sql } = await requireStaff();
  const { range = 'today', denied, home: h } = await searchParams;
  const home = h === 'gallery' ? 'gallery' : 'glass';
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
  // daily average over the 29 days before today (today does not set its own benchmark)
  const avg = net30 && netToday ? Math.round((Number(net30.valueMinor) - Number(netToday.valueMinor)) / 29) : null;
  const todayMinor = netToday ? Number(netToday.valueMinor) : null;
  const ratio = todayMinor != null && avg && avg > 0 ? Math.round((todayMinor / avg) * 100) : null;
  const orders = kv(today, 'orders')?.value ?? null, basket = kv(today, 'aov') ? Number(kv(today, 'aov').valueMinor) : null;
  const dayName = new Intl.DateTimeFormat('ar-MA', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Casablanca' }).format(new Date());
  const ledger = (dash?.kpis ?? []).filter((k: any) => range !== 'today' || !['net_sales', 'orders', 'aov'].includes(k.key));
  const q = (extra: string) => `/admin?${extra}${home === 'gallery' ? '&home=gallery' : ''}`;

  const sales = canSee && (
    <div className="hx-sales">
      <div className="hx-k">مبيعات اليوم الصافية</div>
      <div className="hx-v">{todayMinor == null ? '—' : <Num v={todayMinor} fmt="mad" />}</div>
      <div className="hx-sub">
        {ratio != null ? <><b>{ratio}%</b> من متوسطك اليومي ({(avg! / 100).toLocaleString('en-US', { maximumFractionDigits: 0 })} د)</> : 'المتوسط يبان ملي يكون عندك تاريخ مبيعات'}
        {orders != null && <> · <b>{orders}</b> طلب</>}{basket != null && <> · سلة <b>{(basket / 100).toLocaleString('en-US', { maximumFractionDigits: 0 })} د</b></>}
      </div>
    </div>
  );

  return (
    <div className={`hx hx-${home}`}>
      {home === 'gallery' && <TopNav nav={navFor(actor)} name={actor.name ?? ''} pulse={live} />}
      <nav className="hx-ideas" aria-label="اتجاهات الصفحة الرئيسية">
        <Link href="/admin" className={`chip ${home === 'glass' ? 'on' : ''}`}>1 · الزجاج</Link>
        <Link href="/admin?home=gallery" className={`chip ${home === 'gallery' ? 'on' : ''}`}>2 · الرواق</Link>
      </nav>

      {home === 'glass' ? (
        <section className="hx-hero">
          <p className="hx-date">{dayName}</p>
          <h1>{greeting()}{actor.name ? `، ${actor.name}` : ''}</h1>
          {sales}
        </section>
      ) : (
        <section className="hx-band">
          <div className="hx-band-copy">
            <p className="hx-date">{dayName}</p>
            <h1>{greeting()}{actor.name ? `، ${actor.name}` : ''}</h1>
            {sales}
          </div>
        </section>
      )}
      {denied && <div className="alert alert-warn">ليست لديك صلاحية: {denied}</div>}

      <Attention pulse={live} />

      <div className="hx-two">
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
        {brief && <section className="hx-card stack">
          <div className="hx-card-h"><h2><AIcon name="ai" size={20} /> أولويات اليوم</h2></div>
          {brief.tasks.length === 0 && <p className="muted">لا توجد مهام عاجلة.</p>}
          {brief.tasks.map((t: any, i: number) => (
            <Link key={i} href={t.link} className="dpr"><span className="dpr-n">{i + 1}</span><span><b>{t.title}</b><small>{t.reason} · {t.metric}</small></span></Link>
          ))}
          <small className="muted">المصدر: {brief.source}</small>
        </section>}
      </div>
      {can(actor, 'ai.use') && <div className="hx-card hx-ai"><AiChat suggestions={['شحال ربحنا اليوم بعد المصاريف؟', 'شنو أحسن عطر نحطو فـ Flash غدا؟', 'شنو المخزون اللي قرب يسالي؟', 'عطيني ملخص الأسبوع']} /></div>}
    </div>
  );
}
