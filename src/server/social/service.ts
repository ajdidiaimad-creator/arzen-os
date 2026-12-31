/**
 * Social studio & ads (R25, R27): posts for @arzen.offers (Instagram) and @arzn.arzn (TikTok) with approval before publishing.
 * Supported + connected platform → API publish that stores the platform post id, permalink and status. Otherwise → manual path:
 * a download kit, then the owner pastes the real post URL (recorded as manual_done). Ad campaigns with a budget are never launched
 * or spent automatically: they need explicit owner approval and spend is only imported from real reports.
 */
import { isProduction } from '../core/env';
import type { Sql } from '../core/db';
import type { Actor } from '../core/actor';
import { requirePerm } from '../core/actor';
import { audit } from '../core/audit';
import { clock } from '../core/clock';
import { conflict, invalid, notFound, forbidden } from '../core/errors';
import { plainText, safeLink } from '../core/sanitize';
import { humanCode } from '../core/crypto';
import { credentials, markStatus } from '../integrations/service';

const API_PLATFORMS = new Set(['instagram', 'facebook']); // TikTok Content Posting API requires an audited app → manual until approved

export async function createPost(sql: Sql, actor: Actor, p: { socialAccountId: number; format: 'post' | 'reel' | 'story' | 'video' | 'carousel' | 'live_reminder'; caption: string; hashtags?: string[]; mediaIds: number[];
  scheduledAt?: Date | null; campaignId?: number | null; targetPath?: string }) {
  requirePerm(actor, 'marketing.manage');
  const [acc] = await sql`SELECT platform, handle FROM social_accounts WHERE id = ${p.socialAccountId}`;
  if (!acc) throw notFound('الحساب');
  if (!p.mediaIds.length) throw invalid('media_required', 'أضف صورة أو فيديو');
  const media = await sql`SELECT id, mime FROM media WHERE id = ANY(${p.mediaIds}) AND is_private = false`;
  if (media.length !== p.mediaIds.length) throw invalid('media_missing', 'بعض الوسائط غير موجودة');
  if (acc.platform === 'tiktok' && !media.some((m) => m.mime === 'video/mp4')) throw invalid('video_required', 'TikTok يتطلب فيديو');
  const caption = plainText(p.caption, 2200);
  const [post] = await sql`INSERT INTO posts (campaign_id, social_account_id, format, caption, hashtags, media_ids, scheduled_at, created_by)
    VALUES (${p.campaignId ?? null}, ${p.socialAccountId}, ${p.format}, ${caption}, ${(p.hashtags ?? []).map((h) => h.replace(/[^\p{L}\p{N}_]/gu, '')).filter(Boolean)}, ${p.mediaIds}, ${p.scheduledAt ?? null}, ${actor.userId ?? null}) RETURNING id`;
  // tracked link for this post
  const target = safeLink(p.targetPath ?? '/') ?? '/';
  const code = humanCode(7);
  const [u] = await sql`INSERT INTO utm_links (code, target_path, utm_source, utm_medium, utm_campaign, campaign_id, post_id) VALUES (${code}, ${target}, ${acc.platform}, 'social', ${'post-' + post.id}, ${p.campaignId ?? null}, ${post.id}) RETURNING id`;
  await sql`UPDATE posts SET utm_link_id = ${u.id} WHERE id = ${post.id}`;
  await audit(sql, actor, 'post.create', 'post', Number(post.id), { after: { account: acc.handle, format: p.format } });
  return { id: Number(post.id), trackedLink: `/go/${code}` };
}

export async function submitForReview(sql: Sql, actor: Actor, postId: number) {
  requirePerm(actor, 'marketing.manage');
  const r = await sql`UPDATE posts SET status = 'review' WHERE id = ${postId} AND status = 'draft' RETURNING id`;
  if (!r.length) throw conflict('bad_state', 'المنشور ليس مسودة');
}

