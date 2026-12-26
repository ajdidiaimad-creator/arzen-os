'use client';
/** One settings block as a form: every value in its own field, saved as a draft. The raw JSON stays available for special cases. */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useStaffApi } from './Act';
import { cfgFields, cfgGet, cfgParse, cfgSet, cfgShow, type CfgField } from '@/lib/config-form';
import { CFG_LABELS, CFG_OPTIONS } from '@/lib/config-labels';

export function ConfigForm({ k, data, hidden = [], isDraft }: { k: string; data: Record<string, any>; /** settings nothing reads yet: kept as they are, not offered */ hidden?: string[]; isDraft: boolean }) {
  const call = useStaffApi();
  const router = useRouter();
  const [raw, setRaw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const fields = cfgFields(data).filter((f) => !hidden.includes(f.path.join('.')) && !hidden.includes(f.path[0]));
  const name = (key: string, whole: string) => CFG_LABELS[`${k}.${whole}`] ?? CFG_LABELS[key] ?? key;
  const label = (f: CfgField) => name(f.path[f.path.length - 1], f.path.join('.'));
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setMsg(null);
    const form = new FormData(e.currentTarget);
    try {
      let next: any = data;
      if (raw) next = JSON.parse(String(form.get('raw')));
      else for (const f of fields) {
        const id = f.path.join('.');
        try { next = cfgSet(next, f.path, f.type === 'bool' ? form.get(id) === 'on' : cfgParse(f.type, String(form.get(id) ?? ''), cfgGet(data, f.path))); }
        catch { throw new Error(`قيمة غير صحيحة: ${label(f)}`); }
      }
      await call('POST', 'admin/config/draft', { key: k, data: next, reason: String(form.get('__reason') ?? '') || undefined });
      setMsg({ ok: true, t: 'تسجلات المسودة ✓ باش تبان فالمتجر خاصك تنشرها' }); router.refresh();
    } catch (x: any) { setMsg({ ok: false, t: x instanceof SyntaxError ? 'JSON غير صالح' : x.message }); }
    setBusy(false);
  }
  const input = (f: CfgField) => {
    const id = f.path.join('.'), v = cfgGet(data, f.path);
    if (f.type === 'bool') return <label key={id} className="check"><input type="checkbox" name={id} defaultChecked={v} /> {label(f)}</label>;
    const opts = CFG_OPTIONS[`${k}.${id}`];
    const unit = f.type === 'money' ? ' (درهم)' : f.type === 'percent' ? ' (%)' : f.type === 'list' || f.type === 'numlist' ? ' (مفصولة بفاصلة)' : '';
    return <label key={id} className="field" style={f.type === 'json' ? { gridColumn: '1 / -1' } : undefined}><span>{label(f)}<small className="muted">{unit}</small></span>
      {opts ? <select className="input" name={id} defaultValue={v ?? ''}>{!opts.some(([o]) => o === v) && <option value={v ?? ''}>{v ?? '—'}</option>}{opts.map(([o, l]) => <option key={o} value={o}>{l}</option>)}</select>
        : f.type === 'json' ? <textarea className="input" name={id} rows={4} dir="ltr" defaultValue={cfgShow(f.type, v)} style={{ fontFamily: 'monospace', fontSize: 13 }} />
          : <input className="input" name={id} defaultValue={cfgShow(f.type, v)} dir="auto" inputMode={['money', 'percent', 'number'].includes(f.type) ? 'decimal' : undefined} placeholder={v == null ? 'غير محدد' : undefined} />}</label>;
  };
  // values of the same group stay together under its name
  const top = fields.filter((f) => f.path.length === 1), groups = [...new Set(fields.filter((f) => f.path.length > 1).map((f) => f.path.slice(0, -1).join('.')))];
  return (
    <form className="stack" onSubmit={save} key={JSON.stringify(data)}>
      {isDraft && <div className="alert alert-warn">هادي مسودة مازال ما تنشراتش</div>}
      {raw ? <label className="field">القيم (JSON)<textarea className="input" name="raw" rows={12} dir="ltr" defaultValue={JSON.stringify(data, null, 2)} style={{ fontFamily: 'monospace', fontSize: 13 }} /></label> : <>
        {top.length > 0 && <div className="form-grid">{top.map(input)}</div>}
        {groups.map((g) => <fieldset key={g} className="cf-sub"><legend>{name(g.split('.').at(-1)!, g)}</legend><div className="form-grid">{fields.filter((f) => f.path.length > 1 && f.path.slice(0, -1).join('.') === g).map(input)}</div></fieldset>)}
      </>}
      <label className="field">سبب التعديل<input className="input" name="__reason" maxLength={200} /></label>
      <div className="row"><button className="btn btn-outline btn-sm" disabled={busy}>{busy ? '…' : 'حفظ كمسودة'}</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setRaw(!raw)}>{raw ? 'رجوع للخانات' : 'متقدم (JSON)'}</button></div>
      {msg && <div className={`alert ${msg.ok ? 'alert-ok' : 'alert-error'}`} role="status">{msg.t}</div>}
    </form>
  );
}
