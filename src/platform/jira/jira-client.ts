import { config } from '@/config';
import { ok, err, type Result } from '@/utils/result';
import { ErrorCodes } from '@/utils/error-codes';
import { createLogger } from '@/utils/logger';

const log = createLogger('jira-client');

// Base URL for Jira REST API v3 per cloud instance
function jiraBaseUrl(cloudId: string): string {
  return `https://api.atlassian.com/ex/jira/${cloudId}/rest/api/3`;
}

// Issue property key for a CRM record link — stored on the Jira issue side
export function issuePropertyKey(directory: string, recordId: number): string {
  return `crm.link.${directory}.${recordId}`;
}

// Sets an issue property on a Jira issue. Used to mark a CRM record as linked.
export async function setIssueProperty(
  cloudId: string,
  issueId: string,
  propertyKey: string,
  value: unknown,
): Promise<Result<void>> {
  if (config.jira.bypass) {
    log.debug({ cloudId, issueId, propertyKey }, 'Jira bypass: skipping setIssueProperty');
    return ok(undefined);
  }

  if (!config.jira.accessToken) {
    return err(ErrorCodes.INTERNAL_ERROR, 'JIRA_ACCESS_TOKEN not configured');
  }

  const url = `${jiraBaseUrl(cloudId)}/issue/${issueId}/properties/${propertyKey}`;
  try {
    const res = await fetch(url, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${config.jira.accessToken}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(value),
    });

    if (!res.ok) {
      const body = await res.text();
      log.warn({ issueId, propertyKey, status: res.status, body }, 'Jira setIssueProperty failed');
      return err(ErrorCodes.INTERNAL_ERROR, `Jira API error: ${res.status}`);
    }

    return ok(undefined);
  } catch (e) {
    log.error({ err: e instanceof Error ? e.message : String(e) }, 'Jira API request failed');
    return err(ErrorCodes.INTERNAL_ERROR, 'Jira API request failed');
  }
}

// Deletes an issue property from a Jira issue.
export async function deleteIssueProperty(
  cloudId: string,
  issueId: string,
  propertyKey: string,
): Promise<Result<void>> {
  if (config.jira.bypass) {
    log.debug({ cloudId, issueId, propertyKey }, 'Jira bypass: skipping deleteIssueProperty');
    return ok(undefined);
  }

  if (!config.jira.accessToken) {
    return err(ErrorCodes.INTERNAL_ERROR, 'JIRA_ACCESS_TOKEN not configured');
  }

  const url = `${jiraBaseUrl(cloudId)}/issue/${issueId}/properties/${propertyKey}`;
  try {
    const res = await fetch(url, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${config.jira.accessToken}` },
    });

    // 204 = deleted, 404 = already gone — both are acceptable
    if (!res.ok && res.status !== 404) {
      log.warn({ issueId, propertyKey, status: res.status }, 'Jira deleteIssueProperty failed');
      return err(ErrorCodes.INTERNAL_ERROR, `Jira API error: ${res.status}`);
    }

    return ok(undefined);
  } catch (e) {
    log.error({ err: e instanceof Error ? e.message : String(e) }, 'Jira API request failed');
    return err(ErrorCodes.INTERNAL_ERROR, 'Jira API request failed');
  }
}

// Reads an issue property from a Jira issue.
export async function getIssueProperty(
  cloudId: string,
  issueId: string,
  propertyKey: string,
): Promise<Result<unknown>> {
  if (config.jira.bypass) {
    log.debug({ cloudId, issueId, propertyKey }, 'Jira bypass: returning null for getIssueProperty');
    return ok(null);
  }

  if (!config.jira.accessToken) {
    return err(ErrorCodes.INTERNAL_ERROR, 'JIRA_ACCESS_TOKEN not configured');
  }

  const url = `${jiraBaseUrl(cloudId)}/issue/${issueId}/properties/${propertyKey}`;
  try {
    const res = await fetch(url, {
      headers: { 'Authorization': `Bearer ${config.jira.accessToken}`, 'Accept': 'application/json' },
    });

    if (res.status === 404) return ok(null);
    if (!res.ok) return err(ErrorCodes.INTERNAL_ERROR, `Jira API error: ${res.status}`);

    const data = await res.json() as { value: unknown };
    return ok(data.value);
  } catch (e) {
    log.error({ err: e instanceof Error ? e.message : String(e) }, 'Jira API request failed');
    return err(ErrorCodes.INTERNAL_ERROR, 'Jira API request failed');
  }
}
