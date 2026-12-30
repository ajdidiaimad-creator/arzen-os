import { waNumber } from './wa';

export interface OrderTalk { phone: string | null; name: string | null; number: string; open: boolean; items: { name: string; qty: number }[]; totalMinor: number; place: string | null }
/** WhatsApp straight to the customer of an order. One that waits for a yes opens with the order written out; staff read it and press send themselves. */
export function orderWa(o: OrderTalk): string | null {
  const to = waNumber(o.phone);
  if (!to) return null;
  const hi = `السلام عليكم${o.name ? ' ' + o.name : ''}، معاك ARZEN PARFUMS.`;
  const text = o.open
    ? [hi, `توصلنا بالطلب ديالك رقم ${o.number}:`, ...o.items.map((l) => `• ${l.name} × ${l.qty}`), `المجموع: ${(o.totalMinor / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })} درهم`, ...(o.place ? [`العنوان: ${o.place}`] : []), 'واش نأكدو الطلب؟'].join('\n')
    : `${hi} كنتواصلو معاك على الطلب ديالك رقم ${o.number}.`;
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}
