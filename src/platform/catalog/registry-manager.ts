import type { PoolClient } from 'pg';
import { ok, err, type Result } from '@/utils/result';
import { ErrorCodes } from '@/utils/error-codes';

// -- Types returned by the registry DAL --

export interface DirectoryInfo {
  directory: string;
  displayName: string;
  kind: string;
  module: string;
  isFixed: boolean;
  createdAt: string;
}

export interface FieldInfo {
  columnName: string;
  displayName: string;
  dataType: string;
  isNullable: boolean;
  columnDefault: string | null;
  sortOrder: number;
  isVisible: boolean;
  isRequired: boolean;
  fieldKind: string;
  config: unknown;
}

export interface FieldMetaUpdate {
  displayName?: string;
  sortOrder?: number;
  isVisible?: boolean;
}

// Returns all directories from _registry ordered by creation time.
export async function listDirectories(client: PoolClient): Promise<DirectoryInfo[]> {
  const res = await client.query<{
    directory: string;
    display_name: string;
    kind: string;
    module: string;
    is_fixed: boolean;
    created_at: string;
  }>('SELECT directory, display_name, kind, module, is_fixed, created_at FROM _registry ORDER BY created_at ASC');

  return res.rows.map(rowToDirectoryInfo);
}

// Returns a single directory by name, or null if not found.
export async function getDirectory(client: PoolClient, directory: string): Promise<DirectoryInfo | null> {
  const res = await client.query<{
    directory: string;
    display_name: string;
    kind: string;
    module: string;
    is_fixed: boolean;
    created_at: string;
  }>('SELECT directory, display_name, kind, module, is_fixed, created_at FROM _registry WHERE directory = $1', [directory]);

  return res.rows.length > 0 ? rowToDirectoryInfo(res.rows[0]) : null;
}

// Returns total count of directories in _registry.
export async function countDirectories(client: PoolClient): Promise<number> {
  const res = await client.query<{ count: string }>('SELECT COUNT(*) as count FROM _registry');
  return parseInt(res.rows[0].count, 10);
}

// Returns user-defined fields for a directory by joining _field_meta with information_schema.
// System columns (id, is_deleted, etc.) are excluded — they have no _field_meta entry.
// Note: information_schema.columns.table_name is a PostgreSQL built-in — it stays as `table_name`.
export async function getDirectoryFields(client: PoolClient, directory: string): Promise<FieldInfo[]> {
  const res = await client.query<{
    column_name: string;
    display_name: string;
    data_type: string;
    is_nullable: string;
    column_default: string | null;
    sort_order: number;
    is_visible: boolean;
    is_required: boolean;
    field_kind: string;
    config: unknown;
  }>(
    `SELECT c.column_name, fm.display_name, c.data_type, c.is_nullable, c.column_default,
            fm.sort_order, fm.is_visible, fm.is_required, fm.field_kind, fm.config
     FROM _field_meta fm
     JOIN information_schema.columns c
       ON c.table_schema = current_schema()
      AND c.table_name   = fm.directory
      AND c.column_name  = fm.column_name
     WHERE fm.directory = $1
     ORDER BY fm.sort_order ASC, c.ordinal_position ASC`,
    [directory],
  );

  return res.rows.map((r) => ({
    columnName: r.column_name,
    displayName: r.display_name,
    dataType: r.data_type,
    isNullable: r.is_nullable === 'YES',
    columnDefault: r.column_default,
    sortOrder: r.sort_order,
    isVisible: r.is_visible,
    isRequired: r.is_required,
    fieldKind: r.field_kind,
    config: r.config,
  }));
}

// Updates display metadata of a field. Returns FIELD_NOT_FOUND if column not in _field_meta.
export async function updateFieldMeta(
  client: PoolClient,
  directory: string,
  columnName: string,
  updates: FieldMetaUpdate,
): Promise<Result<void>> {
  const result = await client.query(
    `UPDATE _field_meta
     SET display_name = COALESCE($3, display_name),
         sort_order   = COALESCE($4, sort_order),
         is_visible   = COALESCE($5, is_visible)
     WHERE directory = $1 AND column_name = $2`,
    [directory, columnName, updates.displayName ?? null, updates.sortOrder ?? null, updates.isVisible ?? null],
  );

  if (result.rowCount === 0) {
    return err(ErrorCodes.FIELD_NOT_FOUND, `Field "${columnName}" not found in directory "${directory}"`);
  }

  return ok(undefined);
}

function rowToDirectoryInfo(row: {
  directory: string;
  display_name: string;
  kind: string;
  module: string;
  is_fixed: boolean;
  created_at: string;
}): DirectoryInfo {
  return {
    directory: row.directory,
    displayName: row.display_name,
    kind: row.kind,
    module: row.module,
    isFixed: row.is_fixed,
    createdAt: row.created_at,
  };
}
