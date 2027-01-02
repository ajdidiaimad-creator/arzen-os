/**
 * Writes src/app/night.generated.css: the store's night look for every page styled by globals.css, which the back office and
 * the till share and keep as it is. Each rule the store uses is repeated under `.wt` with its colours moved to the night palette
 * by what they paint (a surface, a text, a line). `:where(.wt)` adds no weight, so watch.css still has the last word.
 * Run `npx tsx scripts/night-css.ts` after changing a colour in globals.css; tests/night.test.ts fails when this was forgotten.
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss, { type AtRule, type Container, type Rule } from 'postcss';

const COLOR = /#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|rgba?\(([^()]+)\)|\bwhite\b|\bblack\b/gi;
type Kind = 'text' | 'fill' | 'line' | 'shadow';
const kindOf = (prop: string): Kind | null => /^(color|fill|stroke|caret-color|accent-color)$/.test(prop) ? 'text' : /^background/.test(prop) ? 'fill' : /^(border|outline|text-decoration)/.test(prop) ? 'line' : /shadow$/.test(prop) ? 'shadow' : prop.startsWith('--') ? 'fill' : null;
const read = (dir: string): string => readdirSync(dir).map((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? (/^(admin|pos)$/.test(f) ? '' : read(p)) : p.endsWith('.tsx') ? readFileSync(p, 'utf8') : ''; }).join('\n');

function parse(c: string): [number, number, number, number] {
  if (/^white$/i.test(c)) return [255, 255, 255, 1]; if (/^black$/i.test(c)) return [0, 0, 0, 1];
  if (c[0] === '#') { let h = c.slice(1); if (h.length < 5) h = [...h].map((x) => x + x).join(''); const n = (i: number) => parseInt(h.slice(i, i + 2), 16); return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1]; }
  const [r, g, b, a] = c.slice(c.indexOf('(') + 1, -1).split(/[\s,/]+/).filter(Boolean).map(Number); return [r, g, b, a ?? 1];
}
function hsl(r: number, g: number, b: number) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  const h = !d ? 0 : max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l] as const;
}
const fade = (hex: string, a: number) => (a < 1 ? hex + Math.round(a * 255).toString(16).padStart(2, '0') : hex);
/** One colour of the day look, as the night look paints it. */
export function night(c: string, kind: Kind): string {
  const [r, g, b, a] = parse(c), [h, s, l] = hsl(r, g, b);
  if (a === 0) return c;
  if (kind === 'shadow') return l < 0.4 ? `rgb(0 0 0 / ${Math.min(0.6, a * 1.6).toFixed(2)})` : fade('#c98b66', Math.min(a, 0.3));
  const meaning = s > 0.2 && l < 0.985 && !(h > 190 && h < 236) && !(h >= 18 && h <= 62); // red and green say something; steel blue and sand were only the old look
  if (meaning) {
    if (kind === 'text') return l < 0.62 ? `hsl(${Math.round(h)} ${Math.round(Math.min(s, 0.55) * 100)}% 72%)` : c;
    return l > 0.8 ? `hsl(${Math.round(h)} 28% ${kind === 'fill' ? 12 : 26}%)` : c;
  }
  if (kind === 'text') return fade(l < 0.3 ? '#ede4da' : l < 0.62 ? (s > 0.34 ? '#d9a381' : '#bfb0a2') : l < 0.82 ? '#d9a381' : '#f3eae0', a < 1 ? Math.max(a, 0.6) : 1);
  if (kind === 'line') return fade(l > 0.7 ? '#33281f' : l < 0.3 ? '#c98b66' : '#8f6449', a);
  if (a < 1) return l > 0.7 ? (a > 0.6 ? fade('#120e0c', a) : `rgb(237 228 218 / ${(a * 0.1).toFixed(3)})`) : l > 0.3 ? fade('#c98b66', a * 0.5) : c;
  return l > 0.965 ? '#120e0c' : l > 0.88 ? '#191310' : l > 0.72 ? '#261d17' : l > 0.34 ? '#8f6449' : '#2b201a';
}

export function buildNight(css: string, source: string): string {
  const words = new Set(source.match(/[A-Za-z][\w-]*/g)), starts = [...new Set([...source.matchAll(/([A-Za-z][\w-]*-)\$\{/g)].map((m) => m[1]))];
  const used = (k: string) => words.has(k) || starts.some((x) => k.startsWith(x));
  const root = postcss.parse(css), vars = new Map<string, string>(), local = new Set<string>();
  root.walkDecls(/^--/, (d) => { if ((d.parent as Rule).selector === ':root') vars.set(d.prop, d.value); else if (!/\.(admin|pos|ps)\b/.test((d.parent as Rule).selector ?? '')) local.add(d.prop); });
  // the accent was vermilion: as a text or a line it becomes bronze
  Object.entries({ '--accent': '#8695a7', '--accent-dark': '#33537a', '--accent-btn-top': '#111111', '--accent-btn-bottom': '#111111', '--accent-text': '#ffffff', '--bg': '#f3f4f2', '--surface': '#eff0f2', '--text': '#111111', '--border': '#dadee2' }).forEach(([k, v]) => vars.set(k, v));
  const open = (v: string, n = 0): string => n > 5 ? v : v.replace(/var\((--[\w-]+)(?:,[^()]*)?\)/g, (m, k) => (vars.has(k) && !local.has(k) && COLOR.test((COLOR.lastIndex = 0, vars.get(k)!)) ? open(vars.get(k)!, n + 1) : m));
  const out = postcss.root();
  const walk = (from: Container, to: Container) => from.each((node) => {
    if (node.type === 'atrule') {
      const at = node as AtRule;
      if (!at.nodes || /keyframes|font-face/.test(at.name) || /print/.test(at.params)) return;
      const copy = postcss.atRule({ name: at.name, params: at.params, nodes: [] }); walk(at, copy); if (copy.nodes?.length) to.append(copy);
    } else if (node.type === 'rule') {
      const rule = node as Rule;
      const own = rule.selectors.filter((x) => !/\.(admin|pos|ps|receipt)\b/.test(x) && !/^(:root|html|body|\*)$/.test(x) && (x.match(/\.[A-Za-z][\w-]*/g) ?? []).every((k) => used(k.slice(1))));
      if (!own.length) return;
      const copy = postcss.rule({ selector: own.map((x) => (/^(html|:root|body)[^\s]*\s/.test(x) ? x.replace(/^(\S+)\s+/, '$1 :where(.wt) ') : `:where(.wt) ${x}`)).join(', ') });
      rule.each((d) => {
        if (d.type !== 'decl') return;
        const kind = kindOf(d.prop); if (!kind) return;
        const before = open(d.value), dark = kind === 'fill' && d.prop.startsWith('--') && /(ink|text|t$|gold|muted|soft|glow)/.test(d.prop);
        const after = before.replace(COLOR, (c) => night(c, dark ? 'text' : kind));
        if (after !== d.value) copy.append({ prop: d.prop, value: after, important: d.important });
      });
      if (copy.nodes.length) to.append(copy);
    }
  });
  walk(root, out);
  return `/* Written by scripts/night-css.ts from globals.css. Do not edit by hand. */\n${out.nodes.map((n) => n.toString().replace(/\s*\n\s*/g, ' ')).join('\n')}\n`;
}
export const nightCss = () => buildNight(readFileSync('src/app/globals.css', 'utf8'), read('src/components') + read('src/app/(store)') + readFileSync('src/app/not-found.tsx', 'utf8'));
if (process.argv[1]?.endsWith('night-css.ts')) writeFileSync('src/app/night.generated.css', nightCss());
