import {
  link as rmLink,
  unlink as rmUnlink,
  listLinked,
  type PaginatedLinkedRecords,
} from '@/platform/catalog/relation-manager';
import { getDirectory } from '@/platform/catalog/registry-manager';
import type { PlatformServices } from '@/platform/types';
import { ErrorCodes } from '@/utils/error-codes';
import { err, ok, type Result } from '@/utils/result';

async function linkRecords(
  services: PlatformServices,
  cloudId: string,
  directory: string,
  id: number,
  targetDirectory: string,
  targetId: number,
): Promise<Result<{ linkId: number }>> {
  return services.withTenantContext(cloudId, async (client) => {
    const dir = await getDirectory(client, directory);
    if (!dir) return err(ErrorCodes.DIRECTORY_NOT_FOUND, `Directory "${directory}" not found`);
    const target = await getDirectory(client, targetDirectory);
    if (!target) return err(ErrorCodes.DIRECTORY_NOT_FOUND, `Directory "${targetDirectory}" not found`);

    const result = await rmLink(client, directory, id, targetDirectory, targetId);
    if (!result.ok) return result;

    services.emit({ type: 'entity.linked', module: 'crm', directory, recordId: id, cloudId,
      payload: { targetDirectory, targetId } });
    return result;
  });
}

async function unlinkRecords(
  services: PlatformServices,
  cloudId: string,
  directory: string,
  id: number,
  targetDirectory: string,
  linkId: number,
): Promise<Result<void>> {
  return services.withTenantContext(cloudId, async (client) => {
    const dir = await getDirectory(client, directory);
    if (!dir) return err(ErrorCodes.DIRECTORY_NOT_FOUND, `Directory "${directory}" not found`);

    const result = await rmUnlink(client, directory, targetDirectory, linkId);
    if (!result.ok) return result;

    services.emit({ type: 'entity.unlinked', module: 'crm', directory, recordId: id, cloudId,
      payload: { targetDirectory, linkId } });
    return ok(undefined);
  });
}

async function listLinkedRecords(
  services: PlatformServices,
  cloudId: string,
  directory: string,
  id: number,
  targetDirectory: string,
  page = 1,
  limit = 50,
): Promise<Result<PaginatedLinkedRecords>> {
  return services.withTenantContext(cloudId, async (client) => {
    const dir = await getDirectory(client, directory);
    if (!dir) return err(ErrorCodes.DIRECTORY_NOT_FOUND, `Directory "${directory}" not found`);
    return listLinked(client, directory, id, targetDirectory, page, limit);
  });
}

export function createLinksService(services: PlatformServices) {
  return {
    linkRecords: (cloudId: string, dir: string, id: number, targetDir: string, targetId: number) =>
      linkRecords(services, cloudId, dir, id, targetDir, targetId),
    unlinkRecords: (cloudId: string, dir: string, id: number, targetDir: string, linkId: number) =>
      unlinkRecords(services, cloudId, dir, id, targetDir, linkId),
    listLinked: (cloudId: string, dir: string, id: number, targetDir: string, page?: number, limit?: number) =>
      listLinkedRecords(services, cloudId, dir, id, targetDir, page, limit),
  };
}

export type LinksService = ReturnType<typeof createLinksService>;
