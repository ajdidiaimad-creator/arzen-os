'use client';
/**
 * ADR-130: only inside the back office's store editor (an iframe on the same site, for a signed-in editor). A press on a part of
 * the page opens its editor instead of following links; the editor can also scroll the page to a part. Nothing is loaded for visitors.
 */
import { useEffect } from 'react';

const PARTS: [string, string][] = [['.announce', 'announce'], ['.site-header', 'menu'], ['.site-footer', 'footer']];
const boxOf = (part: string) => document.querySelector<HTMLElement>(PARTS.find(([, k]) => k === part)?.[0] ?? `[data-sec="${CSS.escape(part)}"]`);
const partAt = (el: Element) => {
  for (const [sel, k] of PARTS) if (el.closest(sel)) return k;
  // the winter scene lives in the hero's box
  return el.closest('.hmix-winter') ? 'winter' : el.closest('[data-sec]')?.getAttribute('data-sec') ?? null;
};

export function EditBridge() {
  useEffect(() => {
    if (window.parent === window) return;
    const send = (m: object) => window.parent.postMessage({ arzen: 'edit', ...m }, location.origin);
    const mark = (part: string | null, cls: string) => { document.querySelectorAll('.' + cls).forEach((x) => x.classList.remove(cls)); if (part) boxOf(part === 'winter' && !document.querySelector('[data-sec="winter"] > *') ? 'hero' : part)?.classList.add(cls); };
    const click = (e: MouseEvent) => {
      const el = e.target as Element;
      if (el.closest('.hmix-tabs')) return; // the two scenes can still be compared
      e.preventDefault(); e.stopPropagation();
      const part = partAt(el);
      if (part) { mark(part, 'ed-on'); send({ part }); }
    };
    const over = (e: MouseEvent) => mark(partAt(e.target as Element), 'ed-hover');
    const stop = (e: Event) => e.preventDefault();
    const heard = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== window.parent || e.data?.arzen !== 'show') return;
      const part = String(e.data.part); mark(part, 'ed-on');
      if (part === 'winter') document.querySelectorAll<HTMLButtonElement>('.hmix-tabs button')[1]?.click();
      const b = boxOf(part === 'winter' ? 'hero' : part);
      if (b) window.scrollTo({ top: Math.max(0, b.getBoundingClientRect().top + scrollY - (part === 'hero' || part === 'winter' ? 200 : 80)), behavior: e.data.jump ? 'instant' : 'smooth' });
    };
    const css = document.createElement('style');
    css.textContent = '[data-sec]{position:relative}.ed-hover{outline:2px dashed #C3A16A;outline-offset:-2px;cursor:pointer}.ed-on{outline:3px solid #C3A16A!important;outline-offset:-3px}.consent,.chat-fab,.chat-box{display:none!important}[data-reveal]{opacity:1!important;transform:none!important}';
    document.head.append(css);
    document.addEventListener('click', click, true); document.addEventListener('mouseover', over); document.addEventListener('submit', stop, true); window.addEventListener('message', heard);
    // parts the store leaves out today (nothing to show in them yet): the editor says so instead of looking broken
    const gone = [...document.querySelectorAll<HTMLElement>('[data-sec]')].filter((x) => !x.firstElementChild && !(x.dataset.sec === 'winter' && document.querySelector('.hmix-winter'))).map((x) => x.dataset.sec);
    send({ ready: true, gone });
    return () => { css.remove(); document.removeEventListener('click', click, true); document.removeEventListener('mouseover', over); document.removeEventListener('submit', stop, true); window.removeEventListener('message', heard); };
  }, []);
  return null;
}
