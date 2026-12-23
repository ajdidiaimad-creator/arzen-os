import type { MetadataRoute } from 'next';
export default function robots(): MetadataRoute.Robots {
  const base = process.env.APP_URL ?? 'http://localhost:3000';
  // staging/development must never be indexed
  if (process.env.APP_ENV !== 'production') return { rules: [{ userAgent: '*', disallow: '/' }] };
  // AI assistants' search crawlers are welcome on the public catalogue (ChatGPT search, Perplexity, Claude, Bing Copilot, Google)
  const ai = ['OAI-SearchBot', 'ChatGPT-User', 'GPTBot', 'PerplexityBot', 'Perplexity-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'Google-Extended', 'Bingbot', 'Applebot', 'Applebot-Extended'];
  const block = ['/admin', '/pos', '/partner', '/api', ...['', '/fr', '/en'].flatMap((l) => [`${l}/cart`, `${l}/account`, `${l}/order`, `${l}/track`, `${l}/unsubscribe`])];
  return { rules: [{ userAgent: ai, allow: ['/', '/llms.txt'], disallow: block }, { userAgent: '*', allow: '/', disallow: ['/admin', '/pos', '/partner', '/api', ...['', '/fr', '/en'].flatMap((l) => [`${l}/cart`, `${l}/account`, `${l}/order`, `${l}/track`, `${l}/unsubscribe`, `${l}/shop?q=`])] }], sitemap: `${base}/sitemap.xml` };
}
