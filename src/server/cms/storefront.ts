/**
 * The store's home page layout, owned by the site editors: the sections in order with show/hide, and the announcement bar.
 * Draft → preview → publish through config versions (audited, with rollback). Unknown keys are dropped, new sections
 * are added at the end so a saved layout never hides a section that did not exist when it was saved.
 */
import type { Sql } from '../core/db';
import { getConfig, CONFIG_DEFAULTS } from '../core/config';
import { normalizeCopy, normalizeHidden, normalizeMenu, normalizePics, type Copy, type MenuEntry } from '@/lib/site-copy';

export const HOME_SECTIONS = [
  // ADR-103 order (owner's plan): cinematic hero, scent worlds, best sellers, 60 s quiz, watch of the day, shop by house, gifts, reviews, the ARZEN story; then the rest
  { key: 'hero', label: 'الواجهة', hint: 'الواجهة المتحركة أو القصر', icon: 'site', manage: 'edit' },
  { key: 'winter', label: 'شتا أرزن', hint: 'كيبان وسط الواجهة وكيتبدل معاها، بـ3 منتجات', icon: 'flash', manage: 'edit' }, // ADR-109, part of the first screen since ADR-111
  { key: 'moods', label: 'اكتشف عالمك المنتجي', hint: 'جاذبية، هيبة، انتعاش بالصور', icon: 'lab', manage: 'edit' },
  { key: 'best', label: 'الأكثر طلبا', hint: 'كيتحسبو من المبيعات الحقيقية', icon: 'trend', manage: '/admin/catalog' },
  { key: 'notes', label: 'تسوق حسب النوتة', hint: 'زهور، فانيلا، عنبر، مسك… من النوتات المسجلة', icon: 'lab', manage: '/admin/catalog' },
  { key: 'quiz', label: 'شنو هي شخصيتك العطرية؟', hint: 'اختبار 4 أسئلة فوق بصمة كتلوّن، والنتيجة من النوتات المسجلة', icon: 'lab', manage: null },
  { key: 'day', label: 'منتج النهار', hint: 'منتج كيتبدل كل نهار', icon: 'flash', manage: '/admin/promotions' },
  { key: 'genders', label: 'تسوق حسب الفئة', hint: 'نسائي، للجنسين، رجالي', icon: 'catalog', manage: '/admin/catalog' },
  { key: 'brands', label: 'تسوق حسب الدار', hint: 'لوغوهات الديور', icon: 'catalog', manage: '/admin/catalog?tab=brands' },
  { key: 'gifts', label: 'هدايا أرزن', hint: 'باحث الهدايا، الباقات، التغليف والرسالة', icon: 'loyalty', manage: null },
  { key: 'reviews', label: 'تجارب الزبناء', hint: 'غير التقييمات المنشورة ديال مشتريات مؤكدة (كتختفي إلا ما كاينينش)', icon: 'chat', manage: '/admin/catalog?tab=reviews' },
  { key: 'story', label: 'قصة أرزن', hint: 'الدار المغربية والدور الستة', icon: 'site', manage: null },
  { key: 'loyalty', label: 'قسم الهدية', hint: 'بطاقة الأختام، النقاط والإحالة', icon: 'gift', manage: '/admin/gift' },
  { key: 'decants', label: 'التقسيمات', hint: 'تعريف بالأحجام الصغار', icon: 'lab', manage: '/admin/catalog?tab=decants' },
  { key: 'new', label: 'وصل حديثا', hint: 'آخر المنتجات اللي تزادو', icon: 'box', manage: '/admin/catalog' },
] as const;
/** The owner's five palace pictures, the hero's default slides. */
export const DEFAULT_SLIDES = ['/brand/hero-s1.jpg', '/brand/hero-s2.jpg', '/brand/hero-s3.jpg', '/brand/hero-s4.jpg', '/brand/hero-s5.jpg'];
export const MOOD_KEYS = ['seduction', 'prestige', 'fresh'] as const;
export const HERO_LOOKS = ['film', 'spray', 'worlds', 'palace', 'classic'] as const;
export type HeroLookKey = (typeof HERO_LOOKS)[number];
/** spray sets (ADR-104), same keys as SPRAY_SETS in HeroMotion */
export const SPRAY_KEYS = ['ibraq', 'tobacco', 'jewels', 'night', 'dukhni', 'osma'] as const;
export type SprayKey = (typeof SPRAY_KEYS)[number];
/** what moves around the bottle (ADR-106): the mist, the watch's ingredients, or both */
export const SPRAY_FX = ['spray', 'notes', 'both'] as const;
export type SprayFxKey = (typeof SPRAY_FX)[number];
/** ADR-141: what is behind the bottle of the spray hero: its own ingredients on emerald, or the campaign scene. */
export const HERO_GROUNDS = ['air', 'photo'] as const;
export type HeroGroundKey = (typeof HERO_GROUNDS)[number];
/** ADR-109: sections that join an already saved layout right after this one, instead of at the end */
const JOIN_AFTER: Record<string, string> = { winter: 'hero', notes: 'best', genders: 'day' };
/** snow (motifs and category pictures) or the year-round look */
export const SEASONS_LOOK = ['winter', 'all'] as const;
export type SeasonLook = (typeof SEASONS_LOOK)[number];
/** bottles of the winter scene until the owner picks others: warm ambers and oud from three houses */
export const WINTER_DEFAULT = ['laverne-incense-bouquet-200-ml', 'assaf-nomad', 'dukhni-105187'];
export type HeroCopy = { look: HeroLookKey; spray: SprayKey; fx: SprayFxKey; ground: HeroGroundKey; slides: string[]; kickAr: string; kickFr: string; kickEn: string; titleAr: string; titleFr: string; titleEn: string; ctaAr: string; ctaFr: string; ctaEn: string; linkAr: string; linkFr: string; linkEn: string };
export type MoodCopy = { k: string; titleAr: string; titleFr: string; titleEn: string; subAr: string; subFr: string; subEn: string };
export type HomeLayout = { sections: { key: string; on: boolean }[]; announcement: { on: boolean; ar: string; fr: string; en: string }; hero: HeroCopy; moods: MoodCopy[]; season: SeasonLook; winter: string[];
  /** ADR-130: the owner's words, header menu, hidden footer links and pictures (lib/site-copy) */ copy: Copy; menu: MenuEntry[]; footHide: string[]; pics: Record<string, string> };
