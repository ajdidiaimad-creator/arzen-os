import { waNumber } from './wa';

export interface OrderTalk { phone: string | null; name: string | null; number: string; open: boolean; /** calls nobody answered */ calls: number; items: { name: string; qty: number }[]; totalMinor: number; place: string | null; /** the customer's own yes/no page (ADR-143) */ link: string | null }
/** WhatsApp straight to the customer of an order. One that waits for a yes opens with the order written out; staff read it and press send themselves. */
export function orderWa(o: OrderTalk): string | null {
  const to = waNumber(o.phone);
  if (!to) return null;
  const hi = `السلام عليكم${o.name ? ' ' + o.name : ''}، معاك ARZEN PARFUMS.`;
  const text = o.open
    ? [hi, o.calls ? `عيطنا ليك على الطلب ديالك رقم ${o.number} وما جاوبتيش:` : `توصلنا بالطلب ديالك رقم ${o.number}:`, ...o.items.map((l) => `• ${l.name} × ${l.qty}`),
      `المجموع: ${(o.totalMinor / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })} درهم`, ...(o.place ? [`العنوان: ${o.place}`] : []),
      ...(o.link ? ['', 'أكد الطلب ولا لغيه من هنا:', o.link] : ['واش نأكدو الطلب؟']), ...(o.calls ? ['', 'ولا جاوبنا هنا بالوقت اللي يناسبك للمكالمة.'] : [])].join('\n')
    : `${hi} كنتواصلو معاك على الطلب ديالك رقم ${o.number}.`;
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}
