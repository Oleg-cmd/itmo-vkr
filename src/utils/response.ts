import type { Response } from 'express';
import type { AppError } from '@/utils/result';
import { errorCodeToHttpStatus } from '@/utils/error-codes';

export function sendSuccess<T>(res: Response, data: T, status = 200): void {
  res.status(status).json({ success: true, data });
}

export function sendPaginated<T>(
  res: Response,
  data: T[],
  pagination: { page: number; limit: number; total: number },
): void {
  res.status(200).json({ success: true, data, pagination });
}

export function sendError(res: Response, error: AppError): void {
  const status = errorCodeToHttpStatus(error.code);
  res.status(status).json({ success: false, error });
}
