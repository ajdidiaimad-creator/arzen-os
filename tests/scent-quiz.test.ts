import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { QUESTIONS, WORLDS, matchPerfumes, showcase, textOn, worldOf, type QuizPerfume } from '@/lib/scent-quiz';
import { NOTE_GROUPS } from '@/lib/home-sections';

const P = (slug: string, families: string[], gender: string | null = null, cut = true): QuizPerfume =>
  ({ slug, name: slug, brand: 'X', url: '/x.webp', cut, priceMinor: 1000, gender, notes: families.map((f) => ({ ar: f, fr: f, family: f })) });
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
  it('leads with a cut-out bottle only when it is nearly as close', () => {
    const x = (slug: string, score: number, cut: boolean) => ({ p: P(slug, ['oud'], null, cut), score });
    expect(showcase([x('photo', 10, false), x('cut', 8, true), x('c', 1, true)]).map((r) => r.p.slug)).toEqual(['cut', 'photo', 'c']);
    expect(showcase([x('photo', 10, false), x('cut', 4, true)])[0].p.slug).toBe('photo');
    expect(showcase([])).toEqual([]);
  });
  it('has every picture, and readable text on every ink', () => {
    expect(existsSync(join(process.cwd(), 'public/home-quiz/print.webp'))).toBe(true);
    for (const q of QUESTIONS) for (const o of q.options) { if (o.pic) expect(existsSync(join(process.cwd(), 'public', o.pic)), o.pic).toBe(true); expect(o.t).toHaveLength(3); expect(['#ffffff', '#1b1712']).toContain(textOn(o.ink)); }
  });
});
