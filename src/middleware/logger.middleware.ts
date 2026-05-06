import type { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { createLogger } from '@/utils/logger';

const log = createLogger('http');

export function loggerMiddleware(req: Request, res: Response, next: NextFunction): void {
  req.requestId = uuidv4();
  const startedAt = Date.now();

  res.on('finish', () => {
    log.info({
      requestId: req.requestId,
      cloudId: req.cloudId,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      latencyMs: Date.now() - startedAt,
    });
  });

  next();
}
