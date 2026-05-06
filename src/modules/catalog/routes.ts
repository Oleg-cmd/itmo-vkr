import { Router } from 'express';
import { validateBody } from '@/middleware/validation.middleware';
import { createDirectorySchema, addFieldSchema, updateFieldMetaSchema, createRelationSchema, deleteRelationSchema } from './validators/catalog.validators';
import { createCatalogController } from './controllers/catalog.controller';
import type { CatalogService } from './services/catalog.service';

export function createCatalogRouter(service: CatalogService): Router {
  const router = Router();
  const ctrl = createCatalogController(service);

  router.get('/directories', ctrl.listDirectories);
  router.get('/directories/:directory', ctrl.getDirectorySchema);
  router.post('/directories', validateBody(createDirectorySchema), ctrl.createDirectory);
  router.delete('/directories/:directory', ctrl.deleteDirectory);

  router.post('/directories/:directory/fields', validateBody(addFieldSchema), ctrl.addField);
  router.put('/directories/:directory/fields/:col', validateBody(updateFieldMetaSchema), ctrl.updateFieldMeta);
  router.delete('/directories/:directory/fields/:col', ctrl.deleteField);

  router.get('/directories/:directory/relations', ctrl.listRelations);
  router.post('/relations', validateBody(createRelationSchema), ctrl.createRelation);
  router.delete('/relations', validateBody(deleteRelationSchema), ctrl.deleteRelation);

  return router;
}
