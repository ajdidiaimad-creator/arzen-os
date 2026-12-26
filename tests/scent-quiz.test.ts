import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { QUESTIONS, WORLDS, matchPerfumes, textOn, worldOf, type QuizPerfume } from '@/lib/scent-quiz';
import { NOTE_GROUPS } from '@/lib/home-sections';

const P = (slug: string, families: string[], gender: string | null = null): QuizPerfume =>
  ({ slug, name: slug, brand: 'X', url: '/x.webp', priceMinor: 1000, gender, notes: families.map((f) => ({ ar: f, fr: f, family: f })) });
const all: number[][] = [];
for (const a of [0, 1, 2, 3]) for (const b of [0, 1, 2, 3]) for (const c of [0, 1, 2, 3]) for (const d of [0, 1, 2]) all.push([a, b, c, d]);

describe('home quiz on a fingerprint (ADR-110)', () => {
  it('can end in every world, and each world opens a real note filter', () => {
    expect(new Set(all.map((x) => worldOf(x).main.k)).size).toBe(WORLDS.length);
    for (const w of WORLDS) expect(NOTE_GROUPS.some((g) => g.k === w.note), w.k).toBe(true);
  });
  it('names two different worlds or one', () => { for (const x of all) { const r = worldOf(x); expect(r.under?.k).not.toBe(r.main.k); } });
  it('follows consistent answers', () => {
    expect(worldOf([0, 1, 2, 2]).main.k).toBe('breeze');
    expect(worldOf([2, 2, 1, 2]).main.k).toBe('ember');
    expect(worldOf([3, 3, 3, 2]).main.k).toBe('honey');
  });
  it('ranks by declared notes and says which ones matched', () => {
    const r = matchPerfumes([2, 2, 1, 2], [P('sweet', ['gourmand', 'fruity']), P('oud', ['oud', 'leather', 'citrus'])]);
    expect(r[0].p.slug).toBe('oud');
    expect(r[0].why.map((n) => n.family)).toEqual(['oud', 'leather']);
    expect(r[1].why).toEqual([]);
  });
  it('a long list of notes does not win by its length', () => {
    const r = matchPerfumes([2, 2, 1, 2], [P('long', ['woody', 'citrus', 'floral', 'fruity', 'musk', 'gourmand', 'green', 'powdery', 'aquatic']), P('short', ['woody'])]);
    expect(r[0].p.slug).toBe('short');
  });
  it('leaves out perfumes declared for the other gender, keeps undeclared and unisex ones', () => {
    const pool = [P('m', ['oud'], 'men'), P('w', ['oud'], 'women'), P('u', ['oud'], 'unisex'), P('n', ['oud'])];
    expect(matchPerfumes([2, 2, 1, 0], pool).map((x) => x.p.slug).sort()).toEqual(['m', 'n', 'u']);
    expect(matchPerfumes([2, 2, 1, 2], pool)).toHaveLength(4);
  });
  it('has only transparent bottles to show', async () => {
    const dir = join(process.cwd(), 'public/home-quiz/bottles'); const files = readdirSync(dir);
    expect(files.length).toBeGreaterThanOrEqual(3);
    for (const f of files) {
      const { data, info } = await sharp(join(dir, f)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const alpha = (x: number, y: number) => data[(y * info.width + x) * 4 + 3];
      expect(Math.max(alpha(0, 0), alpha(info.width - 1, 0), alpha(0, info.height - 1), alpha(info.width - 1, info.height - 1)), f).toBeLessThan(8);
      expect(alpha(info.width >> 1, info.height >> 1), f).toBeGreaterThan(240);
    }
  });
  it('has every picture, and readable text on every ink', () => {
    expect(existsSync(join(process.cwd(), 'public/home-quiz/print.webp'))).toBe(true);
    for (const q of QUESTIONS) for (const o of q.options) { if (o.pic) expect(existsSync(join(process.cwd(), 'public', o.pic)), o.pic).toBe(true); expect(o.t).toHaveLength(3); expect(['#ffffff', '#1b1712']).toContain(textOn(o.ink)); }
  });
});
