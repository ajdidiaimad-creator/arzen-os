'use client';
/**
 * ADR-102: three moving home heroes built from the house's official Ibraq campaign photos (no stock, no people).
 *  - film:   a 12 s looping advert, close shots gliding over the gold cap, the glass and the light, then the whole bottle.
 *  - spray:  a fine mist crosses the screen and the next bottle emerges from it; a tap sprays again.
 *  - worlds: bottles follow one another and the whole scene changes colour with each.
 * The owner picks one (or the classic hero) in the store editor. Everything is driven by one clock (rAF) writing
 * transforms/opacity straight to the DOM, so React never re-renders per frame. Paused off-screen and in hidden tabs;
 * prefers-reduced-motion shows a still composition.
 */
import { useEffect, useRef } from 'react';
import Link from 'next/link';
import type { Lang } from '@/lib/i18n';

export type MotionLook = 'film' | 'spray' | 'worlds';
type Shot = { img: string; bg: string; name: string; tone?: Record<Lang, string> };

const IMG = (s: string) => `/hero-motion/${s}.webp`;
const FILM: Shot[] = [{ img: 'jamaican-tobacco', bg: '#0a0503', name: 'Jamaican Tobacco' }];
const SPRAY: Shot[] = [
  { img: 'jamaican-tobacco', bg: '#0b0503', name: 'Jamaican Tobacco' },
  { img: 'emerald-soul-diamond', bg: '#030a06', name: 'Emerald Soul Diamond' },
  { img: 'sapphire-leather', bg: '#02060d', name: 'Sapphire Leather' },
];
const WORLDS: Shot[] = [
  { img: 'jamaican-tobacco', bg: '#140703', name: 'Jamaican Tobacco', tone: { ar: 'كهرمانٌ دافئ', fr: 'Ambre chaud', en: 'Warm amber' } },
  { img: 'spanish-tobacco', bg: '#020714', name: 'Spanish Tobacco', tone: { ar: 'أزرقُ الليل', fr: 'Bleu nuit', en: 'Midnight blue' } },
  { img: 'emerald-soul-diamond', bg: '#03100a', name: 'Emerald Soul Diamond', tone: { ar: 'زمرّدٌ هادئ', fr: 'Émeraude calme', en: 'Calm emerald' } },
];
const COPY = {
  film: {
    ar: { words: ['ذهب.', 'زجاج.', 'ضوء.'], title: ['ذهب، زجاج، ضوء…', 'ثم أنت'], sub: 'ستّ دور عطور خليجية أصلية، في دار واحدة.', cta: 'ادخل الدار' },
    fr: { words: ['Or.', 'Verre.', 'Lumière.'], title: ['Or, verre, lumière…', 'puis vous'], sub: 'Six maisons de parfums du Golfe, authentiques, réunies en une seule.', cta: 'Entrer dans la maison' },
    en: { words: ['Gold.', 'Glass.', 'Light.'], title: ['Gold, glass, light…', 'then you'], sub: 'Six authentic Gulf perfume houses, under one roof.', cta: 'Enter the house' },
  },
  spray: {
    ar: { title: ['رشّةٌ واحدة…', 'ويتغيّر الحضور'], sub: 'المس الصورة… لرشّةٍ أخرى', cta: 'اكتشف العطور' },
    fr: { title: ['Une seule brume…', 'et la présence change'], sub: 'Touchez l’image pour une autre brume', cta: 'Découvrir les parfums' },
    en: { title: ['One spray…', 'and presence changes'], sub: 'Tap the picture for another spray', cta: 'Discover the perfumes' },
  },
  worlds: {
    ar: { title: ['لكلّ حضورٍ', 'عطرُه'], sub: '', cta: 'ادخل الدار' },
    fr: { title: ['À chaque présence', 'son parfum'], sub: '', cta: 'Entrer dans la maison' },
    en: { title: ['Every presence', 'has its scent'], sub: '', cta: 'Enter the house' },
  },
} as const;

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const hex = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',')})`; };

export function HeroMotion({ lang, look }: { lang: Lang; look: MotionLook }) {
  const root = useRef<HTMLElement>(null);
  const rtl = lang === 'ar';
  const c = (COPY[look] as any)[lang] ?? (COPY[look] as any).fr;
  const shots = look === 'spray' ? SPRAY : look === 'worlds' ? WORLDS : FILM;
  const shop = lang === 'ar' ? '/shop' : `/${lang}/shop`;

  useEffect(() => {
    const el = root.current!;
    const q = <T extends Element>(s: string) => el.querySelector(s) as T;
    const imgs = [...el.querySelectorAll<HTMLImageElement>('.hmo-L')];
    const cv = q<HTMLCanvasElement>('.hmo-mist');
    const words = [...el.querySelectorAll<HTMLElement>('.hmo-word')];
    const fin = q<HTMLElement>('.hmo-fin');
    const tag = q<HTMLElement>('.hmo-tag'), tone = q<HTMLElement>('.hmo-tone');
    const dots = [...el.querySelectorAll<HTMLElement>('.hmo-dots button')];
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let W = 0, H = 0, PH = false;
    const measure = () => { const r = el.getBoundingClientRect(); W = r.width; H = r.height; PH = W < 700; el.classList.toggle('hmo-ph', PH); };
    measure();
    // image of height s×H (desktop) or s×W (phone), focus (fx,fy) placed at screen fraction (px,py); LTR mirrors px
    const place = (im: HTMLElement, s: number, fx: number, fy: number, px: number, py: number) => {
      const sz = s * (PH ? W : H); if (!rtl && !PH) px = 1 - px;
      im.style.width = im.style.height = sz + 'px';
      im.style.transform = `translate3d(${px * W - fx * sz}px,${py * H - fy * sz}px,0)`;
    };

    // ---- mist (spray): particles on a quarter-resolution canvas, softened by a CSS blur on the GPU ----
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const N = 1300, P: number[][] = []; for (let i = 0; i < N; i++) P.push([rnd(), rnd(), rnd(), rnd(), rnd(), rnd()]);
    const sprite = document.createElement('canvas'); sprite.width = sprite.height = 64;
    { const g = sprite.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,244,226,.9)'); r.addColorStop(.35, 'rgba(255,238,214,.35)'); r.addColorStop(1, 'rgba(255,236,210,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }
    const ctx = cv?.getContext('2d');
    const LQ = 4;
    const mist = (u: number) => {
      if (!ctx) return;
      const w = Math.ceil(W / LQ), h = Math.ceil(H / LQ);
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h);
      if (u > 4.2) return;
      ctx.setTransform(1 / LQ, 0, 0, 1 / LQ, 0, 0); ctx.globalCompositeOperation = 'lighter';
      const n = PH ? 650 : N, dir = rtl || PH ? 1 : -1;
      const nzx = PH ? W * 0.06 : rtl ? W * 0.03 : W * 0.97, nzy = PH ? H * 0.14 : H * 0.32;
      for (let k = 0; k < n; k++) {
        const [a, b, cc, d, e, f] = P[k]; const age = u - a * 0.9; if (age < 0) continue;
        const fine = f < 0.55; // fine droplets travel fast and die early; the rest is the soft haze that lingers
        const life = fine ? 0.9 + cc * 0.8 : 1.8 + cc * 1.2; if (age > life) continue; const lf = age / life;
        const reach = (PH ? W * 1.15 : W * 0.85) * (fine ? 0.7 + b * 0.6 : 0.4 + b * 0.5);
        const ang = (d - 0.5) * (fine ? 0.32 : 0.6) + (PH ? 0.7 : 0.1);
        const dist = reach * (1 - Math.exp(-age * (fine ? 2.4 : 1.1)));
        const x = nzx + dir * Math.cos(ang) * dist + Math.sin(age * 1.4 + e * 6) * 14;
        const y = nzy + Math.sin(ang) * dist + Math.cos(age * 1.2 + a * 6) * 10 - age * 9 + (fine ? age * age * 22 : 0);
        const r = fine ? (2.5 + 7 * lf) * (0.6 + e * 0.8) * (PH ? 0.8 : 1) : (18 + (PH ? 30 : 52) * Math.pow(lf, 0.8)) * (0.5 + e * 0.8);
        ctx.globalAlpha = Math.pow(1 - lf, fine ? 1.2 : 2.2) * Math.min(1, age * 6) * (fine ? 0.5 : PH ? 0.07 : 0.09);
        ctx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    };

    let R: (t: number) => void = () => {};
    if (look === 'film') {
      const [A, B] = imgs;
      // [s0, s1, fx0, fy0, fx1, fy1, px, py] per 3 s shot: cap, glass, light, whole bottle
      const D = () => (PH ? [[3.0, 3.3, .5, .17, .5, .22, .5, .3], [2.6, 2.8, .44, .55, .55, .58, .5, .3], [2.4, 2.6, .5, .8, .5, .76, .5, .3], [1.0, .94, .49, .5, .49, .5, .5, .3]]
        : [[2.6, 2.9, .5, .16, .5, .22, .4, .5], [2.4, 2.6, .4, .56, .56, .6, .4, .5], [2.3, 2.5, .5, .82, .5, .78, .4, .5], [1.16, 1.08, .49, .5, .49, .5, .3, .5]]);
      const T = 3, X = 0.7;
      R = (t) => {
        t %= 12; const i = Math.floor(t / T), lt = t - i * T, u = lt / T, d = D();
        const shot = (im: HTMLElement, j: number, uu: number, op: number) => { const s = d[j]; place(im, lerp(s[0], s[1], uu), lerp(s[2], s[4], uu), lerp(s[3], s[5], uu), s[6], s[7]); im.style.opacity = String(op); };
        shot(A, i, u, i === 0 && lt < X ? ease(lt / X) : i === 3 && lt > T - X ? 1 - ease((lt - (T - X)) / X) : 1);
        if (lt < X && i > 0) shot(B, i - 1, 1 + lt / T, 1 - ease(lt / X)); else B.style.opacity = '0';
        words.forEach((w, j) => {
          const o = j === i ? ease((lt - .35) / .8) * (1 - ease((lt - 2.35) / .5)) : 0;
          w.style.opacity = String(o); w.style.filter = `blur(${(1 - ease((lt - .35) / .8)) * 8 * (j === i ? 1 : 0)}px)`;
          w.style.transform = `translateY(calc(-50% + ${(1 - ease((lt - .35) / .9)) * 14}px))`;
        });
        fin.style.opacity = String(i === 3 ? ease((lt - .4) / 1) * (1 - ease((lt - 2.4) / .6)) : 0);
        fin.style.marginTop = `${(1 - ease((lt - .4) / 1.1)) * 16}px`;
        fin.style.visibility = i === 3 ? 'visible' : 'hidden';
      };
      if (reduce) R = () => { place(A, PH ? 1 : 1.12, .49, .5, PH ? .5 : .3, PH ? .3 : .5); A.style.opacity = '1'; B.style.opacity = '0'; words.forEach((w) => (w.style.opacity = '0')); fin.style.opacity = '1'; fin.style.visibility = 'visible'; };
    } else {
      const S = shots, n = S.length, CY = look === 'spray' ? 5 : 4;
      R = (t) => {
        const tt = ((t % (CY * n)) + CY * n) % (CY * n), i = Math.floor(tt / CY), u = tt - i * CY, nx = (i + 1) % n;
        const px = PH ? .5 : .3, py = PH ? .3 : .5, s0 = PH ? 1 : 1.12;
        if (look === 'spray') {
          el.style.setProperty('--hmo-bg', S[i].bg);
          imgs.forEach((im, j) => {
            let op = 0, bl = 0, sc = s0; const pv = (i - 1 + n) % n;
            if (j === i) { const e = ease((u - .55) / 1.7); op = e; bl = (1 - e) * 18; sc = s0 * (1.07 - .07 * e) + (u / CY) * .03; }
            else if (j === pv && u < .9) { op = 1 - ease(u / .9); bl = ease(u / .9) * 10; sc = s0 * 1.1; }
            place(im, sc, .49, .5, px, py); im.style.opacity = String(op); im.style.filter = bl > .2 ? `blur(${bl.toFixed(1)}px)` : 'none';
          });
          mist(u);
          tag.textContent = 'Ibraq · ' + S[i].name; tag.style.opacity = String(ease((u - 1.2) / .8));
        } else {
          const tr = 1.3, k = Math.min(1, Math.max(0, (u - (CY - tr)) / tr)), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
          el.style.setProperty('--hmo-bg', mix(S[i].bg, S[nx].bg, e));
          const dx = PH ? .45 : .24;
          imgs.forEach((im, j) => {
            if (j === i) { place(im, s0 * (1 + (u / CY) * .025), .49, .5, px - e * dx, py); im.style.opacity = String(1 - ease(e / .75)); }
            else if (j === nx && k > 0) { place(im, s0, .49, .5, px + (1 - e) * dx, py); im.style.opacity = String(ease((e - .2) / .8)); }
            else im.style.opacity = '0';
          });
          const ti = e < .5 ? i : nx, to = e < .5 ? 1 - ease(e * 2.2) : ease((e - .5) * 2.2);
          tone.textContent = S[ti].tone?.[lang] ?? ''; tag.textContent = 'Ibraq · ' + S[ti].name; tone.style.opacity = tag.style.opacity = String(to);
        }
        dots.forEach((d, j) => d.classList.toggle('on', j === i));
      };
      if (reduce) { const base = R; R = (t) => base(Math.floor(t / CY) * CY + (look === 'spray' ? 3.2 : 1)); }
    }

    // ---- clock: runs only while visible; a tap (spray) or a dot jumps to the start of a cycle ----
    let raf = 0, visible = true, t0 = performance.now(), held = 0;
    const now = () => (performance.now() - t0) / 1000;
    const frame = () => { R(now()); raf = visible && !reduce ? requestAnimationFrame(frame) : 0; };
    const resume = () => { if (!raf && visible && !document.hidden) { t0 = performance.now() - held * 1000; raf = requestAnimationFrame(frame); } };
    const pause = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; held = now(); } };
    const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; visible ? resume() : pause(); });
    io.observe(el);
    const vis = () => (document.hidden ? pause() : resume());
    document.addEventListener('visibilitychange', vis);
    const ro = new ResizeObserver(() => { measure(); R(reduce ? held : now()); });
    ro.observe(el);
    const CY = look === 'spray' ? 5 : 4;
    const jump = (idx: number) => { const target = idx * CY; t0 = performance.now() - target * 1000; held = target; R(target); if (reduce) R(target); };
    const onTap = (ev: Event) => { if (look !== 'spray' || (ev.target as HTMLElement).closest('a,button')) return; const cur = Math.floor((now() % (CY * shots.length)) / CY); jump((cur + 1) % shots.length); };
    el.addEventListener('click', onTap);
    dots.forEach((d, j) => d.addEventListener('click', () => jump(j)));
    Promise.all(imgs.map((im) => (im.complete ? Promise.resolve() : im.decode().catch(() => {})))).then(() => { el.classList.add('hmo-on'); t0 = performance.now(); reduce ? R(0) : resume(); });
    R(0);
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); document.removeEventListener('visibilitychange', vis); el.removeEventListener('click', onTap); };
  }, [look, lang, rtl, shots]);

  const bg = shots[0].bg;
  return (
    <section ref={root} className={`hmo hmo-${look}${rtl ? '' : ' hmo-ltr'}`} style={{ ['--hmo-bg' as any]: bg }} aria-label={c.title.join(' ')}>
      <div className="hmo-stage" aria-hidden>
        {look === 'film'
          ? [0, 1].map((k) => <img key={k} className="hmo-L" src={IMG(shots[0].img)} alt="" fetchPriority={k === 0 ? 'high' : 'auto'} decoding="async" />)
          : shots.map((s, k) => <img key={s.img} className="hmo-L" src={IMG(s.img)} alt="" fetchPriority={k === 0 ? 'high' : 'low'} decoding="async" />)}
      </div>
      {look === 'spray' && <canvas className="hmo-mist" aria-hidden />}
      <div className="hmo-fade" aria-hidden /><div className="hmo-vig" aria-hidden />
      <div className="hmo-copy">
        {look === 'film' && <div className="hmo-words" aria-hidden>{c.words.map((w: string) => <div key={w} className="hmo-word">{w}</div>)}</div>}
        <div className={look === 'film' ? 'hmo-fin' : 'hmo-body'}>
          <div className="hmo-lat">Arzen · Maison de parfums</div>
          <div className="hmo-ln" />
          <h1 className="hmo-h">{c.title.map((x: string) => <span key={x}>{x}</span>)}</h1>
          {look === 'film' && <p className="hmo-p">{c.sub}</p>}
          {look === 'worlds' && <p className="hmo-p hmo-tone" />}
          {look !== 'film' && <div className="hmo-tag" />}
          {look === 'spray' && <p className="hmo-hint">{c.sub}</p>}
          <Link className="hmo-btn" href={shop}>{c.cta} <i aria-hidden>{rtl ? '←' : '→'}</i></Link>
          {look !== 'film' && <div className="hmo-dots">{shots.map((s, j) => <button key={s.img} type="button" aria-label={s.name} className={j === 0 ? 'on' : ''} />)}</div>}
        </div>
      </div>
    </section>
  );
}
