'use client';
/** The kinds of bag as one large index: the picture beside it follows the line under the pointer. On a phone every line carries its own picture. */
import { useState } from 'react';
import Link from './LLink';
import { imgSet } from '@/lib/img';
import { BagArt } from './watch/BagArt';

export type BagKind = { k: string; name: string; count: string; href: string; src: string | null };
export function BagIndex({ kinds }: { kinds: BagKind[] }) {
  const [at, setAt] = useState(0);
  return (
    <div className="wt-idx">
      <div className="wt-idx-p" aria-hidden>{kinds.map((x, i) => <span key={x.k} className={i === at ? 'on' : ''}>{x.src ? <img {...imgSet(x.src, '(max-width: 760px) 1px, 560px', 1080)} alt="" loading="lazy" /> : <BagArt />}</span>)}</div>
      <ul>{kinds.map((x, i) => (
        <li key={x.k} className={i === at ? 'on' : ''}><Link href={x.href} onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)}>
          <span className="wt-idx-i" aria-hidden>{x.src ? <img {...imgSet(x.src, '88px', 256)} alt="" loading="lazy" /> : <BagArt />}</span><b>{x.name}</b><small>{x.count}</small></Link></li>))}</ul>
    </div>
  );
}
