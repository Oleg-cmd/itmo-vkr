import { Router } from 'express';
import { createLinksController } from './links.controller';
import type { LinksService } from './links.service';

export function createLinksRouter(service: LinksService): Router {
  const router = Router();
  const ctrl = createLinksController(service);

  router.get('/:directory/:id/linked/:target', ctrl.listLinked);
  router.post('/:directory/:id/link', ctrl.linkRecords);
  router.delete('/:directory/:id/linked/:target/:linkId', ctrl.unlinkRecord);

  return router;
}
