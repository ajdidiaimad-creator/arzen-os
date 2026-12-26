'use client';
/** Share a product with a friend (R05.06): the phone's share sheet when available, otherwise WhatsApp or copy link. Only the public page URL is shared. */
import { useState } from 'react';
import { withLang } from '@/lib/seo';

export function ShareButton({ title, path: page, lang }: { title: string; path: string; lang: 'ar' | 'fr' | 'en' }) {
  const ar = lang === 'ar';
  const path = withLang(page, lang); // a friend opens the same language
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = window.location.origin + path;
    if (navigator.share) { try { await navigator.share({ title, url }); return; } catch { return; } }
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { window.open(`https://wa.me/?text=${encodeURIComponent(title + ' ' + url)}`, '_blank', 'noopener'); }
  }
  return (
    <div className="row" style={{ gap: 8 }}>
      <button type="button" className="btn btn-ghost btn-sm" onClick={share}>{copied ? (ar ? 'تم نسخ الرابط ✓' : (lang === 'en' ? 'Link copied ✓' : 'Lien copié ✓')) : ar ? 'شاركه مع صديق' : (lang === 'en' ? 'Share' : 'Partager')}</button>
      <a className="btn btn-ghost btn-sm" href={`https://wa.me/?text=${encodeURIComponent(title)}%20${encodeURIComponent(path)}`} target="_blank" rel="noopener noreferrer"
        onClick={(e) => { e.currentTarget.href = `https://wa.me/?text=${encodeURIComponent(title + ' ' + window.location.origin + path)}`; }}>WhatsApp</a>
    </div>
  );
}
