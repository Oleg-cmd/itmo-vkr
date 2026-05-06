import type { Request, Response, NextFunction } from 'express';
import { sendSuccess, sendError, sendPaginated } from '@/utils/response';
import { ErrorCodes } from '@/utils/error-codes';
import type { DebugService } from './debug.service';

function requireParam(req: Request, res: Response, name: string): string | null {
  const value = req.params[name];
  if (!value) {
    sendError(res, { code: ErrorCodes.VALIDATION_ERROR, message: `Missing parameter: ${name}` });
    return null;
  }
  return value;
}

async function listTenants(service: DebugService, _req: Request, res: Response): Promise<void> {
  const result = await service.listTenants();
  if (!result.ok) { sendError(res, result.error); return; }
  sendSuccess(res, result.data);
}

async function getTenantSchema(service: DebugService, req: Request, res: Response): Promise<void> {
  const cloudId = requireParam(req, res, 'cloudId');
  if (!cloudId) return;

  const result = await service.getTenantSchema(cloudId);
  if (!result.ok) { sendError(res, result.error); return; }
  sendSuccess(res, result.data);
}

async function getRegistry(service: DebugService, req: Request, res: Response): Promise<void> {
  const cloudId = requireParam(req, res, 'cloudId');
  if (!cloudId) return;

  const result = await service.getRegistry(cloudId);
  if (!result.ok) { sendError(res, result.error); return; }
  sendSuccess(res, result.data);
}

async function getFieldMeta(service: DebugService, req: Request, res: Response): Promise<void> {
  const cloudId = requireParam(req, res, 'cloudId');
  if (!cloudId) return;

  const directory = typeof req.query['directory'] === 'string' ? req.query['directory'] : undefined;
  const result = await service.getFieldMeta(cloudId, directory);
  if (!result.ok) { sendError(res, result.error); return; }
  sendSuccess(res, result.data);
}

async function getTableRecords(service: DebugService, req: Request, res: Response): Promise<void> {
  const cloudId = requireParam(req, res, 'cloudId');
  if (!cloudId) return;
  const directory = requireParam(req, res, 'directory');
  if (!directory) return;

  const page = Math.max(1, parseInt(String(req.query['page'] ?? '1'), 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(String(req.query['limit'] ?? '50'), 10) || 50));

  const result = await service.getTableRecords(cloudId, directory, page, limit);
  if (!result.ok) { sendError(res, result.error); return; }
  sendPaginated(res, result.data.records, {
    page: result.data.page,
    limit: result.data.limit,
    total: result.data.total,
  });
}

async function getTableCount(service: DebugService, req: Request, res: Response): Promise<void> {
  const cloudId = requireParam(req, res, 'cloudId');
  if (!cloudId) return;
  const directory = requireParam(req, res, 'directory');
  if (!directory) return;

  const result = await service.getTableCount(cloudId, directory);
  if (!result.ok) { sendError(res, result.error); return; }
  sendSuccess(res, result.data);
}

export function createDebugController(service: DebugService) {
  const handle = (fn: (s: DebugService, req: Request, res: Response) => Promise<void>) =>
    (req: Request, res: Response, next: NextFunction) =>
      fn(service, req, res).catch(next);

  return {
    listTenants: handle(listTenants),
    getTenantSchema: handle(getTenantSchema),
    getRegistry: handle(getRegistry),
    getFieldMeta: handle(getFieldMeta),
    getTableRecords: handle(getTableRecords),
    getTableCount: handle(getTableCount),
  };
}
