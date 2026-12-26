'use client';
import Link from '@/components/LLink';
import { useEffect, useRef, useState } from 'react';
import type { Lang } from '@/lib/i18n';
import { withLang } from '@/lib/seo';

/**
 * ADR-101 — six more hero ideas, built from the owner-viewed mockups (?hero=door|dunes|magazine|word|stars|seal),
 * plus a small switcher to move between every preview (HeroSwitcher).
 */
export type SixLook = 'door' | 'dunes' | 'magazine' | 'word' | 'stars' | 'seal';
type Txt = { kick: string; cta: string; link: string };

const COPY: Record<SixLook, { ar: [string, string]; fr: [string, string]; en: [string, string] }> = {
  door: { ar: ['دوز من الباب…', 'ودخل لعالم الريحة'], fr: ['Passez la porte…', 'entrez dans le parfum'], en: ['Step through…', 'into the world of scent'] },
  dunes: { ar: ['', 'من رمال الخليج لعندك'], fr: ['', 'Des sables du Golfe jusqu’à vous'], en: ['', 'From the Gulf sands to you'] },
  magazine: { ar: ['العدد الأول', 'عطرك بصمتك'], fr: ['Numéro 01', 'Votre parfum, votre empreinte'], en: ['Issue 01', 'Your perfume, your signature'] },
  word: { ar: ['عطرك…', 'بصمتك'], fr: ['Votre parfum…', 'votre empreinte'], en: ['Your perfume…', 'your signature'] },
  stars: { ar: ['', 'كتبناها فالنجوم'], fr: ['', 'Écrit dans les étoiles'], en: ['', 'Written in the stars'] },
  seal: { ar: ['عندك رسالة…', 'فيها ريحتك'], fr: ['Un message pour vous…', 'il porte votre parfum'], en: ['A letter for you…', 'it carries your scent'] },
};
const rnd = (s: number) => { const x = Math.sin(s * 127.1) * 43758.5453; return x - Math.floor(x); };

function Ctas({ text, cta }: { text: Txt; cta?: string }) {
  return (
    <div className="hx-ctas">
      <Link href="/shop" className="hp-btn hx-btn">{cta || text.cta}<span aria-hidden>←</span></Link>
      <Link href="/match" className="hp-link hx-link">{text.link}</Link>
    </div>
  );
}

