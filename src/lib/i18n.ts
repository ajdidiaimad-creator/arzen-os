/** UI strings — Arabic (RTL, default) and French (LTR). Business content comes from the CMS/catalog, not from here. */
export type Lang = 'ar' | 'fr';
const ar = {
  brandSub: 'PARFUMS', allPerfumes: 'جميع العطور', ibraq: 'إبراق', brands: 'العلامات', flash: 'عطر اليوم', discover: 'اكتشف ذوقك', gifts: 'الهدايا',
  home: 'الرئيسية', account: 'الحساب', cart: 'السلة', search: 'بحث', searchPh: 'ابحث عن عطر، علامة أو نوتة…', menu: 'القائمة',
  heroTitle: 'عطرك… بصمتك', heroSub: 'أرقى العطور الخليجية، الآن في المغرب', heroCta: 'اكتشف عطرك',
  flashTitle: 'ARZEN FLASH', flashSub: 'عرض اليوم', endsIn: 'ينتهي العرض خلال', hours: 'ساعة', minutes: 'دقيقة', seconds: 'ثانية', remaining: 'المتبقي', units: 'وحدة فقط', grab: 'اغتنم عرض اليوم',
  noFlash: 'لا يوجد عرض اليوم حاليًا', soldOut: 'نفدت الكمية', flashEnded: 'انتهى العرض', tomorrowHint: 'تلميح عرض الغد',
  tasteQ: 'شنو كيقلب عليه ذوقك؟', fresh: 'انتعاش', prestige: 'هيبة', seduction: 'جاذبية', ibraqPicks: 'مختارات إبراق',
  tryTitle: 'جرّب قبل أن تشتري', tryCta: 'اكتشف المجموعة', loyaltyBar: 'برنامج الولاء والإحالة من ARZEN', loyaltyBarSub: 'اجمع النقاط مع كل طلب وشارك أصدقاءك لتحصلوا معًا على مكافآت حصرية.',
  mad: 'درهم', addToCart: 'أضف إلى السلة', added: 'تمت الإضافة', outOfStock: 'غير متوفر', notifyMe: 'نبّهني عند التوفر', inStock: 'متوفر', size: 'الحجم',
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
  footerAbout: 'عطور خليجية أصلية بالمغرب', followUs: 'تابعونا', policies: 'السياسات', privacy: 'الخصوصية', returns: 'الإرجاع', shippingInfo: 'التوصيل', contact: 'اتصل بنا',
  partnerApply: 'كن شريكًا', loading: 'جارٍ التحميل…', error: 'حدث خطأ', retry: 'أعد المحاولة', save: 'حفظ', cancel: 'إلغاء', close: 'إغلاق', back: 'رجوع', remove: 'حذف',
  placeholderImg: 'صورة المنتج ستُضاف قريبًا', testFixture: 'بيانات اختبار',
};
type Dict = typeof ar;
const fr: Dict = {
  brandSub: 'PARFUMS', allPerfumes: 'Tous les parfums', ibraq: 'Ibraq', brands: 'Marques', flash: 'Parfum du jour', discover: 'Découvrez votre goût', gifts: 'Cadeaux',
  home: 'Accueil', account: 'Compte', cart: 'Panier', search: 'Rechercher', searchPh: 'Parfum, marque ou note…', menu: 'Menu',
  heroTitle: 'Votre parfum… votre signature', heroSub: 'Les plus beaux parfums du Golfe, désormais au Maroc', heroCta: 'Découvrir',
  flashTitle: 'ARZEN FLASH', flashSub: 'Offre du jour', endsIn: 'Se termine dans', hours: 'h', minutes: 'min', seconds: 's', remaining: 'Reste', units: 'unités seulement', grab: "Profiter de l'offre",
  noFlash: "Pas d'offre aujourd'hui pour le moment", soldOut: 'Épuisé', flashEnded: 'Offre terminée', tomorrowHint: 'Indice de demain',
  tasteQ: 'Quel est votre style ?', fresh: 'Fraîcheur', prestige: 'Prestige', seduction: 'Séduction', ibraqPicks: 'Sélection Ibraq',
  tryTitle: 'Essayez avant d’acheter', tryCta: 'Découvrir le coffret', loyaltyBar: 'Fidélité & parrainage ARZEN', loyaltyBarSub: 'Cumulez des points à chaque commande et parrainez vos proches.',
  mad: 'DH', addToCart: 'Ajouter au panier', added: 'Ajouté', outOfStock: 'Indisponible', notifyMe: 'Me prévenir', inStock: 'En stock', size: 'Taille',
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
  footerAbout: 'Parfums authentiques du Golfe au Maroc', followUs: 'Suivez-nous', policies: 'Politiques', privacy: 'Confidentialité', returns: 'Retours', shippingInfo: 'Livraison', contact: 'Contact',
  partnerApply: 'Devenir partenaire', loading: 'Chargement…', error: 'Erreur', retry: 'Réessayer', save: 'Enregistrer', cancel: 'Annuler', close: 'Fermer', back: 'Retour', remove: 'Supprimer',
  placeholderImg: 'Photo du produit bientôt disponible', testFixture: 'Donnée de test',
};
export const DICT: Record<Lang, Dict> = { ar, fr };
export const t = (lang: Lang) => DICT[lang];
export const dir = (lang: Lang) => (lang === 'ar' ? 'rtl' : 'ltr');
export function money(minor: number | null | undefined, lang: Lang) {
  if (minor == null) return '—';
  const v = (minor / 100).toLocaleString(lang === 'ar' ? 'en-US' : 'fr-FR', { minimumFractionDigits: minor % 100 ? 2 : 0, maximumFractionDigits: 2 });
  return lang === 'ar' ? `${v} درهم` : `${v} DH`;
}
