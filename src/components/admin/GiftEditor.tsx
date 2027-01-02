'use client';
/**
 * The gift section's own page: everything is tried in the live preview first, and nothing reaches the store before «نشر».
 * The preview is the store's component itself, fed with the values being typed.
 */
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { Lang } from '@/lib/i18n';
import { GIFT_LINKS, GIFT_MAX, GIFT_SHOW, GIFT_TEXT, GIFT_WORDS, giftFacts, type GiftLink, type GiftLook, type GiftTextKey, type RewardFields } from '@/lib/gift-section';
import type { GiftEditorState } from '@/server/cms/gift';
import { GiftClub } from '../GiftClub';
import { Btn, useStaffApi } from './Act';
import { LuxIcon } from './LuxIcons';
import '@/app/gift-editor.css';

const LOOKS: [GiftLook, string, string][] = [['ivory', 'عاجي', 'خلفية فاتحة بحال الموقع'], ['noir', 'أسود وذهبي', 'خلفية غامقة، كيبان القسم كثر']];
const LINKS: Record<GiftLink, string> = { '/shop': 'المتجر (جميع المنتجات)', '/account': 'حساب الزبون', '/match': 'اختبار المنتج', '/gift': 'باحث الهدايا', '/brands': 'الدور', '/build': 'الباقات' };
const SHOW: Record<(typeof GIFT_SHOW)[number], string> = { card: 'بطاقة الأختام', points: 'النقاط', nth: 'خصم الطلب', referral: 'الإحالة' };
const WORDS: Record<GiftTextKey, string> = { title: 'العنوان', accent: 'الكلمة الذهبية (من العنوان)', sub: 'السطر تحت العنوان', s1t: 'الخطوة 1', s1: 'شرح الخطوة 1', s2t: 'الخطوة 2', s3t: 'الخطوة 3', cta: 'الزر' };
const LANGS: [Lang, string][] = [['fr', 'الفرنسية'], ['ar', 'العربية'], ['en', 'الإنجليزية']];
type RK = keyof RewardFields;
const REWARDS: { t: string; show: (typeof GIFT_SHOW)[number]; f: [RK, string, string][] }[] = [
  { t: 'بطاقة الأختام', show: 'card', f: [['stampsRequired', 'عدد الأختام قبل الهدية', 'ختم'], ['giftDecantMl', 'حجم التقسيمة الهدية', 'ملي']] },
  { t: 'النقاط', show: 'points', f: [['pointsPerMad', 'نقاط على كل درهم', 'نقطة'], ['redeemPoints', 'باش يستبدل خاصو', 'نقطة'], ['redeemValueMad', 'كيربح عليهم', 'درهم']] },
  { t: 'خصم على طلب معين', show: 'nth', f: [['nthOrder', 'الطلب رقم', ''], ['nthOrderPct', 'نسبة الخصم', '%']] },
  { t: 'الإحالة', show: 'referral', f: [['referralMad', 'مكافأة اللي شارك الرابط', 'درهم'], ['friendMad', 'خصم صاحبو على أول طلب', 'درهم']] },
];
const FIELD = Object.fromEntries(REWARDS.flatMap((g) => g.f.map(([k, l, u]) => [k, { l: `${g.t}: ${l}`, u }]))) as Record<RK, { l: string; u: string }>;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const val = (n: number | null, u: string) => (n ? `${n}${u ? ` ${u}` : ''}` : 'موقفة');

