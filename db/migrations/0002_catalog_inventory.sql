-- ARZEN OS — 0002 catalog, inventory ledger, purchasing & landed cost, decant lab

CREATE TABLE brands (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug       text NOT NULL UNIQUE,
  name_ar    text NOT NULL,
  name_fr    text NOT NULL,
  name_latin text NOT NULL,
  synonyms   text[] NOT NULL DEFAULT '{}',
  description_ar text,
  description_fr text,
  logo_media_id bigint REFERENCES media(id),
  sort       int NOT NULL DEFAULT 0,
  published  boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE collections (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  brand_id   bigint NOT NULL REFERENCES brands(id),
  slug       text NOT NULL,
  name_ar    text NOT NULL,
  name_fr    text NOT NULL,
  description_ar text,
  description_fr text,
  hero_media_id bigint REFERENCES media(id),
  sort       int NOT NULL DEFAULT 0,
  published  boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (brand_id, slug)
);

CREATE TABLE products (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  brand_id    bigint NOT NULL REFERENCES brands(id),
  collection_id bigint REFERENCES collections(id),
  slug        text NOT NULL UNIQUE,
  name_ar     text NOT NULL,
  name_fr     text NOT NULL,
  name_latin  text NOT NULL,
  synonyms    text[] NOT NULL DEFAULT '{}',
  description_ar text,
  description_fr text,
  gender      text CHECK (gender IN ('men','women','unisex')),  -- only from official description
  families    text[] NOT NULL DEFAULT '{}',
  moods       text[] NOT NULL DEFAULT '{}',   -- fresh / prestige / seduction / gift / daily / occasion (taste paths)
  occasions   text[] NOT NULL DEFAULT '{}',
  seasons     text[] NOT NULL DEFAULT '{}',
  intensity   smallint CHECK (intensity BETWEEN 1 AND 5),
  concentration text,
  -- notes: {"top":[{"ar":"..","fr":"..","media_id":null}],"heart":[],"base":[],"source":"official|supplier|arzen_opinion","source_note":".."}
  notes       jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- longevity/sillage: {"text_ar":"..","kind":"official|opinion","context":".."}
  performance jsonb NOT NULL DEFAULT '{}'::jsonb,
  faq         jsonb NOT NULL DEFAULT '[]'::jsonb,
  theme       jsonb NOT NULL DEFAULT '{}'::jsonb,   -- {"accent":"#1E7FA8"} color pulled from product
  seo         jsonb NOT NULL DEFAULT '{}'::jsonb,   -- {"title_ar","desc_ar","title_fr","desc_fr"}
  origin      text,
  private_docs jsonb NOT NULL DEFAULT '[]'::jsonb,  -- media ids, never exposed publicly
  status      text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','review','published','archived')),
  published_at timestamptz,
  is_test_fixture boolean NOT NULL DEFAULT false,
  search_doc  text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE INDEX products_search_trgm ON products USING gin (search_doc gin_trgm_ops);

CREATE TABLE product_media (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id bigint NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  media_id   bigint NOT NULL REFERENCES media(id),
  kind       text NOT NULL DEFAULT 'bottle' CHECK (kind IN ('bottle','box','closeup','lifestyle','video','note')),
  sort       int NOT NULL DEFAULT 0
);

CREATE TABLE skus (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id  bigint REFERENCES products(id),
  code        text NOT NULL UNIQUE,
  barcode     text UNIQUE,
  kind        text NOT NULL CHECK (kind IN ('full','decant','official_sample','mini','discovery_box','bundle','gift_card','packaging','tester')),
  name_ar     text,          -- for packaging / boxes without product
  name_fr     text,
  size_ml     numeric(10,3),
  unit        text NOT NULL DEFAULT 'unit',
  price_minor bigint CHECK (price_minor >= 0),          -- current retail price (NULL = not sellable yet)
  compare_at_minor bigint CHECK (compare_at_minor >= 0), -- real previous price only
  cost_minor  bigint NOT NULL DEFAULT 0 CHECK (cost_minor >= 0), -- weighted average landed cost (protected)
  currency    text NOT NULL DEFAULT 'MAD',
  weight_g    int,
  dims_mm     jsonb,
  min_margin_bps int,
  low_stock_threshold int NOT NULL DEFAULT 2,
  channel_web boolean NOT NULL DEFAULT true,
  channel_pos boolean NOT NULL DEFAULT true,
  channel_b2b boolean NOT NULL DEFAULT false,
  hidden_branch_ids bigint[] NOT NULL DEFAULT '{}',
  parent_sku_id bigint REFERENCES skus(id),   -- decant/sample -> full bottle SKU
  track_inventory boolean NOT NULL DEFAULT true,
  status      text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','archived')),
  is_test_fixture boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX skus_product_idx ON skus(product_id);

CREATE TABLE price_history (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sku_id      bigint NOT NULL REFERENCES skus(id),
  price_minor bigint,
  compare_at_minor bigint,
  changed_by  bigint REFERENCES users(id),
  reason      text,
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER price_history_immutable BEFORE UPDATE OR DELETE ON price_history FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

CREATE TABLE bundle_components (
  bundle_sku_id    bigint NOT NULL REFERENCES skus(id),
  component_sku_id bigint NOT NULL REFERENCES skus(id),
  qty              int NOT NULL CHECK (qty > 0),
  PRIMARY KEY (bundle_sku_id, component_sku_id)
);

-- ===== Purchasing / suppliers =====
CREATE TABLE suppliers (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name      text NOT NULL,
  country   text NOT NULL,
  currency  text NOT NULL,
  contact   jsonb NOT NULL DEFAULT '{}'::jsonb,
  payment_terms text,
  delivery_terms text,
  notes     text,
  active    boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE supplier_prices (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  supplier_id bigint NOT NULL REFERENCES suppliers(id),
  sku_id      bigint NOT NULL REFERENCES skus(id),
  price_minor bigint NOT NULL,
  currency    text NOT NULL,
  valid_from  date NOT NULL DEFAULT current_date,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE supplier_documents (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  supplier_id bigint NOT NULL REFERENCES suppliers(id),
  purchase_order_id bigint,
  media_id    bigint NOT NULL REFERENCES media(id),
  kind        text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE purchase_orders (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  number      text NOT NULL UNIQUE,
  supplier_id bigint NOT NULL REFERENCES suppliers(id),
  status      text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','sent','partially_paid','in_transit','partially_received','received','closed','cancelled')),
  currency    text NOT NULL,
  fx_rate_to_mad numeric(18,8) NOT NULL CHECK (fx_rate_to_mad > 0),  -- rate used, frozen
  fx_date     date NOT NULL,
  fx_source   text NOT NULL,
  destination_branch_id bigint NOT NULL REFERENCES branches(id),
  notes       text,
  created_by  bigint REFERENCES users(id),
  approved_by bigint REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE purchase_order_lines (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  po_id         bigint NOT NULL REFERENCES purchase_orders(id),
  sku_id        bigint NOT NULL REFERENCES skus(id),
  qty_ordered   int NOT NULL CHECK (qty_ordered > 0),
  qty_received  int NOT NULL DEFAULT 0 CHECK (qty_received >= 0),
  qty_damaged   int NOT NULL DEFAULT 0 CHECK (qty_damaged >= 0),
  unit_price_minor bigint NOT NULL CHECK (unit_price_minor >= 0), -- in PO currency
  weight_g_gross int NOT NULL DEFAULT 0,
  weight_g_net   int NOT NULL DEFAULT 0,
  CHECK (qty_received + qty_damaged <= qty_ordered)
);
CREATE TABLE inbound_shipments (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  po_id       bigint NOT NULL REFERENCES purchase_orders(id),
  carrier     text,
  tracking    text,
  method      text,
  status      text NOT NULL DEFAULT 'in_transit' CHECK (status IN ('in_transit','arrived','received','cancelled')),
  weight_g    int,
  created_at  timestamptz NOT NULL DEFAULT now()
);
-- Every cost line of an import (freight, customs, insurance...) in its own currency, converted with stored rate
CREATE TABLE landed_cost_items (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  po_id       bigint NOT NULL REFERENCES purchase_orders(id),
  shipment_id bigint REFERENCES inbound_shipments(id),
  type        text NOT NULL CHECK (type IN ('freight','customs','insurance','clearance','local_transport','bank_fee','other')),
  description text,
  amount_minor bigint NOT NULL CHECK (amount_minor >= 0),
  currency    text NOT NULL,
  fx_rate_to_mad numeric(18,8) NOT NULL,
  fx_date     date NOT NULL,
  fx_source   text NOT NULL,
  amount_mad_minor bigint NOT NULL,
  basis       text NOT NULL CHECK (basis IN ('weight','qty','value','direct')),
  direct_line_id bigint REFERENCES purchase_order_lines(id),
  is_adjustment boolean NOT NULL DEFAULT false,
  allocated   boolean NOT NULL DEFAULT false,
  created_by  bigint REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE landed_cost_allocations (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  cost_item_id  bigint NOT NULL REFERENCES landed_cost_items(id),
  po_line_id    bigint NOT NULL REFERENCES purchase_order_lines(id),
  amount_mad_minor bigint NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cost_item_id, po_line_id)
);
CREATE TRIGGER lca_immutable BEFORE UPDATE OR DELETE ON landed_cost_allocations FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

CREATE TABLE supplier_payments (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  supplier_id bigint NOT NULL REFERENCES suppliers(id),
  po_id       bigint REFERENCES purchase_orders(id),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency    text NOT NULL,
  fx_rate_to_mad numeric(18,8) NOT NULL,
  amount_mad_minor bigint NOT NULL,
  reference   text,
  paid_at     date NOT NULL,
  created_by  bigint REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- ===== Inventory =====
CREATE TABLE inventory_lots (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sku_id      bigint NOT NULL REFERENCES skus(id),
  lot_code    text NOT NULL,
  unit_cost_minor bigint NOT NULL DEFAULT 0,   -- landed cost per unit (MAD); updated only via documented adjustment
  po_line_id  bigint REFERENCES purchase_order_lines(id),
  decant_batch_id bigint,
  expires_at  date,
  received_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (sku_id, lot_code)
);

-- Derived balance per sku/location/lot, ONLY written by the inventory service in the same transaction as a movement.
CREATE TABLE stock_balances (
  sku_id      bigint NOT NULL REFERENCES skus(id),
  location_id bigint NOT NULL REFERENCES stock_locations(id),
  lot_id      bigint NOT NULL REFERENCES inventory_lots(id),
  qty         numeric(14,3) NOT NULL DEFAULT 0 CHECK (qty >= 0),
  PRIMARY KEY (sku_id, location_id, lot_id)
);

CREATE TABLE stock_movements (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at          timestamptz NOT NULL DEFAULT now(),
  type        text NOT NULL CHECK (type IN ('receipt','reserve','release','sale','return','transfer_out','transfer_in','adjustment','transform_out','transform_in','allocation','consume','waste','gift','prize','custody_out','custody_in')),
  sku_id      bigint NOT NULL REFERENCES skus(id),
  lot_id      bigint REFERENCES inventory_lots(id),
  from_location_id bigint REFERENCES stock_locations(id),
  to_location_id   bigint REFERENCES stock_locations(id),
  qty         numeric(14,3) NOT NULL CHECK (qty > 0),
  unit        text NOT NULL DEFAULT 'unit',
  unit_cost_minor bigint NOT NULL DEFAULT 0,
  ref_type    text NOT NULL,
  ref_id      text NOT NULL,
  user_id     bigint REFERENCES users(id),
  branch_id   bigint REFERENCES branches(id),
  reason      text,
  idempotency_key text UNIQUE,
  test_run    text
);
CREATE INDEX stock_mov_sku_idx ON stock_movements(sku_id, at);
CREATE INDEX stock_mov_ref_idx ON stock_movements(ref_type, ref_id);
CREATE TRIGGER stock_movements_immutable BEFORE UPDATE OR DELETE ON stock_movements FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- Reservations hold sellable stock (branch level) with TTL. Available = sellable on hand - active reservations.
CREATE TABLE reservations (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sku_id      bigint NOT NULL REFERENCES skus(id),
  branch_id   bigint NOT NULL REFERENCES branches(id),
  qty         int NOT NULL CHECK (qty > 0),
  ref_type    text NOT NULL CHECK (ref_type IN ('order','checkout','flash','pos_hold','bundle','gift','prize','discovery','b2b_quote')),
  ref_id      text NOT NULL,
  status      text NOT NULL DEFAULT 'active' CHECK (status IN ('active','consumed','released','expired')),
  expires_at  timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  closed_at   timestamptz
);
CREATE INDEX reservations_active_idx ON reservations(sku_id, branch_id) WHERE status = 'active';
CREATE INDEX reservations_ref_idx ON reservations(ref_type, ref_id);

CREATE TABLE stock_transfers (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  number      text NOT NULL UNIQUE,
  from_branch_id bigint NOT NULL REFERENCES branches(id),
  to_branch_id   bigint NOT NULL REFERENCES branches(id),
  status      text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','received','cancelled')),
  lines       jsonb NOT NULL DEFAULT '[]'::jsonb,  -- [{sku_id, qty}]
  created_by  bigint REFERENCES users(id),
  sent_by     bigint REFERENCES users(id),
  received_by bigint REFERENCES users(id),
  sent_at     timestamptz,
  received_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (from_branch_id <> to_branch_id)
);

CREATE TABLE stock_counts (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  branch_id   bigint NOT NULL REFERENCES branches(id),
  scope       text NOT NULL DEFAULT 'full' CHECK (scope IN ('full','cycle')),
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open','submitted','approved','rejected')),
  lines       jsonb NOT NULL DEFAULT '[]'::jsonb,  -- [{sku_id, location_id, expected, counted, reason}]
  created_by  bigint REFERENCES users(id),
  approved_by bigint REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz
);

-- ===== Decant Lab =====
CREATE TABLE opened_bottles (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code          text NOT NULL UNIQUE,
  source_sku_id bigint NOT NULL REFERENCES skus(id),
  lot_id        bigint NOT NULL REFERENCES inventory_lots(id),
  branch_id     bigint NOT NULL REFERENCES branches(id),
  opened_by     bigint REFERENCES users(id),
  opened_at     timestamptz NOT NULL DEFAULT now(),
  capacity_ml   numeric(10,3) NOT NULL CHECK (capacity_ml > 0),
  measured_ml   numeric(10,3) NOT NULL CHECK (measured_ml > 0),
  remaining_ml  numeric(10,3) NOT NULL CHECK (remaining_ml >= 0),
  bottle_cost_minor bigint NOT NULL,
  purpose       text NOT NULL DEFAULT 'decant' CHECK (purpose IN ('decant','tester')),
  status        text NOT NULL DEFAULT 'open' CHECK (status IN ('open','empty','retired')),
  storage_note  text,
  expires_at    date,
  CHECK (remaining_ml <= measured_ml)
);
CREATE TABLE decant_recipes (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  decant_sku_id bigint NOT NULL UNIQUE REFERENCES skus(id),
  source_sku_id bigint NOT NULL REFERENCES skus(id),
  size_ml       numeric(10,3) NOT NULL CHECK (size_ml > 0),
  components    jsonb NOT NULL DEFAULT '[]'::jsonb,  -- [{sku_id (packaging), qty}]
  labor_minor   bigint NOT NULL DEFAULT 0,
  expected_waste_ml numeric(10,3) NOT NULL DEFAULT 0,
  active        boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE decant_batches (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code          text NOT NULL UNIQUE,
  recipe_id     bigint NOT NULL REFERENCES decant_recipes(id),
  bottle_id     bigint NOT NULL REFERENCES opened_bottles(id),
  units_produced int NOT NULL CHECK (units_produced > 0),
  ml_used       numeric(10,3) NOT NULL,
  ml_waste      numeric(10,3) NOT NULL DEFAULT 0,
  liquid_cost_minor bigint NOT NULL,
  packaging_cost_minor bigint NOT NULL,
  labor_cost_minor bigint NOT NULL,
  unit_cost_minor bigint NOT NULL,
  output_lot_id bigint REFERENCES inventory_lots(id),
  qc_status     text NOT NULL DEFAULT 'passed' CHECK (qc_status IN ('pending','passed','failed')),
  worker_user_id bigint REFERENCES users(id),
  produced_at   timestamptz NOT NULL DEFAULT now(),
  notes         text
);
ALTER TABLE inventory_lots ADD CONSTRAINT lots_decant_fk FOREIGN KEY (decant_batch_id) REFERENCES decant_batches(id);
CREATE TABLE bottle_liquid_events (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  bottle_id   bigint NOT NULL REFERENCES opened_bottles(id),
  type        text NOT NULL CHECK (type IN ('open','produce','waste','tester_use','adjust','retire')),
  ml          numeric(10,3) NOT NULL,
  batch_id    bigint REFERENCES decant_batches(id),
  user_id     bigint REFERENCES users(id),
  reason      text,
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER ble_immutable BEFORE UPDATE OR DELETE ON bottle_liquid_events FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

CREATE VIEW packaging_movements AS
  SELECT m.* FROM stock_movements m JOIN skus s ON s.id = m.sku_id WHERE s.kind = 'packaging';
