'use client';
import Link from '@/components/LLink';
import { useEffect, useRef } from 'react';
import type { Lang } from '@/lib/i18n';

/**
 * ADR-100 — three hero ideas without the palace (?hero=print|smoke|amber), each a single canvas (no library):
 *  print: «عطرك بصمتك» taken literally — one large fingerprint in fine gold lines on ivory, the ARZEN logo at its heart;
 *         the ridges ripple under the pointer / finger.
 *  smoke: a dark room, oud smoke rises from a burner, gathers into the word ARZEN, holds, drifts away, again.
 *  amber: the screen is the inside of the bottle — warm amber liquid, moving light and rising bubbles, the logo seen
 *         through the liquid.
 */
export type IdeaLook = 'print' | 'smoke' | 'amber';
const LOGO = '/brand/arzen-logo.png';
type Txt = { kick: string; title: [string, string]; cta: string; link: string };

const TEXT: Record<IdeaLook, Record<'ar' | 'fr' | 'en', [string, string]>> = {
  print: { ar: ['عطرك', 'بصمتك'], fr: ['Votre parfum,', 'votre empreinte'], en: ['Your perfume,', 'your signature'] },
  smoke: { ar: ['الريحة ما كتشافش،', 'كتتحس'], fr: ['Un parfum ne se voit pas,', 'il se ressent'], en: ['Scent isn’t seen,', 'it’s felt'] },
  amber: { ar: ['قطرة وحدة', 'كتكفي'], fr: ['Une seule goutte', 'suffit'], en: ['One drop', 'is enough'] },
};

function useCanvas(draw: (o: { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D; W: number; H: number; dpr: number; logo: HTMLImageElement }) => (t: number, p: { x: number; y: number; on: boolean }) => void) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const ctx = c.getContext('2d'); if (!ctx) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const logo = new Image(); logo.src = LOGO;
    let frame: ((t: number, p: { x: number; y: number; on: boolean }) => void) | null = null;
    let raf = 0, visible = true; const t0 = performance.now();
    const p = { x: -9999, y: -9999, on: false };
    const build = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = c.clientWidth, H = c.clientHeight; if (!W || !H) return;
      c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      frame = draw({ c, ctx, W, H, dpr, logo });
    };
    const loop = (now: number) => { if (frame) frame(reduce ? 4 : (now - t0) / 1000, p); if (!reduce && visible) raf = requestAnimationFrame(loop); };
    const start = () => { build(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); };
    if (logo.complete) start(); else logo.onload = start;
    const ro = new ResizeObserver(() => { if (logo.complete) build(); }); ro.observe(c);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !reduce) { cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); } }); io.observe(c);
    const mv = (e: PointerEvent) => { const r = c.getBoundingClientRect(); p.x = e.clientX - r.left; p.y = e.clientY - r.top; p.on = true; };
    const lv = () => { p.on = false; };
    const host = c.parentElement!;
    host.addEventListener('pointermove', mv); host.addEventListener('pointerdown', mv); host.addEventListener('pointerleave', lv);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); host.removeEventListener('pointermove', mv); host.removeEventListener('pointerdown', mv); host.removeEventListener('pointerleave', lv); };
  }, [draw]);
  return ref;
}

/** logo pixels → points (for smoke) */
function logoPoints(logo: HTMLImageElement, w: number, step: number, wordOnly = true) {
  const h = Math.round(w * (wordOnly ? 214 : 330) / 1200);
  const o = document.createElement('canvas'); o.width = Math.round(w); o.height = h;
  const x = o.getContext('2d')!; x.drawImage(logo, 0, 0, 1200, wordOnly ? 214 : 330, 0, 0, w, h);
  const d = x.getImageData(0, 0, o.width, o.height).data; const pts: [number, number][] = [];
  for (let y = 0; y < h; y += step) for (let i = 0; i < w; i += step) if (d[(Math.round(y) * o.width + Math.round(i)) * 4 + 3] > 120) pts.push([i, y]);
  return { pts, w, h };
}
const rnd = (s: number) => { const x = Math.sin(s * 127.1) * 43758.5453; return x - Math.floor(x); };

