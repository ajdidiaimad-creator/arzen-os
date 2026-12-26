'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { track } from './Tracker';
import { api } from './api';

export function AddToCart({ skuId, flashCampaignId, label, addedLabel, disabled, small, icon, text }: { text?: string; skuId: number; flashCampaignId?: number | null; label: string; addedLabel: string; disabled?: boolean; small?: boolean; icon?: boolean }) {
  const [state, setState] = useState<'idle' | 'busy' | 'ok' | 'err'>('idle');
  const [msg, setMsg] = useState('');
  const router = useRouter();
  async function add() {
    setState('busy');
    try {
      const cart = await api('GET', 'cart');
      const existing = cart?.items?.find((i: any) => i.skuId === skuId)?.qty ?? 0;
      await api('POST', 'cart/line', { skuId, qty: existing + 1, flashCampaignId: flashCampaignId ?? null });
      track('add_to_cart', { skuId });
      setState('ok'); router.refresh();
      setTimeout(() => setState('idle'), 1800);
    } catch (e: any) { setState('err'); setMsg(e.message); }
  }
  return (
    <span className="stack" style={{ gap: 4 }}>
      <button type="button" className={`btn ${icon ? 'btn-outline btn-sm' : 'btn-gold'} ${small ? 'btn-sm' : ''}`} onClick={add} disabled={disabled || state === 'busy'} aria-label={label}>
        {icon ? (state === 'ok' ? <span aria-hidden>✓</span> : <CartIcon />) : <><CartIcon /> {state === 'ok' ? addedLabel : text ?? label}</>}
      </button>
      <span aria-live="polite" className="sr">{state === 'ok' ? addedLabel : ''}</span>
      {state === 'err' && <span className="alert alert-error" role="alert">{msg}</span>}
    </span>
  );
}
export function CartIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M5.5 8.5h13l-.9 10.2a2 2 0 0 1-2 1.8H8.4a2 2 0 0 1-2-1.8L5.5 8.5Z" /><path d="M9 10.5V7a3 3 0 0 1 6 0v3.5" /><path d="M9.5 14.5a2.5 2.5 0 0 0 5 0" /></svg>;
}
