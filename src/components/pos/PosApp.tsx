'use client';
/** ARZEN POS — touch-first till for the boutique. Every number comes from the server: search (branch stock), live quote
 * (same pricing engine as the web), sale (atomic stock + ledger), receipt. Cash in/out, hold/resume, shift close with variance. R05.* */
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, newKey } from '../api';

type Sku = { skuId: number; code: string; barcode: string | null; name: string; nameAr: string | null; brand: string | null; brandSlug?: string | null; image?: string | null; sizeMl: number | null; priceMinor: number; available: number; exact: boolean };
type Brand = { slug: string; nameAr: string; nameLatin: string; logo: string | null };
type Line = { skuId: number; qty: number; name: string; code: string; priceMinor: number; available: number; image?: string | null; brand?: string | null; flashCampaignId?: number | null };
type Pay = { method: 'cash' | 'card_pos' | 'bank_transfer'; amount: string; tendered?: string; reference?: string };
const mad = (m: number | null | undefined) => (m == null ? '—' : (m / 100).toLocaleString('en-US', { minimumFractionDigits: m % 100 ? 2 : 0, maximumFractionDigits: 2 }) + ' د');
const ml = (v: unknown) => (v == null ? '' : `${Number(v)}ml`);
const bare = (name: string, brand?: string | null) => (brand && name.toUpperCase().startsWith(brand.toUpperCase() + ' ') ? name.slice(brand.length + 1) : name);
const toMinor = (s: string | undefined) => Math.round(Number(String(s ?? '').replace(',', '.')) * 100) || 0;

export function PosApp({ csrf, shift, registers, me, brands = [] }: { csrf: string | null; shift: { id: number; branch: string; register: string; openedAt: string } | null; registers: { id: number; name: string; branch: string }[]; me: string; brands?: Brand[] }) {
  const call = useCallback((m: 'GET' | 'POST', p: string, b?: any) => api(m, p, b, csrf), [csrf]);
  if (!shift) return <OpenShift call={call} registers={registers} me={me} />;
  return <Till call={call} shift={shift} me={me} brands={brands} />;
}

function OpenShift({ call, registers, me }: any) {
  const [reg, setReg] = useState(registers[0]?.id ?? '');
  const [cash, setCash] = useState('');
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="pos-center">
      <div className="panel stack pos-card" style={{ maxWidth: 420, width: '100%' }}>
        <img src="/brand/arzen-wordmark.png" alt="ARZEN" className="pos-mark" width={1200} height={212} />
        <h1 style={{ margin: 0 }}>فتح الوردية</h1>
        <p className="muted">{me}</p>
        {!registers.length && <div className="alert alert-error">لا يوجد صندوق في فرعك. اطلب من المدير إضافة فرع/صندوق من «الموظفون والفروع».</div>}
        <label className="field">الصندوق<select className="input" value={reg} onChange={(e) => setReg(e.target.value)}>{registers.map((r: any) => <option key={r.id} value={r.id}>{r.branch} — {r.name}</option>)}</select></label>
        <label className="field">النقد الافتتاحي في الدرج (درهم)<input className="input" inputMode="decimal" value={cash} onChange={(e) => setCash(e.target.value)} /></label>
        <button className="btn btn-gold" disabled={!reg || cash === ''} onClick={async () => { setErr(null); try { await call('POST', 'pos/shift/open', { registerId: Number(reg), openingCashMinor: toMinor(cash) }); location.reload(); } catch (e: any) { setErr(e.message); } }}>فتح الوردية</button>
        {err && <div className="alert alert-error">{err}</div>}
        <a href="/admin" className="btn btn-ghost btn-sm">لوحة الإدارة</a>
      </div>
    </div>
  );
}

