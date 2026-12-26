/**
 * Home brands section (ADR-075): every house visible at once, nothing moving or cut off.
 * Each card shows a real perfume photo of that house (or, until the house has one, its logo large — never a stock photo), its logo on a plate, its name and how many perfumes it has;
 * the whole card opens the house's page.
 */
import { imgSet } from '@/lib/img';
import Link from '@/components/LLink';
import type { BrandTile } from './BrandStrips';

export function BrandShelf({ tiles, photos, lang }: { tiles: BrandTile[]; photos: Map<string, string>; lang: 'ar' | 'fr' | 'en' }) {
  const ar = lang === 'ar';
  const L = (a: string, f: string, e: string) => (ar ? a : lang === 'en' ? e : f);
  return (
    <section className="bsh" aria-labelledby="bsh-h">
      <div className="bsh-head">
        <span>{L('الدور', 'Les maisons', 'The houses')}</span>
        <h2 id="bsh-h">{L('اختار الدار اللي كتعجبك', 'Choisissez votre maison', 'Pick your house')}</h2>
      </div>
      <ul className="bsh-grid">
        {tiles.map((b) => {
          const img = photos.get(b.slug) ?? b.img;
          return (
            <li key={b.slug}>
              <Link href={`/brand/${b.slug}`} className="bsh-card" aria-label={`${ar ? b.nameAr : b.nameLatin}: ${L(`${b.count} عطر`, `${b.count} parfums`, `${b.count} perfumes`)}`}>
                {img
                  ? <><span className="bsh-ph"><img {...imgSet(img, '(max-width: 700px) 45vw, 360px', 640)} alt="" loading="lazy" width={360} height={360} /></span>
                    <span className="bsh-plate">{b.logo ? <img src={b.logo} alt="" loading="lazy" /> : <b className="latin">{b.nameLatin}</b>}</span></>
                  : <span className="bsh-ph bsh-ph-logo">{b.logo ? <img src={b.logo} alt="" loading="lazy" /> : <b className="latin">{b.nameLatin}</b>}</span>}
                <span className="bsh-foot">
                  <b>{ar ? b.nameAr : b.nameLatin}</b>
                  <small>{L(`${b.count} عطر`, `${b.count} parfums`, `${b.count} perfumes`)}</small>
                  <i aria-hidden><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ transform: ar ? 'none' : 'scaleX(-1)' }}><path d="M19 12H5M11 6l-6 6 6 6" /></svg></i>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
