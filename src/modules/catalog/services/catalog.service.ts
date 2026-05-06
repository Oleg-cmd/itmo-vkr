import type { PlatformServices } from '@/platform/types';
import {
  listDirectories,
  getDirectory,
  countDirectories,
  getDirectoryFields,
  updateFieldMeta,
} from '@/platform/catalog/registry-manager';
import { createTable, addColumn, dropColumn, dropTable } from '@/platform/catalog/schema-builder';
import {
  addForeignKey,
  createJunction,
  dropJunction,
  listRelations,
  type RelationInfo,
} from '@/platform/catalog/relation-manager';
import { ok, err, type Result } from '@/utils/result';
import { ErrorCodes } from '@/utils/error-codes';
import type { DirectoryInfo, DirectorySchemaResponse, CreateDirectoryData, AddFieldData, UpdateFieldMetaData, CreateRelationData, DeleteRelationData } from '../types';

const MAX_DIRECTORIES = Number(process.env['MAX_DIRECTORIES'] ?? 50);

async function listDirectoriesService(
  services: PlatformServices,
  cloudId: string,
): Promise<Result<DirectoryInfo[]>> {
  const dirs = await services.withTenantContext(cloudId, listDirectories);
  return ok(dirs);
}

async function getDirectorySchemaService(
  services: PlatformServices,
  cloudId: string,
  name: string,
): Promise<Result<DirectorySchemaResponse>> {
  const result = await services.withTenantContext(cloudId, async (client) => {
    const dir = await getDirectory(client, name);
    if (!dir) return null;
    const fields = await getDirectoryFields(client, name);
    return { directory: dir, fields };
  });

  if (!result) return err(ErrorCodes.DIRECTORY_NOT_FOUND, `Directory "${name}" not found`);
  return ok(result);
}

async function createDirectoryService(
  services: PlatformServices,
  cloudId: string,
  data: CreateDirectoryData,
): Promise<Result<DirectoryInfo>> {
  return services.withTenantContext(cloudId, async (client) => {
    const count = await countDirectories(client);
    if (count >= MAX_DIRECTORIES) {
      return err(ErrorCodes.DIRECTORY_LIMIT_EXCEEDED, `Directory limit (${MAX_DIRECTORIES}) reached`);
    }

    const existing = await getDirectory(client, data.name);
    if (existing) {
      return err(ErrorCodes.DIRECTORY_ALREADY_EXISTS, `Directory "${data.name}" already exists`);
    }

    const createResult = await createTable(client, data.name, [], {
      displayName: data.displayName,
      kind: data.kind,
      module: 'catalog',
      isFixed: false,
    });
    if (!createResult.ok) return createResult;

    const dir = await getDirectory(client, data.name);
    if (!dir) return err(ErrorCodes.INTERNAL_ERROR, 'Failed to fetch created directory');
    return ok(dir);
  });
}

async function deleteDirectoryService(
  services: PlatformServices,
  cloudId: string,
  name: string,
): Promise<Result<void>> {
  return services.withTenantContext(cloudId, async (client) => {
    const dir = await getDirectory(client, name);
    if (!dir) return err(ErrorCodes.DIRECTORY_NOT_FOUND, `Directory "${name}" not found`);
    if (dir.isFixed) return err(ErrorCodes.DIRECTORY_PROTECTED, `Directory "${name}" is fixed and cannot be deleted`);
    return dropTable(client, name);
  });
}

async function addFieldService(
  services: PlatformServices,
  cloudId: string,
  directory: string,
  data: AddFieldData,
): Promise<Result<void>> {
  return services.withTenantContext(cloudId, async (client) => {
    const dir = await getDirectory(client, directory);
    if (!dir) return err(ErrorCodes.DIRECTORY_NOT_FOUND, `Directory "${directory}" not found`);
    return addColumn(client, directory, data);
  });
}

