/** Motion of the orders board and the perfume wall (ADR-138). Everything stands still for people who asked their device for less motion. */
import { flushSync } from 'react-dom';

export const calm = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE = 'cubic-bezier(.2,.8,.2,1)';
export const ani = (el: Element | null | undefined, frames: Keyframe[], o: KeyframeAnimationOptions = {}): Promise<unknown> =>
  !el || calm() ? Promise.resolve() : el.animate(frames, { duration: 480, easing: EASE, ...o }).finished.catch(() => {});

/** Runs a state change and lets every element with `data-k` glide from where it was to where it is now. */
export function flip(change: () => void) {
  const was = new Map([...document.querySelectorAll<HTMLElement>('[data-k]')].map((e) => [e.dataset.k!, e.getBoundingClientRect()]));
  flushSync(change);
  document.querySelectorAll<HTMLElement>('[data-k]').forEach((e) => {
    const a = was.get(e.dataset.k!), b = e.getBoundingClientRect();
    // far outside the screen: nobody sees it move
    if (b.bottom < -300 || b.top > innerHeight + 300) return;
    if (!a) ani(e, [{ opacity: 0, transform: 'scale(.9)' }, {}]);
    else if (b.width && a.width && (a.x !== b.x || a.y !== b.y || a.width !== b.width))
      ani(e, [{ transformOrigin: '0 0', transform: `translate(${a.x - b.x}px,${a.y - b.y}px) scale(${a.width / b.width},${a.height / b.height})` }, { transformOrigin: '0 0' }], { duration: 620 });
  });
}

/** The clip that makes a full-screen perfume grow out of (or go back into) its tile. */
export const clipOf = (r: DOMRect) => `inset(${Math.max(0, r.top)}px ${Math.max(0, innerWidth - r.right)}px ${Math.max(0, innerHeight - r.bottom)}px ${Math.max(0, r.left)}px)`;
export const dh = (minor: number) => `${(minor / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })} د`;
export const left = (n: number) => (n > 1e6 ? 'ديما كاين' : n > 0 ? `باقي ${n}` : 'سالا');
export const missed = (n: number) => (n === 1 ? 'ما جاوبش مرة' : n === 2 ? 'ما جاوبش مرتين' : `ما جاوبش ${n} مرات`);
export const waitText = (o: { late: boolean; ago: string }) => (o.late ? o.ago.replace('قبل', 'كيتسنى من') : o.ago);
