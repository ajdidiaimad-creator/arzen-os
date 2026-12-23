-- English joins Arabic and French on the store (ADR-059): customers may keep English as their language
ALTER TABLE customers DROP CONSTRAINT IF EXISTS customers_lang_check;
ALTER TABLE customers ADD CONSTRAINT customers_lang_check CHECK (lang IN ('ar','fr','en'));
