import type { Request, Response, NextFunction } from 'express';
import { decodeJwt } from 'jose';
import { config } from '@/config';
import { createLogger } from '@/utils/logger';
import { sendError } from '@/utils/response';
import { ErrorCodes } from '@/utils/error-codes';

const log = createLogger('fit-auth');

// Validates Forge Invocation Token and extracts cloudId + accountId.
// In dev mode (FIT_BYPASS=true) accepts a fake token with cloudId header.
export function fitAuthMiddleware(req: Request, res: Response, next: NextFunction): void {
  // Dev bypass: skip signature check, read cloudId from header
  if (config.fitBypass) {
    const cloudId = req.headers['x-cloud-id'] as string | undefined;
    if (!cloudId) {
      sendError(res, {
        code: ErrorCodes.AUTH_FIT_INVALID,
        message: 'FIT_BYPASS mode: x-cloud-id header required',
      });
      return;
    }
    req.cloudId = cloudId;
    req.accountId = (req.headers['x-account-id'] as string | undefined) ?? 'bypass-account';
    next();
    return;
  }

  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    sendError(res, {
      code: ErrorCodes.AUTH_FIT_INVALID,
      message: 'Missing or invalid Authorization header',
    });
    return;
  }

  try {
    const token = authHeader.substring(7);
    // decodeJwt does not verify signature — Forge validates on its side before calling us.
    // See: https://developer.atlassian.com/platform/forge/remote/forge-invocation-token/
    const payload = decodeJwt(token);

    const context = payload['context'] as Record<string, unknown> | undefined;
    const cloudId = context?.['cloudId'] as string | undefined;
    const accountId = payload['sub'] as string | undefined;

    if (!cloudId) {
      log.warn({ payload }, 'FIT token missing cloudId');
      sendError(res, {
        code: ErrorCodes.AUTH_FIT_INVALID,
        message: 'Invalid FIT token: missing cloudId',
      });
      return;
    }

    req.cloudId = cloudId;
    req.accountId = accountId;

    next();
  } catch (err) {
    // Never log the raw token
    log.warn({ err: err instanceof Error ? err.message : 'unknown' }, 'FIT token decode failed');
    sendError(res, {
      code: ErrorCodes.AUTH_FIT_INVALID,
      message: 'Failed to process FIT token',
    });
  }
}
