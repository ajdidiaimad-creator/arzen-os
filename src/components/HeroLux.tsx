'use client';
import Link from '@/components/LLink';
import { useEffect, useRef, useState } from 'react';
import type { Lang } from '@/lib/i18n';
import { HeroMonument } from '@/components/HeroMonument';
import { HeroIdeas } from '@/components/HeroIdeas';
import { HeroSix } from '@/components/HeroSix';

/**
 * The owner's reference layout (white, big two-line headline, changing scent word, one button and a link),
 * without perfumes, in black and gold. The ARZEN logo is formed by a spray of fine gold mist that condenses into
 * gold, then evaporates and sprays again (owner's pick, ADR-046).
 */
const NOTES_AR = ['عود', 'مسك', 'عنبر', 'ورد', 'فانيلا', 'زعفران'];
const NOTES_FR = ['oud', 'musc', 'ambre', 'rose', 'vanille', 'safran'];
const NOTES_EN = ['oud', 'musk', 'amber', 'rose', 'vanilla', 'saffron'];
const LOGO = '/brand/arzen-logo.png';

/** Spray mist: particles leave a nozzle on the side, fly in a cone and settle into the logo's pixels. */
/** strong: for use over a picture: deeper bronze-gold, a soft shadow for edge, a short spray and the logo held fully formed most of the time. */
function Mist({ strong = false }: { strong?: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = cv.current; if (!c) return;
    const ctx = c.getContext('2d'); if (!ctx) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0, alive = true, visible = true;
    type P = { tx: number; ty: number; sx: number; sy: number; cx: number; cy: number; d: number; s: number; g: number; vx: number; vy: number };
    let ps: P[] = [], W = 0, H = 0, t0 = 0, solid: HTMLCanvasElement | null = null;
    const img = new Image(); img.src = LOGO;
    const build = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = c.clientWidth; H = c.clientHeight; if (!W || !H) return;
      c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const o = document.createElement('canvas'); o.width = Math.round(W); o.height = Math.round(H);
      const ox = o.getContext('2d')!; const r = Math.min(W / img.width, H / img.height);
      const lw = img.width * r, lh = img.height * r; ox.drawImage(img, (W - lw) / 2, (H - lh) / 2, lw, lh);
      const data = ox.getImageData(0, 0, o.width, o.height).data;
      // the condensed logo: gold gradient clipped to the logo, faded in once the mist has settled
      solid = document.createElement('canvas'); solid.width = c.width; solid.height = c.height;
      const sx = solid.getContext('2d')!; sx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const gr = sx.createLinearGradient(0, 0, W, H * .6);
      (strong ? [['0', '#4E3718'], ['.3', '#80602C'], ['.5', '#B8914F'], ['.68', '#80602C'], ['1', '#4A3416']] : [['0', '#7E5E32'], ['.3', '#B8914F'], ['.5', '#EAD7A6'], ['.68', '#B8914F'], ['1', '#7A5A2E']]).forEach(([o2, col]) => gr.addColorStop(+o2, col));
      sx.fillStyle = gr; sx.fillRect(0, 0, W, H); sx.globalCompositeOperation = 'destination-in'; sx.drawImage(img, (W - lw) / 2, (H - lh) / 2, lw, lh);
      const step = W < 500 ? 1.7 : 2; ps = [];
      const nx = -W * 0.04, ny = H * 0.62; // nozzle, just outside the left edge
      for (let y = 0; y < o.height; y += step) for (let x = 0; x < o.width; x += step) {
        const a = data[(Math.round(y) * o.width + Math.round(x)) * 4 + 3];
        if (a > 140) {
          const u = Math.random();
          const jx = x + (Math.random() - .5) * step * 1.4, jy = y + (Math.random() - .5) * step * 1.4;
          ps.push({ tx: jx, ty: jy, sx: nx, sy: ny, cx: nx + (x - nx) * 0.45 + (Math.random() - .5) * W * .12, cy: ny + (y - ny) * 0.45 - H * (0.15 + Math.random() * .35),
            d: (x / W) * 0.9 + Math.random() * 0.35, s: 0.6 + u * u * 1.4, g: Math.floor(Math.random() * 4), vx: (Math.random() - .3) * .5, vy: -(0.2 + Math.random() * .6) });
        }
      }
      t0 = performance.now();
    };
    const golds = strong ? ['#5E4420', '#7A5A2E', '#946F36', '#B08A4A'] : ['#8A6A3C', '#B8914F', '#D9BC84', '#EAD7A6'];
    // timeline (s): spray starts, solid logo fades in, holds, evaporates; cycle length
    const TL = strong ? { cyc: 14, fly: 0.9, dS: 0.45, in0: 1.2, in1: 2.0, hold: 12.4, out: 0.8 } : { cyc: 11, fly: 1.5, dS: 1, in0: 3.2, in1: 4.6, hold: 8.4, out: 0.9 };
    const ease = (x: number) => 1 - Math.pow(1 - x, 3);
    const draw = (now: number) => {
      if (!alive) return;
      const T = reduce ? 99 : (now - t0) / 1000, cyc = TL.cyc, t = T % cyc;
      ctx.clearRect(0, 0, W, H);
      const sa = reduce ? 1 : t < TL.in0 ? 0 : t < TL.in1 ? (t - TL.in0) / (TL.in1 - TL.in0) : t < TL.hold ? 1 : Math.max(0, 1 - (t - TL.hold) / TL.out);
      if (solid && sa > 0) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = strong ? sa : sa * .92; ctx.drawImage(solid, 0, 0); ctx.restore(); }
      for (const p of ps) {
        let x: number, y: number, a: number;
        const k = (t - p.d * TL.dS) / TL.fly; // flight
        if (reduce) { x = p.tx; y = p.ty; a = 1; }
        else if (k <= 0) continue;
        else if (k < 1) { const e = ease(k), m = 1 - e; x = m * m * p.sx + 2 * m * e * p.cx + e * e * p.tx; y = m * m * p.sy + 2 * m * e * p.cy + e * e * p.ty; a = Math.min(1, k * 2.2); }
        else if (strong && t >= TL.in1 && t < TL.hold) continue; // the solid logo covers the settled mist
        else if (t < TL.hold) { x = p.tx + Math.sin(T * 1.3 + p.tx * .05) * .25; y = p.ty; a = 0.88 + 0.12 * Math.sin(T * 3 + p.tx); }
        else { const e = (t - TL.hold) / (TL.cyc - TL.hold); x = p.tx + p.vx * e * 60; y = p.ty + p.vy * e * 70 - e * e * 20; a = Math.max(0, 1 - e * 1.15); }
        ctx.globalAlpha = a; ctx.fillStyle = golds[p.g]; ctx.beginPath(); ctx.arc(x, y, p.s * .75, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (!reduce && visible) raf = requestAnimationFrame(draw);
    };
    img.onload = () => { build(); raf = requestAnimationFrame(draw); };
    const ro = new ResizeObserver(() => { if (img.complete) build(); }); ro.observe(c);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !reduce) { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); } });
    io.observe(c);
    return () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
  }, []);
  return <canvas ref={cv} className="hp-cv" />;
}

