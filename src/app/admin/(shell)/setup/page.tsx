import { isProduction } from '@/server/core/env';
import Link from 'next/link';
import { requireStaff } from '@/server/http/admin';
import { getConfig } from '@/server/core/config';

type Step = { key: string; title: string; done: boolean; detail: string; href: string; required: boolean };

/** Setup wizard: what the owner still has to provide before launch, computed live from the shared database — never assumed. R01.* R37.* */
export default async function Setup() {
  const { sql } = await requireStaff('settings.manage');
  const q = async (s: any) => Number((await s)[0]?.n ?? 0);
  const store = await getConfig(sql, 'store');
  const checkout = await getConfig(sql, 'checkout');
  const loyalty = await getConfig(sql, 'loyalty');
  const referral = await getConfig(sql, 'referral');
  const live = isProduction();
  const fx = live ? sql`AND NOT is_test_fixture` : sql``;
  const [branches, stores, zones, staff, owners2fa, products, priced, stocked, policies, integ, media, theme] = await Promise.all([
    q(sql`SELECT COUNT(*) AS n FROM branches WHERE active`), q(sql`SELECT COUNT(*) AS n FROM branches WHERE active AND kind = 'store'`),
    q(sql`SELECT COUNT(*) AS n FROM delivery_zones WHERE active`), q(sql`SELECT COUNT(*) AS n FROM users WHERE status = 'active' AND partner_id IS NULL`),
    q(sql`SELECT COUNT(*) AS n FROM users u JOIN user_roles ur ON ur.user_id = u.id JOIN roles r ON r.id = ur.role_id WHERE r.code = 'owner' AND u.mfa_enabled`),
    q(sql`SELECT COUNT(*) AS n FROM products WHERE status = 'published' ${fx}`), q(sql`SELECT COUNT(*) AS n FROM skus WHERE status = 'active' AND price_minor > 0 ${fx}`),
    q(sql`SELECT COUNT(DISTINCT b.sku_id) AS n FROM stock_balances b JOIN stock_locations l ON l.id = b.location_id WHERE l.kind = 'sellable' AND b.qty > 0`),
    q(sql`SELECT COUNT(*) AS n FROM pages p JOIN content_revisions r ON r.entity = 'page' AND r.entity_id = p.id AND r.status = 'published' WHERE p.slug IN ('delivery','returns','privacy','terms')`),
    q(sql`SELECT COUNT(*) AS n FROM integration_connections WHERE status = 'connected'`), q(sql`SELECT COUNT(*) AS n FROM media WHERE NOT is_private ${fx}`),
    q(sql`SELECT COUNT(*) AS n FROM config_versions WHERE key = 'theme' AND status = 'published'`),
  ]);
  const contactSet = !!(store.contact?.whatsapp || store.contact?.phone);
  const steps: Step[] = [
    { key: 'store', title: 'بيانات المتجر والتواصل', done: contactSet, detail: contactSet ? 'رقم التواصل محدد' : 'أضف رقم واتساب/هاتف وعنوان البريد', href: '/admin/site?tab=store', required: true },
    { key: 'branches', title: 'الفروع والصناديق', done: branches > 0 && stores > 0, detail: `${branches} فرع نشط، منها ${stores} متجر`, href: '/admin/staff?tab=branches', required: true },
    { key: 'staff', title: 'الموظفون والأدوار', done: staff > 1, detail: `${staff} حساب نشط`, href: '/admin/staff', required: false },
    { key: 'mfa', title: 'التحقق بخطوتين للمالك', done: owners2fa > 0, detail: owners2fa ? 'مفعّل' : 'غير مفعّل', href: '/admin/account', required: true },
    { key: 'zones', title: 'مناطق وأسعار التوصيل', done: zones > 0, detail: `${zones} منطقة`, href: '/admin/shipping?tab=zones', required: true },
    { key: 'products', title: 'المنتجات (الصور، الأوصاف، الهرم المنتجي)', done: products > 0, detail: `${products} منتج منشور`, href: '/admin/catalog', required: true },
    { key: 'media', title: 'صور حقيقية مرخصة', done: media > 0, detail: `${media} صورة`, href: '/admin/site?tab=media', required: true },
    { key: 'prices', title: 'الأسعار الحقيقية لكل SKU', done: priced > 0, detail: `${priced} SKU مسعّر`, href: '/admin/catalog', required: true },
    { key: 'stock', title: 'المخزون الافتتاحي (استلام أو جرد)', done: stocked > 0, detail: `${stocked} SKU متوفر`, href: '/admin/inventory', required: true },
    { key: 'policies', title: 'سياسات التوصيل والإرجاع والخصوصية والشروط', done: policies >= 4, detail: `${policies}/4 منشورة`, href: '/admin/site', required: true },
    { key: 'checkout', title: 'طرق الدفع وسياسة التأكيد', done: !!checkout.cod_enabled, detail: `COD ${checkout.cod_enabled ? 'مفعّل' : 'معطّل'} · الدفع الإلكتروني ${checkout.online_payment_enabled ? 'مفعّل' : 'BLOCKED حتى ربط البوابة'}`, href: '/admin/settings?tab=sales', required: true },
    { key: 'theme', title: 'المظهر والشعار', done: theme > 0, detail: theme ? 'منشور' : 'المظهر الافتراضي المعتمد (أبيض وذهبي) — انشر الشعار', href: '/admin/site?tab=theme', required: false },
    { key: 'loyalty', title: 'قواعد الولاء وبطاقة 5+1', done: !!loyalty.enabled, detail: loyalty.enabled ? 'مفعّل' : 'معطّل حتى تحدد القيم', href: '/admin/loyalty?tab=rules', required: false },
    { key: 'referral', title: 'برنامج الإحالة', done: !!referral.enabled, detail: referral.enabled ? 'مفعّل' : 'معطّل حتى تحدد المكافآت', href: '/admin/loyalty?tab=rules', required: false },
    { key: 'integrations', title: 'التكاملات (التوصيل، واتساب، SMS، البريد، الدفع، Claude AI، السوشيال)', done: integ > 0, detail: `${integ} متصل — الباقي يعمل يدويًا`, href: '/admin/settings', required: false },
  ];
  const req = steps.filter((s) => s.required);
  const pct = Math.round((100 * req.filter((s) => s.done).length) / req.length);
  return (
    <>
      <h1>معالج الإعداد</h1>
      <div className="kpis"><div className="kpi"><div className="l">جاهزية الإطلاق (الخطوات الإلزامية)</div><div className="v">{pct}%</div></div><div className="kpi"><div className="l">البيئة</div><div className="v" style={{ fontSize: 18 }}>{process.env.APP_ENV ?? 'development'}</div><div className="muted">النشر للإنتاج يتم فقط بعد موافقتك</div></div></div>
      <section className="panel">
        <ol className="stack" style={{ gap: 10, paddingInlineStart: 18 }}>
          {steps.map((s) => (
            <li key={s.key}>
              <div className="row between">
                <div><b>{s.done ? '✓ ' : '○ '}{s.title}</b> {s.required ? <span className="chip">إلزامي</span> : <span className="chip">اختياري</span>}<div className="muted">{s.detail}</div></div>
                <Link className={`btn btn-sm ${s.done ? 'btn-ghost' : 'btn-gold'}`} href={s.href}>{s.done ? 'مراجعة' : 'إكمال'}</Link>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
