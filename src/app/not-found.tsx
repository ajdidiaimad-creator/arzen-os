import Link from 'next/link';
export default function NotFound() {
  return (
    <main className="container page" style={{ textAlign: 'center', minHeight: '60vh', display: 'grid', placeContent: 'center', gap: 12 }}>
      <div className="latin" style={{ fontSize: 42, letterSpacing: '.3em' }}>ARZEN</div>
      <h1 style={{ margin: 0 }}>الصفحة غير موجودة · Page introuvable</h1>
      <p className="muted">ربما تغيّر الرابط أو لم يعد المنتج منشورًا.</p>
      <div className="row" style={{ justifyContent: 'center' }}><Link href="/" className="btn btn-gold">الرئيسية</Link><Link href="/shop" className="btn btn-outline">جميع العطور</Link></div>
    </main>
  );
}
