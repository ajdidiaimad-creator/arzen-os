/**
 * Authentication & sessions (R29, R31): staff email+password (argon2id) with lockout and rate limits, TOTP MFA required for
 * sensitive roles, opaque session tokens stored hashed, CSRF token per session, customer OTP login, session revocation.
 */
import { isProduction } from '../core/env';
import { hash, verify } from '@node-rs/argon2';
import * as OTPAuth from 'otpauth';
import QRCode from 'qrcode';
import { timingSafeEqual } from 'node:crypto';
import type { Sql } from '../core/db';
import { durableSql } from '../core/db';
import type { Actor } from '../core/actor';
import { loadStaffActor, customerActor, guestActor, requirePerm } from '../core/actor';
import { audit } from '../core/audit';
import { getConfig } from '../core/config';
import { clock } from '../core/clock';
import { AppError, conflict, forbidden, invalid } from '../core/errors';
import { encryptSecret, decryptSecret, randomToken, sha256 } from '../core/crypto';
import { rateLimit, rateLimitDurable } from '../core/util';
import * as messaging from '../messaging/service';
import * as customers from '../customers/service';

export const SESSION_COOKIE = 'arzen_session';
const ISSUER = 'ARZEN OS';

export function passwordPolicy(pw: string): string | null {
  if (!pw || pw.length < 12) return 'كلمة المرور يجب أن تكون 12 حرفًا على الأقل';
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'كلمة المرور يجب أن تحتوي على حروف وأرقام';
  if (/^(.)\1+$/.test(pw)) return 'كلمة مرور ضعيفة';
  return null;
}

async function needsMfa(sql: Sql, userId: number) {
  const sec = await getConfig(sql, 'security');
  const roles = await sql`SELECT r.code FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ${userId}`;
  return roles.some((r) => (sec.mfa_required_roles as string[]).includes(r.code));
}

async function createSession(sql: Sql, s: { userId?: number; customerId?: number; kind: 'staff' | 'customer'; mfaPassed: boolean; ip?: string; ua?: string; hours: number }) {
  const token = randomToken(32);
  const csrf = randomToken(24);
  await sql`INSERT INTO sessions (token_hash, user_id, customer_id, kind, mfa_passed, csrf_token, ip, user_agent, expires_at)
    VALUES (${sha256(token)}, ${s.userId ?? null}, ${s.customerId ?? null}, ${s.kind}, ${s.mfaPassed}, ${csrf}, ${s.ip ?? null}, ${s.ua ?? null}, ${new Date(clock.now().getTime() + s.hours * 3600000)})`;
  return { token, csrf };
}

export type LoginResult = { status: 'ok' | 'mfa_required' | 'mfa_setup_required'; token: string; csrf: string };

