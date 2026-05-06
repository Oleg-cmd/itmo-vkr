import { ErrorCodes, errorCodeToHttpStatus } from '@/utils/error-codes';

describe('errorCodeToHttpStatus', () => {
  it('maps auth errors to 401', () => {
    expect(errorCodeToHttpStatus(ErrorCodes.AUTH_FIT_INVALID)).toBe(401);
    expect(errorCodeToHttpStatus(ErrorCodes.AUTH_TENANT_MISSING)).toBe(401);
  });

  it('maps not-found errors to 404', () => {
    expect(errorCodeToHttpStatus(ErrorCodes.TENANT_NOT_FOUND)).toBe(404);
    expect(errorCodeToHttpStatus(ErrorCodes.DIRECTORY_NOT_FOUND)).toBe(404);
    expect(errorCodeToHttpStatus(ErrorCodes.FIELD_NOT_FOUND)).toBe(404);
    expect(errorCodeToHttpStatus(ErrorCodes.RECORD_NOT_FOUND)).toBe(404);
    expect(errorCodeToHttpStatus(ErrorCodes.RELATION_NOT_FOUND)).toBe(404);
    expect(errorCodeToHttpStatus(ErrorCodes.COMMENT_NOT_FOUND)).toBe(404);
    expect(errorCodeToHttpStatus(ErrorCodes.MIGRATION_CLIENT_NOT_FOUND)).toBe(404);
  });

  it('maps forbidden errors to 403', () => {
    expect(errorCodeToHttpStatus(ErrorCodes.COMMENT_FORBIDDEN)).toBe(403);
  });

  it('maps conflict errors to 409', () => {
    expect(errorCodeToHttpStatus(ErrorCodes.TENANT_ALREADY_EXISTS)).toBe(409);
    expect(errorCodeToHttpStatus(ErrorCodes.DIRECTORY_ALREADY_EXISTS)).toBe(409);
    expect(errorCodeToHttpStatus(ErrorCodes.FIELD_ALREADY_EXISTS)).toBe(409);
    expect(errorCodeToHttpStatus(ErrorCodes.RELATION_ALREADY_EXISTS)).toBe(409);
  });

  it('maps validation errors to 400', () => {
    expect(errorCodeToHttpStatus(ErrorCodes.VALIDATION_ERROR)).toBe(400);
    expect(errorCodeToHttpStatus(ErrorCodes.IDENTIFIER_INVALID)).toBe(400);
    expect(errorCodeToHttpStatus(ErrorCodes.IDENTIFIER_RESERVED)).toBe(400);
    expect(errorCodeToHttpStatus(ErrorCodes.FIELD_TYPE_INVALID)).toBe(400);
    expect(errorCodeToHttpStatus(ErrorCodes.DIRECTORY_LIMIT_EXCEEDED)).toBe(400);
    expect(errorCodeToHttpStatus(ErrorCodes.FIELD_LIMIT_EXCEEDED)).toBe(400);
    expect(errorCodeToHttpStatus(ErrorCodes.DIRECTORY_PROTECTED)).toBe(400);
    expect(errorCodeToHttpStatus(ErrorCodes.FIELD_PROTECTED)).toBe(400);
  });

  it('maps migration unavailable to 503', () => {
    expect(errorCodeToHttpStatus(ErrorCodes.MIGRATION_LEGACY_UNAVAILABLE)).toBe(503);
  });

  it('maps unknown codes to 500', () => {
    expect(errorCodeToHttpStatus('UNKNOWN_CODE')).toBe(500);
    expect(errorCodeToHttpStatus('')).toBe(500);
  });

  it('maps INTERNAL_ERROR to 500', () => {
    expect(errorCodeToHttpStatus(ErrorCodes.INTERNAL_ERROR)).toBe(500);
  });
});
