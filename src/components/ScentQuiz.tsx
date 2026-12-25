'use client';
/** ADR-110: the home section «شنو هي شخصيتك العطرية؟» — the test itself, played on a fingerprint («بصمة» is both a print and a signature). */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import Link from '@/components/LLink';
import { money, type Lang } from '@/lib/i18n';
import { tr } from '@/lib/en';
import { pick } from '@/lib/home-sections';
import { QUESTIONS, matchPerfumes, showcase, textOn, worldOf, type QuizPerfume } from '@/lib/scent-quiz';
import { QuizPrint } from './QuizPrint';
import { track } from './Tracker';
import '@/app/scent-quiz.css';

export function ScentQuiz({ pool, lang }: { pool: QuizPerfume[]; lang: Lang }) {
  const L = (ar: string, fr: string, en: string) => (lang === 'ar' ? ar : lang === 'fr' ? fr : en);
  const [ans, setAns] = useState<number[]>([]);
  const [hover, setHover] = useState<string | null>(null);
  const root = useRef<HTMLElement>(null);
  const head = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const step = ans.length, done = step === QUESTIONS.length;
  const picked = ans.map((a, i) => QUESTIONS[i].options[a]);
  const print = useMemo(() => ({ inks: ans.map((a, i) => QUESTIONS[i].options[a].ink), hover, open: done }), [ans, hover, done]);
  const res = useMemo(() => (done ? { ...worldOf(ans), list: showcase(matchPerfumes(ans, pool)) } : null), [ans, done, pool]);
  const go = (next: number[]) => { moved.current = true; setHover(null); setAns(next); if (next.length === QUESTIONS.length) track('quiz_complete'); };

  // the new question (or the result) takes the focus, so keyboard and screen-reader visitors follow
  useEffect(() => {
    if (!moved.current) return;
    head.current?.focus({ preventScroll: true });
    if (done && innerWidth <= 860) root.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [step, done]);

  const top = res?.list[0];
  const noteWord = (n: { ar: string; fr: string }) => (lang === 'ar' ? n.ar : tr(lang, n.fr));
  const sep = lang === 'ar' ? '، ' : ', ';
  return (
    <section ref={root} className={`sq${done ? ' is-done' : ''}`} style={{ '--ground': res?.main.ground ?? '#35140c' } as CSSProperties} aria-labelledby="sq-h">
      <div className="sq-flood" aria-hidden="true" />
      <div className="container sq-in">
        <div className="sq-stage" aria-hidden="true">
          <div className="sq-print"><QuizPrint state={print} /></div>
          {picked.map((o, i) => o.pic && <span key={i} className={`sq-pic sq-pic${i}`}><img src={o.pic} alt="" draggable={false} /></span>)}
          {top && <span key={top.p.slug} className={`sq-bottle${top.p.cut ? '' : ' is-photo'}`}><img src={top.p.url} alt="" draggable={false} /></span>}
        </div>
        <div className="sq-copy">
          {!res ? <>
            <h2 id="sq-h">{L('شنو هي شخصيتك العطرية؟', 'Quelle est votre personnalité olfactive ?', 'What is your scent personality?')}</h2>
            <p className="sq-lead">{L('كل جواب كيلوّن جزء من البصمة. فالرابع كتكمل، وكيبان العطر اللي كيشبه ليك.', 'Chaque réponse colore une partie de l’empreinte. À la quatrième, elle est complète et votre parfum apparaît.', 'Each answer inks part of the print. With the fourth it is complete, and your perfume appears.')}</p>
            <div key={step} className="sq-q">
              <h3 ref={head} tabIndex={-1} id="sq-q">{pick(QUESTIONS[step].q, lang)}</h3>
              <ul className={`sq-opts${QUESTIONS[step].options[0].pic ? '' : ' is-plain'}`} aria-labelledby="sq-q">
                {QUESTIONS[step].options.map((o, i) => (
                  <li key={i}><button type="button" className="sq-opt" style={{ '--ink': o.ink, '--on': textOn(o.ink) } as CSSProperties} onClick={() => go([...ans, i])}
                    onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHover(o.ink); }} onPointerLeave={() => setHover(null)} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) setHover(o.ink); }} onBlur={() => setHover(null)}>
                    {o.pic && <img src={o.pic} alt="" width={56} height={50} loading="lazy" decoding="async" draggable={false} />}<span>{pick(o.t, lang)}</span>
                  </button></li>
                ))}
              </ul>
              <div className="sq-foot"><span>{L(`السؤال ${step + 1} من ${QUESTIONS.length}`, `Question ${step + 1} sur ${QUESTIONS.length}`, `Question ${step + 1} of ${QUESTIONS.length}`)}</span>
                {step > 0 && <button type="button" onClick={() => go(ans.slice(0, -1))}>{L('رجع للسؤال اللي قبل', 'Question précédente', 'Previous question')}</button>}</div>
            </div>
          </> : <div className="sq-res">
            <h2 id="sq-h" ref={head} tabIndex={-1}><span className="sq-res-k">{L('شخصيتك العطرية', 'Votre personnalité olfactive', 'Your scent personality')}</span> <span className="sq-name">{pick(res.main.name, lang)}</span></h2>
            {res.under && <p className="sq-under">{L(`وفيها شوية ${res.under.name[0]}`, `avec une pointe de ${res.under.name[1].toLowerCase()}`, `with a touch of ${res.under.name[2].toLowerCase()}`)}</p>}
            <p className="sq-text">{pick(res.main.text, lang)}</p>
            {top && <div className="sq-match">
              <p className="sq-brand latin">{top.p.brand}</p>
              <h3 className="latin">{top.p.name}</h3>
              <p className="sq-why">{L('فيه ', 'Avec ', 'With ')}{(top.why.length ? top.why : top.p.notes.slice(0, 4)).map(noteWord).join(sep)}</p>
              <div className="sq-act"><Link href={`/p/${top.p.slug}`} className="sq-btn">{L('شوف العطر', 'Voir le parfum', 'See the perfume')}</Link><b>{money(top.p.priceMinor, lang)}</b></div>
            </div>}
            {res.list.length > 1 && <div className="sq-also"><p>{L('وحتى هادو قراب لذوقك', 'Proches de vos goûts aussi', 'Also close to your taste')}</p>
              <ul>{res.list.slice(1).map(({ p }) => <li key={p.slug}><Link href={`/p/${p.slug}`}><img src={p.url} alt="" loading="lazy" className={p.cut ? '' : 'is-photo'} /><span><small className="latin">{p.brand}</small><b className="latin">{p.name}</b></span></Link></li>)}</ul></div>}
            <div className="sq-foot"><button type="button" onClick={() => go([])}>{L('عاود من الأول', 'Recommencer', 'Start again')}</button><Link href={`/shop?note=${res.main.note}`}>{pick(res.main.more, lang)}</Link></div>
          </div>}
        </div>
      </div>
    </section>
  );
}
