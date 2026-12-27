/** Server helpers for back-office pages: the signed-in staff actor (or redirect to login), navigation filtered by permission. */
import { redirect } from 'next/navigation';
import { getSql } from '../core/db';
import { can, type Actor } from '../core/actor';
import { staffContext } from './context';

export async function requireStaff(perm?: string) {
  const s = await staffContext();
  if (!s.signedIn) redirect(s.mfaPending ? '/admin/login?mfa=1' : '/admin/login');
  if (s.actor.kind === 'partner') redirect('/partner');
  if (perm && !can(s.actor, perm)) redirect('/admin?denied=' + encodeURIComponent(perm));
  return { actor: s.actor, csrf: s.csrf, sql: getSql() };
}

/** The menu, by what the owner wants to do. `hint` says what is inside; `also` holds other words the command box should find. */
export const NAV: { group: string; items: { href: string; label: string; hint: string; also: string; perm: string }[] }[] = [
  { group: 'كل نهار', items: [
    { href: '/admin', label: 'اليوم', hint: 'شنو خاصك تدير دابا', also: '', perm: 'reports.view' },
    { href: '/admin/orders', label: 'الطلبات', hint: 'تأكيد الطلبات وتخريجها', also: 'commandes orders', perm: 'orders.view' },
    { href: '/admin/catalog', label: 'العطور', hint: 'الأثمنة، التصاور والعطور الجداد', also: 'الكتالوج المنتجات parfums', perm: 'catalog.view' },
    { href: '/admin/store', label: 'الموقع', hint: 'الصفحة الرئيسية', also: 'المتجر الإلكتروني site', perm: 'cms.edit' },
    { href: '/admin/shipping', label: 'التوصيل وفلوسو', hint: 'الطرود، فلوس الدفع عند الاستلام، أثمنة المدن', also: 'COD الشحن livraison', perm: 'shipping.manage' },
    { href: '/admin/inventory', label: 'الستوك', hint: 'شحال باقي، دخول السلعة والجرد', also: 'المخزون والفروع stock', perm: 'inventory.view' },
    { href: '/admin/promotions', label: 'العروض والتخفيضات', hint: 'عطر اليوم، الباقات والكوبونات', also: 'Flash promo كود', perm: 'promotions.manage' },
    { href: '/admin/support', label: 'مشاكل الزبناء', hint: 'الشكايات والأسئلة', also: 'خدمة العملاء التذاكر sav', perm: 'tickets.manage' },
    { href: '/admin/numbers', label: 'الأرقام', hint: 'شحال بعتي وشحال ربحتي', also: 'المبيعات الأرباح', perm: 'reports.view' },
  ] },
  { group: 'الزبناء', items: [
    { href: '/admin/customers', label: 'الزبناء', hint: 'كل زبون وطلباتو', also: 'العملاء clients', perm: 'customers.view' },
    { href: '/admin/marketing', label: 'رسائل للزبناء', hint: 'حملات واتساب والإيميل', also: 'الرسائل والحملات whatsapp email', perm: 'marketing.view' },
    { href: '/admin/loyalty', label: 'النقط والهدايا', hint: 'بطاقة 5+1 ودعوة الصحاب', also: 'الولاء والإحالات المكافآت', perm: 'loyalty.manage' },
    { href: '/admin/tombola', label: 'الطومبولا', hint: 'ثلاثة الصناديق ديال الهدايا', also: 'tombola هدية مفاجأة صندوق cadeau', perm: 'loyalty.manage' },
    { href: '/pos', label: 'البيع فالمحل', hint: 'الكيسة والتيكي', also: 'نقطة البيع POS caisse', perm: 'pos.sell' },
    { href: '/admin/wholesale', label: 'البيع بالجملة', hint: 'المحلات والأثمنة ديالهم', also: 'gros', perm: 'partners.manage' },
  ] },
  { group: 'الموقع والإشهار', items: [
    { href: '/admin/site', label: 'الصفحات والألوان', hint: 'الشعار، المقالات، واتساب والهاتف', also: 'الصفحات والمظهر logo', perm: 'cms.edit' },
    { href: '/admin/gift', label: 'قسم الهدية', hint: 'الهدية اللي كتبان فالموقع', also: 'cadeau', perm: 'cms.edit' },
    { href: '/admin/social', label: 'إنستغرام وتيك توك', hint: 'المنشورات، المسابقات والإعلانات', also: 'Social Studio instagram tiktok ads', perm: 'marketing.view' },
    { href: '/admin/partners', label: 'الشركاء والمؤثرين', hint: 'الأكواد والعمولات ديالهم', also: 'الشركاء influenceurs', perm: 'partners.manage' },
  ] },
  { group: 'السلعة والفلوس', items: [
    { href: '/admin/purchasing', label: 'شرا السلعة', hint: 'الموردين، الطلبيات والديوانة', also: 'الموردون والاستيراد fournisseurs', perm: 'purchasing.view' },
    { href: '/admin/lab', label: 'التقسيمات', hint: 'حل القوارير وعمر الصغار', also: 'مختبر التقسيمات decants', perm: 'lab.produce' },
    { href: '/admin/finance', label: 'الحسابات', hint: 'الربح، الخسارة والمصاريف', also: 'المالية المصروفات charges', perm: 'finance.view' },
    { href: '/admin/reports', label: 'التقارير', hint: 'أكثر العطور مبيعا ومنين جاو الزوار', also: 'rapports', perm: 'reports.view' },
  ] },
  { group: 'الإعدادات', items: [
    { href: '/admin/staff', label: 'الخدامة والفروع', hint: 'الحسابات، الصلاحيات والحضور', also: 'الموظفون والفروع employes', perm: 'staff.manage' },
    { href: '/admin/settings', label: 'الإعدادات', hint: 'ربط الخدمات والنسخ الاحتياطي', also: 'الإعدادات والتكاملات backup', perm: 'settings.manage' },
    { href: '/admin/setup', label: 'شنو ناقص فالمتجر', hint: 'لائحة الحوايج اللي خاصها تكمل', also: 'معالج الإعداد', perm: 'settings.manage' },
    { href: '/admin/audit', label: 'الأمان', hint: 'شكون دخل وشنو تبدل', also: 'الأمن والتدقيق', perm: 'security.audit.view' },
    { href: '/admin/ai', label: 'المساعد ARZEN AI', hint: 'سولو على المتجر ديالك', also: 'الذكاء الاصطناعي', perm: 'ai.use' },
  ] },
];
export function navFor(actor: Actor) {
  return NAV.map((g) => ({ ...g, items: g.items.filter((i) => can(actor, i.perm)) })).filter((g) => g.items.length);
}
