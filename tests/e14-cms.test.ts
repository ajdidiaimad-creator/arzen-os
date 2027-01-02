/** E14 — CMS (service level): change colour, font, Hero, image, discount, shipping, loyalty rule and an article revision; preview,
 * publish and rollback; a confirmed order keeps its historical snapshot; cart, favorites and checkout from the cart work.
 * (RTL/FR/mobile rendering, contrast in the browser, keyboard and touch sizes are verified in the Playwright suite.) */
import { describe, it, expect, beforeAll } from 'vitest';
import { tx } from '@/server/core/db';
import { customerActor, guestActor } from '@/server/core/actor';
import { getConfig, setConfig, rollbackConfig } from '@/server/core/config';
import * as cms from '@/server/cms/service';
import * as store from '@/server/storefront/service';
import * as orders from '@/server/orders/service';
import { resetData, makeBranch, makeUser, makeSku, stock, zone, sql, uniq } from './helpers';

describe('E14 CMS & storefront state', () => {
  let web: any, owner: any, marketing: any, cashier: any, sku: number, productId: number, heroImg: number, heroImg2: number;
  beforeAll(async () => {
    await resetData();
    web = await makeBranch('WEB', 'online');
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    marketing = await makeUser('mk@t.local', [{ role: 'marketing' }]);
    cashier = await makeUser('cashier@t.local', [{ role: 'cashier', branchId: web.id }]);
    const s = await makeSku(owner, { priceMad: 600, name: 'Hero Product E14', moods: ['fresh'] });
    sku = s.skuId; productId = s.productId;
    await stock(sku, web.id, 5, 25000);
    await zone('Casablanca', 30);
    const mk = async (alt: string) => Number((await sql()`INSERT INTO media (storage_key, filename, mime, bytes, is_test_fixture, alt_ar) VALUES (${uniq('public/test/hero-') + '.webp'}, 'hero.webp', 'image/webp', 1000, true, ${alt}) RETURNING id`)[0].id);
    heroImg = await mk('صورة البطل 1'); heroImg2 = await mk('صورة البطل 2');
  });

  const home = (title: string, img: number) => ({
    title: { ar: 'الرئيسية', fr: 'Accueil' },
    blocks: [
      { type: 'hero', title: { ar: title, fr: 'Votre parfum… votre signature' }, subtitle: { ar: 'منتجات خليجية أصلية', fr: '' }, mediaId: img, ctaLabel: { ar: 'اكتشف', fr: 'Découvrir' }, ctaLink: '/shop' },
      { type: 'flash' },
      { type: 'taste_paths', paths: [{ mood: 'fresh', label: { ar: 'انتعاش', fr: 'Fraîcheur' } }, { mood: 'prestige', label: { ar: 'هيبة', fr: 'Prestige' } }, { mood: 'seduction', label: { ar: 'جاذبية', fr: 'Séduction' } }] },
      { type: 'brand_products', brandSlug: 'ibraq', title: { ar: 'مختارات إبراق', fr: 'Sélection Ibraq' }, limit: 8 },
      { type: 'text', html: { ar: '<p>نص<script>alert(1)</script></p>', fr: '' } },
    ],
  });

  it('theme: colour and font change with contrast guard, publish and rollback', async () => {
    const t0 = await cms.getTheme(sql());
    expect(t0.colors.background).toBe('#FAF8F4');
    await expect(tx((t) => cms.saveThemeDraft(t, owner, { colors: { ...t0.colors, text: '#DDDDDD' } }))).rejects.toMatchObject({ code: 'low_contrast' });
    await expect(tx((t) => cms.saveThemeDraft(t, cashier, { colors: t0.colors }))).rejects.toMatchObject({ code: 'forbidden' });
    const d = await tx((t) => cms.saveThemeDraft(t, marketing, { colors: { ...t0.colors, accent: '#9C7F4F' }, fonts: { arabic: 'IBM Plex Sans Arabic', latin: 'Cormorant Garamond' } }, 'ذهبي أغمق'));
    expect(d.contrast.text).toBeGreaterThanOrEqual(4.5);
    expect((await cms.getTheme(sql())).colors.accent).toBe('#C3A16A'); // draft is not live
    await expect(tx((t) => cms.publishTheme(t, cashier, 'x'))).rejects.toMatchObject({ code: 'forbidden' });
    const v = await tx((t) => cms.publishTheme(t, owner, 'اعتماد'));
    expect((await cms.getTheme(sql())).colors.accent).toBe('#9C7F4F');
    expect((await cms.getTheme(sql())).fonts.arabic).toBe('IBM Plex Sans Arabic');
    await tx((t) => cms.saveThemeDraft(t, owner, { colors: { ...t0.colors, accent: '#8A6D3B' } }));
    await tx((t) => cms.publishTheme(t, owner, 'تجربة'));
    await tx((t) => cms.rollbackTheme(t, owner, v, 'العودة'));
    expect((await cms.getTheme(sql())).colors.accent).toBe('#9C7F4F');
    const hist = await cms.themeHistory(sql(), owner);
    expect(hist.length).toBeGreaterThanOrEqual(3); // history kept
  });

  it('home page: draft, staff preview, publish, hero/image change, rollback; script stripped; unsafe link refused', async () => {
    await expect(tx((t) => cms.savePageDraft(t, owner, 'home', { blocks: [{ type: 'hero', title: { ar: 'x' }, mediaId: heroImg, ctaLink: 'javascript:alert(1)' }] }))).rejects.toMatchObject({ code: 'bad_page' });
    await expect(tx((t) => cms.savePageDraft(t, owner, 'home', { blocks: [{ type: 'hero', title: { ar: 'x' }, mediaId: 999999 }] }))).rejects.toMatchObject({ code: 'media_missing' });
    const empty = await cms.renderPage(sql(), 'home');
    expect(empty).toMatchObject({ published: false, blocks: [] }); // nothing invented before the owner publishes
    const { version: v1 } = await tx((t) => cms.savePageDraft(t, marketing, 'home', home('منتجك… بصمتك', heroImg)));
    const preview = await cms.renderPage(sql(), 'home', { actor: marketing, version: v1 });
    expect(preview!.blocks[0].title.ar).toBe('منتجك… بصمتك');
    expect((await cms.renderPage(sql(), 'home', { actor: guestActor(), version: v1 }))!.published).toBe(false); // guests cannot preview drafts
    await tx((t) => cms.publishPage(t, owner, 'home'));
    const live = await cms.renderPage(sql(), 'home');
    expect(live!.published).toBe(true);
    expect(live!.blocks[4].html.ar).toBe('<p>نص</p>');
    expect(live!.blocks[3].products.map((p: any) => p.id)).toContain(productId);
    expect(live!.media![heroImg].altAr).toBe('صورة البطل 1');
    await tx((t) => cms.savePageDraft(t, owner, 'home', home('عنوان جديد', heroImg2)));
    await tx((t) => cms.publishPage(t, owner, 'home'));
    expect((await cms.renderPage(sql(), 'home'))!.blocks[0].mediaId).toBe(heroImg2);
    await tx((t) => cms.rollbackPage(t, owner, 'home', v1));
    const back = await cms.renderPage(sql(), 'home');
    expect(back!.blocks[0].title.ar).toBe('منتجك… بصمتك');
    expect((await cms.pageHistory(sql(), owner, 'home')).length).toBe(3);
  });

  it('the blog drafts are valid, long enough to be real articles, and wait for the owner', async () => {
    const { ARTICLES } = await import('../scripts/articles');
    for (const a of ARTICLES) {
      const r = await tx((t) => cms.createArticle(t, marketing, { slug: a.slug, data: { title: a.title, excerpt: a.excerpt, body: a.body, seo: a.seo } }));
      const [saved] = await sql()`SELECT data FROM content_revisions WHERE entity = 'article' AND entity_id = ${r.id}`;
      expect(saved.data.body.fr.length).toBeGreaterThan(1200);
      expect(saved.data.body.ar.length).toBeGreaterThan(1000);
      expect(a.seo.description.fr.length).toBeLessThanOrEqual(165);
      expect(await cms.publicArticle(sql(), a.slug)).toBeNull();
    }
  });
  it('article revision: publish, edit, rollback; body sanitized', async () => {
    const a = await tx((t) => cms.createArticle(t, marketing, { slug: 'kayf-takhtar-oud', category: 'دليل', relatedProductIds: [productId],
      data: { title: { ar: 'كيف تختار منتج العود', fr: 'Choisir un oud' }, body: { ar: '<h2>مقدمة</h2><p onclick="x()">العود…</p><iframe src="https://evil"></iframe>', fr: '' } } }));
    await tx((t) => cms.publishArticle(t, owner, a.id));
    const p1 = await cms.publicArticle(sql(), 'kayf-takhtar-oud');
    expect(p1!.body.ar).toBe('<h2>مقدمة</h2><p>العود…</p>');
    expect(p1!.related[0].id).toBe(productId);
    await tx((t) => cms.saveArticleDraft(t, marketing, a.id, { title: { ar: 'عنوان معدّل', fr: '' }, body: { ar: '<p>نسخة 2</p>', fr: '' } }));
    await tx((t) => cms.publishArticle(t, owner, a.id));
    expect((await cms.publicArticle(sql(), 'kayf-takhtar-oud'))!.title.ar).toBe('عنوان معدّل');
    await tx((t) => cms.rollbackArticle(t, owner, a.id, a.version));
    expect((await cms.publicArticle(sql(), 'kayf-takhtar-oud'))!.title.ar).toBe('كيف تختار منتج العود');
  });

  let placedNumber: string, placedTotal: number;
  it('cart, favorites and checkout from the cart; a confirmed order keeps its snapshot after discount/shipping/loyalty changes', async () => {
    const c = await tx((t) => store.getOrCreateCart(t, null, guestActor()));
    await expect(tx((t) => store.setLine(t, c.token, { skuId: sku, qty: 9 }))).rejects.toMatchObject({ code: 'insufficient_stock' });
    const v = await tx((t) => store.setLine(t, c.token, { skuId: sku, qty: 1 }));
    expect(v.count).toBe(1);
    expect(v.pricing!.totalMinor).toBe(60000); // shipping shown once the city is known
    expect(v.pricing!.shippingKnown).toBe(false);
    expect((await store.viewCart(sql(), c.token, { city: 'Casablanca' })).pricing!.totalMinor).toBe(60000 + 3000);
    const res = await tx((t) => store.checkout(t, guestActor(), c.token, { branchId: web.id, contact: { name: 'Imane', phone: '0661001401' }, address: { city: 'Casablanca', line1: 'Gauthier' },
      deliveryMethod: 'delivery', paymentMethod: 'cod', idempotencyKey: 'e14-co' }));
    placedNumber = res.number; placedTotal = res.totalMinor;
    await expect(tx((t) => store.setLine(t, c.token, { skuId: sku, qty: 1 }))).rejects.toMatchObject({ code: 'not_found' }); // converted cart is closed
    const [o] = await sql()`SELECT id, customer_id FROM orders WHERE number = ${placedNumber}`;
    await tx((t) => orders.confirmOrder(t, owner, Number(o.id)));
    // owner changes: a 20% promotion, shipping price, loyalty rule
    await sql()`INSERT INTO promotions (name, type, status, stackable, channels, rule) VALUES ('-20%', 'percent', 'active', false, '{web}', ${sql().json({ bps: 2000 })})`;
    await sql()`UPDATE delivery_zones SET price_minor = 4500 WHERE city = 'Casablanca'`;
    await tx((t) => setConfig(t, owner, 'loyalty', { enabled: true, points_per_mad: 2, point_value_minor: 10 }, 'قاعدة جديدة'));
    const after = await orders.trackOrder(sql(), { number: placedNumber, phone: '0661001401' });
    expect(after.totalMinor).toBe(placedTotal);
    expect(after.shippingMinor).toBe(3000);
    const [snap] = await sql()`SELECT pricing_snapshot->>'totalMinor' AS t FROM orders WHERE number = ${placedNumber}`;
    expect(Number(snap.t)).toBe(placedTotal);
    // new carts see the new rules
    const c2 = await tx((t) => store.getOrCreateCart(t, null, guestActor()));
    await tx((t) => store.setLine(t, c2.token, { skuId: sku, qty: 1 }));
    expect((await store.viewCart(sql(), c2.token, { city: 'Casablanca' })).pricing!.totalMinor).toBe(48000 + 4500);
    expect((await getConfig(sql(), 'loyalty')).points_per_mad).toBe(2);
    const me = customerActor(Number(o.customer_id));
    expect(await tx((t) => store.toggleFavorite(t, me, productId))).toEqual({ favorite: true });
    expect((await store.favorites(sql(), me)).map((p) => p.id)).toEqual([productId]);
    expect(await tx((t) => store.toggleFavorite(t, me, productId))).toEqual({ favorite: false });
    await expect(tx((t) => store.toggleFavorite(t, guestActor(), productId))).rejects.toMatchObject({ code: 'forbidden' });
    const ver = Number((await sql()`SELECT version FROM config_versions WHERE key = 'loyalty' AND status = 'published'`)[0].version);
    expect(ver).toBeGreaterThan(0);
    await expect(tx((t) => rollbackConfig(t, owner, 'loyalty', 999, 'x'))).rejects.toMatchObject({ code: 'no_version' });
  });
});
