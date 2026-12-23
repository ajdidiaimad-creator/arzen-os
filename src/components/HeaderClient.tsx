'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from './api';
import { ISearch } from './Icons';

export function LangSwitch({ lang }: { lang: 'ar' | 'fr' | 'en' }) {
  const router = useRouter();
  const set = async (l: 'ar' | 'fr' | 'en') => { if (l === lang) return; await api('POST', 'lang', { lang: l }); router.refresh(); };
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
