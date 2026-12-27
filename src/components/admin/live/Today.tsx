'use client';
/** «اليوم»: one job at a time, over the photo of the perfume it is about. Swipe right = done, left = later (ADR-132). */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { waNumber } from '@/lib/wa';
import type { Job, LiveHelpers, LiveOrder, Look } from '@/server/backoffice/live';
import { Pic, useLive } from './LiveShell';
import { ShipCard } from './ShipCard';
import { ani, dh, flip, left } from './fx';

const lookOf = (j: Job): Look => (j.kind === 'new' || j.kind === 'ship' ? j.order.look : j.kind === 'task' ? j.look : j.perfume.look);
const KEY = 'arzen-later', day = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Casablanca' });
/** What was put off today, in that order, so that a refresh does not bring it back on top. */
const readLater = (): string[] => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return v.d === day() ? v.k ?? [] : []; } catch { return []; } };
const saveLater = (k: string[]) => { try { localStorage.setItem(KEY, JSON.stringify({ d: day(), k })); } catch { /* private mode */ } };
const arrange = (jobs: Job[], later: string[]) => [...jobs.filter((j) => !later.includes(j.key)), ...later.flatMap((k) => jobs.filter((j) => j.key === k))];

export const waText = (o: LiveOrder) => `https://wa.me/${waNumber(o.phone)}?text=${encodeURIComponent(`السلام عليكم ${o.name}، معاك ARZEN. توصلنا بالطلب ديالك ${o.number} (${o.lines.map((l) => l.name).join('، ')})، المجموع ${dh(o.totalMinor).replace(' د', ' درهم')}. واش نأكدوه؟`)}`;
export const waitText = (o: LiveOrder) => (o.late ? o.ago.replace('قبل', 'كيتسنى من') : o.ago);
export const payText = (o: LiveOrder) => (o.pickup ? 'غادي ياخدو من المتجر' : o.pay === 'cod' ? 'الدفع عند الاستلام' : 'خالص');

export function Today({ jobs: given, salesMinor, idle, helpers }: { jobs: Job[]; salesMinor: number | null; idle: Look; helpers: LiveHelpers }) {
  const live = useLive(), router = useRouter();
  const [jobs, setJobs] = useState(given);
  const [at, setAt] = useState(0);
  const [ship, setShip] = useState<LiveOrder | null>(null);
  const card = useRef<HTMLDivElement>(null), busy = useRef(false);
  useEffect(() => { if (!live.waiting()) setJobs(arrange(given, readLater())); }, [given, live]);
  const cur = Math.min(at, Math.max(0, jobs.length - 1)), job = jobs[cur] as Job | undefined;
  const look = job ? lookOf(job) : idle;
  useEffect(() => live.scene(look), [live, look]);

  /** The card flies away, the rest moves up. `from` is where the finger let go. */
  async function leave(right: boolean, from: number, change: () => void) {
    if (busy.current) return;
    busy.current = true;
    const d = right ? 1 : -1;
    await ani(card.current, [{ transform: `translateX(${from}px) rotate(${from / 40}deg)` }, { transform: `translateX(${d * innerWidth * 0.8}px) rotate(${d * 16}deg)`, opacity: 0 }], { duration: 300, easing: 'ease-in' });
    flip(change);
    ani(card.current, [{ transform: 'translateY(60px) scale(.94)', opacity: 0 }, {}], { duration: 520 });
    busy.current = false;
  }
  function later(from = 0) {
    if (!job || jobs.length < 2) return back(from);
    const keys = [...readLater().filter((k) => k !== job.key), job.key];
    saveLater(keys);
    void leave(false, from, () => setJobs((l) => [...l.filter((j) => j.key !== job.key), job]));
  }
  const back = (from: number) => { const el = card.current; if (el) { el.style.transform = ''; ani(el, [{ transform: `translateX(${from}px)` }, {}], { duration: 350 }); } };
  /** Marks the job done: the card leaves now, the real change is sent when «رجّعها» is gone. */
  function done(text: string, call: [string, Record<string, unknown>], from: number) {
    const before = jobs;
    void leave(true, from, () => setJobs((l) => l.filter((j) => j.key !== job!.key)));
    live.hold({ key: job!.key, text, call, undo: () => flip(() => setJobs(before)) });
  }
  const go = useRef<(from: number) => void>(() => {});

  return (
    <div className="lp-live lp-day">
      <h1 className="sr-only">اليوم</h1>
      {job ? <JobCard key={job.key} ref={card} job={job} onLater={later} go={go} back={back} only={jobs.length < 2}
        act={(from) => {
          if (job.kind === 'new') done(`تأكد طلب ${job.order.name}`, ['admin/orders/confirm', { orderId: job.order.id }], from);
          else if (job.kind === 'ship') { back(from); setShip(job.order); }
          else if (job.kind === 'task') { back(from); router.push(job.task.link); }
        }}
        receive={(body, qty, from) => done(`دخلو ${qty} من ${job.kind === 'low' || job.kind === 'out' ? job.perfume.name : ''}`, ['admin/inventory/receive', body], from)} helpers={helpers} />
        : <div className="lp-job lp-card" ref={card}><h2>ساليتي خدمة اليوم</h2><p className="s">ما كاين حتى طلب كيتسنى، والعطور اللي كيتباعو كاينين. ملي توصل شي حاجة جديدة كتبان هنا بوحدها.</p>
          <div className="lp-bt"><Link className="y" href="/admin/catalog">شوف العطور</Link></div></div>}
      <div className="lp-q">
        {salesMinor != null && <Link href="/admin/numbers" className="lp-sum">مبيعات اليوم<b>{dh(salesMinor)}</b></Link>}
        <div className="lp-pile" role="group" aria-label="خدمة اليوم">{jobs.map((j, i) => <button key={j.key} type="button" data-k={'q' + j.key} aria-current={i === cur} aria-label={`${titleOf(j)} (${i + 1} من ${jobs.length})`} title={titleOf(j)} onClick={() => flip(() => setAt(i))}><Pic look={lookOf(j)} size={256} /></button>)}</div>
      </div>
      {ship && <ShipCard order={ship} carriers={helpers.carriers} onClose={() => setShip(null)} onDone={(text) => { setShip(null); live.say(text); flip(() => setJobs((l) => l.filter((j) => j.key !== `ship${ship.id}`))); router.refresh(); }} />}
    </div>
  );
}

