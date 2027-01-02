import { requireStaff } from '@/server/http/admin';
import { can } from '@/server/core/actor';
import * as bo from '@/server/backoffice/service';
import * as flash from '@/server/flash/service';
import { Act, Btn } from '@/components/admin/Act';
import { Table, Section, mad, dt } from '@/components/admin/ui';

const TYPES: [string, string][] = [['percent', 'نسبة مئوية'], ['fixed', 'مبلغ ثابت'], ['tiered_qty', 'خصم حسب الكمية'], ['gift_threshold', 'هدية فوق مبلغ'], ['free_shipping', 'توصيل مجاني فوق مبلغ'], ['bxgy', 'اشترِ X واحصل على Y'], ['bundle_price', 'سعر باقة'], ['first_order', 'أول طلب'], ['vip', 'VIP']];
const EX: Record<string, any> = { percent: { bps: 1000 }, fixed: { amount_minor: 5000 }, tiered_qty: { tiers: [{ min_qty: 2, bps: 500 }, { min_qty: 3, bps: 1000 }] }, gift_threshold: { threshold_minor: 80000, gift_sku_id: 0 }, free_shipping: { threshold_minor: 50000 }, bxgy: { buy: 2, get: 1 } };
export default async function Promotions({ searchParams }: { searchParams: Promise<{ flash?: string }> }) {
  const { actor, sql } = await requireStaff('promotions.manage');
  const sp = await searchParams;
  const promos = await bo.promotionsList(sql, actor);
  const flashes = can(actor, 'flash.manage') ? await sql`SELECT f.*, s.code FROM flash_campaigns f JOIN skus s ON s.id = f.sku_id ORDER BY f.starts_at DESC LIMIT 60` : [];
  const rep = sp.flash ? await flash.report(sql, actor, Number(sp.flash)).catch((e) => ({ error: e.message })) : null;
  const skus = await sql`SELECT s.id, s.code, s.price_minor FROM skus s WHERE s.status = 'active' AND s.price_minor IS NOT NULL ORDER BY s.code LIMIT 1000`;
  const branches = await sql`SELECT id, name_ar FROM branches WHERE kind IN ('online','warehouse','store') ORDER BY id`;
  return (
    <>
      <h1>العروض وFlash</h1>
      <Section title="ARZEN FLASH — عرض يومي حقيقي" id="flash">
        <p className="muted" style={{ fontSize: 13 }}>السعر المرجعي يجب أن يكون سعرًا حقيقيًا معروضًا سابقًا مع مصدره. الكمية محجوزة من مخزون فعلي ولا يتجاوز البيع الحصة. المعاينة تعرض الهامش بعد العرض.</p>
        <Act route="admin/flash/preview" label="معاينة الهامش والمخزون" kind="outline" fields={[{ name: 'skuId', label: 'SKU', type: 'select', options: skus.map((s) => [Number(s.id), `${s.code} (${mad(s.price_minor)})`] as [number, string]), required: true }, { name: 'branchId', label: 'مصدر المخزون', type: 'select', options: branches.map((b) => [Number(b.id), b.name_ar] as [number, string]), required: true },
          { name: 'referencePriceMinor', label: 'السعر المرجعي', type: 'money', required: true }, { name: 'flashPriceMinor', label: 'سعر Flash', type: 'money', required: true }, { name: 'quota', label: 'الكمية', type: 'number', required: true }, { name: 'startsAt', label: 'البداية', type: 'datetime', required: true }, { name: 'endsAt', label: 'النهاية', type: 'datetime', required: true }]} />
        <Act route="admin/flash/create" label="حفظ كمسودة" fields={[{ name: 'skuId', label: 'SKU', type: 'select', options: skus.map((s) => [Number(s.id), s.code] as [number, string]), required: true }, { name: 'branchId', label: 'مصدر المخزون', type: 'select', options: branches.map((b) => [Number(b.id), b.name_ar] as [number, string]), required: true },
          { name: 'titleAr', label: 'العنوان بالعربية', required: true }, { name: 'titleFr', label: 'العنوان بالفرنسية', required: true }, { name: 'referencePriceMinor', label: 'السعر المرجعي', type: 'money', required: true }, { name: 'referencePriceSource', label: 'مصدر السعر المرجعي', required: true, placeholder: 'سعر الموقع منذ 30 يومًا' },
          { name: 'flashPriceMinor', label: 'سعر Flash', type: 'money', required: true }, { name: 'quota', label: 'الكمية', type: 'number', required: true }, { name: 'perCustomerLimit', label: 'حد لكل زبون', type: 'number' }, { name: 'startsAt', label: 'البداية', type: 'datetime', required: true }, { name: 'endsAt', label: 'النهاية', type: 'datetime', required: true },
          { name: 'teaserHintAr', label: 'تلميح عرض الغد' }]} />
        <Table rows={flashes as any[]} cols={[['العرض', (f) => <a href={`?flash=${f.id}`}>{f.title_ar}</a>], 'code', ['السعر', (f) => `${mad(f.flash_price_minor)} بدل ${mad(f.reference_price_minor)}`], ['المباع/الحصة', (f) => `${f.sold_qty}/${f.quota}`], ['من', (f) => dt(f.starts_at)], ['إلى', (f) => dt(f.ends_at)], 'status',
          ['', (f) => <div className="row">{f.status === 'draft' && can(actor, 'marketing.approve') && <Btn route="admin/flash/approve" fixed={{ id: Number(f.id) }} label="اعتماد وجدولة" confirm="اعتماد العرض للنشر في وقته" />}{['draft', 'scheduled', 'live'].includes(f.status) && <Act route="admin/flash/cancel" fixed={{ id: Number(f.id) }} label="إيقاف" kind="ghost" inline confirm="إيقاف العرض وتحرير الحجز" fields={[{ name: 'reason', label: 'السبب', required: true, placeholder: 'السبب' }]} />}</div>]]} />
        {rep && <pre className="alert" dir="ltr" style={{ whiteSpace: 'pre-wrap', fontSize: 12 }}>{JSON.stringify(rep, null, 2)}</pre>}
      </Section>
      <DaySection actor={actor} sql={sql} />
      <Section title="باقة: كل ما زاد عدد المنتجات، زاد التخفيض">
        <p className="muted" style={{ fontSize: 13 }}>كيتطبق أوتوماتيكيًا فالسلة وفـ«الباقات» (/build)، وكيبان فصفحة كل منتج معني. الهامش الأدنى ديال كل منتج محمي دائمًا. كيتسجل كمسودة، ومن بعد كتفعّلو من الجدول تحت.</p>
        <Act route="admin/promotions/bundle" label="إنشاء الباقة (مسودة)" fields={[{ name: 'name', label: 'الاسم اللي كيشوفو الزبون', required: true, placeholder: 'باقة ARZEN' },
          { name: 'pct2', label: '% تخفيض على 2 منتجات', type: 'number', required: true }, { name: 'pct3', label: '% على 3 منتجات', type: 'number' }, { name: 'pct4', label: '% على 4 منتجات أو أكثر', type: 'number' },
          { name: 'brandIds', label: 'غير لهاد العلامات (أرقام ID، فارغ = الكل)', type: 'idlist' }, { name: 'startsAt', label: 'يبدأ', type: 'datetime' }, { name: 'endsAt', label: 'ينتهي', type: 'datetime' },
          { name: 'pos', label: 'حتى فنقطة البيع', type: 'checkbox' }]} />
      </Section>
      <Section title="محرر قواعد العروض والكوبونات">
        <p className="muted" style={{ fontSize: 13 }}>قاعدة الجمع: العروض غير القابلة للجمع يُطبَّق أفضلها للزبون، ثم القابلة للجمع حسب الأولوية. العرض يُنشأ مسودة ولا يعمل إلا بعد تفعيله. أمثلة القواعد: <code dir="ltr">{JSON.stringify(EX)}</code></p>
        <Act route="admin/promotions" label="إنشاء عرض (مسودة)" fields={[{ name: 'promotion.name', label: 'الاسم', required: true }, { name: 'promotion.type', label: 'النوع', type: 'select', options: TYPES, required: true },
          { name: 'promotion.rule', label: 'القاعدة', type: 'json', def: EX.tiered_qty }, { name: 'promotion.conditions', label: 'الشروط (brand_ids, sku_ids, cities, min_subtotal_minor, exclude_flash…)', type: 'json', def: { exclude_flash: true } },
          { name: 'promotion.priority', label: 'الأولوية', type: 'number', def: 100 }, { name: 'promotion.stackable', label: 'قابل للجمع', type: 'checkbox' }, { name: 'promotion.channels', label: 'القنوات', type: 'list', def: 'web, pos' },
          { name: 'promotion.startsAt', label: 'يبدأ', type: 'datetime' }, { name: 'promotion.endsAt', label: 'ينتهي', type: 'datetime' }, { name: 'promotion.budgetMinor', label: 'الميزانية', type: 'money' }, { name: 'promotion.usageLimit', label: 'حد الاستعمال', type: 'number' }, { name: 'promotion.minMarginBps', label: 'أدنى هامش (bps)', type: 'number' }]} />
        <Table rows={promos as any[]} cols={['name', 'type', ['القاعدة', (p) => <code dir="ltr" style={{ fontSize: 11 }}>{JSON.stringify(p.rule)}</code>], ['كوبونات', (p) => p.codes ?? '—'], ['الاستعمال', (p) => `${p.usage_count}${p.usage_limit ? '/' + p.usage_limit : ''}`], ['المصروف', (p) => mad(p.spent_minor)], 'status',
          ['', (p) => <div className="row">{p.status !== 'active' && <Btn route="admin/promotions/status" fixed={{ id: Number(p.id), status: 'active' }} label="تفعيل" />}{p.status === 'active' && <Btn route="admin/promotions/status" fixed={{ id: Number(p.id), status: 'paused' }} label="إيقاف مؤقت" kind="outline" />}
            <Act route="admin/coupons" fixed={{ promotionId: Number(p.id) }} label="+ كوبون" kind="ghost" inline fields={[{ name: 'code', label: 'الكود', required: true, placeholder: 'CODE' }]} /></div>]]} />
      </Section>
    </>
  );
}

