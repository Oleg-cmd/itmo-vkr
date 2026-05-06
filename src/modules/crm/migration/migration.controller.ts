import type { Request, Response, NextFunction } from 'express';
import { sendSuccess, sendError } from '@/utils/response';
import { ErrorCodes } from '@/utils/error-codes';
import { migrationBodySchema } from './migration.validators';
import type { MigrationService } from './migration.service';

async function handlePrepare(service: MigrationService, req: Request, res: Response): Promise<void> {
  const parse = migrationBodySchema.safeParse(req.body);
  if (!parse.success) {
    sendError(res, { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid body', details: parse.error.flatten() });
    return;
  }

  const result = await service.prepare(parse.data.cloudId, parse.data.clientKey);
  if (!result.ok) { sendError(res, result.error); return; }
  sendSuccess(res, result.data);
}

async function handleExecute(service: MigrationService, req: Request, res: Response): Promise<void> {
  const parse = migrationBodySchema.safeParse(req.body);
  if (!parse.success) {
    sendError(res, { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid body', details: parse.error.flatten() });
    return;
  }

  const result = await service.execute(parse.data.cloudId, parse.data.clientKey);
  if (!result.ok) { sendError(res, result.error); return; }
  sendSuccess(res, result.data);
}

async function handleGetStatus(service: MigrationService, req: Request, res: Response): Promise<void> {
  const cloudId = req.params['cloudId'];
  if (!cloudId) {
    sendError(res, { code: ErrorCodes.VALIDATION_ERROR, message: 'Missing cloudId parameter' });
    return;
  }

  const result = await service.getStatus(cloudId);
  if (!result.ok) { sendError(res, result.error); return; }
  sendSuccess(res, result.data);
}

export function createMigrationController(service: MigrationService) {
  const handle = (fn: (s: MigrationService, req: Request, res: Response) => Promise<void>) =>
    (req: Request, res: Response, next: NextFunction) =>
      fn(service, req, res).catch(next);

  return {
    handlePrepare: handle(handlePrepare),
    handleExecute: handle(handleExecute),
    handleGetStatus: handle(handleGetStatus),
  };
}