/** dunes seen from above; the wind ripples; ARZEN pressed into the sand */
function Dunes() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return; const x = c.getContext('2d'); if (!x) return;
    const im = new Image(); im.src = '/brand/arzen-logo.png';
    let raf = 0; const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches; const t0 = performance.now();
    let base: HTMLCanvasElement | null = null; let W = 0, H = 0, lx = 0, ly = 0, lw = 0, lh = 0;
    const build = () => {
      const dpr = Math.min(2, devicePixelRatio || 1); W = c.clientWidth; H = c.clientHeight; if (!W || !H) return;
      c.width = W * dpr; c.height = H * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0);
      const phone = W < 761; lw = phone ? W * 0.9 : Math.min(W * 0.58, 860); lh = lw * 214 / 1200; lx = phone ? (W - lw) / 2 : W * 0.05; ly = phone ? H * 0.12 : H * 0.16;
      base = document.createElement('canvas'); base.width = W * dpr; base.height = H * dpr;
      const b = base.getContext('2d')!; b.setTransform(dpr, 0, 0, dpr, 0, 0);
      const g = b.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#e8c992'); g.addColorStop(0.5, '#d4a868'); g.addColorStop(1, '#b8874a'); b.fillStyle = g; b.fillRect(0, 0, W, H);
      for (let k = 0; k < 5; k++) { b.beginPath(); const y0 = H * (0.12 + k * 0.21); b.moveTo(0, y0); for (let X = 0; X <= W; X += 20) b.lineTo(X, y0 + Math.sin(X * 0.004 + k) * 60 + Math.sin(X * 0.011 + k * 2) * 14); b.lineTo(W, H); b.lineTo(0, H); b.closePath(); const gg = b.createLinearGradient(0, y0 - 40, 0, y0 + 120); gg.addColorStop(0, 'rgba(120,70,25,0)'); gg.addColorStop(0.25, 'rgba(120,70,25,.26)'); gg.addColorStop(1, 'rgba(120,70,25,0)'); b.fillStyle = gg; b.fill(); }
    };
    const pressed = (dst: CanvasRenderingContext2D, t: number) => {
      const m = document.createElement('canvas'); m.width = W; m.height = H; const mx = m.getContext('2d')!;
      const lay = (col: string, dx: number, dy: number, blur: number) => { mx.clearRect(0, 0, W, H); mx.filter = `blur(${blur}px)`; mx.drawImage(im, 0, 0, 1200, 214, lx + dx, ly + dy, lw, lh); mx.filter = 'none'; mx.globalCompositeOperation = 'source-in'; mx.fillStyle = col; mx.fillRect(0, 0, W, H); mx.globalCompositeOperation = 'source-over'; dst.drawImage(m, 0, 0, W, H); };
      lay('rgba(255,240,205,.85)', 3, 4, 2); lay('rgba(90,52,18,.75)', -3, -3, 2); lay('#c39255', 0, 0, 0.6);
      mx.clearRect(0, 0, W, H); for (let y = ly - 10; y < ly + lh + 10; y += 6) { mx.beginPath(); for (let X = lx; X <= lx + lw; X += 6) { const yy = y + Math.sin(X * 0.02 + y * 0.1 + t * 0.4) * 3; if (X > lx) mx.lineTo(X, yy); else mx.moveTo(X, yy); } mx.strokeStyle = 'rgba(255,230,190,.35)'; mx.lineWidth = 1; mx.stroke(); }
      mx.globalCompositeOperation = 'destination-in'; mx.drawImage(im, 0, 0, 1200, 214, lx, ly, lw, lh); mx.globalCompositeOperation = 'source-over'; dst.drawImage(m, 0, 0, W, H);
    };
    let word: HTMLCanvasElement | null = null;
    const frame = (now: number) => {
      const t = reduce ? 0 : (now - t0) / 1000;
      if (!base) return; x.drawImage(base, 0, 0, W, H);
      // ripples drift with the wind
      x.lineWidth = 1.2;
      for (let y = -40; y < H + 40; y += 9) { x.beginPath(); for (let X = 0; X <= W; X += 10) { const yy = y + Math.sin(X * 0.006 + y * 0.02 + t * 0.25) * 18 + Math.sin(X * 0.021 + y * 0.05 - t * 0.4) * 4; if (X) x.lineTo(X, yy); else x.moveTo(X, yy); } x.strokeStyle = 'rgba(255,236,196,.33)'; x.stroke(); x.translate(0, 2.2); x.strokeStyle = 'rgba(110,66,24,.2)'; x.stroke(); x.translate(0, -2.2); }
      if (!word) { word = document.createElement('canvas'); word.width = W; word.height = H; pressed(word.getContext('2d')!, 0); }
      x.drawImage(word, 0, 0, W, H);
      if (!reduce) raf = requestAnimationFrame(frame);
    };
    const go = () => { build(); word = null; cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); };
    im.onload = go; if (im.complete) go();
    const ro = new ResizeObserver(() => { if (im.complete) go(); }); ro.observe(c);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);
  return <canvas ref={ref} className="hx-cv" aria-hidden />;
}

