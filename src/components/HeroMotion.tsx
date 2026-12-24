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
type Shot = { img: string; bg: string; name: string; brand?: string; tone?: Record<Lang, string> };

const IMG = (s: string) => `/hero-motion/${s}.webp`;
const FILM: Shot[] = [{ img: 'jamaican-tobacco', bg: '#0a0503', name: 'Jamaican Tobacco' }];
/** Spray sets (ADR-104): the owner picks one in the store editor. Only perfumes in the catalogue, each from its largest
 *  original photo (1254 px, never enlarged); phones get an 860 px copy. `light` sets sit on pale palace photos. */
export const SPRAY_SETS = {
  amber: { ar: 'كهرمان التبغ', fr: 'Ambre de tabac', en: 'Tobacco amber', light: false, shots: [
    { img: 'jamaican-tobacco', bg: '#0b0503', brand: 'Ibraq', name: 'Jamaican Tobacco' },
    { img: 'mexican-tobacco', bg: '#0d0302', brand: 'Ibraq', name: 'Mexican Tobacco' },
    { img: 'cuban-tobacco', bg: '#120603', brand: 'Ibraq', name: 'Cuban Tobacco' }] },
  jewels: { ar: 'جواهر', fr: 'Joyaux', en: 'Jewels', light: false, shots: [
    { img: 'emerald-soul-diamond', bg: '#030a06', brand: 'Ibraq', name: 'Emerald Soul Diamond' },
    { img: 'sapphire-leather', bg: '#02060d', brand: 'Ibraq', name: 'Sapphire Leather' },
    { img: 'balas-rose', bg: '#0e0204', brand: 'Ibraq', name: 'Balas Rose' },
    { img: 'purple-heart-diamond', bg: '#0d0408', brand: 'Ibraq', name: 'Purple Heart Diamond' }] },
  night: { ar: 'ليل البحر', fr: 'Nuit marine', en: 'Sea night', light: false, shots: [
    { img: 'spanish-tobacco', bg: '#020714', brand: 'Ibraq', name: 'Spanish Tobacco' },
    { img: 'brazilian-tobacco', bg: '#010b0e', brand: 'Ibraq', name: 'Brazilian Tobacco' },
    { img: 'manta-lthr', bg: '#020a12', brand: 'Ibraq', name: 'Manta LTHR' },
    { img: 'black-diamond-incense', bg: '#05080c', brand: 'Ibraq', name: 'Black Diamond Incense' }] },
  dukhni: { ar: 'قصر دخون', fr: 'Palais Dukhni', en: 'Dukhni palace', light: true, shots: [
    { img: 'dukhni-zomorod', bg: '#efe2d1', brand: 'Dukhni', name: 'Zomorod' },
    { img: 'dukhni-private', bg: '#f0e1d2', brand: 'Dukhni', name: 'Private 2 December' },
    { img: 'dukhni-kahilan', bg: '#efdfcd', brand: 'Dukhni', name: 'Kahilan' },
    { img: 'dukhni-couture', bg: '#f0e3d4', brand: 'Dukhni', name: 'Couture' },
    { img: 'dukhni-queen', bg: '#efe4d3', brand: 'Dukhni', name: 'Queen' }] },
  osma: { ar: 'نور أوسما', fr: 'Lumière Osma', en: 'Osma light', light: true, shots: [
    { img: 'osma-amalfi', bg: '#f0e6dc', brand: 'Osma', name: 'Amalfi' },
    { img: 'osma-rosa', bg: '#f2e4d8', brand: 'Osma', name: 'Rosa' },
    { img: 'osma-baby-pink', bg: '#f3e5d9', brand: 'Osma', name: 'Baby Pink' },
    { img: 'osma-paudree', bg: '#f2e6db', brand: 'Osma', name: 'Paudree F' },
    { img: 'osma-musk-flower', bg: '#f2e6da', brand: 'Osma', name: 'Musk Flower' }] },
} as const;
export type SpraySet = keyof typeof SPRAY_SETS;
const SRCSET = (s: string) => `/hero-motion/${s}-m.webp 860w, /hero-motion/${s}.webp 1254w`;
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

