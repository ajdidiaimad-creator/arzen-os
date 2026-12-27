'use client';
/** Back-office building blocks. Every button calls a real API route (same services as the store/POS); errors from the
 * server are shown as-is, success refreshes the server-rendered data. Money fields are typed in MAD and sent as centimes. */
import { createContext, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, newKey } from '../api';

const Csrf = createContext<string | null>(null);
export function StaffProvider({ csrf, children }: { csrf: string | null; children: React.ReactNode }) {
  return <Csrf.Provider value={csrf}>{children}</Csrf.Provider>;
}
export const useCsrf = () => useContext(Csrf);
export function useStaffApi() {
  const csrf = useContext(Csrf);
  return (method: 'GET' | 'POST', path: string, body?: any) => api(method, path, body, csrf);
}

export type Field = {
  name: string; label: string;
  type?: 'text' | 'number' | 'money' | 'select' | 'textarea' | 'date' | 'datetime' | 'checkbox' | 'json' | 'list' | 'password' | 'email' | 'idlist' | 'color' | 'media';
  options?: (string | [string | number, string])[]; required?: boolean; def?: any; placeholder?: string; help?: string; min?: number; max?: number; wide?: boolean;
};

function toBody(fields: Field[], f: FormData, fixed: Record<string, any>) {
  // a deep copy: nested values of one submit must not stay for the next one
  const out: Record<string, any> = structuredClone(fixed);
  for (const fl of fields) {
    const raw = f.get(fl.name);
    const v = typeof raw === 'string' ? raw.trim() : raw;
    const set = (val: any) => {
      // dotted names build nested objects: "product.nameAr"
      const parts = fl.name.split('.');
      let o = out;
      for (const p of parts.slice(0, -1)) o = o[p] ??= {};
      o[parts[parts.length - 1]] = val;
    };
    if (fl.type === 'checkbox') { set(f.get(fl.name) === 'on'); continue; }
    if (v === '' || v == null) { if (fl.required) set(undefined); continue; }
    if (fl.type === 'number' || fl.type === 'media') set(Number(v));
    else if (fl.type === 'money') set(Math.round(Number(String(v).replace(',', '.')) * 100));
    else if (fl.type === 'json') set(JSON.parse(String(v)));
    else if (fl.type === 'list') set(String(v).split(/[,،\n]/).map((s) => s.trim()).filter(Boolean));
    else if (fl.type === 'idlist') set(String(v).split(/[,،\s]+/).map(Number).filter((n) => n > 0));
    else if (fl.type === 'datetime') set(new Date(String(v)).toISOString());
    else set(v);
  }
  return out;
}

/** A form bound to one API route. `confirm` adds a second explicit step for irreversible or outward-facing actions. */
export function Act({ route, fields = [], fixed = {}, label, confirm, kind = 'gold', inline, onDone, idem, resultView, small }: {
  route: string; fields?: Field[]; fixed?: Record<string, any>; label: string; confirm?: string; kind?: 'gold' | 'outline' | 'ghost' | 'danger'; inline?: boolean;
  onDone?: (r: any) => void; idem?: boolean; resultView?: (r: any) => React.ReactNode; small?: boolean;
}) {
  const call = useStaffApi();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<any>(undefined);
  const [armed, setArmed] = useState(false);
  const [key, setKey] = useState(newKey);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (confirm && !armed) { setArmed(true); return; }
    setBusy(true); setErr(null); setRes(undefined);
    try {
      const body = toBody(fields, new FormData(e.currentTarget), idem ? { ...fixed, idempotencyKey: key } : fixed);
      const [method, path] = route.includes(' ') ? (route.split(' ') as ['GET' | 'POST', string]) : (['POST', route] as const);
      const r = await call(method, path, body);
      setRes(r); setArmed(false); setKey(newKey());
      onDone?.(r);
      router.refresh();
    } catch (x: any) {
      setErr(x instanceof SyntaxError ? 'JSON غير صالح' : (x.details?.length && Array.isArray(x.details) ? `${x.message}: ${x.details.map((d: any) => d.path ?? d.message ?? JSON.stringify(d)).join(' · ')}` : x.message));
    }
    setBusy(false);
  }
  const btn = `btn btn-${kind} ${small || inline ? 'btn-sm' : ''}`;
  return (
    <form onSubmit={submit} className={inline ? 'row' : 'stack'} style={inline ? { gap: 6 } : { gap: 10 }}>
      {fields.length > 0 && <div className={inline ? 'row' : 'form-grid'} style={inline ? { gap: 6 } : undefined}>
        {fields.map((fl) => <FieldInput key={fl.name} f={fl} inline={inline} />)}
      </div>}
      <div className="row" style={{ gap: 6 }}>
        <button className={armed ? 'btn btn-danger btn-sm' : btn} disabled={busy}>{busy ? '…' : armed ? `${confirm} — تأكيد` : label}</button>
        {armed && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setArmed(false)}>إلغاء</button>}
      </div>
      {err && <div className="alert alert-error" role="alert">{err}</div>}
      {res !== undefined && (resultView ? resultView(res) : <Result r={res} />)}
    </form>
  );
}

