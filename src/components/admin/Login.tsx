'use client';
/** Staff sign-in with mandatory TOTP for privileged roles (R31). */
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '../api';
import { useStaffApi } from './Act';

export function StaffLogin({ mfaInitially, enrolled = true, pendingCsrf }: { mfaInitially: boolean; enrolled?: boolean; pendingCsrf: string | null }) {
  const router = useRouter();
  const [step, setStep] = useState<'login' | 'mfa' | 'setup'>(mfaInitially ? (enrolled ? 'mfa' : 'setup') : 'login');
  const [qr, setQr] = useState<{ qrDataUrl?: string; secret?: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [csrf, setCsrf] = useState<string | null>(pendingCsrf);
  const [show, setShow] = useState(false);
  // the page was reloaded before the QR code was scanned: show it again instead of asking for a code nobody can have yet
  useEffect(() => { if (mfaInitially && !enrolled) api('POST', 'auth/mfa/setup', {}, pendingCsrf).then(setQr, (x) => setErr(x.message)); }, [mfaInitially, enrolled, pendingCsrf]);
  async function login(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setErr(null);
    const f = new FormData(e.currentTarget);
    try {
      const r = await api('POST', 'auth/staff/login', { email: f.get('email'), password: f.get('password') });
      setCsrf(r.csrf);
      if (r.status === 'ok') { router.replace('/admin'); router.refresh(); }
      else if (r.status === 'mfa_setup_required') { setStep('setup'); setQr(await api('POST', 'auth/mfa/setup', {}, r.csrf)); }
      else setStep('mfa');
    } catch (x: any) { setErr(x.message); }
    setBusy(false);
  }
  async function verify(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setErr(null);
    const f = new FormData(e.currentTarget);
    try { await api('POST', 'auth/mfa/verify', { code: String(f.get('code')).replace(/\s/g, '') }, csrf); router.replace('/admin'); router.refresh(); } catch (x: any) { setErr(x.message); }
    setBusy(false);
  }
  return (
    <div className="panel stack" style={{ width: 'min(420px, 92vw)' }}>
      <div className="logo" style={{ textAlign: 'center' }}><img src="/brand/arzen-wordmark.png" alt="ARZEN" className="logo-img" style={{ height: 34 }} width={1200} height={212} /><span className="s">OS</span></div>
      {step === 'login' ? (
        <form className="stack" onSubmit={login}>
          <label className="field">البريد الإلكتروني<input className="input" name="email" type="email" required autoComplete="username" dir="ltr" /></label>
          <label className="field">كلمة المرور<input className="input" name="password" type={show ? 'text' : 'password'} required autoComplete="current-password" dir="ltr" /></label>
          <label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> بيّن كلمة المرور</label>
          <button className="btn btn-gold" disabled={busy}>{busy ? '…' : 'دخول'}</button>
        </form>
      ) : (
        <form className="stack" onSubmit={verify}>
          {step === 'setup' && <>
            <p style={{ margin: 0 }}>التحقق بخطوتين إلزامي لهذا الحساب. امسح الرمز بتطبيق Google Authenticator أو مشابه، ثم أدخل الرمز المكوّن من 6 أرقام.</p>
            {qr?.qrDataUrl && <img src={qr.qrDataUrl} alt="QR code للتحقق بخطوتين" style={{ width: 200, justifySelf: 'center' }} />}
            {qr?.secret && <code dir="ltr" style={{ textAlign: 'center', wordBreak: 'break-all' }}>{qr.secret}</code>}
          </>}
          <label className="field">رمز التحقق<input className="input" name="code" required inputMode="numeric" autoComplete="one-time-code" dir="ltr" pattern="[0-9 ]{6,8}" /></label>
          <button className="btn btn-gold" disabled={busy}>{busy ? '…' : 'تحقق'}</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStep('login')}>رجوع</button>
        </form>
      )}
      {err && <div className="alert alert-error" role="alert">{err}</div>}
    </div>
  );
}

/** Sign out: revokes the server session, then returns to the login page. */
export function LogoutButton() {
  const call = useStaffApi();
  const [busy, setBusy] = useState(false);
  return <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={async () => { setBusy(true); try { await call('POST', 'auth/staff/logout', {}); } finally { window.location.href = '/admin/login'; } }}>تسجيل الخروج</button>;
}