/** Staff login. Same error for unknown email and wrong password; lockout after N failures; rate limited per IP and per email. */
export async function staffLogin(sql: Sql, i: { email: string; password: string; ip?: string; ua?: string }): Promise<LoginResult> {
  const email = (i.email ?? '').trim().toLowerCase();
  if (!(await rateLimitDurable(`login:ip:${i.ip ?? 'unknown'}`, 20, 600)) || !(await rateLimitDurable(`login:email:${email}`, 10, 600))) {
    throw new AppError('rate_limited', 'محاولات كثيرة — حاول بعد قليل', 429);
  }
  const sec = await getConfig(sql, 'security');
  const [u] = await sql`SELECT id, password_hash, status, failed_logins, locked_until, mfa_enabled FROM users WHERE email = ${email}`;
  const bad = () => new AppError('bad_credentials', 'البريد أو كلمة المرور غير صحيحة', 401);
  if (!u) { await verify('$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHRzb21lc2FsdA$0000000000000000000000000000000000000000000', i.password ?? '').catch(() => false); throw bad(); }
  if (u.locked_until && new Date(u.locked_until) > clock.now()) throw new AppError('locked', 'الحساب مقفل مؤقتًا بسبب محاولات فاشلة متكررة', 423);
  if (u.status !== 'active') throw bad();
  const ok = await verify(u.password_hash, i.password ?? '').catch(() => false);
  if (!ok) {
    const fails = Number(u.failed_logins) + 1;
    const lock = fails >= sec.login_max_attempts ? new Date(clock.now().getTime() + 15 * 60000) : null;
    const durable = durableSql(); // persists although this request fails
    await durable`UPDATE users SET failed_logins = ${lock ? 0 : fails}, locked_until = ${lock} WHERE id = ${u.id}`;
    await durable`INSERT INTO audit_logs (actor_user_id, actor_kind, action, entity, entity_id, ip, after) VALUES (${u.id}, 'staff', 'auth.login_failed', 'user', ${String(u.id)}, ${i.ip ?? null}, ${durable.json({ attempts: fails })})`;
    if (lock) await durable`INSERT INTO security_alerts (kind, subject_user_id, evidence) VALUES ('account_locked', ${u.id}, ${durable.json({ ip: i.ip ?? null, attempts: fails })})`;
    throw bad();
  }
  await sql`UPDATE users SET failed_logins = 0, locked_until = NULL, last_login_at = ${clock.now()} WHERE id = ${u.id}`;
  const mfa = await needsMfa(sql, Number(u.id));
  const s = await createSession(sql, { userId: Number(u.id), kind: 'staff', mfaPassed: !mfa, ip: i.ip, ua: i.ua, hours: sec.session_hours });
  await audit(sql, { kind: 'staff', userId: Number(u.id), permissions: new Set(), branchScope: new Map(), ip: i.ip }, 'auth.login', 'user', Number(u.id), {});
  return { status: !mfa ? 'ok' : u.mfa_enabled ? 'mfa_required' : 'mfa_setup_required', ...s };
}

async function sessionRow(sql: Sql, token: string | null | undefined) {
  if (!token) return null;
  const [s] = await sql`SELECT * FROM sessions WHERE token_hash = ${sha256(token)} AND revoked_at IS NULL AND expires_at > ${clock.now()}`;
  return s ?? null;
}

/** Resolve the actor for a request. A staff session that still needs MFA gets no permissions. */
export async function resolveSession(sql: Sql, token: string | null | undefined, ip?: string): Promise<{ actor: Actor; sessionId: number | null; csrf: string | null; mfaPending: boolean }> {
  const s = await sessionRow(sql, token);
  if (!s) return { actor: guestActor(ip), sessionId: null, csrf: null, mfaPending: false };
  await sql`UPDATE sessions SET last_seen_at = ${clock.now()} WHERE id = ${s.id} AND last_seen_at < ${new Date(clock.now().getTime() - 60000)}`;
  if (s.kind === 'customer') {
    // a merged or erased account has no session any more
    const [c] = await sql`SELECT 1 FROM customers WHERE id = ${s.customer_id} AND status = 'active'`;
    if (!c) return { actor: guestActor(ip), sessionId: null, csrf: null, mfaPending: false };
    return { actor: customerActor(Number(s.customer_id), ip), sessionId: Number(s.id), csrf: s.csrf_token, mfaPending: false };
  }
  const actor = await loadStaffActor(sql, Number(s.user_id), { mfaPassed: s.mfa_passed, ip });
  if (!actor) return { actor: guestActor(ip), sessionId: null, csrf: null, mfaPending: false };
  if (!s.mfa_passed) return { actor: { ...actor, permissions: new Set(), branchScope: new Map() }, sessionId: Number(s.id), csrf: s.csrf_token, mfaPending: true };
  return { actor, sessionId: Number(s.id), csrf: s.csrf_token, mfaPending: false };
}

/** Double-submit CSRF check for every state-changing request made with a session cookie. */
export function verifyCsrf(expected: string | null, got: string | null | undefined) {
  if (!expected || !got) return false;
  const a = Buffer.from(expected), b = Buffer.from(got);
  return a.length === b.length && timingSafeEqual(a, b);
}

