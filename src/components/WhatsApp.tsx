import type { Lang } from '@/lib/i18n';
import { waNumber } from '@/lib/wa';

const TEXT = { ar: 'سولنا فواتساب', fr: 'Écrivez-nous sur WhatsApp', en: 'Message us on WhatsApp' };

/** The shop's WhatsApp, from the one setting (site editor › store info › contact). Nothing shows while it is empty. */
export function WhatsAppLink({ number, lang, about, label, gold }: { label?: string; gold?: boolean; number: string | null | undefined; lang: Lang; /** first words of the message: the product or the order */ about?: string }) {
  const wa = waNumber(number);
  if (!wa) return null;
  return (
    <a className={`btn ${gold ? 'btn-gold' : 'btn-outline'} wa-link`} href={`https://wa.me/${wa}${about ? `?text=${encodeURIComponent(about)}` : ''}`} target="_blank" rel="noopener noreferrer">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d="M4 20l1.3-4A8.2 8.2 0 1 1 8.3 18.9Z" /><path d="M9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.800-2.200-1.100-1 .9c-1-.5-1.900-1.400-2.400-2.400l.9-1L10.7 7.5Z" /></svg>
      {label ?? TEXT[lang]}
    </a>
  );
}
