import pino from 'pino';
import { config } from '@/config';

const baseLogger = pino({
  level: config.logLevel,
  transport:
    config.nodeEnv === 'development'
      ? { target: 'pino-pretty', options: { colorize: true } }
      : undefined,
});

export function createLogger(module: string) {
  return baseLogger.child({ module });
}

export const logger = baseLogger;
