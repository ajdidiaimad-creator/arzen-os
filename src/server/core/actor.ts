import type { Sql } from './db';
import { forbidden } from './errors';

export interface Actor {
  kind: 'staff' | 'customer' | 'system' | 'guest' | 'partner';
  userId?: number;
  customerId?: number;
  partnerId?: number;
  name?: string;
  permissions: Set<string>;
  /** null = company-wide; otherwise list of branch ids the user may act on, per permission */
  branchScope: Map<string, number[] | null>;
  mfaPassed?: boolean;
  ip?: string;
}

export const systemActor = (): Actor => ({ kind: 'system', permissions: new Set(['*']), branchScope: new Map() });
export const guestActor = (ip?: string): Actor => ({ kind: 'guest', permissions: new Set(), branchScope: new Map(), ip });
export const customerActor = (customerId: number, ip?: string): Actor => ({ kind: 'customer', customerId, permissions: new Set(), branchScope: new Map(), ip });

export function can(actor: Actor, perm: string, branchId?: number | null): boolean {
  if (actor.kind === 'system') return true;
  if (!actor.permissions.has(perm)) return false;
  if (branchId == null) return true;
  const scope = actor.branchScope.get(perm);
  return scope === null || scope === undefined ? true : scope.includes(branchId);
}
export function requirePerm(actor: Actor, perm: string, branchId?: number | null) {
  if (!can(actor, perm, branchId)) throw forbidden(`صلاحية مطلوبة: ${perm}`);
}
/** Branch ids allowed for a permission or null for all */
export function branchFilter(actor: Actor, perm: string): number[] | null {
  if (actor.kind === 'system') return null;
  const s = actor.branchScope.get(perm);
  return s === undefined ? null : s;
}

/** Load staff actor with permissions & per-permission branch scopes. */
export async function loadStaffActor(sql: Sql, userId: number, opts: { mfaPassed?: boolean; ip?: string } = {}): Promise<Actor | null> {
  const [u] = await sql`SELECT id, name, status, partner_id FROM users WHERE id = ${userId}`;
  if (!u || u.status !== 'active') return null;
  const rows = await sql`
    SELECT rp.permission_code AS perm, ur.branch_id
    FROM user_roles ur JOIN role_permissions rp ON rp.role_id = ur.role_id
    WHERE ur.user_id = ${userId}`;
  const permissions = new Set<string>();
  const branchScope = new Map<string, number[] | null>();
  for (const r of rows) {
    const perm = r.perm as string;
    permissions.add(perm);
    const cur = branchScope.get(perm);
    if (r.branch_id == null) branchScope.set(perm, null);
    else if (cur !== null) branchScope.set(perm, [...(cur ?? []), Number(r.branch_id)]);
  }
  const isPartner = permissions.has('partner.portal');
  return {
    kind: isPartner && permissions.size === 1 ? 'partner' : 'staff',
    userId: Number(u.id), name: u.name as string, partnerId: u.partner_id ? Number(u.partner_id) : undefined,
    permissions, branchScope, mfaPassed: opts.mfaPassed, ip: opts.ip,
  };
}
