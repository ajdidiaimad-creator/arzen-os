import Link from 'next/link';
import { requireStaff } from '@/server/http/admin';
import * as wholesale from '@/server/wholesale/service';
import { getConfig } from '@/server/core/config';
import { Act } from '@/components/admin/Act';
import { ConfigBlock } from '@/components/admin/ConfigBlock';
import { Table, Section, Tabs, mad, dt } from '@/components/admin/ui';
import { WholesaleQuote } from '@/components/admin/WholesaleQuote';

const ST: Record<string, string> = { sent: 'جديد', accepted: 'مقبول', rejected: 'مرفوض', converted: 'تحوّل لطلب', draft: 'مسودة' };

/** Wholesale (R18.05): shops with wholesale on, quote requests → accept / reject → order, per-SKU prices, tiers & minimum, preview of the shop view. */
export default async function Wholesale({ searchParams }: { searchParams: Promise<{ tab?: string; as?: string }> }) {
  const { actor, sql } = await requireStaff('partners.manage');
  const sp = await searchParams;
  const tab = sp.tab ?? 'quotes';
  const cfg = await getConfig(sql, 'wholesale');
  const mods = await getConfig(sql, 'modules');
  return (
    <>
      <h1>البيع بالجملة</h1>
      {!mods.wholesale && <div className="alert alert-error">وحدة الجملة موقوفة في الإعدادات (modules.wholesale).</div>}
      {cfg.trial && <div className="alert">الشرائح الحالية تجريبية (DEMO) — حدد خصم الجملة والحد الأدنى الحقيقيين في «الشرائح والحد الأدنى».</div>}
      <Tabs base="/admin/wholesale" current={tab} tabs={[['quotes', 'طلبات عروض السعر'], ['shops', 'المحلات'], ['prices', 'أسعار خاصة لكل منتج'], ['rules', 'الشرائح والحد الأدنى'], ['preview', 'كيف يراها المحل']]} />
      {tab === 'quotes' && <Quotes actor={actor} sql={sql} terms={cfg.payment_terms ?? []} />}
      {tab === 'shops' && <Shops actor={actor} sql={sql} />}
      {tab === 'prices' && <Prices sql={sql} />}
      {tab === 'rules' && <ConfigBlock sql={sql} k="wholesale" title="شرائح الجملة" help="tiers: لائحة {min_qty, bps} — من min_qty قطعة فالطلب (مجموع القطع) كيتطبق خصم bps على ثمن التقسيط (1000 = 10%). min_order_qty: أقل عدد قطع فالطلب. min_order_minor: أقل مبلغ (بالسنتيم، اختياري). payment_terms: طرق الدفع المقترحة. trial: true = قيم تجريبية. السعر عمره ما كينزل تحت التكلفة، وثمن التقسيط ما كيتبدلش." />}
      {tab === 'preview' && <Preview actor={actor} sql={sql} as={sp.as ? Number(sp.as) : null} />}
    </>
  );
}

async function Quotes({ actor, sql, terms }: any) {
  const rows = await wholesale.listQuotes(sql, actor);
  const [web] = await sql`SELECT id FROM branches WHERE kind = 'online' ORDER BY id LIMIT 1`;
  const branches = await sql`SELECT id, name_ar FROM branches ORDER BY (kind = 'online') DESC, id`;
  return (
    <Section title="طلبات عروض السعر">
      <Table rows={rows} cols={[['#', (r) => r.id], ['المحل', (r) => r.partner], ['المدينة', (r) => r.city ?? ''], ['التاريخ', (r) => dt(r.at)],
        ['المنتجات', (r) => <span>{r.lines.map((l: any) => `${l.name}${l.sizeMl ? ` ${l.sizeMl}ml` : ''} × ${l.qty}`).join(' · ')}{r.note ? <><br /><span className="muted">{r.note}</span></> : null}</span>],
        ['المجموع', (r) => mad(r.totalMinor)], ['الحالة', (r) => ST[r.status] ?? r.status], ['الدفع', (r) => r.terms ?? ''],
        ['', (r) => r.status === 'sent' ? (<div className="stack" style={{ gap: 6 }}>
          <Act route="admin/wholesale/decide" fixed={{ id: r.id, decision: 'accepted' }} label="قبول" inline small fields={[{ name: 'terms', label: 'الدفع', required: true, type: 'select', options: [...terms.map((t: string) => [t, t]), ['أخرى (اتفاق خاص)', 'أخرى (اتفاق خاص)']] }]} />
          <Act route="admin/wholesale/decide" fixed={{ id: r.id, decision: 'rejected' }} label="رفض" kind="danger" inline small />
        </div>) : r.status === 'accepted' ? (
          <Act route="admin/wholesale/convert" fixed={{ id: r.id }} label="تحويل لطلب" inline small fields={[{ name: 'branchId', label: 'المخزن', type: 'select', required: true, def: web ? String(web.id) : undefined, options: branches.map((b: any) => [String(b.id), b.name_ar]) }, { name: 'paymentMethod', label: 'الدفع', type: 'select', required: true, options: [['bank_transfer', 'تحويل بنكي'], ['cod', 'عند الاستلام'], ['credit', 'آجل (ائتمان)'], ['cash', 'نقدًا']] }]} />
        ) : r.orderNumber ? <Link href={`/admin/orders?q=${r.orderNumber}`}>{r.orderNumber}</Link> : null]]}
        empty="لا طلبات بعد. المحل المقبول كيرسل طلبه من بوابة الشركاء." />
    </Section>
  );
}

