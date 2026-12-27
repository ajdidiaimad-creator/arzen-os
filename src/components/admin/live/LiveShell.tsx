'use client';
/**
 * ADR-132: the frame of the live panel. The photo and the colours of the perfume in hand fill the page, the command box finds
 * anything, and every quick change waits five seconds with «رجّعها» before it is really sent.
 */
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { imgAt, imgSet } from '@/lib/img';
import { normalizeSearch } from '@/lib/admin-search';
import type { Pulse } from '@/server/backoffice/pulse';
import type { Hit, Look, WallSize } from '@/server/backoffice/live';
import { useCsrf, useStaffApi } from '../Act';
import { BADGE, usePulse } from '../AdminNav';
import { ani, calm, dh, left } from './fx';

/** A change that can still be taken back. The same `key` replaces the waiting one; an empty `call` just drops it. */
export interface Held { key: string; text: string; call: [path: string, body: Record<string, unknown>] | null; undo: () => void }
/** What the command box asks the wall to do when it opens. */
export interface Ask { perfume: number; priceMinor?: number }
interface Live {
  scene: (look: Look, dir?: number, dim?: boolean) => void; hold: (h: Held) => void; say: (text: string) => void;
  waiting: () => boolean; ask: React.RefObject<Ask | null>; asked: number;
}
const Ctx = createContext<Live | null>(null);
export const useLive = () => useContext(Ctx)!;

type Item = { href: string; label: string; hint: string; also: string };
type Group = { group: string; items: Item[] };
const MAIN: [href: string, label: string][] = [['/admin', 'اليوم'], ['/admin/orders', 'الطلبات'], ['/admin/catalog', 'العطور'], ['/admin/store', 'الموقع']];
const DAILY = 'كل نهار', WAIT = 5000;

/** The perfume itself: a campaign photo fills its box, a photo on white stands on a wall of the perfume's colour. */
export function Pic({ look, size = 384, className = '', alt = '' }: { look: Look; size?: 256 | 384 | 640 | 828 | 1200; className?: string; alt?: string }) {
  return <span className={`lp-pic${look.cut ? ' cut' : ''} ${className}`} style={{ '--c': look.a } as React.CSSProperties}>{look.pic && <img src={imgAt(look.pic, size)} alt={alt} loading="lazy" decoding="async" draggable={false} />}</span>;
}
/** The full-height photo behind a card. */
export function sceneNode(look: Look) {
  const box = document.createElement('div');
  box.className = `lp-scene${look.cut ? ' cut' : ''}`; box.style.setProperty('--c', look.a);
  if (look.pic) { const im = new Image(), s = imgSet(look.pic, '(max-width:820px) 100vw, 70vw', 1200); if (s.srcSet) { im.sizes = s.sizes!; im.srcset = s.srcSet; } im.src = s.src; im.alt = ''; im.draggable = false; box.append(im); }
  return box;
}

