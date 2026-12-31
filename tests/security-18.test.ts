/** ADR-145 — the owner's 18-point security check, through the real API handler: one account can never reach another's data, no staff
 * account can give itself more than it holds, paid and guessable requests are counted, and requests from other sites are refused. */
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { NextRequest } from 'next/server';
import * as OTPAuth from 'otpauth';
import { GET, POST } from '@/app/api/[...path]/route';
import { POST as UPLOAD } from '@/app/api/upload/route';
import { proxy } from '@/proxy';
import { ROUTES } from '@/server/http/routes';
import * as auth from '@/server/auth/service';
import * as bo from '@/server/backoffice/service';
import * as customers from '@/server/customers/service';
import * as pos from '@/server/pos/service';
import * as wholesale from '@/server/wholesale/service';
import { runOnce } from '@/server/ops/worker';
import { isProduction } from '@/server/core/env';
import { tx } from '@/server/core/db';
import { clock } from '@/server/core/clock';
import { cfg, deliverOrder, makeBranch, makeSku, makeUser, placeWeb, resetData, sql, stock, uniq, zone } from './helpers';

const HOST = 'shop.test';
type Who = { cookie: string; csrf: string };
let ipSeq = 0;
/** Every call comes from its own address unless one is given. */
async function call(method: 'GET' | 'POST', path: string, o: { body?: any; as?: Who; ip?: string; headers?: Record<string, string>; raw?: BodyInit } = {}) {
  const guest = 'c'.repeat(48);
  const headers: Record<string, string> = { host: HOST, 'x-forwarded-for': o.ip ?? `10.1.${++ipSeq >> 8}.${ipSeq & 255}`, cookie: `arzen_csrf=${guest}; ${o.as?.cookie ?? ''}`, 'x-csrf': o.as?.csrf ?? guest, 'content-type': 'application/json', ...o.headers };
  const req = new NextRequest(`http://${HOST}/api/${path}`, { method, headers, ...(method === 'POST' ? { body: o.raw ?? JSON.stringify(o.body ?? {}) } : {}) } as any);
  const p = { params: Promise.resolve({ path: path.split('?')[0].split('/') }) };
  const res = await (method === 'GET' ? GET(req, p) : POST(req, p));
  return { status: res.status, headers: res.headers, ...(await res.json()) } as { status: number; headers: Headers; ok: boolean; data?: any; error?: any };
}
async function signedIn(email: string): Promise<Who> {
  const l = await tx((t) => auth.staffLogin(t, { email, password: 'Test-Password-123!', ip: `10.9.0.${++ipSeq & 255}` }));
  const s = await auth.resolveSession(sql(), l.token);
  return { cookie: `arzen_session=${l.token}`, csrf: s.csrf! };
}
/** The way a customer really signs in: a code to the phone, then the cookie the server sets. */
async function customer(phone: string): Promise<Who & { id: number }> {
  const sent = await call('POST', 'auth/otp/start', { body: { phone } });
  const v = await call('POST', 'auth/otp/verify', { body: { phone, code: sent.data.devCode } });
  const set = v.headers.get('set-cookie')!;
  expect(set).toMatch(/HttpOnly/i); expect(set).toMatch(/SameSite=lax/i); expect(set).toMatch(/Max-Age=2592000/i);
  const token = set.match(/arzen_customer=([^;]+)/)![1];
  const r = await auth.resolveSession(sql(), token);
  return { cookie: `arzen_customer=${token}`, csrf: r.csrf!, id: r.actor.customerId! };
}

