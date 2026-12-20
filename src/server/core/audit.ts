import type { Sql } from './db';
import type { Actor } from './actor';

export async function audit(sql: Sql, actor: Actor, action: string, entity: string, entityId: string | number | null, data: { before?: unknown; after?: unknown; reason?: string; branchId?: number | null } = {}) {
  await sql`INSERT INTO audit_logs (actor_user_id, actor_kind, action, entity, entity_id, branch_id, before, after, reason, ip)
    VALUES (${actor.userId ?? null}, ${actor.kind}, ${action}, ${entity}, ${entityId == null ? null : String(entityId)}, ${data.branchId ?? null},
            ${data.before === undefined ? null : sql.json(redact(data.before) as any)}, ${data.after === undefined ? null : sql.json(redact(data.after) as any)},
            ${data.reason ?? null}, ${actor.ip ?? null})`;
}
const SECRET_KEYS = /pass|secret|token|key|pin|card/i;
function redact(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(redact);
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, SECRET_KEYS.test(k) ? '[redacted]' : redact(x)]));
  }
  return typeof v === 'bigint' ? Number(v) : v;
}