/** The owner's own pictures (cream palace, our bottles), shown one after another behind the logo and copy. */
const SLIDES_DEFAULT = ['/brand/hero-s1.jpg', '/brand/hero-s2.jpg', '/brand/hero-s3.jpg', '/brand/hero-s4.jpg', '/brand/hero-s5.jpg'];
/** Text the owner set in the back office (empty = the default wording). Title: two lines separated by a line break. */
export type HeroText = { kick?: string; title?: string; cta?: string; link?: string };

function Slides({ list }: { list: string[] }) {
  const SLIDES = list.length ? list : SLIDES_DEFAULT;
  const [i, setI] = useState(0);
  const [prev, setPrev] = useState(-1); // the picture underneath while the next one is revealed over it (never two half-transparent pictures)
  const [seen, setSeen] = useState(1); // pictures load one step ahead, not all at once
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => { if (!document.hidden) setI((x) => { setPrev(x); return (x + 1) % SLIDES.length; }); }, 6500);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { setSeen((n) => Math.max(n, Math.min(SLIDES.length, i + 2))); }, [i]);
  return (
    <div className="hp-slides" aria-hidden="true">
      {SLIDES.map((src, k) => <div key={src} className={`hp-slide${k === i ? ' on' : k === prev ? ' prev' : ''}`} style={k < seen ? { backgroundImage: `url(${src})` } : undefined} />)}
    </div>
  );
}

/** Hero lettering previews (ADR-098). carve: logo and headline engraved in the palace stone, gold inside, a slow light passing;
 *  callig: the headline as one gold calligraphy piece written right to left, the logo small above;
 *  thread: a gold thread comes in from the silk and writes ARZEN, then the headline. */
