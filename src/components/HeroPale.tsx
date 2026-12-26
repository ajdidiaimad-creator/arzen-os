'use client';
/**
 * ADR-108: the pale spray heroes (Dukhni, Osma). One empty scene per house — wall, table, stone stand and sunlight, rendered
 * at full hero width — stays still behind the header, the words and the bottle. Each perfume is one transparent layer on it:
 * the bottle from the house's own photo with the shadow it casts in that same scene. So a change of perfume changes only
 * the bottle, and there is no photo border anywhere.
 * All layers share one coordinate system: unit = bottle height, origin = the bottle's foot on the stand.
 */
import { useEffect, useRef } from 'react';
import { HeroEarly } from './HeroEarly';
import Link from 'next/link';
import type { Lang } from '@/lib/i18n';
import { withLang } from '@/lib/seo';
import { PALE_SETS, type Bottle, type PaleSet } from '@/lib/pale-sets';
import './HeroPale.css';

/** What each file covers, in bottle heights from the foot of the bottle: [left, right, top, bottom]. */
const WIDE_AR = [-1.5, 4.4, 1.5, -0.36], WIDE_FR = [-4.4, 1.5, 1.5, -0.36], PHONE = [-1, 1, 1.7, -1.2], PATCH_Z = [1.03, -0.34];
const COPY = {
  ar: { title: ['رشّةٌ واحدة…', 'ويتغيّر الحضور'], sub: 'المس الصورة… لرشّةٍ أخرى', cta: 'اكتشف العطور' },
  fr: { title: ['Une seule brume…', 'et la présence change'], sub: 'Touchez l’image pour une autre brume', cta: 'Découvrir les parfums' },
  en: { title: ['One spray…', 'and presence changes'], sub: 'Tap the picture for another spray', cta: 'Discover the perfumes' },
} as const;
const CY = 6.5; // seconds per perfume
const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

