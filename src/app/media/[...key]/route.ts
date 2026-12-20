/** Public media files (product photos, CMS images). Private files are never served here. */
import { type NextRequest } from 'next/server';
import { getSql } from '@/server/core/db';
import { readPublic } from '@/server/media/service';

export const dynamic = 'force-dynamic';
export async function GET(_req: NextRequest, ctx: { params: Promise<{ key: string[] }> }) {
  const { key } = await ctx.params;
  try {
    const f = await readPublic(getSql(), key.join('/'));
    return new Response(new Uint8Array(f.body), { headers: { 'Content-Type': f.mime, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" } });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}