const titleOf = (j: Job) => (j.kind === 'new' ? `طلب جديد من ${j.order.name}` : j.kind === 'ship' ? `خرّج طلب ${j.order.name}` : j.kind === 'task' ? j.task.title : `${j.perfume.name}: ${left(j.size.stock)}`);

function JobCard({ ref, job, act, receive, onLater, back, go, only, helpers }: {
  ref: React.RefObject<HTMLDivElement | null>; job: Job; act: (from: number) => void; receive: (body: Record<string, unknown>, qty: number, from: number) => void; onLater: (from?: number) => void;
  back: (from: number) => void; go: React.RefObject<(from: number) => void>; only: boolean; helpers: LiveHelpers;
}) {
  const stock = job.kind === 'low' || job.kind === 'out' ? job : null;
  const [qty, setQty] = useState(() => (stock ? Math.min(12, Math.max(3, stock.perfume.sold - stock.size.stock)) : 0));
  const [cost, setCost] = useState(() => (stock?.size.costMinor ? String(stock.size.costMinor / 100) : ''));
  const [branch, setBranch] = useState(helpers.branches[0]?.id);
  const costBox = useRef<HTMLInputElement>(null);
  const [need, setNeed] = useState(false);
  const run = (from = 0) => {
    if (!stock) return act(from);
    const minor = Math.round(Number(cost.replace(',', '.')) * 100);
    if (!(minor > 0)) { setNeed(true); back(from); costBox.current?.focus(); return; }
    receive({ skuId: stock.size.id, branchId: branch, qty, unitCostMinor: minor, reason: 'سلعة دخلات من «اليوم»' }, qty, from);
  };
  go.current = run;
  const swipe = useSwipe(ref, (from) => run(from), (from) => onLater(from), back);
  const o = job.kind === 'new' || job.kind === 'ship' ? job.order : null;
  const yes = useMemo(() => (job.kind === 'new' ? 'أكد الطلب' : job.kind === 'ship' ? (job.order.pickup ? 'وجد الطلب' : 'خرّج الطلب') : job.kind === 'task' ? job.task.action : 'دخّلهم للمخزون'), [job]);
  return (
    <div className="lp-job lp-card" ref={ref} {...swipe} data-job={job.key}>
      <span className="mk ok" aria-hidden="true">{job.kind === 'task' || job.kind === 'ship' ? 'يلاه' : 'تم'}</span><span className="mk no" aria-hidden="true">من بعد</span>
      {o && <>
        <h2>{job.kind === 'new' ? 'طلب جديد من' : 'وجد الطلب ديال'} {o.name}{o.city ? `، ${o.city}` : ''}</h2>
        <p className="s">{waitText(o)}. المجموع {dh(o.totalMinor)}، {payText(o)}</p>
        <div className="lp-lines">{o.lines.slice(0, 3).map((l, i) => <div className="ln" key={i}><Pic look={l.look} size={256} /><div><b dir="ltr">{l.name}</b><span>{l.qty > 1 ? `${l.qty} حبات · ` : ''}{left(l.stock)} فالمخزون</span></div><u>{dh(l.priceMinor)}</u></div>)}{o.lines.length > 3 && <p className="s">و {o.lines.length - 3} خرين</p>}</div>
      </>}
      {stock && <>
        <h2>{job.kind === 'out' ? 'هاد العطر سالا' : 'هاد العطر قرب يسالي'}</h2>
        <p className="s"><bdi>{stock.perfume.name}</bdi>، تباعو منو {stock.perfume.sold} هاد الشهر{stock.size.stock > 0 ? `، وباقي ${stock.size.stock}` : ''}. شحال دخل ليك؟</p>
        <div className="lp-pm"><button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="نقص">−</button><output>{qty}</output><button type="button" onClick={() => setQty((q) => q + 1)} aria-label="زيد">+</button></div>
        <div className="lp-in"><label>بشحال شريتي الوحدة<span><input ref={costBox} inputMode="decimal" value={cost} aria-invalid={need || undefined} onChange={(e) => { setCost(e.target.value); setNeed(false); }} /> د</span></label>
          {helpers.branches.length > 1 && <label>فين<select value={branch} onChange={(e) => setBranch(Number(e.target.value))}>{helpers.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}</div>
        {need && <p className="lp-err" role="alert">كتب بشحال شريتيه باش الربح يتحسب صحيح.</p>}
      </>}
      {job.kind === 'task' && <><p className="lp-big">{job.task.metric === '—' ? '' : job.task.metric}</p><h2>{job.task.title}</h2><p className="s">{job.task.reason}</p></>}
      <div className={`lp-bt${o?.phone && job.kind === 'new' ? ' many' : ''}`}><button type="button" className="y" onClick={() => run()}>{yes}</button>
        {o?.phone && job.kind === 'new' && <><a href={waText(o)} target="_blank" rel="noopener noreferrer">واتساب</a><a href={`tel:${o.phone}`}>اتصل</a></>}
        {!only && <button type="button" onClick={() => onLater()}>من بعد</button>}</div>
      <p className="lp-foot">{o ? <Link href={`/admin/orders?id=${o.id}`}>{job.kind === 'new' ? 'كل التفاصيل، ولا إلغاء الطلب' : 'كل التفاصيل'}</Link> : stock ? <Link href={`/admin/catalog?p=${stock.perfume.id}`}>كل أدوات هاد العطر</Link> : <span />}<small>جرّ البطاقة: لليمين {job.kind === 'new' || stock ? 'تم' : 'يلاه'}، لليسار من بعد</small></p>
    </div>
  );
}

/** A card that follows the finger. Past 110 px it counts, less than that it comes back. */
function useSwipe(ref: React.RefObject<HTMLDivElement | null>, right: (from: number) => void, toLeft: (from: number) => void, back: (from: number) => void) {
  const x0 = useRef<number | null>(null), dx = useRef(0);
  const paint = () => {
    const el = ref.current!;
    el.style.transform = dx.current ? `translateX(${dx.current}px) rotate(${dx.current / 40}deg)` : '';
    el.querySelector<HTMLElement>('.ok')!.style.opacity = String(Math.max(0, Math.min(1, dx.current / 110)));
    el.querySelector<HTMLElement>('.no')!.style.opacity = String(Math.max(0, Math.min(1, -dx.current / 110)));
  };
  const end = (e: React.PointerEvent) => {
    if (x0.current === null) return;
    const d = dx.current; x0.current = null; dx.current = 0;
    ref.current!.querySelectorAll<HTMLElement>('.mk').forEach((m) => { m.style.opacity = ''; });
    if (Math.abs(d) > 110 && e.type === 'pointerup') { if (d > 0) right(d); else toLeft(d); } else if (d) { ref.current!.style.transform = ''; back(d); }
  };
  return {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => { if (e.button || (e.target as Element).closest('button,a,input,select,label')) return; x0.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); },
    onPointerMove: (e: React.PointerEvent) => { if (x0.current === null) return; dx.current = e.clientX - x0.current; paint(); },
    onPointerUp: end, onPointerCancel: end,
  };
}