export function HeroPale({ lang, set }: { lang: Lang; set: PaleSet }) {
  const root = useRef<HTMLElement>(null);
  const kit = PALE_SETS[set], shots: readonly Bottle[] = kit.shots;
  const rtl = lang === 'ar', c = COPY[lang as keyof typeof COPY] ?? COPY.fr;
  const shop = withLang('/shop', lang);

  useEffect(() => {
    const el = root.current!, q = <T extends Element>(s: string) => el.querySelector(s) as T;
    const scene = q<HTMLImageElement>('.hmp-scene'), bots = [...el.querySelectorAll<HTMLImageElement>('.hmp-bot')];
    const cvB = q<HTMLCanvasElement>('.hmp-back'), cvH = q<HTMLCanvasElement>('.hmo-mist'), cvD = q<HTMLCanvasElement>('.hmo-drops'), bx = cvB.getContext('2d')!, hx = cvH.getContext('2d')!, dx = cvD.getContext('2d')!;
    const tag = q<HTMLElement>('.hmo-tag'), dots = [...el.querySelectorAll<HTMLElement>('.hmo-dots button')];
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, n = shots.length;
    let W = 0, H = 0, PH = false, BX = 0, BY = 0, BT = 0;

    const layout = () => {
      const r = el.getBoundingClientRect(); W = r.width; H = r.height; PH = W < 700; el.classList.toggle('hmo-ph', PH);
      const html = document.documentElement, T0 = html.classList.contains('hdr-over-motion') ? parseFloat(getComputedStyle(html).getPropertyValue('--hdr-h')) || 0 : 0;
      BY = H * (PH ? 0.57 : 0.85); BT = Math.min(BY - T0 - (PH ? 16 : H * 0.05), PH ? W * 0.82 : H * 0.8);
      const R = PH ? PHONE : rtl ? WIDE_AR : WIDE_FR;
      // the scene must reach every edge: on extremely wide or tall screens it grows from the bottle's foot
      BT = Math.max(BT, W / (R[1] - R[0]) * 1.005, BY / R[2], (H - BY) / -R[3]);
      const side = PH ? W / 2 : Math.max(Math.min(W * 0.3, Math.max(W * 0.2, BT * 0.62)), W - 4.38 * BT);
      BX = PH || rtl ? side : W - side;
      const put = (im: HTMLElement, x0: number, x1: number, z1: number, z0: number) => {
        im.style.left = `${BX + x0 * BT}px`; im.style.top = `${BY - z1 * BT}px`; im.style.width = `${(x1 - x0) * BT}px`; im.style.height = `${(z1 - z0) * BT}px`;
      };
      put(scene, R[0], R[1], R[2], R[3]);
      bots.forEach((b) => put(b, kit.patch[0], kit.patch[1], PATCH_Z[0], PATCH_Z[1]));
      const dpr = PH ? 1 : Math.min(devicePixelRatio || 1, 1.5);
      cvB.width = cvH.width = Math.ceil(W / LQ); cvB.height = cvH.height = Math.ceil(H / LQ); cvD.width = Math.ceil(W * dpr); cvD.height = Math.ceil(H * dpr);
      [bx, hx].forEach((g) => g.setTransform(1 / LQ, 0, 0, 1 / LQ, 0, 0)); dx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    // ---- mist, behind the bottle and in front of it: a jet of fine droplets and torn, turning wisps of vapour. It is lit like the scene: bright where the sun
    // meets it, with a faint warm shade under it so it reads against a pale wall.
    const LQ = 3;
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const NW = 84, ND = 1500, HZ = Float32Array.from({ length: NW * 8 }, rnd), DR = Float32Array.from({ length: ND * 10 }, rnd);
    // wisps: a soft disc torn by layered noise, so overlapping puffs look like vapour and not like circles
    const wisp = (rgb: string, k: number) => {
      const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d')!, id = g.createImageData(S, S), col = rgb.split(',').map(Number);
      const G = 17, lat = Float32Array.from({ length: G * G * 4 }, rnd);
      const noise = (x: number, y: number, o: number) => { const xi = Math.floor(x), yi = Math.floor(y), fx = ease(x - xi), fy = ease(y - yi), v = (a: number, b: number) => lat[o * G * G + (b % G) * G + (a % G)];
        return (v(xi, yi) * (1 - fx) + v(xi + 1, yi) * fx) * (1 - fy) + (v(xi, yi + 1) * (1 - fx) + v(xi + 1, yi + 1) * fx) * fy; };
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const u = x / S, w = y / S, wx = u + 0.16 * (noise(u * 4 + k, w * 4, 0) - 0.5), wy = w + 0.16 * (noise(u * 4, w * 4 + k, 1) - 0.5);
        const f = 0.55 * noise(wx * 4, wy * 4 + k, 2) + 0.3 * noise(wx * 8 + k, wy * 8, 3) + 0.15 * noise(wx * 16, wy * 16, 0);
        const d = Math.hypot(u - 0.5, w - 0.5) * 2, a = Math.max(0, 1 - d) ** 1.1 * Math.max(0, Math.min(1, (f - 0.3) * 2.6)), i = (y * S + x) * 4;
        id.data[i] = col[0]; id.data[i + 1] = col[1]; id.data[i + 2] = col[2]; id.data[i + 3] = a * 255;
      }
      g.putImageData(id, 0, 0); return cv;
    };
    const dot = (rgb: string, stops: [number, number][]) => { const cv = document.createElement('canvas'); cv.width = cv.height = 48; const g = cv.getContext('2d')!, r = g.createRadialGradient(24, 24, 0, 24, 24, 24);
      stops.forEach(([p, a]) => r.addColorStop(p, `rgba(${rgb},${a})`)); g.fillStyle = r; g.fillRect(0, 0, 48, 48); return cv; };
    const lit = reduce ? [] : [0, 1, 2, 3].map((k) => wisp('255,251,244', k * 3)), dusk = reduce ? [] : [wisp('120,84,54', 5)];
    const glint = dot('255,253,248', [[0, 1], [0.28, 0.75], [1, 0]]), far = dot('110,74,44', [[0, 0.7], [0.4, 0.3], [1, 0]]);
    const bokeh = dot(kit.glow, [[0, 0.5], [0.7, 0.6], [0.86, 0.85], [1, 0]]); // a droplet near the lens: a disc with a brighter rim
    let tap: null | { x: number; y: number; cyc: number } = null, dirty = false;

    const mist = (u: number, cyc: number, w: number) => {
      if (dirty) { bx.clearRect(0, 0, W, H); hx.clearRect(0, 0, W, H); dx.clearRect(0, 0, W, H); dirty = false; }
      if (u > 6.2) return; dirty = true;
      const hit = tap && tap.cyc === cyc ? tap : null, my = BY - BT * 0.56, HW = BT * 0.2;
      const dir = hit ? (BX >= hit.x ? 1 : -1) : rtl || PH ? 1 : -1;
      const nx = hit ? hit.x : dir > 0 ? BX - Math.min(BX + 20, BT * 1.25) : BX + Math.min(W - BX + 20, BT * 1.25), ny = hit ? hit.y : my - BT * 0.2;
      const base = Math.atan2(my - ny, Math.max(1, Math.abs(BX - nx))), reach = Math.max(Math.abs(BX - nx) * 2, BT * (PH ? 1.5 : 2.1));
      // position on the jet after `age` seconds: fast out of the nozzle, slowed by the air, then carried by it
      for (let k = 0, m = PH ? 44 : NW; k < m; k++) {
        const o = k * 8, g = k % 5 < 3 ? bx : hx, te = 0.02 + HZ[o] * 0.6, age = u - te; if (age <= 0) continue;
        const life = 2.6 + HZ[o + 1] * 2.9, lf = age / life; if (lf >= 1) continue;
        const D = (0.12 + 0.88 * HZ[o + 2] ** 0.75) * reach, d = D * (1 - Math.exp(-(1.5 + HZ[o + 3] * 1.6) * age)), a = base + (HZ[o + 4] - 0.5) * 0.52;
        let x = nx + dir * Math.cos(a) * d + dir * age * BT * 0.03 + Math.sin(age * 0.7 + HZ[o + 5] * 6.3) * BT * 0.03 * age;
        let y = ny + Math.sin(a) * d - age * BT * (0.012 + HZ[o + 5] * 0.035);
        const near = Math.max(0, 1 - Math.abs(x - BX) / (HW * 2.6)); // the bottle parts the cloud
        if (near > 0 && y > BY - BT * 1.1) y += (HZ[o + 6] < 0.55 ? -1 : 0.8) * near * BT * 0.2 * Math.min(1, age);
        const r = BT * (0.035 + 0.27 * age ** 0.55 * (0.55 + HZ[o + 1] * 0.75)) * (0.4 + 0.6 * Math.min(1, d / (reach * 0.25)));
        const env = Math.min(1, age / 0.14) * (1 - lf) ** 1.6, turn = HZ[o + 7] * 6.3 + age * (HZ[o + 6] - 0.5) * 0.7;
        const stamp = (im: HTMLCanvasElement, X: number, Y: number, al: number, R: number) => { const cs = Math.cos(turn) / LQ, sn = Math.sin(turn) / LQ; g.setTransform(cs, sn, -sn, cs, X / LQ, Y / LQ); g.globalAlpha = al; g.drawImage(im, -R, -R, R * 2, R * 2); };
        stamp(dusk[0], x + kit.from * r * 0.35, y + r * 0.45, env * 0.1, r);
        stamp(lit[k & 3], x, y, env * 0.62, r);
      }
      // the thick of the cloud rides on the front of the change, so one bottle is never seen joined to the other
      if (w > 0 && w < 1) for (let k = 0, m = 22; k < m; k++) {
        const o = k * 8, r = BT * (0.13 + 0.09 * HZ[o]), row = (k + 0.5) / m, turn = HZ[o + 1] * 6.3 + u * (HZ[o + 2] - 0.5) * 2, cs = Math.cos(turn) / LQ, sn = Math.sin(turn) / LQ;
        const x = BX + dir * BT * (-0.33 + 0.66 * w + (HZ[o + 3] - 0.5) * 0.16), y = BY - BT * (1.04 * row - 0.02) - BT * 0.05 * w;
        hx.setTransform(cs, sn, -sn, cs, x / LQ, y / LQ); hx.globalAlpha = 0.8 * Math.min(1, Math.sin(Math.PI * w) * 1.5) * (1 - 0.35 * row * row); hx.drawImage(lit[k & 3], -r, -r, r * 2, r * 2);
      }
      [bx, hx].forEach((g) => { g.setTransform(1 / LQ, 0, 0, 1 / LQ, 0, 0); g.globalAlpha = 1; });
      dx.lineCap = 'round';
      for (let i = 0, m = PH ? 460 : ND; i < m; i++) {
        const o = i * 10, te = 0.34 * DR[o] ** 0.7, age = u - te; if (age <= 0) continue;
        const life = 0.9 + DR[o + 1] ** 2 * 3.6, lf = age / life; if (lf >= 1) continue;
        const bell = (DR[o + 2] + DR[o + 3] + DR[o + 4] - 1.5) / 1.5, a = base + bell * 0.44, k = 2.2 + DR[o + 6] * 3.4, ek = Math.exp(-k * age), D = (0.12 + 0.88 * DR[o + 5] ** 0.8) * reach, d = D * (1 - ek), v = D * k * ek;
        const air = Math.min(1, age) * age;
        const x = nx + dir * Math.cos(a) * d + Math.sin(age * (1.2 + DR[o + 7]) + DR[o + 8] * 6.3) * BT * 0.03 * air;
        let y = ny + Math.sin(a) * d + Math.cos(age * (1 + DR[o + 8]) + DR[o + 7] * 6.3) * BT * 0.022 * air + (DR[o + 9] - 0.5) * BT * 0.05 * age * age;
        const near = Math.max(0, 1 - Math.abs(x - BX) / (HW * 1.9)); if (near > 0 && y > BY - BT) y += (DR[o + 8] < 0.5 ? -1 : 1) * near * BT * 0.12 * Math.min(1, age * 2);
        const fade = Math.min(1, age * 25) * (1 - lf) ** 1.2, lens = i % 41 === 0;
        if (lens) { const s = BT * (0.006 + 0.016 * DR[o + 9]); dx.globalAlpha = fade * 0.42; dx.drawImage(bokeh, x - s, y - s, s * 2, s * 2); continue; }
        const s = (0.55 + 1.5 * DR[o + 9] ** 2) * (PH ? 0.85 : 1), tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(age * (6 + DR[o + 7] * 14) + DR[o + 3] * 6.3)) ** 3;
        if (v > BT * 0.6) { const L = Math.min(BT * 0.03, v * 0.01), cx = dir * Math.cos(a), cy = Math.sin(a); dx.globalAlpha = fade * 0.6; dx.strokeStyle = '#fffaf0'; dx.lineWidth = Math.max(0.5, s * 0.7); dx.beginPath(); dx.moveTo(x - cx * L, y - cy * L); dx.lineTo(x, y); dx.stroke(); continue; }
        if (i % 3 === 0) { dx.globalAlpha = fade * 0.45; dx.drawImage(far, x - s * 1.6, y - s * 1.2, s * 3.6, s * 3.6); }
        dx.globalAlpha = fade * tw; dx.drawImage(glint, x - s * 2, y - s * 2, s * 4, s * 4);
      }
      if (hit && u < 0.7) { const e = u / 0.7; dx.globalAlpha = (1 - e) * 0.7; dx.strokeStyle = '#fffaf0'; dx.lineWidth = 1.2; dx.beginPath(); dx.arc(hit.x, hit.y, 8 + e * 40, 0, Math.PI * 2); dx.stroke(); }
      dx.globalAlpha = 1;
    };

    // ---- the change: the mist's front crosses the bottle; behind it stands the new perfume. The old one goes only where the
    // new one is already whole, so the wall never shows through.
    let shown = '';
    const R = (t: number) => {
      const tt = ((t % (CY * n)) + CY * n) % (CY * n), i = Math.floor(tt / CY), u = tt - i * CY, pv = (i - 1 + n) % n, cyc = Math.floor(t / CY);
      const first = t < CY && !tap, w = first ? 1 : ease((u - 0.4) / 1.7), changing = w < 1;
      if (!reduce) mist(u, cyc, w);
      const hit = tap && tap.cyc === cyc ? tap : null, dir = hit ? (BX >= hit.x ? 1 : -1) : rtl || PH ? 1 : -1;
      const pw = (kit.patch[1] - kit.patch[0]), mid = -kit.patch[0] / pw * 100, half = 0.3 / pw * 100, F = 9; // % of the layer
      const at = (dir > 0 ? mid : 100 - mid) - half + w * (2 * half + 2 * F), side = dir > 0 ? 'to right' : 'to left';
      bots.forEach((b, j) => {
        const on = j === i || (changing && j === pv);
        b.style.visibility = on ? 'visible' : 'hidden'; if (!on) return;
        b.style.zIndex = j === i ? '2' : '1';
        const m = !changing ? 'none' : j === i ? `linear-gradient(${side},#000 ${(at - F).toFixed(1)}%,transparent ${at.toFixed(1)}%)` : `linear-gradient(${side},transparent ${(at - 2 * F).toFixed(1)}%,#000 ${(at - F).toFixed(1)}%)`;
        b.style.maskImage = m; b.style.setProperty('-webkit-mask-image', m);
      });
      const s = shots[w < 0.5 ? pv : i], label = `${s.brand} · ${s.name}`;
      if (label !== shown) { shown = label; tag.textContent = label; }
      tag.style.opacity = String(first ? 1 : w < 0.5 ? 1 - ease(w / 0.4) : ease((w - 0.55) / 0.4));
      dots.forEach((d, j) => d.classList.toggle('on', j === i));
    };

    // ---- clock: runs only while visible; a tap or a dot jumps to the start of a perfume
    let raf = 0, visible = true, held = 0, t0 = performance.now();
    const now = () => (performance.now() - t0) / 1000;
    const frame = () => { R(now()); raf = requestAnimationFrame(frame); };
    const resume = () => { if (!reduce && !raf && visible && !document.hidden) { t0 = performance.now() - held * 1000; raf = requestAnimationFrame(frame); } };
    const pause = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; held = now(); } };
    const still = (i: number) => { held = i * CY + CY - 0.01; R(held); };
    const jump = (i: number) => { if (reduce) { still(i); return; } held = (i || n) * CY; t0 = performance.now() - held * 1000; R(held); };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? resume() : pause(); });
    const vis = () => (document.hidden ? pause() : resume());
    const ro = new ResizeObserver(() => { layout(); R(raf ? now() : held); });
    const onTap = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest('a,button')) return;
      const t = raf ? now() : held, nx = (Math.floor(t / CY) + 1) % n, r = el.getBoundingClientRect();
      tap = { x: e.clientX - r.left, y: e.clientY - r.top, cyc: nx || n }; jump(nx);
    };
    const onDot = dots.map((_, j) => () => { tap = null; jump(j); });
    layout(); reduce ? still(0) : R(0);
    io.observe(el); ro.observe(el); el.addEventListener('click', onTap); document.addEventListener('visibilitychange', vis);
    dots.forEach((d, j) => d.addEventListener('click', onDot[j]));
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); el.removeEventListener('click', onTap); document.removeEventListener('visibilitychange', vis); dots.forEach((d, j) => d.removeEventListener('click', onDot[j])); };
  }, [kit, shots, rtl]);

  // the bar, header and menu are see-through over the hero until the visitor scrolls (ADR-104)
  useEffect(() => {
    const html = document.documentElement, hdr = document.querySelector<HTMLElement>('.m-header');
    if (!hdr) return;
    const size = () => html.style.setProperty('--hdr-h', `${hdr.offsetHeight}px`), scroll = () => hdr.classList.toggle('hdr-solid', window.scrollY > 40);
    html.classList.add('hdr-over-motion', 'hdr-over-light', 'hdr-over-pale'); size(); scroll();
    const ro = new ResizeObserver(size); ro.observe(hdr); window.addEventListener('scroll', scroll, { passive: true });
    return () => { html.classList.remove('hdr-over-motion', 'hdr-over-light', 'hdr-over-pale'); html.style.removeProperty('--hdr-h'); hdr.classList.remove('hdr-solid'); ro.disconnect(); window.removeEventListener('scroll', scroll); };
  }, []);

  const P = '/hero-pale/', wide = `${P}${set}-${rtl ? 'ar' : 'fr'}.webp`;
  return (
    <section ref={root} suppressHydrationWarning className={`hmo hmo-spray hmo-light hmp${rtl ? '' : ' hmo-ltr'}`} style={{ ['--hmo-bg' as any]: kit.bg }} aria-label={c.title.join(' ')}>
      <HeroEarly cls={['hdr-over-motion', 'hdr-over-light', 'hdr-over-pale']} lead={null} rtl={rtl} />
      <div className="hmo-stage" aria-hidden>
        <picture><source media="(max-width: 699px)" srcSet={`${P}${set}-phone.webp`} /><img className="hmp-scene" src={wide} alt="" fetchPriority="high" decoding="async" /></picture>
        <canvas className="hmp-back" />
        {shots.map((s, j) => <picture key={s.img}><source media="(max-width: 699px)" srcSet={`${P}${s.img}-m.webp`} /><img className="hmp-bot" src={`${P}${s.img}.webp`} alt="" style={j ? { visibility: 'hidden' } : undefined} fetchPriority={j ? 'low' : 'high'} decoding="async" /></picture>)}
      </div>
      <canvas className="hmo-mist" aria-hidden /><canvas className="hmo-drops" aria-hidden />
      <div className="hmo-fade" aria-hidden />
      <div className="hmo-copy">
        <div className="hmo-body">
          {/* the heading says what the shop sells, then the slogan; on small screens the first line is read, not shown */}
          <h1 className="hmo-h1">
            <span className="hmo-lat">{rtl ? 'أرزن · عطور خليجية بالمغرب' : lang === 'en' ? 'Arzen · Gulf perfumes in Morocco' : 'Arzen · Parfums du Golfe au Maroc'}</span>
            <span className="hmo-ln" aria-hidden />
            <span className="hmo-h">{c.title.map((x) => <span key={x}>{x}</span>)}</span>
          </h1>
          <div className="hmo-tag">{`${shots[0].brand} · ${shots[0].name}`}</div>
          <p className="hmo-hint">{c.sub}</p>
          <Link className="hmo-btn" href={shop}>{c.cta} <i aria-hidden>{rtl ? '←' : '→'}</i></Link>
          <div className="hmo-dots">{shots.map((s, j) => <button key={s.img} type="button" aria-label={s.name} className={j === 0 ? 'on' : ''} />)}</div>
        </div>
      </div>
    </section>
  );
}
