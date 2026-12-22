-- down for 0012: remove the two brands only if nothing references them
DELETE FROM brands b WHERE b.slug IN ('osma','alizz') AND NOT EXISTS (SELECT 1 FROM products p WHERE p.brand_id = b.id);
