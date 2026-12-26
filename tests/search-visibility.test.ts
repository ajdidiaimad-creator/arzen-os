/** ADR-125: search engines hear about each change once, sold out is said plainly, and notes read in the page's language. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { indexNowKey, pingSearch } from '@/server/seo/indexnow';
import { brandFacts, brandFaq } from '@/server/seo/facts';
import { canonNote, shownNote } from '@/lib/scent';
import { tr } from '@/lib/en';
import { verificationCode } from '@/lib/seo';
import { GET as llms } from '@/app/llms.txt/route';
import { resetData, makeBranch, makeUser, makeSku, stock, sql } from './helpers';

const BASE = 'https://shop.example', env = process.env.APP_ENV;
const due = () => sql()`UPDATE search_pings SET sent_at = now() - interval '1 hour' WHERE path = '#checked'`;
describe('IndexNow', () => {
  let a: any, b: any, web: any; const sent: any[] = [];
  const send = (status: number) => async (body: any) => { sent.push(body); return status; };
  const paths = () => sent.at(-1).urlList.map((u: string) => u.replace(BASE, ''));
  beforeAll(async () => {
    await resetData(); await sql()`DELETE FROM search_pings`; process.env.APP_ENV = 'production';
    web = await makeBranch('WEB', 'online'); const owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    a = await makeSku(owner, { priceMad: 300, name: 'Ping one' }); b = await makeSku(owner, { priceMad: 200, name: 'Ping two' });
    await stock(a.skuId, web.id, 3, 10000);
    await sql()`UPDATE products SET is_test_fixture = false, status = 'published'`;
  });
  afterAll(() => { process.env.APP_ENV = env; });
  it('stays silent outside the live store', async () => {
    process.env.APP_ENV = 'staging'; expect(await pingSearch(sql(), BASE, send(200))).toHaveProperty('skipped'); process.env.APP_ENV = 'production';
    expect(await pingSearch(sql(), 'http://localhost:3000', send(200))).toHaveProperty('skipped'); expect(sent).toHaveLength(0);
  });
  it('tries again after a refusal, then sends each page in its three languages, once', async () => {
    expect(await pingSearch(sql(), BASE, send(429))).toEqual({ sent: 0, status: 429 });
    expect(await pingSearch(sql(), BASE, send(200))).toEqual({ skipped: 'recent' });
    await due(); expect(await pingSearch(sql(), BASE, send(202))).toEqual({ sent: 6, status: 202 });
    expect(sent.at(-1)).toMatchObject({ host: 'shop.example', key: indexNowKey() }); expect(paths().some((p: string) => p.startsWith('/ar/p/'))).toBe(true);
    await due(); expect(await pingSearch(sql(), BASE, send(200))).toEqual({ sent: 0 });
  });
  it('sends a perfume that sold out, and one that was removed', async () => {
    const slug = async (id: number) => (await sql()`SELECT slug FROM products WHERE id = ${id}`)[0].slug;
    await stock(b.skuId, web.id, 2, 5000); await due(); await pingSearch(sql(), BASE, send(200));
    expect(paths()).toEqual([`/p/${await slug(b.productId)}`, `/ar/p/${await slug(b.productId)}`, `/en/p/${await slug(b.productId)}`]);
    await sql()`UPDATE products SET status = 'draft' WHERE id = ${a.productId}`; await due(); await pingSearch(sql(), BASE, send(200));
    expect(paths()[0]).toBe(`/p/${await slug(a.productId)}`); expect(paths()).toHaveLength(3);
    await sql()`UPDATE products SET status = 'published' WHERE id = ${a.productId}`;
  });
});
describe('texts for search engines and assistants', () => {
  it('say how many perfumes can be bought today', async () => {
    const owner = await makeUser('owner2@t.local', [{ role: 'owner' }]); const c = await makeSku(owner, { priceMad: 100, name: 'Ping empty' });
    await sql()`UPDATE products SET is_test_fixture = false, status = 'published' WHERE id = ${c.productId}`;
    const [br] = await sql()`SELECT b.slug, COUNT(*)::int AS n FROM products p JOIN brands b ON b.id = p.brand_id WHERE p.id = ${c.productId} OR p.brand_id = (SELECT brand_id FROM products WHERE id = ${c.productId}) GROUP BY b.slug`;
    const f = await brandFacts(sql(), br.slug); expect(f.inStock).toBeLessThan(f.count);
    expect(brandFaq(f, { ar: 'دار', latin: 'House' }, 'fr')[0].a).toContain(`En stock aujourd’hui : ${f.inStock}.`);
    const text = await (await llms()).text(); expect(text).toMatch(/Ping empty.*\(sold out\)/); expect(text).not.toMatch(/Ping one.*\(sold out\)/);
  });
  it('show a note saved in English in the page’s language', () => {
    const saved = { key: 'raw:rosemary', ar: 'rosemary', fr: 'rosemary' };
    expect(shownNote(saved).fr).toBe('Romarin'); expect(tr('en', shownNote(saved).fr)).toBe('Rosemary');
    for (const w of ['clove', 'cherry', 'chili', 'lemongrass', 'lily', 'lychee', 'resin', 'smoke', 'oud wood', 'fresh spices', 'green French tobacco', 'centifolia rose']) { const n = canonNote(w)!; expect(n.key, w).not.toMatch(/^raw:/); expect(/[\u0600-\u06FF]/.test(n.ar)).toBe(true); }
    expect(shownNote({ key: 'raw:zzz', ar: 'zzz', fr: 'zzz' }).fr).toBe('zzz'); // unknown words are never lost
  });
  it('accept a verification code or the whole tag, nothing else', () => {
    expect(verificationCode('<meta name="google-site-verification" content="AbC_123-xyz987" />')).toBe('AbC_123-xyz987');
    expect(verificationCode('0123456789ABCDEF')).toBe('0123456789ABCDEF'); expect(verificationCode('')).toBeNull(); expect(verificationCode('"><script>x')).toBeNull();
  });
});