export function LiveShell({ nav, name, pulse, looks, children }: { nav: Group[]; name: string; pulse: Pulse | null; looks: Look[]; children: React.ReactNode }) {
  const path = usePathname(), router = useRouter(), staff = useStaffApi(), csrf = useCsrf();
  const p = usePulse(pulse);
  const root = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null), last = useRef('');
  const held = useRef<(Held & { timer: number }) | null>(null), ask = useRef<Ask | null>(null);
  const [asked, setAsked] = useState(0);
  const [toast, setToast] = useState<{ text: string; undo: boolean; n: number } | null>(null);
  const [more, setMore] = useState(false);

  const scene = useCallback((look: Look, dir = 1, dim = false) => {
    root.current?.style.setProperty('--t', look.t); root.current?.style.setProperty('--a', look.a);
    const box = stage.current;
    if (!box) return;
    box.classList.toggle('dim', dim);
    const id = look.pic ?? look.a;
    if (last.current === id) return;
    last.current = id;
    const el = sceneNode(look);
    box.append(el);
    ani(el, [{ opacity: 0, transform: `scale(1.12) translateX(${-40 * dir}px)` }, {}], { duration: 900 });
    const old = [...box.children].slice(0, -1);
    setTimeout(() => old.forEach((x) => x.remove()), calm() ? 0 : 900);
  }, []);

  const say = useCallback((text: string) => setToast({ text, undo: false, n: Date.now() }), []);
  const commit = useCallback(async () => {
    const h = held.current;
    if (!h) return;
    clearTimeout(h.timer); held.current = null;
    setToast((t) => (t?.undo ? null : t));
    if (!h.call) return;
    try { await staff('POST', h.call[0], h.call[1]); } catch (e) { h.undo(); say((e as Error).message); }
    if (!held.current) router.refresh();
    // `staff` is a new function on every render; the token inside it does not change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, say]);
  const hold = useCallback((h: Held) => {
    const prev = held.current;
    if (prev?.key === h.key) { clearTimeout(prev.timer); h = { ...h, undo: prev.undo }; } else if (prev) void commit();
    if (!h.call) { held.current = null; setToast(null); return; }
    held.current = { ...h, timer: window.setTimeout(() => void commit(), WAIT) };
    setToast({ text: h.text, undo: true, n: Date.now() });
  }, [commit]);
  const undo = () => { const h = held.current; if (!h) return; clearTimeout(h.timer); held.current = null; setToast(null); h.undo(); router.refresh(); };
  useEffect(() => {
    if (!toast || toast.undo) return;
    const id = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(id);
  }, [toast]);
  // leaving the page, or going to another app (WhatsApp, the phone), sends the waiting change at once
  useEffect(() => {
    const send = () => {
      const h = held.current;
      if (!h?.call) return;
      clearTimeout(h.timer); held.current = null; setToast(null);
      void fetch('/api/' + h.call[0], { method: 'POST', keepalive: true, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'x-lang': 'ar', 'x-csrf': csrf ?? '' }, body: JSON.stringify(h.call[1]) })
        .then((r) => r.json()).then((j) => { if (!j.ok) { h.undo(); say(j.error?.message ?? 'ما تسجلاتش، عاودها'); } router.refresh(); }).catch(() => { h.undo(); say('ما تسجلاتش، عاودها'); });
    };
    const hide = () => { if (document.hidden) send(); };
    addEventListener('pagehide', send); document.addEventListener('visibilitychange', hide);
    return () => { removeEventListener('pagehide', send); document.removeEventListener('visibilitychange', hide); };
  }, [csrf, router, say]);

  // a new order while the panel is open: the page brings it in by itself
  const seen = useRef(pulse?.ordersNew ?? null);
  useEffect(() => {
    const n = p?.ordersNew ?? null;
    if (n != null && seen.current != null && n > seen.current && !held.current) { say('وصل طلب جديد'); router.refresh(); }
    seen.current = n;
  }, [p?.ordersNew, router, say]);

  useEffect(() => setMore(false), [path]);
  // the working pages choose their own perfume; every other page has one of its own
  useEffect(() => {
    if (root.current?.querySelector('main .lp-live')) return;
    scene(looks[[...path].reduce((a, c) => a + c.charCodeAt(0), 0) % looks.length], 1, true);
  }, [path, looks, scene]);

  const all = nav.flatMap((g) => g.items);
  const main = MAIN.filter(([h]) => h === '/admin' || all.some((i) => i.href === h));
  const rest = nav.map((g) => ({ ...g, items: g.items.filter((i) => !MAIN.some(([h]) => h === i.href)) })).filter((g) => g.items.length);
  const here = (h: string) => (h === '/admin' ? path === '/admin' : path === h || path.startsWith(h + '/'));
  const count = (h: string) => { const b = BADGE[h]; return b && p ? ((p[b.k] as number | null) ?? 0) : 0; };
  const restCount = rest.flatMap((g) => g.items).filter((i) => i.href !== '/admin/inventory').reduce((a, i) => a + count(i.href), 0);
  const openAsk = useCallback((a: Ask) => { ask.current = a; setAsked((n) => n + 1); if (path !== '/admin/catalog' || location.search) router.push('/admin/catalog'); }, [path, router]);

  const live = useMemo<Live>(() => ({ scene, hold, say, waiting: () => !!held.current, ask, asked }), [scene, hold, say, asked]);
  const first = looks[0];
  return (
    <Ctx.Provider value={live}>
      <div className="admin ad lp" dir="rtl" ref={root} style={{ '--t': first.t, '--a': first.a } as React.CSSProperties}>
        <div className="lp-stage" ref={stage} aria-hidden="true" />
        <header className="lp-head">
          <Link href="/admin" className="lp-logo" aria-label="اليوم"><img src="/brand/arzen-logo.png" alt="ARZEN" width={1200} height={330} /></Link>
          <nav className="lp-nav" aria-label="القائمة">
            {main.map(([h, l]) => { const n = h === '/admin/catalog' ? 0 : count(h); return <Link key={h} href={h} aria-current={here(h) ? 'page' : undefined}>{l}{n > 0 && <b title={BADGE[h]?.t}>{n}</b>}</Link>; })}
            <button type="button" aria-expanded={more} aria-current={!more && !main.some(([h]) => here(h)) ? 'page' : undefined} onClick={() => setMore((v) => !v)}>المزيد{restCount > 0 && <b title="رسائل وطلبات كتسنى">{restCount}</b>}</button>
          </nav>
          <Command nav={all} onAsk={openAsk} />
        </header>
        {more && <More groups={rest} looks={looks} count={count} here={here} name={name} close={() => setMore(false)} />}
        <main id="main">{children}</main>
        <div className="lp-toast" role="status" hidden={!toast} key={toast?.n}>{toast && <><span>{toast.text}</span>{toast.undo && <button type="button" onClick={undo}>رجّعها</button>}</>}</div>
      </div>
    </Ctx.Provider>
  );
}

