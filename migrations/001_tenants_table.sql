CREATE TABLE IF NOT EXISTS public.tenants (
  cloud_id        TEXT PRIMARY KEY,
  schema_name     TEXT NOT NULL UNIQUE,
  schema_version  INTEGER NOT NULL DEFAULT 1,
  installed_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  is_active       BOOLEAN NOT NULL DEFAULT true
);
