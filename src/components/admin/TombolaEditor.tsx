'use client';
/** The owner's tombola page: on or off, first orders, the amount, and the three gifts taken from the real stock. Nothing changes in the store before «حفظ». */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { imgSet } from '@/lib/img';
import type { TombolaEditorState } from '@/server/loyalty/tombola';
import { useStaffApi } from './Act';
import '@/app/tombola.css';

const dh = (minor: number) => `${(minor / 100).toLocaleString('en-US')} درهم`;

const leftText = (n: number | null) => (n == null ? 'كتصب مع الطلب' : n ? `باقي ${n}` : 'سالات من المخزون');

export function TombolaEditor({ state }: { state: TombolaEditorState }) {
  const api = useStaffApi();
  const router = useRouter();
  const { rules, choices, counts, canSave } = state;
  const [on, setOn] = useState(rules.on);
  const [first, setFirst] = useState(rules.first);
  const [min, setMin] = useState(String(rules.minMinor / 100));
  const [ids, setIds] = useState<(number | null)[]>([0, 1, 2].map((i) => rules.giftSkuIds[i] ?? null));
  const [slot, setSlot] = useState<number | null>(null);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: string; ok?: boolean } | null>(null);
  const picked = ids.filter((x): x is number => x != null);
  const minMinor = Math.round(Number(min.replace(',', '.')) * 100);
  const problem = !(minMinor >= 100) ? 'كتب المبلغ بالدرهم.' : on && picked.length < 3 ? 'اختار ثلاثة ديال الهدايا باش تخدم الطومبولا.' : null;
  const none = on && picked.length === 3 && picked.every((id) => choices.find((c) => c.skuId === id)?.left === 0);
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = choices.filter((c) => words.every((w) => c.name.toLowerCase().includes(w))).slice(0, 60);
  const change = <T,>(f: (v: T) => void) => (v: T) => { f(v); setMsg(null); };

  async function save() {
    setBusy(true); setMsg(null);
    try { await api('POST', 'admin/tombola/save', { on, first, minMinor, giftSkuIds: picked }); setMsg({ t: none ? 'تسجل، ولكن ما غاديش تبان: الهدايا سالاو.' : on ? 'تسجل. الطومبولا خدامة فالموقع.' : 'تسجل. الطومبولا طافية.', ok: true }); setSlot(null); router.refresh(); }
    catch (e: any) { setMsg({ t: e?.message ?? 'ما تسجلش. عاود جرب.' }); }
    setBusy(false);
  }
  return (
    <div className="te">
      <h1>الطومبولا</h1>
      <section className="sb-card">
        <Row t="الطومبولا فالموقع" h="ملي تطفيها كتختفي من السلة، والهدايا اللي تربحو كيبقاو"><Switch on={on} set={change(setOn)} label="الطومبولا فالموقع" /></Row>
        <Row t="مع أول طلب" h="شحال ما كان المبلغ"><Switch on={first} set={change(setFirst)} label="مع أول طلب" /></Row>
        <Row t="الطلبات كثر من" h="من بعد التخفيض وبلا التوصيل"><span className="te-min"><input className="input" dir="ltr" inputMode="decimal" aria-label="الطلبات كثر من، بالدرهم" value={min} onChange={(e) => change(setMin)(e.target.value)} />درهم</span></Row>
      </section>
      <section className="sb-card">
        <h2>الهدايا اللي فالصناديق</h2>
        <div className="te-gifts">{ids.map((id, i) => {
          const c = choices.find((x) => x.skuId === id);
          return <button key={i} type="button" className={`te-gift${slot === i ? ' on' : ''}`} aria-expanded={slot === i} aria-label={`الهدية ${i + 1}: ${c?.name ?? 'خاوية'}`} onClick={() => { setSlot(slot === i ? null : i); setQ(''); }}>
            {c?.image ? <img {...imgSet(c.image, '200px', 384)} alt="" /> : <span className="empty" aria-hidden="true">{c ? '·' : '+'}</span>}
            <span><b><bdi>{c?.name ?? `اختار الهدية ${i + 1}`}</bdi></b>{c && <><br /><small className={c.left === 0 ? 'low' : ''}>{leftText(c.left)}</small></>}</span>
          </button>;
        })}</div>
        {slot != null && <div>
          <input className="input" type="search" placeholder={`قلب على الهدية ${slot + 1}`} aria-label={`قلب على الهدية ${slot + 1}`} value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
          <ul className="te-list">{found.map((c) => <li key={c.skuId}><button type="button" disabled={picked.includes(c.skuId)} onClick={() => { change(setIds)(ids.map((x, i) => (i === slot ? c.skuId : x))); setSlot(null); }}>
            {c.image ? <img {...imgSet(c.image, '44px', 256)} alt="" loading="lazy" /> : <i />}<span><bdi>{c.name}</bdi></span><small className={c.left === 0 ? 'low' : ''}>{c.valueMinor ? `${dh(c.valueMinor)} · ` : ''}{leftText(c.left)}</small></button></li>)}</ul>
          {!found.length && <p className="muted">ما لقينا والو بهاد السمية.</p>}
        </div>}
        {none && <p className="cg-msg" role="alert">الهدايا الثلاثة سالاو من المخزون ديال الموقع، داكشي علاش الطومبولا ما غاديش تبان فالسلة. بدلهم ولا زيد فالمخزون.</p>}
        <p className="muted">كل هدية كتنقص من المخزون ديال الموقع، من غير التقسيمات اللي كتصب مع الطلب. اللي سالات ما كتبقاش تخرج.{picked.some((id) => !choices.find((c) => c.skuId === id)?.small) ? ' هاد الهدايا فيهم منتج كامل: القانون 31.08 كيسمح غير بالعينات والحوايج الصغار، ولا نفس المنتوج.' : ''}</p>
      </section>
      <section className="sb-card">
        {counts.all > 0 && <p>{`تعطات ${counts.all} فرصة. الزبناء حلو ${counts.picked} صندوق، و${counts.waiting} مازال كيتسناو.`}</p>}
        <p className="muted">إلا الزبون ما اختارش، كيتحل ليه صندوق بوحدو ملي تبداو توجدو الطلب، والهدية كتبان مع المنتجات.</p>
        {canSave ? <button type="button" className="btn btn-gold" onClick={save} disabled={busy || !!problem}>{busy ? 'كيتسجل…' : 'حفظ'}</button> : <p>حسابك ما عندوش صلاحية تبديل الطومبولا.</p>}
        <p className={`cg-msg${msg?.ok ? ' ok' : ''}`} role="status">{msg?.t ?? (canSave ? problem : null)}</p>
      </section>
    </div>
  );
}
const Row = ({ t, h, children }: { t: string; h: string; children: React.ReactNode }) => <div className="te-row"><div><b>{t}</b><small>{h}</small></div>{children}</div>;
const Switch = ({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) =>
  <button type="button" role="switch" aria-checked={on} aria-label={label} className={`cg-sw${on ? ' on' : ''}`} onClick={() => set(!on)}><span className="cg-knob" /><span className="cg-swl">{on ? 'خدامة' : 'طافية'}</span></button>;
