'use client';
/** ARZEN POS — touch-first till for the boutique (ADR-134: photos on the wall, the counter, and the real notes and coins the customer gives). Every number comes from the server: search (branch stock), live quote
 * (same pricing engine as the web), sale (atomic stock + ledger), receipt. Cash in/out, hold/resume, shift close with variance. R05.* */
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, newKey } from '../api';
import { Pic } from '../admin/live/LiveShell';
import { ani, calm } from '../admin/live/fx';
import type { Look } from '@/server/backoffice/live';

type Sku = { skuId: number; code: string; barcode: string | null; kind?: string; name: string; nameAr: string | null; brand: string | null; brandSlug?: string | null; image?: string | null; look: Look; sizeMl: number | null; priceMinor: number; available: number; exact: boolean };
type Brand = { slug: string; nameAr: string; nameLatin: string; logo: string | null };
type Line = { skuId: number; qty: number; name: string; code: string; priceMinor: number; available: number; image?: string | null; look?: Look; brand?: string | null; sizeMl?: number | null; kind?: string; flashCampaignId?: number | null };
type Pay = { method: 'cash' | 'card_pos' | 'bank_transfer'; amount: string; tendered?: string; reference?: string };
const mad = (m: number | null | undefined) => (m == null ? '—' : (m / 100).toLocaleString('en-US', { minimumFractionDigits: m % 100 ? 2 : 0, maximumFractionDigits: 2 }) + ' د');
const ml = (v: unknown) => (v == null ? '' : `${Number(v)}ml`);
const bare = (name: string, brand?: string | null) => (brand && name.toUpperCase().startsWith(brand.toUpperCase() + ' ') ? name.slice(brand.length + 1) : name);
/** Dirham notes and coins, with the colour each one has in the drawer. */
const CASH: [value: number, colour: string][] = [[200, '#2b5fa5'], [100, '#8a5a34'], [50, '#2f7a4d'], [20, '#74488f'], [10, '#d9c27a'], [5, '#d3cfc8'], [2, '#cfa869'], [1, '#c9c5be']];
/** The fewest notes and coins that make a change; centimes stay out (no coin for them here). */
const inCash = (minor: number) => { let rest = Math.floor(minor / 100); return CASH.flatMap(([v, c]) => { const k = Math.floor(rest / v); rest -= k * v; return k ? [{ v, c, k }] : []; }); };
const plain: Look = { pic: null, cut: true, t: '#2b0d20', a: '#6b5644' };
const lookFor = (l: { look?: Look; image?: string | null }): Look => l.look ?? { ...plain, pic: l.image ?? null };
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
        {!registers.length && <div className="alert alert-error">لا يوجد صندوق في فرعك. اطلب من المدير إضافة فرع/صندوق من «الخدامة والفروع».</div>}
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
  const [kind, setKind] = useState<'all' | 'bottle' | 'decant'>('all');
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
  const [mode, setMode] = useState<'cash' | 'card_pos' | 'bank_transfer' | 'split'>('cash');
  const [tendered, setTendered] = useState('');
  const [ref, setRef] = useState('');
  const [pays, setPays] = useState<Pay[]>([{ method: 'cash', amount: '', tendered: '' }, { method: 'card_pos', amount: '' }]);
  const [tool, setTool] = useState<'none' | 'codes' | 'discount'>('none');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<{ text: string; number: string; orderId: number; data: any; change: number } | null>(null);
  const [panel, setPanel] = useState<'none' | 'cash' | 'close' | 'held' | 'return'>('none');
  const [key, setKey] = useState(newKey);
  const [bump, setBump] = useState<number | null>(null);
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

  // a tapped photo jumps on the counter
  const fly = useRef<{ skuId: number; pic: Element; isNew: boolean } | null>(null);
  useEffect(() => {
    const f = fly.current; fly.current = null;
    const to = f && document.querySelector(`[data-line="${f.skuId}"]`);
    if (!f || !to) return;
    to.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (calm()) return;
    const a = f.pic.getBoundingClientRect(), b = to.getBoundingClientRect(), g = f.pic.cloneNode(true) as HTMLElement, x = b.x - a.x, y = b.y - a.y, k = b.width / a.width;
    Object.assign(g.style, { position: 'fixed', left: `${a.x}px`, top: `${a.y}px`, width: `${a.width}px`, height: `${a.height}px`, zIndex: '70', transformOrigin: '0 0', pointerEvents: 'none', borderRadius: '4px' });
    document.querySelector('.ps')?.append(g);
    void ani(g, [{}, { transform: `translate(${x * 0.55}px,${Math.min(y, 0) - 60}px) scale(${(1 + k) / 2}) rotate(-6deg)`, offset: 0.5 }, { transform: `translate(${x}px,${y}px) scale(${k})` }], { duration: 480, easing: 'ease-in-out' }).then(() => g.remove());
    if (f.isNew) void ani(to, [{ opacity: 0 }, { opacity: 0, offset: 0.9 }, {}], { duration: 500, easing: 'linear' });
  }, [lines]);

  const add = (s: Sku, from?: Element | null) => {
    if (from) fly.current = { skuId: s.skuId, pic: from, isNew: !lines.some((l) => l.skuId === s.skuId) };
    setLines((ls) => { const ex = ls.find((l) => l.skuId === s.skuId); return ex ? ls.map((l) => (l.skuId === s.skuId ? { ...l, qty: l.qty + 1 } : l)) : [...ls, { skuId: s.skuId, qty: 1, name: s.name, code: s.code, priceMinor: s.priceMinor, available: s.available, image: s.image, look: s.look, brand: s.brand, sizeMl: s.sizeMl, kind: s.kind }]; });
    setBump(s.skuId); setTimeout(() => setBump(null), 450);
    setQ(''); setResults([]); searchRef.current?.focus();
  };
  const setQty = (skuId: number, qty: number) => setLines((ls) => ls.flatMap((x) => (x.skuId === skuId ? (qty > 0 ? [{ ...x, qty }] : []) : [x])));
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
    manualDiscount: manual.bps || manual.amount ? { bps: manual.bps ? Math.round(Number(manual.bps) * 100) : undefined, amountMinor: manual.amount ? toMinor(manual.amount) : undefined, reason: manual.reason || 'خصم يدوي' } : null,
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
  // the payments actually sent: one method for the whole amount, or the split rows
  const payments: Pay[] = mode === 'split' ? pays.filter((p) => toMinor(p.amount) > 0)
    : [{ method: mode, amount: String(due / 100), tendered: mode === 'cash' ? tendered : undefined, reference: mode !== 'cash' ? ref : undefined }];
  const paid = payments.reduce((s, p) => s + toMinor(p.amount), 0);
  const cashPay = payments.find((p) => p.method === 'cash');
  const change = cashPay && cashPay.tendered ? toMinor(cashPay.tendered) - toMinor(cashPay.amount) : 0;
  const short = cashPay && cashPay.tendered ? change < 0 : false;
  const got = toMinor(tendered);

  async function lookup() {
    setErr(null);
    try { const c = await call('POST', 'pos/customer', { phone }); setCust(c); } catch (e: any) { setErr(e.message); }
  }
  function loadWebCart() {
    const wc = cust?.webCart; if (!wc) return;
    setLines((ls) => {
      const out = [...ls];
      for (const l of wc.lines) { const ex = out.find((x) => x.skuId === l.skuId); if (ex) ex.qty = Math.max(ex.qty, l.qty); else out.push({ skuId: l.skuId, qty: l.qty, name: l.name, code: l.code, priceMinor: l.priceMinor, available: 0, image: l.image, brand: l.brand, sizeMl: l.sizeMl }); }
      return out;
    });
    if (wc.couponCode) setCodes((c) => ({ ...c, coupon: wc.couponCode }));
  }
  // the server refuses a card or transfer without its number: the button waits for it
  const noRef = payments.some((p) => p.method !== 'cash' && !p.reference?.trim());
  const canPay = !busy && !noRef && online && !!quote?.pricing && paid === due && !short && (quote?.shortages?.length ?? 0) === 0 && !(quote?.manualNeedsApproval && !(manual.approverEmail && manual.approverPin)) && !(cust === null && !!phone && !newCust.privacy);
  async function pay() {
    if (!canPay) return;
    setBusy(true); setErr(null);
    try {
      const customer = phone && cust !== undefined ? { phone, name: cust ? undefined : newCust.name || undefined, privacyExplained: cust ? undefined : newCust.privacy, newConsent: cust ? undefined : { whatsapp: newCust.whatsapp, sms: newCust.sms, email: newCust.email } } : null;
      const r: any = await call('POST', 'pos/sell', {
        ...body(), customer, partnerCode: codes.partner || null, sixthGiftSkuId: gift,
        manualDiscount: body().manualDiscount ? { ...body().manualDiscount, approverEmail: manual.approverEmail || undefined, approverPin: manual.approverPin || undefined } : null,
        payments: payments.map((p) => ({ method: p.method, amountMinor: toMinor(p.amount), tenderedMinor: p.method === 'cash' && p.tendered ? toMinor(p.tendered) : undefined, reference: p.reference || undefined })),
        idempotencyKey: key, expectedTotalMinor: quote?.pricing?.totalMinor ?? null,
      });
      const rc: any = await call('GET', 'pos/receipt', { orderId: r.orderId });
      setReceipt({ text: rc.text, number: r.number, orderId: r.orderId, data: rc.receipt, change: Math.max(0, change) });
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  }
  function reset() {
    setLines([]); setPhone(''); setCust(undefined); setNewCust({ name: '', privacy: false, whatsapp: false, sms: false, email: false }); setCodes({ coupon: '', referral: '', partner: '' });
    setPoints(''); setCredit(''); setManual({ bps: '', amount: '', reason: '', approverEmail: '', approverPin: '' }); setGift(null); setQuote(null);
    setMode('cash'); setTendered(''); setRef(''); setPays([{ method: 'cash', amount: '', tendered: '' }, { method: 'card_pos', amount: '' }]); setTool('none');
    setReceipt(null); setErr(null); setKey(newKey()); setRestored(false); localStorage.removeItem(draftKey); searchRef.current?.focus();
  }
  async function hold() {
    if (!lines.length) return;
    try { await call('POST', 'pos/hold', { shiftId: shift.id, label: cust?.name || phone || `${lines.reduce((t, l) => t + l.qty, 0)} قطعة · ${new Date().toLocaleTimeString('fr-MA', { hour: '2-digit', minute: '2-digit' })}`, payload: { lines, phone, codes } }); reset(); } catch (e: any) { setErr(e.message); }
  }
  // keyboard: F2 or / → search, F8 → hold, F9 → pay, Esc → close the open sheet
  const payRef = useRef(pay); payRef.current = pay;
  const holdRef = useRef(hold); holdRef.current = hold;
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA';
      if (e.key === 'F2' || (e.key === '/' && !typing)) { e.preventDefault(); searchRef.current?.focus(); }
      else if (e.key === 'F9') { e.preventDefault(); payRef.current(); }
      else if (e.key === 'F8') { e.preventDefault(); holdRef.current(); }
      else if (e.key === 'Escape') setPanel('none');
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);

  if (receipt) return (
    <div className="pos-center">
      <div className="pos-done">
        <div className="pos-done-head">
          <h2>{receipt.change > 0 ? <>رجّع للزبون {mad(receipt.change)}</> : 'تخلصات'}</h2>
          {receipt.change > 0 && <Notes minor={receipt.change} />}
          <div className="pos-done-btns"><button className="btn btn-gold" onClick={reset} autoFocus>بيع جديد</button><button className="btn btn-outline" onClick={() => window.print()}>طباعة الفاتورة</button></div>
        </div>
        <Receipt r={receipt.data} />
      </div>
    </div>
  );

  const pr = quote?.pricing;
  const shelf = (q.trim().length >= 2 ? results : browse).filter((s) => kind === 'all' || (kind === 'decant' ? s.kind === 'decant' : s.kind !== 'decant'));
  const count = lines.reduce((t, l) => t + l.qty, 0);
  const giftName = (id: number) => { const s = browse.find((b) => b.skuId === id); return s ? `${bare(s.name, s.brand)}${s.sizeMl ? ' · ' + ml(s.sizeMl) : ''}` : `#${id}`; };
  const TOP: [typeof panel, string][] = [['held', 'كيتسناو'], ['return', 'إرجاع / تبديل'], ['cash', 'الصندوق'], ['close', 'تقرير اليوم']];
  return (
    <div className="ps">
      <header className="ps-top">
        <img className="ps-logo" src="/brand/arzen-logo.png" alt="ARZEN" width={1200} height={330} /><b className="ps-t">البيع فالمحل</b>
        <span className="ps-who"><i className={online ? 'on' : ''} aria-hidden />{shift.branch} · {shift.register} · {me}</span>
        <nav className="ps-acts" aria-label="أدوات المحل">
          {TOP.map(([k, label]) => <button key={k} className={`ps-act${panel === k ? ' on' : ''}`} onClick={() => setPanel(panel === k ? 'none' : k)}><span>{label}</span></button>)}
          <a className="ps-act" href="/admin"><span>اللوحة</span></a>
        </nav>
      </header>
      {!online && <div className="alert alert-error ps-alert" role="alert">ما كاينش الاتصال. السلة محفوظة فهاد الجهاز، وتقدر تكمل تجهيزها، ولكن البيع ما كيتأكدش حتى يرجع الانترنت.</div>}
      {restored && online && <div className="alert alert-ok ps-alert" role="status">رجّعنا سلة ما كملاتش محفوظة فهاد الجهاز. راجعها قبل الدفع (الثمن والمخزون كيتحسبو من جديد).</div>}
      {panel !== 'none' && (
        <div className="ps-sheet-bg" onClick={() => setPanel('none')}>
          <div className="ps-sheet" role="dialog" aria-label={TOP.find((t) => t[0] === panel)?.[1]} onClick={(e) => e.stopPropagation()}>
            <div className="ps-sheet-h"><b>{TOP.find((t) => t[0] === panel)?.[1]}</b><button className="ps-x" aria-label="إغلاق" onClick={() => setPanel('none')}>×</button></div>
            {panel === 'cash' && <CashPanel call={call} shiftId={shift.id} onDone={() => setPanel('none')} />}
            {panel === 'close' && <ClosePanel call={call} shiftId={shift.id} shift={shift} me={me} />}
            {panel === 'held' && <HeldPanel call={call} shiftId={shift.id} onResume={(p: any) => { setLines(p.lines ?? []); setPhone(p.phone ?? ''); setCodes(p.codes ?? codes); setPanel('none'); }} />}
            {panel === 'return' && <ReturnPanel call={call} shiftId={shift.id} />}
          </div>
        </div>
      )}
      <div className="ps-grid">
        <section className="ps-shelf" aria-label="العطور">
          <div className="ps-search">
            <input ref={searchRef} autoFocus placeholder="امسح الباركود ولا كتب سمية العطر / الماركة / SKU" value={q}
              onChange={(e) => doSearch(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); doSearch(q, true); } }} aria-label="بحث العطور" />
            {q && <button className="ps-clear" aria-label="مسح" onClick={() => { setQ(''); setResults([]); searchRef.current?.focus(); }}>×</button>}
            <kbd>F2</kbd>
          </div>
          <div className="ps-filters">
            <div className="ps-seg" role="tablist" aria-label="النوع">
              {([['all', 'الكل'], ['bottle', 'قنينات'], ['decant', 'ديكونت']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{l}</button>)}
            </div>
            <div className="ps-brands" role="tablist" aria-label="الماركات">
              <button role="tab" aria-selected={!brand} className={!brand ? 'on' : ''} onClick={() => setBrand('')}>كل الماركات</button>
              {brands.map((b: Brand) => <button key={b.slug} role="tab" aria-selected={brand === b.slug} className={brand === b.slug ? 'on' : ''} onClick={() => { setBrand(b.slug); setQ(''); setResults([]); }}>{b.logo && <img src={b.logo} alt="" />}{b.nameAr}</button>)}
            </div>
          </div>
          <div className="ps-items">
            {shelf.map((s) => {
              const inCart = lines.find((l) => l.skuId === s.skuId)?.qty ?? 0;
              return (
                <button key={s.skuId} style={{ ['--c' as any]: s.look.t }} className={`ps-item${inCart ? ' in' : ''}${bump === s.skuId ? ' bump' : ''}`} onClick={(e) => add(s, e.currentTarget.querySelector('.lp-pic'))} disabled={s.available <= 0}>
                  <span className="ps-img"><Pic look={s.look} size={384} />{inCart > 0 && <em>{inCart}</em>}{s.kind === 'decant' && <u>ديكونت</u>}</span>
                  <span className="ps-it">
                    {s.brand && <small>{s.brand}</small>}
                    <b>{bare(s.name, s.brand)}</b>
                    <span className="ps-it-f"><span className="p">{mad(s.priceMinor)}</span>{s.sizeMl ? <span className="ml">{ml(s.sizeMl)}</span> : null}<span className={s.available > 0 ? (s.available <= 3 ? 'st low' : 'st') : 'st out'}>{s.available > 0 ? `باقي ${s.available}` : 'سالا'}</span></span>
                  </span>
                </button>
              );
            })}
            {q.trim().length >= 2 && !results.length && <p className="muted ps-none">ما لقينا والو. جرّب سمية أخرى ولا امسح الباركود.</p>}
          </div>
        </section>

        <section className="ps-cart" aria-label="السلة">
          <div className="ps-sum"><span>{count === 0 ? 'زبون جديد' : count === 1 ? 'عطر واحد' : count === 2 ? 'جوج عطور' : `${count} قطع`}</span><strong>{mad(count ? (pr ? due : lines.reduce((t, l) => t + l.priceMinor * l.qty, 0)) : 0)}</strong></div>
          <CustomerBox phone={phone} setPhone={setPhone} cust={cust} setCust={setCust} lookup={lookup} newCust={newCust} setNewCust={setNewCust}
            points={points} setPoints={setPoints} credit={credit} setCredit={setCredit} codes={codes} setCodes={setCodes} loadWebCart={loadWebCart} />

          <div className="ps-lines">
            {!lines.length && <p className="ps-empty">ضغط على العطر اللي بغا الزبون، ولا امسح الباركود.</p>}
            {lines.map((l) => {
              const ql = pr?.lines?.find((x: any) => x.skuId === l.skuId && x.kind === 'sale');
              const sh = quote?.shortages?.find((s: any) => s.skuId === l.skuId);
              return (
                <div key={l.skuId} data-line={l.skuId} className={`ps-line${sh ? ' bad' : ''}`}>
                  <Pic look={lookFor(l)} size={256} />
                  <button className="ps-del" aria-label={`حيد ${l.name}`} onClick={() => setQty(l.skuId, 0)}>×</button>
                  <div className="ps-line-t">
                    <b dir="ltr">{bare(l.name, l.brand)}</b>{l.sizeMl ? <span>{ml(l.sizeMl)}</span> : null}
                    <span className="ps-line-p">{ql ? <>{ql.discountMinor ? <s>{mad(ql.grossMinor)}</s> : null}<b>{mad(ql.netMinor)}</b></> : <b>{mad(l.priceMinor * l.qty)}</b>}</span>
                    {ql?.promos?.length ? <span className="ps-promo">{ql.promos.map((p: any) => p.name).join('، ')}</span> : null}
                    {sh && <span className="ps-warn">باقي غير {sh.available}</span>}
                  </div>
                  <div className="ps-qty">
                    <button aria-label="نقص" onClick={() => setQty(l.skuId, l.qty - 1)}>−</button>
                    <b>{l.qty}</b>
                    <button aria-label="زيد" onClick={() => setQty(l.skuId, l.qty + 1)}>+</button>
                  </div>
                </div>
              );
            })}
          </div>

          {lines.length > 0 && (
            <div className="ps-tools">
              <button className={tool === 'codes' || codes.coupon || codes.referral || codes.partner ? 'on' : ''} onClick={() => setTool(tool === 'codes' ? 'none' : 'codes')}>كوبون</button>
              <button className={tool === 'discount' || manual.bps || manual.amount ? 'on' : ''} onClick={() => setTool(tool === 'discount' ? 'none' : 'discount')}>تخفيض</button>
              <button onClick={hold}>خليه يتسنى</button>
              <button onClick={reset}>إلغاء</button>
            </div>
          )}
          {lines.length > 0 && tool === 'codes' && (
            <div className="ps-tool-p">
              <input className="input" placeholder="كوبون" dir="ltr" value={codes.coupon} onChange={(e) => setCodes({ ...codes, coupon: e.target.value.toUpperCase() })} />
              <input className="input" placeholder="كود الإحالة" dir="ltr" value={codes.referral} onChange={(e) => setCodes({ ...codes, referral: e.target.value.toUpperCase() })} />
              <input className="input" placeholder="كود شريك" dir="ltr" value={codes.partner} onChange={(e) => setCodes({ ...codes, partner: e.target.value.toUpperCase() })} />
            </div>
          )}
          {lines.length > 0 && tool === 'discount' && (
            <div className="ps-tool-p">
              <div className="ps-pct">{[5, 10, 15, 20].map((v) => <button key={v} className={manual.bps === String(v) ? 'on' : ''} onClick={() => setManual({ ...manual, bps: manual.bps === String(v) ? '' : String(v), amount: '' })}>{v}%</button>)}</div>
              <input className="input" placeholder="نسبة أخرى %" inputMode="decimal" value={manual.bps} onChange={(e) => setManual({ ...manual, bps: e.target.value, amount: '' })} />
              <input className="input" placeholder="ولا مبلغ (درهم)" inputMode="decimal" value={manual.amount} onChange={(e) => setManual({ ...manual, amount: e.target.value, bps: '' })} />
              {(manual.bps || manual.amount) && <input className="input ps-wide" placeholder="سبب الخصم (ضروري)" value={manual.reason} onChange={(e) => setManual({ ...manual, reason: e.target.value })} />}
              {quote?.manualNeedsApproval && (
                <div className="alert alert-error ps-wide stack" style={{ gap: 6 }}>
                  الخصم فوق الحد ديالك، خاص موافقة المسؤول:
                  <input className="input" type="email" dir="ltr" placeholder="بريد المسؤول" value={manual.approverEmail} onChange={(e) => setManual({ ...manual, approverEmail: e.target.value })} />
                  <input className="input" type="password" inputMode="numeric" placeholder="PIN المسؤول" value={manual.approverPin} onChange={(e) => setManual({ ...manual, approverPin: e.target.value })} />
                </div>
              )}
            </div>
          )}
          {quote?.sixthGift?.eligible && (
            <label className="ps-gift"><span>هدية الطلب السادس متاحة</span>
              <select className="input" value={gift ?? ''} onChange={(e) => setGift(e.target.value ? Number(e.target.value) : null)}><option value="">اختار الهدية</option>{quote.sixthGift.giftSkuIds.map((g: number) => <option key={g} value={g}>{giftName(g)}</option>)}</select>
            </label>
          )}

          {pr && (pr.subtotalMinor !== due || pr.applied?.length > 0 || pr.rejected?.length > 0) && (
            <div className="ps-totals">
              <div><span>المجموع</span><span>{mad(pr.subtotalMinor)}</span></div>
              {pr.applied?.map((a: any) => <div key={String(a.id)} className="ok"><span>{a.name}</span><span>− {mad(a.amountMinor)}</span></div>)}
              {(codes.coupon || codes.referral || codes.partner) && pr.rejected?.filter((r: any) => r.id !== 'manual').map((r: any) => <div key={String(r.id)} className="bad sm"><span>{r.name}</span><span>{r.reason}</span></div>)}
              {pr.creditUsedMinor > 0 && <div className="ok"><span>الرصيد</span><span>− {mad(pr.creditUsedMinor)}</span></div>}
            </div>
          )}

          {pr && (
            <div className="ps-pay">
              <div className="ps-methods" role="tablist" aria-label="طريقة الدفع">
                {([['cash', 'كاش'], ['card_pos', 'كارط'], ['bank_transfer', 'تحويل'], ['split', 'مقسوم']] as const).map(([k, l]) => (
                  <button key={k} role="tab" aria-selected={mode === k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{l}</button>
                ))}
              </div>
              {mode === 'cash' && (
                <div className="ps-cash">
                  <div className="ps-got"><label>عطاك<input className="input" inputMode="decimal" placeholder="0" aria-label="المبلغ المستلم" value={tendered} onChange={(e) => setTendered(e.target.value)} /></label>
                    <button className={got === due ? 'on' : ''} onClick={() => setTendered(String(due / 100))}>بالضبط</button>{tendered && <button onClick={() => setTendered('')}>عاود الحساب</button>}</div>
                  <div className="ps-notes" role="group" aria-label="الفلوس اللي عطاك الزبون">{CASH.map(([v, c]) => <button key={v} className={v < 20 ? 'c' : ''} style={{ ['--n' as any]: c }} aria-label={`زيد ${v} درهم`} onClick={() => setTendered(String((got + v * 100) / 100))}>{v}</button>)}</div>
                </div>
              )}
              {(mode === 'card_pos' || mode === 'bank_transfer') && (
                <input className="input" dir="ltr" placeholder={mode === 'card_pos' ? 'رقم العملية من جهاز TPE (ضروري)' : 'مرجع التحويل (ضروري)'} value={ref} onChange={(e) => setRef(e.target.value)} />
              )}
              {mode === 'split' && (
                <div className="stack" style={{ gap: 6 }}>
                  {pays.map((p, i) => (
                    <div key={i} className="ps-split">
                      <select className="input" value={p.method} onChange={(e) => setPays(pays.map((x, j) => (j === i ? { ...x, method: e.target.value as any } : x)))}><option value="cash">كاش</option><option value="card_pos">بطاقة</option><option value="bank_transfer">تحويل</option></select>
                      <input className="input" inputMode="decimal" placeholder="المبلغ" value={p.amount} onChange={(e) => setPays(pays.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
                      {p.method === 'cash' ? <input className="input" inputMode="decimal" placeholder="المستلم" value={p.tendered ?? ''} onChange={(e) => setPays(pays.map((x, j) => (j === i ? { ...x, tendered: e.target.value } : x)))} />
                        : <input className="input" placeholder="رقم العملية" dir="ltr" value={p.reference ?? ''} onChange={(e) => setPays(pays.map((x, j) => (j === i ? { ...x, reference: e.target.value } : x)))} />}
                      {pays.length > 1 && <button className="ps-x" aria-label="حيد" onClick={() => setPays(pays.filter((_, j) => j !== i))}>×</button>}
                    </div>
                  ))}
                  <div className="row between">
                    <button className="btn btn-ghost btn-sm" onClick={() => setPays([...pays, { method: 'card_pos', amount: String(Math.max(0, due - paid) / 100) }])}>+ طريقة أخرى</button>
                    {pays.length && <button className="btn btn-ghost btn-sm" onClick={() => { const rest = due - pays.slice(1).reduce((s, p) => s + toMinor(p.amount), 0); setPays(pays.map((p, j) => (j === 0 ? { ...p, amount: String(Math.max(0, rest) / 100) } : p))); }}>كمّل الباقي فالأول</button>}
                  </div>
                  {paid !== due && <div className="ps-warn">مجموع الدفعات {mad(paid)} ≠ المستحق {mad(due)}</div>}
                  {change > 0 && <div className="ps-change">الباقي <b>{mad(change)}</b></div>}
                </div>
              )}
            </div>
          )}
          {err && <div className="alert alert-error" role="alert">{err}</div>}
          <div className="ps-foot">
            {pr && mode === 'cash' && change > 0 && <div className="ps-change"><b>رجّع ليه {mad(change)}</b><Notes minor={change} /></div>}
            {pr && mode === 'cash' && short && <div className="ps-change"><b>باقي {mad(-change)}</b></div>}
            <button className="ps-paybtn" disabled={!canPay} onClick={pay}>
            {busy ? 'كنسجلو البيع…' : <>تخلصات<kbd>F9</kbd></>}
          </button>
          </div>
        </section>
      </div>
    </div>
  );
}

/** An amount shown as the notes and coins to take out of the drawer. */
function Notes({ minor }: { minor: number }) {
  return <span className="ps-back">{inCash(minor).map(({ v, c, k }) => <span key={v}><i className={v < 20 ? 'c' : ''} style={{ ['--n' as any]: c }}>{v}</i>{k > 1 && ` ×${k}`}</span>)}</span>;
}

/** The customer, linked to the website account: same phone, points, vouchers, coupons and open web basket. */
function CustomerBox({ phone, setPhone, cust, setCust, lookup, newCust, setNewCust, points, setPoints, credit, setCredit, codes, setCodes, loadWebCart }: any) {
  const [open, setOpen] = useState(false);
  if (!cust && cust !== null) return (
    <div className="ps-cust">
      
      <input className="input" dir="ltr" placeholder="رقم الزبون 06… ولا امسح بطاقة العضوية" aria-label="هاتف الزبون أو بطاقة العضوية" value={phone}
        onChange={(e) => { setPhone(e.target.value); setCust(undefined); }} onKeyDown={(e) => { if (e.key === 'Enter' && phone.length >= 9) { e.preventDefault(); lookup(); } }} />
      <button className="btn btn-outline btn-sm" disabled={phone.length < 9} onClick={lookup}>لقا</button>
    </div>
  );
  if (cust === null) return (
    <div className="ps-cust-card">
      <div className="ps-cust-h"><div><b>زبون جديد</b><small dir="ltr">{phone}</small></div><button className="ps-x" aria-label="بدّل الزبون" onClick={() => { setPhone(''); setCust(undefined); }}>×</button></div>
      {phone.startsWith('ARZEN-M:') ? <div className="alert alert-error">بطاقة عضوية ما معروفاش ولا موقوفة.</div> : (
        <div className="stack" style={{ gap: 6 }}>
          <small className="muted">كيتصاوب ليه حساب فالموقع بنفس الرقم ملي تخلص.</small>
          <input className="input" placeholder="السمية" value={newCust.name} onChange={(e) => setNewCust({ ...newCust, name: e.target.value })} />
          <label className="check"><input type="checkbox" checked={newCust.privacy} onChange={(e) => setNewCust({ ...newCust, privacy: e.target.checked })} /> شرحت للزبون سياسة الخصوصية ووافق نحفظو رقمو</label>
          <div className="row" style={{ gap: 10 }}><small className="muted">يقبل الرسائل:</small>{(['whatsapp', 'sms', 'email'] as const).map((ch) => <label key={ch} className="check"><input type="checkbox" checked={newCust[ch]} onChange={(e) => setNewCust({ ...newCust, [ch]: e.target.checked })} /> {ch}</label>)}</div>
        </div>
      )}
    </div>
  );
  const c = cust;
  const used = (code: string) => codes.coupon === code;
  return (
    <div className="ps-cust-card">
      <div className="ps-cust-h">
        
        <div><b>{c.name ?? 'زبون'}</b><small><span dir="ltr">{c.phone}</span> · {c.tier}</small></div>
        <button className="ps-x" aria-label="بدّل الزبون" onClick={() => { setPhone(''); setCust(undefined); setPoints(''); setCredit(''); }}>×</button>
      </div>
      <div className="ps-wallet">
        {c.pointsUsable > 0 ? (
          <button className={`ps-w${points ? ' on' : ''}`} onClick={() => setPoints(points ? '' : String(c.pointsUsable))}><span><b>{c.points.available} نقطة</b><small>{points ? 'مستعملة ✓' : `تسوى ${mad(c.pointsValueMinor)}`}</small></span></button>
        ) : <span className="ps-w off"><span><b>{c.points.available} نقطة</b><small>{c.points.pending ? `${c.points.pending} معلّقة` : 'ما كافياش دابا'}</small></span></span>}
        {c.creditMinor > 0 ? (
          <button className={`ps-w${credit ? ' on' : ''}`} onClick={() => setCredit(credit ? '' : String(c.creditMinor / 100))}><span><b>{mad(c.creditMinor)}</b><small>{credit ? 'مستعمل ✓' : `رصيد · ${c.vouchers?.length ?? 0} قسيمة`}</small></span></button>
        ) : <span className="ps-w off"><span><b>0 د</b><small>رصيد</small></span></span>}
        <span className="ps-w off"><span><b>{c.stamps}/{c.stampsRequired ?? '—'}</b><small>{c.giftAvailable ? 'عندو هدية' : 'الأختام'}</small></span></span>
      </div>
      {c.webCart && (
        <button className="ps-webcart" onClick={loadWebCart}><span><b>سلة الموقع: {c.webCart.lines.reduce((t: number, l: any) => t + l.qty, 0)} قطعة</b><small>{c.webCart.lines.slice(0, 2).map((l: any) => bare(l.name, l.brand)).join('، ')}{c.webCart.couponCode ? ` · كوبون ${c.webCart.couponCode}` : ''}</small></span><em>زيدها للسلة</em></button>
      )}
      {(c.coupons?.length > 0 || c.referralCode || c.recentOrders?.length > 0) && <button className="ps-more" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? 'خبّي' : `الكوبونات (${c.coupons?.length ?? 0}) والطلبات`}</button>}
      {open && (
        <div className="ps-cust-more">
          {c.coupons?.length > 0 && <div className="ps-coupons">{c.coupons.map((k: any) => (
            <button key={k.code} className={`ps-coupon${used(k.code) ? ' on' : ''}`} onClick={() => setCodes({ ...codes, coupon: used(k.code) ? '' : k.code })}>
              <b dir="ltr">{k.code}</b><span>{k.name}</span><small>{k.bps ? `−${k.bps / 100}%` : k.amountMinor ? `−${mad(k.amountMinor)}` : ''}{k.minSubtotalMinor ? ` · من ${mad(k.minSubtotalMinor)}` : ''}{k.endsAt ? ` · حتى ${new Date(k.endsAt).toLocaleDateString('fr-MA')}` : ''}</small><em>{used(k.code) ? 'مطبّق ✓' : 'طبّق'}</em>
            </button>
          ))}</div>}
          {c.vouchers?.length > 0 && <ul className="ps-vouchers">{c.vouchers.map((v: any) => <li key={v.id}><span>{VOUCHER[v.source] ?? v.source}</span><b>{mad(v.remainingMinor)}</b>{v.expiresAt && <small>حتى {new Date(v.expiresAt).toLocaleDateString('fr-MA')}</small>}{v.scoped && <small>بشروط</small>}</li>)}</ul>}
          {c.referralCode && <div className="ps-ref">كود الإحالة ديالو <b dir="ltr">{c.referralCode}</b></div>}
          {c.recentOrders?.length > 0 && <ul className="ps-orders">{c.recentOrders.map((o: any) => <li key={o.number}><span className={`ch ${o.channel}`}>{o.channel === 'pos' ? 'المحل' : 'الموقع'}</span><span dir="ltr">{o.number}</span><span>{new Date(o.createdAt).toLocaleDateString('fr-MA')}</span><b>{mad(o.total_minor)}</b></li>)}</ul>}
        </div>
      )}
    </div>
  );
}
const VOUCHER: Record<string, string> = { referral: 'مكافأة الإحالة', refund: 'رصيد مرتجع', discovery: 'رصيد علبة الاكتشاف', manual: 'رصيد يدوي', gift_card: 'بطاقة هدية', birthday: 'هدية عيد الميلاد' };

function CashPanel({ call, shiftId, onDone }: any) {
  const [f, setF] = useState({ type: 'cash_out', amount: '', reason: '', destination: 'bank' });
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="stack">
      <div className="ps-seg big">
        <button className={f.type === 'cash_in' ? 'on' : ''} onClick={() => setF({ ...f, type: 'cash_in' })}>دخّل فلوس للصندوق</button>
        <button className={f.type === 'cash_out' ? 'on' : ''} onClick={() => setF({ ...f, type: 'cash_out' })}>خرّج فلوس من الصندوق</button>
      </div>
      <input className="input" inputMode="decimal" placeholder="المبلغ (درهم)" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
      <input className="input" placeholder="السبب (مثلا: صرف، إيداع فالبنكة، مصروف)" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
      {f.type === 'cash_out' && <div className="ps-seg"><button className={f.destination === 'bank' ? 'on' : ''} onClick={() => setF({ ...f, destination: 'bank' })}>إيداع بنكي</button><button className={f.destination === 'expense' ? 'on' : ''} onClick={() => setF({ ...f, destination: 'expense' })}>مصروف</button></div>}
      <button className="btn btn-gold" disabled={!toMinor(f.amount) || f.reason.trim().length < 3} onClick={async () => { try { await call('POST', 'pos/cash', { shiftId, type: f.type, amountMinor: toMinor(f.amount), reason: f.reason, destination: f.type === 'cash_out' ? f.destination : undefined }); setMsg('تسجّل ✓'); setTimeout(onDone, 700); } catch (e: any) { setMsg(e.message); } }}>سجّل</button>
      {msg && <div className={msg.endsWith('✓') ? 'alert alert-ok' : 'alert alert-error'}>{msg}</div>}
    </div>
  );
}

