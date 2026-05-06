// Types for the migration module

export type EntityAction = 'use_existing' | 'create_directory' | 'list';

export interface EntityMapping {
  legacyEntityId: number;
  legacyName: string;
  targetDirectory: string;
  action: EntityAction;
  kind: 'crm' | 'custom';
}

export interface FieldMapping {
  legacyFieldId: number;
  legacyTitle: string;
  columnName: string;
  columnType: string;
  isSystem: boolean;
  relatedEntityId: number | null;
}

export interface MigrationPlan {
  clientKey: string;
  entities: EntityPlanItem[];
  totalRecords: number;
  totalRelations: number;
  alreadyMigrated: boolean;
}

export interface EntityPlanItem {
  legacyName: string;
  targetDirectory: string;
  action: EntityAction;
  fieldCount: number;
  recordCount: number;
}

export interface MigrationResult {
  migratedEntities: number;
  migratedRecords: number;
  migratedRelations: number;
  skippedRecords: number;
  errors: MigrationError[];
  durationMs: number;
}

export interface MigrationError {
  entity: string;
  message: string;
}

export interface MigrationStatus {
  cloudId: string;
  isMigrated: boolean;
  entities: Record<string, number>;
  totalRecords: number;
  lastMigratedAt: string | null;
}

export interface RecordMapping {
  legacyId: string;
  newId: number;
}
