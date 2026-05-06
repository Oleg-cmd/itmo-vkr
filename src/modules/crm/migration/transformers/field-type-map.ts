import type { ColumnType } from '@/platform/types';
import { createLogger } from '@/utils/logger';

const log = createLogger('field-type-map');

// Maps legacy fieldtype names to new PG column types
const FIELD_TYPE_MAP: Record<string, ColumnType> = {
  text: 'text',
  email: 'text',
  phone: 'text',
  url: 'text',
  textarea: 'text',
  string: 'text',
  number: 'integer',
  integer: 'integer',
  decimal: 'numeric',
  currency: 'numeric',
  percent: 'numeric',
  float: 'numeric',
  checkbox: 'boolean',
  boolean: 'boolean',
  date: 'date',
  datetime: 'timestamptz',
  timestamp: 'timestamptz',
  related: 'integer',
  list: 'text',
  select: 'text',
  multilist: 'jsonb',
  multiselect: 'jsonb',
  json: 'jsonb',
  jql: 'text',
};

export function mapFieldType(legacyTypeName: string | null): ColumnType {
  if (!legacyTypeName) return 'text';

  const mapped = FIELD_TYPE_MAP[legacyTypeName.toLowerCase()];
  if (mapped) return mapped;

  log.warn({ legacyTypeName }, 'Unknown legacy field type, defaulting to text');
  return 'text';
}

// Casts a legacy varchar value to the target PG type
export function castValue(value: string | null, targetType: ColumnType): unknown {
  if (value === null || value === '') {
    return targetType === 'text' ? (value ?? null) : null;
  }

  switch (targetType) {
    case 'integer':
    case 'bigint': {
      const n = parseInt(value, 10);
      return isNaN(n) ? null : n;
    }
    case 'numeric': {
      const n = parseFloat(value);
      return isNaN(n) ? null : n;
    }
    case 'boolean':
      return value === 'true' || value === '1';
    case 'date':
    case 'timestamptz':
      // Let PG handle parsing — pass through if it looks like a date
      return value;
    case 'jsonb': {
      try {
        return JSON.parse(value);
      } catch {
        return null;
      }
    }
    case 'text':
    default:
      return value;
  }
}
