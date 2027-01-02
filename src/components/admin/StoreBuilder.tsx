'use client';
/**
 * ADR-130: the store's editor. The real store stands beside the fields: a press on any part of it opens that part's words,
 * pictures and place. Every change goes to an unpublished draft by itself; visitors see it only after «نشر».
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { COPY, FOOT_LINKS, MENU_ITEMS, PICS, okHref, type Words } from '@/lib/site-copy';
import type { Lang } from '@/lib/i18n';
import type { HomeLayout } from '@/server/cms/storefront';
import { useStaffApi } from './Act';
import { AIcon } from './Icons';
import '@/app/store-editor.css';

type Sec = { key: string; label: string; hint: string; icon: string; manage: string | null };
type Media = { url: string; alt: string };
type State = { live: HomeLayout; draft: HomeLayout | null; liveAt: string | null; draftVersion: number | null; base: HomeLayout; older: { version: number; at: string; by: string }[] };
type Change = (f: (l: HomeLayout) => HomeLayout) => void;
const LANGS: [Lang, string][] = [['fr', 'الفرنسية'], ['ar', 'العربية'], ['en', 'الإنجليزية']];
const SUF = { ar: 'Ar', fr: 'Fr', en: 'En' } as const;
const FRAME: [string, string, string][] = [['announce', 'شريط الإعلان', 'الشريط الفوق ديال الموقع'], ['menu', 'القائمة الفوقانية', 'السميات، الترتيب، وروابط ديالك'], ['footer', 'أسفل الموقع', 'الجملة والروابط اللي لتحت']];
const MORE: [string, string][] = [['/admin/tombola', 'الطومبولا: ثلاثة ديال الهدايا فالسلة'], ['/admin/site?tab=theme', 'الألوان والخطوط والشعار'], ['/admin/site?tab=store', 'واتساب والهاتف والحسابات'], ['/admin/site', 'الصفحات والمقالات'], ['/admin/gift', 'قسم الهدية']];
const EMPTY: Record<string, string> = {
  winter: 'خاص 3 منتجات فالستوك عندهم صورة شفافة.', notes: 'كتب النوتات ديال المنتجات فالكتالوج.', genders: 'حدد فالكتالوج واش المنتج رجالي، نسائي ولا للجنسين.',
  day: 'خاص منتج منشور، بالثمن والصورة.', reviews: 'كيبان ملي يكتب شي زبون تقييم.', decants: 'حط الثمن ديال تقسيمة وحدة على الأقل.', loyalty: 'شعّل القسم من صفحة قسم الهدية.',
};
const setCookie = (on: boolean) => { document.cookie = `arzen_home_draft=${on ? 1 : ''}; path=/; max-age=${on ? 3600 : 0}; samesite=lax`; };

export function StoreBuilder({ state, sections, canPublish, published, media, bottles, csrf }: { bottles: { slug: string; name: string }[]; state: State; sections: Sec[]; canPublish: boolean; published: number; media: Media[]; csrf: string | null }) {
  const api = useStaffApi();
  const router = useRouter();
  const [L, setL] = useState<HomeLayout>(state.draft ?? state.live);
  const [draft, setDraft] = useState(!!state.draftVersion);
  const [save, setSave] = useState<'ok' | 'wait' | 'bad'>('ok');
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<'publish' | 'discard' | number | null>(null);
  const [msg, setMsg] = useState<{ t: string; ok?: boolean } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [lang, setLang] = useState<Lang>('fr');
  const [phone, setPhone] = useState(true);
  const [side, setSide] = useState<'edit' | 'view'>('edit'); // on a phone one of the two fills the screen
  const [src, setSrc] = useState<string | null>(null);
  const [gone, setGone] = useState<string[]>([]); // shown by the owner, but the store has nothing to put in them yet
  const [lib, setLib] = useState(media);
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef(L), timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined), chain = useRef<Promise<boolean>>(Promise.resolve(true)), seq = useRef(0), openRef = useRef(open), keep = useRef<number | null>(null);
  openRef.current = open;

  // the draft cookie lets the store's header and footer read the draft too; it goes away with the editor
  useEffect(() => { setCookie(true); return () => setCookie(false); }, []);
  useEffect(() => { setSrc(`${lang === 'fr' ? '/' : `/${lang}`}?draft=1&edit=1`); }, [lang]);
  const show = useCallback((part: string, jump = false) => frame.current?.contentWindow?.postMessage({ arzen: 'show', part, jump }, location.origin), []);
  useEffect(() => {
    const heard = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow || e.data?.arzen !== 'edit') return;
      if (e.data.part) { setOpen(String(e.data.part)); setSide('edit'); }
      if (e.data.ready) { setGone(Array.isArray(e.data.gone) ? e.data.gone.map(String) : []); if (keep.current != null) frame.current?.contentWindow?.scrollTo({ top: keep.current, behavior: 'instant' }); else if (openRef.current) show(openRef.current, true); keep.current = null; }
    };
    window.addEventListener('message', heard);
    return () => window.removeEventListener('message', heard);
  }, [show]);
  const refresh = () => { const w = frame.current?.contentWindow; if (!w) return; try { keep.current = w.scrollY; w.location.reload(); } catch { /* still loading */ } };

  const push = useCallback((): Promise<boolean> => {
    clearTimeout(timer.current); timer.current = undefined;
    const n = ++seq.current;
    // one save after the other, so an older one can never land last
    chain.current = chain.current.then(async () => {
      if (n !== seq.current) return true;
      try { await api('POST', 'admin/config/draft', { key: 'storefront_home', data: latest.current, reason: 'تعديل المتجر من المحرر' }); }
      catch (e: any) { setSave('bad'); setMsg({ t: e?.message ?? 'ما تسجلش. شوف الأنترنيت وعاود.' }); return false; }
      if (n === seq.current && !timer.current) { setSave('ok'); setDraft(true); refresh(); }
      return true;
    });
    return chain.current;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const change: Change = (f) => {
    const next = f(structuredClone(latest.current)); latest.current = next; setL(next); setSave('wait'); setMsg(null); setAsk(null);
    clearTimeout(timer.current); timer.current = setTimeout(push, 700);
  };
  // leaving with an unsaved word: the browser asks
  useEffect(() => { const h = (e: BeforeUnloadEvent) => { if (save !== 'ok') e.preventDefault(); }; window.addEventListener('beforeunload', h); return () => window.removeEventListener('beforeunload', h); }, [save]);
  // …and going to another back-office page saves what is still waiting
  useEffect(() => () => { if (timer.current) void push(); }, [push]);

  async function act(what: 'publish' | 'discard' | number) {
    if (ask !== what) { setAsk(what); return; }
    setBusy(true); setMsg(null);
    try {
      if (what === 'publish') {
        if (save !== 'ok' && !(await push())) { setBusy(false); return; }
        await api('POST', 'admin/config/publish', { key: 'storefront_home', reason: 'نشر من محرر المتجر' });
        setMsg({ t: 'تنشر. الزبناء كيشوفو التغييرات دابا.', ok: true });
      } else {
        clearTimeout(timer.current); timer.current = undefined; seq.current++; await chain.current;
        if (what === 'discard') await api('POST', 'admin/config/discard', { key: 'storefront_home' });
        else await api('POST', 'admin/config/rollback', { key: 'storefront_home', version: what, reason: 'رجوع من محرر المتجر' });
        setMsg({ t: what === 'discard' ? 'رجعنا للي كاين فالموقع.' : 'رجعات النسخة القديمة للموقع.', ok: true });
      }
      // the page is read again, and the fields follow what the server has now
      setSave('ok'); setDraft(false); reload.current = true; router.refresh(); refresh();
    } catch (e: any) { setMsg({ t: e?.message ?? 'ما خدمتش. عاود جرب.' }); }
    setBusy(false); setAsk(null);
  }
  const reload = useRef(false);
  const fromServer = JSON.stringify(state.draft ?? state.live);
  useEffect(() => { if (reload.current && !timer.current) { reload.current = false; const v = JSON.parse(fromServer); latest.current = v; setL(v); } }, [state, fromServer]);

  const move = (i: number, d: number) => change((l) => { const j = i + d; if (j < 0 || j >= l.sections.length) return l; [l.sections[i], l.sections[j]] = [l.sections[j], l.sections[i]]; return l; });
  const go = (k: string | null) => { setOpen(k); if (k) show(k); };
  const sec = sections.find((s) => s.key === open), fr = FRAME.find(([k]) => k === open);
  const at = L.sections.findIndex((s) => s.key === open);
  const added = (u: string) => setLib((m) => [{ url: u, alt: '' }, ...m]);
  const tabs = <div className="se-langs" role="radiogroup" aria-label="لغة الكلام والمعاينة">{LANGS.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={lang === k} onClick={() => { setLang(k); }}>{l}</button>)}</div>;
  const fields = (k: string) => COPY.filter((c) => c.sec === k).map((c) => {
    const p = { className: 'input', dir: lang === 'ar' ? 'rtl' : 'ltr', maxLength: c.max, value: L.copy[c.key]?.[lang] ?? '', placeholder: c.d[lang === 'ar' ? 0 : lang === 'fr' ? 1 : 2], onChange: (e: { target: { value: string } }) => { const v = e.target.value; change((l) => { (l.copy[c.key] ??= { ar: '', fr: '', en: '' })[lang] = v; return l; }); } } as const;
    return <label key={c.key} className="se-f"><span>{c.label}</span>{c.area ? <textarea rows={4} {...p} /> : <input {...p} />}</label>;
  });

  return (
    <div className={`se is-${side}`}>
      <header className="se-bar">
        <div className="se-title"><h1>المتجر الإلكتروني</h1><small>{published} منتج ظاهر{state.liveAt ? ` · آخر نشر ${state.liveAt}` : ''}</small></div>
        <p className={`se-state ${save}`} role="status">{save === 'wait' ? 'كنسجلو…' : save === 'bad' ? 'ما تسجلش' : draft ? 'مسودة مسجلة، مازال ما تنشراتش' : 'الموقع فيه آخر نسخة'}</p>
        {draft && <button type="button" className={`btn btn-sm ${ask === 'discard' ? 'btn-danger' : 'btn-ghost'}`} disabled={busy} onClick={() => act('discard')}>{ask === 'discard' ? 'متأكد؟ حيد المسودة' : 'حيد التغييرات'}</button>}
        {canPublish && <button type="button" className="btn btn-gold" disabled={busy || (!draft && save === 'ok')} onClick={() => act('publish')}>{ask === 'publish' ? 'متأكد؟ انشر دابا' : 'نشر فالموقع'}</button>}
        {msg && <p className={`se-msg${msg.ok ? ' ok' : ''}`} role={msg.ok ? 'status' : 'alert'}>{msg.t}</p>}
      </header>
      <div className="se-sw" role="radiogroup" aria-label="العرض"><button type="button" role="radio" aria-checked={side === 'edit'} onClick={() => setSide('edit')}>التعديل</button><button type="button" role="radio" aria-checked={side === 'view'} onClick={() => setSide('view')}>شوف الموقع</button></div>

      <div className="se-two">
        <section className="se-panel" aria-label="التعديل">
          {!open && <>
            <p className="se-hint">ضغط على أي بلاصة فالموقع باش تبدلها، ولا اختارها من هنا.</p>
            <h2>الإطار ديال الموقع</h2>
            <ul className="se-list">{FRAME.map(([k, l, h]) => <li key={k}><button type="button" className="se-open" onClick={() => go(k)}><b>{l}</b><small>{h}</small></button></li>)}</ul>
            <h2>الصفحة الرئيسية</h2>
            <ol className="se-list">
              {L.sections.map((s, i) => { const m = sections.find((x) => x.key === s.key)!; return (
                <li key={s.key} className={s.on ? '' : 'off'}>
                  <span className="se-ic"><AIcon name={m.icon} size={20} /></span>
                  <button type="button" className="se-open" onClick={() => go(s.key)}><b>{m.label}</b><small>{s.on ? m.hint : 'مخبي'}</small></button>
                  <button type="button" className="se-ar" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`طلّع ${m.label}`}>↑</button>
                  <button type="button" className="se-ar" onClick={() => move(i, 1)} disabled={i === L.sections.length - 1} aria-label={`هبّط ${m.label}`}>↓</button>
                  <Switch on={s.on} label={m.label} set={(v) => change((l) => { l.sections[i].on = v; return l; })} />
                </li>); })}
            </ol>
            <h2>حوايج أخرى فالموقع</h2>
            <ul className="se-more">{MORE.map(([h, l]) => <li key={h}><Link href={h}>{l}<span aria-hidden="true">←</span></Link></li>)}</ul>
            <details className="se-old"><summary>النسخ القديمة</summary><ul>{state.older.map((v) => <li key={v.version}><span>{v.at}{v.by ? ` · ${v.by}` : ''}</span>{canPublish && <button type="button" className={`btn btn-sm ${ask === v.version ? 'btn-danger' : 'btn-outline'}`} disabled={busy} onClick={() => act(v.version)}>{ask === v.version ? 'متأكد؟ كتنشر دابا' : 'رجّعها'}</button>}</li>)}<li><span>الشكل الأصلي ديال المتجر</span><button type="button" className="btn btn-sm btn-outline" disabled={busy} onClick={() => change(() => structuredClone(state.base))}>حطو فالمسودة</button></li></ul></details>
          </>}

          {open && <>
            <div className="se-back"><button type="button" onClick={() => go(null)}>→ كل الأقسام</button>{sec && at >= 0 && <Switch on={L.sections[at].on} label={sec.label} set={(v) => change((l) => { l.sections[at].on = v; return l; })} />}</div>
            <h2 className="se-h">{sec?.label ?? fr?.[1]}</h2>
            <p className="se-hint">{sec?.hint ?? fr?.[2]}</p>
            {sec && L.sections[at]?.on && gone.includes(sec.key) && <p className="se-msg">هاد القسم ما كيبانش دابا فالموقع، حيت مازال ما كاينش اللي يتعرض فيه. {EMPTY[sec.key] ?? ''}</p>}
            {sec?.manage && sec.manage !== 'edit' && <Link href={sec.manage} className="btn btn-outline btn-sm">{sec.key === 'loyalty' ? 'بدّل الكلام والمكافآت' : 'المنتجات والبيانات ديال هاد القسم'}</Link>}

            {open === 'announce' && <>
              <Switch on={L.announcement.on} label="شريط الإعلان" set={(v) => change((l) => { l.announcement.on = v; return l; })} />
              {tabs}<label className="se-f"><span>النص</span><textarea className="input" rows={2} dir={lang === 'ar' ? 'rtl' : 'ltr'} maxLength={160} value={L.announcement[lang]} placeholder="خليه خاوي: التوصيل والدفع عند الاستلام كيتكتبو بوحدهم" onChange={(e) => { const v = e.target.value; change((l) => { l.announcement[lang] = v; return l; }); }} /></label>
            </>}
            {open === 'menu' && <>{tabs}<MenuEditor L={L} change={change} lang={lang} /></>}
            {(COPY.some((c) => c.sec === open) || open === 'moods') && <>{tabs}<p className="se-hint">خلي الخانة خاوية باش يبقى الكلام المكتوب فيها بالرمادي.</p>{fields(open)}</>}
            {open === 'footer' && <><h3>الروابط اللي كيبانو</h3><ul className="se-list">{FOOT_LINKS.map(([k, l]) => <li key={k}><span className="se-open"><b>{l}</b></span><Switch on={!L.footHide.includes(k)} label={l} set={(v) => change((x) => { x.footHide = v ? x.footHide.filter((y) => y !== k) : [...x.footHide, k]; return x; })} /></li>)}</ul><Link href="/admin/site?tab=store" className="btn btn-outline btn-sm">واتساب، الهاتف، والحسابات</Link></>}
            {PICS.filter((p) => p.sec === open).map((p) => <PicField key={p.key} label={p.label} size={p.size} value={L.pics[p.key]} def={p.d} media={lib} csrf={csrf} added={added} set={(u) => change((l) => { if (u) l.pics[p.key] = u; else delete l.pics[p.key]; return l; })} />)}
            {open === 'hero' && <HeroEditor L={L} change={change} media={lib} csrf={csrf} lang={lang} added={added} />}
            {open === 'winter' && <WinterEditor L={L} change={change} bottles={bottles} />}
            {open === 'moods' && <MoodEditor L={L} change={change} lang={lang} />}
          </>}
        </section>

        <section className="se-view" aria-label="المعاينة">
          <div className="se-view-h">
            <div className="se-langs" role="radiogroup" aria-label="حجم المعاينة"><button type="button" role="radio" aria-checked={phone} onClick={() => setPhone(true)}>تلفون</button><button type="button" role="radio" aria-checked={!phone} onClick={() => setPhone(false)}>كمبيوتر</button></div>
            {tabs}
            <a href="/" target="_blank" rel="noopener" className="btn btn-ghost btn-sm">افتح الموقع ↗</a>
          </div>
          <Stage phone={phone}>{src && <iframe key={src} ref={frame} src={src} title="المتجر" />}</Stage>
        </section>
      </div>
    </div>
  );
}

