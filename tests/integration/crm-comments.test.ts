import { setupTestDb, teardownTestDb, TENANT_A, TENANT_B } from './helpers/test-db';
import { createRecordsService, type RecordsService } from '@/modules/crm/records/records.service';
import { createCommentsService, type CommentsService } from '@/modules/crm/comments/comments.service';

let records: RecordsService;
let comments: CommentsService;

beforeAll(async () => {
  const { services } = await setupTestDb();
  records = createRecordsService(services);
  comments = createCommentsService(services);
});

afterAll(async () => {
  await teardownTestDb();
});

const baseQuery = { page: 1, limit: 20, sort: 'id', order: 'asc' as const };

async function createCompany(cloudId: string, name: string): Promise<number> {
  const r = await records.createRecord(cloudId, 'companies', { name });
  if (!r.ok) throw new Error(`Failed to create company: ${r.error.message}`);
  return r.data.id as number;
}

async function clearDirectory(cloudId: string, directory: string): Promise<void> {
  const list = await records.listRecords(cloudId, directory, baseQuery);
  if (!list.ok) return;
  for (const r of list.data.records) {
    await records.deleteRecord(cloudId, directory, r.id as number);
  }
}

describe('CRM Comments — CRUD', () => {
  let companyId: number;

  beforeEach(async () => {
    await clearDirectory(TENANT_A, 'companies');
    companyId = await createCompany(TENANT_A, 'Comment Test Corp');
  });

  it('adds a comment and returns it', async () => {
    const result = await comments.addComment(TENANT_A, 'companies', companyId, 'author-1', 'First comment');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.content).toBe('First comment');
    expect(result.data.author_id).toBe('author-1');
    expect(result.data.id).toBeGreaterThan(0);
  });

  it('listComments returns all comments for a record', async () => {
    await comments.addComment(TENANT_A, 'companies', companyId, 'author-1', 'Comment A');
    await comments.addComment(TENANT_A, 'companies', companyId, 'author-2', 'Comment B');

    const result = await comments.listComments(TENANT_A, 'companies', companyId);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.comments.length).toBeGreaterThanOrEqual(2);
    const contents = result.data.comments.map((c) => c.content);
    expect(contents).toContain('Comment A');
    expect(contents).toContain('Comment B');
  });

  it('author can update their own comment', async () => {
    const add = await comments.addComment(TENANT_A, 'companies', companyId, 'author-1', 'Original');
    expect(add.ok).toBe(true);
    if (!add.ok) return;

    const update = await comments.updateComment(TENANT_A, 'companies', companyId, add.data.id, 'author-1', 'Updated');
    expect(update.ok).toBe(true);
    if (!update.ok) return;
    expect(update.data.content).toBe('Updated');
  });

  it('non-author cannot update comment — returns COMMENT_FORBIDDEN', async () => {
    const add = await comments.addComment(TENANT_A, 'companies', companyId, 'author-1', 'Mine');
    expect(add.ok).toBe(true);
    if (!add.ok) return;

    const result = await comments.updateComment(TENANT_A, 'companies', companyId, add.data.id, 'other-author', 'Hijacked');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('COMMENT_FORBIDDEN');
  });

  it('author can delete their own comment — it disappears from list', async () => {
    const add = await comments.addComment(TENANT_A, 'companies', companyId, 'author-1', 'Delete me');
    expect(add.ok).toBe(true);
    if (!add.ok) return;

    const del = await comments.deleteComment(TENANT_A, 'companies', companyId, add.data.id, 'author-1');
    expect(del.ok).toBe(true);

    const list = await comments.listComments(TENANT_A, 'companies', companyId);
    expect(list.ok).toBe(true);
    if (!list.ok) return;
    const ids = list.data.comments.map((c) => c.id);
    expect(ids).not.toContain(add.data.id);
  });

  it('non-author cannot delete comment — returns COMMENT_FORBIDDEN', async () => {
    const add = await comments.addComment(TENANT_A, 'companies', companyId, 'author-1', 'Protected');
    expect(add.ok).toBe(true);
    if (!add.ok) return;

    const result = await comments.deleteComment(TENANT_A, 'companies', companyId, add.data.id, 'intruder');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('COMMENT_FORBIDDEN');
  });

  it('returns COMMENT_NOT_FOUND for nonexistent comment id', async () => {
    const result = await comments.updateComment(TENANT_A, 'companies', companyId, 99999, 'author-1', 'x');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('COMMENT_NOT_FOUND');
  });

  it('returns DIRECTORY_NOT_FOUND for unknown directory', async () => {
    const result = await comments.addComment(TENANT_A, 'nonexistent', 1, 'author-1', 'x');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('DIRECTORY_NOT_FOUND');
  });
});

describe('CRM Comments — tenant isolation', () => {
  beforeEach(async () => {
    await clearDirectory(TENANT_A, 'companies');
    await clearDirectory(TENANT_B, 'companies');
  });

  it('comments in tenant A are not visible in tenant B', async () => {
    const idA = await createCompany(TENANT_A, 'A Corp');
    const idB = await createCompany(TENANT_B, 'B Corp');

    await comments.addComment(TENANT_A, 'companies', idA, 'author', 'Tenant A comment');

    const listB = await comments.listComments(TENANT_B, 'companies', idA);
    expect(listB.ok).toBe(true);
    if (!listB.ok) return;
    // idA doesn't exist in tenant B schema — returns empty
    expect(listB.data.comments).toHaveLength(0);

    const listBForB = await comments.listComments(TENANT_B, 'companies', idB);
    expect(listBForB.ok).toBe(true);
    if (!listBForB.ok) return;
    expect(listBForB.data.comments).toHaveLength(0);
  });
});
