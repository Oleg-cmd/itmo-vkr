import { createRef, serializeRef, parseRef } from '@/platform/entity-reference';

describe('EntityReference', () => {
  describe('createRef()', () => {
    it('creates a reference object', () => {
      const ref = createRef('crm', 'companies', 42);
      expect(ref).toEqual({ module: 'crm', directory: 'companies', recordId: 42 });
    });
  });

  describe('serializeRef()', () => {
    it('serializes to colon-separated string', () => {
      const ref = createRef('crm', 'contacts', 7);
      expect(serializeRef(ref)).toBe('crm:contacts:7');
    });
  });

  describe('parseRef()', () => {
    it('parses valid serialized reference', () => {
      const result = parseRef('crm:companies:42');
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data).toEqual({ module: 'crm', directory: 'companies', recordId: 42 });
      }
    });

    it('roundtrips with serializeRef', () => {
      const original = createRef('reminders', 'tasks', 100);
      const serialized = serializeRef(original);
      const parsed = parseRef(serialized);

      expect(parsed.ok).toBe(true);
      if (parsed.ok) {
        expect(parsed.data).toEqual(original);
      }
    });

    it('returns error for empty string', () => {
      const result = parseRef('');
      expect(result.ok).toBe(false);
    });

    it('returns error for wrong number of parts', () => {
      expect(parseRef('crm:companies').ok).toBe(false);
      expect(parseRef('crm:companies:42:extra').ok).toBe(false);
    });

    it('returns error for non-numeric recordId', () => {
      const result = parseRef('crm:companies:abc');
      expect(result.ok).toBe(false);
    });

    it('returns error for missing module or directory', () => {
      expect(parseRef(':companies:42').ok).toBe(false);
      expect(parseRef('crm::42').ok).toBe(false);
    });
  });
});
