import { indexNowKey } from '@/server/seo/indexnow';
export const dynamic = 'force-dynamic';
/** /<key>.txt (rewritten here by next.config.ts): proves to the search engines that the store itself sends the updates. */
export async function GET(_: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return key === indexNowKey() ? new Response(key, { headers: { 'content-type': 'text/plain; charset=utf-8' } }) : new Response('Not found', { status: 404 });
}
