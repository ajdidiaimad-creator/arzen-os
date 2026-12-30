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
import { useEffect, useMemo, useRef, useState } from 'react';
import { HeroEarly } from './HeroEarly';
import Link from 'next/link';
import type { Lang } from '@/lib/i18n';
import { withLang } from '@/lib/seo';
import { SPRAY_SETS } from '@/lib/spray-sets';
import { CUT_BOX } from '@/lib/hero-cut';
import type { HeroOffer } from '@/server/storefront/hero-buy';
import { HeroArch } from './HeroArch';
import { HeroBuy, type HeroBuyLink } from './HeroBuy';
import { HeroNotes, type HeroAir } from './HeroNotes';

export type MotionLook = 'film' | 'spray' | 'worlds';
type Shot = { img: string; bg: string; name: string; brand?: string; box?: readonly number[]; glow?: string; tone?: Record<Lang, string> };

const IMG = (s: string) => `/hero-motion/${s}.webp`;
const FILM: Shot[] = [{ img: 'jamaican-tobacco', bg: '#0a0503', name: 'Jamaican Tobacco' }];
export { SPRAY_SETS };
export type SpraySet = keyof typeof SPRAY_SETS;
/** Ingredient pieces (ADR-106), cut from each perfume's own official notes photo (the house's picture of its notes),
 *  with the relative size each piece had beside the bottle. Perfumes without a clean notes photo are not listed. */
export const NOTES: Record<string, number[]> = {'jamaican-tobacco': [0.16, 0.26, 0.34, 0.31, 0.25, 0.14], 'mexican-tobacco': [0.19, 0.22, 0.21, 0.38], 'cuban-tobacco': [0.25, 0.23, 0.21, 0.27, 0.14, 0.25], 'emerald-soul-diamond': [0.13, 0.15], 'sapphire-leather': [0.2, 0.21], 'balas-rose': [0.15, 0.14, 0.24], 'spanish-tobacco': [0.41, 0.23, 0.29, 0.21, 0.38], 'brazilian-tobacco': [0.14, 0.34, 0.11, 0.1, 0.28, 0.1], 'dukhni-private': [0.21, 0.23, 0.14, 0.14], 'dukhni-kahilan': [0.18, 0.2, 0.16, 0.17, 0.13], 'osma-amalfi': [0.24, 0.13, 0.25, 0.26]};
export type SprayFx = 'spray' | 'notes' | 'both';

const SRCSET = (s: string, dir = 'hero-motion') => `/${dir}/${s}-m.webp 860w, /${dir}/${s}.webp 1254w`;
/** ADR-141: the scene colour behind the cut-out bottles, the same for all of them. */
const EMERALD = '#041812';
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

