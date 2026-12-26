'use client';
/**
 * ADR-123: «كيفاش تربح هديتك» on the home page. The stamp card is the picture: one star per order, the gift at the end.
 * A signed-in customer sees their own stamps; everyone else sees an empty card. All amounts come from the reward settings.
 */
import { useEffect, useRef, type CSSProperties } from 'react';
import Link from '@/components/LLink';
import type { Lang } from '@/lib/i18n';
import { giftCopy, giftProgress, giftWords, type GiftFacts, type GiftSection } from '@/lib/gift-section';
import '@/app/gift-club.css';

const STAR = 'M50 4 63.8 17.2 82.5 17.5 82.8 36.2 96 50 82.8 63.8 82.5 82.5 63.8 82.8 50 96 36.2 82.8 17.5 82.5 17.2 63.8 4 50 17.2 36.2 17.5 17.5 36.2 17.2Z';
const ICONS = {
  points: <svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="19" cy="20" r="12" /><path d="M29.6 14.4A12 12 0 1 1 18 32" /><path d="m19 14 1.8 4.2L25 20l-4.2 1.8L19 26l-1.8-4.2L13 20l4.2-1.8Z" /></svg>,
  nth: <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M9 15h30l-2.5 27h-25Z" /><path d="M17 19v-6a7 7 0 0 1 14 0v6M19 35l10-10" /><circle cx="19.5" cy="26" r="1.8" /><circle cx="28.5" cy="34" r="1.8" /></svg>,
  referral: <svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="16" cy="16" r="7" /><circle cx="34" cy="18" r="5.5" /><path d="M4 40c0-8 5-13 12-13s12 5 12 13M31 28c7-1.5 13 3 13 11" /></svg>,
};

export function GiftClub({ section, facts, me, lang }: { section: GiftSection; facts: GiftFacts; me?: { stamps: number; ready: boolean } | null; lang: Lang }) {
  const w = giftWords(section, lang), c = giftCopy(facts, section.show, lang);
  const root = useRef<HTMLElement>(null);
  const have = c.card && me ? (me.ready ? c.card : Math.min(me.stamps, c.card)) : 0;
  const cut = w.accent ? w.title.indexOf(w.accent) : -1;
  // the light runs over the stars once, when the card comes into view
  useEffect(() => {
    const el = root.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { el.classList.add('is-seen'); io.disconnect(); } }, { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const steps = [[w.s1t, w.s1], [w.s2t, c.step2], [w.s3t, c.step3]].filter(([, s], i) => i !== 1 || s) as [string, string | null][];
  return (
    <section ref={root} className={`gc gc-${section.look}${c.card ? '' : ' no-card'}`} dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang} aria-labelledby={`gc-h-${lang}`}>
      <div className="gc-box">
        <div className="gc-in">
          <div className="gc-copy">
            <h2 id={`gc-h-${lang}`}>{cut >= 0 ? <>{w.title.slice(0, cut)}<b>{w.accent}</b>{w.title.slice(cut + w.accent.length)}</> : w.title}</h2>
            {w.sub && <p className="gc-sub">{w.sub}</p>}
            <ol className="gc-steps">
              {steps.map(([t, s], i) => <li key={i}><span className="gc-n" aria-hidden="true">{i + 1}</span><div><strong>{t}</strong>{s && <span>{s}</span>}</div></li>)}
            </ol>
            <Link href={section.link} className="gc-cta">{w.cta}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6" /></svg></Link>
          </div>
          {c.card && (
            <div className="gc-stage">
              <div className="gc-card">
                <div className="gc-top"><span className="gc-brand">ARZEN</span></div>
                <div className="gc-stars" style={{ '--cols': c.card <= 4 ? c.card : c.card <= 6 ? 3 : c.card <= 8 ? 4 : 5 } as CSSProperties}>
                  {Array.from({ length: c.card }, (_, i) => (
                    <span key={i} className={`gc-star${i < have ? ' on' : ''}`} style={{ '--i': i } as CSSProperties} aria-hidden="true">
                      <svg viewBox="0 0 100 100"><path d={STAR} />{i < have && <path className="gc-tick" d="m34 51 11 11 21-23" />}</svg>
                      {i >= have && <i>{i + 1}</i>}
                    </span>
                  ))}
                </div>
                <div className={`gc-gift${me?.ready ? ' on' : ''}`} style={{ '--i': c.card } as CSSProperties}>
                  <svg viewBox="0 0 48 48" aria-hidden="true"><rect x="7" y="18" width="34" height="9" rx="2" /><path d="M10 27v15h28V27M24 18v24M24 18c-3-8-12-9-12-3 0 4 12 3 12 3Zm0 0c3-8 12-9 12-3 0 4-12 3-12 3Z" /></svg>
                  <strong>{c.gift}</strong>
                </div>
                {me && <p className="gc-me">{giftProgress(have, c.card, me.ready, lang)}</p>}
              </div>
            </div>
          )}
        </div>
        {c.tiles.length > 0 && (
          <ul className="gc-tiles" style={{ '--n': c.tiles.length } as CSSProperties}>
            {c.tiles.map((t) => <li key={t.k}>{ICONS[t.k]}<div><strong>{t.k === 'nth' ? <bdi dir="ltr">{t.big}</bdi> : t.big}</strong><span>{t.small}</span></div></li>)}
          </ul>
        )}
      </div>
    </section>
  );
}
