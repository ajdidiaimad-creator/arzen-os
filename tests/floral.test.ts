import { describe, it, expect } from 'vitest';
import { floralFor, floralStyle, FLORALS } from '../src/lib/floral';

describe('floral backdrops', () => {
  it('maps bottle hues to matching flowers', () => {
    expect(floralFor('#802731')).toBe('rose');
    expect(floralFor('#155f88')).toBe('sky');
    expect(floralFor('#38534b', 0)).toBe('mint');
  });
  it('gives neutral/missing colours a stable soft bloom', () => {
    expect(Object.keys(FLORALS)).toContain(floralFor(null, 3));
    expect(floralFor('#787170', 1)).toBe(floralFor('#787170', 1));
  });
  it('exposes css variables', () => {
    expect(floralStyle('rose')).toEqual({ '--fl-bg': FLORALS.rose.bg, '--fl-glow': FLORALS.rose.glow });
  });
});

import { nextMoroccoMidnight } from '../src/server/catalog/service';
describe('perfume of the day', () => {
  it('changes at the next midnight in Morocco', () => {
    const now = new Date('2026-12-21T04:00:00Z');
    const next = nextMoroccoMidnight(now);
    expect(next.getTime()).toBeGreaterThan(now.getTime());
    expect(next.getTime() - now.getTime()).toBeLessThanOrEqual(24 * 3600000);
    expect(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(next)).toBe('00:00');
  });
});
