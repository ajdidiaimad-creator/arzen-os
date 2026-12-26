/**
 * CMS & page builder (R10, R23): validated blocks (no raw HTML from the builder), drafts → preview → publish now / schedule → rollback.
 * Theme tokens are versioned config with a WCAG contrast check. Articles with revisions. Publishing never touches past orders.
 */
import { z } from 'zod';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Sql } from '../core/db';
import type { Actor } from '../core/actor';
import { requirePerm, can } from '../core/actor';
import { audit } from '../core/audit';
import { emit } from '../core/outbox';
import { clock } from '../core/clock';
import { conflict, invalid, notFound } from '../core/errors';
import { getConfig, saveConfigDraft, publishConfig, rollbackConfig } from '../core/config';
import { sanitizeRich, safeLink, plainText } from '../core/sanitize';
import { slugify } from '../core/util';
import * as catalog from '../catalog/service';
import * as flash from '../flash/service';
import { familyProfile, hasNotes, type Family } from '../../lib/scent';
import { noteSet } from '../scent/service';
import { nowPrice } from '../../lib/price';

// ===== Theme =====
const HEX = /^#[0-9a-f]{6}$/i;
export const FONTS = ['Tajawal', 'IBM Plex Sans Arabic', 'Noto Kufi Arabic', 'Cairo', 'Almarai', 'Amiri', 'Noto Naskh Arabic', 'Playfair Display', 'Cormorant Garamond', 'Inter'] as const;
const themeSchema = z.object({
  colors: z.object({ background: z.string().regex(HEX), surface: z.string().regex(HEX), text: z.string().regex(HEX), accent: z.string().regex(HEX), border: z.string().regex(HEX),
    accentText: z.string().regex(HEX).optional(), success: z.string().regex(HEX).optional(), danger: z.string().regex(HEX).optional() }),
  fonts: z.object({ arabic: z.enum(FONTS), latin: z.enum(FONTS), headingArabic: z.enum(FONTS).optional() }).optional(),
  radius: z.number().int().min(0).max(28).optional(),
  logoMediaId: z.number().int().nullable().optional(),
}).passthrough();

function luminance(hex: string) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return Math.round(((x + 0.05) / (y + 0.05)) * 100) / 100;
}

/** Published theme tokens (defaults = approved storefront palette: white, ivory, ink, muted gold). */
export async function getTheme(sql: Sql) {
  const t = await getConfig(sql, 'theme');
  const c = t.colors ?? {};
  return {
    colors: { background: c.background, surface: c.surface, text: c.text, accent: c.accent, border: c.border, accentText: c.accentText, success: c.success, danger: c.danger, warning: c.warning },
    fonts: { arabic: t.fonts.arabic, latin: t.fonts.latin, headingArabic: t.fonts.headingArabic ?? t.fonts.arabic },
    radius: t.radius, logoMediaId: t.logoMediaId ?? null,
  };
}

export async function saveThemeDraft(sql: Sql, actor: Actor, theme: unknown, reason?: string) {
  requirePerm(actor, 'cms.edit');
  const p = themeSchema.safeParse(theme);
  if (!p.success) throw invalid('bad_theme', 'إعدادات المظهر غير صالحة', { issues: p.error.issues.map((i) => i.path.join('.') + ': ' + i.message) });
  const c = p.data.colors;
  const warnings: string[] = [];
  const textRatio = contrast(c.text, c.background);
  if (textRatio < 4.5) throw invalid('low_contrast', `تباين النص مع الخلفية ${textRatio}:1 أقل من الحد الأدنى 4.5:1 (WCAG AA)`);
  if (contrast(c.text, c.surface) < 4.5) throw invalid('low_contrast', `تباين النص مع لون الأسطح ${contrast(c.text, c.surface)}:1 أقل من 4.5:1`);
  const btn = contrast(c.accentText ?? '#FFFFFF', c.accent);
  if (btn < 3) warnings.push(`تباين نص الأزرار مع اللون الذهبي ${btn}:1 — يُستعمل الذهبي للزخرفة والحدود، والأزرار الأساسية بلون النص`);
  const d = await saveConfigDraft(sql, actor, 'theme', p.data, reason);
  return { ...d, warnings, contrast: { text: textRatio, accentButton: btn } };
}
export const publishTheme = (sql: Sql, actor: Actor, reason: string) => publishConfig(sql, actor, 'theme', reason);
export const rollbackTheme = (sql: Sql, actor: Actor, version: number, reason: string) => rollbackConfig(sql, actor, 'theme', version, reason);
export async function themeHistory(sql: Sql, actor: Actor) {
  requirePerm(actor, 'cms.edit');
  return sql`SELECT version, status, reason, created_at, published_at FROM config_versions WHERE key = 'theme' ORDER BY version DESC LIMIT 50`;
}

