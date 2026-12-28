-- The words of 0018 and 0019 where they were left (ADR-137): the picture descriptions read by screen readers and image search, and every other
-- Arabic text of the catalogue that can hold a perfume's name. Exact text only. Search synonyms, past orders and the history of settings are not touched.
UPDATE media SET alt_ar = replace(replace(alt_ar, 'تشايسنيج', 'تشايسينج'), 'إيماريلد', 'إيميرالد') WHERE alt_ar ~ 'تشايسنيج|إيماريلد';
UPDATE skus SET name_ar = replace(replace(name_ar, 'تشايسنيج', 'تشايسينج'), 'إيماريلد', 'إيميرالد') WHERE name_ar ~ 'تشايسنيج|إيماريلد';
UPDATE collections SET name_ar = replace(replace(name_ar, 'تشايسنيج', 'تشايسينج'), 'إيماريلد', 'إيميرالد'), description_ar = replace(replace(description_ar, 'تشايسنيج', 'تشايسينج'), 'إيماريلد', 'إيميرالد')
WHERE name_ar ~ 'تشايسنيج|إيماريلد' OR description_ar ~ 'تشايسنيج|إيماريلد';
UPDATE products SET seo = replace(replace(seo::text, 'تشايسنيج', 'تشايسينج'), 'إيماريلد', 'إيميرالد')::jsonb, updated_at = now() WHERE seo::text ~ 'تشايسنيج|إيماريلد';
UPDATE products SET faq = replace(replace(faq::text, 'تشايسنيج', 'تشايسينج'), 'إيماريلد', 'إيميرالد')::jsonb, updated_at = now() WHERE faq::text ~ 'تشايسنيج|إيماريلد';
