'use client';
/**
 * The store's home page, arranged by the owner: each section as a row with its icon, a show/hide switch and up/down,
 * plus the announcement bar. Saving makes a draft; «معاينة» opens the store with the draft; «نشر» puts it live.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useStaffApi } from './Act';
import { AIcon } from './Icons';
import { LuxIcon } from './LuxIcons';
import type { HomeLayout } from '@/server/cms/storefront';
import { Upload } from './Upload';

type Sec = { key: string; label: string; hint: string; icon: string; manage: string | null };
const QUICK: [string, string, string][] = [['/admin/catalog', 'الكتالوج', 'catalog'], ['/admin/promotions', 'Flash والعروض', 'flash'], ['/admin/gift', 'قسم الهدية', 'gift'], ['/admin/site?tab=theme', 'الألوان والخطوط', 'site'], ['/admin/site', 'الصفحات والمقالات', 'setup'], ['/admin/site?tab=store', 'بيانات المتجر', 'settings']];

export function StoreBuilder({ state, sections, canPublish, published, media, bottles, csrf }: { bottles: { slug: string; name: string }[]; state: { live: HomeLayout; draft: HomeLayout | null; liveAt: string | null; draftVersion: number | null }; sections: Sec[]; canPublish: boolean; published: number; media: { url: string; alt: string }[]; csrf: string | null }) {
  const api = useStaffApi();
  const router = useRouter();
  const [L, setL] = useState<HomeLayout>(state.draft ?? state.live);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ t: string; ok?: boolean } | null>(null);
  const [openEd, setOpenEd] = useState<string | null>(null);
  const meta = (k: string) => sections.find((s) => s.key === k)!;
  const change = (f: (l: HomeLayout) => HomeLayout) => { setL((l) => f(structuredClone(l))); setDirty(true); setMsg(null); };
  const move = (i: number, d: number) => change((l) => { const j = i + d; if (j < 0 || j >= l.sections.length) return l; [l.sections[i], l.sections[j]] = [l.sections[j], l.sections[i]]; return l; });
  const hasDraft = !!state.draftVersion && !dirty;
  const visible = L.sections.filter((s) => s.on).length;

  async function save(): Promise<boolean> {
    setBusy('save');
    try { await api('POST', 'admin/config/draft', { key: 'storefront_home', data: L, reason: 'ترتيب الصفحة الرئيسية للمتجر' }); }
    catch (e: any) { setBusy(null); setMsg({ t: e?.message ?? 'ما تسجلش' }); return false; }
    setBusy(null); setDirty(false); setMsg({ t: 'تسجلات المسودة. شوف المعاينة ومن بعد انشر.', ok: true }); router.refresh(); return true;
  }
  async function preview() {
    const w = window.open('about:blank', '_blank');
    if (dirty && !(await save())) { w?.close(); return; }
    document.cookie = 'arzen_home_draft=1; path=/; max-age=900; samesite=lax';
    if (w) w.location.href = '/?draft=1';
  }
  async function publish() {
    if (dirty && !(await save())) return;
    if (!window.confirm('التغييرات غادي يشوفوها الزبناء دابا. ننشرو؟')) return;
    setBusy('pub');
    try { await api('POST', 'admin/config/publish', { key: 'storefront_home', reason: 'نشر ترتيب الصفحة الرئيسية' }); }
    catch (e: any) { setBusy(null); setMsg({ t: e?.message ?? 'ما تنشرش' }); return; }
    document.cookie = 'arzen_home_draft=; path=/; max-age=0';
    setBusy(null); setMsg({ t: 'تنشر! المتجر تبدل.', ok: true }); router.refresh();
  }

  return (
    <div className="sb">
      <section className="sb-hero">
        <span className="sb-med"><LuxIcon name="store" size={78} /></span>
        <div className="sb-hero-t">
          <h1>المتجر الإلكتروني</h1>
          <p>{published} عطر ظاهر فالمتجر · {visible} أجزاء فالصفحة الرئيسية{state.liveAt ? ` · آخر نشر ${new Date(state.liveAt).toLocaleDateString('ar-MA', { day: 'numeric', month: 'long' })}` : ''}</p>
        </div>
        <div className="sb-hero-a">
          <a href="/" target="_blank" rel="noopener" className="btn btn-gold">افتح المتجر ↗</a>
        </div>
      </section>

      <nav className="sb-quick" aria-label="التحكم فالمتجر">
        {QUICK.map(([h, l, ic]) => <Link key={h} href={h} className="sb-q"><span className="sb-q-ic"><AIcon name={ic} size={22} /></span><span>{l}</span></Link>)}
      </nav>

      <div className="sb-two">
        <section className="sb-card">
          <div className="sb-card-h"><h2>الصفحة الرئيسية</h2><small>رتّب الأجزاء وخبّي اللي ما بغيتيش</small></div>
          <ol className="sb-list">
            {L.sections.map((s, i) => {
              const m = meta(s.key);
              return (
                <li key={s.key} className={`sb-row${s.on ? '' : ' off'}`}>
                  <span className="sb-n">{i + 1}</span>
                  <span className="sb-ic"><AIcon name={m.icon} size={22} /></span>
                  <span className="sb-t"><b>{m.label}</b><small>{m.hint}</small></span>
                  <span className="sb-ctl">
                    <button type="button" className="sb-arrow" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`طلّع ${m.label}`}>↑</button>
                    <button type="button" className="sb-arrow" onClick={() => move(i, 1)} disabled={i === L.sections.length - 1} aria-label={`هبّط ${m.label}`}>↓</button>
                    {m.manage === 'edit' && <button type="button" className={`sb-edit${openEd === s.key ? ' on' : ''}`} onClick={() => setOpenEd(openEd === s.key ? null : s.key)} aria-expanded={openEd === s.key}><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 20l4-1 11-11-3-3L5 16z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg><span>المحتوى</span></button>}
                    {m.manage && m.manage !== 'edit' && <Link href={m.manage} className="sb-edit" title="بدّل المحتوى"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 20l4-1 11-11-3-3L5 16z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg><span>المحتوى</span></Link>}
                    <button type="button" role="switch" aria-checked={s.on} aria-label={`${m.label}: ${s.on ? 'ظاهر' : 'مخبي'}`} className={`cg-sw${s.on ? ' on' : ''}`} onClick={() => change((l) => { l.sections[i].on = !l.sections[i].on; return l; })}>
                      <span className="cg-knob" /><span className="cg-swl">{s.on ? 'ظاهر' : 'مخبي'}</span>
                    </button>
                  </span>
                  {openEd === s.key && s.key === 'hero' && <HeroEditor L={L} change={change} media={media} csrf={csrf} />}
                  {openEd === s.key && s.key === 'winter' && <WinterEditor L={L} change={change} bottles={bottles} />}
                  {openEd === s.key && s.key === 'moods' && <MoodEditor L={L} change={change} />}
                </li>
              );
            })}
          </ol>
        </section>

        <div className="sb-side">
          <section className="sb-card">
            <div className="sb-card-h"><h2>شريط الإعلان</h2>
              <button type="button" role="switch" aria-checked={L.announcement.on} className={`cg-sw${L.announcement.on ? ' on' : ''}`} onClick={() => change((l) => { l.announcement.on = !l.announcement.on; return l; })}><span className="cg-knob" /><span className="cg-swl">{L.announcement.on ? 'ظاهر' : 'مخبي'}</span></button>
            </div>
            <label className="sb-f"><span>بالعربية</span><input className="input" maxLength={160} value={L.announcement.ar} placeholder="خليه خاوي: «توصيل… · الدفع عند الاستلام · عطور أصلية 100%»" onChange={(e) => change((l) => { l.announcement.ar = e.target.value; return l; })} /></label>
            <label className="sb-f"><span>بالفرنسية</span><input className="input" dir="ltr" maxLength={160} value={L.announcement.fr} placeholder="Vide : texte automatique" onChange={(e) => change((l) => { l.announcement.fr = e.target.value; return l; })} /></label>
            <label className="sb-f"><span>بالإنجليزية</span><input className="input" dir="ltr" maxLength={160} value={L.announcement.en} placeholder="Empty: automatic text" onChange={(e) => change((l) => { l.announcement.en = e.target.value; return l; })} /></label>
          </section>

          <section className="sb-card sb-pub">
            <p className="sb-state">{dirty ? 'عندك تغييرات ما تسجلاتش' : hasDraft ? 'عندك مسودة ما تنشراتش' : 'المتجر فيه آخر نسخة'}</p>
            <div className="sb-btns">
              <button type="button" className="btn btn-outline" onClick={save} disabled={!dirty || !!busy}>حفظ المسودة</button>
              <button type="button" className="btn btn-outline" onClick={preview} disabled={!!busy || (!dirty && !hasDraft)}>معاينة ↗</button>
              {canPublish && <button type="button" className="btn btn-gold" onClick={publish} disabled={!!busy || (!dirty && !hasDraft)}>نشر فالمتجر</button>}
            </div>
            {msg && <p className={`cg-msg${msg.ok ? ' ok' : ''}`} role="status">{msg.t}</p>}
          </section>
        </div>
      </div>
    </div>
  );
}

const DEF_HERO = { kickAr: 'دار العطور الخليجية · المغرب', kickFr: 'Maison de parfums du Golfe · Maroc', titleAr: 'عطرك\nبصمتك', titleFr: 'Votre parfum,\nvotre empreinte', ctaAr: 'اكتشف المجموعة', ctaFr: 'Découvrir la collection', linkAr: 'لقى عطرك ف60 ثانية', linkFr: 'Votre parfum en 60 s' };
type Change = (f: (l: HomeLayout) => HomeLayout) => void;

const LOOKS: [HomeLayout['hero']['look'], string, string, string][] = [
  ['film', 'فيلم قصير', 'لقطات قريبة: ذهب، زجاج، ضوء… ثم أنت', '/hero-motion/jamaican-tobacco.webp'],
  ['spray', 'الرشّة', 'رذاذ ناعم كيجيب عطر جديد مع كل رشة', '/hero-motion/emerald-soul-diamond.webp'],
  ['worlds', 'عوالم كتبدل', 'الزجاجات كيتبعو واللون كيتبدل', '/hero-motion/spanish-tobacco.webp'],
  ['palace', 'القصر الجديدة', 'القصر بـ3 عطور، خط رقيق وضو كيتحرك', '/brand/hero-s3.jpg'],
  ['classic', 'الكلاسيكية', 'صور القصر والشعار الكبير (القديمة)', '/brand/hero-s1.jpg'],
];
const SPRAYS: [HomeLayout['hero']['spray'], string, string, string][] = [
  ['ibraq', 'إبراق المتوفرة', 'كل عطور إبراق اللي فالستوك دابا، كتزاد وكتحيد بوحدها', '/hero-motion/pink-diamond-sakura-m.webp'],
  ['tobacco', 'كهرمان التبغ', 'إبراق: Jamaican، Mexican، Cuban Tobacco', '/hero-motion/jamaican-tobacco-m.webp'],
  ['jewels', 'جواهر', 'إبراق: Emerald، Sapphire، Balas Rose، Purple Heart', '/hero-motion/emerald-soul-diamond-m.webp'],
  ['night', 'ليل البحر', 'إبراق: Spanish، Brazilian، Black Diamond Incense', '/hero-motion/spanish-tobacco-m.webp'],
];
const FXS: [HomeLayout['hero']['fx'], string, string][] = [
  ['spray', 'الرشّة', 'رذاذ ناعم كيدور بالقرعة'],
  ['notes', 'المكونات', 'مكونات العطر كيطيرو ويدورو بالقرعة (غير العطور اللي عندها صورة نوتات رسمية)'],
  ['both', 'بجوج', 'الرشّة، ومن بعدها المكونات'],
];
/** Hero: the changing pictures (order, add from the library or upload, remove) and the words, in Arabic and French. */
function HeroEditor({ L, change, media, csrf }: { L: HomeLayout; change: Change; media: { url: string; alt: string }[]; csrf: string | null }) {
  const [pick, setPick] = useState(false);
  const sl = L.hero.slides;
  const mv = (i: number, d: number) => change((l) => { const j = i + d; if (j < 0 || j >= l.hero.slides.length) return l; [l.hero.slides[i], l.hero.slides[j]] = [l.hero.slides[j], l.hero.slides[i]]; return l; });
  const f = (k: keyof typeof DEF_HERO, label: string, opts: { ltr?: boolean; area?: boolean } = {}) => (
    <label className="sb-f"><span>{label}</span>
      {opts.area ? <textarea className="input" rows={2} dir={opts.ltr ? 'ltr' : undefined} value={(L.hero as any)[k]} placeholder={DEF_HERO[k]} onChange={(e) => change((l) => { (l.hero as any)[k] = e.target.value; return l; })} />
        : <input className="input" dir={opts.ltr ? 'ltr' : undefined} value={(L.hero as any)[k]} placeholder={DEF_HERO[k]} onChange={(e) => change((l) => { (l.hero as any)[k] = e.target.value; return l; })} />}
    </label>
  );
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
        <h3>عطور الرشّة <small>كل مجموعة بعطورها وألوانها</small></h3>
        <div className="sb-looks" role="radiogroup" aria-label="عطور الرشّة">
          {SPRAYS.map(([k, label, hint, img]) => (
            <button type="button" key={k} role="radio" aria-checked={L.hero.spray === k} className={`sb-look${L.hero.spray === k ? ' on' : ''}`} onClick={() => change((l) => { l.hero.spray = k; return l; })}>
              <img src={img} alt="" loading="lazy" /><b>{label}</b><small>{hint}</small>
            </button>
          ))}
        </div>
      </>}
      {L.hero.look !== 'classic' && L.hero.look !== 'palace' && <p className="muted">الصور والكلام اللي لتحت خاصين بالواجهة الكلاسيكية. الواجهات المتحركة كتستعمل صور العطور الرسمية وكلامها.</p>}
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
      {pick && (
        <div className="sb-pick">
          <p className="muted">اختار من مكتبة الصور، ولا رفع صورة جديدة (عريضة، بحال 2000×770).</p>
          <div className="sb-pick-grid">
            {['/brand/hero-s1.jpg', '/brand/hero-s2.jpg', '/brand/hero-s3.jpg', '/brand/hero-s4.jpg', '/brand/hero-s5.jpg', ...media.map((m) => m.url)].filter((u) => !sl.includes(u)).map((u) => (
              <button type="button" key={u} onClick={() => { change((l) => { l.hero.slides.push(u); return l; }); setPick(false); }}><img src={u} alt="" loading="lazy" /></button>
            ))}
          </div>
          <Upload csrf={csrf} label="رفع صورة للمكتبة" />
        </div>
      )}
      <h3>الكلام <small>خليه خاوي باش يبقى الكلام الحالي</small></h3>
      <div className="sb-grid2">
        {f('kickAr', 'السطر الصغير الفوق')}{f('kickFr', 'Petite ligne', { ltr: true })}
        {f('titleAr', 'العنوان (سطرين: Enter بيناتهم)', { area: true })}{f('titleFr', 'Titre (2 lignes)', { ltr: true, area: true })}
        {f('ctaAr', 'الزر')}{f('ctaFr', 'Bouton', { ltr: true })}
        {f('linkAr', 'الرابط حدا الزر')}{f('linkFr', 'Lien', { ltr: true })}
      </div>
    </div>
  );
}

