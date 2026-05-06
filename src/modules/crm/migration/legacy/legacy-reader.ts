import type { Pool } from 'pg';
import type {
  LegacyEntity,
  LegacyEntityField,
  LegacyEntityRow,
  LegacyRowData,
  LegacyRelation,
  LegacyJiraCustomField,
} from './legacy.types';
import { ok, err, type Result } from '@/utils/result';
import { ErrorCodes } from '@/utils/error-codes';
import { createLogger } from '@/utils/logger';

const log = createLogger('legacy-reader');

export async function readEntities(pool: Pool, clientKey: string): Promise<Result<LegacyEntity[]>> {
  const res = await pool.query<LegacyEntity>(
    `SELECT id, name, "clientKey", list, multiselect
     FROM entities WHERE "clientKey" = $1`,
    [clientKey],
  );
  if (res.rows.length === 0) {
    return err(ErrorCodes.MIGRATION_CLIENT_NOT_FOUND, `No entities found for clientKey "${clientKey}"`);
  }
  log.info({ clientKey, count: res.rows.length }, 'Read legacy entities');
  return ok(res.rows);
}

export async function readEntityFields(
  pool: Pool,
  clientKey: string,
  entityId: number,
): Promise<LegacyEntityField[]> {
  const res = await pool.query<LegacyEntityField>(
    `SELECT ef.id, ef.entityid, ef.title, ef."clientKey",
            ef.istitle, ef.isshown, ef.issystem, ef.isrequired,
            ef.relatedentityid, ef."order", ef.fieldtypeid,
            ef.entitytabid, ef."createdAt" AS createdat, ef."updatedAt" AS updatedat,
            ft.name AS fieldtype_name
     FROM entityfields ef
     LEFT JOIN fieldtypes ft ON ft.id = ef.fieldtypeid
     WHERE ef."clientKey" = $1 AND ef.entityid = $2
     ORDER BY ef."order"`,
    [clientKey, entityId],
  );
  return res.rows;
}

export async function readEntityRows(
  pool: Pool,
  clientKey: string,
  entityId: number,
): Promise<LegacyEntityRow[]> {
  const res = await pool.query<LegacyEntityRow>(
    `SELECT id, "clientKey", "order", entityid,
            "createdAt" AS createdat, "updatedAt" AS updatedat
     FROM entityrow
     WHERE "clientKey" = $1 AND entityid = $2
     ORDER BY id`,
    [clientKey, entityId],
  );
  return res.rows;
}

// Batch-load all row data for an entity (joined via entityrow) — avoids N+1
export async function readRowData(
  pool: Pool,
  clientKey: string,
  entityId: number,
): Promise<LegacyRowData[]> {
  const res = await pool.query<LegacyRowData>(
    `SELECT erd.rowid, erd.entityfieldid, erd.value
     FROM entityrowdata erd
     JOIN entityrow er ON er.id = erd.rowid
     WHERE er."clientKey" = $1 AND er.entityid = $2
     ORDER BY erd.rowid`,
    [clientKey, entityId],
  );
  return res.rows;
}

export async function readRelations(pool: Pool, clientKey: string): Promise<LegacyRelation[]> {
  const res = await pool.query<LegacyRelation>(
    `SELECT id, "clientKey", entityhostid, entityguestid, rowhostid, rowguestid
     FROM relations WHERE "clientKey" = $1`,
    [clientKey],
  );
  log.info({ clientKey, count: res.rows.length }, 'Read legacy relations');
  return res.rows;
}

export async function readJiraCustomFields(
  pool: Pool,
  clientKey: string,
): Promise<LegacyJiraCustomField[]> {
  const res = await pool.query<LegacyJiraCustomField>(
    `SELECT id, "clientKey", customfieldname, entityid, entityfieldid
     FROM jiracustomfields WHERE "clientKey" = $1`,
    [clientKey],
  );
  return res.rows;
}

export async function countEntityRows(
  pool: Pool,
  clientKey: string,
  entityId: number,
): Promise<number> {
  const res = await pool.query<{ count: string }>(
    `SELECT COUNT(*) AS count FROM entityrow WHERE "clientKey" = $1 AND entityid = $2`,
    [clientKey, entityId],
  );
  return parseInt(res.rows[0]?.count ?? '0', 10);
}

export async function countRelations(pool: Pool, clientKey: string): Promise<number> {
  const res = await pool.query<{ count: string }>(
    `SELECT COUNT(*) AS count FROM relations WHERE "clientKey" = $1`,
    [clientKey],
  );
  return parseInt(res.rows[0]?.count ?? '0', 10);
}
