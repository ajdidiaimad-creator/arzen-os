/** Server clock. All business time checks (Flash windows, TTLs) use this, never the browser clock. */
let offsetMs = 0;
let frozen: Date | null = null;
export const clock = {
  now(): Date { return frozen ? new Date(frozen) : new Date(Date.now() + offsetMs); },
  /** test-only helpers */
  freeze(d: Date) { if (process.env.APP_ENV === 'production') throw new Error('clock control disabled'); frozen = new Date(d); },
  travel(ms: number) { if (process.env.APP_ENV === 'production') throw new Error('clock control disabled'); if (frozen) frozen = new Date(frozen.getTime() + ms); else offsetMs += ms; },
  reset() { frozen = null; offsetMs = 0; },
};
export const TZ = 'Africa/Casablanca';
/** YYYY-MM-DD of a date in Morocco time */
export function moroccoDay(d: Date = clock.now()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