/** a constellation: gold stars joined one by one into ARZEN, the sky twinkles */
function Stars() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return; const x = c.getContext('2d'); if (!x) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches; const t0 = performance.now(); let raf = 0;
    const L: Record<string, [number, number][][]> = { A: [[[0, 1], [0.5, 0], [1, 1]], [[0.28, 0.62], [0.72, 0.62]]], R: [[[0, 1], [0, 0], [0.7, 0], [0.85, 0.22], [0.7, 0.45], [0, 0.45]], [[0.45, 0.45], [0.9, 1]]], Z: [[[0.05, 0], [0.95, 0], [0.05, 1], [0.95, 1]]], E: [[[0.9, 0], [0, 0], [0, 1], [0.9, 1]], [[0, 0.5], [0.7, 0.5]]], N: [[[0, 1], [0, 0], [1, 1], [1, 0]]] };
    let W = 0, H = 0;
    const build = () => { const dpr = Math.min(2, devicePixelRatio || 1); W = c.clientWidth; H = c.clientHeight; c.width = W * dpr; c.height = H * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0); };
    const frame = (now: number) => {
      const t = reduce ? 99 : (now - t0) / 1000; const phone = W < 761;
      x.clearRect(0, 0, W, H);
      const n = phone ? 260 : 700;
      for (let i = 0; i < n; i++) { const a = rnd(i) * 0.8 * (0.6 + 0.4 * Math.sin(t * (0.5 + rnd(i + 9) * 2) + i)); x.fillStyle = `rgba(230,235,255,${a})`; x.beginPath(); x.arc(rnd(i + 1) * W, rnd(i + 2) * H, rnd(i + 3) * 1.3, 0, 6.283); x.fill(); }
      const lw = phone ? W * 0.15 : Math.min(W * 0.1, 160), gap = lw * 0.22, lh = lw * 1.4;
      const total = 5 * lw + 4 * gap; const ox = phone ? (W - total) / 2 : W * 0.06, oy = phone ? H * 0.08 : H * 0.14;
      let seg = 0; const SPEED = 6; // segments per second
      'ARZEN'.split('').forEach((ch, k) => { const bx = ox + k * (lw + gap);
        for (const path of L[ch]) {
          for (let i = 1; i < path.length; i++) { const p = Math.min(1, Math.max(0, t * SPEED - seg)); seg++; if (p <= 0) continue;
            const [u0, v0] = path[i - 1], [u1, v1] = path[i]; const X0 = bx + u0 * lw, Y0 = oy + v0 * lh, X1 = bx + u1 * lw, Y1 = oy + v1 * lh;
            x.beginPath(); x.moveTo(X0, Y0); x.lineTo(X0 + (X1 - X0) * p, Y0 + (Y1 - Y0) * p); x.strokeStyle = 'rgba(217,184,113,.6)'; x.lineWidth = 1.3; x.stroke(); }
          for (const [u, v] of path) { const X = bx + u * lw, Y = oy + v * lh, tw = 0.8 + 0.2 * Math.sin(t * 2 + X);
            const g = x.createRadialGradient(X, Y, 0, X, Y, 22 * tw); g.addColorStop(0, 'rgba(255,236,190,.9)'); g.addColorStop(0.25, 'rgba(230,196,120,.35)'); g.addColorStop(1, 'rgba(230,196,120,0)'); x.fillStyle = g; x.beginPath(); x.arc(X, Y, 22 * tw, 0, 6.283); x.fill();
            x.fillStyle = '#fff6dd'; x.beginPath(); x.arc(X, Y, phone ? 2.2 : 3.2, 0, 6.283); x.fill(); }
        } });
      if (!reduce) raf = requestAnimationFrame(frame);
    };
    build(); raf = requestAnimationFrame(frame);
    const ro = new ResizeObserver(build); ro.observe(c);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);
  return <canvas ref={ref} className="hx-cv" aria-hidden />;
}