const MNAME: Record<string, string> = { cash: 'كاش', card_pos: 'بطاقة', bank_transfer: 'تحويل' };
/** Day report for this shift and the blind cash count that closes it. Printable on the till printer. */
function ClosePanel({ call, shiftId, shift, me }: any) {
  const [sum, setSum] = useState<any>(null);
  const [counted, setCounted] = useState('');
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<any>(null);
  const [closing, setClosing] = useState(false);
  useEffect(() => { call('GET', 'pos/shift/summary', { shiftId }).then(setSum).catch((e: any) => setErr(e.message)); }, [call, shiftId]);
  const variance = sum && counted !== '' ? toMinor(counted) - sum.expectedCashMinor : 0;
  const s = done ?? sum;
  return (
    <div className="stack">
      {err && <div className="alert alert-error">{err}</div>}
      {!s ? <p className="muted">…</p> : (
        <article className="rcpt ps-report" aria-label="تقرير اليوم">
          <header className="rcpt-head"><img src="/brand/arzen-wordmark.png" alt="ARZEN" width={1200} height={212} /><span>تقرير الوردية · Rapport de caisse</span><span className="rcpt-small">{shift.branch} · {shift.register} · {me}</span>
            <span className="rcpt-small" dir="ltr">{new Date(s.openedAt ?? shift.openedAt).toLocaleString('fr-MA', { timeZone: 'Africa/Casablanca' })}{done ? ' → ' + new Date().toLocaleString('fr-MA', { timeZone: 'Africa/Casablanca' }) : ''}</span></header>
          <div className="ps-kpis">
            <div><small>المبيعات</small><b>{s.salesCount}</b></div>
            <div><small>المداخيل</small><b>{mad(s.salesTotalMinor)}</b></div>
            <div><small>الخصومات</small><b>{mad(s.discountsMinor)}</b></div>
          </div>
          <div className="rcpt-totals">
            {s.byMethod.map((m: any) => <div key={m.method}><span>{MNAME[m.method] ?? m.method} ({m.orders})</span><span dir="ltr">{mad(m.totalMinor)}</span></div>)}
            {!s.byMethod.length && <div><span>ما كاين حتى بيع</span><span /></div>}
            <div><span>النقد فالبداية</span><span dir="ltr">{mad(s.openingCashMinor)}</span></div>
            {s.cashInMinor > 0 && <div><span>دخول نقد</span><span dir="ltr">+{mad(s.cashInMinor)}</span></div>}
            {s.cashOutMinor > 0 && <div><span>خروج نقد</span><span dir="ltr">−{mad(s.cashOutMinor)}</span></div>}
            {s.cashRefundsMinor > 0 && <div><span>مرتجعات نقدًا ({s.refundsCount})</span><span dir="ltr">−{mad(s.cashRefundsMinor)}</span></div>}
            {done && <><div className="rcpt-grand"><span>المتوقع فالصندوق</span><span dir="ltr">{mad(done.expectedCashMinor)}</span></div><div><span>المعدود</span><span dir="ltr">{mad(done.countedCashMinor)}</span></div><div><span>الفرق</span><span dir="ltr">{mad(done.varianceMinor)}</span></div></>}
          </div>
          {s.topItems?.length > 0 && <div className="ps-top5"><small>الأكثر مبيعًا اليوم</small>{s.topItems.map((t: any, i: number) => <div key={i}><span>{t.name}{t.sizeMl ? ` · ${t.sizeMl}ml` : ''}</span><span>×{t.qty}</span></div>)}</div>}
        </article>
      )}
      {done ? (
        <div className="row"><button className="btn btn-outline" onClick={() => window.print()}>طبع التقرير</button><button className="btn btn-gold" onClick={() => location.reload()}>متابعة</button></div>
      ) : (
        <>
          <div className="row"><button className="btn btn-ghost btn-sm" disabled={!s} onClick={() => window.print()}>طبع التقرير</button>{!closing && <button className="btn btn-outline btn-sm" onClick={() => setClosing(true)}>سدّ الوردية</button>}</div>
          {closing && (
            <div className="ps-closebox stack">
              <p className="muted" style={{ margin: 0 }}>عدّ الفلوس لي فالدرج بلا ما تشوف المتوقع، ومن بعد دخّلها.</p>
              <input className="input" inputMode="decimal" placeholder="النقد المعدود (درهم)" value={counted} onChange={(e) => setCounted(e.target.value)} />
              {counted !== '' && sum && <span className={variance ? 'bad' : 'ok'}>الفرق: {mad(variance)}</span>}
              {variance !== 0 && counted !== '' && <input className="input" placeholder="سبب الفرق (ضروري)" value={reason} onChange={(e) => setReason(e.target.value)} />}
              <button className="btn btn-gold" disabled={counted === '' || (variance !== 0 && reason.length < 3)} onClick={async () => { try { setDone(await call('POST', 'pos/shift/close', { shiftId, countedCashMinor: toMinor(counted), varianceReason: reason || undefined })); } catch (e: any) { setErr(e.message); } }}>سدّ الوردية</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function HeldPanel({ call, shiftId, onResume }: any) {
  const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => { call('GET', 'pos/held', { shiftId }).then(setRows).catch(() => setRows([])); }, [call, shiftId]);
  return (
    <div className="ps-held">
      {rows === null ? <p className="muted">…</p> : rows.length ? rows.map((r) => (
        <button key={r.id} className="ps-held-i" onClick={async () => onResume(await call('POST', 'pos/resume', { id: Number(r.id) }))}><span><b>{r.label}</b><small>{new Date(r.created_at).toLocaleTimeString('fr-MA', { hour: '2-digit', minute: '2-digit' })}</small></span><em>رجّعها</em></button>
      )) : <p className="muted">ما كاين حتى زبون كيتسنى. استعمل «خليه يتسنى» (F8) باش تخلي زبون ينتظر وتخدم الآخر.</p>}
    </div>
  );
}

/** Returns and exchanges at the counter: find the receipt, pick what comes back and its condition, refund cash / card / store credit. */
function ReturnPanel({ call, shiftId }: any) {
  const [num, setNum] = useState('');
  const [o, setO] = useState<any>(null);
  const [pick, setPick] = useState<Record<number, { qty: number; condition: 'sealed' | 'opened' | 'damaged' }>>({});
  const [reason, setReason] = useState('');
  const [refund, setRefund] = useState<'cash' | 'card' | 'store_credit'>('cash');
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<any>(null);
  const [key, setKey] = useState(newKey);
  const [busy, setBusy] = useState(false);
  async function find() { setErr(null); setO(null); setPick({}); setDone(null); try { setO(await call('GET', 'pos/order', { number: num })); } catch (e: any) { setErr(e.message); } }
  const chosen = Object.entries(pick).filter(([, v]) => v.qty > 0);
  const total = o ? chosen.reduce((s, [id, v]) => s + (o.lines.find((l: any) => l.orderLineId === Number(id))?.unitRefundMinor ?? 0) * v.qty, 0) : 0;
  if (done) return (
    <div className="stack">
      <div className="alert alert-ok">تسجّل المرتجع {done.number} ✓ — {refund === 'cash' ? `رجّع للزبون ${mad(done.refundMinor)} من الصندوق` : refund === 'card' ? `رجّع ${mad(done.refundMinor)} للبطاقة من جهاز TPE` : `تزاد ${mad(done.refundMinor)} لرصيد الزبون (كيبان فحسابو فالموقع)`}</div>
      <p className="muted" style={{ margin: 0 }}>للتبديل: سدّ هاد النافذة وبيع العطر الجديد. إلا رجّعتي كرصيد، لقا الزبون وطبّق الرصيد ديالو.</p>
      <button className="btn btn-gold" onClick={() => { setDone(null); setO(null); setNum(''); setPick({}); setReason(''); setKey(newKey()); }}>مرتجع آخر</button>
    </div>
  );
  return (
    <div className="stack">
      <div className="row"><input className="input" dir="ltr" placeholder="رقم الفاتورة (مكتوب فالتيكي)" value={num} onChange={(e) => setNum(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && num.length >= 3) find(); }} autoFocus style={{ flex: 1 }} /><button className="btn btn-outline" disabled={num.length < 3} onClick={find}>لقا</button></div>
      {err && <div className="alert alert-error">{err}</div>}
      {o && (
        <>
          <div className="ps-ret-h"><b dir="ltr">{o.number}</b><span>{o.channel === 'pos' ? 'المحل' : 'الموقع'} · {new Date(o.createdAt).toLocaleDateString('fr-MA')} · {mad(o.totalMinor)}</span>{o.customer && <span>{o.customer}</span>}</div>
          {!o.returnable && <div className="alert alert-error">هاد الطلب ما يمكنش يترجع (الحالة: {o.status}).</div>}
          {o.returnable && o.lines.map((l: any) => {
            const v = pick[l.orderLineId] ?? { qty: 0, condition: 'sealed' as const };
            return (
              <div key={l.orderLineId} className={`ps-ret-l${l.left ? '' : ' off'}`}>
                <div><b>{l.name}{l.sizeMl ? ` · ${l.sizeMl}ml` : ''}</b><small>{l.kind !== 'sale' ? 'هدية — ما كتترجعش' : `تباع ${l.qty} · يمكن ترجع ${l.left} · ${mad(l.unitRefundMinor)} للوحدة`}</small></div>
                {l.left > 0 && <>
                  <div className="ps-qty"><button aria-label="نقص" onClick={() => setPick({ ...pick, [l.orderLineId]: { ...v, qty: Math.max(0, v.qty - 1) } })}>−</button><b>{v.qty}</b><button aria-label="زيد" onClick={() => setPick({ ...pick, [l.orderLineId]: { ...v, qty: Math.min(l.left, v.qty + 1) } })}>+</button></div>
                  <select className="input" value={v.condition} onChange={(e) => setPick({ ...pick, [l.orderLineId]: { ...v, condition: e.target.value as any } })} aria-label="الحالة">
                    <option value="sealed">مسدود (يرجع للبيع)</option><option value="opened">محلول (حجر)</option><option value="damaged">خاسر (إتلاف)</option>
                  </select>
                </>}
              </div>
            );
          })}
          {o.returnable && <>
            {o.lines.some((l: any) => l.decant) && <small className="muted">الديكونت ما كيرجعش للبيع، كيمشي للحجر حتى يتراجع.</small>}
            <input className="input" placeholder="سبب الإرجاع (ضروري)" value={reason} onChange={(e) => setReason(e.target.value)} />
            <div className="ps-seg big">
              <button className={refund === 'cash' ? 'on' : ''} onClick={() => setRefund('cash')}>كاش</button>
              <button className={refund === 'card' ? 'on' : ''} onClick={() => setRefund('card')}>للبطاقة</button>
              <button className={refund === 'store_credit' ? 'on' : ''} disabled={!o.hasCustomer} onClick={() => setRefund('store_credit')}>رصيد للزبون</button>
            </div>
            <button className="btn btn-gold" disabled={busy || !chosen.length || reason.trim().length < 3} onClick={async () => {
              setBusy(true); setErr(null);
              try { setDone(await call('POST', 'pos/return', { shiftId, orderId: o.orderId, reason, refund, idempotencyKey: key, lines: chosen.map(([id, v]) => ({ orderLineId: Number(id), qty: v.qty, condition: v.condition })) })); } catch (e: any) { setErr(e.message); }
              setBusy(false);
            }}>{chosen.length ? `رجّع ${mad(total)}` : 'اختار شنو غادي يرجع'}</button>
          </>}
        </>
      )}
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
