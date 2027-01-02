/**
 * Messages the services write in Arabic, in French and English for a visitor reading those languages.
 * The services keep one wording (the back office and the till are Arabic); only what reaches a customer is translated here.
 * An error without an entry falls back to a plain sentence in the visitor's language, never to Arabic.
 */
import type { Lang } from './i18n';

type Pair = readonly [fr: string, en: string];
const EXACT: Record<string, Pair> = {
  // session, network
  'سجّل الدخول برقم هاتفك أولًا': ['Connectez-vous d’abord avec votre numéro', 'Please sign in with your phone number first'],
  'سجّل الدخول أولًا': ['Connectez-vous d’abord', 'Please sign in first'],
  'انتهت صلاحية الصفحة — أعد تحميلها': ['La page a expiré : rechargez-la', 'The page has expired: please reload it'],
  'طلبات كثيرة — حاول بعد قليل': ['Trop de demandes : réessayez dans un instant', 'Too many requests: try again in a moment'],
  'طلب من مصدر غير مسموح': ['Demande refusée', 'Request refused'],
  'بيانات غير صالحة': ['Certaines informations ne sont pas valides', 'Some of the details are not valid'],
  'حدث خطأ غير متوقع — لم يتم حفظ أي تغيير': ['Une erreur est survenue : rien n’a été modifié', 'Something went wrong: nothing was changed'],
  'تعذر الاتصال بالخادم': ['Connexion impossible : vérifiez votre réseau', 'Could not connect: check your network'],
  'غير مسموح': ['Action non autorisée', 'Not allowed'],
  'رقم الهاتف غير صالح': ['Numéro de téléphone non valide', 'Invalid phone number'],
  'رقم الهاتف المغربي غير صالح': ['Numéro de téléphone marocain non valide', 'Invalid Moroccan phone number'],
  'الرمز غير صحيح أو منتهي': ['Code incorrect ou expiré', 'Wrong or expired code'],
  'رمز التحقق غير صحيح': ['Code de vérification incorrect', 'Wrong verification code'],
  'محاولات كثيرة — حاول بعد قليل': ['Trop de tentatives : réessayez dans un instant', 'Too many attempts: try again in a moment'],
  'محاولات كثيرة — حاول لاحقًا': ['Trop de tentatives : réessayez plus tard', 'Too many attempts: try again later'],
  // the customer's own yes or no (ADR-143)
  'حالة هذا الطلب تغيّرت — تواصل معنا لتعديله': ['Le statut de cette commande a changé : contactez-nous pour la modifier', 'This order has changed: contact us to modify it'],
  // cart and stock
  'السلة فارغة': ['Votre panier est vide', 'Your cart is empty'],
  'السلة غير موجود': ['Panier introuvable', 'Cart not found'],
  'المنتج غير موجود': ['Produit introuvable', 'Product not found'],
  'الكمية غير صالحة': ['Quantité non valide', 'Invalid quantity'],
  'كمية غير صالحة': ['Quantité non valide', 'Invalid quantity'],
  'المنتج غير متاح للبيع': ['Ce produit n’est pas disponible à la vente', 'This product is not on sale'],
  'أحد المنتجات غير متاح للبيع حاليًا': ['Un des produits n’est plus disponible', 'One of the products is no longer available'],
  'المنتج غير متاح في هذه القناة': ['Ce produit n’est pas vendu en ligne', 'This product is not sold online'],
  'المنتج غير منشور': ['Ce produit n’est plus en ligne', 'This product is no longer online'],
  'الكمية المطلوبة غير متوفرة': ['La quantité demandée n’est pas disponible', 'The requested quantity is not available'],
  'الكمية غير كافية في الموقع المحدد': ['La quantité demandée n’est pas disponible', 'The requested quantity is not available'],
  'المخزون غير كافٍ لهذه العملية': ['Stock insuffisant', 'Not enough stock'],
  'غير متوفر حاليًا': ['Indisponible pour le moment', 'Currently unavailable'],
  'الرسالة طويلة (300 حرف كحد أقصى)': ['Message trop long (300 caractères au maximum)', 'Message too long (300 characters at most)'],
  'اختر موديلاتًا مختلفة': ['Choisissez des modèles différents', 'Choose different watches'],
  'المجموعة من 2 إلى 4 موديلات': ['Le coffret contient de 2 à 4 modèles', 'A set holds 2 to 4 watches'],
  // checkout
  'الاسم مطلوب': ['Le nom est obligatoire', 'Your name is required'],
  'العنوان والمدينة مطلوبان للتوصيل': ['L’adresse et la ville sont obligatoires pour la livraison', 'Address and city are required for delivery'],
  'التوصيل غير متاح لهذه المدينة حاليًا — تواصل معنا أو اختر الاستلام': ['La livraison n’est pas encore disponible dans cette ville : contactez-nous ou choisissez le retrait', 'Delivery is not available in this city yet: contact us or choose pickup'],
  'الدفع الإلكتروني غير مفعّل بعد': ['Le paiement en ligne n’est pas encore disponible', 'Online payment is not available yet'],
  'الاستلام من المتجر غير متاح حاليًا': ['Le retrait en magasin n’est pas disponible pour le moment', 'Store pickup is not available at the moment'],
  'الدفع عند الاستلام غير متاح': ['Le paiement à la livraison n’est pas disponible', 'Cash on delivery is not available'],
  'تغيّر السعر أو التوفر منذ عرض السلة — يرجى مراجعة المجموع الجديد وتأكيده': ['Un prix ou une disponibilité a changé : vérifiez le nouveau total puis confirmez', 'A price or availability has changed: check the new total, then confirm'],
  'أضف صندوق الاكتشاف إلى السلة': ['Ajoutez le coffret découverte au panier', 'Add the discovery box to the cart'],
  'الرصيد غير كافٍ أو غير مؤهل لهذه السلة': ['Solde insuffisant ou non utilisable pour ce panier', 'Balance too low or not usable for this cart'],
  'هاد الطلب ما بقاش يقبل هدية': ['Cette commande est déjà en préparation', 'This order is already being prepared'],
  'الهدايا سالاو دابا. غادي نتاصلو بيك على هديتك': ['Les cadeaux sont épuisés : nous vous contacterons pour le vôtre', 'The gifts have run out: we will contact you about yours'],
  'الهدية غير متاحة': ['Ce cadeau n’est pas disponible', 'This gift is not available'],
  'الطلب غير موجود': ['Commande introuvable : vérifiez le numéro et le téléphone', 'Order not found: check the number and phone'],
  'لا يمكن إلغاء هذا الطلب': ['Cette commande ne peut plus être annulée', 'This order can no longer be cancelled'],
  // codes and offers
  'كود الإحالة غير صالح': ['Code ami non valide', 'Invalid friend code'], 'كود الشريك غير صالح': ['Code partenaire non valide', 'Invalid partner code'],
  'الكوبون غير صالح': ['Code promo non valide', 'Invalid promo code'],
  'الكوبون غير موجود أو غير مفعّل': ['Ce code promo n’existe pas ou n’est pas actif', 'This promo code does not exist or is not active'],
  'انتهت صلاحية الكوبون أو لم تبدأ بعد': ['Ce code promo a expiré ou n’est pas encore valable', 'This promo code has expired or is not valid yet'],
  'نفدت مرات استخدام الكوبون': ['Ce code promo a atteint son nombre maximal d’utilisations', 'This promo code has reached its usage limit'],
  'سبق لك استخدام هذا الكوبون': ['Vous avez déjà utilisé ce code promo', 'You have already used this promo code'],
  'برنامج الإحالة غير مفعّل حاليًا': ['Le parrainage n’est pas actif pour le moment', 'Referrals are not active at the moment'],
  'كود الإحالة غير موجود': ['Ce code ami n’existe pas', 'This friend code does not exist'],
  'لا يمكن استخدام كود الإحالة الخاص بك': ['Vous ne pouvez pas utiliser votre propre code', 'You cannot use your own code'],
  'خصم الصديق مخصص للعملاء الجدد فقط': ['La remise ami est réservée aux nouveaux clients', 'The friend discount is for new customers only'],
  'تم استخدام إحالة لهذا الحساب مسبقًا': ['Un parrainage a déjà été utilisé pour ce compte', 'A referral has already been used for this account'],
  'بلغ صاحب الكود الحد الأقصى للإحالات': ['Ce code a atteint son nombre maximal de parrainages', 'This code has reached its referral limit'],
  'انتهت ميزانية برنامج الإحالة حاليًا': ['L’offre de parrainage est terminée pour le moment', 'The referral offer has ended for now'],
  'الشريك غير نشط': ['Ce code partenaire n’est pas actif', 'This partner code is not active'],
  'لا توجد منتجات مؤهلة لهذا العرض في السلة': ['Aucun produit du panier n’est concerné par cette offre', 'No product in the cart qualifies for this offer'],
  'السلة تتجاوز الحد الأقصى لهذا العرض': ['Le panier dépasse le maximum de cette offre', 'The cart is above this offer’s maximum'],
  'العرض غير متاح لمدينتك': ['Offre non disponible dans votre ville', 'Offer not available in your city'],
  'العرض خاص بمستوى ولاء آخر': ['Offre réservée à un autre niveau de fidélité', 'Offer for another loyalty level'],
  'العرض خاص بالطلب الأول': ['Offre réservée à la première commande', 'Offer for first orders only'],
  'استنفدت عدد مرات استخدام هذا العرض': ['Vous avez déjà utilisé cette offre', 'You have already used this offer'],
  'انتهت الكمية المخصصة للعرض': ['Cette offre est épuisée', 'This offer has run out'], 'انتهت ميزانية العرض': ['Cette offre est terminée', 'This offer has ended'],
  'لا توجد شرائح': ['Offre non applicable', 'Offer not applicable'], 'أكمل جميع عناصر الباقة لتفعيل السعر': ['Complétez le coffret pour activer son prix', 'Complete the set to get its price'],
  'لم يتم بلوغ حد الهدية': ['Montant du cadeau non atteint', 'Gift amount not reached'], 'الهدية غير متوفرة حاليًا': ['Cadeau indisponible pour le moment', 'Gift currently unavailable'],
  'لم يتم بلوغ حد التوصيل المجاني': ['Montant de la livraison offerte non atteint', 'Free delivery amount not reached'], 'نوع عرض غير مدعوم': ['Offre non applicable', 'Offer not applicable'],
  'عرض Flash منتهٍ أو غير متاح لهذه القناة — يُحتسب السعر العادي': ['L’offre flash est terminée : le prix normal s’applique', 'The flash offer has ended: the regular price applies'],
  'العرض غير متاح في هذه القناة': ['Offre non disponible en ligne', 'Offer not available online'], 'غير مؤهل': ['Non applicable', 'Not applicable'],
  'طُبّق العرض جزئيًا للحفاظ على الهامش الأدنى': ['Remise appliquée en partie', 'Discount partly applied'], 'العرض يتجاوز الهامش الأدنى المسموح': ['Cette offre ne s’applique pas à ce panier', 'This offer does not apply to this cart'],
  'خُفّض الخصم للحفاظ على الهامش الأدنى': ['Remise appliquée en partie', 'Discount partly applied'], 'الخصم يتجاوز الهامش الأدنى المسموح': ['Cette remise ne s’applique pas à ce panier', 'This discount does not apply to this cart'],
  'برنامج استبدال النقاط غير مفعّل': ['L’utilisation des points n’est pas active', 'Using points is not active'], 'تم تطبيق الحد الأقصى المسموح من النقاط لهذا الطلب': ['Le maximum de points pour cette commande a été appliqué', 'The maximum points for this order have been applied'],
  'كود الإحالة': ['Code ami', 'Friend code'], 'خصم صديق ARZEN': ['Remise ami ARZEN', 'ARZEN friend discount'], 'هدية': ['Cadeau', 'Gift'], 'باقة ARZEN': ['Coffret ARZEN', 'ARZEN set'], 'توصيل مجاني': ['Livraison offerte', 'Free delivery'],
  'النقاط': ['Points', 'Points'], 'استبدال نقاط PRIVILÈGE': ['Points PRIVILÈGE utilisés', 'PRIVILÈGE points used'], 'خصم يدوي': ['Remise', 'Discount'],
  // day offer
  'انتهى عرض اليوم — السعر الترويجي لم يعد متاحًا': ['L’offre du jour est terminée : le prix promo n’est plus disponible', 'Today’s offer has ended: the promo price is no longer available'],
  'نفدت كمية عرض اليوم': ['L’offre du jour est épuisée', 'Today’s offer is sold out'], 'نفدت كمية عرض اليوم (أو محجوزة بالكامل حاليًا)': ['L’offre du jour est épuisée ou entièrement réservée', 'Today’s offer is sold out or fully reserved'],
  'العرض لم يبدأ بعد': ['L’offre n’a pas encore commencé', 'The offer has not started yet'], 'العرض منتهٍ بالفعل': ['L’offre est déjà terminée', 'The offer has already ended'], 'التصويت مغلق': ['Le vote est fermé', 'Voting is closed'], 'اختيار غير صالح': ['Choix non valide', 'Invalid choice'],
  // account
  'سجّل الدخول باش تقيّم': ['Connectez-vous pour donner votre avis', 'Sign in to leave a review'], 'سبق ليك قيّمتي هاد الموديل': ['Vous avez déjà donné votre avis sur ce modèle', 'You have already reviewed this watch'],
  'التقييم متاح غير للموديلات اللي شريتي وتوصلتي بيها': ['Seuls les modèles achetés et livrés peuvent être notés', 'Only watches you bought and received can be reviewed'],
  'سجّل الدخول لتفعيل التنبيه': ['Connectez-vous pour activer l’alerte', 'Sign in to turn on the alert'], 'سجّل الدخول لحفظ المفضلة': ['Connectez-vous pour enregistrer vos favoris', 'Sign in to save favourites'],
  'سجّل الدخول لحفظ ذوقك': ['Connectez-vous pour enregistrer vos goûts', 'Sign in to save your taste'], 'يلزم موافقتك لحفظ الذوق': ['Votre accord est nécessaire pour enregistrer vos goûts', 'Your consent is needed to save your taste'],
  'للعميل طلبات جارية؛ أكملها أو ألغها قبل الحذف': ['Des commandes sont en cours : elles doivent être terminées avant la suppression', 'You have orders in progress: they must be finished before deletion'],
  'تم استخدام هذه الهدية مسبقًا': ['Ce cadeau a déjà été utilisé', 'This gift has already been used'],
  // discovery, match, assistant
  'صندوق الاكتشاف غير مفعّل حاليًا': ['Le coffret découverte n’est pas disponible pour le moment', 'The discovery box is not available at the moment'], 'لا يمكن تكرار نفس العينة في الصندوق': ['Chaque échantillon ne peut être choisi qu’une fois', 'Each sample can be chosen only once'],
  'بعض العينات غير متوفرة': ['Certains échantillons ne sont plus disponibles', 'Some samples are no longer available'], 'ليست عينة متاحة': ['Échantillon non disponible', 'Sample not available'], 'نفدت هذه العينة — اختر بديلًا': ['Échantillon épuisé : choisissez-en un autre', 'Sample out of stock: choose another'],
  'يمكن التقييم بعد استلام الصندوق': ['Vous pourrez donner votre avis après réception du coffret', 'You can give feedback once the box has arrived'], 'هذه العينة ليست ضمن طلباتك': ['Cet échantillon ne fait pas partie de vos commandes', 'This sample is not in your orders'],
  'قارن بين 2 و4 منتجات': ['Comparez de 2 à 4 produits', 'Compare 2 to 4 products'], 'أدخل نوتة واحدة على الأقل': ['Indiquez au moins une note', 'Enter at least one note'],
  'اكتب سؤالك': ['Écrivez votre question', 'Write your question'], 'تم استلام طلبك، سنتواصل معك قريبًا': ['Votre demande est bien reçue, nous vous contacterons bientôt', 'We have your request and will contact you soon'],
  'عدد كبير من الرسائل — حاول بعد قليل أو تواصل معنا': ['Trop de messages : réessayez dans un instant ou contactez-nous', 'Too many messages: try again shortly or contact us'],
};
/** Messages with a number or a name inside; $1, $2 are kept. */
const PATTERNS: [RegExp, Pair][] = [
  [/^المتوفر (\d+) فقط$/, ['Il n’en reste que $1', 'Only $1 left']], [/^المتبقي (\d+) فقط$/, ['Il n’en reste que $1', 'Only $1 left']],
  [/^الحد المسموح لكل زبون في عرض اليوم هو (\d+)$/, ['Offre du jour limitée à $1 par client', 'Today’s offer is limited to $1 per customer']],
  [/^اختر (\d+) عينات بالضبط$/, ['Choisissez exactement $1 échantillons', 'Choose exactly $1 samples']],
  [/^الحد الأدنى للعرض ([\d.]+) درهم$/, ['Offre valable dès $1 MAD', 'Offer valid from $1 MAD']],
  [/^أضف (\d+) قطعة للحصول على خصم ([\d.]+)%$/, ['Ajoutez $1 article(s) pour obtenir −$2%', 'Add $1 item(s) to get −$2%']],
  [/^اشترِ (\d+) واحصل على (\d+) مجانًا$/, ['Achetez-en $1, recevez-en $2 offert(s)', 'Buy $1, get $2 free']],
  [/^لا يُدمج مع «(.+)» \(تم تطبيق الأفضل لك\)$/, ['Non cumulable : la meilleure offre a été appliquée', 'Cannot be combined: the best offer was applied']],
  [/^انتهت كمية\/ميزانية العرض «(.+)» — أعد حساب السلة$/, ['Une offre du panier est terminée : vérifiez le nouveau total', 'An offer in the cart has ended: check the new total']],
  [/^رصيدك المتاح (\d+) نقطة فقط$/, ['Vous avez $1 points disponibles', 'You have $1 points available']], [/^الحد الأدنى للاستبدال (\d+) نقطة$/, ['Minimum : $1 points', 'Minimum: $1 points']],
  [/^موديل اليوم −([\d.]+)%$/, ['Modèle du jour −$1%', 'Watch of the day −$1%']], [/^خصم الطلب رقم (\d+) −([\d.]+)%$/, ['Commande n° $1 : −$2%', 'Order no. $1: −$2%']], [/^خصم يدوي \((.+)\)$/, ['Remise', 'Discount']],
];
const arabic = (s: string) => /[\u0600-\u06FF]/.test(s);
const FALLBACK: Pair = ['Action impossible pour le moment. Réessayez ou contactez-nous.', 'This can’t be done right now. Try again or contact us.'];

