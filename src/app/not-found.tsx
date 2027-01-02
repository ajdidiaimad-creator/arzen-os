import Link from '@/components/LLink';
import { lang as getLang } from '@/server/http/context';
import { withLang } from '@/lib/seo';
import { imgSet } from '@/lib/img';

export async function generateMetadata() {
  const lang = await getLang();
  return { title: lang === 'ar' ? 'الصفحة ما كايناش' : lang === 'fr' ? 'Page introuvable' : 'Page not found', robots: { index: false, follow: true } };
}

export default async function NotFound() {
  const lang = await getLang();
  const L = (a: string, f: string, e: string) => (lang === 'ar' ? a : lang === 'fr' ? f : e);
  return (
    <main className="container page nf" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <Link href="/" aria-label="ARZEN WATCH"><img {...imgSet('/brand/arzen-logo.png', '240px', 640)} loading="lazy" alt="ARZEN WATCH" className="nf-logo" width={1200} height={330} /></Link>
      <h1>{L('هاد الصفحة ما كايناش', 'Cette page n’existe pas', 'This page doesn’t exist')}</h1>
      <p className="muted">{L('يمكن الرابط تبدل ولا الموديل ما بقاش معروض.', 'Le lien a peut-être changé ou le modèle n’est plus en ligne.', 'The link may have changed, or the watch is no longer listed.')}</p>
      <form action={withLang('/shop', lang)} role="search" className="nf-search"><input name="q" type="search" placeholder={L('قلب على موديل...', 'Chercher un modèle…', 'Search a watch…')} aria-label={L('بحث', 'Recherche', 'Search')} /></form>
      <div className="row nf-actions"><Link href="/" className="btn btn-gold">{L('الرئيسية', 'Accueil', 'Home')}</Link><Link href="/shop" className="btn btn-outline">{L('جميع الموديلات', 'Tous les modèles', 'All watches')}</Link></div>
    </main>
  );
}
