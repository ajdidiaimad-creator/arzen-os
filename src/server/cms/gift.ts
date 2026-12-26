/** ADR-123: the gift section — its words and look (gift_section), its place (storefront_home) and its amounts (loyalty, referral). */
import type { Sql } from '../core/db';
import type { Actor } from '../core/actor';
import { can, requirePerm } from '../core/actor';
import { getConfig, saveConfigDraft, setConfig } from '../core/config';
import * as loyalty from '../loyalty/service';
import * as inv from '../inventory/service';
import { homeLayout, normalizeLayout } from './storefront';
import { giftFacts, giftLimits, normalizeGift } from '@/lib/gift-section';

async function rules(sql: Sql) {
  const [L, R] = [await getConfig(sql, 'loyalty'), await getConfig(sql, 'referral')];
  return { L, rewards: loyalty.rewardsFromConfig(L, R), limits: giftLimits(L, R) };
}

/** What the home page shows; with a signed-in customer, their own card too. */
export async function giftForStore(sql: Sql, customerId: number | null) {
  const { rewards, limits } = await rules(sql);
  const facts = giftFacts(rewards, limits);
  const card = customerId && facts.stamps ? await loyalty.stampCard(sql, customerId) : null;
  return { section: normalizeGift(await getConfig(sql, 'gift_section')), facts, me: card ? { stamps: card.stamps.length, ready: card.entitlement?.status === 'available' } : null };
}

/** Everything the back office page needs, with what would stop a customer from really getting the gift. */
export async function giftEditorState(sql: Sql, actor: Actor) {
  const { L, rewards, limits } = await rules(sql);
  const [online] = await sql`SELECT id FROM branches WHERE kind = 'online' ORDER BY id LIMIT 1`;
  const stock = await inv.availableMap(sql, await loyalty.giftSkuIds(sql, L.stamp_card), online ? Number(online.id) : undefined);
  const [otp] = await sql`SELECT 1 FROM integration_connections WHERE provider IN ('whatsapp_cloud', 'sms') AND status = 'connected' LIMIT 1`;
  const versions = (await sql`SELECT v.version, v.status, v.published_at, u.name AS by FROM config_versions v LEFT JOIN users u ON u.id = v.published_by WHERE v.key = 'gift_section' AND v.status IN ('published', 'archived') ORDER BY v.version DESC LIMIT 10`)
    .map((v) => ({ version: Number(v.version), live: v.status === 'published', at: v.published_at ? new Date(v.published_at).toISOString() : null, by: (v.by as string) ?? '' }));
  return {
    section: normalizeGift(await getConfig(sql, 'gift_section')), rewards, limits, versions,
    on: (await homeLayout(sql)).sections.some((s) => s.key === 'loyalty' && s.on),
    checks: { giftsInStock: [...stock.values()].filter((n) => n > 0).length, signIn: !!otp },
    can: { publish: can(actor, 'cms.publish'), rewards: can(actor, 'loyalty.manage') && can(actor, 'settings.manage') },
  };
}
export type GiftEditorState = Awaited<ReturnType<typeof giftEditorState>>;

/** Show or hide the section now, without publishing (or losing) an unfinished draft of the home page. */
async function setVisible(sql: Sql, actor: Actor, on: boolean) {
  const flip = (raw: any) => { const l = normalizeLayout(raw); return { ...l, sections: l.sections.map((s) => (s.key === 'loyalty' ? { ...s, on } : s)) }; };
  const [draft] = await sql`SELECT data, reason FROM config_versions WHERE key = 'storefront_home' AND status = 'draft'`;
  await setConfig(sql, actor, 'storefront_home', flip(await getConfig(sql, 'storefront_home')), on ? 'إظهار قسم الهدية' : 'إخفاء قسم الهدية');
  if (draft) await saveConfigDraft(sql, actor, 'storefront_home', flip(draft.data), draft.reason ?? undefined);
}

export async function publishGift(sql: Sql, actor: Actor, i: { section?: unknown; rewards?: loyalty.RewardsForm; on?: boolean }) {
  requirePerm(actor, i.section || i.on != null ? 'cms.publish' : 'loyalty.manage');
  if (i.section) await setConfig(sql, actor, 'gift_section', normalizeGift(i.section), 'تعديل قسم الهدية');
  if (i.on != null) await setVisible(sql, actor, i.on);
  if (i.rewards) await loyalty.setRewards(sql, actor, i.rewards, 'تعديل المكافآت من صفحة قسم الهدية');
  return { ok: true };
}
