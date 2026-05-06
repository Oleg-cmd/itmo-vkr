import type { Request, Response, NextFunction } from 'express';
import { createLogger } from '@/utils/logger';
import { ErrorCodes } from '@/utils/error-codes';

const log = createLogger('error-handler');

export function errorMiddleware(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  log.error({
    requestId: req.requestId,
    cloudId: req.cloudId,
    err: err instanceof Error ? { message: err.message, name: err.name } : err,
  });

  // Never expose internal details to the client
  res.status(500).json({
    success: false,
    error: {
      code: ErrorCodes.INTERNAL_ERROR,
      message: 'An unexpected error occurred',
    },
  });
}
