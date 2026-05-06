import { sanitizeIdentifier } from '@/platform/tenant/sql-sanitizer';
import { ok, err, type Result } from '@/utils/result';
import { ErrorCodes } from '@/utils/error-codes';

export type FilterOperator =
  | 'equals' | 'notEquals'
  | 'contains' | 'notContains' | 'startsWith' | 'endsWith'
  | 'isEmpty' | 'isNotEmpty'
  | 'gt' | 'lt' | 'gte' | 'lte' | 'between'
  | 'isAnyOf';

export interface FilterCondition {
  field: string;
  operator: FilterOperator;
  value?: unknown;
}

export interface FilterGroup {
  logicOperator: 'AND' | 'OR';
  conditions: FilterNode[];
}

export type FilterNode = FilterCondition | FilterGroup;

const MAX_DEPTH = 3;
const MAX_CONDITIONS = 50;

function isGroup(node: FilterNode): node is FilterGroup {
  return 'logicOperator' in node;
}

function countConditions(node: FilterNode): number {
  if (!isGroup(node)) return 1;
  return node.conditions.reduce((sum, c) => sum + countConditions(c), 0);
}

// Builds SQL fragment for a single condition. Pushes bind params into the shared array.
function buildConditionSql(cond: FilterCondition, params: unknown[]): Result<string> {
  const safe = sanitizeIdentifier(cond.field);
  if (!safe.ok) return safe;
  const col = safe.data;
  const p = () => { params.push(cond.value); return `$${params.length}`; };

  switch (cond.operator) {
    case 'equals':      return ok(`${col} = ${p()}`);
    case 'notEquals':   return ok(`${col} <> ${p()}`);
    case 'gt':          return ok(`${col} > ${p()}`);
    case 'lt':          return ok(`${col} < ${p()}`);
    case 'gte':         return ok(`${col} >= ${p()}`);
    case 'lte':         return ok(`${col} <= ${p()}`);
    case 'isEmpty':     return ok(`(${col} IS NULL OR ${col} = '')`);
    case 'isNotEmpty':  return ok(`(${col} IS NOT NULL AND ${col} <> '')`);

    case 'contains':    params.push(`%${String(cond.value)}%`); return ok(`${col} ILIKE $${params.length}`);
    case 'notContains': params.push(`%${String(cond.value)}%`); return ok(`${col} NOT ILIKE $${params.length}`);
    case 'startsWith':  params.push(`${String(cond.value)}%`);  return ok(`${col} ILIKE $${params.length}`);
    case 'endsWith':    params.push(`%${String(cond.value)}`);  return ok(`${col} ILIKE $${params.length}`);

    case 'isAnyOf': {
      if (!Array.isArray(cond.value)) return err(ErrorCodes.VALIDATION_ERROR, `"isAnyOf" requires an array value for field "${cond.field}"`);
      params.push(cond.value);
      return ok(`${col} = ANY($${params.length})`);
    }

    case 'between': {
      if (!Array.isArray(cond.value) || cond.value.length !== 2) {
        return err(ErrorCodes.VALIDATION_ERROR, `"between" requires [from, to] array for field "${cond.field}"`);
      }
      params.push(cond.value[0]);
      params.push(cond.value[1]);
      return ok(`${col} >= $${params.length - 1} AND ${col} <= $${params.length}`);
    }
  }
}

// Recursively builds SQL for a group. Depth is tracked to enforce MAX_DEPTH.
function buildGroupSql(group: FilterGroup, params: unknown[], depth: number): Result<string> {
  if (depth >= MAX_DEPTH) {
    return err(ErrorCodes.VALIDATION_ERROR, `Filter nesting exceeds maximum depth (${MAX_DEPTH})`);
  }

  const parts: string[] = [];
  for (const node of group.conditions) {
    const sql = isGroup(node)
      ? buildGroupSql(node, params, depth + 1)
      : buildConditionSql(node, params);
    if (!sql.ok) return sql;
    parts.push(sql.data);
  }

  const joined = parts.join(` ${group.logicOperator} `);
  return ok(parts.length === 1 ? joined : `(${joined})`);
}

// Entry point: builds the WHERE clause fragment (starting with AND) for a FilterGroup.
// Returns empty string if filter is undefined or has no conditions.
export function buildFilterClause(filter: FilterGroup | undefined, params: unknown[]): Result<string> {
  if (!filter || filter.conditions.length === 0) return ok('');

  const total = countConditions(filter);
  if (total > MAX_CONDITIONS) {
    return err(ErrorCodes.VALIDATION_ERROR, `Filter exceeds maximum condition count (${MAX_CONDITIONS})`);
  }

  const sql = buildGroupSql(filter, params, 0);
  if (!sql.ok) return sql;
  return ok(` AND ${sql.data}`);
}
