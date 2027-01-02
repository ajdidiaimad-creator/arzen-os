import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { normalizeLayout } from '@/server/cms/storefront';
import { NOTE_GROUPS, GENDERS, noteGroupOf } from '@/lib/home-sections';
import { statedGender } from '../scripts/product-gender';

const pub = (p: string) => existsSync(join(process.cwd(), 'public', p));

describe('home sections by note, winter and category (ADR-109)', () => {
  it('joins a layout saved earlier beside its neighbour, keeping the owner order', () => {
    const k = normalizeLayout({ sections: [{ key: 'hero', on: true }, { key: 'day', on: true }, { key: 'moods', on: false }, { key: 'best', on: true }] }).sections.map((s) => s.key);
    expect(k.slice(0, 7)).toEqual(['hero', 'winter', 'day', 'genders', 'moods', 'best', 'notes']);
  });
  it('keeps a hidden section hidden', () => {
    const s = normalizeLayout({ sections: [{ key: 'hero', on: true }, { key: 'winter', on: false }] }).sections;
    expect(s.find((x) => x.key === 'winter')).toEqual({ key: 'winter', on: false });
  });
  it('accepts only known seasons and plain slugs, three at most', () => {
    expect(normalizeLayout({}).season).toBe('winter');
    expect(normalizeLayout({ season: 'all' }).season).toBe('all');
    expect(normalizeLayout({ season: '<x>' }).season).toBe('winter');
    expect(normalizeLayout({ winter: ['a-1', '../x', 'a-1', 'b', 5, 'c', 'd'] }).winter).toEqual(['a-1', 'b', 'c']);
  });
  it('has every picture the sections use', () => {
    for (const g of NOTE_GROUPS) expect(pub(`home-notes/${g.k}.webp`), g.k).toBe(true);
    for (const g of GENDERS) for (const s of ['winter', 'all']) expect(pub(`home-genders/${g.k}-${s}.webp`), g.k + s).toBe(true);
    for (const f of ['wide', 'wide-1440', 'near-0', 'near-1', 'near-2']) expect(pub(`home-winter/${f}.webp`), f).toBe(true);
  });
  it('groups declared notes by family or by the note itself', () => {
    expect(noteGroupOf({ key: 'jasmine', family: 'white_floral' }, 'flower')).toBe(true);
    expect(noteGroupOf({ key: 'vanilla', family: 'gourmand' }, 'vanilla')).toBe(true);
    expect(noteGroupOf({ key: 'caramel', family: 'gourmand' }, 'vanilla')).toBe(false);
    expect(noteGroupOf(null, 'oud')).toBe(false);
  });
  it('reads the gender only from an explicit statement', () => {
    expect(statedGender('جنس المنتج: نسائيحجم المنتج: 100')).toBe('women');
    expect(statedGender("Name: X Category: Men's Size: 100 ml")).toBe('men');
    expect(statedGender('Fragrance type: Unisex')).toBe('unisex');
    expect(statedGender('The fragrance of the confident man')).toBeNull();
    expect(statedGender('floral for women … unisex scent')).toBeNull();
    expect(statedGender('A unisex fragrance for everyday', true)).toBeNull();
  });
});
