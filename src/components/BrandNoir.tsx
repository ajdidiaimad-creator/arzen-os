/**
 * Home brands section (ADR-076): one calm black panel, the six house logos in gold at the same visual size,
 * separated by hairline gold lines. No cards, photos, counts or movement; a tap on a logo opens that house.
 * Logos are drawn in gold with a CSS mask from the house's own transparent logo file.
 */
import Link from '@/components/LLink';
import type { BrandTile } from './BrandStrips';

export function BrandNoir({ tiles, lang }: { tiles: BrandTile[]; lang: 'ar' | 'fr' | 'en' }) {
  const ar = lang === 'ar';
  const L = (a: string, f: string, e: string) => (ar ? a : lang === 'en' ? e : f);
  return (
    <section className="bn" aria-labelledby="bn-h">
      <div className="bn-head">
        <span>{L('الدور', 'Les maisons', 'The houses')}</span>
        <h2 id="bn-h">{L('دور العطور ديالنا', 'Nos maisons de parfum', 'Our perfume houses')}</h2>
      </div>
      <ul className="bn-grid">
        {tiles.map((b) => (
          <li key={b.slug}>
            <Link href={`/brand/${b.slug}`} className="bn-cell" aria-label={ar ? b.nameAr : b.nameLatin}>
              {b.logo
                ? <span className="bn-logo" style={{ ['--logo' as any]: `url("${b.logo}")` }} aria-hidden />
                : <span className="bn-word latin" aria-hidden>{b.nameLatin}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
