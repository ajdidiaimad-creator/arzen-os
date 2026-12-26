import { normalizeMoroccanPhone } from '@/server/core/phone';

/** The digits wa.me expects: a local number (06…) gets the country code, a foreign one is kept. Empty when there is none. */
export const waNumber = (v: string | null | undefined): string => (v ? (normalizeMoroccanPhone(v) ?? v).replace(/\D/g, '').replace(/^00/, '') : '');
