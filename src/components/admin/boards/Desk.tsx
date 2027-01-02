'use client';
/** ADR-138: quick changes on the orders board and the perfume wall wait five seconds with «رجّعها» before they are really sent. */
import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { imgAt } from '@/lib/img';
import type { Look } from '@/server/backoffice/boards';
import { useCsrf, useStaffApi } from '../Act';

/** A change that can still be taken back. The same `key` replaces the waiting one; an empty `call` just drops it. */
export interface Held { key: string; text: string; call: [path: string, body: Record<string, unknown>] | null; undo: () => void }
interface DeskApi { hold: (h: Held) => void; say: (text: string) => void; /** Is a change waiting: any, or the one with this key. */ waiting: (key?: string) => boolean }
const Ctx = createContext<DeskApi | null>(null);
export const useDesk = () => useContext(Ctx)!;
const WAIT = 5000;

/** The perfume itself: a campaign photo fills its box, a photo on white stands on a light wall of the perfume's colour. */
export function Pic({ look, size = 384 }: { look: Look; size?: 256 | 384 | 640 | 828 | 1200 }) {
  return <span className={`bd-pic${look.cut ? ' cut' : ''}`} style={{ '--c': look.a } as React.CSSProperties}>{look.pic && <img src={imgAt(look.pic, size)} alt="" loading="lazy" decoding="async" draggable={false} />}</span>;
}

/** It stands around every page, so a change made on a board is still sent, or its refusal told, after going to another page. */
export function Desk({ children }: { children: React.ReactNode }) {
  const router = useRouter(), staff = useStaffApi(), csrf = useCsrf();
  const held = useRef<(Held & { timer: number }) | null>(null);
  const [toast, setToast] = useState<{ text: string; undo: boolean; n: number } | null>(null);

  const say = useCallback((text: string) => setToast({ text, undo: false, n: Date.now() }), []);
  const commit = useCallback(async () => {
    const h = held.current;
    if (!h) return;
    clearTimeout(h.timer); held.current = null;
    setToast((t) => (t?.undo ? null : t));
    if (!h.call) return;
    try { await staff('POST', h.call[0], h.call[1]); } catch (e) { h.undo(); say((e as Error).message); }
    if (!held.current) router.refresh();
    // `staff` is a new function on every render; the token inside it does not change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, say]);
  const hold = useCallback((h: Held) => {
    const prev = held.current;
    if (prev?.key === h.key) { clearTimeout(prev.timer); h = { ...h, undo: prev.undo }; } else if (prev) void commit();
    if (!h.call) { held.current = null; setToast(null); return; }
    held.current = { ...h, timer: window.setTimeout(() => void commit(), WAIT) };
    setToast({ text: h.text, undo: true, n: Date.now() });
  }, [commit]);
  const undo = () => { const h = held.current; if (!h) return; clearTimeout(h.timer); held.current = null; setToast(null); h.undo(); router.refresh(); };
  useEffect(() => {
    if (!toast || toast.undo) return;
    const id = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(id);
  }, [toast]);
  // closing the page, or going to another app (WhatsApp, the phone), sends the waiting change at once
  useEffect(() => {
    const send = () => {
      const h = held.current;
      if (!h?.call) return;
      clearTimeout(h.timer); held.current = null; setToast(null);
      void fetch('/api/' + h.call[0], { method: 'POST', keepalive: true, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'x-lang': 'ar', 'x-csrf': csrf ?? '' }, body: JSON.stringify(h.call[1]) })
        .then((r) => r.json()).then((j) => { if (!j.ok) { h.undo(); say(j.error?.message ?? 'ما تسجلاتش، عاودها'); } router.refresh(); }).catch(() => { h.undo(); say('ما تسجلاتش، عاودها'); });
    };
    const hide = () => { if (document.hidden) send(); };
    addEventListener('pagehide', send); document.addEventListener('visibilitychange', hide);
    return () => { removeEventListener('pagehide', send); document.removeEventListener('visibilitychange', hide); };
  }, [csrf, router, say]);

  const desk = useMemo<DeskApi>(() => ({ hold, say, waiting: (key) => (key ? held.current?.key === key : !!held.current) }), [hold, say]);
  return (
    <Ctx.Provider value={desk}>
      {children}
      <div className="bd-toast" role="status" hidden={!toast} key={toast?.n}>{toast && <><span>{toast.text}</span>{toast.undo && <button type="button" onClick={undo}>رجّعها</button>}</>}</div>
    </Ctx.Provider>
  );
}
