'use client';
import NextLink from 'next/link';
import { createContext, useContext, type ComponentProps } from 'react';
import { withLang, type SeoLang } from '@/lib/seo';

const Ctx = createContext<SeoLang>('fr');
export function LangProvider({ lang, children }: { lang: SeoLang; children: React.ReactNode }) { return <Ctx.Provider value={lang}>{children}</Ctx.Provider>; }
export function useLang() { return useContext(Ctx); }

/** next/link that keeps the visitor (and Google) inside the current language's addresses (French at the root, /ar/…, /en/…). */
export default function Link({ href, ...rest }: ComponentProps<typeof NextLink>) {
  const lang = useContext(Ctx);
  return <NextLink href={typeof href === 'string' ? withLang(href, lang) : href} {...rest} />;
}