/* ---------------- 1. fingerprint ---------------- */
const drawPrint = ({ ctx, W, H, logo }: { ctx: CanvasRenderingContext2D; W: number; H: number; logo: HTMLImageElement }) => {
  const phone = W < 761;
  const cx = phone ? W / 2 : W * 0.3, cy = phone ? H * 0.235 : H * 0.5;
  const R = phone ? Math.min(W * 0.4, H * 0.185) : Math.min(W * 0.24, H * 0.36);
  const N = phone ? 26 : 34, SEG = phone ? 160 : 240;
  // ridges: a whorl — loops that open into arches outward, with a few ridge endings
  const ridges = Array.from({ length: N }, (_, i) => {
    const r = 0.2 + (i / N) * 0.82;
    const gaps: [number, number][] = [];
    for (let g = 0; g < 2; g++) if (rnd(i * 7 + g) > 0.45) { const a = rnd(i * 13 + g) * 6.283; gaps.push([a, a + 0.08 + rnd(i * 3 + g) * 0.18]); }
    return { r, gaps, ph: rnd(i) * 6.283 };
  });
  const gold = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
  gold.addColorStop(0, '#8a6530'); gold.addColorStop(0.45, '#c9a15c'); gold.addColorStop(0.6, '#e6cf98'); gold.addColorStop(1, '#7a5a2a');
  const lw = R * 0.7, lh = lw * 330 / 1200;
  const tint = document.createElement('canvas'); tint.width = Math.round(lw * 2); tint.height = Math.round(lh * 2);
  const tx = tint.getContext('2d')!; tx.drawImage(logo, 0, 0, tint.width, tint.height); tx.globalCompositeOperation = 'source-in';
  const tg = tx.createLinearGradient(0, 0, tint.width, tint.height); tg.addColorStop(0, '#6e4f22'); tg.addColorStop(0.5, '#b8914f'); tg.addColorStop(1, '#6e4f22'); tx.fillStyle = tg; tx.fillRect(0, 0, tint.width, tint.height);
  let wave = 0, wx = cx, wy = cy;
  return (t: number, p: { x: number; y: number; on: boolean }) => {
    ctx.clearRect(0, 0, W, H);
    if (p.on) { wx += (p.x - wx) * 0.12; wy += (p.y - wy) * 0.12; wave = Math.min(1, wave + 0.05); } else wave = Math.max(0, wave - 0.02);
    ctx.lineWidth = phone ? 1.6 : 2; ctx.strokeStyle = gold; ctx.lineCap = 'round';
    for (let i = 0; i < N; i++) {
      const rg = ridges[i]; let open = false; ctx.beginPath();
      for (let s = 0; s <= SEG; s++) {
        const a = (s / SEG) * 6.283;
        if (rg.gaps.some(([g0, g1]) => a > g0 && a < g1)) { open = false; continue; }
        // whorl shape: slightly taller than wide, lower ridges flatten into arches
        // one distortion shared by every ridge (so ridges never cross), the core more elongated than the outside
        const e = 1 - rg.r; const rr = rg.r * R * (1 + 0.07 * Math.sin(a * 2 + 0.5) + 0.035 * Math.sin(a * 3 + 1.2) + 0.012 * Math.sin(a * 7 + 2)) * (1 + e * 0.25 * Math.cos(a * 2));
        let x = cx + Math.cos(a) * rr * 0.84, y = cy + Math.sin(a) * rr * 1.1;
        if (Math.sin(a) > 0) { y += Math.sin(a) ** 2 * rg.r * rg.r * R * 0.18; x += Math.cos(a) * Math.sin(a) * rg.r * rg.r * R * 0.12; } // the lower part spreads like a real print
        const breath = 1 + 0.006 * Math.sin(t * 1.1 + i * 0.3);
        x = cx + (x - cx) * breath; y = cy + (y - cy) * breath;
        if (wave > 0) { const dx = x - wx, dy = y - wy, d = Math.hypot(dx, dy) + 0.01; const k = wave * 9 * Math.sin(d * 0.07 - t * 5) * Math.exp(-d / (R * 0.45)); x += (dx / d) * k; y += (dy / d) * k; }
        if (!open) { ctx.moveTo(x, y); open = true; } else ctx.lineTo(x, y);
      }
      ctx.globalAlpha = 0.5 + 0.5 * (1 - i / N); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // the logo at the heart, on an ivory core
    const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.46);
    core.addColorStop(0, 'rgba(250,246,238,1)'); core.addColorStop(0.75, 'rgba(250,246,238,.96)'); core.addColorStop(1, 'rgba(250,246,238,0)');
    ctx.fillStyle = core; ctx.beginPath(); ctx.ellipse(cx, cy, R * 0.46, R * 0.3, 0, 0, 6.283); ctx.fill();
    ctx.drawImage(tint, cx - lw / 2, cy - lh / 2, lw, lh);
  };
};