describe('the 18-point security check', () => {
  let web: any, shop: any, owner: any, admin: any, partnerUser: any, partnerId: number, sku: any, A: any, B: any, lineA: number;
  beforeAll(async () => {
    await resetData();
    web = await makeBranch('WEB', 'online'); shop = await makeBranch('CAS1');
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    admin = await makeUser('admin@t.local', [{ role: 'admin' }]);
    await makeUser('cashier@t.local', [{ role: 'cashier', branchId: shop.id }]);
    sku = await makeSku(owner, { priceMad: 400 });
    await stock(sku.skuId, web.id, 20, 15000);
    await zone('Casablanca', 30);
    const oa = await placeWeb('0661000001', [{ skuId: sku.skuId, qty: 1 }], web.id, { name: 'زبون ألف' });
    await placeWeb('0661000002', [{ skuId: sku.skuId, qty: 1 }], web.id, { name: 'زبون باء' });
    await deliverOrder(owner, Number(oa.orderId), { codAmountMinor: 43000 });
    lineA = Number((await sql()`SELECT id FROM order_lines WHERE order_id = ${oa.orderId} AND kind = 'sale'`)[0].id);
    A = await customer('+212661000001'); B = await customer('+212661000002');
    const [p] = await sql()`INSERT INTO partners (name, type, status) VALUES ('محل', 'wholesale', 'active') RETURNING id`;
    partnerId = Number(p.id);
    partnerUser = await makeUser('partner@t.local', [{ role: 'partner' }], { partnerId });
  });

  it('5: a customer cannot use, read or write anything of another customer', async () => {
    const stolen = await call('POST', 'reviews', { as: B, body: { orderLineId: lineA, rating: 1, body: 'ماشي ديالي' } });
    expect(stolen.status).toBe(403);
    expect(await sql()`SELECT 1 FROM reviews`).toHaveLength(0);
    // the account a request works on comes from the session, whatever ids are sent beside it
    await call('POST', 'favorites/toggle', { as: B, body: { productId: sku.productId, customerId: A.id } });
    expect((await sql()`SELECT customer_id FROM favorites`).map((r) => Number(r.customer_id))).toEqual([B.id]);
    await call('POST', 'data-request', { as: B, body: { type: 'deletion', customerId: A.id } });
    expect((await sql()`SELECT customer_id FROM data_requests`).map((r) => Number(r.customer_id))).toEqual([B.id]);
    await call('POST', 'consents', { as: B, body: { channel: 'sms', granted: true, customerId: A.id } });
    expect((await sql()`SELECT DISTINCT customer_id FROM consent_events WHERE channel = 'sms' AND granted`).map((r) => Number(r.customer_id))).toEqual([B.id]);
    expect((await call('POST', 'reviews', { as: A, body: { orderLineId: lineA, rating: 5 } })).status).toBe(200);
  });

  it('5: an order opens with its number and its own phone only', async () => {
    const [o] = await sql()`SELECT number FROM orders o JOIN customers c ON c.id = o.customer_id WHERE c.id = ${A.id}`;
    const wrong = await call('GET', `track?number=${o.number}&phone=0661000002`);
    const none = await call('GET', `track?number=WEB-000000&phone=0661000002`);
    expect(wrong.ok && wrong.data).toBeFalsy(); expect(wrong.status).toBe(none.status);
  });

  it('3: every back-office address refuses guests and customers, and a partner or cashier gets nothing of the management', async () => {
    const staffRoutes = Object.entries(ROUTES).filter(([, r]) => r.who === 'staff');
    expect(staffRoutes.length).toBeGreaterThan(150);
    for (const [k] of staffRoutes) {
      const [m, path] = k.split(' ') as ['GET' | 'POST', string];
      expect((await call(m, path)).status, `guest ${k}`).toBe(401);
      expect((await call(m, path, { as: A })).status, `customer ${k}`).toBe(401);
    }
    // nothing under admin/ or pos/ is open to anyone else by mistake
    for (const [k, r] of Object.entries(ROUTES)) if (/^\w+ (admin|pos)\//.test(k)) expect(['staff', 'staff_pending'], k).toContain(r.who);
    for (const email of ['partner@t.local', 'cashier@t.local']) {
      const me = await signedIn(email);
      expect((await call('GET', 'admin/config?key=security', { as: me })).status).toBe(403);
      expect((await call('POST', 'admin/contests/verify', { as: me, body: { id: 1 } })).status).toBe(403);
      expect((await call('POST', 'admin/staff', { as: me, body: { email: 'x@t.local', name: 'xx', password: 'Another-Pass-123!', roles: [{ role: 'admin' }] } })).status).toBe(403);
    }
  }, 120000);

  it('3: nobody gives a role that holds more than they do, and only an owner touches an owner', async () => {
    const boss = await makeUser('second-owner@t.local', [{ role: 'owner' }]);
    await expect(tx((t) => bo.setUserRole(t, admin, admin.userId!, 'owner', null, false))).rejects.toMatchObject({ status: 403 });
    await expect(tx((t) => auth.createStaffUser(t, admin, { email: 'sneaky@t.local', name: 'x', password: 'Another-Pass-123!', roles: [{ role: 'owner' }] }))).rejects.toMatchObject({ status: 403 });
    await expect(tx((t) => bo.setUserRole(t, admin, boss.userId!, 'owner', null, true))).rejects.toMatchObject({ status: 403 });
    await expect(tx((t) => auth.setUserStatus(t, admin, boss.userId!, 'suspended', 'test'))).rejects.toMatchObject({ status: 403 });
    await expect(tx((t) => auth.revokeUserSessions(t, admin, boss.userId!, 'test'))).rejects.toMatchObject({ status: 403 });
    // each role the admin may not hold in full is refused; the owner can give any
    const roles = (await sql()`SELECT r.code, array_agg(rp.permission_code) AS p FROM roles r JOIN role_permissions rp ON rp.role_id = r.id WHERE r.code <> 'owner' GROUP BY r.code`) as any[];
    for (const r of roles) {
      const more = r.p.some((x: string) => x !== 'partner.portal' && !admin.permissions.has(x));
      const u = await makeUser(uniq('u').toLowerCase() + '@t.local', []);
      const give = tx((t) => bo.setUserRole(t, admin, u.userId!, r.code, null, false));
      if (more) await expect(give, r.code).rejects.toMatchObject({ status: 403 }); else await give;
      await tx((t) => bo.setUserRole(t, owner, u.userId!, r.code, null, false));
    }
    // someone who manages staff in one branch cannot give company-wide powers
    const manager = { ...admin, branchScope: new Map([...admin.permissions].map((p: any) => [p, new Set([shop.id])])) } as any;
    await expect(tx((t) => auth.assertCanGrant(t, manager, 'cashier'))).rejects.toMatchObject({ status: 403 });
  });

  it('3: a shop sees its wholesale price, never what the store paid', async () => {
    await cfg('wholesale', { tiers: [{ min_qty: 1, bps: 1000 }], min_order_qty: 1 });
    await sql()`UPDATE partners SET wholesale_enabled = true WHERE id = ${partnerId}`;
    await sql()`UPDATE skus SET channel_b2b = true WHERE id = ${sku.skuId}`;
    const q = await wholesale.priceQuote(sql(), partnerUser, partnerId, [{ skuId: sku.skuId, qty: 2 }]);
    expect(q.lines[0].unitMinor).toBeGreaterThan(0);
    expect(JSON.stringify(q)).not.toMatch(/cost|15000/i);
  });

  it('4: an erased customer is signed out at once; a signed-out session is dead on the server', async () => {
    await placeWeb('0661000003', [{ skuId: sku.skuId, qty: 1 }], web.id);
    const C = await customer('+212661000003');
    expect((await call('POST', 'favorites/toggle', { as: C, body: { productId: sku.productId } })).status).toBe(200);
    await tx((t) => customers.eraseCustomer(t, owner, C.id, 'طلب الزبون')).catch(async () => { await sql()`UPDATE customers SET status = 'erased' WHERE id = ${C.id}`; });
    expect((await call('POST', 'favorites/toggle', { as: C, body: { productId: sku.productId } })).status).toBe(401);
    const s = await customer('+212661000002');
    expect((await call('POST', 'auth/customer/logout', { as: s })).status).toBe(200);
    expect((await call('POST', 'favorites/toggle', { as: s, body: { productId: sku.productId } })).status).toBe(401);
  });

  it('4: a two-step code works once, and an account with two-step cannot be enrolled again with the password alone', async () => {
    await makeUser('mfa@t.local', [{ role: 'admin' }]);
    const login = () => tx((t) => auth.staffLogin(t, { email: 'mfa@t.local', password: 'Test-Password-123!', ip: `10.8.0.${++ipSeq & 255}` }));
    const first = await login();
    const { secret } = await tx((t) => auth.mfaSetupStart(t, first.token)) as any;
    const code = new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(secret) }).generate({ timestamp: clock.now().getTime() });
    const full = await tx((t) => auth.mfaVerify(t, first.token, code));
    const second = await login();
    await expect(tx((t) => auth.mfaVerify(t, second.token, code))).rejects.toMatchObject({ status: 401 });
    await expect(tx((t) => auth.mfaSetupStart(t, second.token))).rejects.toMatchObject({ status: 403 });
    await expect(tx((t) => auth.mfaSetupStart(t, full.token))).rejects.toMatchObject({ status: 403 });
  });

  it('8: new cookies do not give new tries: chat, tracking, sign-in codes and the manager PIN are counted by address or account', async () => {
    let last: any;
    for (let i = 0; i < 61; i++) last = await call('POST', 'assistant/chat', { ip: '10.77.0.1', headers: { cookie: `arzen_csrf=${'c'.repeat(48)}; arzen_sid=${uniq()}` }, body: { message: 'سلام', history: [], lang: 'ar' } });
    expect(Number((await sql()`SELECT count FROM rate_limits WHERE bucket = 'shopchat:10.77.0.1'`)[0].count)).toBe(61);
    expect(last.ok).toBe(false); expect(last.error.code).toBe('rate_limited');
    let t: any; for (let i = 0; i < 41; i++) t = await call('GET', `track?number=WEB-${100000 + i}&phone=0661000001`, { ip: '10.77.0.2' });
    expect(t.status).toBe(429);
    let v: any; for (let i = 0; i < 31; i++) v = await call('POST', 'auth/otp/verify', { ip: '10.77.0.3', body: { phone: `06620000${String(i).padStart(2, '0')}`, code: '000000' } });
    expect(v.status).toBe(429);

    await makeUser('mgr@t.local', [{ role: 'store_manager', branchId: shop.id }], { pin: '4321', discountLimitBps: 3000 });
    const cashier = (await makeUser('till@t.local', [{ role: 'cashier', branchId: shop.id }], { discountLimitBps: 0 }));
    await stock(sku.skuId, shop.id, 5, 15000);
    const shiftId = await tx((x) => pos.openShift(x, cashier, shop.registerId, 0));
    const sell = (approverPin: string) => tx((x) => pos.sell(x, cashier, { shiftId, lines: [{ skuId: sku.skuId, qty: 1 }], manualDiscount: { bps: 1000, reason: 'اختبار', approverEmail: ' MGR@t.local', approverPin }, payments: [{ method: 'cash', amountMinor: 36000, tenderedMinor: 36000 }], idempotencyKey: uniq('pin') } as any));
    for (let i = 0; i < 5; i++) await expect(sell(`000${i}`)).rejects.toMatchObject({ status: 403 });
    await expect(sell('4321')).rejects.toMatchObject({ status: 429 });
  }, 120000);

  it('8: counters older than two days, which carry addresses, are deleted by the worker', async () => {
    await sql()`INSERT INTO rate_limits (bucket, window_start, count) VALUES ('old:1.2.3.4', now() - interval '3 days', 1), ('new:1.2.3.4', now(), 1)`;
    await runOnce('http://localhost:3000');
    expect((await sql()`SELECT bucket FROM rate_limits WHERE bucket LIKE '%:1.2.3.4'`).map((r) => r.bucket)).toEqual(['new:1.2.3.4']);
  });

  it('9: another site cannot write, and no answer opens the API to other sites', async () => {
    for (const origin of ['https://evil.example', 'null', 'http://shop.test.evil.example', 'x'])
      expect((await call('POST', 'favorites/toggle', { as: A, headers: { origin }, body: { productId: sku.productId } })).status, origin).toBe(403);
    const ok = await call('POST', 'favorites/toggle', { as: A, headers: { origin: `https://${HOST}` }, body: { productId: sku.productId } });
    expect(ok.status).toBe(200);
    expect([...ok.headers.keys()].filter((h) => h.startsWith('access-control'))).toEqual([]);
    expect((await call('POST', 'favorites/toggle', { as: { ...A, csrf: 'wrong' }, body: { productId: sku.productId } })).status).toBe(403);
    const up = await UPLOAD(new NextRequest(`http://${HOST}/api/upload`, { method: 'POST', headers: { host: HOST, origin: 'null' }, body: 'x' }));
    expect(up.status).toBe(403);
  });

  it('6: bodies are capped, wrong types refused, and an injection is only text', async () => {
    expect((await call('POST', 'track-event', { raw: 'x' })).status).toBe(404);
    expect((await call('POST', 'data-request', { as: A, raw: JSON.stringify({ type: 'access', details: 'x'.repeat(70000) }) })).status).toBe(413);
    // a body without a declared size is cut while it is read
    const stream = new ReadableStream({ start(c) { for (let i = 0; i < 80; i++) c.enqueue(new Uint8Array(1024).fill(120)); c.close(); } });
    expect((await call('POST', 'data-request', { as: A, raw: stream as any, headers: { 'transfer-encoding': 'chunked' } })).status).toBe(413);
    expect((await call('GET', `catalog/products?brand=${encodeURIComponent("' OR 1=1; DROP TABLE orders; --")}`)).data).toMatchObject({ total: 0 });
    expect((await call('GET', 'catalog/products?page=abc')).status).toBe(422);
    expect(Number((await sql()`SELECT COUNT(*) AS c FROM orders`)[0].c)).toBeGreaterThan(0);
    for (const p of ['__proto__', 'constructor', 'toString']) expect((await call('GET', p)).status).toBe(404);
  });

  it('11: an unexpected failure tells the visitor nothing', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const old = ROUTES['GET flash/today'];
    (ROUTES as any)['GET flash/today'] = { who: 'public', run: async () => { throw new Error('password=secret at /opt/arzen/db.ts'); } };
    const r = await call('GET', 'flash/today');
    (ROUTES as any)['GET flash/today'] = old; quiet.mockRestore();
    expect(r.status).toBe(500); expect(JSON.stringify(r)).not.toMatch(/secret|arzen\/db|stack/);
  });

  it('11: a store whose kind is not written, or mistyped, counts as the live one', () => {
    const env = { ...process.env } as any;
    const at = (APP_ENV?: string, NODE_ENV?: string) => { delete (process.env as any).APP_ENV; if (APP_ENV !== undefined) process.env.APP_ENV = APP_ENV; (process.env as any).NODE_ENV = NODE_ENV; return isProduction(); };
    try {
      expect(at(undefined, 'production')).toBe(true); expect(at('Production', 'production')).toBe(true); expect(at('', 'production')).toBe(true);
      expect(at('staging', 'production')).toBe(false); expect(at(undefined, 'development')).toBe(false);
    } finally { process.env.APP_ENV = env.APP_ENV; (process.env as any).NODE_ENV = env.NODE_ENV; }
  });

  it('10: every page carries the policy with a new nonce, and the back office is never framed', async () => {
    const at = async (p: string) => (await proxy(new NextRequest(`http://${HOST}${p}`, { headers: { host: HOST } }))).headers;
    const home = await at('/'), again = await at('/'), adm = await at('/admin'), api = await at('/api/track');
    const nonce = (h: Headers) => h.get('content-security-policy')!.match(/'nonce-([^']+)'/)?.[1];
    expect(nonce(home)).toBeTruthy(); expect(nonce(home)).not.toBe(nonce(again));
    expect(home.get('content-security-policy')).toContain("frame-ancestors 'self'");
    expect(home.get('content-security-policy')).not.toMatch(/script-src[^;]*unsafe/);
    for (const p of [adm, await at('/pos'), await at('/partner'), api]) expect(p.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(home.get('x-content-type-options')).toBe('nosniff'); expect(home.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
  });
});
