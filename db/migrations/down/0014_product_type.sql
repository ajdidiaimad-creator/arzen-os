-- down for 0014
DROP INDEX IF EXISTS products_type_idx;
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_type_check;
ALTER TABLE products DROP COLUMN IF EXISTS product_type;
