import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { sendSuccess, sendError, sendPaginated } from '@/utils/response';
import { ErrorCodes } from '@/utils/error-codes';
import type { JiraLinksService } from './jira-links.service';

// Jira issue id: numeric internal identifier from Atlassian (immutable, e.g. "10001").
// Stored as TEXT — Atlassian returns it as a string in API responses.
const issueIdSchema = z.string().regex(/^\d+$/, 'Invalid Jira issue id (numeric)');

const recordIdSchema = z.coerce.number().int().min(1);

const linkBodySchema = z.object({
  issueId: issueIdSchema,
});

function parseRecordId(req: Request, res: Response): number | null {
  const parse = recordIdSchema.safeParse(req.params['recordId']);
  if (!parse.success) {
    sendError(res, { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid record id' });
    return null;
  }
  return parse.data;
}

async function getIssueLinks(service: JiraLinksService, req: Request, res: Response): Promise<void> {
  const recordId = parseRecordId(req, res);
  if (recordId === null) return;

  const page = Math.max(1, parseInt(String(req.query['page'] ?? '1'), 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(String(req.query['limit'] ?? '50'), 10) || 50));

  const result = await service.getIssueLinks(req.cloudId!, req.params['directory']!, recordId, page, limit);
  if (!result.ok) { sendError(res, result.error); return; }
  sendPaginated(res, result.data.links, { page: result.data.page, limit: result.data.limit, total: result.data.total });
}

async function linkToIssue(service: JiraLinksService, req: Request, res: Response): Promise<void> {
  const recordId = parseRecordId(req, res);
  if (recordId === null) return;

  const bodyParse = linkBodySchema.safeParse(req.body);
  if (!bodyParse.success) {
    sendError(res, { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid body', details: bodyParse.error.flatten() });
    return;
  }

  const result = await service.linkToIssue(
    req.cloudId!,
    req.params['directory']!,
    recordId,
    bodyParse.data.issueId,
  );
  if (!result.ok) { sendError(res, result.error); return; }
  sendSuccess(res, result.data, 201);
}

async function unlinkFromIssue(service: JiraLinksService, req: Request, res: Response): Promise<void> {
  const recordId = parseRecordId(req, res);
  if (recordId === null) return;

  const idParse = issueIdSchema.safeParse(req.params['issueId']);
  if (!idParse.success) {
    sendError(res, { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid Jira issue id' });
    return;
  }

  const result = await service.unlinkFromIssue(
    req.cloudId!,
    req.params['directory']!,
    recordId,
    idParse.data,
  );
  if (!result.ok) { sendError(res, result.error); return; }
  res.status(204).end();
}

export function createJiraLinksController(service: JiraLinksService) {
  const handle = (fn: (s: JiraLinksService, req: Request, res: Response) => Promise<void>) =>
    (req: Request, res: Response, next: NextFunction) =>
      fn(service, req, res).catch(next);

  return {
    getIssueLinks: handle(getIssueLinks),
    linkToIssue: handle(linkToIssue),
    unlinkFromIssue: handle(unlinkFromIssue),
  };
}
