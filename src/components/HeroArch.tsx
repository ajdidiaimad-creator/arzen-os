/**
 * ADR-117, the Moroccan touch: the pointed double arch of the «تسوق حسب الفئة» pictures, in thin gold round the bottle, and
 * star-and-cross zellij falling on the dark wall like light through a carved screen. Lines only, drawn once, no pictures.
 */
const S = 40, H = S / Math.SQRT2; // half a tile, half the side of the straight square
const STAR = `M0-${S} ${S} 0 0 ${S}-${S} 0ZM-${H}-${H}H${H}V${H}H-${H}Z`;
const ARCH = 'M2 158V64C2 30 22 17 50 2 78 17 98 30 98 64V158';

export function HeroArch() {
  return (
    <div className="ha" aria-hidden>
      <svg className="ha-z"><defs><pattern id="ha-zellij" width={S * 2} height={S * 2} patternUnits="userSpaceOnUse"><path d={STAR} transform={`translate(${S} ${S})`} fill="none" stroke="#e9c27c" strokeWidth="1" /></pattern></defs><rect width="100%" height="100%" fill="url(#ha-zellij)" /></svg>
      <svg className="ha-a" viewBox="0 0 100 160" fill="none">
        <defs><linearGradient id="ha-gold" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fbe7b8" /><stop offset=".5" stopColor="#d3a254" /><stop offset="1" stopColor="#d3a254" stopOpacity="0" /></linearGradient></defs>
        <path d={ARCH} stroke="url(#ha-gold)" vectorEffect="non-scaling-stroke" strokeWidth="2" />
        <path d={ARCH} stroke="url(#ha-gold)" vectorEffect="non-scaling-stroke" strokeWidth="1" opacity=".55" transform="translate(3.5 4) scale(.93 .975)" />
      </svg>
    </div>
  );
}
