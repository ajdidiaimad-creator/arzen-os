import { isProduction } from '@/server/core/env';
import { metaFor } from '@/lib/titles';
import Link from '@/components/LLink';
import QRCode from 'qrcode';
import { PrintButton } from '@/components/admin/PrintButton';
import { getSql } from '@/server/core/db';
import { lang as getLang, customerContext } from '@/server/http/context';
import { customerOrders } from '@/server/orders/service';
import * as loyalty from '@/server/loyalty/service';
import * as customers from '@/server/customers/service';
import * as store from '@/server/storefront/service';
import { ReviewForms } from '@/components/ReviewForms';
import { money, t } from '@/lib/i18n';
import { OtpLogin, ConsentToggles, LogoutButton, DataRequests } from '@/components/AccountClient';
import { statusLabel } from '@/components/OrderView';
import { WhatsAppLink } from '@/components/WhatsApp';
import { getConfig } from '@/server/core/config';

const loyaltyTiers = { silver: 'Silver', gold: 'Gold', vip: 'VIP' };
export async function generateMetadata() { return metaFor('account'); }
/** Until codes can be sent by SMS or WhatsApp there is no account to open: say what works today instead of a form that cannot answer. */
async function NoSignIn({ lang }: { lang: 'ar' | 'fr' | 'en' }) {
  const { contact } = await getConfig(getSql(), 'store');
  const L = (a: string, f: string, e: string) => (lang === 'ar' ? a : lang === 'fr' ? f : e);
  return <div className="panel stack">
    <p style={{ margin: 0 }}>{L('ما خاصكش حساب باش تطلب من ARZEN. تبع الطلب ديالك برقم الطلب ورقم الهاتف.', 'Pas besoin de compte pour commander chez ARZEN. Suivez votre commande avec son numéro et votre téléphone.', 'You do not need an account to order from ARZEN. Follow your order with its number and your phone.')}</p>
    <Link href="/track" className="btn btn-gold">{t(lang).trackOrder}</Link>
    <Link href="/shop" className="btn btn-outline">{t(lang).continueShopping}</Link>
    <WhatsAppLink number={contact?.whatsapp} lang={lang} />
  </div>;
}

