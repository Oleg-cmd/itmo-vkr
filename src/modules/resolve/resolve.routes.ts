import { Router } from 'express';
import type { PlatformServices } from '@/platform/types';
import { createResolveController } from './resolve.controller';

export function createResolveRouter(services: PlatformServices): Router {
  const router = Router();
  const ctrl = createResolveController(services);

  router.get('/resolve', ctrl.handleResolve);

  return router;
}
