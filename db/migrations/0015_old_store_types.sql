-- The perfumes moved from the previous store (ADR-114) all arrived as «perfume». Gift sets and oils are recognised from their own
-- names, as product-types.ts did for the first catalogue (ADR-074). Only products still on the default type; the owner can change any in the admin.
UPDATE products SET product_type = 'coffret', updated_at = now()
WHERE product_type = 'perfume' AND NOT is_test_fixture
  AND (name_ar ~ '^(مجموعة|توزيعات|مختارات)' OR name_latin ~* '\y(set|collection|box|minis)\y' OR name_latin ~* '\y[0-9]+ in 1\y' OR slug ~ '-gift-set$');
UPDATE products SET product_type = 'oil', updated_at = now()
WHERE product_type = 'perfume' AND NOT is_test_fixture
  AND (name_latin ~* '\y(perfume oil|oils)\y' OR name_ar ~ '^(دهن|زيوت) ');
