import { Bottle, toneFor } from './Bottle';
type M = { key?: string; storage_key?: string; url?: string; alt_ar?: string | null; alt_fr?: string | null };
export const mediaUrl = (m?: M | null) => (m ? m.url ?? '/media/' + String(m.key ?? m.storage_key ?? '').replace(/^public\//, '') : null);
/** Real product photo when uploaded; otherwise a neutral illustration (test fixtures have no real files). */
export function ProductImage({ media, name, moods, i = 0, lang = 'ar' }: { media?: M[] | null; name: string; moods?: string[]; i?: number; lang?: 'ar' | 'fr' | 'en' }) {
  const m = media?.[0];
  const key = String(m?.key ?? m?.storage_key ?? '');
  if (m && key && !key.startsWith('public/test/')) return <img className="prod-img" src={mediaUrl(m)!} alt={(lang === 'fr' ? m.alt_fr : m.alt_ar) ?? name} loading="lazy" width={300} height={400} />;
  return <div className="bottle-ph"><Bottle tone={toneFor(moods, i) as any} label={name} /></div>;
}
