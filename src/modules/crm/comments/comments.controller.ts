import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { sendSuccess, sendError, sendPaginated } from '@/utils/response';
import { ErrorCodes } from '@/utils/error-codes';
import type { CommentsService } from './comments.service';

const commentBodySchema = z.object({
  content: z.string().min(1).max(10000),
});

const idParamSchema = z.object({
  recordId: z.coerce.number().int().min(1),
  commentId: z.coerce.number().int().min(1).optional(),
});

function parseRecordId(req: Request, res: Response): number | null {
  const parse = idParamSchema.safeParse(req.params);
  if (!parse.success) {
    sendError(res, { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid record id' });
    return null;
  }
  return parse.data.recordId;
}

function parseCommentId(req: Request, res: Response): number | null {
  const parse = z.coerce.number().int().min(1).safeParse(req.params['commentId']);
  if (!parse.success) {
    sendError(res, { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid comment id' });
    return null;
  }
  return parse.data;
}

async function listComments(service: CommentsService, req: Request, res: Response): Promise<void> {
  const recordId = parseRecordId(req, res);
  if (recordId === null) return;

  const page = Math.max(1, parseInt(String(req.query['page'] ?? '1'), 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(String(req.query['limit'] ?? '50'), 10) || 50));

  const result = await service.listComments(req.cloudId!, req.params['directory']!, recordId, page, limit);
  if (!result.ok) { sendError(res, result.error); return; }
  sendPaginated(res, result.data.comments, { page: result.data.page, limit: result.data.limit, total: result.data.total });
}

async function addComment(service: CommentsService, req: Request, res: Response): Promise<void> {
  const recordId = parseRecordId(req, res);
  if (recordId === null) return;

  const bodyParse = commentBodySchema.safeParse(req.body);
  if (!bodyParse.success) {
    sendError(res, { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid comment body', details: bodyParse.error.flatten() });
    return;
  }

  const result = await service.addComment(
    req.cloudId!,
    req.params['directory']!,
    recordId,
    req.accountId ?? 'unknown',
    bodyParse.data.content,
  );
  if (!result.ok) { sendError(res, result.error); return; }
  sendSuccess(res, result.data, 201);
}

async function updateComment(service: CommentsService, req: Request, res: Response): Promise<void> {
  const recordId = parseRecordId(req, res);
  if (recordId === null) return;
  const commentId = parseCommentId(req, res);
  if (commentId === null) return;

  const bodyParse = commentBodySchema.safeParse(req.body);
  if (!bodyParse.success) {
    sendError(res, { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid comment body', details: bodyParse.error.flatten() });
    return;
  }

  const result = await service.updateComment(
    req.cloudId!,
    req.params['directory']!,
    recordId,
    commentId,
    req.accountId ?? 'unknown',
    bodyParse.data.content,
  );
  if (!result.ok) { sendError(res, result.error); return; }
  sendSuccess(res, result.data);
}

async function deleteComment(service: CommentsService, req: Request, res: Response): Promise<void> {
  const recordId = parseRecordId(req, res);
  if (recordId === null) return;
  const commentId = parseCommentId(req, res);
  if (commentId === null) return;

  const result = await service.deleteComment(
    req.cloudId!,
    req.params['directory']!,
    recordId,
    commentId,
    req.accountId ?? 'unknown',
  );
  if (!result.ok) { sendError(res, result.error); return; }
  res.status(204).end();
}

export function createCommentsController(service: CommentsService) {
  const handle = (fn: (s: CommentsService, req: Request, res: Response) => Promise<void>) =>
    (req: Request, res: Response, next: NextFunction) =>
      fn(service, req, res).catch(next);

  return {
    listComments: handle(listComments),
    addComment: handle(addComment),
    updateComment: handle(updateComment),
    deleteComment: handle(deleteComment),
  };
}
