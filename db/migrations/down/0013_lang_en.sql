-- down for 0013
UPDATE customers SET lang = 'fr' WHERE lang = 'en';
ALTER TABLE customers DROP CONSTRAINT IF EXISTS customers_lang_check;
ALTER TABLE customers ADD CONSTRAINT customers_lang_check CHECK (lang IN ('ar','fr'));
