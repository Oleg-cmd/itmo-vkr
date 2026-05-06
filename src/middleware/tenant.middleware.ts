import type { Request, Response, NextFunction } from 'express';
import { resolveSchema } from '@/platform/tenant/tenant-manager';
import { sendError } from '@/utils/response';
import { ErrorCodes } from '@/utils/error-codes';
import { createLogger } from '@/utils/logger';

const log = createLogger('tenant-middleware');

// Resolves tenant schema from cloudId (set by FIT auth).
// Sets req.tenantSchema for downstream handlers.
export function tenantMiddleware(req: Request, res: Response, next: NextFunction): void {
  const cloudId = req.cloudId;

  if (!cloudId) {
    sendError(res, {
      code: ErrorCodes.AUTH_TENANT_MISSING,
      message: 'cloudId not available — FIT auth must run first',
    });
    return;
  }

  resolveSchema(cloudId)
    .then((schema) => {
      req.tenantSchema = schema;
      next();
    })
    .catch((err: unknown) => {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === ErrorCodes.TENANT_NOT_FOUND) {
        sendError(res, {
          code: ErrorCodes.TENANT_NOT_FOUND,
          message: `Tenant not found for cloudId: ${cloudId}`,
        });
        return;
      }
      log.error({ err, cloudId }, 'Failed to resolve tenant schema');
      next(err);
    });
}
