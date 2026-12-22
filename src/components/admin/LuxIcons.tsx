'use client';
/**
 * The back-office's illustrated icons: duotone, a soft gold gradient body with onyx details, 64-unit grid.
 * Each icon has one small idle motion (parts with class `m`, `m2`…) that the CSS runs slowly and speeds up on hover.
 */
import { useId } from 'react';

const INK = '#2A2219';
const CREAM = '#FBF4E4';

function body(name: string, g: string): React.ReactNode {
  const s = { stroke: INK, strokeWidth: 2, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  switch (name) {
    case 'orders': return <>
      <path d="M14 25h36l-3.2 29H17.2z" fill={g} {...s} />
      <path className="m" d="M24 25v-5a8 8 0 0 1 16 0v5" fill="none" {...s} />
      <path d="M20 31v15" stroke="#fff" strokeOpacity=".7" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="24" cy="29" r="1.6" fill={INK} /><circle cx="40" cy="29" r="1.6" fill={INK} />
    </>;
    case 'shipping': return <>
      <g className="m2"><path d="M1 27h7M0 33h9M3 39h5" stroke="#C39A55" strokeWidth="2.2" strokeLinecap="round" /></g>
      <rect x="9" y="19" width="30" height="23" rx="3" fill={g} {...s} />
      <path d="M39 27h9.5l7.5 8v7H39z" fill={CREAM} {...s} />
      <path d="M42 30h5.5l4.2 5H42z" fill={INK} />
      <path d="M15 26h12" stroke="#fff" strokeOpacity=".7" strokeWidth="2.2" strokeLinecap="round" />
      <g className="m wheel" style={{ transformOrigin: '19px 46px' }}><circle cx="19" cy="46" r="5.5" fill={INK} /><path d="M19 42.5v7M15.5 46h7" stroke="#E2C893" strokeWidth="1.6" /></g>
      <g className="m wheel" style={{ transformOrigin: '47px 46px' }}><circle cx="47" cy="46" r="5.5" fill={INK} /><path d="M47 42.5v7M43.5 46h7" stroke="#E2C893" strokeWidth="1.6" /></g>
    </>;
    case 'support': return <>
      <g className="m" style={{ transformOrigin: '32px 12px' }}>
        <circle cx="32" cy="14" r="3" fill={INK} />
        <path d="M19 43c0-15 4-26 13-26s13 11 13 26z" fill={g} {...s} />
        <path d="M15 43h34" {...s} strokeWidth="3" />
        <circle cx="32" cy="48.5" r="3.4" fill={INK} />
        <path d="M25 27c1-3 3-5 5-5.5" stroke="#fff" strokeOpacity=".75" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      </g>
      <path className="m2" d="M50 18l1.5 3.5L55 23l-3.5 1.5L50 28l-1.5-3.5L45 23l3.5-1.5z" fill="#C39A55" />
    </>;
    case 'inventory': return <>
      <path d="M12 28l20 9 20-9v20l-20 9-20-9z" fill={g} {...s} />
      <path d="M32 37v20" {...s} />
      <path d="M17 36l9 4" stroke="#fff" strokeOpacity=".65" strokeWidth="2.2" strokeLinecap="round" />
      <g className="m"><path d="M12 28l20-9 20 9-20 9z" fill={CREAM} {...s} /><path d="M22 23.5l20 9" stroke="#C39A55" strokeWidth="2.4" /></g>
    </>;
    case 'catalog': return <>
      <g className="m2"><circle cx="45" cy="13" r="1.8" fill="#C39A55" /><circle cx="50" cy="9" r="1.4" fill="#C39A55" /><circle cx="52" cy="16" r="1.2" fill="#C39A55" /></g>
      <rect x="26" y="9" width="12" height="9" rx="2" fill={INK} />
      <path d="M38 12h4" {...s} />
      <rect x="29" y="18" width="6" height="5" fill={g} {...s} />
      <rect className="m" x="17" y="23" width="30" height="32" rx="8" fill={g} {...s} />
      <rect x="24" y="34" width="16" height="11" rx="2" fill={CREAM} stroke={INK} strokeWidth="1.6" />
      <path d="M22 29v19" stroke="#fff" strokeOpacity=".7" strokeWidth="2.2" strokeLinecap="round" />
    </>;
    case 'pos': return <>
      <g className="m"><path d="M40 12h12v20H40z" fill={CREAM} {...s} /><path d="M43 18h6M43 23h4" stroke="#C39A55" strokeWidth="1.8" strokeLinecap="round" /></g>
      <rect x="13" y="20" width="26" height="15" rx="2.5" fill={INK} />
      <path d="M17 26h8" stroke="#E2C893" strokeWidth="2" strokeLinecap="round" />
      <path d="M9 37h46v14a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3z" fill={g} {...s} />
      <path d="M16 43h4M24 43h4M32 43h4M16 48h4M24 48h4M32 48h4" stroke={INK} strokeWidth="2" strokeLinecap="round" />
    </>;
    case 'flash': return <>
      <circle className="m2" cx="32" cy="32" r="22" fill="#E8C987" opacity=".35" />
      <path className="m" d="M36 6L15 36h14l-4 22 23-32H34z" fill={g} {...s} />
      <path d="M31 14l-8 12" stroke="#fff" strokeOpacity=".75" strokeWidth="2.2" strokeLinecap="round" />
    </>;
    case 'reports': return <>
      <path d="M9 54h46" {...s} />
      <rect className="m bar" x="13" y="36" width="9" height="18" rx="2" fill={g} {...s} style={{ transformOrigin: '17px 54px' }} />
      <rect className="m bar b2" x="27.5" y="26" width="9" height="28" rx="2" fill={g} {...s} style={{ transformOrigin: '32px 54px' }} />
      <rect className="m bar b3" x="42" y="16" width="9" height="38" rx="2" fill={g} {...s} style={{ transformOrigin: '46px 54px' }} />
      <path className="m2" d="M11 30l14-9 10 5 16-14" fill="none" stroke="#B08A50" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="4 4" />
    </>;
    case 'marketing': return <>
      <path d="M11 27h9l22-12v34L20 37h-9z" fill={g} {...s} />
      <path d="M17 37l3.5 12h6.5l-3.5-12" fill={CREAM} {...s} />
      <path className="m" d="M48 25a9 9 0 0 1 0 14" fill="none" stroke="#B08A50" strokeWidth="2.4" strokeLinecap="round" />
      <path className="m b2" d="M52.5 20a16 16 0 0 1 0 24" fill="none" stroke="#B08A50" strokeWidth="2.4" strokeLinecap="round" />
    </>;
    case 'customers': return <>
      <g className="m2"><circle cx="42" cy="21" r="7" fill={CREAM} {...s} /><path d="M30 49c0-9 5-14 12-14s12 5 12 14z" fill={CREAM} {...s} /></g>
      <g className="m"><circle cx="25" cy="25" r="8" fill={g} {...s} /><path d="M10 54c0-10 6-16 15-16s15 6 15 16z" fill={g} {...s} /></g>
    </>;
    case 'finance': return <>
      <ellipse cx="27" cy="51" rx="15" ry="5" fill={g} {...s} />
      <path d="M12 44v7M42 44v7" {...s} />
      <ellipse cx="27" cy="44" rx="15" ry="5" fill={g} {...s} />
      <path d="M12 37v7M42 37v7" {...s} />
      <ellipse cx="27" cy="37" rx="15" ry="5" fill={CREAM} {...s} />
      <g className="m" style={{ transformOrigin: '46px 17px' }}><circle cx="46" cy="17" r="9" fill={g} {...s} /><circle cx="46" cy="17" r="4.5" fill="none" stroke={INK} strokeWidth="1.6" /></g>
    </>;
    case 'loyalty': return <>
      <path d="M12 45L9 21l13 11 10-17 10 17 13-11-3 24z" fill={g} {...s} />
      <rect x="12" y="45" width="40" height="7" rx="2" fill={INK} />
      <circle cx="32" cy="35" r="3" fill={CREAM} stroke={INK} strokeWidth="1.6" />
      <path className="m" d="M52 8l1.6 3.9 3.9 1.6-3.9 1.6L52 19l-1.6-3.9-3.9-1.6 3.9-1.6z" fill="#C39A55" />
      <path className="m b2" d="M14 9l1 2.5 2.5 1-2.5 1L14 16l-1-2.5-2.5-1 2.5-1z" fill="#C39A55" />
    </>;
    case 'store': return <>
      <rect x="11" y="27" width="42" height="27" rx="2" fill={CREAM} {...s} />
      <path d="M27 54V39h10v15" fill={INK} />
      <rect x="15" y="34" width="9" height="9" rx="1.5" fill={g} stroke={INK} strokeWidth="1.6" />
      <rect x="40" y="34" width="9" height="9" rx="1.5" fill={g} stroke={INK} strokeWidth="1.6" />
      <g className="m" style={{ transformOrigin: '32px 14px' }}>
        <path d="M9 18l4-7h38l4 7z" fill={INK} />
        <path d="M9 18h46v4a5.75 5.75 0 0 1-11.5 0 5.75 5.75 0 0 1-11.5 0 5.75 5.75 0 0 1-11.5 0A5.75 5.75 0 0 1 9 22z" fill={g} {...s} />
        <path d="M20.5 18v4M32 18v4M43.5 18v4" stroke={INK} strokeWidth="1.4" />
      </g>
      <path className="m2" d="M50 6l1.3 3.2 3.2 1.3-3.2 1.3L50 15l-1.3-3.2-3.2-1.3 3.2-1.3z" fill="#C39A55" />
    </>;
    default: return <circle cx="32" cy="32" r="18" fill={g} stroke={INK} strokeWidth="2" />;
  }
}

export function LuxIcon({ name, size = 52 }: { name: string; size?: number }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg className={`lxi lxi-${name}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`lg${id}`} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#F6E3B0" /><stop offset=".55" stopColor="#D9B470" /><stop offset="1" stopColor="#B58B4C" />
        </linearGradient>
      </defs>
      <ellipse cx="32" cy="59" rx="18" ry="2.6" fill="#2A2219" opacity=".12" />
      {body(name, `url(#lg${id})`)}
    </svg>
  );
}
