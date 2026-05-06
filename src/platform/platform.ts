import type { Express } from 'express';
import type { PoolClient } from 'pg';
import type {
  ModuleInterface,
  PlatformServices,
  PlatformEvent,
  EntityReference,
  ResolvedEntity,
} from '@/platform/types';
import type { Result } from '@/utils/result';
import { err } from '@/utils/result';
import { EventBus } from '@/platform/event-bus';
import { withTenantContext, bootstrapTenant as runBootstrapTenant } from '@/platform/tenant/tenant-manager';
import { createBootstrapEntity } from '@/platform/catalog/schema-builder';
import { fitAuthMiddleware } from '@/middleware/fit-auth.middleware';
import { tenantMiddleware } from '@/middleware/tenant.middleware';
import { ErrorCodes } from '@/utils/error-codes';
import { createLogger } from '@/utils/logger';

const log = createLogger('platform');

export class Platform {
  private modules = new Map<string, ModuleInterface>();
  private eventBus = new EventBus();

  register(mod: ModuleInterface): void {
    if (this.modules.has(mod.name)) {
      throw new Error(`Module "${mod.name}" already registered`);
    }

    for (const sub of mod.eventSubscriptions) {
      this.eventBus.on(sub.eventType, sub.handler);
    }

    this.modules.set(mod.name, mod);
    log.info({ module: mod.name }, 'Module registered');
  }

  getModule(name: string): ModuleInterface | undefined {
    return this.modules.get(name);
  }

  getModuleNames(): string[] {
    return [...this.modules.keys()];
  }

  // Mounts all module routes with the appropriate middleware chain per middlewareType.
  registerRoutes(app: Express): void {
    const services = this.buildServices();

    for (const mod of this.modules.values()) {
      const routes = mod.setupRoutes(services);
      for (const { path, router, middlewareType } of routes) {
        switch (middlewareType) {
          case 'public':
            app.use(path, router);
            break;
          case 'authenticated':
            app.use(path, fitAuthMiddleware, router);
            break;
          case 'tenant':
            app.use(path, fitAuthMiddleware, tenantMiddleware, router);
            break;
        }
        log.info({ module: mod.name, path, middlewareType }, 'Route mounted');
      }
    }
  }

  // Creates bootstrap entity tables for all registered modules.
  // Called during tenant bootstrap inside a tenant-context transaction.
  async bootstrapModuleEntities(client: PoolClient): Promise<void> {
    for (const [name, mod] of this.modules) {
      for (const entity of mod.bootstrapEntities) {
        const result = await createBootstrapEntity(client, entity, name);
        if (!result.ok) throw new Error(result.error.message);
      }
      log.info({ module: name, entityCount: mod.bootstrapEntities.length }, 'Module entities bootstrapped');
    }
  }

  async resolveReference(
    client: PoolClient,
    ref: EntityReference,
  ): Promise<Result<ResolvedEntity>> {
    const mod = this.modules.get(ref.module);
    if (!mod) {
      return err(ErrorCodes.VALIDATION_ERROR, `Unknown module: "${ref.module}"`);
    }
    return mod.resolveReference(client, ref.directory, ref.recordId);
  }

  buildServices(): PlatformServices {
    const resolveRef = this.resolveReference.bind(this);
    const eventBus = this.eventBus;

    return {
      withTenantContext,

      // Arrow function captures `this` lexically — no alias needed
      bootstrapTenant: (cloudId: string) => runBootstrapTenant(cloudId, this),

      emit(event: Omit<PlatformEvent, 'timestamp'>): void {
        eventBus.emit(event).catch(() => {});
      },

      resolveReference: resolveRef,
    };
  }

  getEventBus(): EventBus {
    return this.eventBus;
  }
}
