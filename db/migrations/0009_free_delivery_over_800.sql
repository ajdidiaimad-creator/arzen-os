-- Owner (2026-12-21): delivery is free for orders over 800 MAD. Applies to every zone that has no threshold yet,
-- and to zones created later (column default). Per-zone values stay editable in the back-office (Shipping).
ALTER TABLE delivery_zones ALTER COLUMN free_threshold_minor SET DEFAULT 80000;
UPDATE delivery_zones SET free_threshold_minor = 80000 WHERE free_threshold_minor IS NULL;
