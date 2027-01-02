'use client';
/** Media upload (bytes are type-checked on the server; alt text is required for public images). Optionally attaches to a product. */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useStaffApi } from './Act';

export function Upload({ productId, name, csrf, label = 'رفع صورة' }: { productId?: number; name?: { ar: string; fr: string }; csrf: string | null; label?: string }) {
  const call = useStaffApi();
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      const res = await fetch('/api/upload', { method: 'POST', body: new FormData(e.currentTarget), headers: { 'x-csrf': csrf ?? '' }, credentials: 'same-origin' });
      const j = await res.json();
      if (!j.ok) throw new Error(j.error?.message ?? 'خطأ');
      const put: any = productId ? await call('POST', 'admin/products/media', { productId, mediaId: j.data.id }) : null;
      setMsg({ ok: true, t: `تم الرفع (#${j.data.id}) ${j.data.width ? `${j.data.width}×${j.data.height}` : ''}${put?.white === true ? ' · تقادات على خلفية بيضاء بحال باقي المنتجات' : put?.white === false ? ' · الخلفية ديال هاد الصورة ماشي بيضاء، تزادت كيفما هي. للصورة الرئيسية استعمل صورة بخلفية بيضاء' : ''}` }); (e.target as HTMLFormElement).reset(); router.refresh();
    } catch (x: any) { setMsg({ ok: false, t: x.message }); }
    setBusy(false);
  }
  return (
    <form className="stack" onSubmit={submit} style={{ gap: 8 }}>
      <div className="form-grid">
        <label className="field">الملف<input className="input" type="file" name="file" required accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,application/pdf" /></label>
        <label className="field">النص البديل (عربي)<input className="input" name="altAr" defaultValue={name?.ar} /></label>
        <label className="field">النص البديل (فرنسي)<input className="input" name="altFr" defaultValue={name?.fr} /></label>
        <label className="field">الترخيص/المصدر<input className="input" name="licenseNote" placeholder="صورة رسمية من العلامة / تصوير ARZEN" /></label>
      </div>
      <button className="btn btn-outline btn-sm" disabled={busy} style={{ justifySelf: 'start' }}>{busy ? '…' : label}</button>
      {msg && <div className={`alert ${msg.ok ? 'alert-ok' : 'alert-error'}`} role="status">{msg.t}</div>}
    </form>
  );
}