function totp(secret: string, label: string) {
  return new OTPAuth.TOTP({ issuer: ISSUER, label, algorithm: 'SHA1', digits: 6, period: 30, secret: OTPAuth.Secret.fromBase32(secret) });
}

/** Start MFA enrollment: secret stored encrypted (not yet enabled) + otpauth URI + QR code (data URL). */
export async function mfaSetupStart(sql: Sql, token: string) {
  const s = await sessionRow(sql, token);
  if (!s || s.kind !== 'staff') throw forbidden();
  const [u] = await sql`SELECT email, mfa_enabled FROM users WHERE id = ${s.user_id}`;
  // an account that already has two-step sign-in keeps it: starting over would open it to whoever holds the password alone
  if (u.mfa_enabled) throw forbidden(s.mfa_passed ? 'التحقق بخطوتين مفعّل من قبل' : 'أدخل رمز التحقق الحالي أولًا');
  const secret = new OTPAuth.Secret({ size: 20 }).base32;
  await sql`UPDATE users SET mfa_secret_enc = ${encryptSecret(secret)}, mfa_enabled = false WHERE id = ${s.user_id}`;
  const uri = totp(secret, u.email).toString();
  return { secret, uri, qrDataUrl: await QRCode.toDataURL(uri) };
}

export async function mfaVerify(sql: Sql, token: string, code: string, ip?: string) {
  const s = await sessionRow(sql, token);
  if (!s || s.kind !== 'staff') throw forbidden();
  // counted per account too: signing in again must not give new tries
  if (!(await rateLimitDurable(`mfa:${s.id}`, 6, 300)) || !(await rateLimitDurable(`mfa:user:${s.user_id}`, 10, 900))) throw new AppError('rate_limited', 'محاولات كثيرة — حاول بعد قليل', 429);
  const [u] = await sql`SELECT email, mfa_secret_enc, mfa_enabled FROM users WHERE id = ${s.user_id}`;
  if (!u.mfa_secret_enc) throw conflict('mfa_not_setup', 'فعّل المصادقة الثنائية أولًا');
  const delta = totp(decryptSecret(u.mfa_secret_enc), u.email).validate({ token: String(code ?? '').replace(/\s/g, ''), window: 1, timestamp: clock.now().getTime() });
  if (delta === null) {
    await audit(durableSql(), { kind: 'staff', userId: Number(s.user_id), permissions: new Set(), branchScope: new Map(), ip }, 'auth.mfa_failed', 'user', Number(s.user_id), {});
    throw new AppError('bad_mfa', 'رمز التحقق غير صحيح', 401);
  }
  // a code opens one session only
  if (!(await rateLimit(sql, `mfa:used:${s.user_id}:${Math.floor(clock.now().getTime() / 30000) + delta}`, 1, 86400))) throw new AppError('bad_mfa', 'رمز التحقق غير صحيح', 401);
  await sql`UPDATE users SET mfa_enabled = true WHERE id = ${s.user_id}`;
  // rotate the session on privilege change
  await sql`UPDATE sessions SET revoked_at = ${clock.now()} WHERE id = ${s.id}`;
  const sec = await getConfig(sql, 'security');
  return createSession(sql, { userId: Number(s.user_id), kind: 'staff', mfaPassed: true, ip, ua: s.user_agent, hours: sec.session_hours });
}

export async function logout(sql: Sql, token: string) {
  await sql`UPDATE sessions SET revoked_at = ${clock.now()} WHERE token_hash = ${sha256(token)} AND revoked_at IS NULL`;
}

export async function revokeUserSessions(sql: Sql, actor: Actor, userId: number, reason: string) {
  if (actor.userId !== userId) { requirePerm(actor, 'staff.manage'); await protectOwner(sql, actor, userId); }
  const r = await sql`UPDATE sessions SET revoked_at = ${clock.now()} WHERE user_id = ${userId} AND revoked_at IS NULL RETURNING id`;
  await audit(sql, actor, 'auth.revoke_sessions', 'user', userId, { reason, after: { count: r.length } });
  return r.length;
}

