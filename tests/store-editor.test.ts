/** ADR-130: the store editor. What the owner writes is kept, what is unsafe is dropped, and an untouched store stays as it was. */
import { describe, it, expect, beforeAll } from 'vitest';
import { existsSync } from 'node:fs';
import { cp, COPY, HERO_WATCHES, MENU_ITEMS, menuShown, normalizeCopy, normalizeMenu, normalizePics, okHref } from '@/lib/site-copy';
import { normalizeLayout } from '@/server/cms/storefront';
import { tx } from '@/server/core/db';
import { discardConfigDraft, getConfig, publishConfig, saveConfigDraft } from '@/server/core/config';
import { deleteRedirect, deleteStory, setStoryActive } from '@/server/backoffice/service';
import { resetData, makeUser, sql } from './helpers';

describe('store words, menu and pictures', () => {
  const c = COPY[0];
  it('an untouched store keeps its own words, menu and pictures', () => {
    const l = normalizeLayout({});
    expect(l.copy).toEqual({}); expect(l.pics).toEqual({}); expect(l.footHide).toEqual([]);
    expect(l.menu.map((m) => m.key)).toEqual(MENU_ITEMS.map((m) => m.key));
    expect(l.menu.every(menuShown)).toBe(true);
    expect([cp({}, c.key, 'ar'), cp({}, c.key, 'fr'), cp({}, c.key, 'en')]).toEqual(c.d);
  });
  it('a language left empty keeps the store text; long and unknown entries are cut or dropped', () => {
    const copy = normalizeCopy({ [c.key]: { ar: 'كلام جديد', fr: 'x'.repeat(5000) }, nope: { ar: 'x' } });
    expect(Object.keys(copy)).toEqual([c.key]);
    expect(copy[c.key].fr).toHaveLength(c.max);
    expect(cp(copy, c.key, 'ar')).toBe('كلام جديد');
    expect(cp(copy, c.key, 'en')).toBe(c.d[2]);
  });
  it('only safe links are accepted', () => {
    for (const ok of ['/brand/ibraq', '/ar/shop?x=1', 'https://instagram.com/arzen']) expect(okHref(ok), ok).toBe(true);
    for (const bad of ['javascript:alert(1)', '//evil.example', '/\\evil.example', 'http://x.com', '/admin', '/api/x', '/pos', 'https://x', '/a b', '/"x', '', null]) expect(okHref(bad), String(bad)).toBe(false);
  });
  it('own links show only once named and valid; at most five; repeated keys are dropped', () => {
    const own = (n: number, href: string, ar = 'رابط') => ({ key: `x${n}`, on: true, label: { ar, fr: '', en: '' }, href });
    const m = normalizeMenu([{ key: MENU_ITEMS[1].key, on: false }, own(1, '/gift'), own(1, '/shop'), own(2, 'javascript:1'), own(3, '/shop', ''), own(4, '/a'), own(5, '/b'), own(6, '/c'), { key: 'zz', href: '/x' }]);
    expect(m[0]).toMatchObject({ key: MENU_ITEMS[1].key, on: false });
    expect(m.filter((x) => x.href !== undefined).map((x) => x.key)).toEqual(['x1', 'x2', 'x3', 'x4', 'x5']);
    expect(m.filter((x) => x.href !== undefined && menuShown(x)).map((x) => x.key)).toEqual(['x1', 'x4', 'x5']);
    expect(MENU_ITEMS.every((x) => m.some((y) => y.key === x.key))).toBe(true);
  });
  it('the running watch is one of ours, and the first one when nothing valid is chosen', () => {
    expect(normalizeLayout({}).heroWatch).toBe(HERO_WATCHES[0].key);
    expect(normalizeLayout({ heroWatch: 'https://evil.example/x' }).heroWatch).toBe(HERO_WATCHES[0].key);
    for (const w of HERO_WATCHES) { expect(normalizeLayout({ heroWatch: w.key }).heroWatch).toBe(w.key); expect(existsSync(`public${w.src}`), w.src).toBe(true); }
  });
  it('only our own pictures', () => {
    expect(normalizePics({ women: '/media/public/a.webp', men: 'https://evil.example/a.jpg', story: '/media/../x.jpg', other: '/media/a.jpg' })).toEqual({ women: '/media/public/a.webp' });
  });
});

describe('drafts, stories and redirects', () => {
  let owner: any, cashier: any;
  beforeAll(async () => { await resetData(); owner = await makeUser('own@t.local', [{ role: 'owner' }]); cashier = await makeUser('c@t.local', [{ role: 'cashier' }]); });
  it('discarding removes the draft and leaves the live store', async () => {
    await tx(async (t) => { await saveConfigDraft(t, owner, 'storefront_home', normalizeLayout({ announcement: { ar: 'حي' } }), 't'); await publishConfig(t, owner, 'storefront_home', 't'); });
    await tx((t) => saveConfigDraft(t, owner, 'storefront_home', normalizeLayout({ announcement: { ar: 'مسودة' } }), 't'));
    await expect(tx((t) => discardConfigDraft(t, cashier, 'storefront_home'))).rejects.toMatchObject({ code: 'forbidden' });
    await tx((t) => discardConfigDraft(t, owner, 'storefront_home'));
    expect(await sql()`SELECT 1 FROM config_versions WHERE key = 'storefront_home' AND status = 'draft'`).toHaveLength(0);
    expect((await getConfig<any>(sql(), 'storefront_home')).announcement.ar).toBe('حي');
    expect(await sql()`SELECT 1 FROM audit_logs WHERE action = 'config.discard'`).toHaveLength(1);
  });
  it('a story can be hidden then removed, a redirect removed, by those who may publish', async () => {
    const [s] = await sql()`INSERT INTO stories (title_ar, title_fr, kind, active) VALUES ('ق', 'h', 'image', true) RETURNING id`;
    const id = Number(s.id);
    await expect(tx((t) => deleteStory(t, cashier, id))).rejects.toMatchObject({ code: 'forbidden' });
    await tx((t) => setStoryActive(t, owner, id, false));
    expect((await sql()`SELECT active FROM stories WHERE id = ${id}`)[0].active).toBe(false);
    await tx((t) => deleteStory(t, owner, id));
    await expect(tx((t) => setStoryActive(t, owner, id, true))).rejects.toMatchObject({ code: 'no_story' });
    await sql()`INSERT INTO redirects (from_path, to_path) VALUES ('/old-x', '/shop')`;
    await tx((t) => deleteRedirect(t, owner, '/old-x'));
    await expect(tx((t) => deleteRedirect(t, owner, '/old-x'))).rejects.toMatchObject({ code: 'no_redirect' });
  });
});
