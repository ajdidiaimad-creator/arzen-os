/** Hosted payment gateway integration (R09.02): no card data stored; signed, idempotent webhooks are the only proof of payment. */
import type { Sql } from '../core/db';
import { n } from '../core/db';
import { systemActor } from '../core/actor';
import { AppError, invalid, notFound } from '../core/errors';
import { hmacVerify } from '../core/crypto';
import { clock } from '../core/clock';
import { emit } from '../core/outbox';
import { cancelOrder } from '../orders/service';
import { post, ACC } from '../finance/ledger';

export async function paymentWebhook(sql: Sql, rawBody: string, signature: string | null) {
  const ok = hmacVerify(process.env.WEBHOOK_SECRET_PAYMENT, rawBody, signature);
  let body: any;
  try { body = JSON.parse(rawBody); } catch { throw invalid('bad_json', 'JSON غير صالح'); }
  if (!ok) throw new AppError('bad_signature', 'توقيع غير صالح', 401);
  if (!body.timestamp || Math.abs(clock.now().getTime() / 1000 - Number(body.timestamp)) > 300) throw new AppError('replay', 'طلب منتهي الصلاحية', 401);
  const ins = await sql`INSERT INTO payment_events (provider, event_id, type, payload, signature_ok) VALUES ('payment_gateway', ${String(body.event_id)}, ${body.type}, ${sql.json(body)}, true)
    ON CONFLICT (provider, event_id) DO NOTHING RETURNING id`;
  if (!ins.length) return { duplicate: true };
  const [o] = await sql`SELECT * FROM orders WHERE number = ${body.order_number} FOR UPDATE`;
  if (!o) throw notFound('الطلب');
  const [p] = await sql`SELECT * FROM payments WHERE order_id = ${o.id} AND method = 'card_online' ORDER BY id DESC LIMIT 1 FOR UPDATE`;
  if (!p) throw notFound('الدفعة');
  await sql`UPDATE payment_events SET payment_id = ${p.id} WHERE id = ${ins[0].id}`;
  if (body.type === 'payment.succeeded') {
    if (Number(body.amount_minor) !== n(p.amount_minor)) throw invalid('amount_mismatch', 'المبلغ المدفوع لا يطابق الطلب');
    if (p.status === 'paid') return { duplicate: true };
    await sql`UPDATE payments SET status = 'paid', provider_ref = ${body.payment_ref}, updated_at = now() WHERE id = ${p.id}`;
    await sql`UPDATE orders SET payment_status = 'paid', updated_at = now() WHERE id = ${o.id}`;
    await post(sql, null, { refType: 'order', refId: Number(o.id), memo: `دفع إلكتروني ${o.number}`, idempotencyKey: `je:pay:${p.id}`, channel: o.channel, branchId: Number(o.branch_id),
      lines: [{ account: ACC.gatewayReceivable, debit: n(p.amount_minor) }, { account: ACC.customers, credit: n(p.amount_minor) }] });
    await emit(sql, 'OrderPaid', 'order', Number(o.id), {});
  } else if (body.type === 'payment.failed') {
    await sql`UPDATE payments SET status = 'failed', updated_at = now() WHERE id = ${p.id} AND status = 'pending'`;
    await sql`UPDATE orders SET payment_status = 'failed', updated_at = now() WHERE id = ${o.id}`;
    if (['awaiting_confirmation', 'created', 'confirmed'].includes(o.status)) await cancelOrder(sql, systemActor(), Number(o.id), 'فشل الدفع الإلكتروني');
  }
  return { duplicate: false };
}
