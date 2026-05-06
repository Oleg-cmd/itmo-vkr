import { Router, type RequestHandler } from 'express';
import { createDebugController } from './debug.controller';
import type { DebugService } from './debug.service';

export function createDebugRouter(service: DebugService, streamHandler: RequestHandler): Router {
  const router = Router();
  const ctrl = createDebugController(service);

  router.get('/tenants', ctrl.listTenants);
  router.get('/tenants/:cloudId/schema', ctrl.getTenantSchema);
  router.get('/tenants/:cloudId/registry', ctrl.getRegistry);
  router.get('/tenants/:cloudId/field-meta', ctrl.getFieldMeta);
  router.get('/tenants/:cloudId/directories/:directory/records', ctrl.getTableRecords);
  router.get('/tenants/:cloudId/directories/:directory/count', ctrl.getTableCount);
  router.get('/stream', streamHandler);

  return router;
}
