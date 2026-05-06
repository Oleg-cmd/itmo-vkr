import { z } from 'zod';
import type { Request, Response, NextFunction } from 'express';
import { validateBody } from '@/middleware/validation.middleware';
import { ErrorCodes } from '@/utils/error-codes';

function mockReqRes(body: unknown) {
  const req = { body } as Request;
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  } as unknown as Response;
  const next = jest.fn() as NextFunction;
  return { req, res, next };
}

const testSchema = z.object({
  name: z.string().min(1),
  age: z.number().optional(),
});

describe('validateBody middleware', () => {
  it('calls next() with valid body', () => {
    const { req, res, next } = mockReqRes({ name: 'Acme Corp' });
    validateBody(testSchema)(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(req.validatedBody).toEqual({ name: 'Acme Corp' });
  });

  it('returns 400 when required field is missing', () => {
    const { req, res, next } = mockReqRes({});
    validateBody(testSchema)(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: expect.objectContaining({ code: ErrorCodes.VALIDATION_ERROR }),
      }),
    );
  });

  it('returns 400 with wrong type', () => {
    const { req, res, next } = mockReqRes({ name: 123 });
    validateBody(testSchema)(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('strips unexpected fields via zod strict (passthrough by default)', () => {
    // Default zod strips extra fields — validatedBody should only contain schema fields
    const { req, res, next } = mockReqRes({ name: 'Test', extra: 'ignored' });
    validateBody(testSchema)(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(req.validatedBody).toEqual({ name: 'Test' });
  });
});
