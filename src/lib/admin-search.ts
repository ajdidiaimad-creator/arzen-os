/** ADR-132: reads what was typed in «قول شنو بغيتي». A name followed by a number is a new price: «emerald 799», «emerald ثمن 799 د». */
export function normalizeSearch(raw: string): { text: string; priceMinor: number | null } {
  const q = raw.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\s+/g, ' ').trim();
  const m = /^(.*\p{L}.*?)\s+(?:ثمن\s+|ب\s*)?(\d{2,5}(?:[.,]\d{1,2})?)\s*(?:د|dh|درهم|دراهم)?$/iu.exec(q);
  // «AR-2026-000123» is an order number, and a phone number is longer than any price
  if (!m || /-\d*$/.test(m[1])) return { text: q, priceMinor: null };
  return { text: m[1].replace(/\s*(?:ثمن|الثمن)$/, '').trim(), priceMinor: Math.round(Number(m[2].replace(',', '.')) * 100) };
}
