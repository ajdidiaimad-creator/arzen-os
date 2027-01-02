'use client';
/** ADR-151: how many pieces of a perfume there are, with «+», «−» and the number itself to type over. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useStaffApi } from './Act';

const digits = (s: string) => s.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660)).replace(/\D/g, '').slice(0, 5);

/** The control alone: it says by how much the count changes, and whoever shows it saves that. */
export function Count({ n, name, lower, className, onChange }: { n: number; name: string; /** may this person take pieces out? */ lower: boolean; className: string; onChange: (diff: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const write = () => {
    if (typed === null) return;
    const v = typed === '' ? n : Number(typed);
    setTyped(null);
    if (v !== n && (v > n || lower)) onChange(v - n);
  };
  return (
    <div className={className} role="group" aria-label={`كمية ${name}`}>
      <button type="button" aria-label={`نقص وحدة من ${name}`} disabled={!lower || n < 1} onClick={() => onChange(-1)}>−</button>
      <label className="val"><input inputMode="numeric" aria-label={`الكمية ديال ${name}`} value={typed ?? String(n)} onFocus={(e) => e.target.select()} onChange={(e) => setTyped(digits(e.target.value))} onBlur={write}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } if (e.key === 'Escape' && typed !== null) { e.stopPropagation(); setTyped(null); } }} /></label>
      <button type="button" aria-label={`زيد وحدة فـ ${name}`} onClick={() => onChange(1)}>+</button>
    </div>
  );
}

/** One size at one branch in «المخزون»: change the number, then save it. */
export function StockEdit({ skuId, branchId, label, n, lower }: { skuId: number; branchId: number; label: string; n: number; lower: boolean }) {
  const call = useStaffApi(), router = useRouter();
  const [to, setTo] = useState(n), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  async function save() {
    setBusy(true); setErr(null);
    try { await call('POST', 'admin/inventory/change', { skuId, branchId, delta: to - n }); router.refresh(); }
    catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }
  return (
    <div className="bd-qty"><b>{label}</b>
      <Count className="bd-pm" n={to} name={label} lower={lower || to > n} onChange={(d) => setTo((x) => Math.max(lower ? 0 : n, x + d))} />
      <button type="button" className="btn btn-gold" disabled={busy || to === n} onClick={() => void save()}>{busy ? 'كيتسجل…' : to === n ? 'سجّل الكمية' : `سجّل: ${to} بلاصة ${n}`}</button>
      {err && <p className="bd-err" role="alert">{err}</p>}
    </div>
  );
}