// ===== Page builder =====
const words = (max: number) => z.object({ ar: z.string().max(max), fr: z.string().max(max).optional().default(''), en: z.string().max(max).optional() });
const bilingual = words(400);
const richText = words(20_000); // policy pages are long
const link = z.string().max(500).transform((v, ctx) => { const s = safeLink(v); if (!s) { ctx.addIssue({ code: 'custom', message: 'رابط غير آمن (https أو مسار داخلي فقط)' }); return z.NEVER; } return s; });
const blockSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('hero'), title: bilingual, subtitle: bilingual.optional(), mediaId: z.number().int(), ctaLabel: bilingual.optional(), ctaLink: link.optional(), secondaryLabel: bilingual.optional(), secondaryLink: link.optional() }),
  z.object({ type: z.literal('flash') }),
  z.object({ type: z.literal('taste_paths'), title: bilingual.optional(), paths: z.array(z.object({ mood: z.enum(['fresh', 'prestige', 'seduction', 'oud', 'musk', 'sweet']), label: bilingual, mediaId: z.number().int().nullable().optional() })).min(1).max(6) }),
  z.object({ type: z.literal('brand_products'), brandSlug: z.string().max(60), collectionSlug: z.string().max(60).optional(), title: bilingual.optional(), limit: z.number().int().min(2).max(24).default(8) }),
  z.object({ type: z.literal('product_grid'), title: bilingual.optional(), filter: z.object({ mood: z.string().optional(), family: z.string().optional(), isNew: z.boolean().optional(), sort: z.enum(['best', 'new', 'price_asc', 'price_desc']).optional() }).default({}), limit: z.number().int().min(2).max(24).default(8) }),
  z.object({ type: z.literal('discovery_cta'), title: bilingual, text: bilingual.optional(), mediaId: z.number().int().nullable().optional() }),
  z.object({ type: z.literal('banner'), mediaId: z.number().int(), alt: bilingual, link: link.optional() }),
  z.object({ type: z.literal('text'), html: richText }),
  z.object({ type: z.literal('trust'), items: z.array(z.object({ icon: z.enum(['truck', 'cod', 'shield', 'return', 'gift', 'support']), label: bilingual })).min(1).max(6) }),
  z.object({ type: z.literal('stories') }),
  z.object({ type: z.literal('faq'), items: z.array(z.object({ q: bilingual, a: bilingual })).min(1).max(30) }),
]);
const pageSchema = z.object({ blocks: z.array(blockSchema).max(40), seo: z.object({ title: bilingual.optional(), description: bilingual.optional() }).optional(), title: bilingual.optional() });
export type PageData = z.infer<typeof pageSchema>;

async function checkMedia(sql: Sql, ids: number[]) {
  if (!ids.length) return;
  const rows = await sql`SELECT id FROM media WHERE id = ANY(${ids}) AND is_private = false`;
  const ok = new Set(rows.map((r) => Number(r.id)));
  const missing = ids.filter((i) => !ok.has(i));
  if (missing.length) throw invalid('media_missing', `صور غير موجودة أو خاصة: ${missing.join(', ')}`);
}

function cleanPage(d: PageData): PageData {
  return { ...d, blocks: d.blocks.map((b) => (b.type === 'text' ? { ...b, html: { ar: sanitizeRich(b.html.ar), fr: sanitizeRich(b.html.fr ?? ''), ...(b.html.en ? { en: sanitizeRich(b.html.en) } : {}) } } : b)) };
}

async function revisionTarget(sql: Sql, entity: 'page' | 'article', key: string | number) {
  if (entity === 'page') { const [p] = await sql`SELECT id FROM pages WHERE slug = ${String(key)}`; if (!p) throw notFound('الصفحة'); return Number(p.id); }
  return Number(key);
}

