import type { MetadataRoute } from 'next';
export const dynamic = 'force-dynamic'; // APP_ENV of the running server, not of the build
export default function robots(): MetadataRoute.Robots {
  const base = process.env.APP_URL ?? 'http://localhost:3000';
  // staging/development must never be indexed
  if (process.env.APP_ENV !== 'production') return { rules: [{ userAgent: '*', disallow: '/' }] };
  // AI assistants' search crawlers are welcome on the public catalogue (ChatGPT search, Perplexity, Claude, Bing Copilot, Google)
  const ai = ['OAI-SearchBot', 'ChatGPT-User', 'GPTBot', 'PerplexityBot', 'Perplexity-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'Google-Extended', 'Bingbot', 'Applebot', 'Applebot-Extended'];
  // Cart, account, orders and searches are not listed here: they carry « noindex », which a crawler can only read on a page it may open.
  // « /partner » ends with $ or /: /partners/apply is a public page.
  const disallow = ['/admin', '/pos$', '/pos/', '/partner$', '/partner/', '/api/'];
  return { rules: [{ userAgent: ai, allow: ['/', '/llms.txt'], disallow }, { userAgent: '*', allow: '/', disallow }], sitemap: `${base}/sitemap.xml` };
}
