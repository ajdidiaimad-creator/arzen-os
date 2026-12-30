/** Live counters for the back-office navigation and home screen: what needs a person right now. Each count is only returned to staff allowed to see it (null otherwise). Real rows only. */
import type { Sql } from '../core/db';
import type { Actor } from '../core/actor';
import { can } from '../core/actor';

export type Pulse = { ordersNew: number | null; toShip: number | null; tickets: number | null; lowStock: number | null; at: string };

export async function pulse(sql: Sql, actor: Actor): Promise<Pulse> {
  const [o] = can(actor, 'orders.view') || can(actor, 'shipping.manage')
    ? await sql`SELECT count(*) FILTER (WHERE status IN ('created','awaiting_confirmation') AND unconfirmed_at IS NULL)::int AS fresh,
        count(*) FILTER (WHERE status IN ('confirmed','reserved','picking','packed'))::int AS ship
      FROM orders WHERE NOT is_test_fixture`
    : [null];
  const [t] = can(actor, 'tickets.manage') ? await sql`SELECT count(*)::int AS n FROM tickets WHERE status = 'open'` : [null];
  const [l] = can(actor, 'inventory.view')
    ? await sql`SELECT count(*)::int AS n FROM (
        SELECT s.id FROM skus s
        LEFT JOIN stock_balances sb ON sb.sku_id = s.id
        LEFT JOIN stock_locations loc ON loc.id = sb.location_id AND loc.kind = 'sellable'
        WHERE s.status = 'active' AND s.track_inventory AND NOT s.is_test_fixture AND s.kind IN ('full','decant','mini','discovery_box')
        GROUP BY s.id, s.low_stock_threshold
        HAVING COALESCE(SUM(sb.qty) FILTER (WHERE loc.id IS NOT NULL), 0) <= s.low_stock_threshold) x`
    : [null];
  return {
    ordersNew: can(actor, 'orders.view') && o ? o.fresh : null,
    toShip: can(actor, 'shipping.manage') && o ? o.ship : null,
    tickets: t ? t.n : null,
    lowStock: l ? l.n : null,
    at: new Date().toISOString(),
  };
}
