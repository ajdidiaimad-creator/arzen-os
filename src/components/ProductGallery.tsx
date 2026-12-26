'use client';
/** Product gallery (R05.01): every uploaded photo/video of the product, thumbnails, full-screen zoom (click / pinch-free pan with the pointer).
 * Test fixtures and products without uploads fall back to the neutral bottle illustration. */
import { useRef, useState } from 'react';
import { ProductImage, mediaUrl } from './ProductImage';
import { imgSet } from '@/lib/img';

type M = { key?: string; alt_ar?: string | null; alt_fr?: string | null; mime?: string | null; w?: number | null; h?: number | null };

export function ProductGallery({ media, name, alt: text, moods, lang }: { media: M[] | null; name: string; /** what the photos show, in the page's language */ alt?: string; moods?: string[]; lang: 'ar' | 'fr' | 'en' }) {
  const real = (media ?? []).filter((m) => m.key && !String(m.key).startsWith('public/test/'));
  const [i, setI] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [origin, setOrigin] = useState('50% 50%');
  const dlg = useRef<HTMLDialogElement>(null);
  if (!real.length) return <ProductImage media={media} name={name} alt={text} moods={moods} lang={lang} eager />;
  const cur = real[Math.min(i, real.length - 1)];
  const at = Math.min(i, real.length - 1);
  const alt = (text ?? name) + (at ? ` – ${lang === 'ar' ? 'صورة' : 'photo'} ${at + 1}` : '');
  const isVideo = String(cur.mime ?? '').startsWith('video/');
  const open = () => { setZoom(false); dlg.current?.showModal(); };
  return (
    <div className="gallery">
      {isVideo ? <video className="prod-img" src={mediaUrl(cur)!} controls playsInline preload="metadata" aria-label={alt} />
        : <button type="button" className="gallery-main" onClick={open} aria-label={lang === 'ar' ? 'تكبير الصورة' : (lang === 'en' ? 'Enlarge image' : "Agrandir l'image")}>
            <img className="prod-img" {...imgSet(mediaUrl(cur)!, '(max-width: 900px) 94vw, 560px', 1200)} fetchPriority="high" alt={alt} width={cur.w ?? 600} height={cur.h ?? 800} />
            <span className="gallery-zoom" aria-hidden>⤢</span>
          </button>}
      {real.length > 1 && <div className="gallery-thumbs" role="list">
        {real.map((m, k) => (
          <button key={k} type="button" role="listitem" className="gallery-thumb" aria-current={k === i} aria-label={`${k + 1} / ${real.length}`} onClick={() => setI(k)}>
            {String(m.mime ?? '').startsWith('video/') ? <span className="gallery-video">▶</span> : <img {...imgSet(mediaUrl(m)!, '64px', 256)} alt="" loading="lazy" width={64} height={80} />}
          </button>
        ))}
      </div>}
      <dialog ref={dlg} className="gallery-dlg" onClick={(e) => { if (e.target === dlg.current) dlg.current?.close(); }}>
        <button type="button" className="btn btn-ghost btn-sm gallery-close" onClick={() => dlg.current?.close()}>{lang === 'ar' ? 'إغلاق' : (lang === 'en' ? 'Close' : 'Fermer')}</button>
        <div className="gallery-stage" onClick={() => setZoom((z) => !z)}
          onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setOrigin(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`); }}>
          <img src={mediaUrl(cur)!} alt={alt} loading="lazy" style={{ transform: zoom ? 'scale(2.2)' : 'none', transformOrigin: origin, cursor: zoom ? 'zoom-out' : 'zoom-in' }} />
        </div>
        {real.length > 1 && <div className="row" style={{ justifyContent: 'center', gap: 8 }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setI((i - 1 + real.length) % real.length)}>‹</button>
          <span className="muted">{i + 1} / {real.length}</span>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setI((i + 1) % real.length)}>›</button>
        </div>}
      </dialog>
    </div>
  );
}
