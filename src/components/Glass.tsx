import './Glass.css';

/**
 * ADR-109 — ARZEN's glass icons: rounded tiles of tinted glass with a light rim, in the spirit of a phone's home screen.
 * Every symbol is drawn here for ARZEN (no Apple artwork, no SF Symbols). Two layers give depth: `gb` lies behind and lets
 * the tile's colour through, `gf` sits in front. The glass is painted with gradients only, so a page full of tiles costs
 * nothing to scroll; real background blur is kept for the phone bottom bar and the header buttons over the hero.
 */
const G = {
  home: <><path className="gb" d="M10.1 3.6a3 3 0 0 1 3.8 0l6 4.9A3 3 0 0 1 21 10.8V18a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-7.2a3 3 0 0 1 1.1-2.3Z" /><path className="gf" d="M9 15.5a3 3 0 0 1 6 0V21H9Z" /></>,
  all: <><rect className="gf" x="3" y="3" width="8.2" height="8.2" rx="2.6" /><rect className="gb" x="12.8" y="3" width="8.2" height="8.2" rx="2.6" /><rect className="gb" x="3" y="12.8" width="8.2" height="8.2" rx="2.6" /><rect className="gf" x="12.8" y="12.8" width="8.2" height="8.2" rx="2.6" /></>,
  perfume: <><rect className="gb" x="5" y="9" width="14" height="12.5" rx="3.6" /><path className="gf" d="M10.3 6.8h3.4V9h-3.4z" /><rect className="gf" x="8.7" y="2.3" width="6.6" height="4.7" rx="1.5" /><rect className="gf" x="8.3" y="12.7" width="7.4" height="5" rx="1.3" /></>,
  oil: <><path className="gb" d="M12 2.5c.5 0 .9.2 1.2.6 3.1 3.9 5.8 7.3 5.8 11a7 7 0 0 1-14 0c0-3.7 2.7-7.1 5.8-11 .3-.4.7-.6 1.2-.6Z" /><path className="gf" d="M8.3 13.2c.6 0 1 .5 1 1a2.8 2.8 0 0 0 2.7 2.8 1 1 0 0 1 0 2 4.8 4.8 0 0 1-4.7-4.8c0-.5.4-1 1-1Z" /></>,
  musk: <><rect className="gb" x="3.5" y="9" width="17" height="12" rx="4.2" /><rect className="gf" x="6" y="3.5" width="12" height="5.5" rx="1.9" /><circle className="gf" cx="12" cy="15" r="2.9" /></>,
  coffret: <><path className="gb" d="M4.5 12h15v6a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3Z" /><rect className="gf" x="2.8" y="7.6" width="18.4" height="4.6" rx="1.6" /><path className="gf" d="M10.9 12h2.2v9h-2.2z" /><path className="gl" d="M12 7.4C10.9 4.3 9.3 3 7.9 3a2 2 0 0 0-2 2c0 1.7 2.2 2.4 6.1 2.4Zm0 0C13.1 4.3 14.7 3 16.1 3a2 2 0 0 1 2 2c0 1.7-2.2 2.4-6.1 2.4Z" /></>,
  vial: <><path className="gb" d="M8.2 8.5h7.6v9.2a3.8 3.8 0 0 1-7.6 0Z" /><rect className="gf" x="8.9" y="2.3" width="6.2" height="5" rx="1.5" /><path className="gf" d="M8.2 13.2h7.6v4.5a3.8 3.8 0 0 1-7.6 0Z" /></>,
  bag: <><path className="gl" d="M8.4 9V7a3.6 3.6 0 0 1 7.2 0v2" /><path className="gb" d="M6.1 7.8h11.8a2 2 0 0 1 2 1.8l.8 8.2a3 3 0 0 1-3 3.3H6.3a3 3 0 0 1-3-3.3l.8-8.2a2 2 0 0 1 2-1.8Z" /><path className="gl" d="M8.7 13.2a3.5 3.5 0 0 0 6.6 0" /></>,
  user: <><circle className="gf" cx="12" cy="7.7" r="4.5" /><path className="gb" d="M12 13.7c4.7 0 8 2.7 8 5.6 0 1.2-.9 2-2.2 2H6.2C4.9 21.3 4 20.5 4 19.3c0-2.9 3.3-5.6 8-5.6Z" /></>,
  day: <><circle className="gf" cx="12" cy="12" r="4.3" /><path className="gl gs" d="M12 2.7v2M12 19.3v2M2.7 12h2M19.3 12h2M5.4 5.4l1.4 1.4M17.2 17.2l1.4 1.4M18.6 5.4l-1.4 1.4M6.8 17.2l-1.4 1.4" /></>,
  phone: <><rect className="gb" x="5.8" y="2.2" width="12.4" height="19.6" rx="3.4" /><path className="gl" d="m9 12.4 2.2 2.2 4-4.6" /></>,
  finder: <><circle className="gb" cx="10.5" cy="10.5" r="7.5" /><path className="gl" d="m16.2 16.2 4.3 4.3" /><path className="gf" d="M10.5 14.3c-2.3-1.5-3.7-2.9-3.7-4.5a2 2 0 0 1 3.7-1.1 2 2 0 0 1 3.7 1.1c0 1.6-1.4 3-3.7 4.5Z" /></>,
  sets: <><rect className="gb" x="2.8" y="10.5" width="9" height="10.5" rx="2.6" /><rect className="gf" x="5" y="6" width="4.6" height="3.6" rx="1.1" /><rect className="gf" x="13.2" y="8" width="8" height="13" rx="2.6" /><rect className="gb" x="15" y="3" width="4.4" height="4" rx="1.2" /></>,
  letter: <><rect className="gb" x="2.5" y="5" width="19" height="14.5" rx="3.4" /><path className="gl" d="m4.3 7.7 6 4.7a2.8 2.8 0 0 0 3.4 0l6-4.7" /></>,
  check: <path className="gl gk" d="m5.5 12.6 4.3 4.3 8.7-9.6" />,
} as const;
export type GlassKey = keyof typeof G;
export type GlassTone = 'emerald' | 'gold' | 'wine' | 'onyx' | 'amber';

/** `sm` 38 px (bars), `md` 54 px (sections), `lg` 84 px (big steps). Decorative: the text beside it names it. */
export function Glass({ k, tone = 'onyx', size = 'md' }: { k: GlassKey; tone?: GlassTone; size?: 'sm' | 'md' | 'lg' }) {
  return <span className={`gx gx-${tone} gx-${size}`} aria-hidden><svg viewBox="0 0 24 24">{G[k]}</svg></span>;
}
