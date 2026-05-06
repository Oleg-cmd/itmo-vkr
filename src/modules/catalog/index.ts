import type { PoolClient } from 'pg';
import type { ModuleInterface, RouteDefinition, PlatformServices, ResolvedEntity } from '@/platform/types';
import { err, type Result } from '@/utils/result';
import { ErrorCodes } from '@/utils/error-codes';
import { createCatalogService } from './services/catalog.service';
import { createCatalogRouter } from './routes';

export const CatalogModule: ModuleInterface = {
  name: 'catalog',
  bootstrapEntities: [],
  eventSubscriptions: [],

  setupRoutes(services: PlatformServices): RouteDefinition[] {
    const service = createCatalogService(services);
    const router = createCatalogRouter(service);
    return [{ path: '/api/v1/catalog', router, middlewareType: 'tenant' }];
  },

  async resolveReference(
    _client: PoolClient,
    directory: string,
    recordId: number,
  ): Promise<Result<ResolvedEntity>> {
    return err(ErrorCodes.INTERNAL_ERROR, `Catalog has no resolvable records (${directory}:${recordId})`);
  },
};
