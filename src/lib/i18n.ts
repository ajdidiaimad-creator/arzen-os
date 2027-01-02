/** UI strings — Arabic (RTL, default), French and English (LTR). Business content comes from the CMS/catalog, not from here. */
export type Lang = 'ar' | 'fr' | 'en';
const ar = {
  brandSub: 'WATCH', allPerfumes: 'جميع المنتجات', brands: 'الماركات', flash: 'ساعة اليوم', discover: 'اكتشف ذوقك', gifts: 'الهدايا',
  home: 'الرئيسية', account: 'الحساب', cart: 'السلة', search: 'بحث', searchPh: 'قلب على ساعة، حقيبة ولا ماركة…', menu: 'القائمة',
  heroTitle: 'الوقت كيبان فيديك', heroSub: 'ساعات رجالية ونسائية بالمغرب', heroCta: 'شوف الساعات',
  flashTitle: 'ARZEN FLASH', flashSub: 'عرض اليوم', endsIn: 'ينتهي العرض خلال', hours: 'ساعة', minutes: 'دقيقة', seconds: 'ثانية', remaining: 'المتبقي', units: 'وحدة فقط', grab: 'اغتنم عرض اليوم',
  noFlash: 'لا يوجد عرض اليوم حاليًا', soldOut: 'نفدت الكمية', flashEnded: 'انتهى العرض', tomorrowHint: 'تلميح عرض الغد',
  tasteQ: 'شنو كيقلب عليه ذوقك؟', fresh: 'انتعاش', prestige: 'هيبة', seduction: 'جاذبية',
  tryTitle: 'جرّب قبل أن تشتري', tryCta: 'اكتشف المجموعة', loyaltyBar: 'برنامج الولاء والإحالة من ARZEN', loyaltyBarSub: 'اجمع النقاط مع كل طلب وشارك أصدقاءك لتحصلوا معًا على مكافآت حصرية.',
  mad: 'درهم', addToCart: 'أضف إلى السلة', added: 'تمت الإضافة', outOfStock: 'غير متوفر حاليا', notifyMe: 'نبّهني عند التوفر', inStock: 'متوفر', size: 'الحجم',
  description: 'الوصف', notes: 'النوتات', reviews: 'التقييمات', noReviews: 'لا توجد تقييمات موثقة بعد', favorite: 'المفضلة',
  filters: 'تصفية', sort: 'ترتيب', sortNew: 'الأحدث', sortBest: 'الأكثر مبيعًا', sortPriceAsc: 'السعر: الأقل', sortPriceDesc: 'السعر: الأعلى', all: 'الكل', results: 'نتيجة', noResults: 'لا توجد نتائج مطابقة',
  emptyCart: 'سلتك فارغة', continueShopping: 'تابع التسوق', subtotal: 'المجموع الفرعي', discount: 'الخصم', shipping: 'التوصيل', total: 'المجموع', shippingUnknown: 'يُحسب بعد اختيار المدينة',
  checkout: 'إتمام الطلب', name: 'الاسم', phone: 'رقم الهاتف', email: 'البريد الإلكتروني (اختياري)', city: 'المدينة', address: 'العنوان', district: 'الحي', instructions: 'ملاحظات للتوصيل',
  delivery: 'توصيل للمنزل', pickup: 'استلام من المتجر', cod: 'الدفع عند الاستلام', placeOrder: 'تأكيد الطلب', coupon: 'كود التخفيض', referral: 'كود صديق', apply: 'تطبيق',
  consentTitle: 'العروض والجديد (اختياري)', consentWa: 'أوافق على تلقي العروض عبر واتساب', consentSms: 'عبر SMS', consentEmail: 'عبر البريد الإلكتروني', consentNote: 'يمكنك إلغاء الاشتراك في أي وقت. لا علاقة لهذا بإتمام طلبك.',
  orderPlaced: 'تم استلام طلبك', orderNumber: 'رقم الطلب', trackOrder: 'تتبع الطلب', confirmCall: 'سنتصل بك لتأكيد الطلب قبل الشحن.',
  login: 'تسجيل الدخول', loginPhone: 'أدخل رقم هاتفك لتصلك رسالة برمز الدخول', sendCode: 'أرسل الرمز', code: 'الرمز', verify: 'تأكيد', logout: 'تسجيل الخروج',
  myOrders: 'طلباتي', points: 'نقاطي', stamps: 'بطاقة 5+1', referralCode: 'كود الإحالة الخاص بك', consents: 'تفضيلات التواصل', status: 'الحالة',
  discoveryTitle: 'صمّم صندوق اكتشافك', discoveryEmpty: 'صندوق الاكتشاف غير متاح حاليًا', slotsLeft: 'خانات متبقية', addBox: 'أضف الصندوق إلى السلة',
  footerAbout: 'ساعات رجالية ونسائية بالمغرب', followUs: 'تابعونا', policies: 'السياسات', privacy: 'الخصوصية', returns: 'الإرجاع', shippingInfo: 'التوصيل', contact: 'اتصل بنا',
  partnerApply: 'كن شريكًا', loading: 'جارٍ التحميل…', error: 'حدث خطأ', retry: 'أعد المحاولة', save: 'حفظ', cancel: 'إلغاء', close: 'إغلاق', back: 'رجوع', remove: 'حذف',
  placeholderImg: 'صورة المنتج ستُضاف قريبًا', testFixture: 'بيانات اختبار',
};
type Dict = typeof ar;
const fr: Dict = {
  brandSub: 'WATCH', allPerfumes: 'Tous les produits', brands: 'Marques', flash: 'Montre du jour', discover: 'Découvrez votre goût', gifts: 'Cadeaux',
  home: 'Accueil', account: 'Compte', cart: 'Panier', search: 'Rechercher', searchPh: 'Montre, sac, marque…', menu: 'Menu',
  heroTitle: 'Le temps se porte au poignet', heroSub: 'Montres homme et femme au Maroc', heroCta: 'Voir les montres',
  flashTitle: 'ARZEN FLASH', flashSub: 'Offre du jour', endsIn: 'Se termine dans', hours: 'h', minutes: 'min', seconds: 's', remaining: 'Reste', units: 'unités seulement', grab: "Profiter de l'offre",
  noFlash: "Pas d'offre aujourd'hui pour le moment", soldOut: 'Épuisé', flashEnded: 'Offre terminée', tomorrowHint: 'Indice de demain',
  tasteQ: 'Quel est votre style ?', fresh: 'Fraîcheur', prestige: 'Prestige', seduction: 'Séduction',
  tryTitle: 'Essayez avant d’acheter', tryCta: 'Découvrir le coffret', loyaltyBar: 'Fidélité & parrainage ARZEN', loyaltyBarSub: 'Cumulez des points à chaque commande et parrainez vos proches.',
  mad: 'MAD', addToCart: 'Ajouter au panier', added: 'Ajouté', outOfStock: 'Épuisé', notifyMe: 'Me prévenir', inStock: 'En stock', size: 'Taille',
  description: 'Description', notes: 'Notes', reviews: 'Avis', noReviews: 'Pas encore d’avis vérifiés', favorite: 'Favoris',
  filters: 'Filtres', sort: 'Trier', sortNew: 'Nouveautés', sortBest: 'Meilleures ventes', sortPriceAsc: 'Prix croissant', sortPriceDesc: 'Prix décroissant', all: 'Tous', results: 'résultats', noResults: 'Aucun résultat',
  emptyCart: 'Votre panier est vide', continueShopping: 'Continuer mes achats', subtotal: 'Sous-total', discount: 'Remise', shipping: 'Livraison', total: 'Total', shippingUnknown: 'Calculée après le choix de la ville',
  checkout: 'Commander', name: 'Nom', phone: 'Téléphone', email: 'E-mail (facultatif)', city: 'Ville', address: 'Adresse', district: 'Quartier', instructions: 'Instructions de livraison',
  delivery: 'Livraison à domicile', pickup: 'Retrait en boutique', cod: 'Paiement à la livraison', placeOrder: 'Valider la commande', coupon: 'Code promo', referral: 'Code ami', apply: 'Appliquer',
  consentTitle: 'Offres et nouveautés (facultatif)', consentWa: "J'accepte de recevoir les offres par WhatsApp", consentSms: 'par SMS', consentEmail: 'par e-mail', consentNote: 'Désinscription possible à tout moment. Sans lien avec votre commande.',
  orderPlaced: 'Commande reçue', orderNumber: 'N° de commande', trackOrder: 'Suivre ma commande', confirmCall: 'Nous vous appellerons pour confirmer avant l’expédition.',
  login: 'Connexion', loginPhone: 'Entrez votre numéro pour recevoir un code', sendCode: 'Envoyer le code', code: 'Code', verify: 'Valider', logout: 'Déconnexion',
  myOrders: 'Mes commandes', points: 'Mes points', stamps: 'Carte 5+1', referralCode: 'Votre code de parrainage', consents: 'Préférences de contact', status: 'Statut',
  discoveryTitle: 'Composez votre coffret découverte', discoveryEmpty: 'Le coffret découverte n’est pas disponible', slotsLeft: 'emplacements restants', addBox: 'Ajouter le coffret',
  footerAbout: 'Montres homme et femme au Maroc', followUs: 'Suivez-nous', policies: 'Politiques', privacy: 'Confidentialité', returns: 'Retours', shippingInfo: 'Livraison', contact: 'Contact',
  partnerApply: 'Devenir partenaire', loading: 'Chargement…', error: 'Erreur', retry: 'Réessayer', save: 'Enregistrer', cancel: 'Annuler', close: 'Fermer', back: 'Retour', remove: 'Supprimer',
  placeholderImg: 'Photo du produit bientôt disponible', testFixture: 'Donnée de test',
};
const en: Dict = {
  brandSub: 'WATCH', allPerfumes: 'All products', brands: 'Brands', flash: 'Watch of the day', discover: 'Discover your taste', gifts: 'Gifts',
  home: 'Home', account: 'Account', cart: 'Cart', search: 'Search', searchPh: 'Watch, bag, brand…', menu: 'Menu',
  heroTitle: 'Time looks good on you', heroSub: 'Men’s and women’s watches in Morocco', heroCta: 'See the watches',
  flashTitle: 'ARZEN FLASH', flashSub: 'Today’s offer', endsIn: 'Ends in', hours: 'h', minutes: 'min', seconds: 's', remaining: 'Left', units: 'units only', grab: 'Grab the offer',
  noFlash: 'No offer today for now', soldOut: 'Sold out', flashEnded: 'Offer ended', tomorrowHint: 'Tomorrow’s hint',
  tasteQ: 'What is your style?', fresh: 'Freshness', prestige: 'Prestige', seduction: 'Seduction',
  tryTitle: 'Try before you buy', tryCta: 'Discover the set', loyaltyBar: 'ARZEN loyalty & referral', loyaltyBarSub: 'Earn points with every order and refer your friends.',
  mad: 'MAD', addToCart: 'Add to cart', added: 'Added', outOfStock: 'Sold out', notifyMe: 'Notify me', inStock: 'In stock', size: 'Size',
  description: 'Description', notes: 'Notes', reviews: 'Reviews', noReviews: 'No verified reviews yet', favorite: 'Favourites',
  filters: 'Filters', sort: 'Sort', sortNew: 'Newest', sortBest: 'Best sellers', sortPriceAsc: 'Price: low to high', sortPriceDesc: 'Price: high to low', all: 'All', results: 'results', noResults: 'No results',
  emptyCart: 'Your cart is empty', continueShopping: 'Continue shopping', subtotal: 'Subtotal', discount: 'Discount', shipping: 'Delivery', total: 'Total', shippingUnknown: 'Calculated after choosing your city',
  checkout: 'Checkout', name: 'Name', phone: 'Phone', email: 'Email (optional)', city: 'City', address: 'Address', district: 'District', instructions: 'Delivery instructions',
  delivery: 'Home delivery', pickup: 'Store pickup', cod: 'Cash on delivery', placeOrder: 'Place order', coupon: 'Promo code', referral: 'Friend code', apply: 'Apply',
  consentTitle: 'Offers and news (optional)', consentWa: 'I agree to receive offers on WhatsApp', consentSms: 'by SMS', consentEmail: 'by email', consentNote: 'You can unsubscribe at any time. Not linked to your order.',
  orderPlaced: 'Order received', orderNumber: 'Order number', trackOrder: 'Track my order', confirmCall: 'We will call you to confirm before shipping.',
  login: 'Sign in', loginPhone: 'Enter your phone number to receive a code', sendCode: 'Send code', code: 'Code', verify: 'Confirm', logout: 'Sign out',
  myOrders: 'My orders', points: 'My points', stamps: '5+1 card', referralCode: 'Your referral code', consents: 'Contact preferences', status: 'Status',
  discoveryTitle: 'Build your discovery box', discoveryEmpty: 'The discovery box is not available right now', slotsLeft: 'slots left', addBox: 'Add the box',
  footerAbout: 'Men’s and women’s watches in Morocco', followUs: 'Follow us', policies: 'Policies', privacy: 'Privacy', returns: 'Returns', shippingInfo: 'Delivery', contact: 'Contact',
  partnerApply: 'Become a partner', loading: 'Loading…', error: 'Error', retry: 'Try again', save: 'Save', cancel: 'Cancel', close: 'Close', back: 'Back', remove: 'Remove',
  placeholderImg: 'Product photo coming soon', testFixture: 'Test data',
};
export const DICT: Record<Lang, Dict> = { ar, fr, en };
export const t = (lang: Lang) => DICT[lang];
export const dir = (lang: Lang) => (lang === 'ar' ? 'rtl' : 'ltr');
export function money(minor: number | null | undefined, lang: Lang) {
  if (minor == null) return '—';
  const v = (minor / 100).toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US', { minimumFractionDigits: minor % 100 ? 2 : 0, maximumFractionDigits: 2 });
  return lang === 'ar' ? `${v} درهم` : `${v} MAD`;
}