/** Approval (owner/approver) is mandatory before anything is published (R25.03). */
export async function approvePost(sql: Sql, actor: Actor, postId: number) {
  requirePerm(actor, 'marketing.approve');
  const r = await sql`UPDATE posts SET status = CASE WHEN scheduled_at IS NOT NULL AND scheduled_at > ${clock.now()} THEN 'scheduled' ELSE 'approved' END, approved_by = ${actor.userId ?? null}
    WHERE id = ${postId} AND status IN ('draft','review') RETURNING id, status`;
  if (!r.length) throw conflict('bad_state', 'لا يمكن اعتماد هذا المنشور');
  await audit(sql, actor, 'post.approve', 'post', postId, {});
  return r[0].status as string;
}

type PublishResult = { status: 'published'; platformPostId: string; permalink: string } | { status: 'manual_required'; reason: string; kit: { caption: string; media: string[]; trackedLink: string | null } } | { status: 'failed'; error: string };

async function instagramPublish(secret: any, meta: any, caption: string, imageUrl: string): Promise<{ id: string; permalink: string }> {
  const v = meta?.graph_version ?? 'v23.0';
  const base = `https://graph.facebook.com/${v}/${secret.ig_business_account_id}`;
  const c = await fetch(`${base}/media`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image_url: imageUrl, caption, access_token: secret.page_access_token }) });
  const cj: any = await c.json();
  if (!c.ok) throw new Error(cj?.error?.message ?? `HTTP ${c.status}`);
  const p = await fetch(`${base}/media_publish`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ creation_id: cj.id, access_token: secret.page_access_token }) });
  const pj: any = await p.json();
  if (!p.ok) throw new Error(pj?.error?.message ?? `HTTP ${p.status}`);
  const l = await fetch(`https://graph.facebook.com/${v}/${pj.id}?fields=permalink&access_token=${encodeURIComponent(secret.page_access_token)}`);
  const lj: any = await l.json();
  return { id: pj.id, permalink: lj?.permalink ?? '' };
}

async function facebookPublish(secret: any, meta: any, caption: string, imageUrl: string): Promise<{ id: string; permalink: string }> {
  const v = meta?.graph_version ?? 'v23.0';
  const res = await fetch(`https://graph.facebook.com/${v}/${secret.page_id}/photos`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: imageUrl, message: caption, access_token: secret.page_access_token }) });
  const j: any = await res.json();
  if (!res.ok) throw new Error(j?.error?.message ?? `HTTP ${res.status}`);
  const postId = j.post_id ?? j.id;
  return { id: postId, permalink: `https://www.facebook.com/${postId}` };
}

