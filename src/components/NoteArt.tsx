/**
 * Small drawn ingredients for the mood cards (ADR-037): the notes show as pictures instead of words.
 * Hand-made SVG (no stock images), soft colours with a champagne outline so they sit on the ivory cards.
 */
const ART: Record<string, React.ReactNode> = {
  rose: (
    <g>
      <path d="M32 54c-1-8 0-14 2-20" stroke="#5E7A4A" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <path d="M33 44c6-2 10 0 12 4-6 2-10 1-12-4z" fill="#7C9A62" />
      <path d="M32 12c10 0 17 7 17 16s-8 14-17 14-17-6-17-14 7-16 17-16z" fill="#C8475E" />
      <path d="M32 16c6 0 11 4 11 10s-5 10-11 10-11-4-11-10 5-10 11-10z" fill="#E06C80" />
      <path d="M26 24c2-4 9-6 12-2 2 3-1 8-6 8s-8-2-6-6z" fill="#B23A50" />
      <path d="M29 25c1-2 5-3 6-1" stroke="#F3B3BE" strokeWidth="1.4" fill="none" strokeLinecap="round" />
    </g>
  ),
  fruit: (
    <g>
      <circle cx="26" cy="38" r="13" fill="#E9785A" /><circle cx="22" cy="33" r="4" fill="#F6B08E" opacity=".7" />
      <circle cx="41" cy="40" r="10" fill="#8E2F4A" /><circle cx="38" cy="36" r="3" fill="#C25A78" opacity=".7" />
      <path d="M27 25c0-5 3-9 7-11" stroke="#6B4A2E" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M33 16c5-3 10-1 12 3-5 2-9 1-12-3z" fill="#7C9A62" />
    </g>
  ),
  vanilla: (
    <g>
      <path d="M14 50C24 40 36 26 50 12" stroke="#4A2E1C" strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M18 52C28 42 40 28 52 16" stroke="#6B4429" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <g transform="translate(40 40)">
        {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="0" cy="-8" rx="4.6" ry="8" fill="#F7EBCB" stroke="#E2CE9A" strokeWidth=".8" transform={`rotate(${a})`} />)}
        <circle r="3.4" fill="#E9C46A" />
      </g>
    </g>
  ),
  oud: (
    <g>
      <path d="M12 40l22-14 8 4-22 15z" fill="#5A3A22" /><path d="M12 40l8 5v4l-8-5z" fill="#3E2615" />
      <path d="M26 46l20-10 6 4-19 11z" fill="#7A5232" /><path d="M26 46l7 5v3l-7-4z" fill="#4F321D" />
      <path d="M20 37l10-6M32 46l9-5" stroke="#9C7048" strokeWidth="1" />
      <path d="M36 22c-3-5 2-8 0-13M42 24c-3-4 2-7 0-11" stroke="#C3A16A" strokeWidth="1.3" fill="none" strokeLinecap="round" opacity=".8" />
    </g>
  ),
  leather: (
    <g>
      <path d="M14 18c6-3 30-3 36 0 3 8 3 22 0 30-6 3-30 3-36 0-3-8-3-22 0-30z" fill="#7A4A2B" />
      <path d="M18 22c5-2 23-2 28 0 2 6 2 16 0 22-5 2-23 2-28 0-2-6-2-16 0-22z" fill="none" stroke="#C9A06A" strokeWidth="1.2" strokeDasharray="3 2.4" />
      <circle cx="32" cy="33" r="4" fill="#C3A16A" /><circle cx="32" cy="33" r="1.6" fill="#7A4A2B" />
    </g>
  ),
  amber: (
    <g>
      <path d="M20 26l10-8 10 4 2 12-9 8-12-4z" fill="#D9892E" /><path d="M24 26l6-5 6 3-2 7-7 2z" fill="#F2B860" opacity=".8" />
      <path d="M36 40l8-6 8 4 0 9-8 5-8-4z" fill="#B8641E" /><path d="M40 41l4-3 4 2-1 4-4 1z" fill="#E59A47" opacity=".8" />
      <path d="M14 42l6-3 5 3-1 6-6 2-4-3z" fill="#E2A24A" />
    </g>
  ),
  citrus: (
    <g>
      <circle cx="30" cy="34" r="17" fill="#F2C230" /><circle cx="30" cy="34" r="14" fill="#FBE79A" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <path key={a} d="M30 34L30 21" stroke="#F2C230" strokeWidth="1.6" transform={`rotate(${a} 30 34)`} />)}
      <circle cx="30" cy="34" r="2.2" fill="#F2C230" />
      <path d="M44 16c4-3 9-2 11 2-4 3-8 2-11-2z" fill="#7C9A62" />
    </g>
  ),
  sea: (
    <g>
      <path d="M8 38c6-6 12-6 18 0s12 6 18 0 12-6 14 0v14H8z" fill="#6FA7C4" />
      <path d="M8 44c6-5 12-5 18 0s12 5 18 0 12-5 14 0v8H8z" fill="#3F7EA3" />
      <path d="M12 36c5-4 10-4 14 0M36 36c5-4 10-4 14 0" stroke="#EAF4F8" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d="M40 18c-2 6 1 10 6 10s7-5 5-10c-2-4-9-4-11 0z" fill="#F3E3D3" stroke="#D9BFA0" strokeWidth="1" />
      <path d="M43 18l2 9M47 17l0 10M50 19l-2 8" stroke="#D9BFA0" strokeWidth=".9" />
    </g>
  ),
  musk: (
    <g>
      <circle cx="26" cy="30" r="9" fill="#FFFFFF" /><circle cx="36" cy="26" r="10" fill="#FBFAF7" /><circle cx="38" cy="36" r="9" fill="#FFFFFF" /><circle cx="28" cy="38" r="8" fill="#F7F4EE" />
      <path d="M22 44c3 2 18 2 22 0" stroke="#B9A27C" strokeWidth="1.6" fill="none" />
      <path d="M24 44c-4 4-6 8-6 12M40 44c4 4 6 8 6 12M32 46v10" stroke="#8C6A45" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <circle cx="32" cy="32" r="16" fill="none" stroke="#E8E2D9" strokeWidth="1" />
    </g>
  ),
};

const WORDS: [RegExp, string][] = [
  [/ورد|rose/i, 'rose'], [/فواكه|fruit/i, 'fruit'], [/فانيلا|vanill/i, 'vanilla'], [/عود|oud/i, 'oud'], [/جلد|cuir/i, 'leather'],
  [/عنبر|ambre/i, 'amber'], [/حمضيات|agrume/i, 'citrus'], [/بحر|marin/i, 'sea'], [/مسك|musc/i, 'musk'],
];

export function noteArtKey(word: string) { return WORDS.find(([re]) => re.test(word))?.[1] ?? null; }

export function NoteArt({ word, className, label = word }: { word: string; className?: string; /** text of the drawing in the page's language; empty when it only decorates */ label?: string }) {
  const k = noteArtKey(word);
  if (!k) return null;
  return (
    <span className={className} {...(label ? { title: label, role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      <svg viewBox="0 0 64 64" width="64" height="64">{ART[k]}</svg>
    </span>
  );
}
