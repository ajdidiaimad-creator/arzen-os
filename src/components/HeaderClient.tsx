'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from './api';
import { ISearch } from './Icons';

export function LangSwitch({ lang }: { lang: 'ar' | 'fr' }) {
  const router = useRouter();
  return <button type="button" className="lang-switch" onClick={async () => { await api('POST', 'lang', { lang: lang === 'ar' ? 'fr' : 'ar' }); router.refresh(); }} aria-label={lang === 'ar' ? 'Français' : 'العربية'}>{lang === 'ar' ? 'FR' : 'ع'}</button>;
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
