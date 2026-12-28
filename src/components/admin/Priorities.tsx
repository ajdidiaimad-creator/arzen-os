'use client';
/**
 * «أولويات اليوم»: live tasks sorted by urgency, each with its animated icon, count, why, and a button to the page
 * that does it. «لغدا» sets a task aside on this device until tomorrow (it comes back if it is still there).
 */
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { LuxIcon } from './LuxIcons';
import type { Task } from '@/server/ai/service';

const LEVEL = { now: 'دابا', today: 'اليوم', soon: 'هاد السيمانة' } as const;
const LUX: Record<string, string> = { chat: 'support', settings: 'reports' };
const day = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Casablanca' });

export function Priorities({ tasks, total }: { tasks: Task[]; total: number }) {
  const [later, setLater] = useState<string[]>([]);
  useEffect(() => {
    try { const v = JSON.parse(localStorage.getItem('arzen-later') ?? '{}'); setLater(v.d === day() ? v.k ?? [] : []); } catch { /* fresh start */ }
  }, []);
  const putOff = (k: string) => { const n = [...later, k]; setLater(n); try { localStorage.setItem('arzen-later', JSON.stringify({ d: day(), k: n })); } catch { /* private mode */ } };
  const list = tasks.filter((t) => !later.includes(t.key));
  const urgent = list.filter((t) => t.level === 'now').length;
  return (
    <section className="hx-card pr">
      <div className="pr-h">
        <div><h2>أولويات اليوم</h2><small>{list.length ? `${list.length} ${list.length === 1 ? 'حاجة' : list.length <= 10 ? 'حوايج' : 'حاجة'}${urgent ? ` · ${urgent} خاصهم دابا` : ''}` : 'من البيانات الحقيقية ديال المتجر'}</small></div>
        {later.length > 0 && <button type="button" className="pr-back" onClick={() => { setLater([]); try { localStorage.removeItem('arzen-later'); } catch { /* */ } }}>رجّع اللي خليتي لغدا ({later.length})</button>}
      </div>
      {list.length === 0 ? (
        <div className="pr-done">
          <span className="pr-done-med" aria-hidden="true"><svg viewBox="0 0 64 64" width="56" height="56"><circle cx="32" cy="32" r="24" fill="none" stroke="#C9A15E" strokeWidth="2.5" className="pr-ring" /><path d="M21 33l7 7 15-16" fill="none" stroke="#7A5A2E" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" className="pr-tick" /></svg></span>
          <b>كلشي مزيان اليوم</b>
          <small>{total ? 'خليتي الباقي لغدا.' : 'ما كاين حتى حاجة كتسناك دابا. نهار مبروك!'}</small>
        </div>
      ) : (
        <ol className="pr-list">
          {list.map((t, i) => (
            <li key={t.key} className={`pr-row lv-${t.level}`} style={{ '--i': i } as React.CSSProperties}>
              <span className="pr-ic"><LuxIcon name={LUX[t.icon] ?? t.icon} size={40} /></span>
              <span className="pr-t">
                <span className="pr-top"><span className={`pr-lv lv-${t.level}`}>{LEVEL[t.level]}</span><b>{t.title}</b></span>
                <small>{t.reason}</small>
              </span>
              {t.count != null && <span className="pr-n" title={t.metric}>{t.count}</span>}
              <span className="pr-a">
                <Link href={t.link} className="pr-go">{t.action}<span aria-hidden>←</span></Link>
                <button type="button" className="pr-later" onClick={() => putOff(t.key)} title="خليها لغدا">لغدا</button>
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
