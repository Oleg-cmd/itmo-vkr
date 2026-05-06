import { Router } from 'express';
import { createMigrationController } from './migration.controller';
import type { MigrationService } from './migration.service';

export function createMigrationRouter(service: MigrationService): Router {
  const router = Router();
  const ctrl = createMigrationController(service);

  router.post('/prepare', ctrl.handlePrepare);
  router.post('/execute', ctrl.handleExecute);
  router.get('/status/:cloudId', ctrl.handleGetStatus);

  return router;
}
