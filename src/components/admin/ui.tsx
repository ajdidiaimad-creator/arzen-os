/** Server-side display helpers for back-office pages. */
import Link from 'next/link';
export const mad = (minor: number | string | null | undefined) => (minor == null ? '—' : ((Number(minor) || 0) / 100 + 0).toLocaleString('en-US', { minimumFractionDigits: Number(minor) % 100 ? 2 : 0, maximumFractionDigits: 2 }) + ' د');
export const dt = (d: any) => (d ? new Date(d).toLocaleString('fr-MA', { timeZone: 'Africa/Casablanca', dateStyle: 'short', timeStyle: 'short' }) : '—');
export const day = (d: any) => (d ? new Date(d).toLocaleDateString('fr-MA', { timeZone: 'Africa/Casablanca' }) : '—');

/** A column given by its database name still reads in Arabic. */
const HEAD: Record<string, string> = { name: 'الاسم', name_ar: 'الاسم بالعربية', name_latin: 'الاسم باللاتينية', branch: 'الفرع', city: 'المدينة', district: 'الحي', country: 'البلد', action: 'العملية', kind: 'النوع', type: 'النوع', status: 'الحالة', code: 'الرمز', channel: 'القناة', email: 'البريد', number: 'الرقم', reason: 'السبب', reference: 'المرجع', source: 'المصدر', tier: 'المستوى', title: 'العنوان', subject: 'الموضوع', supplier: 'المورد', carrier: 'شركة التوصيل', category: 'الفئة', currency: 'العملة', description: 'الوصف', details: 'التفاصيل', platform: 'المنصة', priority: 'الأولوية', purpose: 'الغرض', clicks: 'النقرات', purchases: 'المشتريات', sessions: 'الزيارات', samples: 'العينات', bottle: 'القارورة', decant: 'التقسيمة', format: 'الشكل', metric: 'المؤشر', target: 'الهدف', target_path: 'الرابط', basis: 'الأساس', memo: 'البيان', payment_terms: 'شروط الدفع', delivery_terms: 'شروط التسليم', qc_status: 'الفحص', template_code: 'القالب', failed_logins: 'محاولات فاشلة', variant: 'النسخة', utm_source: 'مصدر الحملة', utm_medium: 'وسيلة الحملة', utm_campaign: 'اسم الحملة' };
export function Table({ cols, rows, empty = 'لا توجد بيانات بعد' }: { cols: (string | [string, (r: any) => React.ReactNode])[]; rows: any[]; empty?: string }) {
  if (!rows.length) return <p className="muted">{empty}</p>;
  return (
    <div style={{ overflowX: 'auto' }}>
      <table className="table">
        <thead><tr>{cols.map((c, k) => <th key={k}>{Array.isArray(c) ? HEAD[c[0]] ?? c[0] : HEAD[c] ?? c}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{cols.map((c, k) => <td key={k}>{Array.isArray(c) ? c[1](r) : String(r[c] ?? '—')}</td>)}</tr>)}</tbody>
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
