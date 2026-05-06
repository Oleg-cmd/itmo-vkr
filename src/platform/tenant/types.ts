import type { PoolClient } from 'pg';

export interface TenantContext {
  cloudId: string;
  schemaName: string;
  client: PoolClient;
}

export type ColumnType =
  | 'text'
  | 'integer'
  | 'bigint'
  | 'numeric'
  | 'boolean'
  | 'date'
  | 'timestamptz'
  | 'jsonb';

export interface ColumnDef {
  name: string;
  type: ColumnType;
  notNull?: boolean;
  defaultValue?: string;
  displayName?: string;
}

export interface DirectoryInfo {
  directory: string;
  displayName: string;
  kind: string;
  module: string;
  createdAt: Date;
}

export interface FieldMeta {
  columnName: string;
  displayName: string;
  dataType: string;
  isNullable: boolean;
  columnDefault: string | null;
  sortOrder: number;
  isVisible: boolean;
  isRequired: boolean;
  fieldKind: 'column' | 'fk' | 'junction' | 'enum';
  config: Record<string, unknown> | null;
}

export interface PaginationParams {
  page: number;
  limit: number;
}

export interface PaginationResult<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
  };
}
