import Link from '@/components/LLink';
import { ldJson, localLinks, pageMeta, withLang } from '@/lib/seo';
import { redirectIfMoved } from '@/server/seo/redirects';
import { t } from '@/lib/i18n';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getSql } from '@/server/core/db';
import { publicArticle } from '@/server/cms/service';
import { lang as getLang } from '@/server/http/context';
import { ProductCard } from '@/components/ProductCard';

const L = (v: any, lang: 'ar' | 'fr' | 'en') => (v ? v[lang] || (lang === 'en' ? v.fr : '') || v.ar : '');
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const lang = await getLang();
  const a = await publicArticle(getSql(), slug);
  if (!a) return { robots: { index: false } };
  return pageMeta({ path: `/blog/${slug}`, lang, type: 'article', noEnglish: true, title: L(a.seo?.title, lang) || L(a.title, lang), description: L(a.seo?.description, lang) || L(a.excerpt, lang) || undefined, publishedTime: a.publishedAt ? new Date(a.publishedAt).toISOString() : undefined });
}
export default async function Article({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const lang = await getLang();
  const a = await publicArticle(getSql(), slug);
  if (!a) { await redirectIfMoved(getSql(), `/blog/${slug}`, lang); redirect(withLang('/blog', lang)); }
  const base = process.env.APP_URL ?? '', d = t(lang), blog = lang === 'ar' ? 'المجلة' : lang === 'en' ? 'Journal' : 'Journal';
  const url = base + withLang(`/blog/${slug}`, lang), org = { '@type': 'Organization', name: 'ARZEN PARFUMS', url: base + '/', logo: { '@type': 'ImageObject', url: `${base}/brand/arzen-logo.png` } };
  const ld = [{ '@context': 'https://schema.org', '@type': 'BlogPosting', headline: L(a.title, lang), description: L(a.excerpt, lang) || undefined, datePublished: a.publishedAt, inLanguage: lang === 'en' ? 'fr' : lang, mainEntityOfPage: url, image: `${base}/brand/hero-s1.jpg`, author: org, publisher: org },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [[d.home, '/'], [blog, '/blog'], [L(a.title, lang), `/blog/${slug}`]].map(([name, at], i) => ({ '@type': 'ListItem', position: i + 1, name, item: base + withLang(at, lang) })) }];
  return (
    <article className="container page" style={{ maxWidth: 820 }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />
      <nav aria-label="breadcrumb" className="muted" style={{ fontSize: 14, marginBottom: 12 }}><Link href="/">{d.home}</Link> / <Link href="/blog">{blog}</Link></nav>
      <h1>{L(a.title, lang)}</h1>
      {/* body is sanitized on save by the CMS service */}
      <div className="prose" dangerouslySetInnerHTML={{ __html: localLinks(L(a.body, lang), lang) }} />
      {a.related?.length > 0 && <section className="section"><h2>{lang === 'ar' ? 'عطور مذكورة' : (lang === 'en' ? 'Perfumes mentioned' : 'Parfums cités')}</h2><div className="grid">{a.related.map((p: any, i: number) => <ProductCard key={p.id} p={p} lang={lang} i={i} />)}</div></section>}
    </article>
  );
}