async function saveRevision(sql: Sql, actor: Actor, entity: 'page' | 'article', entityId: number, data: unknown) {
  const [{ v }] = await sql`SELECT COALESCE(MAX(version),0)+1 AS v FROM content_revisions WHERE entity = ${entity} AND entity_id = ${entityId}`;
  await sql`DELETE FROM content_revisions WHERE entity = ${entity} AND entity_id = ${entityId} AND status = 'draft'`;
  const [r] = await sql`INSERT INTO content_revisions (entity, entity_id, version, status, data, created_by) VALUES (${entity}, ${entityId}, ${v}, 'draft', ${sql.json(data as any)}, ${actor.userId ?? null}) RETURNING version`;
  return Number(r.version);
}

async function publishRevision(sql: Sql, actor: Actor, entity: 'page' | 'article', entityId: number, version: number, at?: Date | null) {
  const [rev] = await sql`SELECT * FROM content_revisions WHERE entity = ${entity} AND entity_id = ${entityId} AND version = ${version}`;
  if (!rev) throw notFound('النسخة');
  if (at && at > clock.now()) {
    await sql`UPDATE content_revisions SET status = 'scheduled', publish_at = ${at} WHERE id = ${rev.id}`;
    return { scheduled: true, at };
  }
  await sql`UPDATE content_revisions SET status = 'archived' WHERE entity = ${entity} AND entity_id = ${entityId} AND status = 'published'`;
  await sql`UPDATE content_revisions SET status = 'published', published_by = ${actor.userId ?? null}, published_at = ${clock.now()}, publish_at = NULL WHERE id = ${rev.id}`;
  if (entity === 'article') await sql`UPDATE articles SET status = 'published', published_at = COALESCE(published_at, ${clock.now()}), updated_at = now() WHERE id = ${entityId}`;
  await audit(sql, actor, `${entity}.publish`, entity, entityId, { after: { version } });
  await emit(sql, 'ContentPublished', entity, entityId, { version });
  return { scheduled: false, version };
}

export async function savePageDraft(sql: Sql, actor: Actor, slug: string, data: unknown) {
  requirePerm(actor, 'cms.edit');
  const p = pageSchema.safeParse(data);
  if (!p.success) throw invalid('bad_page', 'محتوى الصفحة غير صالح', { issues: p.error.issues.map((i) => i.path.join('.') + ': ' + i.message) });
  const clean = cleanPage(p.data);
  await checkMedia(sql, clean.blocks.flatMap((b: any) => [b.mediaId, ...(b.paths ?? []).map((x: any) => x.mediaId)].filter((x) => typeof x === 'number')));
  const id = await revisionTarget(sql, 'page', slug);
  const version = await saveRevision(sql, actor, 'page', id, clean);
  await audit(sql, actor, 'page.draft', 'page', id, { after: { version } });
  return { version };
}

export async function publishPage(sql: Sql, actor: Actor, slug: string, version?: number, at?: Date | null) {
  requirePerm(actor, 'cms.publish');
  const id = await revisionTarget(sql, 'page', slug);
  const v = version ?? Number((await sql`SELECT version FROM content_revisions WHERE entity = 'page' AND entity_id = ${id} AND status = 'draft'`)[0]?.version ?? 0);
  if (!v) throw conflict('no_draft', 'لا توجد مسودة للنشر');
  return publishRevision(sql, actor, 'page', id, v, at);
}

/** Rollback = copy an older version into a new published version (history kept). */
export async function rollbackPage(sql: Sql, actor: Actor, slug: string, version: number) {
  requirePerm(actor, 'cms.publish');
  const id = await revisionTarget(sql, 'page', slug);
  const [old] = await sql`SELECT data FROM content_revisions WHERE entity = 'page' AND entity_id = ${id} AND version = ${version}`;
  if (!old) throw notFound('النسخة');
  const v = await saveRevision(sql, actor, 'page', id, old.data);
  return publishRevision(sql, actor, 'page', id, v);
}

export async function pageHistory(sql: Sql, actor: Actor, slug: string) {
  requirePerm(actor, 'cms.edit');
  const id = await revisionTarget(sql, 'page', slug);
  return sql`SELECT r.version, r.status, r.publish_at, r.created_at, r.published_at, u.name AS author FROM content_revisions r LEFT JOIN users u ON u.id = r.created_by
    WHERE r.entity = 'page' AND r.entity_id = ${id} ORDER BY r.version DESC`;
}

/** Scheduler: publish scheduled revisions whose time has come (idempotent). */
export async function publishScheduled(sql: Sql, actor: Actor) {
  const due = await sql`SELECT entity, entity_id, version FROM content_revisions WHERE status = 'scheduled' AND publish_at <= ${clock.now()} ORDER BY publish_at`;
  for (const d of due) await publishRevision(sql, actor, d.entity, Number(d.entity_id), Number(d.version));
  return due.length;
}

