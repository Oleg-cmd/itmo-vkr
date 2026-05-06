import type { PoolClient } from 'pg';
import { sanitizeIdentifier } from '@/platform/tenant/sql-sanitizer';
import { ok, err, type Result } from '@/utils/result';
import { ErrorCodes } from '@/utils/error-codes';
import { createLogger } from '@/utils/logger';

const log = createLogger('relation-manager');

export interface FkRelation {
  type: 'fk';
  fromDirectory: string;
  column: string;
  toDirectory: string;
}

export interface JunctionRelation {
  type: 'junction';
  junctionDirectory: string;
  partnerDirectory: string;
}

export type RelationInfo = FkRelation | JunctionRelation;

export interface LinkedRecord {
  linkId: number;
  [key: string]: unknown;
}

// Returns the canonical junction table name — sorted alphabetically to ensure consistency.
export function junctionName(directoryA: string, directoryB: string): string {
  const [a, b] = [directoryA, directoryB].sort();
  return `_rel_${a}_${b}`;
}

// Adds an INTEGER FK column on fromDirectory referencing toDirectory(id). Creates index.
export async function addForeignKey(
  client: PoolClient,
  fromDirectory: string,
  column: string,
  toDirectory: string,
): Promise<Result<void>> {
  const safeFrom = sanitizeIdentifier(fromDirectory);
  if (!safeFrom.ok) return safeFrom;
  const safeCol = sanitizeIdentifier(column);
  if (!safeCol.ok) return safeCol;
  const safeTo = sanitizeIdentifier(toDirectory);
  if (!safeTo.ok) return safeTo;

  await client.query(
    `ALTER TABLE ${safeFrom.data}
     ADD COLUMN IF NOT EXISTS ${safeCol.data} INTEGER REFERENCES ${safeTo.data}(id) ON DELETE SET NULL`,
  );

  // FK columns always need an index — PostgreSQL does not create one automatically.
  await client.query(
    `CREATE INDEX IF NOT EXISTS "idx_${fromDirectory}_${column}"
     ON ${safeFrom.data} (${safeCol.data})`,
  );

  log.info({ fromDirectory, column, toDirectory }, 'FK column added');
  return ok(undefined);
}

// Creates a junction table _rel_<a>_<b> for many-to-many relations. Idempotent.
export async function createJunction(
  client: PoolClient,
  directoryA: string,
  directoryB: string,
): Promise<Result<void>> {
  const safeA = sanitizeIdentifier(directoryA);
  if (!safeA.ok) return safeA;
  const safeB = sanitizeIdentifier(directoryB);
  if (!safeB.ok) return safeB;

  const junction = junctionName(directoryA, directoryB);
  const colA = `${directoryA}_id`;
  const colB = `${directoryB}_id`;

  await client.query(`
    CREATE TABLE IF NOT EXISTS "${junction}" (
      "id"         SERIAL PRIMARY KEY,
      "${colA}"    INTEGER NOT NULL REFERENCES ${safeA.data}(id) ON DELETE CASCADE,
      "${colB}"    INTEGER NOT NULL REFERENCES ${safeB.data}(id) ON DELETE CASCADE,
      "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE ("${colA}", "${colB}")
    )
  `);

  await client.query(
    `CREATE INDEX IF NOT EXISTS "idx_${junction}_${colA}" ON "${junction}" ("${colA}")`,
  );
  await client.query(
    `CREATE INDEX IF NOT EXISTS "idx_${junction}_${colB}" ON "${junction}" ("${colB}")`,
  );

  log.info({ directoryA, directoryB, junction }, 'Junction table created');
  return ok(undefined);
}

// Drops the junction table.
export async function dropJunction(
  client: PoolClient,
  directoryA: string,
  directoryB: string,
): Promise<Result<void>> {
  const safeA = sanitizeIdentifier(directoryA);
  if (!safeA.ok) return safeA;
  const safeB = sanitizeIdentifier(directoryB);
  if (!safeB.ok) return safeB;

  const junction = junctionName(directoryA, directoryB);
  await client.query(`DROP TABLE IF EXISTS "${junction}" CASCADE`);

  log.info({ directoryA, directoryB, junction }, 'Junction table dropped');
  return ok(undefined);
}

