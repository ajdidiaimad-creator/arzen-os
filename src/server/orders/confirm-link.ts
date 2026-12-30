/**
 * ADR-143: the customer answers by themselves. The link carries a code that is only ever shown to staff and sent to the number of the order,
 * so opening it shows that the number is real; the tracking link of the checkout page can never confirm.
 */
import type { Sql } from '../core/db';
import { systemActor } from '../core/actor';
import { clock } from '../core/clock';
import { conflict, notFound } from '../core/errors';
import { withLang } from '../../lib/seo';
import * as orders from './service';

const OPEN = ['created', 'awaiting_confirmation'];
const valid = (token: string, code: string) => /^[0-9a-f-]{36}$/i.test(token) && /^[0-9a-f]{12}$/.test(code);
const base = () => (process.env.APP_URL ?? '').replace(/\/$/, '');

/** None without APP_URL: a link with no domain would be dead in the message. Written in Arabic like the message around it; the page itself has the language menu. */
export const confirmLink = (o: { tracking_token: string; confirm_code: string }) => !base() ? null : `${base()}${withLang(`/order/${o.tracking_token}`, 'ar')}?c=${o.confirm_code}`;

/** What the page of a valid link shows: whether an answer is still possible, and where the parcel goes. Reading changes nothing (WhatsApp opens links for its preview). */
export async function confirmView(sql: Sql, token: string, code: string | undefined) {
  if (!code || !valid(token, code)) return null;
  const [o] = await sql`SELECT status, deleted_at, contact, address, delivery_method, customer_answer FROM orders WHERE tracking_token = ${token} AND confirm_code = ${code}`;
  if (!o) return null;
  return { open: OPEN.includes(o.status) && !o.deleted_at, answer: (o.customer_answer ?? null) as 'yes' | 'no' | null, name: (o.contact?.name ?? '') as string,
    place: o.delivery_method === 'delivery' ? [o.address?.city, o.address?.district, o.address?.line1].filter(Boolean).join('، ') : null };
}

/** One answer, once. A second press of the same answer is fine; changing it later is for a person to do. */
export async function customerAnswer(sql: Sql, i: { token: string; code: string; yes: boolean }) {
  const [o] = valid(i.token, i.code) ? await sql`SELECT id, status, customer_answer FROM orders WHERE tracking_token = ${i.token} AND confirm_code = ${i.code} FOR UPDATE` : [];
  if (!o) throw notFound('الطلب');
  const id = Number(o.id), want = i.yes ? 'yes' : 'no';
  if (!OPEN.includes(o.status)) {
    if (o.customer_answer === want) return { answer: want };
    throw conflict('order_answered', 'حالة هذا الطلب تغيّرت — تواصل معنا لتعديله');
  }
  if (i.yes) await orders.confirmOrder(sql, systemActor(), id, 'الزبون أكد بيدو من الرابط', 'note');
  else await orders.cancelOrder(sql, systemActor(), id, 'الزبون لغاه بيدو من الرابط');
  await sql`UPDATE orders SET customer_answer = ${want}, customer_answered_at = ${clock.now()} WHERE id = ${id}`;
  return { answer: want };
}
