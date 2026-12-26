/** Words of the back office for the codes kept in the database. */
export const ORDER_STATUS: Record<string, string> = { awaiting_confirmation: 'بانتظار التأكيد', confirmed: 'مؤكد', reserved: 'محجوز', picking: 'قيد التجهيز', packed: 'مغلّف', shipped: 'مع الموزع', delivered: 'مسلّم', completed: 'مكتمل', refused: 'مرفوض', cancelled: 'ملغى', partially_returned: 'مرتجع جزئيًا', returned: 'مرتجع', created: 'جديد' };
export const CHANNEL: Record<string, string> = { web: 'الموقع', pos: 'المتجر', b2b: 'جملة' };
export const PAYMENT: Record<string, string> = { cod: 'الدفع عند الاستلام', store_pickup: 'الدفع عند الاستلام من المتجر', card_online: 'بطاقة', cash: 'نقدًا', card: 'بطاقة', bank_transfer: 'تحويل بنكي', store_credit: 'رصيد', mixed: 'مختلط' };
export const PARCEL_STATUS: Record<string, string> = { pending: 'قيد التجهيز', label_created: 'جاهزة', handed_over: 'سُلّمت للشركة', in_transit: 'في الطريق', out_for_delivery: 'خارجة للتسليم', delivered: 'سُلّمت', failed_attempt: 'محاولة ما نجحاتش', refused: 'مرفوضة', returning: 'راجعة', returned_to_sender: 'رجعات', cancelled: 'ملغية' };
export const NOTE_KIND: Record<string, string> = { note: 'ملاحظة', call: 'مكالمة', risk: 'خطر' };
