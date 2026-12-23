import type { MetadataRoute } from 'next';
export default function robots(): MetadataRoute.Robots {
  const base = process.env.APP_URL ?? 'http://localhost:3000';
  // staging/development must never be indexed
  if (process.env.APP_ENV !== 'production') return { rules: [{ userAgent: '*', disallow: '/' }] };
  return { rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/pos', '/partner', '/api', ...['', '/fr', '/en'].flatMap((l) => [`${l}/cart`, `${l}/account`, `${l}/order`, `${l}/track`, `${l}/unsubscribe`, `${l}/shop?q=`])] }], sitemap: `${base}/sitemap.xml` };
}
