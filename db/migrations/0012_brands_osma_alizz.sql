-- Owner's stock (2026-12-22, ADR-057): two more houses the shop carries. Logos are added from the back office when the owner supplies them.
INSERT INTO brands (slug, name_ar, name_fr, name_latin, synonyms, sort, published) VALUES
 ('osma','أوسما','Osma','OSMA', ARRAY['اوسما','أوسما للعطور','osma','ossma'], 7, true),
 ('alizz','العز للعود','Al Ezz Oud','AL EZZ', ARRAY['العز','العز للعود','alezz','al ezz','alizz','alezz oud'], 8, true)
ON CONFLICT (slug) DO NOTHING;