/** Publish an approved post: API when supported and connected, otherwise the manual path. Idempotent per post. */
export async function publish(sql: Sql, actor: Actor, postId: number, baseUrl: string): Promise<PublishResult> {
  requirePerm(actor, 'marketing.manage');
  const [p] = await sql`SELECT p.*, a.platform, a.handle, u.code AS utm_code FROM posts p JOIN social_accounts a ON a.id = p.social_account_id LEFT JOIN utm_links u ON u.id = p.utm_link_id WHERE p.id = ${postId} FOR UPDATE OF p`;
  if (!p) throw notFound('المنشور');
  if (p.status === 'published') return { status: 'published', platformPostId: p.platform_post_id, permalink: p.permalink };
  if (!['approved', 'scheduled', 'failed'].includes(p.status)) throw forbidden('المنشور غير معتمد — يلزم اعتماد المالك قبل النشر');
  if (p.status === 'scheduled' && p.scheduled_at > clock.now()) throw conflict('not_yet', 'موعد النشر لم يحن بعد');
  const media = await sql`SELECT storage_key FROM media WHERE id = ANY(${p.media_ids})`;
  const urls = media.map((m) => `${baseUrl}/media/${String(m.storage_key).replace(/^public\//, '')}`);
  const fullCaption = [p.caption, (p.hashtags ?? []).map((h: string) => '#' + h).join(' ')].filter(Boolean).join('\n\n');
  const kit = { caption: fullCaption, media: urls, trackedLink: p.utm_code ? `${baseUrl}/go/${p.utm_code}` : null };
  const conn = await credentials<any>(sql, p.platform);
  if (!API_PLATFORMS.has(p.platform) || conn.status !== 'connected' || !conn.secret) {
    await sql`UPDATE posts SET status = 'manual_required' WHERE id = ${postId}`;
    return { status: 'manual_required', reason: !API_PLATFORMS.has(p.platform) ? `النشر الآلي على ${p.platform} غير مدعوم حاليًا — انشر يدويًا ثم ألصق الرابط` : `BLOCKED: حساب ${p.handle} غير مربوط`, kit };
  }
  await sql`UPDATE posts SET status = 'publishing', attempts = attempts + 1 WHERE id = ${postId}`;
  try {
    const r = conn.meta?.sandbox && !isProduction()
      ? { id: `sandbox_${postId}`, permalink: `https://www.${p.platform}.com/p/sandbox_${postId}/` }
      : p.platform === 'facebook' ? await facebookPublish(conn.secret, conn.meta, fullCaption, urls[0])
      : await instagramPublish(conn.secret, conn.meta, fullCaption, urls[0]);
    await sql`UPDATE posts SET status = 'published', platform_post_id = ${r.id}, permalink = ${r.permalink}, published_at = ${clock.now()}, error = NULL WHERE id = ${postId}`;
    await audit(sql, actor, 'post.published', 'post', postId, { after: { platformPostId: r.id, permalink: r.permalink } });
    return { status: 'published', platformPostId: r.id, permalink: r.permalink };
  } catch (e: any) {
    await sql`UPDATE posts SET status = 'failed', error = ${String(e?.message ?? e).slice(0, 500)} WHERE id = ${postId}`;
    await markStatus(sql, p.platform, false, String(e?.message ?? e));
    return { status: 'failed', error: String(e?.message ?? e) };
  }
}

