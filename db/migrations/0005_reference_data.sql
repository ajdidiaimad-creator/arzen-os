-- ARZEN OS — 0005 reference data (NOT business data): permissions, roles, chart of accounts (proposal pending
-- accountant approval), the six founding brands required by R01.02, empty CMS pages, default (unconfigured) settings.

INSERT INTO permissions (code, description) VALUES
 ('catalog.view','View catalog'),('catalog.edit','Edit catalog'),('catalog.publish','Publish products'),
 ('catalog.cost.view','See purchase/landed cost & margins'),('price.edit','Change retail prices'),
 ('inventory.view','View stock'),('inventory.receive','Receive stock'),('inventory.adjust','Adjust stock'),
 ('inventory.transfer','Transfer stock'),('inventory.count.approve','Approve stock counts'),
 ('orders.view','View orders'),('orders.manage','Confirm / fulfil orders'),('orders.refund','Refund orders'),
 ('returns.approve','Approve returns'),('shipping.manage','Manage shipping & zones'),('cod.settle','Record COD settlements'),
 ('pos.sell','Sell in POS'),('pos.discount.override','Approve discounts above limit'),('pos.return','Process POS returns'),
 ('pos.cash.move','Cash in / out of drawer'),('shift.close','Close shifts'),
 ('customers.view','View customers (masked)'),('customers.view_pii','View full phone/email'),
 ('customers.export','Export customers'),('customers.merge','Merge customers'),('tickets.manage','Customer service tickets'),
 ('loyalty.manage','Manage loyalty'),('referral.manage','Manage referrals'),('partners.manage','Manage partners & payouts'),
 ('partner.portal','Partner self-service portal'),
 ('purchasing.view','View purchasing'),('purchasing.manage','Create POs & receipts'),('purchasing.approve','Approve POs'),
 ('lab.produce','Decant lab production'),
 ('finance.view','View finance'),('finance.expense.record','Record expenses'),('finance.expense.approve','Approve expenses'),
 ('finance.settle','Post settlements'),('finance.period.close','Close periods'),('payroll.view','View payroll'),
 ('staff.manage','Manage staff & branches'),('staff.commission.view','View commissions'),
 ('marketing.view','View marketing'),('marketing.manage','Create campaigns & posts'),('marketing.approve','Approve publishing / sends / spend'),
 ('messaging.send','Send messages'),('flash.manage','Manage Flash'),('promotions.manage','Manage promotions & coupons'),
 ('cms.edit','Edit site content'),('cms.publish','Publish site content'),('settings.manage','Manage settings'),
 ('integrations.manage','Manage integrations & secrets'),('security.audit.view','View audit & security'),
 ('ai.use','Use ARZEN AI'),('ai.manage','Configure AI'),('reports.view','View reports'),('reports.export','Export reports');

INSERT INTO roles (code, name_ar, name_fr) VALUES
 ('owner','المالك','Propriétaire'),('admin','مدير النظام','Administrateur'),('store_manager','مدير الفرع','Responsable boutique'),
 ('cashier','أمين الصندوق','Caissier'),('stock','المخزون','Stock'),('lab','مختبر التقسيمات','Laboratoire'),
 ('fulfillment','التجهيز والشحن','Préparation'),('customer_service','خدمة العملاء','Service client'),
 ('marketing','التسويق','Marketing'),('finance','المالية','Finance'),('partner','شريك','Partenaire');

INSERT INTO role_permissions (role_id, permission_code)
SELECT r.id, p.code FROM roles r CROSS JOIN permissions p WHERE r.code = 'owner' AND p.code <> 'partner.portal';
INSERT INTO role_permissions (role_id, permission_code)
SELECT r.id, p.code FROM roles r CROSS JOIN permissions p WHERE r.code = 'admin' AND p.code NOT IN ('partner.portal','payroll.view');

WITH m(role, perms) AS (VALUES
 ('store_manager', ARRAY['catalog.view','inventory.view','inventory.receive','inventory.transfer','inventory.count.approve','orders.view','orders.manage','returns.approve','pos.sell','pos.discount.override','pos.return','pos.cash.move','shift.close','customers.view','customers.view_pii','tickets.manage','reports.view','staff.commission.view','ai.use']),
 ('cashier',       ARRAY['catalog.view','pos.sell','pos.return','customers.view','orders.view']),
 ('stock',         ARRAY['catalog.view','inventory.view','inventory.receive','inventory.transfer','purchasing.view']),
 ('lab',           ARRAY['catalog.view','inventory.view','lab.produce']),
 ('fulfillment',   ARRAY['catalog.view','inventory.view','orders.view','orders.manage','shipping.manage']),
 ('customer_service', ARRAY['catalog.view','orders.view','customers.view','customers.view_pii','tickets.manage','ai.use']),
 ('marketing',     ARRAY['catalog.view','marketing.view','marketing.manage','messaging.send','flash.manage','promotions.manage','cms.edit','ai.use','reports.view']),
 ('finance',       ARRAY['catalog.view','catalog.cost.view','inventory.view','orders.view','finance.view','finance.expense.record','finance.expense.approve','finance.settle','finance.period.close','payroll.view','cod.settle','purchasing.view','reports.view','reports.export','staff.commission.view','partners.manage','ai.use']),
 ('partner',       ARRAY['partner.portal'])
)
INSERT INTO role_permissions (role_id, permission_code)
SELECT r.id, unnest(m.perms) FROM m JOIN roles r ON r.code = m.role;