export async function changePassword(sql: Sql, actor: Actor, current: string, next: string) {
  if (actor.kind !== 'staff' && actor.kind !== 'partner') throw forbidden();
  if (!(await rateLimitDurable(`password:${actor.userId}`, 8, 900))) throw new AppError('rate_limited', 'محاولات كثيرة — حاول بعد قليل', 429);
  const [u] = await sql`SELECT password_hash FROM users WHERE id = ${actor.userId}`;
  if (!(await verify(u.password_hash, current).catch(() => false))) throw new AppError('bad_credentials', 'كلمة المرور الحالية غير صحيحة', 401);
  const p = passwordPolicy(next);
  if (p) throw invalid('weak_password', p);
  await sql`UPDATE users SET password_hash = ${await hash(next)}, updated_at = now() WHERE id = ${actor.userId}`;
  await sql`UPDATE sessions SET revoked_at = ${clock.now()} WHERE user_id = ${actor.userId} AND revoked_at IS NULL`;
  await audit(sql, actor, 'auth.password_change', 'user', actor.userId!, {});
}

async function isOwner(sql: Sql, userId?: number) {
  return !!userId && (await sql`SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ${userId} AND r.code = 'owner'`).length > 0;
}
/** An owner's account is only touched by an owner. */
export async function protectOwner(sql: Sql, actor: Actor, userId: number) {
  if (actor.kind !== 'system' && (await isOwner(sql, userId)) && !(await isOwner(sql, actor.userId))) throw forbidden('حساب المالك يديره المالك فقط');
}
/** Nobody hands out more than they hold: a role is given only by an owner, or by someone who has all its permissions in every branch. */
export async function assertCanGrant(sql: Sql, actor: Actor, role: string) {
  if (actor.kind === 'system' || (await isOwner(sql, actor.userId))) return;
  if (role === 'owner') throw forbidden('فقط المالك يدير دور المالك');
  const perms = await sql`SELECT rp.permission_code AS code FROM role_permissions rp JOIN roles r ON r.id = rp.role_id WHERE r.code = ${role} AND rp.permission_code <> 'partner.portal'`;
  if (perms.some((p) => !actor.permissions.has(p.code) || actor.branchScope.get(p.code))) throw forbidden('لا يمكنك منح صلاحيات ليست لديك');
}

/** Owner/admin creates a staff account with roles (per branch). The initial password must meet the policy. */
export async function createStaffUser(sql: Sql, actor: Actor, i: { email: string; name: string; password: string; roles: { role: string; branchId?: number | null }[]; pin?: string; discountLimitBps?: number; partnerId?: number }) {
  requirePerm(actor, 'staff.manage');
  const p = passwordPolicy(i.password);
  if (p) throw invalid('weak_password', p);
  if (i.pin && !/^\d{4,8}$/.test(i.pin)) throw invalid('bad_pin', 'رمز PIN من 4 إلى 8 أرقام');
  const email = i.email.trim().toLowerCase();
  const [dup] = await sql`SELECT 1 FROM users WHERE email = ${email}`;
  if (dup) throw conflict('duplicate_email', 'البريد مستخدم');
  for (const r of i.roles) await assertCanGrant(sql, actor, r.role);
  const [u] = await sql`INSERT INTO users (email, name, password_hash, pos_pin_hash, manual_discount_limit_bps, partner_id) VALUES (${email}, ${i.name}, ${await hash(i.password)}, ${i.pin ? await hash(i.pin) : null},
    ${i.discountLimitBps ?? 0}, ${i.partnerId ?? null}) RETURNING id`;
  for (const r of i.roles) {
    const ins = await sql`INSERT INTO user_roles (user_id, role_id, branch_id) SELECT ${u.id}, id, ${r.branchId ?? null} FROM roles WHERE code = ${r.role} RETURNING user_id`;
    if (!ins.length) throw invalid('bad_role', `الدور ${r.role} غير موجود`);
  }
  await audit(sql, actor, 'user.create', 'user', Number(u.id), { after: { email, roles: i.roles } });
  return Number(u.id);
}

