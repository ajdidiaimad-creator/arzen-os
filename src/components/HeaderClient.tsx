'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { splitLang, HREFLANG, withLang } from '@/lib/seo';
import { useLang } from './LLink';
import { api } from './api';
import { ISearch } from './Icons';

export function LangSwitch({ lang }: { lang: 'ar' | 'fr' | 'en' }) {
  const pathname = usePathname();
  // switching language moves to the same page at that language's own address (French at the root, /ar/…, /en/…)
  // a full page load in the new language: the in-app router kept pages and the header from the previous language
  const set = async (l: 'ar' | 'fr' | 'en') => { if (l === lang) return; try { await api('POST', 'lang', { lang: l }); } catch { /* the address alone sets the language */ } window.location.assign(withLang(splitLang(pathname).path, l) + window.location.search); };
  // three languages side by side: Français · العربية · English
  return (
    <div className="lang-seg" role="group" aria-label={lang === 'ar' ? 'اللغة' : lang === 'en' ? 'Language' : 'Langue'}>
      {([['fr', 'FR', 'Français'], ['ar', 'عربي', 'العربية'], ['en', 'EN', 'English']] as const).map(([l, short, full]) => (
        <button key={l} type="button" lang={l} aria-label={full} aria-pressed={lang === l} className={lang === l ? 'on' : ''} onClick={() => set(l)}>{short}</button>
      ))}
    </div>
  );
}

export function SearchToggle({ label, placeholder }: { label: string; placeholder: string }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const lang = useLang();
  return (
    <>
      <button type="button" className="icon-btn" aria-label={label} aria-expanded={open} onClick={() => setOpen((o) => !o)}><ISearch /></button>
      {open && (
        <div className="search-panel" style={{ position: 'absolute', insetInline: 0, top: '100%', background: 'var(--surface)', boxShadow: 'var(--shadow)' }}>
          <form className="container row" role="search" onSubmit={(e) => { e.preventDefault(); const q = new FormData(e.currentTarget).get('q'); router.push(withLang(`/shop?q=${encodeURIComponent(String(q ?? ''))}`, lang)); setOpen(false); }}>
            <label className="sr" htmlFor="q">{label}</label>
            <input id="q" name="q" className="input" placeholder={placeholder} autoFocus style={{ flex: 1 }} />
            <button className="btn btn-gold">{label}</button>
          </form>
        </div>
      )}
    </>
  );
}

const LANGS = [['fr', 'FR', 'Français'], ['ar', 'عربي', 'العربية'], ['en', 'EN', 'English']] as const;
/** ADR-103: a small, quiet language menu (current language + chevron); the same addresses as LangSwitch. */
export function LangMenu({ lang }: { lang: 'ar' | 'fr' | 'en' }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', off); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', off); document.removeEventListener('keydown', esc); };
  }, [open]);
  const set = async (l: 'ar' | 'fr' | 'en') => { setOpen(false); if (l === lang) return; try { await api('POST', 'lang', { lang: l }); } catch { /* the address alone sets the language */ } window.location.assign(withLang(splitLang(pathname).path, l) + window.location.search); };
  const cur = LANGS.find((x) => x[0] === lang)!;
  return (
    <div className="lang-menu" ref={box}>
      <button type="button" className="lang-menu-t" aria-expanded={open} aria-label={lang === 'ar' ? 'اللغة' : lang === 'en' ? 'Language' : 'Langue'} lang={lang} onClick={() => setOpen((o) => !o)}>
        {cur[1]}<svg viewBox="0 0 12 12" width="10" height="10" aria-hidden><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
      </button>
      {/* real links, in the page even while the menu is closed: search engines and "open in a new tab" need them */}
      <ul className="lang-menu-p" hidden={!open}>{LANGS.map(([l, , full]) => <li key={l}><a href={withLang(splitLang(pathname).path, l)} hrefLang={HREFLANG[l]} lang={l} aria-current={l === lang ? 'true' : undefined} className={l === lang ? 'on' : ''} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); set(l); }}>{full}</a></li>)}</ul>
    </div>
  );
}

/** ADR-103: search as an icon; it opens a wide search under the header (Esc or a click outside closes it). */
export function SearchOverlay({ label, placeholder }: { label: string; placeholder: string }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const lang = useLang();
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', esc); return () => document.removeEventListener('keydown', esc);
  }, [open]);
  return (
    <>
      <button type="button" className="m-act m-search-t" aria-label={label} aria-expanded={open} onClick={() => setOpen((o) => !o)}><ISearch /></button>
      {open && (
        <div className="m-sov" role="dialog" aria-label={label} onPointerDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <form className="m-sov-in container" role="search" onSubmit={(e) => { e.preventDefault(); const q = new FormData(e.currentTarget).get('q'); router.push(withLang(`/shop?q=${encodeURIComponent(String(q ?? ''))}`, lang)); setOpen(false); }}>
            <ISearch />
            <label className="sr" htmlFor="hq">{label}</label>
            <input id="hq" name="q" type="search" placeholder={placeholder} autoComplete="off" autoFocus />
            <button type="button" className="m-sov-x" aria-label={lang === 'ar' ? 'سد' : lang === 'en' ? 'Close' : 'Fermer'} onClick={() => setOpen(false)}>×</button>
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
      root.classList.toggle('hdr-solid', y > 60);
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => { window.removeEventListener('scroll', on); root.classList.remove('hdr-hide', 'hdr-solid'); };
  }, []);
  return null;
}

/** Phones: one word opens the menu over the whole screen; a tap on a page, or Esc, closes it. */
export function PhoneMenu({ open: openWord, close }: { open: string; close: string }) {
  const path = usePathname(), [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('nav-open', open);
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const tap = (e: Event) => { if ((e.target as Element).closest?.('.m-nav2 a')) setOpen(false); };
    document.addEventListener('keydown', esc); document.addEventListener('click', tap);
    return () => { root.classList.remove('nav-open'); document.removeEventListener('keydown', esc); document.removeEventListener('click', tap); };
  }, [open]);
  return <button type="button" className="m-menu-t" aria-expanded={open} aria-controls="m-nav" onClick={() => setOpen((o) => !o)}>{open ? close : openWord}</button>;
}

/** Phones: opens the shop assistant from the header instead of a floating bubble over the products. */
export function ChatButton({ label }: { label: string }) {
  return (
    <button type="button" className="m-act m-act-chat" aria-label={label} onClick={() => window.dispatchEvent(new Event('arzen:chat'))}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" /></svg>
    </button>
  );
}
