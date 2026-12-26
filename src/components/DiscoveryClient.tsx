'use client';
/** Discovery box builder (R13.01): pick exactly N in-stock samples; out-of-stock samples cannot be chosen; the selection is reserved at checkout. */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from './api';
import { t, money, type Lang } from '@/lib/i18n';
import { track } from './Tracker';
import { withLang } from '@/lib/seo';

export function DiscoveryClient({ lang, data, branchId, current }: { lang: Lang; data: any; branchId: number; current: number[] }) {
  const d = t(lang);
  const ar = lang === 'ar';
  const router = useRouter();
  const [sel, setSel] = useState<number[]>(current);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const left = data.slots - sel.length;
  async function add() {
    setBusy(true); setErr(null);
    try {
      await api('POST', 'cart/discovery', { componentSkuIds: sel, branchId });
      track('add_to_cart', { skuId: data.box.skuId });
      setOk(true); router.refresh();
    } catch (e: any) {
      const p = e.details?.problems;
      setErr(p ? p.map((x: any) => `${data.samples.find((s: any) => s.skuId === x.skuId)?.name ?? x.skuId}: ${x.reason}`).join(' · ') : e.message);
    }
    setBusy(false);
  }
  return (
    <div className="stack">
      <div className="panel soft row between">
        <div><b>{money(data.box.priceMinor, lang)}</b> · {data.slots} {ar ? 'عينات' : (lang === 'en' ? 'samples' : 'échantillons')}</div>
        {data.credit?.amount_minor ? <div className="pill pill-gold">{ar ? `رصيد ${money(data.credit.amount_minor, lang)} عند شراء قارورة كاملة بعد الاستلام` : (lang === 'en' ? `${money(data.credit.amount_minor, lang)} credit on a full bottle after delivery` : `Crédit ${money(data.credit.amount_minor, lang)} sur un flacon après réception`)}</div> : null}
        <div aria-live="polite">{left > 0 ? `${left} ${d.slotsLeft}` : (ar ? 'الصندوق مكتمل' : (lang === 'en' ? 'Box complete' : 'Coffret complet'))}</div>
      </div>
      <div className="sample-grid">
        {data.samples.map((s: any) => {
          const on = sel.includes(s.skuId);
          const out = s.available < 1;
          return (
            <button key={s.skuId} type="button" className="sample" aria-pressed={on} disabled={out || (!on && left <= 0)} onClick={() => { setOk(false); setSel(on ? sel.filter((x) => x !== s.skuId) : [...sel, s.skuId]); }}>
              <span className="latin" style={{ fontWeight: 700 }}>{s.name}</span>
              <span className="muted" style={{ fontSize: 13 }}>{s.brand} · {s.sizeMl}ml {s.official ? (ar ? '· عينة رسمية' : (lang === 'en' ? '· official sample' : '· échantillon officiel')) : (ar ? '· مقسّمة' : (lang === 'en' ? '· decant' : '· décant'))}</span>
              <span className={out ? 'pill' : 'pill pill-gold'}>{out ? d.outOfStock : d.inStock}</span>
            </button>
          );
        })}
      </div>
      {err && <div className="alert alert-error" role="alert">{err}</div>}
      {ok && <div className="alert alert-ok" role="status">{ar ? 'تمت إضافة الصندوق إلى السلة' : (lang === 'en' ? 'Box added to cart' : 'Coffret ajouté au panier')} · <a href={withLang('/cart', lang)}>{d.cart}</a></div>}
      <div className="row">
        <button type="button" className="btn btn-gold" disabled={left !== 0 || busy} onClick={add}>{busy ? d.loading : d.addBox}</button>
        {sel.length > 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSel([])}>{ar ? 'إفراغ الاختيار' : (lang === 'en' ? 'Clear' : 'Vider')}</button>}
      </div>
    </div>
  );
}
