'use client';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import type { Lang } from '@/lib/i18n';

/**
 * Hero "Onyx": a dark stone scene lit by a warm light that follows the visitor's pointer
 * (on touch screens it drifts on its own). The ARZEN mark is engraved in the stone and the
 * light reveals its gold edge. Smoke layers move with slight depth. No perfumes, no figures.
 */
export function HeroLux({ lang }: { lang: Lang }) {
  const ar = lang === 'ar';
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0, tx = 50, ty = 42, x = 50, y = 42, live = false, idle: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      x += (tx - x) * 0.08; y += (ty - y) * 0.08;
      el.style.setProperty('--lx', `${x.toFixed(2)}%`);
      el.style.setProperty('--ly', `${y.toFixed(2)}%`);
      el.style.setProperty('--px', ((x - 50) / 50).toFixed(3));
      el.style.setProperty('--py', ((y - 42) / 50).toFixed(3));
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.05 ? requestAnimationFrame(tick) : 0;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const r = el.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width) * 100; ty = ((e.clientY - r.top) / r.height) * 100;
      if (!live) { live = true; el.classList.add('hz-live'); }
      clearTimeout(idle);
      idle = setTimeout(() => { live = false; el.classList.remove('hz-live'); }, 4000);
      if (!raf) raf = requestAnimationFrame(tick);
    };
    el.addEventListener('pointermove', move);
    return () => { el.removeEventListener('pointermove', move); cancelAnimationFrame(raf); clearTimeout(idle); };
  }, []);

  return (
    <section ref={ref} className="hz" aria-label={ar ? 'ARZEN، عطور خليجية أصلية' : 'ARZEN, parfums originaux du Golfe'}>
      <span className="hz-stone" aria-hidden />
      <span className="hz-smoke s1" aria-hidden /><span className="hz-smoke s2" aria-hidden />
      <span className="hz-light" aria-hidden />
      <div className="hz-stage">
        <span className="hz-kick">{ar ? 'عطور الخليج الأصلية · المغرب' : 'Parfums originaux du Golfe · Maroc'}</span>
        <div className="hz-mark" role="img" aria-label="ARZEN Parfums">
          <span className="hz-engrave" /><span className="hz-gold" /><span className="hz-edge" />
        </div>
        <h1>{ar ? 'الأثر اللي كيبقى من بعدك.' : 'Le sillage qui reste après vous.'}</h1>
        <Link href="/shop" className="hz-btn">{ar ? 'اكتشف المجموعة' : 'Découvrir la collection'}</Link>
      </div>
      <span className="hz-grain" aria-hidden />
      <span className="hz-cue" aria-hidden />
    </section>
  );
}