export default async function Account() {
  const lang = await getLang();
  const d = t(lang);
  const ctx = await customerContext();
  const devVisible = !isProduction();
  if (!ctx.signedIn) return <div className="container page stack" style={{ maxWidth: 480 }}><h1>{d.account}</h1>
    {devVisible || await customers.signInReady(getSql()) ? <OtpLogin lang={lang} devVisible={devVisible} /> : <NoSignIn lang={lang} />}</div>;
  const sql = getSql();
  const id = ctx.actor.customerId!;
  const [c] = await sql`SELECT name, phone_e164, referral_code, tier, tier_expires_at, loyalty_token FROM customers WHERE id = ${id}`;
  const [orders, points, card, consents, favs, credit] = await Promise.all([customerOrders(sql, ctx.actor), loyalty.pointsBalance(sql, id), loyalty.stampCard(sql, id), customers.consents(sql, id), store.favorites(sql, ctx.actor), loyalty.creditBalance(sql, id)]);
  const toReview = await store.reviewable(sql, ctx.actor);
  // R16.01 membership card: the QR holds only an opaque token (no name/phone); the till resolves it on the server.
  // R17.05 share QR: only the public referral code, never the phone.
  const base = process.env.APP_URL ?? '';
  const [memberQr, shareQr] = await Promise.all([
    QRCode.toDataURL(`ARZEN-M:${c.loyalty_token}`, { margin: 1, width: 220 }),
    QRCode.toDataURL(`${base}/r/${c.referral_code}`, { margin: 1, width: 220 }),
  ]);
  const loyaltyCfg = await (await import('@/server/core/config')).getConfig(sql, 'loyalty');
  const ownerTier = ((loyaltyCfg.tiers ?? []) as { code: string; name?: string }[]).find((t) => t.code === c.tier);
  const tierName = ownerTier?.name ?? (loyaltyTiers as Record<string, string>)[c.tier] ?? c.tier;
  return (
    <div className="container page">
      <div className="row between"><h1>{c.name ?? d.account}</h1><LogoutButton label={d.logout} csrf={ctx.csrf} /></div>
      <div className="kpis" style={{ marginBottom: 18 }}>
        {loyaltyCfg.enabled && loyaltyCfg.points_per_mad ? <div className="kpi"><div className="l">{d.points}</div><div className="v">{points.available}</div><div className="u">{lang === 'ar' ? `معلقة: ${points.pending}` : (lang === 'en' ? `Pending: ${points.pending}` : `En attente : ${points.pending}`)}</div></div> : null}
        {card.enabled && <div className="kpi"><div className="l">{d.stamps}</div><div className="v">{card.stamps.length} / {card.required}</div><div className="u">{card.entitlement ? (lang === 'ar' ? 'هدية الطلب السادس متاحة' : (lang === 'en' ? 'Gift available' : 'Cadeau disponible')) : ''}</div></div>}
        <div className="kpi"><div className="l">{lang === 'ar' ? 'رصيدي' : (lang === 'en' ? 'My credit' : 'Mon crédit')}</div><div className="v">{money((credit as any).availableMinor ?? (credit as any).totalMinor ?? 0, lang)}</div></div>
        <div className="kpi"><div className="l">{d.referralCode}</div><div className="v" dir="ltr" style={{ fontSize: 20 }}>{c.referral_code}</div><div className="u">{lang === 'ar' ? 'شاركه مع أصدقائك' : (lang === 'en' ? 'Share it' : 'Partagez-le')}</div></div>
      </div>
      <section className="panel member-card" style={{ marginBottom: 18 }}>
        <div className="row between" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 18 }}>
          <div className="stack" style={{ gap: 6 }}>
            <span className="eyebrow">{lang === 'ar' ? 'بطاقة العضوية' : (lang === 'en' ? 'Member card' : 'Carte de membre')}</span>
            <b style={{ fontSize: 22 }}>ARZEN {tierName}</b>
            <span className="muted">{c.tier_expires_at ? (lang === 'ar' ? `صالحة حتى ${new Date(c.tier_expires_at).toLocaleDateString('fr-MA')}` : (lang === 'en' ? `Valid until ${new Date(c.tier_expires_at).toLocaleDateString('en-GB')}` : `Valable jusqu'au ${new Date(c.tier_expires_at).toLocaleDateString('fr-MA')}`)) : ''}</span>
            <small className="muted">{lang === 'ar' ? 'أظهرها في المتجر ليُسجَّل الشراء في حسابك. لا تحتوي على اسمك أو هاتفك.' : (lang === 'en' ? 'Show it in store. It contains neither your name nor your phone number.' : "Présentez-la en boutique. Elle ne contient ni votre nom ni votre téléphone.")}</small>
            <PrintButton label={lang === 'ar' ? 'طباعة البطاقة' : (lang === 'en' ? 'Print card' : 'Imprimer la carte')} />
          </div>
          <img src={memberQr} alt={lang === 'ar' ? 'رمز بطاقة العضوية' : (lang === 'en' ? 'Member card QR' : 'QR carte de membre')} width={150} height={150} />
          <div className="stack" style={{ gap: 6, alignItems: 'center' }}>
            <img src={shareQr} alt={lang === 'ar' ? 'رمز مشاركة الكود مع صديق' : (lang === 'en' ? 'Referral QR' : 'QR de parrainage')} width={110} height={110} />
            <small className="muted">{lang === 'ar' ? 'شاركها مع صديقك' : (lang === 'en' ? 'Share with a friend' : 'Partagez avec un ami')}</small>
          </div>
        </div>
      </section>
      {toReview.length > 0 && (
        <section className="panel"><h2 style={{ fontSize: 20, marginTop: 0 }}>{lang === 'ar' ? 'قيّم الموديلات اللي شريتي' : (lang === 'en' ? 'Rate your perfumes' : 'Notez vos parfums')}</h2>
          <ReviewForms lines={toReview.map((r: any) => ({ line_id: Number(r.line_id), name: r.name, name_latin: r.name_latin, number: r.number }))} csrf={ctx.csrf} lang={lang} />
        </section>
      )}
      <div className="two-col">
        <section className="panel"><h2 style={{ fontSize: 20, marginTop: 0 }}>{d.myOrders}</h2>
          {orders.length ? <table className="table"><tbody>{orders.map((o) => <tr key={o.id}><td><Link href={`/order/${o.trackingToken}`} dir="ltr">{o.number}</Link></td><td>{statusLabel(o.status, lang)}</td><td>{money(o.totalMinor, lang)}</td></tr>)}</tbody></table> : <p className="muted">—</p>}
        </section>
        <div className="stack">
          <section className="panel"><h2 style={{ fontSize: 20, marginTop: 0 }}>{d.consents}</h2><ConsentToggles lang={lang} initial={consents} csrf={ctx.csrf} /><hr style={{ border: 0, borderTop: '1px solid var(--border)', margin: '14px 0' }} /><DataRequests lang={lang} csrf={ctx.csrf} /></section>
          <section className="panel"><h2 style={{ fontSize: 20, marginTop: 0 }}>{d.favorite}</h2>
            {(favs as any[]).length ? (favs as any[]).map((f: any) => <div key={f.id ?? f.slug}><Link href={`/p/${f.slug}`} className="latin">{f.nameLatin ?? f.name_latin}</Link></div>) : <p className="muted">—</p>}
          </section>
        </div>
      </div>
    </div>
  );
}
