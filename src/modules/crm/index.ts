import type { PoolClient } from 'pg';
import type { ModuleInterface, RouteDefinition, PlatformServices, ResolvedEntity } from '@/platform/types';
import type { Result } from '@/utils/result';
import { ok } from '@/utils/result';
import { selectRecord } from '@/platform/catalog/query-builder';
import { createRef } from '@/platform/entity-reference';
import { CRM_BOOTSTRAP_ENTITIES } from '@/modules/crm/bootstrap';
import { createRecordsService } from '@/modules/crm/records/records.service';
import { createRecordsRouter } from '@/modules/crm/records/records.routes';
import { createLinksService } from '@/modules/crm/links/links.service';
import { createLinksRouter } from '@/modules/crm/links/links.routes';
import { createCommentsService } from '@/modules/crm/comments/comments.service';
import { createCommentsRouter } from '@/modules/crm/comments/comments.routes';
import { createJiraLinksService } from '@/modules/crm/jira-links/jira-links.service';
import { createJiraLinksRouter } from '@/modules/crm/jira-links/jira-links.routes';
import { createMigrationService } from '@/modules/crm/migration/migration.service';
import { createMigrationRouter } from '@/modules/crm/migration/migration.routes';

// Builds a human-readable display name from a record based on its directory
function buildDisplayName(directory: string, record: Record<string, unknown>): string {
  switch (directory) {
    case 'companies':
    case 'products':
      return String(record['name'] ?? `Record #${record['id']}`);
    case 'contacts': {
      const first = record['first_name'] ?? '';
      const last = record['last_name'] ?? '';
      const full = `${first} ${last}`.trim();
      return full || `Record #${record['id']}`;
    }
    case 'contracts':
    case 'financial_records':
      return String(record['title'] ?? `Record #${record['id']}`);
    default:
      // Custom directories — try common field names, fall back to id
      for (const key of ['name', 'title', 'label']) {
        if (record[key]) return String(record[key]);
      }
      return `Record #${record['id']}`;
  }
}

export const CrmModule: ModuleInterface = {
  name: 'crm',

  bootstrapEntities: CRM_BOOTSTRAP_ENTITIES,

  setupRoutes(services: PlatformServices): RouteDefinition[] {
    const recordsService = createRecordsService(services);
    const linksService = createLinksService(services);
    const commentsService = createCommentsService(services);
    const jiraLinksService = createJiraLinksService(services);
    const migrationService = createMigrationService(services);

    return [
      { path: '/api/v1/crm', router: createRecordsRouter(recordsService), middlewareType: 'tenant' },
      { path: '/api/v1/crm', router: createLinksRouter(linksService), middlewareType: 'tenant' },
      { path: '/api/v1/crm', router: createCommentsRouter(commentsService), middlewareType: 'tenant' },
      { path: '/api/v1/crm', router: createJiraLinksRouter(jiraLinksService), middlewareType: 'tenant' },
      { path: '/api/v1/migration', router: createMigrationRouter(migrationService), middlewareType: 'authenticated' },
    ];
  },

  async resolveReference(
    client: PoolClient,
    directory: string,
    recordId: number,
  ): Promise<Result<ResolvedEntity>> {
    const record = await selectRecord(client, directory, recordId);
    if (!record.ok) return record;

    const displayName = buildDisplayName(directory, record.data);
    return ok({
      ref: createRef('crm', directory, recordId),
      displayName,
      displayFields: record.data,
    });
  },

  eventSubscriptions: [],
};
