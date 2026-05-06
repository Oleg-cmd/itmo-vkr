import type { PoolClient } from 'pg';
import type { PlatformServices } from '@/platform/types';
import type {
  MigrationPlan,
  MigrationResult,
  MigrationStatus,
  MigrationError,
  EntityMapping,
  FieldMapping,
} from './migration.types';
import { getLegacyPool } from './legacy/legacy-pool';
import {
  readEntities,
  readEntityFields,
  readEntityRows,
  readRowData,
  readRelations,
  countEntityRows,
  countRelations,
} from './legacy/legacy-reader';
import { classifyEntities, buildEntityLookup } from './transformers/entity-mapper';
import { buildFieldMappings, buildFieldLookup, assembleRecords } from './transformers/record-assembler';
import { createTable, addColumn } from '@/platform/catalog/schema-builder';
import { getDirectoryFields } from '@/platform/catalog/registry-manager';
import { insertRecord } from '@/platform/catalog/query-builder';
import { createJunction, link } from '@/platform/catalog/relation-manager';
import { ok, type Result } from '@/utils/result';
import { createLogger } from '@/utils/logger';
import { getPool } from '@/platform/tenant/pool';

const log = createLogger('migration-service');

// Prepare: dry-run analysis of legacy data
async function prepare(
  services: PlatformServices,
  cloudId: string,
  clientKey: string,
): Promise<Result<MigrationPlan>> {
  const poolResult = getLegacyPool();
  if (!poolResult.ok) return poolResult;
  const legacyPool = poolResult.data;

  const entitiesResult = await readEntities(legacyPool, clientKey);
  if (!entitiesResult.ok) return entitiesResult;

  const mappings = classifyEntities(entitiesResult.data);
  const entities = [];
  let totalRecords = 0;

  for (const mapping of mappings) {
    if (mapping.action === 'list') continue;

    const recordCount = await countEntityRows(legacyPool, clientKey, mapping.legacyEntityId);
    const fields = await readEntityFields(legacyPool, clientKey, mapping.legacyEntityId);

    entities.push({
      legacyName: mapping.legacyName,
      targetDirectory: mapping.targetDirectory,
      action: mapping.action,
      fieldCount: fields.filter((f) => !f.issystem).length,
      recordCount,
    });
    totalRecords += recordCount;
  }

  const totalRelations = await countRelations(legacyPool, clientKey);
  const alreadyMigrated = await checkAlreadyMigrated(cloudId);

  return ok({ clientKey, entities, totalRecords, totalRelations, alreadyMigrated });
}

// Execute: perform the full migration
async function execute(
  services: PlatformServices,
  cloudId: string,
  clientKey: string,
): Promise<Result<MigrationResult>> {
  const start = Date.now();
  const poolResult = getLegacyPool();
  if (!poolResult.ok) return poolResult;
  const legacyPool = poolResult.data;

  const entitiesResult = await readEntities(legacyPool, clientKey);
  if (!entitiesResult.ok) return entitiesResult;

  const mappings = classifyEntities(entitiesResult.data);
  const entityLookup = buildEntityLookup(mappings);
  const errors: MigrationError[] = [];
  let migratedEntities = 0;
  let migratedRecords = 0;
  let skippedRecords = 0;
  let migratedRelations = 0;

  // Ensure tenant exists
  try {
    await services.bootstrapTenant(cloudId);
  } catch {
    log.info({ cloudId }, 'Tenant already bootstrapped or bootstrap completed');
  }

  // Step 1+2+3: For each entity, create structure + migrate data
  for (const mapping of mappings) {
    if (mapping.action === 'list') continue;

    const result = await migrateEntity(services, legacyPool, cloudId, clientKey, mapping, errors);
    migratedEntities++;
    migratedRecords += result.migrated;
    skippedRecords += result.skipped;
  }

  // Step 4: Migrate relations
  const relResult = await migrateRelations(
    services, legacyPool, cloudId, clientKey, entityLookup, errors,
  );
  migratedRelations = relResult;

  const durationMs = Date.now() - start;
  log.info({ cloudId, migratedEntities, migratedRecords, migratedRelations, durationMs }, 'Migration completed');

  return ok({ migratedEntities, migratedRecords, migratedRelations, skippedRecords, errors, durationMs });
}

