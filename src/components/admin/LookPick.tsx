'use client';
import { useRouter } from 'next/navigation';
/** The colours of the back office, kept on this device. */
export function LookPick({ look }: { look: string }) {
  const router = useRouter();
  return <div className="ad-looks" role="radiogroup" aria-label="ألوان اللوحة">{[['ink', 'غامقة', 'القائمة سوداء'], ['light', 'فاتحة', 'القائمة بيضاء ولمسة خضراء']].map(([k, l, h]) => (
    <button key={k} type="button" role="radio" aria-checked={look === k} className={`ad-look ad-look-${k}`} onClick={() => { document.cookie = `arzen_admin_look=${k}; path=/admin; max-age=31536000; samesite=lax`; router.refresh(); }}><i aria-hidden="true" /><b>{l}</b><small>{h}</small></button>
  ))}</div>;
}
