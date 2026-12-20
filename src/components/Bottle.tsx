/** Neutral bottle illustration shown until the owner uploads a real product photo (never a fake product photo). */
export function Bottle({ tone = 'gold', label }: { tone?: 'gold' | 'blue' | 'pink' | 'green' | 'amber' | 'navy'; label?: string }) {
  const c: Record<string, [string, string]> = { gold: ['#efe3c8', '#c9a96a'], blue: ['#bfeaf1', '#3fa7c0'], pink: ['#f7d3df', '#d9779a'], green: ['#c8e6cf', '#2f7d4f'], amber: ['#f3d9a8', '#b8741f'], navy: ['#c7cfe6', '#22325a'] };
  const [a, b] = c[tone] ?? c.gold;
  return (
    <svg viewBox="0 0 120 170" role="img" aria-label={label ?? 'زجاجة عطر'}>
      <defs><linearGradient id={`g-${tone}`} x1="0" x2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient>
        <linearGradient id="cap" x1="0" x2="1"><stop offset="0" stopColor="#f6e7b8" /><stop offset=".5" stopColor="#c9a24e" /><stop offset="1" stopColor="#8a6a26" /></linearGradient></defs>
      <rect x="44" y="8" width="32" height="30" rx="10" fill="url(#cap)" />
      <rect x="50" y="36" width="20" height="10" fill="#b8913f" />
      <path d="M22 62 Q22 46 40 46 H80 Q98 46 98 62 V146 Q98 162 82 162 H38 Q22 162 22 146 Z" fill={`url(#g-${tone})`} opacity=".92" />
      <path d="M30 66 L60 52 L90 66 L90 140 L60 154 L30 140 Z" fill="#fff" opacity=".12" />
      <rect x="40" y="88" width="40" height="40" rx="3" fill="#f7efd9" stroke="#b8913f" />
      <text x="60" y="104" textAnchor="middle" fontSize="7" fontFamily="serif" fill="#5a4520">ARZEN</text>
      <line x1="46" y1="110" x2="74" y2="110" stroke="#b8913f" strokeWidth=".6" />
    </svg>
  );
}
export function toneFor(moods?: string[] | null, i = 0) {
  if (moods?.includes('fresh')) return 'blue';
  if (moods?.includes('seduction')) return 'pink';
  if (moods?.includes('prestige')) return 'navy';
  return (['gold', 'amber', 'green'] as const)[i % 3];
}
