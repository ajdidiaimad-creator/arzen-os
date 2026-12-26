import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { PALE_SETS, isPale } from '@/lib/pale-sets';
import { normalizeLayout } from '@/server/cms/storefront';

describe('pale spray heroes (ADR-108)', () => {
  it('every scene and bottle layer is in the repository, for wide screens and phones', () => {
    const missing = Object.entries(PALE_SETS).flatMap(([k, s]) => [`${k}-ar`, `${k}-fr`, `${k}-phone`, ...s.shots.flatMap((b) => [b.img, `${b.img}-m`])]).filter((f) => !existsSync(`public/hero-pale/${f}.webp`));
    expect(missing).toEqual([]);
  });
  it('knows its own sets only', () => { expect(isPale('dukhni')).toBe(true); expect(isPale('amber')).toBe(false); });
  it('stays held back: a saved layout cannot publish a pale set', () => { for (const k of Object.keys(PALE_SETS)) expect(normalizeLayout({ hero: { spray: k } }).hero.spray).toBe('ibraq'); });
});
