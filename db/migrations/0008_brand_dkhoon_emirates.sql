-- Owner (2026-12-21): the sixth founding brand is the Emirati house Dkhoon Emirates (دخون الإماراتية, dkhoonemirates.com).
-- The slug stays 'dukhni' so existing links keep working; names and search synonyms change.
UPDATE brands SET name_ar = 'دخون الإماراتية', name_fr = 'Dkhoon Emirates', name_latin = 'DKHOON EMIRATES',
  synonyms = ARRAY['دخون','دخون الاماراتية','دخون الإماراتية','dkhoon','dokhoon','dukhoon','dkhoon emirates','dokhoon al emaratiya','دخوني','dukhni']
WHERE slug = 'dukhni';
