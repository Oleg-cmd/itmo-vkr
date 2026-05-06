import { crudLifecycle } from './crud-lifecycle';
import { catalogSchema } from './catalog-schema';
import { relationsLinks } from './relations-links';
import { commentsScenario } from './comments';
import { queryFilters } from './query-filters';
import { performanceScenario } from './performance';
import { tenantIsolation } from './tenant-isolation';
import type { TestScenario } from './types';

export const allScenarios: TestScenario[] = [
  crudLifecycle,
  catalogSchema,
  relationsLinks,
  commentsScenario,
  queryFilters,
  performanceScenario,
  tenantIsolation,
];
