import Link from 'next/link';
import { getSql } from '@/server/core/db';
import { lang as getLang, customerContext } from '@/server/http/context';
import { customerOrders } from '@/server/orders/service';
import * as loyalty from '@/server/loyalty/service';
import * as customers from '@/server/customers/service';
import * as store from '@/server/storefront/service';
import { money, t } from '@/lib/i18n';
import { OtpLogin, ConsentToggles, LogoutButton } from '@/components/AccountClient';
import { statusLabel } from '@/components/OrderView';

export const metadata = { title: 'حسابي · Mon compte', robots: { index: false } };
export default async function Account() {
  const lang = await getLang();
  const d = t(lang);
  const ctx = await customerContext();
  if (!ctx.signedIn) return <div className="container page" style={{ maxWidth: 480 }}><h1>{d.login}</h1><OtpLogin lang={lang} devVisible={(process.env.APP_ENV ?? 'development') !== 'production'} /></div>;
  const sql = getSql();
  const id = ctx.actor.customerId!;
  const [c] = await sql`SELECT name, phone_e164, referral_code, tier FROM customers WHERE id = ${id}`;
  const [orders, points, card, consents, favs, credit] = await Promise.all([customerOrders(sql, ctx.actor), loyalty.pointsBalance(sql, id), loyalty.stampCard(sql, id), customers.consents(sql, id), store.favorites(sql, ctx.actor), loyalty.creditBalance(sql, id)]);
  const loyaltyCfg = await (await import('@/server/core/config')).getConfig(sql, 'loyalty');
  return (
    <div className="container page">
      <div className="row between"><h1>{c.name ?? d.account}</h1><LogoutButton label={d.logout} csrf={ctx.csrf} /></div>
      <div className="kpis" style={{ marginBottom: 18 }}>
        {loyaltyCfg.enabled && loyaltyCfg.points_per_mad ? <div className="kpi"><div className="l">{d.points}</div><div className="v">{points.available}</div><div className="u">{lang === 'ar' ? `معلقة: ${points.pending}` : `En attente : ${points.pending}`}</div></div> : null}
        {card.enabled && <div className="kpi"><div className="l">{d.stamps}</div><div className="v">{card.stamps.length} / {card.required}</div><div className="u">{card.entitlement ? (lang === 'ar' ? 'هدية الطلب السادس متاحة' : 'Cadeau disponible') : ''}</div></div>}
        <div className="kpi"><div className="l">{lang === 'ar' ? 'رصيدي' : 'Mon crédit'}</div><div className="v">{money((credit as any).availableMinor ?? (credit as any).totalMinor ?? 0, lang)}</div></div>
        <div className="kpi"><div className="l">{d.referralCode}</div><div className="v" dir="ltr" style={{ fontSize: 20 }}>{c.referral_code}</div><div className="u">{lang === 'ar' ? 'شاركه مع أصدقائك' : 'Partagez-le'}</div></div>
      </div>
      <div className="two-col">
        <section className="panel"><h2 style={{ fontSize: 20, marginTop: 0 }}>{d.myOrders}</h2>
          {orders.length ? <table className="table"><tbody>{orders.map((o) => <tr key={o.id}><td><Link href={`/order/${o.trackingToken}`} dir="ltr">{o.number}</Link></td><td>{statusLabel(o.status, lang)}</td><td>{money(o.totalMinor, lang)}</td></tr>)}</tbody></table> : <p className="muted">—</p>}
        </section>
        <div className="stack">
          <section className="panel"><h2 style={{ fontSize: 20, marginTop: 0 }}>{d.consents}</h2><ConsentToggles lang={lang} initial={consents} csrf={ctx.csrf} /></section>
          <section className="panel"><h2 style={{ fontSize: 20, marginTop: 0 }}>{d.favorite}</h2>
            {(favs as any[]).length ? (favs as any[]).map((f: any) => <div key={f.id ?? f.slug}><Link href={`/p/${f.slug}`} className="latin">{f.nameLatin ?? f.name_latin}</Link></div>) : <p className="muted">—</p>}
          </section>
        </div>
      </div>
    </div>
  );
}