async function updateFieldMetaService(
  services: PlatformServices,
  cloudId: string,
  directory: string,
  columnName: string,
  data: UpdateFieldMetaData,
): Promise<Result<void>> {
  return services.withTenantContext(cloudId, async (client) => {
    const dir = await getDirectory(client, directory);
    if (!dir) return err(ErrorCodes.DIRECTORY_NOT_FOUND, `Directory "${directory}" not found`);
    return updateFieldMeta(client, directory, columnName, data);
  });
}

async function deleteFieldService(
  services: PlatformServices,
  cloudId: string,
  directory: string,
  columnName: string,
): Promise<Result<void>> {
  return services.withTenantContext(cloudId, async (client) => {
    const dir = await getDirectory(client, directory);
    if (!dir) return err(ErrorCodes.DIRECTORY_NOT_FOUND, `Directory "${directory}" not found`);
    return dropColumn(client, directory, columnName);
  });
}

async function createRelationService(
  services: PlatformServices,
  cloudId: string,
  data: CreateRelationData,
): Promise<Result<void>> {
  return services.withTenantContext(cloudId, async (client) => {
    if (data.type === 'fk') {
      const from = await getDirectory(client, data.fromDirectory);
      if (!from) return err(ErrorCodes.DIRECTORY_NOT_FOUND, `Directory "${data.fromDirectory}" not found`);
      const to = await getDirectory(client, data.toDirectory);
      if (!to) return err(ErrorCodes.DIRECTORY_NOT_FOUND, `Directory "${data.toDirectory}" not found`);
      return addForeignKey(client, data.fromDirectory, data.column, data.toDirectory);
    }
    // junction
    const dA = await getDirectory(client, data.directoryA);
    if (!dA) return err(ErrorCodes.DIRECTORY_NOT_FOUND, `Directory "${data.directoryA}" not found`);
    const dB = await getDirectory(client, data.directoryB);
    if (!dB) return err(ErrorCodes.DIRECTORY_NOT_FOUND, `Directory "${data.directoryB}" not found`);
    return createJunction(client, data.directoryA, data.directoryB);
  });
}

async function deleteRelationService(
  services: PlatformServices,
  cloudId: string,
  data: DeleteRelationData,
): Promise<Result<void>> {
  return services.withTenantContext(cloudId, async (client) => {
    if (data.type === 'fk') {
      return dropColumn(client, data.fromDirectory, data.column);
    }
    return dropJunction(client, data.directoryA, data.directoryB);
  });
}

async function listRelationsService(
  services: PlatformServices,
  cloudId: string,
  directory: string,
): Promise<Result<RelationInfo[]>> {
  return services.withTenantContext(cloudId, async (client) => {
    const dir = await getDirectory(client, directory);
    if (!dir) return err(ErrorCodes.DIRECTORY_NOT_FOUND, `Directory "${directory}" not found`);
    return listRelations(client, directory);
  });
}

// Factory returns bound service functions — no class, no this, no state
export function createCatalogService(services: PlatformServices) {
  return {
    listDirectories: (cloudId: string) => listDirectoriesService(services, cloudId),
    getDirectorySchema: (cloudId: string, name: string) => getDirectorySchemaService(services, cloudId, name),
    createDirectory: (cloudId: string, data: CreateDirectoryData) => createDirectoryService(services, cloudId, data),
    deleteDirectory: (cloudId: string, name: string) => deleteDirectoryService(services, cloudId, name),
    addField: (cloudId: string, directory: string, data: AddFieldData) => addFieldService(services, cloudId, directory, data),
    updateFieldMeta: (cloudId: string, directory: string, col: string, data: UpdateFieldMetaData) => updateFieldMetaService(services, cloudId, directory, col, data),
    deleteField: (cloudId: string, directory: string, col: string) => deleteFieldService(services, cloudId, directory, col),
    createRelation: (cloudId: string, data: CreateRelationData) => createRelationService(services, cloudId, data),
    deleteRelation: (cloudId: string, data: DeleteRelationData) => deleteRelationService(services, cloudId, data),
    listRelations: (cloudId: string, directory: string) => listRelationsService(services, cloudId, directory),
  };
}

export type CatalogService = ReturnType<typeof createCatalogService>;
