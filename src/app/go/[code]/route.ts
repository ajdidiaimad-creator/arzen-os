/** Short marketing links with UTM (R22/R23): counts the click and redirects to the target page on this site. */
import { NextResponse, type NextRequest } from 'next/server';
import { getSql } from '@/server/core/db';
import { resolveLink } from '@/server/social/service';

export const dynamic = 'force-dynamic';
export async function GET(_req: NextRequest, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  const target = /^[A-Za-z0-9_-]{3,40}$/.test(code) ? await resolveLink(getSql(), code) : null;
  // only same-site paths are allowed as targets (no open redirect)
  const path = target && target.startsWith('/') && !target.startsWith('//') ? target : '/';
  // relative, so the visitor stays on the store's own address (behind HTTPS the server only knows itself as localhost)
  return new NextResponse(null, { status: 302, headers: { Location: path } });
}
