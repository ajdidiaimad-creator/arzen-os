/**
 * The store's home page layout, owned by the site editors: the sections in order with show/hide, and the announcement bar.
 * Draft → preview → publish through config versions (audited, with rollback). Unknown keys are dropped, new sections
 * are added in their usual place so a saved layout never hides a section that did not exist when it was saved.
 */
import type { Sql } from '../core/db';
import { getConfig, CONFIG_DEFAULTS } from '../core/config';
import { heroWatch, normalizeCopy, normalizeHidden, normalizeMenu, normalizePics, type Copy, type MenuEntry } from '@/lib/site-copy';

export const HOME_SECTIONS = [
  { key: 'hero', label: 'الواجهة', hint: 'الساعة الكبيرة اللي كتبين وقت كازا، ومعاها ساعات من اختيارك', icon: 'site', manage: 'edit' },
  { key: 'worlds', label: 'ساعات وحقائب', hint: 'جوج بيبان كبار بالتصاور: الساعات والحقائب', icon: 'catalog', manage: '/admin/catalog' },
  { key: 'best', label: 'الساعات الأكثر طلبا', hint: 'كيتحسبو من المبيعات الحقيقية', icon: 'trend', manage: '/admin/catalog' },
  { key: 'bags', label: 'أنواع الحقائب', hint: 'يد، كتف، ظهر، سفر… كل نوع بالتصويرة والعدد ديالو', icon: 'catalog', manage: '/admin/catalog' },
  { key: 'bagshelf', label: 'حقائب المتجر', hint: 'الحقائب اللي فالستوك، بالأثمنة', icon: 'box', manage: '/admin/catalog' },
  { key: 'pair', label: 'ساعة مع حقيبة', hint: 'الزبون كينسق ساعة مع حقيبة ويزيد الجوج للسلة', icon: 'gift', manage: '/admin/catalog' },
  { key: 'genders', label: 'تسوق حسب الفئة', hint: 'رجالي، نسائي، للجنسين', icon: 'catalog', manage: '/admin/catalog' },
  { key: 'day', label: 'ساعة اليوم', hint: 'ساعة كتبدل كل نهار', icon: 'flash', manage: '/admin/promotions' },
  { key: 'budget', label: 'حسب الميزانية', hint: 'الأثمنة مقسومة، وشحال من منتج فكل وحدة', icon: 'trend', manage: '/admin/catalog' },
  { key: 'new', label: 'وصل حديثا', hint: 'آخر المنتجات اللي تزادو', icon: 'box', manage: '/admin/catalog' },
  { key: 'brands', label: 'الماركات', hint: 'الماركات اللي عندها منتجات منشورة', icon: 'catalog', manage: '/admin/catalog?tab=brands' },
  { key: 'gifts', label: 'الهدايا', hint: 'باحث الهدايا، الباقات، التغليف والرسالة', icon: 'loyalty', manage: null },
  { key: 'reviews', label: 'آراء الزبناء', hint: 'غير التقييمات المنشورة ديال مشتريات مؤكدة (كتختفي إلا ما كاينينش)', icon: 'chat', manage: '/admin/catalog?tab=reviews' },
  { key: 'story', label: 'قصة المتجر', hint: 'كلمة على المتجر، بصورة إلا بغيتي', icon: 'site', manage: null },
  { key: 'loyalty', label: 'قسم الهدية', hint: 'بطاقة الأختام، النقاط والإحالة', icon: 'gift', manage: '/admin/gift' },
] as const;
export type HomeLayout = { sections: { key: string; on: boolean }[]; announcement: { on: boolean; ar: string; fr: string; en: string };
  /** addresses of up to three watches the owner puts in the hero */ heroPicks: string[];
  /** which of the store's own watches runs there (lib/site-copy HERO_WATCHES) */ heroWatch: string;
  /** ADR-130: the owner's words, header menu, hidden footer links and pictures (lib/site-copy) */ copy: Copy; menu: MenuEntry[]; footHide: string[]; pics: Record<string, string> };
const txt = (v: any, n: number) => String(v ?? '').slice(0, n);

export function normalizeLayout(raw: any): HomeLayout {
  const known = HOME_SECTIONS.map((s) => s.key as string);
  const saved = (Array.isArray(raw?.sections) ? raw.sections : []).filter((s: any) => s && known.includes(s.key));
  const seen = new Set<string>();
  const sections = saved.filter((s: any) => !seen.has(s.key) && seen.add(s.key)).map((s: any) => ({ key: String(s.key), on: s.on !== false }));
  // a section added to the store since this layout was saved comes after the one it follows by default
  known.forEach((k, i) => { if (seen.has(k)) return; const after = sections.findIndex((s: any) => s.key === known[i - 1]); sections.splice(i && after < 0 ? sections.length : after + 1, 0, { key: k, on: true }); seen.add(k); });
  const a = raw?.announcement ?? {};
  return { sections, announcement: { on: a.on !== false, ar: txt(a.ar, 160), fr: txt(a.fr, 160), en: txt(a.en, 160) },
    heroPicks: [...new Set<string>((Array.isArray(raw?.heroPicks) ? raw.heroPicks : []).filter((x: any) => typeof x === 'string' && /^[a-z0-9-]{1,120}$/.test(x)))].slice(0, 3),
    heroWatch: heroWatch(raw?.heroWatch).key, copy: normalizeCopy(raw?.copy), menu: normalizeMenu(raw?.menu), footHide: normalizeHidden(raw?.footHide), pics: normalizePics(raw?.pics) };
}

/** Published layout, or the pending draft (for a signed-in editor's preview). */
export async function homeLayout(sql: Sql, opts: { draft?: boolean } = {}): Promise<HomeLayout> {
  if (opts.draft) {
    const [d] = await sql`SELECT data FROM config_versions WHERE key = 'storefront_home' AND status = 'draft'`;
    if (d) return normalizeLayout({ ...CONFIG_DEFAULTS.storefront_home, ...d.data });
  }
  return normalizeLayout(await getConfig(sql, 'storefront_home'));
}

/** What the store editor needs: the live layout, the draft (if any) and when each changed. */
// written here, not in the browser: the two do not spell Arabic dates the same way
const when = (d: string | Date) => new Date(d).toLocaleString('ar-MA', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Casablanca' });
export async function editorState(sql: Sql) {
  const rows = await sql`SELECT status, version, data, COALESCE(published_at, created_at) AS at FROM config_versions WHERE key = 'storefront_home' AND status IN ('draft', 'published')`;
  const old = await sql`SELECT v.version, v.published_at, u.name AS by FROM config_versions v LEFT JOIN users u ON u.id = v.published_by WHERE v.key = 'storefront_home' AND v.status = 'archived' AND v.published_at IS NOT NULL ORDER BY v.version DESC LIMIT 8`;
  const live = rows.find((r) => r.status === 'published');
  const draft = rows.find((r) => r.status === 'draft');
  return {
    live: normalizeLayout(live?.data ?? CONFIG_DEFAULTS.storefront_home),
    draft: draft ? normalizeLayout({ ...CONFIG_DEFAULTS.storefront_home, ...draft.data }) : null,
    liveAt: live?.at ? when(live.at) : null, draftVersion: draft ? Number(draft.version) : null, base: normalizeLayout(CONFIG_DEFAULTS.storefront_home),
    older: old.map((v) => ({ version: Number(v.version), at: when(v.published_at), by: (v.by as string) ?? '' })),
  };
}
