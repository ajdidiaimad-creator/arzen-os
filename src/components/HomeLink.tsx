'use client';
import type { ComponentProps } from 'react';
import Link, { useLang } from './LLink';
import { withLang } from '@/lib/seo';

/** The logo: an ordinary link to the home page of the current language. Pressed on the home page itself, it goes back to the top, which a link to the same address does not do. */
export function HomeLink(props: Omit<ComponentProps<typeof Link>, 'href' | 'onClick'>) {
  const home = withLang('/', useLang());
  return <Link href="/" {...props} onClick={(e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || window.location.pathname !== home) return;
    if (!window.location.search && !window.location.hash) e.preventDefault();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }} />;
}
