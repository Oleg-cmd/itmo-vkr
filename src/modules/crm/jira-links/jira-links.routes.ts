import { Router } from 'express';
import { createJiraLinksController } from './jira-links.controller';
import type { JiraLinksService } from './jira-links.service';

export function createJiraLinksRouter(service: JiraLinksService): Router {
  const router = Router();
  const ctrl = createJiraLinksController(service);

  router.get('/:directory/:recordId/jira-links', ctrl.getIssueLinks);
  router.post('/:directory/:recordId/jira-links', ctrl.linkToIssue);
  router.delete('/:directory/:recordId/jira-links/:issueId', ctrl.unlinkFromIssue);

  return router;
}
