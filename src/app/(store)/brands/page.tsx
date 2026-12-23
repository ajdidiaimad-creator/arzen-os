import { metaFor } from '@/lib/titles';
import Link from '@/components/LLink';
import { getSql } from '@/server/core/db';
import { lang as getLang } from '@/server/http/context';
import { t } from '@/lib/i18n';

export async function generateMetadata() { return metaFor('brands', { alternates: { canonical: '/brands' } }); }

export default async function Brands() {
  const lang = await getLang();
  const brands = await getSql()`SELECT b.slug, b.name_ar, b.name_latin, b.description_ar, b.description_fr, (SELECT m.storage_key FROM media m WHERE m.id = b.logo_media_id AND NOT m.is_private) AS logo_key,
    (SELECT COUNT(*) FROM products p WHERE p.brand_id = b.id AND p.status = 'published') AS n FROM brands b WHERE b.published ORDER BY b.sort, b.id`;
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
