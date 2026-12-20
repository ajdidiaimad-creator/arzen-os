/** Normalize Moroccan phone numbers to E.164 (+212XXXXXXXXX). Returns null when invalid. */
export function normalizeMoroccanPhone(input: string | null | undefined): string | null {
  if (!input) return null;
  let d = input.replace(/[\s\-().]/g, '');
  // Arabic-Indic digits
  d = d.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0));
  if (d.startsWith('00')) d = '+' + d.slice(2);
  if (d.startsWith('+212')) d = d.slice(4);
  else if (d.startsWith('212') && d.length === 12) d = d.slice(3);
  else if (d.startsWith('0')) d = d.slice(1);
  if (!/^[5-7]\d{8}$/.test(d)) return null;
  return '+212' + d;
}
export function maskPhone(e164: string | null | undefined): string {
  if (!e164) return '';
  return e164.slice(0, 6) + '•••••' + e164.slice(-2);
}
