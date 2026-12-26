/**
 * Home brands section (ADR-076, slim band ADR-077): one calm black band, the six house logos in gold at the same visual size,
 * separated by hairline gold lines. The logos stay still; a soft golden light passes over them one after another (ADR-080,
 * off for reduced motion). No cards, photos or counts; a tap on a logo opens that house.
 * Logos are drawn in gold with a CSS mask from the house's own transparent logo file.
 */
import { imgAt } from '@/lib/img';
import Link from '@/components/LLink';
import type { BrandTile } from './BrandStrips';

export function BrandNoir({ tiles, lang }: { tiles: BrandTile[]; lang: 'ar' | 'fr' | 'en' }) {
  const ar = lang === 'ar';
  const L = (a: string, f: string, e: string) => (ar ? a : lang === 'en' ? e : f);
  // full rows for any number of houses, so no empty gold cell is left at the end
  const n = tiles.length, cols = { '--bn-d': n <= 8 ? n : Math.ceil(n / 2), '--bn-t': n % 4 === 0 ? 4 : 3, '--bn-m': n % 3 === 0 ? 3 : 2 };
  return (
    <section className="bn" aria-labelledby="bn-h">
      <h2 id="bn-h" className="sr">{L('دور العطور ديالنا', 'Nos maisons de parfum', 'Our perfume houses')}</h2>
      <ul className="bn-grid" style={cols as React.CSSProperties}>
        {tiles.map((b, i) => (
          <li key={b.slug}>
            <Link href={`/brand/${b.slug}`} className="bn-cell" aria-label={ar ? b.nameAr : b.nameLatin} style={{ ['--i' as any]: i }}>
              {b.logo
                ? <span className="bn-logo" style={{ ['--logo' as any]: `url("${imgAt(b.logo, 384)}")` }} aria-hidden />
                : <span className="bn-word latin" aria-hidden>{b.nameLatin}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