async function DaySection({ actor, sql }: { actor: any; sql: any }) {
  const { dayAdmin } = await import('@/server/catalog/day');
  const o = await dayAdmin(sql, actor);
  const prods = await sql`SELECT p.id, p.name_latin FROM products p WHERE p.status = 'published' AND NOT p.is_test_fixture ORDER BY p.name_latin`;
  return (
    <Section title="منتج اليوم — ديما بثمن ناقص">
      <p className="muted" style={{ fontSize: 13 }}>كل نهار منتج واحد كيتختار أوتوماتيكيًا (متوفر، فيه صورة، ما تعاودش فـ14 يوم)، وكيتبدل مع نص الليل بتوقيت المغرب. النسبة كتطبق فالسلة{o.settings.channels.includes('pos') ? ' ونقطة البيع' : ''} غير على منتج اليوم، والهامش الأدنى محمي.
        {' '}النسبة دابا: <b>{o.settings.pct ? `${o.settings.pct}%` : 'ما محددة (المنتج كيبان بثمنو العادي)'}</b>{o.settings.demo && <span className="pill">قيمة تجريبية</span>} · بيع آخر 30 يوم: {o.sold30.units} قطعة فـ{o.sold30.orders} طلب.</p>
      <Act route="admin/day/settings" label="حفظ نسبة التخفيض" kind="gold" fields={[{ name: 'discountPct', label: 'نسبة التخفيض على منتج اليوم %', type: 'number', def: o.settings.pct ?? '', help: 'فارغ = بلا تخفيض' }, { name: 'pos', label: 'حتى فنقطة البيع', type: 'checkbox', def: o.settings.channels.includes('pos') }]} />
      <Table rows={o.rows as any[]} cols={[['النهار', (r) => r.day === o.today ? <b>{r.day} (اليوم)</b> : r.day], ['المنتج', (r) => <a href={`/p/${r.slug}`} target="_blank" rel="noreferrer">{r.name_latin}</a>], ['الاختيار', (r) => (r.chosen_by ? 'المالك' : 'أوتوماتيكي')]]} />
      <Act route="admin/day/choose" label="اختار منتج نهار جاي" kind="outline" fields={[{ name: 'day', label: 'النهار (YYYY-MM-DD)', required: true, placeholder: 'من غدا فما فوق' }, { name: 'productId', label: 'المنتج', type: 'select', required: true, options: prods.map((p: any) => [Number(p.id), p.name_latin] as [number, string]) }]} />
    </Section>
  );
}
