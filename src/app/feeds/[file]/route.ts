import { getSql } from '@/server/core/db';
import { merchantFeed } from '@/server/seo/feed';

export const dynamic = 'force-dynamic';
/** /feeds/google-fr.xml and /feeds/google-ar.xml: the products for Google Merchant Center. */
export async function GET(_req: Request, ctx: { params: Promise<{ file: string }> }) {
  const lang = (await ctx.params).file.match(/^google-(fr|ar)\.xml$/)?.[1] as 'fr' | 'ar' | undefined;
  if (!lang) return new Response('Not found', { status: 404 });
  return new Response(await merchantFeed(getSql(), lang, process.env.APP_URL ?? 'http://localhost:3000'), { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=900', 'X-Robots-Tag': 'noindex' } });
}
