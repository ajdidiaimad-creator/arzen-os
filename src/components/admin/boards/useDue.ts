'use client';
import { useEffect, useRef, useState } from 'react';
import type { BoardOrder } from '@/server/backoffice/boards';

/** Waits for a call now: a new order nobody called yet, or one whose next call has come. */
export const isDue = (o: BoardOrder, now: number) => o.stage === 0 && !o.unconfirmed && (!o.nextAt || Date.parse(o.nextAt) <= now);
/** The time, from the server first so that both sides draw the same page, then every half minute. Tells when the time of a call comes. */
export function useDue(orders: BoardOrder[], start: number, say: (text: string) => void): number {
  const [now, setNow] = useState(start), last = useRef(start), list = useRef(orders);
  useEffect(() => { list.current = orders; }, [orders]);
  useEffect(() => {
    const id = setInterval(() => {
      const t = Date.now(), come = list.current.filter((o) => o.nextAt && Date.parse(o.nextAt) > last.current && isDue(o, t));
      last.current = t; setNow(t);
      if (come.length) say(come.length === 1 ? `دابا وقت تعيط لـ ${come[0].name}` : `دابا وقت تعيط لـ ${come.length} زبناء`);
    }, 30000);
    return () => clearInterval(id);
  }, [say]);
  return now;
}