/** Resolve blocks into render-ready data (real products, real Flash state). `version` lets staff preview a draft. */
/** One tile per published brand: name + first real photo of one of its published products + count. */
export async function brandTiles(sql: Sql) {
  const rows = await sql`SELECT b.slug, b.name_ar, b.name_latin, (SELECT m.storage_key FROM media m WHERE m.id = b.logo_media_id AND NOT m.is_private) AS logo_key,
      (SELECT COUNT(*) FROM products p WHERE p.brand_id = b.id AND p.status = 'published') AS n,
      (SELECT m.storage_key FROM products p JOIN product_media pm ON pm.product_id = p.id JOIN media m ON m.id = pm.media_id
        WHERE p.brand_id = b.id AND p.status = 'published' AND NOT p.is_test_fixture AND pm.kind = 'bottle' AND NOT m.is_private ORDER BY p.published_at, pm.sort LIMIT 1) AS key
    FROM brands b WHERE b.published ORDER BY b.sort, b.id`;
  return rows.map((r) => ({ slug: r.slug as string, nameAr: r.name_ar as string, nameLatin: r.name_latin as string, count: Number(r.n), img: r.key ? '/media/' + String(r.key).replace(/^public\//, '') : null,
    logo: r.logo_key ? '/media/' + String(r.logo_key).replace(/^public\//, '') : null }));
}
/** One real perfume photo per house for the home brands shelf (ADR-075): a published perfume (not a gift set), bottle shot first, best seller first. */
export async function brandShelfImages(sql: Sql) {
  const rows = await sql`SELECT DISTINCT ON (b.id) b.slug, m.storage_key FROM brands b JOIN products p ON p.brand_id = b.id
      JOIN product_media pm ON pm.product_id = p.id JOIN media m ON m.id = pm.media_id
    WHERE b.published AND p.status = 'published' AND NOT p.is_test_fixture AND NOT m.is_private
    ORDER BY b.id, (p.product_type = 'perfume') DESC, (pm.kind = 'bottle') DESC,
      (SELECT COALESCE(SUM(ol.qty), 0) FROM order_lines ol JOIN skus s ON s.id = ol.sku_id WHERE s.product_id = p.id) DESC, p.published_at, pm.sort`;
  return new Map(rows.map((r) => [r.slug as string, '/media/' + String(r.storage_key).replace(/^public\//, '')]));
}
/** Up to n white-background bottle shots of published products (for the hero trio), preferring the given brand. */
export async function heroBottles(sql: Sql, brand = 'ibraq', n = 3) {
  const rows = await sql`SELECT DISTINCT ON (p.id) p.slug, p.name_latin, m.storage_key, b.slug = ${brand} AS pref, p.published_at, p.collection_id
    FROM products p JOIN brands b ON b.id = p.brand_id JOIN product_media pm ON pm.product_id = p.id JOIN media m ON m.id = pm.media_id
    WHERE p.status = 'published' AND NOT p.is_test_fixture AND pm.kind = 'bottle' AND NOT m.is_private AND p.collection_id IS NOT NULL
    ORDER BY p.id, pm.sort`;
  rows.sort((a, b) => Number(b.pref) - Number(a.pref) || String(a.slug).localeCompare(String(b.slug)));
  // one per collection first, so the trio shows the range (e.g. Diamond, Tobacco, Summer) rather than three of a kind
  const seen = new Set<string>(); const pick = [];
  for (const r of rows) if (!seen.has(String(r.collection_id)) && pick.length < n) { seen.add(String(r.collection_id)); pick.push(r); }
  for (const r of rows) if (pick.length < n && !pick.includes(r)) pick.push(r);
  return pick.map((r) => ({ slug: r.slug as string, name: r.name_latin as string, url: '/media/' + String(r.storage_key).replace(/^public\//, ''),
    scene: /-hero\.webp$/.test(String(r.storage_key)) }));
}
/** Every published product with a transparent cut-out in public/hero, interleaved by brand so each trio the hero shows mixes houses. */
export async function heroCutouts(sql: Sql) {
  const dir = join(process.cwd(), 'public', 'hero');
  if (!existsSync(dir)) return [];
  const slugs = readdirSync(dir).filter((f) => f.endsWith('.webp')).map((f) => f.slice(0, -5));
  if (!slugs.length) return [];
  const rows = await sql`SELECT p.slug, p.name_latin, p.brand_id FROM products p
    WHERE p.status = 'published' AND NOT p.is_test_fixture AND p.slug = ANY(${slugs}) ORDER BY p.slug`;
  const groups = new Map<string, { slug: string; name_latin: string }[]>();
  for (const r of rows) { const k = String(r.brand_id); groups.set(k, [...(groups.get(k) ?? []), r as unknown as { slug: string; name_latin: string }]); }
  const lists = [...groups.values()]; const out: { slug: string; name: string; url: string }[] = [];
  for (let i = 0; out.length < rows.length; i++) for (const l of lists) { const r = l[i]; if (r) out.push({ slug: r.slug, name: r.name_latin, url: `/hero/${r.slug}.webp` }); }
  return out;
}
/** Hero scenes (ADR-032): the cut-out bottles grouped by the character of their *declared* notes. A perfume joins a themed scene only
 * when its official notes put it there; perfumes without notes, and scenes with fewer than three bottles, stay in the main "prestige" scene. */
export type HeroBottle = { slug: string; name: string; brand: string | null; url: string; priceMinor: number | null; notes: string[]; notesFr: string[] };
export type HeroScene = { key: 'prestige' | 'oud' | 'rose' | 'fresh' | 'musk'; items: HeroBottle[] };
const SCENE_FAMILIES: Record<Exclude<HeroScene['key'], 'prestige'>, Partial<Record<Family, number>>> = {
  oud: { oud: 1, amber: 1, resin: 1, leather: 1, tobacco: 1, woody: 0.5, spicy: 0.5 },
  rose: { floral: 1, gourmand: 1, fruity: 0.8 },
  fresh: { aquatic: 1, citrus: 1, aromatic: 0.8, green: 1 },
  musk: { musk: 1, white_floral: 0.8, powdery: 1 },
};
export async function heroScenes(sql: Sql): Promise<HeroScene[]> {
  const cut = await heroCutouts(sql);
  if (cut.length < 3) return [];
  const rows = await sql`SELECT id, slug, notes FROM products WHERE slug = ANY(${cut.map((c) => c.slug)})`;
  const bySlug = new Map(rows.map((r) => [r.slug as string, r]));
  const cards = new Map((await catalog.cardsFor(sql, rows.map((r) => Number(r.id)))).map((c: any) => [c.slug as string, c]));
  const buckets: Record<HeroScene['key'], HeroBottle[]> = { prestige: [], oud: [], rose: [], fresh: [], musk: [] };
  for (const c of cut) {
    const r = bySlug.get(c.slug); const card: any = cards.get(c.slug);
    const n = r?.notes ?? {};
    const list = ['top', 'heart', 'base', 'key'].flatMap((k) => n[k] ?? []);
    const b: HeroBottle = { slug: c.slug, name: String(c.name).replace(new RegExp('^' + (card?.brandLatin ?? '') + '\\s+', 'i'), ''), brand: card?.brandLatin ?? null, url: c.url,
      priceMinor: card?.primary ? nowPrice(card.primary) : null, notes: list.slice(0, 3).map((x: any) => x.ar), notesFr: list.slice(0, 3).map((x: any) => x.fr) };
    const prof = familyProfile(noteSet(n));
    let best: HeroScene['key'] = 'prestige', top = 0.35;
    for (const [k, w] of Object.entries(SCENE_FAMILIES)) {
      const sc = prof.reduce((a, f) => a + f.share * ((w as any)[f.family] ?? 0), 0);
      if (sc > top) { top = sc; best = k as HeroScene['key']; }
    }
    buckets[best].push(b);
  }
  for (const k of ['oud', 'rose', 'fresh', 'musk'] as const) if (buckets[k].length < 3) { buckets.prestige.push(...buckets[k]); buckets[k] = []; }
  const out: HeroScene[] = [];
  const chunk = (key: HeroScene['key'], items: HeroBottle[]) => { for (let i = 0; i < items.length; i += 3) { const t = items.slice(i, i + 3); for (const x of [...items, ...buckets.prestige, ...cut.map(() => items[0])]) { if (t.length >= 3) break; if (x && !t.some((y) => y.slug === x.slug)) t.push(x); } out.push({ key, items: t }); } };
  const prest = buckets.prestige;
  if (prest.length >= 3) chunk('prestige', prest.slice(0, 3));
  for (const k of ['oud', 'rose', 'fresh', 'musk'] as const) if (buckets[k].length) chunk(k, buckets[k]);
  if (prest.length > 3) chunk('prestige', prest.slice(3));
  if (!out.length) chunk('prestige', prest);
  return out;
}
/** A real lifestyle photo of the newest published product, for a hero that has no owner photo yet. */
export async function heroFallbackPhoto(sql: Sql): Promise<{ url: string; slug: string; name: string } | null> {
  const [f] = await sql`SELECT m.storage_key, p.slug, p.name_latin FROM product_media pm JOIN media m ON m.id = pm.media_id JOIN products p ON p.id = pm.product_id
    WHERE p.status = 'published' AND NOT p.is_test_fixture AND pm.kind = 'lifestyle' AND NOT m.is_private ORDER BY p.published_at DESC NULLS LAST, pm.id LIMIT 1`;
  return f ? { url: '/media/' + String(f.storage_key).replace(/^public\//, ''), slug: f.slug, name: f.name_latin } : null;
}
export async function renderPage(sql: Sql, slug: string, opts: { actor?: Actor; version?: number; lang?: 'ar' | 'fr' | 'en' } = {}) {
  const [pg] = await sql`SELECT id FROM pages WHERE slug = ${slug}`;
  if (!pg) return null;
  const preview = opts.version != null && opts.actor && can(opts.actor, 'cms.edit');
  const [rev] = preview ? await sql`SELECT data, version, status FROM content_revisions WHERE entity = 'page' AND entity_id = ${pg.id} AND version = ${opts.version!}`
    : await sql`SELECT data, version, status FROM content_revisions WHERE entity = 'page' AND entity_id = ${pg.id} AND status = 'published'`;
  if (!rev) return { slug, published: false, version: null, blocks: [] as any[] };
  const blocks: any[] = [];
  const mediaIds = new Set<number>();
  for (const b of (rev.data as PageData).blocks) {
    if (b.type === 'brand_products') {
      const r = await catalog.listProducts(sql, { brand: b.brandSlug, collection: b.collectionSlug });
      blocks.push({ ...b, products: r.items.slice(0, b.limit) });
    } else if (b.type === 'product_grid') {
      const r = await catalog.listProducts(sql, { mood: b.filter.mood, family: b.filter.family, isNew: b.filter.isNew, sort: b.filter.sort });
      blocks.push({ ...b, products: r.items.slice(0, b.limit) });
    } else if (b.type === 'flash') {
      blocks.push({ ...b, data: await flash.publicToday(sql, opts.lang ?? 'ar') });
    } else if (b.type === 'stories') {
      const s = await sql`SELECT s.id, s.title_ar, s.title_fr, s.kind, m.storage_key, s.cta_url, p.slug AS product_slug FROM stories s LEFT JOIN media m ON m.id = s.media_id LEFT JOIN products p ON p.id = s.cta_product_id
        WHERE s.active AND (s.starts_at IS NULL OR s.starts_at <= ${clock.now()}) AND (s.ends_at IS NULL OR s.ends_at > ${clock.now()}) ORDER BY s.sort, s.id LIMIT 12`;
      blocks.push({ ...b, items: s });
    } else blocks.push(b);
    for (const id of [(b as any).mediaId, ...((b as any).paths ?? []).map((x: any) => x.mediaId)]) if (typeof id === 'number') mediaIds.add(id);
  }
  const media = mediaIds.size ? await sql`SELECT id, storage_key, alt_ar, alt_fr, width, height FROM media WHERE id = ANY(${[...mediaIds]}) AND is_private = false` : [];
  // Hero without an owner photo: use a real lifestyle photo of a published product (never a placeholder).
  let heroFallback: { url: string; slug: string; name: string } | null = null;
  const hero = blocks.find((b) => b.type === 'hero');
  const heroMedia = hero && typeof hero.mediaId === 'number' ? media.find((m) => Number(m.id) === hero.mediaId) : null;
  if (hero && (!heroMedia || String(heroMedia.storage_key).startsWith('public/test/'))) {
    heroFallback = await heroFallbackPhoto(sql);
  }
  return { slug, published: rev.status === 'published', version: Number(rev.version), seo: (rev.data as PageData).seo ?? null, title: (rev.data as PageData).title ?? null, blocks, heroFallback, brandTiles: slug === 'home' ? await brandTiles(sql) : [],
    media: Object.fromEntries(media.map((m) => [Number(m.id), { url: '/media/' + String(m.storage_key).replace(/^public\//, ''), altAr: m.alt_ar, altFr: m.alt_fr, w: m.width, h: m.height }])) };
}

// ===== Articles =====
const articleSchema = z.object({ title: bilingual, excerpt: bilingual.optional(), body: bilingual, coverMediaId: z.number().int().nullable().optional(), seo: z.object({ title: bilingual.optional(), description: bilingual.optional() }).optional() });

export async function createArticle(sql: Sql, actor: Actor, a: { slug?: string; category?: string; tags?: string[]; relatedProductIds?: number[]; data: unknown }) {
  requirePerm(actor, 'cms.edit');
  const p = articleSchema.safeParse(a.data);
  if (!p.success) throw invalid('bad_article', 'المقال غير صالح', { issues: p.error.issues.map((i) => i.path.join('.') + ': ' + i.message) });
  const slug = a.slug ?? slugify(p.data.title.fr || p.data.title.ar);
  const [dup] = await sql`SELECT 1 FROM articles WHERE slug = ${slug}`;
  if (dup) throw conflict('duplicate_slug', 'الرابط مستخدم');
  const [r] = await sql`INSERT INTO articles (slug, category, tags, author_user_id, related_product_ids) VALUES (${slug}, ${a.category ?? null}, ${a.tags ?? []}, ${actor.userId ?? null}, ${a.relatedProductIds ?? []}) RETURNING id`;
  const version = await saveRevision(sql, actor, 'article', Number(r.id), cleanArticle(p.data));
  return { id: Number(r.id), slug, version };
}
function cleanArticle(d: z.infer<typeof articleSchema>) {
  return { ...d, title: { ar: plainText(d.title.ar, 200), fr: plainText(d.title.fr ?? '', 200) }, body: { ar: sanitizeRich(d.body.ar), fr: sanitizeRich(d.body.fr ?? '') } };
}
export async function saveArticleDraft(sql: Sql, actor: Actor, id: number, data: unknown) {
  requirePerm(actor, 'cms.edit');
  const p = articleSchema.safeParse(data);
  if (!p.success) throw invalid('bad_article', 'المقال غير صالح');
  return { version: await saveRevision(sql, actor, 'article', id, cleanArticle(p.data)) };
}
export async function publishArticle(sql: Sql, actor: Actor, id: number, version?: number, at?: Date | null) {
  requirePerm(actor, 'cms.publish');
  const v = version ?? Number((await sql`SELECT version FROM content_revisions WHERE entity = 'article' AND entity_id = ${id} AND status = 'draft'`)[0]?.version ?? 0);
  if (!v) throw conflict('no_draft', 'لا توجد مسودة للنشر');
  return publishRevision(sql, actor, 'article', id, v, at);
}
export async function rollbackArticle(sql: Sql, actor: Actor, id: number, version: number) {
  requirePerm(actor, 'cms.publish');
  const [old] = await sql`SELECT data FROM content_revisions WHERE entity = 'article' AND entity_id = ${id} AND version = ${version}`;
  if (!old) throw notFound('النسخة');
  const v = await saveRevision(sql, actor, 'article', id, old.data);
  return publishRevision(sql, actor, 'article', id, v);
}
export async function publicArticle(sql: Sql, slug: string) {
  const [a] = await sql`SELECT a.id, a.slug, a.category, a.tags, a.related_product_ids, a.published_at, r.data, r.version FROM articles a
    JOIN content_revisions r ON r.entity = 'article' AND r.entity_id = a.id AND r.status = 'published' WHERE a.slug = ${slug} AND a.status = 'published'`;
  if (!a) return null;
  const related = await catalog.cardsFor(sql, (a.related_product_ids ?? []).map(Number));
  return { slug: a.slug, category: a.category, tags: a.tags, publishedAt: a.published_at, version: Number(a.version), ...(a.data as any), related };
}
/** Slugs of the published static pages (delivery, returns…), so that a link never opens a 404. */
export async function publishedPages(sql: Sql): Promise<string[]> {
  return (await sql`SELECT p.slug FROM pages p JOIN content_revisions r ON r.entity = 'page' AND r.entity_id = p.id AND r.status = 'published'`).map((r) => r.slug as string);
}
export async function listArticles(sql: Sql) {
  return sql`SELECT a.slug, a.category, a.published_at, r.data->'title' AS title, r.data->'excerpt' AS excerpt FROM articles a
    JOIN content_revisions r ON r.entity = 'article' AND r.entity_id = a.id AND r.status = 'published' WHERE a.status = 'published' ORDER BY a.published_at DESC LIMIT 50`;
}

/** Owner creates a new static page (policy, landing…). Content then goes through draft → publish like any page. */
export async function createPage(sql: Sql, actor: Actor, slug: string) {
  requirePerm(actor, 'cms.edit');
  if (!/^[a-z0-9-]{2,80}$/.test(slug)) throw invalid('bad_slug', 'الرابط: حروف لاتينية صغيرة وأرقام وشرطات فقط');
  const [dup] = await sql`SELECT 1 FROM pages WHERE slug = ${slug}`;
  if (dup) throw conflict('duplicate_slug', 'الرابط مستخدم');
  const [r] = await sql`INSERT INTO pages (slug, kind) VALUES (${slug}, 'static') RETURNING id`;
  await audit(sql, actor, 'page.create', 'page', Number(r.id), { after: { slug } });
  return Number(r.id);
}
/** Brands-page worlds (ADR-093): transparent bottle cut-outs of published products (public/hero + public/cutouts), grouped by brand slug. */
export async function brandCutouts(sql: Sql) {
  const files = new Map<string, string>();
  for (const d of ['hero', 'cutouts']) {
    const dir = join(process.cwd(), 'public', d);
    if (existsSync(dir)) for (const f of readdirSync(dir)) if (f.endsWith('.webp')) files.set(f.slice(0, -5), `/${d}/${f}`);
  }
  const out = new Map<string, { slug: string; name: string; url: string }[]>();
  if (!files.size) return out;
  const rows = await sql`SELECT p.slug, p.name_latin, b.slug AS brand FROM products p JOIN brands b ON b.id = p.brand_id
    WHERE p.status = 'published' AND NOT p.is_test_fixture AND p.slug = ANY(${[...files.keys()]}) ORDER BY p.published_at, p.id`;
  for (const r of rows) out.set(r.brand as string, [...(out.get(r.brand as string) ?? []), { slug: r.slug as string, name: r.name_latin as string, url: files.get(r.slug as string)! }]);
  return out;
}
/** Brands-page ideas (ADR-094): every published product with its *declared* scent groups, type, sizes and cut-out, grouped by brand.
 * A product joins a scent group only when its declared notes put at least 20% of their weight there; products without notes join none. */
export const SCENT_GROUPS = { oud: ['oud', 'woody', 'leather', 'tobacco', 'resin'], warm: ['amber', 'spicy'], floral: ['floral', 'white_floral', 'powdery'],
  fresh: ['citrus', 'aquatic', 'green', 'aromatic'], sweet: ['gourmand', 'fruity'], musk: ['musk'] } as const;
export type ScentGroup = keyof typeof SCENT_GROUPS;
export async function brandProducts(sql: Sql) {
  const cuts = await brandCutouts(sql); const cutBySlug = new Map([...cuts.values()].flat().map((c) => [c.slug, c.url]));
  const rows = await sql`SELECT b.slug AS brand, p.slug, p.name_latin, p.product_type, p.notes,
      COALESCE((SELECT array_agg(DISTINCT s.size_ml::float) FROM skus s WHERE s.product_id = p.id AND s.size_ml IS NOT NULL), '{}') AS sizes
    FROM products p JOIN brands b ON b.id = p.brand_id WHERE p.status = 'published' AND NOT p.is_test_fixture ORDER BY p.published_at, p.id`;
  const out = new Map<string, { slug: string; name: string; type: string; sizes: number[]; groups: ScentGroup[]; noted: boolean; cut: string | null }[]>();
  for (const r of rows) {
    const ns = noteSet(r.notes); const prof = hasNotes(ns) ? familyProfile(ns) : [];
    const groups = (Object.keys(SCENT_GROUPS) as ScentGroup[]).filter((g) => prof.filter((x) => (SCENT_GROUPS[g] as readonly string[]).includes(x.family)).reduce((a, x) => a + x.share, 0) >= 0.2);
    const item = { slug: r.slug as string, name: r.name_latin as string, type: r.product_type as string, sizes: (r.sizes as number[]).map(Number), groups, noted: prof.length > 0, cut: cutBySlug.get(r.slug as string) ?? null };
    out.set(r.brand as string, [...(out.get(r.brand as string) ?? []), item]);
  }
  return out;
}
