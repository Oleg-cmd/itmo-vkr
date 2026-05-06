import type { PoolClient } from 'pg';
import {
  insertRecord,
  selectRecord,
  selectRecords,
  updateRecord,
  softDeleteRecord,
} from '@/platform/catalog/query-builder';

// Minimal mock — captures SQL and params from client.query calls
function makeClient(rows: Record<string, unknown>[] = [], rowCount = 1): PoolClient {
  return {
    query: jest.fn().mockResolvedValue({ rows, rowCount }),
  } as unknown as PoolClient;
}

describe('insertRecord', () => {
  it('generates INSERT with correct columns and bind params', async () => {
    const client = makeClient([{ id: 1, name: 'Acme' }]);
    await insertRecord(client, 'companies', { name: 'Acme' });

    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO "companies"'),
      ['Acme'],
    );
    expect(client.query).toHaveBeenCalledWith(expect.stringContaining('RETURNING *'), expect.any(Array));
  });

  it('returns IDENTIFIER_INVALID for invalid table name', async () => {
    const client = makeClient();
    const result = await insertRecord(client, 'my-table', { name: 'X' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('IDENTIFIER_INVALID');
  });

  it('returns VALIDATION_ERROR for empty data', async () => {
    const client = makeClient();
    const result = await insertRecord(client, 'companies', {});
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns the inserted row on success', async () => {
    const row = { id: 42, name: 'Acme', created_at: '2025-01-01' };
    const client = makeClient([row]);
    const result = await insertRecord(client, 'companies', { name: 'Acme' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.id).toBe(42);
  });
});

describe('selectRecord', () => {
  it('generates SELECT with id and is_deleted filter', async () => {
    const client = makeClient([{ id: 1, name: 'Acme' }]);
    await selectRecord(client, 'companies', 1);

    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE id = $1 AND is_deleted = false'),
      [1],
    );
  });

  it('returns RECORD_NOT_FOUND when no rows returned', async () => {
    const client = makeClient([]);
    const result = await selectRecord(client, 'companies', 999);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('RECORD_NOT_FOUND');
  });
});

describe('selectRecords', () => {
  it('generates single query with COUNT(*) OVER() window function', async () => {
    const client = {
      query: jest.fn()
        // Window function query returns rows with _total_count; empty page triggers fallback COUNT
        .mockResolvedValueOnce({ rows: [], rowCount: 0 })
        .mockResolvedValueOnce({ rows: [{ count: '5' }], rowCount: 1 }),
    } as unknown as PoolClient;

    const result = await selectRecords(client, 'companies', { page: 2, limit: 10, sort: 'id', order: 'asc' });

    // First call: window function query, second: fallback COUNT (empty page)
    expect(client.query).toHaveBeenCalledTimes(2);
    const [dataCall] = (client.query as jest.Mock).mock.calls as [unknown[], unknown[]][];
    expect(String(dataCall[0])).toContain('COUNT(*) OVER()');
    expect(String(dataCall[0])).toContain('LIMIT');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.total).toBe(5);
  });

  it('returns VALIDATION_ERROR for invalid sort column', async () => {
    const client = makeClient();
    const result = await selectRecords(client, 'companies', {
      page: 1,
      limit: 10,
      sort: 'bad-col',
      order: 'asc',
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('VALIDATION_ERROR');
  });

  it('includes filter conditions in WHERE clause', async () => {
    const client = {
      query: jest.fn()
        .mockResolvedValueOnce({ rows: [{ count: '0' }] })
        .mockResolvedValueOnce({ rows: [] }),
    } as unknown as PoolClient;

    await selectRecords(client, 'companies', {
      page: 1,
      limit: 10,
      sort: 'id',
      order: 'asc',
      filter: { logicOperator: 'AND', conditions: [{ field: 'name', operator: 'equals', value: 'Acme' }] },
    });

    const [countCall] = (client.query as jest.Mock).mock.calls as [string[], unknown[]][];
    expect(countCall[0]).toContain('"name" =');
  });
});

describe('updateRecord', () => {
  it('generates UPDATE with SET clause and updated_at', async () => {
    const client = makeClient([{ id: 1, name: 'NewName' }]);
    await updateRecord(client, 'companies', 1, { name: 'NewName' });

    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('"updated_at" = now()'),
      ['NewName', 1],
    );
  });

  it('returns VALIDATION_ERROR for empty update data', async () => {
    const client = makeClient();
    const result = await updateRecord(client, 'companies', 1, {});
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns RECORD_NOT_FOUND when no rows updated', async () => {
    const client = makeClient([], 0);
    const result = await updateRecord(client, 'companies', 999, { name: 'X' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('RECORD_NOT_FOUND');
  });
});

describe('softDeleteRecord', () => {
  it('generates UPDATE with is_deleted=true', async () => {
    const client = makeClient([], 1);
    await softDeleteRecord(client, 'companies', 1);

    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('is_deleted = true'),
      [1],
    );
  });

  it('returns RECORD_NOT_FOUND when rowCount is 0', async () => {
    const client = makeClient([], 0);
    const result = await softDeleteRecord(client, 'companies', 999);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('RECORD_NOT_FOUND');
  });
});
