import { metaFor } from '@/lib/titles';
import type { Metadata } from 'next';
import { getSql } from '@/server/core/db';
import { getConfig } from '@/server/core/config';
import { lang as getLang, cartToken, customerContext } from '@/server/http/context';
import * as store from '@/server/storefront/service';
import { decantsOnSale } from '@/server/discovery/service';
import { CartClient } from '@/components/CartClient';
import { tombolaForCart } from '@/server/loyalty/tombola';
import { localize } from '@/lib/server-messages';
import { publicDeliveryInfo } from '@/server/shipping/service';

export async function generateMetadata() { return metaFor('cart'); }
export default async function CartPage() {
  const sql = getSql();
  const lang = await getLang();
  const token = await cartToken();
  const cart = token ? await store.viewCart(sql, token, {}).catch(() => null) : null;
  const cities = (await sql`SELECT DISTINCT city FROM delivery_zones WHERE active ORDER BY city`).map((r) => r.city as string);
  const [web] = await sql`SELECT id FROM branches WHERE kind = 'online' ORDER BY id LIMIT 1`;
  // store pickup: the owner's switch (settings › checkout) and the branches that are open
  const stores = (await getConfig(sql, 'checkout')).pickup_enabled ? await sql`SELECT id, name_ar, name_fr, city FROM branches WHERE kind = 'store' AND active ORDER BY id` : [];
  const cust = await customerContext();
  let profile: any = null;
  if (cust.signedIn) [profile] = await sql`SELECT name, phone_e164, email, city FROM customers WHERE id = ${cust.actor.customerId!}`;
  const tombola = await tombolaForCart(sql, web ? Number(web.id) : null, stores.map((s) => Number(s.id)), cust.signedIn ? cust.actor.customerId! : null);
  return <CartClient lang={lang} tombola={tombola} decants={await decantsOnSale(sql)} initial={localize(cart, lang)} cities={cities} webBranchId={web ? Number(web.id) : null} stores={stores.map((s) => ({ id: Number(s.id), name: lang === 'ar' ? s.name_ar : s.name_fr, city: s.city }))} profile={profile} freeOverMinor={(await publicDeliveryInfo(sql))?.freeOverMinor ?? null} />;
}
