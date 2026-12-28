'use client';
/** One thing over the whole screen: its photo on one side, a white card on the other. It grows out of the tile that opened it. */
import { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { Look } from '@/server/backoffice/boards';
import { imgSet } from '@/lib/img';
import { ani, clipOf } from './fx';

export function Full({ look, label, back, onClose, from, children }: { look: Look; label: string; back: string; onClose: () => void; from?: () => Element | null | undefined; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null), closing = useRef(false);
  const close = useRef(onClose), origin = useRef(from);
  close.current = onClose; origin.current = from;
  async function shut() {
    if (closing.current) return;
    closing.current = true;
    const t = origin.current?.();
    if (t) t.scrollIntoView({ block: 'nearest' });
    await ani(box.current, t ? [{ clipPath: 'inset(0)' }, { clipPath: clipOf(t.getBoundingClientRect()) }] : [{}, { opacity: 0 }], { duration: t ? 460 : 220 });
    close.current();
    ((t?.querySelector('[data-open]') ?? t) as HTMLElement | undefined)?.focus?.({ preventScroll: true });
  }
  useLayoutEffect(() => {
    const t = origin.current?.();
    if (t) {
      ani(box.current, [{ clipPath: clipOf(t.getBoundingClientRect()) }, { clipPath: 'inset(0)' }], { duration: 620 });
      ani(box.current?.querySelector('.bd-card'), [{ opacity: 0, transform: 'translateY(50px)' }, { opacity: 0, transform: 'translateY(50px)', offset: 0.35 }, {}], { duration: 760 });
    } else ani(box.current, [{ opacity: 0 }, {}], { duration: 260 });
  }, []);
  useEffect(() => {
    const el = box.current!, prev = document.activeElement as HTMLElement | null, page = el.parentElement!;
    const others = [...page.children].filter((c) => c !== el && !c.classList.contains('bd-toast')) as HTMLElement[];
    others.forEach((c) => { c.inert = true; });
    if (!el.contains(document.activeElement)) el.querySelector<HTMLElement>('.bd-x')?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') void shut(); };
    document.addEventListener('keydown', key);
    return () => { others.forEach((c) => { c.inert = false; }); document.removeEventListener('keydown', key); if (prev?.isConnected) prev.focus({ preventScroll: true }); };
  }, []);
  return createPortal(
    <div className="bd-full" role="dialog" aria-modal="true" aria-label={label} ref={box}>
      <div className={`bd-photo${look.cut ? ' cut' : ''}`} style={{ '--c': look.a } as React.CSSProperties} aria-hidden="true">{look.pic && <img {...imgSet(look.pic, '(max-width:820px) 100vw, 60vw', 1200)} alt="" draggable={false} />}</div>
      <button type="button" className="bd-x btn btn-outline" onClick={() => void shut()}>{back}</button>
      {children}
    </div>, document.querySelector('.admin')!);
}
