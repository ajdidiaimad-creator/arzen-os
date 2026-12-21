ALTER TABLE delivery_zones ALTER COLUMN free_threshold_minor DROP DEFAULT;
UPDATE delivery_zones SET free_threshold_minor = NULL WHERE free_threshold_minor = 80000;
