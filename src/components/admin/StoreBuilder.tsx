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

type Sec = { key: string; label: string; hint: string; icon: string; manage: string | null };
const QUICK: [string, string, string][] = [['/admin/catalog', 'الكتالوج', 'catalog'], ['/admin/promotions', 'Flash والعروض', 'flash'], ['/admin/loyalty', 'الولاء', 'loyalty'], ['/admin/site?tab=theme', 'الألوان والخطوط', 'site'], ['/admin/site', 'الصفحات والمقالات', 'setup'], ['/admin/site?tab=store', 'بيانات المتجر', 'settings']];

export function StoreBuilder({ state, sections, canPublish, published }: { state: { live: HomeLayout; draft: HomeLayout | null; liveAt: string | null; draftVersion: number | null }; sections: Sec[]; canPublish: boolean; published: number }) {
  const api = useStaffApi();
  const router = useRouter();
  const [L, setL] = useState<HomeLayout>(state.draft ?? state.live);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ t: string; ok?: boolean } | null>(null);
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
                    {m.manage && <Link href={m.manage} className="sb-edit" title="بدّل المحتوى"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 20l4-1 11-11-3-3L5 16z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg><span>المحتوى</span></Link>}
                    <button type="button" role="switch" aria-checked={s.on} aria-label={`${m.label}: ${s.on ? 'ظاهر' : 'مخبي'}`} className={`cg-sw${s.on ? ' on' : ''}`} onClick={() => change((l) => { l.sections[i].on = !l.sections[i].on; return l; })}>
                      <span className="cg-knob" /><span className="cg-swl">{s.on ? 'ظاهر' : 'مخبي'}</span>
                    </button>
                  </span>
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
