/**
 * Settings as plain form fields instead of JSON (back office › settings, loyalty, site).
 * The field type comes from the value and from the name: `_minor` is money (typed in MAD, kept in centimes), `_bps` is a percentage.
 * Anything that is not a simple value (a list of objects) stays editable as JSON.
 */
export type CfgField = { path: string[]; type: 'bool' | 'money' | 'percent' | 'number' | 'text' | 'list' | 'numlist' | 'json' };

const NUMBER = /(_days|_hours|_minutes|_seconds|_qty|_ml|_g|_id|_mad|_pct|_number|_points|_required|_attempts|_budget|_per_referrer|_per_customer|slots|points|^radius)$/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function cfgFields(data: Record<string, unknown>, at: string[] = []): CfgField[] {
  return Object.entries(data).flatMap(([k, v]): CfgField[] => {
    const path = [...at, k];
    if (isObj(v) && Object.keys(v).length) return cfgFields(v, path);
    if (typeof v === 'boolean') return [{ path, type: 'bool' }];
    if (Array.isArray(v)) {
      if (/(_ids|_ml)$/.test(k) || (v.length && v.every((x) => typeof x === 'number'))) return [{ path, type: 'numlist' }];
      return [{ path, type: v.length ? (v.every((x) => typeof x === 'string') ? 'list' : 'json') : /(roles|channels|terms|languages|priority)$/.test(k) ? 'list' : 'json' }];
    }
    if (isObj(v)) return [{ path, type: 'json' }];
    if (k.endsWith('_minor')) return [{ path, type: 'money' }];
    if (k.endsWith('_bps') || k === 'bps') return [{ path, type: 'percent' }];
    if (typeof v === 'number' || (v === null && NUMBER.test(k))) return [{ path, type: 'number' }];
    if (v === null && ['friend_discount', 'credit'].includes(k)) return [{ path, type: 'json' }];
    return [{ path, type: 'text' }];
  });
}

export const cfgGet = (data: any, path: string[]) => path.reduce((o, k) => o?.[k], data);

/** What the field shows for a stored value. */
export function cfgShow(type: CfgField['type'], v: any): string {
  if (v == null) return '';
  if (type === 'money' || type === 'percent') return String(Number(v) / 100);
  if (type === 'list' || type === 'numlist') return (v as unknown[]).join(', ');
  if (type === 'json') return JSON.stringify(v, null, 2);
  return String(v);
}

/** The stored value for what was typed; an empty field is «not set» (null). Throws when it is not a valid value. */
export function cfgParse(type: CfgField['type'], raw: string, before: unknown): unknown {
  const s = raw.trim();
  if (type === 'list' || type === 'numlist') {
    const parts = s.split(/[,،\n]/).map((x) => x.trim()).filter(Boolean);
    return type === 'list' ? parts : parts.map((x) => cfgParse('number', x, null));
  }
  if (!s) return type === 'text' && typeof before === 'string' ? '' : null;
  if (type === 'json') return JSON.parse(s);
  if (type === 'text') return s;
  const x = Number(s.replace(',', '.'));
  if (!Number.isFinite(x)) throw new Error(s);
  return type === 'number' ? x : Math.round(x * 100);
}

/** A copy of the settings with one value changed; keys the form does not show are kept. */
export function cfgSet<T>(data: T, path: string[], v: unknown): T {
  if (!path.length) return v as T;
  const [k, ...rest] = path;
  return { ...(data as any), [k]: cfgSet((data as any)?.[k] ?? {}, rest, v) };
}
