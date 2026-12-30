'use client';
/** First-party funnel events + Web Vitals (R28.04–R28.05, R31). The store asks nothing on arrival (ADR-144):
 * events are sent only for visitors who accepted before the question was removed, until their cookie ends. */
import { useEffect } from 'react';

const COOKIE = 'arzen_consent';
function getCookie(n: string) { return typeof document === 'undefined' ? '' : decodeURIComponent(document.cookie.split('; ').find((c) => c.startsWith(n + '='))?.split('=')[1] ?? ''); }
function setCookie(n: string, v: string, days: number) { document.cookie = `${n}=${encodeURIComponent(v)}; Path=/; Max-Age=${days * 86400}; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`; }
const hasAnalytics = () => /a1/.test(getCookie(COOKIE));
function sid() {
  let s = getCookie('arzen_sid');
  if (!s) { s = crypto.randomUUID(); setCookie('arzen_sid', s, 1); }
  return s;
}
function utm() {
  const p = new URLSearchParams(location.search);
  const o: Record<string, string> = {};
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) { const v = p.get(k); if (v) o[k] = v; }
  return o;
}
function post(path: string, body: any) {
  const csrf = getCookie('arzen_csrf');
  fetch('/api/' + path, { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json', 'x-csrf': csrf }, body: JSON.stringify(body) }).catch(() => {});
}

export function track(type: 'session_start' | 'product_view' | 'add_to_cart' | 'checkout_start' | 'search' | 'flash_view' | 'quiz_complete', extra: { productId?: number; skuId?: number } = {}) {
  if (typeof window === 'undefined' || !hasAnalytics()) return;
  post('events', { eventId: crypto.randomUUID(), sessionKey: sid(), type, ...extra, utm: utm() });
}

function vitals() {
  if (!('PerformanceObserver' in window)) return;
  const send = (metric: string, value: number) => post('vitals', { path: location.pathname, metric, value: Math.round(value * 1000) / 1000, device: innerWidth < 760 ? 'mobile' : 'desktop' });
  let lcp = 0, cls = 0, inp = 0;
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true }); } catch {}
  try { new PerformanceObserver((l) => { for (const e of l.getEntries() as any[]) if (!e.hadRecentInput) cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); } catch {}
  try { new PerformanceObserver((l) => { for (const e of l.getEntries() as any[]) inp = Math.max(inp, e.duration); }).observe({ type: 'event', buffered: true, durationThreshold: 40 } as any); } catch {}
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { if (lcp) send('LCP', lcp); send('CLS', cls); if (inp) send('INP', inp); } }, { once: true });
}

export function Tracker() {
  useEffect(() => {
    if (!hasAnalytics()) return;
    if (!sessionStorage.getItem('arzen_started')) { sessionStorage.setItem('arzen_started', '1'); track('session_start'); }
    vitals();
  }, []);
  return null;
}
