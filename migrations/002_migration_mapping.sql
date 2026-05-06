CREATE TABLE IF NOT EXISTS public.migration_mapping (
  id           SERIAL PRIMARY KEY,
  cloud_id     TEXT NOT NULL REFERENCES public.tenants(cloud_id),
  entity_type  TEXT NOT NULL,
  legacy_id    TEXT NOT NULL,
  new_id       INTEGER NOT NULL,
  migrated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (cloud_id, entity_type, legacy_id)
);

CREATE INDEX IF NOT EXISTS idx_migration_mapping_cloud ON public.migration_mapping(cloud_id, entity_type);
