import { describe, it, expect } from 'vitest';
import { movedTo, shopHref, redirectKey, lastTarget } from '@/lib/old-urls';

const go = (u: string) => { const x = new URL(u, 'https://a.ma'); return movedTo(x.pathname, x.search); };
const MAP: [string, string, number?][] = [
  // French left /fr
  ['/fr', '/'], ['/fr/', '/'], ['/fr/shop', '/shop'], ['/fr/p/x?utm_source=ig', '/p/x?utm_source=ig'], ['/fr/shop?gender=men', '/parfum-homme'],
  // ?lang= links and slashes
  ['/?lang=ar', '/ar'], ['/p/x?lang=en', '/en/p/x'], ['/ar/', '/ar'], ['/shop/', '/shop'], ['/ar/p/x/', '/ar/p/x'],
  // filters that became pages
  ['/shop?gender=women', '/parfum-femme'], ['/ar/shop?type=coffret&utm_source=a', '/ar/coffret-parfum?utm_source=a'], ['/shop?note=oud', '/parfum-oud'],
  // the previous store
  ['/ar/products/x', '/ar/p/x'], ['/fr/products/x', '/p/x'], ['/products/x', '/p/x'], ['/en/brands/gissah', '/en/brand/qissa'], ['/fr/brands/al-ezz', '/brand/alizz'],
  ['/fr/collections/men', '/parfum-homme'], ['/ar/collections/sets', '/ar/coffret-parfum'], ['/ar/collections/new-in', '/ar/shop?sort=new'], ['/fr/collections/anything', '/shop'],
  ['/ar/shipping', '/ar/page/delivery'], ['/fr/privacy', '/page/privacy'], ['/fr/checkout', '/cart'], ['/ar/invoice/9', '/ar/track'],
  ['/fr/faq', '/page/delivery', 302], ['/ar/about', '/ar', 302],
];
describe('moved addresses', () => {
  it.each(MAP)('%s → %s', (from, to, status = 301) => expect(go(from)).toEqual({ to, status }));
  it('never chains and never loops: every target is final', () => { for (const [from] of MAP) expect(go(go(from)!.to), from).toBeNull(); });
  it('leaves live addresses alone', () => { for (const u of ['/', '/ar', '/en', '/shop', '/ar/shop?gender=men&sort=new', '/shop?q=oud', '/p/x', '/ar/p/x?utm_source=a', '/parfum-homme', '/page/delivery', '/frais']) expect(go(u), u).toBeNull(); });
  it('builds shop links that need no redirect', () => {
    expect(shopHref({ gender: 'men' })).toBe('/parfum-homme');
    expect(shopHref({ gender: 'men', sort: 'new' })).toBe('/parfum-homme?sort=new');
    expect(shopHref({ gender: 'men', brand: 'ibraq' })).toBe('/shop?gender=men&brand=ibraq');
    expect(shopHref({ gender: undefined })).toBe('/shop');
  });
});
describe('redirect rows of the back office', () => {
  const rows = (r: Record<string, string>) => async (p: string) => r[p] ?? null;
  it('ignores the language and the slash', () => { for (const p of ['/p/x', '/fr/p/x', '/ar/p/x/', '/en/p/x?a=1']) expect(redirectKey(p)).toBe('/p/x'); expect(redirectKey('/ar')).toBe('/'); });
  it('goes straight to the end of a chain', async () => expect(await lastTarget('/p/a', rows({ '/p/a': '/p/b', '/p/b': '/ar/p/c', '/p/c': '/p/d' }))).toBe('/p/d'));
  it('gives nothing for a loop or an unknown address', async () => { expect(await lastTarget('/a', rows({ '/a': '/b', '/b': '/a' }))).toBeNull(); expect(await lastTarget('/a', rows({}))).toBeNull(); });
});
