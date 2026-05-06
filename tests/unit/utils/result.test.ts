import { ok, err, type Result } from '@/utils/result';

describe('Result helpers', () => {
  describe('ok()', () => {
    it('returns ok:true with data', () => {
      const result = ok({ id: 1 });
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toEqual({ id: 1 });
      }
    });

    it('works with primitive values', () => {
      expect(ok(42)).toEqual({ ok: true, data: 42 });
      expect(ok(null)).toEqual({ ok: true, data: null });
    });
  });

  describe('err()', () => {
    it('returns ok:false with error', () => {
      const result = err('NOT_FOUND', 'Resource not found');
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe('NOT_FOUND');
        expect(result.error.message).toBe('Resource not found');
        expect(result.error.details).toBeUndefined();
      }
    });

    it('includes details when provided', () => {
      const result = err('VALIDATION_ERROR', 'Invalid input', { field: 'name' });
      if (!result.ok) {
        expect(result.error.details).toEqual({ field: 'name' });
      }
    });
  });

  describe('type narrowing', () => {
    it('narrows to data when ok:true', () => {
      const result: Result<string> = ok('hello');
      if (result.ok) {
        // TypeScript should allow this without error
        const data: string = result.data;
        expect(data).toBe('hello');
      }
    });

    it('narrows to error when ok:false', () => {
      const result: Result<string> = err('CODE', 'message');
      if (!result.ok) {
        const code: string = result.error.code;
        expect(code).toBe('CODE');
      }
    });
  });
});
