'use client';
/** «الطلبات»: the road of an order in four stops. Drag an order by its photo, or press its button (ADR-132). */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { LiveHelpers, LiveOrder } from '@/server/backoffice/live';
import { Pic, useLive } from './LiveShell';
import { ShipCard } from './ShipCard';
import { waitText } from './Today';
import { ani, calm, dh, flip } from './fx';

type Stage = LiveOrder['stage'];
type Stop = { count: number; moneyMinor: number };
const STOPS = ['جديد', 'مؤكد', 'فالطريق', 'وصل'];

export function Road({ orders: given, stops: givenStops, helpers }: { orders: LiveOrder[]; stops: Stop[]; helpers: LiveHelpers }) {
  const live = useLive(), router = useRouter();
  const [state, setState] = useState({ orders: given, stops: givenStops });
  const [ship, setShip] = useState<LiveOrder | null>(null);
  const [over, setOver] = useState<number | null>(null), [ghost, setGhost] = useState<number | null>(null);
  const road = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!live.waiting()) setState({ orders: given, stops: givenStops }); }, [given, givenStops, live]);
  const firstLook = given[0]?.look;
  useEffect(() => { if (firstLook) live.scene(firstLook, 1, true); }, [firstLook, live]);
  useEffect(() => {
    if (calm()) return;
    // a customer who waits too long: their card moves a little, twice, then rests
    road.current?.querySelectorAll('.od.late').forEach((e) => ani(e, [{ transform: 'none' }, { transform: 'rotate(-1.4deg)' }, { transform: 'rotate(1.4deg)' }, { transform: 'none' }], { duration: 500, delay: 900, iterations: 2 }));
  }, []);

  const move = (s: typeof state, o: LiveOrder, to: Stage) => ({
    orders: [{ ...o, stage: to, late: false, ago: 'دابا' }, ...s.orders.filter((x) => x.id !== o.id)],
    stops: s.stops.map((x, i) => ({ count: x.count + (i === to ? 1 : i === o.stage ? -1 : 0), moneyMinor: x.moneyMinor + (i === to ? o.totalMinor : i === o.stage ? -o.totalMinor : 0) })),
  });
  function show(stage: number) { if (innerWidth <= 820) road.current?.children[stage]?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', inline: 'center', block: 'nearest' }); }
  function advance(o: LiveOrder, to: Stage) {
    const before = state;
    live.scene(o.look, 1, true);
    flip(() => setState((s) => move(s, o, to)));
    show(to);
    live.hold({ key: `order${o.id}`, text: to === 1 ? `تأكد طلب ${o.name}` : `وصل طلب ${o.name}`, call: [to === 1 ? 'admin/orders/confirm' : 'admin/orders/deliver', { orderId: o.id }], undo: () => flip(() => setState(before)) });
  }
  /** True when the order may go to that stop; otherwise it says why. */
  function send(o: LiveOrder, to: Stage) {
    if (to === o.stage) return;
    if (!o.manage) return live.say('ما عندكش الصلاحية باش تحرك هاد الطلب');
    if (to < o.stage) return live.say(o.stage === 1 ? 'الطلب المؤكد ما كيرجعش جديد. تقدر تلغيه من التفاصيل ديالو.' : 'الطلب اللي خرج ما كيرجعش اللور. إلا رفضو الزبون، سجلها من التفاصيل ديالو.');
    if (to === 1) return advance(o, 1);
    if (to === 3 && o.stage === 2) return advance(o, 3);
    if (to === 3 && !o.pickup) return live.say('خاص الطلب يخرج هو الأول، ومن بعد يوصل.');
    setShip(o);
  }

  function drag(e: React.PointerEvent, o: LiveOrder) {
    if (e.button) return;
    e.preventDefault();
    const card = (e.currentTarget as HTMLElement).closest<HTMLElement>('.od')!, r = card.getBoundingClientRect();
    const fly = card.cloneNode(true) as HTMLElement;
    fly.removeAttribute('data-k'); fly.classList.add('fly'); fly.style.cssText = `width:${r.width}px;height:${r.height}px;left:${r.x}px;top:${r.y}px`;
    document.querySelector('.lp')!.append(fly);
    setGhost(o.id); live.scene(o.look, 1, true);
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
    <div className="lp-live lp-orders">
      <div className="lp-bar"><h1>الطلبات</h1><Link href="/admin/orders?view=list">القائمة والبحث</Link></div>
      <div className="lp-road" ref={road}>
        {STOPS.map((t, i) => {
          const list = state.orders.filter((o) => o.stage === i), s = state.stops[i];
          return <section className={`st${over === i ? ' on' : ''}`} data-s={i} key={t} aria-label={t}>
            <h2>{t}<span>{s.count}</span></h2><p>{i === 3 ? 'آخر 14 يوم · ' : ''}{dh(s.moneyMinor)}</p>
            {list.map((o) => <article key={o.id} className={`od${o.late ? ' late' : ''}${ghost === o.id ? ' gh' : ''}`} data-k={'o' + o.id} data-o={o.id}>
              <div className="ph" onPointerDown={(e) => drag(e, o)} title="جرّ الطلب"><Pic look={o.look} size={256} /></div>
              <div className="tx"><b><Link href={`/admin/orders?id=${o.id}`}>{o.name}</Link><u>{dh(o.totalMinor)}</u></b><span>{[o.city, o.pickup ? 'من المتجر' : null].filter(Boolean).join('، ')}</span><span>{waitText(o)}</span>
                {o.manage && i < 3 ? <button type="button" onClick={() => send(o, i === 0 ? 1 : i === 1 ? 2 : 3)}>{i === 0 ? 'أكد الطلب' : i === 1 ? (o.pickup ? 'وجد الطلب' : 'خرّج الطلب') : 'وصل للزبون'}</button> : <Link className="go" href={`/admin/orders?id=${o.id}`}>التفاصيل</Link>}</div>
            </article>)}
            {!list.length && <p className="no">{['ما كاين حتى طلب جديد', 'ما كاين ما يخرج', 'ما كاين والو فالطريق', 'مازال ما وصل والو'][i]}</p>}
            {s.count > list.length && <Link className="lp-rest" href="/admin/orders?view=list">باقي {s.count - list.length} فالقائمة</Link>}
          </section>;
        })}
      </div>
      {ship && <ShipCard order={ship} carriers={helpers.carriers} onClose={() => setShip(null)} onDone={(text) => { const o = ship; setShip(null); flip(() => setState((s) => move(s, o, o.pickup ? 3 : 2))); live.say(text); router.refresh(); }} />}
    </div>
  );
}
