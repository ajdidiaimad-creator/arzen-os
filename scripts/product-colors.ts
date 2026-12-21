/**
 * Reads the dominant colour of each published product's main bottle photo (white background trimmed away)
 * and stores it in products.theme.accent, which the storefront uses for the product's floral backdrop.
 * Never overwrites a colour the owner set by hand (theme.accentSource = 'owner').
 * Usage: DATABASE_URL=… npx tsx scripts/product-colors.ts
 */
import sharp from 'sharp';
import { join } from 'node:path';
import { getSql } from '../src/server/core/db';

export async function dominant(path: string): Promise<string | null> {
  const img = sharp(path).flatten({ background: '#ffffff' });
  const buf = await img.clone().trim({ background: '#ffffff', threshold: 22 }).resize(48, 48, { fit: 'inside' }).raw().toBuffer({ resolveWithObject: true }).catch(() => null);
  if (!buf) return null;
  const { data, info } = buf;
  // Skip the top third (caps are usually gold/black and would dominate), then take the strongest hue bucket
  // weighted by saturation, so a green bottle with a gold cap reads as green, not yellow.
  const buckets = Array.from({ length: 12 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
  let R = 0, G = 0, B = 0, N = 0;
  for (let y = Math.floor(info.height * 0.33); y < info.height; y++) for (let x0 = 0; x0 < info.width; x0++) {
    const i = (y * info.width + x0) * info.channels;
    const [x, g, z] = [data[i], data[i + 1], data[i + 2]];
    const mx = Math.max(x, g, z), mn = Math.min(x, g, z), d = mx - mn;
    R += x; G += g; B += z; N++;
    if ((mx > 235 && mn > 225) || mx < 30 || d < 18) continue;
    let h = mx === x ? ((g - z) / d) % 6 : mx === g ? (z - x) / d + 2 : (x - g) / d + 4;
    h = (h * 60 + 360) % 360;
    const k = Math.floor(h / 30) % 12, w = d / mx;
    buckets[k].w += w; buckets[k].r += x * w; buckets[k].g += g * w; buckets[k].b += z * w;
  }
  const best = buckets.reduce((a, c) => (c.w > a.w ? c : a));
  const [cr, cg, cb] = best.w > 6 ? [best.r / best.w, best.g / best.w, best.b / best.w] : [R / N, G / N, B / N];
  return '#' + [cr, cg, cb].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
}

export async function colourProducts(sql = getSql()) {
  const storage = process.env.STORAGE_DIR ?? join(process.cwd(), 'storage');
  const rows = await sql`SELECT DISTINCT ON (p.id) p.id, p.theme, m.storage_key FROM products p JOIN product_media pm ON pm.product_id = p.id JOIN media m ON m.id = pm.media_id
    WHERE NOT p.is_test_fixture AND pm.kind = 'bottle' ORDER BY p.id, pm.sort`;
  let done = 0;
  for (const r of rows) {
    if (r.theme?.accentSource === 'owner') continue;
    const c = await dominant(join(storage, String(r.storage_key))).catch(() => null);
    if (!c) continue;
    await sql`UPDATE products SET theme = COALESCE(theme, '{}'::jsonb) || ${sql.json({ accent: c, accentSource: 'photo' })} WHERE id = ${r.id}`;
    done++;
  }
  return done;
}

if (process.argv[1]?.includes('product-colors')) colourProducts().then(async (n) => { console.log(`coloured ${n} products`); await getSql().end(); }).catch((e) => { console.error(e); process.exit(1); });
