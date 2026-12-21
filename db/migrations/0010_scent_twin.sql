-- Scent twin (ADR-029): global reference perfumes entered by the owner with the house's official notes and a source link,
-- optional owner-picked matches, and a log of what customers searched for (to know which references to add next).
CREATE TABLE scent_references (
  id bigserial PRIMARY KEY,
  name text NOT NULL,
  house text NOT NULL,
  aliases text[] NOT NULL DEFAULT '{}',
  gender text CHECK (gender IN ('men','women','unisex')),
  notes jsonb NOT NULL DEFAULT '{}',
  source_url text NOT NULL,
  search_doc text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  is_test_fixture boolean NOT NULL DEFAULT false,
  created_by bigint REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (house, name)
);
CREATE TABLE scent_twin_picks (
  reference_id bigint NOT NULL REFERENCES scent_references(id) ON DELETE CASCADE,
  product_id bigint NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sort int NOT NULL DEFAULT 0,
  PRIMARY KEY (reference_id, product_id)
);
CREATE TABLE scent_twin_searches (
  q_norm text PRIMARY KEY,
  q_display text NOT NULL,
  hits int NOT NULL DEFAULT 1,
  reference_id bigint REFERENCES scent_references(id) ON DELETE SET NULL,
  last_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX scent_twin_searches_unmatched ON scent_twin_searches (hits DESC) WHERE reference_id IS NULL;
