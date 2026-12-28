'use client';
/** ARZEN MATCH quiz (R06.01–R06.04): optional steps, skip/back, results from the real catalog with plain reasons, compare up to 4, save taste with consent. */
import { useState } from 'react';
import Link from '@/components/LLink';
import { api } from './api';
import { t, money, type Lang } from '@/lib/i18n';
import { ProductCard } from './ProductCard';
import { tr } from '@/lib/en';
import { track } from './Tracker';

type Answers = { forWhom?: string | null; families: string[]; avoid: string[]; occasion?: string | null; intensity?: number | null; budgetMinor?: number | null; mode?: 'full' | 'try' | null };
const LBL: Record<string, { ar: string; fr: string }> = {
  me_men: { ar: 'لي (رجل)', fr: 'Pour moi (homme)' }, me_women: { ar: 'لي (امرأة)', fr: 'Pour moi (femme)' }, men: { ar: 'هدية لرجل', fr: 'Cadeau homme' }, women: { ar: 'هدية لامرأة', fr: 'Cadeau femme' }, any: { ar: 'لا يهم', fr: 'Peu importe' },
  full: { ar: 'قارورة كاملة', fr: 'Flacon complet' }, try: { ar: 'أجرب أولًا (عينة)', fr: "J'essaie d'abord (échantillon)" },
};

/** server texts come as { ar, fr } (sometimes en): English readers get en, else the French label through the table */
const pickText = (x: any, lang: Lang) => (x ? x[lang] ?? (lang === 'en' ? tr(lang, x.fr) : undefined) ?? x.fr ?? x.ar : x);

