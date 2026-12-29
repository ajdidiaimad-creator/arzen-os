/**
 * ADR-117: the pointed double arch of the «تسوق حسب الفئة» pictures, in thin gold round the bottle. Lines only, drawn once.
 * The star-and-cross zellij that fell on the wall beside it was taken out by the owner (ADR-141).
 */
const ARCH = 'M2 158V64C2 30 22 17 50 2 78 17 98 30 98 64V158';

export function HeroArch() {
  return (
    <div className="ha" aria-hidden>
      <svg className="ha-a" viewBox="0 0 100 160" fill="none">
        <defs><linearGradient id="ha-gold" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fbe7b8" /><stop offset=".5" stopColor="#d3a254" /><stop offset="1" stopColor="#d3a254" stopOpacity="0" /></linearGradient></defs>
        <path d={ARCH} stroke="url(#ha-gold)" vectorEffect="non-scaling-stroke" strokeWidth="2" />
        <path d={ARCH} stroke="url(#ha-gold)" vectorEffect="non-scaling-stroke" strokeWidth="1" opacity=".55" transform="translate(3.5 4) scale(.93 .975)" />
      </svg>
    </div>
  );
}