// Migrate a single entity: create table/columns if needed, then migrate records
async function migrateEntity(
  services: PlatformServices,
  legacyPool: import('pg').Pool,
  cloudId: string,
  clientKey: string,
  mapping: EntityMapping,
  errors: MigrationError[],
): Promise<{ migrated: number; skipped: number }> {
  const fields = await readEntityFields(legacyPool, clientKey, mapping.legacyEntityId);
  const fieldMappings = buildFieldMappings(fields);

  // Create structure within tenant context
  await services.withTenantContext(cloudId, async (client) => {
    await ensureTableStructure(client, mapping, fieldMappings, errors);
  });

  // Migrate data
  return migrateEntityRecords(services, legacyPool, cloudId, clientKey, mapping, fieldMappings, errors);
}

// Ensure table and columns exist
async function ensureTableStructure(
  client: PoolClient,
  mapping: EntityMapping,
  fieldMappings: FieldMapping[],
  errors: MigrationError[],
): Promise<void> {
  if (mapping.action === 'create_directory') {
    const cols = fieldMappings.map((fm) => ({
      name: fm.columnName,
      type: fm.columnType as 'text',
      displayName: fm.legacyTitle,
    }));
    const result = await createTable(client, mapping.targetDirectory, cols, {
      displayName: mapping.legacyName,
      kind: 'custom',
      module: 'crm',
      isFixed: false,
    });
    if (!result.ok) {
      errors.push({ entity: mapping.legacyName, message: result.error.message });
    }
    return;
  }

  // For existing tables, add missing columns
  const existingFields = await getDirectoryFields(client, mapping.targetDirectory);
  const existingNames = new Set(existingFields.map((f) => f.columnName));

  for (const fm of fieldMappings) {
    if (existingNames.has(fm.columnName)) continue;

    const result = await addColumn(client, mapping.targetDirectory, {
      name: fm.columnName,
      type: fm.columnType as 'text',
      displayName: fm.legacyTitle,
    });
    if (!result.ok) {
      errors.push({ entity: mapping.legacyName, message: `Field ${fm.columnName}: ${result.error.message}` });
    }
  }
}

// Migrate records for one entity
async function migrateEntityRecords(
  services: PlatformServices,
  legacyPool: import('pg').Pool,
  cloudId: string,
  clientKey: string,
  mapping: EntityMapping,
  fieldMappings: FieldMapping[],
  errors: MigrationError[],
): Promise<{ migrated: number; skipped: number }> {
  const rows = await readEntityRows(legacyPool, clientKey, mapping.legacyEntityId);
  const rowData = await readRowData(legacyPool, clientKey, mapping.legacyEntityId);
  const fieldLookup = buildFieldLookup(fieldMappings);
  const assembled = assembleRecords(rowData, fieldLookup);

  let migrated = 0;
  let skipped = 0;

  await services.withTenantContext(cloudId, async (client) => {
    for (const row of rows) {
      const legacyId = String(row.id);
      const existing = await checkMapping(client, cloudId, mapping.targetDirectory, legacyId);
      if (existing) { skipped++; continue; }

      const data = assembled.get(row.id) ?? {};
      const result = await insertRecord(client, mapping.targetDirectory, data);
      if (!result.ok) {
        errors.push({ entity: mapping.legacyName, message: `Row ${row.id}: ${result.error.message}` });
        continue;
      }

      await writeMapping(client, cloudId, mapping.targetDirectory, legacyId, result.data.id);
      migrated++;
    }
  });

  log.info({ entity: mapping.legacyName, migrated, skipped }, 'Entity records migrated');
  return { migrated, skipped };
}

