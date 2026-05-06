import { ok, err, type Result } from '@/utils/result';
import { ErrorCodes } from '@/utils/error-codes';

// PostgreSQL reserved keywords that cannot be used as identifiers without quoting
const PG_RESERVED_KEYWORDS = new Set([
  'all', 'analyse', 'analyze', 'and', 'any', 'array', 'as', 'asc', 'asymmetric',
  'authorization', 'binary', 'both', 'case', 'cast', 'check', 'collate', 'collation',
  'column', 'concurrently', 'constraint', 'create', 'cross', 'current_catalog',
  'current_date', 'current_role', 'current_schema', 'current_time', 'current_timestamp',
  'current_user', 'default', 'deferrable', 'desc', 'distinct', 'do', 'else', 'end',
  'except', 'false', 'fetch', 'for', 'foreign', 'freeze', 'from', 'full', 'grant',
  'group', 'having', 'ilike', 'in', 'initially', 'inner', 'intersect', 'into',
  'is', 'isnull', 'join', 'lateral', 'leading', 'left', 'like', 'limit', 'localtime',
  'localtimestamp', 'natural', 'not', 'notnull', 'null', 'offset', 'on', 'only',
  'or', 'order', 'outer', 'overlaps', 'placing', 'primary', 'references', 'returning',
  'right', 'select', 'session_user', 'similar', 'some', 'symmetric', 'table',
  'tablesample', 'then', 'to', 'trailing', 'true', 'union', 'unique', 'user',
  'using', 'variadic', 'verbose', 'when', 'where', 'window', 'with',
]);

// System table names reserved for internal use
const RESERVED_TABLE_NAMES = new Set([
  '_registry',
  '_field_meta',
  '_comments',
  '_jira_links',
]);

// Prefix-based reservations (_rel_*, _enum_*)
const RESERVED_PREFIXES = ['_rel_', '_enum_'];

const IDENTIFIER_REGEX = /^[a-z][a-z0-9_]{0,62}$/;

export function sanitizeIdentifier(name: string): Result<string> {
  if (!name || !IDENTIFIER_REGEX.test(name)) {
    return err(
      ErrorCodes.IDENTIFIER_INVALID,
      `Invalid identifier: "${name}". Must match ^[a-z][a-z0-9_]{0,62}$`,
    );
  }

  if (PG_RESERVED_KEYWORDS.has(name)) {
    return err(ErrorCodes.IDENTIFIER_RESERVED, `"${name}" is a reserved PostgreSQL keyword`);
  }

  if (RESERVED_TABLE_NAMES.has(name)) {
    return err(ErrorCodes.IDENTIFIER_RESERVED, `"${name}" is a reserved system table name`);
  }

  for (const prefix of RESERVED_PREFIXES) {
    if (name.startsWith(prefix)) {
      return err(ErrorCodes.IDENTIFIER_RESERVED, `Identifiers starting with "${prefix}" are reserved`);
    }
  }

  // Wrap in double quotes to prevent keyword collision at query time
  return ok(`"${name}"`);
}

// Converts cloudId to a safe schema name: cloud_<sanitized>
// cloudId may contain chars not valid in PG identifiers, so we normalize
export function sanitizeSchemaName(cloudId: string): Result<string> {
  // Normalize: lowercase, replace non-alphanumeric with _, truncate
  const normalized = cloudId
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_')
    .replace(/^_+/, '')
    .slice(0, 50);

  if (!normalized || !/^[a-z]/.test(normalized)) {
    return err(
      ErrorCodes.IDENTIFIER_INVALID,
      `Cannot derive valid schema name from cloudId: "${cloudId}"`,
    );
  }

  return ok(`"cloud_${normalized}"`);
}

// Returns the raw schema name (without quotes) for use in SET LOCAL search_path
export function rawSchemaName(cloudId: string): Result<string> {
  const normalized = cloudId
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_')
    .replace(/^_+/, '')
    .slice(0, 50);

  if (!normalized || !/^[a-z]/.test(normalized)) {
    return err(
      ErrorCodes.IDENTIFIER_INVALID,
      `Cannot derive valid schema name from cloudId: "${cloudId}"`,
    );
  }

  return ok(`cloud_${normalized}`);
}