function Till({ call, shift, me, brands }: any) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Sku[]>([]);
  const [brand, setBrand] = useState('');
  const [browse, setBrowse] = useState<Sku[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [phone, setPhone] = useState('');
  const [cust, setCust] = useState<any>(undefined); // undefined = not looked up, null = new customer
  const [newCust, setNewCust] = useState({ name: '', privacy: false, whatsapp: false, sms: false, email: false });
  const [codes, setCodes] = useState({ coupon: '', referral: '', partner: '' });
  const [points, setPoints] = useState('');
  const [credit, setCredit] = useState('');
  const [manual, setManual] = useState({ bps: '', amount: '', reason: '', approverEmail: '', approverPin: '' });
  const [gift, setGift] = useState<number | null>(null);
  const [quote, setQuote] = useState<any>(null);
  const [pays, setPays] = useState<Pay[]>([{ method: 'cash', amount: '', tendered: '' }]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<{ text: string; number: string; orderId: number; data: any } | null>(null);
  const [panel, setPanel] = useState<'none' | 'cash' | 'close' | 'held'>('none');
  const [key, setKey] = useState(newKey);
  const searchRef = useRef<HTMLInputElement>(null);

  // Offline policy (R10.06): the basket is kept as a local draft on this device (products, quantities, codes and the sale's
  // idempotency key; no customer phone or payment data). No sale is confirmed while offline: stock and money are decided only by
  // the server. When the connection returns, "Pay" sends the same idempotency key, so a sale that did reach the server is never doubled.
  const draftKey = `arzen-pos-draft-${shift.id}`;
  const [online, setOnline] = useState(true);
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    try {
      const d = JSON.parse(localStorage.getItem(draftKey) ?? 'null');
      if (d?.lines?.length) { setLines(d.lines); setCodes(d.codes ?? { coupon: '', referral: '', partner: '' }); if (d.key) setKey(d.key); setRestored(true); }
    } catch { localStorage.removeItem(draftKey); }
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, [draftKey]);
  useEffect(() => {
    if (lines.length) localStorage.setItem(draftKey, JSON.stringify({ lines, codes, key, savedAt: new Date().toISOString() }));
    else localStorage.removeItem(draftKey);
  }, [lines, codes, key, draftKey]);

  const add = (s: Sku) => {
    setLines((ls) => { const ex = ls.find((l) => l.skuId === s.skuId); return ex ? ls.map((l) => (l.skuId === s.skuId ? { ...l, qty: l.qty + 1 } : l)) : [...ls, { skuId: s.skuId, qty: 1, name: s.name, code: s.code, priceMinor: s.priceMinor, available: s.available, image: s.image, brand: s.brand }]; });
    setQ(''); setResults([]); searchRef.current?.focus();
  };
  // browse the shelf (all perfumes, or one brand) whenever the search box is empty
  useEffect(() => {
    call('GET', 'pos/search', { shiftId: shift.id, q: '', brand: brand || undefined }).then(setBrowse).catch((e: any) => setErr(e.message));
  }, [brand, call, shift.id]);
  async function doSearch(term: string, enter = false) {
    setQ(term);
    if (term.trim().length < 2) { setResults([]); return; }
    try {
      const r: Sku[] = await call('GET', 'pos/search', { shiftId: shift.id, q: term, brand: brand || undefined });
      if (enter && r[0]?.exact) { add(r[0]); return; } // barcode scanner sends Enter after the code
      setResults(r);
    } catch (e: any) { setErr(e.message); }
  }

  const body = () => ({
    shiftId: shift.id, lines: lines.map((l) => ({ skuId: l.skuId, qty: l.qty, flashCampaignId: l.flashCampaignId ?? null })),
    couponCode: codes.coupon || null, referralCode: codes.referral || null, pointsToRedeem: Number(points) || undefined, creditToUseMinor: toMinor(credit) || undefined,
    manualDiscount: manual.bps || manual.amount ? { bps: manual.bps ? Number(manual.bps) : undefined, amountMinor: manual.amount ? toMinor(manual.amount) : undefined, reason: manual.reason || 'خصم يدوي' } : null,
  });
  // live quote (debounced): the server's number is the one shown and charged
  useEffect(() => {
    if (!lines.length) { setQuote(null); return; }
    const t = setTimeout(async () => {
      try { setQuote(await call('POST', 'pos/quote', { ...body(), phone: cust ? phone : null, approved: !!(manual.approverEmail && manual.approverPin) })); setErr(null); }
      catch (e: any) { setErr(e.message); }
    }, 250);
    return () => clearTimeout(t);
  }, [lines, codes, points, credit, manual, cust]); // eslint-disable-line react-hooks/exhaustive-deps

  const due = quote?.pricing?.amountDueMinor ?? 0;
  useEffect(() => { if (pays.length === 1) setPays((p) => [{ ...p[0], amount: due ? String(due / 100) : '' }]); }, [due]); // eslint-disable-line react-hooks/exhaustive-deps
  const paid = pays.reduce((s, p) => s + toMinor(p.amount), 0);
  const cashPay = pays.find((p) => p.method === 'cash');
  const change = cashPay && cashPay.tendered ? toMinor(cashPay.tendered) - toMinor(cashPay.amount) : 0;

  async function lookup() {
    setErr(null);
    try { const c = await call('POST', 'pos/customer', { phone }); setCust(c); } catch (e: any) { setErr(e.message); }
  }
  async function pay() {
    setBusy(true); setErr(null);
    try {
      const customer = phone && cust !== undefined ? { phone, name: cust ? undefined : newCust.name || undefined, privacyExplained: cust ? undefined : newCust.privacy, newConsent: cust ? undefined : { whatsapp: newCust.whatsapp, sms: newCust.sms, email: newCust.email } } : null;
      const r: any = await call('POST', 'pos/sell', {
        ...body(), customer, partnerCode: codes.partner || null, sixthGiftSkuId: gift,
        manualDiscount: body().manualDiscount ? { ...body().manualDiscount, approverEmail: manual.approverEmail || undefined, approverPin: manual.approverPin || undefined } : null,
        payments: pays.filter((p) => toMinor(p.amount) > 0).map((p) => ({ method: p.method, amountMinor: toMinor(p.amount), tenderedMinor: p.method === 'cash' && p.tendered ? toMinor(p.tendered) : undefined, reference: p.reference || undefined })),
        idempotencyKey: key, expectedTotalMinor: quote?.pricing?.totalMinor ?? null,
      });
      const rc: any = await call('GET', 'pos/receipt', { orderId: r.orderId });
      setReceipt({ text: rc.text, number: r.number, orderId: r.orderId, data: rc.receipt });
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  }
  function reset() {
    setLines([]); setPhone(''); setCust(undefined); setNewCust({ name: '', privacy: false, whatsapp: false, sms: false, email: false }); setCodes({ coupon: '', referral: '', partner: '' });
    setPoints(''); setCredit(''); setManual({ bps: '', amount: '', reason: '', approverEmail: '', approverPin: '' }); setGift(null); setQuote(null); setPays([{ method: 'cash', amount: '', tendered: '' }]);
    setReceipt(null); setErr(null); setKey(newKey()); setRestored(false); localStorage.removeItem(draftKey); searchRef.current?.focus();
  }
  async function hold() {
    if (!lines.length) return;
    try { await call('POST', 'pos/hold', { shiftId: shift.id, label: cust?.name || phone || `${lines.length} منتج`, payload: { lines, phone, codes } }); reset(); } catch (e: any) { setErr(e.message); }
  }

  if (receipt) return (
    <div className="pos-center">
      <div className="pos-done stack">
        <div className="pos-done-head">
          <h2>تم البيع ✓</h2>
          {change > 0 && <div className="pos-change">الباقي للعميل <b>{mad(change)}</b></div>}
        </div>
        <Receipt r={receipt.data} />
        <div className="row pos-done-btns"><button className="btn btn-outline" onClick={() => window.print()}>طباعة الفاتورة</button><button className="btn btn-gold" onClick={reset} autoFocus>بيع جديد</button></div>
      </div>
    </div>
  );

  const pr = quote?.pricing;
  return (
    <div className="pos">
      <header className="pos-top">
        <span className="pos-brand"><img src="/brand/arzen-wordmark-white.png" alt="ARZEN" width={1200} height={212} /><b>POS</b></span>
        <span className="pos-who">{shift.branch} · {shift.register} · {me}</span>
        <div className="pos-actions">
          <button className={`pos-tbtn${panel === 'held' ? ' on' : ''}`} onClick={() => setPanel(panel === 'held' ? 'none' : 'held')}>المعلّقة</button>
          <button className={`pos-tbtn${panel === 'cash' ? ' on' : ''}`} onClick={() => setPanel(panel === 'cash' ? 'none' : 'cash')}>إدخال/إخراج نقد</button>
          <button className={`pos-tbtn${panel === 'close' ? ' on' : ''}`} onClick={() => setPanel(panel === 'close' ? 'none' : 'close')}>إغلاق الوردية</button>
          <a className="pos-tbtn" href="/admin">الإدارة</a>
        </div>
      </header>
      {!online && <div className="alert alert-error" role="alert">لا يوجد اتصال بالخادم. السلة محفوظة محليًا على هذا الجهاز، ولن يُؤكَّد أي بيع حتى يعود الاتصال. يمكنك متابعة إعداد السلة ثم الدفع عند عودة الشبكة.</div>}
      {restored && online && <div className="alert alert-ok" role="status">تم استرجاع سلة غير مكتملة محفوظة على هذا الجهاز. راجعها قبل الدفع (السعر والمخزون يُعاد حسابهما من الخادم).</div>}
      {panel === 'cash' && <CashPanel call={call} shiftId={shift.id} onDone={() => setPanel('none')} />}
      {panel === 'close' && <ClosePanel call={call} shiftId={shift.id} />}
      {panel === 'held' && <HeldPanel call={call} shiftId={shift.id} onResume={(p: any) => { setLines(p.lines ?? []); setPhone(p.phone ?? ''); setCodes(p.codes ?? codes); setPanel('none'); }} />}
      <div className="pos-grid">
        <section className="pos-left">
          <div className="pos-searchbar">
            <svg viewBox="0 0 24 24" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input ref={searchRef} autoFocus className="input pos-search" placeholder="امسح الباركود أو اكتب اسم العطر / رمز SKU" value={q}
              onChange={(e) => doSearch(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); doSearch(q, true); } }} aria-label="بحث المنتجات" />
          </div>
          <div className="pos-brands" role="tablist" aria-label="العلامات">
            <button role="tab" aria-selected={!brand} className={`pos-chip${!brand ? ' on' : ''}`} onClick={() => setBrand('')}>الكل</button>
            {brands.map((b: Brand) => <button key={b.slug} role="tab" aria-selected={brand === b.slug} className={`pos-chip${brand === b.slug ? ' on' : ''}`} onClick={() => { setBrand(b.slug); setQ(''); setResults([]); }}>{b.nameAr}</button>)}
          </div>
          <div className="pos-results">
            {(q.trim().length >= 2 ? results : browse).map((s) => {
              const inCart = lines.find((l) => l.skuId === s.skuId)?.qty ?? 0;
              return (
                <button key={s.skuId} className={`pos-item${inCart ? ' in-cart' : ''}`} onClick={() => add(s)} disabled={s.available <= 0}>
                  <span className="pos-img">{s.image ? <img src={s.image} alt="" loading="lazy" /> : <i aria-hidden>{(s.brand ?? s.name).slice(0, 1)}</i>}{inCart > 0 && <em>{inCart}</em>}</span>
                  {s.brand && <span className="b">{s.brand}</span>}
                  <span className="n">{bare(s.name, s.brand)}{s.sizeMl ? <small> · {ml(s.sizeMl)}</small> : null}</span>
                  <span className="pos-item-foot"><span className="p">{mad(s.priceMinor)}</span><span className={s.available > 0 ? 'st' : 'bad'}>{s.available > 0 ? `متوفر ${s.available}` : 'نفد'}</span></span>
                </button>
              );
            })}
            {q.trim().length >= 2 && !results.length && <p className="muted">لا نتائج.</p>}
          </div>
        </section>

        <section className="pos-right panel">
          <div className="pos-cart-head"><b>السلة</b>{lines.length > 0 && <span>{lines.reduce((t, l) => t + l.qty, 0)} قطعة</span>}</div>
          <details className="pos-extra pos-cust">
            <summary>العميل {cust ? `· ${cust.name ?? cust.phone}` : '(اختياري)'}</summary>
            <div className="stack" style={{ gap: 8, paddingTop: 8 }}>
            <div className="row"><input className="input" dir="ltr" placeholder="06XXXXXXXX / بطاقة العضوية" aria-label="هاتف العميل أو مسح بطاقة العضوية" value={phone} onChange={(e) => { setPhone(e.target.value); setCust(undefined); }} onKeyDown={(e) => { if (e.key === 'Enter' && phone.length >= 9) { e.preventDefault(); lookup(); } }} /><button className="btn btn-outline btn-sm" disabled={phone.length < 9} onClick={lookup}>بحث</button></div>
            {cust && (
              <div className="muted">
                <b style={{ color: 'var(--text)' }}>{cust.name ?? 'عميل'}</b> · {cust.tier} · <span dir="ltr">{cust.phone}</span><br />
                النقاط: {cust.points.available} (معلّقة {cust.points.pending}) · الأختام: {cust.stamps}/{cust.stampsRequired} · الرصيد: {mad(cust.creditMinor)}
              </div>
            )}
            {cust === null && phone.startsWith('ARZEN-M:') && <div className="alert alert-error">بطاقة عضوية غير معروفة أو موقوفة.</div>}
            {cust === null && !phone.startsWith('ARZEN-M:') && (
              <div className="stack" style={{ gap: 6 }}>
                <span className="muted">عميل جديد — يُنشأ حسابه عند الدفع.</span>
                <input className="input" placeholder="الاسم" value={newCust.name} onChange={(e) => setNewCust({ ...newCust, name: e.target.value })} />
                <label className="check"><input type="checkbox" checked={newCust.privacy} onChange={(e) => setNewCust({ ...newCust, privacy: e.target.checked })} /> شرحتُ للعميل سياسة الخصوصية ووافق على حفظ رقمه</label>
                <div className="row" style={{ gap: 10 }}>
                  <span className="muted">يقبل الرسائل التسويقية عبر:</span>
                  {(['whatsapp', 'sms', 'email'] as const).map((ch) => <label key={ch} className="check"><input type="checkbox" checked={newCust[ch]} onChange={(e) => setNewCust({ ...newCust, [ch]: e.target.checked })} /> {ch}</label>)}
                </div>
              </div>
            )}
            </div>
          </details>
          {!lines.length && <div className="pos-empty"><span aria-hidden>◇</span>اختار عطر من اليمين ولا امسح الباركود.</div>}
          {lines.map((l) => {
            const ql = pr?.lines?.find((x: any) => x.skuId === l.skuId && x.kind === 'sale');
            const short = quote?.shortages?.find((s: any) => s.skuId === l.skuId);
            return (
              <div key={l.skuId} className="pos-line">
                <span className="pos-thumb">{l.image ? <img src={l.image} alt="" /> : null}</span>
                <div style={{ flex: 1, minWidth: 0 }}>{l.brand && <small className="pos-line-b">{l.brand}</small>}<div className="pos-line-n">{bare(l.name, l.brand)}</div><small className="muted" dir="ltr">{l.code}</small>{ql?.promos?.length ? <div className="ok" style={{ fontSize: 12 }}>{ql.promos.map((p: any) => p.name).join('، ')}</div> : null}{short && <div className="bad" style={{ fontSize: 12 }}>المتوفر {short.available} فقط</div>}</div>
                <div className="pos-qty">
                  <button className="btn btn-ghost btn-sm" aria-label="إنقاص" onClick={() => setLines((ls) => ls.flatMap((x) => (x.skuId === l.skuId ? (x.qty > 1 ? [{ ...x, qty: x.qty - 1 }] : []) : [x])))}>−</button>
                  <b>{l.qty}</b>
                  <button className="btn btn-ghost btn-sm" aria-label="زيادة" onClick={() => setLines((ls) => ls.map((x) => (x.skuId === l.skuId ? { ...x, qty: x.qty + 1 } : x)))}>+</button>
                </div>
                <div style={{ minWidth: 90, textAlign: 'end' }}>{ql ? <>{ql.discountMinor ? <s className="muted" style={{ fontSize: 12 }}>{mad(ql.grossMinor)}</s> : null}<div>{mad(ql.netMinor)}</div></> : mad(l.priceMinor * l.qty)}</div>
              </div>
            );
          })}

          {lines.length > 0 && (
            <details className="pos-extra">
              <summary>أكواد، نقاط، رصيد، خصم يدوي</summary>
              <div className="form-grid">
                <input className="input" placeholder="كوبون" dir="ltr" value={codes.coupon} onChange={(e) => setCodes({ ...codes, coupon: e.target.value.toUpperCase() })} />
                <input className="input" placeholder="كود إحالة" dir="ltr" value={codes.referral} onChange={(e) => setCodes({ ...codes, referral: e.target.value.toUpperCase() })} />
                <input className="input" placeholder="كود شريك" dir="ltr" value={codes.partner} onChange={(e) => setCodes({ ...codes, partner: e.target.value.toUpperCase() })} />
                {cust && <input className="input" placeholder={`نقاط للاستبدال (متاح ${cust.points.available})`} inputMode="numeric" value={points} onChange={(e) => setPoints(e.target.value)} />}
                {cust && cust.creditMinor > 0 && <input className="input" placeholder={`استعمال رصيد (متاح ${mad(cust.creditMinor)})`} inputMode="decimal" value={credit} onChange={(e) => setCredit(e.target.value)} />}
                <input className="input" placeholder="خصم يدوي % ×100 (مثلاً 500 = 5%)" inputMode="numeric" value={manual.bps} onChange={(e) => setManual({ ...manual, bps: e.target.value, amount: '' })} />
                <input className="input" placeholder="أو خصم بمبلغ (درهم)" inputMode="decimal" value={manual.amount} onChange={(e) => setManual({ ...manual, amount: e.target.value, bps: '' })} />
                {(manual.bps || manual.amount) && <input className="input" placeholder="سبب الخصم (إلزامي)" value={manual.reason} onChange={(e) => setManual({ ...manual, reason: e.target.value })} />}
              </div>
              {quote?.manualNeedsApproval && (
                <div className="alert alert-error stack" style={{ gap: 6 }}>
                  الخصم يتجاوز حدّك — يلزم موافقة المدير:
                  <input className="input" type="email" dir="ltr" placeholder="بريد المدير" value={manual.approverEmail} onChange={(e) => setManual({ ...manual, approverEmail: e.target.value })} />
                  <input className="input" type="password" inputMode="numeric" placeholder="PIN المدير" value={manual.approverPin} onChange={(e) => setManual({ ...manual, approverPin: e.target.value })} />
                </div>
              )}
              {quote?.sixthGift?.eligible && (
                <label className="field">🎁 هدية الطلب السادس متاحة — اختر الهدية
                  <select className="input" value={gift ?? ''} onChange={(e) => setGift(e.target.value ? Number(e.target.value) : null)}><option value="">بدون</option>{quote.sixthGift.giftSkuIds.map((g: number) => <option key={g} value={g}>SKU #{g}</option>)}</select>
                </label>
              )}
              {quote?.sixthGift && !quote.sixthGift.eligible && cust && <p className="muted" style={{ fontSize: 12 }}>بطاقة 5+1: {quote.sixthGift.reason}</p>}
            </details>
          )}

          {pr && (
            <div className="pos-totals">
              <div><span>المجموع</span><span>{mad(pr.subtotalMinor)}</span></div>
              {pr.discountMinor > 0 && <div className="ok"><span>الخصومات</span><span>− {mad(pr.discountMinor)}</span></div>}
              {pr.applied?.map((a: any) => <div key={String(a.id)} className="muted" style={{ fontSize: 12 }}><span>{a.name}</span><span>− {mad(a.amountMinor)}</span></div>)}
              {pr.rejected?.filter((r: any) => r.id !== 'manual').map((r: any) => <div key={String(r.id)} className="bad" style={{ fontSize: 12 }}><span>{r.name}</span><span>{r.reason}</span></div>)}
              {pr.creditUsedMinor > 0 && <div><span>الرصيد</span><span>− {mad(pr.creditUsedMinor)}</span></div>}
              <div className="grand"><span>المستحق</span><span>{mad(pr.amountDueMinor)}</span></div>
            </div>
          )}

          {pr && (
            <div className="stack" style={{ gap: 6 }}>
              {pays.map((p, i) => (
                <div key={i} className="row" style={{ gap: 6 }}>
                  <select className="input" value={p.method} onChange={(e) => setPays(pays.map((x, j) => (j === i ? { ...x, method: e.target.value as any } : x)))}><option value="cash">نقدًا</option><option value="card_pos">بطاقة (TPE)</option><option value="bank_transfer">تحويل</option></select>
                  <input className="input" inputMode="decimal" placeholder="المبلغ" value={p.amount} onChange={(e) => setPays(pays.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} style={{ width: 110 }} />
                  {p.method === 'cash' ? <input className="input" inputMode="decimal" placeholder="المستلم" value={p.tendered ?? ''} onChange={(e) => setPays(pays.map((x, j) => (j === i ? { ...x, tendered: e.target.value } : x)))} style={{ width: 110 }} />
                    : <input className="input" placeholder="رقم العملية" dir="ltr" value={p.reference ?? ''} onChange={(e) => setPays(pays.map((x, j) => (j === i ? { ...x, reference: e.target.value } : x)))} style={{ width: 130 }} />}
                  {pays.length > 1 && <button className="btn btn-ghost btn-sm" onClick={() => setPays(pays.filter((_, j) => j !== i))}>×</button>}
                </div>
              ))}
              <div className="row between">
                <button className="btn btn-ghost btn-sm" onClick={() => setPays([...pays, { method: 'card_pos', amount: String(Math.max(0, due - paid) / 100) }])}>+ دفع مجزأ</button>
                {change > 0 && <b className="ok">الباقي: {mad(change)}</b>}
              </div>
              {paid !== due && <div className="bad" style={{ fontSize: 13 }}>مجموع الدفعات {mad(paid)} ≠ المستحق {mad(due)}</div>}
            </div>
          )}
          {err && <div className="alert alert-error" role="alert">{err}</div>}
          <div className="row" style={{ gap: 6 }}>
            <button className="btn btn-gold pos-pay" disabled={busy || !online || !pr || paid !== due || (quote?.shortages?.length ?? 0) > 0 || (quote?.manualNeedsApproval && !(manual.approverEmail && manual.approverPin)) || (cust === null && !!phone && !newCust.privacy)} onClick={pay}>{busy ? '…' : `دفع ${pr ? mad(due) : ''}`}</button>
            <button className="btn btn-outline" disabled={!lines.length} onClick={hold}>تعليق</button>
            <button className="btn btn-ghost" disabled={!lines.length} onClick={reset}>إلغاء</button>
          </div>
        </section>
      </div>
    </div>
  );
}

function CashPanel({ call, shiftId, onDone }: any) {
  const [f, setF] = useState({ type: 'cash_out', amount: '', reason: '', destination: 'bank' });
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="panel row" style={{ margin: 10, gap: 8 }}>
      <select className="input" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}><option value="cash_out">إخراج نقد</option><option value="cash_in">إدخال نقد</option></select>
      <input className="input" inputMode="decimal" placeholder="المبلغ" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
      <input className="input" placeholder="السبب" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
      {f.type === 'cash_out' && <select className="input" value={f.destination} onChange={(e) => setF({ ...f, destination: e.target.value })}><option value="bank">إيداع بنكي</option><option value="expense">مصروف</option></select>}
      <button className="btn btn-gold btn-sm" onClick={async () => { try { await call('POST', 'pos/cash', { shiftId, type: f.type, amountMinor: toMinor(f.amount), reason: f.reason, destination: f.type === 'cash_out' ? f.destination : undefined }); setMsg('تم ✓'); setTimeout(onDone, 600); } catch (e: any) { setMsg(e.message); } }}>تسجيل</button>
      {msg && <span>{msg}</span>}
    </div>
  );
}

