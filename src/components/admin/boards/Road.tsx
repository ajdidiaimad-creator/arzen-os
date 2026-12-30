'use client';
/** «الطلبات»: the road of an order in four stops. Drag an order by its photo, or press its button (ADR-138). */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useEffect, useRef, useState } from 'react';
import type { BoardHelpers, BoardOrder } from '@/server/backoffice/boards';
import type { OrderTalk } from '@/lib/order-wa';
import { usePulse } from '../AdminNav';
import { ContactLinks } from '../ContactLinks';
import { Pic, useDesk } from './Desk';
import { ShipCard } from './ShipCard';
import { isDue, useDue } from './useDue';
import { ani, calm, dh, flip, missed, waitText } from './fx';

type Stage = BoardOrder['stage'];
type Stop = { count: number; moneyMinor: number };
const STOPS = ['جديد', 'مؤكد', 'فالطريق', 'وصل'];

export const talkOf = (o: BoardOrder): OrderTalk => ({ phone: o.phone, name: o.name, number: o.number, open: o.stage === 0, calls: o.calls, items: o.lines, totalMinor: o.totalMinor, place: o.pickup ? null : [o.city, o.address].filter(Boolean).join('، '), link: o.link });

export function Road({ orders: given, stops: givenStops, helpers, start }: { orders: BoardOrder[]; stops: Stop[]; helpers: BoardHelpers; start: number }) {
  const desk = useDesk(), router = useRouter();
  const [state, setState] = useState({ orders: given, stops: givenStops });
  const [ship, setShip] = useState<BoardOrder | null>(null);
  const [over, setOver] = useState<number | null>(null), [ghost, setGhost] = useState<number | null>(null);
  const road = useRef<HTMLDivElement>(null);
  const now = useDue(state.orders, start, desk.say), due = state.orders.filter((o) => isDue(o, now)).length;
  useEffect(() => { if (!desk.waiting()) setState({ orders: given, stops: givenStops }); }, [given, givenStops, desk]);
  // a new order while the board is open: the board brings it in by itself
  const fresh = usePulse(null)?.ordersNew ?? null, seen = useRef<number | null>(null);
  useEffect(() => {
    // fewer than before: a customer answered from their link, or someone else did
    if (fresh != null && seen.current != null && fresh !== seen.current && !desk.waiting()) { if (fresh > seen.current) desk.say('وصل طلب جديد'); router.refresh(); }
    seen.current = fresh;
  }, [fresh, desk, router]);
  useEffect(() => {
    if (calm()) return;
    // a customer who waits too long: their card moves a little, twice, then rests
    road.current?.querySelectorAll('.od.late').forEach((e) => ani(e, [{ transform: 'none' }, { transform: 'rotate(-1.4deg)' }, { transform: 'rotate(1.4deg)' }, { transform: 'none' }], { duration: 500, delay: 900, iterations: 2 }));
  }, []);

  const move = (s: typeof state, o: BoardOrder, to: Stage) => ({
    orders: [{ ...o, stage: to, late: false, unconfirmed: false, ago: 'دابا' }, ...s.orders.filter((x) => x.id !== o.id)],
    stops: s.stops.map((x, i) => ({ count: x.count + (i === to ? 1 : i === o.stage ? -1 : 0), moneyMinor: x.moneyMinor + (i === to ? o.totalMinor : i === o.stage ? -o.totalMinor : 0) })),
  });
  function show(stage: number) { if (innerWidth <= 820) road.current?.children[stage]?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', inline: 'center', block: 'nearest' }); }
  function advance(o: BoardOrder, to: Stage) {
    const before = state;
    flip(() => setState((s) => move(s, o, to)));
    show(to);
    desk.hold({ key: `order${o.id}`, text: to === 1 ? `تأكد طلب ${o.name}` : `وصل طلب ${o.name}`, call: [to === 1 ? 'admin/orders/confirm' : 'admin/orders/deliver', { orderId: o.id }], undo: () => flip(() => setState(before)) });
  }
  /** «ما تأكدش»: a new order goes aside; a confirmed one comes back to the first stop, aside too. */
  function unconfirm(o: BoardOrder) {
    const before = state, aside = { ...o, stage: 0 as Stage, status: 'awaiting_confirmation', late: false, unconfirmed: true };
    flip(() => setState((s) => (o.stage === 0 ? { ...s, orders: s.orders.map((x) => (x.id === o.id ? aside : x)) } : { ...move(s, o, 0), orders: [aside, ...s.orders.filter((x) => x.id !== o.id)] })));
    if (o.stage) show(0);
    desk.hold({ key: `order${o.id}`, text: `طلب ${o.name} ما تأكدش`, call: ['admin/orders/unconfirm', { orderId: o.id }], undo: () => flip(() => setState(before)) });
  }
  function noAnswer(o: BoardOrder) {
    const before = state;
    setState((s) => ({ ...s, orders: s.orders.map((x) => (x.id === o.id ? { ...x, calls: x.calls + 1, late: false, nextAt: new Date(Date.now() + 7200000).toISOString(), next: null } : x)) }));
    // a key of its own: a second call, or a decision right after, never drops this one
    desk.hold({ key: `call${o.id}-${o.calls}`, text: `${o.name} ما جاوبش. رسالة واتساب واجدة فالبطاقة ديالو`, call: ['admin/orders/no-answer', { orderId: o.id }], undo: () => setState(before) });
  }
  function drop(o: BoardOrder) {
    const before = state;
    flip(() => setState((s) => ({ orders: s.orders.filter((x) => x.id !== o.id), stops: s.stops.map((x, i) => (i === o.stage ? { count: x.count - 1, moneyMinor: x.moneyMinor - o.totalMinor } : x)) })));
    desk.hold({ key: `order${o.id}`, text: `تمسح طلب ${o.name}`, call: ['admin/orders/delete', { orderId: o.id }], undo: () => flip(() => setState(before)) });
  }
  const back = (o: BoardOrder) => o.stage === 1 && ['confirmed', 'reserved', 'awaiting_confirmation', 'created'].includes(o.status);
  /** True when the order may go to that stop; otherwise it says why. */
  function send(o: BoardOrder, to: Stage) {
    if (to === o.stage) return;
    if (!o.manage) return desk.say('ما عندكش الصلاحية باش تحرك هاد الطلب');
    if (to === 0 && back(o)) return unconfirm(o);
    if (to < o.stage) return desk.say(o.stage === 1 ? 'هاد الطلب بدا كيتجهز، ما كيرجعش جديد. تقدر تلغيه من التفاصيل ديالو.' : 'الطلب اللي خرج ما كيرجعش اللور. إلا رفضو الزبون، سجلها من التفاصيل ديالو.');
    if (to === 1) return advance(o, 1);
    if (to === 3 && o.stage === 2) return advance(o, 3);
    if (to === 3 && !o.pickup) return desk.say('خاص الطلب يخرج هو الأول، ومن بعد يوصل.');
    setShip(o);
  }

  function drag(e: React.PointerEvent, o: BoardOrder) {
    if (e.button) return;
    e.preventDefault();
    const card = (e.currentTarget as HTMLElement).closest<HTMLElement>('.od')!, r = card.getBoundingClientRect();
    const fly = card.cloneNode(true) as HTMLElement;
    fly.removeAttribute('data-k'); fly.classList.add('fly'); fly.style.cssText = `width:${r.width}px;height:${r.height}px;left:${r.x}px;top:${r.y}px`;
    document.querySelector('.admin')!.append(fly);
    setGhost(o.id);
    let to: number | null = null, edge = 0;
    const x0 = e.clientX, y0 = e.clientY;
    const roll = window.setInterval(() => { if (edge) road.current?.scrollBy({ left: edge }); }, 16);
    const mv = (v: PointerEvent) => {
      fly.style.translate = `${v.clientX - x0}px ${v.clientY - y0}px`;
      const s = document.elementFromPoint(v.clientX, v.clientY)?.closest<HTMLElement>('.st');
      to = s ? Number(s.dataset.s) : null; setOver(to);
      edge = innerWidth > 820 ? 0 : v.clientX < 34 ? -12 : v.clientX > innerWidth - 34 ? 12 : 0;
    };
    const up = (v: PointerEvent) => {
      clearInterval(roll);
      removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      const a = fly.getBoundingClientRect(); fly.remove(); setGhost(null); setOver(null);
      if (v.type === 'pointerup' && to !== null) send(o, to as Stage);
      requestAnimationFrame(() => {
        const n = road.current?.querySelector(`[data-o="${o.id}"]`), b = n?.getBoundingClientRect();
        if (!n || !b) return;
        n.getAnimations().forEach((x) => x.cancel());
        ani(n, [{ transform: `translate(${a.x - b.x}px,${a.y - b.y}px)` }, {}], { duration: 420 });
      });
    };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  }

  return (
    <div className="bd-orders">
      <div className="bd-bar"><h1>الطلبات</h1>{due > 0 && <Link className="btn btn-gold btn-sm" href="/admin/orders?view=calls">عيط دابا ({due})</Link>}<Link className="btn btn-outline btn-sm" href="/admin/orders?view=list">القائمة والبحث</Link></div>
      <div className="bd-road" ref={road}>
        {STOPS.map((t, i) => {
          const list = state.orders.filter((o) => o.stage === i).sort((a, b) => Number(a.unconfirmed) - Number(b.unconfirmed)), s = state.stops[i];
          return <section className={`st${over === i ? ' on' : ''}`} data-s={i} key={t} aria-label={t}>
            <h2>{t}<span>{s.count}</span></h2><p>{i === 3 ? 'آخر 14 يوم · ' : ''}{dh(s.moneyMinor)}</p>
            {list.map((o, k) => <Fragment key={o.id}>
            {o.unconfirmed && !list[k - 1]?.unconfirmed && <h3 className="un">ما تأكدوش<Link href="/admin/orders?view=list&status=unconfirmed">شوفهم كاملين</Link></h3>}
            <article className={`od${o.late ? ' late' : ''}${o.unconfirmed ? ' off' : ''}${ghost === o.id ? ' gh' : ''}`} data-k={'o' + o.id} data-o={o.id}>
              <div className="ph" onPointerDown={(e) => drag(e, o)} title="جرّ الطلب"><Pic look={o.look} size={256} /></div>
              <div className="tx"><b><Link href={`/admin/orders?id=${o.id}`}>{o.name}</Link><u>{dh(o.totalMinor)}</u></b><span>{[o.city, o.pickup ? 'من المتجر' : null].filter(Boolean).join('، ')}</span><span>{waitText(o)}{i === 0 && o.calls > 0 && <em> · {missed(o.calls)}</em>}</span>{i === 0 && !o.unconfirmed && o.next && !isDue(o, now) && <span>عيط {o.next}</span>}{i === 1 && o.byCustomer && <span className="yes">الزبون أكد بيدو</span>}
                {o.manage && i < 3 ? <button type="button" className="btn btn-outline btn-sm" onClick={() => send(o, i === 0 ? 1 : i === 1 ? 2 : 3)}>{i === 0 ? 'أكد الطلب' : i === 1 ? (o.pickup ? 'وجد الطلب' : 'خرّج الطلب') : 'وصل للزبون'}</button> : <Link className="btn btn-ghost btn-sm" href={`/admin/orders?id=${o.id}`}>التفاصيل</Link>}</div>
              <ContactLinks className="ac" o={talkOf(o)} />
              {o.manage && i === 0 && <div className="ac"><button type="button" onClick={() => noAnswer(o)}>ما جاوبش</button>{!o.unconfirmed && <button type="button" onClick={() => unconfirm(o)}>ما تأكدش</button>}<button type="button" className="del" onClick={() => drop(o)}>امسح</button></div>}
              {o.manage && back(o) && <div className="ac"><button type="button" onClick={() => unconfirm(o)}>رجعو غير مؤكد</button></div>}
            </article></Fragment>)}
            {!list.length && <p className="no">{['ما كاين حتى طلب جديد', 'ما كاين ما يخرج', 'ما كاين والو فالطريق', 'مازال ما وصل والو'][i]}</p>}
            {s.count > list.length && <Link className="bd-rest" href="/admin/orders?view=list">باقي {s.count - list.length} فالقائمة</Link>}
          </section>;
        })}
      </div>
      {ship && <ShipCard order={ship} carriers={helpers.carriers} onClose={() => setShip(null)} onDone={(text) => { const o = ship; setShip(null); flip(() => setState((s) => move(s, o, o.pickup ? 3 : 2))); desk.say(text); router.refresh(); }} />}
    </div>
  );
}
