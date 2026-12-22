-- Owner's stock (2026-12-22): two houses from the owner's list, kept unpublished after the owner chose to keep the earlier catalogue (ADR-057).
INSERT INTO brands (slug, name_ar, name_fr, name_latin, synonyms, sort, published) VALUES
 ('osma','أوسما','Osma','OSMA', ARRAY['اوسما','أوسما للعطور','osma','ossma'], 7, false),
 ('alizz','العز للعود','Al Ezz Oud','AL EZZ', ARRAY['العز','العز للعود','alezz','al ezz','alizz','alezz oud'], 8, false)
ON CONFLICT (slug) DO NOTHING;
