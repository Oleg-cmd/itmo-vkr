import type { PoolClient } from 'pg';
import type { ModuleInterface, RouteDefinition, PlatformServices, ResolvedEntity } from '@/platform/types';
import type { Result } from '@/utils/result';
import { err } from '@/utils/result';
import { ErrorCodes } from '@/utils/error-codes';
import healthRouter from './health.routes';

export const HealthModule: ModuleInterface = {
  name: 'health',
  bootstrapEntities: [],
  eventSubscriptions: [],

  setupRoutes(_services: PlatformServices): RouteDefinition[] {
    return [{ path: '/api/v1/health', router: healthRouter, middlewareType: 'public' }];
  },

  async resolveReference(
    _client: PoolClient,
    directory: string,
    recordId: number,
  ): Promise<Result<ResolvedEntity>> {
    return err(ErrorCodes.INTERNAL_ERROR, `Health module has no entities (${directory}:${recordId})`);
  },
};
