'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { track } from './Tracker';
import { api } from './api';
import { Sym } from './Glass';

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
        {icon ? <CartIcon /> : <><CartIcon /> {state === 'ok' ? addedLabel : text ?? label}</>}
      </button>
      <span aria-live="polite" className="sr">{state === 'ok' ? addedLabel : ''}</span>
      {state === 'err' && <span className="alert alert-error" role="alert">{msg}</span>}
    </span>
  );
}
export function CartIcon() {
  return <Sym k="bag" size={20} />;
}
