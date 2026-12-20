-- ARZEN OS — 0001 core: branches, RBAC, sessions, audit, config, outbox, idempotency
-- All timestamps stored as timestamptz (UTC). Money = bigint minor units (centimes MAD) + currency.

CREATE TABLE branches (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code          text NOT NULL UNIQUE,
  name_ar       text NOT NULL,
  name_fr       text NOT NULL,
  kind          text NOT NULL CHECK (kind IN ('store','warehouse','online')),
  city          text,
  address       text,
  phone         text,
  hours         jsonb NOT NULL DEFAULT '{}'::jsonb,
  payment_methods jsonb NOT NULL DEFAULT '["cash"]'::jsonb,
  printer       jsonb NOT NULL DEFAULT '{}'::jsonb,
  manager_user_id bigint,
  active        boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE stock_locations (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  branch_id   bigint NOT NULL REFERENCES branches(id),
  code        text NOT NULL,
  name        text NOT NULL,
  -- sellable stock counts toward "available"; all others never do.
  kind        text NOT NULL CHECK (kind IN ('sellable','quarantine','damaged','tester','sample','packaging','transit','partner_custody','liquid','prize')),
  shelf       text,
  partner_id  bigint,
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (branch_id, code)
);

CREATE TABLE registers (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  branch_id  bigint NOT NULL REFERENCES branches(id),
  name       text NOT NULL,
  active     boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email          text NOT NULL UNIQUE,
  phone          text,
  name           text NOT NULL,
  password_hash  text NOT NULL,
  status         text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  mfa_secret_enc text,
  mfa_enabled    boolean NOT NULL DEFAULT false,
  default_branch_id bigint REFERENCES branches(id),
  partner_id     bigint,
  pos_pin_hash   text,
  manual_discount_limit_bps int NOT NULL DEFAULT 0,
  failed_logins  int NOT NULL DEFAULT 0,
  locked_until   timestamptz,
  last_login_at  timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE branches ADD CONSTRAINT branches_manager_fk FOREIGN KEY (manager_user_id) REFERENCES users(id);

CREATE TABLE roles (
  id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code  text NOT NULL UNIQUE,
  name_ar text NOT NULL,
  name_fr text NOT NULL,
  system boolean NOT NULL DEFAULT true
);
CREATE TABLE permissions (
  code  text PRIMARY KEY,
  description text NOT NULL
);
CREATE TABLE role_permissions (
  role_id bigint NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_code text NOT NULL REFERENCES permissions(code) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_code)
);
-- branch_id NULL = all branches (company scope)
CREATE TABLE user_roles (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id   bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id   bigint NOT NULL REFERENCES roles(id),
  branch_id bigint REFERENCES branches(id),
  UNIQUE NULLS NOT DISTINCT (user_id, role_id, branch_id)
);

CREATE TABLE sessions (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  token_hash   text NOT NULL UNIQUE,
  user_id      bigint REFERENCES users(id) ON DELETE CASCADE,
  customer_id  bigint,
  kind         text NOT NULL CHECK (kind IN ('staff','customer')),
  mfa_passed   boolean NOT NULL DEFAULT false,
  csrf_token   text NOT NULL,
  ip           text,
  user_agent   text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL,
  revoked_at   timestamptz
);
CREATE INDEX sessions_user_idx ON sessions(user_id);

-- Append-only audit trail (protected by trigger below)
CREATE TABLE audit_logs (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at          timestamptz NOT NULL DEFAULT now(),
  actor_user_id bigint,
  actor_kind  text NOT NULL DEFAULT 'staff',
  action      text NOT NULL,
  entity      text NOT NULL,
  entity_id   text,
  branch_id   bigint,
  before      jsonb,
  after       jsonb,
  reason      text,
  ip          text
);
CREATE INDEX audit_entity_idx ON audit_logs(entity, entity_id);
CREATE INDEX audit_at_idx ON audit_logs(at DESC);

CREATE OR REPLACE FUNCTION forbid_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'table % is append-only (% blocked)', TG_TABLE_NAME, TG_OP USING ERRCODE = 'P0001';
END $$;
CREATE TRIGGER audit_logs_immutable BEFORE UPDATE OR DELETE ON audit_logs FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- Versioned configuration (theme, promotions defaults, loyalty policy, shipping, AI, messaging, flags...)
CREATE TABLE config_versions (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  key         text NOT NULL,
  version     int NOT NULL,
  status      text NOT NULL CHECK (status IN ('draft','published','archived')),
  data        jsonb NOT NULL,
  reason      text,
  created_by  bigint REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  published_by bigint REFERENCES users(id),
  published_at timestamptz,
  UNIQUE (key, version)
);
CREATE UNIQUE INDEX config_one_published ON config_versions(key) WHERE status = 'published';

-- External provider connections. Secrets encrypted at rest (AES-256-GCM with APP_ENCRYPTION_KEY); never returned to clients.
CREATE TABLE integration_connections (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  provider    text NOT NULL UNIQUE,
  category    text NOT NULL CHECK (category IN ('payment','shipping','email','whatsapp','sms','social','ads','ai','analytics')),
  status      text NOT NULL DEFAULT 'not_connected' CHECK (status IN ('not_connected','connected','error','expired','disabled')),
  secret_enc  text,
  public_meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_ok_at  timestamptz,
  last_error  text,
  last_error_at timestamptz,
  rotated_at  timestamptz,
  updated_by  bigint REFERENCES users(id),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- Transactional outbox for domain events
CREATE TABLE event_outbox (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_id      uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  event_type    text NOT NULL,
  aggregate     text NOT NULL,
  aggregate_id  text NOT NULL,
  payload       jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at    timestamptz NOT NULL DEFAULT now(),
  processed_at  timestamptz,
  attempts      int NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_error    text,
  dead          boolean NOT NULL DEFAULT false
);
CREATE INDEX outbox_pending_idx ON event_outbox(next_attempt_at) WHERE processed_at IS NULL AND dead = false;

CREATE TABLE processed_events (
  consumer     text NOT NULL,
  event_key    text NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (consumer, event_key)
);

CREATE TABLE idempotency_keys (
  scope      text NOT NULL,
  key        text NOT NULL,
  response   jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (scope, key)
);

CREATE TABLE rate_limits (
  bucket       text NOT NULL,
  window_start timestamptz NOT NULL,
  count        int NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket, window_start)
);

CREATE TABLE media (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  storage_key text NOT NULL UNIQUE,
  filename    text NOT NULL,
  mime        text NOT NULL CHECK (mime IN ('image/jpeg','image/png','image/webp','image/avif','video/mp4','application/pdf')),
  bytes       int NOT NULL,
  width       int,
  height      int,
  alt_ar      text,
  alt_fr      text,
  license_note text,
  is_private  boolean NOT NULL DEFAULT false,
  is_test_fixture boolean NOT NULL DEFAULT false,
  uploaded_by bigint REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- System flag: set once the owner completes the setup wizard
CREATE TABLE system_state (
  id             int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  setup_completed_at timestamptz,
  environment    text NOT NULL DEFAULT 'development' CHECK (environment IN ('development','test','staging','production')),
  contains_test_data boolean NOT NULL DEFAULT false
);
INSERT INTO system_state (id) VALUES (1);
