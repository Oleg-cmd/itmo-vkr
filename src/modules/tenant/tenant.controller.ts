import type { Request, Response, NextFunction } from 'express';
import type { PlatformServices } from '@/platform/types';
import { sendSuccess, sendError } from '@/utils/response';
import { ErrorCodes } from '@/utils/error-codes';
import { createLogger } from '@/utils/logger';

const log = createLogger('tenant-controller');

export function createTenantController(services: PlatformServices) {
  return {
    async bootstrap(req: Request, res: Response, next: NextFunction): Promise<void> {
      const cloudId = req.cloudId;
      if (!cloudId) {
        sendError(res, { code: ErrorCodes.AUTH_TENANT_MISSING, message: 'cloudId not available' });
        return;
      }

      try {
        await services.bootstrapTenant(cloudId);
        sendSuccess(res, { cloudId, status: 'bootstrapped' }, 201);
      } catch (err) {
        log.error({ err, cloudId }, 'Tenant bootstrap failed');
        next(err);
      }
    },
  };
}
