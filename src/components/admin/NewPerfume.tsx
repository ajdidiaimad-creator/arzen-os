'use client';
/** A new perfume with its pictures in one step: the perfume is created as a draft, then each picture is uploaded and put on it, in order. */
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Act, useCsrf, useStaffApi, type Field } from './Act';
import { useLive } from './live/LiveShell';

type Shot = { id: number; file: File; url: string };
const TYPES = 'image/jpeg,image/png,image/webp,image/avif', MAX = 8;

export function NewPerfume({ fields }: { fields: Field[] }) {
  const call = useStaffApi(), csrf = useCsrf(), router = useRouter(), live = useLive();
  const [shots, setShots] = useState<Shot[]>([]);
  const [over, setOver] = useState(false), [note, setNote] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const n = useRef(0), all = useRef<Shot[]>([]), names = useRef({ ar: '', fr: '' }), box = useRef<HTMLDivElement>(null);
  all.current = shots;
  useEffect(() => () => all.current.forEach((s) => URL.revokeObjectURL(s.url)), []);

  function add(files: Iterable<File>) {
    const list = [...files], ok = list.filter((f) => TYPES.split(',').includes(f.type));
    const room = MAX - shots.length;
    setNote(ok.length < list.length ? 'التصويرة خاصها تكون JPG، PNG، WebP ولا AVIF.' : ok.length > room ? `${MAX} تصاور على الأكثر.` : null);
    setShots([...shots, ...ok.slice(0, room).map((file) => ({ id: ++n.current, file, url: URL.createObjectURL(file) }))]);
  }
  const drop = (id: number) => setShots((l) => l.filter((s) => { if (s.id === id) URL.revokeObjectURL(s.url); return s.id !== id; }));
  const first = (id: number) => setShots((l) => [...l.filter((s) => s.id === id), ...l.filter((s) => s.id !== id)]);

  async function created(r: { productId: number }) {
    setBusy(true);
    const failed: string[] = [];
    // one after the other: the first one stays the main picture
    for (const s of shots) {
      try {
        const f = new FormData();
        f.set('file', s.file); f.set('altAr', names.current.ar); f.set('altFr', names.current.fr);
        const res = await fetch('/api/upload', { method: 'POST', body: f, headers: { 'x-csrf': csrf ?? '' }, credentials: 'same-origin' });
        const j = await res.json();
        if (!j.ok) throw new Error(j.error?.message);
        await call('POST', 'admin/products/media', { productId: r.productId, mediaId: j.data.id });
      } catch (e) { failed.push(`${s.file.name}${(e as Error).message ? ` (${(e as Error).message})` : ''}`); }
    }
    live.say(failed.length ? `العطر تزاد، ولكن هاد التصاور ما طلعوش: ${failed.join('، ')}. عاودهم من هنا.` : shots.length ? 'العطر تزاد بالتصاور ديالو، ومازال مخبي حتى تنشرو' : 'العطر تزاد بلا تصويرة، ومازال مخبي');
    router.push(`/admin/catalog?p=${r.productId}&pane=${failed.length || !shots.length ? 'photo' : 'info'}`);
  }
  return (
    <div className="stack" ref={box} onSubmitCapture={() => { const v = (k: string) => box.current?.querySelector<HTMLInputElement>(`[name="${k}"]`)?.value ?? ''; names.current = { ar: v('product.nameAr'), fr: v('product.nameFr') }; }}>
      <div className={`np${over ? ' on' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); if (!busy) add(e.dataTransfer.files); }}>
        {shots.map((s, i) => <figure key={s.id}><img src={s.url} alt={`تصويرة ${i + 1}`} /><figcaption>{i === 0 ? <b>الرئيسية</b> : <button type="button" disabled={busy} onClick={() => first(s.id)}>ردها الرئيسية</button>}<button type="button" disabled={busy} onClick={() => drop(s.id)} aria-label={`حيد تصويرة ${i + 1}`}>حيد</button></figcaption></figure>)}
        {shots.length < MAX && <label className="np-add"><input type="file" accept={TYPES} multiple disabled={busy} onChange={(e) => { add(e.target.files ?? []); e.target.value = ''; }} /><b>{shots.length ? 'زيد تصويرة أخرى' : 'زيد تصاور العطر'}</b><small>ضغط هنا ولا جرّ التصاور. الأحسن خلفية بيضاء.</small></label>}
      </div>
      {note && <div className="alert alert-warn" role="alert">{note}</div>}
      <fieldset disabled={busy} className="np-f"><Act route="admin/products" label="زيد العطر" fields={fields} onDone={(r) => void created(r)} resultView={() => <p role="status">{shots.length ? 'كنطلعو التصاور…' : 'تزاد العطر…'}</p>} /></fieldset>
    </div>
  );
}
