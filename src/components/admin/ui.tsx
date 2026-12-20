/** Server-side display helpers for back-office pages. */
import Link from 'next/link';
export const mad = (minor: number | string | null | undefined) => (minor == null ? '—' : ((Number(minor) || 0) / 100 + 0).toLocaleString('en-US', { minimumFractionDigits: Number(minor) % 100 ? 2 : 0, maximumFractionDigits: 2 }) + ' د');
export const dt = (d: any) => (d ? new Date(d).toLocaleString('fr-MA', { timeZone: 'Africa/Casablanca', dateStyle: 'short', timeStyle: 'short' }) : '—');
export const day = (d: any) => (d ? new Date(d).toLocaleDateString('fr-MA', { timeZone: 'Africa/Casablanca' }) : '—');

export function Table({ cols, rows, empty = 'لا توجد بيانات بعد' }: { cols: (string | [string, (r: any) => React.ReactNode])[]; rows: any[]; empty?: string }) {
  if (!rows.length) return <p className="muted">{empty}</p>;
  return (
    <div style={{ overflowX: 'auto' }}>
      <table className="table">
        <thead><tr>{cols.map((c) => <th key={Array.isArray(c) ? c[0] : c}>{Array.isArray(c) ? c[0] : c}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={r.id ?? i}>{cols.map((c) => <td key={Array.isArray(c) ? c[0] : c}>{Array.isArray(c) ? c[1](r) : String(r[c] ?? '—')}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
export function Section({ title, id, children, actions }: { title: string; id?: string; children: React.ReactNode; actions?: React.ReactNode }) {
  return <section className="panel stack" id={id} style={{ marginBottom: 16 }}><div className="row between"><h2 style={{ margin: 0, fontSize: 18 }}>{title}</h2>{actions}</div>{children}</section>;
}
export function Tabs({ base, tabs, current }: { base: string; tabs: [string, string][]; current: string }) {
  return <nav className="chips" style={{ marginBottom: 14 }}>{tabs.map(([k, l]) => <Link key={k} href={`${base}?tab=${k}`} className={`chip ${current === k ? 'on' : ''}`}>{l}</Link>)}</nav>;
}
export function Blocked({ what, needs, manual }: { what: string; needs: string; manual?: string }) {
  return <div className="alert alert-warn"><b>BLOCKED — {what}</b><div>يحتاج: {needs}</div>{manual && <div>البديل اليدوي: {manual}</div>}</div>;
}
