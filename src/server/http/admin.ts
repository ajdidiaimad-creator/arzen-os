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

export const NAV: { group: string; items: { href: string; label: string; perm: string }[] }[] = [
  { group: 'القيادة', items: [{ href: '/admin', label: 'لوحة المالك', perm: 'reports.view' }, { href: '/admin/ai', label: 'ARZEN AI', perm: 'ai.use' }, { href: '/admin/setup', label: 'معالج الإعداد', perm: 'settings.manage' }] },
  { group: 'المبيعات', items: [{ href: '/admin/orders', label: 'الطلبات', perm: 'orders.view' }, { href: '/admin/shipping', label: 'COD والتوصيل', perm: 'shipping.manage' }, { href: '/admin/support', label: 'خدمة العملاء', perm: 'tickets.manage' }, { href: '/admin/customers', label: 'العملاء', perm: 'customers.view' }, { href: '/pos', label: 'نقطة البيع', perm: 'pos.sell' }] },
  { group: 'المنتجات', items: [{ href: '/admin/catalog', label: 'الكتالوج', perm: 'catalog.view' }, { href: '/admin/inventory', label: 'المخزون والفروع', perm: 'inventory.view' }, { href: '/admin/lab', label: 'مختبر التقسيمات', perm: 'lab.produce' }, { href: '/admin/purchasing', label: 'الموردون والاستيراد', perm: 'purchasing.view' }] },
  { group: 'المتجر', items: [{ href: '/admin/store', label: 'المتجر الإلكتروني', perm: 'cms.edit' }, { href: '/admin/gift', label: 'قسم الهدية', perm: 'cms.edit' }, { href: '/admin/tombola', label: 'الطومبولا', perm: 'loyalty.manage' }, { href: '/admin/site', label: 'محرر الموقع', perm: 'cms.edit' }] },
  { group: 'النمو', items: [{ href: '/admin/promotions', label: 'Flash والعروض', perm: 'promotions.manage' }, { href: '/admin/marketing', label: 'الرسائل والحملات', perm: 'marketing.view' }, { href: '/admin/social', label: 'Social Studio', perm: 'marketing.view' }, { href: '/admin/loyalty', label: 'الولاء والإحالات', perm: 'loyalty.manage' }, { href: '/admin/partners', label: 'الشركاء', perm: 'partners.manage' }, { href: '/admin/wholesale', label: 'البيع بالجملة', perm: 'partners.manage' }] },
  { group: 'المال', items: [{ href: '/admin/finance', label: 'المالية', perm: 'finance.view' }, { href: '/admin/reports', label: 'التقارير', perm: 'reports.view' }] },
  { group: 'الإدارة', items: [{ href: '/admin/staff', label: 'الموظفون والفروع', perm: 'staff.manage' }, { href: '/admin/settings', label: 'الإعدادات والتكاملات', perm: 'settings.manage' }, { href: '/admin/audit', label: 'الأمن والتدقيق', perm: 'security.audit.view' }] },
];
export function navFor(actor: Actor) {
  return NAV.map((g) => ({ ...g, items: g.items.filter((i) => can(actor, i.perm)) })).filter((g) => g.items.length);
}