const DEF_MOODS: Record<string, [string, string, string, string]> = {
  seduction: ['جاذبية', 'Séduction', 'ورد، فواكه، فانيلا… حضور ما يتنساش', 'Rose, fruits, vanille'],
  prestige: ['هيبة', 'Prestige', 'عود، جلد، عنبر… توقيع الكبار', 'Oud, cuir, ambre'],
  fresh: ['انتعاش', 'Fraîcheur', 'حمضيات، بحر، مسك أبيض… خفة كل يوم', 'Agrumes, marine, musc blanc'],
};
/** Moods: the three cards' names and lines (the perfumes in each still come from the declared notes). */
function MoodEditor({ L, change }: { L: HomeLayout; change: Change }) {
  return (
    <div className="sb-ed">
      <h3>الأمزجة <small>العطور اللي فكل مزاج كتجي من النوتات ديالهم</small></h3>
      {L.moods.map((m, i) => {
        const d = DEF_MOODS[m.k];
        const set = (k: 'titleAr' | 'titleFr' | 'subAr' | 'subFr', v: string) => change((l) => { l.moods[i][k] = v; return l; });
        return (
          <div key={m.k} className="sb-grid2 sb-mood">
            <label className="sb-f"><span>الاسم</span><input className="input" value={m.titleAr} placeholder={d[0]} onChange={(e) => set('titleAr', e.target.value)} /></label>
            <label className="sb-f"><span>Nom</span><input className="input" dir="ltr" value={m.titleFr} placeholder={d[1]} onChange={(e) => set('titleFr', e.target.value)} /></label>
            <label className="sb-f"><span>الوصف</span><input className="input" value={m.subAr} placeholder={d[2]} onChange={(e) => set('subAr', e.target.value)} /></label>
            <label className="sb-f"><span>Description</span><input className="input" dir="ltr" value={m.subFr} placeholder={d[3]} onChange={(e) => set('subFr', e.target.value)} /></label>
          </div>
        );
      })}
    </div>
  );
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
      <h3>عطور مشهد الثلج <small>غير العطور اللي عندها صورة قنينة مقطوعة. الثمن والنوتات كيجيو من الكتالوج، والعطر اللي سالا كيتبدل بوحدو</small></h3>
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
