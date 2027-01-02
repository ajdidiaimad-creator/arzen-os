-- The deleted houses are not brought back: they belong to the perfume shop.
ALTER TABLE products DROP COLUMN IF EXISTS specs;
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_type_check;
UPDATE products SET product_type = 'perfume' WHERE product_type <> 'coffret';
ALTER TABLE products ALTER COLUMN product_type SET DEFAULT 'perfume';
ALTER TABLE products ADD CONSTRAINT products_type_check CHECK (product_type IN ('perfume', 'oil', 'musk', 'coffret'));
