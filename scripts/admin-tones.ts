/**
 * ADR-139: writes src/app/tones.generated.css, the colour sets of the back office and the till, from the styles that already exist.
 * Every colour of a rule that those pages use becomes a variable with one value for each set, so the original (cream) look
 * and the store stay exactly as written. Run `npx tsx scripts/admin-tones.ts` after changing a colour in the back-office styles.
 */
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import postcss, { type AtRule, type Container, type Rule } from 'postcss';

interface Palette { hue: number; sat: number; ink: string; primary: string; gold?: number; goldText: string; dark?: boolean }
const PALETTES: Record<string, Palette> = {
  emerald: { hue: 130, sat: 0.24, ink: '#12261E', primary: '#0F4433', goldText: '#7E5E22' },
  navy: { hue: 216, sat: 0.32, ink: '#101B33', primary: '#1A2F5A', goldText: '#7A5B26' },
  burgundy: { hue: 350, sat: 0.3, ink: '#2C1017', primary: '#6B1A2E', gold: 14, goldText: '#93443F' },
  black: { hue: 38, sat: 0.12, ink: '#F6EFE1', primary: '#C9A15E', goldText: '#E4C482', dark: true },
};
const FILES = ['globals', 'tombola', 'gift-editor', 'store-editor', 'admin', 'boards'].map((f) => `src/app/${f}.css`);
const COLOR = /#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|rgba?\(([^()]+)\)/gi;
const PAINT = /^(--|color$|background|border|outline|box-shadow|text-shadow|fill$|stroke$|accent-color|caret-color|filter$|scrollbar-color)/;
type Kind = 'text' | 'fill' | 'shadow';

const read = (dir: string): string => readdirSync(dir).map((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? read(p) : p.endsWith('.tsx') ? readFileSync(p, 'utf8') : ''; }).join('\n');
/** Every word in the pages of the back office and the till: a class that is not among them cannot be on those pages. */
const source = read('src/components/admin') + read('src/components/pos') + read('src/app/admin/(shell)') + read('src/app/pos');
const words = new Set(source.match(/[A-Za-z][\w-]*/g));
/** Classes built in the code, such as `lv-${level}`. */
const starts = [...new Set([...source.matchAll(/([A-Za-z][\w-]*-)\$\{/g)].map((m) => m[1]))];
const used = (c: string) => words.has(c) || starts.some((s) => c.startsWith(s));

function hsl(r: number, g: number, b: number) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  const h = !d ? 0 : max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l] as const;
}
const say = (h: number, s: number, l: number, a: number) => `hsl(${Math.round(h)} ${+(s * 100).toFixed(1)}% ${+(l * 100).toFixed(1)}%${a < 1 ? ` / ${+a.toFixed(3)}` : ''})`;
const fade = (hex: string, a: number) => (a < 1 ? hex + Math.round(a * 255).toString(16).padStart(2, '0') : hex);

/** The colour of a set that takes the place of one of the original colours; null keeps the original. */
function swap([r, g, b, a]: number[], kind: Kind, p: Palette): string | null {
  const [h, s, l] = hsl(r, g, b), text = kind === 'text';
  if (kind === 'shadow' && l < 0.35 && a < 1) return `rgb(0 0 0 / ${+Math.min(1, a * (p.dark ? 1.3 : 0.8)).toFixed(3)})`;
  if (!(s < 0.06 || (h >= 18 && h <= 62))) { // red, green, blue: they carry a meaning and only follow the dark set
    if (!p.dark) return null;
    return text ? (l < 0.55 ? say(h, Math.min(s, 0.6), 0.72, a) : null) : l > 0.85 ? say(h, 0.3, 0.17, a) : null;
  }
  if (l > 0.995) return !p.dark || text ? null : a < 1 ? `rgb(255 240 210 / ${+(a * 0.08).toFixed(3)})` : '#1D1A15';
  if (l > 0.78) {
    if (text) return null;
    if (p.dark) return say(p.hue, 0.16, l > 0.985 ? 0.1 : l > 0.965 ? 0.075 : l > 0.93 ? 0.095 : l > 0.89 ? 0.18 : 0.26, a);
    return say(p.hue, Math.min(0.5, p.sat * (3 - 2 * l)), l, a);
  }
  if (l < 0.22) return fade(text ? p.ink : p.primary, a);
  if (s < 0.33 && l < 0.72) return p.dark ? say(38, 0.16, Math.max(0.62, 1 - l), a) : say(p.hue, Math.min(s, 0.14), text ? Math.min(0.44, l * 0.96) : l * 0.96, a);
  if (l < 0.5 && text) return fade(p.goldText, a);
  return p.gold != null ? say(p.gold, s * 0.85, l, a) : null;
}

