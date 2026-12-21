// Fetch the public catalogue (names, official descriptions, photos) of each brand from its official web store.
// Runs in CI (open internet). Output: imports/<brand>/manifest.json + webp photos, in the format of scripts/import-brand-folder.ts.
// Prices are NOT copied (the official stores sell in SAR/AED, not MAD); the owner sets Moroccan prices.
// Strategy per domain: Shopify /products.json, else sitemap → product pages → JSON-LD Product.
// Usage: node scripts/fetch-brand-catalog.mjs [brand ...]   (default: all brands below)
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const SOURCES = {
  ibraq: ['https://usaibrahimalqurashi.com', 'https://ibraq.com', 'https://www.ibraq.com'],
  assaf: ['https://assaf.ae', 'https://3saf.com'],
  laverne: ['https://laverne.co', 'https://laverne.com'],
  reef: ['https://reefperfumes.com'],
  qissa: ['https://gissah.com', 'https://www.gissah.com'],
  dukhni: ['https://dkhoonemirates.com', 'https://www.dkhoonemirates.com'],  // Dkhoon Emirates (دخون الإماراتية), owner-confirmed 2026-12-21
};
const MAX = Number(process.env.MAX_PER_BRAND ?? 40);
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
const report = [];

async function get(url, type = 'text') {
  const r = await fetch(url, { headers: { 'user-agent': UA, accept: type === 'json' ? 'application/json' : '*/*' }, redirect: 'follow', signal: AbortSignal.timeout(25000) });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return type === 'json' ? r.json() : type === 'buf' ? Buffer.from(await r.arrayBuffer()) : r.text();
}
const strip = (h) => String(h ?? '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const slugify = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 60);
const isAr = (s) => /[\u0600-\u06FF]/.test(s ?? '');
const SKIP = /gift ?card|بطاقة هدية|sample|عينة|tester|bag|كيس|shipping|توصيل|candle|شمعة|bakhoor burner|مبخرة/i;

async function shopify(base) {
  const out = [];
  for (let page = 1; page <= 4 && out.length < MAX; page++) {
    const j = await get(`${base}/products.json?limit=250&page=${page}`, 'json');
    if (!j.products?.length) break;
    for (const p of j.products) {
      if (SKIP.test(p.title) || SKIP.test(p.product_type ?? '')) continue;
      const imgs = (p.images ?? []).map((i) => i.src).filter(Boolean).slice(0, 4);
      if (!imgs.length) continue;
      const size = (p.variants ?? []).map((v) => /(\d{2,3})\s?ml/i.exec(`${v.title} ${p.title}`)?.[1]).find(Boolean);
      out.push({ title: p.title, handle: p.handle, description: strip(p.body_html).slice(0, 900), images: imgs, sizeMl: size ? Number(size) : null, url: `${base}/products/${p.handle}` });
      if (out.length >= MAX) break;
    }
  }
  return out;
}

async function jsonLd(base) {
  const urls = new Set();
  const visit = async (u, depth = 0) => {
    const xml = await get(u);
    for (const m of xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) {
      const loc = m[1].replace(/&amp;/g, '&');
      if (/sitemap.*\.xml/i.test(loc) && depth < 2) { if (/product|منتج|p-|items/i.test(loc) || depth === 0) await visit(loc, depth + 1).catch(() => {}); }
      else if (/\/p\d+|\/products?\/|\/product-|\/p\//i.test(loc)) urls.add(loc);
    }
  };
  await visit(`${base}/sitemap.xml`);
  const out = [];
  for (const u of [...urls].slice(0, MAX * 2)) {
    if (out.length >= MAX) break;
    try {
      const html = await get(u);
      for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
        let d; try { d = JSON.parse(m[1].trim()); } catch { continue; }
        const nodes = [d, ...(Array.isArray(d) ? d : []), ...(d['@graph'] ?? [])].flat();
        const prod = nodes.find((n) => n && (n['@type'] === 'Product' || (Array.isArray(n['@type']) && n['@type'].includes('Product'))));
        if (!prod || SKIP.test(prod.name)) continue;
        const imgs = [].concat(prod.image ?? []).map((i) => (typeof i === 'string' ? i : i?.url)).filter(Boolean).slice(0, 4);
        if (!imgs.length) continue;
        const size = /(\d{2,3})\s?(ml|مل)/i.exec(prod.name ?? '')?.[1];
        out.push({ title: strip(prod.name), handle: slugify(prod.sku || prod.name) || String(out.length), description: strip(prod.description).slice(0, 900), images: imgs, sizeMl: size ? Number(size) : null, url: u });
        break;
      }
    } catch { /* skip page */ }
  }
  return out;
}

async function framed(buf) {
  // Uniform 4:5 frame on white, product centred (same look as the IBRAQ set).
  const W = 1000, H = 1250;
  const img = sharp(buf).flatten({ background: '#ffffff' });
  const trimmed = await img.clone().trim({ background: '#ffffff', threshold: 18 }).toBuffer().catch(() => null);
  const src = sharp(trimmed ?? (await img.toBuffer()));
  const meta = await src.metadata();
  const full = (meta.width ?? 0) > 0 && trimmed == null;
  const inner = full ? await sharp(buf).resize(W, H, { fit: 'cover' }).toBuffer()
    : await src.resize(Math.round(W * 0.8), Math.round(H * 0.76), { fit: 'inside', withoutEnlargement: false }).toBuffer();
  if (full) return sharp(inner).webp({ quality: 84 }).toBuffer();
  const im = await sharp(inner).metadata();
  return sharp({ create: { width: W, height: H, channels: 3, background: '#ffffff' } })
    .composite([{ input: inner, left: Math.round((W - im.width) / 2), top: Math.round(H * 0.54 - im.height / 2) }]).webp({ quality: 84 }).toBuffer();
}

async function run(brand) {
  for (const base of SOURCES[brand]) {
    let items = [];
    let how = '';
    try { items = await shopify(base); how = 'shopify'; } catch { /* not shopify */ }
    if (!items.length) { try { items = await jsonLd(base); how = 'json-ld'; } catch (e) { report.push(`${brand}: ${base} — ${e.message}`); } }
    if (!items.length) { report.push(`${brand}: ${base} — no products found`); continue; }
    const dir = join('imports', brand);
    await mkdir(dir, { recursive: true });
    const prev = existsSync(join(dir, 'manifest.json')) ? JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8')) : null;
    const known = new Set((prev?.products ?? []).map((p) => p.code));
    const norm = (x) => String(x ?? '').toLowerCase().replace(new RegExp('^' + brand + '\\s+', 'i'), '').replace(/[^a-z0-9\u0600-\u06FF]+/g, '');
    const knownNames = new Set((prev?.products ?? []).flatMap((p) => [norm(p.nameLatin), norm(p.nameAr)]).filter(Boolean));
    const products = [...(prev?.products ?? [])];
    let added = 0;
    for (const it of items) {
      const code = `${brand.slice(0, 3).toUpperCase()}-${slugify(it.handle).toUpperCase()}`.slice(0, 40).replace(/-+$/, '');
      if (known.has(code) || !/^[A-Z0-9][A-Z0-9\-_.]{2,40}$/.test(code)) continue;
      if ([...knownNames].some((n) => n.length > 4 && norm(it.title).includes(n))) continue; // already supplied by the owner
      const images = [];
      for (const [k, url] of it.images.entries()) {
        try {
          const out = await framed(await get(url.startsWith('//') ? 'https:' + url : url, 'buf'));
          const file = `${slugify(it.handle)}-${k + 1}.webp`;
          await writeFile(join(dir, file), out);
          images.push({ file, width: 1000, height: 1250, kind: k === 0 ? 'bottle' : 'lifestyle' });
        } catch { /* skip image */ }
      }
      if (!images.length) continue;
      const ar = isAr(it.title);
      products.push({ slug: `${brand}-${slugify(it.handle)}`.slice(0, 80), nameAr: it.title, nameLatin: ar ? `${brand.toUpperCase()} ${slugify(it.handle).replace(/-/g, ' ')}` : it.title,
        collection: null, kind: 'full', code, sizeMl: it.sizeMl, description: it.description || null, sourceUrl: it.url, images, demoPriceMinor: 59000 });
      known.add(code); added++;
    }
    await writeFile(join(dir, 'manifest.json'), JSON.stringify({ brand, source: `Official store ${base} (fetched ${new Date().toISOString().slice(0, 10)})`, qty: 10, branch: 'WEB',
      demoPricesNote: 'DEMO prices for staging only — official stores sell in SAR/AED; owner sets MAD prices', products }, null, 1));
    report.push(`${brand}: ${base} via ${how} — ${items.length} found, ${added} added`);
    return;
  }
}

const brands = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SOURCES);
for (const b of brands) await run(b).catch((e) => report.push(`${b}: ERROR ${e.message}`));
await writeFile('imports/FETCH_REPORT.txt', report.join('\n') + '\n');
console.log(report.join('\n'));