/** After a manual publish the owner records the real post URL; it must be a URL of that platform. */
export async function recordManualPublish(sql: Sql, actor: Actor, postId: number, url: string) {
  requirePerm(actor, 'marketing.manage');
  const [p] = await sql`SELECT p.status, a.platform FROM posts p JOIN social_accounts a ON a.id = p.social_account_id WHERE p.id = ${postId}`;
  if (!p) throw notFound('المنشور');
  if (p.status !== 'manual_required') throw conflict('bad_state', 'المنشور ليس في انتظار النشر اليدوي');
  const hosts: Record<string, RegExp> = { instagram: /^https:\/\/(www\.)?instagram\.com\//, tiktok: /^https:\/\/(www\.|vm\.)?tiktok\.com\//, facebook: /^https:\/\/(www\.|m\.)?facebook\.com\//, youtube: /^https:\/\/(www\.)?youtube\.com\//, snapchat: /^https:\/\/(www\.)?snapchat\.com\// };
  if (!hosts[p.platform]?.test(url)) throw invalid('bad_url', 'الرابط لا يطابق المنصة');
  await sql`UPDATE posts SET status = 'manual_done', permalink = ${url}, manual_proof = ${url}, published_at = ${clock.now()} WHERE id = ${postId}`;
  await audit(sql, actor, 'post.manual_publish', 'post', postId, { after: { url } });
}

/** Tracked short link: counts the click and returns the destination with UTM parameters. */
export async function resolveLink(sql: Sql, code: string) {
  const [u] = await sql`UPDATE utm_links SET clicks = clicks + 1 WHERE code = ${code} RETURNING target_path, utm_source, utm_medium, utm_campaign`;
  if (!u) return null;
  const sep = u.target_path.includes('?') ? '&' : '?';
  return `${u.target_path}${sep}utm_source=${encodeURIComponent(u.utm_source)}&utm_medium=${encodeURIComponent(u.utm_medium)}&utm_campaign=${encodeURIComponent(u.utm_campaign)}`;
}

// ===== Ads =====
export async function createAdCampaign(sql: Sql, actor: Actor, a: { name: string; budgetMinor: number; dailyCapMinor?: number; startsAt: Date; endsAt: Date; notes?: string }) {
  requirePerm(actor, 'marketing.manage');
  if (!(a.budgetMinor > 0)) throw invalid('budget_required', 'حدد الميزانية');
  const [r] = await sql`INSERT INTO campaigns (kind, name, status, budget_minor, daily_cap_minor, starts_at, ends_at, utm_campaign, notes, created_by)
    VALUES ('ads', ${a.name}, 'draft', ${a.budgetMinor}, ${a.dailyCapMinor ?? null}, ${a.startsAt}, ${a.endsAt}, ${'ads-' + Date.now().toString(36)}, ${a.notes ?? null}, ${actor.userId ?? null}) RETURNING id, utm_campaign`;
  return { id: Number(r.id), utmCampaign: r.utm_campaign as string };
}

/** Any campaign with a budget can only start after explicit approval by someone with marketing.approve (the owner by default). */
export async function approveAdCampaign(sql: Sql, actor: Actor, id: number, confirmBudgetMinor: number) {
  requirePerm(actor, 'marketing.approve');
  const [c] = await sql`SELECT * FROM campaigns WHERE id = ${id} AND kind = 'ads' FOR UPDATE`;
  if (!c) throw notFound('الحملة');
  if (Number(c.budget_minor) !== confirmBudgetMinor) throw invalid('budget_confirm', 'أكّد مبلغ الميزانية بالضبط');
  await sql`UPDATE campaigns SET status = 'approved', approved_by = ${actor.userId ?? null}, approved_at = ${clock.now()} WHERE id = ${id}`;
  await audit(sql, actor, 'ads.approve', 'campaign', id, { after: { budget: confirmBudgetMinor } });
  return { status: 'approved', note: 'الإطلاق على المنصة يتم من مدير الإعلانات حتى يُربط API الإعلانات — لا يُصرف أي مبلغ من النظام' };
}
export async function launchAdCampaign(sql: Sql, actor: Actor, id: number) {
  requirePerm(actor, 'marketing.manage');
  const [c] = await sql`SELECT status FROM campaigns WHERE id = ${id} AND kind = 'ads'`;
  if (!c) throw notFound('الحملة');
  if (c.status !== 'approved') throw forbidden('لا إطلاق لحملة بميزانية دون اعتماد المالك');
  const conn = await credentials(sql, 'meta_ads');
  if (conn.status !== 'connected') return { launched: false, reason: 'BLOCKED: Meta Ads غير مربوط — أطلق الحملة من Ads Manager باستعمال رابط UTM، ثم استورد تقرير الإنفاق' };
  return { launched: false, reason: 'الإطلاق عبر API يتطلب مراجعة تطبيق Meta — استعمل Ads Manager' };
}

/** Manual spend import (CSV from the platform): day,campaign_ref,spend_mad,impressions,clicks,utm_campaign */
export async function importAdSpend(sql: Sql, actor: Actor, platform: string, csv: string) {
  requirePerm(actor, 'marketing.manage');
  const rows = csv.trim().split(/\r?\n/).slice(1);
  let n = 0;
  for (const row of rows) {
    const [day, ref, spend, imp, clicks, utm] = row.split(',').map((x) => x?.trim());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !ref || !(Number(spend) >= 0)) throw invalid('bad_row', `سطر غير صالح: ${row}`);
    await sql`INSERT INTO ad_metrics (platform, campaign_ref, day, spend_minor, impressions, clicks, source, utm_campaign, imported_by)
      VALUES (${platform}, ${ref}, ${day}, ${Math.round(Number(spend) * 100)}, ${imp ? Number(imp) : null}, ${clicks ? Number(clicks) : null}, 'manual_import', ${utm || null}, ${actor.userId ?? null})`;
    n++;
  }
  return n;
}
