'use client';
/** The orders list with a box on each row: confirm, set aside or delete many at once (ADR-142). Each order goes through its own usual route. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { OrderTalk } from '@/lib/order-wa';
import { useStaffApi } from './Act';
import { ContactLinks } from './ContactLinks';

export interface OrderRow { id: number; number: string; href: string; status: string; label: string; calls: number; name: string; city: string; channel: string; total: string; at: string; talk: OrderTalk; can: ('confirm' | 'unconfirm' | 'delete')[] }
const ACTS = [['confirm', 'أكدهم', 'تأكدو'], ['unconfirm', 'ما تأكدوش', 'تعلمو غير مؤكدين'], ['delete', 'امسحهم', 'تمسحو']] as const;
type ActKey = (typeof ACTS)[number][0];

export function OrderRows({ rows, manage }: { rows: OrderRow[]; manage: boolean }) {
  const call = useStaffApi(), router = useRouter();
  const [on, setOn] = useState<number[]>([]), [armed, setArmed] = useState(false), [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<{ ok: string; bad: string[] } | null>(null);
  const free = rows.filter((r) => r.can.length), picked = free.filter((r) => on.includes(r.id));
  const toggle = (id: number) => { setArmed(false); setSaid(null); setOn((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id])); };
  async function run(k: ActKey, done: string) {
    const list = picked.filter((r) => r.can.includes(k));
    if (k === 'delete' && !armed) { setArmed(true); return; }
    setArmed(false); setSaid(null);
    let n = 0; const bad: string[] = [];
    for (const r of list) {
      setBusy(`${n + bad.length + 1} من ${list.length}`);
      try { await call('POST', `admin/orders/${k}`, { orderId: r.id }); n++; } catch (e) { bad.push(`${r.number}: ${(e as Error).message}`); }
    }
    setBusy(null); setOn([]); setSaid({ ok: `${done}: ${n}`, bad }); router.refresh();
  }
  if (!rows.length) return <>{said && <Said s={said} />}<p className="muted">ما كاين حتى طلب هنا</p></>;
  return (
    <div className="ol">
      {manage && free.length > 0 && <div className="ol-act">
        <label><input type="checkbox" checked={picked.length === free.length} onChange={(e) => { setArmed(false); setOn(e.target.checked ? free.map((r) => r.id) : []); }} />الكل</label>
        {ACTS.map(([k, label, done]) => { const n = picked.filter((r) => r.can.includes(k)).length; return n > 0 && <button key={k} type="button" className={`btn btn-sm ${k === 'delete' ? 'btn-danger' : k === 'confirm' ? 'btn-gold' : 'btn-outline'}`} disabled={!!busy} onClick={() => void run(k, done)}>{k === 'delete' && armed ? `متأكد؟ امسح ${n}` : `${label} (${n})`}</button>; })}
        {armed && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setArmed(false)}>لا</button>}
        {busy && <span role="status">كيتسجل {busy}…</span>}
      </div>}
      {said && <Said s={said} />}
      <div style={{ overflowX: 'auto' }}><table className="table">
        <thead><tr>{manage && <th />}{['الرقم', 'الحالة', 'العميل', 'تواصل', 'المدينة', 'القناة', 'المجموع', 'التاريخ'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id}>
          {manage && <td>{r.can.length > 0 && <input type="checkbox" aria-label={`اختار ${r.number}`} checked={on.includes(r.id)} onChange={() => toggle(r.id)} />}</td>}
          <td><Link href={r.href}><b>{r.number}</b></Link></td><td><span className="status">{r.label}</span>{r.calls > 0 && <small> ما جاوبش ×{r.calls}</small>}</td>
          <td>{r.name}</td><td><ContactLinks o={r.talk} className="ol-ct" /></td><td>{r.city}</td><td>{r.channel}</td><td>{r.total}</td><td>{r.at}</td>
        </tr>)}</tbody>
      </table></div>
    </div>
  );
}
const Said = ({ s }: { s: { ok: string; bad: string[] } }) => <div className={`alert ${s.bad.length ? 'alert-warn' : 'alert-ok'}`} role="status">{s.ok}{s.bad.map((b) => <div key={b}>{b}</div>)}</div>;
