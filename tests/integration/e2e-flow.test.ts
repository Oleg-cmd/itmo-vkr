// Full lifecycle integration test — exercises all major features end-to-end
import { setupTestDb, teardownTestDb, TENANT_A, TENANT_B, getTestPlatform } from './helpers/test-db';
import { createRecordsService, type RecordsService } from '@/modules/crm/records/records.service';
import { createCommentsService, type CommentsService } from '@/modules/crm/comments/comments.service';
import { createLinksService, type LinksService } from '@/modules/crm/links/links.service';
import { createJiraLinksService, type JiraLinksService } from '@/modules/crm/jira-links/jira-links.service';
import type { CatalogService } from '@/modules/catalog/services/catalog.service';
import { createCatalogService } from '@/modules/catalog/services/catalog.service';
import type { PlatformServices } from '@/platform/types';
import { parseRef } from '@/platform/entity-reference';

let services: PlatformServices;
let records: RecordsService;
let comments: CommentsService;
let links: LinksService;
let jiraLinks: JiraLinksService;
let catalog: CatalogService;

const baseQuery = { page: 1, limit: 20, sort: 'id', order: 'asc' as const };

beforeAll(async () => {
  const setup = await setupTestDb();
  services = setup.services;
  records = createRecordsService(services);
  comments = createCommentsService(services);
  links = createLinksService(services);
  jiraLinks = createJiraLinksService(services);
  catalog = createCatalogService(services);
});

afterAll(async () => {
  await teardownTestDb();
});

describe('E2E flow — full lifecycle', () => {
  it('runs a complete CRM lifecycle in one tenant', async () => {
    // 1. List directories — should have 5 fixed CRM dirs
    const dirs = await catalog.listDirectories(TENANT_A);
    expect(dirs.ok).toBe(true);
    if (!dirs.ok) return;
    expect(dirs.data.length).toBeGreaterThanOrEqual(5);
    const companyDir = dirs.data.find((d) => d.directory === 'companies');
    expect(companyDir).toBeDefined();

    // 2. Add a custom field
    const fieldResult = await catalog.addField(TENANT_A, 'companies', {
      name: 'website',
      type: 'text',
      displayName: 'Website',
    });
    expect(fieldResult.ok).toBe(true);

    // 3. Create a record with the new field
    const createResult = await records.createRecord(TENANT_A, 'companies', {
      name: 'E2E Corp',
      website: 'https://e2e.example.com',
    });
    expect(createResult.ok).toBe(true);
    if (!createResult.ok) return;
    const companyId = createResult.data.id;

    // 4. Query with filter
    const queryResult = await records.queryRecords(TENANT_A, 'companies', {
      ...baseQuery,
      filter: {
        logicOperator: 'AND',
        conditions: [{ field: 'name', operator: 'contains', value: 'E2E' }],
      },
    });
    expect(queryResult.ok).toBe(true);
    if (!queryResult.ok) return;
    expect(queryResult.data.records.length).toBeGreaterThanOrEqual(1);

    // 5. Add a comment
    const commentResult = await comments.addComment(
      TENANT_A, 'companies', companyId, 'user-1', 'Great company!',
    );
    expect(commentResult.ok).toBe(true);

    // 6. Create another record and link them
    const contactResult = await records.createRecord(TENANT_A, 'contacts', {
      first_name: 'John',
      last_name: 'Doe',
      email: 'john@e2e.com',
    });
    expect(contactResult.ok).toBe(true);
    if (!contactResult.ok) return;
    const contactId = contactResult.data.id;

    // Create junction relation first, then link records
    const relResult = await catalog.createRelation(TENANT_A, {
      type: 'junction',
      directoryA: 'companies',
      directoryB: 'contacts',
    });
    expect(relResult.ok).toBe(true);

    const linkResult = await links.linkRecords(
      TENANT_A, 'companies', companyId, 'contacts', contactId,
    );
    expect(linkResult.ok).toBe(true);

    // 7. Link to Jira issue
    const jiraResult = await jiraLinks.linkToIssue(
      TENANT_A, 'companies', companyId, '10042',
    );
    expect(jiraResult.ok).toBe(true);

    // 8. Resolve entity reference
    const ref = parseRef('crm:companies:' + companyId);
    expect(ref.ok).toBe(true);
    if (!ref.ok) return;

    const resolved = await services.withTenantContext(TENANT_A, async (client) => {
      return getTestPlatform().resolveReference(client, ref.data);
    });
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    expect(resolved.data.displayName).toBe('E2E Corp');
    expect(resolved.data.ref.module).toBe('crm');
    expect(resolved.data.ref.directory).toBe('companies');
  });

  it('tenant A data is isolated from tenant B', async () => {
    // Create record in A
    const resultA = await records.createRecord(TENANT_A, 'companies', { name: 'Tenant A Only' });
    expect(resultA.ok).toBe(true);

    // List in B — should not contain A's record
    const listB = await records.listRecords(TENANT_B, 'companies', baseQuery);
    expect(listB.ok).toBe(true);
    if (!listB.ok) return;

    const names = listB.data.records.map((r) => r['name']);
    expect(names).not.toContain('Tenant A Only');
  });
});
