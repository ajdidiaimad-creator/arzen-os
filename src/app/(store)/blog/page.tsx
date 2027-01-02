import { metaFor } from '@/lib/titles';
import Link from '@/components/LLink';
import { getSql } from '@/server/core/db';
import { listArticles } from '@/server/cms/service';
import { lang as getLang } from '@/server/http/context';

/** Kept out of the index until the first article is published. */
export async function generateMetadata() { return metaFor('blog', { index: (await listArticles(getSql())).length > 0 }); }
export default async function Blog() {
  const lang = await getLang();
  const items = await listArticles(getSql());
  const L = (v: any) => (v ? v[lang] || (lang === 'en' ? v.fr : '') || v.ar : '');
  return (
    <div className="container page stack">
      <header className="pg-head"><span className="pg-kicker">{lang === 'ar' ? 'دليل الساعات' : (lang === 'en' ? 'Watch guide' : 'Guide des montres')}</span><h1>{lang === 'ar' ? 'المجلة' : (lang === 'en' ? 'The magazine' : 'Le magazine')}</h1><p>{lang === 'ar' ? 'نصائح على اختيار الساعة، القياس، وكيفاش تحافظ عليها.' : (lang === 'en' ? 'Tips on choosing a watch, finding your size and looking after it.' : 'Conseils pour choisir sa montre, trouver sa taille et en prendre soin.')}</p></header>
      {!items.length && <div className="panel soft pg-empty"><p>{lang === 'ar' ? 'المقالات الأولى جاية قريبا. فهاد الوقت تقدر تشوف الساعات.' : (lang === 'en' ? 'The first articles are coming soon. Meanwhile, browse our watches.' : 'Les premiers articles arrivent bientôt. En attendant, découvrez nos montres.')}</p><div className="row" style={{ gap: 8, justifyContent: 'center' }}><Link className="btn btn-outline" href="/shop">{lang === 'ar' ? 'جميع الساعات' : (lang === 'en' ? 'All watches' : 'Toutes les montres')}</Link></div></div>}
      <div className="grid">
        {items.map((a: any) => (
          <Link key={a.slug} href={`/blog/${a.slug}`} className="panel stack" style={{ gap: 6 }}>
            {a.category && <span className="pill pill-gold" style={{ justifySelf: 'start' }}>{a.category}</span>}
            <h2 style={{ margin: 0, fontSize: 20 }}>{L(a.title)}</h2>
            {a.excerpt && <p className="muted" style={{ margin: 0 }}>{L(a.excerpt)}</p>}
            {a.published_at && <small className="muted">{new Date(a.published_at).toLocaleDateString(lang === 'ar' ? 'ar-MA' : (lang === 'en' ? 'en-GB' : 'fr-MA'), { timeZone: 'Africa/Casablanca' })}</small>}
          </Link>
        ))}
      </div>
    </div>
  );
}
