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
type Shot = { img: string; bg: string; name: string; brand?: string; box?: readonly number[]; glow?: string; tone?: Record<Lang, string> };

const IMG = (s: string) => `/hero-motion/${s}.webp`;
const FILM: Shot[] = [{ img: 'jamaican-tobacco', bg: '#0a0503', name: 'Jamaican Tobacco' }];
/** Spray sets (ADR-104): the owner picks one in the store editor. Only perfumes in the catalogue, each from its largest
 *  original photo (1254 px, never enlarged); phones get an 860 px copy. `light` sets sit on pale palace photos. */
export const SPRAY_SETS = {
  amber: { ar: 'كهرمان التبغ', fr: 'Ambre de tabac', en: 'Tobacco amber', light: false, shots: [
    { img: 'jamaican-tobacco', box: [.5,.08,.93], glow: '255,180,110', bg: '#230c04', brand: 'Ibraq', name: 'Jamaican Tobacco' },
    { img: 'mexican-tobacco', box: [.5,.08,.87], glow: '255,150,120', bg: '#160302', brand: 'Ibraq', name: 'Mexican Tobacco' },
    { img: 'cuban-tobacco', box: [.5,.07,.87], glow: '255,175,105', bg: '#130602', brand: 'Ibraq', name: 'Cuban Tobacco' }] },
  jewels: { ar: 'جواهر', fr: 'Joyaux', en: 'Jewels', light: false, shots: [
    { img: 'emerald-soul-diamond', box: [.5,.07,.90], glow: '190,255,215', bg: '#162013', brand: 'Ibraq', name: 'Emerald Soul Diamond' },
    { img: 'sapphire-leather', box: [.5,.08,.89], glow: '255,205,150', bg: '#161a19', brand: 'Ibraq', name: 'Sapphire Leather' },
    { img: 'balas-rose', box: [.5,.08,.90], glow: '255,175,175', bg: '#270606', brand: 'Ibraq', name: 'Balas Rose' },
    { img: 'purple-heart-diamond', box: [.5,.09,.90], glow: '255,190,225', bg: '#3a2023', brand: 'Ibraq', name: 'Purple Heart Diamond' }] },
  night: { ar: 'ليل البحر', fr: 'Nuit marine', en: 'Sea night', light: false, shots: [
    { img: 'spanish-tobacco', box: [.5,.08,.89], glow: '255,205,140', bg: '#07101b', brand: 'Ibraq', name: 'Spanish Tobacco' },
    { img: 'brazilian-tobacco', box: [.5,.08,.91], glow: '160,235,255', bg: '#0b121d', brand: 'Ibraq', name: 'Brazilian Tobacco' },
    { img: 'black-diamond-incense', box: [.5,.08,.90], glow: '205,225,255', bg: '#14191d', brand: 'Ibraq', name: 'Black Diamond Incense' }] },
  dukhni: { ar: 'قصر دخون', fr: 'Palais Dukhni', en: 'Dukhni palace', light: true, shots: [
    { img: 'dukhni-zomorod', box: [.5,.10,.91], glow: '255,240,215', bg: '#d3b28f', brand: 'Dukhni', name: 'Zomorod' },
    { img: 'dukhni-private', box: [.5,.10,.88], glow: '255,238,215', bg: '#dbbfa5', brand: 'Dukhni', name: 'Private 2 December' },
    { img: 'dukhni-kahilan', box: [.5,.10,.90], glow: '255,236,205', bg: '#ddc0a3', brand: 'Dukhni', name: 'Kahilan' },
    { img: 'dukhni-couture', box: [.59,.09,.92], glow: '255,240,220', bg: '#dbc2a7', brand: 'Dukhni', name: 'Couture' },
    { img: 'dukhni-queen', box: [.5,.10,.90], glow: '255,240,218', bg: '#d7bda2', brand: 'Dukhni', name: 'Queen' }] },
  osma: { ar: 'نور أوسما', fr: 'Lumière Osma', en: 'Osma light', light: true, shots: [
    { img: 'osma-amalfi', box: [.5,.14,.86], glow: '255,244,228', bg: '#d4ba9f', brand: 'Osma', name: 'Amalfi' },
    { img: 'osma-rosa', box: [.5,.17,.83], glow: '255,240,230', bg: '#d8bda8', brand: 'Osma', name: 'Rosa' },
    { img: 'osma-baby-pink', box: [.5,.14,.86], glow: '255,240,230', bg: '#dcc0a9', brand: 'Osma', name: 'Baby Pink' },
    { img: 'osma-paudree', box: [.5,.17,.83], glow: '255,244,232', bg: '#d2baa5', brand: 'Osma', name: 'Paudree F' },
    { img: 'osma-musk-flower', box: [.5,.15,.85], glow: '255,242,230', bg: '#d8c0aa', brand: 'Osma', name: 'Musk Flower' }] },
} as const;
export type SpraySet = keyof typeof SPRAY_SETS;
/** Ingredient pieces (ADR-106), cut from each perfume's own official notes photo (the house's picture of its notes),
 *  with the relative size each piece had beside the bottle. Perfumes without a clean notes photo are not listed. */
