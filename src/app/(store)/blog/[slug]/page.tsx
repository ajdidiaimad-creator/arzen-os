import { alternatesFor } from '@/lib/seo';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getSql } from '@/server/core/db';
import { publicArticle } from '@/server/cms/service';
import { lang as getLang } from '@/server/http/context';
import { ProductCard } from '@/components/ProductCard';

const L = (v: any, lang: 'ar' | 'fr' | 'en') => (v ? v[lang] || v.ar : '');
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const lang = await getLang();
  const a = await publicArticle(getSql(), slug);
  if (!a) return { robots: { index: false } };
  return { title: L(a.seo?.title, lang) || L(a.title, lang), description: L(a.seo?.description, lang) || L(a.excerpt, lang) || undefined, alternates: alternatesFor(`/blog/${slug}`, lang), openGraph: { type: 'article' } };
}
export default async function Article({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const lang = await getLang();
  const a = await publicArticle(getSql(), slug);
  if (!a) notFound();
  const ld = { '@context': 'https://schema.org', '@type': 'Article', headline: L(a.title, lang), datePublished: a.publishedAt, inLanguage: lang };
  return (
    <article className="container page" style={{ maxWidth: 820 }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />
      <h1>{L(a.title, lang)}</h1>
      {/* body is sanitized on save by the CMS service */}
      <div className="prose" dangerouslySetInnerHTML={{ __html: L(a.body, lang) }} />
      {a.related?.length > 0 && <section className="section"><h2>{lang === 'ar' ? 'عطور مذكورة' : (lang === 'en' ? 'Perfumes mentioned' : 'Parfums cités')}</h2><div className="grid">{a.related.map((p: any, i: number) => <ProductCard key={p.id} p={p} lang={lang} i={i} />)}</div></section>}
    </article>
  );
}
