/** E12 — Marketing (R24, R25, R27, R35.04): consenting customer on a channel; Flash campaign with a template, test send, schedule and
 * approval; sending respects quiet hours and the daily cap; unsubscribe and a converted cart stop messages; no duplicates.
 * A supported social integration stores Post ID / permalink / status; an unsupported one has a clear manual path. No ad budget
 * is launched without approval. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { tx } from '@/server/core/db';
import { customerActor } from '@/server/core/actor';
import { clock } from '@/server/core/clock';
import * as customers from '@/server/customers/service';
import * as msg from '@/server/messaging/service';
import * as social from '@/server/social/service';
import * as integrations from '@/server/integrations/service';
import * as store from '@/server/storefront/service';
import { resetData, makeBranch, makeUser, makeSku, stock, zone, sql, uniq, SYS } from './helpers';

const DAY = new Date('2026-12-28T10:00:00Z'); // 11:00 Casablanca — outside quiet hours
const NIGHT = new Date('2026-12-28T21:30:00Z'); // 22:30 Casablanca — quiet hours (21:00–09:00)

describe('E12 marketing', () => {
  let web: any, owner: any, marketing: any, sku: number;
  let ali: any, sara: any, noConsent: any;
  beforeAll(async () => {
    await resetData();
    clock.freeze(DAY);
    web = await makeBranch('WEB', 'online');
    owner = await makeUser('owner@t.local', [{ role: 'owner' }]);
    marketing = await makeUser('mk@t.local', [{ role: 'marketing' }]);
    sku = (await makeSku(owner, { priceMad: 450, name: 'E12 Perfume' })).skuId;
    await stock(sku, web.id, 10, 20000);
    await zone('Casablanca', 30);
    const mkC = (phone: string, name: string, email?: string) => tx((t) => customers.upsertByPhone(t, SYS, { phone, name, email, channel: 'web' }));
    ali = await mkC('0612000001', 'علي اختبار', 'ali@test.local');
    sara = await mkC('0612000002', 'سارة اختبار');
    noConsent = await mkC('0612000003', 'بدون موافقة');
    for (const c of [ali, sara]) await tx((t) => customers.recordConsent(t, SYS, Number(c.id), 'whatsapp', true, 'checkout_checkbox', 'ar'));
    await tx((t) => customers.recordConsent(t, SYS, Number(ali.id), 'email', true, 'checkout_checkbox', 'ar'));
  });
  afterAll(() => clock.reset());

  it('templates: unknown variables and marketing SMS without opt-out are refused; approval needs marketing.approve', async () => {
    await expect(tx((t) => msg.upsertTemplate(t, marketing, { code: 'bad_vars', channel: 'whatsapp', purpose: 'marketing', body: 'مرحبا {{password}}' }))).rejects.toMatchObject({ code: 'bad_vars' });
    await expect(tx((t) => msg.upsertTemplate(t, marketing, { code: 'sms_no_stop', channel: 'sms', purpose: 'marketing', body: 'عرض اليوم {{link}}' }))).rejects.toMatchObject({ code: 'optout_required' });
    await tx((t) => msg.upsertTemplate(t, marketing, { code: 'flash_wa', channel: 'whatsapp', purpose: 'marketing', body: 'مرحبا {{customer_name}}، عرض اليوم يبدأ {{flash_time}}: {{link}} — للإلغاء أرسل STOP' }));
    await expect(tx((t) => msg.approveTemplate(t, marketing, 'flash_wa'))).rejects.toMatchObject({ status: 403 });
    await tx((t) => msg.approveTemplate(t, owner, 'flash_wa'));
    const [t] = await sql()`SELECT status FROM message_templates WHERE code = 'flash_wa'`;
    expect(t.status).toBe('approved');
  });

  it('campaign: preview counts only consenting customers; approval requires a test send; sends nothing before approval', async () => {
    const id = await tx((t) => msg.createCampaign(t, marketing, { name: 'Flash الاثنين', channel: 'whatsapp', segment: 'all_consented', templateCode: 'flash_wa' }));
    const pv = await tx((t) => msg.previewCampaign(t, marketing, id));
    expect(pv.audience).toBe(2); // ali + sara, not the customer without consent
    expect(pv.sample).toContain('سارة');
    await expect(tx((t) => msg.approveCampaign(t, owner, id))).rejects.toMatchObject({ code: 'test_required' });
    expect(Number((await sql()`SELECT COUNT(*) AS c FROM messages WHERE campaign_id = ${id} AND purpose = 'marketing'`)[0].c)).toBe(0);
    const ts = await tx((t) => msg.testSend(t, marketing, id, Number(ali.id)));
    expect(ts.status).toBe('queued');
    await expect(tx((t) => msg.approveCampaign(t, marketing, id))).rejects.toMatchObject({ status: 403 });
    const r = await tx((t) => msg.approveCampaign(t, owner, id));
    expect(r.queued).toBe(2);
    // approving twice / relaunching never duplicates messages (dedupe per campaign × customer)
    await tx((t) => msg.launchDue(t));
    const rows = await sql()`SELECT customer_id, status FROM messages WHERE campaign_id = ${id} AND purpose = 'marketing' ORDER BY customer_id`;
    expect(rows.map((x) => Number(x.customer_id))).toEqual([Number(ali.id), Number(sara.id)]);
    expect(Number((await sql()`SELECT COUNT(*) AS c FROM messages WHERE customer_id = ${noConsent.id}`)[0].c)).toBe(0);
  });

  it('no provider: messages become needs_provider with a ready wa.me manual link (BLOCKED, not faked)', async () => {
    const out = await tx((t) => msg.dispatch(t));
    expect(out.sent).toBe(0);
    expect(out.needsProvider).toBeGreaterThanOrEqual(2);
    const q = await tx((t) => msg.manualQueue(t, marketing));
    const saraMsg = q.find((m) => m.body.includes('سارة'))!;
    expect(saraMsg.link).toMatch(/^https:\/\/wa\.me\/212612000002\?text=/);
    await tx((t) => msg.markManuallySent(t, marketing, saraMsg.id));
    const [m] = await sql()`SELECT status, provider_message_id FROM messages WHERE id = ${saraMsg.id}`;
    expect(m.status).toBe('sent');
    expect(m.provider_message_id).toMatch(/^manual:/);
    await expect(tx((t) => msg.markManuallySent(t, marketing, saraMsg.id))).rejects.toMatchObject({ code: 'bad_state' });
  });

  it('enqueue: no consent → suppressed; same dedupe key twice → one message', async () => {
    const a = await tx((t) => msg.enqueue(t, { customerId: Number(noConsent.id), channel: 'whatsapp', purpose: 'marketing', templateCode: 'flash_wa', vars: { link: '/flash' }, dedupeKey: 'k:noconsent' }));
    expect(a.status).toBe('suppressed');
    await tx((t) => msg.upsertTemplate(t, owner, { code: 'order_mail', channel: 'email', purpose: 'operational', subject: 'ARZEN', body: 'طلبك {{order_number}} في الطريق' }));
    await tx((t) => msg.approveTemplate(t, owner, 'order_mail'));
    const d1 = await tx((t) => msg.enqueue(t, { customerId: Number(ali.id), channel: 'email', purpose: 'operational', templateCode: 'order_mail', vars: { order_number: 'A-1' }, dedupeKey: 'k:dup2' }));
    const d2 = await tx((t) => msg.enqueue(t, { customerId: Number(ali.id), channel: 'email', purpose: 'operational', templateCode: 'order_mail', vars: { order_number: 'A-1' }, dedupeKey: 'k:dup2' }));
    expect(d1.status).toBe('queued');
    expect(d2.status).toBe('duplicate');
  });

  it('sandbox provider (test env only): quiet hours defer, daily cap defers, then sends with a provider id', async () => {
    await tx((t) => integrations.setCredentials(t, owner, 'whatsapp_cloud', { phone_number_id: 'sandbox', access_token: 'sandbox' }, { sandbox: true }));
    await tx((t) => integrations.markStatus(t, 'whatsapp_cloud', true));
    await tx((t) => msg.upsertTemplate(t, marketing, { code: 'promo2_wa', channel: 'whatsapp', purpose: 'marketing', body: 'عرض جديد {{link}} — STOP للإلغاء' }));
    await tx((t) => msg.approveTemplate(t, owner, 'promo2_wa'));
    clock.freeze(NIGHT);
    expect(await msg.inQuietHours(sql())).toBe(true);
    await tx((t) => msg.enqueue(t, { customerId: Number(ali.id), channel: 'whatsapp', purpose: 'marketing', templateCode: 'promo2_wa', vars: { link: '/' }, dedupeKey: 'k:night' }));
    const night = await tx((t) => msg.dispatch(t));
    expect(night.sent).toBe(0);
    expect(night.deferred).toBeGreaterThanOrEqual(1);
    const [deferred] = await sql()`SELECT status, send_after FROM messages WHERE dedupe_key = 'k:night'`;
    expect(deferred.status).toBe('queued');
    expect(await msg.inQuietHours(sql(), new Date(deferred.send_after))).toBe(false);
    // next morning: the first marketing message for Ali goes out (sandbox id), the second is capped to the next day
    clock.freeze(new Date('2026-12-29T09:30:00Z'));
    await tx((t) => msg.enqueue(t, { customerId: Number(ali.id), channel: 'whatsapp', purpose: 'marketing', templateCode: 'promo2_wa', vars: { link: '/x' }, dedupeKey: 'k:second' }));
    const morning = await tx((t) => msg.dispatch(t));
    const sent = await sql()`SELECT dedupe_key, provider_message_id FROM messages WHERE customer_id = ${ali.id} AND purpose = 'marketing' AND status = 'sent' AND sent_at >= ${new Date('2026-12-29T00:00:00Z')}`;
    expect(sent.length).toBe(1);
    expect(sent[0].provider_message_id).toMatch(/^sandbox-whatsapp-/);
    expect(morning.deferred).toBeGreaterThanOrEqual(1);
    const capped = await sql()`SELECT send_after FROM messages WHERE customer_id = ${ali.id} AND purpose = 'marketing' AND status = 'queued' AND dedupe_key IN ('k:night','k:second')`;
    expect(capped.length).toBe(1);
    expect(new Date(capped[0].send_after).getTime()).toBeGreaterThan(new Date('2026-12-30T00:00:00Z').getTime());
  });

  it('unsubscribe cancels queued marketing messages and suppresses future ones', async () => {
    const before = await sql()`SELECT COUNT(*) AS c FROM messages WHERE customer_id = ${ali.id} AND channel = 'whatsapp' AND purpose = 'marketing' AND status = 'queued'`;
    expect(Number(before[0].c)).toBeGreaterThanOrEqual(1);
    await tx((t) => msg.unsubscribe(t, Number(ali.id), 'whatsapp'));
    const after = await sql()`SELECT COUNT(*) AS c FROM messages WHERE customer_id = ${ali.id} AND channel = 'whatsapp' AND purpose = 'marketing' AND status = 'queued'`;
    expect(Number(after[0].c)).toBe(0);
    const n = await tx((t) => msg.enqueue(t, { customerId: Number(ali.id), channel: 'whatsapp', purpose: 'marketing', templateCode: 'promo2_wa', vars: {}, dedupeKey: 'k:afterunsub' }));
    expect(n.status).toBe('suppressed');
    const [ev] = await sql()`SELECT source, granted FROM consent_events WHERE customer_id = ${ali.id} AND channel = 'whatsapp' ORDER BY id DESC LIMIT 1`;
    expect(ev).toMatchObject({ source: 'unsubscribe_link', granted: false });
  });

  it('abandoned cart journey: one message per cart; buying the cart cancels the pending message', async () => {
    clock.freeze(DAY);
    await tx((t) => msg.upsertTemplate(t, marketing, { code: 'cart_wa', channel: 'whatsapp', purpose: 'marketing', body: 'نسيت شيئًا في سلتك {{link}} — STOP للإلغاء' }));
    await tx((t) => msg.approveTemplate(t, owner, 'cart_wa'));
    await tx((t) => msg.configureJourney(t, owner, 'abandoned_cart', { whatsapp: 'cart_wa' }, true));
    const actor = customerActor(Number(sara.id));
    const cart = await tx((t) => store.getOrCreateCart(t, null, actor));
    await tx((t) => store.setLine(t, cart.token, { skuId: sku, qty: 1 }));
    await sql()`UPDATE carts SET updated_at = ${new Date(DAY.getTime() - 3 * 3600000)} WHERE id = ${cart.id}`;
    expect(await tx((t) => msg.scanAbandonedCarts(t))).toBe(1);
    expect(await tx((t) => msg.scanAbandonedCarts(t))).toBe(0); // no duplicate for the same cart
    const [m] = await sql()`SELECT id, status, send_after FROM messages WHERE dedupe_key = ${'journey:abandoned_cart:' + cart.id}`;
    expect(m.status).toBe('queued');
    // Sara buys before the dispatcher runs → the message is cancelled
    await tx((t) => store.checkout(t, actor, cart.token, { branchId: web.id, contact: { name: 'سارة اختبار', phone: '0612000002' }, address: { city: 'Casablanca', line1: 'x' },
      deliveryMethod: 'delivery', paymentMethod: 'cod', idempotencyKey: uniq('idem') }));
    clock.freeze(new Date('2026-12-30T10:00:00Z')); // a new day, so Sara's daily cap is free
    await tx((t) => msg.dispatch(t));
    const [after] = await sql()`SELECT status, suppression_reason FROM messages WHERE id = ${m.id}`;
    expect(after).toMatchObject({ status: 'cancelled', suppression_reason: 'cart_converted' });
  });

  it('social: no publish without approval; sandbox Instagram stores Post ID + permalink; TikTok uses the manual path with URL proof', async () => {
    clock.freeze(DAY);
    const [ig] = await sql()`SELECT id FROM social_accounts WHERE platform = 'instagram'`;
    const [tt] = await sql()`SELECT id FROM social_accounts WHERE platform = 'tiktok'`;
    const [img] = await sql()`INSERT INTO media (storage_key, filename, mime, bytes, is_test_fixture, alt_ar) VALUES (${uniq('public/test/p-') + '.webp'}, 'p.webp', 'image/webp', 1000, true, 'منشور') RETURNING id`;
    const [vid] = await sql()`INSERT INTO media (storage_key, filename, mime, bytes, is_test_fixture, alt_ar) VALUES (${uniq('public/test/v-') + '.mp4'}, 'v.mp4', 'video/mp4', 5000, true, 'فيديو') RETURNING id`;
    await expect(tx((t) => social.createPost(t, marketing, { socialAccountId: Number(tt.id), format: 'video', caption: 'x', mediaIds: [Number(img.id)] }))).rejects.toMatchObject({ code: 'video_required' });
    const p = await tx((t) => social.createPost(t, marketing, { socialAccountId: Number(ig.id), format: 'post', caption: 'عرض اليوم من إبراق', hashtags: ['#ARZEN', 'منتجات'], mediaIds: [Number(img.id)], targetPath: '/flash' }));
    expect(p.trackedLink).toMatch(/^\/go\//);
    await expect(tx((t) => social.publish(t, marketing, p.id, 'https://arzen.test'))).rejects.toMatchObject({ status: 403 });
    await tx((t) => social.submitForReview(t, marketing, p.id));
    await expect(tx((t) => social.approvePost(t, marketing, p.id))).rejects.toMatchObject({ status: 403 });
    await tx((t) => social.approvePost(t, owner, p.id));
    // not connected → manual path
    const manual = await tx((t) => social.publish(t, marketing, p.id, 'https://arzen.test'));
    expect(manual.status).toBe('manual_required');
    // connect sandbox Instagram (non-production only) → a stored post id, permalink and status
    await tx((t) => integrations.setCredentials(t, owner, 'instagram', { ig_business_account_id: 'sandbox', page_access_token: 'sandbox' }, { sandbox: true }));
    await tx((t) => integrations.markStatus(t, 'instagram', true));
    const p2 = await tx((t) => social.createPost(t, marketing, { socialAccountId: Number(ig.id), format: 'post', caption: 'منشور 2', mediaIds: [Number(img.id)] }));
    await tx((t) => social.approvePost(t, owner, p2.id));
    const pub = await tx((t) => social.publish(t, marketing, p2.id, 'https://arzen.test'));
    expect(pub.status).toBe('published');
    const [row] = await sql()`SELECT status, platform_post_id, permalink FROM posts WHERE id = ${p2.id}`;
    expect(row.status).toBe('published');
    expect(row.platform_post_id).toBeTruthy();
    expect(row.permalink).toMatch(/^https:\/\//);
    // TikTok: manual kit, then the owner records the real URL (must be a tiktok.com URL)
    const t1 = await tx((t) => social.createPost(t, marketing, { socialAccountId: Number(tt.id), format: 'video', caption: 'فيديو عساف', mediaIds: [Number(vid.id)] }));
    await tx((t) => social.approvePost(t, owner, t1.id));
    const tk = await tx((t) => social.publish(t, marketing, t1.id, 'https://arzen.test'));
    expect(tk.status).toBe('manual_required');
    if (tk.status === 'manual_required') { expect(tk.kit.caption).toContain('عساف'); expect(tk.kit.media.length).toBe(1); }
    await expect(tx((t) => social.recordManualPublish(t, marketing, t1.id, 'https://evil.example/x'))).rejects.toMatchObject({ code: 'bad_url' });
    await tx((t) => social.recordManualPublish(t, marketing, t1.id, 'https://www.tiktok.com/@arzn.arzn/video/123'));
    const [tr] = await sql()`SELECT status, permalink FROM posts WHERE id = ${t1.id}`;
    expect(tr).toMatchObject({ status: 'manual_done', permalink: 'https://www.tiktok.com/@arzn.arzn/video/123' });
    // tracked link counts clicks and appends UTM
    const dest = await social.resolveLink(sql(), p.trackedLink.slice(4));
    expect(dest).toMatch(/^\/flash\?utm_source=instagram&utm_medium=social&utm_campaign=post-/);
  });

  it('ads: no launch without owner approval of the exact budget; never spends from the system', async () => {
    const a = await tx((t) => social.createAdCampaign(t, marketing, { name: 'Ramadan', budgetMinor: 200000, startsAt: DAY, endsAt: new Date(DAY.getTime() + 7 * 86400000) }));
    await expect(tx((t) => social.launchAdCampaign(t, marketing, a.id))).rejects.toMatchObject({ status: 403 });
    await expect(tx((t) => social.approveAdCampaign(t, marketing, a.id, 200000))).rejects.toMatchObject({ status: 403 });
    await expect(tx((t) => social.approveAdCampaign(t, owner, a.id, 2000))).rejects.toMatchObject({ code: 'budget_confirm' });
    await tx((t) => social.approveAdCampaign(t, owner, a.id, 200000));
    const l = await tx((t) => social.launchAdCampaign(t, marketing, a.id));
    expect(l.launched).toBe(false);
    expect(l.reason).toMatch(/BLOCKED/);
    const n = await tx((t) => social.importAdSpend(t, marketing, 'meta', `day,campaign_ref,spend_mad,impressions,clicks,utm_campaign\n2026-12-28,123,150.50,10000,240,${a.utmCampaign}`));
    expect(n).toBe(1);
    const [m] = await sql()`SELECT spend_minor, source FROM ad_metrics WHERE utm_campaign = ${a.utmCampaign}`;
    expect(m).toMatchObject({ spend_minor: 15050, source: 'manual_import' });
  });

  it('integration center lists every provider with BLOCKED status, needs and manual path; secrets never returned', async () => {
    const list = await tx((t) => integrations.list(t, owner));
    const sms = list.find((x) => x.provider === 'sms')!;
    expect(sms.blocked).toBe(true);
    expect(sms.needs).toContain('api_token');
    expect(sms.manual).toBeTruthy();
    expect(JSON.stringify(list)).not.toMatch(/secret_enc|"page_access_token":|"access_token":/);
    await expect(tx((t) => integrations.list(t, marketing))).rejects.toMatchObject({ status: 403 });
  });
});
