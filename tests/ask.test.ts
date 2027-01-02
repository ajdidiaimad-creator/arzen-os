import { describe, expect, it } from 'vitest';
import { ask, type AskData, type AskProduct, type AskTurn } from '../src/lib/ask/engine';
import { parseNotes } from '../src/lib/scent';

/** «اسألنا» (ADR-129): real customer sentences against a small shop. */
let n = 0;
const perfume = (latin: string, ar: string, price: number, o: Partial<AskProduct> & { base?: string; top?: string; ml?: number; stock?: boolean; decant?: boolean; was?: number; today?: boolean } = {}): AskProduct => {
  const { base = 'musk', top = 'bergamot', ml = 100, stock = true, decant = false, was = null, today = false, ...rest } = o;
  return { id: ++n, slug: latin.toLowerCase().replace(/[^a-z0-9]+/g, '-'), latin, ar, brand: 'ibraq', type: 'perfume', gender: null, notes: { base: parseNotes(base), top: parseNotes(top) }, seasons: [], occasions: [], moods: [], said: '', longevityH: null, sold: 0,
    full: { ml, price: price * 100, was: was ? was * 100 : null, today, available: stock }, small: decant ? [{ ml: 10, price: 5000, was: null, today: false, available: true }] : [], ...rest };
};
const products = [
  perfume('Spanish Tobacco', 'سبانيش توباكو', 400, { gender: 'unisex', base: 'tobacco, amber, cocoa', top: 'iris', was: 500, today: true, decant: true }),
  perfume('Frankel Storm', 'فرانكل ستورم', 350, { brand: 'assaf', gender: 'men', base: 'leather, vetiver, patchouli' }),
  perfume('Frankel Chill', 'فرانكل تشيل', 250, { brand: 'assaf', gender: 'men', base: 'musk', top: 'mint, orange, grapefruit' }),
  perfume('Pink Diamond - Sakura', 'بينك دايموند ساكورا', 600, { gender: 'women', base: 'sandalwood, musk', top: 'rose, cherry blossom', decant: true }),
  perfume('Red Coral', 'ريد كورال', 350, { base: 'vanilla, musk', top: 'coconut' }),
  perfume('Black Diamond - Incense', 'بلاك دايموند بخور', 500, { base: 'oud, amber, incense' }),
  perfume('Emerald Soul Diamond', 'إميرالد سول دايموند', 500, { gender: 'unisex', base: 'musk', top: 'lemon, bergamot, mandarin' }),
  perfume('Musk Al-Lail', 'مسك الليل', 250, { base: 'musk, vanilla', stock: false }),
  perfume('Diamond Oil - Perfume Oil', 'دهن دايموند', 200, { type: 'oil', ml: 15, base: 'amber' }),
  perfume('Tobacco Collection 9 in 1', 'مجموعة توباكو', 170, { type: 'coffret', notes: null }),
];
const id = (latin: string) => products.find((p) => p.latin.startsWith(latin))!.id;
const data: AskData = {
  products, brands: [{ slug: 'ibraq', ar: 'إبراق', latin: 'IBRAQ', names: ['ibraq', 'إبراق'] }, { slug: 'assaf', ar: 'عساف', latin: 'ASSAF', names: ['assaf', 'عساف'] }],
  day: { id: id('Spanish'), pct: 20 }, zones: [{ city: 'جميع المدن', price: 3500, freeOver: 80000, etaMin: 2, etaMax: 5, cod: true }], pay: { cod: true, online: false },
  returns: [{ h: 'مغلق', text: 'سبعة أيام' }, { h: 'مفتوح', text: 'لا نسترجع' }], contact: { whatsapp: '0600000000', phone: null, email: 'shop@example.com', address: null, instagram: null }, references: [], pages: ['delivery', 'returns', 'contact'],
};
const say = (...turns: string[]) => {
  const h: AskTurn[] = []; let r = ask('', [], data, 'ar');
  for (const m of turns) { r = ask(m, h, data, 'ar'); h.push({ role: 'user', text: m }, { role: 'assistant', text: r.answer, products: r.productIds.map((i) => products.find((p) => p.id === i)!.slug) }); }
  return r;
};
const shown = (r: ReturnType<typeof ask>) => r.productIds.map((i) => products.find((p) => p.id === i)!);

