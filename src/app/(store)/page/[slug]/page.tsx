import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getSql } from '@/server/core/db';
import { renderPage } from '@/server/cms/service';
import { lang as getLang } from '@/server/http/context';
import { Blocks } from '@/components/Blocks';

const L = (v: any, lang: 'ar' | 'fr') => (v ? v[lang] || v.ar : '');
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const lang = await getLang();
  const p = await renderPage(getSql(), slug, { lang });
  if (!p?.published) return { robots: { index: false } };
  return { title: L(p.seo?.title, lang) || L(p.title, lang) || slug, description: L(p.seo?.description, lang) || undefined, alternates: { canonical: `/page/${slug}` } };
}
export default async function CmsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{1,80}$/.test(slug) || slug === 'home') notFound();
  const lang = await getLang();
  const p = await renderPage(getSql(), slug, { lang });
  if (!p?.published) notFound();
  return (
    <div className="page">
      {p.title && <div className="container"><h1>{L(p.title, lang)}</h1></div>}
      <Blocks page={p} lang={lang} flashData={null} />
    </div>
  );
}
