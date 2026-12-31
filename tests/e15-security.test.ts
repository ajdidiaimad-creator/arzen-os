/** E15 — Security & reliability (service level): staff/branch/partner permissions, access by another id (IDOR), CSRF, XSS, rejected
 * uploads, rate limit, lockout, MFA, duplicate events, backup + restore with totals, migrations on an empty DB, test-data isolation,
 * no secrets in the source tree. */
import { describe, it, expect, beforeAll } from 'vitest';
import { execSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import postgres from 'postgres';
import * as OTPAuth from 'otpauth';
import { tx } from '@/server/core/db';
import { clock } from '@/server/core/clock';
import { customerActor } from '@/server/core/actor';
import * as auth from '@/server/auth/service';
import * as orders from '@/server/orders/service';
import * as media from '@/server/media/service';
import * as catalog from '@/server/catalog/service';
import * as partners from '@/server/partners/service';
import * as customers from '@/server/customers/service';
import { sanitizeRich, safeLink, plainText } from '@/server/core/sanitize';
import { backup, restore } from '@/server/ops/backup';
import { resetData, makeBranch, makeUser, makeSku, stock, zone, sql, placeWeb, deliverOrder, cfg } from './helpers';

const PNG_1x1 = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex');
/** Making databases takes the owner of them; the store itself may run on a smaller account (deploy/oracle/app-role.sql). */
const OWNER = (process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL)!;

describe('E15 security & reliability', () => {
  let web: any, shopA: any, shopB: any, owner: any, cashierB: any, sku: number;
  beforeAll(async () => {
    await resetData();
    process.env.STORAGE_DIR = mkdtempSync(join(tmpdir(), 'arzen-storage-'));
    web = await makeBranch('WEB', 'online'); shopA = await makeBranch('CAS1'); shopB = await makeBranch('RBT1');
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    cashierB = await makeUser('cashierb@t.local', [{ role: 'cashier', branchId: shopB.id }]);
    sku = (await makeSku(owner, { priceMad: 400 })).skuId;
    await stock(sku, web.id, 10, 15000);
    await zone('Casablanca', 30);
  });

  it('login: generic error, lockout after repeated failures, rate limit per email', async () => {
    await expect(tx((t) => auth.staffLogin(t, { email: 'nobody@t.local', password: 'x', ip: '1.1.1.1' }))).rejects.toMatchObject({ code: 'bad_credentials' });
    for (let k = 0; k < 4; k++) await expect(tx((t) => auth.staffLogin(t, { email: 'cashierb@t.local', password: 'wrong', ip: '1.1.1.2' }))).rejects.toMatchObject({ code: 'bad_credentials' });
    await expect(tx((t) => auth.staffLogin(t, { email: 'cashierb@t.local', password: 'wrong', ip: '1.1.1.2' }))).rejects.toMatchObject({ code: 'bad_credentials' });
    await expect(tx((t) => auth.staffLogin(t, { email: 'cashierb@t.local', password: 'Test-Password-123!', ip: '1.1.1.2' }))).rejects.toMatchObject({ code: 'locked' });
    const [a] = await sql()`SELECT kind FROM security_alerts WHERE kind = 'account_locked'`; expect(a).toBeTruthy();
    clock.travel(16 * 60000);
    const ok = await tx((t) => auth.staffLogin(t, { email: 'cashierb@t.local', password: 'Test-Password-123!', ip: '1.1.1.3' }));
    expect(ok.status).toBe('ok'); // cashier role: no MFA required
    let limited = false;
    for (let k = 0; k < 12 && !limited; k++) await tx((t) => auth.staffLogin(t, { email: 'ghost@t.local', password: 'x', ip: `9.9.9.${k}` })).catch((e) => { if (e.code === 'rate_limited') limited = true; });
    expect(limited).toBe(true);
    clock.reset();
  });

  it('by default the owner signs in with email and password only (two-step off by the owner\'s decision)', async () => {
    const l = await tx((t) => auth.staffLogin(t, { email: 'owner@t.local', password: 'Test-Password-123!', ip: '2.2.2.1' }));
    expect(l.status).toBe('ok');
    expect((await auth.resolveSession(sql(), l.token)).actor.permissions.has('settings.manage')).toBe(true);
    await tx((t) => auth.logout(t, l.token));
  });

  it('when the policy requires it, owner must enrol and pass TOTP MFA; until then the session has no permissions; CSRF token is checked', async () => {
    await cfg('security', { mfa_required_roles: ['owner', 'admin', 'finance'], session_hours: 12, login_max_attempts: 5 });
    const l = await tx((t) => auth.staffLogin(t, { email: 'owner@t.local', password: 'Test-Password-123!', ip: '2.2.2.2' }));
    expect(l.status).toBe('mfa_setup_required');
    const pending = await auth.resolveSession(sql(), l.token);
    expect(pending.mfaPending).toBe(true);
    expect(pending.actor.permissions.size).toBe(0);
    const setup = await tx((t) => auth.mfaSetupStart(t, l.token));
    expect(setup.qrDataUrl.startsWith('data:image/png;base64,')).toBe(true);
    await expect(tx((t) => auth.mfaVerify(t, l.token, '000000'))).rejects.toMatchObject({ code: 'bad_mfa' });
    const code = new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(setup.secret), digits: 6, period: 30 }).generate();
    const s2 = await tx((t) => auth.mfaVerify(t, l.token, code));
    expect((await auth.resolveSession(sql(), l.token)).actor.kind).toBe('guest'); // old session rotated
    const full = await auth.resolveSession(sql(), s2.token);
    expect(full.actor.permissions.has('settings.manage')).toBe(true);
    expect(auth.verifyCsrf(full.csrf, s2.csrf)).toBe(true);
    expect(auth.verifyCsrf(full.csrf, 'forged')).toBe(false);
    expect(auth.verifyCsrf(full.csrf, undefined)).toBe(false);
    await tx((t) => auth.logout(t, s2.token));
    expect((await auth.resolveSession(sql(), s2.token)).actor.kind).toBe('guest');
    await cfg('security', { mfa_required_roles: [], session_hours: 12, login_max_attempts: 5 });
  });

  it('weak passwords are refused; only an owner can create an owner', async () => {
    await expect(tx((t) => auth.createStaffUser(t, owner, { email: 'new@t.local', name: 'New', password: 'short', roles: [{ role: 'cashier', branchId: shopA.id }] }))).rejects.toMatchObject({ code: 'weak_password' });
    const id = await tx((t) => auth.createStaffUser(t, owner, { email: 'new@t.local', name: 'New', password: 'Long-enough-pass-2026', roles: [{ role: 'store_manager', branchId: shopA.id }] }));
    expect(id).toBeGreaterThan(0);
    await expect(tx((t) => auth.createStaffUser(t, cashierB, { email: 'x@t.local', name: 'X', password: 'Long-enough-pass-2026', roles: [{ role: 'owner' }] }))).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('IDOR: a customer cannot read another customer\'s order by changing the id; branch staff cannot see other branches', async () => {
    const a = await placeWeb('0661001501', [{ skuId: sku, qty: 1 }], web.id);
    const b = await placeWeb('0661001502', [{ skuId: sku, qty: 1 }], web.id);
    const [ca] = await sql()`SELECT customer_id FROM orders WHERE id = ${a.orderId}`;
    const me = customerActor(Number(ca.customer_id));
    expect((await orders.orderForActor(sql(), me, a.orderId)).number).toBe(a.number);
    await expect(orders.orderForActor(sql(), me, b.orderId)).rejects.toMatchObject({ code: 'not_found' });
    await expect(orders.orderForActor(sql(), me, 999999)).rejects.toMatchObject({ code: 'not_found' });
    await expect(orders.orderForActor(sql(), cashierB, a.orderId)).rejects.toMatchObject({ code: 'not_found' });
    expect((await orders.customerOrders(sql(), me)).map((o) => o.number)).toEqual([a.number]);
    await expect(orders.trackOrder(sql(), { number: a.number, phone: '0661001502' })).rejects.toMatchObject({ code: 'not_found' });
    const partnerId = await tx((t) => partners.apply(t, { name: 'P', type: 'salon', phone: '0600000001' }));
    const otherPartner = await tx((t) => partners.apply(t, { name: 'Q', type: 'salon', phone: '0600000002' }));
    const pu = await makeUser('p@t.local', [{ role: 'partner' }], { partnerId: otherPartner });
    await expect(partners.portal(sql(), pu, partnerId)).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('privacy: a customer asks for deletion; export needs PII rights; erasure is refused with open orders, then anonymises and keeps the books', async () => {
    const o = await placeWeb('0661001777', [{ skuId: sku, qty: 1 }], web.id);
    const [{ customer_id }] = await sql()`SELECT customer_id FROM orders WHERE id = ${o.orderId}`;
    const cid = Number(customer_id);
    const me = customerActor(cid);
    const r1 = await tx((t) => customers.requestData(t, me, 'deletion'));
    expect((await tx((t) => customers.requestData(t, me, 'deletion'))).duplicate).toBe(true);
    await expect(tx((t) => customers.exportData(t, cashierB, cid))).rejects.toMatchObject({ code: 'forbidden' });
    const dump = await tx((t) => customers.exportData(t, owner, cid));
    expect(dump.customer.phone_e164).toBe('+212661001777');
    expect(dump.orders.map((x: any) => x.number)).toContain(o.number);
    await expect(tx((t) => customers.eraseCustomer(t, owner, cid, 'طلب العميل'))).rejects.toMatchObject({ code: 'open_orders' });
    await tx((t) => orders.cancelOrder(t, owner, o.orderId, 'اختبار'));
    await tx((t) => customers.eraseCustomer(t, owner, cid, 'طلب العميل #' + r1.id));
    const [c] = await sql()`SELECT name, phone_e164, email, status FROM customers WHERE id = ${cid}`;
    expect(c).toMatchObject({ name: null, phone_e164: null, email: null, status: 'erased' });
    const [ord] = await sql()`SELECT contact, number FROM orders WHERE id = ${o.orderId}`;
    expect(JSON.stringify(ord.contact)).not.toContain('661001777');
    expect(ord.number).toBe(o.number);
    const [req] = await sql()`SELECT status FROM data_requests WHERE id = ${r1.id}`;
    expect(req.status).toBe('done');
  });

  it('XSS: scripts, event handlers and javascript: links are stripped; only https/relative links allowed', () => {
    const dirty = '<p onclick="alert(1)">مرحبا<script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">x</a><a href="https://arzen.ma">ok</a></p>';
    const clean = sanitizeRich(dirty);
    expect(clean).not.toMatch(/script|onerror|onclick|javascript:|<img/i);
    expect(clean).toContain('href="https://arzen.ma"');
    expect(clean).toContain('rel="noopener noreferrer nofollow"');
    expect(plainText('<b>hi</b><script>x</script>')).toBe('hi');
    expect(safeLink('javascript:alert(1)')).toBeNull();
    expect(safeLink('//evil.com')).toBeNull();
    expect(safeLink('http://arzen.ma')).toBeNull();
    expect(safeLink('/p/oud')).toBe('/p/oud');
  });

  it('uploads: real type checked by content; SVG/HTML or a renamed script are refused; alt text required', async () => {
    await expect(tx((t) => media.upload(t, owner, { buffer: Buffer.from('<svg onload="alert(1)"></svg>'.padEnd(40)), filename: 'logo.svg', altAr: 'x' }))).rejects.toMatchObject({ code: 'file_type' });
    await expect(tx((t) => media.upload(t, owner, { buffer: Buffer.from('<html><script>alert(1)</script></html>'), filename: 'photo.png', altAr: 'x' }))).rejects.toMatchObject({ code: 'file_type' });
    await expect(tx((t) => media.upload(t, owner, { buffer: PNG_1x1, filename: '../../etc/passwd', altAr: 'x' }))).rejects.toMatchObject({ code: 'file_name' });
    await expect(tx((t) => media.upload(t, owner, { buffer: PNG_1x1, filename: 'a.png' }))).rejects.toMatchObject({ code: 'alt_required' });
    await expect(tx((t) => media.upload(t, cashierB, { buffer: PNG_1x1, filename: 'a.png', altAr: 'x' }))).rejects.toMatchObject({ code: 'forbidden' });
    const up = await tx((t) => media.upload(t, owner, { buffer: PNG_1x1, filename: 'bottle.png', altAr: 'زجاجة' }));
    expect(up).toMatchObject({ mime: 'image/png', width: 1, height: 1 });
    const got = await media.readPublic(sql(), up.url!.replace('/media/', ''));
    expect(got.body.equals(PNG_1x1)).toBe(true);
    const priv = await tx((t) => media.upload(t, owner, { buffer: Buffer.from('%PDF-1.4 test invoice'), filename: 'invoice.pdf', isPrivate: true }));
    expect(priv.url).toBeNull();
    await expect(media.readPublic(sql(), priv.key.replace('private/', ''))).rejects.toMatchObject({ code: 'not_found' });
    await expect(media.readPrivate(sql(), cashierB, priv.id)).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('duplicate delivery events never double count; test fixtures are hidden from the production storefront', async () => {
    const o = await placeWeb('0661001503', [{ skuId: sku, qty: 1 }], web.id);
    await deliverOrder(owner, o.orderId);
    expect(await tx((t) => orders.markDelivered(t, owner, o.orderId, 'again'))).toEqual({ duplicate: true });
    const [{ c }] = await sql()`SELECT COUNT(*) AS c FROM journal_entries WHERE idempotency_key = ${'je:revenue:' + o.orderId}`;
    expect(Number(c)).toBe(1);
    expect((await catalog.listProducts(sql(), {})).total).toBeGreaterThan(0);
    const prev = process.env.APP_ENV;
    process.env.APP_ENV = 'production';
    try {
      expect((await catalog.listProducts(sql(), {})).total).toBe(0);
      const [p] = await sql()`SELECT slug FROM products LIMIT 1`;
      expect(await catalog.productBySlug(sql(), p.slug)).toBeNull();
      const otp = await tx((t) => auth.customerOtpStart(t, '0661001599', '3.3.3.3'));
      expect(otp.devCode).toBeUndefined(); // codes are never exposed in production
      expect(otp.provider).toContain('BLOCKED');
    } finally { process.env.APP_ENV = prev; }
  });

  it('backup + restore into a fresh database reproduces every table count and the ledger/stock totals', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'arzen-bk-'));
    const src = process.env.DATABASE_URL!;
    const m = await backup(src, dir);
    expect(m.totals.journalDebit).toBe(m.totals.journalCredit);
    expect(m.totals.orders).toBeGreaterThan(0);
    const target = OWNER.replace(/arzen_test$/, 'arzen_restore_check');
    const admin = postgres(OWNER.replace(/arzen_test$/, 'postgres'), { max: 1, onnotice: () => {} });
    await admin.unsafe('DROP DATABASE IF EXISTS arzen_restore_check');
    await admin.unsafe('CREATE DATABASE arzen_restore_check');
    await admin.end();
    const r = await restore(m.file + '.manifest.json', target);
    expect(r.diffs).toEqual([]);
    expect(r.ok).toBe(true);
    expect(r.totals.testFixtureSkus).toBe(m.totals.testFixtureSkus);
    await expect(restore(m.file + '.manifest.json', src.replace(/arzen_test$/, 'arzen_production'))).rejects.toThrow(/production/);
  }, 60000);

  it('encrypted backup: no plaintext dump is kept, restore needs the key, and a wrong key is refused', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'arzen-bke-'));
    const src = process.env.DATABASE_URL!;
    const prev = process.env.BACKUP_ENCRYPTION_KEY;
    process.env.BACKUP_ENCRYPTION_KEY = 'ab'.repeat(32);
    try {
      const m = await backup(src, dir);
      expect(m.encrypted).toBe(true);
      expect(m.file.endsWith('.dump.enc')).toBe(true);
      expect(readdirSync(dir).filter((f) => f.endsWith('.dump'))).toEqual([]);
      expect(readFileSync(m.file).subarray(0, 8).toString()).toBe('ARZENBK1');
      const target = OWNER.replace(/arzen_test$/, 'arzen_restore_check');
      const admin = postgres(OWNER.replace(/arzen_test$/, 'postgres'), { max: 1, onnotice: () => {} });
      await admin.unsafe('DROP DATABASE IF EXISTS arzen_restore_check');
      await admin.unsafe('CREATE DATABASE arzen_restore_check');
      await admin.end();
      process.env.BACKUP_ENCRYPTION_KEY = 'cd'.repeat(32);
      await expect(restore(m.file + '.manifest.json', target)).rejects.toThrow();
      process.env.BACKUP_ENCRYPTION_KEY = 'ab'.repeat(32);
      const r = await restore(m.file + '.manifest.json', target);
      expect(r.ok).toBe(true);
    } finally { if (prev === undefined) delete process.env.BACKUP_ENCRYPTION_KEY; else process.env.BACKUP_ENCRYPTION_KEY = prev; }
  }, 60000);

  it('migrations apply on an empty database, roll back completely and re-apply', async () => {
    const admin = postgres(OWNER.replace(/arzen_test$/, 'postgres'), { max: 1, onnotice: () => {} });
    await admin.unsafe('DROP DATABASE IF EXISTS arzen_migrate_check');
    await admin.unsafe('CREATE DATABASE arzen_migrate_check');
    await admin.end();
    const url = OWNER.replace(/arzen_test$/, 'arzen_migrate_check');
    const env = { ...process.env, DATABASE_URL: url, MIGRATE_DATABASE_URL: '' };
    execSync('npx tsx scripts/migrate.ts up', { env, stdio: 'pipe' });
    const db = postgres(url, { max: 1, onnotice: () => {} });
    const count = async () => Number((await db`SELECT COUNT(*) AS c FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`)[0].c);
    const up = await count();
    expect(up).toBeGreaterThan(120);
    const [{ c: biz }] = await db`SELECT COUNT(*) AS c FROM orders`; expect(Number(biz)).toBe(0); // no demo data in migrations
    const [{ c: skus }] = await db`SELECT COUNT(*) AS c FROM skus`; expect(Number(skus)).toBe(0);
    execSync('npx tsx scripts/migrate.ts down 99', { env, stdio: 'pipe' });
    expect(await count()).toBe(1); // only schema_migrations left
    execSync('npx tsx scripts/migrate.ts up', { env, stdio: 'pipe' });
    expect(await count()).toBe(up);
    await db.end();
  }, 120000);

  it('no secrets or keys committed in the source tree', () => {
    const roots = ['src', 'scripts', 'db', 'tests'];
    const patterns = [/sk-ant-[A-Za-z0-9_-]{10,}/, /-----BEGIN (RSA |EC )?PRIVATE KEY-----/, /AKIA[0-9A-Z]{16}/, /xox[bp]-[0-9A-Za-z-]{10,}/, /EAA[A-Za-z0-9]{30,}/];
    const hits: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx|sql|json|md)$/.test(f)) { const t = readFileSync(p, 'utf8'); for (const re of patterns) if (re.test(t)) hits.push(`${p}: ${re}`); } } };
    for (const r of roots) walk(join(process.cwd(), r));
    expect(hits).toEqual([]);
    const env = readFileSync(join(process.cwd(), '.env.example'), 'utf8');
    for (const line of env.split('\n').filter((l) => /(KEY|SECRET|TOKEN|PASSWORD)=/.test(l) && !l.startsWith('#'))) expect(line).toMatch(/=(\s*|change-me.*|<.*>)$/);
    expect(readFileSync(join(process.cwd(), '.gitignore'), 'utf8')).toMatch(/^\.env$/m);
  });
});