export type HeroLook = 'carve' | 'callig' | 'thread' | 'monument' | 'print' | 'smoke' | 'amber' | 'door' | 'dunes' | 'magazine' | 'word' | 'stars' | 'seal';
const LOOK_TITLE: Record<'carve' | 'callig' | 'thread', [string, string]> = { carve: ['ريحتك', 'كتبقى من بعدك'], callig: ['عطرك', 'بصمتك'], thread: ['قبل ما تهضر،', 'ريحتك هضرات'] };

function CarvedLogo() {
  return <div className="hl-carve-logo" aria-hidden><i className="hl-cl-lo" /><i className="hl-cl-hi" /><i className="hl-cl-gold" /><i className="hl-cl-sun" /></div>;
}
function ThreadLogo() {
  // the thread enters from the silk (left), loops once and runs along the logo; the real logo is revealed in gold behind it
  return (
    <div className="hl-tw" aria-hidden>
      <i className="hl-tw-logo" />
      <svg className="hl-tsvg" viewBox="0 0 1200 330" aria-hidden>
        <defs><linearGradient id="hl-g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#6B4C22" /><stop offset=".5" stopColor="#D9B871" /><stop offset="1" stopColor="#8A6530" /></linearGradient></defs>
        <path className="hl-t-line" d="M-260 420 C -120 390, -60 240, 40 250 C 120 258, 90 330, 30 312 C -10 300, 10 236, 120 236 L 1200 236" pathLength={1} />
      </svg>
    </div>
  );
}