export function HeroMotion({ lang, look, set = 'ibraq', fx = 'spray', ground = 'photo', offers, line }: { /** `air`: the bottle cut out on an emerald ground with its own ingredients rising behind it (ADR-141); `photo`: the campaign scenes */ ground?: 'air' | 'photo'; /** the small line under the name */ line?: string; lang: Lang; look: MotionLook; set?: SpraySet; fx?: SprayFx; offers?: Record<string, HeroOffer> }) {
  const root = useRef<HTMLElement>(null);
  const link = useRef<HeroBuyLink>({}); // ADR-117: the clock tells the buy bar which bottle is up; the bar tells the clock to stay on one
  const rtl = lang === 'ar';
  const c = (COPY[look] as any)[lang] ?? (COPY[look] as any).fr;
  const kit = SPRAY_SETS[set] ?? SPRAY_SETS.tobacco, light = look === 'spray' && kit.light;
  // with ingredients, only the perfumes whose notes photo gave clean pieces take part
  // stable lists: a refreshed cart must not restart the scene, a bottle that sold out must
  const stocked = kit.stock && offers ? kit.shots.filter((x) => offers[x.img]?.available).map((x) => x.img).join() : '';
  const inSet: readonly Shot[] = useMemo(() => (stocked ? kit.shots.filter((x) => stocked.split(',').includes(x.img)) : kit.shots), [kit, stocked]);
  const withNotes = useMemo(() => inSet.filter((x) => NOTES[x.img]?.length >= 2), [inSet]);
  const mode: SprayFx = look === 'spray' && fx !== 'spray' && withNotes.length >= 2 ? fx : 'spray';
  const shots: readonly Shot[] = look === 'spray' ? (mode === 'spray' ? inSet : withNotes) : look === 'worlds' ? WORLDS : FILM;
  const NOTE = mode !== 'spray', MIST = mode !== 'notes';
  const buy = look === 'spray' && !light && !!offers && shots.some((s) => offers[s.img]);
  const shop = withLang('/shop', lang);
  const air = ground === 'air' && look === 'spray' && !light && mode === 'spray';
  const notes = useRef<HeroAir>({});
  // the spray over a dark scene opens on its first bottle, already there, and the first mist brings the second (ADR-128): one picture to load
  // before the page is complete. With ingredients or on a pale wall it opens on the last bottle, which turns into the first.
  // a long set (ADR-121) only loads the bottle on show and the next one, or the one the visitor picks
  const still = look === 'spray' && !light && mode === 'spray';
  const lead = look === 'spray' && !still ? shots.length - 1 : 0;
  const [rest, setRest] = useState(false);
  const long = shots.length > 5;
  const [want, setWant] = useState<string[]>([]);
  const box = (s: Shot): readonly [number, number, number] => ((air && CUT_BOX[s.img]) || (s.box ?? [.5, .08, .9])) as [number, number, number];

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
    const SB = shots.map(box);
    let BX = 0, BY = 0, BT = 0, BW = 0; // bottle centre x, base y, height, half width (screen px)
    const frameOf = (j: number) => {
      const [c, t, b] = SB[j];
      const base = PH ? H * 0.6 : H * 0.93, top = T0 + (PH ? 14 : H * 0.05);
      // with the arch, its point must clear the cap and still stay under the header (ADR-141): HeroBuy.css draws it 1.2 bottles high
      const tgt = Math.min(base - top, PH ? W * 0.82 : H * 0.8, buy ? (base - T0 - 4) / 1.2 : Infinity);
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
    // the arch round the bottle (ADR-117) stands where the bottle stands
    const stand = () => { if (look !== 'spray') return; frameOf(0); for (const [k, v] of [['--bx', BX], ['--by', BY], ['--bt', BT]] as const) el.style.setProperty(k, v.toFixed(1) + 'px'); };
    stand();
    // pale sets on wide screens use a wide picture: the photo plus its own wall and table, carried on out of focus
    const WIDE = light && !PH, OFF = rtl ? 0.6 : 1.9;
    const put = (im: HTMLElement, j: number, k = 1) => {
      const f = frameOf(j), sz = f.sz * k, x = BX - (BX - f.x) * k;
      im.style.width = (WIDE ? sz * 3.5 : sz) + 'px'; im.style.height = sz + 'px';
      im.style.transform = `translate3d(${(WIDE ? x - OFF * sz : x).toFixed(1)}px,${(BY - (BY - f.y) * k).toFixed(1)}px,0)`;
    };

    // ---- mist (spray) — one press of an atomiser (ADR-141): for half a second a narrow cone of very fine droplets leaves the
    // nozzle fast; air drag stops them within a second, the droplets thin out and what is left hangs as a torn, swirling mist
    // that spreads, drifts on and clears. The mist is made of puffs with a grain, not of round glows, and covers what is behind
    // it instead of adding light, so it never burns to a white ball. Two canvases: droplets at screen resolution, mist at a third (a fifth on phones).
    // A tap sprays from the finger towards the bottle.
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const ND = 2400, NH = 230, DR = new Float32Array(ND * 11), HZ = new Float32Array(NH * 7);
    for (let i = 0; i < DR.length; i++) DR[i] = rnd();
    for (let i = 0; i < HZ.length; i++) HZ[i] = rnd();
    const dot = (rgb: string, a: number, hard = 0.3) => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d')!, r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      r.addColorStop(0, `rgba(${rgb},${a})`); r.addColorStop(hard, `rgba(${rgb},${a * .5})`); r.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = r; g.fillRect(0, 0, 32, 32); return c; };
    // mist is white with a little of the scene's light in it
    const tint = shots.map((s) => (s.glow ?? '255,244,226').split(',').map((v, n) => Math.round(Number(v) * 0.35 + [255, 251, 244][n] * 0.65)).join());
    // a puff with a grain: soft noise inside a soft edge. Three of them, turned and stretched, never read as circles
    const grain = (rgb: string, s: number) => { const n = 96, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d')!, im = g.createImageData(n, n), [r0, g0, b0] = rgb.split(',').map(Number);
      const h = (x: number, y: number) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
      const v = (x: number, y: number) => { const a = Math.floor(x), b = Math.floor(y), fx = ease(x - a), fy = ease(y - b); return lerp(lerp(h(a, b), h(a + 1, b), fx), lerp(h(a, b + 1), h(a + 1, b + 1), fx), fy); };
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const d = Math.hypot(x / n - .5, y / n - .5) * 2, q = v(x / 24, y / 24) * .55 + v(x / 11 + 9, y / 11) * .3 + v(x / 5, y / 5 + 9) * .15, o = (y * n + x) * 4;
        im.data[o] = r0; im.data[o + 1] = g0; im.data[o + 2] = b0; im.data[o + 3] = 255 * Math.pow(Math.max(0, 1 - d), 1.1) * ease((q - .24) / .5); }
      g.putImageData(im, 0, 0); return c; };
    const kits: { glint: HTMLCanvasElement; soft: HTMLCanvasElement; puff: HTMLCanvasElement; mist: HTMLCanvasElement[] }[] = [];
    const kitOf = (j: number) => (kits[j] ??= { glint: dot(tint[j], 1, 0.3), soft: dot(tint[j], 0.7, 0.55), puff: dot(light ? '255,255,255' : tint[j], 1, 0.4), mist: [1, 2, 3].map((s) => grain(light ? '255,255,255' : tint[j], s)) });
    const shade = dot('110,84,58', 1);
    const cvH = cv, cvD = q<HTMLCanvasElement>('.hmo-drops');
    const hx = cvH?.getContext('2d'), dx = cvD?.getContext('2d');
    const LQ = 4; let drawn = false;
    let tap: null | { x: number; y: number; cyc: number } = null;
    const mist = (u: number, j: number, cyc: number) => {
      if (!hx || !dx) return;
      const Q = PH ? 5 : 3, dpr = PH ? 1 : Math.min(devicePixelRatio || 1, 1.5);
      const hw = Math.ceil(W / Q), hh = Math.ceil(H / Q), dw = Math.ceil(W * dpr), dh = Math.ceil(H * dpr);
      if (cvH.width !== hw || cvH.height !== hh) { cvH.width = hw; cvH.height = hh; }
      if (cvD.width !== dw || cvD.height !== dh) { cvD.width = dw; cvD.height = dh; }
      if (u > (PH ? 4 : 5.2)) { if (drawn) { hx.setTransform(1, 0, 0, 1, 0, 0); hx.clearRect(0, 0, hw, hh); dx.setTransform(1, 0, 0, 1, 0, 0); dx.clearRect(0, 0, dw, dh); drawn = false; } return; }
      drawn = true;
      hx.setTransform(1, 0, 0, 1, 0, 0); hx.clearRect(0, 0, hw, hh); dx.setTransform(1, 0, 0, 1, 0, 0); dx.clearRect(0, 0, dw, dh);
      const sp = kitOf(j), by = BY - BT * 0.55; // bottle middle
      // nozzle: the finger; else the place the owner showed (ADR-141): just under the menu, beside the headline, aimed at the bottle.
      // Over the campaign scenes it stays off-screen beside the bottle
      let nx: number, ny: number, base: number, dir = 1;
      if (air || (tap && tap.cyc === cyc)) { const own = tap?.cyc === cyc ? tap : null, sx = PH ? 0.93 : 0.77; nx = own ? own.x : W * (rtl ? sx : 1 - sx); ny = own ? own.y : T0 + (PH ? 14 : 9); const a = Math.atan2(by - ny, BX - nx); dir = Math.cos(a) >= 0 ? 1 : -1; base = Math.atan2(by - ny, Math.abs(BX - nx)); }
      else { dir = rtl || PH ? 1 : -1; nx = PH ? -W * 0.04 : dir > 0 ? -W * 0.02 : W * 1.02; ny = PH ? BY - BT * 0.8 : by - BT * 0.12; base = PH ? 0.28 : 0.05; }
      const reach = Math.max(Math.abs(BX - nx) * 1.9, PH ? W * 0.9 : W * 0.45);
      // mist: each puff keeps its place in the cone, slows, grows with the distance and the time, and is torn by slow eddies
      hx.setTransform(1 / Q, 0, 0, 1 / Q, 0, 0); hx.globalCompositeOperation = 'source-over';
      const U = Math.min(1, reach / 700);
      for (let k = 0, nh = PH ? 80 : NH; k < nh; k++) {
        const o = k * 7, te = HZ[o] * 0.5, age = u - te; if (age <= 0) continue;
        const life = 1.3 + HZ[o + 1] * (PH ? 2.1 : 3.2); if (age > life) continue; const lf = age / life;
        const D = (0.12 + 0.88 * Math.sqrt(HZ[o + 2])) * reach, kk = 2.0 + HZ[o + 3] * 1.6, sp0 = (HZ[o + 4] + HZ[o + 5] - 1) * 0.3;
        const d = D * (1 - Math.exp(-kk * age)) + age * 16, ang = base + sp0;
        let x = nx + dir * Math.cos(ang) * d, y = ny + Math.sin(ang) * d;
        const tb = Math.min(1, age * 0.7) * 34 * U; // eddies: neighbours move together
        const ex = Math.sin(y * 0.011 + age * 0.9 + HZ[o + 6]) + 0.5 * Math.sin(y * 0.027 - age * 1.3), ey = Math.sin(x * 0.009 - age * 0.8 + HZ[o + 6]) + 0.5 * Math.sin(x * 0.023 + age * 1.1);
        x += ex * tb; y += ey * tb - age * age * 2.2;
        const near = Math.max(0, 1 - Math.abs(x - BX) / (BW * 2.2)); // it slides over and under the bottle
        if (near > 0 && y > BY - BT && y < BY) y += (sp0 < 0 ? -1 : 1) * near * BT * 0.16 * Math.min(1, age);
        const rr = (5 + d * 0.13 + 62 * Math.pow(age, 0.7) * (0.5 + HZ[o + 1])) * (0.6 + 0.4 * U);
        const env = Math.min(1, age / 0.08) * Math.pow(1 - lf, 1.5) / (1 + 0.55 * age * age) * (0.55 + 0.45 * HZ[o + 3]);
        const tur = HZ[o + 5] * 6.3 + (HZ[o + 6] - 0.5) * age * 0.7, st = 1 + 0.9 * Math.exp(-age * 2.2); // stretched along the jet while it is fast
        const ca = Math.cos(ang) * dir, sa = Math.sin(ang);
        hx.globalAlpha = env * (light ? 0.3 : PH ? 0.27 : 0.21) * Math.min(1, 0.4 + rr / 90);
        hx.setTransform((ca * st) / Q, (sa * st) / Q, -sa / Q, ca / Q, x / Q, y / Q); hx.rotate(tur);
        hx.drawImage(sp.mist[k % 3], -rr, -rr, rr * 2, rr * 2);
        if (light) { hx.globalAlpha = env * 0.05; hx.drawImage(shade, -rr * 0.8, -rr * 0.6, rr * 1.6, rr * 1.6); }
      }
      hx.setTransform(1 / Q, 0, 0, 1 / Q, 0, 0);
      // light caught by the glass as the mist passes: a soft sheen sweeping across the bottle
      const pass = (u - 0.35) / 1.3;
      if (pass > 0 && pass < 1) {
        const e = Math.sin(pass * Math.PI), sx = BX + dir * (pass - 0.5) * BW * 2.4;
        hx.globalCompositeOperation = 'lighter'; hx.globalAlpha = e * (light ? 0.25 : 0.12);
        hx.drawImage(sp.puff, sx - BW * 0.6, BY - BT * 0.92, BW * 1.2, BT * 0.85);
      }
      // droplets
      dx.setTransform(dpr, 0, 0, dpr, 0, 0); dx.globalCompositeOperation = light ? 'source-over' : 'lighter';
      dx.strokeStyle = `rgb(${tint[j]})`; dx.lineCap = 'round';
      const n = PH ? 560 : ND;
      for (let i = 0; i < n; i++) {
        const o = i * 11, te = 0.46 * DR[o], age = u - te; if (age <= 0) continue;
        const life = 0.45 + 2.3 * DR[o + 1] * DR[o + 1]; if (age > life) continue; const lf = age / life;
        const g = (DR[o + 2] + DR[o + 3] + DR[o + 4] - 1.5) / 1.5; // bell-shaped spread: dense core, thin edges
        const ang = base + g * 0.3, D = (0.1 + 0.95 * Math.sqrt(DR[o + 5])) * reach, k = 2.6 + DR[o + 6] * 2.6;
        const ek = Math.exp(-k * age), d = D * (1 - ek), v = D * k * ek;
        const tb = Math.min(1, age) * 20 * U;
        let x = nx + dir * (Math.cos(ang) * d + age * 14), y = ny + Math.sin(ang) * d;
        x += (Math.sin(y * 0.02 + age * 1.4) + 0.6 * Math.sin(age * 2.1 + DR[o + 8] * 6.3)) * tb; y += (Math.sin(x * 0.017 - age * 1.2) + 0.6 * Math.cos(age * 1.8 + DR[o + 7] * 6.3)) * tb + 14 * DR[o + 9] * age * age;
        const near = Math.max(0, 1 - Math.abs(x - BX) / (BW * 1.8));
        if (near > 0 && y > BY - BT && y < BY) y += (g < 0 ? -1 : 1) * near * BT * 0.08 * Math.min(1, age * 2);
        const closeUp = DR[o + 10] > 0.985, sz = closeUp ? 2.5 + 4 * DR[o + 9] : (0.35 + 0.75 * DR[o + 9] * DR[o + 9]) * (PH ? 0.9 : 1);
        const a = Math.min(1, age * 30) * Math.pow(1 - lf, 1.5) * (closeUp ? 0.16 : (0.35 + 0.5 * DR[o + 7]) * (0.85 + 0.15 * Math.sin(age * 9 + DR[o + 3] * 6.3)));
        if (a < 0.02) continue;
        dx.globalAlpha = a;
        if (!closeUp && v > 160) { // still fast: the eye sees a short line, not a point
          const L = Math.min(26, v * 0.012), cx = dir * Math.cos(ang), cy = Math.sin(ang);
          dx.globalAlpha = a * 0.55; dx.lineWidth = Math.max(0.45, sz); dx.beginPath(); dx.moveTo(x - cx * L, y - cy * L); dx.lineTo(x, y); dx.stroke();
        } else if (closeUp) dx.drawImage(sp.soft, x - sz * 2, y - sz * 2, sz * 4, sz * 4);
        else dx.drawImage(sp.glint, x - sz * 2, y - sz * 2, sz * 4, sz * 4);
      }
      // where the finger touched: a small soft ring
      if (tap && tap.cyc === cyc && u < 0.7) { const e = u / 0.7; dx.globalAlpha = (1 - e) * 0.6; dx.lineWidth = 1.2; dx.beginPath(); dx.arc(tap.x, tap.y, 8 + e * 40, 0, Math.PI * 2); dx.stroke(); }
      hx.globalAlpha = dx.globalAlpha = 1; hx.globalCompositeOperation = dx.globalCompositeOperation = 'source-over';
    };

    // ---- the scene carried on across the whole hero (dark sets, wide screens): the photo's own wall and floor colours,
    // read from its edge on the text side, continue to the far edge; the floor keeps one line with a sheen of the scene's
    // light, the light itself reaches across, and slow smoke drifts through, calmer behind the words. Nothing is mirrored.
    const cvA = q<HTMLCanvasElement>('.hmo-amb'), ax = cvA?.getContext('2d'), plates = [...el.querySelectorAll<HTMLImageElement>('.hmo-Z')];
    // the photo's own far side (42 % of its width, the bottle never in it), enlarged and soft, fills the rest of the hero;
    // its floor sits on the same line as the bottle's
    const putPlate = (im: HTMLElement, j: number) => {
      const f = frameOf(j), sz = f.sz, pw = rtl ? W - (f.x + sz * 0.3) : f.x + sz * 0.7, ph = pw / 0.42;
      im.style.width = pw.toFixed(0) + 'px'; im.style.height = ph.toFixed(0) + 'px';
      im.style.transform = `translate3d(${(rtl ? W - pw : 0).toFixed(0)}px,${(BY - SB[j][2] * ph).toFixed(0)}px,0)`;
    };
    const smoke = Array.from({ length: 12 }, () => [rnd(), rnd(), rnd(), rnd()]);
    const lerpC = (a: number[], b: number[], k: number) => a.map((v, n) => Math.round(v + (b[n] - v) * k));
    const ambient = (j: number, pj: number, k: number, t: number) => {
      if (!ax) return;
      const hw = Math.ceil(W / LQ), hh = Math.ceil(H / LQ);
      if (cvA.width !== hw || cvA.height !== hh) { cvA.width = hw; cvA.height = hh; }
      ax.setTransform(1, 0, 0, 1, 0, 0); ax.clearRect(0, 0, hw, hh);
      if (PH || light) return;
      ax.setTransform(1 / LQ, 0, 0, 1 / LQ, 0, 0);
            const g0 = tint[pj].split(',').map(Number), g1 = tint[j].split(',').map(Number), gl = lerpC(g0, g1, k).join(',');
      const far = rtl ? W : 0, hz = BY - BT * 0.03;
      ax.globalCompositeOperation = 'lighter';
      // the scene's light reaching across, and its sheen along the floor line and reflection on the floor
      const lx = BX + (far - BX) * 0.35, ly = BY - BT * 0.55;
      let rg = ax.createRadialGradient(lx, ly, 0, lx, ly, W * 0.55); rg.addColorStop(0, `rgba(${gl},0.05)`); rg.addColorStop(1, `rgba(${gl},0)`); ax.fillStyle = rg; ax.fillRect(0, 0, W, H);
      ax.save(); ax.translate(lx, hz + (H - hz) * 0.35); ax.scale(1, 0.12); rg = ax.createRadialGradient(0, 0, 0, 0, 0, W * 0.35); rg.addColorStop(0, `rgba(${gl},0.12)`); rg.addColorStop(1, `rgba(${gl},0)`); ax.fillStyle = rg; ax.fillRect(-W, -W, W * 2, W * 2); ax.restore();
      // slow smoke in the scene's light, thinner behind the words
      const pf = kitOf(j).puff;
      smoke.forEach(([a, b, r, v]) => {
        const span = W * 1.3, x = ((a * span + t * (10 + v * 14) * (rtl ? 1 : -1)) % span + span) % span - W * 0.15;
        const y = T0 + (H - T0) * (0.15 + b * 0.55) + Math.sin(t * 0.2 + a * 9) * 20, rr = H * (0.22 + r * 0.25);
        const toText = Math.min(1, Math.abs(x - BX) / (W * 0.6));
        ax.globalAlpha = 0.05 * (1 - 0.55 * toText); ax.drawImage(pf, x - rr * 1.6, y - rr, rr * 3.2, rr * 2);
      });
      ax.globalAlpha = 1; ax.globalCompositeOperation = 'source-over';
    };

    let R: (t: number) => void = () => {};
    let came = { cyc: -1, from: 0 }, due = -1, running = false; // a picked bottle: the cycle it opens and the bottle it replaces; the one still loading
    let ahead: (i: number) => void = () => {};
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
          const cyc = Math.floor(t / CY), pv = came.cyc === cyc ? came.from : (i - 1 + n) % n, w = ease((u - 0.3) / 2.1), front = -10 + w * 160;
          if (air) notes.current.show?.(i); else el.style.setProperty('--hmo-bg', mix(S[pv].bg, S[i].bg, w));
          const set = (im: HTMLElement, k: string, v: string) => { if ((im as any)['_' + k] !== v) { (im as any)['_' + k] = v; k === 'wp' ? im.style.setProperty('--wp', v) : ((im.style as any)[k] = v); } };
          ahead(i);
          link.current.show?.(due < 0 ? i : due); // from the first drop, so a pointer that stops the clock never sees the price change later
          const bo = ease(u / 0.7), cf = bo, kz = 1.03 - 0.03 * ease((u - 0.3) / 3.2); // ingredients alone: the next bottle dissolves in over the last, on the same base and height
          imgs.forEach((im, j) => {
            if (air) { const out = j === pv && j !== i ? '1' : '0'; if (im.dataset.out !== out) im.dataset.out = out; }
            if (j === i) { put(im, j, kz); set(im, 'zIndex', '2'); if (MIST) { set(im, 'opacity', '1'); set(im, 'wp', w >= 1 ? '300%' : (WIDE ? (60 + front) / 3.5 : front).toFixed(0) + '%'); } else { set(im, 'opacity', cf.toFixed(3)); set(im, 'wp', '300%'); } }
            else if (j === pv && (MIST ? w < 1 : bo < 1)) { put(im, j); set(im, 'opacity', '1'); set(im, 'zIndex', '1'); set(im, 'wp', air ? front.toFixed(0) + '%' : '300%'); }
            else set(im, 'opacity', '0');
          });
          if (!light) { const pk = MIST ? w : ease(u / 0.6); plates.forEach((pl, j) => { if (j === i) { putPlate(pl, j); set(pl, 'zIndex', '1'); set(pl, 'opacity', pk.toFixed(3)); } else if (j === pv && pk < 1) { putPlate(pl, j); set(pl, 'zIndex', '0'); set(pl, 'opacity', '1'); } else set(pl, 'opacity', '0'); }); }
          frameOf(i); if (!light) ambient(i, pv, MIST ? w : ease(u / 0.6), t); if (MIST) mist(u, i, cyc);
          if (NOTE) {
            // one tilted ring round the bottle: every piece on the same path, evenly spaced, one calm speed.
            // It opens out once the bottle is there and, before the change, speeds up and closes in on the bottle.
            const pin = MIST ? 2.3 : 0.5, op = ease((u - pin) / 1.3), cl = ease((u - (CY - 1.1)) / 1.0);
            const vis = op * (1 - cl), rf = 0.45 + 0.55 * op - 0.5 * cl;
            const cy0 = BY - BT * 0.42, rx = BW * (PH ? 2.2 : 2.6) * rf, ry = BT * 0.3 * rf;
            const ph = t * 0.42 - (1 - op) * 1.1 + cl * 1.6;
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
                set(p, 'opacity', (vis * (0.75 + 0.25 * (z + 1) / 2)).toFixed(2));
                // lit by the scene: dimmer at the back, a rim of the scene's own light, a soft shadow below
                const br = light ? 0.86 + 0.12 * (zq + 1) / 2 : 0.74 + 0.2 * (zq + 1) / 2, bl = zq < -0.5 ? 0.8 : 0;
                set(p, 'filter', `blur(${bl}px) brightness(${br.toFixed(2)}) saturate(${light ? 1 : 0.85}) drop-shadow(0 ${(d * 0.22).toFixed(0)}px ${(d * 0.16).toFixed(0)}px rgba(0,0,0,${light ? 0.22 : 0.5}))`);
              });
            });
          }
          const sh = w < .55 ? S[pv] : S[i];
          const tg = MIST ? sh : u < 0.35 ? S[pv] : S[i]; tag.textContent = `${tg.brand} · ${tg.name}`; tag.style.opacity = MIST ? String(w < .55 ? 1 - ease(w / .4) : ease((w - .55) / .4)) : String(u < 0.35 ? 1 - ease(u / 0.35) : ease((u - 0.35) / 0.35));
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

    const CY = look === 'spray' ? 6 : 4;
    // ---- clock: runs only while visible; a tap (spray) or a dot jumps to the start of a cycle ----
    // `still`: the clock is set near the end of the first bottle's turn and starts a moment after the page is ready to be used.
    let raf = 0, visible = true, t0 = performance.now(), held = still ? CY - 0.8 : 0, begun = !still;
    let picked = false, stay = -1; // picked: the visitor chose this bottle. stay: the cycle the clock waits at the end of, so the bottle, the price and the button never change under a finger
    const now = () => { if (!begun) return held; const t = (performance.now() - t0) / 1000, end = (stay + 1) * CY - 0.05; if (stay < 0 || t <= end) return ready(t); t0 = performance.now() - end * 1000; return end; };
    // on a slow connection the scene waits on the bottle it shows until the next picture is there
    const ready = (t: number) => { const c = Math.floor(t / CY); if (c < 1 || look === 'film' || imgs[c % imgs.length]?.naturalWidth) return t; const w = c * CY - 0.05; t0 = performance.now() - w * 1000; return w; };
    const frame = () => { R(now()); raf = visible && !reduce ? requestAnimationFrame(frame) : 0; };
    const resume = () => { if (begun && !raf && visible && !document.hidden) { t0 = performance.now() - held * 1000; raf = requestAnimationFrame(frame); } };
    const pause = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; held = now(); } };
    const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; el.classList.toggle('hmo-off', !visible); visible ? resume() : pause(); });
    io.observe(el);
    const vis = () => (document.hidden ? pause() : resume());
    document.addEventListener('visibilitychange', vis);
    const ro = new ResizeObserver(() => { measure(); stand(); R(reduce ? held : now()); });
    ro.observe(el);
    // long sets: ask for a picture once
    const asked = new Set<number>();
    const load = (j: number) => { if (asked.has(j)) return; asked.add(j); setWant((v) => (v.includes(shots[j].img) ? v : [...v, shots[j].img])); };
    ahead = (i) => { if (running && long) { load(i); load((i + 1) % shots.length); } };
    const jump = (idx: number) => { begun = true; const target = idx * CY; t0 = performance.now() - target * 1000; held = target; R(target); if (reduce) R(target); else resume(); };
    const onTap = (ev: Event) => { if (look !== 'spray' || (ev.target as HTMLElement).closest('a,button')) return; const cur = Math.floor((now() % (CY * shots.length)) / CY), nx = (cur + 1) % shots.length; stay = -1; picked = false; due = -1; const r = el.getBoundingClientRect(), pe = ev as MouseEvent; tap = { x: pe.clientX - r.left, y: pe.clientY - r.top, cyc: nx }; jump(nx); };
    el.addEventListener('click', onTap);
    dots.forEach((d, j) => d.addEventListener('click', () => jump(j)));
    // the chosen bottle comes straight out of the one on show, as soon as its picture is there; the bar already speaks of it
    link.current.pick = (j) => {
      const cyc = Math.floor(now() / CY), i = cyc % shots.length;
      picked = true; stay = cyc; due = -1;
      if (i === j) return;
      const go = () => { due = -1; came = { cyc: j, from: i }; stay = j; jump(j); };
      if (imgs[j].naturalWidth) return go();
      due = j; load(j); imgs[j].addEventListener('load', () => { if (due === j && !gone) go(); }, { once: true });
    };
    link.current.hold = (on) => { if (!picked) stay = on ? Math.floor(now() / CY) : -1; };
    let gone = false, later: ReturnType<typeof setTimeout> | undefined, first: ReturnType<typeof setTimeout> | undefined;
    Promise.all([...new Set([imgs[0], imgs[lead]])].map((im) => (im.complete ? Promise.resolve() : im.decode().catch(() => {})))).then(() => {
      if (gone) return;
      el.classList.add('hmo-on'); t0 = performance.now(); if (reduce) R(0); else if (begun) resume(); else first = setTimeout(() => { if (!begun) { begun = true; resume(); } }, 2500); later = setTimeout(() => { running = true; if (long) ahead(Math.floor(now() / CY) % shots.length); else setRest(true); }, 1200);
    });
    R(held);
    return () => { gone = true; clearTimeout(later); clearTimeout(first); cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); document.removeEventListener('visibilitychange', vis); el.removeEventListener('click', onTap); };
  }, [look, lang, rtl, shots, light, mode, lead, long, still, air, buy]);

  const bg = air ? EMERALD : shots[0].bg;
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
    <section ref={root} suppressHydrationWarning className={`hmo hmo-${look}${rtl ? '' : ' hmo-ltr'}${light ? ' hmo-light' : ''}${buy ? ' hmo-buy' : ''}${air ? ' hmo-air' : ''}`} style={{ ['--hmo-bg' as any]: bg }} aria-label={c.title.join(' ')}>
      <HeroEarly cls={light ? ['hdr-over-motion', 'hdr-over-light'] : ['hdr-over-motion']} rtl={rtl} lead={look === 'spray' && !light ? box(shots[lead]) : null} hmin={Math.min(...shots.map((s) => box(s)[2] - box(s)[1]))} arch={buy} />
      <div className="hmo-stage" aria-hidden>
        {air && <HeroNotes air={notes} notes={shots.map((s) => offers?.[s.img]?.notes ?? [])} />}
        {look === 'spray' && !kit.light && !air && shots.map((s, k) => <img key={'z' + s.img} className="hmo-Z" src={k === 0 || k === lead || rest || want.includes(s.img) ? `/hero-motion/${s.img}-${rtl ? 'pr' : 'pl'}.webp` : undefined} alt="" decoding="async" />)}
        {look === 'spray' && !kit.light && !air && <canvas className="hmo-amb" />}
        {look === 'film'
          ? [0, 1].map((k) => <img key={k} className="hmo-L" src={IMG(shots[0].img)} alt="" fetchPriority={k === 0 ? 'high' : 'auto'} decoding="async" />)
          : shots.map((s, k) => {
            const now = k === 0 || k === lead || rest || want.includes(s.img);
            const img = <img key={s.img} className={`hmo-L${k === lead && look === 'spray' && !light ? ' hmo-lead' : ''}`} src={now ? (air ? `/hero-cut/${s.img}.webp` : IMG(s.img)) : undefined} srcSet={now && look === 'spray' ? SRCSET(s.img, air ? 'hero-cut' : undefined) : undefined} sizes={look === 'spray' ? '(max-width: 700px) 92vw, 115vh' : undefined} alt="" fetchPriority={k === lead ? 'high' : 'low'} decoding="async" />;
            return light ? <picture key={s.img}>{now && <source media="(min-width: 700px)" srcSet={`/hero-motion/${s.img}-${rtl ? 'wl' : 'wr'}.webp`} />}{img}</picture> : img;
          })}
        {NOTE && shots.map((s, j) => <img key={'b' + s.img} className="hmo-B" src={`/hero-motion/${s.img}-bottle.webp`} alt="" loading="lazy" decoding="async" />)}
        {NOTE && shots.map((s, j) => (NOTES[s.img] ?? []).map((_, k) => <img key={`p${s.img}${k}`} className="hmo-P" data-s={j} src={`/hero-notes/${s.img}-${k}.webp`} alt="" loading="lazy" decoding="async" />))}
      </div>
      {look === 'spray' && MIST && <><canvas className="hmo-mist" aria-hidden /><canvas className="hmo-drops" aria-hidden /></>}
      {buy && <HeroArch />}
      <div className="hmo-fade" aria-hidden /><div className="hmo-vig" aria-hidden />
      <div className="hmo-copy">
        {look === 'film' && <div className="hmo-words" aria-hidden>{c.words.map((w: string) => <div key={w} className="hmo-word">{w}</div>)}</div>}
        <div className={look === 'film' ? 'hmo-fin' : 'hmo-body'}>
          {/* the heading says what the shop sells, then the slogan; on small screens the first line is read, not shown */}
          <h1 className="hmo-h1">
            <span className="hmo-lat">{line ?? (rtl ? 'أرزن · عطور خليجية بالمغرب' : lang === 'en' ? 'Arzen · Gulf perfumes in Morocco' : 'Arzen · Parfums du Golfe au Maroc')}</span>
            <span className="hmo-ln" aria-hidden />
            <span className="hmo-h">{c.title.map((x: string) => <span key={x}>{x}</span>)}</span>
          </h1>
          {look === 'film' && <p className="hmo-p">{c.sub}</p>}
          {look === 'worlds' && <p className="hmo-p hmo-tone" />}
          {look !== 'film' && <div className="hmo-tag" />}
          {buy && <HeroBuy lang={lang} title={kit.stock ? kit[lang] : undefined} link={link} shots={shots.map((s) => ({ img: s.img, name: s.name, offer: offers![s.img] ?? null }))} />}
          {look === 'spray' && <p className="hmo-hint">{c.sub}</p>}
          <Link className="hmo-btn" href={shop}>{c.cta} <i aria-hidden>{rtl ? '←' : '→'}</i></Link>
          {look !== 'film' && !buy && <div className="hmo-dots">{shots.map((s, j) => <button key={s.img} type="button" aria-label={s.name} className={j === 0 ? 'on' : ''} />)}</div>}
        </div>
      </div>
    </section>
  );
}
