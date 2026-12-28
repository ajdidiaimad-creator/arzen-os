/** ADR-139: the colour sets of the back office. Their values are in `src/app/tones.generated.css`, written by `scripts/admin-tones.ts`. */
export const TONE_COOKIE = 'arzen_tone';
export const TONES = [
  { id: 'emerald', label: 'زمردي وذهبي', a: '#0F4433', b: '#D9B870' },
  { id: 'navy', label: 'كحلي وذهبي', a: '#1A2F5A', b: '#E0C38A' },
  { id: 'burgundy', label: 'عنابي ووردي', a: '#6B1A2E', b: '#EBBBA4' },
  { id: 'black', label: 'أسود وذهبي', a: '#12100D', b: '#C9A15E' },
  { id: 'cream', label: 'الكريمي', a: '#FAF7F1', b: '#B08A50' },
] as const;
export type Tone = (typeof TONES)[number]['id'];
export const toneOf = (v: string | undefined): Tone => TONES.find((t) => t.id === v)?.id ?? 'emerald';
