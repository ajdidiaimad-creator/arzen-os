/**
 * Home brands section (ADR-076, slim band ADR-077): one calm black band, the six house logos in gold at the same visual size,
 * separated by hairline gold lines, gliding slowly in one row (ADR-079; edges fade into the black, pauses on hover,
 * still for reduced motion). No cards, photos or counts; a tap on a logo opens that house.
 * Logos are drawn in gold with a CSS mask from the house's own transparent logo file.
 */
import Link from '@/components/LLink';
import type { BrandTile } from './BrandStrips';

export function BrandNoir({ tiles, lang }: { tiles: BrandTile[]; lang: 'ar' | 'fr' | 'en' }) {
  const ar = lang === 'ar';
  const L = (a: string, f: string, e: string) => (ar ? a : lang === 'en' ? e : f);
  return (
    <section className="bn" aria-labelledby="bn-h">
      <h2 id="bn-h" className="sr">{L('دور العطور ديالنا', 'Nos maisons de parfum', 'Our perfume houses')}</h2>
      <div className="bn-rail">
        <div className="bn-track">
          {[0, 1].map((rep) => (
            <ul key={rep} className="bn-grid" aria-hidden={rep ? true : undefined}>
              {[...tiles, ...tiles].map((b, k) => (
                <li key={`${b.slug}-${k}`}>
                  <Link href={`/brand/${b.slug}`} className="bn-cell" aria-label={ar ? b.nameAr : b.nameLatin} tabIndex={rep || k >= tiles.length ? -1 : undefined}>
                    {b.logo
                      ? <span className="bn-logo" style={{ ['--logo' as any]: `url("${b.logo}")` }} aria-hidden />
                      : <span className="bn-word latin" aria-hidden>{b.nameLatin}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>
    </section>
  );
}
