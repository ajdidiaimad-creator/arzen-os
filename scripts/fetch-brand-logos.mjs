/**
 * Fetch each brand's official logo from its official website (renders the page, so JS stores work too).
 * Saves every candidate to imports/<brand>/logo-candidates/ with a report; a person picks the right one
 * before it is used. Runs in GitHub Actions (the dev container cannot reach these sites).
 * Usage: node scripts/fetch-brand-logos.mjs [brand ...]
 */
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const SITES = {
  ibraq: ['https://usaibrahimalqurashi.com', 'https://ibraq.com'],
  assaf: ['https://assaf.ae'],
  laverne: ['https://laverne.co'],
  reef: ['https://reefperfumes.com'],
  qissa: ['https://gissah.com'],
  dukhni: ['https://dkhoonemirates.com', 'https://www.dkhoonemirates.com'],
};
const only = process.argv.slice(2);
const report = [];
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' });

for (const [brand, urls] of Object.entries(SITES)) {
  if (only.length && !only.includes(brand)) continue;
  const dir = join('imports', brand, 'logo-candidates');
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  let saved = 0;
  for (const url of urls) {
    const page = await ctx.newPage();
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForTimeout(4000);
      await page.screenshot({ path: join(dir, `header-${saved}.png`), clip: { x: 0, y: 0, width: 1366, height: 220 } });
      const found = await page.evaluate(() => {
        const out = [];
        const abs = (u) => { try { return new URL(u, location.href).href; } catch { return null; } };
        const isLogo = (el) => /logo|brand/i.test([el.className?.baseVal ?? el.className, el.id, el.getAttribute('alt'), el.getAttribute('src'), el.getAttribute('aria-label'), el.closest('a')?.getAttribute('aria-label'), el.parentElement?.className].join(' '));
        // JSON-LD organisation logo
        for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
          try { const j = JSON.parse(s.textContent); for (const o of [j].flat().concat(j['@graph'] ?? [])) { const l = o?.logo?.url ?? o?.logo; if (typeof l === 'string') out.push({ kind: 'jsonld', src: abs(l) }); } } catch {}
        }
        const header = document.querySelector('header') ?? document.body;
        const imgs = [...header.querySelectorAll('img')].filter(isLogo).concat([...document.querySelectorAll('img')].filter(isLogo));
        for (const i of imgs) { const best = i.currentSrc || i.src || i.getAttribute('data-src'); if (best) out.push({ kind: 'img', src: abs(best), w: i.naturalWidth, h: i.naturalHeight }); }
        const homeLinkImg = document.querySelector('a[href="/"] img, a[href="' + location.origin + '/"] img');
        if (homeLinkImg) out.push({ kind: 'home-link', src: abs(homeLinkImg.currentSrc || homeLinkImg.src) });
        for (const svg of [...header.querySelectorAll('svg')].filter((s) => isLogo(s) || s.closest('a[href="/"]'))) {
          const r = svg.getBoundingClientRect(); if (r.width > 40) out.push({ kind: 'svg', svg: svg.outerHTML });
        }
        const og = document.querySelector('meta[property="og:image"]')?.content; if (og) out.push({ kind: 'og', src: abs(og) });
        const icon = document.querySelector('link[rel="apple-touch-icon"], link[rel="icon"]')?.href; if (icon) out.push({ kind: 'icon', src: icon });
        const seen = new Set(); return out.filter((o) => { const k = o.src ?? o.svg; if (!k || seen.has(k)) return false; seen.add(k); return true; }).slice(0, 8);
      });
      for (const f of found) {
        const n = String(saved).padStart(2, '0');
        if (f.svg) { writeFileSync(join(dir, `${n}-${f.kind}.svg`), f.svg.includes('xmlns') ? f.svg : f.svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')); report.push(`${brand} ${n} ${f.kind} inline-svg`); saved++; continue; }
        try {
          const r = await ctx.request.get(f.src, { timeout: 30000 });
          if (!r.ok()) { report.push(`${brand} -- ${f.kind} ${f.src} HTTP ${r.status()}`); continue; }
          const type = r.headers()['content-type'] ?? '';
          const ext = type.includes('svg') ? 'svg' : type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : type.includes('jpeg') ? 'jpg' : type.includes('icon') ? 'ico' : (f.src.split('?')[0].split('.').pop() || 'bin').slice(0, 4);
          writeFileSync(join(dir, `${n}-${f.kind}.${ext}`), await r.body());
          report.push(`${brand} ${n} ${f.kind} ${f.w ?? ''}x${f.h ?? ''} ${f.src}`); saved++;
        } catch (e) { report.push(`${brand} -- ${f.kind} ${f.src} ${e.message.split('\n')[0]}`); }
      }
    } catch (e) { report.push(`${brand} ${url} FAILED ${e.message.split('\n')[0]}`); }
    await page.close();
  }
  report.push(`${brand}: ${saved} candidates`);
}
await browser.close();
writeFileSync('imports/LOGO_REPORT.txt', report.join('\n') + '\n');
console.log(report.join('\n'));
