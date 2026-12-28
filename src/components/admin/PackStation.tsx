'use client';
/** Packing station (R09.04): scan each barcode, or press the line when there is no scanner; the order can only be packed when every line is scanned the right number of times. */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useStaffApi } from './Act';

export function PackStation({ orderId, lines }: { orderId: number; lines: { skuId: number; code: string; barcode: string | null; name: string; qty: number }[] }) {
  const call = useStaffApi();
  const router = useRouter();
  const need = new Map<number, number>();
  for (const l of lines) need.set(l.skuId, (need.get(l.skuId) ?? 0) + l.qty);
  const [got, setGot] = useState<Record<number, number>>({});
  const [scan, setScan] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [qc, setQc] = useState(false);
  const [busy, setBusy] = useState(false);
  function onScan(code: string) {
    const l = lines.find((x) => x.barcode === code || x.code.toUpperCase() === code.toUpperCase());
    if (!l) { setMsg({ ok: false, t: `باركود غير موجود في هذا الطلب: ${code}` }); return; }
    const n = (got[l.skuId] ?? 0) + 1;
    if (n > (need.get(l.skuId) ?? 0)) { setMsg({ ok: false, t: `كمية زائدة: ${l.name}` }); return; }
    setGot({ ...got, [l.skuId]: n }); setMsg({ ok: true, t: `✓ ${l.name} (${n}/${need.get(l.skuId)})` });
  }
  const complete = [...need].every(([k, v]) => (got[k] ?? 0) === v);
  async function pack() {
    setBusy(true);
    try {
      await call('POST', 'admin/orders/pack', { orderId, scanned: Object.entries(got).map(([skuId, qty]) => ({ skuId: Number(skuId), qty })), packaging: [], qcPassed: qc });
      router.refresh();
    } catch (e: any) { setMsg({ ok: false, t: e.message }); }
    setBusy(false);
  }
  return (
    <div className="stack">
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (scan.trim()) onScan(scan.trim()); setScan(''); }}>
        <input className="input" style={{ flex: 1 }} autoFocus value={scan} onChange={(e) => setScan(e.target.value)} placeholder="امسح الباركود أو اكتب رمز SKU" aria-label="مسح الباركود" dir="ltr" />
        <button className="btn btn-outline btn-sm">تحقق</button>
      </form>
      <ul className="stack" style={{ margin: 0, padding: 0, listStyle: 'none', gap: 6 }}>{[...need].map(([k, v]) => { const l = lines.find((x) => x.skuId === k)!; return <li key={k} className="row between" style={{ color: (got[k] ?? 0) === v ? 'var(--success)' : undefined }}><span>{l.name} — {got[k] ?? 0}/{v}</span>{(got[k] ?? 0) < v && <button type="button" className="btn btn-outline btn-sm" aria-label={`حطيتو فالعلبة: ${l.name}`} onClick={() => onScan(l.code)}>حطيتو فالعلبة</button>}</li>; })}</ul>
      {msg && <div className={`alert ${msg.ok ? 'alert-ok' : 'alert-error'}`} role="status">{msg.t}</div>}
      <label className="check"><input type="checkbox" checked={qc} onChange={(e) => setQc(e.target.checked)} /> فحص الجودة: العبوة سليمة، الختم، البطاقة والهدية</label>
      <button type="button" className="btn btn-gold btn-sm" disabled={!complete || !qc || busy} onClick={pack}>تم التغليف</button>
    </div>
  );
}
