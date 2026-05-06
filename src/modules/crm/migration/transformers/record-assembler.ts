import type { LegacyEntityField, LegacyRowData } from '../legacy/legacy.types';
import type { FieldMapping } from '../migration.types';
import { mapFieldType, castValue } from './field-type-map';
import { createLogger } from '@/utils/logger';

const log = createLogger('record-assembler');

const SYSTEM_COLUMNS = new Set([
  'id', 'is_deleted', 'deleted_at', 'created_at', 'updated_at',
]);

// Derives a column name from a legacy field title
function deriveColumnName(title: string): string {
  let safe = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/^_+/, '')
    .replace(/_+/g, '_')
    .slice(0, 63);

  if (safe.length === 0 || !/^[a-z]/.test(safe)) {
    safe = `f_${safe}`;
  }

  // Avoid collision with system columns
  if (SYSTEM_COLUMNS.has(safe)) {
    safe = `field_${safe}`;
  }

  return safe;
}

// Build field mappings from legacy field definitions
export function buildFieldMappings(fields: LegacyEntityField[]): FieldMapping[] {
  const mappings: FieldMapping[] = [];
  const usedNames = new Set<string>();

  for (const field of fields) {
    if (field.issystem) continue;

    let columnName = deriveColumnName(field.title);
    if (usedNames.has(columnName)) {
      columnName = `${columnName}_${field.id}`.slice(0, 63);
    }
    usedNames.add(columnName);

    mappings.push({
      legacyFieldId: field.id,
      legacyTitle: field.title,
      columnName,
      columnType: mapFieldType(field.fieldtype_name),
      isSystem: field.issystem,
      relatedEntityId: field.relatedentityid,
    });
  }

  return mappings;
}

// Build a lookup: legacyFieldId → FieldMapping
export function buildFieldLookup(mappings: FieldMapping[]): Map<number, FieldMapping> {
  return new Map(mappings.map((m) => [m.legacyFieldId, m]));
}

// Group EAV row data into flat records, keyed by rowid
export function assembleRecords(
  rowData: LegacyRowData[],
  fieldLookup: Map<number, FieldMapping>,
): Map<number, Record<string, unknown>> {
  const records = new Map<number, Record<string, unknown>>();

  for (const rd of rowData) {
    const field = fieldLookup.get(rd.entityfieldid);
    if (!field) continue;

    let record = records.get(rd.rowid);
    if (!record) {
      record = {};
      records.set(rd.rowid, record);
    }

    const value = castValue(rd.value, field.columnType as 'text');
    if (value !== null) {
      record[field.columnName] = value;
    }
  }

  log.debug({ recordCount: records.size }, 'Assembled records from EAV data');
  return records;
}
