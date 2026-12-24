import { metaFor } from '@/lib/titles';
import Link from '@/components/LLink';
import { getSql } from '@/server/core/db';
import { lang as getLang } from '@/server/http/context';
import { t } from '@/lib/i18n';
import { brandShelfImages, brandCutouts } from '@/server/cms/service';
import BrandWorlds, { type WorldLook } from '@/components/BrandWorlds';

export async function generateMetadata() { return metaFor('brands', { alternates: { canonical: '/brands' } }); }

/** Brands page. Default = current grid; worlds (ADR-093): ?v=street | stage | cabinet; previews (ADR-092): ?v=noir (black rows, gold logos), ?v=gallery (house photo behind the logo), ?v=ivory (light, centred logos, gold rules). */
export default async function Brands({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const { v } = await searchParams;
  const lang = await getLang();
  const brands = await getSql()`SELECT b.slug, b.name_ar, b.name_latin, b.description_ar, b.description_fr, (SELECT m.storage_key FROM media m WHERE m.id = b.logo_media_id AND NOT m.is_private) AS logo_key,
    (SELECT COUNT(*) FROM products p WHERE p.brand_id = b.id AND p.status = 'published') AS n FROM brands b WHERE b.published ORDER BY b.sort, b.id`;
  const L = (a: string, f: string, e: string) => (lang === 'ar' ? a : lang === 'fr' ? f : e);
  const logo = (b: any) => (b.logo_key ? '/media/' + String(b.logo_key).replace(/^public\//, '') : null);
  const count = (b: any) => `${Number(b.n)} ${L('عطر', 'parfums', 'perfumes')}`;
  const nm = (b: any) => (lang === 'ar' ? b.name_ar : b.name_latin);
  if (v === 'street' || v === 'stage' || v === 'cabinet') {
    const cuts = await brandCutouts(getSql());
    const data = brands.map((b) => ({ slug: b.slug as string, name: nm(b) as string, latin: b.name_latin as string, logo: logo(b), n: Number(b.n), bottles: Number(b.n) ? cuts.get(b.slug as string) ?? [] : [] }));
    const T = { title: t(lang).brands, perfumes: L('عطر', 'parfums', 'perfumes'), soon: L('قريبًا', 'Bientôt', 'Coming soon'), enter: L('ادخل للدار', 'Entrer dans la maison', 'Enter the house'),
      open: L('شوف الدار', 'Voir la maison', 'See the house'), hint: L('حلّ باب أي دار وشوف عطورها', 'Ouvrez une porte pour voir ses parfums', 'Open a door to see its perfumes'),
      prev: L('السابق', 'Précédent', 'Previous'), next: L('التالي', 'Suivant', 'Next'), houses: L(`${brands.length} دور عطور فزنقة وحدة`, `${brands.length} maisons dans une rue`, `${brands.length} houses on one street`) };
    return <div className="container page bw-page"><BrandWorlds look={v as WorldLook} brands={data} t={T} /></div>;
  }
  if (v === 'noir' || v === 'gallery' || v === 'ivory') {
    const photos = v === 'gallery' ? await brandShelfImages(getSql()) : new Map<string, string>();
    return (
      <div className={`container page bx bx-${v}`}>
        <h1 className="bx-h">{t(lang).brands}<small>{L(`${brands.length} دور عطور`, `${brands.length} maisons`, `${brands.length} houses`)}</small></h1>
        <ul className="bx-list">
          {brands.map((b, i) => (
            <li key={b.slug} style={{ ['--i' as any]: i }}>
              <Link href={`/brand/${b.slug}`} className="bx-item" aria-label={`${b.name_latin} — ${count(b)}`}>
                {v === 'gallery' && (photos.get(b.slug) ? <img className="bx-photo" src={photos.get(b.slug)} alt="" loading={i > 1 ? 'lazy' : undefined} /> : <span className="bx-photo bx-nophoto" />)}
                {logo(b) ? <span className="bx-logo" style={{ ['--logo' as any]: `url("${logo(b)}")` }} aria-hidden /> : <span className="bx-logo-t latin">{String(b.name_latin).toUpperCase()}</span>}
                <span className="bx-meta"><span className="bx-name">{nm(b)}</span><span className="bx-n">{count(b)}</span></span>
                <span className="bx-go" aria-hidden>←</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <div className="container page">
      <h1>{t(lang).brands}</h1>
      <div className="grid brands-grid">
        {brands.map((b) => (
          <Link key={b.slug} href={`/brand/${b.slug}`} className="panel brand-panel" style={{ display: 'grid', gap: 6 }}>
            {b.logo_key ? <span className="brand-logo-box"><img src={'/media/' + String(b.logo_key).replace(/^public\//, '')} alt={b.name_latin} /></span>
              : <span className="latin" style={{ fontSize: 26, fontWeight: 700, letterSpacing: '.15em' }}>{String(b.name_latin).toUpperCase()}</span>}
            <span>{lang === 'ar' ? b.name_ar : b.name_latin}</span>
            <span className="muted" style={{ fontSize: 14 }}>{(lang === 'ar' ? b.description_ar : b.description_fr) ?? ''}</span>
            <span className="pill pill-gold" style={{ justifySelf: 'start' }}>{Number(b.n)} {lang === 'ar' ? 'عطر' : (lang === 'en' ? 'perfumes' : 'parfums')}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