export function HeroSix({ lang, look, text }: { lang: Lang; look: SixLook; text: Txt }) {
  const [a, b] = COPY[look][lang === 'ar' ? 'ar' : lang === 'fr' ? 'fr' : 'en'];
  const [open, setOpen] = useState(false);
  const h1 = <h1>{a && <span className="hx-a">{a}</span>}<span className="hx-b">{b}</span></h1>;
  const copy = (cta?: string) => <div className="hx-copy"><span className="hx-kick">{text.kick}</span>{h1}<Ctas text={text} cta={cta} /></div>;
  if (look === 'door') return (
    <section className="hsx hx-door"><div className="hx-light" aria-hidden /><div className="hx-A" role="img" aria-label="ARZEN" /><div className="hx-floor" aria-hidden /><div className="container hx-wrap">{copy()}</div></section>
  );
  if (look === 'dunes') return <section className="hsx hx-dunes"><Dunes /><div className="container hx-wrap">{copy()}</div></section>;
  if (look === 'stars') return <section className="hsx hx-stars"><Stars /><div className="container hx-wrap">{copy()}</div></section>;
  if (look === 'word') return (
    <section className="hsx hx-word"><div className="hx-big" aria-hidden>{b}</div><div className="container hx-wrap">{copy()}</div></section>
  );
  if (look === 'seal') return (
    <section className={`hsx hx-seal${open ? ' is-open' : ''}`}>
      <div className="hx-env" aria-hidden><i className="hx-fl hx-fl-l" /><i className="hx-fl hx-fl-r" /><i className="hx-fl hx-fl-b" /><i className="hx-fl hx-fl-t" /></div>
      <button type="button" className="hx-sealbtn" aria-label={lang === 'ar' ? 'حل الرسالة' : 'Open'} onClick={() => { setOpen(true); setTimeout(() => { location.href = withLang('/shop', lang); }, 900); }}>
        <i className="hx-wax" /><i className="hx-ring" /><i className="hx-stamp" />
      </button>
      <div className="container hx-wrap">{copy(lang === 'ar' ? 'حل الرسالة' : lang === 'fr' ? 'Ouvrir la lettre' : 'Open the letter')}</div>
    </section>
  );
  // magazine
  return (
    <section className="hsx hx-mag">
      <div className="hx-mast" role="img" aria-label="ARZEN" />
      <div className="hx-issue">N° 01 · HIVER 2026</div>
      <div className="hx-img" aria-hidden />
      <div className="hx-left"><span className="hx-kick">{a}</span><h1><span className="hx-b">{b}</span></h1><Ctas text={text} /></div>
      <div className="hx-lines">
        <p><b>{lang === 'ar' ? 'تبغ جامايكا' : 'Jamaican Tobacco'}</b>{lang === 'ar' ? 'من إبراق: خشب ودخان دافي' : 'by Ibraq'}</p>
        <p><b>{lang === 'ar' ? '6 ديور خليجية' : '6 Gulf houses'}</b>{lang === 'ar' ? 'إبراق، عساف، لافيرن، ريف، قصة، دخون الإماراتية' : 'Ibraq, Assaf, Laverne, Reef, Qissa, Dkhoon'}</p>
        <p><b>{lang === 'ar' ? 'جرب قبل ما تشري' : 'Try before you buy'}</b>{lang === 'ar' ? 'التقسيمات: كمية صغيرة باش تعرف واش هو عطرك' : 'Decants: a small size to be sure'}</p>
      </div>
    </section>
  );
}

const ALL: { v: string; ar: string; fr: string }[] = [
  { v: 'now', ar: 'الحالية', fr: 'Actuelle' }, { v: 'print', ar: 'البصمة', fr: 'Empreinte' }, { v: 'smoke', ar: 'البخور', fr: 'Encens' }, { v: 'amber', ar: 'العنبر', fr: 'Ambre' },
  { v: 'door', ar: 'الباب', fr: 'Porte' }, { v: 'dunes', ar: 'الكثبان', fr: 'Dunes' }, { v: 'magazine', ar: 'المجلة', fr: 'Magazine' }, { v: 'word', ar: 'الكلمة الكبيرة', fr: 'Grand mot' },
  { v: 'stars', ar: 'النجوم', fr: 'Étoiles' }, { v: 'seal', ar: 'الختم', fr: 'Sceau' },
];
/** preview-only bar to move between every hero idea */
export function HeroSwitcher({ lang, current }: { lang: Lang; current: string }) {
  return (
    <nav className="hx-switch" aria-label="Hero previews">
      <span className="hx-switch-t">{lang === 'ar' ? 'جرب الأفكار:' : 'Idées :'}</span>
      {ALL.map((o, i) => <Link key={o.v} href={`/?hero=${o.v}`} className={o.v === current ? 'on' : ''}><i>{i === 0 ? '•' : i}</i>{lang === 'ar' ? o.ar : o.fr}</Link>)}
    </nav>
  );
}