export function HeroMotion({ lang, look, set = 'amber' }: { lang: Lang; look: MotionLook; set?: SpraySet }) {
  const root = useRef<HTMLElement>(null);
  const rtl = lang === 'ar';
  const c = (COPY[look] as any)[lang] ?? (COPY[look] as any).fr;
  const kit = SPRAY_SETS[set] ?? SPRAY_SETS.amber, light = look === 'spray' && kit.light;
  const shots: readonly Shot[] = look === 'spray' ? kit.shots : look === 'worlds' ? WORLDS : FILM;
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
    let W = 0, H = 0, PH = false, T0 = 0;
    // the see-through header sits over the top of the hero: pictures are framed in the part below it
    const measure = () => { const r = el.getBoundingClientRect(); W = r.width; H = r.height; PH = W < 700; el.classList.toggle('hmo-ph', PH); T0 = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hdr-h')) || 0; if (!document.documentElement.classList.contains('hdr-over-motion')) T0 = 0; };
    measure();
    // image of height s×H (desktop) or s×W (phone), focus (fx,fy) placed at screen fraction (px,py); LTR mirrors px
    const place = (im: HTMLElement, s: number, fx: number, fy: number, px: number, py: number) => {
      const HH = H - T0, sz = s * (PH ? W : HH); if (!rtl && !PH) px = 1 - px;
      im.style.width = im.style.height = sz + 'px';
      im.style.transform = `translate3d(${px * W - fx * sz}px,${T0 + py * HH - fy * sz}px,0)`;
    };

    // ---- mist (spray) — an atomiser burst: ~0.3 s of very fine droplets leave the nozzle fast, air drag slows them
    // within a second, the plume widens, drifts and thins unevenly. Two layers: sharp glinting droplets at screen
    // resolution, and a soft haze on a quarter-resolution canvas blurred by the GPU. Nothing is drawn once it has gone.
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const ND = 1500, NH = 80, DR = new Float32Array(ND * 10), HZ = new Float32Array(NH * 6);
    for (let i = 0; i < DR.length; i++) DR[i] = rnd();
    for (let i = 0; i < HZ.length; i++) HZ[i] = rnd();
    const dot = (rgb: string, a: number) => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d')!, r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      r.addColorStop(0, `rgba(${rgb},${a})`); r.addColorStop(.3, `rgba(${rgb},${a * .45})`); r.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = r; g.fillRect(0, 0, 32, 32); return c; };
    const glint = dot(light ? '255,255,255' : '255,246,228', 1), puff = dot(light ? '255,255,255' : '255,240,220', 1), shade = dot('120,92,64', 1);
    const cvH = cv, cvD = q<HTMLCanvasElement>('.hmo-drops');
    const hx = cvH?.getContext('2d'), dx = cvD?.getContext('2d');
    const LQ = 4; let drawn = false;
    const mist = (u: number) => {
      if (!hx || !dx) return;
      const dpr = PH ? 1 : Math.min(devicePixelRatio || 1, 1.5);
      const hw = Math.ceil(W / LQ), hh = Math.ceil(H / LQ), dw = Math.ceil(W * dpr), dh = Math.ceil(H * dpr);
      if (cvH.width !== hw || cvH.height !== hh) { cvH.width = hw; cvH.height = hh; }
      if (cvD.width !== dw || cvD.height !== dh) { cvD.width = dw; cvD.height = dh; }
      if (u > 4.6) { if (drawn) { hx.setTransform(1, 0, 0, 1, 0, 0); hx.clearRect(0, 0, hw, hh); dx.setTransform(1, 0, 0, 1, 0, 0); dx.clearRect(0, 0, dw, dh); drawn = false; } return; }
      drawn = true;
      hx.setTransform(1, 0, 0, 1, 0, 0); hx.clearRect(0, 0, hw, hh); dx.setTransform(1, 0, 0, 1, 0, 0); dx.clearRect(0, 0, dw, dh);
      const dir = rtl || PH ? 1 : -1, reach = PH ? W * 1.05 : W * 0.62;
      const nx = PH ? -W * 0.04 : rtl ? -W * 0.02 : W * 1.02, ny = T0 + (H - T0) * (PH ? 0.16 : 0.34), base = PH ? 0.22 : 0.06;
      // haze
      hx.setTransform(1 / LQ, 0, 0, 1 / LQ, 0, 0); hx.globalCompositeOperation = light ? 'source-over' : 'lighter';
      for (let j = 0, nh = PH ? 45 : NH; j < nh; j++) {
        const o = j * 6, te = 0.06 + HZ[o] * 0.45, age = u - te; if (age <= 0) continue;
        const life = 2.2 + HZ[o + 1] * 1.8; if (age > life) continue; const lf = age / life;
        const D = (0.2 + 0.7 * Math.pow(HZ[o + 2], 0.7)) * reach, k = 1.5 + HZ[o + 3] * 1.4, ang = base + (HZ[o + 4] - .5) * 0.34;
        const d = D * (1 - Math.exp(-k * age)), sw = Math.sin(age * 0.9 + HZ[o + 5] * 6.3);
        const x = nx + dir * Math.cos(ang) * d + sw * 26 * age, y = ny + Math.sin(ang) * d - age * (10 + HZ[o + 5] * 14) + Math.cos(age * 0.7 + HZ[o] * 6) * 12 * age;
        const r = (10 + (PH ? 60 : 105) * Math.pow(age, 0.6) * (0.5 + HZ[o + 1] * 0.8)) * (0.35 + 0.65 * Math.min(1, d / (reach * 0.25)));
        const env = Math.min(1, age / 0.18) * Math.pow(1 - lf, 1.7) * (0.65 + 0.35 * Math.sin(age * 2.1 + HZ[o + 2] * 9));
        hx.globalAlpha = env * (light ? 0.34 : 0.075) * Math.min(1, 0.35 + d / (reach * 0.3));
        hx.drawImage(puff, x - r, y - r, r * 2, r * 2);
        if (light) { hx.globalAlpha = env * 0.035; hx.drawImage(shade, x - r * 0.8, y - r * 0.6, r * 1.6, r * 1.6); }
      }
      // droplets
      dx.setTransform(dpr, 0, 0, dpr, 0, 0); dx.globalCompositeOperation = light ? 'source-over' : 'lighter';
      dx.strokeStyle = light ? 'rgba(255,255,255,1)' : 'rgba(255,244,224,1)'; dx.lineCap = 'round';
      const n = PH ? 420 : ND;
      for (let i = 0; i < n; i++) {
        const o = i * 10, te = 0.3 * Math.pow(DR[o], 0.75), age = u - te; if (age <= 0) continue;
        const life = 0.9 + DR[o + 1] * 2.0; if (age > life) continue; const lf = age / life;
        const g = (DR[o + 2] + DR[o + 3] + DR[o + 4] - 1.5) / 1.5; // bell-shaped spread: dense core, thin edges
        const ang = base + g * 0.42, D = (0.16 + 0.78 * Math.pow(DR[o + 5], 0.85)) * reach, k = 2.4 + DR[o + 6] * 3.2;
        const ek = Math.exp(-k * age), d = D * (1 - ek), v = D * k * ek;
        const tb = Math.min(1, age * 1.2) * age;
        const x = nx + dir * Math.cos(ang) * d + Math.sin(age * (1.3 + DR[o + 7]) + DR[o + 8] * 6.3) * 22 * tb;
        const y = ny + Math.sin(ang) * d + Math.cos(age * (1.1 + DR[o + 8]) + DR[o + 7] * 6.3) * 16 * tb + (DR[o + 9] - 0.62) * 34 * age * age;
        const sz = (0.5 + 1.5 * DR[o + 9] * DR[o + 9]) * (PH ? 0.85 : 1);
        const tw = 0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(age * (7 + DR[o + 7] * 16) + DR[o + 3] * 6.3), 3);
        const a = Math.min(1, age * 25) * Math.pow(1 - lf, 1.3) * tw * (light ? 0.75 : 0.8);
        if (a < 0.02) continue;
        dx.globalAlpha = a;
        if (v > 420) { // still flying fast: a short streak, as the eye sees it
          const L = Math.min(16, v * 0.008), cx = dir * Math.cos(ang), cy = Math.sin(ang);
          dx.globalAlpha = a * 0.45; dx.lineWidth = Math.max(0.5, sz * 0.6); dx.beginPath(); dx.moveTo(x - cx * L, y - cy * L); dx.lineTo(x, y); dx.stroke();
        } else dx.drawImage(glint, x - sz * 2.2, y - sz * 2.2, sz * 4.4, sz * 4.4);
      }
      hx.globalAlpha = dx.globalAlpha = 1; hx.globalCompositeOperation = dx.globalCompositeOperation = 'source-over';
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
      const S = shots, n = S.length, CY = look === 'spray' ? 6 : 4;
      R = (t) => {
        const tt = ((t % (CY * n)) + CY * n) % (CY * n), i = Math.floor(tt / CY), u = tt - i * CY, nx = (i + 1) % n;
        const px = PH ? .5 : .3, py = PH ? .3 : .5, s0 = PH ? 1 : 1.12;
        if (look === 'spray') {
          // the next bottle appears inside the mist: a soft wipe that follows the plume, no blur, no jump
          const pv = (i - 1 + n) % n, w = ease((u - 0.3) / 2.1), front = -10 + w * 160;
          el.style.setProperty('--hmo-bg', mix(S[pv].bg, S[i].bg, w));
          const set = (im: HTMLElement, k: string, v: string) => { if ((im as any)['_' + k] !== v) { (im as any)['_' + k] = v; k === 'wp' ? im.style.setProperty('--wp', v) : ((im.style as any)[k] = v); } };
          imgs.forEach((im, j) => {
            if (j === i) { place(im, s0 * (1.035 - 0.035 * ease((u - 0.3) / 3.2)), .49, .5, px, py); set(im, 'opacity', '1'); set(im, 'zIndex', '2'); set(im, 'wp', w >= 1 ? '300%' : front.toFixed(0) + '%'); }
            else if (j === pv && w < 1) { place(im, s0, .49, .5, px, py); set(im, 'opacity', '1'); set(im, 'zIndex', '1'); set(im, 'wp', '300%'); }
            else set(im, 'opacity', '0');
          });
          mist(u);
          const sh = w < .55 ? S[pv] : S[i];
          tag.textContent = `${sh.brand} · ${sh.name}`; tag.style.opacity = String(w < .55 ? 1 - ease(w / .4) : ease((w - .55) / .4));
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
      if (reduce) { const base = R; R = (t) => base(Math.floor(t / CY) * CY + (look === 'spray' ? 5 : 1)); }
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
    const CY = look === 'spray' ? 6 : 4;
    const jump = (idx: number) => { const target = idx * CY; t0 = performance.now() - target * 1000; held = target; R(target); if (reduce) R(target); };
    const onTap = (ev: Event) => { if (look !== 'spray' || (ev.target as HTMLElement).closest('a,button')) return; const cur = Math.floor((now() % (CY * shots.length)) / CY); jump((cur + 1) % shots.length); };
    el.addEventListener('click', onTap);
    dots.forEach((d, j) => d.addEventListener('click', () => jump(j)));
    Promise.all(imgs.map((im) => (im.complete ? Promise.resolve() : im.decode().catch(() => {})))).then(() => { el.classList.add('hmo-on'); t0 = performance.now(); reduce ? R(0) : resume(); });
    R(0);
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); document.removeEventListener('visibilitychange', vis); el.removeEventListener('click', onTap); };
  }, [look, lang, rtl, shots, light]);

  const bg = shots[0].bg;
  // the bar, header and menu go see-through over the moving hero until the visitor scrolls (owner, ADR-104)
  useEffect(() => {
    const html = document.documentElement, hdr = document.querySelector<HTMLElement>('.m-header');
    if (!hdr) return;
    const size = () => html.style.setProperty('--hdr-h', `${hdr.offsetHeight}px`);
    const scroll = () => hdr.classList.toggle('hdr-solid', window.scrollY > 40);
    html.classList.add('hdr-over-motion'); html.classList.toggle('hdr-over-light', light); size(); scroll();
    const ro = new ResizeObserver(size); ro.observe(hdr);
    window.addEventListener('scroll', scroll, { passive: true });
    return () => { html.classList.remove('hdr-over-motion', 'hdr-over-light'); html.style.removeProperty('--hdr-h'); hdr.classList.remove('hdr-solid'); ro.disconnect(); window.removeEventListener('scroll', scroll); };
  }, [light]);
  return (
    <section ref={root} className={`hmo hmo-${look}${rtl ? '' : ' hmo-ltr'}${light ? ' hmo-light' : ''}`} style={{ ['--hmo-bg' as any]: bg }} aria-label={c.title.join(' ')}>
      <div className="hmo-stage" aria-hidden>
        {look === 'film'
          ? [0, 1].map((k) => <img key={k} className="hmo-L" src={IMG(shots[0].img)} alt="" fetchPriority={k === 0 ? 'high' : 'auto'} decoding="async" />)
          : shots.map((s, k) => <img key={s.img} className="hmo-L" src={IMG(s.img)} srcSet={look === 'spray' ? SRCSET(s.img) : undefined} sizes={look === 'spray' ? '(max-width: 700px) 92vw, 115vh' : undefined} alt="" fetchPriority={k === 0 ? 'high' : 'low'} decoding="async" />)}
      </div>
      {look === 'spray' && <><canvas className="hmo-mist" aria-hidden /><canvas className="hmo-drops" aria-hidden /></>}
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
