// Jira API calls are bypassed in tests — JIRA_BYPASS=true is set in jest config
import { setupTestDb, teardownTestDb, TENANT_A, TENANT_B } from './helpers/test-db';
import { createRecordsService, type RecordsService } from '@/modules/crm/records/records.service';
import { createJiraLinksService, type JiraLinksService } from '@/modules/crm/jira-links/jira-links.service';

let records: RecordsService;
let jiraLinks: JiraLinksService;

beforeAll(async () => {
  const { services } = await setupTestDb();
  records = createRecordsService(services);
  jiraLinks = createJiraLinksService(services);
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

describe('Jira Links — CRUD', () => {
  let companyId: number;

  beforeEach(async () => {
    await clearDirectory(TENANT_A, 'companies');
    companyId = await createCompany(TENANT_A, 'Jira Test Corp');
  });

  it('links a CRM record to a Jira issue', async () => {
    const result = await jiraLinks.linkToIssue(TENANT_A, 'companies', companyId, '10001');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.issue_id).toBe('10001');
    expect(result.data.directory).toBe('companies');
    expect(result.data.record_id).toBe(companyId);
  });

  it('getIssueLinks returns all linked issues', async () => {
    await jiraLinks.linkToIssue(TENANT_A, 'companies', companyId, '10001');
    await jiraLinks.linkToIssue(TENANT_A, 'companies', companyId, '10002');

    const result = await jiraLinks.getIssueLinks(TENANT_A, 'companies', companyId);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.links).toHaveLength(2);
    const ids = result.data.links.map((l) => l.issue_id);
    expect(ids).toContain('10001');
    expect(ids).toContain('10002');
  });

  it('unlinks a CRM record from a Jira issue', async () => {
    await jiraLinks.linkToIssue(TENANT_A, 'companies', companyId, '10010');
    const unlink = await jiraLinks.unlinkFromIssue(TENANT_A, 'companies', companyId, '10010');
    expect(unlink.ok).toBe(true);

    const result = await jiraLinks.getIssueLinks(TENANT_A, 'companies', companyId);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const ids = result.data.links.map((l) => l.issue_id);
    expect(ids).not.toContain('10010');
  });

  it('returns RELATION_ALREADY_EXISTS when linking to same issue twice', async () => {
    await jiraLinks.linkToIssue(TENANT_A, 'companies', companyId, '10099');
    const duplicate = await jiraLinks.linkToIssue(TENANT_A, 'companies', companyId, '10099');
    expect(duplicate.ok).toBe(false);
    if (duplicate.ok) return;
    expect(duplicate.error.code).toBe('RELATION_ALREADY_EXISTS');
  });

  it('returns RELATION_NOT_FOUND when unlinking non-existent link', async () => {
    const result = await jiraLinks.unlinkFromIssue(TENANT_A, 'companies', companyId, '10999');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('RELATION_NOT_FOUND');
  });

  it('returns DIRECTORY_NOT_FOUND for unknown directory', async () => {
    const result = await jiraLinks.linkToIssue(TENANT_A, 'nonexistent', 1, '10001');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('DIRECTORY_NOT_FOUND');
  });
});

describe('Jira Links — tenant isolation', () => {
  beforeEach(async () => {
    await clearDirectory(TENANT_A, 'companies');
    await clearDirectory(TENANT_B, 'companies');
  });

  it('links in tenant A are not visible in tenant B', async () => {
    const idA = await createCompany(TENANT_A, 'A Corp');
    await jiraLinks.linkToIssue(TENANT_A, 'companies', idA, '20001');

    const idB = await createCompany(TENANT_B, 'B Corp');
    // idA does not exist in tenant B schema — should return empty
    const resultB = await jiraLinks.getIssueLinks(TENANT_B, 'companies', idA);
    expect(resultB.ok).toBe(true);
    if (!resultB.ok) return;
    expect(resultB.data.links).toHaveLength(0);

    const resultBForB = await jiraLinks.getIssueLinks(TENANT_B, 'companies', idB);
    expect(resultBForB.ok).toBe(true);
    if (!resultBForB.ok) return;
    expect(resultBForB.data.links).toHaveLength(0);
  });
});
