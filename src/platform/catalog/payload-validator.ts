import { ok, err, type Result } from '@/utils/result';
import { ErrorCodes } from '@/utils/error-codes';

// Minimal field descriptor needed for payload validation — compatible with FieldInfo from registry-manager
export interface FieldDescriptor {
  columnName: string;
  isRequired: boolean;      // from _field_meta.is_required (= col.notNull)
  columnDefault: string | null; // from information_schema.columns.column_default
}

// System columns injected by SchemaBuilder — never accepted in user payload
const SYSTEM_COLUMNS = new Set(['id', 'is_deleted', 'deleted_at', 'created_at', 'updated_at']);

// Validates a user payload against a directory's field schema.
// - Strips system columns silently
// - Rejects unknown fields
// - Checks required fields (notNull + no default) are present
export function validatePayload(
  data: Record<string, unknown>,
  fields: FieldDescriptor[],
): Result<Record<string, unknown>> {
  const allowedCols = new Set(fields.map((f) => f.columnName));
  const cleaned: Record<string, unknown> = {};

  for (const [key, val] of Object.entries(data)) {
    if (SYSTEM_COLUMNS.has(key)) continue;
    if (!allowedCols.has(key)) {
      return err(ErrorCodes.VALIDATION_ERROR, `Unknown field: "${key}"`, { field: key });
    }
    cleaned[key] = val;
  }

  for (const field of fields) {
    // Required = NOT NULL declared + no column default (DB would reject without one)
    const isRequired = field.isRequired && field.columnDefault === null;
    if (isRequired && !(field.columnName in cleaned)) {
      return err(ErrorCodes.VALIDATION_ERROR, `Required field missing: "${field.columnName}"`, {
        field: field.columnName,
      });
    }
  }

  return ok(cleaned);
}
