'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { ProductCard } from './ProductCard';
import type { Lang } from '@/lib/i18n';
import { tr } from '@/lib/en';

type Sug = { id: number; name: string; house: string; demo: boolean };
type Item = any & { match: number; shared: { key: string; ar: string; fr: string }[]; pick: boolean };
type Res = { reference: null | { id: number; name: string; house: string; sourceUrl: string; demo: boolean; notes: [string, { key: string; ar: string; fr: string }[]][] }; items: Item[] };
const TIER: Record<string, [string, string]> = { top: ['القمة', 'Tête'], heart: ['القلب', 'Cœur'], base: ['القاعدة', 'Fond'], key: ['النوتات', 'Notes'] };

/** Scent twin: type a global perfume → our perfumes whose declared notes are closest; or pick notes you love. */
export function TwinClient({ lang, notes, examples }: { lang: Lang; notes: { key: string; ar: string; fr: string; count: number }[]; examples: Sug[] }) {
  const ar = lang === 'ar';
  const [q, setQ] = useState('');
  const [sug, setSug] = useState<Sug[]>([]);
  const [res, setRes] = useState<Res | null>(null);
  const [asked, setAsked] = useState('');
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const timer = useRef<any>(null);
  const chosen = useRef('');
  const out = useRef<HTMLDivElement>(null);

  useEffect(() => {
    clearTimeout(timer.current);
    if (q.trim().length < 2 || q === chosen.current) { setSug([]); return; }
    timer.current = setTimeout(() => { api<Sug[]>('GET', 'twin/suggest', { q }).then(setSug).catch(() => setSug([])); }, 180);
  }, [q]);

  async function find(body: any, label: string) {
    chosen.current = body.q ?? q; clearTimeout(timer.current);
    setBusy(true); setSug([]); setAsked(label);
    try { setRes(await api<Res>('POST', 'twin/find', body)); } catch { setRes({ reference: null, items: [] }); }
    setBusy(false);
    setTimeout(() => out.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }
  const toggle = (k: string) => setPicked((p) => (p.includes(k) ? p.filter((x) => x !== k) : p.length >= 6 ? p : [...p, k]));
  const nm = (n: { ar: string; fr: string }) => (ar ? n.ar : n.fr);

  return (
    <div className="twin">
      <form className="twin-search" role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim().length >= 2) find({ q }, q); }}>
        <label htmlFor="twin-q" className="sr-only">{ar ? 'اسم العطر العالمي' : (lang === 'en' ? 'Perfume name' : 'Nom du parfum')}</label>
        <input id="twin-q" className="input twin-input" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off"
          placeholder={ar ? 'كتب اسم عطر عالمي كيعجبك… مثلًا Sauvage' : (lang === 'en' ? 'A perfume you love… e.g. Sauvage' : 'Un parfum que vous aimez… ex. Sauvage')} />
        <button className="btn btn-gold" disabled={busy || q.trim().length < 2}>{ar ? 'لقا التوأم' : (lang === 'en' ? 'Find' : 'Trouver')}</button>
        {sug.length > 0 && <ul className="twin-sug" role="listbox">{sug.map((s) => <li key={s.id}><button type="button" onClick={() => { setQ(`${s.house} ${s.name}`); find({ referenceId: s.id, q: `${s.house} ${s.name}` }, `${s.house} ${s.name}`); }}>
          <b className="latin">{s.name}</b> <span className="muted">{s.house}</span>{s.demo && <span className="pill">{ar ? 'تجريبي' : (lang === 'en' ? 'demo' : 'démo')}</span>}</button></li>)}</ul>}
      </form>
      {examples.length > 0 && !res && <div className="twin-ex"><span className="muted">{ar ? 'جرّب:' : (lang === 'en' ? 'Try:' : 'Essayez :')}</span>{examples.map((s) => <button key={s.id} type="button" className="chip" onClick={() => { setQ(`${s.house} ${s.name}`); find({ referenceId: s.id, q: `${s.house} ${s.name}` }, `${s.house} ${s.name}`); }}>{s.name}</button>)}</div>}

      <div ref={out} className="twin-out" aria-live="polite">
        {busy && <p className="muted">{ar ? 'كنقارنو النوتات…' : (lang === 'en' ? 'Comparing notes…' : 'Comparaison des notes…')}</p>}
        {!busy && res?.reference && <section className="twin-ref">
          <div className="twin-ref-head"><span className="eyebrow">{ar ? 'العطر اللي كيعجبك' : (lang === 'en' ? 'Your perfume' : 'Votre parfum')}</span>
            <h2 className="latin">{res.reference.house} · {res.reference.name}{res.reference.demo && <span className="pill">{ar ? 'مرجع تجريبي' : (lang === 'en' ? 'demo reference' : 'référence démo')}</span>}</h2></div>
          <dl className="twin-ref-notes">{res.reference.notes.map(([t, list]) => <div key={t}><dt>{tr(lang, TIER[t][ar ? 0 : 1])}</dt><dd>{list.map(nm).join('، ')}</dd></div>)}</dl>
          <a className="muted twin-src" href={res.reference.sourceUrl} target="_blank" rel="noopener noreferrer">{ar ? 'مصدر النوتات ↗' : (lang === 'en' ? 'Notes source ↗' : 'Source des notes ↗')}</a>
        </section>}
        {!busy && res && res.items.length > 0 && <>
          <h2 className="twin-h">{ar ? 'التوائم ديالو من رفوفنا' : (lang === 'en' ? 'Its twins at ARZEN' : 'Ses jumeaux chez nous')}</h2>
          <div className="grid twin-grid">{res.items.map((p, i) => <div key={p.id} className="twin-cell">
            <div className="twin-badge"><b>{p.match}%</b> {p.pick ? (ar ? 'اختيار ARZEN' : (lang === 'en' ? 'ARZEN pick' : 'Choix ARZEN')) : (ar ? 'تشابه فالنوتات' : (lang === 'en' ? 'similar notes' : 'notes proches'))}</div>
            <ProductCard p={p} lang={lang} i={i} />
            {p.shared.length > 0 && <p className="twin-shared">{ar ? 'كيتشاركو فـ: ' : (lang === 'en' ? 'In common: ' : 'En commun : ')}{p.shared.map(nm).join('، ')}</p>}
          </div>)}</div>
          <p className="twin-note muted">{ar ? 'النسبة كتقارن النوتات اللي معلنة رسميًا من كل دار، ماشي ريحة مطابقة ولا نسخة. الأسماء العالمية علامات مملوكة لأصحابها.' : (lang === 'en' ? 'The percentage compares officially declared notes; it is neither a copy nor an identical smell. Brands mentioned belong to their owners.' : 'Le pourcentage compare les notes officiellement déclarées ; ce n’est ni une copie ni une odeur identique. Les marques citées appartiennent à leurs propriétaires.')}</p>
        </>}
        {!busy && res && res.items.length === 0 && <div className="panel twin-empty">
          <b>{res.reference ? (ar ? 'مازال ما لقيناش عطر قريب بما فيه الكفاية فالرفوف دابا.' : (lang === 'en' ? 'No perfume close enough in stock yet.' : 'Pas encore de parfum assez proche en rayon.')) : (ar ? `مازال ما عندناش «${asked}» فالمراجع ديالنا.` : (lang === 'en' ? `“${asked}” is not in our references yet.` : `« ${asked} » n’est pas encore dans nos références.`))}</b>
          <p className="muted">{ar ? 'سجلنا طلبك باش نزيدوه. دابا اختار النوتات اللي كتعجبك تحت، ولا سول المستشار فـ «اسألنا».' : (lang === 'en' ? 'Request noted. Pick your notes below or ask our advisor.' : 'Demande notée. Choisissez vos notes ci-dessous ou demandez à notre conseiller.')}</p>
        </div>}
      </div>

      {notes.length > 0 && <section className="twin-notes">
        <h2 className="twin-h">{ar ? 'ما عرفتيش الاسم؟ اختار النوتات اللي كتعجبك' : (lang === 'en' ? 'No name? Pick your notes' : 'Pas de nom ? Choisissez vos notes')}</h2>
        <div className="twin-chips">{notes.slice(0, 30).map((n) => <button key={n.key} type="button" aria-pressed={picked.includes(n.key)} className={`chip${picked.includes(n.key) ? ' on' : ''}`} onClick={() => toggle(n.key)}>{nm(n)}</button>)}</div>
        <button className="btn btn-outline" disabled={picked.length < 1 || busy} onClick={() => find({ notes: picked }, picked.join(', '))}>{ar ? `وريني العطور (${picked.length})` : (lang === 'en' ? `See perfumes (${picked.length})` : `Voir les parfums (${picked.length})`)}</button>
      </section>}
    </div>
  );
}