/* ---------------- 2. incense smoke ---------------- */
const drawSmoke = ({ ctx, W, H, logo, dpr }: { ctx: CanvasRenderingContext2D; W: number; H: number; logo: HTMLImageElement; dpr: number }) => {
  const phone = W < 761;
  const lw = phone ? W * 0.84 : Math.min(W * 0.46, 680);
  const lp = logoPoints(logo, lw, phone ? 2.6 : 3);
  const ox = phone ? (W - lw) / 2 : W * 0.06, oy = phone ? H * 0.1 : H * 0.36;
  const bx = ox + lw / 2, by = phone ? H * 0.4 : H * 0.86; // the burner
  const MAX = phone ? 2200 : 3600;
  const pts = lp.pts.filter((_, i) => i % Math.max(1, Math.ceil(lp.pts.length / MAX)) === 0);
  const sprite = document.createElement('canvas'); sprite.width = sprite.height = 32;
  const sx = sprite.getContext('2d')!; const sg = sx.createRadialGradient(16, 16, 0, 16, 16, 16);
  sg.addColorStop(0, 'rgba(226,204,170,.3)'); sg.addColorStop(0.45, 'rgba(200,172,134,.13)'); sg.addColorStop(1, 'rgba(220,200,172,0)'); sx.fillStyle = sg; sx.fillRect(0, 0, 32, 32);
  const P = pts.map(([x, y], i) => ({ tx: ox + x, ty: oy + y, d: rnd(i) * 0.9, s: (phone ? 9 : 13) + rnd(i * 3) * (phone ? 8 : 12), ph: rnd(i * 7) * 6.283 }));
  const CYC = 13; // rise 0-3.2, gather to 4.6, hold to 9.5, drift away to 13
  const ease = (x: number) => x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x);
  void dpr;
  return (T: number) => {
    const t = T % CYC;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#0f0c0a'; ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(bx, by, 0, bx, by, phone ? W * 0.7 : W * 0.4);
    glow.addColorStop(0, 'rgba(120,70,30,.35)'); glow.addColorStop(1, 'rgba(15,12,10,0)'); ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    // burner: a small brass bowl with an ember
    ctx.fillStyle = '#2a1f16'; ctx.beginPath(); ctx.ellipse(bx, by + 8, 34, 9, 0, 0, 6.283); ctx.fill();
    const em = ctx.createRadialGradient(bx, by, 0, bx, by, 18); em.addColorStop(0, 'rgba(255,170,90,.95)'); em.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = em; ctx.beginPath(); ctx.arc(bx, by, 18 + Math.sin(T * 3) * 2, 0, 6.283); ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    // a thin continuous wisp from the ember
    for (let k = 0; k < 40; k++) {
      const u = k / 40, yy = by - u * (by - oy) * 0.9;
      const xx = bx + Math.sin(u * 7 - T * 1.6) * (6 + u * 40) + Math.sin(u * 13 + T) * 4;
      ctx.globalAlpha = 0.12 * (1 - u); ctx.drawImage(sprite, xx - 10 - u * 16, yy - 10 - u * 16, 20 + u * 32, 20 + u * 32);
    }
    for (const q of P) {
      const k = ease((t - q.d - 0.6) / 3.4); // rise → gather
      const out = ease((t - 9.5 - q.d * 0.6) / 3.2); // drift away
      // path: from the ember, curling up, into the letter
      const sxp = bx + Math.sin(q.ph + t * 1.3) * 30 * (1 - k), syp = by - 30;
      let x = sxp + (q.tx - sxp) * k + Math.sin(q.ph + t * 2 + k * 6) * 26 * k * (1 - k) * 4;
      let y = syp + (q.ty - syp) * k - Math.sin(k * 3.14) * 40;
      // breathing while held, then lifting and swirling apart
      x += Math.sin(T * 0.9 + q.ph + q.ty * 0.05) * 2.6 + out * (Math.sin(q.ph * 3 + T) * 60 + (q.tx - bx) * 0.25);
      y += Math.cos(T * 0.7 + q.ph + q.tx * 0.03) * 2.2 - (k > 0.99 ? (Math.sin(T * 0.5 + q.tx * 0.02) * 2) : 0) - out * (80 + q.s * 8);
      const a = (t < q.d + 0.6 ? 0 : Math.min(1, (t - q.d - 0.6) * 1.5)) * (1 - out) * (0.55 + 0.45 * k);
      if (a <= 0.01) continue;
      const s = q.s * (1.8 - k * 0.8 + out * 2.2);
      ctx.globalAlpha = a * 0.5; ctx.drawImage(sprite, x - s / 2, y - s / 2, s, s);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  };
};