export async function setUserStatus(sql: Sql, actor: Actor, userId: number, status: 'active' | 'suspended', reason: string) {
  requirePerm(actor, 'staff.manage');
  if (userId === actor.userId) throw invalid('self', 'لا يمكنك تعليق حسابك');
  await protectOwner(sql, actor, userId);
  await sql`UPDATE users SET status = ${status} WHERE id = ${userId}`;
  if (status === 'suspended') await sql`UPDATE sessions SET revoked_at = ${clock.now()} WHERE user_id = ${userId} AND revoked_at IS NULL`;
  await audit(sql, actor, 'user.status', 'user', userId, { after: { status }, reason });
}

/**
 * Customer OTP login. The code is sent through the configured messaging provider; while that provider is not connected
 * (BLOCKED) the code is only returned outside production so the flow can be tested.
 */
export async function customerOtpStart(sql: Sql, phone: string, ip?: string) {
  if (!(await rateLimitDurable(`otp:ip:${ip ?? 'unknown'}`, 10, 3600))) throw new AppError('rate_limited', 'محاولات كثيرة — حاول لاحقًا', 429);
  const { e164, code } = await customers.createOtp(sql, phone, 'login');
  // every code costs a message: a ceiling for the whole store too
  if (!(await rateLimitDurable(`otp:phone:${e164}`, 5, 3600)) || !(await rateLimitDurable('otp:all', 1000, 86400))) throw new AppError('rate_limited', 'محاولات كثيرة — حاول لاحقًا', 429);
  const [conn] = await sql`SELECT provider FROM integration_connections WHERE provider IN ('whatsapp_cloud','sms') AND status = 'connected' ORDER BY provider = 'sms' DESC LIMIT 1`;
  const [cust] = await sql`SELECT id FROM customers WHERE phone_e164 = ${e164}`;
  // the code goes straight to the provider; only a masked body is stored
  const sent = await messaging.sendSecretNow(sql, { customerId: cust ? Number(cust.id) : null, channel: conn?.provider === 'whatsapp_cloud' ? 'whatsapp' : 'sms', to: e164,
    body: `ARZEN: رمز الدخول ${code} — صالح 10 دقائق. لا تشاركه مع أحد.`, maskedBody: 'رمز الدخول إلى ARZEN (محجوب)', dedupeKey: 'otp:' + e164 + ':' + clock.now().getTime() });
  const devVisible = !isProduction();
  return { sent, provider: sent ? 'connected' : 'BLOCKED: لا يوجد مزود رسائل مفعّل', devCode: devVisible ? code : undefined };
}

export async function customerOtpVerify(sql: Sql, phone: string, code: string, ip?: string, ua?: string) {
  if (!(await rateLimitDurable(`otp:verify:${ip ?? 'unknown'}`, 30, 900))) throw new AppError('rate_limited', 'محاولات كثيرة — حاول لاحقًا', 429);
  if (!(await customers.verifyOtp(sql, phone, code, 'login'))) throw new AppError('bad_otp', 'الرمز غير صحيح أو منتهي', 401);
  const e164 = (await import('../core/phone')).normalizeMoroccanPhone(phone)!;
  const c = await customers.upsertByPhone(sql, guestActor(ip), { phone: e164, channel: 'web' });
  await sql`UPDATE customers SET phone_verified_at = COALESCE(phone_verified_at, ${clock.now()}) WHERE id = ${c.id}`;
  return createSession(sql, { customerId: Number(c.id), kind: 'customer', mfaPassed: true, ip, ua, hours: 24 * 30 });
}
