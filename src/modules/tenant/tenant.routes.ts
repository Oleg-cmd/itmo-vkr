import { Router } from 'express';
import type { PlatformServices } from '@/platform/types';
import { createTenantController } from './tenant.controller';

export function createTenantRouter(services: PlatformServices): Router {
  const router = Router();
  const controller = createTenantController(services);

  // POST /api/v1/tenants/bootstrap — idempotent tenant initialization
  router.post('/bootstrap', (req, res, next) => void controller.bootstrap(req, res, next));

  return router;
}
