import type { NextConfig } from 'next';
const config: NextConfig = {
  poweredByHeader: false,
  skipTrailingSlashRedirect: true, // the proxy does it together with every other move, in one redirect
  serverExternalPackages: ['@node-rs/argon2', 'postgres', 'nodemailer', 'sanitize-html'],
  // product photos are served in the size the screen needs (lib/img.ts)
  images: { formats: ['image/webp'], qualities: [75], deviceSizes: [640, 828, 1200, 1920], imageSizes: [64, 256, 384], minimumCacheTTL: 31 * 86400 },
  // the IndexNow key file must stand at the root of the site
  async rewrites() { return [{ source: '/:key([a-f0-9]{32}).txt', destination: '/indexnow/:key' }]; },
  async headers() {
    return [
      { source: '/:path*', headers: [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }] },
      // bundled pictures: kept a week, then refreshed in the background (their names do not change with their content)
      ...['brand', 'cutouts', 'decants', 'film', 'hero', 'hero-motion', 'hero-notes', 'hero-pale', 'home-genders', 'home-notes', 'home-quiz', 'home-winter', 'note-photos'].map((d) => ({ source: `/${d}/:file*`, headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=2592000' }] })),
    ];
  },
};
export default config;
