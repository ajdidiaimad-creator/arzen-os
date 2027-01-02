/** Smaller copies of an uploaded or bundled picture, made by Next's image service (WebP, cached for a month). */
const WIDTHS = [256, 384, 640, 828, 1200, 1920] as const; // all in next.config images sizes
const at = (src: string, w: number) => `/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=75`;
/** `src`, `srcSet` and `sizes` for an <img>; other hosts, SVG and GIF files are left as they are. */
export function imgSet(src: string, sizes: string, max: number = 828): { src: string; srcSet?: string; sizes?: string } {
  if (!/^\/(?!\/)[^?]+\.(webp|png|jpe?g|avif)$/i.test(src)) return { src };
  const w = WIDTHS.filter((x) => x <= max);
  return { src: at(src, w.find((x) => x >= 640) ?? w[w.length - 1]), srcSet: w.map((x) => `${at(src, x)} ${x}w`).join(', '), sizes };
}

/** One small copy, where a srcset is not possible (CSS url()). */
export const imgAt = (src: string, w: (typeof WIDTHS)[number]) => (/^\/(?!\/)[^?]+\.(webp|png|jpe?g|avif)$/i.test(src) ? at(src, w) : src);
