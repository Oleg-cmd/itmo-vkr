import type { Request, Response, NextFunction } from 'express';
import type { ZodSchema } from 'zod';
import { sendError } from '@/utils/response';
import { ErrorCodes } from '@/utils/error-codes';

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      sendError(res, {
        code: ErrorCodes.VALIDATION_ERROR,
        message: 'Request body validation failed',
        details: result.error.flatten(),
      });
      return;
    }

    req.validatedBody = result.data;
    next();
  };
}
