/** Multipart upload for staff (R27: media library). Type is sniffed from bytes, size-limited, alt text required for public images. */
import { NextResponse, type NextRequest } from 'next/server';
import { tx } from '@/server/core/db';
import { AppError } from '@/server/core/errors';
import { resolveSession, verifyCsrf } from '@/server/auth/service';
import { upload } from '@/server/media/service';
import { rateLimitDurable } from '@/server/core/util';
import { clientIp, declaredSize, sameOrigin } from '@/server/http/guard';

export const dynamic = 'force-dynamic';
export async function POST(req: NextRequest) {
  try {
    sameOrigin(req.headers);
    const ip = clientIp(req.headers);
    const s = await tx((sql) => resolveSession(sql, req.cookies.get('arzen_session')?.value ?? null, ip));
    if (!(s.actor.kind === 'staff' || s.actor.kind === 'partner') || s.mfaPending) throw new AppError('unauthenticated', 'سجّل الدخول أولًا', 401);
    if (!verifyCsrf(s.csrf, req.headers.get('x-csrf'))) throw new AppError('csrf', 'انتهت صلاحية الصفحة — أعد تحميلها', 403);
    if (!(await rateLimitDurable(`upload:${s.actor.userId}`, 300, 3600))) throw new AppError('rate_limited', 'طلبات كثيرة — حاول بعد قليل', 429);
    if (!req.headers.get('content-length')) throw new AppError('no_length', 'تعذر رفع الملف', 411);
    declaredSize(req.headers, 61 * 1048576); // before anything is read into memory
    const form = await req.formData();
    const file = form.get('file');
    if (!(file instanceof File)) throw new AppError('no_file', 'اختر ملفًا', 422);
    if (file.size > 60 * 1048576) throw new AppError('file_size', 'الملف كبير جدًا', 413);
    const buffer = Buffer.from(await file.arrayBuffer());
    const str = (k: string) => { const v = form.get(k); return typeof v === 'string' && v.trim() ? v.trim().slice(0, 300) : undefined; };
    const data = await tx((sql) => upload(sql, s.actor, { buffer, filename: file.name.replace(/[\\/]/g, '_').slice(0, 180), altAr: str('altAr'), altFr: str('altFr'), isPrivate: str('private') === '1', licenseNote: str('licenseNote') }));
    return NextResponse.json({ ok: true, data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e: any) {
    if (e instanceof AppError) return NextResponse.json({ ok: false, error: { code: e.code, message: e.message } }, { status: e.status });
    console.error('[upload]', e);
    return NextResponse.json({ ok: false, error: { code: 'server_error', message: 'تعذر رفع الملف' } }, { status: 500 });
  }
}
