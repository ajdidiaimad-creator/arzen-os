'use client';
/** ADR-150 — the wholesale invoice at the till: pick perfumes, set a price for each, get an A4 PDF with every perfume's photo and name.
 * It is a document only: no stock, money or catalogue price moves. «دوزها للبيع» puts the same lines and prices in the basket, where the
 * normal sale records them. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { giveFile, sheetsPdf } from '../../lib/receipt-pdf';

type Item = { skuId: number; code: string; name: string; brand: string | null; image?: string | null; sizeMl: number | null; priceMinor: number; available: number; exact?: boolean };
export type InvoiceLine = Item & { qty: number; /** as typed, in dirhams */ price: string };
type Draft = { lines: InvoiceLine[]; number: string };

const MAX_QTY = 1000, MAX_LINES = 100; // as the till accepts (posLines in server/http/routes.ts)
const minor = (s: string) => { const v = Number(s.trim().replace(/\s/g, '').replace(',', '.')); return s.trim() && Number.isFinite(v) && v > 0 && v <= 1_000_000 ? Math.round(v * 100) : 0; };
const money = (m: number) => (m / 100).toLocaleString('fr-MA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const short = (name: string, brand?: string | null) => (brand && name.toUpperCase().startsWith(brand.toUpperCase() + ' ') ? name.slice(brand.length + 1) : name);
const size = (v: unknown) => (v == null ? '' : ` · ${Number(v)}ml`);
const casaDay = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Casablanca' });
const newNumber = () => `GR-${casaDay().replace(/-/g, '')}-${Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'[b % 32]).join('')}`;

/** Rows that fit on an A4 page, and on the last one, which also carries the total. */
const PAGE = 10, LAST = 8;
export function invoicePages<T>(rows: T[]): T[][] {
  const out: T[][] = [];
  let rest = rows;
  while (rest.length > LAST) { const k = Math.min(PAGE, rest.length - 1); out.push(rest.slice(0, k)); rest = rest.slice(k); }
  return [...out, rest];
}

export function WholesaleInvoice({ call, shift, start, onSell }: { call: any; shift: { id: number; branch: string }; start: InvoiceLine[]; onSell: (lines: (InvoiceLine & { unitMinor: number })[]) => void }) {
  const store = 'arzen-pos-wholesale';
  // the draft stays on this device until «فاتورة جديدة» (perfumes and prices only, never the buyer); a new one starts from the basket
  const [draft, setDraft] = useState<Draft>(() => {
    try { const d = JSON.parse(localStorage.getItem(store) ?? 'null'); if (d?.lines?.length && d.number) return d; } catch { /* unreadable draft: start again */ }
    return { lines: start, number: newNumber() };
  });
  const { lines, number } = draft;
  const [buyer, setBuyer] = useState({ name: '', phone: '' });
  const [q, setQ] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sheets = useRef<HTMLDivElement>(null);
  const asked = useRef(0);

  useEffect(() => { if (lines.length) localStorage.setItem(store, JSON.stringify(draft)); else localStorage.removeItem(store); }, [draft, lines.length]);
  const find = (term: string): Promise<Item[]> => call('GET', 'pos/search', { shiftId: shift.id, q: term });
  useEffect(() => {
    const term = q.trim(), n = ++asked.current;
    if (term.length === 1) return;
    const t = setTimeout(() => find(term).then((r) => { if (n === asked.current) setItems(r.filter((s) => s.available > 0)); }).catch((e: any) => setErr(e.message)), term ? 200 : 0);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const setLines = (f: (ls: InvoiceLine[]) => InvoiceLine[]) => setDraft((d) => ({ ...d, lines: f(d.lines) }));
  const change = (skuId: number, p: Partial<InvoiceLine>) => setLines((ls) => ls.map((l) => (l.skuId === skuId ? { ...l, ...p } : l)));
  const add = (s: Item) => {
    if (!lines.some((l) => l.skuId === s.skuId) && lines.length >= MAX_LINES) { setErr(`الفاتورة فيها ${MAX_LINES} عطر على الأكثر.`); return; }
    setErr(null);
    setLines((ls) => (ls.some((l) => l.skuId === s.skuId) ? ls.map((l) => (l.skuId === s.skuId ? { ...l, qty: Math.min(MAX_QTY, l.qty + 1) } : l)) : [...ls, { ...s, qty: 1, price: String(s.priceMinor / 100) }]));
  };
  async function enter() { // a barcode scanner types the code, then Enter
    try { const r = await find(q); if (r[0]?.exact) { if (r[0].available > 0) add(r[0]); else setErr(`${r[0].name}: ما بقاش فالمخزون.`); setQ(''); } } catch (e: any) { setErr(e.message); }
  }

  const priced = useMemo(() => lines.map((l) => ({ ...l, unitMinor: minor(l.price) })), [lines]);
  const total = priced.reduce((t, l) => t + l.unitMinor * l.qty, 0);
  const pieces = priced.reduce((t, l) => t + l.qty, 0);
  const ready = priced.length > 0 && priced.every((l) => l.unitMinor > 0 && l.qty > 0);
  const pages = invoicePages(priced);

  async function pdf() {
    if (!sheets.current || !ready) return;
    setBusy(true); setErr(null);
    try { await giveFile(await sheetsPdf([...sheets.current.querySelectorAll<HTMLElement>('.gi')], number)); }
    catch { setErr('ما قدرناش نخرجو الفاتورة PDF. عاود جرب.'); }
    setBusy(false);
  }
  function fresh() { setDraft({ lines: [], number: newNumber() }); setBuyer({ name: '', phone: '' }); setErr(null); }

  return (
    <div className="ps-gi">
      <div className="ps-gi-buyer">
        <input className="input" placeholder="سمية الزبون ولا المحل (اختياري)" aria-label="سمية الزبون" maxLength={60} value={buyer.name} onChange={(e) => setBuyer({ ...buyer, name: e.target.value })} />
        <input className="input" dir="ltr" inputMode="tel" placeholder="الهاتف" aria-label="هاتف الزبون" maxLength={24} value={buyer.phone} onChange={(e) => setBuyer({ ...buyer, phone: e.target.value })} />
      </div>
      <input className="input" placeholder="قلب على عطر ولا امسح الباركود" aria-label="بحث عطور الفاتورة" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); enter(); } }} />
      <div className="ps-gi-pick">
        {items.map((s) => {
          const n = lines.find((l) => l.skuId === s.skuId)?.qty;
          return (
            <button key={s.skuId} className={n ? 'on' : ''} onClick={() => add(s)} aria-label={`زيد ${s.name}${size(s.sizeMl)}`}>
              <span className="ps-thumb">{s.image ? <img src={s.image} alt="" loading="lazy" /> : null}</span>
              <span><b dir="ltr">{short(s.name, s.brand)}</b><small>{s.brand}{size(s.sizeMl)}</small></span>{n ? <em>{n}</em> : null}
            </button>
          );
        })}
        {q.trim().length > 1 && !items.length && <p className="muted">ما كاين حتى عطر متوفر بهاد السمية.</p>}
      </div>

      <div className="ps-gi-lines">
        {!lines.length && <p className="muted">برك على العطور باش يدخلو للفاتورة.</p>}
        {priced.map((l) => (
          <div key={l.skuId} className="ps-gi-line">
            <span className="ps-thumb">{l.image ? <img src={l.image} alt="" /> : null}</span>
            <div className="ps-gi-name"><b dir="ltr">{short(l.name, l.brand)}</b><small>{l.brand}{size(l.sizeMl)}</small>
              {l.qty > l.available && <small className="ps-warn">المتوفر فالمخزون {l.available}</small>}
              {l.unitMinor !== l.priceMinor && <small>ثمن المحل {money(l.priceMinor)}</small>}</div>
            <label>الكمية<input className="input" inputMode="numeric" dir="ltr" aria-label={`كمية ${l.name}`} value={l.qty || ''} onFocus={(e) => e.target.select()} onChange={(e) => change(l.skuId, { qty: Math.min(MAX_QTY, Number(e.target.value.replace(/\D/g, '')) || 0) })} /></label>
            <label>ثمن الوحدة<input className={`input${l.unitMinor ? '' : ' bad'}`} inputMode="decimal" dir="ltr" aria-label={`ثمن ${l.name}`} value={l.price} onFocus={(e) => e.target.select()} onChange={(e) => change(l.skuId, { price: e.target.value })} /></label>
            <b className="ps-gi-sum" dir="ltr">{money(l.unitMinor * l.qty)}</b>
            <button className="ps-x" aria-label={`حيد ${l.name} من الفاتورة`} onClick={() => setLines((ls) => ls.filter((x) => x.skuId !== l.skuId))}>×</button>
          </div>
        ))}
      </div>

      <div className="ps-gi-foot">
        {err && <div className="alert alert-error" role="alert">{err}</div>}
        {lines.length > 0 && !ready && <small className="ps-warn">كتب الكمية والثمن ديال كل عطر.</small>}
        <div className="ps-gi-total"><span>{pieces} قطعة</span><b>{money(total)} درهم</b></div>
        <div className="ps-gi-btns">
          <button className="btn btn-gold" disabled={!ready || busy} onClick={pdf}>{busy ? '…' : 'خرّج الفاتورة PDF'}</button>
          <button className="btn btn-outline" disabled={!ready || busy} onClick={() => onSell(priced)}>دوزها للبيع</button>
          <button className="btn btn-ghost" disabled={!lines.length || busy} onClick={fresh}>فاتورة جديدة</button>
        </div>
        <small className="muted">الأثمنة غير لهاد الفاتورة، ثمن الموقع ما كيتبدلش. المخزون والصندوق كيتحسبو غير ملي تدوزها للبيع وتخلصها.</small>
      </div>

      {createPortal(
        <div ref={sheets} className="gi-off" dir="rtl" aria-hidden>
          {pages.map((rows, k) => (
            <section key={k} className="gi">
              <header className="gi-head">
                <i className="gi-frame" />
                <div><img src="/brand/arzen-wordmark-white.png" alt="" width={1200} height={212} /><span className="gi-sub">PARFUMS</span></div>
                <div><h1>فاتورة البيع بالجملة</h1><small>Facture de vente en gros</small></div>
              </header>
              <div className="gi-meta">
                <div className="gi-client"><small>الزبون · Client</small><b>{buyer.name.trim() || '—'}</b>{buyer.phone.trim() && <span dir="ltr">{buyer.phone.trim()}</span>}</div>
                <div><small>رقم الفاتورة · N°</small><b dir="ltr">{number}</b></div>
                <div><small>التاريخ · Date</small><b dir="ltr">{casaDay().split('-').reverse().join('/')}</b><span>{shift.branch}</span></div>
              </div>
              <div className="gi-row gi-th"><span>الصورة</span><span>العطر · Parfum</span><span>الكمية · Qté</span><span>الثمن · P.U.</span><span>المجموع · Total</span></div>
              {rows.map((l) => (
                <div key={l.skuId} className="gi-row">
                  <span className="gi-ph">{l.image && <img src={l.image} alt="" />}</span>
                  <span className="gi-name"><small>{l.brand}</small><b dir="ltr">{short(l.name, l.brand)}</b>{l.sizeMl ? <span dir="ltr">{Number(l.sizeMl)} ml</span> : null}</span>
                  <span className="gi-qty" dir="ltr">{l.qty}</span><span dir="ltr">{money(l.unitMinor)}</span><b dir="ltr">{money(l.unitMinor * l.qty)}</b>
                </div>
              ))}
              {k === pages.length - 1 && <div className="gi-total"><div><span>عدد القطع · Articles</span><b dir="ltr">{pieces}</b></div><div className="gi-grand"><span>المجموع · TOTAL</span><b dir="ltr">{money(total)} MAD</b></div></div>}
              <footer className="gi-foot"><b>شكرًا لثقتكم · عطرك… بصمتك</b><span dir="ltr">arzenparfums.com</span><span dir="ltr">{k + 1} / {pages.length}</span></footer>
            </section>
          ))}
        </div>, document.body)}
    </div>
  );
}