export function MatchClient({ lang, options, signedIn, canSignIn, initial }: { lang: Lang; options: { families: string[]; occasions: string[]; minPriceMinor: number | null; maxPriceMinor: number | null }; signedIn: boolean; /** false hides the invitation to sign in while customers have no way to */ canSignIn: boolean; initial?: Answers | null }) {
  const d = t(lang);
  const ar = lang === 'ar';
  const L = (k: string) => (lang === 'ar' ? LBL[k]?.ar : tr(lang, LBL[k]?.fr)) ?? k;
  const [step, setStep] = useState(0);
  const [a, setA] = useState<Answers>(initial ?? { families: [], avoid: [] });
  const [res, setRes] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cmp, setCmp] = useState<number[]>([]);
  const [cmpData, setCmpData] = useState<any>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const budgets = [30000, 50000, 80000, 120000, null];

  const steps = [
    { q: ar ? 'لمن العطر؟' : (lang === 'en' ? 'For whom?' : 'Pour qui ?'), body: <div className="chips">{['me_men', 'me_women', 'men', 'women', 'any'].map((k) => <button key={k} type="button" className="chip" aria-pressed={a.forWhom === k} onClick={() => setA({ ...a, forWhom: k })}>{L(k)}</button>)}</div> },
    { q: ar ? 'شنو العائلات اللي كتعجبك؟' : (lang === 'en' ? 'Which families do you like?' : 'Quelles familles aimez-vous ?'), body: <div className="chips">{options.families.map((f) => <button key={f} type="button" className="chip" aria-pressed={a.families.includes(f)} onClick={() => setA({ ...a, families: a.families.includes(f) ? a.families.filter((x) => x !== f) : [...a.families, f], avoid: a.avoid.filter((x) => x !== f) })}>{f}</button>)}{!options.families.length && <p className="muted">{ar ? 'لا توجد عائلات موثقة في الكتالوج بعد' : (lang === 'en' ? 'No documented family' : 'Aucune famille documentée')}</p>}</div> },
    { q: ar ? 'روائح تتجنبها؟' : (lang === 'en' ? 'Families to avoid?' : 'Des familles à éviter ?'), body: <div className="chips">{options.families.filter((f) => !a.families.includes(f)).map((f) => <button key={f} type="button" className="chip" aria-pressed={a.avoid.includes(f)} onClick={() => setA({ ...a, avoid: a.avoid.includes(f) ? a.avoid.filter((x) => x !== f) : [...a.avoid, f] })}>{f}</button>)}</div> },
    { q: ar ? 'المناسبة' : (lang === 'en' ? 'The occasion' : "L'occasion"), body: <div className="chips">{options.occasions.map((o) => <button key={o} type="button" className="chip" aria-pressed={a.occasion === o} onClick={() => setA({ ...a, occasion: a.occasion === o ? null : o })}>{o}</button>)}</div> },
    { q: ar ? 'قوة الرائحة المفضلة' : (lang === 'en' ? 'Preferred intensity' : 'Intensité préférée'), body: <div className="chips">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" className="chip" aria-pressed={a.intensity === n} onClick={() => setA({ ...a, intensity: a.intensity === n ? null : n })}>{'●'.repeat(n)}</button>)}</div> },
    { q: ar ? 'الميزانية' : 'Budget', body: <div className="chips">{budgets.map((b) => <button key={String(b)} type="button" className="chip" aria-pressed={a.budgetMinor === b} onClick={() => setA({ ...a, budgetMinor: b })}>{b == null ? (ar ? 'بلا حد' : (lang === 'en' ? 'No limit' : 'Sans limite')) : (ar ? 'حتى ' : (lang === 'en' ? 'Up to ' : "Jusqu'à ")) + money(b, lang)}</button>)}</div> },
    { q: ar ? 'قارورة كاملة أم تجربة؟' : (lang === 'en' ? 'Bottle or trial?' : 'Flacon ou essai ?'), body: <div className="chips">{(['full', 'try'] as const).map((k) => <button key={k} type="button" className="chip" aria-pressed={a.mode === k} onClick={() => setA({ ...a, mode: k })}>{L(k)}</button>)}</div> },
  ];

  async function run() {
    setBusy(true); setErr(null);
    try {
      const r = await api('POST', 'match/recommend', { ...a, forWhom: a.forWhom || null });
      setRes(r); track('quiz_complete');
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  }
  async function doCompare() {
    setErr(null);
    try { setCmpData(await api('POST', 'match/compare', { productIds: cmp })); } catch (e: any) { setErr(e.message); }
  }
  async function saveTaste() {
    setErr(null);
    try { await api('POST', 'match/taste', { answers: a, consent: true }); setSaved(ar ? 'تم حفظ ذوقك في حسابك. يمكنك حذفه في أي وقت.' : (lang === 'en' ? 'Taste saved. You can delete it at any time.' : 'Goût enregistré. Vous pouvez le supprimer à tout moment.')); } catch (e: any) { setErr(e.message); }
  }

  if (res) return (
    <div className="stack">
      <h2 style={{ margin: 0 }}>{ar ? 'بصمتك العطرية' : (lang === 'en' ? 'Your scent signature' : 'Votre signature olfactive')}</h2>
      <p className="muted" style={{ margin: 0, fontSize: 14 }}>{pickText(res.method, lang)}</p>
      {res.empty && <div className="alert alert-warn">{pickText(res.hint, lang)}</div>}
      <div className="grid">
        {res.results.map((r: any, i: number) => (
          <div key={r.product.id} className="stack" style={{ gap: 6 }}>
            <ProductCard p={r.product} lang={lang} i={i} vertical />
            <ul className="muted" style={{ fontSize: 13, margin: 0, paddingInlineStart: 18 }}>{r.reasons.map((x: any, j: number) => <li key={j}>{pickText(x, lang)}</li>)}</ul>
            <label className="check"><input type="checkbox" checked={cmp.includes(r.product.id)} disabled={!cmp.includes(r.product.id) && cmp.length >= 4} onChange={(e) => setCmp(e.target.checked ? [...cmp, r.product.id] : cmp.filter((x) => x !== r.product.id))} /> {ar ? 'قارن' : (lang === 'en' ? 'Compare' : 'Comparer')}</label>
          </div>
        ))}
      </div>
      {res.alternatives.length > 0 && <>
        <h3 style={{ marginBottom: 0 }}>{ar ? 'بدائل خارج ميزانيتك' : (lang === 'en' ? 'Alternatives over budget' : 'Alternatives hors budget')}</h3>
        <div className="grid">{res.alternatives.map((r: any, i: number) => <div key={r.product.id} className="stack" style={{ gap: 6 }}><ProductCard p={r.product} lang={lang} i={i + 3} vertical /><span className="pill">{ar ? `+${money(r.overBudgetMinor, lang)} فوق الميزانية` : (lang === 'en' ? `+${money(r.overBudgetMinor, lang)} over budget` : `+${money(r.overBudgetMinor, lang)} au-dessus du budget`)}</span></div>)}</div>
      </>}
      <div className="row">
        <button type="button" className="btn btn-outline btn-sm" disabled={cmp.length < 2} onClick={doCompare}>{ar ? `قارن (${cmp.length})` : (lang === 'en' ? `Compare (${cmp.length})` : `Comparer (${cmp.length})`)}</button>
        <Link href="/discovery" className="btn btn-ghost btn-sm">{ar ? 'جرّبها في صندوق الاكتشاف' : (lang === 'en' ? 'Try in a discovery box' : 'Essayer en coffret découverte')}</Link>
        {signedIn ? <button type="button" className="btn btn-ghost btn-sm" onClick={saveTaste}>{ar ? 'احفظ ذوقي في حسابي' : (lang === 'en' ? 'Save my taste' : 'Enregistrer mon goût')}</button> : canSignIn && <Link href="/account" className="btn btn-ghost btn-sm">{ar ? 'سجّل الدخول لحفظ ذوقك' : (lang === 'en' ? 'Sign in to save' : 'Connectez-vous pour enregistrer')}</Link>}
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setRes(null); setStep(0); setCmp([]); setCmpData(null); }}>{ar ? 'غيّر الإجابات' : (lang === 'en' ? 'Edit my answers' : 'Modifier mes réponses')}</button>
      </div>
      {saved && <div className="alert alert-ok" role="status">{saved}</div>}
      {err && <div className="alert alert-error" role="alert">{err}</div>}
      {cmpData && <Compare lang={lang} data={cmpData} />}
    </div>
  );

  const s = steps[step];
  return (
    <div className="panel stack" style={{ maxWidth: 720 }}>
      <div className="muted" style={{ fontSize: 13 }}>{step + 1} / {steps.length}</div>
      <div className="progress" aria-hidden><span style={{ width: `${((step + 1) / steps.length) * 100}%` }} /></div>
      <h2 style={{ margin: 0 }}>{s.q}</h2>
      {s.body}
      {err && <div className="alert alert-error" role="alert">{err}</div>}
      <div className="row between">
        <button type="button" className="btn btn-ghost btn-sm" disabled={step === 0} onClick={() => setStep(step - 1)}>{d.back}</button>
        <div className="row">
          {step < steps.length - 1 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStep(step + 1)}>{ar ? 'تجاوز' : (lang === 'en' ? 'Skip' : 'Passer')}</button>}
          {step < steps.length - 1 ? <button type="button" className="btn btn-gold btn-sm" onClick={() => setStep(step + 1)}>{ar ? 'التالي' : (lang === 'en' ? 'Next' : 'Suivant')}</button>
            : <button type="button" className="btn btn-gold btn-sm" disabled={busy} onClick={run}>{busy ? d.loading : (ar ? 'اعرض النتائج' : (lang === 'en' ? 'See results' : 'Voir les résultats'))}</button>}
        </div>
      </div>
      <button type="button" className="btn btn-ghost btn-sm" style={{ justifySelf: 'start' }} disabled={busy} onClick={run}>{ar ? 'اعرض النتائج الآن' : (lang === 'en' ? 'See results now' : 'Voir les résultats maintenant')}</button>
    </div>
  );
}

