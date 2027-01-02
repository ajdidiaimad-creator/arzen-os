import { localLinks } from '@/lib/seo';
import Link from '@/components/LLink';
import { t, type Lang } from '@/lib/i18n';
import { FlashCard } from './FlashCard';
import { ProductCard } from './ProductCard';
import { Bottle } from './Bottle';
import { IArrow } from './Icons';

/** The owner types an e-mail or «Instagram: @name» as plain text; visitors get a link. Text already inside a link or tag is left alone. */
export function linkContacts(html: string): string {
  if (/<a\s/i.test(html)) return html;
  return html.replace(/(<[^>]*>)|([\w.+-]+@[\w-]+\.[\w.-]*\w)|\b(Instagram|TikTok)(\s*:\s*)@([\w.]*\w)/g, (m, tag, mail, net, sep, name) => (tag ? tag
    : mail ? `<a href="mailto:${mail}" dir="ltr">${mail}</a>`
      : `${net}${sep}<a href="https://www.${net === 'TikTok' ? 'tiktok.com/@' : 'instagram.com/'}${name}" target="_blank" rel="noopener noreferrer" dir="ltr">@${name}</a>`));
}
const L = (v: any, lang: Lang) => (v ? v[lang] || v.ar || v.fr || '' : '');

/** Renders published CMS blocks (owner-editable home page). Text blocks were sanitized at save time. */
export function Blocks({ page, lang, flashData }: { page: any; lang: Lang; flashData: any }) {
  const d = t(lang);
  const blocks: any[] = page.blocks;
  const heroIdx = blocks.findIndex((b) => b.type === 'hero');
  const flashInHero = heroIdx >= 0 && blocks[heroIdx + 1]?.type === 'flash';
  return (
    <>
      {blocks.map((b, i) => {
        if (b.type === 'hero') return (
          <div className="container" key={i}>
            <section className="hero" style={{ gridTemplateColumns: '1fr' }}>
              {(() => {
                const own = b.mediaId && page.media?.[b.mediaId] && !page.media[b.mediaId].url.startsWith('/media/test/') ? page.media[b.mediaId] : null;
                const img = own?.url ?? page.heroFallback?.url;
                return (
                  <div className={`hero-main${img ? ' has-img' : ''}${img && !own ? ' split' : ''}`}>
                    {img && <img className="hero-img" src={img} alt={own ? (lang === 'ar' ? own.altAr ?? '' : own.altFr ?? '') : page.heroFallback?.name ?? ''} />}
                    {!img && <div className="hero-bottle"><div style={{ width: 'min(240px, 70%)' }}><Bottle tone="blue" label="ARZEN" /></div></div>}
                    <div className="hero-copy">
                      <span className="eyebrow">ARZEN WATCH</span>
                      <h1>{L(b.title, lang) || d.heroTitle}</h1>
                      <div className="divider" />
                      <p>{L(b.subtitle, lang) || d.heroSub}</p>
                      <div className="hero-ctas">
                        <Link href={b.ctaLink || '/shop'} className="btn btn-gold">{L(b.ctaLabel, lang) || d.heroCta} <IArrow rtl={lang === 'ar'} /></Link>
                        {!own && page.heroFallback && <Link href={`/p/${page.heroFallback.slug}`} className="btn btn-line">{page.heroFallback.name}</Link>}
                      </div>
                    </div>
                  </div>
                );
              })()}
            </section>
            {flashInHero && (blocks[heroIdx + 1].data ?? flashData)?.today && <div className="flash-under"><FlashCard data={blocks[heroIdx + 1].data ?? flashData} lang={lang} /></div>}
            {page.brandTiles?.length > 0 && <BrandRow tiles={page.brandTiles} lang={lang} />}
          </div>
        );
        if (b.type === 'flash') return (flashInHero && i === heroIdx + 1) || !(b.data ?? flashData)?.today ? null : <div className="container section" key={i}><FlashCard data={b.data ?? flashData} lang={lang} /></div>;
        if (b.type === 'taste_paths') return (
          <section className="container section" key={i}>
            <span className="eyebrow center">{lang === 'ar' ? 'رحلة الموديل' : (lang === 'en' ? 'Your signature' : 'Votre signature')}</span>
            <h2 className="section-title">{d.tasteQ}</h2>
            <div className="taste-grid">
              {(b.paths ?? []).map((p: any) => <Link key={p.mood} href={`/shop?mood=${p.mood}`} className={`taste ${p.mood}`}><h3>{L(p.label, lang)}</h3><span className="arrow"><IArrow rtl={lang === 'ar'} /></span></Link>)}
            </div>
          </section>
        );
        if (b.type === 'brand_products' || b.type === 'product_grid') return (
          <section className="container section" key={i}>
            <span className="eyebrow center">{b.eyebrow ? L(b.eyebrow, lang) : 'ARZEN'}</span>
            <h2 className="section-title">{L(b.title, lang)}</h2>
            {b.products?.length ? <div className="rail">{b.products.map((p: any, k: number) => <ProductCard key={p.id} p={p} lang={lang} i={k} />)}</div> : <p className="muted" style={{ textAlign: 'center' }}>{d.noResults}</p>}
          </section>
        );
        if (b.type === 'discovery_cta') return <DiscoveryBanner key={i} lang={lang} title={L(b.title, lang)} sub={L(b.text, lang)} />;
        if (b.type === 'text') return <section className="container section" key={i}><div className="panel" dangerouslySetInnerHTML={{ __html: localLinks(linkContacts(L(b.html, lang)), lang) }} /></section>;
        if (b.type === 'banner') { const m = page.media?.[b.mediaId]; return m ? <section className="container section" key={i}><Link href={b.link || '/'} style={{ display: 'block' }}><img src={m.url} alt={L(b.alt, lang)} style={{ width: '100%', borderRadius: 'var(--radius)' }} loading="lazy" /></Link></section> : null; }
        if (b.type === 'faq') return (
          <section className="container section" key={i}><h2 className="section-title">{lang === 'ar' ? 'أسئلة شائعة' : (lang === 'en' ? 'Frequently asked questions' : 'Questions fréquentes')}</h2>
            {(b.items ?? []).map((q: any, k: number) => <details key={k} className="panel" style={{ marginBottom: 8 }}><summary><b>{L(q.q, lang)}</b></summary><p>{L(q.a, lang)}</p></details>)}
          </section>
        );
        if (b.type === 'trust') return (
          <section className="container section" key={i}><div className="row" style={{ justifyContent: 'center', gap: 24 }}>{(b.items ?? []).map((x: any, k: number) => <span key={k} className="pill pill-gold">{L(x.label, lang)}</span>)}</div></section>
        );
        if (b.type === 'stories') return (b.items ?? []).length ? (
          <section className="container section" key={i}><h2 className="section-title">{lang === 'ar' ? 'قصص ARZEN' : (lang === 'en' ? 'ARZEN stories' : 'Stories ARZEN')}</h2>
            <div className="row" style={{ overflowX: 'auto', flexWrap: 'nowrap', gap: 12 }}>
              {b.items.map((s: any) => {
                const href = s.product_slug ? `/p/${s.product_slug}` : s.cta_url || '/blog';
                const img = s.storage_key && !String(s.storage_key).startsWith('public/test/') ? '/media/' + String(s.storage_key).replace(/^public\//, '') : null;
                return <Link key={s.id} href={href} className="panel" style={{ minWidth: 150, textAlign: 'center' }}>{img && <img src={img} alt="" loading="lazy" style={{ width: '100%', aspectRatio: '9/16', objectFit: 'cover', borderRadius: 10 }} />}<b>{lang === 'ar' ? s.title_ar : s.title_fr || s.title_ar}</b></Link>;
              })}
            </div>
          </section>
        ) : null;
        return null;
      })}
    </>
  );
}

export function DiscoveryBanner({ lang, title, sub }: { lang: Lang; title?: string; sub?: string }) {
  const d = t(lang);
  return (
    <section className="container section">
      <div className="try-banner">
        <div className="box-art" aria-hidden="true">{Array.from({ length: 7 }).map((_, k) => <span key={k} />)}</div>
        <div className="copy">
          <h2>{title || d.tryTitle}</h2>
          {sub && <p className="muted">{sub}</p>}
          <Link href="/discovery" className="btn btn-gold btn-sm">{d.tryCta} <IArrow rtl={lang === 'ar'} /></Link>
        </div>
      </div>
    </section>
  );
}

/** Six house brands as elegant tiles (real product photo of each brand, if any). */
export function BrandRow({ tiles, lang }: { tiles: { slug: string; nameAr: string; nameLatin: string; img: string | null; count: number }[]; lang: Lang }) {
  return (
    <section className="container section brand-row-wrap">
      <span className="eyebrow center">{lang === 'ar' ? 'دور الموديلات' : (lang === 'en' ? 'Our houses' : 'Nos maisons')}</span>
      <h2 className="section-title">{lang === 'ar' ? 'علاماتنا' : (lang === 'en' ? 'Our brands' : 'Nos marques')}</h2>
      <div className="brand-row">
        {tiles.map((b) => (
          <Link key={b.slug} href={`/brand/${b.slug}`} className="brand-tile">
            <span className="brand-tile-img">{b.img ? <img src={b.img} alt="" loading="lazy" /> : <span className="brand-tile-mono latin">{b.nameLatin.slice(0, 1)}</span>}</span>
            <span className="brand-tile-name latin">{b.nameLatin}</span>
            <span className="brand-tile-ar">{lang === 'ar' ? b.nameAr : ''}{b.count ? ` · ${b.count} ${lang === 'ar' ? 'موديل' : (lang === 'en' ? 'perfumes' : 'parfums')}` : ''}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