// Migrate relations (junction links)
async function migrateRelations(
  services: PlatformServices,
  legacyPool: import('pg').Pool,
  cloudId: string,
  clientKey: string,
  entityLookup: Map<number, EntityMapping>,
  _errors: MigrationError[],
): Promise<number> {
  const relations = await readRelations(legacyPool, clientKey);
  let count = 0;

  await services.withTenantContext(cloudId, async (client) => {
    for (const rel of relations) {
      const hostMapping = entityLookup.get(rel.entityhostid);
      const guestMapping = entityLookup.get(rel.entityguestid);
      if (!hostMapping || !guestMapping) continue;
      if (hostMapping.action === 'list' || guestMapping.action === 'list') continue;

      const hostId = await lookupMapping(client, cloudId, hostMapping.targetDirectory, String(rel.rowhostid));
      const guestId = await lookupMapping(client, cloudId, guestMapping.targetDirectory, String(rel.rowguestid));
      if (!hostId || !guestId) continue;

      await createJunction(client, hostMapping.targetDirectory, guestMapping.targetDirectory);
      const linkResult = await link(client, hostMapping.targetDirectory, hostId, guestMapping.targetDirectory, guestId);
      if (linkResult.ok) count++;
    }
  });

  log.info({ cloudId, count }, 'Relations migrated');
  return count;
}

// Get migration status for a tenant
async function getStatus(cloudId: string): Promise<Result<MigrationStatus>> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    const res = await client.query<{ entity_type: string; count: string; last: string | null }>(
      `SELECT entity_type, COUNT(*)::text AS count, MAX(migrated_at)::text AS last
       FROM public.migration_mapping WHERE cloud_id = $1
       GROUP BY entity_type`,
      [cloudId],
    );

    const entities: Record<string, number> = {};
    let totalRecords = 0;
    let lastMigratedAt: string | null = null;

    for (const row of res.rows) {
      const c = parseInt(row.count, 10);
      entities[row.entity_type] = c;
      totalRecords += c;
      if (!lastMigratedAt || (row.last && row.last > lastMigratedAt)) {
        lastMigratedAt = row.last;
      }
    }

    return ok({ cloudId, isMigrated: totalRecords > 0, entities, totalRecords, lastMigratedAt });
  } finally {
    client.release();
  }
}

// Helper: check if a legacy record was already migrated
async function checkMapping(
  client: PoolClient,
  cloudId: string,
  entityType: string,
  legacyId: string,
): Promise<number | null> {
  const res = await client.query<{ new_id: number }>(
    `SELECT new_id FROM public.migration_mapping
     WHERE cloud_id = $1 AND entity_type = $2 AND legacy_id = $3`,
    [cloudId, entityType, legacyId],
  );
  return res.rows[0]?.new_id ?? null;
}

// Helper: write a mapping record
async function writeMapping(
  client: PoolClient,
  cloudId: string,
  entityType: string,
  legacyId: string,
  newId: number,
): Promise<void> {
  await client.query(
    `INSERT INTO public.migration_mapping (cloud_id, entity_type, legacy_id, new_id)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (cloud_id, entity_type, legacy_id) DO NOTHING`,
    [cloudId, entityType, legacyId, newId],
  );
}

// Helper: look up a mapped ID
async function lookupMapping(
  client: PoolClient,
  cloudId: string,
  entityType: string,
  legacyId: string,
): Promise<number | null> {
  return checkMapping(client, cloudId, entityType, legacyId);
}

// Helper: check if any migration data exists for this tenant
async function checkAlreadyMigrated(cloudId: string): Promise<boolean> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    const res = await client.query<{ exists: boolean }>(
      'SELECT EXISTS (SELECT 1 FROM public.migration_mapping WHERE cloud_id = $1)',
      [cloudId],
    );
    return res.rows[0]?.exists ?? false;
  } finally {
    client.release();
  }
}

export function createMigrationService(services: PlatformServices) {
  return {
    prepare: (cloudId: string, clientKey: string) => prepare(services, cloudId, clientKey),
    execute: (cloudId: string, clientKey: string) => execute(services, cloudId, clientKey),
    getStatus: (cloudId: string) => getStatus(cloudId),
  };
}

export type MigrationService = ReturnType<typeof createMigrationService>;
