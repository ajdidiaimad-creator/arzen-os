/** A plain line drawing of a watch, shown where a product has no photo yet. It never stands for a real model. */
export function WatchArt({ label }: { label?: string }) {
  return (
    <svg className="wt-art" viewBox="0 0 120 160" role="img" aria-label={label ?? 'ساعة'} fill="none" stroke="currentColor" strokeWidth="1.2">
      <path d="M42 42 46 6h28l4 36M42 118l4 36h28l4-36" />
      <circle cx="60" cy="80" r="42" /><circle cx="60" cy="80" r="36" />
      <path d="M102 76h5v8h-5" />
      {Array.from({ length: 12 }, (_, i) => <path key={i} d="M60 48v6" transform={`rotate(${i * 30} 60 80)`} />)}
      <path d="M60 80V58M60 80l14 9" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
