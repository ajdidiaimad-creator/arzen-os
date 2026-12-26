'use client';
/** A page that failed to load: a sentence in the visitor's language and a way back, inside the store's own header and footer. */
import { usePathname } from 'next/navigation';
import Link from '@/components/LLink';
import { splitLang } from '@/lib/seo';

export default function StoreError({ retry }: { error: unknown; retry: () => void }) {
  const lang = splitLang(usePathname()).lang;
  const L = (a: string, f: string, e: string) => (lang === 'ar' ? a : lang === 'en' ? e : f);
  return (
    <div className="container page stack" style={{ justifyItems: 'center', textAlign: 'center' }}>
      <h1>{L('وقع مشكل فتحميل الصفحة', 'La page n’a pas pu se charger', 'This page could not load')}</h1>
      <p className="muted">{L('عاود المحاولة. السلة ديالك باقية كيف ما هي.', 'Réessayez. Votre panier est conservé.', 'Please try again. Your cart is saved.')}</p>
      <div className="row"><button type="button" className="btn btn-gold" onClick={() => retry()}>{L('عاود المحاولة', 'Réessayer', 'Try again')}</button><Link href="/" className="btn btn-outline">{L('الرئيسية', 'Accueil', 'Home')}</Link></div>
    </div>
  );
}
