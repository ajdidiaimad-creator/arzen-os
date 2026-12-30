'use client';
/** «عيط دابا» (ADR-143): who to call now, the longest wait first, and when to try the others again. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { BoardOrder } from '@/server/backoffice/boards';
import { ContactLinks } from '../ContactLinks';
import { talkOf } from './Road';
import { Pic, useDesk } from './Desk';
import { dh, flip, missed, waitText } from './fx';
import { isDue, useDue } from './useDue';

export function Calls({ orders: given, start }: { orders: BoardOrder[]; start: number }) {
  const desk = useDesk(), router = useRouter();
  const [orders, setOrders] = useState(given);
  useEffect(() => { if (!desk.waiting()) setOrders(given); }, [given, desk]);
  const now = useDue(orders, start, desk.say);
  const due = orders.filter((o) => isDue(o, now)), later = orders.filter((o) => !isDue(o, now));
  function out(o: BoardOrder, route: string, text: string) {
    const before = orders;
    flip(() => setOrders((v) => v.filter((x) => x.id !== o.id)));
    desk.hold({ key: route === 'no-answer' ? `call${o.id}-${o.calls}` : `order${o.id}`, text, call: [`admin/orders/${route}`, { orderId: o.id }], undo: () => flip(() => setOrders(before)) });
  }
  const card = (o: BoardOrder, k: 'due' | 'later') => <article key={o.id} className="od" data-k={'o' + o.id} data-o={o.id}>
    <div className="ph" style={{ cursor: 'auto' }}><Pic look={o.look} size={256} /></div>
    <div className="tx"><b><Link href={`/admin/orders?id=${o.id}`}>{o.name}</Link><u>{dh(o.totalMinor)}</u></b>
      <span>{o.lines.map((l) => `${l.name} × ${l.qty}`).join('، ')}</span><span>{[o.city, o.address].filter(Boolean).join('، ')}</span>
      <span>{k === 'later' ? <strong>عيط {o.next}</strong> : waitText(o)}{o.calls > 0 && <em> · {missed(o.calls)}</em>}</span></div>
    <ContactLinks className="ac big" o={talkOf(o)} />
    {o.manage && <div className="ac"><button type="button" onClick={() => out(o, 'confirm', `تأكد طلب ${o.name}`)}>تأكد</button><button type="button" onClick={() => out(o, 'no-answer', `${o.name} ما جاوبش`)}>ما جاوبش</button><button type="button" onClick={() => out(o, 'unconfirm', `طلب ${o.name} ما تأكدش`)}>ما تأكدش</button></div>}
  </article>;
  return (
    <div className="bd-orders bd-calls">
      <div className="bd-bar"><h1>عيط دابا</h1><button type="button" className="btn btn-ghost btn-sm" onClick={() => router.refresh()}>حدّث</button><Link className="btn btn-outline btn-sm" href="/admin/orders">الأعمدة</Link></div>
      {due.length ? <div className="bd-cl">{due.map((o) => card(o, 'due'))}</div> : <p className="bd-none">{later.length ? 'ما كاين حتى واحد تعيط ليه دابا' : 'ما كاين حتى طلب كيتسنى مكالمة'}</p>}
      {later.length > 0 && <><h2>من بعد</h2><div className="bd-cl">{later.map((o) => card(o, 'later'))}</div></>}
    </div>
  );
}
