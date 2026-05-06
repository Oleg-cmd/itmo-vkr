import { validatePayload } from '@/platform/catalog/payload-validator';
import {
  insertRecord,
  updateRecord as qbUpdateRecord,
  selectRecord,
  selectRecords,
  softDeleteRecord,
  type DbRecord,
  type FilterGroup,
  type PaginatedRecords,
  type QueryOptions,
} from '@/platform/catalog/query-builder';
import { getDirectory, getDirectoryFields } from '@/platform/catalog/registry-manager';
import type { PlatformServices } from '@/platform/types';
import { ErrorCodes } from '@/utils/error-codes';
import { err, ok, type Result } from '@/utils/result';

async function listRecords(
  services: PlatformServices,
  cloudId: string,
  directory: string,
  options: QueryOptions,
): Promise<Result<PaginatedRecords>> {
  return services.withTenantContext(cloudId, async (client) => {
    const dir = await getDirectory(client, directory);
    if (!dir) return err(ErrorCodes.DIRECTORY_NOT_FOUND, `Directory "${directory}" not found`);

    const fields = await getDirectoryFields(client, directory);
    const allowedSort = new Set([...fields.map((f) => f.columnName), 'id', 'created_at', 'updated_at']);
    if (!allowedSort.has(options.sort)) {
      return err(ErrorCodes.VALIDATION_ERROR, `Invalid sort column: "${options.sort}"`);
    }

    return selectRecords(client, directory, options);
  });
}

async function getRecord(
  services: PlatformServices,
  cloudId: string,
  directory: string,
  id: number,
): Promise<Result<DbRecord>> {
  return services.withTenantContext(cloudId, async (client) => {
    const dir = await getDirectory(client, directory);
    if (!dir) return err(ErrorCodes.DIRECTORY_NOT_FOUND, `Directory "${directory}" not found`);
    return selectRecord(client, directory, id);
  });
}

async function createRecord(
  services: PlatformServices,
  cloudId: string,
  directory: string,
  data: Record<string, unknown>,
): Promise<Result<DbRecord>> {
  return services.withTenantContext(cloudId, async (client) => {
    const dir = await getDirectory(client, directory);
    if (!dir) return err(ErrorCodes.DIRECTORY_NOT_FOUND, `Directory "${directory}" not found`);

    const fields = await getDirectoryFields(client, directory);
    const validated = validatePayload(data, fields);
    if (!validated.ok) return validated;

    const record = await insertRecord(client, directory, validated.data);
    if (!record.ok) return record;

    services.emit({ type: 'entity.created', module: 'crm', directory, recordId: record.data.id, cloudId });
    return record;
  });
}

async function updateRecord(
  services: PlatformServices,
  cloudId: string,
  directory: string,
  id: number,
  data: Record<string, unknown>,
): Promise<Result<DbRecord>> {
  return services.withTenantContext(cloudId, async (client) => {
    const dir = await getDirectory(client, directory);
    if (!dir) return err(ErrorCodes.DIRECTORY_NOT_FOUND, `Directory "${directory}" not found`);

    const fields = await getDirectoryFields(client, directory);
    // For updates, no required-field check — PATCH semantics
    const validated = validatePayload(data, fields.map((f) => ({ ...f, isRequired: false })));
    if (!validated.ok) return validated;
    if (Object.keys(validated.data).length === 0) {
      return err(ErrorCodes.VALIDATION_ERROR, 'No valid fields provided for update');
    }

    const record = await qbUpdateRecord(client, directory, id, validated.data);
    if (!record.ok) return record;

    services.emit({ type: 'entity.updated', module: 'crm', directory, recordId: id, cloudId });
    return record;
  });
}

export interface QueryRecordsOptions extends QueryOptions {
  filter?: FilterGroup;
}

async function queryRecords(
  services: PlatformServices,
  cloudId: string,
  directory: string,
  options: QueryRecordsOptions,
): Promise<Result<PaginatedRecords>> {
  return services.withTenantContext(cloudId, async (client) => {
    const dir = await getDirectory(client, directory);
    if (!dir) return err(ErrorCodes.DIRECTORY_NOT_FOUND, `Directory "${directory}" not found`);

    const fields = await getDirectoryFields(client, directory);
    const allowedSort = new Set([...fields.map((f) => f.columnName), 'id', 'created_at', 'updated_at']);
    if (!allowedSort.has(options.sort)) {
      return err(ErrorCodes.VALIDATION_ERROR, `Invalid sort column: "${options.sort}"`);
    }

    return selectRecords(client, directory, options);
  });
}

async function deleteRecord(
  services: PlatformServices,
  cloudId: string,
  directory: string,
  id: number,
): Promise<Result<void>> {
  return services.withTenantContext(cloudId, async (client) => {
    const dir = await getDirectory(client, directory);
    if (!dir) return err(ErrorCodes.DIRECTORY_NOT_FOUND, `Directory "${directory}" not found`);

    const result = await softDeleteRecord(client, directory, id);
    if (!result.ok) return result;

    services.emit({ type: 'entity.deleted', module: 'crm', directory, recordId: id, cloudId });
    return ok(undefined);
  });
}

export function createRecordsService(services: PlatformServices) {
  return {
    listRecords: (cloudId: string, directory: string, options: QueryOptions) =>
      listRecords(services, cloudId, directory, options),
    getRecord: (cloudId: string, directory: string, id: number) =>
      getRecord(services, cloudId, directory, id),
    createRecord: (cloudId: string, directory: string, data: Record<string, unknown>) =>
      createRecord(services, cloudId, directory, data),
    updateRecord: (cloudId: string, directory: string, id: number, data: Record<string, unknown>) =>
      updateRecord(services, cloudId, directory, id, data),
    deleteRecord: (cloudId: string, directory: string, id: number) =>
      deleteRecord(services, cloudId, directory, id),
    queryRecords: (cloudId: string, directory: string, options: QueryRecordsOptions) =>
      queryRecords(services, cloudId, directory, options),
  };
}

export type RecordsService = ReturnType<typeof createRecordsService>;