export function GiftEditor({ state }: { state: GiftEditorState }) {
  const api = useStaffApi();
  const router = useRouter();
  const [S, setS] = useState(state.section);
  const [R, setR] = useState<RewardFields>(state.rewards);
  const [on, setOn] = useState(state.on);
  const [lang, setLang] = useState<Lang>('fr');
  const [phone, setPhone] = useState(true);
  const [me, setMe] = useState(false);
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: string; ok?: boolean } | null>(null);
  const touch = () => { setArmed(false); setMsg(null); };
  const edit = (f: (s: typeof S) => void) => { setS((s) => { const n = structuredClone(s); f(n); return n; }); touch(); };
  // after publishing or going back to an old version, the fields follow what is live
  const live = JSON.stringify([state.section, state.rewards, state.on]);
  useEffect(() => { const [s, r, o] = JSON.parse(live); setS(s); setR(r); setOn(o); setArmed(false); }, [live]);
  const facts = giftFacts(R, state.limits);

  const sectionDirty = !same(S, state.section), rewardsDirty = !same(R, state.rewards), onDirty = on !== state.on;
  const dirty = sectionDirty || rewardsDirty || onDirty;
  const changes: string[] = [];
  if (onDirty) changes.push(on ? 'القسم غادي يبان فالموقع' : 'القسم غادي يتخبا من الموقع');
  if (S.look !== state.section.look) changes.push(`الشكل: ${LOOKS.find(([k]) => k === S.look)![1]}`);
  if (S.link !== state.section.link) changes.push(`الزر كيدي لـ: ${LINKS[S.link]}`);
  for (const k of GIFT_SHOW) if (S.show[k] !== state.section.show[k]) changes.push(`${SHOW[k]}: ${S.show[k] ? 'كتبان' : 'مخبية'}`);
  for (const [l, name] of LANGS) { const n = GIFT_TEXT.filter((k) => S.text[l][k] !== state.section.text[l][k]).map((k) => WORDS[k]); if (n.length) changes.push(`الكلام ب${name}: ${n.join('، ')}`); }
  for (const k of Object.keys(FIELD) as RK[]) if (R[k] !== state.rewards[k]) changes.push(`${FIELD[k].l}: ${val(state.rewards[k], FIELD[k].u)} ← ${val(R[k], FIELD[k].u)}`);

  const half = (a: RK, b: RK) => !!R[a] !== !!R[b];
  const problem = half('redeemPoints', 'redeemValueMad') ? 'عمّر عدد النقاط وقيمتهم بالدرهم بجوج، ولا خليهم خاويين بجوج.' : half('nthOrder', 'nthOrderPct') ? 'عمّر رقم الطلب ونسبة الخصم بجوج، ولا خليهم خاويين بجوج.' : null;

  async function publish() {
    if (!armed) { setArmed(true); return; }
    setBusy(true); setMsg(null);
    try {
      await api('POST', 'admin/gift/publish', { ...(sectionDirty ? { section: S } : {}), ...(rewardsDirty ? { rewards: R } : {}), ...(onDirty ? { on } : {}) });
      setMsg({ t: 'تنشر! القسم تبدل فالموقع.', ok: true }); router.refresh();
    } catch (e: any) { setMsg({ t: e?.message ?? 'ما تنشرش. عاود جرب.' }); }
    setBusy(false); setArmed(false);
  }
  const reset = () => { setS(state.section); setR(state.rewards); setOn(state.on); touch(); };

  return (
    <div className="ge">
      <header className="sb-hero">
        <span className="sb-med"><LuxIcon name="loyalty" size={78} /></span>
        <div className="sb-hero-t"><h1>قسم الهدية</h1><p>بدّل اللي بغيتي وشوفو فالمعاينة. الموقع ما كيتبدلش حتى تنشر.</p></div>
        <Switch on={on} set={(v) => { setOn(v); touch(); }} label="القسم فالموقع" yes="ظاهر" no="مخبي" />
      </header>

      {(R.stampsRequired && !state.checks.giftsInStock || !state.checks.signIn) && <div className="ge-warn" role="note">
        {R.stampsRequired && !state.checks.giftsInStock ? <p><b>الهدية ما كاين منين تختار.</b> حتى تقسيمة بالحجم ديال الهدية ما متوفرة دابا، يعني اللي كمل البطاقة ما غادي يلقى والو. <a href="/admin/catalog?tab=decants">زيد التقسيمات</a></p> : null}
        {!state.checks.signIn && <p><b>الزبون ما يقدرش يدخل لحسابو فالموقع.</b> الأختام والنقاط كيتجمعو برقم التيليفون، ولكن باش يستعملهم فالموقع خاصو يدخل برمز، والرمز محتاج واتساب ولا SMS. حتى لداك الوقت كيستعملهم غير من نقطة البيع. <a href="/admin/settings">ربط الرسائل</a></p>}
      </div>}

      <div className="ge-two">
        <div className="ge-form">
          <section className="sb-card">
            <h2>المكافآت</h2>
            <p className="ge-hint">هادو كيتطبقو بصح فالسلة ونقطة البيع، والجمل ديال القسم كيتبدلو معاهم. خلي الخانة خاوية باش توقف المكافأة. النقاط والأختام اللي عند الزبناء كيبقاو.</p>
            {!state.can.rewards && <p className="ge-hint">حسابك ما عندوش صلاحية تبديل المكافآت.</p>}
            {REWARDS.map((g) => (
              <fieldset key={g.show} className="ge-rw" disabled={!state.can.rewards}>
                <legend>{g.t}</legend>
                <div className="ge-rw-f">
                  {g.f.map(([k, l, u]) => <label key={k}><span>{l}</span><span className="ge-num"><input className="input" type="number" min={0} step={k === 'pointsPerMad' || k === 'nthOrderPct' ? 'any' : 1} inputMode="decimal" value={R[k] ?? ''} onChange={(e) => { const n = e.target.value === '' ? null : Number(e.target.value); setR((r) => ({ ...r, [k]: n })); touch(); }} />{u && <i>{u}</i>}</span></label>)}
                </div>
              </fieldset>
            ))}
            {problem && <p className="cg-msg" role="alert">{problem}</p>}
          </section>

          <section className="sb-card">
            <h2>الشكل</h2>
            <div className="ge-looks" role="radiogroup" aria-label="الشكل">
              {LOOKS.map(([k, l, h]) => <button key={k} type="button" role="radio" aria-checked={S.look === k} className={`ge-look ge-look-${k}${S.look === k ? ' on' : ''}`} onClick={() => edit((s) => { s.look = k; })}><i aria-hidden="true" /><b>{l}</b><small>{h}</small></button>)}
            </div>
            <h3>شنو يبان فالقسم</h3>
            <div className="ge-shows">{GIFT_SHOW.map((k) => <Switch key={k} on={S.show[k]} set={(v) => edit((s) => { s.show[k] = v; })} label={SHOW[k]} yes="كتبان" no="مخبية" />)}</div>
            <p className="ge-hint">هنا كتخبي غير من القسم. باش توقف المكافأة بصح، خوي الخانات ديالها الفوق.</p>
            <label className="sb-f"><span>فين كيدي الزر</span><select className="input" value={S.link} onChange={(e) => edit((s) => { s.link = e.target.value as GiftLink; })}>{GIFT_LINKS.map((l) => <option key={l} value={l}>{LINKS[l]}</option>)}</select></label>
          </section>

          <section className="sb-card">
            <div className="sb-card-h"><h2>الكلام</h2><Tabs value={lang} set={setLang} items={LANGS} label="اللغة" /></div>
            <p className="ge-hint">الخانة الخاوية كتاخد الكلام اللي باين فيها. الجمل اللي فيها أرقام كيتكتبو بوحدهم من المكافآت.</p>
            <div className="ge-words">
              {GIFT_TEXT.map((k) => <label key={k} className="sb-f"><span>{WORDS[k]}</span><input className="input" dir={lang === 'ar' ? 'rtl' : 'ltr'} maxLength={GIFT_MAX[k]} value={S.text[lang][k]} placeholder={GIFT_WORDS[lang][k]} onChange={(e) => edit((s) => { s.text[lang][k] = e.target.value; })} /></label>)}
            </div>
          </section>

          {state.versions.length > 0 && <details className="sb-card"><summary>النسخ القديمة ديال الكلام والشكل</summary>
            <ul className="ge-hist">{state.versions.map((v) => <li key={v.version}><span>نسخة {v.version}{v.at ? ` · ${new Date(v.at).toLocaleDateString('ar-MA', { day: 'numeric', month: 'long', timeZone: 'Africa/Casablanca' })}` : ''}{v.by ? ` · ${v.by}` : ''}</span>
              {v.live ? <b>فالموقع دابا</b> : state.can.publish && <Btn route="admin/config/rollback" fixed={{ key: 'gift_section', version: v.version, reason: 'استرجاع قسم الهدية' }} label="رجّعها" kind="ghost" confirm="ترجع للموقع دابا" />}</li>)}</ul>
            <p className="ge-hint">النسخ ديال المكافآت كاينين فـ<a href="/admin/loyalty?tab=rules">الولاء، القواعد</a>.</p></details>}
        </div>

        <aside className="ge-side">
          <section className={`sb-card ge-pub${dirty ? ' dirty' : ''}`}>
            <p className="sb-state">{dirty ? 'هادشي غادي يتبدل فالموقع:' : 'الموقع فيه آخر نسخة'}</p>
            {changes.length > 0 && <ul className="ge-changes">{changes.map((c) => <li key={c}>{c}</li>)}</ul>}
            {state.can.publish ? <div className="sb-btns">
              <button type="button" className={`btn ${armed ? 'btn-danger' : 'btn-gold'}`} onClick={publish} disabled={!dirty || busy || !!problem}>{busy ? 'كيتنشر…' : armed ? 'متأكد، انشر دابا' : 'نشر فالموقع'}</button>
              {dirty && <button type="button" className="btn btn-outline" onClick={reset} disabled={busy}>رجوع للنسخة ديال الموقع</button>}
            </div> : <p className="ge-hint">حسابك ما عندوش صلاحية النشر.</p>}
            <p className={`cg-msg${msg?.ok ? ' ok' : ''}`} role="status">{msg?.t}</p>
          </section>

          <section className="sb-card ge-pv">
            <div className="sb-card-h"><h2>المعاينة</h2>
              <Tabs value={phone ? 'p' : 'c'} set={(v) => setPhone(v === 'p')} items={[['p', 'الهاتف'], ['c', 'الحاسوب']]} label="الجهاز" />
              <Tabs value={lang} set={setLang} items={[['fr', 'FR'], ['ar', 'AR'], ['en', 'EN']]} label="لغة المعاينة" /></div>
            <div className="ge-scroll"><Frame width={phone ? 390 : 1240} dim={!on}>
              <GiftClub key={`${lang}${phone}`} section={S} facts={facts} lang={lang} me={me && facts.stamps ? { stamps: Math.min(3, facts.stamps - 1), ready: false } : null} />
            </Frame></div>
            {!on && <p className="ge-hint">القسم مخبي: الزبناء ما كيشوفوهش.</p>}
            <label className="check"><input type="checkbox" checked={me} onChange={(e) => setMe(e.target.checked)} /> شوف كيفاش كيبان لزبون داخل لحسابو (مثال)</label>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Switch({ on, set, label, yes, no }: { on: boolean; set: (v: boolean) => void; label: string; yes: string; no: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={`${label}: ${on ? yes : no}`} className={`cg-sw ge-sw${on ? ' on' : ''}`} onClick={() => set(!on)}><span className="ge-sw-l">{label}</span><span className="cg-knob" /><span className="cg-swl">{on ? yes : no}</span></button>;
}
function Tabs<T extends string>({ value, set, items, label }: { value: T; set: (v: T) => void; items: [T, string][]; label: string }) {
  return <div className="ge-tabs" role="group" aria-label={label}>{items.map(([k, l]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => set(k)}>{l}</button>)}</div>;
}
/** The section at a real phone or computer width, scaled down to fit. It cannot be clicked. */
function Frame({ width, dim, children }: { width: number; dim: boolean; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ k: 1, h: 0 });
  useEffect(() => {
    const measure = () => { if (!box.current || !inner.current) return; const k = Math.min(1, box.current.clientWidth / width); setFit({ k, h: Math.ceil(inner.current.offsetHeight * k) }); };
    const ro = new ResizeObserver(measure);
    ro.observe(box.current!); ro.observe(inner.current!); measure();
    return () => ro.disconnect();
  }, [width]);
  return <div ref={box} className={`ge-frame${dim ? ' dim' : ''}`} style={{ height: fit.h || undefined }}><div ref={inner} inert style={{ width, transform: `translateX(-50%) scale(${fit.k})` }}>{children}</div></div>;
}
