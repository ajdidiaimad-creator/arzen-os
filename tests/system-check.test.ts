/** Regressions found in the first check of the live store. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { getSql, tx } from '../src/server/core/db';
import { rateLimitDurable } from '../src/server/core/util';
import { systemActor } from '../src/server/core/actor';
import { readWish } from '../src/server/ai/shop';
import * as inv from '../src/server/inventory/service';
import { loadStaffActor } from '../src/server/core/actor';
import { publicDeliveryInfo, upsertZone } from '../src/server/shipping/service';

describe('live store check', () => {
  const sql = getSql();
  beforeAll(async () => { await sql`DELETE FROM delivery_zones`; });
  afterAll(async () => { await sql`DELETE FROM delivery_zones`; });

  it('many sign-ins at the same moment do not freeze the store', async () => {
    // each request holds a connection of the main pool while it counts attempts; more of them than the pool has connections
    const all = Promise.all(Array.from({ length: 30 }, (_, i) => tx(async (t) => { await t`SELECT pg_sleep(0.05)`; return rateLimitDurable(`check:${i}`, 5, 60); })));
    const r = await Promise.race([all, new Promise((_, no) => setTimeout(() => no(new Error('frozen')), 10000))]);
    expect(r).toEqual(Array(30).fill(true));
  });

  it('free delivery is promised only when every city has it', async () => {
    const sys = systemActor();
    await tx((t) => upsertZone(t, sys, { city: 'Casablanca', priceMinor: 2000, freeThresholdMinor: 50000 }));
    expect((await publicDeliveryInfo(sql))?.freeOverMinor).toBe(50000);
    await tx((t) => upsertZone(t, sys, { city: 'Agadir', priceMinor: 4000 }));
    expect((await publicDeliveryInfo(sql))?.freeOverMinor).toBeNull();
  });

  it('stock moved in without a purchase cost can be given one, once, and the next sale uses it', async () => {
    const [b] = await sql`INSERT INTO branches (code, name_ar, name_fr, kind) VALUES ('CHK', 'c', 'c', 'online') ON CONFLICT (code) DO UPDATE SET name_ar = 'c' RETURNING id`;
    await inv.createDefaultLocations(sql, Number(b.id));
    const [k] = await sql`INSERT INTO skus (code, kind, price_minor, status) VALUES (${'CHK-' + Date.now()}, 'full', 30000, 'active') RETURNING id`;
    const [u] = await sql`INSERT INTO users (email, name, password_hash) VALUES (${`chk${Date.now()}@arzen.invalid`}, 'c', 'x') RETURNING id`;
    await sql`INSERT INTO user_roles (user_id, role_id) SELECT ${u.id}, id FROM roles WHERE code = 'owner'`;
    const owner = (await loadStaffActor(sql, Number(u.id), { mfaPassed: true }))!, skuId = Number(k.id);
    const rec = await tx((t) => inv.receive(t, systemActor(), { skuId, branchId: Number(b.id), qty: 4, unitCostMinor: 0, refType: 'opening_stock', refId: 'old-store' }));
    expect((await inv.missingCosts(sql, owner)).find((r) => r.id === skuId)?.qty).toBe(4);
    await tx((t) => inv.setMissingCost(t, owner, { skuId, unitCostMinor: 12000 }));
    expect((await inv.missingCosts(sql, owner)).some((r) => r.id === skuId)).toBe(false);
    const parts = await tx((t) => inv.moveFifo(t, systemActor(), { type: 'sale', skuId, qty: 1, fromLocationId: (rec as any).locationId, refType: 'order', refId: 'chk', branchId: Number(b.id) } as any));
    expect(parts[0].unitCostMinor).toBe(12000);
    await expect(tx((t) => inv.setMissingCost(t, owner, { skuId, unitCostMinor: 500 }))).rejects.toThrow();
    await expect(tx((t) => inv.setMissingCost(t, { ...owner, permissions: new Set() } as any, { skuId, unitCostMinor: 500 }))).rejects.toThrow();
  });

  it('«اسألنا» understands its own example questions without an AI key', async () => {
    await sql`UPDATE brands SET published = true WHERE slug IN ('ibraq', 'assaf')`;
    expect(await readWish(sql, 'بغيت عطر رجالي فخم تحت 500 درهم')).toEqual({ gender: 'men', maxPrice: 50000, brands: [] });
    expect((await readWish(sql, 'عطر هدية لمراتي')).gender).toBe('women');
    expect((await readWish(sql, 'A gift idea for her')).gender).toBe('women');
    expect((await readWish(sql, 'Un parfum homme intense < 500 DH')).maxPrice).toBe(50000);
    expect((await readWish(sql, 'شنو الفرق بين إبراق وعساف؟')).brands.sort()).toEqual(['assaf', 'ibraq']);
    expect(await readWish(sql, 'oud 100ml')).toEqual({ gender: undefined, maxPrice: undefined, brands: [] });
  });

  it('the till lists registers of the online branch too', () => {
    expect(readFileSync('src/app/pos/page.tsx', 'utf8')).toMatch(/b\.kind IN \('store', 'online'\)/);
  });
});
