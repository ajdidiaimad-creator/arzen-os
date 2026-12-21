/**
 * The «التقسيمات» home section picture (ADR-038): a gold-edged shelf of sample vials.
 * Glass sample vials are drawn in SVG (gold cap, tinted juice, glass highlight); names on the tags are real products with a cut-out.
 */
type Item = { slug: string; name: string; url: string };
const TINTS = ['#C9813A', '#B5475C', '#D7B46A', '#7E5A3C', '#E3C9A0', '#9C3E52', '#BF9A5A'];

export function Vial({ tint, h = 150, label }: { tint: string; h?: number; label?: string }) {
  const w = 34, H = h;
  return (
    <span className="dv-vial" style={{ width: w + 26 }}>
      <svg viewBox={`0 0 ${w} ${H}`} width={w} height={H} aria-hidden>
        <defs>
          <linearGradient id={`g${tint.slice(1)}`} x1="0" x2="1"><stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset=".25" stopColor="#fff" stopOpacity=".12" /><stop offset=".8" stopColor="#000" stopOpacity=".08" /><stop offset="1" stopColor="#fff" stopOpacity=".3" /></linearGradient>
          <linearGradient id="dvcap" x1="0" x2="1"><stop offset="0" stopColor="#8C6A3A" /><stop offset=".35" stopColor="#E9D5A6" /><stop offset=".6" stopColor="#C3A16A" /><stop offset="1" stopColor="#7A5A2E" /></linearGradient>
        </defs>
        <rect x="6" y="0" width={w - 12} height="26" rx="3" fill="url(#dvcap)" />
        <rect x="6" y="22" width={w - 12} height="4" fill="#6E5229" opacity=".5" />
        <rect x="3" y="26" width={w - 6} height={H - 28} rx={(w - 6) / 2} fill="#FBFAF7" opacity=".75" stroke="#D8CDBB" strokeWidth=".8" />
        <rect x="5" y={H * 0.36} width={w - 10} height={H - H * 0.36 - 4} rx={(w - 10) / 2} fill={tint} opacity=".82" />
        <rect x="3" y="26" width={w - 6} height={H - 28} rx={(w - 6) / 2} fill={`url(#g${tint.slice(1)})`} />
        <rect x="8" y="34" width="3" height={H - 50} rx="1.5" fill="#fff" opacity=".7" />
      </svg>
      {label && <small className="dv-tag latin">{label}</small>}
    </span>
  );
}

export function DiscoveryArt({ items }: { items: Item[] }) {
  const six = items.slice(0, 6);
  return (
    <div className="dv-rack" aria-hidden>
      <span className="dv-row">{six.map((b, k) => <Vial key={b.slug} tint={TINTS[k % TINTS.length]} h={k % 2 ? 150 : 170} label={b.name.replace(/\s*-?\s*\d+\s*ml$/i, '')} />)}</span>
      <span className="dv-shelf" />
    </div>
  );
}