// Lists all FK relations and junction relations for a directory (reads from pg catalog).
// Note: information_schema.*.table_name are PostgreSQL built-ins — they stay as `table_name`.
export async function listRelations(
  client: PoolClient,
  directory: string,
): Promise<Result<RelationInfo[]>> {
  const safe = sanitizeIdentifier(directory);
  if (!safe.ok) return safe;

  const relations: RelationInfo[] = [];

  // Outgoing FKs: columns in this directory that reference another table
  const fkRes = await client.query<{ column_name: string; foreign_table: string }>(`
    SELECT kcu.column_name, ccu.table_name AS foreign_table
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
    JOIN information_schema.constraint_column_usage ccu
      ON tc.constraint_name = ccu.constraint_name
    WHERE tc.constraint_type = 'FOREIGN KEY'
      AND tc.table_schema = current_schema()
      AND tc.table_name = $1
  `, [directory]);

  for (const row of fkRes.rows) {
    relations.push({ type: 'fk', fromDirectory: directory, column: row.column_name, toDirectory: row.foreign_table });
  }

  // Junction tables (_rel_*) that reference this directory
  const junctionRes = await client.query<{ junction_table: string; partner_table: string }>(`
    SELECT DISTINCT kcu.table_name AS junction_table, ccu2.table_name AS partner_table
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
    JOIN information_schema.constraint_column_usage ccu
      ON tc.constraint_name = ccu.constraint_name
    JOIN information_schema.table_constraints tc2
      ON tc2.table_name = kcu.table_name AND tc2.table_schema = tc.table_schema
         AND tc2.constraint_type = 'FOREIGN KEY' AND tc2.constraint_name != tc.constraint_name
    JOIN information_schema.constraint_column_usage ccu2
      ON tc2.constraint_name = ccu2.constraint_name
    WHERE tc.constraint_type = 'FOREIGN KEY'
      AND tc.table_schema = current_schema()
      AND kcu.table_name LIKE '_rel_%'
      AND ccu.table_name = $1
      AND ccu2.table_name != $1
  `, [directory]);

  for (const row of junctionRes.rows) {
    relations.push({ type: 'junction', junctionDirectory: row.junction_table, partnerDirectory: row.partner_table });
  }

  return ok(relations);
}

// Inserts a link into the junction table. Returns the new link id.
export async function link(
  client: PoolClient,
  directoryA: string,
  idA: number,
  directoryB: string,
  idB: number,
): Promise<Result<{ linkId: number }>> {
  const safeA = sanitizeIdentifier(directoryA);
  if (!safeA.ok) return safeA;
  const safeB = sanitizeIdentifier(directoryB);
  if (!safeB.ok) return safeB;

  const junction = junctionName(directoryA, directoryB);
  const colA = `${directoryA}_id`;
  const colB = `${directoryB}_id`;

  // Check junction exists
  const exists = await client.query<{ exists: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = current_schema() AND tablename = $1)`,
    [junction],
  );
  if (!exists.rows[0]?.exists) {
    return err(ErrorCodes.RELATION_NOT_FOUND, `No junction between "${directoryA}" and "${directoryB}"`);
  }

  const res = await client.query<{ id: number }>(
    `INSERT INTO "${junction}" ("${colA}", "${colB}") VALUES ($1, $2)
     ON CONFLICT ("${colA}", "${colB}") DO UPDATE SET "${colA}" = EXCLUDED."${colA}"
     RETURNING id`,
    [idA, idB],
  );

  return ok({ linkId: res.rows[0]!.id });
}

// Removes a link by its id from the junction table.
export async function unlink(
  client: PoolClient,
  directoryA: string,
  directoryB: string,
  linkId: number,
): Promise<Result<void>> {
  const safeA = sanitizeIdentifier(directoryA);
  if (!safeA.ok) return safeA;
  const safeB = sanitizeIdentifier(directoryB);
  if (!safeB.ok) return safeB;

  const junction = junctionName(directoryA, directoryB);
  const res = await client.query(
    `DELETE FROM "${junction}" WHERE id = $1`,
    [linkId],
  );

  return (res.rowCount ?? 0) > 0
    ? ok(undefined)
    : err(ErrorCodes.RECORD_NOT_FOUND, `Link ${linkId} not found`);
}

export interface PaginatedLinkedRecords {
  records: LinkedRecord[];
  total: number;
  page: number;
  limit: number;
}

// Lists records from toDirectory linked to fromId via junction table. Includes linkId.
export async function listLinked(
  client: PoolClient,
  fromDirectory: string,
  fromId: number,
  toDirectory: string,
  page = 1,
  limit = 50,
): Promise<Result<PaginatedLinkedRecords>> {
  const safeFrom = sanitizeIdentifier(fromDirectory);
  if (!safeFrom.ok) return safeFrom;
  const safeTo = sanitizeIdentifier(toDirectory);
  if (!safeTo.ok) return safeTo;

  const junction = junctionName(fromDirectory, toDirectory);
  const fromCol = `${fromDirectory}_id`;
  const toCol = `${toDirectory}_id`;

  const exists = await client.query<{ exists: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = current_schema() AND tablename = $1)`,
    [junction],
  );
  if (!exists.rows[0]?.exists) {
    return err(ErrorCodes.RELATION_NOT_FOUND, `No junction between "${fromDirectory}" and "${toDirectory}"`);
  }

  const offset = (page - 1) * limit;
  const res = await client.query<LinkedRecord & { _total_count: string }>(
    `SELECT j.id AS "linkId", t.*, COUNT(*) OVER() AS _total_count
     FROM "${junction}" j
     JOIN ${safeTo.data} t ON t.id = j."${toCol}"
     WHERE j."${fromCol}" = $1 AND t.is_deleted = false
     ORDER BY j.id
     LIMIT $2 OFFSET $3`,
    [fromId, limit, offset],
  );

  const total = res.rows.length > 0 ? parseInt(res.rows[0]!._total_count, 10) : 0;
  const records = res.rows.map(({ _total_count, ...row }) => row as LinkedRecord);
  return ok({ records, total, page, limit });
}
