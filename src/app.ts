import express, { type RequestHandler } from 'express';
import type { Platform } from '@/platform/platform';
import { loggerMiddleware } from '@/middleware/logger.middleware';
import { errorMiddleware } from '@/middleware/error.middleware';

export function createApp(platform: Platform, debugMiddleware?: RequestHandler) {
  const app = express();

  app.use(express.json());
  app.use(loggerMiddleware);
  if (debugMiddleware) app.use(debugMiddleware);

  platform.registerRoutes(app);

  app.use(errorMiddleware);

  return app;
}
