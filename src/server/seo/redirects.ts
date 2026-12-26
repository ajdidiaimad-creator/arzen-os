/**
 * The `redirects` table: slug renames and the owner's own redirects (back office › Site › التحويلات).
 * Read only when an address has no page, so a live page never pays for it. The chain is followed here, so a visitor
 * (and Google) always gets one redirect to the last address, and a loop gives none.
 */
import { permanentRedirect } from 'next/navigation';
import type { Sql } from '../core/db';
import { withLang, type SeoLang } from '../../lib/seo';
import { lastTarget, redirectKey } from '../../lib/old-urls';

const lookup = (sql: Sql) => async (p: string) => {
  const [r] = await sql`SELECT to_path FROM redirects WHERE from_path = ANY(${[p, '/ar' + p, '/fr' + p, '/en' + p]}) ORDER BY (from_path = ${p}) DESC LIMIT 1`;
  return r && /^\/(?!\/)/.test(String(r.to_path)) ? String(r.to_path) : null;
};
export const findRedirect = (sql: Sql, path: string) => lastTarget(path, lookup(sql));

/** Where the admin's table sends a page, in the visitor's language; null when it did not move. */
export async function movedTarget(sql: Sql, path: string, lang: SeoLang): Promise<string | null> {
  const to = await findRedirect(sql, path);
  return to ? withLang(redirectKey(to) + to.slice(to.split(/[?#]/)[0].length), lang) : null;
}
/** Sends the visitor to the page's new address, in the language they are reading. Returns when there is none. */
export async function redirectIfMoved(sql: Sql, path: string, lang: SeoLang) {
  const to = await movedTarget(sql, path, lang);
  if (to) permanentRedirect(to);
}