function ClosePanel({ call, shiftId }: any) {
  const [sum, setSum] = useState<any>(null);
  const [counted, setCounted] = useState('');
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<any>(null);
  useEffect(() => { call('GET', 'pos/shift/summary', { shiftId }).then(setSum).catch((e: any) => setErr(e.message)); }, [call, shiftId]);
  const variance = sum && counted !== '' ? toMinor(counted) - sum.expectedCashMinor : 0;
  if (done) return <div className="panel" style={{ margin: 10 }}><h3>أُغلقت الوردية ✓</h3><p>المتوقع {mad(done.expectedCashMinor)} · المعدود {mad(done.countedCashMinor)} · الفرق {mad(done.varianceMinor)}</p><button className="btn btn-gold" onClick={() => location.reload()}>متابعة</button></div>;
  return (
    <div className="panel stack" style={{ margin: 10 }}>
      <h3 style={{ margin: 0 }}>إغلاق الوردية</h3>
      {sum && <p>المبيعات: {sum.salesCount} بقيمة {mad(sum.salesTotalMinor)} · الخصومات {mad(sum.discountsMinor)} · {sum.byMethod.map((m: any) => `${m.method}: ${mad(m.totalMinor)}`).join(' · ')}</p>}
      <p className="muted">عُدّ النقد في الدرج دون النظر إلى المتوقع، ثم أدخله.</p>
      <div className="row"><input className="input" inputMode="decimal" placeholder="النقد المعدود (درهم)" value={counted} onChange={(e) => setCounted(e.target.value)} />
        {counted !== '' && sum && <span className={variance ? 'bad' : 'ok'}>الفرق: {mad(variance)}</span>}</div>
      {variance !== 0 && counted !== '' && <input className="input" placeholder="سبب الفرق (إلزامي)" value={reason} onChange={(e) => setReason(e.target.value)} />}
      <button className="btn btn-gold" disabled={counted === '' || (variance !== 0 && reason.length < 3)} onClick={async () => { try { setDone(await call('POST', 'pos/shift/close', { shiftId, countedCashMinor: toMinor(counted), varianceReason: reason || undefined })); } catch (e: any) { setErr(e.message); } }}>إغلاق</button>
      {err && <div className="alert alert-error">{err}</div>}
    </div>
  );
}

