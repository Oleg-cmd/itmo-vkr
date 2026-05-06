import type { PoolClient } from 'pg';
import type { ModuleInterface, RouteDefinition, PlatformServices, ResolvedEntity } from '@/platform/types';
import type { Result } from '@/utils/result';
import { err } from '@/utils/result';
import { ErrorCodes } from '@/utils/error-codes';
import { createTenantRouter } from './tenant.routes';

export const TenantModule: ModuleInterface = {
  name: 'tenant',
  bootstrapEntities: [],
  eventSubscriptions: [],

  setupRoutes(services: PlatformServices): RouteDefinition[] {
    return [{ path: '/api/v1/tenants', router: createTenantRouter(services), middlewareType: 'authenticated' }];
  },

  async resolveReference(
    _client: PoolClient,
    directory: string,
    recordId: number,
  ): Promise<Result<ResolvedEntity>> {
    return err(ErrorCodes.INTERNAL_ERROR, `Tenant module has no entities (${directory}:${recordId})`);
  },
};
