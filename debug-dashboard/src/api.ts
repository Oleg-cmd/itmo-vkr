// Types matching debug API responses

export interface Tenant {
  cloud_id: string;
  schema_name: string;
  is_active: boolean;
  installed_at: string;
}

export interface ColumnInfo {
  column_name: string;
  data_type: string;
  is_nullable: string;
  column_default: string | null;
}

export interface FkInfo {
  from_table: string;
  from_column: string;
  to_table: string;
}

export interface IndexInfo {
  tablename: string;
  indexname: string;
  indexdef: string;
}

export interface TableSchema {
  directory: string;
  columns: ColumnInfo[];
  foreignKeys: FkInfo[];
  indexes: IndexInfo[];
}

export interface RegistryRow {
  directory: string;
  display_name: string;
  kind: string;
  module: string;
  is_fixed: boolean;
  created_at: string;
}

export interface FieldMetaRow {
  id: number;
  directory: string;
  column_name: string;
  display_name: string;
  sort_order: number;
  is_visible: boolean;
  is_required: boolean;
  field_kind: string;
  config: unknown;
}

export interface PaginatedResponse<T> {
  success: boolean;
  data: T[];
  pagination: { page: number; limit: number; total: number };
}

export interface StreamEvent {
  type: 'http' | 'event';
  data: Record<string, unknown>;
}

// Fetch helpers

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  const json = await res.json();
  return json.data ?? json;
}

export async function listTenants(): Promise<Tenant[]> {
  return fetchJson<Tenant[]>('/debug/tenants');
}

export async function getTenantSchema(cloudId: string): Promise<TableSchema[]> {
  return fetchJson<TableSchema[]>(`/debug/tenants/${encodeURIComponent(cloudId)}/schema`);
}

export async function getRegistry(cloudId: string): Promise<RegistryRow[]> {
  return fetchJson<RegistryRow[]>(`/debug/tenants/${encodeURIComponent(cloudId)}/registry`);
}

export async function getFieldMeta(cloudId: string, directory?: string): Promise<FieldMetaRow[]> {
  const qs = directory ? `?directory=${encodeURIComponent(directory)}` : '';
  return fetchJson<FieldMetaRow[]>(`/debug/tenants/${encodeURIComponent(cloudId)}/field-meta${qs}`);
}

export async function getTableRecords(
  cloudId: string,
  directory: string,
  page: number,
  limit: number,
): Promise<PaginatedResponse<Record<string, unknown>>> {
  const res = await fetch(
    `/debug/tenants/${encodeURIComponent(cloudId)}/directories/${encodeURIComponent(directory)}/records?page=${page}&limit=${limit}`,
  );
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json();
}

export async function getTableCount(cloudId: string, directory: string): Promise<number> {
  const data = await fetchJson<{ count: number }>(
    `/debug/tenants/${encodeURIComponent(cloudId)}/directories/${encodeURIComponent(directory)}/count`,
  );
  return data.count;
}

export function createEventSource(): EventSource {
  return new EventSource('/debug/stream');
}