/* ---------------- 3. inside the perfume ---------------- */
const drawAmber = ({ ctx, W, H, logo }: { ctx: CanvasRenderingContext2D; W: number; H: number; logo: HTMLImageElement }) => {
  const phone = W < 761;
  const lw = phone ? W * 0.78 : Math.min(W * 0.44, 640), lh = lw * 330 / 1200;
  const lx = phone ? (W - lw) / 2 : W * 0.07, ly = phone ? H * 0.12 : (H - lh) / 2;
  // the logo, tinted deep amber-gold, sliced in rows to bend like seen through liquid
  const tint = document.createElement('canvas'); tint.width = Math.round(lw); tint.height = Math.round(lh);
  const tx = tint.getContext('2d')!; tx.drawImage(logo, 0, 0, tint.width, tint.height); tx.globalCompositeOperation = 'source-in';
  const tg = tx.createLinearGradient(0, 0, 0, tint.height); tg.addColorStop(0, '#fff1c9'); tg.addColorStop(0.5, '#ffd98a'); tg.addColorStop(1, '#f2b85a'); tx.fillStyle = tg; tx.fillRect(0, 0, tint.width, tint.height);
  const B = Array.from({ length: phone ? 26 : 46 }, (_, i) => ({ x: rnd(i) * W, r: 1.5 + rnd(i * 5) ** 3 * (phone ? 9 : 14), v: 18 + rnd(i * 9) * 50, ph: rnd(i * 2) * 6.283, o: rnd(i * 11) }));
  return (t: number, p: { x: number; y: number; on: boolean }) => {
    // the liquid: deep amber with slow moving light
    const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#7a3a0c'); bg.addColorStop(0.5, '#b2620f'); bg.addColorStop(1, '#5a2a08');
    ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    const lxp = p.on ? p.x : W * (0.55 + 0.25 * Math.sin(t * 0.2)), lyp = p.on ? p.y : H * (0.35 + 0.15 * Math.sin(t * 0.27));
    for (let k = 0; k < 4; k++) {
      const x = lxp + Math.sin(t * 0.3 + k * 2) * W * 0.12, y = lyp + Math.cos(t * 0.25 + k * 1.7) * H * 0.12, r = Math.max(W, H) * (0.22 + k * 0.08);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,${190 - k * 20},${90 - k * 15},${0.32 - k * 0.06})`); g.addColorStop(1, 'rgba(255,150,40,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    // caustic light ribbons
    ctx.lineWidth = phone ? 18 : 30;
    for (let k = 0; k < 6; k++) {
      ctx.beginPath();
      for (let x = -40; x <= W + 40; x += 24) { const y = H * (0.1 + k * 0.16) + Math.sin(x * 0.006 + t * 0.6 + k) * 40 + Math.sin(x * 0.017 - t * 0.9 + k * 2) * 16; if (x === -40) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      ctx.strokeStyle = `rgba(255,214,140,${0.035 + 0.02 * Math.sin(t + k)})`; ctx.stroke();
    }
    // the logo, bent by the liquid
    ctx.globalCompositeOperation = 'source-over';
    const rows = 40, rh = tint.height / rows;
    ctx.globalAlpha = 0.92;
    for (let i = 0; i < rows; i++) { const off = Math.sin(i * 0.35 + t * 1.6) * 3 + Math.sin(i * 0.11 - t) * 2; ctx.drawImage(tint, 0, i * rh, tint.width, rh + 1, lx + off, ly + i * (lh / rows), lw, lh / rows + 1); }
    ctx.globalAlpha = 1;
    // bubbles rising
    for (const b of B) {
      const y = H + 30 - ((t * b.v + b.o * H * 1.4) % (H + 60));
      const x = b.x + Math.sin(t * 1.2 + b.ph + y * 0.01) * (6 + b.r);
      ctx.strokeStyle = 'rgba(255,236,196,.55)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, b.r, 0, 6.283); ctx.stroke();
      ctx.fillStyle = 'rgba(255,228,170,.12)'; ctx.fill();
      ctx.fillStyle = 'rgba(255,250,235,.8)'; ctx.beginPath(); ctx.arc(x - b.r * 0.35, y - b.r * 0.35, Math.max(0.6, b.r * 0.22), 0, 6.283); ctx.fill();
    }
    // glass edge vignette
    const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
    v.addColorStop(0, 'rgba(40,16,2,0)'); v.addColorStop(1, 'rgba(40,16,2,.55)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  };
};

const DRAW = { print: drawPrint, smoke: drawSmoke, amber: drawAmber };

export function HeroIdeas({ lang, look, text }: { lang: Lang; look: IdeaLook; text: Omit<Txt, 'title'> }) {
  const ref = useCanvas(DRAW[look] as Parameters<typeof useCanvas>[0]);
  const [a, b] = TEXT[look][lang === 'ar' ? 'ar' : lang === 'fr' ? 'fr' : 'en'];
  return (
    <section className={`hi hi-${look}`}>
      <canvas ref={ref} className="hi-cv" role="img" aria-label="ARZEN Parfums" />
      <div className="container hi-copy">
        <span className="hi-kick">{text.kick}</span>
        <h1><span className="hi-a">{a}</span><span className="hi-b">{b}</span></h1>
        <div className="hi-ctas">
          <Link href="/shop" className="hp-btn hi-btn">{text.cta}<span aria-hidden>←</span></Link>
          <Link href="/match" className="hp-link hi-link">{text.link}</Link>
        </div>
      </div>
    </section>
  );
}
