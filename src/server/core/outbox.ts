import type { Sql } from './db';

export type DomainEvent =
  | 'OrderCreated' | 'OrderConfirmed' | 'StockReserved' | 'OrderPaid' | 'OrderPacked' | 'OrderShipped' | 'ShipmentDelivered'
  | 'OrderDelivered' | 'OrderCancelled' | 'OrderReturned' | 'PosSalePaid' | 'CODSettled' | 'LoyaltyEarned' | 'ReferralQualified'
  | 'DecantProduced' | 'FlashStarted' | 'FlashEnded' | 'FlashSoldOut' | 'ConsentRevoked' | 'ConsentGranted' | 'CustomerCreated'
  | 'PurchaseReceived' | 'StockBackIn' | 'CartAbandoned' | 'DiscoveryDelivered' | 'ContentPublished' | 'PriceChanged';

export async function emit(sql: Sql, type: DomainEvent, aggregate: string, aggregateId: string | number, payload: Record<string, unknown> = {}) {
  const [r] = await sql`INSERT INTO event_outbox (event_type, aggregate, aggregate_id, payload)
    VALUES (${type}, ${aggregate}, ${String(aggregateId)}, ${sql.json(JSON.parse(JSON.stringify(payload, (_k, v) => (typeof v === 'bigint' ? Number(v) : v))))})
    RETURNING event_id`;
  return r.event_id as string;
}

/** Exactly-once guard for a consumer handling a given key (event id, provider event id, ...). Returns false if already processed. */
export async function claimOnce(sql: Sql, consumer: string, key: string): Promise<boolean> {
  const r = await sql`INSERT INTO processed_events (consumer, event_key) VALUES (${consumer}, ${key}) ON CONFLICT DO NOTHING RETURNING 1`;
  return r.length === 1;
}
