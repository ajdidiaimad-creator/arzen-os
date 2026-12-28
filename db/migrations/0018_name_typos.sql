-- Spelling of three words in the catalogue, seen on the store (ADR-137). Exact text only: a name the owner has already corrected is left alone, and links do not change.
UPDATE products SET name_ar = replace(name_ar, 'تشايسنيج', 'تشايسينج'), search_doc = replace(search_doc, 'تشايسنيج', 'تشايسينج'), updated_at = now() WHERE name_ar LIKE '%تشايسنيج%';
UPDATE products SET name_ar = replace(name_ar, 'إيماريلد', 'إيميرالد'), search_doc = replace(search_doc, 'إيماريلد', 'إيميرالد'), updated_at = now() WHERE name_ar LIKE '%إيماريلد%';
UPDATE products SET description_ar = replace(description_ar, 'المصصمان', 'المصممان'), updated_at = now() WHERE description_ar LIKE '%المصصمان%';
