import type { PoolClient } from 'pg';
import { getDirectory } from '@/platform/catalog/registry-manager';
import {
  setIssueProperty,
  deleteIssueProperty,
  issuePropertyKey,
} from '@/platform/jira/jira-client';
import type { PlatformServices } from '@/platform/types';
import { ErrorCodes } from '@/utils/error-codes';
import { err, ok, type Result } from '@/utils/result';
import { createLogger } from '@/utils/logger';

const log = createLogger('jira-links-service');

export interface JiraLink {
  id: number;
  directory: string;
  record_id: number;
  issue_id: string;
  created_at: Date;
}

async function findLink(
  client: PoolClient,
  directory: string,
  recordId: number,
  issueId: string,
): Promise<JiraLink | null> {
  const res = await client.query<JiraLink>(
    `SELECT * FROM _jira_links
     WHERE directory = $1 AND record_id = $2 AND issue_id = $3 AND is_deleted = false`,
    [directory, recordId, issueId],
  );
  return res.rows[0] ?? null;
}

interface PaginatedJiraLinks {
  links: JiraLink[];
  total: number;
  page: number;
  limit: number;
}

async function getIssueLinks(
  services: PlatformServices,
  cloudId: string,
  directory: string,
  recordId: number,
  page = 1,
  limit = 50,
): Promise<Result<PaginatedJiraLinks>> {
  return services.withTenantContext(cloudId, async (client) => {
    const dir = await getDirectory(client, directory);
    if (!dir) return err(ErrorCodes.DIRECTORY_NOT_FOUND, `Directory "${directory}" not found`);

    const offset = (page - 1) * limit;
    const res = await client.query<JiraLink & { _total_count: string }>(
      `SELECT *, COUNT(*) OVER() AS _total_count FROM _jira_links
       WHERE directory = $1 AND record_id = $2 AND is_deleted = false
       ORDER BY id LIMIT $3 OFFSET $4`,
      [directory, recordId, limit, offset],
    );

    const total = res.rows.length > 0 ? parseInt(res.rows[0]!._total_count, 10) : 0;
    const links = res.rows.map(({ _total_count, ...row }) => row as JiraLink);
    return ok({ links, total, page, limit });
  });
}

async function linkToIssue(
  services: PlatformServices,
  cloudId: string,
  directory: string,
  recordId: number,
  issueId: string,
): Promise<Result<JiraLink>> {
  return services.withTenantContext(cloudId, async (client) => {
    const dir = await getDirectory(client, directory);
    if (!dir) return err(ErrorCodes.DIRECTORY_NOT_FOUND, `Directory "${directory}" not found`);

    const existing = await findLink(client, directory, recordId, issueId);
    if (existing) return err(ErrorCodes.RELATION_ALREADY_EXISTS, `Already linked to "${issueId}"`);

    const res = await client.query<JiraLink>(
      `INSERT INTO _jira_links (directory, record_id, issue_id)
       VALUES ($1, $2, $3) RETURNING *`,
      [directory, recordId, issueId],
    );
    const link = res.rows[0]!;

    // Best-effort: set property on Jira issue. Jira REST API accepts issueIdOrKey, so numeric id works.
    const propKey = issuePropertyKey(directory, recordId);
    const jiraResult = await setIssueProperty(cloudId, issueId, propKey, { cloudId, linkedAt: new Date().toISOString() });
    if (!jiraResult.ok) {
      log.warn({ cloudId, issueId, propKey, error: jiraResult.error.message }, 'Jira setIssueProperty failed (non-fatal)');
    }

    services.emit({ type: 'jira.linked', module: 'crm', directory, recordId, cloudId,
      payload: { issueId } });
    return ok(link);
  });
}

async function unlinkFromIssue(
  services: PlatformServices,
  cloudId: string,
  directory: string,
  recordId: number,
  issueId: string,
): Promise<Result<void>> {
  return services.withTenantContext(cloudId, async (client) => {
    const existing = await findLink(client, directory, recordId, issueId);
    if (!existing) {
      return err(ErrorCodes.RELATION_NOT_FOUND, `Link to "${issueId}" not found`);
    }

    await client.query(
      `UPDATE _jira_links SET is_deleted = true, deleted_at = now()
       WHERE directory = $1 AND record_id = $2 AND issue_id = $3`,
      [directory, recordId, issueId],
    );

    const propKey = issuePropertyKey(directory, recordId);
    const jiraResult = await deleteIssueProperty(cloudId, issueId, propKey);
    if (!jiraResult.ok) {
      log.warn({ cloudId, issueId, propKey, error: jiraResult.error.message }, 'Jira deleteIssueProperty failed (non-fatal)');
    }

    services.emit({ type: 'jira.unlinked', module: 'crm', directory, recordId, cloudId,
      payload: { issueId } });
    return ok(undefined);
  });
}

export function createJiraLinksService(services: PlatformServices) {
  return {
    getIssueLinks: (cloudId: string, dir: string, recordId: number, page?: number, limit?: number) =>
      getIssueLinks(services, cloudId, dir, recordId, page, limit),
    linkToIssue: (cloudId: string, dir: string, recordId: number, issueId: string) =>
      linkToIssue(services, cloudId, dir, recordId, issueId),
    unlinkFromIssue: (cloudId: string, dir: string, recordId: number, issueId: string) =>
      unlinkFromIssue(services, cloudId, dir, recordId, issueId),
  };
}

export type JiraLinksService = ReturnType<typeof createJiraLinksService>;
