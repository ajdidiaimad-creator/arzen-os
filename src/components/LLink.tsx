'use client';
import NextLink from 'next/link';
import { createContext, useContext, type ComponentProps } from 'react';
import { withLang, type SeoLang } from '@/lib/seo';

const Ctx = createContext<SeoLang>('fr');
const Nonce = createContext<string | undefined>(undefined);
export function LangProvider({ lang, nonce, children }: { lang: SeoLang; nonce?: string; children: React.ReactNode }) { return <Ctx.Provider value={lang}><Nonce.Provider value={nonce}>{children}</Nonce.Provider></Ctx.Provider>; }
/** What lets a script written in the page run under the Content-Security-Policy (lib/csp.ts). */
export function useNonce() { return useContext(Nonce); }
export function useLang() { return useContext(Ctx); }

/** next/link that keeps the visitor (and Google) inside the current language's addresses (French at the root, /ar/…, /en/…). */
export default function Link({ href, ...rest }: ComponentProps<typeof NextLink>) {
  const lang = useContext(Ctx);
  return <NextLink href={typeof href === 'string' ? withLang(href, lang) : href} {...rest} />;
}
