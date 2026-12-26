'use client';
import { errorMessage, langOf } from '@/lib/server-messages';

/** Browser → API helper: JSON, same-origin, CSRF header (session token for staff/customers, double-submit cookie for visitors). */
export class ApiError extends Error { constructor(public code: string, message: string, public status: number, public details?: any) { super(message); } }
function cookie(name: string) {
  return document.cookie.split('; ').find((c) => c.startsWith(name + '='))?.split('=')[1] ?? '';
}
export async function api<T = any>(method: 'GET' | 'POST', path: string, body?: any, csrf?: string | null): Promise<T> {
  const url = '/api/' + path + (method === 'GET' && body ? '?' + new URLSearchParams(Object.entries(body).filter(([, v]) => v != null && v !== '').map(([k, v]) => [k, String(v)])) : '');
  // the page's language, so that messages come back in it (the back office is always Arabic)
  const lang = langOf(document.documentElement.lang);
  const res = await fetch(url, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'x-lang': lang, 'x-csrf': csrf ?? decodeURIComponent(cookie('arzen_csrf')) },
    body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined });
  const j = await res.json().catch(() => ({ ok: false, error: { code: 'network', message: errorMessage('تعذر الاتصال بالخادم', lang) } }));
  if (!j.ok) throw new ApiError(j.error?.code ?? 'error', j.error?.message ?? (lang === 'ar' ? 'خطأ' : lang === 'fr' ? 'Erreur' : 'Error'), res.status, j.error?.details);
  return j.data as T;
}
export const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