function FieldInput({ f, inline }: { f: Field; inline?: boolean }) {
  const common = { name: f.name, required: f.required, placeholder: f.placeholder, className: 'input', 'aria-label': f.label } as const;
  let el: React.ReactNode;
  if (f.type === 'select') el = <select {...common} defaultValue={f.def ?? ''}>{!f.required && <option value="">—</option>}{(f.options ?? []).map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return <option key={String(v)} value={v}>{l}</option>; })}</select>;
  else if (f.type === 'textarea' || f.type === 'json') el = <textarea {...common} rows={f.type === 'json' ? 8 : 3} defaultValue={f.type === 'json' && f.def != null ? JSON.stringify(f.def, null, 2) : f.def ?? ''} dir={f.type === 'json' ? 'ltr' : undefined} style={f.type === 'json' ? { fontFamily: 'monospace', fontSize: 12 } : undefined} />;
  else if (f.type === 'color') return <ColorField f={f} />;
  else if (f.type === 'media') return <MediaField f={f} />;
  else if (f.type === 'checkbox') return <label className="check"><input type="checkbox" name={f.name} defaultChecked={!!f.def} /> {f.label}</label>;
  else el = <input {...common} type={f.type === 'money' ? 'text' : f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : f.type === 'datetime' ? 'datetime-local' : f.type === 'password' ? 'password' : f.type === 'email' ? 'email' : 'text'}
    inputMode={f.type === 'money' ? 'decimal' : undefined} min={f.min} max={f.max} step={f.type === 'number' ? 'any' : undefined} defaultValue={f.def ?? ''} />;
  if (inline) return <>{el}</>;
  return <label className="field" style={f.wide || f.type === 'json' || f.type === 'textarea' ? { gridColumn: '1 / -1' } : undefined}>{f.label}{f.type === 'money' && <small className="muted"> (درهم)</small>}{el}{f.help && <small className="muted" style={{ fontWeight: 400 }}>{f.help}</small>}</label>;
}

/** A colour: pick it, or type its code. */
function ColorField({ f }: { f: Field }) {
  const [v, setV] = useState(String(f.def ?? ''));
  const ok = /^#[0-9a-f]{6}$/i.test(v);
  return <label className="field">{f.label}<span className="ad-color"><input type="color" value={ok ? v : '#ffffff'} onChange={(e) => setV(e.target.value.toUpperCase())} aria-label={f.label} /><input className="input" name={f.name} dir="ltr" value={v} required={f.required} pattern="#[0-9A-Fa-f]{6}" onChange={(e) => setV(e.target.value)} aria-label={`${f.label}: الرمز`} /></span></label>;
}
/** A picture of the library, chosen by eye instead of by number. */
function MediaField({ f }: { f: Field }) {
  const call = useStaffApi();
  const [v, setV] = useState<number | ''>(f.def ? Number(f.def) : '');
  const [list, setList] = useState<{ id: number; url: string; mime: string; alt_ar: string | null }[] | null>(null);
  const [err, setErr] = useState(false);
  const [open, setOpen] = useState(false);
  const load = () => { if (!list) call('GET', 'admin/media').then(setList, () => setErr(true)); };
  useEffect(() => { if (f.def) load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const cur = list?.find((m) => m.id === v);
  return <div className="field ad-media"><span>{f.label}</span><input type="hidden" name={f.name} value={v} />
    <div className="row">{cur && <img src={cur.url} alt={cur.alt_ar ?? ''} />}<button type="button" className="btn btn-outline btn-sm" aria-expanded={open} onClick={() => { setOpen(!open); load(); }}>{v ? 'بدّل الصورة' : 'اختار صورة'}</button>{v !== '' && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setV('')}>بلا صورة</button>}</div>
    {open && (err ? <small role="alert">ما قدرناش نجيبو الصور. عاود حل الصفحة.</small> : !list ? <small>كنجيبو الصور…</small> : !list.length ? <small>المكتبة خاوية. رفع الصور من «مكتبة الصور».</small> : <div className="ad-media-g">{list.filter((m) => m.mime.startsWith('image/')).map((m) => <button type="button" key={m.id} aria-pressed={m.id === v} aria-label={m.alt_ar ?? `صورة ${m.id}`} onClick={() => { setV(m.id); setOpen(false); }}><img src={m.url} alt="" loading="lazy" /></button>)}</div>)}
  </div>;
}

export function Result({ r }: { r: any }) {
  if (r == null) return <div className="alert alert-ok" role="status">تم ✓</div>;
  if (typeof r !== 'object') return <div className="alert alert-ok" role="status">تم ✓ {String(r)}</div>;
  // open only when there is something to read (an import check, a list); ids alone stay folded
  return <details className="alert alert-ok" open={Array.isArray(r) || 'errors' in r || 'warnings' in r || 'plan' in r}><summary>تم ✓</summary><pre style={{ whiteSpace: 'pre-wrap', fontSize: 12, margin: 0, direction: 'ltr', textAlign: 'left' }}>{JSON.stringify(r, null, 2).slice(0, 4000)}</pre></details>;
}

/** One-click action button (no fields). */
export function Btn(p: { route: string; fixed?: Record<string, any>; label: string; confirm?: string; kind?: 'gold' | 'outline' | 'ghost' | 'danger' }) {
  return <Act {...p} inline small />;
}

/** Download the CSV returned by a report export route. */
export function ExportCsv({ kpi, params, label }: { kpi: string; params: Record<string, string>; label: string }) {
  const call = useStaffApi();
  const [err, setErr] = useState<string | null>(null);
  return (
    <span>
      <button type="button" className="btn btn-outline btn-sm" onClick={async () => {
        setErr(null);
        try {
          const r = await call('GET', 'admin/reports/export', { kpi, ...params });
          const blob = new Blob(['\ufeff' + (r.csv ?? r)], { type: 'text/csv;charset=utf-8' });
          const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = r.filename ?? `${kpi}.csv`; a.click(); URL.revokeObjectURL(a.href);
        } catch (e: any) { setErr(e.message); }
      }}>{label}</button>
      {err && <span className="alert alert-error" role="alert">{err}</span>}
    </span>
  );
}