async function Shops({ actor, sql }: any) {
  const rows = await wholesale.wholesalePartners(sql, actor);
  return (
    <Section title="المحلات">
      <p className="muted">المحل كيقدم من صفحة «البيع بالجملة» فالمتجر (/wholesale). وافق عليه فـ«الشركاء» وزيد ليه حساب دخول، ومن بعد فعّل ليه الجملة هنا. غير المحل المفعّل كيشوف أسعار الجملة.</p>
      <Table rows={rows} cols={[['#', (p) => <Link href={`/admin/partners?id=${p.id}`}>{p.id}</Link>], ['الاسم', (p) => p.name], ['المدينة', (p) => p.city ?? ''], ['الحالة', (p) => p.status], ['الجملة', (p) => (p.enabled ? `مفعّلة${p.tier ? ` · ${p.tier}` : ''}` : 'موقوفة')],
        ['', (p) => p.status !== 'active' ? <span className="muted">وافق على الشريك أولًا</span> : p.enabled
          ? <Act route="admin/wholesale/partner" fixed={{ partnerId: p.id, enabled: false }} label="إيقاف الجملة" kind="outline" inline small />
          : <Act route="admin/wholesale/partner" fixed={{ partnerId: p.id, enabled: true }} label="تفعيل الجملة" inline small fields={[{ name: 'tier', label: 'فئة السعر (اختياري)', placeholder: 'default' }]} />]]}
        empty="لا محلات بعد." />
    </Section>
  );
}

async function Prices({ sql }: any) {
  const rows = await sql`SELECT w.tier, w.min_qty, w.price_minor, s.code, s.price_minor AS retail FROM wholesale_prices w JOIN skus s ON s.id = w.sku_id ORDER BY s.code, w.tier, w.min_qty`;
  return (
    <Section title="أسعار خاصة لكل منتج">
      <p className="muted">إلا حطيتي ثمن خاص لمنتج، كيتقدم على الشرائح. ما يمكنش يكون تحت التكلفة.</p>
      <Table rows={rows} cols={[['SKU', (r) => <bdi>{r.code}</bdi>], 'tier', ['من كمية', (r) => r.min_qty], ['سعر الجملة', (r) => mad(Number(r.price_minor))], ['التقسيط', (r) => mad(Number(r.retail))]]} empty="لا أسعار خاصة — كتطبق الشرائح." />
      <Act route="admin/wholesale/sku-price" label="حفظ السعر" fields={[{ name: 'skuCode', label: 'كود SKU', required: true }, { name: 'minQty', label: 'من كمية', type: 'number', def: 1, required: true }, { name: 'priceMinor', label: 'سعر الجملة (درهم)', type: 'money', required: true }, { name: 'tier', label: 'الفئة (اختياري)', placeholder: 'default' }]} />
    </Section>
  );
}

async function Preview({ actor, sql, as }: any) {
  const shops = (await wholesale.wholesalePartners(sql, actor)).filter((p: any) => p.status === 'active');
  const pick = shops.find((p: any) => p.id === as) ?? shops.find((p: any) => p.enabled) ?? shops[0];
  if (!pick) return <Section title="كيف يراها المحل"><p className="muted">زيد محل وفعّل ليه الجملة باش تشوف المعاينة.</p></Section>;
  const c = await wholesale.catalog(sql, actor, pick.id);
  return (
    <Section title={`كيف يراها المحل: ${pick.name}`}>
      <p className="muted">{shops.map((p: any) => <Link key={p.id} href={`/admin/wholesale?tab=preview&as=${p.id}`} style={{ marginInlineEnd: 10 }}>{p.name}</Link>)}</p>
      <WholesaleQuote items={c.items} tiers={c.config.tiers} minOrderQty={c.config.minOrderQty} trial={c.config.trial} preview partnerId={pick.id} />
    </Section>
  );
}
