import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { sendError, sendPaginated } from '@/utils/response';
import { ErrorCodes } from '@/utils/error-codes';
import type { LinksService } from './links.service';

const linkBodySchema = z.object({
  targetDirectory: z.string().min(1).max(63),
  targetId: z.number().int().min(1),
});

const idParamSchema = z.object({
  id: z.coerce.number().int().min(1),
  linkId: z.coerce.number().int().min(1).optional(),
});

function parseId(req: Request, res: Response): number | null {
  const parse = idParamSchema.safeParse(req.params);
  if (!parse.success) {
    sendError(res, { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid record id' });
    return null;
  }
  return parse.data.id;
}

async function listLinked(service: LinksService, req: Request, res: Response): Promise<void> {
  const id = parseId(req, res);
  if (id === null) return;

  const page = Math.max(1, parseInt(String(req.query['page'] ?? '1'), 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(String(req.query['limit'] ?? '50'), 10) || 50));

  const result = await service.listLinked(
    req.cloudId!,
    req.params['directory']!,
    id,
    req.params['target']!,
    page,
    limit,
  );
  if (!result.ok) { sendError(res, result.error); return; }
  sendPaginated(res, result.data.records, { page: result.data.page, limit: result.data.limit, total: result.data.total });
}

async function linkRecords(service: LinksService, req: Request, res: Response): Promise<void> {
  const id = parseId(req, res);
  if (id === null) return;

  const bodyParse = linkBodySchema.safeParse(req.body);
  if (!bodyParse.success) {
    sendError(res, { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid link body', details: bodyParse.error.flatten() });
    return;
  }

  const result = await service.linkRecords(
    req.cloudId!,
    req.params['directory']!,
    id,
    bodyParse.data.targetDirectory,
    bodyParse.data.targetId,
  );
  if (!result.ok) { sendError(res, result.error); return; }
  res.status(201).json({ success: true, data: result.data });
}

async function unlinkRecord(service: LinksService, req: Request, res: Response): Promise<void> {
  const id = parseId(req, res);
  if (id === null) return;

  const linkIdParse = z.coerce.number().int().min(1).safeParse(req.params['linkId']);
  if (!linkIdParse.success) {
    sendError(res, { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid link id' });
    return;
  }

  const result = await service.unlinkRecords(
    req.cloudId!,
    req.params['directory']!,
    id,
    req.params['target']!,
    linkIdParse.data,
  );
  if (!result.ok) { sendError(res, result.error); return; }
  res.status(204).end();
}

export function createLinksController(service: LinksService) {
  const handle = (fn: (s: LinksService, req: Request, res: Response) => Promise<void>) =>
    (req: Request, res: Response, next: NextFunction) =>
      fn(service, req, res).catch(next);

  return {
    listLinked: handle(listLinked),
    linkRecords: handle(linkRecords),
    unlinkRecord: handle(unlinkRecord),
  };
}
