/**
 * Publish the owner's own policy and information pages, word for word, from the previous store (ADR-114).
 * A page that already has a published version here is left alone, so it never overwrites the owner's edits.
 * Usage: DATABASE_URL=… npx tsx scripts/import-old-pages.ts <pages.json> [--draft]     (--draft: save without publishing)
 * pages.json: [{ slug, title: {ar,fr,en}, sections: [{ heading: {ar,fr,en}, text: {ar,fr,en} }] }]; text = paragraphs split by a blank line, "- " = list item.
 */
import { readFile } from 'node:fs/promises';
import { getSql, tx } from '../src/server/core/db';
import { systemActor } from '../src/server/core/actor';
import * as cms from '../src/server/cms/service';

type Words = { ar?: string; fr?: string; en?: string };
interface OldPage { slug: string; title: Words; sections: { heading?: Words; text?: Words }[] }
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function sectionHtml(heading: string | undefined, text: string | undefined): string {
  const out = heading?.trim() ? [`<h2>${esc(heading.trim())}</h2>`] : [];
  for (const part of (text ?? '').split(/\n\s*\n/)) {
    let list: string[] = [], para: string[] = [];
    const flush = () => { if (para.length) out.push(`<p>${para.join('<br>')}</p>`); if (list.length) out.push(`<ul>${list.map((x) => `<li>${x}</li>`).join('')}</ul>`); para = []; list = []; };
    for (const line of part.split('\n').map((l) => l.trim()).filter(Boolean)) {
      if (line.startsWith('- ')) { if (para.length) flush(); list.push(esc(line.slice(2))); } else { if (list.length) flush(); para.push(esc(line)); }
    }
    flush();
  }
  return out.join('');
}

export async function importOldPages(pages: OldPage[], opts: { draft?: boolean } = {}) {
  const sys = systemActor(); const done: string[] = [], kept: string[] = [];
  await tx(async (t) => {
    for (const p of pages) {
      if (!/^[a-z0-9-]{1,80}$/.test(p.slug) || p.slug === 'home') throw new Error(`page address not accepted: ${p.slug}`);
      if (!p.title?.ar?.trim() || !p.sections?.length) throw new Error(`${p.slug}: Arabic title or text missing`);
      await t`INSERT INTO pages (slug, kind) VALUES (${p.slug}, 'static') ON CONFLICT (slug) DO NOTHING`;
      if ((await t`SELECT 1 FROM content_revisions r JOIN pages g ON g.id = r.entity_id WHERE r.entity = 'page' AND g.slug = ${p.slug} AND r.status = 'published'`).length) { kept.push(p.slug); continue; }
      const html = (l: keyof Words) => p.sections.map((s) => sectionHtml(s.heading?.[l], s.text?.[l])).join('');
      const words = (w: Words) => ({ ar: w.ar!.trim(), fr: w.fr?.trim() ?? '', ...(w.en?.trim() ? { en: w.en.trim() } : {}) });
      if (!html('ar')) throw new Error(`${p.slug}: Arabic text missing`);
      const { version } = await cms.savePageDraft(t, sys, p.slug, { title: words(p.title), blocks: [{ type: 'text', html: { ar: html('ar'), fr: html('fr'), ...(html('en') ? { en: html('en') } : {}) } }] });
      if (!opts.draft) await cms.publishPage(t, sys, p.slug, version);
      done.push(p.slug);
    }
  });
  return { done, kept };
}

if (process.argv[1]?.includes('import-old-pages')) {
  const file = process.argv[2];
  if (!file) { console.error('usage: import-old-pages <pages.json> [--draft]'); process.exit(1); }
  readFile(file, 'utf8').then((s) => importOldPages(JSON.parse(s), { draft: process.argv.includes('--draft') })).then(async (r) => { console.log(JSON.stringify(r)); await getSql().end(); })
    .catch((e) => { console.error(e.message ?? e, e.details ?? ''); process.exit(1); });
}
