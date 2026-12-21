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
