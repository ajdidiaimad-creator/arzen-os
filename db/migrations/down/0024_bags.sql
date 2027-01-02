-- A bag has no type of its own any more: it stays in the catalogue as an accessory, with its details.
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_type_check;
UPDATE products SET product_type = 'accessory' WHERE product_type = 'bag';
ALTER TABLE products ADD CONSTRAINT products_type_check CHECK (product_type IN ('watch', 'strap', 'accessory', 'coffret'));
