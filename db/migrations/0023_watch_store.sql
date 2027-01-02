-- The watch store: product types for watches, what the shop writes about each watch, and none of the perfume shop's houses.
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_type_check;
UPDATE products SET product_type = 'watch' WHERE product_type IN ('perfume', 'oil', 'musk');
ALTER TABLE products ALTER COLUMN product_type SET DEFAULT 'watch';
ALTER TABLE products ADD CONSTRAINT products_type_check CHECK (product_type IN ('watch', 'strap', 'accessory', 'coffret'));
-- movement, case size, strap… (src/lib/specs.ts); a missing key is simply not shown
ALTER TABLE products ADD COLUMN IF NOT EXISTS specs jsonb NOT NULL DEFAULT '{}'::jsonb;

-- the founding perfume houses and their collections, unless this database already sells something from them
DELETE FROM collections c USING brands b WHERE b.id = c.brand_id AND b.slug IN ('ibraq', 'assaf', 'laverne', 'reef', 'qissa', 'dukhni', 'osma', 'alizz')
  AND NOT EXISTS (SELECT 1 FROM products p WHERE p.brand_id = b.id);
DELETE FROM brands b WHERE b.slug IN ('ibraq', 'assaf', 'laverne', 'reef', 'qissa', 'dukhni', 'osma', 'alizz')
  AND NOT EXISTS (SELECT 1 FROM products p WHERE p.brand_id = b.id);

-- the perfume shop's own Instagram and TikTok; this shop adds its accounts in the back office
DELETE FROM social_accounts a WHERE a.handle IN ('arzen.offers', 'arzn.arzn') AND NOT EXISTS (SELECT 1 FROM posts p WHERE p.social_account_id = a.id);
