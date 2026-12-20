import Link from 'next/link';
import { getSql } from '@/server/core/db';
import { listArticles } from '@/server/cms/service';
import { lang as getLang } from '@/server/http/context';

export const metadata = { title: 'مجلة ARZEN — دليل العطور', alternates: { canonical: '/blog' } };
export default async function Blog() {
  const lang = await getLang();
  const items = await listArticles(getSql());
  const L = (v: any) => (v ? v[lang] || v.ar : '');
  return (
    <div className="container page stack">
      <h1 style={{ marginBottom: 0 }}>{lang === 'ar' ? 'مجلة ARZEN' : 'Le magazine ARZEN'}</h1>
      {!items.length && <p className="muted">{lang === 'ar' ? 'لا توجد مقالات منشورة بعد.' : 'Aucun article publié pour le moment.'}</p>}
      <div className="grid">
        {items.map((a: any) => (
          <Link key={a.slug} href={`/blog/${a.slug}`} className="panel stack" style={{ gap: 6 }}>
            {a.category && <span className="pill pill-gold" style={{ justifySelf: 'start' }}>{a.category}</span>}
            <h2 style={{ margin: 0, fontSize: 20 }}>{L(a.title)}</h2>
            {a.excerpt && <p className="muted" style={{ margin: 0 }}>{L(a.excerpt)}</p>}
            {a.published_at && <small className="muted">{new Date(a.published_at).toLocaleDateString(lang === 'ar' ? 'ar-MA' : 'fr-MA', { timeZone: 'Africa/Casablanca' })}</small>}
          </Link>
        ))}
      </div>
    </div>
  );
}
