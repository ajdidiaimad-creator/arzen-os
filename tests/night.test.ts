import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { night, nightCss } from '../scripts/night-css';

const lum = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

describe('the night look of the store', () => {
  it('night.generated.css is up to date (run `npx tsx scripts/night-css.ts`)', () => expect(readFileSync('src/app/night.generated.css', 'utf8') === nightCss()).toBe(true));
  it('never repaints the back office or the till', () => expect(readFileSync('src/app/night.generated.css', 'utf8')).not.toMatch(/\.(admin|pos)\b/));
  it('a grey text stays readable on a surface that was white', () => {
    for (const text of ['#111111', '#55616e', '#58626e', '#33537a']) for (const ground of ['#ffffff', '#f3f4f2', '#eff0f2']) expect(contrast(night(text, 'text'), night(ground, 'fill')), `${text} on ${ground}`).toBeGreaterThan(4.5);
  });
});
