'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, newKey } from './api';
import { t, money, type Lang } from '@/lib/i18n';
import { Bottle } from './Bottle';

export function CartClient({ lang, initial, cities, webBranchId, stores, profile }: { lang: Lang; initial: any; cities: string[]; webBranchId: number | null; stores: { id: number; name: string; city: string }[]; profile: any }) {
  const d = t(lang);
  const router = useRouter();
  const [cart, setCart] = useState<any>(initial);
  const [city, setCity] = useState<string>(profile?.city && cities.includes(profile.city) ? profile.city : '');
  const [method, setMethod] = useState<'delivery' | 'pickup'>('delivery');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [key] = useState(newKey);
  const [codes, setCodes] = useState({ couponCode: initial?.codes?.coupon ?? '', referralCode: initial?.codes?.referral ?? '' });

  async function refresh(c = city, m = method) { setCart(await api('GET', 'cart', { city: c || undefined, deliveryMethod: m })); }
  async function setQty(skuId: number, qty: number, flashCampaignId: number | null) {
    setErr(null);
    try { await api('POST', 'cart/line', { skuId, qty, flashCampaignId }); await refresh(); router.refresh(); } catch (e: any) { setErr(e.message); }
  }
  async function applyCodes() {
    setErr(null);
    try { await api('POST', 'cart/codes', { couponCode: codes.couponCode || null, referralCode: codes.referralCode || null }); await refresh(); } catch (e: any) { setErr(e.message); }
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setErr(null); setBusy(true);
    const f = new FormData(e.currentTarget);
    const branchId = method === 'pickup' ? Number(f.get('store')) : webBranchId;
    try {
      const r = await api('POST', 'checkout', {
        branchId, idempotencyKey: key, deliveryMethod: method, paymentMethod: method === 'pickup' ? 'store_pickup' : 'cod',
        contact: { name: f.get('name'), phone: f.get('phone'), email: f.get('email') || '' },
        address: method === 'delivery' ? { city, district: f.get('district') || undefined, line1: f.get('line1'), instructions: f.get('instructions') || undefined } : null,
        consent: { whatsapp: f.get('c_wa') === 'on', sms: f.get('c_sms') === 'on', email: f.get('c_email') === 'on' },
      });
      router.push(`/order/${r.trackingToken}`); router.refresh();
    } catch (e: any) { setErr(e.details?.map?.((x: any) => `${x.path}: ${x.message}`).join(' · ') || e.message); setBusy(false); }
  }

  if (!cart?.items?.length) return (
    <div className="container page" style={{ textAlign: 'center' }}>
      <h1>{d.cart}</h1><p className="muted">{d.emptyCart}</p><Link href="/shop" className="btn btn-gold">{d.continueShopping}</Link>
    </div>
  );
  const pr = cart.pricing;
  return (
    <div className="container page">
      <h1>{d.cart}</h1>
      <div className="two-col">
        <div className="stack">
          {cart.items.map((it: any) => {
            const line = pr?.lines?.find((l: any) => l.skuId === it.skuId && l.kind === 'sale');
            return (
              <div key={it.skuId} className="panel row" style={{ alignItems: 'center' }}>
                <div style={{ width: 70 }}>{it.image && !it.image.startsWith('/media/test/') ? <img src={it.image} alt="" className="prod-img" /> : <div className="bottle-ph"><Bottle label={it.name} /></div>}</div>
                <div style={{ flex: 1, minWidth: 160 }}>
                  <Link href={`/p/${it.slug}`} className="latin" style={{ fontWeight: 700, fontSize: 18 }}>{it.name}</Link>
                  <div className="muted" style={{ fontSize: 13 }}>{it.sizeMl ? `${it.sizeMl}ml` : ''} {it.flashCampaignId ? '· ARZEN FLASH' : ''}</div>
                  {it.available < it.qty && <div className="alert alert-warn" style={{ padding: '4px 8px' }}>{lang === 'ar' ? `المتوفر ${it.available} فقط` : `Seulement ${it.available} disponibles`}</div>}
                </div>
                <div className="qty" aria-label={d.size}>
                  <button type="button" aria-label="-" onClick={() => setQty(it.skuId, it.qty - 1, it.flashCampaignId)}>−</button>
                  <span aria-live="polite">{it.qty}</span>
                  <button type="button" aria-label="+" onClick={() => setQty(it.skuId, it.qty + 1, it.flashCampaignId)}>+</button>
                </div>
                <div style={{ minWidth: 90, textAlign: 'end' }}><b>{money(line?.netMinor ?? null, lang)}</b></div>
              </div>
            );
          })}
          <div className="panel soft stack">
            <div className="row">
              <label className="field" style={{ flex: 1 }}>{d.coupon}<input className="input" value={codes.couponCode} onChange={(e) => setCodes({ ...codes, couponCode: e.target.value })} /></label>
              <label className="field" style={{ flex: 1 }}>{d.referral}<input className="input" value={codes.referralCode} onChange={(e) => setCodes({ ...codes, referralCode: e.target.value })} /></label>
            </div>
            <button type="button" className="btn btn-outline btn-sm" onClick={applyCodes} style={{ justifySelf: 'start' }}>{d.apply}</button>
            {pr?.rejected?.map((r: any) => <div key={String(r.id)} className="alert alert-warn">{r.name}: {r.reason}</div>)}
            {pr?.progress?.map((p: any) => <div key={p.promotionId} className="alert">{p.label}: {money(p.remainingMinor, lang)}</div>)}
          </div>
        </div>
        <form className="panel stack" onSubmit={submit}>
          <h2 style={{ margin: 0, fontSize: 20 }}>{d.checkout}</h2>
          <div className="row" role="radiogroup" aria-label={d.delivery}>
            <button type="button" className="chip" aria-pressed={method === 'delivery'} onClick={() => { setMethod('delivery'); refresh(city, 'delivery'); }}>{d.delivery}</button>
            {stores.length > 0 && <button type="button" className="chip" aria-pressed={method === 'pickup'} onClick={() => { setMethod('pickup'); refresh(city, 'pickup'); }}>{d.pickup}</button>}
          </div>
          <label className="field">{d.name}<input className="input" name="name" required minLength={2} autoComplete="name" defaultValue={profile?.name ?? ''} /></label>
          <label className="field">{d.phone}<input className="input" name="phone" required inputMode="tel" autoComplete="tel" placeholder="06 XX XX XX XX" defaultValue={profile?.phone_e164 ?? ''} dir="ltr" /></label>
          <label className="field">{d.email}<input className="input" name="email" type="email" autoComplete="email" defaultValue={profile?.email ?? ''} dir="ltr" /></label>
          {method === 'delivery' ? (
            <>
              <label className="field">{d.city}
                <select className="input" required value={city} onChange={(e) => { setCity(e.target.value); refresh(e.target.value); }}>
                  <option value="">—</option>{cities.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label className="field">{d.district}<input className="input" name="district" /></label>
              <label className="field">{d.address}<input className="input" name="line1" required minLength={3} autoComplete="street-address" /></label>
              <label className="field">{d.instructions}<input className="input" name="instructions" /></label>
            </>
          ) : (
            <label className="field">{d.pickup}<select className="input" name="store" required>{stores.map((s) => <option key={s.id} value={s.id}>{s.name} — {s.city}</option>)}</select></label>
          )}
          <fieldset className="stack" style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 12 }}>
            <legend style={{ fontWeight: 700, fontSize: 14 }}>{d.consentTitle}</legend>
            <label className="check"><input type="checkbox" name="c_wa" /> {d.consentWa}</label>
            <label className="check"><input type="checkbox" name="c_sms" /> {d.consentSms}</label>
            <label className="check"><input type="checkbox" name="c_email" /> {d.consentEmail}</label>
            <small className="muted">{d.consentNote}</small>
          </fieldset>
          <dl className="stack" style={{ gap: 6, margin: 0 }}>
            <div className="row between"><dt>{d.subtotal}</dt><dd style={{ margin: 0 }}>{money(pr?.subtotalMinor, lang)}</dd></div>
            {pr?.discountMinor > 0 && <div className="row between"><dt>{d.discount}</dt><dd style={{ margin: 0 }}>− {money(pr.discountMinor, lang)}</dd></div>}
            <div className="row between"><dt>{d.shipping}</dt><dd style={{ margin: 0 }}>{pr?.shippingKnown ? money(pr.shippingMinor, lang) : d.shippingUnknown}</dd></div>
            <div className="row between" style={{ fontSize: 20, fontWeight: 800 }}><dt>{d.total}</dt><dd style={{ margin: 0 }}>{money(pr?.totalMinor, lang)}</dd></div>
          </dl>
          <div className="pill" style={{ justifySelf: 'start' }}>{method === 'pickup' ? d.pickup : d.cod}</div>
          {err && <div className="alert alert-error" role="alert">{err}</div>}
          <button className="btn btn-gold" disabled={busy || (method === 'delivery' && !city)}>{busy ? d.loading : d.placeOrder}</button>
        </form>
      </div>
    </div>
  );
}
