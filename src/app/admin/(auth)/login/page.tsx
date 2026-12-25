import { redirect } from 'next/navigation';
import { getSql } from '@/server/core/db';
import { sha256 } from '@/server/core/crypto';
import { staffContext } from '@/server/http/context';
import { StaffLogin } from '@/components/admin/Login';

export const metadata = { title: 'ARZEN OS — دخول', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function Login() {
  const s = await staffContext();
  if (s.signedIn) redirect(s.actor.kind === 'partner' ? '/partner' : '/admin');
  const [u] = s.mfaPending && s.token ? await getSql()`SELECT u.mfa_enabled FROM sessions x JOIN users u ON u.id = x.user_id WHERE x.token_hash = ${sha256(s.token)}` : [];
  return <main dir="rtl" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: 'var(--surface)' }}><StaffLogin mfaInitially={s.mfaPending} enrolled={u ? !!u.mfa_enabled : true} pendingCsrf={s.mfaPending ? s.csrf : null} /></main>;
}
