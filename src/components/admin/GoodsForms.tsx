'use client';
/** Goods picked line by line, without typing JSON: a customer return, a transfer between branches, a stock count. */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { newKey } from '../api';
import { useStaffApi } from './Act';

function useSend() {
  const call = useStaffApi();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  async function send(route: string, body: any, ok: string): Promise<boolean> {
    setBusy(true); setMsg(null);
    try { await call('POST', route, body); setMsg({ ok: true, t: ok }); router.refresh(); return true; }
    catch (e: any) { setMsg({ ok: false, t: e.message }); return false; }
    finally { setBusy(false); }
  }
  return { busy, setMsg, send, note: msg && <div className={`alert ${msg.ok ? 'alert-ok' : 'alert-error'}`} role="status">{msg.t}</div> };
}

const CONDITION = [['sealed', 'مسدود'], ['opened', 'محلول'], ['damaged', 'مكسور']] as const;
const WHERE = [['restock', 'يرجع للبيع'], ['quarantine', 'للفحص'], ['destroy', 'إتلاف']] as const;

export function ReturnForm({ orderId, lines }: { orderId: number; lines: { id: number; name: string; qty: number; /** already returned */ back: number; total: number }[] }) {
  const { busy, setMsg, send, note } = useSend();
  const [key, setKey] = useState(newKey);
  const [rows, setRows] = useState<Record<number, { qty: number; condition: string; disposition: string }>>({});
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState('');
  const [armed, setArmed] = useState(false);
  const of = (id: number) => rows[id] ?? { qty: 0, condition: 'sealed', disposition: 'restock' };
  const set = (id: number, v: Partial<{ qty: number; condition: string; disposition: string }>) => { setArmed(false); setRows({ ...rows, [id]: { ...of(id), ...v } }); };
  const chosen = lines.filter((l) => of(l.id).qty > 0);
  const refund = chosen.reduce((s, l) => s + Math.round((l.total * of(l.id).qty) / l.qty), 0);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!chosen.length) { setMsg({ ok: false, t: 'حدد شحال من قطعة رجعات' }); return; }
    if (!armed) { setArmed(true); return; }
    if (await send('admin/orders/return', { orderId, lines: chosen.map((l) => ({ orderLineId: l.id, ...of(l.id) })), reason, refundMethod: method, idempotencyKey: key }, 'تسجل المرتجع ✓')) { setRows({}); setReason(''); setKey(newKey()); }
    setArmed(false);
  }
  if (!lines.some((l) => l.qty > l.back)) return null;
  return (
    <form className="stack" onSubmit={submit}>
      <h3 style={{ margin: 0 }}>تسجيل مرتجع</h3>
      <div>{lines.filter((l) => l.qty > l.back).map((l) => <div key={l.id} className="lf-row">
        <span>{l.name}</span>
        <select className="input" aria-label={`الكمية المرتجعة: ${l.name}`} value={of(l.id).qty} onChange={(e) => set(l.id, { qty: Number(e.target.value) })}>{Array.from({ length: l.qty - l.back + 1 }, (_, i) => <option key={i} value={i}>{i === 0 ? 'ما رجعش' : `${i} من ${l.qty - l.back}`}</option>)}</select>
        <select className="input" aria-label={`الحالة: ${l.name}`} value={of(l.id).condition} onChange={(e) => set(l.id, { condition: e.target.value, disposition: e.target.value === 'sealed' ? 'restock' : e.target.value === 'opened' ? 'quarantine' : 'destroy' })}>{CONDITION.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        <select className="input" aria-label={`فين تمشي: ${l.name}`} value={of(l.id).disposition} onChange={(e) => set(l.id, { disposition: e.target.value })}>{WHERE.filter(([v]) => v !== 'restock' || of(l.id).condition === 'sealed').map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
      </div>)}</div>
      <div className="form-grid">
        <label className="field">السبب<input className="input" required minLength={3} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
        <label className="field">طريقة الاسترداد<select className="input" required value={method} onChange={(e) => setMethod(e.target.value)}><option value="">—</option><option value="cash">نقدًا</option><option value="bank">تحويل</option><option value="credit">رصيد</option><option value="none">بدون</option></select></label>
      </div>
      <div className="row"><button className={`btn btn-sm ${armed ? 'btn-danger' : 'btn-outline'}`} disabled={busy}>{busy ? '…' : armed ? `تأكيد المرتجع: ${(refund / 100).toLocaleString('en-US')} درهم` : 'تسجيل مرتجع'}</button>{armed && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setArmed(false)}>إلغاء</button>}</div>
      {note}
    </form>
  );
}

