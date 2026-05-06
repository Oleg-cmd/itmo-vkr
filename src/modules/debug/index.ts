import type { PoolClient } from 'pg';
import type { RequestHandler } from 'express';
import type { ModuleInterface, RouteDefinition, PlatformServices, ResolvedEntity } from '@/platform/types';
import type { Result } from '@/utils/result';
import type { EventBus } from '@/platform/event-bus';
import { err } from '@/utils/result';
import { ErrorCodes } from '@/utils/error-codes';
import { createDebugService } from './debug.service';
import { createDebugRouter } from './debug.routes';
import { DebugStreamHub, createDebugStreamMiddleware, setupEventBusStream, createStreamRoute } from './debug.stream';

export function createDebugModule(eventBus: EventBus): { module: ModuleInterface; middleware: RequestHandler } {
  const hub = new DebugStreamHub();
  setupEventBusStream(eventBus, hub);

  const module: ModuleInterface = {
    name: 'debug',
    bootstrapEntities: [],
    eventSubscriptions: [],

    setupRoutes(_services: PlatformServices): RouteDefinition[] {
      const service = createDebugService();
      const streamHandler = createStreamRoute(hub);
      const router = createDebugRouter(service, streamHandler);
      return [{ path: '/debug', router, middlewareType: 'public' }];
    },

    async resolveReference(
      _client: PoolClient,
      _directory: string,
      _recordId: number,
    ): Promise<Result<ResolvedEntity>> {
      return err(ErrorCodes.INTERNAL_ERROR, 'Debug module has no resolvable records');
    },
  };

  return { module, middleware: createDebugStreamMiddleware(hub) };
}
