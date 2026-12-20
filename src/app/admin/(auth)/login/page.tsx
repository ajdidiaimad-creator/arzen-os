import { redirect } from 'next/navigation';
import { staffContext } from '@/server/http/context';
import { StaffLogin } from '@/components/admin/Login';

export const metadata = { title: 'ARZEN OS — دخول', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function Login() {
  const s = await staffContext();
  if (s.signedIn) redirect(s.actor.kind === 'partner' ? '/partner' : '/admin');
  return <main dir="rtl" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: 'var(--surface)' }}><StaffLogin mfaInitially={s.mfaPending} pendingCsrf={s.mfaPending ? s.csrf : null} /></main>;
}
