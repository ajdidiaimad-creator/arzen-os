/**
 * The store's home page layout, owned by the site editors: the sections in order with show/hide, and the announcement bar.
 * Draft → preview → publish through config versions (audited, with rollback). Unknown keys are dropped, new sections
 * are added at the end so a saved layout never hides a section that did not exist when it was saved.
 */
import type { Sql } from '../core/db';
import { getConfig, CONFIG_DEFAULTS } from '../core/config';

export const HOME_SECTIONS = [
  { key: 'hero', label: 'الواجهة', hint: 'صور القصر والشعار المتحرك فالأول ديال الصفحة', icon: 'site', manage: null },
  { key: 'loyalty', label: 'نادي الولاء', hint: 'النقاط، المكافآت والإحالة', icon: 'loyalty', manage: '/admin/loyalty' },
  { key: 'brands', label: 'شريط الديور', hint: 'لوغوهات الديور كيدوزو', icon: 'catalog', manage: '/admin/catalog?tab=brands' },
  { key: 'day', label: 'عطر النهار', hint: 'عطر كيتبدل كل نهار', icon: 'flash', manage: '/admin/promotions' },
  { key: 'moods', label: 'اختار مزاجك', hint: 'جاذبية، هيبة، انتعاش', icon: 'lab', manage: null },
  { key: 'best', label: 'الأكثر مبيعا', hint: 'كيتحسبو من المبيعات الحقيقية', icon: 'trend', manage: '/admin/catalog' },
  { key: 'decants', label: 'التقسيمات', hint: 'تعريف بالأحجام الصغار', icon: 'lab', manage: '/admin/catalog?tab=decants' },
  { key: 'new', label: 'وصل حديثا', hint: 'آخر العطور اللي تزادو', icon: 'box', manage: '/admin/catalog' },
  { key: 'reviews', label: 'آراء الزبناء', hint: 'غير التقييمات المنشورة ديال مشتريات مؤكدة', icon: 'chat', manage: '/admin/catalog?tab=reviews' },
] as const;
export type HomeLayout = { sections: { key: string; on: boolean }[]; announcement: { on: boolean; ar: string; fr: string } };

export function normalizeLayout(raw: any): HomeLayout {
  const known = HOME_SECTIONS.map((s) => s.key as string);
  const saved = (Array.isArray(raw?.sections) ? raw.sections : []).filter((s: any) => s && known.includes(s.key));
  const seen = new Set<string>();
  const sections = saved.filter((s: any) => !seen.has(s.key) && seen.add(s.key)).map((s: any) => ({ key: String(s.key), on: s.on !== false }));
  for (const k of known) if (!seen.has(k)) sections.push({ key: k, on: true });
  const a = raw?.announcement ?? {};
  return { sections, announcement: { on: a.on !== false, ar: String(a.ar ?? '').slice(0, 160), fr: String(a.fr ?? '').slice(0, 160) } };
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
export async function editorState(sql: Sql) {
  const rows = await sql`SELECT status, version, data, COALESCE(published_at, created_at) AS at FROM config_versions WHERE key = 'storefront_home' AND status IN ('draft', 'published')`;
  const live = rows.find((r) => r.status === 'published');
  const draft = rows.find((r) => r.status === 'draft');
  return {
    live: normalizeLayout(live?.data ?? CONFIG_DEFAULTS.storefront_home),
    draft: draft ? normalizeLayout({ ...CONFIG_DEFAULTS.storefront_home, ...draft.data }) : null,
    liveAt: live?.at ? new Date(live.at).toISOString() : null, draftVersion: draft ? Number(draft.version) : null,
  };
}