const vars = new Map<string, string[]>();
function recolor(prop: string, value: string): string {
  return value.replace(COLOR, (raw: string, hex?: string, list?: string) => {
    let c: number[];
    if (hex) { const x = hex.length < 5 ? [...hex].map((z) => z + z).join('') : hex; c = [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)).concat(x.length > 6 ? parseInt(x.slice(6), 16) / 255 : 1); }
    else { c = list!.split(/[,\s/]+/).filter(Boolean).map(Number); if (c.length < 4) c.push(1); }
    if (c.some(Number.isNaN)) return raw;
    const light = hsl(c[0], c[1], c[2])[2] > 0.78;
    const kind: Kind = /shadow|^filter/.test(prop) ? 'shadow' : /^(color|stroke|fill)$/.test(prop) || (prop.startsWith('--') && !light) ? 'text' : 'fill';
    const next = Object.values(PALETTES).map((p) => swap(c, kind, p) ?? raw);
    if (next.every((v) => v === raw)) return raw;
    const name = `--t-${c.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('')}${c[3] < 1 ? '-' + Math.round(c[3] * 100) : ''}-${kind[0]}`;
    vars.set(name, next);
    return `var(${name})`;
  });
}

function scope(sel: string): string | null {
  const s = sel.trim();
  if (/^(:root|html|body)$/.test(s)) return '[data-tone]';
  if (/^(html|body)\b|::(selection|-webkit)|@/.test(s)) return null;
  const classes = [...s.matchAll(/\.([A-Za-z][\w-]*)/g)].map((m) => m[1]);
  return classes.every(used) ? `[data-tone] ${s}` : null;
}

function walk(from: Container, to: Container) {
  from.each((node) => {
    if (node.type === 'atrule') {
      if (!['media', 'supports'].includes((node as AtRule).name) || /print/.test((node as AtRule).params)) return;
      const at = postcss.atRule({ name: (node as AtRule).name, params: (node as AtRule).params, nodes: [] });
      walk(node as AtRule, at);
      if (at.nodes?.length) to.append(at);
    } else if (node.type === 'rule') {
      const sels = (node as Rule).selectors.map(scope).filter((x): x is string => !!x);
      if (!sels.length) return;
      const rule = postcss.rule({ selector: sels.join(','), nodes: [] });
      (node as Rule).each((d) => {
        if (d.type !== 'decl' || !PAINT.test(d.prop) || /url\(/.test(d.value) || /^(border-radius|border-collapse|border-spacing|background-(size|position|repeat|clip))/.test(d.prop)) return;
        rule.append(postcss.decl({ prop: d.prop, value: recolor(d.prop, d.value.replace(/\s+/g, ' ')), important: d.important }));
      });
      if (rule.nodes.length) to.append(rule);
    }
  });
}

export function build(): string {
  vars.clear();
  const out = postcss.root();
  for (const f of FILES) walk(postcss.parse(readFileSync(f, 'utf8')), out);
  const rules = out.nodes.map((n) => n.toString().replace(/\n\s*/g, '')).join('\n');
  const sets = Object.keys(PALETTES).map((k, i) => `[data-tone=${k}]{${[...vars].map(([n, v]) => `${n}:${v[i]}`).join(';')}}`).join('\n');
  return `/* Written by scripts/admin-tones.ts (ADR-139). Do not edit: change the styles or the script and run it again. */\n${sets}\n@media screen{\n${rules}\n}\n`;
}
if (process.argv[1]?.endsWith('admin-tones.ts')) { const css = build(); writeFileSync('src/app/tones.generated.css', css); console.log(`${vars.size} colours, ${(css.length / 1024).toFixed(0)} KB`); }
