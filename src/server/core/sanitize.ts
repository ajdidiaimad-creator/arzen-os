/** XSS protection for owner/staff-authored rich text (articles, CMS text blocks) and customer text (reviews, tickets). */
import sanitizeHtml from 'sanitize-html';

/** Rich text: headings, paragraphs, lists, emphasis, links (https/mailto/tel or site-relative only, rel=noopener). No scripts, styles, iframes, events. */
export function sanitizeRich(html: string): string {
  return sanitizeHtml(html ?? '', {
    allowedTags: ['h2', 'h3', 'h4', 'p', 'br', 'strong', 'em', 'u', 's', 'ul', 'ol', 'li', 'blockquote', 'a', 'span'],
    allowedAttributes: { a: ['href', 'title', 'target', 'rel'], span: ['dir'], p: ['dir'] },
    allowedSchemes: ['https', 'mailto', 'tel'],
    allowedSchemesAppliedToAttributes: ['href'],
    allowProtocolRelative: false,
    transformTags: { a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer nofollow' }, true) },
    disallowedTagsMode: 'discard',
  });
}

/** Plain text from untrusted input: all tags removed, length capped. React escapes it again at render time. */
export function plainText(s: string, max = 5000): string {
  return sanitizeHtml(s ?? '', { allowedTags: [], allowedAttributes: {} }).replace(/\s+/g, ' ').trim().slice(0, max);
}

/** Only https URLs or site-relative paths are accepted for owner-configured links (buttons, banners). */
export function safeLink(url: string | null | undefined): string | null {
  if (!url) return null;
  const u = url.trim();
  if (/^\/(?!\/)/.test(u)) return u;
  try { const p = new URL(u); return p.protocol === 'https:' ? p.toString() : null; } catch { return null; }
}