/** What is waiting behind a daily page, said in words on its picture. */
const WAITING: Record<string, string> = { '/admin/shipping': 'كتسنى تخرج', '/admin/support': 'كتسنى الجواب', '/admin/inventory': 'قرب يسالي' };
/** «المزيد»: the daily pages as pictures, then every other page with one line that says what is inside. */
function More({ groups, looks, count, here, name, close }: { groups: Group[]; looks: Look[]; count: (h: string) => number; here: (h: string) => boolean; name: string; close: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ani(box.current, [{ opacity: 0, transform: 'translateY(-14px)' }, {}], { duration: 320 });
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const daily = groups.find((g) => g.group === DAILY)?.items ?? [];
  const cur = (h: string) => (here(h) ? 'page' as const : undefined);
  return <>
    <button type="button" className="lp-veil" aria-label="سد القائمة" onClick={close} />
    <div className="lp-more" ref={box}>
      {daily.length > 0 && <div className="lp-daily">{daily.map((i, k) => {
        const look = looks[Math.floor((k * looks.length) / daily.length)], n = WAITING[i.href] ? count(i.href) : 0;
        return <Link key={i.href} href={i.href} onClick={close} aria-current={cur(i.href)} style={{ '--c': look.t } as React.CSSProperties}><Pic look={look} size={384} /><span><strong>{i.label}</strong><small>{n > 0 ? <><b>{n}</b> {WAITING[i.href]}</> : i.hint}</small></span></Link>;
      })}</div>}
      <div className="lp-rest">{groups.filter((g) => g.group !== DAILY).map((g) => <section key={g.group}><h2>{g.group}</h2>{g.items.map((i) => <Link key={i.href} href={i.href} onClick={close} aria-current={cur(i.href)}><strong>{i.label}</strong><small>{i.hint}</small></Link>)}</section>)}</div>
      <footer><Link href="/admin/account" onClick={close} aria-current={cur('/admin/account')}>حسابي{name && ` (${name})`}</Link><Link href="/" target="_blank" onClick={close}>شوف الموقع كيفما كيشوفو الزبون</Link></footer>
    </div>
  </>;
}

type Row = { key: string; look: Look | null; title: string; sub: string; ltr?: boolean; run: () => void };
/** «قول شنو بغيتي»: a perfume, a perfume and its new price, a customer, a city, an order number or a page. */
function Command({ nav, onAsk }: { nav: Item[]; onAsk: (a: Ask) => void }) {
  const staff = useStaffApi(), router = useRouter();
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<{ q: string; list: Hit[] } | null>(null);
  const [pick, setPick] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const { text, priceMinor } = normalizeSearch(q);
  useEffect(() => {
    if (text.length < 2) return;
    let stop = false;
    const id = setTimeout(async () => { try { const list = await staff('GET', 'admin/live/find', { q: text }) as Hit[]; if (!stop) setHits({ q: text, list }); } catch { if (!stop) setHits({ q: text, list: [] }); } }, 180);
    return () => { stop = true; clearTimeout(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  const go = (href: string) => () => router.push(href);
  const pages: Row[] = text.length < 2 ? [] : nav.filter((i) => `${i.label} ${i.hint} ${i.also}`.toLowerCase().includes(text.toLowerCase())).slice(0, 3).map((i) => ({ key: i.href, look: null, title: i.label, sub: i.hint, run: go(i.href) }));
  const size = (s?: WallSize) => (s ? `${s.priceMinor != null ? dh(s.priceMinor) : 'بلا ثمن'}، ${left(s.stock)}` : '');
  const found: Row[] = (hits?.q === text ? hits.list : []).map((h) => h.type === 'perfume'
    ? priceMinor && h.sku ? { key: 'p' + h.id, look: h.look, title: `رد الثمن ${dh(priceMinor)}`, sub: `${h.title} · دابا ${h.sku.priceMinor != null ? dh(h.sku.priceMinor) : 'بلا ثمن'}`, run: () => onAsk({ perfume: h.id, priceMinor }) }
      : { key: 'p' + h.id, look: h.look, title: h.title, sub: size(h.sku), ltr: true, run: () => onAsk({ perfume: h.id }) }
    : { key: h.type + h.id, look: h.look, title: h.title, sub: h.sub, run: go(h.type === 'order' ? `/admin/orders?id=${h.id}` : `/admin/customers?id=${h.id}`) });
  const rows = [...found, ...pages], open = text.length > 1, wait = open && hits?.q !== text;
  const run = (r?: Row) => { if (!r) return; setQ(''); setPick(0); input.current?.blur(); r.run(); };
  return (
    <form className="lp-say" role="search" autoComplete="off" onSubmit={(e) => { e.preventDefault(); if (!wait || pages.length) run(rows[pick]); }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setQ(''); }}>
      <input ref={input} value={q} aria-label="قول شنو بغيتي" placeholder="قول شنو بغيتي: emerald 799" onChange={(e) => { setQ(e.target.value); setPick(0); }}
        onKeyDown={(e) => { if (e.key === 'Escape') setQ(''); if (e.key === 'ArrowDown') { e.preventDefault(); setPick((i) => Math.min(rows.length - 1, i + 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setPick((i) => Math.max(0, i - 1)); } }} />
      {open && <div className="lp-hint">
        {rows.map((r, i) => <button key={r.key} type="button" aria-current={i === pick || undefined} onClick={() => run(r)}>{r.look ? <Pic look={r.look} size={256} /> : <i aria-hidden="true" />}<span><b dir={r.ltr ? 'ltr' : undefined}>{r.title}</b><small>{r.sub}</small></span></button>)}
        {!rows.length && <p>{wait ? 'كنقلب…' : 'ما لقيت والو. جرب سمية عطر، زبون، مدينة ولا رقم طلب.'}</p>}
      </div>}
    </form>
  );
}
