'use client';
/** Gift Finder (R06.05): budget, recipient, occasion → real in-stock perfumes and bundles; gift wrap/message are set in the cart. */
import { useState } from 'react';
import Link from '@/components/LLink';
import { api } from './api';
import { t, money, type Lang } from '@/lib/i18n';
import { ProductCard } from './ProductCard';
import { tr } from '@/lib/en';

const OCC: Record<string, [string, string]> = { prestige: ['مناسبة راقية', 'Soirée chic'], fresh: ['يومي ومنعش', 'Quotidien frais'], daily: ['كل يوم', 'Quotidien'], evening: ['العشية', 'Soirée'], wedding: ['عرس', 'Mariage'], eid: ['العيد', 'Aïd'], date: ['موعد', 'Rendez-vous'], office: ['الخدمة', 'Bureau'], gift: ['هدية', 'Cadeau'], summer: ['الصيف', 'Été'], winter: ['الشتا', 'Hiver'] };
const occLabel = (o: string, lang: 'ar' | 'fr' | 'en') => (OCC[o] ? tr(lang, OCC[o][lang === 'ar' ? 0 : 1]) : o);

export function GiftClient({ lang, occasions }: { lang: Lang; occasions: string[] }) {
  const ar = lang === 'ar';
  const d = t(lang);
  const [budget, setBudget] = useState(50000);
  const [recipient, setRecipient] = useState<'men' | 'women' | 'any'>('any');
  const [occasion, setOccasion] = useState<string | null>(null);
  const [res, setRes] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function go(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    try { setRes(await api('POST', 'match/gift', { budgetMinor: budget, recipient, occasion })); } catch (x: any) { setErr(x.message); }
    setBusy(false);
  }
  return (
    <div className="stack">
      <form className="panel stack" onSubmit={go} style={{ maxWidth: 720 }}>
        <label className="field">{ar ? 'الميزانية' : 'Budget'}: {money(budget, lang)}
          <input type="range" min={10000} max={200000} step={5000} value={budget} onChange={(e) => setBudget(Number(e.target.value))} aria-valuetext={money(budget, lang)} />
        </label>
        <div className="field">{ar ? 'لمن؟' : (lang === 'en' ? 'For whom?' : 'Pour qui ?')}
          <div className="chips">{([['men', ar ? 'رجل' : (lang === 'en' ? 'Man' : 'Homme')], ['women', ar ? 'امرأة' : (lang === 'en' ? 'Woman' : 'Femme')], ['any', ar ? 'لا يهم' : (lang === 'en' ? 'Doesn’t matter' : 'Peu importe')]] as const).map(([k, l]) => <button key={k} type="button" className="chip" aria-pressed={recipient === k} onClick={() => setRecipient(k)}>{l}</button>)}</div>
        </div>
        {occasions.length > 0 && <div className="field">{ar ? 'المناسبة' : 'Occasion'}<div className="chips">{occasions.map((o) => <button key={o} type="button" className="chip" aria-pressed={occasion === o} onClick={() => setOccasion(occasion === o ? null : o)}>{occLabel(o, lang)}</button>)}</div></div>}
        <button className="btn btn-gold" disabled={busy}>{busy ? d.loading : (ar ? 'اقترح هدايا' : (lang === 'en' ? 'Find a gift' : 'Trouver un cadeau'))}</button>
      </form>
      {err && <div className="alert alert-error" role="alert">{err}</div>}
      {res && <>
        {res.empty && <div className="alert alert-warn">{res.hint?.[lang]}</div>}
        <div className="grid">{res.results.map((r: any, i: number) => <div key={r.product.id} className="stack" style={{ gap: 6 }}><ProductCard p={r.product} lang={lang} i={i} vertical /><ul className="muted" style={{ fontSize: 13, margin: 0, paddingInlineStart: 18 }}>{r.reasons.map((x: any, j: number) => <li key={j}>{x[lang]}</li>)}</ul></div>)}</div>
        {res.bundles?.length > 0 && <><h2>{ar ? 'باقات هدايا' : (lang === 'en' ? 'Sets' : 'Coffrets')}</h2><div className="grid">{res.bundles.map((p: any, i: number) => <ProductCard key={p.id} p={p} lang={lang} i={i} vertical />)}</div></>}
        <div className="alert">{ar ? 'التغليف، رسالة الهدية وإخفاء الأسعار تختارها في السلة قبل تأكيد الطلب.' : (lang === 'en' ? 'Gift wrap, message and hidden prices are chosen in the cart.' : "Emballage, message et prix masqués se choisissent dans le panier.")} <Link href="/cart">{d.cart}</Link></div>
      </>}
    </div>
  );
}