describe('«اسألنا» reads what customers write', () => {
  it.each([
    ['شحال التوصيل لكازا؟', 'delivery'], ['ch7al tawsil l tanja', 'delivery'], ['livraison à Fès combien ?', 'delivery'], ['how long is delivery to agadir', 'delivery'],
    ['واش نقدر نرجعو الا ماعجبنيش', 'returns'], ['bghit nrj3 l3tr', 'returns'], ['Puis-je retourner un parfum ouvert ?', 'returns'], ['can I return it', 'returns'],
    ['شنو منتج اليوم؟', 'day'], ['bghit l3tr dyal lyom', 'day'], ['parfum du jour ?', 'day'],
    ['بغيت تقسيمة 10 مل', 'decants'], ['واش نقدر نجرب المنتج قبل ما نشريه؟', 'decants'], ['vous avez des échantillons ?', 'decants'],
    ['واش المنتجات أصلية؟', 'authentic'], ['puis-je payer par carte', 'payment'], ['واش المنتج فيه الكحول', 'safety'], ['j’ai la peau sensible', 'safety'],
    ['فين كاين المحل', 'place'], ['كيفاش نطلب', 'how'], ['kayn chi promo', 'discount'], ['سلام', 'greeting'], ['merci', 'thanks'], ['météo demain', 'unknown'],
    ['عندكم Sauvage؟', 'similar'], ['شي حاجة بحال بكارات روج', 'similar'], ['شي منتج كيشبه لزمردة الشرق', 'similar'],
    ['الطلب ديالي ما وصلش', 'complaint'], ['طلبت منتج وما وصلنيش', 'complaint'], ['mawslnich l3tr', 'complaint'], ['my order arrived broken', 'complaint'], ['نهضر مع شي واحد من الفريق', 'human'],
  ])('%s → %s', (q, topic) => {
    const r = say(q);
    expect(r.topic === 'info' ? 'delivery' : r.topic).toBe(topic);
    expect(r.handover).toBe(topic === 'complaint' || topic === 'human');
  });

  it('answers in the language of the question', () => {
    expect([say('bghit 3tr rajali').lang, say('un parfum pour homme').lang, say('a perfume for men').lang]).toEqual(['ar', 'fr', 'en']);
  });

  it('keeps to whom it is for, the budget and what is in stock', () => {
    for (const q of ['بغيت منتج رجالي تحت 400 درهم', 'bghit 3tr l rajli b 400 dh', 'un parfum homme à moins de 400 MAD', 'men perfume under 400', 'منتج للرجال بربعمية']) {
      const ps = shown(say(q));
      expect(ps.length).toBeGreaterThan(0);
      expect(ps.every((p) => p.full!.available && p.full!.price <= 40000 && p.gender !== 'women')).toBe(true);
    }
    expect(shown(say('منتج هدية لمراتي')).every((p) => p.gender !== 'men')).toBe(true);
    // a decant never makes a bottle fit a budget without saying so
    expect(say('منتج نسائي حتى 100 درهم').answer).toContain('التقسيمة');
  });

  it('reads tastes, seasons and what is not wanted', () => {
    expect(shown(say('منتج للصيف'))[0].latin).toMatch(/Chill|Emerald/);
    expect(shown(say('perfume with coconut')).map((p) => p.latin)).toEqual(['Red Coral']);
    expect(shown(say('بغيت منتج ما فيهش المسك')).some((p) => /Chill|Red Coral|Emerald|Sakura/.test(p.latin))).toBe(false);
    expect(shown(say('منتج للخدمة ما يكونش قوي'))[0].latin).toMatch(/Chill|Emerald/);
    expect(say('منتج بالعسل').answer).toContain('ما كاينش');
    expect(shown(say('le moins cher'))[0].latin).toBe('Tobacco Collection 9 in 1');
    expect(shown(say('bghit 3tr li kayjbed lbnat')).every((p) => p.gender !== 'women')).toBe(true);
  });

  it('finds a perfume by its name, with typing mistakes, and says when it is sold out', () => {
    for (const q of ['شحال frankel stom', 'فرانكل ستورم شحال', 'Frankel Storm prix']) expect(shown(say(q)).map((p) => p.latin)).toEqual(['Frankel Storm']);
    const out = say('واش كاين مسك الليل');
    expect(out.answer).toContain('غير متوفر');
    expect(shown(out).every((p) => p.full!.available)).toBe(true);
    expect(say('spanish tobaco').answer).toMatch(/400 .*500/);
  });

  it('follows the talk', () => {
    const cheaper = shown(say('بغيت منتج رجالي', 'أرخص'));
    expect(cheaper.length).toBeGreaterThan(0);
    expect(shown(say('منتج للصيف', 'رجالي')).every((p) => p.gender !== 'women')).toBe(true);
    const first = shown(say('men perfume'))[1];
    expect(say('men perfume', 'the second one').productIds).toEqual([first.id]);
    expect(say('frankel chill', 'واش كيدوم؟').productIds).toEqual([id('Frankel Chill')]);
    expect(say('frankel chill', 'كاين بالتقسيمة؟').answer).toContain('ما كاينش بالتقسيمة');
  });

  it('never invents: no hours of wear, no notes of a perfume we do not have', () => {
    expect(say('شحال كيدوم فرانكل ستورم').answer).toContain('ما عنديش عدد');
    expect(say('عندكم Sauvage؟').answer).toContain('ما عنديش النوتات');
    expect(say('météo demain').links.map((l) => l.href)).toContain('https://wa.me/212600000000');
  });

  it('the short answer leaves out only what the cards say', () => {
    const r = say('منتج للصيف');
    expect(r.brief).not.toContain('•');
    expect(r.productIds.every((i) => r.picks[i].price && r.answer.includes(r.picks[i].price))).toBe(true);
  });
});
