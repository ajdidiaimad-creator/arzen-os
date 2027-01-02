/** A plain line drawing of a bag, shown where a bag has no photo yet. It never stands for a real model. */
export function BagArt({ label }: { label?: string }) {
  return (
    <svg className="wt-art" viewBox="0 0 160 160" role="img" aria-label={label ?? 'حقيبة'} fill="none" stroke="currentColor" strokeWidth="1.2">
      <path d="M26 62h108l10 84H16Z" /><path d="M26 62l-4 34c20 10 96 10 116 0l-4-34" />
      <path d="M52 62V44a28 28 0 0 1 56 0v18M58 62V44a22 22 0 0 1 44 0v18" />
      <path d="M72 98h16v14H72z" /><path d="M80 103v4" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
