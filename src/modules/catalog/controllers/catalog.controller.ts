import type { Request, Response, NextFunction } from 'express';
import { sendSuccess, sendError } from '@/utils/response';
import type { CatalogService } from '../services/catalog.service';
import type { CreateDirectoryData, AddFieldData, UpdateFieldMetaData, CreateRelationData, DeleteRelationData } from '../types';

async function listDirectories(service: CatalogService, req: Request, res: Response): Promise<void> {
  const result = await service.listDirectories(req.cloudId!);
  if (!result.ok) { sendError(res, result.error); return; }
  sendSuccess(res, result.data);
}

async function getDirectorySchema(service: CatalogService, req: Request, res: Response): Promise<void> {
  const result = await service.getDirectorySchema(req.cloudId!, req.params['directory']!);
  if (!result.ok) { sendError(res, result.error); return; }
  sendSuccess(res, result.data);
}

async function createDirectory(service: CatalogService, req: Request, res: Response): Promise<void> {
  const result = await service.createDirectory(req.cloudId!, req.validatedBody as CreateDirectoryData);
  if (!result.ok) { sendError(res, result.error); return; }
  sendSuccess(res, result.data, 201);
}

async function deleteDirectory(service: CatalogService, req: Request, res: Response): Promise<void> {
  const result = await service.deleteDirectory(req.cloudId!, req.params['directory']!);
  if (!result.ok) { sendError(res, result.error); return; }
  res.status(204).end();
}

async function addField(service: CatalogService, req: Request, res: Response): Promise<void> {
  const result = await service.addField(req.cloudId!, req.params['directory']!, req.validatedBody as AddFieldData);
  if (!result.ok) { sendError(res, result.error); return; }
  res.status(201).json({ success: true, data: null });
}

async function updateFieldMeta(service: CatalogService, req: Request, res: Response): Promise<void> {
  const result = await service.updateFieldMeta(
    req.cloudId!,
    req.params['directory']!,
    req.params['col']!,
    req.validatedBody as UpdateFieldMetaData,
  );
  if (!result.ok) { sendError(res, result.error); return; }
  sendSuccess(res, null);
}

async function deleteField(service: CatalogService, req: Request, res: Response): Promise<void> {
  const result = await service.deleteField(req.cloudId!, req.params['directory']!, req.params['col']!);
  if (!result.ok) { sendError(res, result.error); return; }
  res.status(204).end();
}

// Binds service to each handler — controller has no state, no class
export function createCatalogController(service: CatalogService) {
  const handle = (fn: (s: CatalogService, req: Request, res: Response) => Promise<void>) =>
    (req: Request, res: Response, next: NextFunction) =>
      fn(service, req, res).catch(next);

  async function listRelations(service: CatalogService, req: Request, res: Response): Promise<void> {
    const result = await service.listRelations(req.cloudId!, req.params['directory']!);
    if (!result.ok) { sendError(res, result.error); return; }
    sendSuccess(res, result.data);
  }

  async function createRelation(service: CatalogService, req: Request, res: Response): Promise<void> {
    const result = await service.createRelation(req.cloudId!, req.validatedBody as CreateRelationData);
    if (!result.ok) { sendError(res, result.error); return; }
    res.status(201).json({ success: true });
  }

  async function deleteRelation(service: CatalogService, req: Request, res: Response): Promise<void> {
    const result = await service.deleteRelation(req.cloudId!, req.validatedBody as DeleteRelationData);
    if (!result.ok) { sendError(res, result.error); return; }
    res.status(204).end();
  }

  return {
    listDirectories: handle(listDirectories),
    getDirectorySchema: handle(getDirectorySchema),
    createDirectory: handle(createDirectory),
    deleteDirectory: handle(deleteDirectory),
    addField: handle(addField),
    updateFieldMeta: handle(updateFieldMeta),
    deleteField: handle(deleteField),
    listRelations: handle(listRelations),
    createRelation: handle(createRelation),
    deleteRelation: handle(deleteRelation),
  };
}
