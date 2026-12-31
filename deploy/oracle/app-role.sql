-- The site's own database account (ADR-145): it reads and writes rows and nothing else. It cannot create, change or drop a
-- table, nor switch off the triggers that protect the audit trail, the journal and the stock movements.
-- Run by setup.sh as the postgres superuser, inside the store's database, after every migration. Safe to repeat.
-- Needs the role arzen_app; the tables belong to the role arzen.
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
DO $$ BEGIN
  EXECUTE format('REVOKE ALL ON DATABASE %I FROM PUBLIC', current_database());
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO arzen_app', current_database());
END $$;
GRANT USAGE ON SCHEMA public TO arzen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO arzen_app;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO arzen_app;
ALTER DEFAULT PRIVILEGES FOR ROLE arzen IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO arzen_app;
ALTER DEFAULT PRIVILEGES FOR ROLE arzen IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO arzen_app;
REVOKE INSERT, UPDATE, DELETE ON schema_migrations FROM arzen_app;
