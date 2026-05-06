import type { Request, Response, NextFunction } from 'express';
import type { PlatformServices } from '@/platform/types';
import { parseRef } from '@/platform/entity-reference';
import { sendSuccess, sendError } from '@/utils/response';
import { ErrorCodes } from '@/utils/error-codes';

async function handleResolve(services: PlatformServices, req: Request, res: Response): Promise<void> {
  const refStr = req.query['ref'];
  if (typeof refStr !== 'string' || !refStr) {
    sendError(res, { code: ErrorCodes.VALIDATION_ERROR, message: 'Missing "ref" query parameter (e.g. crm:companies:42)' });
    return;
  }

  const parsed = parseRef(refStr);
  if (!parsed.ok) { sendError(res, parsed.error); return; }

  const result = await services.withTenantContext(req.cloudId!, async (client) => {
    return services.resolveReference(client, parsed.data);
  });

  if (!result.ok) { sendError(res, result.error); return; }
  sendSuccess(res, result.data);
}

export function createResolveController(services: PlatformServices) {
  const handle = (fn: (s: PlatformServices, req: Request, res: Response) => Promise<void>) =>
    (req: Request, res: Response, next: NextFunction) =>
      fn(services, req, res).catch(next);

  return {
    handleResolve: handle(handleResolve),
  };
}
