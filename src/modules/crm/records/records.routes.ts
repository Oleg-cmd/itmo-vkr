import { Router } from 'express';
import { validateBody } from '@/middleware/validation.middleware';
import { dynamicRecordSchema } from './records.validators';
import { createRecordsController } from './records.controller';
import type { RecordsService } from './records.service';

export function createRecordsRouter(service: RecordsService): Router {
  const router = Router();
  const ctrl = createRecordsController(service);

  router.get('/:directory', ctrl.listRecords);
  router.post('/:directory/query', ctrl.queryRecords);
  router.get('/:directory/:id', ctrl.getRecord);
  router.post('/:directory', validateBody(dynamicRecordSchema), ctrl.createRecord);
  router.put('/:directory/:id', validateBody(dynamicRecordSchema), ctrl.updateRecord);
  router.delete('/:directory/:id', ctrl.deleteRecord);

  return router;
}
