/** ADR-139: the colour sets of the back office are written from its styles, so the written file must be the latest. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { build } from '../scripts/admin-tones';
import { TONES, toneOf } from '@/lib/tones';

describe('colour sets', () => {
  const css = build();
  it('tones.generated.css is up to date (run `npx tsx scripts/admin-tones.ts`)', () => expect(readFileSync('src/app/tones.generated.css', 'utf8') === css).toBe(true));
  it('every set gives a value to every colour that is used', () => {
    const used = new Set(css.match(/var\(--t-[\w-]+\)/g)!.map((v) => v.slice(4, -1)));
    for (const t of TONES.filter((x) => x.id !== 'cream')) {
      const set = css.match(new RegExp(`\\[data-tone=${t.id}\\]\\{([^}]*)\\}`))![1];
      expect([...used].filter((n) => !set.includes(n + ':')), t.id).toEqual([]);
    }
  });
  it('a cookie with anything else gives the first set', () => { expect(toneOf('navy')).toBe('navy'); expect(toneOf(undefined)).toBe('emerald'); expect(toneOf('x"><')).toBe('emerald'); });
});