export const NOTES: Record<string, number[]> = {'jamaican-tobacco': [0.16, 0.26, 0.34, 0.31, 0.25, 0.14], 'mexican-tobacco': [0.19, 0.22, 0.21, 0.38], 'cuban-tobacco': [0.25, 0.23, 0.21, 0.27, 0.14, 0.25], 'emerald-soul-diamond': [0.13, 0.15], 'sapphire-leather': [0.2, 0.21], 'balas-rose': [0.15, 0.14, 0.24], 'spanish-tobacco': [0.41, 0.23, 0.29, 0.21, 0.38], 'brazilian-tobacco': [0.14, 0.34, 0.11, 0.1, 0.28, 0.1], 'dukhni-private': [0.21, 0.23, 0.14, 0.14], 'dukhni-kahilan': [0.18, 0.2, 0.16, 0.17, 0.13], 'osma-amalfi': [0.24, 0.13, 0.25, 0.26]};
export type SprayFx = 'spray' | 'notes' | 'both';

const SRCSET = (s: string) => `/hero-motion/${s}-m.webp 860w, /hero-motion/${s}.webp 1254w`;
const WORLDS: Shot[] = [
  { img: 'jamaican-tobacco', box: [.5,.08,.93], glow: '255,180,110', bg: '#140703', name: 'Jamaican Tobacco', tone: { ar: 'كهرمانٌ دافئ', fr: 'Ambre chaud', en: 'Warm amber' } },
  { img: 'spanish-tobacco', box: [.5,.08,.89], glow: '255,205,140', bg: '#020714', name: 'Spanish Tobacco', tone: { ar: 'أزرقُ الليل', fr: 'Bleu nuit', en: 'Midnight blue' } },
  { img: 'emerald-soul-diamond', box: [.5,.07,.90], glow: '190,255,215', bg: '#03100a', name: 'Emerald Soul Diamond', tone: { ar: 'زمرّدٌ هادئ', fr: 'Émeraude calme', en: 'Calm emerald' } },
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

export function HeroMotion({ lang, look, set = 'amber', fx = 'spray' }: { lang: Lang; look: MotionLook; set?: SpraySet; fx?: SprayFx }) {
  const root = useRef<HTMLElement>(null);
  const rtl = lang === 'ar';
  const c = (COPY[look] as any)[lang] ?? (COPY[look] as any).fr;
  const kit = SPRAY_SETS[set] ?? SPRAY_SETS.amber, light = look === 'spray' && kit.light;
  // with ingredients, only the perfumes whose notes photo gave clean pieces take part
  const withNotes = kit.shots.filter((x) => NOTES[x.img]?.length >= 2);
  const mode: SprayFx = look === 'spray' && fx !== 'spray' && withNotes.length >= 2 ? fx : 'spray';
  const shots: readonly Shot[] = look === 'spray' ? (mode === 'spray' ? kit.shots : withNotes) : look === 'worlds' ? WORLDS : FILM;
  const NOTE = mode !== 'spray', MIST = mode !== 'notes';
  const shop = lang === 'ar' ? '/shop' : `/${lang}/shop`;

  useEffect(() => {
    const el = root.current!;
    const q = <T extends Element>(s: string) => el.querySelector(s) as T;
    const imgs = [...el.querySelectorAll<HTMLImageElement>('.hmo-L')];
    const bots = [...el.querySelectorAll<HTMLImageElement>('.hmo-B')];
    const pcs = shots.map((_, j) => [...el.querySelectorAll<HTMLImageElement>(`.hmo-P[data-s="${j}"]`)]);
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

    // ---- spray framing (ADR-105): every bottle stands on the same base line, at the same height and centre, so one
    // perfume turns into the next without a double outline. The photo's edges dissolve into the scene colour (CSS mask).
    const SB = shots.map((s) => s.box ?? [.5, .08, .9]);
    let BX = 0, BY = 0, BT = 0, BW = 0; // bottle centre x, base y, height, half width (screen px)
    const frameOf = (j: number) => {
      const [c, t, b] = SB[j];
      const base = PH ? H * 0.6 : H * 0.93, top = T0 + (PH ? 14 : H * 0.05);
      const tgt = Math.min(base - top, PH ? W * 0.82 : H * 0.8);
      const hmin = Math.min(...SB.map((x) => x[2] - x[1]));
      const szMax = tgt / hmin, cx = PH ? W / 2 : (rtl ? 1 : -1) * Math.min(W * 0.3, Math.max(W * 0.2, szMax * 0.5)) + (rtl ? 0 : W);
      const sz = tgt / (b - t);
      BX = cx; BY = base; BT = tgt; BW = tgt * 0.17;
      return { sz, x: cx - c * sz, y: base - b * sz };
    };
    const putSq = (im: HTMLElement, j: number, k = 1) => {
      const f = frameOf(j), sz = f.sz * k;
      im.style.width = im.style.height = sz + 'px';
      im.style.transform = `translate3d(${(BX - (BX - f.x) * k).toFixed(1)}px,${(BY - (BY - f.y) * k).toFixed(1)}px,0)`;
    };
    // pale sets on wide screens use a wide picture: the photo plus its own wall and table, carried on out of focus
    const WIDE = light && !PH, OFF = rtl ? 0.6 : 1.9;
    const put = (im: HTMLElement, j: number, k = 1) => {
      const f = frameOf(j), sz = f.sz * k, x = BX - (BX - f.x) * k;
      im.style.width = (WIDE ? sz * 3.5 : sz) + 'px'; im.style.height = sz + 'px';
      im.style.transform = `translate3d(${(WIDE ? x - OFF * sz : x).toFixed(1)}px,${(BY - (BY - f.y) * k).toFixed(1)}px,0)`;
    };

    // ---- mist (spray) — an atomiser burst: ~0.3 s of very fine droplets leave the nozzle fast, air drag slows them,
    // the plume widens, wraps round the bottle and lingers as a light haze. Droplets take the colour of the scene's light;
    // a few close to the eye are large and soft, the far ones small and sharp. Two canvases: droplets at screen resolution,
    // haze at quarter resolution blurred by the GPU. A tap sprays from the finger towards the bottle.
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const ND = 1800, NH = 120, DR = new Float32Array(ND * 11), HZ = new Float32Array(NH * 7);
    for (let i = 0; i < DR.length; i++) DR[i] = rnd();
    for (let i = 0; i < HZ.length; i++) HZ[i] = rnd();
    const dot = (rgb: string, a: number, hard = 0.3) => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d')!, r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      r.addColorStop(0, `rgba(${rgb},${a})`); r.addColorStop(hard, `rgba(${rgb},${a * .5})`); r.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = r; g.fillRect(0, 0, 32, 32); return c; };
    const tint = shots.map((s) => s.glow ?? '255,244,226');
    const sprites = tint.map((t) => ({ glint: dot(t, 1, 0.25), soft: dot(t, 0.7, 0.55), puff: dot(light ? '255,255,255' : t, 1, 0.4) }));
    const shade = dot('110,84,58', 1);
    const cvH = cv, cvD = q<HTMLCanvasElement>('.hmo-drops');
    const hx = cvH?.getContext('2d'), dx = cvD?.getContext('2d');
    const LQ = 4; let drawn = false;
    let tap: null | { x: number; y: number; cyc: number } = null;
    const mist = (u: number, j: number, cyc: number) => {
      if (!hx || !dx) return;
      const dpr = PH ? 1 : Math.min(devicePixelRatio || 1, 1.5);
      const hw = Math.ceil(W / LQ), hh = Math.ceil(H / LQ), dw = Math.ceil(W * dpr), dh = Math.ceil(H * dpr);
      if (cvH.width !== hw || cvH.height !== hh) { cvH.width = hw; cvH.height = hh; }
      if (cvD.width !== dw || cvD.height !== dh) { cvD.width = dw; cvD.height = dh; }
      if (u > 5.9) { if (drawn) { hx.setTransform(1, 0, 0, 1, 0, 0); hx.clearRect(0, 0, hw, hh); dx.setTransform(1, 0, 0, 1, 0, 0); dx.clearRect(0, 0, dw, dh); drawn = false; } return; }
      drawn = true;
      hx.setTransform(1, 0, 0, 1, 0, 0); hx.clearRect(0, 0, hw, hh); dx.setTransform(1, 0, 0, 1, 0, 0); dx.clearRect(0, 0, dw, dh);
      const sp = sprites[j], by = BY - BT * 0.55; // bottle middle
      // nozzle: off-screen beside the bottle, or the finger
      let nx: number, ny: number, base: number, dir = 1;
      if (tap && tap.cyc === cyc) { nx = tap.x; ny = tap.y; const a = Math.atan2(by - ny, BX - nx); dir = Math.cos(a) >= 0 ? 1 : -1; base = Math.atan2(by - ny, Math.abs(BX - nx)); }
      else { dir = rtl || PH ? 1 : -1; nx = PH ? -W * 0.04 : dir > 0 ? -W * 0.02 : W * 1.02; ny = PH ? BY - BT * 0.8 : by - BT * 0.12; base = PH ? 0.28 : 0.05; }
      const reach = Math.max(Math.abs(BX - nx) * 1.9, PH ? W * 0.9 : W * 0.45);
      // haze: grows along the jet, parts round the bottle, rises and lingers
      hx.setTransform(1 / LQ, 0, 0, 1 / LQ, 0, 0); hx.globalCompositeOperation = light ? 'source-over' : 'lighter';
      for (let k = 0, nh = PH ? 60 : NH; k < nh; k++) {
        const o = k * 7, te = 0.04 + HZ[o] * 0.55, age = u - te; if (age <= 0) continue;
        const life = 3.2 + HZ[o + 1] * 2.0; if (age > life || te + life > 5.9 && age > 5.85 - te) continue; const lf = age / life;
        const D = (0.15 + 0.85 * Math.pow(HZ[o + 2], 0.8)) * reach, kk = 1.3 + HZ[o + 3] * 1.3, ang = base + (HZ[o + 4] - .5) * 0.5;
        const d = D * (1 - Math.exp(-kk * age));
        let x = nx + dir * Math.cos(ang) * d + Math.sin(age * 0.8 + HZ[o + 5] * 6.3) * 30 * age;
        let y = ny + Math.sin(ang) * d - age * (8 + HZ[o + 5] * 16) + Math.cos(age * 0.6 + HZ[o] * 6) * 16 * age;
        // the bottle parts the cloud: puffs reaching it slide over or under it and wrap round its sides
        const near = Math.max(0, 1 - Math.abs(x - BX) / (BW * 2.4));
        if (near > 0 && y > BY - BT && y < BY) { const side = HZ[o + 6] < 0.5 ? -1 : 1; y += side * near * BT * 0.32 * Math.min(1, age); x += dir * near * BW * 0.4; }
        const r = (14 + (PH ? 70 : 130) * Math.pow(age, 0.6) * (0.5 + HZ[o + 1] * 0.8)) * (0.35 + 0.65 * Math.min(1, d / (reach * 0.22)));
        const env = Math.min(1, age / 0.16) * Math.pow(1 - lf, 1.5) * (0.6 + 0.4 * Math.sin(age * 1.7 + HZ[o + 2] * 9));
        hx.globalAlpha = env * (light ? 0.26 : 0.085) * Math.min(1, 0.15 + d / (reach * 0.4));
        hx.drawImage(sp.puff, x - r, y - r, r * 2, r * 2);
        if (light) { hx.globalAlpha = env * 0.05; hx.drawImage(shade, x - r * 0.8, y - r * 0.6, r * 1.6, r * 1.6); }
      }
      // light caught by the glass as the mist passes: a soft sheen sweeping across the bottle
      const pass = (u - 0.35) / 1.3;
      if (pass > 0 && pass < 1) {
        const e = Math.sin(pass * Math.PI), sx = BX + dir * (pass - 0.5) * BW * 2.4;
        hx.globalCompositeOperation = 'lighter'; hx.globalAlpha = e * (light ? 0.25 : 0.28);
        hx.drawImage(sp.puff, sx - BW * 0.6, BY - BT * 0.92, BW * 1.2, BT * 0.85);
      }
      // droplets
      dx.setTransform(dpr, 0, 0, dpr, 0, 0); dx.globalCompositeOperation = light ? 'source-over' : 'lighter';
      dx.strokeStyle = `rgb(${tint[j]})`; dx.lineCap = 'round';
      const n = PH ? 520 : ND;
      for (let i = 0; i < n; i++) {
        const o = i * 11, te = 0.32 * Math.pow(DR[o], 0.7), age = u - te; if (age <= 0) continue;
        const life = 1.0 + DR[o + 1] * 2.6; if (age > life) continue; const lf = age / life;
        const g = (DR[o + 2] + DR[o + 3] + DR[o + 4] - 1.5) / 1.5; // bell-shaped spread: dense core, thin edges
        const ang = base + g * 0.46, D = (0.14 + 0.86 * Math.pow(DR[o + 5], 0.8)) * reach, k = 2.2 + DR[o + 6] * 3.4;
        const ek = Math.exp(-k * age), d = D * (1 - ek), v = D * k * ek;
        const tb = Math.min(1, age * 1.2) * age;
        let x = nx + dir * Math.cos(ang) * d + Math.sin(age * (1.3 + DR[o + 7]) + DR[o + 8] * 6.3) * 24 * tb;
        let y = ny + Math.sin(ang) * d + Math.cos(age * (1.1 + DR[o + 8]) + DR[o + 7] * 6.3) * 18 * tb + (DR[o + 9] - 0.6) * 36 * age * age;
        const near = Math.max(0, 1 - Math.abs(x - BX) / (BW * 1.8));
        if (near > 0 && y > BY - BT && y < BY) y += (DR[o + 10] < 0.5 ? -1 : 1) * near * BT * 0.12 * Math.min(1, age * 2);
        const z = DR[o + 10]; // depth: a few large soft droplets close to the eye, the rest far and sharp
        const closeUp = z > 0.93, sz = closeUp ? 3 + 7 * DR[o + 9] : (0.5 + 1.5 * DR[o + 9] * DR[o + 9]) * (PH ? 0.85 : 1);
        const tw = 0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(age * (7 + DR[o + 7] * 16) + DR[o + 3] * 6.3), 3);
        const a = Math.min(1, age * 25) * Math.pow(1 - lf, 1.2) * (closeUp ? 0.22 : tw * (light ? 0.85 : 0.95));
        if (a < 0.02) continue;
        dx.globalAlpha = a;
        if (!closeUp && v > 420) {
          const L = Math.min(18, v * 0.009), cx = dir * Math.cos(ang), cy = Math.sin(ang);
          dx.globalAlpha = a * 0.5; dx.lineWidth = Math.max(0.5, sz * 0.6); dx.beginPath(); dx.moveTo(x - cx * L, y - cy * L); dx.lineTo(x, y); dx.stroke();
        } else if (closeUp) dx.drawImage(sp.soft, x - sz * 2, y - sz * 2, sz * 4, sz * 4);
        else dx.drawImage(sp.glint, x - sz * 2.2, y - sz * 2.2, sz * 4.4, sz * 4.4);
      }
      // where the finger touched: a small soft ring
      if (tap && tap.cyc === cyc && u < 0.7) { const e = u / 0.7; dx.globalAlpha = (1 - e) * 0.6; dx.lineWidth = 1.2; dx.beginPath(); dx.arc(tap.x, tap.y, 8 + e * 40, 0, Math.PI * 2); dx.stroke(); }
      hx.globalAlpha = dx.globalAlpha = 1; hx.globalCompositeOperation = dx.globalCompositeOperation = 'source-over';
    };

    // ---- the scene carried on across the whole hero (dark sets, wide screens): the photo's own wall and floor colours,
    // read from its edge on the text side, continue to the far edge; the floor keeps one line with a sheen of the scene's
    // light, the light itself reaches across, and slow smoke drifts through, calmer behind the words. Nothing is mirrored.
    const cvA = q<HTMLCanvasElement>('.hmo-amb'), ax = cvA?.getContext('2d');
    const hexRgb = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
    const pal = shots.map((s) => { const b = hexRgb(s.bg); return { wall: b, floor: b.map((v) => v * 1.3), ok: false }; });
    const readEdge = (j: number) => {
      const im = imgs[j].tagName === 'IMG' ? imgs[j] : imgs[j].querySelector('img'); if (!im || !im.complete || !im.naturalWidth) return;
      try {
        const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d', { willReadFrequently: true })!;
        g.drawImage(im, 0, 0, 64, 64); const base = SB[j][2], x0 = rtl ? 56 : 2;
        const avg = (y0: number, y1: number) => { const d = g.getImageData(x0, y0, 6, Math.max(1, y1 - y0)).data, m = [0, 0, 0]; for (let k = 0; k < d.length; k += 4) { m[0] += d[k]; m[1] += d[k + 1]; m[2] += d[k + 2]; } return m.map((v) => v / (d.length / 4)); };
        pal[j] = { wall: avg(16, 40).map((v) => v * 0.8), floor: avg(Math.min(62, Math.round(base * 64) + 1), Math.min(64, Math.round(base * 64) + 4)), ok: true };
      } catch { /* keep the scene colour */ }
    };
    const smoke = Array.from({ length: 12 }, () => [rnd(), rnd(), rnd(), rnd()]);
    const lerpC = (a: number[], b: number[], k: number) => a.map((v, n) => Math.round(v + (b[n] - v) * k));
    const ambient = (j: number, pj: number, k: number, t: number) => {
      if (!ax) return;
      const hw = Math.ceil(W / LQ), hh = Math.ceil(H / LQ);
      if (cvA.width !== hw || cvA.height !== hh) { cvA.width = hw; cvA.height = hh; }
      ax.setTransform(1, 0, 0, 1, 0, 0); ax.clearRect(0, 0, hw, hh);
      if (PH || light) return;
      if (!pal[j].ok) readEdge(j); if (!pal[pj].ok) readEdge(pj);
      ax.setTransform(1 / LQ, 0, 0, 1 / LQ, 0, 0);
      const wl = lerpC(pal[pj].wall, pal[j].wall, k), fl = lerpC(pal[pj].floor, pal[j].floor, k);
      const g0 = tint[pj].split(',').map(Number), g1 = tint[j].split(',').map(Number), gl = lerpC(g0, g1, k).join(',');
      const far = rtl ? W : 0, hz = BY - BT * 0.03, c = (a: number[], m: number, al = 1) => `rgba(${a.map((v) => Math.round(v * m)).join(',')},${al})`;
      // wall: the photo's edge colour, deepening towards the far side and the top
      let gr = ax.createLinearGradient(BX, 0, far, 0); gr.addColorStop(0, c(wl, 1)); gr.addColorStop(0.55, c(wl, 0.82)); gr.addColorStop(1, c(wl, 0.6));
      ax.fillStyle = gr; ax.fillRect(0, 0, W, hz);
      gr = ax.createLinearGradient(0, 0, 0, hz); gr.addColorStop(0, c(wl, 0.45, 0.7)); gr.addColorStop(0.45, c(wl, 0.45, 0)); ax.fillStyle = gr; ax.fillRect(0, 0, W, hz);
      // floor: one line across, the photo's floor colour falling into shadow towards the viewer
      gr = ax.createLinearGradient(0, hz, 0, H); gr.addColorStop(0, c(fl, 1)); gr.addColorStop(1, c(fl, 0.55)); ax.fillStyle = gr; ax.fillRect(0, hz, W, H - hz);
      gr = ax.createLinearGradient(BX, 0, far, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.3)'); ax.fillStyle = gr; ax.fillRect(0, hz, W, H - hz);
      ax.globalCompositeOperation = 'lighter';
      // the scene's light reaching across, and its sheen along the floor line and reflection on the floor
      const lx = BX + (far - BX) * 0.35, ly = BY - BT * 0.55;
      let rg = ax.createRadialGradient(lx, ly, 0, lx, ly, W * 0.55); rg.addColorStop(0, `rgba(${gl},0.09)`); rg.addColorStop(1, `rgba(${gl},0)`); ax.fillStyle = rg; ax.fillRect(0, 0, W, H);
      gr = ax.createLinearGradient(BX, 0, far, 0); gr.addColorStop(0, `rgba(${gl},0.3)`); gr.addColorStop(0.6, `rgba(${gl},0.1)`); gr.addColorStop(1, `rgba(${gl},0)`);
      ax.fillStyle = gr; ax.fillRect(0, hz - 2, W, 4);
      ax.save(); ax.translate(lx, hz + (H - hz) * 0.35); ax.scale(1, 0.12); rg = ax.createRadialGradient(0, 0, 0, 0, 0, W * 0.35); rg.addColorStop(0, `rgba(${gl},0.12)`); rg.addColorStop(1, `rgba(${gl},0)`); ax.fillStyle = rg; ax.fillRect(-W, -W, W * 2, W * 2); ax.restore();
      // slow smoke in the scene's light, thinner behind the words
      const pf = sprites[j].puff;
      smoke.forEach(([a, b, r, v]) => {
        const span = W * 1.3, x = ((a * span + t * (10 + v * 14) * (rtl ? 1 : -1)) % span + span) % span - W * 0.15;
        const y = T0 + (H - T0) * (0.15 + b * 0.55) + Math.sin(t * 0.2 + a * 9) * 20, rr = H * (0.22 + r * 0.25);
        const toText = Math.min(1, Math.abs(x - BX) / (W * 0.6));
        ax.globalAlpha = 0.05 * (1 - 0.55 * toText); ax.drawImage(pf, x - rr * 1.6, y - rr, rr * 3.2, rr * 2);
      });
      ax.globalAlpha = 1; ax.globalCompositeOperation = 'source-over';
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
          const pv = (i - 1 + n) % n, w = ease((u - 0.3) / 2.1), front = -10 + w * 160, cyc = Math.floor(t / CY);
          el.style.setProperty('--hmo-bg', mix(S[pv].bg, S[i].bg, w));
          const set = (im: HTMLElement, k: string, v: string) => { if ((im as any)['_' + k] !== v) { (im as any)['_' + k] = v; k === 'wp' ? im.style.setProperty('--wp', v) : ((im.style as any)[k] = v); } };
          const bo = ease(u / 0.6) * (1 - ease((u - (CY - 0.6)) / 0.6)), cf = bo, kz = 1.03 - 0.03 * ease((u - 0.3) / 3.2); // ingredients alone: out to the scene colour, then in
          imgs.forEach((im, j) => {
            if (j === i) { put(im, j, kz); set(im, 'zIndex', '2'); if (MIST) { set(im, 'opacity', '1'); set(im, 'wp', w >= 1 ? '300%' : (WIDE ? (60 + front) / 3.5 : front).toFixed(0) + '%'); } else { set(im, 'opacity', cf.toFixed(3)); set(im, 'wp', '300%'); } }
            else if (MIST && j === pv && w < 1) { put(im, j); set(im, 'opacity', '1'); set(im, 'zIndex', '1'); set(im, 'wp', '300%'); }
            else set(im, 'opacity', '0');
          });
          frameOf(i); if (!light) ambient(i, pv, MIST ? w : ease(u / 0.6), t); if (MIST) mist(u, i, cyc);
          if (NOTE) {
            // one tilted ring round the bottle: every piece on the same path, evenly spaced, one calm speed.
            // It opens out once the bottle is there and, before the change, speeds up and closes in on the bottle.
            const pin = MIST ? 2.3 : 0.5, op = ease((u - pin) / 1.3), cl = ease((u - (CY - 1.1)) / 1.0);
            const vis = op * (1 - cl), rf = 0.45 + 0.55 * op - 0.5 * cl;
            const cy0 = BY - BT * 0.42, rx = BW * (PH ? 2.2 : 2.6) * rf, ry = BT * 0.3 * rf;
            const ph = t * 0.42 - (1 - op) * 1.1 + cl * 1.6, g = tint[i];
            bots.forEach((b, j) => { if (j === i && vis > 0) { putSq(b, j, kz); set(b, 'opacity', MIST ? '1' : bo.toFixed(3)); } else set(b, 'opacity', '0'); });
            pcs.forEach((list, j) => {
              if (j !== i || vis <= 0) { list.forEach((p) => set(p, 'opacity', '0')); return; }
              const nn = list.length;
              list.forEach((p, k) => {
                const th = (k / nn) * Math.PI * 2 + ph, z = Math.sin(th), c = Math.cos(th);
                // front of the ring is low (near the base, under the label), back is high and hidden by the glass
                const x = BX + c * rx, y = cy0 + z * ry + c * BT * 0.05;
                const zq = Math.round(z * 10) / 10, d = BT * (PH ? 0.14 : 0.12) * (0.8 + 0.3 * (zq + 1) / 2), rot = (k * 67 + t * 8) % 360;
                p.style.width = d.toFixed(1) + 'px';
                p.style.transform = `translate3d(${(x - d / 2).toFixed(1)}px,${(y - d / 2).toFixed(1)}px,0) rotate(${rot.toFixed(1)}deg)`;
                set(p, 'zIndex', z > 0 ? '5' : '3');
                set(p, 'opacity', (vis * (0.55 + 0.45 * (z + 1) / 2)).toFixed(2));
                // lit by the scene: dimmer at the back, a rim of the scene's own light, a soft shadow below
                const br = light ? 0.86 + 0.12 * (zq + 1) / 2 : 0.55 + 0.3 * (zq + 1) / 2, bl = zq < -0.5 ? 0.8 : 0;
                set(p, 'filter', `blur(${bl}px) brightness(${br.toFixed(2)}) saturate(${light ? 1 : 0.85}) drop-shadow(0 0 ${(d * 0.08).toFixed(0)}px rgba(${g},${light ? 0.35 : 0.55})) drop-shadow(0 ${(d * 0.22).toFixed(0)}px ${(d * 0.16).toFixed(0)}px rgba(0,0,0,${light ? 0.22 : 0.5}))`);
              });
            });
          }
          const sh = w < .55 ? S[pv] : S[i];
          tag.textContent = `${(MIST ? sh : S[i]).brand} · ${(MIST ? sh : S[i]).name}`; tag.style.opacity = MIST ? String(w < .55 ? 1 - ease(w / .4) : ease((w - .55) / .4)) : bo.toFixed(3);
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
      if (reduce) { const base = R; R = (t) => base(Math.floor(t / CY) * CY + (look === 'spray' ? (NOTE ? 4 : 5.95) : 1)); }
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
    const onTap = (ev: Event) => { if (look !== 'spray' || (ev.target as HTMLElement).closest('a,button')) return; const cur = Math.floor((now() % (CY * shots.length)) / CY), nx = (cur + 1) % shots.length; const r = el.getBoundingClientRect(), pe = ev as MouseEvent; tap = { x: pe.clientX - r.left, y: pe.clientY - r.top, cyc: nx }; jump(nx); };
    el.addEventListener('click', onTap);
    dots.forEach((d, j) => d.addEventListener('click', () => jump(j)));
    Promise.all(imgs.map((im) => (im.complete ? Promise.resolve() : im.decode().catch(() => {})))).then(() => { el.classList.add('hmo-on'); t0 = performance.now(); reduce ? R(0) : resume(); });
    R(0);
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); document.removeEventListener('visibilitychange', vis); el.removeEventListener('click', onTap); };
  }, [look, lang, rtl, shots, light, mode]);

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
        {look === 'spray' && !kit.light && <canvas className="hmo-amb" />}
        {look === 'film'
          ? [0, 1].map((k) => <img key={k} className="hmo-L" src={IMG(shots[0].img)} alt="" fetchPriority={k === 0 ? 'high' : 'auto'} decoding="async" />)
          : shots.map((s, k) => {
            const img = <img key={s.img} className="hmo-L" src={IMG(s.img)} srcSet={look === 'spray' ? SRCSET(s.img) : undefined} sizes={look === 'spray' ? '(max-width: 700px) 92vw, 115vh' : undefined} alt="" fetchPriority={k === 0 ? 'high' : 'low'} decoding="async" />;
            return light ? <picture key={s.img}><source media="(min-width: 700px)" srcSet={`/hero-motion/${s.img}-${rtl ? 'wl' : 'wr'}.webp`} />{img}</picture> : img;
          })}
        {NOTE && shots.map((s, j) => <img key={'b' + s.img} className="hmo-B" src={`/hero-motion/${s.img}-bottle.webp`} alt="" loading="lazy" decoding="async" />)}
        {NOTE && shots.map((s, j) => (NOTES[s.img] ?? []).map((_, k) => <img key={`p${s.img}${k}`} className="hmo-P" data-s={j} src={`/hero-notes/${s.img}-${k}.webp`} alt="" loading="lazy" decoding="async" />))}
      </div>
      {look === 'spray' && MIST && <><canvas className="hmo-mist" aria-hidden /><canvas className="hmo-drops" aria-hidden /></>}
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
