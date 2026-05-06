import type { PoolClient } from 'pg';
import type { ModuleInterface, RouteDefinition, PlatformServices, ResolvedEntity } from '@/platform/types';
import type { Result } from '@/utils/result';
import { err } from '@/utils/result';
import { ErrorCodes } from '@/utils/error-codes';
import { createResolveRouter } from './resolve.routes';

export const ResolveModule: ModuleInterface = {
  name: 'resolve',

  bootstrapEntities: [],

  setupRoutes(services: PlatformServices): RouteDefinition[] {
    return [
      { path: '/api/v1/platform', router: createResolveRouter(services), middlewareType: 'tenant' },
    ];
  },

  // Resolve module itself has no resolvable records
  async resolveReference(
    _client: PoolClient,
    _directory: string,
    _recordId: number,
  ): Promise<Result<ResolvedEntity>> {
    return err(ErrorCodes.INTERNAL_ERROR, 'Resolve module has no resolvable records');
  },

  eventSubscriptions: [],
};