const txt = (v: any, n: number) => String(v ?? '').slice(0, n);
// only our own pictures: the bundled palace slides or a public file from the media library
const okSlide = (u: any) => typeof u === 'string' && (/^\/brand\/hero-s\d\.jpg$/.test(u) || /^\/media\/[\w./-]+\.(jpe?g|png|webp|avif)$/i.test(u) && !u.includes('..'));

export function normalizeLayout(raw: any): HomeLayout {
  const known = HOME_SECTIONS.map((s) => s.key as string);
  const saved = (Array.isArray(raw?.sections) ? raw.sections : []).filter((s: any) => s && known.includes(s.key));
  const seen = new Set<string>();
  const sections = saved.filter((s: any) => !seen.has(s.key) && seen.add(s.key)).map((s: any) => ({ key: String(s.key), on: s.on !== false }));
  for (const k of known) if (!seen.has(k)) {
    const at = sections.findIndex((x: { key: string }) => x.key === JOIN_AFTER[k]);
    if (at >= 0 && saved.length) sections.splice(at + 1, 0, { key: k, on: true }); else sections.push({ key: k, on: true });
  }
  const a = raw?.announcement ?? {};
  const h = raw?.hero ?? {};
  const slides = (Array.isArray(h.slides) ? h.slides.filter(okSlide) : []).slice(0, 8);
  const hero: HeroCopy = { look: (HERO_LOOKS as readonly string[]).includes(h.look) ? h.look : 'spray', spray: (SPRAY_KEYS as readonly string[]).includes(h.spray) && h.spray !== 'dukhni' && h.spray !== 'osma' ? h.spray : 'ibraq', /* pale sets held back (ADR-106) */ fx: (SPRAY_FX as readonly string[]).includes(h.fx) ? h.fx : 'spray', ground: h.ground === 'photo' ? 'photo' : 'air', slides: slides.length ? slides : [...DEFAULT_SLIDES], kickAr: txt(h.kickAr, 80), kickFr: txt(h.kickFr, 80), kickEn: txt(h.kickEn, 80), titleAr: txt(h.titleAr, 90), titleFr: txt(h.titleFr, 90), titleEn: txt(h.titleEn, 90),
    ctaAr: txt(h.ctaAr, 40), ctaFr: txt(h.ctaFr, 40), ctaEn: txt(h.ctaEn, 40), linkAr: txt(h.linkAr, 60), linkFr: txt(h.linkFr, 60), linkEn: txt(h.linkEn, 60) };
  const mm = Array.isArray(raw?.moods) ? raw.moods : [];
  const moods = MOOD_KEYS.map((k) => { const m = mm.find((x: any) => x?.k === k) ?? {}; return { k, titleAr: txt(m.titleAr, 30), titleFr: txt(m.titleFr, 30), titleEn: txt(m.titleEn, 30), subAr: txt(m.subAr, 80), subFr: txt(m.subFr, 80), subEn: txt(m.subEn, 80) }; });
  return { sections, announcement: { on: a.on !== false, ar: txt(a.ar, 160), fr: txt(a.fr, 160), en: txt(a.en, 160) }, hero, moods,
    season: raw?.season === 'all' ? 'all' : 'winter',
    winter: [...new Set<string>((Array.isArray(raw?.winter) ? raw.winter : []).filter((x: any) => typeof x === 'string' && /^[a-z0-9-]{1,120}$/.test(x)))].slice(0, 3),
    copy: normalizeCopy(raw?.copy), menu: normalizeMenu(raw?.menu), footHide: normalizeHidden(raw?.footHide), pics: normalizePics(raw?.pics) };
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
