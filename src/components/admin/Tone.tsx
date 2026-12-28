'use client';
/** ADR-139: the colours of the back office and the till, chosen by each person on their own device and kept in a cookie. */
import { createContext, useContext, useMemo, useState } from 'react';
import { TONES, TONE_COOKIE, type Tone } from '@/lib/tones';

const Ctx = createContext<{ tone: Tone; set: (t: Tone) => void }>({ tone: 'cream', set: () => {} });
const useTone = () => useContext(Ctx);

export function ToneRoot({ tone: first, children }: { tone: Tone; children: React.ReactNode }) {
  const [tone, setTone] = useState(first);
  const value = useMemo(() => ({ tone, set: (t: Tone) => { setTone(t); document.cookie = `${TONE_COOKIE}=${t}; path=/; max-age=31536000; samesite=lax`; } }), [tone]);
  return <Ctx.Provider value={value}><div className="tone" data-tone={tone === 'cream' ? undefined : tone}>{children}</div></Ctx.Provider>;
}

/** The colours as small circles; the page changes at once. */
export function TonePicker() {
  const { tone, set } = useTone();
  return <div className="tone-pick" role="group" aria-label="ألوان اللوحة">{TONES.map((t) => <button key={t.id} type="button" aria-pressed={tone === t.id} onClick={() => set(t.id)}><i style={{ background: `linear-gradient(135deg, ${t.a} 50%, ${t.b} 50%)` }} aria-hidden="true" /><span>{t.label}</span></button>)}</div>;
}
