/** ADR-029: scent twin and product scent profile use only declared notes with a source; nothing is guessed. */
import { describe, it, expect, beforeAll } from 'vitest';
import * as scent from '@/server/scent/service';
import { parseNotes, similarity, familyProfile } from '@/lib/scent';
import { guestActor } from '@/server/core/actor';
import { resetData, makeUser, makeSku, sql } from './helpers';

describe('scent vocabulary', () => {
  it('parses notes in English, French and Arabic to the same keys', () => {
    expect(parseNotes('Bergamot, Pink Pepper and pineapple').map((n) => n.key)).toEqual(['bergamot', 'pink_pepper', 'pineapple']);
    expect(parseNotes('البرغموت - الفلفل').map((n) => n.key)).toEqual(['bergamot', 'pepper']);
    expect(parseNotes('المسك الناعم و العنبر البارد').map((n) => n.key)).toEqual(['musk', 'amber']);
    expect(parseNotes('Fleur d’oranger | Vanille').map((n) => n.key)).toEqual(['orange_blossom', 'vanilla']);
    expect(parseNotes('Zorblax')[0].key).toBe('raw:zorblax');
  });
  it('similarity is 1 for identical pyramids, 0 without shared notes or families', () => {
    const a = { top: parseNotes('bergamot'), base: parseNotes('vanilla, musk') };
    expect(similarity(a, a).score).toBeCloseTo(1, 5);
    expect(similarity(a, { base: parseNotes('oud') }).score).toBe(0);
    expect(familyProfile(a)[0].family).toBe('gourmand');
  });
});

describe('scent twin', () => {
  let owner: any, close: number, far: number, bare: number;
  beforeAll(async () => {
    await resetData();
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    close = (await makeSku(owner, { priceMad: 400, name: 'Close One' })).productId;
    far = (await makeSku(owner, { priceMad: 400, name: 'Far One' })).productId;
    bare = (await makeSku(owner, { priceMad: 400, name: 'No Notes' })).productId;
    await scent.saveProductScent(sql(), owner, close, { top: 'Bergamot, pepper', heart: 'Lavender, geranium', base: 'Ambroxan, cedarwood', source: 'official', sourceUrl: 'https://example.com/close' });
    await scent.saveProductScent(sql(), owner, far, { top: 'Pear', heart: 'Rose', base: 'Vanilla, praline', source: 'official', sourceUrl: 'https://example.com/far' });
  });

  it('official notes need the source page; performance needs a kind', async () => {
    await expect(scent.saveProductScent(sql(), owner, bare, { top: 'Lemon', source: 'official' })).rejects.toMatchObject({ code: 'notes_source_url' });
    await expect(scent.saveProductScent(sql(), owner, bare, { top: 'Lemon', source: 'arzen_opinion', sillage: 3, perfKind: undefined })).rejects.toMatchObject({ code: 'performance_kind' });
    await expect(scent.upsertReference(sql(), owner, { name: 'X', house: 'Y', top: 'Lemon', sourceUrl: '' })).rejects.toMatchObject({ code: 'source_url' });
    await expect(scent.upsertReference(sql(), guestActor(), { name: 'X', house: 'Y', top: 'Lemon', sourceUrl: 'https://y.com' })).rejects.toBeTruthy();
  });

  it('a searched global perfume returns our closest perfumes with shared notes; no notes → never suggested', async () => {
    const refId = await scent.upsertReference(sql(), owner, { name: 'Wild Test', house: 'House', aliases: ['وايلد'], top: 'Bergamot, pepper', heart: 'Lavender', base: 'Ambroxan, cedar', sourceUrl: 'https://house.example/wild' });
    expect((await scent.suggest(sql(), 'وايلد'))[0].id).toBe(refId);
    const r = await scent.twinsFor(sql(), refId);
    expect(r!.items[0].id).toBe(close);
    expect(r!.items[0].match).toBeGreaterThan(80);
    expect(r!.items[0].shared.map((x: any) => x.key)).toContain('bergamot');
    expect(r!.items.map((x: any) => x.id)).not.toContain(bare);
    expect(r!.items.map((x: any) => x.id)).not.toContain(far);
  });

  it('owner picks come first; unknown searches are logged for the owner, then linked when the reference is added', async () => {
    const refId = (await scent.suggest(sql(), 'wild test'))[0].id;
    await scent.setPicks(sql(), owner, refId, [far]);
    const r = await scent.twinsFor(sql(), refId);
    expect(r!.items[0]).toMatchObject({ id: far, pick: true });
    await scent.logSearch(sql(), 'Mystery Scent', null);
    await scent.logSearch(sql(), 'mystery scent', null);
    let o = await scent.adminOverview(sql(), owner);
    expect(o.unmatched[0]).toMatchObject({ q_display: 'Mystery Scent', hits: 2 });
    await scent.upsertReference(sql(), owner, { name: 'Scent', house: 'Mystery', top: 'Pear', sourceUrl: 'https://mystery.example' });
    o = await scent.adminOverview(sql(), owner);
    expect(o.unmatched.length).toBe(0);
  });

  it('pick-your-notes works without a reference, only from declared notes', async () => {
    const items = await scent.twinsByNotes(sql(), ['vanilla', 'praline']);
    expect(items[0].id).toBe(far);
    expect((await scent.pickableNotes(sql())).map((n) => n.key)).toContain('lavender');
  });
});
