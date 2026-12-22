-- Creates a least-privilege role for the Nexora application runtime.
--
-- Run this once as the database owner (the role in MIGRATION_DATABASE_URL), for example:
--   psql "$MIGRATION_DATABASE_URL" -v app_password="'<strong random password>'" -f scripts/create-app-role.sql
--
-- Then build a connection string for nexora_app (same host and database, keep
-- sslmode=verify-full), set it as DATABASE_URL in Netlify, and keep the owner
-- role only in MIGRATION_DATABASE_URL for schema changes.
--
-- On Neon, create this role with SQL as below. Roles created in the Neon console
-- are given CREATEDB, CREATEROLE and BYPASSRLS, which the preflight check flags.

CREATE ROLE nexora_app WITH LOGIN PASSWORD :app_password
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION;

DO $$ BEGIN
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO nexora_app', current_database());
END $$;
GRANT USAGE ON SCHEMA public TO nexora_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO nexora_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO nexora_app;

-- Tables and sequences the owner creates in later migrations.
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO nexora_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO nexora_app;
