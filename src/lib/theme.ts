import { contrast } from '@/server/cms/service';
/** Darken a colour until it reaches the WCAG ratio against white (used for gold text and gold buttons with white text). */
export function darkenTo(hex: string, ratio = 4.5) {
  let [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  for (let k = 0; k < 60 && contrast(`#${[r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')}`, '#FFFFFF') < ratio; k++) [r, g, b] = [r, g, b].map((x) => Math.max(0, Math.round(x * 0.96)));
  return `#${[r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}
export function themeCss(t: { colors: Record<string, string>; fonts: Record<string, string>; radius: number }) {
  const c = t.colors;
  const accentDark = darkenTo(c.accent, 4.6);
  return `:root{--bg:${c.background};--surface:${c.surface};--text:${c.text};--accent:${c.accent};--border:${c.border};--accent-dark:${accentDark};--accent-btn-top:${darkenTo(c.accent, 4.7)};--accent-btn-bottom:${darkenTo(c.accent, 6.5)};--success:${c.success};--warning:${c.warning};--danger:${c.danger};--radius:${Number(t.radius) || 14}px;--font-ar:'${t.fonts.arabic}',var(--font-ar-fallback),system-ui,sans-serif;--font-lat:'${t.fonts.latin}',var(--font-lat-fallback),Georgia,serif;--font-ui:'${t.fonts.arabic}',var(--font-ar-fallback),system-ui,sans-serif}`;
}