function HeldPanel({ call, shiftId, onResume }: any) {
  const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => { call('GET', 'pos/held', { shiftId }).then(setRows).catch(() => setRows([])); }, [call, shiftId]);
  return (
    <div className="panel row" style={{ margin: 10, gap: 8, flexWrap: 'wrap' }}>
      {rows === null ? '…' : rows.length ? rows.map((r) => <button key={r.id} className="btn btn-outline btn-sm" onClick={async () => onResume(await call('POST', 'pos/resume', { id: Number(r.id) }))}>{r.label}</button>) : <span className="muted">لا عمليات معلّقة.</span>}
    </div>
  );
}

const METHOD: Record<string, [string, string]> = { cash: ['نقدًا', 'Espèces'], card_pos: ['بطاقة', 'Carte'], bank_transfer: ['تحويل', 'Virement'] };
const dh = (m: number) => (m / 100).toLocaleString('fr-MA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Printable till receipt, laid out for an 80 mm thermal roll (also prints cleanly on A4). Data comes from pos/receipt. */
function Receipt({ r }: { r: any }) {
  const at = new Date(r.at);
  const items = r.lines.reduce((t: number, l: any) => t + Number(l.qty), 0);
  return (
    <article className="rcpt" aria-label="الفاتورة">
      <header className="rcpt-head">
        <img src="/brand/arzen-wordmark.png" alt="ARZEN" width={1200} height={212} />
        <span className="rcpt-sub">PARFUMS</span>
        <span>{r.branch}</span>
        {r.branchAddress && <span className="rcpt-small">{r.branchAddress}</span>}
      </header>
      <div className="rcpt-meta">
        <div><span>فاتورة · Ticket</span><b dir="ltr">{r.number}</b></div>
        <div><span>التاريخ · Date</span><b dir="ltr">{at.toLocaleDateString('fr-MA', { timeZone: 'Africa/Casablanca' })} {at.toLocaleTimeString('fr-MA', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit' })}</b></div>
        {r.employee && <div><span>البائع · Vendeur</span><b>{r.employee}</b></div>}
      </div>
      <table className="rcpt-lines">
        <tbody>
          {r.lines.map((l: any, k: number) => (
            <tr key={k}>
              <td><div className="rcpt-item">
                <b dir="ltr">{l.name}{l.size_ml ? ` · ${Number(l.size_ml)}ml` : ''}</b>
                <span dir="ltr">{Number(l.qty)} × {dh(l.unit_price_minor)}{l.kind === 'gift' ? ' · هدية' : ''}</span>
                {l.discount_minor > 0 && <span className="rcpt-disc">خصم · Remise −{dh(l.discount_minor)}</span>}
              </div></td>
              <td dir="ltr">{dh(l.line_total_minor)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="rcpt-totals">
        <div><span>{items} قطعة · articles</span><span dir="ltr">{dh(r.subtotalMinor)}</span></div>
        {r.discountMinor > 0 && <div><span>الخصومات · Remises</span><span dir="ltr">−{dh(r.discountMinor)}</span></div>}
        {r.creditUsedMinor > 0 && <div><span>الرصيد · Avoir</span><span dir="ltr">−{dh(r.creditUsedMinor)}</span></div>}
        <div className="rcpt-grand"><span>المجموع · TOTAL MAD</span><span dir="ltr">{dh(r.totalMinor)}</span></div>
        {r.payments.map((p: any, k: number) => (
          <div key={k} className="rcpt-pay"><span>{(METHOD[p.method] ?? [p.method, p.method]).join(' · ')}{p.reference ? ` (${p.reference})` : ''}</span><span dir="ltr">{dh(p.amount_minor)}</span></div>
        ))}
        {r.payments.filter((p: any) => Number(p.change_minor) > 0).map((p: any, k: number) => <div key={'c' + k} className="rcpt-pay"><span>الباقي · Rendu</span><span dir="ltr">{dh(Number(p.change_minor))}</span></div>)}
      </div>
      {r.referralCode && <div className="rcpt-code">كود الإحالة ديالك · Code parrainage <b dir="ltr">{r.referralCode}</b></div>}
      <footer className="rcpt-foot">
        <b>شكرًا لثقتكم</b>
        <span>عطرك… بصمتك</span>
        <span dir="ltr" className="rcpt-small">arzenparfums.com</span>
      </footer>
    </article>
  );
}