/** The store at its real width, scaled down to the room there is. */
function Stage({ phone, children }: { phone: boolean; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [s, setS] = useState({ w: 0, h: 0 });
  useEffect(() => { const el = box.current; if (!el) return; const o = new ResizeObserver(() => setS({ w: el.clientWidth, h: el.clientHeight })); o.observe(el); return () => o.disconnect(); }, []);
  const w = phone ? 390 : 1366, k = s.w ? Math.min(1, s.w / w) : 1;
  return <div ref={box} className={`se-stage${phone ? ' phone' : ''}`}><div className="se-dev" style={{ width: w, height: s.h / k || 700, transform: `scale(${k})`, marginInline: `0 ${-(w - w * k)}px` }}>{children}</div></div>;
}

function Switch({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className={`cg-sw${on ? ' on' : ''}`} onClick={() => set(!on)}><span className="cg-knob" /><span className="cg-swl">{on ? 'ظاهر' : 'مخبي'}</span></button>;
}

/** Header entries: order, name, shown, and the owner's own links. */
function MenuEditor({ L, change, lang }: { L: HomeLayout; change: Change; lang: Lang }) {
  const own = L.menu.filter((m) => m.href !== undefined).length;
  const move = (i: number, d: number) => change((l) => { const j = i + d; if (j >= 0 && j < l.menu.length) [l.menu[i], l.menu[j]] = [l.menu[j], l.menu[i]]; return l; });
  return <>
    <ol className="se-menu">
      {L.menu.map((m, i) => { const d = MENU_ITEMS.find((x) => x.key === m.key), name = d?.d[lang === 'ar' ? 0 : lang === 'fr' ? 1 : 2] ?? ''; return (
        <li key={m.key}>
          <div className="se-menu-r">
            <input className="input" dir={lang === 'ar' ? 'rtl' : 'ltr'} maxLength={30} aria-label="السمية" value={m.label[lang]} placeholder={name || 'السمية'} onChange={(e) => { const v = e.target.value; change((l) => { l.menu[i].label[lang] = v; return l; }); }} />
            <button type="button" className="se-ar" onClick={() => move(i, -1)} disabled={i === 0} aria-label="قبل">↑</button>
            <button type="button" className="se-ar" onClick={() => move(i, 1)} disabled={i === L.menu.length - 1} aria-label="من بعد">↓</button>
            <Switch on={m.on} label={name || m.label[lang] || 'رابط'} set={(v) => change((l) => { l.menu[i].on = v; return l; })} />
          </div>
          {d?.hint && <small>{d.hint}</small>}
          {m.href !== undefined && <OwnLink href={m.href} named={!!(m.label.ar || m.label.fr || m.label.en)} set={(v) => change((l) => { l.menu[i].href = v; return l; })} remove={() => change((l) => { l.menu.splice(i, 1); return l; })} />}
        </li>); })}
    </ol>
    {own < 5 && <button type="button" className="btn btn-outline btn-sm" onClick={() => change((l) => { l.menu.push({ key: `x${Date.now().toString(36)}`, on: true, label: { ar: '', fr: '', en: '' } satisfies Words, href: '' }); return l; })}>+ زيد رابط</button>}
  </>;
}
function OwnLink({ href, named, set, remove }: { href: string; named: boolean; set: (v: string) => void; remove: () => void }) {
  const [v, setV] = useState(href);
  return <div className="se-own"><input className="input" dir="ltr" value={v} placeholder="/brand/ibraq" aria-label="الرابط" onChange={(e) => { setV(e.target.value); set(okHref(e.target.value.trim()) ? e.target.value.trim() : ''); }} /><button type="button" className="btn btn-ghost btn-sm" onClick={remove}>حيدو</button>
    <small>{v && !okHref(v.trim()) ? 'الرابط خاصو يبدا بـ / ولا https://' : !v || !named ? 'كيبان ملي تعمّر السمية والرابط' : 'واجد'}</small></div>;
}

/** Choose a picture from the library, or send a new one from the device. */
function PicPick({ media, csrf, added, pick }: { media: Media[]; csrf: string | null; added: (u: string) => void; pick: (u: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function send(file: File | undefined) {
    if (!file) return;
    setBusy(true); setErr(null);
    try {
      const f = new FormData(); f.set('file', file); f.set('altAr', file.name.replace(/\.\w+$/, '').slice(0, 100) || 'صورة'); f.set('altFr', 'ARZEN');
      const r = await fetch('/api/upload', { method: 'POST', body: f, headers: { 'x-csrf': csrf ?? '' }, credentials: 'same-origin' }).then((x) => x.json());
      if (!r.ok) throw new Error(r.error?.message);
      if (!String(r.data.mime).startsWith('image/')) throw new Error('خاص تكون صورة');
      added(r.data.url); pick(r.data.url);
    } catch (e: any) { setErr(e?.message || 'ما تطلعاتش الصورة. عاود جرب.'); }
    setBusy(false);
  }
  return <div className="se-pick">
    <label className="btn btn-outline btn-sm">{busy ? 'كتطلع…' : 'صورة جديدة من الجهاز'}<input type="file" className="sr" accept="image/jpeg,image/png,image/webp,image/avif" disabled={busy} onChange={(e) => { void send(e.target.files?.[0]); e.target.value = ''; }} /></label>
    {err && <p className="se-msg" role="alert">{err}</p>}
    <div className="se-pick-g">{media.map((m) => <button type="button" key={m.url} onClick={() => pick(m.url)} aria-label={m.alt || 'صورة'}><img src={m.url} alt="" loading="lazy" /></button>)}</div>
  </div>;
}
function PicField({ label, size, value, def, media, csrf, added, set }: { label: string; size: string; value?: string; def: string; media: Media[]; csrf: string | null; added: (u: string) => void; set: (u: string | null) => void }) {
  const [on, setOn] = useState(false);
  return <div className="se-pic"><img src={value ?? def} alt="" /><div><b>{label}</b><small>{size}</small><div className="row"><button type="button" className="btn btn-outline btn-sm" aria-expanded={on} onClick={() => setOn(!on)}>بدّل الصورة</button>{value && <button type="button" className="btn btn-ghost btn-sm" onClick={() => set(null)}>رجّع الأصلية</button>}</div></div>
    {on && <PicPick media={media} csrf={csrf} added={added} pick={(u) => { set(u); setOn(false); }} />}</div>;
}

const DEF_HERO = { kickAr: 'دار المنتجات الخليجية · المغرب', kickFr: 'Maison de modèles du Golfe · Maroc', kickEn: 'House of Gulf watches · Morocco', titleAr: 'منتجك\nبصمتك', titleFr: 'Votre modèle,\nvotre empreinte', titleEn: 'Your watch,\nyour signature', ctaAr: 'اكتشف المجموعة', ctaFr: 'Découvrir la collection', ctaEn: 'Discover the collection', linkAr: 'لقى منتجك ف60 ثانية', linkFr: 'Votre modèle en 60 s', linkEn: 'Your watch in 60 s' };

const PALACE = [1, 2, 3, 4, 5].map((n) => `/brand/hero-s${n}.jpg`);
const LOOKS: [HomeLayout['hero']['look'], string, string, string][] = [
  ['film', 'فيلم قصير', 'لقطات قريبة: ذهب، زجاج، ضوء… ثم أنت', '/hero-motion/jamaican-tobacco.webp'],
  ['spray', 'الرشّة', 'رذاذ ناعم كيجيب منتج جديد مع كل رشة', '/hero-motion/emerald-soul-diamond.webp'],
  ['worlds', 'عوالم كتبدل', 'الزجاجات كيتبعو واللون كيتبدل', '/hero-motion/spanish-tobacco.webp'],
  ['palace', 'القصر الجديدة', 'القصر بـ3 منتجات، خط رقيق وضو كيتحرك', '/brand/hero-s3.jpg'],
  ['classic', 'الكلاسيكية', 'صور القصر والشعار الكبير (القديمة)', '/brand/hero-s1.jpg'],
];
const SPRAYS: [HomeLayout['hero']['spray'], string, string, string][] = [
  ['ibraq', 'إبراق المتوفرة', 'كل منتجات إبراق اللي فالستوك دابا، كتزاد وكتحيد بوحدها', '/hero-motion/pink-diamond-sakura-m.webp'],
  ['tobacco', 'كهرمان التبغ', 'إبراق: Jamaican، Mexican، Cuban Tobacco', '/hero-motion/jamaican-tobacco-m.webp'],
  ['jewels', 'جواهر', 'إبراق: Emerald، Sapphire، Balas Rose، Purple Heart', '/hero-motion/emerald-soul-diamond-m.webp'],
  ['night', 'ليل البحر', 'إبراق: Spanish، Brazilian، Black Diamond Incense', '/hero-motion/spanish-tobacco-m.webp'],
];
const FXS: [HomeLayout['hero']['fx'], string, string][] = [
  ['spray', 'الرشّة', 'رذاذ ناعم كيدور بالقرعة'],
  ['notes', 'المكونات', 'مكونات المنتج كيطيرو ويدورو بالقرعة (غير المنتجات اللي عندها صورة نوتات رسمية)'],
  ['both', 'بجوج', 'الرشّة، ومن بعدها المكونات'],
];
const GROUNDS: [HomeLayout['hero']['ground'], string, string, string][] = [
  ['air', 'مكونات المنتج', 'خلفية زمردية، ومكونات كل منتج كيطلعو بشوية ورا القرعة ديالو', '/hero-notes-air/rose.webp'],
  ['photo', 'صور الحملة', 'كل قرعة فالصورة ديالها (اللي كانت قبل)', '/hero-motion/emerald-soul-diamond-m.webp'],
];
/** Hero: the changing pictures (order, add from the library or upload, remove) and the words, in Arabic and French. */
function HeroEditor({ L, change, media, csrf, lang, added }: { L: HomeLayout; change: Change; media: Media[]; csrf: string | null; lang: Lang; added: (u: string) => void }) {
  const still = L.hero.look === 'classic' || L.hero.look === 'palace';
  const [pick, setPick] = useState(false);
  const sl = L.hero.slides;
  const mv = (i: number, d: number) => change((l) => { const j = i + d; if (j < 0 || j >= l.hero.slides.length) return l; [l.hero.slides[i], l.hero.slides[j]] = [l.hero.slides[j], l.hero.slides[i]]; return l; });
  const f = (name: 'kick' | 'title' | 'cta' | 'link', label: string, area = false) => {
    const k = `${name}${SUF[lang]}` as keyof typeof DEF_HERO;
    const p = { className: 'input', dir: lang === 'ar' ? 'rtl' : 'ltr', value: L.hero[k], placeholder: DEF_HERO[k], onChange: (e: { target: { value: string } }) => { const v = e.target.value; change((l) => { l.hero[k] = v; return l; }); } } as const;
    return <label className="se-f"><span>{label}</span>{area ? <textarea rows={2} {...p} /> : <input {...p} />}</label>;
  };
  return (
    <div className="sb-ed">
      <h3>شكل الواجهة <small>اختار وحدة، شوفها فالمعاينة، ومن بعد انشر</small></h3>
      <div className="sb-looks" role="radiogroup" aria-label="شكل الواجهة">
        {LOOKS.map(([k, label, hint, img]) => (
          <button type="button" key={k} role="radio" aria-checked={L.hero.look === k} className={`sb-look${L.hero.look === k ? ' on' : ''}`} onClick={() => change((l) => { l.hero.look = k; return l; })}>
            <img src={img} alt="" loading="lazy" /><b>{label}</b><small>{hint}</small>
          </button>
        ))}
      </div>
      {L.hero.look === 'spray' && <>
        <h3>شنو كيدور بالقرعة</h3>
        <div className="sb-looks" role="radiogroup" aria-label="شنو كيدور بالقرعة">
          {FXS.map(([k, label, hint]) => (
            <button type="button" key={k} role="radio" aria-checked={L.hero.fx === k} className={`sb-look${L.hero.fx === k ? ' on' : ''}`} onClick={() => change((l) => { l.hero.fx = k; return l; })}>
              <b>{label}</b><small>{hint}</small>
            </button>
          ))}
        </div>
        {L.hero.fx === 'spray' && <>
          <h3>الخلفية ورا القرعة</h3>
          <div className="sb-looks" role="radiogroup" aria-label="الخلفية ورا القرعة">
            {GROUNDS.map(([k, label, hint, img]) => (
              <button type="button" key={k} role="radio" aria-checked={L.hero.ground === k} className={`sb-look${L.hero.ground === k ? ' on' : ''}`} onClick={() => change((l) => { l.hero.ground = k; return l; })}>
                <img src={img} alt="" loading="lazy" style={k === 'air' ? { objectFit: 'contain', background: '#0e4433' } : undefined} /><b>{label}</b><small>{hint}</small>
              </button>
            ))}
          </div>
        </>}
        <h3>منتجات الرشّة <small>كل مجموعة بمنتجاتها وألوانها</small></h3>
        <div className="sb-looks" role="radiogroup" aria-label="منتجات الرشّة">
          {SPRAYS.map(([k, label, hint, img]) => (
            <button type="button" key={k} role="radio" aria-checked={L.hero.spray === k} className={`sb-look${L.hero.spray === k ? ' on' : ''}`} onClick={() => change((l) => { l.hero.spray = k; return l; })}>
              <img src={img} alt="" loading="lazy" /><b>{label}</b><small>{hint}</small>
            </button>
          ))}
        </div>
      </>}
      {still && <>
      <h3>الصور ({sl.length}) <small>كيتبدلو كل 6 ثواني، بهاد الترتيب</small></h3>
      <div className="sb-slides">
        {sl.map((u, i) => (
          <figure key={u + i} className="sb-slide">
            <img src={u} alt="" />
            <span className="sb-slide-n">{i + 1}</span>
            <div className="sb-slide-a">
              <button type="button" onClick={() => mv(i, -1)} disabled={i === 0} aria-label="قبل">→</button>
              <button type="button" onClick={() => mv(i, 1)} disabled={i === sl.length - 1} aria-label="من بعد">←</button>
              <button type="button" className="x" onClick={() => change((l) => { l.hero.slides.splice(i, 1); return l; })} disabled={sl.length <= 1} aria-label="حيد الصورة">×</button>
            </div>
          </figure>
        ))}
        {sl.length < 8 && <button type="button" className="sb-slide add" onClick={() => setPick(!pick)}>+<span>زيد صورة</span></button>}
      </div>
      {pick && <PicPick media={[...PALACE.map((url) => ({ url, alt: 'القصر' })), ...media].filter((m) => !sl.includes(m.url))} csrf={csrf} added={added} pick={(u) => { change((l) => { l.hero.slides.push(u); return l; }); setPick(false); }} />}
      <h3>الكلام</h3>
      {f('kick', 'السطر الصغير الفوق')}{f('title', 'العنوان (سطرين: Enter بيناتهم)', true)}{f('cta', 'الزر')}{f('link', 'الرابط حدا الزر')}
      </>}
    </div>
  );
}

const DEF_MOODS: Record<string, Record<Lang, [string, string]>> = {
  seduction: { ar: ['جاذبية', 'ورد، فواكه، فانيلا… حضور ما يتنساش'], fr: ['Séduction', 'Rose, fruits, vanille'], en: ['Seduction', 'Rose, fruits, vanilla'] },
  prestige: { ar: ['هيبة', 'عود، جلد، عنبر… توقيع الكبار'], fr: ['Prestige', 'Oud, cuir, ambre'], en: ['Prestige', 'Oud, leather, amber'] },
  fresh: { ar: ['انتعاش', 'حمضيات، بحر، مسك أبيض… خفة كل يوم'], fr: ['Fraîcheur', 'Agrumes, marine, musc blanc'], en: ['Freshness', 'Citrus, marine, white musk'] },
};
/** Moods: the three cards' names and lines (the watches in each still come from the declared notes). */
function MoodEditor({ L, change, lang }: { L: HomeLayout; change: Change; lang: Lang }) {
  return <>
    <h3>البطاقات الثلاثة <small>المنتجات اللي فكل وحدة كتجي من النوتات ديالهم</small></h3>
    {L.moods.map((m, i) => (['title', 'sub'] as const).map((n, j) => {
      const k = `${n}${SUF[lang]}` as const;
      return <label key={m.k + n} className="se-f"><span>{DEF_MOODS[m.k].ar[0]}: {j ? 'الوصف' : 'الاسم'}</span><input className="input" dir={lang === 'ar' ? 'rtl' : 'ltr'} maxLength={j ? 80 : 30} value={m[k]} placeholder={DEF_MOODS[m.k][lang][j]} onChange={(e) => { const v = e.target.value; change((l) => { l.moods[i][k] = v; return l; }); }} /></label>;
    }))}
  </>;
}

/** Winter (ADR-109): the seasonal look of the home sections, and which three bottles stand in the snow scene. */
function WinterEditor({ L, change, bottles }: { L: HomeLayout; change: Change; bottles: { slug: string; name: string }[] }) {
  const looks: [HomeLayout['season'], string, string, string][] = [
    ['winter', 'الجو الشتوي', 'ثلج الأطلس ورا الشخصيات، ونجمة ثلج مع النوتات', '/home-genders/unisex-winter.webp'],
    ['all', 'كل العام', 'قوس مغربي وزليج، بلا ثلج', '/home-genders/unisex-all.webp'],
  ];
  return (
    <div className="sb-ed">
      <h3>جو «النوتات» و«الفئة» <small>ملي يسالي الشتا، اختار «كل العام» وخبّي قسم شتا أرزن</small></h3>
      <div className="sb-looks" role="radiogroup" aria-label="الجو">
        {looks.map(([k, label, hint, img]) => (
          <button type="button" key={k} role="radio" aria-checked={L.season === k} className={`sb-look${L.season === k ? ' on' : ''}`} onClick={() => change((l) => { l.season = k; return l; })}>
            <img src={img} alt="" loading="lazy" /><b>{label}</b><small>{hint}</small>
          </button>
        ))}
      </div>
      <h3>منتجات مشهد الثلج <small>غير المنتجات اللي عندها صورة قنينة مقطوعة. الثمن والنوتات كيجيو من الكتالوج، والمنتج اللي سالا كيتبدل بوحدو</small></h3>
      <div className="sb-grid2">
        {[0, 1, 2].map((i) => (
          <label key={i} className="sb-f"><span>القنينة {i + 1}</span>
            <select className="input" value={L.winter[i] ?? ''} disabled={i > L.winter.length} onChange={(e) => change((l) => { const w = [...l.winter]; if (e.target.value) w[i] = e.target.value; else w.splice(i, 1); l.winter = [...new Set(w.filter(Boolean))]; return l; })}>
              <option value="">اختيار أرزن</option>
              {bottles.map((b) => <option key={b.slug} value={b.slug} disabled={L.winter.includes(b.slug) && L.winter[i] !== b.slug}>{b.name}</option>)}
            </select>
          </label>
        ))}
      </div>
    </div>
  );
}