-- Proposed chart of accounts (Moroccan PCM-inspired numbering). Must be validated by the owner's accountant before production.
INSERT INTO accounts (code, name_ar, name_fr, type) VALUES
 ('1111','رأس المال','Capital social','equity'),
 ('3111','مخزون البضائع','Stock de marchandises','asset'),
 ('3112','مخزون في الطريق','Stock en transit','asset'),
 ('3113','مخزون التقسيمات والسائل','Stock décants & liquide','asset'),
 ('3122','مخزون مواد التغليف','Stock emballages','asset'),
 ('3421','ذمم العملاء','Clients','asset'),
 ('3424','ذمم شركات التوصيل (COD)','Transporteurs - contre-remboursement','asset'),
 ('3425','ذمم بوابة الدفع','Passerelle de paiement à recevoir','asset'),
 ('3411','دفعات مقدمة للموردين','Fournisseurs avances','asset'),
 ('4411','الموردون','Fournisseurs','liability'),
 ('4412','مصاريف استيراد مستحقة','Frais d''import à payer','liability'),
 ('4432','عمولات موظفين مستحقة','Commissions personnel à payer','liability'),
 ('4486','عمولات شركاء مستحقة','Commissions partenaires à payer','liability'),
 ('4481','أرصدة العملاء (قسائم)','Avoirs clients','liability'),
 ('4483','بطاقات الهدايا','Cartes cadeaux','liability'),
 ('4455','الضريبة على القيمة المضافة المحصلة','TVA facturée','liability'),
 ('5141','البنك','Banque','asset'),
 ('5161','الصندوق','Caisse','asset'),
 ('7111','مبيعات البضائع','Ventes de marchandises','revenue'),
 ('7127','إيرادات التوصيل','Produits de livraison','revenue'),
 ('7119','الخصومات الممنوحة','Remises accordées','contra_revenue'),
 ('7129','المرتجعات','Retours sur ventes','contra_revenue'),
 ('7588','فائض الصندوق','Excédent de caisse','revenue'),
 ('6111','تكلفة البضاعة المباعة','Achats revendus de marchandises','expense'),
 ('6114','فروقات وتسويات المخزون','Écarts d''inventaire','expense'),
 ('6115','عينات وهدايا تسويقية','Échantillons et cadeaux','expense'),
 ('6116','هدر المختبر','Pertes laboratoire','expense'),
 ('6142','مصاريف النقل والتوصيل','Transport sur ventes','expense'),
 ('6143','رسوم COD','Frais contre-remboursement','expense'),
 ('6144','الإعلانات','Publicité','expense'),
 ('6145','مواد التغليف المستهلكة','Emballages consommés','expense'),
 ('6146','رسوم الدفع الإلكتروني','Frais de paiement','expense'),
 ('6147','عمولات الشركاء','Commissions partenaires','expense'),
 ('6148','عمولات الموظفين','Commissions personnel','expense'),
 ('6149','تكلفة المكافآت والولاء','Coût fidélité','expense'),
 ('6135','الإيجار','Loyers','expense'),
 ('6171','الرواتب','Salaires','expense'),
 ('6180','مصاريف تشغيل أخرى','Autres charges d''exploitation','expense'),
 ('6588','عجز الصندوق','Déficit de caisse','expense');

-- R01.02 founding brands in the required order. Latin names for Qissa/Dukhni are provisional (owner to confirm).
INSERT INTO brands (slug, name_ar, name_fr, name_latin, synonyms, sort) VALUES
 ('ibraq','إبراق','Ibraq','IBRAQ', ARRAY['إبراهيم القرشي','ابراهيم القرشي','ابراق','Ibrahim Al Qurashi','Ibrahim Alqurashi','IBRAQ','ibrak','ebraq'], 1),
 ('assaf','عساف','Assaf','ASSAF', ARRAY['عساف للعطور','assaf','3saf','asaf'], 2),
 ('laverne','لافيرن','Laverne','LAVERNE', ARRAY['لافيرن','laverne','lavern','lafern'], 3),
 ('reef','ريف','Reef','REEF', ARRAY['ريف للعطور','reef','rif'], 4),
 ('qissa','قصة','Qissa','QISSA', ARRAY['قصه','qissa','qisa','kissa'], 5),
 ('dukhni','دخوني','Dukhni','DUKHNI', ARRAY['دخونى','dukhni','dokhni','dukhoni'], 6);

-- Ibraq collections ordered Diamond -> Tobacco -> Coffrets -> Musk (R03.03); owner can reorder
INSERT INTO collections (brand_id, slug, name_ar, name_fr, sort)
SELECT b.id, c.slug, c.ar, c.fr, c.sort FROM brands b,
 (VALUES ('diamond','مجموعة Diamond','Collection Diamond',1),('tobacco','مجموعة Tobacco','Collection Tobacco',2),
         ('coffrets','الصناديق والهدايا','Coffrets',3),('musk','مجموعة Musk','Collection Musk',4)) AS c(slug, ar, fr, sort)
WHERE b.slug = 'ibraq';

INSERT INTO pages (slug, kind) VALUES ('home','home'),('authenticity','static'),('delivery','static'),('returns','static'),
 ('privacy','static'),('terms','static'),('about','static'),('contact','static'),('loyalty-terms','static'),('referral-terms','static');

INSERT INTO social_accounts (platform, handle, url) VALUES
 ('instagram','arzen.offers','https://instagram.com/arzen.offers'),
 ('tiktok','arzn.arzn','https://www.tiktok.com/@arzn.arzn');

INSERT INTO integration_connections (provider, category) VALUES
 ('payment_gateway','payment'),('carrier','shipping'),('smtp','email'),('whatsapp_cloud','whatsapp'),('sms','sms'),
 ('instagram','social'),('tiktok','social'),('facebook','social'),('meta_ads','ads'),('tiktok_ads','ads'),('google_ads','ads'),
 ('anthropic','ai'),('search_console','analytics'),('ga4','analytics');
