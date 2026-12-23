-- Product type (ADR-074): the owner sells perfumes, oils, musks and gift sets (coffrets); visitors filter by it
ALTER TABLE products ADD COLUMN IF NOT EXISTS product_type text NOT NULL DEFAULT 'perfume';
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_type_check;
ALTER TABLE products ADD CONSTRAINT products_type_check CHECK (product_type IN ('perfume','oil','musk','coffret'));
CREATE INDEX IF NOT EXISTS products_type_idx ON products (product_type);