export function TransferForm({ branches, skus }: { branches: [number, string][]; skus: [number, string][] }) {
  const { busy, setMsg, send, note } = useSend();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [rows, setRows] = useState([{ sku: '', qty: '1' }]);
  const set = (i: number, v: Partial<{ sku: string; qty: string }>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...v } : r)));
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (from === to) { setMsg({ ok: false, t: 'اختار فرعين مختلفين' }); return; }
    if (await send('admin/inventory/transfer', { fromBranchId: Number(from), toBranchId: Number(to), lines: rows.map((r) => ({ skuId: Number(r.sku), qty: Number(r.qty) })) }, 'تسجل التحويل ✓ كليكي «إرسال» ملي تخرج السلعة')) setRows([{ sku: '', qty: '1' }]);
  }
  const branch = (label: string, v: string, on: (x: string) => void) => <label className="field">{label}<select className="input" required value={v} onChange={(e) => on(e.target.value)}><option value="">—</option>{branches.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></label>;
  return (
    <form className="stack" onSubmit={submit}>
      <div className="form-grid">{branch('من', from, setFrom)}{branch('إلى', to, setTo)}</div>
      <div>{rows.map((r, i) => <div key={i} className="lf-row">
        <select className="input" required aria-label="المنتج" value={r.sku} onChange={(e) => set(i, { sku: e.target.value })}><option value="">اختار المنتج…</option>{skus.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select>
        <input className="input" type="number" min={1} required aria-label="الكمية" value={r.qty} onChange={(e) => set(i, { qty: e.target.value })} />
        <button type="button" className="btn btn-ghost btn-sm" disabled={rows.length === 1} onClick={() => setRows(rows.filter((_, k) => k !== i))}>حذف</button>
      </div>)}</div>
      <div className="row"><button type="button" className="btn btn-ghost btn-sm" onClick={() => setRows([...rows, { sku: '', qty: '1' }])}>+ زيد منتج</button><button className="btn btn-gold btn-sm" disabled={busy}>{busy ? '…' : 'إنشاء تحويل'}</button></div>
      {note}
    </form>
  );
}

export function CountForm({ id, lines }: { id: number; lines: { sku_id: number; location_id: number; expected: number; name: string }[] }) {
  const { busy, send, note } = useSend();
  const [v, setV] = useState<Record<number, { n: string; why: string }>>({});
  const of = (i: number) => v[i] ?? { n: String(lines[i].expected), why: '' };
  const set = (i: number, x: Partial<{ n: string; why: string }>) => setV({ ...v, [i]: { ...of(i), ...x } });
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); send('admin/inventory/count/submit', { id, lines: lines.map((l, i) => ({ sku_id: l.sku_id, location_id: l.location_id, counted: Number(of(i).n), reason: of(i).why || undefined })) }, 'تصيفط العد ✓ باقي الاعتماد'); }}>
      <p className="muted" style={{ margin: 0 }}>بدّل غير العدد اللي ما كيتطابقش، واكتب السبب ديال الفرق.</p>
      <div>{lines.map((l, i) => { const diff = Number(of(i).n) !== l.expected; return <div key={`${l.sku_id}-${l.location_id}`} className="lf-row">
        <span>{l.name} <small className="muted">المتوقع {l.expected}</small></span>
        <input className="input" type="number" min={0} required aria-label={`المعدود: ${l.name}`} value={of(i).n} onChange={(e) => set(i, { n: e.target.value })} />
        {diff ? <input className="input" required placeholder="سبب الفرق" aria-label={`سبب الفرق: ${l.name}`} value={of(i).why} onChange={(e) => set(i, { why: e.target.value })} /> : <small className="muted">مطابق</small>}
      </div>; })}</div>
      <button className="btn btn-gold btn-sm" disabled={busy} style={{ justifySelf: 'start' }}>{busy ? '…' : 'إرسال العد'}</button>
      {note}
    </form>
  );
}