/** The message in the visitor's language, or null when no translation is known. */
export function translateMessage(s: string, lang: Lang): string | null {
  if (lang === 'ar' || !arabic(s)) return s;
  const i = lang === 'fr' ? 0 : 1, t = EXACT[s];
  if (t) return t[i];
  for (const [re, p] of PATTERNS) if (re.test(s)) return s.replace(re, p[i]);
  return null;
}
/** For errors: always readable by the visitor. */
export const errorMessage = (s: string, lang: Lang) => translateMessage(s, lang) ?? FALLBACK[lang === 'fr' ? 0 : 1];

/** One refused field of a form, in the visitor's language: the checks behind the forms answer in English. */
export function inputMessage(issue: { path: PropertyKey[]; message: string }, lang: Lang): string {
  const field = String(issue.path.at(-1) ?? '');
  if (field === 'phone') return { ar: 'اكتب رقم مغربي صحيح، مثلا 0612345678', fr: 'indiquez un numéro marocain valide, par ex. 0612345678', en: 'enter a valid Moroccan number, e.g. 0612345678' }[lang];
  if (lang === 'ar') return arabic(issue.message) ? issue.message : 'قيمة غير صحيحة أو ناقصة';
  return lang === 'fr' ? 'valeur non valide' : 'not valid';
}

const KEYS = new Set(['reason', 'label', 'name', 'message', 'error']);
/** Known service messages inside a response (rejected codes, discounts, progress); every other value is left as it is. */
export function localize<T>(data: T, lang: Lang): T {
  if (lang === 'ar' || data == null || typeof data !== 'object' || data instanceof Date) return data;
  if (Array.isArray(data)) return data.map((x) => localize(x, lang)) as T;
  if (Object.getPrototypeOf(data) !== Object.prototype) return data;
  return Object.fromEntries(Object.entries(data).map(([k, v]) => [k, typeof v === 'string' ? (KEYS.has(k) ? translateMessage(v, lang) ?? v : v) : localize(v, lang)])) as T;
}
export const langOf = (h: string | null | undefined): Lang => (h === 'fr' || h === 'en' ? h : 'ar');
