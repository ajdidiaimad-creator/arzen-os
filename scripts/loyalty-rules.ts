/**
 * The owner's loyalty rules (2026-12-22, ADR-045), published as a settings version through the same path as the
 * admin «المكافآت» form: 5 stamps = free 10 ml decant; 1 point per dirham, 1000 points = 50 MAD; 10% off the 2nd
 * order; referral 50 MAD for the customer and 50 MAD off the friend's first order. Changeable any time in the admin.
 */
import { getSql } from '../src/server/core/db';
import { systemActor } from '../src/server/core/actor';
import { setRewards } from '../src/server/loyalty/service';

async function main() {
  const sql = getSql();
  await sql.begin(async (tx: any) => {
  const r = await setRewards(tx, systemActor(), { stampsRequired: 5, giftDecantMl: 10, pointsPerMad: 1, redeemPoints: 1000, redeemValueMad: 50, nthOrder: 2, nthOrderPct: 10, referralMad: 50, friendMad: 50 },
    'قواعد المكافآت اللي حددها المالك');
  console.log(JSON.stringify(r));
  });
  await sql.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
