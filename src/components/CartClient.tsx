'use client';
import { imgSet } from '@/lib/img';
import { withLang } from '@/lib/seo';
import { useEffect, useRef, useState } from 'react';
import { track } from './Tracker';
import Link from '@/components/LLink';
import { useRouter } from 'next/navigation';
import { api, newKey } from './api';
import { t, money, type Lang } from '@/lib/i18n';
import { WatchArt } from './watch/WatchArt';
import { nowPrice } from '@/lib/price';
import { TombolaPromise } from './Tombola';
import type { TombolaOffer } from '@/lib/tombola';

export function CartClient({ lang, initial, cities, webBranchId, stores, profile, freeOverMinor = null, decants = true, tombola = null }: { tombola?: { offer: TombolaOffer; firstOrder: boolean | null } | null; decants?: boolean; lang: Lang; initial: any; cities: string[]; webBranchId: number | null; stores: { id: number; name: string; city: string }[]; profile: any; freeOverMinor?: number | null }) {
  const d = t(lang);
  const router = useRouter();
  const [cart, setCart] = useState<any>(initial);
  const [city, setCity] = useState<string>(profile?.city && cities.includes(profile.city) ? profile.city : '');
  const [method, setMethod] = useState<'delivery' | 'pickup'>('delivery');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [key] = useState(newKey);
  const [codes, setCodes] = useState({ couponCode: initial?.codes?.coupon ?? '', referralCode: initial?.codes?.referral ?? '' });

  useEffect(() => { if (initial?.items?.length) track('checkout_start'); }, [initial?.items?.length]);
  const [sugg, setSugg] = useState<any[]>([]);
  const itemKey = (cart?.items ?? []).map((i: any) => i.productId).join(',');
  useEffect(() => { if (itemKey) api<any[]>('GET', 'cart/suggest').then(setSugg).catch(() => setSugg([])); }, [itemKey]);
  // rewards (signed-in customers): use points in whole steps, pick the stamp-card gift (ADR-045)
  const [rw, setRw] = useState<any>(null);
  const [usePts, setUsePts] = useState(false);
  const [giftSku, setGiftSku] = useState<number | null>(null);
  useEffect(() => { if (profile) api<any>('GET', 'me/rewards').then(setRw).catch(() => setRw(null)); }, [profile]);
  // the latest request wins: on a slow line an older answer must not put back an old total
  const seq = useRef(0);
  async function refresh(c = city, m = method, p = usePts) {
    const n = ++seq.current;
    try {
      const next = await api('GET', 'cart', { city: c || undefined, deliveryMethod: m, pointsToRedeem: p && rw?.points?.usable ? rw.points.usable : undefined });
      if (n === seq.current) setCart(next);
    } catch (e: any) { if (n === seq.current) setErr(e.message); }
  }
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
      // a code typed without pressing «apply» still counts
      const typed = { couponCode: codes.couponCode.trim() || null, referralCode: codes.referralCode.trim() || null };
      if (typed.couponCode !== (cart.codes?.coupon ?? null) || typed.referralCode !== (cart.codes?.referral ?? null)) {
        await api('POST', 'cart/codes', typed);
        setCart((x: any) => ({ ...x, codes: { ...x.codes, coupon: typed.couponCode, referral: typed.referralCode } }));
      }
      const r = await api('POST', 'checkout', {
        // the total on screen: a higher one is shown first and needs a second press
        acceptedTotalMinor: cart.pricing?.shippingKnown ? cart.pricing.totalMinor : undefined,
        branchId, idempotencyKey: key, deliveryMethod: method, paymentMethod: method === 'pickup' ? 'store_pickup' : 'cod',
        contact: { name: f.get('name'), phone: f.get('phone'), email: f.get('email') || '' },
        address: method === 'delivery' ? { city, district: f.get('district') || undefined, line1: f.get('line1'), instructions: f.get('instructions') || undefined } : null,
        consent: { whatsapp: f.get('c_wa') === 'on', sms: f.get('c_sms') === 'on', email: f.get('c_email') === 'on' },
        pointsToRedeem: usePts && rw?.points?.usable ? rw.points.usable : undefined, sixthGiftSkuId: giftSku ?? undefined,
      });
      router.push(withLang(`/order/${r.trackingToken}`, lang)); router.refresh();
    } catch (e: any) {
      if (e.code === 'price_changed' && e.details?.pricing) setCart((x: any) => ({ ...x, pricing: e.details.pricing }));
      setErr(e.details?.map?.((x: any) => `${({ 'contact.name': d.name, 'contact.phone': d.phone, 'contact.email': d.email, 'address.city': d.city, 'address.line1': d.address, 'address.district': d.district } as Record<string, string>)[x.path] ?? x.path}: ${x.message}`).join(' · ') || e.message); setBusy(false);
    }
  }

  if (!cart?.items?.length) return (
    <div className="container page cart-empty">
      <h1>{d.cart}</h1><p className="muted">{d.emptyCart}</p><Link href="/shop" className="btn btn-gold">{d.continueShopping}</Link>
      {/* three clear next steps instead of an empty page */}
      <div className="cart-empty-ways">
        <Link href="/shop?sort=best"><b>{lang === 'ar' ? 'الأكثر مبيعا' : (lang === 'en' ? 'Best sellers' : 'Meilleures ventes')}</b><span>{lang === 'ar' ? 'الموديلات اللي كيختارو الزبناء' : (lang === 'en' ? 'What customers pick most' : 'Les préférés de nos clients')}</span></Link>
        {decants && <Link href="/discovery"><b>{lang === 'ar' ? 'التقسيمات' : (lang === 'en' ? 'Decants' : 'Décants')}</b><span>{lang === 'ar' ? 'جرب الموديل بحجم صغير' : (lang === 'en' ? 'Try a watch in a small size' : 'Essayez en petit format')}</span></Link>}
        <Link href="/match"><b>{lang === 'ar' ? 'اكتشف ذوقك' : (lang === 'en' ? 'Find your scent' : 'Trouvez votre parfum')}</b><span>{lang === 'ar' ? 'جاوب على أسئلة قصيرة' : (lang === 'en' ? 'Answer a few short questions' : 'Quelques questions rapides')}</span></Link>
      </div>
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
                <div style={{ width: 70 }}>{it.image && !it.image.startsWith('/media/test/') ? <img {...imgSet(it.image, '70px', 256)} alt="" className="prod-img" /> : <div className="bottle-ph"><WatchArt label={it.name} /></div>}</div>
                <div style={{ flex: 1, minWidth: 160 }}>
                  <Link href={`/p/${it.slug}`} className="latin" style={{ fontWeight: 700, fontSize: 18 }}>{it.name}</Link>
                  <div className="muted" style={{ fontSize: 13 }}>{it.sizeMl ? `${it.sizeMl}ml` : ''} {it.flashCampaignId ? '· ARZEN FLASH' : ''}</div>
                  {it.available < it.qty && <div className="alert alert-warn" style={{ padding: '4px 8px' }}>{lang === 'ar' ? `المتوفر ${it.available} فقط` : (lang === 'en' ? `Only ${it.available} available` : `Seulement ${it.available} disponibles`)}</div>}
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
          {cart.discovery && <div className="alert">{lang === 'ar' ? `صندوق الاكتشاف: ${cart.discovery.componentSkuIds.length} عينات محجوزة لك` : (lang === 'en' ? `Discovery box: ${cart.discovery.componentSkuIds.length} samples reserved` : `Coffret découverte : ${cart.discovery.componentSkuIds.length} échantillons réservés`)} · <Link href="/discovery">{lang === 'ar' ? 'تعديل' : (lang === 'en' ? 'Edit' : 'Modifier')}</Link></div>}
          {tombola && pr && (method === 'delivery' || tombola.offer.pickup) && <TombolaPromise lang={lang} offer={tombola.offer} firstOrder={tombola.firstOrder} netMinor={(pr.subtotalMinor ?? 0) - (pr.discountMinor ?? 0)} />}
          <SmartOffers lang={lang} pr={pr} freeOverMinor={freeOverMinor} sugg={sugg} onAdd={async (skuId: number) => { try { await api('POST', 'cart/line', { skuId, qty: 1 }); await refresh(); router.refresh(); } catch (e: any) { setErr(e.message); } }} />
          <GiftOptions lang={lang} gift={cart.gift} onChange={async (g) => { setErr(null); try { await api('POST', 'cart/gift', { gift: g }); await refresh(); } catch (e: any) { setErr(e.message); } }} />
          <div className="panel soft stack">
            <div className="row">
              <label className="field" style={{ flex: 1 }}>{d.coupon}<input className="input" value={codes.couponCode} onChange={(e) => setCodes({ ...codes, couponCode: e.target.value })} /></label>
              <label className="field" style={{ flex: 1 }}>{d.referral}<input className="input" value={codes.referralCode} onChange={(e) => setCodes({ ...codes, referralCode: e.target.value })} /></label>
            </div>
            <button type="button" className="btn btn-outline btn-sm" onClick={applyCodes} style={{ justifySelf: 'start' }}>{d.apply}</button>
            {pr?.rejected?.map((r: any) => <div key={String(r.id)} className="alert alert-warn">{r.name}: {r.reason}</div>)}
          </div>
        </div>
        <form className="panel stack" onSubmit={submit}>
          <h2 style={{ margin: 0, fontSize: 20 }}>{d.checkout}</h2>
          <div className="row" role="radiogroup" aria-label={d.delivery}>
            <button type="button" className="chip" aria-pressed={method === 'delivery'} onClick={() => { setMethod('delivery'); refresh(city, 'delivery'); }}>{d.delivery}</button>
            {stores.length > 0 && <button type="button" className="chip" aria-pressed={method === 'pickup'} onClick={() => { setMethod('pickup'); refresh(city, 'pickup'); }}>{d.pickup}</button>}
          </div>
          <label className="field">{d.name}<input className="input" name="name" required minLength={2} autoComplete="name" defaultValue={profile?.name ?? ''} /></label>
          <label className="field">{d.phone}<input className="input" name="phone" type="tel" required inputMode="tel" autoComplete="tel" placeholder="06 XX XX XX XX" defaultValue={profile?.phone_e164 ?? ''} dir="ltr" /></label>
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
          {rw && (rw.points?.enabled && rw.points.usable > 0 || rw.gift) && <fieldset className="stack rw-box">
            <legend>{lang === 'ar' ? 'مكافآتك' : (lang === 'en' ? 'Your rewards' : 'Vos récompenses')}</legend>
            {rw.points?.enabled && rw.points.usable > 0 && <label className="check"><input type="checkbox" checked={usePts} onChange={(e) => { setUsePts(e.target.checked); refresh(city, method, e.target.checked); }} />
              {lang === 'ar' ? `استعمل ${rw.points.usable} نقطة (− ${money(rw.points.valueMinor, lang)})` : (lang === 'en' ? `Use ${rw.points.usable} pts (− ${money(rw.points.valueMinor, lang)})` : `Utiliser ${rw.points.usable} pts (− ${money(rw.points.valueMinor, lang)})`)}</label>}
            {rw.gift && (rw.gift.options.length ? <label className="field">{lang === 'ar' ? 'بطاقتك كملات: ختار هديتك' : (lang === 'en' ? 'Card complete: choose your gift' : 'Carte complète : choisissez votre cadeau')}
              <select className="input" value={giftSku ?? ''} onChange={(e) => setGiftSku(e.target.value ? Number(e.target.value) : null)}>
                <option value="">{lang === 'ar' ? 'من بعد' : (lang === 'en' ? 'Later' : 'Plus tard')}</option>{rw.gift.options.map((o: any) => <option key={o.skuId} value={o.skuId}>{o.name} · {o.sizeMl} ml</option>)}</select></label>
              : <small className="muted">{lang === 'ar' ? 'بطاقتك كملات، ولكن ما كاينش دابا تقسيمة هدية فالمخزون. الهدية كتبقى ليك.' : (lang === 'en' ? 'Card complete: no gift in stock right now, it stays yours.' : 'Carte complète : aucun cadeau en stock pour l’instant, il reste à vous.')}</small>)}
          </fieldset>}
          <dl className="stack" style={{ gap: 6, margin: 0 }}>
            <div className="row between"><dt>{d.subtotal}</dt><dd style={{ margin: 0 }}>{money(pr?.subtotalMinor, lang)}</dd></div>
            {pr?.discountMinor > 0 && <div className="row between"><dt>{d.discount}</dt><dd style={{ margin: 0 }}>− {money(pr.discountMinor, lang)}</dd></div>}
            {giftSku && <div className="row between"><dt>{lang === 'ar' ? 'هدية بطاقة الأختام' : (lang === 'en' ? 'Card gift' : 'Cadeau carte')}</dt><dd style={{ margin: 0 }}>{lang === 'ar' ? 'مجانا' : (lang === 'en' ? 'Free' : 'Offert')}</dd></div>}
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

/** Gift wrap, message and hidden prices (R06.05, R29). Saved on the server cart, carried into the order. */
function GiftOptions({ lang, gift, onChange }: { lang: Lang; gift: any; onChange: (g: any) => Promise<void> }) {
  const [open, setOpen] = useState(!!gift);
  const [g, setG] = useState({ wrap: gift?.wrap ?? true, hidePrice: gift?.hidePrice ?? true, message: gift?.message ?? '', recipientName: gift?.recipientName ?? '' });
  const [saved, setSaved] = useState(false);
  const ar = lang === 'ar';
  return (
    <div className="panel soft stack">
      <label className="check"><input type="checkbox" checked={open} onChange={async (e) => { setOpen(e.target.checked); setSaved(false); if (!e.target.checked) await onChange(null); }} /> {ar ? 'هذا الطلب هدية' : (lang === 'en' ? 'This order is a gift' : 'Cette commande est un cadeau')}</label>
      {open && <>
        <label className="check"><input type="checkbox" checked={g.wrap} onChange={(e) => setG({ ...g, wrap: e.target.checked })} /> {ar ? 'تغليف هدية' : (lang === 'en' ? 'Gift wrap' : 'Emballage cadeau')}</label>
        <label className="check"><input type="checkbox" checked={g.hidePrice} onChange={(e) => setG({ ...g, hidePrice: e.target.checked })} /> {ar ? 'إخفاء الأسعار عن المستلم' : (lang === 'en' ? 'Hide prices from the recipient' : 'Masquer les prix au destinataire')}</label>
        <label className="field">{ar ? 'اسم المستلم' : (lang === 'en' ? 'Recipient name' : 'Nom du destinataire')}<input className="input" maxLength={80} value={g.recipientName} onChange={(e) => setG({ ...g, recipientName: e.target.value })} /></label>
        <label className="field">{ar ? 'رسالة مع الهدية' : 'Message'}<textarea className="input" maxLength={300} rows={3} value={g.message} onChange={(e) => setG({ ...g, message: e.target.value })} /></label>
        <div className="row"><button type="button" className="btn btn-outline btn-sm" onClick={async () => { await onChange(g); setSaved(true); }}>{t(lang).save}</button>{saved && <span className="muted" role="status">✓</span>}</div>
      </>}
    </div>
  );
}

/** Bundle tiers, free-delivery bar and "complete the set" suggestions — all from the pricing engine and declared notes. */
function SmartOffers({ lang, pr, freeOverMinor, sugg, onAdd }: { lang: Lang; pr: any; freeOverMinor: number | null; sugg: any[]; onAdd: (skuId: number) => void }) {
  const ar = lang === 'ar';
  const tiers = (pr?.progress ?? []).filter((p: any) => p.kind === 'tier');
  const net = (pr?.subtotalMinor ?? 0) - (pr?.discountMinor ?? 0);
  const ship = (pr?.progress ?? []).find((p: any) => p.kind === 'free_shipping');
  const remaining = ship ? ship.remainingMinor : freeOverMinor != null && net < freeOverMinor ? freeOverMinor - net : 0;
  const threshold = ship ? net + ship.remainingMinor : freeOverMinor;
  const gifts = (pr?.progress ?? []).filter((p: any) => p.kind === 'gift');
  const savings = pr?.discountMinor ?? 0;
  if (!tiers.length && !remaining && !gifts.length && !savings && !sugg.length) return null;
  return (
    <section className="smart" aria-label={ar ? 'العروض' : (lang === 'en' ? 'Offers' : 'Offres')}>
      {savings > 0 && <div className="smart-saved">{ar ? 'وفّرتي' : (lang === 'en' ? 'You save' : 'Vous économisez')} <b>{money(savings, lang)}</b></div>}
      {tiers.map((t: any) => <div key={t.promotionId} className="smart-row">
        <div className="smart-txt"><b>{t.label}</b><span>{ar ? `زيد ${t.remainingQty === 1 ? 'موديل واحد' : `${t.remainingQty} موديلات`} وخذ ${t.bps / 100}% تخفيض${t.currentBps ? ` (دابا ${t.currentBps / 100}%)` : ''}` : (lang === 'en' ? `Add ${t.remainingQty} watch(s): -${t.bps / 100}%${t.currentBps ? ` (currently -${t.currentBps / 100}%)` : ''}` : `Ajoutez ${t.remainingQty} modèle(s) : -${t.bps / 100}%${t.currentBps ? ` (actuellement -${t.currentBps / 100}%)` : ''}`)}</span></div>
      </div>)}
      {remaining > 0 && threshold ? <div className="smart-row">
        <div className="smart-txt"><b>{ar ? 'التوصيل المجاني' : (lang === 'en' ? 'Free delivery' : 'Livraison offerte')}</b><span>{ar ? `باقي ${money(remaining, lang)} والتوصيل عليك فابور` : (lang === 'en' ? `${money(remaining, lang)} to go` : `Plus que ${money(remaining, lang)}`)}</span></div>
        <span className="smart-bar"><b style={{ width: `${Math.min(100, Math.round((1 - remaining / threshold) * 100))}%` }} /></span>
      </div> : (freeOverMinor != null && net >= freeOverMinor ? <div className="smart-row smart-ok"><b>{ar ? 'التوصيل مجاني على هاد الطلب' : (lang === 'en' ? 'Free delivery on this order' : 'Livraison offerte sur cette commande')}</b></div> : null)}
      {gifts.map((g: any) => <div key={g.promotionId} className="smart-row"><div className="smart-txt"><b>{ar ? 'هدية' : (lang === 'en' ? 'Gift' : 'Cadeau')}</b><span>{ar ? `باقي ${money(g.remainingMinor, lang)} وتاخد الهدية` : (lang === 'en' ? `${money(g.remainingMinor, lang)} to go` : `Plus que ${money(g.remainingMinor, lang)}`)}</span></div></div>)}
      {sugg.length > 0 && <div className="smart-sugg">
        <b>{ar ? 'كمّل الباقة بموديل قريب من ذوقك' : (lang === 'en' ? 'Complete with a similar perfume' : 'Complétez avec un modèle proche')}</b>
        <div className="smart-sugg-row">{sugg.map((p: any) => <div key={p.id} className="smart-item">
          <Link href={`/p/${p.slug}`}>{p.media?.[0]?.key && !String(p.media[0].key).startsWith('public/test/') ? <img {...imgSet('/media/' + String(p.media[0].key).replace(/^public\//, ''), '180px', 640)} alt="" loading="lazy" /> : <span className="bottle-ph"><WatchArt label={p.nameLatin} /></span>}</Link>
          <div><Link href={`/p/${p.slug}`} className="latin">{String(p.nameLatin).replace(new RegExp('^' + (p.brandLatin ?? '') + '\\s+', 'i'), '')}</Link>
            <small>{p.match}% {ar ? 'تشابه فالنوتات' : (lang === 'en' ? 'similar notes' : 'notes proches')} · {money(p.primary && nowPrice(p.primary), lang)}</small></div>
          <button type="button" className="btn btn-sm smart-add" onClick={() => onAdd(p.primary.id)} aria-label={(ar ? 'زيد ' : (lang === 'en' ? 'Add ' : 'Ajouter ')) + p.nameLatin}>+</button>
        </div>)}</div>
      </div>}
    </section>
  );
}
