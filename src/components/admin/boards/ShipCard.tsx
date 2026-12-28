'use client';
/** «خرّج الطلب»: check each perfume, write the tracking number, and the order goes through packing and shipping in one press. */
import { useEffect, useRef, useState } from 'react';
import type { BoardOrder } from '@/server/backoffice/boards';
import { useStaffApi } from '../Act';
import { Pic } from './Desk';
import { Full } from './Full';
import { dh } from './fx';

export function ShipCard({ order: o, carriers, onClose, onDone }: { order: BoardOrder; carriers: string[]; onClose: () => void; onDone: (text: string) => void }) {
  const staff = useStaffApi();
  const [ok, setOk] = useState<number[]>([]);
  const [lines, setLines] = useState(o.lines);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const status = useRef(o.status), first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus({ preventScroll: true }), []);
  const packed = ['packed'].includes(o.status), all = packed || ok.length === lines.length;
  async function send(f: FormData) {
    if (!all) { setErr('علّم على كل عطر ملي تحطو فالعلبة.'); return; }
    setBusy(true); setErr(null);
    const step = async (route: string, body: Record<string, unknown>, next: string) => { const r = await staff('POST', `admin/orders/${route}`, { orderId: o.id, ...body }); status.current = next; return r; };
    try {
      // each step is kept: if one is refused, the next press goes on from there
      if (['created', 'awaiting_confirmation'].includes(status.current)) await step('confirm', {}, 'confirmed');
      if (['confirmed', 'reserved'].includes(status.current)) {
        // a tombola gift can join the order here (ADR-135): it is shown and checked like the rest before packing
        const list = (await step('pick', {}, 'picking')) as { skuId: number; name: string | null; code: string; qty: number }[];
        const had = new Map<number, number>();
        for (const l of lines) had.set(l.skuId, (had.get(l.skuId) ?? 0) + l.qty);
        const more = list.filter((l) => { const left = had.get(l.skuId) ?? 0; had.set(l.skuId, left - l.qty); return left < l.qty; });
        if (more.length) {
          setLines([...lines, ...more.map((l) => ({ skuId: l.skuId, productId: null, name: l.name ?? l.code, qty: l.qty, priceMinor: 0, stock: 0, look: o.look }))]);
          setErr('تزادت هدية الطومبولا لهاد الطلب. حطها فالعلبة، علّم عليها، وعاود ضغط.'); setBusy(false); return;
        }
      }
      if (status.current === 'picking') {
        const n = new Map<number, number>();
        for (const l of lines) n.set(l.skuId, (n.get(l.skuId) ?? 0) + l.qty);
        await step('pack', { scanned: [...n].map(([skuId, qty]) => ({ skuId, qty })), packaging: [], qcPassed: true }, 'packed');
      }
      if (o.pickup) await step('deliver', {}, 'delivered');
      else {
        const cost = Number(String(f.get('cost') ?? '').replace(',', '.'));
        await step('ship', { carrier: String(f.get('carrier')).trim(), trackingNumber: String(f.get('tracking')).trim(), ...(cost > 0 ? { shippingCostMinor: Math.round(cost * 100) } : {}) }, 'shipped');
      }
      onDone(o.pickup ? `${o.name} خدا الطلب ديالو` : `خرج طلب ${o.name} مع التوصيل`);
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  }
  return (
    <Full look={o.look} label={`خرّج طلب ${o.name}`} back="رجع" onClose={onClose}>
      <form className="bd-card bd-ship" onSubmit={(e) => { e.preventDefault(); void send(new FormData(e.currentTarget)); }}>
        <h2>{o.pickup ? 'وجد الطلب ديال' : 'خرّج الطلب ديال'} {o.name}</h2>
        <p className="s">{[o.city, o.address, o.phone].filter(Boolean).map((x, i) => <span key={i}><bdi>{x}</bdi><br /></span>)}{o.pay === 'cod' || o.pickup ? 'كيخلص' : 'خالص'} {dh(o.totalMinor)}</p>
        <div className="bd-lines">{lines.map((l, i) => { const on = packed || ok.includes(i); return <button key={i} ref={i ? undefined : first} type="button" className="ln" role="checkbox" aria-checked={on} disabled={packed} onClick={() => { setErr(null); setOk((v) => (v.includes(i) ? v.filter((x) => x !== i) : [...v, i])); }}><Pic look={l.look} size={256} /><div><b dir="ltr">{l.name}</b><span>{l.qty > 1 ? `${l.qty} حبات` : 'حبة وحدة'}</span></div><i aria-hidden="true" /></button>; })}</div>
        {!o.pickup && <div className="bd-in two">
          <label>شركة التوصيل<input name="carrier" required minLength={2} maxLength={40} list="bd-carriers" defaultValue={carriers[0] ?? 'amana'} /><datalist id="bd-carriers">{carriers.map((c) => <option key={c} value={c} />)}</datalist></label>
          <label>رقم التتبع<input name="tracking" required minLength={3} maxLength={60} dir="ltr" /></label>
          <label>شحال خلصتي فالتوصيل (إلا بغيتي)<span><input name="cost" inputMode="decimal" /> د</span></label>
        </div>}
        {err && <p className="bd-err" role="alert">{err}</p>}
        <div className="bd-bt"><button className="btn btn-gold" disabled={busy}>{busy ? 'كيتسجل…' : o.pickup ? 'الزبون خداه' : 'خرج مع التوصيل'}</button></div>
      </form>
    </Full>
  );
}
