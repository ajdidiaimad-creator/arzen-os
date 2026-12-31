/** Content-Security-Policy (ADR-145). A script runs only when it carries this request's nonce or was loaded by one that does. */
export function pageCsp(nonce: string, o: { framedBySelf: boolean; dev: boolean; https: boolean }) {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${o.dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'", // React writes positions and colours as style attributes; a style cannot run code
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "media-src 'self' blob:",
    `connect-src 'self'${o.dev ? ' ws:' : ''}`,
    "worker-src 'self' blob:",
    "frame-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `frame-ancestors ${o.framedBySelf ? "'self'" : "'none'"}`,
    ...(o.https ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
}
/** Answers that are data, not pages. */
export const DATA_CSP = "default-src 'none'; frame-ancestors 'none'";
