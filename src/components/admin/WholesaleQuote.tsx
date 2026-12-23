'use client';
/**
 * Wholesale quote builder (R18.05), in the partner portal: the shop types quantities, sees its wholesale prices live
 * (the server prices every change, the browser does no maths), and sends a quote request to the owner.
 * `preview` = owner looking at what a shop sees (no send button).
 */
import { useEffect, useMemo, useState } from 'react';
import { useStaffApi } from './Act';

type Item = { skuId: number; code: string; name: string; brand: string | null; sizeMl: number | null; retailMinor: number; prices: { minQty: number; priceMinor: number | null }[] };
type Q = { lines: { skuId: number; qty: number; unitMinor: number | null; lineMinor: number }[]; totalQty: number; totalMinor: number; retailMinor: number; problems: string[]; trial: boolean };
const mad = (m: number | null | undefined) => (m == null ? '—' : `${(m / 100).toLocaleString('fr-MA', { maximumFractionDigits: 2 })} درهم`);

export function WholesaleQuote({ items, tiers, minOrderQty, trial, preview, partnerId }: { items: Item[]; tiers: { min_qty: number; bps: number }[]; minOrderQty: number | null; trial: boolean; preview?: boolean; partnerId?: number }) {
  const call = useStaffApi();
  const [qty, setQty] = useState<Record<number, number>>({});
  const [q, setQ] = useState<Q | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [search, setSearch] = useState('');
  const lines = useMemo(() => Object.entries(qty).filter(([, v]) => v > 0).map(([k, v]) => ({ skuId: Number(k), qty: v })), [qty]);
  useEffect(() => {
    if (!lines.length) { setQ(null); return; }
    const t = setTimeout(() => { call('POST', 'partner/wholesale/price', { lines, partnerId }).then((r) => { setQ(r); setErr(null); }).catch((e) => setErr(e.message)); }, 250);
    return () => clearTimeout(t);
  }, [lines, call, partnerId]);
  const shown = items.filter((i) => !search || `${i.name} ${i.brand ?? ''} ${i.code}`.toLowerCase().includes(search.toLowerCase()));
  async function send() {
    try { const r = await call('POST', 'partner/wholesale/quote', { lines, note: note || undefined }); setSent(r.quoteId); setQty({}); setNote(''); } catch (e: any) { setErr(e.message); }
  }
  return (
    <div className="wq">
      {trial && <div className="alert">أسعار وشرائح تجريبية (DEMO) — ليست الأسعار النهائية.</div>}
      <div className="wq-tiers">
        {tiers.length ? tiers.map((t) => <span key={t.min_qty} className="chip">من <b className="latin">{t.min_qty}</b> قطعة: <b className="latin">−{t.bps / 100}%</b></span>) : <span className="muted">لم تُحدَّد شرائح الجملة بعد.</span>}
        {minOrderQty ? <span className="chip">الحد الأدنى: <b className="latin">{minOrderQty}</b> قطعة</span> : null}
      </div>
      <input className="input" placeholder="ابحث بالاسم أو الماركة أو الكود" value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="wq-list">
        {shown.map((i) => {
          const line = q?.lines.find((l) => l.skuId === i.skuId);
          return (
            <div key={i.skuId} className={`wq-row${qty[i.skuId] ? ' on' : ''}`}>
              <div className="wq-name"><b>{i.name}</b><span className="muted">{i.brand}{i.sizeMl ? ` · ${i.sizeMl} ml` : ''} · <bdi className="latin">{i.code}</bdi></span></div>
              <div className="wq-p"><span className="muted">تقسيط</span> <s>{mad(i.retailMinor)}</s></div>
              <div className="wq-p">{i.prices.map((p) => <span key={p.minQty} className="wq-tier"><small>{p.minQty}+</small> {mad(p.priceMinor)}</span>)}</div>
              <div className="wq-qty">
                <button type="button" onClick={() => setQty((s) => ({ ...s, [i.skuId]: Math.max(0, (s[i.skuId] ?? 0) - 1) }))}>−</button>
                <input inputMode="numeric" value={qty[i.skuId] ?? ''} placeholder="0" onChange={(e) => setQty((s) => ({ ...s, [i.skuId]: Math.max(0, Math.min(10000, Number(e.target.value.replace(/\D/g, '')) || 0)) }))} />
                <button type="button" onClick={() => setQty((s) => ({ ...s, [i.skuId]: (s[i.skuId] ?? 0) + 1 }))}>+</button>
              </div>
              <div className="wq-line">{line ? mad(line.unitMinor) : ''}</div>
            </div>
          );
        })}
        {!shown.length && <p className="muted">لا منتجات متاحة للجملة حاليًا.</p>}
      </div>
      <div className="wq-bar">
        <div><b className="latin">{q?.totalQty ?? 0}</b> قطعة · المجموع <b>{mad(q?.totalMinor ?? 0)}</b>{q && q.retailMinor > q.totalMinor ? <span className="muted"> (بدل {mad(q.retailMinor)} بالتقسيط)</span> : null}</div>
        {q?.problems.map((p) => <div key={p} className="wq-warn">{p}</div>)}
        {err && <div className="alert alert-error">{err}</div>}
        {sent && <div className="alert alert-success">تم إرسال طلب عرض السعر رقم {sent}. غادي تراجعو ARZEN وتأكد معاك الدفع والتوصيل.</div>}
        {!preview && <>
          <input className="input" placeholder="ملاحظة (اختياري): العنوان، موعد التوصيل…" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
          <button type="button" className="btn btn-gold" disabled={!q || q.problems.length > 0} onClick={send}>إرسال طلب عرض السعر</button>
        </>}
      </div>
    </div>
  );
}
