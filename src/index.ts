import { Platform } from '@/platform/platform';
import { HealthModule } from '@/modules/health';
import { TenantModule } from '@/modules/tenant';
import { CatalogModule } from '@/modules/catalog';
import { CrmModule } from '@/modules/crm';
import { ResolveModule } from '@/modules/resolve';
import { createDebugModule } from '@/modules/debug';
import { createApp } from '@/app';
import { config } from '@/config';
import { logger } from '@/utils/logger';
import { warmPool } from '@/platform/tenant/pool';
import type { RequestHandler } from 'express';

const platform = new Platform();
platform.register(HealthModule);
platform.register(TenantModule);
platform.register(CatalogModule);
platform.register(CrmModule);
platform.register(ResolveModule);

// Debug module — dev only, never in production
let debugMiddleware: RequestHandler | undefined;
if (config.nodeEnv !== 'production') {
  const debug = createDebugModule(platform.getEventBus());
  platform.register(debug.module);
  debugMiddleware = debug.middleware;
}

const app = createApp(platform, debugMiddleware);

app.listen(config.port, async () => {
  await warmPool();
  logger.info(
    { port: config.port, env: config.nodeEnv, modules: platform.getModuleNames() },
    'Server started',
  );
});
