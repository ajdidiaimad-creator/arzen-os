import type { Sql } from '@/server/core/db';
import { getConfig } from '@/server/core/config';
import { Act, Btn } from './Act';
import { Table, dt } from './ui';

/** Owner-editable settings block: edit as draft → publish with a reason → full version history with one-click rollback.
 * Used for every setting key (loyalty, referral, checkout, messaging, AI…) so nothing needs a developer. R02.* */
export async function ConfigBlock({ sql, k, title, help }: { sql: Sql; k: string; title: string; help?: string }) {
  const current = await getConfig(sql, k);
  const versions = await sql`SELECT v.version, v.status, v.reason, v.created_at, v.published_at, u.name AS by FROM config_versions v LEFT JOIN users u ON u.id = COALESCE(v.published_by, v.created_by)
    WHERE v.key = ${k} ORDER BY v.version DESC LIMIT 15`;
  const [draft] = await sql`SELECT data FROM config_versions WHERE key = ${k} AND status = 'draft'`;
  return (
    <div className="panel" id={`cfg-${k}`} style={{ marginBottom: 16 }}>
      <h3 style={{ marginTop: 0 }}>{title} <small className="muted" dir="ltr">({k})</small></h3>
      {help && <p className="muted">{help}</p>}
      <Act route="admin/config/draft" fixed={{ key: k }} label="حفظ كمسودة" kind="outline" fields={[
        { name: 'data', label: draft ? 'المسودة الحالية (غير منشورة)' : 'القيم الحالية المنشورة', type: 'json', def: draft?.data ?? current },
        { name: 'reason', label: 'سبب التعديل' },
      ]} />
      {draft && <div style={{ marginTop: 8 }}><Act route="admin/config/publish" fixed={{ key: k }} label="نشر المسودة" confirm="سيُطبّق فورًا على المتجر ونقطة البيع" fields={[{ name: 'reason', label: 'سبب النشر', required: true }]} inline /></div>}
      <details style={{ marginTop: 8 }}>
        <summary className="muted">سجل النسخ ({versions.length})</summary>
        <Table rows={versions as any[]} cols={[['النسخة', (v) => v.version], ['الحالة', (v) => v.status], ['السبب', (v) => v.reason ?? ''], ['بواسطة', (v) => v.by ?? ''], ['التاريخ', (v) => dt(v.published_at ?? v.created_at)],
          ['', (v) => (v.status === 'archived' ? <Btn route="admin/config/rollback" fixed={{ key: k, version: Number(v.version), reason: 'استرجاع من سجل النسخ' }} label="استرجاع" kind="ghost" confirm="استرجاع هذه النسخة" /> : null)]]} empty="القيم الافتراضية — لم تُعدَّل بعد." />
      </details>
    </div>
  );
}
