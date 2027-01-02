import { WatchArt } from './watch/WatchArt';
import { BagArt } from './watch/BagArt';
import { imgSet } from '@/lib/img';
type M = { key?: string; storage_key?: string; url?: string; alt_ar?: string | null; alt_fr?: string | null };
export const mediaUrl = (m?: M | null) => (m ? m.url ?? '/media/' + String(m.key ?? m.storage_key ?? '').replace(/^public\//, '') : null);
/** Real product photo when uploaded; otherwise a neutral illustration (test fixtures have no real files). `eager`: the photo is on the first screen. */
export function ProductImage({ media, name, alt, i = 0, eager = false, type }: { media?: M[] | null; name: string; /** what the photo shows, in the page's language */ alt?: string; moods?: string[]; i?: number; lang?: 'ar' | 'fr' | 'en'; eager?: boolean; type?: string }) {
  const m = media?.[0];
  const key = String(m?.key ?? m?.storage_key ?? '');
  if (m && key && !key.startsWith('public/test/')) return <img className="prod-img" {...imgSet(mediaUrl(m)!, '(max-width: 700px) 46vw, 300px', 640)} alt={alt ?? name} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager && i === 0 ? 'high' : undefined} decoding="async" width={400} height={400} />;
  return <div className="bottle-ph">{type === 'bag' ? <BagArt label={name} /> : <WatchArt label={name} />}</div>;
}
