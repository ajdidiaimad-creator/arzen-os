-- Bags are sold beside the watches. Their details (kind, material, size) live in products.specs, like those of a watch (src/lib/specs.ts).
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_type_check;
ALTER TABLE products ADD CONSTRAINT products_type_check CHECK (product_type IN ('watch', 'bag', 'strap', 'accessory', 'coffret'));