/** ADR-103 refreshed palace: only the three-bottle pictures (stepped pedestals), no second big logo, fine lettering, moving light. */
const TRIOS = ['/brand/hero-s2.jpg', '/brand/hero-s3.jpg', '/brand/hero-s5.jpg'];
export function HeroLux({ lang, bg, slides = [], text = {}, look, refined = false }: { lang: Lang; bg?: 'gallery'; slides?: string[]; text?: HeroText; look?: HeroLook; refined?: boolean }) {
  const ar = lang === 'ar';
  const notes = ar ? NOTES_AR : lang === 'en' ? NOTES_EN : NOTES_FR;
  const [w, setW] = useState(0);
  // with a background, it runs from the very top: the bar, header and menu go see-through over it until the visitor scrolls
  const idea = look === 'print' || look === 'smoke' || look === 'amber';
  const six = look === 'door' || look === 'dunes' || look === 'magazine' || look === 'word' || look === 'stars' || look === 'seal';
  useEffect(() => {
    if (!bg || idea || six) return;
    const html = document.documentElement, hdr = document.querySelector<HTMLElement>('.m-header');
    if (!hdr) return;
    const size = () => html.style.setProperty('--hdr-h', `${hdr.offsetHeight}px`);
    const scroll = () => hdr.classList.toggle('hdr-solid', window.scrollY > 40);
    html.classList.add(`hdr-over-${bg}`); size(); scroll();
    const ro = new ResizeObserver(size); ro.observe(hdr);
    window.addEventListener('scroll', scroll, { passive: true });
    return () => { html.classList.remove(`hdr-over-${bg}`); html.style.removeProperty('--hdr-h'); hdr.classList.remove('hdr-solid'); ro.disconnect(); window.removeEventListener('scroll', scroll); };
  }, [bg, idea, six]);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setW((x) => x + 1), 2800);
    return () => clearInterval(t);
  }, []);

  const tx = {
    kick: text.kick || (ar ? 'دار العطور الخليجية · المغرب' : lang === 'en' ? 'House of Gulf perfumes · Morocco' : 'Maison de parfums du Golfe · Maroc'),
    cta: text.cta || (ar ? 'اكتشف المجموعة' : lang === 'en' ? 'Discover the collection' : 'Découvrir la collection'),
    link: text.link || (ar ? 'لقى عطرك ف60 ثانية' : lang === 'en' ? 'Your perfume in 60 s' : 'Votre parfum en 60 s') };
  if (six) return <HeroSix lang={lang} look={look} text={tx} />;
  if (idea) return <HeroIdeas lang={lang} look={look} text={{
    kick: text.kick || (ar ? 'دار العطور الخليجية · المغرب' : lang === 'en' ? 'House of Gulf perfumes · Morocco' : 'Maison de parfums du Golfe · Maroc'),
    cta: text.cta || (ar ? 'اكتشف المجموعة' : lang === 'en' ? 'Discover the collection' : 'Découvrir la collection'),
    link: text.link || (ar ? 'لقى عطرك ف60 ثانية' : lang === 'en' ? 'Your perfume in 60 s' : 'Votre parfum en 60 s') }} />;
  if (look === 'monument') return <HeroMonument lang={lang} text={{
    kick: text.kick || (ar ? 'دار العطور الخليجية · المغرب' : lang === 'en' ? 'House of Gulf perfumes · Morocco' : 'Maison de parfums du Golfe · Maroc'),
    small: ar ? 'عطرك' : lang === 'en' ? 'Your perfume,' : 'Votre parfum,', big: ar ? 'بصمتك' : lang === 'en' ? 'your signature' : 'votre empreinte',
    cta: text.cta || (ar ? 'اكتشف المجموعة' : lang === 'en' ? 'Discover the collection' : 'Découvrir la collection'),
    link: text.link || (ar ? 'لقى عطرك ف60 ثانية' : lang === 'en' ? 'Your perfume in 60 s' : 'Votre parfum en 60 s') }} />;
  return (
    <section className={`hp${bg === 'gallery' ? ' hp-gal' : ''}${look ? ` hl hl-${look}` : ''}${refined ? ' hp-ref' : ''}`}>
      {bg === 'gallery' && <Slides list={refined ? TRIOS : slides} />}
      {refined && <div className="hp-light" aria-hidden><i /><i /></div>}
      <div className="container hp-grid">
        <div className="hp-copy">
          {bg === 'gallery' && !refined && <div className="hp-art hp-art-top" role="img" aria-label="ARZEN Parfums">{look === 'carve' ? <CarvedLogo /> : look === 'thread' ? <ThreadLogo /> : look === 'callig' ? <CarvedLogo /> : <Mist strong />}</div>}
          <span className="hp-kick">{text.kick ? text.kick : <>{ar ? 'دار العطور الخليجية' : (lang === 'en' ? 'House of Gulf perfumes' : 'Maison de parfums du Golfe')}<i aria-hidden>·</i>{ar ? 'المغرب' : (lang === 'en' ? 'Morocco' : 'Maroc')}</>}</span>
          <h1>{(look === 'carve' || look === 'callig' || look === 'thread') && ar ? <>{LOOK_TITLE[look].map((l, k) => <span key={k} className={`hl-l hl-l${k + 1}`}>{l}</span>)}</> : text.title ? <>{text.title.split('\n').map((l, k, all) => <span key={k}>{l}{k < all.length - 1 && <br />}</span>)}<span className="hp-dot">.</span></> : ar ? <>عطرك<br />بصمتك<span className="hp-dot">.</span></> : lang === 'en' ? <>Your perfume,<br />your signature<span className="hp-dot">.</span></> : <>Votre parfum,<br />votre empreinte<span className="hp-dot">.</span></>}</h1>
          <p className="hp-line">{ar ? 'فيه ريحة' : (lang === 'en' ? 'A hint of' : 'Il sent')} <b key={w}>{notes[w % notes.length]}</b></p>
          <div className="hp-ctas">
            <Link href="/shop" className="hp-btn">{refined ? <span className="hp-btn-t">{text.cta || (ar ? 'اكتشف المجموعة' : (lang === 'en' ? 'Discover the collection' : 'Découvrir la collection'))}</span> : (text.cta || (ar ? 'اكتشف المجموعة' : (lang === 'en' ? 'Discover the collection' : 'Découvrir la collection')))}<span aria-hidden>{ar ? '←' : '→'}</span></Link>
            <Link href="/match" className="hp-link">{text.link || (ar ? 'لقى عطرك ف60 ثانية' : (lang === 'en' ? 'Your perfume in 60 s' : 'Votre parfum en 60 s'))}</Link>
          </div>
          {bg !== 'gallery' && <Link href="/twin" className="hp-twin">{ar ? 'كيعجبك عطر عالمي؟ لقا التوأم ديالو عندنا ←' : (lang === 'en' ? 'Love a designer perfume? Find its twin →' : 'Un parfum de créateur vous plaît ? Trouvez son jumeau →')}</Link>}
        </div>
        {bg !== 'gallery' && <div className="hp-art" role="img" aria-label="ARZEN Parfums">
          <Mist />
        </div>}
      </div>
    </section>
  );
}
