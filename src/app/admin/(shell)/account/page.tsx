import { cookies } from 'next/headers';
import { LookPick } from '@/components/admin/LookPick';
import { requireStaff } from '@/server/http/admin';
import { Act } from '@/components/admin/Act';
import { LogoutButton } from '@/components/admin/Login';
import { Table, Section, dt } from '@/components/admin/ui';

/** My account: password change (policy enforced), 2FA status, my active sessions, sign out. R03.* */
export default async function Account() {
  const { actor, sql } = await requireStaff();
  const uid = actor.userId ?? 0;
  const [u] = await sql`SELECT email, name, mfa_enabled, last_login_at FROM users WHERE id = ${uid}`;
  const roles = await sql`SELECT r.name_ar, b.name_ar AS branch FROM user_roles ur JOIN roles r ON r.id = ur.role_id LEFT JOIN branches b ON b.id = ur.branch_id WHERE ur.user_id = ${uid}`;
  const sessions = await sql`SELECT ip, user_agent, created_at, last_seen_at, expires_at FROM sessions WHERE user_id = ${uid} AND expires_at > now() ORDER BY last_seen_at DESC NULLS LAST`;
  return (
    <>
      <h1>حسابي</h1>
      <Section title={u.name} actions={<LogoutButton />}>
        <p dir="ltr" className="muted">{u.email}</p>
        <p>الأدوار: {roles.map((r: any) => `${r.name_ar}${r.branch ? ' · ' + r.branch : ''}`).join('، ')}</p>
        <p>التحقق بخطوتين: <b>{u.mfa_enabled ? 'مفعّل ✓' : 'غير مفعّل'}</b> · آخر دخول: {dt(u.last_login_at)}</p>
      </Section>
      <Section title="ألوان اللوحة"><LookPick look={(await cookies()).get('arzen_admin_look')?.value === 'light' ? 'light' : 'ink'} /></Section>
      <Section title="تغيير كلمة المرور">
        <Act route="auth/password" label="تغيير" confirm="ستُنهى الجلسات الأخرى" fields={[{ name: 'current', label: 'كلمة المرور الحالية', type: 'password', required: true }, { name: 'next', label: 'الجديدة (12 حرفًا على الأقل، أحرف وأرقام)', type: 'password', required: true }]} />
      </Section>
      <Section title="جلساتي النشطة"><Table rows={sessions} cols={[['IP', (s) => <span dir="ltr">{s.ip}</span>], ['المتصفح', (s) => String(s.user_agent ?? '').slice(0, 70)], ['بدأت', (s) => dt(s.created_at)], ['آخر نشاط', (s) => dt(s.last_seen_at)], ['تنتهي', (s) => dt(s.expires_at)]]} /></Section>
    </>
  );
}
