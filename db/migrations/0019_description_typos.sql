-- 0018 corrected these two words in the names only; the same words in the descriptions (ADR-137). Exact text only.
UPDATE products SET description_ar = replace(replace(description_ar, 'تشايسنيج', 'تشايسينج'), 'إيماريلد', 'إيميرالد'), updated_at = now()
WHERE description_ar LIKE '%تشايسنيج%' OR description_ar LIKE '%إيماريلد%';
