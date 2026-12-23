'use client';
import Link from '@/components/LLink';
import { useEffect, useState } from 'react';

type Item = { slug: string; name: string; url: string };

/** Home hero: cut-out perfumes floating three at a time; every few seconds the trio changes to the next three.
 * Pauses only under a mouse hover (a tap on a phone must not freeze it). Keeps moving under reduced motion by owner's choice (ADR-027). */
export function HeroRotator({ items, every = 6000 }: { items: Item[]; every?: number }) {
  const [start, setStart] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (items.length <= 3 || paused) return;
    let swap: ReturnType<typeof setTimeout>;
    const t = setInterval(() => {
      setLeaving(true);
      swap = setTimeout(() => { setStart((s) => (s + 3) % items.length); setLeaving(false); }, 650);
    }, every);
    return () => { clearInterval(t); clearTimeout(swap); };
  }, [items.length, every, paused]);
  useEffect(() => { // warm the next trio so it appears without a blink
    for (let k = 3; k < 6; k++) { const it = items[(start + k) % items.length]; if (it) { const im = new Image(); im.src = it.url; } }
  }, [start, items]);
  const trio = [0, 1, 2].map((k) => items[(start + k) % items.length]);
  return (
    <div className={`a-trio a-trio-cut${leaving ? ' is-leaving' : ''}`} onPointerEnter={(e) => { if (e.pointerType === 'mouse') setPaused(true); }} onPointerLeave={() => setPaused(false)}>
      {trio.map((b, k) => (
        <Link key={`${start}-${b.slug}`} href={`/p/${b.slug}`} className={`a-bottle a-b${k}`} aria-label={b.name}>
          <span className="a-cut-in" style={{ animationDelay: `${k * 110}ms` }}><img src={b.url} alt={b.name} /></span>
          <i className="a-shadow" aria-hidden />
        </Link>
      ))}
    </div>
  );
}
