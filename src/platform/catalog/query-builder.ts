import type { PoolClient } from 'pg';
import { sanitizeIdentifier } from '@/platform/tenant/sql-sanitizer';
import { ok, err, type Result } from '@/utils/result';
import { ErrorCodes } from '@/utils/error-codes';
import { buildFilterClause, type FilterGroup } from '@/platform/catalog/filter-builder';

export type { FilterGroup } from '@/platform/catalog/filter-builder';

export interface DbRecord {
  id: number;
  [key: string]: unknown;
}

export interface QueryOptions {
  page: number;
  limit: number;
  sort: string;
  order: 'asc' | 'desc';
  filter?: FilterGroup;
}

export interface PaginatedRecords {
  records: DbRecord[];
  total: number;
  page: number;
  limit: number;
}

// Builds SET clause for UPDATE; returns error on invalid column name.
function buildSetClause(data: Record<string, unknown>): Result<{ clause: string; values: unknown[] }> {
  const setClauses: string[] = [];
  const values: unknown[] = [];

  for (const [col, val] of Object.entries(data)) {
    const safe = sanitizeIdentifier(col);
    if (!safe.ok) return safe;
    setClauses.push(`${safe.data} = $${values.length + 1}`);
    values.push(val);
  }

  return ok({ clause: setClauses.join(', '), values });
}

export async function insertRecord(
  client: PoolClient,
  directory: string,
  data: Record<string, unknown>,
): Promise<Result<DbRecord>> {
  const safeTable = sanitizeIdentifier(directory);
  if (!safeTable.ok) return safeTable;
  if (Object.keys(data).length === 0) return err(ErrorCodes.VALIDATION_ERROR, 'No data provided for insert');

  const safeCols: string[] = [];
  for (const col of Object.keys(data)) {
    const safe = sanitizeIdentifier(col);
    if (!safe.ok) return safe;
    safeCols.push(safe.data);
  }

  const values = Object.values(data);
  const placeholders = values.map((_, i) => `$${i + 1}`).join(', ');

  const res = await client.query<DbRecord>(
    `INSERT INTO ${safeTable.data} (${safeCols.join(', ')}) VALUES (${placeholders}) RETURNING *`,
    values,
  );

  return res.rows.length > 0 ? ok(res.rows[0]) : err(ErrorCodes.INTERNAL_ERROR, 'Insert returned no rows');
}

export async function selectRecord(
  client: PoolClient,
  directory: string,
  id: number,
): Promise<Result<DbRecord>> {
  const safeTable = sanitizeIdentifier(directory);
  if (!safeTable.ok) return safeTable;

  const res = await client.query<DbRecord>(
    `SELECT * FROM ${safeTable.data} WHERE id = $1 AND is_deleted = false`,
    [id],
  );

  return res.rows.length > 0
    ? ok(res.rows[0])
    : err(ErrorCodes.RECORD_NOT_FOUND, `Record ${id} not found in "${directory}"`);
}

export async function selectRecords(
  client: PoolClient,
  directory: string,
  options: QueryOptions,
): Promise<Result<PaginatedRecords>> {
  const safeTable = sanitizeIdentifier(directory);
  if (!safeTable.ok) return safeTable;

  const safeSort = sanitizeIdentifier(options.sort);
  if (!safeSort.ok) return err(ErrorCodes.VALIDATION_ERROR, `Invalid sort column: "${options.sort}"`);

  const safeOrder = options.order === 'desc' ? 'DESC' : 'ASC';
  const params: unknown[] = [];
  const filterResult = buildFilterClause(options.filter, params);
  if (!filterResult.ok) return filterResult;
  const clause = filterResult.data;

  const offset = (options.page - 1) * options.limit;

  // Single query with window function — avoids separate COUNT round-trip
  const dataRes = await client.query<DbRecord & { _total_count: string }>(
    `SELECT *, COUNT(*) OVER() AS _total_count FROM ${safeTable.data} WHERE is_deleted = false${clause}
     ORDER BY ${safeSort.data} ${safeOrder} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, options.limit, offset],
  );

  // Extract total from first row; fallback COUNT for out-of-range pages
  let total: number;
  if (dataRes.rows.length > 0) {
    total = parseInt(dataRes.rows[0]!._total_count, 10);
    for (const row of dataRes.rows) delete (row as Record<string, unknown>)['_total_count'];
  } else {
    const countRes = await client.query<{ count: string }>(
      `SELECT COUNT(*) AS count FROM ${safeTable.data} WHERE is_deleted = false${clause}`,
      params,
    );
    total = parseInt(countRes.rows[0]?.count ?? '0', 10);
  }

  return ok({ records: dataRes.rows as DbRecord[], total, page: options.page, limit: options.limit });
}

export async function updateRecord(
  client: PoolClient,
  directory: string,
  id: number,
  data: Record<string, unknown>,
): Promise<Result<DbRecord>> {
  const safeTable = sanitizeIdentifier(directory);
  if (!safeTable.ok) return safeTable;
  if (Object.keys(data).length === 0) return err(ErrorCodes.VALIDATION_ERROR, 'No data provided for update');

  const set = buildSetClause(data);
  if (!set.ok) return set;

  const res = await client.query<DbRecord>(
    `UPDATE ${safeTable.data}
     SET ${set.data.clause}, "updated_at" = now()
     WHERE id = $${set.data.values.length + 1} AND is_deleted = false
     RETURNING *`,
    [...set.data.values, id],
  );

  return res.rows.length > 0
    ? ok(res.rows[0])
    : err(ErrorCodes.RECORD_NOT_FOUND, `Record ${id} not found in "${directory}"`);
}

export async function softDeleteRecord(
  client: PoolClient,
  directory: string,
  id: number,
): Promise<Result<void>> {
  const safeTable = sanitizeIdentifier(directory);
  if (!safeTable.ok) return safeTable;

  const res = await client.query(
    `UPDATE ${safeTable.data} SET is_deleted = true, "deleted_at" = now() WHERE id = $1 AND is_deleted = false`,
    [id],
  );

  return (res.rowCount ?? 0) > 0
    ? ok(undefined)
    : err(ErrorCodes.RECORD_NOT_FOUND, `Record ${id} not found in "${directory}"`);
}
