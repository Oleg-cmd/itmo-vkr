import type { Request, Response, NextFunction } from 'express';
import { sendSuccess, sendPaginated, sendError } from '@/utils/response';
import { ErrorCodes } from '@/utils/error-codes';
import { listQuerySchema, idParamSchema, queryBodySchema } from './records.validators';
import type { RecordsService } from './records.service';

function parseId(req: Request, res: Response): number | null {
  const parse = idParamSchema.safeParse(req.params);
  if (!parse.success) {
    sendError(res, { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid record id' });
    return null;
  }
  return parse.data.id;
}

async function listRecords(service: RecordsService, req: Request, res: Response): Promise<void> {
  const queryParse = listQuerySchema.safeParse(req.query);
  if (!queryParse.success) {
    sendError(res, { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid query params', details: queryParse.error.flatten() });
    return;
  }

  const result = await service.listRecords(req.cloudId!, req.params['directory']!, queryParse.data);
  if (!result.ok) { sendError(res, result.error); return; }
  sendPaginated(res, result.data.records, { page: result.data.page, limit: result.data.limit, total: result.data.total });
}

async function getRecord(service: RecordsService, req: Request, res: Response): Promise<void> {
  const id = parseId(req, res);
  if (id === null) return;

  const result = await service.getRecord(req.cloudId!, req.params['directory']!, id);
  if (!result.ok) { sendError(res, result.error); return; }
  sendSuccess(res, result.data);
}

async function createRecord(service: RecordsService, req: Request, res: Response): Promise<void> {
  const result = await service.createRecord(
    req.cloudId!,
    req.params['directory']!,
    req.validatedBody as Record<string, unknown>,
  );
  if (!result.ok) { sendError(res, result.error); return; }
  sendSuccess(res, result.data, 201);
}

async function updateRecord(service: RecordsService, req: Request, res: Response): Promise<void> {
  const id = parseId(req, res);
  if (id === null) return;

  const result = await service.updateRecord(
    req.cloudId!,
    req.params['directory']!,
    id,
    req.validatedBody as Record<string, unknown>,
  );
  if (!result.ok) { sendError(res, result.error); return; }
  sendSuccess(res, result.data);
}

async function deleteRecord(service: RecordsService, req: Request, res: Response): Promise<void> {
  const id = parseId(req, res);
  if (id === null) return;

  const result = await service.deleteRecord(req.cloudId!, req.params['directory']!, id);
  if (!result.ok) { sendError(res, result.error); return; }
  res.status(204).end();
}

async function queryRecords(service: RecordsService, req: Request, res: Response): Promise<void> {
  const bodyParse = queryBodySchema.safeParse(req.body);
  if (!bodyParse.success) {
    sendError(res, { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid query body', details: bodyParse.error.flatten() });
    return;
  }

  const result = await service.queryRecords(req.cloudId!, req.params['directory']!, bodyParse.data);
  if (!result.ok) { sendError(res, result.error); return; }
  sendPaginated(res, result.data.records, { page: result.data.page, limit: result.data.limit, total: result.data.total });
}

export function createRecordsController(service: RecordsService) {
  const handle = (fn: (s: RecordsService, req: Request, res: Response) => Promise<void>) =>
    (req: Request, res: Response, next: NextFunction) =>
      fn(service, req, res).catch(next);

  return {
    listRecords: handle(listRecords),
    getRecord: handle(getRecord),
    createRecord: handle(createRecord),
    updateRecord: handle(updateRecord),
    deleteRecord: handle(deleteRecord),
    queryRecords: handle(queryRecords),
  };
}