/** «ساعة وحدة · 9 ساعات · 19 ساعة»: Arabic uses the plural from 3 to 10 only. */
export function countWatches(n: number, lang: Lang): string {
  if (lang === 'en') return `${n} ${n === 1 ? 'watch' : 'watches'}`;
  if (lang === 'fr') return `${n} ${n < 2 ? 'montre' : 'montres'}`;
  if (n === 1) return 'ساعة وحدة';
  if (n === 2) return 'جوج ساعات';
  return `${n} ${n % 100 >= 3 && n % 100 <= 10 ? 'ساعات' : 'ساعة'}`;
}
/** «حقيبة وحدة · 9 حقائب · 19 حقيبة» */
export function countBags(n: number, lang: Lang): string {
  if (lang === 'en') return `${n} ${n === 1 ? 'bag' : 'bags'}`;
  if (lang === 'fr') return `${n} ${n < 2 ? 'sac' : 'sacs'}`;
  return n === 1 ? 'حقيبة وحدة' : n === 2 ? 'جوج حقائب' : `${n} ${n % 100 >= 3 && n % 100 <= 10 ? 'حقائب' : 'حقيبة'}`;
}
/** Where watches and bags are counted together. */
export function countProducts(n: number, lang: Lang): string {
  if (lang === 'en') return `${n} ${n === 1 ? 'product' : 'products'}`;
  if (lang === 'fr') return `${n} ${n < 2 ? 'produit' : 'produits'}`;
  return n === 1 ? 'منتج واحد' : n === 2 ? 'جوج منتجات' : `${n} ${n % 100 >= 3 && n % 100 <= 10 ? 'منتجات' : 'منتج'}`;
}
export function countResults(n: number, lang: Lang): string {
  if (lang !== 'ar') return `${n} ${lang === 'en' ? (n === 1 ? 'result' : 'results') : n < 2 ? 'résultat' : 'résultats'}`;
  return `${n} ${n % 100 >= 3 && n % 100 <= 10 ? 'نتائج' : 'نتيجة'}`;
}