export function Compare({ lang, data }: { lang: Lang; data: any }) {
  const ar = lang === 'ar';
  const notes = (n: any) => ['top', 'heart', 'base'].flatMap((k) => (n?.[k] ?? []).map((x: any) => pickText(x, lang))).filter(Boolean).join('، ') || '—';
  const rows: [string, (p: any) => React.ReactNode][] = [
    [ar ? 'العلامة' : (lang === 'en' ? 'Brand' : 'Marque'), (p) => (ar ? p.brandAr : p.brandLatin)],
    [ar ? 'الأحجام والسعر' : (lang === 'en' ? 'Sizes and prices' : 'Tailles et prix'), (p) => p.perMl.map((s: any) => <div key={s.skuId}>{s.sizeMl}ml · {money(s.priceMinor, lang)} <small className="muted">({money(s.perMlMinor, lang)}/ml)</small></div>)],
    [ar ? 'العائلة' : (lang === 'en' ? 'Family' : 'Famille'), (p) => (p.families ?? []).join('، ') || '—'],
    [ar ? 'النوتات (موثقة)' : (lang === 'en' ? 'Notes (documented)' : 'Notes (documentées)'), (p) => notes(p.notes)],
    [ar ? 'المناسبة' : 'Occasion', (p) => (p.occasions ?? []).join('، ') || '—'],
    [ar ? 'القوة' : (lang === 'en' ? 'Intensity' : 'Intensité'), (p) => (p.intensity ? '●'.repeat(p.intensity) : '—')],
    [ar ? 'التوفر' : (lang === 'en' ? 'Availability' : 'Disponibilité'), (p) => (p.inStock ? (ar ? 'متوفر' : (lang === 'en' ? 'Available' : 'Disponible')) : (ar ? 'غير متوفر' : (lang === 'en' ? 'Sold out' : 'Épuisé')))],
    [ar ? 'آراء العملاء' : (lang === 'en' ? 'Reviews' : 'Avis'), (p) => (p.rating ? `${p.rating}/5 (${p.reviews})` : '—')],
  ];
  return (
    <div className="panel" style={{ overflowX: 'auto' }}>
      <table className="table">
        <thead><tr><th></th>{data.items.map((p: any) => <th key={p.id}><Link href={`/p/${p.slug}`} className="latin">{p.nameLatin}</Link></th>)}</tr></thead>
        <tbody>{rows.map(([k, f]) => <tr key={k}><th scope="row">{k}</th>{data.items.map((p: any) => <td key={p.id}>{f(p)}</td>)}</tr>)}</tbody>
      </table>
      <p className="muted" style={{ fontSize: 13 }}>{pickText(data.disclaimer, lang)}</p>
    </div>
  );
}
