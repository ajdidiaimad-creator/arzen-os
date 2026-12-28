'use client';
/** A back-office page that failed: the menu stays, with a retry and the code to look up in the server log. */
export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = (error as { digest?: string } | null)?.digest;
  return (
    <div className="panel stack">
      <h1>وقع مشكل فهاد الصفحة</h1>
      <p className="muted">ما تبدل والو فالبيانات. عاود المحاولة، ولا اختار صفحة أخرى من القائمة.{digest ? <> الرمز: <span dir="ltr">{digest}</span></> : null}</p>
      <button type="button" className="btn btn-gold btn-sm" style={{ justifySelf: 'start' }} onClick={() => retry()}>عاود المحاولة</button>
    </div>
  );
}
