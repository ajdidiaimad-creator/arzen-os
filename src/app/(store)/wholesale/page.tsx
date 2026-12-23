import type { Metadata } from 'next';
import { lang as getLang } from '@/server/http/context';
import { PartnerApplyForm } from '@/components/SmallForms';

export const metadata: Metadata = { title: 'البيع بالجملة — ARZEN', description: 'للمحلات والموزعين في المغرب: حساب جملة معتمد، أسعار حسب الكمية، وعروض سعر.', alternates: { canonical: '/wholesale' } };

/** Public wholesale page (R18.05): explains how it works and takes the application. No wholesale price is ever shown here. */
export default async function WholesalePage() {
  const lang = await getLang();
  const L = (a: string, f: string, e: string) => (lang === 'ar' ? a : lang === 'fr' ? f : e);
  const steps = [
    [L('قدّم طلبك', 'Envoyez votre demande', 'Apply'), L('عرّفنا بمحلك ومدينتك.', 'Présentez votre boutique et votre ville.', 'Tell us about your shop and city.')],
    [L('نراجعو ونفعّلو حسابك', 'Validation de votre compte', 'We approve your account'), L('بعد الموافقة كتوصلك معلومات الدخول.', 'Vous recevez vos accès après validation.', 'You get your login once approved.')],
    [L('شوف أسعار الجملة ديالك', 'Vos prix de gros', 'See your wholesale prices'), L('أسعار حسب الكمية، خاصة بحسابك.', 'Prix par quantité, réservés à votre compte.', 'Prices by quantity, private to your account.')],
    [L('صيفط طلب عرض السعر', 'Demandez un devis', 'Request a quote'), L('كنأكدو معاك الدفع والتوصيل.', 'Nous confirmons paiement et livraison avec vous.', 'We confirm payment and delivery with you.')],
  ];
  return (
    <div className="container page stack">
      <h1 style={{ marginBottom: 0 }}>{L('البيع بالجملة', 'Vente en gros', 'Wholesale')}</h1>
      <p className="muted" style={{ marginTop: 0, maxWidth: 680 }}>{L('للمحلات والموزعين ومحلات التجميل فالمغرب. أسعار الجملة كتبان غير للحسابات المعتمدة، من بعد الدخول.', 'Pour les boutiques, distributeurs et instituts au Maroc. Les prix de gros sont visibles uniquement par les comptes validés, après connexion.', 'For shops, distributors and salons in Morocco. Wholesale prices are shown only to approved accounts, after signing in.')}</p>
      <ol className="ws-steps">{steps.map(([h, p], i) => <li key={i}><b className="latin">{i + 1}</b><div><strong>{h}</strong><span className="muted">{p}</span></div></li>)}</ol>
      <h2 style={{ marginBottom: 0 }}>{L('طلب حساب جملة', 'Demande de compte pro', 'Apply for a wholesale account')}</h2>
      <PartnerApplyForm lang={lang} defaultType="wholesale" />
      <p className="muted">{L('عندك حساب؟', 'Déjà un compte ?', 'Already approved?')} <a href="/admin/login">{L('دخول المحلات', 'Connexion pro', 'Shop sign-in')}</a></p>
    </div>
  );
}
