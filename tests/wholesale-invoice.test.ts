/** ADR-150 — the wholesale invoice: its pages, its file, and what the till accepts when it becomes a sale. */
import { describe, it, expect } from 'vitest';
import { invoicePages } from '@/components/pos/WholesaleInvoice';
import { jpegPdf } from '@/lib/receipt-pdf';
import { ROUTES } from '@/server/http/routes';

describe('wholesale invoice', () => {
  it('every perfume is on one page, in order, and the last page has room for the total', () => {
    for (let n = 0; n <= 100; n++) {
      const rows = Array.from({ length: n }, (_, i) => i), pages = invoicePages(rows);
      expect(pages.flat()).toEqual(rows);
      expect(pages.slice(0, -1).every((p) => p.length > 0 && p.length <= 11)).toBe(true);
      expect(pages.at(-1)!.length).toBeLessThanOrEqual(9);
      if (n) expect(pages.at(-1)!.length).toBeGreaterThan(0);
    }
  });
  it('the PDF has a page for each sheet and its index points at every object', () => {
    const pdf = Buffer.from(jpegPdf([1, 2, 3].map((k) => ({ jpeg: new Uint8Array([k, k]), w: 10, h: 20 })), { w: 595.28, h: 841.89 }, 'ARZEN GR-1')).toString('latin1');
    expect(pdf).toContain('/Count 3');
    expect(pdf.match(/\/Type \/Page /g)).toHaveLength(3);
    const at = [...pdf.matchAll(/^(\d{10}) 00000 n /gm)].map((m) => Number(m[1]));
    expect(at).toHaveLength(10);
    at.forEach((o, i) => expect(pdf.startsWith(`${i + 1} 0 obj`, o)).toBe(true));
    expect(pdf.startsWith('xref', Number(pdf.match(/startxref\n(\d+)/)![1]))).toBe(true);
  });
  it('the till takes wholesale quantities', () => {
    const line = (qty: number) => ({ shiftId: 1, lines: [{ skuId: 1, qty, unitPriceMinor: 9000 }] });
    const schema = (ROUTES as any)['POST pos/quote'].schema;
    expect(schema.safeParse(line(1000)).success).toBe(true);
    expect(schema.safeParse(line(1001)).success).toBe(false);
  });
});
