'use client';
import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { splitLang, withLang } from '@/lib/seo';
import { api } from './api';
import { ISearch } from './Icons';

export function LangSwitch({ lang }: { lang: 'ar' | 'fr' | 'en' }) {
  const router = useRouter();
  const pathname = usePathname();
  // switching language moves to that language's own address (/fr/…, /en/…, Arabic at the root)
  const set = async (l: 'ar' | 'fr' | 'en') => { if (l === lang) return; await api('POST', 'lang', { lang: l }); router.push(withLang(splitLang(pathname).path, l) + window.location.search); router.refresh(); };
  // three languages side by side: العربية · Français · English
  return (
    <div className="lang-seg" role="group" aria-label={lang === 'ar' ? 'اللغة' : lang === 'en' ? 'Language' : 'Langue'}>
      {([['ar', 'عربي', 'العربية'], ['fr', 'FR', 'Français'], ['en', 'EN', 'English']] as const).map(([l, short, full]) => (
        <button key={l} type="button" lang={l} aria-label={full} aria-pressed={lang === l} className={lang === l ? 'on' : ''} onClick={() => set(l)}>{short}</button>
      ))}
    </div>
  );
}

export function SearchToggle({ label, placeholder }: { label: string; placeholder: string }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  return (
    <>
      <button type="button" className="icon-btn" aria-label={label} aria-expanded={open} onClick={() => setOpen((o) => !o)}><ISearch /></button>
      {open && (
        <div className="search-panel" style={{ position: 'absolute', insetInline: 0, top: '100%', background: '#fff', boxShadow: 'var(--shadow)' }}>
          <form className="container row" role="search" onSubmit={(e) => { e.preventDefault(); const q = new FormData(e.currentTarget).get('q'); router.push(`/shop?q=${encodeURIComponent(String(q ?? ''))}`); setOpen(false); }}>
            <label className="sr" htmlFor="q">{label}</label>
            <input id="q" name="q" className="input" placeholder={placeholder} autoFocus style={{ flex: 1 }} />
            <button className="btn btn-gold">{label}</button>
          </form>
        </div>
      )}
    </>
  );
}

/** Phones: the tall header slides away while the visitor scrolls down and comes back as soon as they scroll up. */
export function HeaderAutoHide() {
  useEffect(() => {
    let last = window.scrollY;
    const root = document.documentElement;
    const on = () => {
      const y = window.scrollY;
      if (window.innerWidth > 860 || y < 140 || y < last - 4) root.classList.remove('hdr-hide');
      else if (y > last + 4) root.classList.add('hdr-hide');
      last = y;
    };
    window.addEventListener('scroll', on, { passive: true });
    return () => { window.removeEventListener('scroll', on); root.classList.remove('hdr-hide'); };
  }, []);
  return null;
}
