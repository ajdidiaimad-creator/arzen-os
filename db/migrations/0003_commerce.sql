-- ARZEN OS — 0003 customers/CRM, carts, orders, payments, shipping, returns, COD, promotions, flash

CREATE TABLE partners (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        text NOT NULL,
  type        text NOT NULL CHECK (type IN ('salon','boutique','beauty','influencer','sales_rep','distributor','wholesale')),
  status      text NOT NULL DEFAULT 'applied' CHECK (status IN ('applied','active','suspended','rejected')),
  city        text,
  region      text,
  contact     jsonb NOT NULL DEFAULT '{}'::jsonb,
  business_info jsonb NOT NULL DEFAULT '{}'::jsonb,
  payout_info_enc text,
  contract_accepted_at timestamptz,
  account_manager_id bigint REFERENCES users(id),
  commission_rule jsonb NOT NULL DEFAULT '{}'::jsonb, -- {"type":"percent","bps":800,"cap_minor":null,"maturity_days":14}
  wholesale_enabled boolean NOT NULL DEFAULT false,
  wholesale_tier text,
  ad_disclosure text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE users ADD CONSTRAINT users_partner_fk FOREIGN KEY (partner_id) REFERENCES partners(id);
ALTER TABLE stock_locations ADD CONSTRAINT loc_partner_fk FOREIGN KEY (partner_id) REFERENCES partners(id);

CREATE TABLE partner_codes (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  partner_id  bigint NOT NULL REFERENCES partners(id),
  code        text NOT NULL UNIQUE,
  label       text NOT NULL,
  kind        text NOT NULL DEFAULT 'qr' CHECK (kind IN ('qr','link','card','campaign')),
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE customers (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  phone_e164  text UNIQUE,
  phone_verified_at timestamptz,
  email       text,
  name        text,
  lang        text NOT NULL DEFAULT 'ar' CHECK (lang IN ('ar','fr')),
  city        text,
  acquisition_channel text,
  acquisition_partner_id bigint REFERENCES partners(id),
  referral_code text NOT NULL UNIQUE,
  loyalty_token text NOT NULL UNIQUE,   -- opaque QR token, no PII
  tier        text NOT NULL DEFAULT 'silver',
  tier_expires_at timestamptz,
  birthday_md text CHECK (birthday_md ~ '^[01][0-9]-[0-3][0-9]$'),
  taste_profile jsonb,
  taste_consent boolean NOT NULL DEFAULT false,
  password_hash text,
  status      text NOT NULL DEFAULT 'active' CHECK (status IN ('active','merged','erased')),
  merged_into bigint REFERENCES customers(id),
  is_test_fixture boolean NOT NULL DEFAULT false,
  first_branch_id bigint REFERENCES branches(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE customer_addresses (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id bigint NOT NULL REFERENCES customers(id),
  label       text,
  city        text NOT NULL,
  district    text,
  line1       text NOT NULL,
  instructions text,
  is_default  boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE consent_events (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id bigint NOT NULL REFERENCES customers(id),
  channel     text NOT NULL CHECK (channel IN ('whatsapp','sms','email','analytics','ads_tracking','taste_profile','review_photos')),
  purpose     text NOT NULL DEFAULT 'marketing' CHECK (purpose IN ('marketing','tracking','personalization')),
  granted     boolean NOT NULL,
  source      text NOT NULL,     -- web_checkout / pos / account / unsubscribe_link / admin
  lang        text,
  policy_version text NOT NULL,
  user_id     bigint REFERENCES users(id),
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX consent_customer_idx ON consent_events(customer_id, channel, at DESC);
CREATE TRIGGER consent_immutable BEFORE UPDATE OR DELETE ON consent_events FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE VIEW customer_consents AS
  SELECT DISTINCT ON (customer_id, channel) customer_id, channel, granted, at, source
  FROM consent_events ORDER BY customer_id, channel, at DESC, id DESC;

CREATE TABLE customer_merge_log (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source_customer_id bigint NOT NULL REFERENCES customers(id),
  target_customer_id bigint NOT NULL REFERENCES customers(id),
  verified_by text NOT NULL,
  user_id     bigint REFERENCES users(id),
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE otp_codes (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  phone_e164  text NOT NULL,
  code_hash   text NOT NULL,
  purpose     text NOT NULL,
  attempts    int NOT NULL DEFAULT 0,
  expires_at  timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE data_requests (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id bigint NOT NULL REFERENCES customers(id),
  type        text NOT NULL CHECK (type IN ('access','correction','deletion','export')),
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','rejected')),
  details     text,
  handled_by  bigint REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  closed_at   timestamptz
);
CREATE TABLE favorites (
  customer_id bigint NOT NULL REFERENCES customers(id),
  product_id  bigint NOT NULL REFERENCES products(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (customer_id, product_id)
);
CREATE TABLE stock_alerts (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id bigint NOT NULL REFERENCES customers(id),
  sku_id      bigint NOT NULL REFERENCES skus(id),
  channel     text NOT NULL,
  consented_at timestamptz NOT NULL,
  notified_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (customer_id, sku_id)
);

-- ===== Promotions =====
CREATE TABLE promotions (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        text NOT NULL,
  type        text NOT NULL CHECK (type IN ('tiered_qty','percent','fixed','bundle_price','bxgy','gift_threshold','free_shipping','first_order','vip','referral_friend','discovery_credit')),
  status      text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','paused','ended')),
  priority    int NOT NULL DEFAULT 100,
  stackable   boolean NOT NULL DEFAULT false,
  requires_coupon boolean NOT NULL DEFAULT false,
  starts_at   timestamptz,
  ends_at     timestamptz,
  channels    text[] NOT NULL DEFAULT '{web,pos}',
  -- conditions: {"sku_ids":[],"brand_ids":[],"collection_ids":[],"cities":[],"tiers":[],"min_subtotal_minor":0,"max_subtotal_minor":null,"exclude_flash":true}
  conditions  jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- rule: tiered_qty {"tiers":[{"min_qty":2,"bps":500},...]}; percent {"bps":1000}; fixed {"amount_minor":5000};
  --       gift_threshold {"threshold_minor":80000,"gift_sku_id":1}; free_shipping {"threshold_minor":50000}; bxgy {"buy":2,"get":1}
  rule        jsonb NOT NULL DEFAULT '{}'::jsonb,
  budget_minor bigint,
  spent_minor bigint NOT NULL DEFAULT 0,
  usage_limit int,
  usage_count int NOT NULL DEFAULT 0,
  per_customer_limit int,
  min_margin_bps int,
  ab_variant  text,
  created_by  bigint REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE coupons (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code        text NOT NULL UNIQUE,
  promotion_id bigint NOT NULL REFERENCES promotions(id),
  max_redemptions int,
  per_customer int NOT NULL DEFAULT 1,
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE flash_campaigns (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sku_id      bigint NOT NULL REFERENCES skus(id),
  branch_id   bigint NOT NULL REFERENCES branches(id),     -- stock source for the quota
  title_ar    text NOT NULL,
  title_fr    text NOT NULL,
  description_ar text,
  description_fr text,
  media_id    bigint REFERENCES media(id),
  reference_price_minor bigint NOT NULL CHECK (reference_price_minor > 0),
  reference_price_source text NOT NULL,
  flash_price_minor bigint NOT NULL CHECK (flash_price_minor > 0),
  quota       int NOT NULL CHECK (quota > 0),
  sold_qty    int NOT NULL DEFAULT 0 CHECK (sold_qty >= 0),
  reserved_qty int NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0),
  starts_at   timestamptz NOT NULL,
  ends_at     timestamptz NOT NULL,
  per_customer_limit int NOT NULL DEFAULT 1 CHECK (per_customer_limit > 0),
  channels    text[] NOT NULL DEFAULT '{web}',
  stackable   boolean NOT NULL DEFAULT false,
  reservation_ttl_seconds int NOT NULL DEFAULT 600,
  min_margin_bps int NOT NULL DEFAULT 0,
  cancel_policy text,
  teaser_hint_ar text,
  teaser_hint_fr text,
  teaser_media_id bigint REFERENCES media(id),
  status      text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','live','sold_out','ended','cancelled')),
  repeat_exception_reason text,
  approved_by bigint REFERENCES users(id),
  created_by  bigint REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  CHECK (flash_price_minor < reference_price_minor),
  CHECK (sold_qty + reserved_qty <= quota)
);
CREATE INDEX flash_time_idx ON flash_campaigns(starts_at, ends_at);
CREATE TABLE flash_claims (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  campaign_id bigint NOT NULL REFERENCES flash_campaigns(id),
  customer_key text NOT NULL,          -- normalized phone or customer id
  qty         int NOT NULL CHECK (qty > 0),
  status      text NOT NULL CHECK (status IN ('reserved','confirmed','released','cancelled')),
  ref_type    text NOT NULL,
  ref_id      text NOT NULL,
  expires_at  timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, ref_type, ref_id)
);
CREATE TABLE flash_votes (
  campaign_id bigint NOT NULL REFERENCES flash_campaigns(id),
  voter_key   text NOT NULL,
  choice      text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (campaign_id, voter_key)
);
CREATE TABLE flash_subscriptions (
  customer_id bigint NOT NULL REFERENCES customers(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (customer_id)
);

-- ===== Carts =====
CREATE TABLE carts (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  token       uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  customer_id bigint REFERENCES customers(id),
  channel     text NOT NULL DEFAULT 'web',
  coupon_code text,
  referral_code text,
  partner_code text,
  utm         jsonb NOT NULL DEFAULT '{}'::jsonb,
  gift        jsonb,            -- {"wrap":true,"message":"..","hide_price":true}
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open','converted','abandoned')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE cart_lines (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  cart_id     bigint NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  sku_id      bigint NOT NULL REFERENCES skus(id),
  qty         int NOT NULL CHECK (qty > 0),
  flash_campaign_id bigint REFERENCES flash_campaigns(id),
  is_optional_sample boolean NOT NULL DEFAULT false,
  added_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE NULLS NOT DISTINCT (cart_id, sku_id, flash_campaign_id)
);

-- ===== Orders =====
CREATE TABLE orders (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  number      text NOT NULL UNIQUE,
  channel     text NOT NULL CHECK (channel IN ('web','pos','b2b')),
  branch_id   bigint NOT NULL REFERENCES branches(id),
  customer_id bigint REFERENCES customers(id),
  status      text NOT NULL CHECK (status IN ('created','awaiting_confirmation','confirmed','reserved','picking','packed','shipped','delivered','refused','cancelled','partially_returned','returned','completed')),
  payment_status text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending','paid','failed','refunded','partially_refunded')),
  payment_method text NOT NULL CHECK (payment_method IN ('cod','card_online','cash','card_pos','mixed','bank_transfer','store_pickup','credit')),
  delivery_method text NOT NULL CHECK (delivery_method IN ('delivery','pickup','in_store')),
  subtotal_minor bigint NOT NULL,
  discount_minor bigint NOT NULL DEFAULT 0,
  shipping_minor bigint NOT NULL DEFAULT 0,
  tax_minor   bigint NOT NULL DEFAULT 0,
  total_minor bigint NOT NULL CHECK (total_minor >= 0),
  credit_used_minor bigint NOT NULL DEFAULT 0,
  points_redeemed int NOT NULL DEFAULT 0,
  currency    text NOT NULL DEFAULT 'MAD',
  pricing_snapshot jsonb NOT NULL,   -- immutable copy of pricing calculation
  contact     jsonb NOT NULL DEFAULT '{}'::jsonb,   -- {name, phone}
  address     jsonb,
  gift        jsonb,
  attribution jsonb NOT NULL DEFAULT '{}'::jsonb,   -- {"type":"referral|partner|utm|none","code":..,"source":..}
  employee_user_id bigint REFERENCES users(id),
  shift_id    bigint,
  tracking_token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  idempotency_key text UNIQUE,
  marketing_consent_offered boolean NOT NULL DEFAULT false,
  notes       text,
  is_test_fixture boolean NOT NULL DEFAULT false,
  test_run    text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz,
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX orders_customer_idx ON orders(customer_id);
CREATE INDEX orders_created_idx ON orders(created_at);
CREATE TABLE order_lines (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id    bigint NOT NULL REFERENCES orders(id),
  sku_id      bigint NOT NULL REFERENCES skus(id),
  qty         int NOT NULL CHECK (qty > 0),
  unit_price_minor bigint NOT NULL,        -- nominal price at checkout
  discount_minor bigint NOT NULL DEFAULT 0, -- allocated share of all discounts
  line_total_minor bigint NOT NULL,        -- paid amount for line = qty*unit - discount
  unit_cost_minor bigint NOT NULL DEFAULT 0, -- snapshot cost at sale (COGS)
  flash_campaign_id bigint REFERENCES flash_campaigns(id),
  kind        text NOT NULL DEFAULT 'sale' CHECK (kind IN ('sale','gift','sample','reward')),
  qty_returned int NOT NULL DEFAULT 0 CHECK (qty_returned >= 0),
  promo_detail jsonb NOT NULL DEFAULT '[]'::jsonb,
  CHECK (qty_returned <= qty)
);
CREATE TABLE order_status_history (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id    bigint NOT NULL REFERENCES orders(id),
  from_status text,
  to_status   text NOT NULL,
  user_id     bigint REFERENCES users(id),
  reason      text,
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER osh_immutable BEFORE UPDATE OR DELETE ON order_status_history FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TABLE order_notes (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id    bigint NOT NULL REFERENCES orders(id),
  user_id     bigint REFERENCES users(id),
  kind        text NOT NULL DEFAULT 'note' CHECK (kind IN ('note','call','otp','risk')),
  body        text NOT NULL,
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE coupon_redemptions (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  coupon_id   bigint NOT NULL REFERENCES coupons(id),
  order_id    bigint NOT NULL REFERENCES orders(id),
  customer_id bigint REFERENCES customers(id),
  status      text NOT NULL DEFAULT 'used' CHECK (status IN ('used','reversed')),
  at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (coupon_id, order_id)
);

CREATE TABLE payments (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id    bigint NOT NULL REFERENCES orders(id),
  method      text NOT NULL CHECK (method IN ('cod','card_online','cash','card_pos','bank_transfer','credit','points')),
  provider    text NOT NULL DEFAULT 'manual',
  provider_ref text,
  status      text NOT NULL CHECK (status IN ('pending','paid','failed','refunded','cancelled')),
  amount_minor bigint NOT NULL CHECK (amount_minor >= 0),
  tendered_minor bigint,
  change_minor bigint,
  reference   text,
  recorded_by bigint REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_ref)
);
CREATE TABLE payment_events (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  provider    text NOT NULL,
  event_id    text NOT NULL,
  payment_id  bigint REFERENCES payments(id),
  type        text NOT NULL,
  payload     jsonb NOT NULL,
  signature_ok boolean NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, event_id)
);

-- ===== Shipping =====
CREATE TABLE delivery_zones (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  city        text NOT NULL,
  district    text,
  postal_code text,
  carrier     text NOT NULL DEFAULT 'manual',
  method      text NOT NULL DEFAULT 'standard',
  price_minor bigint NOT NULL CHECK (price_minor >= 0),
  per_kg_minor bigint NOT NULL DEFAULT 0,
  free_threshold_minor bigint,
  eta_days_min int,
  eta_days_max int,
  cod_available boolean NOT NULL DEFAULT true,
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE shipments (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id    bigint NOT NULL REFERENCES orders(id),
  carrier     text NOT NULL,
  tracking_number text,
  status      text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','label_created','handed_over','in_transit','out_for_delivery','delivered','failed_attempt','refused','returning','returned_to_sender','cancelled')),
  cod_amount_minor bigint NOT NULL DEFAULT 0,
  shipping_cost_minor bigint NOT NULL DEFAULT 0,   -- carrier cost to ARZEN
  cod_fee_minor bigint NOT NULL DEFAULT 0,
  return_fee_minor bigint NOT NULL DEFAULT 0,
  weight_g    int,
  attempts    int NOT NULL DEFAULT 0,
  failure_reason text,
  label_ref   text,
  packed_by   bigint REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  delivered_at timestamptz,
  UNIQUE (carrier, tracking_number)
);
CREATE TABLE shipment_events (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  shipment_id bigint NOT NULL REFERENCES shipments(id),
  provider_event_id text,
  status      text NOT NULL,
  note        text,
  source      text NOT NULL,  -- webhook / manual / csv
  user_id     bigint REFERENCES users(id),
  at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (shipment_id, provider_event_id)
);

CREATE TABLE returns (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  number      text NOT NULL UNIQUE,
  order_id    bigint NOT NULL REFERENCES orders(id),
  type        text NOT NULL CHECK (type IN ('cancellation','return','exchange','refusal')),
  status      text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','approved','received','inspected','refunded','rejected','closed')),
  reason      text NOT NULL,
  photos      jsonb NOT NULL DEFAULT '[]'::jsonb,
  refund_method text CHECK (refund_method IN ('cash','card','bank_transfer','store_credit','none')),
  refund_minor bigint NOT NULL DEFAULT 0,
  requested_by text NOT NULL DEFAULT 'customer',
  handled_by  bigint REFERENCES users(id),
  idempotency_key text UNIQUE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  closed_at   timestamptz
);
CREATE TABLE return_lines (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  return_id   bigint NOT NULL REFERENCES returns(id),
  order_line_id bigint NOT NULL REFERENCES order_lines(id),
  qty         int NOT NULL CHECK (qty > 0),
  condition   text CHECK (condition IN ('sealed','opened','used','damaged')),
  disposition text CHECK (disposition IN ('restock','quarantine','destroy')),
  refund_minor bigint NOT NULL DEFAULT 0,
  cost_minor  bigint NOT NULL DEFAULT 0
);

CREATE TABLE cod_settlements (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  carrier     text NOT NULL,
  reference   text NOT NULL,
  received_minor bigint NOT NULL CHECK (received_minor >= 0),
  fees_minor  bigint NOT NULL DEFAULT 0,
  received_at date NOT NULL,
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open','matched','partial','disputed','settled')),
  proof_media_id bigint REFERENCES media(id),
  created_by  bigint REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (carrier, reference)
);
CREATE TABLE cod_settlement_lines (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  settlement_id bigint NOT NULL REFERENCES cod_settlements(id),
  shipment_id bigint NOT NULL REFERENCES shipments(id),
  expected_minor bigint NOT NULL,
  received_minor bigint NOT NULL,
  fee_minor   bigint NOT NULL DEFAULT 0,
  status      text NOT NULL CHECK (status IN ('matched','partial','unmatched','disputed')),
  diff_reason text,
  user_id     bigint REFERENCES users(id),
  UNIQUE (shipment_id)   -- a shipment can only be settled once
);
