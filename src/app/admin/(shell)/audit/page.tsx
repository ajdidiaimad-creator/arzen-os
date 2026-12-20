import { requireStaff } from '@/server/http/admin';
import { Table, Section, Tabs, dt } from '@/components/admin/ui';

/** Security & audit: append-only audit log (who/what/before/after/reason), security alerts, active sessions, failed logins. R03.* R31.* */
export default async function Audit({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; entity?: string; user?: string }> }) {
  const { sql } = await requireStaff('security.audit.view');
  const sp = await searchParams;
  const tab = sp.tab ?? 'log';
  return (
    <>
      <h1>الأمن والتدقيق</h1>
      <Tabs base="/admin/audit" current={tab} tabs={[['log', 'سجل التدقيق'], ['alerts', 'تنبيهات الأمان'], ['sessions', 'الجلسات النشطة'], ['logins', 'محاولات الدخول']]} />
      {tab === 'log' && <Log sql={sql} q={sp.q} entity={sp.entity} />}
      {tab === 'alerts' && <Alerts sql={sql} />}
      {tab === 'sessions' && <Sessions sql={sql} />}
      {tab === 'logins' && <Logins sql={sql} />}
    </>
  );
}

async function Log({ sql, q, entity }: any) {
  const rows = await sql`SELECT a.*, u.name FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_user_id
    WHERE (${q ?? null}::text IS NULL OR a.action ILIKE ${'%' + (q ?? '') + '%'}) AND (${entity ?? null}::text IS NULL OR a.entity = ${entity ?? null})
    ORDER BY a.id DESC LIMIT 300`;
  return (
    <Section title="سجل التدقيق (لا يمكن تعديله أو حذفه)">
      <form className="row"><input type="hidden" name="tab" value="log" /><input className="input" name="q" defaultValue={q ?? ''} placeholder="الإجراء، مثل price أو refund" /><input className="input" name="entity" defaultValue={entity ?? ''} placeholder="الكيان، مثل order" /><button className="btn btn-outline btn-sm">تصفية</button></form>
      <Table rows={rows} cols={[['الوقت', (a) => dt(a.at)], ['المستخدم', (a) => a.name ?? a.actor_kind], 'action', ['الكيان', (a) => `${a.entity} #${a.entity_id ?? ''}`], ['السبب', (a) => a.reason ?? ''], ['قبل → بعد', (a) => <details><summary className="muted">عرض</summary><pre className="code">{JSON.stringify({ before: a.before, after: a.after }, null, 2)}</pre></details>], ['IP', (a) => <span dir="ltr">{a.ip ?? ''}</span>]]} />
    </Section>
  );
}

async function Alerts({ sql }: any) {
  const rows = await sql`SELECT s.*, u.name FROM security_alerts s LEFT JOIN users u ON u.id = s.subject_user_id ORDER BY s.id DESC LIMIT 200`;
  return <Section title="تنبيهات الأمان (خصومات غير عادية، إلغاءات، فروق صندوق، محاولات دخول…)"><Table rows={rows} cols={[['الوقت', (a) => dt(a.created_at)], 'kind', ['الموظف', (a) => a.name ?? ''], 'status', ['الدليل', (a) => <pre className="code">{JSON.stringify(a.evidence, null, 2)}</pre>]]} empty="لا تنبيهات." /></Section>;
}

async function Sessions({ sql }: any) {
  const rows = await sql`SELECT s.id, s.kind, s.mfa_passed, s.ip, s.user_agent, s.created_at, s.last_seen_at, s.expires_at, u.name, u.email FROM sessions s LEFT JOIN users u ON u.id = s.user_id
    WHERE s.kind = 'staff' AND s.expires_at > now() ORDER BY s.last_seen_at DESC NULLS LAST LIMIT 200`;
  return <Section title="جلسات الموظفين النشطة"><Table rows={rows} cols={['name', ['البريد', (s) => <span dir="ltr">{s.email}</span>], ['2FA', (s) => (s.mfa_passed ? '✓' : '—')], ['IP', (s) => <span dir="ltr">{s.ip}</span>], ['المتصفح', (s) => String(s.user_agent ?? '').slice(0, 60)], ['آخر نشاط', (s) => dt(s.last_seen_at)], ['تنتهي', (s) => dt(s.expires_at)]]} /><p className="muted">لإنهاء جلسات موظف: الموظفون ← إدارة ← إنهاء كل الجلسات.</p></Section>;
}

async function Logins({ sql }: any) {
  const rows = await sql`SELECT a.at, a.action, a.after, a.ip, u.name FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_user_id WHERE a.action LIKE 'auth.%' ORDER BY a.id DESC LIMIT 200`;
  const locked = await sql`SELECT name, email, failed_logins, locked_until FROM users WHERE locked_until > now() OR failed_logins > 0`;
  return (
    <>
      {locked.length > 0 && <Section title="حسابات بمحاولات فاشلة/مقفلة"><Table rows={locked} cols={['name', 'email', 'failed_logins', ['مقفل حتى', (u) => dt(u.locked_until)]]} /></Section>}
      <Section title="أحداث الدخول"><Table rows={rows} cols={[['الوقت', (a) => dt(a.at)], ['المستخدم', (a) => a.name ?? ''], 'action', ['IP', (a) => <span dir="ltr">{a.ip ?? ''}</span>], ['تفاصيل', (a) => JSON.stringify(a.after ?? {}).slice(0, 80)]]} empty="لا أحداث دخول مسجلة." /></Section>
    </>
  );
}
