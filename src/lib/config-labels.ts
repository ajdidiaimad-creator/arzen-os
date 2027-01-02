/** Names of the settings for the back office, by key; «block.path» wins over the bare key. */
export const CFG_LABELS: Record<string, string> = {
  // store
  name: 'اسم المتجر', tagline_ar: 'الشعار النصي بالعربية', tagline_fr: 'الشعار النصي بالفرنسية', domain: 'الدومين', contact: 'وسائل التواصل', whatsapp: 'رقم واتساب', phone: 'رقم الهاتف', email: 'البريد الإلكتروني', socials: 'الحسابات الاجتماعية', instagram: 'رابط Instagram', tiktok: 'رابط TikTok',
  google: 'رمز Google Search Console', bing: 'رمز Bing Webmaster Tools',
  // checkout, tax, pricing
  cod_enabled: 'الدفع عند الاستلام', online_payment_enabled: 'الدفع الإلكتروني (حتى تتربط البوابة)', pickup_enabled: 'الاستلام من المتجر (كيبان للزبون ملي يكون عندك فرع)',
  'tax.enabled': 'الضريبة مفعّلة', rate_bps: 'نسبة الضريبة', prices_include_tax: 'الأثمنة شاملة الضريبة', default_min_margin_bps: 'الحد الأدنى للهامش',
  // loyalty, referral, partners, discovery
  enabled: 'مفعّل', points_per_mad: 'النقاط لكل درهم', point_value_minor: 'قيمة النقطة الوحدة', min_redeem_points: 'أقل عدد نقاط للاستعمال', max_redeem_bps: 'أقصى نسبة من الطلب بالنقاط', points_expiry_days: 'صلاحية النقاط (أيام)',
  stamp_card: 'بطاقة 5+1', stamps_required: 'عدد الأختام', min_order_minor: 'أقل مبلغ للطلب', sixth_threshold_minor: 'حد طلب الهدية', threshold_strict: 'خاص الطلب يفوت الحد (ماشي يساويه)', gift_sku_ids: 'أرقام SKU ديال الهدايا', gift_decant_ml: 'حجم تقسيمة الهدية (مل)', entitlement_days: 'صلاحية الهدية (أيام)',
  nth_order: 'تخفيض على طلب معيّن', order_number: 'رقم الطلب', bps: 'نسبة التخفيض', tiers: 'المستويات', friend_discount: 'تخفيض الصديق', amount_minor: 'المبلغ', referrer_reward_minor: 'مكافأة صاحب الكود', max_rewards_per_referrer: 'أقصى عدد مكافآت لكل زبون', budget_minor: 'الميزانية', maturity_days: 'مدة الانتظار قبل المكافأة (أيام)',
  default_commission_bps: 'العمولة الافتراضية', attribution_priority: 'أولوية الأكواد', box_sku_id: 'رقم SKU ديال الصندوق', slots: 'عدد العينات', sample_size_ml: 'حجم العينة (مل)', credit: 'الرصيد بعد الصندوق', scope: 'على شنو كيتستعمل', stackable: 'كيتجمع مع عروض أخرى', valid_days: 'الصلاحية (أيام)',
  // wholesale, commission
  'wholesale.tiers': 'شرائح الكمية', min_order_qty: 'أقل عدد قطع فالطلب', trial: 'قيم تجريبية', payment_terms: 'طرق الدفع المقترحة', employee: 'عمولة الموظفين', 'commission.employee.bps': 'نسبة العمولة', include_flash: 'حتى على عروض Flash', min_line_minor: 'أقل مبلغ للسطر',
  // messages, flash, shipping, AI, security, modules
  no_repeat_days: 'ما يتعاودش الموديل قبل (أيام)', default_ttl_seconds: 'مدة حجز القطعة (ثواني)', channels: 'القنوات', quiet_hours: 'ساعات الهدوء', start: 'من', end: 'حتى', daily_cap_per_customer: 'أقصى رسائل فالنهار لكل زبون', policy_version: 'نسخة سياسة الخصوصية', weight_box_g: 'وزن العلبة (غرام)',
  model: 'النموذج', effort: 'مستوى التفكير', monthly_token_budget: 'ميزانية التوكنات فالشهر', retention_days: 'مدة حفظ المحادثات (أيام)', mfa_required_roles: 'الأدوار اللي خاصها تحقق بخطوتين', session_hours: 'مدة الجلسة (ساعات)', login_max_attempts: 'محاولات الدخول قبل القفل',
  'modules.ai': 'مساعد ARZEN AI', 'modules.wholesale': 'البيع بالجملة',
};

/** Settings with a fixed list of choices. */
export const CFG_OPTIONS: Record<string, [string, string][]> = {
  'ai.effort': [['low', 'خفيف'], ['medium', 'متوسط'], ['high', 'عالي']],
  'discovery.credit.scope': [['any', 'أي موديل'], ['tried', 'الموديلات اللي تجربو فالصندوق']],
};

/** Settings kept in the data that nothing reads yet: not offered, so that no switch pretends to work. */
export const CFG_HIDDEN: Record<string, string[]> = {
  store: ['domain', 'currency', 'languages', 'default_language', 'timezone', 'contact.address', 'logo_media_id'],
  checkout: ['guest_allowed', 'confirmation_policy'],
  loyalty: ['points_available_after', 'stamp_card.threshold_basis', 'stamp_card.gift_cost_cap_minor'],
  referral: ['link_days', 'stack_with_promotions'],
  ai: ['provider', 'language'],
  modules: ['flash', 'discovery', 'loyalty', 'referral', 'partners', 'stories', 'social'],
};
