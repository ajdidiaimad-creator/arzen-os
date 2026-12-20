-- ARZEN OS — 0004 loyalty, referral, commissions, POS shifts, finance ledger, marketing, CMS, AI, reviews

-- ===== Loyalty =====
CREATE TABLE loyalty_ledger (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id bigint NOT NULL REFERENCES customers(id),
  type        text NOT NULL CHECK (type IN ('earn_pending','earn_available','redeem','expire','reverse','manual_adjustment')),
  -- pending bucket and available bucket deltas (signed)
  pending_delta   int NOT NULL DEFAULT 0,
  available_delta int NOT NULL DEFAULT 0,
  ref_type    text NOT NULL,
  ref_id      text NOT NULL,
  reason      text,
  user_id     bigint REFERENCES users(id),
  expires_at  timestamptz,
  idempotency_key text NOT NULL UNIQUE,
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX loyalty_customer_idx ON loyalty_ledger(customer_id);
CREATE TRIGGER loyalty_immutable BEFORE UPDATE OR DELETE ON loyalty_ledger FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

CREATE TABLE loyalty_stamps (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id bigint NOT NULL REFERENCES customers(id),
  order_id    bigint NOT NULL UNIQUE REFERENCES orders(id),
  qualifying_amount_minor bigint NOT NULL,
  status      text NOT NULL DEFAULT 'valid' CHECK (status IN ('valid','reversed','consumed')),
  card_cycle  int NOT NULL DEFAULT 1,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE reward_entitlements (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id bigint NOT NULL REFERENCES customers(id),
  type        text NOT NULL CHECK (type IN ('sixth_order_gift','birthday','tier_perk','contest_prize')),
  status      text NOT NULL DEFAULT 'available' CHECK (status IN ('available','reserved','used','reversed','expired')),
  card_cycle  int,
  gift_sku_id bigint REFERENCES skus(id),
  order_id    bigint REFERENCES orders(id),
  expires_at  timestamptz,
  idempotency_key text NOT NULL UNIQUE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
-- Store credit / vouchers ledger (separate from points)
CREATE TABLE credit_ledger (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id bigint NOT NULL REFERENCES customers(id),
  type        text NOT NULL CHECK (type IN ('issue_pending','issue','use','reverse','expire')),
  source      text NOT NULL CHECK (source IN ('discovery','referral','refund','manual','gift_card','birthday')),
  amount_minor bigint NOT NULL,          -- signed: +issue, -use
  pending_minor bigint NOT NULL DEFAULT 0,
  scope       jsonb NOT NULL DEFAULT '{}'::jsonb,  -- {"sku_ids":[...],"min_order_minor":..,"stackable":false}
  ref_type    text NOT NULL,
  ref_id      text NOT NULL,
  grant_id    bigint REFERENCES credit_ledger(id),  -- use/reverse refer to the originating grant
  expires_at  timestamptz,
  user_id     bigint REFERENCES users(id),
  idempotency_key text NOT NULL UNIQUE,
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER credit_immutable BEFORE UPDATE OR DELETE ON credit_ledger FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- ===== Referral =====
CREATE TABLE referral_attributions (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id    bigint NOT NULL UNIQUE REFERENCES orders(id),
  referrer_customer_id bigint NOT NULL REFERENCES customers(id),
  referee_customer_id  bigint NOT NULL REFERENCES customers(id),
  code        text NOT NULL,
  source      text NOT NULL,
  status      text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','qualified','rewarded','rejected','reversed','under_review')),
  reject_reason text,
  reward_minor bigint NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (referrer_customer_id <> referee_customer_id)
);
CREATE UNIQUE INDEX referral_one_per_referee ON referral_attributions(referee_customer_id) WHERE status IN ('pending','qualified','rewarded','under_review');

-- ===== Partner commissions & payouts =====
CREATE TABLE partner_payouts (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  partner_id  bigint NOT NULL REFERENCES partners(id),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  status      text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','approved','paid','rejected')),
  proof_reference text,
  requested_by bigint REFERENCES users(id),
  approved_by bigint REFERENCES users(id),
  paid_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE partner_commission_ledger (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  partner_id  bigint NOT NULL REFERENCES partners(id),
  order_id    bigint REFERENCES orders(id),
  type        text NOT NULL CHECK (type IN ('pending','approved','paid','reversed','adjustment')),
  amount_minor bigint NOT NULL,
  base_minor  bigint NOT NULL DEFAULT 0,
  payout_id   bigint REFERENCES partner_payouts(id),
  matures_at  timestamptz,
  note        text,
  idempotency_key text NOT NULL UNIQUE,
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER pcl_immutable BEFORE UPDATE OR DELETE ON partner_commission_ledger FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TABLE partner_requests (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  partner_id  bigint NOT NULL REFERENCES partners(id),
  type        text NOT NULL CHECK (type IN ('samples','refill','materials','other')),
  details     text NOT NULL,
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open','approved','fulfilled','rejected')),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE wholesale_prices (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sku_id      bigint NOT NULL REFERENCES skus(id),
  tier        text NOT NULL,
  min_qty     int NOT NULL DEFAULT 1,
  price_minor bigint NOT NULL,
  UNIQUE (sku_id, tier, min_qty)
);
CREATE TABLE b2b_quotes (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  partner_id  bigint NOT NULL REFERENCES partners(id),
  status      text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','accepted','rejected','converted')),
  lines       jsonb NOT NULL,
  total_minor bigint NOT NULL,
  credit_terms text,
  order_id    bigint REFERENCES orders(id),
  approved_by bigint REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- ===== POS / HR =====
CREATE TABLE shifts (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  register_id bigint NOT NULL REFERENCES registers(id),
  branch_id   bigint NOT NULL REFERENCES branches(id),
  user_id     bigint NOT NULL REFERENCES users(id),
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  opening_cash_minor bigint NOT NULL CHECK (opening_cash_minor >= 0),
  expected_cash_minor bigint,
  counted_cash_minor bigint,
  variance_minor bigint,
  variance_reason text,
  opened_at   timestamptz NOT NULL DEFAULT now(),
  closed_at   timestamptz,
  closed_by   bigint REFERENCES users(id)
);
CREATE UNIQUE INDEX one_open_shift_per_register ON shifts(register_id) WHERE status = 'open';
ALTER TABLE orders ADD CONSTRAINT orders_shift_fk FOREIGN KEY (shift_id) REFERENCES shifts(id);
CREATE TABLE cash_movements (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  shift_id    bigint NOT NULL REFERENCES shifts(id),
  type        text NOT NULL CHECK (type IN ('sale','refund','cash_in','cash_out','opening')),
  amount_minor bigint NOT NULL,   -- signed effect on drawer
  reason      text,
  order_id    bigint REFERENCES orders(id),
  user_id     bigint REFERENCES users(id),
  approved_by bigint REFERENCES users(id),
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER cash_mov_immutable BEFORE UPDATE OR DELETE ON cash_movements FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TABLE pos_held_sales (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  shift_id    bigint NOT NULL REFERENCES shifts(id),
  label       text NOT NULL,
  payload     jsonb NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  resumed_at  timestamptz
);
CREATE TABLE employee_commission_ledger (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     bigint NOT NULL REFERENCES users(id),
  order_id    bigint REFERENCES orders(id),
  type        text NOT NULL CHECK (type IN ('pending','approved','paid','reversed','adjustment')),
  amount_minor bigint NOT NULL,
  base_minor  bigint NOT NULL DEFAULT 0,
  note        text,
  idempotency_key text NOT NULL UNIQUE,
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER ecl_immutable BEFORE UPDATE OR DELETE ON employee_commission_ledger FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TABLE attendance (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     bigint NOT NULL REFERENCES users(id),
  branch_id   bigint REFERENCES branches(id),
  clock_in    timestamptz NOT NULL DEFAULT now(),
  clock_out   timestamptz
);
CREATE TABLE sales_targets (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     bigint REFERENCES users(id),
  branch_id   bigint REFERENCES branches(id),
  period      text NOT NULL CHECK (period IN ('week','month')),
  starts_on   date NOT NULL,
  target_minor bigint NOT NULL,
  bonus_rule  jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE TABLE staff_tasks (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title       text NOT NULL,
  details     text,
  assignee_id bigint REFERENCES users(id),
  due_at      timestamptz,
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','cancelled')),
  source      text NOT NULL DEFAULT 'manual',  -- manual / ai / system
  ref_type    text,
  ref_id      text,
  created_by  bigint REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE payroll_entries (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     bigint NOT NULL REFERENCES users(id),
  type        text NOT NULL CHECK (type IN ('salary','advance','bonus','deduction')),
  amount_minor bigint NOT NULL,
  period      text NOT NULL,
  note        text,
  created_by  bigint REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE security_alerts (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind        text NOT NULL,
  subject_user_id bigint REFERENCES users(id),
  branch_id   bigint REFERENCES branches(id),
  evidence    jsonb NOT NULL,
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewed','dismissed')),
  reviewed_by bigint REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- ===== Finance (double entry) =====
CREATE TABLE accounts (
  code    text PRIMARY KEY,
  name_ar text NOT NULL,
  name_fr text NOT NULL,
  type    text NOT NULL CHECK (type IN ('asset','liability','equity','revenue','contra_revenue','expense')),
  active  boolean NOT NULL DEFAULT true
);
CREATE TABLE fiscal_periods (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  starts_on date NOT NULL,
  ends_on   date NOT NULL,
  closed_at timestamptz,
  closed_by bigint REFERENCES users(id),
  UNIQUE (starts_on, ends_on)
);
CREATE TABLE journal_entries (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  number      text NOT NULL UNIQUE,
  at          timestamptz NOT NULL DEFAULT now(),
  ref_type    text NOT NULL CHECK (ref_type IN ('order','shipment','receipt','return','campaign','partner','shift','invoice','expense','cod_settlement','purchase','decant','adjustment','payout','transfer','opening')),
  ref_id      text NOT NULL,
  memo        text NOT NULL,
  currency    text NOT NULL DEFAULT 'MAD',
  fx_rate     numeric(18,8) NOT NULL DEFAULT 1,
  branch_id   bigint REFERENCES branches(id),
  channel     text,
  reversal_of bigint REFERENCES journal_entries(id),
  user_id     bigint REFERENCES users(id),
  source      text NOT NULL DEFAULT 'system',
  idempotency_key text NOT NULL UNIQUE,
  test_run    text
);
CREATE INDEX je_ref_idx ON journal_entries(ref_type, ref_id);
CREATE INDEX je_at_idx ON journal_entries(at);
CREATE TABLE journal_lines (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  entry_id    bigint NOT NULL REFERENCES journal_entries(id),
  account_code text NOT NULL REFERENCES accounts(code),
  debit_minor bigint NOT NULL DEFAULT 0 CHECK (debit_minor >= 0),
  credit_minor bigint NOT NULL DEFAULT 0 CHECK (credit_minor >= 0),
  branch_id   bigint REFERENCES branches(id),
  channel     text,
  cost_center text,
  CHECK ((debit_minor = 0) <> (credit_minor = 0))
);
CREATE INDEX jl_entry_idx ON journal_lines(entry_id);
CREATE INDEX jl_account_idx ON journal_lines(account_code);
CREATE TRIGGER je_immutable BEFORE UPDATE OR DELETE ON journal_entries FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER jl_immutable BEFORE UPDATE OR DELETE ON journal_lines FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
-- Balanced-entry guarantee enforced at commit time
CREATE OR REPLACE FUNCTION check_entry_balanced() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE d bigint; c bigint;
BEGIN
  SELECT COALESCE(SUM(debit_minor),0), COALESCE(SUM(credit_minor),0) INTO d, c FROM journal_lines WHERE entry_id = NEW.entry_id;
  IF d <> c THEN
    RAISE EXCEPTION 'journal entry % not balanced (debit %, credit %)', NEW.entry_id, d, c USING ERRCODE = 'P0002';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER jl_balanced AFTER INSERT ON journal_lines DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_entry_balanced();
CREATE OR REPLACE FUNCTION check_period_open() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM fiscal_periods p WHERE p.closed_at IS NOT NULL AND (NEW.at AT TIME ZONE 'Africa/Casablanca')::date BETWEEN p.starts_on AND p.ends_on) THEN
    RAISE EXCEPTION 'fiscal period closed for %', NEW.at USING ERRCODE = 'P0003';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER je_period_open BEFORE INSERT ON journal_entries FOR EACH ROW EXECUTE FUNCTION check_period_open();

CREATE TABLE expense_entries (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  category    text NOT NULL,   -- account code (expense)
  description text NOT NULL,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency    text NOT NULL DEFAULT 'MAD',
  cost_center text,
  branch_id   bigint REFERENCES branches(id),
  campaign_id bigint,
  incurred_on date NOT NULL,
  status      text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','approved','paid','rejected')),
  pay_account text,           -- cash/bank account code when paid
  attachment_media_id bigint REFERENCES media(id),
  recurring   jsonb,
  recorded_by bigint NOT NULL REFERENCES users(id),
  approved_by bigint REFERENCES users(id),
  journal_entry_id bigint REFERENCES journal_entries(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (approved_by IS NULL OR approved_by <> recorded_by)
);

-- ===== Reviews / Discovery feedback / tickets =====
CREATE TABLE reviews (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_line_id bigint NOT NULL UNIQUE REFERENCES order_lines(id),
  customer_id bigint NOT NULL REFERENCES customers(id),
  product_id  bigint NOT NULL REFERENCES products(id),
  rating      smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body        text,
  photo_media_ids bigint[] NOT NULL DEFAULT '{}',
  photo_consent boolean NOT NULL DEFAULT false,
  status      text NOT NULL DEFAULT 'published' CHECK (status IN ('published','pending','hidden_abuse')),
  moderation_reason text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE discovery_feedback (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_line_id bigint NOT NULL REFERENCES order_lines(id),
  customer_id bigint NOT NULL REFERENCES customers(id),
  sku_id      bigint NOT NULL REFERENCES skus(id),
  verdict     text NOT NULL CHECK (verdict IN ('love','ok','not_for_me')),
  note        text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_line_id, sku_id)
);
CREATE TABLE tickets (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  number      text NOT NULL UNIQUE,
  customer_id bigint REFERENCES customers(id),
  order_id    bigint REFERENCES orders(id),
  type        text NOT NULL CHECK (type IN ('question','complaint','return_request','delivery_issue','other')),
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open','pending_customer','resolved','closed')),
  priority    text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
  subject     text NOT NULL,
  assignee_id bigint REFERENCES users(id),
  due_at      timestamptz,
  channel     text NOT NULL DEFAULT 'web',
  satisfaction smallint CHECK (satisfaction BETWEEN 1 AND 5),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE TABLE ticket_messages (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ticket_id   bigint NOT NULL REFERENCES tickets(id),
  author_kind text NOT NULL CHECK (author_kind IN ('customer','staff','ai_draft','system')),
  author_user_id bigint REFERENCES users(id),
  body        text NOT NULL,
  internal    boolean NOT NULL DEFAULT false,
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE canned_replies (
  id     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title  text NOT NULL,
  body_ar text NOT NULL,
  body_fr text
);

-- ===== Marketing =====
CREATE TABLE campaigns (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind        text NOT NULL CHECK (kind IN ('social','messaging','ads','contest','influencer','flash')),
  name        text NOT NULL,
  status      text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','review','approved','scheduled','running','paused','completed','cancelled')),
  budget_minor bigint,
  daily_cap_minor bigint,
  utm_campaign text UNIQUE,
  flash_campaign_id bigint REFERENCES flash_campaigns(id),
  partner_id  bigint REFERENCES partners(id),
  starts_at   timestamptz,
  ends_at     timestamptz,
  approved_by bigint REFERENCES users(id),
  approved_at timestamptz,
  created_by  bigint REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE social_accounts (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  platform    text NOT NULL CHECK (platform IN ('instagram','tiktok','facebook','youtube','snapchat')),
  handle      text NOT NULL,
  url         text,
  connection_id bigint REFERENCES integration_connections(id),
  status      text NOT NULL DEFAULT 'needs_connection' CHECK (status IN ('needs_connection','connected','expired','error')),
  UNIQUE (platform, handle)
);
CREATE TABLE posts (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  campaign_id bigint REFERENCES campaigns(id),
  group_key   uuid NOT NULL DEFAULT gen_random_uuid(),  -- variants of one creative share a group
  social_account_id bigint NOT NULL REFERENCES social_accounts(id),
  format      text NOT NULL CHECK (format IN ('post','reel','story','video','live_reminder','carousel')),
  caption     text NOT NULL,
  hashtags    text[] NOT NULL DEFAULT '{}',
  media_ids   bigint[] NOT NULL DEFAULT '{}',
  aspect      text,
  scheduled_at timestamptz,
  status      text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','review','approved','scheduled','publishing','published','failed','manual_required','manual_done')),
  platform_post_id text,
  permalink   text,
  error       text,
  attempts    int NOT NULL DEFAULT 0,
  publish_idempotency_key uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  utm_link_id bigint,
  approved_by bigint REFERENCES users(id),
  manual_proof text,
  created_by  bigint REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz
);
CREATE TABLE utm_links (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code        text NOT NULL UNIQUE,
  target_path text NOT NULL,
  utm_source  text NOT NULL,
  utm_medium  text NOT NULL,
  utm_campaign text NOT NULL,
  campaign_id bigint REFERENCES campaigns(id),
  partner_id  bigint REFERENCES partners(id),
  post_id     bigint REFERENCES posts(id),
  clicks      int NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE inbox_items (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  platform    text NOT NULL,
  external_id text NOT NULL,
  kind        text NOT NULL CHECK (kind IN ('comment','dm','mention')),
  author_handle text,
  body        text NOT NULL,
  classification text CHECK (classification IN ('question','complaint','lead','spam','other')),
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open','replied','escalated','ignored')),
  ai_draft    text,
  ticket_id   bigint REFERENCES tickets(id),
  received_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (platform, external_id)
);
CREATE TABLE message_templates (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code        text NOT NULL UNIQUE,
  channel     text NOT NULL CHECK (channel IN ('whatsapp','sms','email')),
  purpose     text NOT NULL CHECK (purpose IN ('marketing','operational')),
  lang        text NOT NULL DEFAULT 'ar',
  subject     text,
  body        text NOT NULL,     -- {{customer_name}} {{product_name}} {{link}} {{balance}} {{date}} only
  provider_template_id text,
  status      text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','archived')),
  approved_by bigint REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE journeys (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code        text NOT NULL UNIQUE,
  name        text NOT NULL,
  trigger_event text NOT NULL,
  purpose     text NOT NULL CHECK (purpose IN ('marketing','operational')),
  template_codes jsonb NOT NULL DEFAULT '{}'::jsonb,  -- {"whatsapp":"welcome_wa","sms":"welcome_sms"}
  delay_minutes int NOT NULL DEFAULT 0,
  cap_per_customer int NOT NULL DEFAULT 1,
  cancel_on   text[] NOT NULL DEFAULT '{}',
  status      text NOT NULL DEFAULT 'paused' CHECK (status IN ('active','paused')),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE messages (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id bigint REFERENCES customers(id),
  channel     text NOT NULL CHECK (channel IN ('whatsapp','sms','email')),
  purpose     text NOT NULL CHECK (purpose IN ('marketing','operational','test')),
  template_code text,
  journey_code text,
  campaign_id bigint REFERENCES campaigns(id),
  body        text NOT NULL,
  status      text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','delivered','read','failed','suppressed','cancelled','needs_provider')),
  suppression_reason text,
  provider_message_id text,
  error       text,
  attempts    int NOT NULL DEFAULT 0,
  dedupe_key  text NOT NULL UNIQUE,
  send_after  timestamptz NOT NULL DEFAULT now(),
  sent_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE contests (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title       text NOT NULL,
  prize_sku_id bigint REFERENCES skus(id),
  winners_count int NOT NULL DEFAULT 1 CHECK (winners_count > 0),
  starts_at   timestamptz NOT NULL,
  ends_at     timestamptz NOT NULL,
  rules_ar    text NOT NULL,
  eligibility jsonb NOT NULL DEFAULT '{}'::jsonb,
  platforms   text[] NOT NULL DEFAULT '{}',
  budget_minor bigint,
  status      text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','open','closed','drawn','announced','fulfilled','cancelled')),
  created_by  bigint REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE contest_entries (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  contest_id  bigint NOT NULL REFERENCES contests(id),
  platform    text NOT NULL,
  handle      text NOT NULL,
  customer_id bigint REFERENCES customers(id),
  source      text NOT NULL CHECK (source IN ('api','manual_import')),
  eligible    boolean NOT NULL DEFAULT true,
  ineligible_reason text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (contest_id, platform, handle)
);
CREATE TABLE contest_draws (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  contest_id  bigint NOT NULL UNIQUE REFERENCES contests(id),
  seed        text NOT NULL,
  eligible_list_hash text NOT NULL,
  eligible_count int NOT NULL,
  winner_entry_ids bigint[] NOT NULL,
  drawn_by    bigint REFERENCES users(id),
  approved_by bigint REFERENCES users(id),
  drawn_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE ad_metrics (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  platform    text NOT NULL,
  campaign_ref text NOT NULL,
  adset_ref   text,
  ad_ref      text,
  day         date NOT NULL,
  spend_minor bigint,
  currency    text NOT NULL DEFAULT 'MAD',
  impressions int,
  clicks      int,
  source      text NOT NULL CHECK (source IN ('api','manual_import')),
  utm_campaign text,
  imported_by bigint REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (platform, campaign_ref, adset_ref, ad_ref, day)
);

-- ===== Analytics =====
CREATE TABLE analytics_events (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_id    uuid NOT NULL UNIQUE,
  session_key text NOT NULL,
  type        text NOT NULL CHECK (type IN ('session_start','product_view','add_to_cart','checkout_start','purchase','qr_scan','search','flash_view','quiz_complete')),
  product_id  bigint,
  sku_id      bigint,
  order_id    bigint,
  utm         jsonb NOT NULL DEFAULT '{}'::jsonb,
  attribution_code text,
  ab_variant  text,
  consent_marketing boolean NOT NULL DEFAULT false,
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX analytics_type_at ON analytics_events(type, at);
CREATE TABLE web_vitals (
  id     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  path   text NOT NULL,
  metric text NOT NULL CHECK (metric IN ('LCP','INP','CLS','TTFB','FCP')),
  value  numeric NOT NULL,
  device text,
  at     timestamptz NOT NULL DEFAULT now()
);

-- ===== CMS =====
CREATE TABLE pages (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug        text NOT NULL UNIQUE,     -- 'home', 'authenticity', 'delivery', 'returns', 'privacy', 'terms', 'about', 'contact'
  kind        text NOT NULL CHECK (kind IN ('home','static','landing')),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE content_revisions (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  entity      text NOT NULL CHECK (entity IN ('page','article')),
  entity_id   bigint NOT NULL,
  version     int NOT NULL,
  status      text NOT NULL CHECK (status IN ('draft','scheduled','published','archived')),
  data        jsonb NOT NULL,
  publish_at  timestamptz,
  created_by  bigint REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  published_by bigint REFERENCES users(id),
  published_at timestamptz,
  UNIQUE (entity, entity_id, version)
);
CREATE UNIQUE INDEX content_one_published ON content_revisions(entity, entity_id) WHERE status = 'published';
CREATE TABLE articles (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug        text NOT NULL UNIQUE,
  category    text,
  tags        text[] NOT NULL DEFAULT '{}',
  author_user_id bigint REFERENCES users(id),
  related_product_ids bigint[] NOT NULL DEFAULT '{}',
  status      text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','review','scheduled','published','archived')),
  published_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE stories (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title_ar    text NOT NULL,
  title_fr    text,
  kind        text NOT NULL DEFAULT 'image' CHECK (kind IN ('image','video','poll')),
  media_id    bigint REFERENCES media(id),
  cta_product_id bigint REFERENCES products(id),
  cta_url     text,
  poll        jsonb,
  starts_at   timestamptz,
  ends_at     timestamptz,
  sort        int NOT NULL DEFAULT 0,
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE redirects (
  from_path   text PRIMARY KEY,
  to_path     text NOT NULL,
  code        int NOT NULL DEFAULT 301,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE print_templates (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind        text NOT NULL CHECK (kind IN ('thank_you','loyalty_card','referral_card','authenticity','box','label','receipt')),
  name        text NOT NULL,
  size        text NOT NULL,
  version     int NOT NULL DEFAULT 1,
  status      text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','archived')),
  data        jsonb NOT NULL,
  supplier_file_media_id bigint REFERENCES media(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- ===== AI =====
CREATE TABLE ai_conversations (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     bigint REFERENCES users(id),
  customer_session text,
  surface     text NOT NULL CHECK (surface IN ('owner','marketing','operations','storefront')),
  title       text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE ai_messages (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  conversation_id bigint NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  role        text NOT NULL CHECK (role IN ('user','assistant','tool')),
  content     jsonb NOT NULL,
  provider    text,
  model       text,
  input_tokens int,
  output_tokens int,
  rating      smallint,
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE ai_actions (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  conversation_id bigint REFERENCES ai_conversations(id),
  user_id     bigint REFERENCES users(id),
  action      text NOT NULL,    -- create_task / draft_flash / draft_post / draft_promotion / suggest_po ...
  payload     jsonb NOT NULL,
  rationale   text,
  status      text NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed','approved','rejected','executed','failed')),
  decided_by  bigint REFERENCES users(id),
  decided_at  timestamptz,
  result      jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE ai_usage (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  day         date NOT NULL,
  provider    text NOT NULL,
  model       text NOT NULL,
  input_tokens bigint NOT NULL DEFAULT 0,
  output_tokens bigint NOT NULL DEFAULT 0,
  UNIQUE (day, provider, model)
);
